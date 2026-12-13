export interface JsonStats {
  depth: number;
  objects: number;
  arrays: number;
  keys: number;
  uniqueKeys: number;
  strings: number;
  numbers: number;
  booleans: number;
  nulls: number;
}

export interface JsonError {
  message: string;
  offset: number;
  line: number;
  column: number;
}

export type JsonAnalysis =
  | { ok: true; stats: JsonStats; bytes: number }
  | { ok: false; error: JsonError };

class JsonSyntaxError extends Error {
  offset: number;
  constructor(message: string, offset: number) {
    super(message);
    this.offset = offset;
  }
}

function describeChar(c?: string): string {
  if (c === undefined) return 'end of input';
  if (c === '\n') return 'a line break';
  if (c === "'") return 'a single quote (JSON strings require double quotes)';
  return `“${c}”`;
}

export function parseJson(text: string): { ok: true; value: unknown } | { ok: false; error: JsonError } {
  try {
    return { ok: true, value: JSON.parse(text.charCodeAt(0) === 65279 ? text.slice(1) : text) };
  } catch (nativeErr) {
    try {
      let pos = 0;
      const len = text.length;
      const ws = () => {
        while (pos < len) {
          const c = text.charCodeAt(pos);
          if (c === 32 || c === 9 || c === 10 || c === 13) pos++;
          else break;
        }
      };
      const fail = (message: string, at = pos): never => {
        throw new JsonSyntaxError(message, at);
      };
      const value = (depth: number): unknown => {
        if (depth > 1e4) fail('Nesting is too deep.');
        ws();
        const c = text[pos];
        if (c === '{') return object(depth);
        if (c === '[') return array(depth);
        if (c === '"') return string();
        if (c === '-' || (c >= '0' && c <= '9')) return number();
        if (text.startsWith('true', pos)) { pos += 4; return true; }
        if (text.startsWith('false', pos)) { pos += 5; return false; }
        if (text.startsWith('null', pos)) { pos += 4; return null; }
        if (text.startsWith('undefined', pos)) fail('“undefined” is not valid JSON. Use null.');
        if (text.startsWith('NaN', pos) || text.startsWith('Infinity', pos)) fail('NaN and Infinity are not valid JSON numbers.');
        if (c === "'") fail('Strings must use double quotes, not single quotes.');
        if (c === '}' || c === ']') fail(`Unexpected ${describeChar(c)}: a value was expected (trailing comma?).`);
        fail(`Unexpected ${describeChar(c)}: expected a value.`);
      };
      const object = (depth: number): Record<string, unknown> => {
        const out: Record<string, unknown> = {};
        pos++;
        ws();
        if (text[pos] === '}') { pos++; return out; }
        for (;;) {
          ws();
          if (text[pos] !== '"') {
            if (text[pos] === '}') fail('Trailing comma before “}” is not allowed in JSON.');
            if (/[A-Za-z_$]/.test(text[pos] ?? '')) fail('Object keys must be double-quoted strings.');
            fail(`Expected a property name in double quotes, found ${describeChar(text[pos])}.`);
          }
          const key = string();
          ws();
          if (text[pos] !== ':') fail(`Expected “:” after property name, found ${describeChar(text[pos])}.`);
          pos++;
          out[key] = value(depth + 1);
          ws();
          if (text[pos] === ',') { pos++; continue; }
          if (text[pos] === '}') { pos++; return out; }
          fail(`Expected “,” or “}” after property value, found ${describeChar(text[pos])}.`);
        }
      };
      const array = (depth: number): unknown[] => {
        const out: unknown[] = [];
        pos++;
        ws();
        if (text[pos] === ']') { pos++; return out; }
        for (;;) {
          ws();
          if (text[pos] === ']') fail('Trailing comma before “]” is not allowed in JSON.');
          out.push(value(depth + 1));
          ws();
          if (text[pos] === ',') { pos++; continue; }
          if (text[pos] === ']') { pos++; return out; }
          fail(`Expected “,” or “]” after array element, found ${describeChar(text[pos])}.`);
        }
      };
      const string = (): string => {
        const start = pos;
        let out = '';
        for (pos++; pos < len;) {
          const c = text[pos];
          if (c === '"') { pos++; return out; }
          if (c === '\\') {
            const n = text[pos + 1];
            if (n === 'u') {
              const hex = text.slice(pos + 2, pos + 6);
              if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('Invalid \\u escape: expected 4 hex digits.', pos);
              out += String.fromCharCode(parseInt(hex, 16));
              pos += 6;
            } else if (n !== undefined && '"\\/bfnrt'.includes(n)) {
              out += n === 'b' ? '\b' : n === 'f' ? '\f' : n === 'n' ? '\n' : n === 'r' ? '\r' : n === 't' ? '\t' : n;
              pos += 2;
            } else fail(`Invalid escape sequence “\\${n ?? ''}”.`, pos);
            continue;
          }
          if (c === '\n') fail('Unterminated string: strings cannot contain raw line breaks.', pos);
          if (c.charCodeAt(0) < 32) fail('Control characters must be escaped inside strings.', pos);
          out += c;
          pos++;
        }
        return fail('Unterminated string.', start);
      };
      const number = (): number => {
        const start = pos;
        if (text[pos] === '-') pos++;
        if (text[pos] === '0') {
          pos++;
          if (/\d/.test(text[pos] ?? '')) fail('Numbers cannot have leading zeros.', start);
        } else if (/[1-9]/.test(text[pos] ?? '')) {
          while (/\d/.test(text[pos] ?? '')) pos++;
        } else fail('Invalid number.', start);
        if (text[pos] === '.') {
          pos++;
          if (!/\d/.test(text[pos] ?? '')) fail('Expected digits after the decimal point.');
          while (/\d/.test(text[pos] ?? '')) pos++;
        }
        if (text[pos] === 'e' || text[pos] === 'E') {
          pos++;
          if (text[pos] === '+' || text[pos] === '-') pos++;
          if (!/\d/.test(text[pos] ?? '')) fail('Expected digits in exponent.');
          while (/\d/.test(text[pos] ?? '')) pos++;
        }
        return Number(text.slice(start, pos));
      };
      if (text.charCodeAt(0) === 65279) pos = 1;
      ws();
      if (pos >= len) fail('The input is empty.');
      value(0);
      ws();
      if (pos < len) fail(`Unexpected ${describeChar(text[pos])} after the end of the JSON value.`);
      return { ok: true, value: undefined };
    } catch (err) {
      if (err instanceof JsonSyntaxError) {
        let line = 1;
        let lastNl = -1;
        for (let i = 0; i < err.offset && i < text.length; i++) {
          if (text.charCodeAt(i) === 10) { line++; lastNl = i; }
        }
        return { ok: false, error: { message: err.message, offset: err.offset, line, column: err.offset - lastNl } };
      }
      return { ok: false, error: { message: err instanceof Error ? err.message : String(err), offset: 0, line: 1, column: 1 } };
    }
  }
}

export function jsonStats(value: unknown): JsonStats {
  const stats: JsonStats = { depth: 0, objects: 0, arrays: 0, keys: 0, uniqueKeys: 0, strings: 0, numbers: 0, booleans: 0, nulls: 0 };
  const seen = new Set<string>();
  const stack: Array<[unknown, number]> = [[value, 1]];
  while (stack.length) {
    const [node, depth] = stack.pop()!;
    if (depth > stats.depth) stats.depth = depth;
    if (Array.isArray(node)) {
      stats.arrays++;
      for (let i = node.length - 1; i >= 0; i--) stack.push([node[i], depth + 1]);
    } else if (node && typeof node === 'object') {
      stats.objects++;
      for (const k in node as Record<string, unknown>) {
        stats.keys++;
        seen.add(k);
        stack.push([(node as Record<string, unknown>)[k], depth + 1]);
      }
    } else if (typeof node === 'string') stats.strings++;
    else if (typeof node === 'number') stats.numbers++;
    else if (typeof node === 'boolean') stats.booleans++;
    else stats.nulls++;
  }
  stats.uniqueKeys = seen.size;
  return stats;
}

export function analyzeJsonText(text: string, lines = false): JsonAnalysis {
  let parsed: ReturnType<typeof parseJson>;
  if (lines) {
    const entries: unknown[] = [];
    const rows = text.split(/\r?\n/);
    let offset = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.trim()) {
        const p = parseJson(row);
        if (!p.ok) return { ok: false, error: { ...p.error, line: i + 1, offset: offset + p.error.offset } };
        entries.push(p.value);
      }
      offset += row.length + 1;
    }
    parsed = { ok: true, value: entries };
  } else {
    parsed = parseJson(text);
  }
  return parsed.ok
    ? { ok: true, stats: jsonStats(parsed.value), bytes: new TextEncoder().encode(text).length }
    : { ok: false, error: parsed.error };
}
