/**
 * @description
 * A strict HOCON subset parser for text any user can write, such as a model's design. It only builds data:
 * `${...}` substitutions and `include` are never resolved, nothing is evaluated, nothing is fetched, and the
 * result is made of null-prototype objects, arrays and strings, so no key can reach an object's prototype.
 * Anything outside the subset, or over the limits, is a failure; the caller then shows the text as it is.
 *
 * The subset is what the ClearML SDK writes (pyhocon's `to_hocon`), JSON, and common hand-written HOCON.
 * Scalars are kept as the text they were written as (`50`, `true` and `null` are strings), since the result
 * is displayed and compared, never computed with.
 *
 * This module has no imports and must stay free of eval, Function, regular expressions and any I/O.
 */

/** A parsed value. Scalars are always strings: the unquoted text, or the decoded content of a quoted string. */
export type HoconValue = string | HoconObject | HoconValue[];

/** Always a null-prototype object at runtime. Keys are own, enumerable, in first-seen order. */
export interface HoconObject {
  [key: string]: HoconValue;
}

export type HoconFailureReason =
  | 'not-a-string'   // the input is not a string
  | 'too-large'      // the input is longer than maxInputLength
  | 'empty'          // nothing but whitespace and comments, or an object with no keys
  | 'syntax'         // outside the supported subset (includes +=, include, a root array and a root scalar)
  | 'duplicate-key'  // a key defined twice, other than an object merged into an object
  | 'rejected-key'   // __proto__, or a key refused by options.rejectKey
  | 'limit'          // depth, node count, key length or path budget exceeded
  | 'internal';      // an unexpected exception, caught

export type HoconParseResult =
  | {ok: true; value: HoconObject}
  | {ok: false; reason: HoconFailureReason; offset?: number};

export interface HoconParseOptions {
  /** Keys the caller's consumers can't represent. Called once per key. `__proto__` is always rejected. */
  rejectKey?: (key: string) => boolean;
}

export const HOCON_LIMITS = {
  maxInputLength: 1_048_576,
  // Object, array and dotted key nesting together. Every consumer of the result recurses over it
  maxDepth: 32,
  // Every key, array element and object created for a dotted key
  maxNodes: 50_000,
  maxKeyLength: 256,
  // The sum of all the nodes' path lengths: the compare tree keeps a joined path string per node
  maxPathChars: 4_000_000,
} as const;

// The path length an array index adds, standing in for the index's digits and separator
const ARRAY_INDEX_PATH_CHARS = 6;
// End an unquoted key: HOCON's forbidden characters, the path separator, and `'` (so Python dicts aren't HOCON)
const KEY_STOP_CHARS = '$"{}[]:=,+#`^?!@*&\\\'.\n';
// An unquoted value that holds one of these isn't in the subset (`$` is handled on its own)
const VALUE_FORBIDDEN_CHARS = '"{[:=`^?!@*&\\';
const ESCAPES: Record<string, string> = {'"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t'};
const HEX_DIGITS = '0123456789abcdefABCDEF';
const hasOwn = Object.prototype.hasOwnProperty;

class ParseFailure {
  constructor(readonly reason: HoconFailureReason, readonly offset: number) {}
}

const isInlineSpace = (char: string) => char === ' ' || char === '\t' || char === '\r';

// Trims only the whitespace the grammar knows: other Unicode spaces are ordinary characters
function trimInline(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && isInlineSpace(text[start])) {
    start++;
  }
  while (end > start && isInlineSpace(text[end - 1])) {
    end--;
  }
  return text.slice(start, end);
}

const newObject = () => Object.create(null) as HoconObject;
const isObject = (value: HoconValue | undefined): value is HoconObject =>
  typeof value === 'object' && !Array.isArray(value);

class HoconParser {
  private pos = 0;
  private nodes = 0;
  private pathChars = 0;

  constructor(private readonly text: string, private readonly rejectKey?: (key: string) => boolean) {}

  parseDocument(): HoconObject {
    if (this.text.charCodeAt(0) === 0xFEFF) {
      this.pos = 1;
    }
    const root = newObject();
    this.skipAll();
    if (this.peek() === '{') {
      this.pos++;
      this.fields(root, 0, '}', 0);
      this.pos++;
      this.skipAll();
      if (this.pos < this.text.length) {
        this.fail('syntax');
      }
    } else {
      this.fields(root, 0, '', 0);
    }
    if (Object.keys(root).length === 0) {
      this.fail('empty');
    }
    return root;
  }

  private fail(reason: HoconFailureReason): never {
    throw new ParseFailure(reason, this.pos);
  }

  /** The current character, or '' at the end of the text */
  private peek(offset = 0): string {
    return this.text.charAt(this.pos + offset);
  }

  private atComment(): boolean {
    return this.peek() === '#' || (this.peek() === '/' && this.peek(1) === '/');
  }

  private skipInline() {
    while (isInlineSpace(this.peek())) {
      this.pos++;
    }
  }

  private skipComment() {
    if (this.atComment()) {
      const end = this.text.indexOf('\n', this.pos);
      this.pos = end < 0 ? this.text.length : end;
    }
  }

  /** Inline whitespace, newlines and comments */
  private skipAll() {
    for (;;) {
      this.skipInline();
      if (this.atComment()) {
        this.skipComment();
      } else if (this.peek() === '\n') {
        this.pos++;
      } else {
        return;
      }
    }
  }

  private count(nodePathChars: number) {
    this.nodes++;
    this.pathChars += nodePathChars;
    if (this.nodes > HOCON_LIMITS.maxNodes || this.pathChars > HOCON_LIMITS.maxPathChars) {
      this.fail('limit');
    }
  }

  private checkDepth(depth: number) {
    if (depth > HOCON_LIMITS.maxDepth) {
      this.fail('limit');
    }
  }

  private checkKey(key: string) {
    if (key === '__proto__') {
      this.fail('rejected-key');
    }
    if (key.length > HOCON_LIMITS.maxKeyLength) {
      this.fail('limit');
    }
    if (this.rejectKey?.(key)) {
      this.fail('rejected-key');
    }
  }

  /**
   * Parses fields into an existing object until its closer ('' for the end of the text) without consuming
   * the closer. Parsing into an existing object is how `a {...}` merges into an earlier `a {...}`.
   */
  private fields(target: HoconObject, depth: number, closer: string, pathLength: number) {
    this.skipAll();
    for (;;) {
      if (this.peek() === closer) {
        return;
      }
      if (this.pos >= this.text.length) {
        this.fail('syntax');
      }
      this.field(target, depth, pathLength);
      this.endOfItem(closer);
    }
  }

  /** After a field or an array element: a comma or a newline, or the closer. A trailing comment is fine */
  private endOfItem(closer: string) {
    this.skipInline();
    this.skipComment();
    const char = this.peek();
    if (char === ',') {
      this.pos++;
      this.skipAll();
    } else if (char === '\n') {
      this.skipAll();
    } else if (char !== closer) {
      this.fail('syntax');
    }
  }

  private field(target: HoconObject, depth: number, pathLength: number) {
    const path = this.keyPath(depth);
    this.skipInline();
    const separator = this.peek();
    if (separator === '=' || separator === ':') {
      this.pos++;
      this.skipInline();
      // The value starts on the separator's line: a value on the next line is YAML, not HOCON
      if (this.peek() === '\n' || this.pos >= this.text.length) {
        this.fail('syntax');
      }
    } else if (separator !== '{') {
      this.fail('syntax');
    }

    let container = target;
    let containerDepth = depth;
    let containerPath = pathLength;
    path.forEach((key, index) => {
      const isLast = index === path.length - 1;
      const existing = hasOwn.call(container, key) ? container[key] : undefined;
      const keyPath = containerPath + key.length + 1;
      containerDepth++;
      this.checkDepth(containerDepth);

      if (isLast && this.peek() !== '{') {
        if (existing !== undefined) {
          this.fail('duplicate-key');
        }
        this.count(keyPath);
        container[key] = this.value(containerDepth, keyPath);
        return;
      }

      // An object: a dotted key's intermediate part, or `key {...}` / `key = {...}`
      if (existing !== undefined && !isObject(existing)) {
        this.fail('duplicate-key');
      }
      let child = existing as HoconObject | undefined;
      if (!child) {
        this.count(keyPath);
        child = newObject();
        container[key] = child;
      }
      if (isLast) {
        this.pos++;
        this.fields(child, containerDepth, '}', keyPath);
        this.pos++;
      }
      container = child;
      containerPath = keyPath;
    });
  }

  private keyPath(depth: number): string[] {
    const path: string[] = [];
    for (;;) {
      const key = this.peek() === '"' ? this.keyQuoted() : this.keyUnquoted();
      if (key === '') {
        this.fail('syntax');
      }
      this.checkKey(key);
      path.push(key);
      if (depth + path.length > HOCON_LIMITS.maxDepth) {
        this.fail('limit');
      }
      this.skipInline();
      if (this.peek() !== '.') {
        return path;
      }
      this.pos++;
      this.skipInline();
    }
  }

  private keyQuoted(): string {
    if (this.text.startsWith('"""', this.pos)) {
      this.fail('syntax');
    }
    return this.quoted();
  }

  private keyUnquoted(): string {
    const start = this.pos;
    for (;;) {
      const char = this.peek();
      if (char === '' || KEY_STOP_CHARS.includes(char) || (char === '/' && this.peek(1) === '/')) {
        break;
      }
      this.pos++;
    }
    return trimInline(this.text.slice(start, this.pos));
  }

  private value(depth: number, pathLength: number): HoconValue {
    const char = this.peek();
    if (char === '{') {
      this.checkDepth(depth);
      const object = newObject();
      this.pos++;
      this.fields(object, depth, '}', pathLength);
      this.pos++;
      return object;
    }
    if (char === '[') {
      return this.array(depth, pathLength);
    }
    if (this.text.startsWith('"""', this.pos)) {
      return this.tripleQuoted();
    }
    if (char === '"') {
      return this.quoted();
    }
    return this.unquoted();
  }

  private array(depth: number, pathLength: number): HoconValue[] {
    this.checkDepth(depth);
    this.pos++;
    const items: HoconValue[] = [];
    const itemPath = pathLength + ARRAY_INDEX_PATH_CHARS;
    this.skipAll();
    for (;;) {
      if (this.peek() === ']') {
        this.pos++;
        return items;
      }
      if (this.pos >= this.text.length) {
        this.fail('syntax');
      }
      this.count(itemPath);
      items.push(this.value(depth + 1, itemPath));
      this.endOfItem(']');
    }
  }

  /** A single line "..." string with JSON escapes. Unknown escapes are kept as written: this is display text */
  private quoted(): string {
    this.pos++;
    const parts: string[] = [];
    let start = this.pos;
    for (;;) {
      const char = this.peek();
      if (char === '' || char === '\n') {
        this.fail('syntax');
      }
      if (char === '"') {
        parts.push(this.text.slice(start, this.pos));
        this.pos++;
        return parts.join('');
      }
      if (char !== '\\') {
        this.pos++;
        continue;
      }
      parts.push(this.text.slice(start, this.pos));
      const escaped = this.peek(1);
      if (escaped === '' || escaped === '\n') {
        this.fail('syntax');
      }
      if (escaped === 'u') {
        const hex = this.text.slice(this.pos + 2, this.pos + 6);
        if (hex.length !== 4 || ![...hex].every(digit => HEX_DIGITS.includes(digit))) {
          this.fail('syntax');
        }
        parts.push(String.fromCharCode(parseInt(hex, 16)));
        this.pos += 6;
      } else {
        parts.push(hasOwn.call(ESCAPES, escaped) ? ESCAPES[escaped] : '\\' + escaped);
        this.pos += 2;
      }
      start = this.pos;
    }
  }

  /** A raw """...""" string. Quotes right after the closing """ belong to the content, as in HOCON */
  private tripleQuoted(): string {
    const start = this.pos + 3;
    let end = this.text.indexOf('"""', start);
    if (end < 0) {
      this.fail('syntax');
    }
    while (this.text.charAt(end + 3) === '"') {
      end++;
    }
    this.pos = end + 3;
    return this.text.slice(start, end);
  }

  /**
   * An unquoted value up to the end of its line, a comma, a closer or a comment. A `${...}` in it is kept as
   * the text it is: it is copied up to its `}` and never read.
   */
  private unquoted(): string {
    const start = this.pos;
    for (;;) {
      const char = this.peek();
      if (char === '' || char === '\n' || char === ',' || char === '}' || char === ']' || char === '#' ||
        (char === '/' && this.peek(1) === '/')) {
        break;
      }
      if (char === '$') {
        this.substitution();
        continue;
      }
      if (VALUE_FORBIDDEN_CHARS.includes(char)) {
        this.fail('syntax');
      }
      this.pos++;
    }
    const value = trimInline(this.text.slice(start, this.pos));
    if (value === '') {
      this.fail('syntax');
    }
    return value;
  }

  /** Skips a `${...}` in one forward pass: it must close on its own line */
  private substitution() {
    if (this.peek(1) !== '{') {
      this.fail('syntax');
    }
    this.pos += 2;
    for (;;) {
      const char = this.peek();
      if (char === '' || char === '\n') {
        this.fail('syntax');
      }
      this.pos++;
      if (char === '}') {
        return;
      }
    }
  }
}

/**
 * @description
 * Parses HOCON text into a tree of null-prototype objects, arrays and strings. Never throws and never
 * returns part of a tree: anything it can't fully and safely parse is `{ok: false}`.
 */
export function parseHoconSafe(text: unknown, options?: HoconParseOptions): HoconParseResult {
  if (typeof text !== 'string') {
    return {ok: false, reason: 'not-a-string'};
  }
  if (text.length > HOCON_LIMITS.maxInputLength) {
    return {ok: false, reason: 'too-large'};
  }
  try {
    return {ok: true, value: new HoconParser(text, options?.rejectKey).parseDocument()};
  } catch (error) {
    return error instanceof ParseFailure ?
      {ok: false, reason: error.reason, offset: error.offset} :
      {ok: false, reason: 'internal'};
  }
}
