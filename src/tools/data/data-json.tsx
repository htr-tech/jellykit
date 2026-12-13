import { useMemo, useRef, useState, type ComponentType } from 'react';
import { dump as dumpYaml } from 'js-yaml';
import { AlignLeft, ArrowLeftRight, ChevronDown, Copy, Download, FileJson, Minimize2, WandSparkles } from 'lucide-react';
import {
  Button, Field, PanelSection, Pane, PlainTextArea, SegmentedControl, Switch, ToolActions, ToolLayout, useToolStatus,
} from '../shared/kit';
import { usePendingFile } from '../shared/ui';
import { type DelimChar, formatCsvRows, parseCsvRows } from './data-stats';
import { analyzeJsonText } from '../../engines/json-analyze';

function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function sortKeysDeep(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortKeysDeep);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      out[k] = sortKeysDeep((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

function flattenObject(obj: unknown, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  if (obj === null || obj === undefined) {
    if (prefix) out[prefix] = '';
    return out;
  }
  if (Array.isArray(obj)) {
    const primitive = obj.every((v) => v === null || typeof v !== 'object');
    if (primitive) {
      if (prefix) out[prefix] = obj.map((v) => (v === null || v === undefined ? '' : String(v))).join('; ');
    } else if (prefix) {
      out[prefix] = JSON.stringify(obj);
    }
    return out;
  }
  if (typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      const nextKey = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v)) flattenObject(v, nextKey, out);
      else if (Array.isArray(v)) flattenObject(v, nextKey, out);
      else out[nextKey] = v === null || v === undefined ? '' : String(v);
    }
    return out;
  }
  if (prefix) out[prefix] = String(obj);
  return out;
}

function setNested(target: Record<string, unknown>, path: string, value: unknown) {
  const parts = path.split('.');
  let cur: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (!cur[p] || typeof cur[p] !== 'object' || Array.isArray(cur[p])) cur[p] = {};
    cur = cur[p] as Record<string, unknown>;
  }
  cur[parts[parts.length - 1]] = value;
}

function coerceScalar(raw: string): unknown {
  const s = raw.trim();
  if (s === '') return '';
  if (s === 'true') return true;
  if (s === 'false') return false;
  if (s === 'null') return null;
  if (/^-?\d+(\.\d+)?([eE][+-]?\d+)?$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n)) return n;
  }
  return raw;
}

function jsonToCsvText(val: unknown, delim: DelimChar): string {
  const arr = Array.isArray(val) ? val : val && typeof val === 'object' ? [val] : [];
  if (arr.length === 0) return '';
  const flatRows = arr.map((item) => (item && typeof item === 'object' ? flattenObject(item) : { value: String(item ?? '') }));
  const keySet = new Set<string>();
  for (const r of flatRows) for (const k of Object.keys(r)) keySet.add(k);
  const headers = [...keySet];
  const matrix: string[][] = [headers, ...flatRows.map((r) => headers.map((h) => r[h] ?? ''))];
  return formatCsvRows(matrix, delim, 'needed', false);
}

function inferSchema(val: unknown): Record<string, unknown> {
  if (val === null) return { type: 'null' };
  if (Array.isArray(val)) {
    if (val.length === 0) return { type: 'array', items: {} };
    const first = val[0];
    if (first !== null && typeof first === 'object' && !Array.isArray(first)) {
      const objs = val.filter((v): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v));
      const keys: string[] = [];
      for (const o of objs) for (const k of Object.keys(o)) if (!keys.includes(k)) keys.push(k);
      const props: Record<string, unknown> = {};
      for (const k of keys) {
        const vals = objs.map((o) => o[k]).filter((v) => v !== undefined);
        const hasNull = vals.some((v) => v === null);
        const base = vals.filter((v) => v !== null);
        if (base.length === 0) props[k] = { type: 'null' };
        else {
          const s = inferSchema(base[0]);
          if (hasNull) s.type = Array.isArray(s.type) ? s.type : [s.type, 'null'];
          props[k] = s;
        }
      }
      return { type: 'array', items: { type: 'object', properties: props, ...(keys.length ? { required: keys } : {}) } };
    }
    return { type: 'array', items: inferSchema(val[0]) };
  }
  if (typeof val === 'object') {
    const props: Record<string, unknown> = {};
    const required: string[] = [];
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      props[k] = inferSchema(v);
      required.push(k);
    }
    return { type: 'object', properties: props, ...(required.length ? { required } : {}) };
  }
  if (typeof val === 'number') return { type: Number.isInteger(val) ? 'integer' : 'number' };
  if (typeof val === 'boolean') return { type: 'boolean' };
  if (typeof val === 'string') {
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(val)) return { type: 'string', format: 'email' };
    if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(val)) return { type: 'string', format: 'date-time' };
  }
  return { type: 'string' };
}

function analyzeJson(val: unknown) {
  let keys = 0;
  const uniqueKeys = new Set<string>();
  let objects = 0;
  let arrays = 0;
  let values = 0;
  let maxDepth = 0;

  const walk = (node: unknown, depth: number) => {
    if (depth > maxDepth) maxDepth = depth;
    if (Array.isArray(node)) {
      arrays++;
      for (const item of node) walk(item, depth + 1);
    } else if (node && typeof node === 'object') {
      objects++;
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        keys++;
        uniqueKeys.add(k);
        walk(v, depth + 1);
      }
    } else {
      values++;
    }
  };
  walk(val, 1);
  return { keys, uniqueKeys: uniqueKeys.size, objects, arrays, values, depth: maxDepth };
}

function errorPosition(raw: string, lines = false): { line: number; col: number; message: string } {
  const r = analyzeJsonText(raw, lines);
  if (!r.ok) return { line: r.error.line, col: r.error.column, message: r.error.message };
  return { line: 1, col: 1, message: 'Invalid JSON syntax.' };
}

function highlightJson(src: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const out: string[] = [];
  const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b|([{}[\],:])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src)) !== null) {
    if (m.index > last) out.push(esc(src.slice(last, m.index)));
    if (m[1]) {
      out.push(`<span class="text-[var(--syn-key)]">${esc(m[1])}</span>`);
      if (m[2]) out.push(`<span class="text-muted">${esc(m[2])}</span>`);
    } else if (m[3]) out.push(`<span class="text-[var(--syn-number)]">${esc(m[3])}</span>`);
    else if (m[4]) out.push(`<span class="text-[var(--syn-keyword)]">${esc(m[4])}</span>`);
    else if (m[5]) out.push(`<span class="text-muted">${esc(m[5])}</span>`);
    last = m.index + m[0].length;
  }
  if (last < src.length) out.push(esc(src.slice(last)));
  return out.join('') + '\n';
}

function findTableData(val: unknown): { path: string; rows: Record<string, unknown>[] } | null {
  if (Array.isArray(val)) {
    const rows = val.filter((v): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v));
    return rows.length ? { path: '$', rows } : null;
  }
  if (val && typeof val === 'object') {
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        const rows = v.filter((it): it is Record<string, unknown> => it !== null && typeof it === 'object' && !Array.isArray(it));
        if (rows.length) return { path: `$.${k}`, rows };
      }
    }
    return { path: '$', rows: [val as Record<string, unknown>] };
  }
  return null;
}


function JsonTreeNode({ name, value, depth = 0, inArray = false }: { name?: string; value: unknown; depth?: number; inArray?: boolean }) {
  const isObj = value !== null && typeof value === 'object';
  const isArr = Array.isArray(value);
  const [open, setOpen] = useState(depth < 2);

  if (!isObj) {
    const cls =
      typeof value === 'string'
        ? 'text-[var(--syn-string)]'
        : typeof value === 'number'
          ? 'text-[var(--syn-number)]'
          : typeof value === 'boolean'
            ? 'text-[var(--syn-keyword)]'
            : 'text-muted italic';
    const rendered = typeof value === 'string' ? `"${value}"` : String(value);
    return (
      <>
        {name !== undefined && (
          <>
            <div className={`font-mono text-[12.5px] leading-5 ${inArray ? 'text-[var(--syn-number)]' : 'text-[var(--syn-key)]'}`} style={{ paddingLeft: (depth + 1) * 14 }}>
              {inArray ? name : `"${name}"`}
            </div>
            <div className="font-mono text-[12.5px] leading-5 text-muted" style={{ paddingLeft: (depth + 1) * 14 }}>:</div>
          </>
        )}
        <div className={`font-mono text-[12.5px] leading-5 ${cls}`} style={{ paddingLeft: (depth + (name !== undefined ? 2 : 0)) * 14 }}>{rendered}</div>
      </>
    );
  }

  const entries = isArr
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);
  const mixed = entries.some(([, v]) => !(v !== null && typeof v === 'object'));
  const collapsed = !open;

  return (
    <>
      {name !== undefined && (
        <>
          <div className={`font-mono text-[12.5px] leading-5 ${inArray ? 'text-[var(--syn-number)]' : 'text-[var(--syn-key)]'}`} style={{ paddingLeft: (depth + 1) * 14 }}>
            {inArray ? name : `"${name}"`}
          </div>
          <div className="font-mono text-[12.5px] leading-5 text-muted" style={{ paddingLeft: (depth + 1) * 14 }}>:</div>
        </>
      )}
      {collapsed ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block rounded font-mono text-[12.5px] leading-5 text-muted hover:bg-hover"
          style={{ paddingLeft: (depth + (name !== undefined ? 2 : 0)) * 14 }}
        >
          {isArr ? `[${entries.length} ${entries.length === 1 ? 'item' : 'items'}]` : `{${entries.length} ${entries.length === 1 ? 'key' : 'keys'}}`}
        </button>
      ) : (
        <>
          <div className="flex items-center gap-1 font-mono text-[12.5px] leading-5" style={{ paddingLeft: (depth + (name !== undefined ? 2 : 0)) * 14 }}>
            {(isArr || !mixed) && (
              <button type="button" onClick={() => setOpen(false)} aria-label="Collapse" className="text-muted hover:text-primary">
                <ChevronDown className="size-3" />
              </button>
            )}
            <span className="text-[var(--syn-key)]">{isArr ? '[' : '{'}</span>
          </div>
          {entries.map(([k, v]) => (
            <JsonTreeNode key={k} name={k} value={v} depth={depth + (name !== undefined ? 2 : 0)} inArray={isArr} />
          ))}
          <div className="font-mono text-[12.5px] leading-5 text-[var(--syn-key)]" style={{ paddingLeft: (depth + (name !== undefined ? 2 : 0)) * 14 }}>
            {isArr ? ']' : '}'}
          </div>
        </>
      )}
    </>
  );
}

function CodeLines({ text }: { text: string }) {
  return (
    <div className="whitespace-pre-wrap p-4 font-mono text-[13px] leading-relaxed">
      {text.split('\n').map((line, i) => {
        const m = line.match(/^(\s*)(.*)$/);
        const ind = m ? m[1].replace(/\t/g, '  ').length : 0;
        return (
          <div key={i} style={{ paddingLeft: ind * 6 }}>
            {ind > 0 ? ` ${m?.[2] ?? ''}` : (m?.[2] ?? '')}
          </div>
        );
      })}
    </div>
  );
}


type JsonTab = 'raw' | 'tree' | 'table' | 'schema' | 'yaml' | 'csv';
const JSON_TABS: Array<[JsonTab, string]> = [
  ['raw', 'Raw'],
  ['tree', 'Tree'],
  ['table', 'Table'],
  ['schema', 'Schema'],
  ['yaml', 'YAML'],
  ['csv', 'CSV'],
];

const SAMPLE_JSON = `{
  "project": "Jellykit",
  "version": 1.2,
  "local": true,
  "tags": ["privacy", "offline", "tools"],
  "owner": { "name": "Ada Lovelace", "email": "ada@example.com" },
  "items": [
    { "id": 1, "name": "Photo Editor", "category": "create", "rating": 4.8, "updated": "2026-09-01T10:00:00Z" },
    { "id": 2, "name": "PDF Studio", "category": "documents", "rating": 4.6, "updated": "2026-08-14T08:30:00Z" },
    { "id": 3, "name": "CSV Studio", "category": "data", "rating": null, "updated": "2026-07-22T17:45:00Z" }
  ]
}`;

function JsonStudio({ initialTab = 'raw' }: { initialTab?: JsonTab }) {
  const [tab, setTab] = useState<JsonTab>(initialTab);
  const [raw, setRaw] = useState('');
  usePendingFile((f) => { void f.text().then(setRaw); });
  const [indent, setIndent] = useState<'2' | '4' | 'tab'>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [jsonl, setJsonl] = useState(false);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo<{ ok: boolean; value: unknown; error: string; line: number; col: number }>(() => {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: false, value: null, error: '', line: 0, col: 0 };
    try {
      if (jsonl) {
        const items = trimmed.split(/\r?\n/).filter((l) => l.trim()).map((l) => JSON.parse(l));
        return { ok: true, value: items, error: '', line: 0, col: 0 };
      }
      return { ok: true, value: JSON.parse(trimmed), error: '', line: 0, col: 0 };
    } catch (e) {
      const p = errorPosition(raw, jsonl);
      return { ok: false, value: null, error: p.message, line: p.line, col: p.col };
    }
  }, [raw, jsonl]);

  const stats = useMemo(() => (parsed.ok ? analyzeJson(parsed.value) : null), [parsed]);
  const space = indent === 'tab' ? '\t' : Number(indent);

  const activeOutput = useMemo(() => {
    if (!parsed.ok) return '';
    if (tab === 'raw') return raw;
    const val = sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
    if (tab === 'schema') {
      return JSON.stringify({ $schema: 'https://json-schema.org/draft/2020-12/schema', ...inferSchema(val) }, null, space);
    }
    if (tab === 'yaml') {
      try { return dumpYaml(val, { indent: indent === '4' ? 4 : 2 }); } catch { return ''; }
    }
    if (tab === 'csv') {
      const t = findTableData(val);
      if (!t) return '';
      const flatRows = t.rows.map((r) => flattenObject(r));
      const keySet: string[] = [];
      for (const r of flatRows) for (const k of Object.keys(r)) if (!keySet.includes(k)) keySet.push(k);
      const matrix: string[][] = [keySet, ...flatRows.map((r) => keySet.map((h) => r[h] ?? ''))];
      return formatCsvRows(matrix, ',', 'needed', false);
    }
    return JSON.stringify(val, null, space);
  }, [parsed, tab, sortKeys, space, indent]);

  const tableText = useMemo(() => {
    if (!parsed.ok) return '';
    const val = sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
    const t = findTableData(val);
    if (!t) return '';
    const flatRows = t.rows.map((r) => flattenObject(r));
    const cols: string[] = [];
    for (const r of flatRows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
    const lines = [
      `${t.rows.length} row${t.rows.length === 1 ? '' : 's'} from ${t.path} · ${cols.length} column${cols.length === 1 ? '' : 's'} · nested keys flattened with dot notation`,
      '',
      ['#', ...cols].join('\t'),
      ...flatRows.map((r, i) => [String(i + 1), ...cols.map((c) => (r[c] === '' || r[c] === undefined ? '-' : r[c]))].join('\t')),
    ];
    return lines.join('\n');
  }, [parsed, sortKeys]);

  const useToolStatusValue = !raw.trim()
    ? 'Paste, type or open JSON'
    : parsed.ok
      ? { text: `${jsonl ? 'Valid JSON Lines' : 'Valid JSON'} · ${formatBytes(new Blob([raw]).size)}`, tone: 'success' as const }
      : { text: `Invalid JSON: line ${parsed.line}, column ${parsed.col}`, tone: 'error' as const };
  useToolStatus(useToolStatusValue);

  const beautify = () => {
    if (!parsed.ok) return;
    const val = sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
    if (jsonl && Array.isArray(val)) setRaw(val.map((item) => JSON.stringify(item)).join('\n'));
    else setRaw(JSON.stringify(val, null, space));
  };

  const minify = () => {
    if (!parsed.ok) return;
    const val = sortKeys ? sortKeysDeep(parsed.value) : parsed.value;
    if (jsonl && Array.isArray(val)) setRaw(val.map((item) => JSON.stringify(item)).join('\n'));
    else setRaw(JSON.stringify(val));
  };

  const doCopy = async () => {
    if (!activeOutput) return;
    await navigator.clipboard.writeText(activeOutput);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const doExport = () => {
    if (!activeOutput) return;
    const ext = tab === 'yaml' ? 'yaml' : tab === 'csv' ? 'csv' : 'json';
    downloadText(activeOutput, `data.${ext}`);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setRaw(await f.text());
    e.target.value = '';
  };

  const lines = raw ? raw.split('\n').length : 1;

  const panel = (
    <>
      <PanelSection title="Document">
        {!raw.trim() ? (
          <p className="text-xs text-muted">No document yet.</p>
        ) : !parsed.ok ? (
          <p className="text-xs text-muted">Fix the error to see statistics.</p>
        ) : stats ? (
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <div><dt className="text-muted">Size</dt><dd className="font-mono font-semibold">{formatBytes(new Blob([raw]).size)}</dd></div>
            <div><dt className="text-muted">Depth</dt><dd className="font-mono font-semibold">{stats.depth}</dd></div>
            <div><dt className="text-muted">Keys</dt><dd className="font-mono font-semibold">{stats.keys}</dd><dd className="font-mono text-2xs text-muted">{stats.uniqueKeys} unique</dd></div>
            <div><dt className="text-muted">Objects</dt><dd className="font-mono font-semibold">{stats.objects}</dd></div>
            <div><dt className="text-muted">Arrays</dt><dd className="font-mono font-semibold">{stats.arrays}</dd></div>
            <div><dt className="text-muted">Values</dt><dd className="font-mono font-semibold">{stats.values}</dd></div>
          </dl>
        ) : null}
      </PanelSection>
      <PanelSection title="Formatting">
        <Field label="Indentation">
          <SegmentedControl
            label="Indentation"
            value={indent}
            onChange={(v) => setIndent(v as '2' | '4' | 'tab')}
            options={[
              { value: '2', label: '2 spaces' },
              { value: '4', label: '4 spaces' },
              { value: 'tab', label: 'Tab' },
            ]}
          />
        </Field>
        <Switch checked={sortKeys} onChange={setSortKeys} label="Sort keys alphabetically" />
        <Switch checked={jsonl} onChange={setJsonl} label="JSON Lines (one value per line)" />
        <div className="flex gap-2">
          <Button size="sm" icon={AlignLeft} disabled={!parsed.ok} onClick={beautify} className="flex-1">Beautify</Button>
          <Button size="sm" icon={Minimize2} disabled={!parsed.ok} onClick={minify} className="flex-1">Minify</Button>
        </div>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Details" panelWidth={288}>
      <ToolActions>
        <Button icon={Copy} size="sm" disabled={!activeOutput} onClick={doCopy}>{copied ? 'Copied' : 'Copy'}</Button>
        <Button variant="primary" icon={Download} size="sm" disabled={!activeOutput} onClick={doExport}>Export</Button>
      </ToolActions>

      <div className="flex h-full min-h-0">
        <div className="relative min-w-0 flex-1 overflow-auto">
          <input ref={fileRef} type="file" accept=".json,.jsonl,.ndjson,.geojson,application/json,text/plain" className="hidden" onChange={onFile} />
          <div className="flex h-full min-h-0 flex-col">
            <div className="flex shrink-0 items-center gap-2 border-b border-[var(--edge)] px-3">
              <div role="tablist" aria-label="JSON views" className="flex items-center gap-4 overflow-x-auto">
                {JSON_TABS.map(([k, label]) => (
                  <button
                    key={k}
                    role="tab"
                    type="button"
                    aria-selected={tab === k}
                    tabIndex={tab === k ? 0 : -1}
                    onClick={() => setTab(k)}
                    className={`relative flex h-11 shrink-0 items-center gap-1.5 text-[13px] font-bold whitespace-nowrap transition-colors duration-[var(--dur-fast)] ${
                      tab === k ? 'text-primary' : 'text-muted hover:text-primary'
                    }`}
                  >
                    {label}
                    {tab === k && <span className="anim-fade absolute inset-x-0 bottom-0 h-1 bg-[var(--ink)]" aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <div className="ml-auto flex items-center gap-1">
                <Button variant="ghost" size="toolbar" icon={FileJson} onClick={() => fileRef.current?.click()}>Open</Button>
                {!raw.trim() && (
                  <Button variant="ghost" size="toolbar" icon={WandSparkles} onClick={() => setRaw(SAMPLE_JSON)}>Sample</Button>
                )}
              </div>
            </div>

            <div className="relative min-h-0 flex-1">
              {tab === 'raw' && (
                <>
                  {!parsed.ok && raw.trim() && (
                    <div role="alert" className="m-3 flex items-start gap-3 rounded-md border-2 border-[var(--danger)] bg-[var(--surface)] px-3 py-2.5 text-sm">
                      <div className="min-w-0 flex-1">
                        <span className="block font-mono text-xs font-bold text-danger">Line {parsed.line}, column {parsed.col}</span>
                        <span className="block text-primary">{parsed.error}</span>
                      </div>
                      <Button size="xs" onClick={() => undefined}>Go to error</Button>
                    </div>
                  )}
                  <div className={`relative flex min-h-0 overflow-hidden bg-inset ${!parsed.ok && raw.trim() ? 'h-[calc(100%-70px)]' : 'h-full'}`}>
                    <div
                      aria-hidden="true"
                      className="w-11 shrink-0 overflow-hidden border-r border-subtle bg-panel py-2 pr-2 text-right font-mono text-[11px] leading-[20px] text-disabled select-none"
                    >
                      {Array.from({ length: Math.max(1, lines) }, (_, i) => (
                        <div key={i}>{i + 1}</div>
                      ))}
                    </div>
                    <div className="relative min-w-0 flex-1">
                      <pre
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 overflow-hidden px-3 py-2 font-mono text-[12.5px] leading-[20px] whitespace-pre [tab-size:2] text-primary"
                        dangerouslySetInnerHTML={{ __html: highlightJson(raw) }}
                      />
                      <textarea
                        aria-label="JSON input"
                        value={raw}
                        onChange={(e) => setRaw(e.target.value)}
                        spellCheck={false}
                        autoCapitalize="off"
                        autoComplete="off"
                        autoCorrect="off"
                        wrap="off"
                        placeholder="Paste JSON here, drop a .json file, or press ⌘O"
                        className="absolute inset-0 size-full resize-none overflow-auto bg-transparent px-3 py-2 font-mono text-[12.5px] leading-[20px] whitespace-pre [tab-size:2] text-transparent caret-[var(--text-primary)] placeholder:text-muted focus:outline-none selection:bg-accent/30 selection:text-transparent"
                      />
                    </div>
                  </div>
                </>
              )}

              {tab !== 'raw' && !raw.trim() && (
                <div className="p-6 text-sm text-muted">Add some JSON in the Raw view first.</div>
              )}

              {tab !== 'raw' && raw.trim() && !parsed.ok && (
                <div className="m-4 rounded-md border border-red-500/40 bg-red-500/10 p-3 font-mono text-xs text-red-600">
                  {parsed.error}
                </div>
              )}

              {tab === 'tree' && parsed.ok && (
                <div className="p-4">
                  <JsonTreeNode value={sortKeys ? sortKeysDeep(parsed.value) : parsed.value} />
                </div>
              )}

              {tab === 'table' && parsed.ok && (
                <pre className="whitespace-pre p-4 font-mono text-[12.5px] leading-relaxed">{`\n${tableText}`}</pre>
              )}

              {(tab === 'schema' || tab === 'yaml' || tab === 'csv') && parsed.ok && (
                <CodeLines text={activeOutput} />
              )}
            </div>
          </div>
        </div>
      </div>
    </ToolLayout>
  );
}


function CsvJsonConverter({ initialDir }: { initialDir: 'csv-to-json' | 'json-to-csv' }) {
  const [dir, setDir] = useState<'csv-to-json' | 'json-to-csv'>(initialDir);
  const [input, setInput] = useState('');
  const [delim, setDelim] = useState<DelimChar>(',');
  const [detectTypes, setDetectTypes] = useState(true);
  const [nestDots, setNestDots] = useState(true);
  const [copied, setCopied] = useState(false);

  const result = useMemo<{ output: string; error: string; count: number }>(() => {
    if (!input.trim()) return { output: '', error: '', count: 0 };
    if (dir === 'csv-to-json') {
      const rows = parseCsvRows(input, delim, false);
      if (rows.length === 0) return { output: '', error: '', count: 0 };
      const headers = rows[0].map((h, i) => h.trim() || `column_${i + 1}`);
      const objs = rows.slice(1).map((r) => {
        const obj: Record<string, unknown> = {};
        headers.forEach((h, i) => {
          const v = detectTypes ? coerceScalar(r[i] ?? '') : (r[i] ?? '');
          if (nestDots && h.includes('.')) setNested(obj, h, v);
          else obj[h] = v;
        });
        return obj;
      });
      return { output: JSON.stringify(objs, null, 2), error: '', count: objs.length };
    }
    try {
      const parsed = JSON.parse(input);
      const arr = Array.isArray(parsed) ? parsed : parsed && typeof parsed === 'object' ? [parsed] : [];
      return { output: jsonToCsvText(parsed, delim), error: '', count: arr.length };
    } catch {
      const p = errorPosition(input, false);
      return { output: '', error: `Invalid JSON at line ${p.line}, column ${p.col}: ${p.message}`, count: 0 };
    }
  }, [input, dir, delim, detectTypes, nestDots]);

  useToolStatus(
    !input.trim()
      ? 'Paste JSON or CSV'
      : result.error
        ? { text: result.error, tone: 'error' }
        : `${result.count} ${dir === 'csv-to-json' ? 'records' : 'rows'} · converted locally`,
  );

  const swap = () => {
    const nextDir = dir === 'csv-to-json' ? 'json-to-csv' : 'csv-to-json';
    setDir(nextDir);
    if (result.output) setInput(result.output);
  };

  const doCopy = async () => {
    if (!result.output) return;
    await navigator.clipboard.writeText(result.output);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  const doExport = () => {
    if (!result.output) return;
    downloadText(result.output, dir === 'csv-to-json' ? 'data.json' : 'data.csv');
  };

  const isCsvIn = dir === 'csv-to-json';

  const panel = (
    <PanelSection title="Conversion">
      <Field label="Direction">
        <SegmentedControl
          label="Direction"
          value={dir}
          onChange={(v) => setDir(v as 'csv-to-json' | 'json-to-csv')}
          options={[
            { value: 'json-to-csv', label: 'JSON → CSV' },
            { value: 'csv-to-json', label: 'CSV → JSON' },
          ]}
        />
      </Field>
      <Field label="Delimiter">
        <SegmentedControl
          label="Delimiter"
          value={delim}
          onChange={(v) => setDelim(v as DelimChar)}
          options={[
            { value: ',', label: 'Comma' },
            { value: ';', label: 'Semicolon' },
            { value: '\t', label: 'Tab' },
            { value: '|', label: 'Pipe' },
          ]}
        />
      </Field>
      {isCsvIn ? (
        <>
          <Switch checked={detectTypes} onChange={setDetectTypes} label="Detect numbers, booleans and nulls" />
          <Switch checked={nestDots} onChange={setNestDots} label="Nest dotted headers (a.b → {a:{b}})" />
        </>
      ) : (
        <p className="text-xs leading-relaxed text-muted">
          Nested objects are flattened to dot-notation columns. Arrays of values are joined with “; ”.
        </p>
      )}
    </PanelSection>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Options" panelWidth={288}>
      <ToolActions>
        <Button variant="ghost" icon={ArrowLeftRight} size="sm" onClick={swap}>Swap</Button>
        <Button icon={Copy} size="sm" disabled={!result.output} onClick={doCopy}>{copied ? 'Copied' : 'Copy'}</Button>
        <Button variant="primary" icon={Download} size="sm" disabled={!result.output} onClick={doExport}>Export</Button>
      </ToolActions>

      <div className="grid h-full min-h-0 gap-3 p-3 max-md:grid-rows-2 md:grid-cols-2">
        <Pane
          title={isCsvIn ? 'CSV' : 'JSON'}
          meta={input ? `${input.length} chars` : undefined}
          accept=".csv,.tsv,.json,.txt"
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput('')}
        >
          <PlainTextArea
            label="Input"
            placeholder={isCsvIn ? 'name,age\nAda,36' : '[{"name": "Ada", "age": 36}]'}
            value={input}
            onChange={setInput}
            wrap={false}
          />
        </Pane>
        <Pane
          title={isCsvIn ? 'JSON' : 'CSV'}
          meta={result.output ? `${result.count} ${isCsvIn ? 'records' : 'rows'}` : undefined}
        >
          {result.error && (
            <p className="shrink-0 px-3 py-2 text-xs font-medium text-danger">{result.error}</p>
          )}
          <PlainTextArea
            label="Output"
            readOnly
            placeholder="Output appears here"
            value={result.output}
            wrap={false}
          />
        </Pane>
      </div>
    </ToolLayout>
  );
}

export const dataJsonLiveTools: Record<string, ComponentType> = {
  'json-studio': () => <JsonStudio initialTab="raw" />,
  'json-formatter': () => <JsonStudio initialTab="raw" />,
  'json-validator': () => <JsonStudio initialTab="raw" />,
  'json-viewer': () => <JsonStudio initialTab="tree" />,
  'json-schema': () => <JsonStudio initialTab="schema" />,
  'csv-to-json': () => <CsvJsonConverter initialDir="csv-to-json" />,
  'json-to-csv': () => <CsvJsonConverter initialDir="json-to-csv" />,
};
