import {get, has, isArray, isEqual, mergeWith, isUndefined} from 'lodash-es';
import {IExperimentDetail} from '~/features/experiments-compare/experiments-compare-models';
import {treeBuilderService} from './services/tree-builder.service';
import {ModelDetail, TreeNode} from './shared/experiments-compare-details.model';
import {
  getAlternativeConvertedExperiment,
  getDisplayTextForTitles
} from '~/features/experiments-compare/experiment-compare-utils';
import {ConfigurationItem} from '~/business-logic/model/tasks/configurationItem';
import * as Diff from 'diff';

export interface TreeNodeJsonData {
  key: string;
  value: any;
  path: string;
  existOnOrigin: boolean;
  existOnCompared: boolean;
  isValueEqualToOrigin: boolean;
  isArray: boolean;
  classStyle: string;
  tooltip: string;
}

function arrayOrderIsNotImportant(key: string) {
  // List of fields with order important
  return !['augmentation', 'mapping', 'network_design', 'file content', 'preview', 'design', 'hyper-params'].includes(key);
}

export function isArrayOrderNotImportant(val: any, key: string, allExperiments: any[] = []) {
  const allIsOne = allExperiments.every(experiment => experiment && experiment[key] && experiment[key].length === 1);
  return Array.isArray(val) && !allIsOne && (arrayOrderIsNotImportant(key));
}

function customMergeStrategyForArrays(objValue: any, srcValue: any, key: string) {
  if (isArrayOrderNotImportant(objValue, key)) {
    return objValue.concat(srcValue);
  }
  // An array in one compared entity and an object with a `length` key in another, at the same path: lodash
  // would take that key as the array's length, throwing on -1, dropping rows on 0, or allocating millions of
  // empty slots. Both are merged as plain objects instead, keyed by the array's indices (DAG-21445)
  if (isArrayLengthClash(objValue, srcValue) || isArrayLengthClash(srcValue, objValue)) {
    return mergeWith({}, {...objValue}, {...srcValue}, customMergeStrategyForArrays);
  }
}

function isArrayLengthClash(array: unknown, other: unknown) {
  return Array.isArray(array) && isObject(other) && !Array.isArray(other) &&
    Object.prototype.hasOwnProperty.call(other, 'length');
}

function isObject(val: any) {
  return val && typeof val === 'object';
}


function convertToHashItem(item: any, originItem: any, path: string) {
  const itemHash = getDisplayTextForTitles(item, path);
  const convertedItemHash = (originItem && isArray(originItem) && originItem.map(element => getDisplayTextForTitles(element, path)).includes(itemHash) ? 'a_hash_' : 'hash_') + itemHash;
  return convertedItemHash;
}

function convertInstalledPackages(installedPackages: string[]): Record<string, string> {
  if (!installedPackages) {
    return {};
  }
  return Array.isArray(installedPackages) ? installedPackages.reduce<Record<string, string>>((acc, curr) => {
    const [key, value] = curr.split(/ *== */);
    // TODO: What happen when duplicate key/dependency
    acc[`hash_${key}`] = `${key} : ${value || ''}`;
    return acc;
  }, {}) : installedPackages;
}

/*
 * Row alignment for the long multi-row values of the compare view (uncommitted changes, configuration
 * objects, setup shell scripts, network design).
 *
 * The compare tree matches rows by their index, so equal rows of the compared tasks have to end up on the
 * same index, padding the shorter side with blank (undefined) rows.
 *
 * jsdiff's Myers diff costs O((n + m) * d) where d is the edit distance, which explodes on long, very
 * different content (20k rows with half of them changed took ~33 seconds, 50k rows ~9 minutes). Instead we
 * anchor on rows that appear exactly once on both sides (patience diff) and recurse between the anchors,
 * running the exact diff only on small windows: same result on the small/similar inputs, milliseconds
 * instead of minutes on the huge ones.
 */

// Rows we're willing to diff exactly (both sides combined)
const EXACT_DIFF_WINDOW_ROWS = 1000;
// Give up on the exact diff instead of paying O((n + m) * d) for very different windows
const EXACT_DIFF_MAX_EDIT_LENGTH = 500;
// Rows above which a window without any anchor isn't worth an exact diff attempt
const EXACT_DIFF_FALLBACK_ROWS = 20000;
// Total time budget for the exact diffs of windows we found no anchor in
const EXACT_DIFF_BUDGET_MS = 1000;
// Windows nested deeper than this are marked as fully changed rather than anchored further
const MAX_ANCHOR_DEPTH = 100;

interface AlignedRowPair {
  // Indexes of the two rows sharing a row of the compare view, undefined for a blank row
  left?: number;
  right?: number;
}

/**
 * @description
 * Rows that appear exactly once on both sides, in the longest order-preserving subsequence of such rows -
 * the anchors the surrounding rows are aligned between.
 */
function commonUniqueRows(left: string[], leftFrom: number, leftTo: number, right: string[], rightFrom: number, rightTo: number): AlignedRowPair[] {
  const leftCounts = new Map<string, number>();
  for (let i = leftFrom; i < leftTo; i++) {
    leftCounts.set(left[i], (leftCounts.get(left[i]) ?? 0) + 1);
  }

  const rightIndexes = new Map<string, number>();
  for (let i = rightFrom; i < rightTo; i++) {
    if (leftCounts.get(right[i]) === 1) {
      // -1 marks a row appearing more than once on the right, which can't be an anchor
      rightIndexes.set(right[i], rightIndexes.has(right[i]) ? -1 : i);
    }
  }

  const candidates: AlignedRowPair[] = [];
  for (let i = leftFrom; i < leftTo; i++) {
    const rightIndex = rightIndexes.get(left[i]);
    if (leftCounts.get(left[i]) === 1 && rightIndex !== undefined && rightIndex >= 0) {
      candidates.push({left: i, right: rightIndex});
    }
  }

  // Longest increasing subsequence of the right indexes (the left ones are increasing by construction)
  const previous = new Array<number>(candidates.length).fill(-1);
  const tails: number[] = [];
  candidates.forEach((candidate, index) => {
    let low = 0;
    let high = tails.length;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (candidates[tails[middle]].right < candidate.right) {
        low = middle + 1;
      } else {
        high = middle;
      }
    }
    previous[index] = low > 0 ? tails[low - 1] : -1;
    tails[low] = index;
  });

  const anchors: AlignedRowPair[] = [];
  for (let index = tails.length ? tails[tails.length - 1] : -1; index !== -1; index = previous[index]) {
    anchors.unshift(candidates[index]);
  }
  return anchors;
}

/**
 * @description
 * Pairs the rows of two arrays so equal rows share an index. Rows that have no counterpart are paired with
 * a blank row, and rows of a changed block are paired with each other so they show side by side.
 */
export function alignRows(left: string[], right: string[]): AlignedRowPair[] {
  const pairs: AlignedRowPair[] = [];
  const exactDiffDeadline = Date.now() + EXACT_DIFF_BUDGET_MS;

  const pushChanged = (leftFrom: number, leftTo: number, rightFrom: number, rightTo: number) => {
    const rows = Math.max(leftTo - leftFrom, rightTo - rightFrom);
    for (let i = 0; i < rows; i++) {
      pairs.push({
        left: leftFrom + i < leftTo ? leftFrom + i : undefined,
        right: rightFrom + i < rightTo ? rightFrom + i : undefined
      });
    }
  };

  // The minimal diff, or false when it turned out to be more expensive than maxEditLength allows
  const alignExactly = (leftFrom: number, leftTo: number, rightFrom: number, rightTo: number) => {
    const parts = Diff.diffArrays(left.slice(leftFrom, leftTo), right.slice(rightFrom, rightTo), {maxEditLength: EXACT_DIFF_MAX_EDIT_LENGTH});
    if (!parts) {
      return false;
    }
    let leftIndex = leftFrom;
    let rightIndex = rightFrom;
    let part = 0;
    while (part < parts.length) {
      if (!parts[part].added && !parts[part].removed) {
        for (let i = 0; i < parts[part].count; i++) {
          pairs.push({left: leftIndex + i, right: rightIndex + i});
        }
        leftIndex += parts[part].count;
        rightIndex += parts[part].count;
        part++;
      } else {
        // The removed and the added rows of the same block are shown side by side
        let removed = 0;
        let added = 0;
        while (part < parts.length && (parts[part].added || parts[part].removed)) {
          if (parts[part].removed) {
            removed += parts[part].count;
          } else {
            added += parts[part].count;
          }
          part++;
        }
        pushChanged(leftIndex, leftIndex + removed, rightIndex, rightIndex + added);
        leftIndex += removed;
        rightIndex += added;
      }
    }
    return true;
  };

  const align = (leftFrom: number, leftTo: number, rightFrom: number, rightTo: number, depth: number) => {
    // Equal rows at the edges of the window need no alignment
    while (leftFrom < leftTo && rightFrom < rightTo && left[leftFrom] === right[rightFrom]) {
      pairs.push({left: leftFrom++, right: rightFrom++});
    }
    const suffix: AlignedRowPair[] = [];
    while (leftTo > leftFrom && rightTo > rightFrom && left[leftTo - 1] === right[rightTo - 1]) {
      suffix.push({left: --leftTo, right: --rightTo});
    }

    const rows = (leftTo - leftFrom) + (rightTo - rightFrom);
    if (leftFrom === leftTo || rightFrom === rightTo) {
      // Rows on one side only
      pushChanged(leftFrom, leftTo, rightFrom, rightTo);
    } else if (rows > EXACT_DIFF_WINDOW_ROWS || !alignExactly(leftFrom, leftTo, rightFrom, rightTo)) {
      const anchors = depth < MAX_ANCHOR_DEPTH ? commonUniqueRows(left, leftFrom, leftTo, right, rightFrom, rightTo) : [];
      if (anchors.length) {
        let leftIndex = leftFrom;
        let rightIndex = rightFrom;
        anchors.forEach(anchor => {
          align(leftIndex, anchor.left, rightIndex, anchor.right, depth + 1);
          pairs.push(anchor);
          leftIndex = anchor.left + 1;
          rightIndex = anchor.right + 1;
        });
        align(leftIndex, leftTo, rightIndex, rightTo, depth + 1);
      } else if (!(rows <= EXACT_DIFF_FALLBACK_ROWS && Date.now() < exactDiffDeadline && alignExactly(leftFrom, leftTo, rightFrom, rightTo))) {
        // Repetitive content with no anchor to align on - show the whole window as changed
        pushChanged(leftFrom, leftTo, rightFrom, rightTo);
      }
    }

    for (let i = suffix.length - 1; i >= 0; i--) {
      pairs.push(suffix[i]);
    }
  };

  align(0, left.length, 0, right.length, 0);
  return pairs;
}


function convertnetworkDesign(networkDesign: string): any {
  if (!networkDesign) {
    return [];
  }
  if (typeof networkDesign !== 'string') {
    return networkDesign;
  }
  return networkDesign;
  // try {
  //   return hoconParser(networkDesign);
  // } catch (e) {
  //   console.log('Network design parsing error: ', e);
  //   return networkDesign;
  // }
}

interface UncommittedChangesSegment {
  // The `diff --git ...` header line, or null for the lines preceding it (a diff which isn't git formatted)
  file: string | null;
  lines: string[];
}

function splitUncommittedChanges(diff: string[]): UncommittedChangesSegment[] {
  return diff.reduce<UncommittedChangesSegment[]>((segments, line) => {
    if (line?.startsWith('diff --git')) {
      segments.push({file: line, lines: []});
    } else {
      if (segments.length === 0) {
        segments.push({file: null, lines: []});
      }
      segments[segments.length - 1].lines.push(line);
    }
    return segments;
  }, []);
}

function buildUncommittedChanges(segments: UncommittedChangesSegment[]): Record<string, string | string[]> {
  return segments.reduce<Record<string, string | string[]>>((acc, {file, lines}) => {
    if (file !== null) {
      acc[file] = lines;
    } else {
      lines.forEach((line, i) => {
        if (line?.startsWith('** Content is too large to display.')) {
          acc['a_hash_'] = line;
        } else {
          // Hope there won't be a million rows diff
          acc[`hash_${i.toString().padStart(6, '0')}`] = line;
        }
      });
    }
    return acc;
  }, {});
}

function convertUncommittedChanges(diff: string[]): Record<string, string | string[]> {
  if (!diff) {
    return {};
  }
  return Array.isArray(diff) ? buildUncommittedChanges(splitUncommittedChanges(diff)) : diff;
}

function convertHyperParams(hyperParams: Record<string, Record<string, any>>, originHyperParams: any): Record<string, Record<string, any>> {
  if (!hyperParams) {
    return {};
  }

  if (isParamsConverted(hyperParams)) {
    return hyperParams;
  }

  return Object.entries(hyperParams).reduce<Record<string, Record<string, any>>>((result, [sectionName, section]) => {
    result[sectionName] = Object.entries(section).reduce<Record<string, any>>((acc, [paramName, param]) => {
      const hasInOrigin = has(originHyperParams, `${sectionName}.${paramName}`);
      acc[(hasInOrigin ? ' ' : '') + paramName] = param.value;
      return acc;
    }, {});
    return result;
  }, {});
}

function convertConfiguration(confParams: Record<string, ConfigurationItem>, originConfParams: any): Record<string, string | string[]> {
  if (!confParams) {
    return {};
  }

  return Object.entries(confParams).reduce<Record<string, string | string[]>>((acc, [paramName, {value}]) => {
    const hasInOrigin = has(originConfParams.configuration, paramName);
    acc[(hasInOrigin ? ' ' : '') + paramName] = value ? value.split('\n') : undefined;
    return acc;
  }, {});
}

/**
 * @description Remove undefineds from the end to start util we have defined value
 * @example removeUndefinedFromBackwardUtilValue( [
 *                                                 [1,2,3,undefined,undefined,undefined],
 *                                                 [undefined,undefined,1]
 *                                                ]) =>
 *                                                      [[1,2,3], [undefined,undefined,1]]
 */
function removeUndefinedFromBackwardUtilValue<T extends unknown[]>(_values: T[]): T[] {
  return _values.map(newValue => {
    for (let i = newValue.length - 1; i >= 0; i--) {
      if (isUndefined(newValue[i])) {
        newValue.pop();
      } else {
        return newValue;
      }
    }
    return newValue;
  });
}

/**
 * @description
 * Aligns the rows of the compared tasks so equal rows share an index, padding the shorter side with blank
 * (undefined) rows. Every task is aligned to the rows aligned so far, base (first task) first.
 * @example compareArrayOfStrings([['a', 'b', 'c'], ['a', 'c']]) => [['a', 'b', 'c'], ['a', undefined, 'c']]
 */
export function compareArrayOfStrings<T extends string[][]>(values: T): T {
  const taskRows = values.map(rows => (rows ?? []).filter(row => !isUndefined(row)));
  if (taskRows.length < 2) {
    return taskRows as T;
  }

  // A row of the compare view per entry, holding the row of each task aligned so far
  let alignedRows: string[][] = taskRows[0].map(row => [row]);
  taskRows.slice(1).forEach((comparedRows, index) => {
    // Align to the row each entry represents - the base row, or the row of the first task that has one
    const rows = alignedRows.map(alignedRow => alignedRow.find(row => !isUndefined(row)));
    alignedRows = alignRows(rows, comparedRows).map(({left, right}) => {
      // Every index is paired once, so the aligned rows can be extended in place
      const alignedRow = isUndefined(left) ? new Array<string>(index + 1).fill(undefined) : alignedRows[left];
      alignedRow.push(isUndefined(right) ? undefined : comparedRows[right]);
      return alignedRow;
    });
  });

  return removeUndefinedFromBackwardUtilValue(values.map((_, index) => alignedRows.map(alignedRow => alignedRow[index]))) as T;
}

export function convertConfigurationFromExperiments<T extends IExperimentDetail[]>(experiments: T, originalExperiments: Record<string, IExperimentDetail>): T {
  const allKeys = new Set(experiments.map(experiment => Object.keys(experiment.configuration)).flat(1));
  allKeys.forEach(key => {
    const keyData = experiments.map(experiment => originalExperiments[experiment.id]?.configuration?.[key.trim()]?.value.split('\n') || []) || [];
    const keyValues = compareArrayOfStrings(keyData);
    experiments.forEach((experiment, index) => {
      if (` ${key}` in experiment.configuration) {
        experiment.configuration[` ${key}`] = keyValues[index] as any;
      } else {
        experiment.configuration[key] = keyValues[index] as any;
      }

    });
  });
  return experiments;
}

export function convertContainerScriptFromExperiments<T extends IExperimentDetail[]>(experiments: T, originalExperiments: Record<string, IExperimentDetail>): T {
  const data = experiments.map(experiment => originalExperiments[experiment.id]?.execution?.container?.setup_shell_script);
  const values = compareArrayOfStrings(data);
  experiments.forEach((experiment, index) => experiment.execution.container.setup_shell_script = values[index]);
  return experiments;
}

/**
 * @description
 * Aligns the uncommitted changes (diff) rows of the compared tasks, per changed file (or, for a diff which isn't
 * git formatted, over the whole content). Without it rows are compared by their index, so a single added/removed
 * row marks all the following identical rows as different.
 */
export function convertUncommittedChangesFromExperiments<T extends IExperimentDetail[]>(experiments: T, originalExperiments: Record<string, IExperimentDetail>): T {
  const segments = experiments.map(experiment => {
    const diff = originalExperiments[experiment.id]?.execution?.uncommitted_changes;
    return Array.isArray(diff) ? splitUncommittedChanges(diff) : null;
  });

  // Nothing to align against
  if (segments.filter(experimentSegments => experimentSegments).length < 2) {
    return experiments;
  }

  const files = Array.from(new Set(segments.flat().filter(segment => segment).map(({file}) => file)));
  files.forEach(file => {
    const fileSegments = segments.map(experimentSegments => experimentSegments?.find(segment => segment.file === file));
    const lines = fileSegments.map(segment => segment?.lines ?? []);
    const alignedLines = compareArrayOfStrings(lines);
    fileSegments.forEach((segment, index) => {
      if (segment) {
        segment.lines = alignedLines[index];
      }
    });
  });

  experiments.forEach((experiment, index) => {
    if (segments[index] && experiment.execution) {
      experiment.execution.uncommitted_changes = buildUncommittedChanges(segments[index]);
    }
  });
  return experiments;
}

interface CompareModelDesign {
  // The design text split into rows (an empty object when the model has no design), or its parsed tree
  design?: string[] | Record<string, unknown>;
  // The design parsed as HOCON, when it is
  designTree?: Record<string, unknown>;
}

/**
 * @description
 * Picks how the model design is shown in the Network tab of the model compare. When every compared design
 * is HOCON, each design becomes its parsed tree. Otherwise all of them stay plain rows: a tree compared
 * with rows can't be lined up. The rows are aligned, as they're otherwise compared by their index like any
 * other multi row value.
 */
export function convertDesignFromExperiments<T>(models: T[]): T[] {
  const withDesign = models.filter(model => Array.isArray((model as CompareModelDesign)?.design));
  const useTree = withDesign.length > 0 && withDesign.every(model => (model as CompareModelDesign).designTree !== undefined);
  models.forEach(model => {
    const modelDesign = model as CompareModelDesign;
    if (modelDesign && 'designTree' in modelDesign) {
      if (useTree && Array.isArray(modelDesign.design)) {
        modelDesign.design = modelDesign.designTree;
      }
      // Kept out of the compared keys
      delete modelDesign.designTree;
    }
  });
  if (useTree) {
    return models;
  }

  const design = models.map(model => {
    const modelDesign = (model as CompareModelDesign)?.design;
    return Array.isArray(modelDesign) ? modelDesign as string[] : null;
  });
  if (design.filter(rows => rows).length < 2) {
    return models;
  }

  const alignedDesign = compareArrayOfStrings(design.map(rows => rows ?? []));
  models.forEach((model, index) => {
    if (design[index]) {
      (model as CompareModelDesign).design = alignedDesign[index];
    }
  });
  return models;
}

export function convertNetworkDesignFromExperiments<T extends IExperimentDetail>(experiments: T[], originalExperiments: Record<string, IExperimentDetail>): T[] {
  const addValuesToNetworkDesign = (model: ' input models' | ' output models', key: string) => {
    const modelNetworkDesignData = experiments.map(experiment => {
      const values = (originalExperiments?.[experiment.id]?.artifacts?.[model] as Record<string, any>)?.[key]?.network_design ?? [];
      return Array.isArray(values) ? values : [];
    }) as string[][];

    const inputModelNetworkDesignValues = compareArrayOfStrings(modelNetworkDesignData);

    experiments.forEach((experiment, index) => {
      if (experiment.artifacts[model].hasOwnProperty(key)) {
        (experiment.artifacts[model] as Record<string, any>)[key].network_design = inputModelNetworkDesignValues[index];
      }
    });
    return experiments;
  };

  const inputModelKeys = Array.from(new Set(Object.values(originalExperiments).map(exp => [...Object.keys(exp.artifacts[' input models'])]).flat()));
  const outputModelKeys = Array.from(new Set(Object.values(originalExperiments).map(exp => [...Object.keys(exp.artifacts[' output models'])]).flat()));
  inputModelKeys.forEach(key => addValuesToNetworkDesign(' input models', key));
  outputModelKeys.forEach(key => addValuesToNetworkDesign(' output models', key));
  return experiments;
}

export function convertExperimentsArrays(experiment: any, origin: any, experiments: any, path = ''): IExperimentDetail {
  const convertedExperiment = {} as Record<string, any>;
  let counter = 9999;
  Object.keys(experiment).forEach((key: string) => {
      const newPath = `${path}.${key}`;
      switch (key) {
        case 'installed_packages':
          convertedExperiment[key] = convertInstalledPackages(experiment[key]);
          break;
        case 'network_design':
          convertedExperiment[key] = convertnetworkDesign(experiment[key]);
          break;
        case 'uncommitted_changes':
          convertedExperiment[key] = convertUncommittedChanges(experiment[key]);
          break;
        case 'tags':
          convertedExperiment[key] = experiment[key];
          break;
        case 'configuration':
          convertedExperiment[key] = convertConfiguration(experiment[key], origin) as Record<string, ConfigurationItem>;
          break;
        case 'setup_shell_script':
          convertedExperiment[key] = experiment[key];
          break;
        default:
          const alternativeConvertedExperiment = getAlternativeConvertedExperiment(newPath, experiment[key]);
          if (alternativeConvertedExperiment) {
            convertedExperiment[key] = alternativeConvertedExperiment;
          } else if (isObject(experiment[key]) && (!isArrayOrderNotImportant(experiment[key], key, experiments))) {
            let newKey = getDisplayTextForTitles(experiment[key], newPath) || key;

            // Makes base/origin rows first
            if (origin && Array.isArray(origin) && origin.map(item => getDisplayTextForTitles(item, newPath)).includes(newKey)) {
              newKey = `0${newKey}`;
            }
            convertedExperiment[newKey] = convertExperimentsArrays(experiment[key], origin ? origin[key] : null, experiments.map((exp: any) => exp ? exp[key] : null), newPath);
          } else if (isArrayOrderNotImportant(experiment[key], key, experiments)) {
            const hashedObj = {} as Record<string, any>;
            const currentIndex = path.split(/\.([0-9]+)$/)[1];
            experiment[key].forEach((item: any) => {
              let convertedItemHash = convertToHashItem(item, origin && (Array.isArray(origin) ? (origin.map((item: any) => item[key]) as any).flat() : origin[key]?.[currentIndex]), newPath);
              if (hashedObj[convertedItemHash]) {
                convertedItemHash = `${counter}${convertedItemHash}`;
                counter--;
              }
              if (isObject(item)) {
                hashedObj[convertedItemHash] =
                  convertExperimentsArrays(item, origin ? origin[key] : null, experiments.map((exp: any) => exp ? exp[key] : null), newPath);
              } else {
                hashedObj[convertedItemHash] = item;
              }
            });
            convertedExperiment[key] = hashedObj;
          } else {
            convertedExperiment[key] = experiment[key];
          }
      }
    }
  );
  return convertedExperiment as IExperimentDetail;
}

export function convertExperimentsArraysParams(experiment: any, origin: any): IExperimentDetail {
  return Object.keys(experiment).reduce((acc, key) => {
    (acc as Record<string, any>)[key] = key === 'hyperparams' ? convertHyperParams(experiment[key], origin.hyperparams) : experiment[key];
    return acc;
  }, {} as IExperimentDetail);
}

function abSort(obj: any) {
  return Object.keys(obj).sort(function (a, b) {
      return a.toLowerCase().localeCompare(b.toLowerCase());
    }
  );
}

function sortObject(obj: any, origin: any, parentKey: string) {
  const orderedObj = {} as Record<string, any>;
  abSort(obj).forEach(key => {
    if (isObject(obj[key]) || isArrayOrderNotImportant(obj[key], parentKey)) {
      orderedObj[key] = sortObject(obj[key], origin ? origin[key] : null, key);
    } else {
      orderedObj[key] = obj[key];
    }
  });
  return orderedObj;
}

export function isDetailsConverted(exp: any) {
  return exp.execution?.installed_packages && !Array.isArray(exp.execution?.installed_packages);
}

export function isParamsConverted(hyperparams: any) {
  const firstKey = hyperparams && Object.keys(hyperparams)[0];
  const firstParam = firstKey && Object.values(hyperparams[firstKey])[0];
  return typeof firstParam === 'string';
}

export function getAllKeysEmptyObject(jsons: any) {
  let obj = {};
  jsons.forEach((json: any) => obj = mergeWith(obj, json, customMergeStrategyForArrays));
  return sortObject(obj, jsons[0], '');
}

export function createDiffObjectScalars(AllKeysObject: any, originObject?: any, comparedObject?: any, metaTransformerFunction?: any, originPath?: any): TreeNode<TreeNodeJsonData>[] {
  return treeBuilderService.buildTreeFromJson<TreeNodeJsonData>(AllKeysObject, (data, key, path) => {

    const originData = path.length === 0 ? originObject : get(originObject, path);
    const comparedData = path.length === 0 ? comparedObject : get(comparedObject, path);
    const originPartial = get(originData, key);
    const comparedPartial = get(comparedData, key);
    const existOnOrigin = originData && has(originData, key);
    const existOnCompared = comparedData && has(comparedData, key);

    return {
      key,
      path,
      existOnOrigin,
      existOnCompared,
      value: comparedPartial,
      isValueEqualToOrigin: (existOnOrigin === existOnCompared) && isEqual(originPartial, comparedPartial),
      isArray: isArrayOrderNotImportant(comparedPartial, key),
      originPath,
      fullPath: originPath.concat(path).concat(key)
    };
  }, metaTransformerFunction || null, {comparedObject, originPath, originObject}).children;
}

/////// MODELS /////////

export function convertmodelsArrays(experiment: any, origin: any, experiments: any, path = ''): ModelDetail {
  const convertedModel = {} as Record<string, any>;
  let counter = 9999;
  Object.keys(experiment).forEach((key: string) => {
      const newPath = `${path}.${key}`;
      switch (key) {
        default:
          if (isObject(experiment[key]) && (!isArrayOrderNotImportant(experiment[key], key, experiments))) {
            let newKey = getDisplayTextForTitles(experiment[key], newPath) || key;

            // Makes base/origin rows first
            if (origin && Array.isArray(origin) && origin.map(item => getDisplayTextForTitles(item, newPath)).includes(newKey)) {
              newKey = `0${newKey}`;
            }
            convertedModel[newKey] = convertExperimentsArrays(experiment[key], origin ? origin[key] : null, experiments.map((exp: any) => exp ? exp[key] : null), newPath);
          } else if (isArrayOrderNotImportant(experiment[key], key, experiments)) {
            const hashedObj = {} as Record<string, any>;
            const currentIndex = path.split(/\.([0-9]+)$/)[1];
            experiment[key].forEach((item: any) => {
              let convertedItemHash = convertToHashItem(item, origin && (Array.isArray(origin) ? (origin.map((item: any) => item[key]) as any).flat() : origin[key]?.[currentIndex]), newPath);
              if (hashedObj[convertedItemHash]) {
                convertedItemHash = `${counter}${convertedItemHash}`;
                counter--;
              }
              if (isObject(item)) {
                hashedObj[convertedItemHash] =
                  convertExperimentsArrays(item, origin ? origin[key] : null, experiments.map((exp: any) => exp ? exp[key] : null), newPath);
              } else {
                hashedObj[convertedItemHash] = item;
              }
            });
            convertedModel[key] = hashedObj;
          } else {
            convertedModel[key] = experiment[key];
          }
      }
    }
  );
  return convertedModel as ModelDetail;
}
