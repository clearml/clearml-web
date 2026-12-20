import {HOCON_LIMITS, HoconFailureReason, HoconObject, parseHoconSafe} from './safe-hocon';

const tree = (text: string): HoconObject => {
  const result = parseHoconSafe(text);
  if ('value' in result) {
    return result.value;
  }
  throw new Error(`expected a tree, got ${result.reason} at ${result.offset}`);
};
const failure = (text: unknown, options?: Parameters<typeof parseHoconSafe>[1]) => {
  const result = parseHoconSafe(text, options);
  return 'reason' in result ? result.reason : 'ok';
};

/** Every object in the tree, objects inside arrays included */
function objectsOf(value: unknown, found: object[] = []): object[] {
  if (Array.isArray(value)) {
    value.forEach(item => objectsOf(item, found));
  } else if (typeof value === 'object' && value !== null) {
    found.push(value);
    Object.values(value).forEach(item => objectsOf(item, found));
  }
  return found;
}

describe('parseHoconSafe', () => {
  describe('what the SDK writes', () => {
    it('parses nested objects, scalars, arrays and objects in arrays, all scalars as text', () => {
      const value = tree([
        'model {',
        '  type = "resnet"',
        '  depth = 50',
        '  pretrained = true',
        '  dropout = 0.5',
        '  weights = null',
        '  lr = 1e-05',
        '  big = 1e+22',
        '}',
        'input_shape = [224, 224, 3]',
        'layers = [{',
        '    name = "conv1"',
        '    filters = 64',
        '  },',
        '  {',
        '    name = "fc"',
        '    units = 1000',
        '  }]',
        'empty {}',
        'none = []',
        'nested = [[1, 2], [3, 4]]',
      ].join('\n'));

      expect(value).toEqual({
        model: {type: 'resnet', depth: '50', pretrained: 'true', dropout: '0.5', weights: 'null', lr: '1e-05', big: '1e+22'},
        input_shape: ['224', '224', '3'],
        layers: [{name: 'conv1', filters: '64'}, {name: 'fc', units: '1000'}],
        empty: {}, none: [], nested: [['1', '2'], ['3', '4']],
      });
      objectsOf(value).forEach(object => expect(Object.getPrototypeOf(object)).toBeNull());
    });

    it('parses quoted keys, escapes, multi-line strings and keys with spaces', () => {
      const value = tree([
        '"a.b" = 1',
        '"1" = "x"',
        '"1.5" = "y"',
        'note = """line1',
        'line2"""',
        'q = "say \\"hi\\" \\\\ tab\\t"',
        'path = "C:\\\\x"',
        'url = "http://x/y?a=b#c"',
        'sp ace = 1',
        'dash-key_1 = "v"',
        'emptystr = ""',
        'nl = "\\n"',
      ].join('\n'));

      expect(value).toEqual({
        'a.b': '1', '1': 'x', '1.5': 'y', note: 'line1\nline2', q: 'say "hi" \\ tab\t', path: 'C:\\x',
        url: 'http://x/y?a=b#c', 'sp ace': '1', 'dash-key_1': 'v', emptystr: '', nl: '\n',
      });
    });

    it('parses a quoted key opening an object', () => {
      expect(tree('"a:b" {\n  c = 1\n}\nk = [1]')).toEqual({'a:b': {c: '1'}, k: ['1']});
    });

    it('parses a wrapped long array and quoted strings holding separators', () => {
      expect(tree('long = [0, 1, 2, 3,\n       24, 25]\nstrs = ["a b", "c,d", "e]f"]'))
        .toEqual({long: ['0', '1', '2', '3', '24', '25'], strs: ['a b', 'c,d', 'e]f']});
    });
  });

  describe('JSON', () => {
    it('parses a Keras model', () => {
      expect(tree('{"class_name": "Sequential", "config": {"name": "s", "layers": [{"class_name": "Dense", "config": {"units": 10, "activation": null}}]}, "keras_version": "2.4.0"}'))
        .toEqual({
          class_name: 'Sequential',
          config: {name: 's', layers: [{class_name: 'Dense', config: {units: '10', activation: 'null'}}]},
          keras_version: '2.4.0',
        });
    });

    it('parses pretty JSON with trailing commas', () => {
      expect(tree('{\n  "a": 1,\n  "b": [1, 2,\n   3],\n}')).toEqual({a: '1', b: ['1', '2', '3']});
    });
  });

  describe('hand-written HOCON', () => {
    it.each([
      ['comments', 'a = foo bar # c\nb = 1 // d\n// e', {a: 'foo bar', b: '1'}],
      ['comma separated fields', 'a = 1, b = 2', {a: '1', b: '2'}],
      ['objects merged by key', 'a { b = 1 }\na { c = 2 }\na.d = 3', {a: {b: '1', c: '2', d: '3'}}],
      ['dotted keys', 'a.b.c = 1', {a: {b: {c: '1'}}}],
      ['an object after a separator', 'a = { b : 1 }', {a: {b: '1'}}],
      ['a key named include', 'include = "x"', {include: 'x'}],
      ['an unknown escape kept as written', 'a = "re\\d"', {a: 're\\d'}],
      ['a unicode escape', 'a = "\\u00e9"', {a: 'é'}],
      ['quotes after a closing triple quote', 'a = """x""""', {a: 'x"'}],
      ['a leading byte order mark', '\uFEFFa = 1', {a: '1'}],
      ['Windows line ends', 'a = 1\r\nb = 2\r\n', {a: '1', b: '2'}],
      ['Python float text', 'inf = inf\nneg = -3\nf = 3.0', {inf: 'inf', neg: '-3', f: '3.0'}],
      ['a prototxt fragment without repeated fields', 'name: "LeNet"\nlayer {\n  name: "data"\n  type: MAX\n}',
        {name: 'LeNet', layer: {name: 'data', type: 'MAX'}}],
    ])('parses %s', (_name, text, expected) => {
      expect(tree(text)).toEqual(expected);
    });

    it('keeps substitutions as the text they are, never looking them up', () => {
      const value = tree('a = ${b}\nc = ${?d}/bin\ne = "${f}"');

      expect(value).toEqual({a: '${b}', c: '${?d}/bin', e: '${f}'});
      expect(Object.keys(value)).toEqual(['a', 'c', 'e']);
    });
  });

  describe('text that is shown as rows', () => {
    it.each<[string, unknown, HoconFailureReason]>([
      ['undefined', undefined, 'not-a-string'],
      ['null', null, 'not-a-string'],
      ['a number', 5, 'not-a-string'],
      ['an object', {}, 'not-a-string'],
      ['an empty string', '', 'empty'],
      ['only a comment', '   \n# c\n', 'empty'],
      ['an empty object', '{}', 'empty'],
      ['a bare word', 'resnet50', 'syntax'],
      ['prose', 'This is my model. It has 3 layers.', 'syntax'],
      ['prose with a separator', 'Note: use lr=0.1 for training', 'syntax'],
      ['YAML', 'model:\n  type: resnet', 'syntax'],
      ['a Python dict', '{\'a\': 1, \'b\': \'c d\'}', 'syntax'],
      ['a root array', '[1, 2, {\n  a = 1\n}]', 'syntax'],
      ['a root string', '"just a string"', 'syntax'],
      ['a root number', '42', 'syntax'],
      ['one line prototxt', 'layer { name: "x" type: "y" }', 'syntax'],
      ['prototxt with repeated layers', 'layer {\n  name: "a"\n}\nlayer {\n  name: "b"\n}', 'duplicate-key'],
      ['a repeated value', 'a = 1\na = 2', 'duplicate-key'],
      ['a value then an object', 'a = 1\na.b = 2', 'duplicate-key'],
      ['an array then an object', 'a = [1]\na { b = 1 }', 'duplicate-key'],
      ['+=', 'a += 1', 'syntax'],
      ['include', 'include "x.conf"\na = 1', 'syntax'],
      ['include url', 'include url("http://x")', 'syntax'],
      ['include file', 'include file("/etc/passwd")', 'syntax'],
      ['a double comma', 'a = 1,, b = 2', 'syntax'],
      ['a leading comma in an array', 'a = [,1]', 'syntax'],
      ['a double comma in an array', 'a = [1,,2]', 'syntax'],
      ['text after a quoted value', 'a = "x" y', 'syntax'],
      ['text after an object', 'a = {b = 1} c', 'syntax'],
      ['a missing value', 'a = ', 'syntax'],
      ['an unclosed array', 'a = [1, 2', 'syntax'],
      ['an unclosed object', 'a { b = 1', 'syntax'],
      ['a stray closer', 'a = 1 }', 'syntax'],
      ['text after the root object', '{a = 1} x', 'syntax'],
      ['an empty key', '"" = 1', 'syntax'],
      ['an empty dotted part', 'a..b = 1', 'syntax'],
      ['a leading dot', '.a = 1', 'syntax'],
      ['a trailing dot', 'a. = 1', 'syntax'],
      ['an unterminated string', 'a = "unterminated', 'syntax'],
      ['an unterminated triple quoted string', 'a = """unterminated', 'syntax'],
      ['a bad unicode escape', 'a = "bad \\u12G4"', 'syntax'],
      ['a backslash at the end', 'a = "x\\', 'syntax'],
      ['a second separator', 'a = b = c', 'syntax'],
      ['a lone $', 'a = $x', 'syntax'],
      ['an unclosed substitution', 'a = ${x', 'syntax'],
      ['a triple quote inside triple quotes', 'tq = """has """ and\nnewline"""', 'syntax'],
    ])('%s', (_name, text, reason) => {
      expect(failure(text)).toBe(reason);
    });

    it('rejects the keys the caller refuses', () => {
      expect(failure('x { dataDictionary = 1 }', {rejectKey: key => key === 'dataDictionary'})).toBe('rejected-key');
    });

    it('turns an exception into a failure', () => {
      expect(failure('a = 1', {rejectKey: () => { throw new Error('boom'); }})).toBe('internal');
    });

    it('returns no part of a tree when one line is wrong', () => {
      const text = Array.from({length: 1000}, (_, i) => `k${i} = ${i}`).join('\n') + '\nthis line is wrong';

      expect(parseHoconSafe(text)).toEqual({ok: false, reason: 'syntax', offset: expect.any(Number)});
    });
  });

  describe('security', () => {
    const marker = '__modelDesignPayloadRan';
    let prototypeNames: string[];

    beforeEach(() => {
      prototypeNames = Object.getOwnPropertyNames(Object.prototype);
    });

    afterEach(() => {
      expect((globalThis as Record<string, unknown>)[marker]).toBeUndefined();
      expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
      expect(Object.prototype.hasOwnProperty.call(Object.prototype, 'polluted')).toBe(false);
      expect(Object.getOwnPropertyNames(Object.prototype)).toEqual(prototypeNames);
    });

    // The security report's payload (DAG-21445), and variants
    it.each([
      `layers = 3\nnote = """\${layers;globalThis.${marker} = true}"""`,
      `layers = 3\nnote = \${layers;globalThis.${marker} = true}`,
    ])('keeps a substitution holding code as text: %s', text => {
      expect(tree(text)).toEqual({layers: '3', note: `\${layers;globalThis.${marker} = true}`});
    });

    it.each([
      `a = \${constructor.constructor("globalThis.${marker} = 1")()}`,
      'a = ${a]}',
      `a = \${?constructor.constructor("globalThis.${marker} = 1")()}`,
    ])('never runs a substitution: %s', text => {
      const result = parseHoconSafe(text);

      expect('value' in result ? Object.values(result.value) : []).toEqual('value' in result ? [text.slice(4)] : []);
    });

    it.each([
      ['__proto__.polluted = 1'],
      ['"__proto__" { polluted = 1 }'],
      ['a.__proto__.polluted = 1'],
      ['a = [{"__proto__" = {polluted = 1}}]'],
      ['{"__proto__": {"polluted": 1}}'],
      ['"\\u005f\\u005fproto\\u005f\\u005f" { polluted = 1 }'],
      ['a { b = 1 }\na { __proto__ { c = 1 } }'],
    ])('rejects a __proto__ key: %s', text => {
      expect(failure(text)).toBe('rejected-key');
    });

    it('keeps constructor and prototype as ordinary keys', () => {
      const value = tree('constructor.prototype.polluted = 1');

      expect(value).toEqual({constructor: {prototype: {polluted: '1'}}});
      objectsOf(value).forEach(object => expect(Object.getPrototypeOf(object)).toBeNull());
    });

    it('keeps the names of Object.prototype members as own keys', () => {
      const value = tree('toString = x\nhasOwnProperty = 1\nvalueOf { a = 1 }');

      expect(Object.keys(value)).toEqual(['toString', 'hasOwnProperty', 'valueOf']);
      expect(value['toString']).toBe('x');
    });

    it('keeps markup as data', () => {
      expect(tree('a = "<img src=x onerror=alert(1)>"\n"<script>" = 1'))
        .toEqual({a: '<img src=x onerror=alert(1)>', '<script>': '1'});
    });
  });

  describe('limits', () => {
    const nested = (levels: number) => 'a {'.repeat(levels) + 'x = 1' + '}'.repeat(levels);

    it('parses 31 nested objects and stops at 33', () => {
      expect(failure(nested(31))).toBe('ok');
      expect(failure(nested(33))).toBe('limit');
    });

    it.each([
      ['100,000 nested objects', 'a {'.repeat(100_000)],
      ['100,000 nested arrays', 'a = ' + '['.repeat(100_000)],
      ['5,000 dotted parts', Array.from({length: 5000}, (_, i) => `k${i}`).join('.') + ' = 1'],
    ])('stops %s without running out of stack', (_name, text) => {
      expect(failure(text)).toBe('limit');
    });

    it('refuses an input over the size limit without reading it', () => {
      expect(failure('a'.repeat(HOCON_LIMITS.maxInputLength + 1))).toBe('too-large');
    });

    it('limits the number of nodes', () => {
      const fields = (count: number) => Array.from({length: count}, (_, i) => `k${i} = 1`).join('\n');

      expect(failure(fields(49_000))).toBe('ok');
      expect(failure(fields(50_001))).toBe('limit');
    });

    it('limits the key length', () => {
      expect(failure(`${'k'.repeat(256)} = 1`)).toBe('ok');
      expect(failure(`${'k'.repeat(257)} = 1`)).toBe('limit');
    });

    it('limits the total length of the paths', () => {
      const leaves = Array.from({length: 1000}, (_, i) => `l${i} = 1`).join('\n');
      const keys = Array.from({length: 30}, (_, i) => `${i}`.padEnd(250, 'k'));

      expect(failure(keys.map(key => `${key} {`).join('\n') + '\n' + leaves + '\n' + '}'.repeat(30))).toBe('limit');
    });

    it.each([
      ['a long run of backslashes', 'a = "' + '\\'.repeat(1_000_000) + '"'],
      ['a long run of $', 'a = ' + '$'.repeat(900_000)],
      ['a long run of quotes', '"'.repeat(1_000_000)],
      ['a long run of unclosed substitutions', 'a = ' + '${'.repeat(400_000)],
      ['a long line of substitutions', 'a = ' + '${x}'.repeat(250_000) + '\n'],
      ['1 MB of fields', Array.from({length: 40_000}, (_, i) => `key_${i} = "value ${i}"`).join('\n').slice(0, HOCON_LIMITS.maxInputLength)],
    ])('reads %s in linear time', (_name, text) => {
      const start = performance.now();
      parseHoconSafe(text);

      expect(performance.now() - start).toBeLessThan(200);
    });
  });

  it('returns a new tree each time', () => {
    const first = tree('a { b = 1 }');
    const second = tree('a { b = 1 }');

    expect(second).toEqual(first);
    expect(second).not.toBe(first);
    (first['a'] as HoconObject)['b'] = 'changed';
    expect((second['a'] as HoconObject)['b']).toBe('1');
  });
});
