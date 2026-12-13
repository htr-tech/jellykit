import { useMemo, useState, type ComponentType } from 'react';
import { Field, Input, SegmentedControl, Select, TransformLayout, useTextHandoff, useToolStatus } from '../shared/kit';


const OPS = [
  { value: 'minify', label: 'Minify' }, { value: 'sort', label: 'Sort keys' },
  { value: 'flatten', label: 'Flatten' }, { value: 'unflatten', label: 'Unflatten' },
  { value: 'escape', label: 'Escape as string' }, { value: 'unescape', label: 'Unescape string' },
  { value: 'path', label: 'JSONPath query' }, { value: 'typescript', label: 'To TypeScript' },
];
const SAMPLE = `{
  "store": {
    "name": "Corner Books",
    "open": true,
    "book": [
      { "title": "Sayings of the Century", "author": "Nigel Rees", "price": 8.95 },
      { "title": "Moby Dick", "author": "Herman Melville", "price": 8.99, "isbn": "0-553-21311-3" },
      { "title": "The Lord of the Rings", "author": "J. R. R. Tolkien", "price": 22.99, "isbn": "0-395-19395-8" }
    ]
  }
}`;
function jsonParseError(src: string, e: Error) {
  const msg = e.message;
  const pos = Number(msg.match(/position (\d+)/)?.[1]);
  if (Number.isFinite(pos)) {
    const lines = src.slice(0, pos).split('\n');
    return `Invalid JSON at line ${lines.length}, column ${lines[lines.length - 1].length + 1}`;
  }
  const m = msg.match(/line (\d+) column (\d+)/);
  return m ? `Invalid JSON at line ${m[1]}, column ${m[2]}` : 'Invalid JSON';
}
function sortKeys(v: unknown): unknown {
  return Array.isArray(v) ? v.map(sortKeys)
    : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort((a, b) => a.localeCompare(b)).map((k) => [k, sortKeys((v as Record<string, unknown>)[k])]))
      : v;
}
function flatten(v: unknown, sep = '.'): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const walk = (cur: unknown, path: string) => {
    if (Array.isArray(cur)) { if (!cur.length) out[path] = []; cur.forEach((x, i) => walk(x, `${path}[${i}]`)); }
    else if (cur && typeof cur === 'object') {
      const keys = Object.keys(cur);
      if (!keys.length && path) out[path] = {};
      for (const k of keys) walk((cur as Record<string, unknown>)[k], path ? `${path}${sep}${k}` : k);
    } else out[path || '$'] = cur;
  };
  walk(v, '');
  return out;
}
function unflatten(v: Record<string, unknown>, sep = '.') {
  const out: Record<string, unknown> = {};
  const esc = sep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`[^${esc}[\\[\\]]+|\\[(\\d+)\\]`, 'g');
  for (const [path, val] of Object.entries(v)) {
    const parts = [...path.matchAll(re)].map((m) => m[1] !== undefined ? Number(m[1]) : m[0]);
    let cur: unknown = out;
    parts.forEach((key, i) => {
      if (i === parts.length - 1) { (cur as Record<string | number, unknown>)[key] = val; return; }
      const nextIsNum = typeof parts[i + 1] === 'number';
      const c = cur as Record<string | number, unknown>;
      if (c[key] === undefined || typeof c[key] !== 'object' || c[key] === null) c[key] = nextIsNum ? [] : {};
      cur = c[key];
    });
  }
  return out;
}
function toTypeScript(data: unknown, name = 'Root') {
  const interfaces = new Map<string, string>();
  const title = (s: string) => s.replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, a: string, b: string) => b.toUpperCase()).replace(/^[^A-Za-z_]/, '_$&') || 'Item';
  const typeOf = (v: unknown, key: string): string => {
    if (v === null) return 'null';
    if (Array.isArray(v)) {
      if (!v.length) return 'unknown[]';
      const objs = v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x));
      const types = new Set(v.filter((x) => !(x && typeof x === 'object' && !Array.isArray(x))).map((x) => typeOf(x, key)));
      if (objs.length) types.add(iface(objs, key.replace(/s$/, '') || key));
      const joined = [...types].join(' | ');
      return types.size > 1 ? `(${joined})[]` : `${joined}[]`;
    }
    return typeof v === 'object' ? iface([v as Record<string, unknown>], key) : typeof v;
  };
  const iface = (arr: Record<string, unknown>[], key: string): string => {
    let unique = title(key), n = 2;
    while (interfaces.has(unique)) unique = `${title(key)}${n++}`;
    interfaces.set(unique, '');
    const lines = [...new Set(arr.flatMap((o) => Object.keys(o)))].map((k) => {
      const relevant = arr.filter((o) => k in o);
      const types = [...new Set(relevant.map((o) => typeOf(o[k], k)))];
      const opt = relevant.length < arr.length ? '?' : '';
      const prop = /^[A-Za-z_$][\w$]*$/.test(k) ? k : JSON.stringify(k);
      return `  ${prop}${opt}: ${types.join(' | ')};`;
    });
    interfaces.set(unique, `export interface ${unique} {\n${lines.join('\n')}\n}`);
    return unique;
  };
  const rootType = typeOf(data, name);
  const body = [...interfaces.values()].reverse().join('\n\n');
  return interfaces.has(rootType) ? body : `${body ? body + '\n\n' : ''}export type ${title(name)} = ${rootType};`;
}
interface JsonNode { path: string; value: unknown }
function queryPath(data: unknown, expr: string): JsonNode[] {
  const src = expr.trim();
  if (!src.startsWith('$')) throw Error('JSONPath expressions start with $');
  let pos = 1;
  let cur: JsonNode[] = [{ path: '$', value: data }];
  const children = (n: JsonNode): JsonNode[] => {
    const v = n.value;
    return Array.isArray(v) ? v.map((x, i) => ({ path: `${n.path}[${i}]`, value: x }))
      : v && typeof v === 'object' ? Object.entries(v).map(([k, x]) => ({ path: `${n.path}.${k}`, value: x })) : [];
  };
  const descendant = (n: JsonNode): JsonNode[] => [n, ...children(n).flatMap(descendant)];
  const prop = (n: JsonNode, key: string): JsonNode[] => {
    const v = n.value;
    return key === '*' ? children(n)
      : Array.isArray(v) && key === 'length' ? [{ path: `${n.path}.length`, value: v.length }]
        : v && typeof v === 'object' && !Array.isArray(v) && key in v ? [{ path: `${n.path}.${key}`, value: (v as Record<string, unknown>)[key] }] : [];
  };
  const bracket = (sel: string, n: JsonNode): JsonNode[] => {
    const s = sel.trim();
    if (s === '*') return children(n);
    if (s.startsWith('?(') && s.endsWith(')')) {
      const m = s.slice(2, -1).trim().match(/^@\.([\w$]+)(?:\s*(==|!=|<=|>=|<|>)\s*(.+))?$/);
      if (!m) throw Error(`Unsupported filter ${s}`);
      const [, key, op, raw] = m;
      const target = raw === undefined ? undefined : JSON.parse(raw.trim().replace(/^'(.*)'$/, '"$1"'));
      return children(n).filter((c) => {
        const val = c.value && typeof c.value === 'object' && !Array.isArray(c.value) ? (c.value as Record<string, unknown>)[key] : undefined;
        if (!op) return val !== undefined;
        switch (op) {
          case '==': return val === target;
          case '!=': return val !== target;
          case '<': return (val as number) < (target as number);
          case '<=': return (val as number) <= (target as number);
          case '>': return (val as number) > (target as number);
          default: return (val as number) >= (target as number);
        }
      });
    }
    const slice = s.match(/^(-?\d*):(-?\d*)(?::(\d+))?$/);
    if (slice && Array.isArray(n.value)) {
      const len = n.value.length;
      const idx = (v: string, def: number) => v === '' ? def : Number(v) < 0 ? Math.max(0, len + Number(v)) : Math.min(len, Number(v));
      const [lo, hi, step] = [idx(slice[1], 0), idx(slice[2], len), Number(slice[3] || 1)];
      const out: JsonNode[] = [];
      for (let i = lo; i < hi; i += step) out.push({ path: `${n.path}[${i}]`, value: n.value[i] });
      return out;
    }
    return s.split(',').flatMap((part) => {
      const p = part.trim();
      if (/^-?\d+$/.test(p) && Array.isArray(n.value)) {
        const i = Number(p) < 0 ? n.value.length + Number(p) : Number(p);
        return i >= 0 && i < n.value.length ? [{ path: `${n.path}[${i}]`, value: n.value[i] }] : [];
      }
      return prop(n, p.replace(/^['"]|['"]$/g, ''));
    });
  };
  while (pos < src.length) {
    if (src.startsWith('..', pos)) {
      pos += 2;
      cur = cur.flatMap(descendant);
      if (src[pos] === '[') continue;
      const m = src.slice(pos).match(/^(\*|[\w$-]+)/);
      if (!m) throw Error(`Expected a name after .. at ${pos}`);
      pos += m[0].length;
      cur = cur.flatMap((n) => m[0] === '*' ? children(n) : prop(n, m[0]));
    } else if (src[pos] === '.') {
      const m = src.slice(pos + 1).match(/^(\*|[\w$-]+)/);
      if (!m) throw Error(`Expected a name after . at ${pos}`);
      pos += 1 + m[0].length;
      cur = cur.flatMap((n) => prop(n, m[0]));
    } else if (src[pos] === '[') {
      let depth = 0, end = pos;
      for (; end < src.length; end++) {
        if (src[end] === '[') depth++;
        else if (src[end] === ']' && --depth === 0) break;
      }
      if (end >= src.length) throw Error('Unclosed [');
      const sel = src.slice(pos + 1, end);
      pos = end + 1;
      cur = cur.flatMap((n) => bracket(sel, n));
    } else throw Error(`Unexpected “${src[pos]}” at position ${pos}`);
  }
  return cur;
}

function JsonTransform({ op }: { op?: string }) {
  const [operation, setOperation] = useState(OPS.some((o) => o.value === op) ? op! : 'minify');
  const [input, setInput] = useState(() =>
    operation === 'unescape' ? '"Line one\\nLine \\"two\\" \\u00e9"'
      : operation === 'escape' ? 'He said "hello"\nand left.'
        : operation === 'unflatten' ? '{\n  "user.name": "Ada",\n  "user.langs[0]": "en",\n  "user.langs[1]": "fr"\n}'
          : SAMPLE,
  );
  const [expr, setExpr] = useState('$.store.book[?(@.price < 10)].title');
  const [sep, setSep] = useState('.');
  const [indent, setIndent] = useState('2');
  useTextHandoff(null, setInput);
  const res = useMemo(() => {
    if (!input.trim()) return { out: '', error: null as string | null, count: 0 };
    if (operation === 'escape') return { out: JSON.stringify(input), error: null, count: 0 };
    if (operation === 'unescape') {
      const s = input.trim();
      try { return { out: JSON.parse(s.startsWith('"') && s.endsWith('"') ? s : `"${s.replace(/(^|[^\\])"/g, '$1\\"')}"`), error: null, count: 0 }; }
      catch { return { out: '', error: 'This isn’t a valid JSON string literal.', count: 0 }; }
    }
    let data: unknown;
    try { data = JSON.parse(input); }
    catch (e) { return { out: '', error: jsonParseError(input, e as Error), count: 0 }; }
    const fmt = (v: unknown) => JSON.stringify(v, null, Number(indent));
    try {
      switch (operation) {
        case 'minify': return { out: JSON.stringify(data), error: null, count: 0 };
        case 'sort': return { out: fmt(sortKeys(data)), error: null, count: 0 };
        case 'flatten': return { out: fmt(flatten(data, sep)), error: null, count: 0 };
        case 'unflatten':
          if (!data || typeof data !== 'object' || Array.isArray(data)) return { out: '', error: 'Unflatten needs an object of path → value pairs.', count: 0 };
          return { out: fmt(unflatten(data as Record<string, unknown>, sep)), error: null, count: 0 };
        case 'typescript': return { out: toTypeScript(data), error: null, count: 0 };
        case 'path': {
          const matches = queryPath(data, expr);
          return { out: fmt(matches.map((m) => m.value)), error: null, count: matches.length };
        }
      }
    } catch (e) { return { out: '', error: (e as Error).message, count: 0 }; }
    return { out: '', error: null, count: 0 };
  }, [input, operation, expr, sep, indent]);
  const inBytes = new TextEncoder().encode(input).length;
  const outBytes = new TextEncoder().encode(res.out).length;
  useToolStatus(res.error ? { text: res.error, tone: 'error' }
    : operation === 'minify' && res.out ? `${inBytes.toLocaleString()} → ${outBytes.toLocaleString()} bytes (−${inBytes ? Math.round((1 - outBytes / inBytes) * 100) : 0}%)`
      : operation === 'path' ? `${res.count} match${res.count === 1 ? '' : 'es'}` : 'Valid JSON');
  return (
    <TransformLayout
      input={input} setInput={setInput} output={res.out}
      inputLabel={operation === 'escape' ? 'Text' : 'JSON'}
      outputLabel={operation === 'typescript' ? 'TypeScript' : operation === 'unescape' ? 'Text' : operation === 'path' ? 'Matches' : 'Result'}
      outputMeta={res.error ? <span className="text-danger">{res.error}</span> : undefined}
      downloadName={operation === 'typescript' ? 'types.ts' : 'result.json'}
      options={
        <>
          <Field label="Operation">{(id) => <Select id={id} value={operation} onChange={(e) => setOperation(e.target.value)}>{OPS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</Select>}</Field>
          {operation === 'path' && <Field label="JSONPath" className="min-w-[280px] flex-1" hint="Supports $ . .. * [n] [a:b] ['key'] [?(@.x < 1)]">{(id) => <Input id={id} value={expr} onChange={(e) => setExpr(e.target.value)} className="font-mono" />}</Field>}
          {(operation === 'flatten' || operation === 'unflatten') && <Field label="Separator"><SegmentedControl label="Separator" size="xs" value={sep} onChange={setSep} options={[{ value: '.', label: 'a.b' }, { value: '_', label: 'a_b' }, { value: '/', label: 'a/b' }]} /></Field>}
          {['sort', 'flatten', 'unflatten', 'path'].includes(operation) && <Field label="Indent"><SegmentedControl label="Indent" size="xs" value={indent} onChange={setIndent} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }]} /></Field>}
        </>
      }
    />
  );
}

export const jsonTransformExact: Record<string, ComponentType> = {
  'json-minifier': () => <JsonTransform op="minify" />,
  'json-sort-keys': () => <JsonTransform op="sort" />,
  'json-flatten': () => <JsonTransform op="flatten" />,
  'json-unflatten': () => <JsonTransform op="unflatten" />,
  'json-escape': () => <JsonTransform op="escape" />,
  'json-unescape': () => <JsonTransform op="unescape" />,
  'json-path': () => <JsonTransform op="path" />,
  'json-to-typescript': () => <JsonTransform op="typescript" />,
};
