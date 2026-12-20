import {describe, expect, it} from 'vitest';
import {
  compareArrayOfStrings,
  convertDesignFromExperiments,
  convertExperimentsArrays,
  convertUncommittedChangesFromExperiments,
  getAllKeysEmptyObject
} from './jsonToDiffConvertor';
import {get, has} from 'lodash-es';
import {parseHoconSafe} from '@common/shared/utils/safe-hocon';
import {IExperimentDetail} from '~/features/experiments-compare/experiments-compare-models';

const buildExperiment = (id: string, diff: string[]) => ({
  id,
  execution: {uncommitted_changes: diff}
} as unknown as IExperimentDetail);

const convert = (originals: IExperimentDetail[]) => {
  const originalExperiments = originals.reduce((acc, exp) => {
    acc[exp.id] = exp;
    return acc;
  }, {} as Record<string, IExperimentDetail>);
  const experiments = originals.map(experiment => convertExperimentsArrays(experiment, originals[0], originals));
  return convertUncommittedChangesFromExperiments(experiments, originalExperiments)
    .map(experiment => experiment.execution.uncommitted_changes);
};

describe('compareArrayOfStrings', () => {
  // Aligning may only add blank rows - every row of every task is kept, in its original order
  const expectRowsKept = (values: string[][], aligned: string[][]) => {
    expect(aligned.length).toBe(values.length);
    aligned.forEach((rows, index) => expect(rows.filter(row => row !== undefined)).toEqual(values[index]));
  };

  it('leaves identical rows untouched', () => {
    const rows = ['a', 'b', 'c'];
    expect(compareArrayOfStrings([[...rows], [...rows]])).toEqual([rows, rows]);
  });

  it('pads a removed row so the rows below it stay aligned', () => {
    expect(compareArrayOfStrings([
      ['a', 'b', 'c', 'd'],
      ['a', 'c', 'd'],
    ])).toEqual([
      ['a', 'b', 'c', 'd'],
      ['a', undefined, 'c', 'd'],
    ]);
  });

  it('shows changed rows side by side', () => {
    expect(compareArrayOfStrings([
      ['a', 'b', 'c'],
      ['a', 'B', 'c'],
    ])).toEqual([
      ['a', 'b', 'c'],
      ['a', 'B', 'c'],
    ]);
  });

  it('aligns rows of more than two tasks', () => {
    const values = [
      ['a', 'b', 'c', 'd'],
      ['a', 'c', 'd'],
      ['a', 'b', 'd'],
    ];
    const aligned = compareArrayOfStrings(values.map(rows => [...rows]));

    expectRowsKept(values, aligned);
    // 'a' and 'd' are shared by all three, 'b' and 'c' are each missing from one task
    expect(aligned[0][0]).toBe('a');
    expect(aligned[1][0]).toBe('a');
    expect(aligned[2][0]).toBe('a');
    aligned.forEach(rows => expect(rows[rows.length - 1]).toBe('d'));
    const bIndex = aligned[0].indexOf('b');
    expect(aligned[1][bIndex]).toBeUndefined();
    expect(aligned[2][bIndex]).toBe('b');
  });

  it('handles a task with no rows at all', () => {
    expect(compareArrayOfStrings([['a', 'b'], []])).toEqual([['a', 'b'], []]);
    expect(compareArrayOfStrings([[], ['a', 'b']])).toEqual([[], ['a', 'b']]);
  });

  it('keeps all rows when the two sides have nothing in common', () => {
    const values = [['a', 'b', 'c'], ['x', 'y']];
    const aligned = compareArrayOfStrings(values.map(rows => [...rows]));

    expectRowsKept(values, aligned);
    expect(aligned[0]).toEqual(['a', 'b', 'c']);
    expect(aligned[1]).toEqual(['x', 'y']);
  });

  it('aligns rows already holding blank rows from a previous alignment', () => {
    expect(compareArrayOfStrings([
      ['a', undefined, 'c'],
      ['a', 'c'],
    ])).toEqual([
      ['a', 'c'],
      ['a', 'c'],
    ]);
  });

  // DAG-8375: the row count used to be capped (MAX_ROWS_FOR_SMART_COMPARE_ARRAYS) because the plain Myers
  // diff costs O((n + m) * d) - this input took ~33s before the rows were anchored.
  it('aligns tens of thousands of rows of very different content', () => {
    const rows = 20000;
    const base = Array.from({length: rows}, (_, i) => `row ${i} value ${i * 3}`);
    const compared = base.map((row, i) => (i % 2 ? row : `${row} changed`));

    const started = performance.now();
    const aligned = compareArrayOfStrings([[...base], [...compared]]);
    const took = performance.now() - started;

    expectRowsKept([base, compared], aligned);
    // Every unchanged row (the odd ones) ends up on the same index on both sides
    expect(aligned[0].filter((row, i) => row !== undefined && row === aligned[1][i]).length).toBe(rows / 2);
    expect(took).toBeLessThan(5000);
  }, 30000);
});

describe('convertUncommittedChangesFromExperiments', () => {
  it('aligns the rows following a changed row, per changed file', () => {
    const file = 'diff --git a/main.py b/main.py';
    const [base, compared] = convert([
      buildExperiment('base', [file, 'index aaa..bbb 100644', 'unique to base', 'same 1', 'same 2']),
      buildExperiment('compared', [file, 'index aaa..ccc 100644', 'same 1', 'same 2']),
    ]);

    // 'unique to base' gets an empty row in the compared task, so the identical rows stay on the same index
    expect(base[file]).toEqual(['index aaa..bbb 100644', 'unique to base', 'same 1', 'same 2']);
    expect(compared[file]).toEqual(['index aaa..ccc 100644', undefined, 'same 1', 'same 2']);
  });

  it('aligns each file separately and keeps files existing on a single task', () => {
    const shared = 'diff --git a/shared.py b/shared.py';
    const onlyBase = 'diff --git a/only-base.py b/only-base.py';
    const [base, compared] = convert([
      buildExperiment('base', [onlyBase, 'a', 'b', shared, 'added row', 'same']),
      buildExperiment('compared', [shared, 'same']),
    ]);

    expect(base[onlyBase]).toEqual(['a', 'b']);
    expect(compared[onlyBase]).toBeUndefined();
    expect(base[shared]).toEqual(['added row', 'same']);
    expect(compared[shared]).toEqual([undefined, 'same']);
  });

  it('aligns a diff which is not git formatted', () => {
    const [base, compared] = convert([
      buildExperiment('base', ['cell 1', 'added cell', 'cell 2']),
      buildExperiment('compared', ['cell 1', 'cell 2']),
    ]);

    expect(base).toEqual({hash_000000: 'cell 1', hash_000001: 'added cell', hash_000002: 'cell 2'});
    expect(compared).toEqual({hash_000000: 'cell 1', hash_000001: undefined, hash_000002: 'cell 2'});
  });

  it('leaves the "content is too large" placeholder as is', () => {
    const [base, compared] = convert([
      buildExperiment('base', ['** Content is too large to display. Hash: 1234']),
      buildExperiment('compared', ['** Content is too large to display. Hash: 5678']),
    ]);

    expect(base).toEqual({a_hash_: '** Content is too large to display. Hash: 1234'});
    expect(compared).toEqual({a_hash_: '** Content is too large to display. Hash: 5678'});
  });

  it('does not touch tasks without uncommitted changes', () => {
    const file = 'diff --git a/main.py b/main.py';
    const [base, compared] = convert([
      buildExperiment('base', [file, 'a']),
      buildExperiment('compared', undefined),
    ]);

    expect(base[file]).toEqual(['a']);
    expect(compared).toEqual({});
  });
});

// DAG-20366: the model design (the Network tab of the model compare) is shown as plain rows, and those rows
// were compared by index without being aligned first
describe('convertDesignFromExperiments', () => {
  const alignDesign = (...models: {id: string; design?: unknown}[]) => convertDesignFromExperiments(models);

  it('aligns the design rows of the compared models', () => {
    const models = alignDesign(
      {id: 'base', design: ['layer 1', 'dropout', 'layer 2', 'layer 3']},
      {id: 'compared', design: ['layer 1', 'layer 2', 'layer 3']},
    );

    expect(models[0].design).toEqual(['layer 1', 'dropout', 'layer 2', 'layer 3']);
    expect(models[1].design).toEqual(['layer 1', undefined, 'layer 2', 'layer 3']);
  });

  it('leaves a design parsed into an object alone', () => {
    const design = {layers: {input: '32'}};
    const models = alignDesign({id: 'base', design}, {id: 'compared', design: {layers: {input: '64'}}});

    expect(models[0].design).toBe(design);
  });

  it('leaves a single model, and models without a design, alone', () => {
    const design = ['layer 1', 'layer 2'];

    expect(alignDesign({id: 'base', design})[0].design).toBe(design);
    expect(alignDesign({id: 'base', design}, {id: 'compared'})[0].design).toBe(design);
  });

  it('does not change the rows it was given', () => {
    const base = ['layer 1', 'dropout', 'layer 2'];
    const compared = ['layer 1', 'layer 2'];
    alignDesign({id: 'base', design: base}, {id: 'compared', design: compared});

    expect(base).toEqual(['layer 1', 'dropout', 'layer 2']);
    expect(compared).toEqual(['layer 1', 'layer 2']);
  });
});

// DAG-21445: a model design that is HOCON is shown as its parsed tree, as long as every compared design is
describe('convertDesignFromExperiments with parsed designs', () => {
  const parsed = (text: string) => {
    const result = parseHoconSafe(text);
    return result.ok ? result.value : undefined;
  };
  const withTree = (id: string, text: string) => ({id, design: text.split('\n'), designTree: parsed(text)});

  it('shows every design as its tree when all of them parsed', () => {
    const models = convertDesignFromExperiments([withTree('base', 'a = 1'), withTree('compared', 'a = 2')]);

    expect(models.map(model => model.design)).toEqual([{a: '1'}, {a: '2'}]);
    expect(models.every(model => !('designTree' in model))).toBe(true);
  });

  it('shows every design as rows when one of them did not parse', () => {
    const models = convertDesignFromExperiments([withTree('base', 'a = 1'), withTree('compared', 'plain text\na = 1')]);

    expect(models.map(model => model.design)).toEqual([[undefined, 'a = 1'], ['plain text', 'a = 1']]);
    expect(models.every(model => !('designTree' in model))).toBe(true);
  });

  it('shows the trees next to a model without a design', () => {
    const models = convertDesignFromExperiments([withTree('base', 'a = 1'), {id: 'empty', design: {}, designTree: undefined}]);

    expect(models.map(model => model.design)).toEqual([{a: '1'}, {}]);
  });

  it('merges parsed designs without reading Object.prototype members', () => {
    const prototypeNames = Object.getOwnPropertyNames(Object.prototype);
    const models = convertDesignFromExperiments([
      withTree('base', 'constructor = "X"\ntoString { valueOf = 2 }\nmix { x = 1 }\narr = [1, 2, 3]'),
      withTree('compared', 'mix = 5\narr = [1, 9]'),
    ]);
    const merged = getAllKeysEmptyObject(models) as {design: Record<string, unknown>};

    expect(Object.keys(merged.design).sort()).toEqual(['arr', 'constructor', 'mix', 'toString']);
    expect(get(models[1], ['design', 'toString'])).toBeUndefined();
    expect(has(models[1], ['design', 'constructor'])).toBe(false);
    expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(prototypeNames);
  });
});

// DAG-21445: lodash reads an object's `length` key as an array's length when it merges the two
describe('getAllKeysEmptyObject with an array and an object holding length', () => {
  it.each([-1, 1.5, 'x', 0, 4294967295])('merges an array with {length: %s} in either order', length => {
    const array = {id: 'a', design: {layers: ['conv', 'fc']}};
    const object = {id: 'b', design: {layers: {length, extra: 'y'}}};

    [[array, object], [object, array]].forEach(models => {
      const merged = getAllKeysEmptyObject(models) as {design: {layers: Record<string, unknown>}};

      expect(Object.keys(merged.design.layers).sort()).toEqual(['0', '1', 'extra', 'length']);
    });
  });

  it('still merges rows with a model that has no design', () => {
    const merged = getAllKeysEmptyObject([{id: 'a', design: ['x', 'y']}, {id: 'b', design: {}}]) as {design: Record<string, unknown>};

    expect(merged.design).toEqual({0: 'x', 1: 'y'});
  });
});
