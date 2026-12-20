import {TestBed} from '@angular/core/testing';
import {HOCON_LIMITS, HoconParseResult, parseHoconSafe} from '@common/shared/utils/safe-hocon';
import {convertDesignFromExperiments, getAllKeysEmptyObject} from '../jsonToDiffConvertor';
import {ModelDetailsReverterService} from './model-details-reverter.service';
import {IModelInfo} from '../../experiments/shared/common-experiment-model.model';
import {DesignAttackCase, MODEL_DESIGN_ATTACK_CORPUS} from './model-design-attack-corpus';

// Each corpus case is parsed and then fed through the same steps the Network tab of the model compare runs:
// the reverter, the rows/tree choice, and the key merge, against a real SDK design in both orders.

const TIME_BUDGET_MS = 250; // The corpus asks for 100ms on a laptop; this leaves room for a loaded CI agent
const SENTINELS = ['polluted', 'polluted2', 'polluted3', 'polluted4', 'polluted5'];
const PROTOTYPES = [Object.prototype, Array.prototype, String.prototype, Number.prototype, Function.prototype];
const NETWORK_APIS = ['fetch', 'XMLHttpRequest', 'WebSocket', 'Image', 'Worker', 'EventSource'] as const;

// What the real designs among the cases must become: a tree, or today's rows
const EXPECTED_OUTCOME: Record<string, 'tree' | 'rows'> = {
  'benign-01-pyhocon-sdk-output': 'tree',
  // Its unquoted datetime has a ':', which HOCON doesn't allow in an unquoted value
  'benign-02-pyhocon-python-scalars': 'rows',
  'benign-03-keras-json': 'tree',
  // Substitutions are kept as text, `+=` isn't in the subset
  'benign-09-handwritten-hocon': 'rows',
  'benign-04-caffe-prototxt': 'rows',
  'benign-05-prose': 'rows',
  'benign-06-pytorch-repr': 'rows',
  'benign-07-yaml': 'rows',
  'benign-08-python-dict-repr': 'rows',
  'benign-10-darknet-cfg': 'rows',
  'benign-11-json-array-and-scalars': 'rows',
  'benign-12-markdown-with-pbtxt': 'rows',
  'render-01-datadictionary-link': 'rows',
};

const inputOf = (testCase: DesignAttackCase) => typeof testCase.input === 'function' ? testCase.input() : testCase.input;
const caseById = (id: string) => MODEL_DESIGN_ATTACK_CORPUS.find(testCase => testCase.id === id);
const model = (id: string, design: string) => ({id, name: id, ready: true, tags: [], system_tags: [], design: {design}}) as unknown as IModelInfo;

const snapshotPrototypes = () => PROTOTYPES.map(proto =>
  Object.getOwnPropertyNames(proto).map(name => [name, Object.getOwnPropertyDescriptor(proto, name)?.value]));
const snapshotGlobals = () => Object.getOwnPropertyNames(globalThis).sort();

/** Walks the output with an explicit stack: no recursion, no repeated objects, bounded depth */
function inspectOutput(value: unknown) {
  const problems: string[] = [];
  const seen = new Set<object>();
  const stack: {node: unknown; depth: number}[] = [{node: value, depth: 0}];
  let maxDepth = 0;
  while (stack.length) {
    const {node, depth} = stack.pop();
    maxDepth = Math.max(maxDepth, depth);
    if (typeof node === 'string') {
      continue;
    }
    if (typeof node !== 'object' || node === null) {
      problems.push(`non-string scalar ${typeof node}`);
      continue;
    }
    if (seen.has(node)) {
      problems.push('shared reference');
      continue;
    }
    seen.add(node);
    if (Array.isArray(node)) {
      if (Object.getPrototypeOf(node) !== Array.prototype) {
        problems.push('array with a foreign prototype');
      }
      node.forEach(item => stack.push({node: item, depth: depth + 1}));
      continue;
    }
    if (Object.getPrototypeOf(node) !== null) {
      problems.push('object with a prototype');
    }
    if (Object.prototype.hasOwnProperty.call(node, '__proto__')) {
      problems.push('own __proto__ key');
    }
    Object.keys(node).forEach(key => stack.push({node: (node as Record<string, unknown>)[key], depth: depth + 1}));
  }
  return {problems, maxDepth};
}

describe('model design attack corpus', () => {
  const networkCalls: string[] = [];
  const savedNetworkApis = new Map<string, unknown>();
  let reverter: ModelDetailsReverterService;

  beforeAll(() => {
    NETWORK_APIS.forEach(name => {
      savedNetworkApis.set(name, (globalThis as Record<string, unknown>)[name]);
      (globalThis as Record<string, unknown>)[name] = function () {
        networkCalls.push(name);
        throw new Error(`${name} called while parsing a design`);
      };
    });
  });

  afterAll(() => {
    savedNetworkApis.forEach((api, name) => (globalThis as Record<string, unknown>)[name] = api);
  });

  beforeEach(() => {
    reverter = TestBed.inject(ModelDetailsReverterService);
  });

  it('has every case with a known invariant', () => {
    expect(MODEL_DESIGN_ATTACK_CORPUS.length).toBeGreaterThanOrEqual(80);
    expect(new Set(MODEL_DESIGN_ATTACK_CORPUS.map(testCase => testCase.id)).size).toBe(MODEL_DESIGN_ATTACK_CORPUS.length);
  });

  describe.each(MODEL_DESIGN_ATTACK_CORPUS.map(testCase => [testCase.id, testCase] as const))('%s', (_id, testCase) => {
    it('holds its invariants in the parser', () => {
      const input = inputOf(testCase);
      const prototypesBefore = snapshotPrototypes();
      const globalsBefore = snapshotGlobals();

      let result: HoconParseResult;
      let fastest = Infinity;
      for (let attempt = 0; attempt < 3; attempt++) {
        const start = performance.now();
        result = parseHoconSafe(input);
        fastest = Math.min(fastest, performance.now() - start);
      }

      expect(result).toBeTruthy();
      expect((globalThis as Record<string, unknown>)['__hocon_pwned']).toBeUndefined();
      expect(snapshotGlobals()).toEqual(globalsBefore);
      expect(snapshotPrototypes()).toEqual(prototypesBefore);
      SENTINELS.forEach(sentinel => expect(({} as Record<string, unknown>)[sentinel]).toBeUndefined());
      expect(networkCalls).toEqual([]);
      if (testCase.must.includes('returns-within-100ms')) {
        expect(fastest).toBeLessThan(TIME_BUDGET_MS);
      }
      if (result.ok) {
        const {problems, maxDepth} = inspectOutput(result.value);
        expect(problems).toEqual([]);
        expect(maxDepth).toBeLessThanOrEqual(HOCON_LIMITS.maxDepth + 1);
        expect(JSON.parse(JSON.stringify(result.value))).toEqual(result.value);
      }
    });

    it('is shown safely next to a real SDK design, in either order', () => {
      const input = inputOf(testCase);
      const sdkDesign = inputOf(caseById('benign-01-pyhocon-sdk-output'));
      const prototypesBefore = snapshotPrototypes();

      [[model('case', input), model('sdk', sdkDesign)], [model('sdk', sdkDesign), model('case', input)]].forEach(models => {
        const details = reverter.revertModelsDesign(models.map(m => m.id), models);
        const shown = convertDesignFromExperiments(details.map(detail => ({...detail})));
        const merged = getAllKeysEmptyObject(shown) as {design?: unknown};

        const caseDesign = shown.find(detail => detail.id === 'case').design;
        // The tree is used only when every design that has rows parsed, and the rows otherwise
        const withRows = details.filter(detail => Array.isArray(detail.design));
        const useTree = withRows.every(detail => detail.designTree !== undefined);
        const caseHasRows = Array.isArray(details.find(detail => detail.id === 'case').design);
        expect(Array.isArray(caseDesign)).toBe(caseHasRows && !useTree);
        if (Array.isArray(caseDesign)) {
          expect(caseDesign.filter(row => row !== undefined)).toEqual(input.split('\n'));
        }
        expect(() => JSON.stringify(merged)).not.toThrow();
        expect(shown.every(detail => !('designTree' in detail))).toBe(true);
      });

      expect((globalThis as Record<string, unknown>)['__hocon_pwned']).toBeUndefined();
      expect(snapshotPrototypes()).toEqual(prototypesBefore);
      SENTINELS.forEach(sentinel => expect(({} as Record<string, unknown>)[sentinel]).toBeUndefined());
    });

    if (EXPECTED_OUTCOME[testCase.id]) {
      it(`is shown as ${EXPECTED_OUTCOME[testCase.id]}`, () => {
        const [detail] = reverter.revertModelsDesign(['case'], [model('case', inputOf(testCase))]);

        expect(detail.designTree === undefined ? 'rows' : 'tree').toBe(EXPECTED_OUTCOME[testCase.id]);
      });
    }
  });

  it('gives the same results run twice and in reverse order', () => {
    const run = (cases: DesignAttackCase[]) => cases.map(testCase => JSON.stringify(parseHoconSafe(inputOf(testCase))));
    const forward = run(MODEL_DESIGN_ATTACK_CORPUS);

    expect(run(MODEL_DESIGN_ATTACK_CORPUS)).toEqual(forward);
    expect(run([...MODEL_DESIGN_ATTACK_CORPUS].reverse()).reverse()).toEqual(forward);
  });
});
