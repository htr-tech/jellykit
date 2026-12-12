import { useMemo, useState, type ComponentType } from 'react';
import { AlignLeft, Download, FolderOpen, Minimize2, X } from 'lucide-react';
import { format as formatSql } from 'sql-formatter';
import * as yaml from 'js-yaml';
import Papa from 'papaparse';
import {
  Button, Checkbox, CodeEditor, CopyButton, Field, IconButton, Input, minifySql, NumberInput, PanelSection, Pane, PlainTextArea,
  SegmentedControl, Select, Switch, Textarea, ToolActions, ToolLayout, ToolPage, TransformLayout, downloadText, useDebounced, useFilePicker, useTextHandoff, useToolStatus,
} from '../shared/kit';
import { usePendingFile } from '../shared/ui';


const SQL_DIALECTS = [
  ['sql', 'Standard SQL'],
  ['postgresql', 'PostgreSQL'],
  ['mysql', 'MySQL'],
  ['mariadb', 'MariaDB'],
  ['sqlite', 'SQLite'],
  ['transactsql', 'SQL Server (T-SQL)'],
  ['plsql', 'Oracle PL/SQL'],
  ['bigquery', 'BigQuery'],
  ['snowflake', 'Snowflake'],
  ['redshift', 'Redshift'],
  ['spark', 'Spark SQL'],
  ['duckdb', 'DuckDB'],
  ['trino', 'Trino / Presto'],
] as const;

function SqlFormatStudio({ initialMode }: { initialMode: 'format' | 'minify' }) {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'format' | 'minify'>(initialMode);
  const [dialect, setDialect] = useState('sql');
  const [keywordCase, setKeywordCase] = useState<'upper' | 'lower' | 'preserve'>('upper');
  const [indent, setIndent] = useState(2);
  const [tabs, setTabs] = useState(false);
  const [dense, setDense] = useState(false);
  useTextHandoff(null, setInput);
  usePendingFile((f) => { void f.text().then(setInput); });
  const debInput = useDebounced(input, 200);

  const { output, error } = useMemo(() => {
    if (!debInput.trim()) return { output: '', error: null as string | null };
    try {
      if (mode === 'minify') return { output: minifySql(debInput), error: null };
      return {
        output: formatSql(debInput, {
          language: dialect as 'sql', tabWidth: indent, useTabs: tabs, keywordCase,
          denseOperators: dense, linesBetweenQueries: 1,
        } as Parameters<typeof formatSql>[1]),
        error: null,
      };
    } catch (e) { return { output: '', error: String((e as Error).message).split('\n')[0] }; }
  }, [debInput, mode, dialect, keywordCase, indent, tabs, dense]);

  useToolStatus(error ? { text: `Could not parse SQL: ${error}`, tone: 'error' }
    : output ? `${mode === 'format' ? 'Formatted' : 'Minified'} · ${output.length.toLocaleString()} chars` : 'Paste SQL to format');

  const panel = (
    <PanelSection title="Formatting">
      <Field label="Mode">
        <SegmentedControl value={mode} onChange={setMode} options={[
          { value: 'format', label: <span className="flex items-center gap-1"><AlignLeft className="size-3" />Format</span> },
          { value: 'minify', label: <span className="flex items-center gap-1"><Minimize2 className="size-3" />Minify</span> },
        ]} />
      </Field>
      <Field label="Dialect">{(id) => (
        <Select id={id} value={dialect} onChange={(e) => setDialect(e.target.value)} disabled={mode === 'minify'}>
          {SQL_DIALECTS.map(([val, label]) => <option key={val} value={val}>{label}</option>)}
        </Select>
      )}</Field>
      <Field label="Keyword case">
        <SegmentedControl value={keywordCase} onChange={setKeywordCase} options={[
          { value: 'upper', label: 'UPPER' }, { value: 'lower', label: 'lower' }, { value: 'preserve', label: 'Preserve' },
        ]} />
      </Field>
      <Field label="Indent width">{(id) => <NumberInput id={id} value={indent} min={1} max={8} onChange={setIndent} disabled={tabs} />}</Field>
      <Switch label="Indent with tabs" checked={tabs} onChange={setTabs} />
      <Switch label="Dense operators (a=b)" checked={dense} onChange={setDense} />
    </PanelSection>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Options">
      <ToolActions>
        <CopyButton text={output} disabled={!output} />
        <Button variant="primary" icon={Download} disabled={!output} onClick={() => downloadText(output + '\n', mode === 'minify' ? 'query.min.sql' : 'query.sql', 'application/sql')}>Export</Button>
      </ToolActions>
      <div className="grid h-full min-h-0 gap-3 p-3 max-md:grid-rows-2 md:grid-cols-2">
        <Pane title="Input" onOpenFile={setInput} accept=".sql,text/plain" onClear={() => setInput('')}
          actions={input ? undefined : (
            <button type="button" className="mr-1 text-2xs text-accent hover:underline" onClick={() => setInput('select u.id, u.name, count(o.id) as orders, sum(o.total) as revenue from users u left join orders o on o.user_id = u.id and o.status = \'paid\' where u.created_at >= \'2026-01-01\' and u.country in (\'US\',\'CA\') group by u.id, u.name having count(o.id) > 2 order by revenue desc limit 50;')}>Sample</button>
          )}>
          <CodeEditor label="SQL input" value={input} onChange={setInput} language="sql" className="min-h-0 flex-1" placeholder="Paste SQL here" />
        </Pane>
        <Pane title="Output">
          {error && <p role="alert" className="border-b border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">{error}. Check the dialect setting or the syntax near the reported position.</p>}
          <CodeEditor label="Formatted SQL" value={output} readOnly language="sql" className="min-h-0 flex-1" placeholder="Formatted SQL appears here" />
        </Pane>
      </div>
    </ToolLayout>
  );
}


const YAML_SAMPLE = `# Service configuration
service:
  name: jellykit
  replicas: 3
  ports: [80, 443]
  env:
    LOG_LEVEL: info
    FEATURES:
      - local-first
      - offline
`;

function YamlStudio({ initialMode, showSortKeys = false }: { initialMode: 'format' | 'y2j' | 'j2y'; showSortKeys?: boolean }) {
  const [mode, setMode] = useState<'format' | 'y2j' | 'j2y'>(initialMode);
  const [indent, setIndent] = useState(2);
  const [sortKeys, setSortKeys] = useState(false);
  const [input, setInput] = useState(initialMode === 'j2y' ? JSON.stringify({ name: 'jellykit', version: 2 }, null, 2) : YAML_SAMPLE);

  const { output, error, docs } = useMemo(() => {
    if (!input.trim()) return { output: '', error: '', docs: 0 };
    try {
      if (mode === 'j2y') {
        const parsed = JSON.parse(input);
        return { output: yaml.dump(parsed, { indent, sortKeys }), error: '', docs: 1 };
      }
      const loaded = yaml.loadAll(input);
      if (mode === 'y2j') {
        return {
          output: JSON.stringify(loaded.length === 1 ? loaded[0] : loaded, null, indent),
          error: '',
          docs: loaded.length,
        };
      }
      return {
        output: loaded.map((d) => yaml.dump(d, { indent, sortKeys })).join('---\n'),
        error: '',
        docs: loaded.length,
      };
    } catch (e) {
      const ye = e as { reason?: string; message?: string; mark?: { line?: number; column?: number } };
      const reason = ye.reason || (e instanceof Error ? e.message : 'Invalid YAML');
      const line = (ye.mark?.line ?? 0) + 1;
      const col = (ye.mark?.column ?? 0) + 1;
      return { output: '', error: `Line ${line}, column ${col}: ${reason}`, docs: 0 };
    }
  }, [mode, input, indent, sortKeys]);

  useToolStatus(!input.trim() ? `Paste ${mode === 'j2y' ? 'JSON' : 'YAML'}` : error ? { text: 'Invalid input', tone: 'error' } : `Valid · ${docs} ${docs === 1 ? 'document' : 'documents'}`);

  const inLabel = mode === 'j2y' ? 'JSON' : 'YAML';
  const outLabel = mode === 'y2j' ? 'JSON' : 'YAML';

  const downloadOutput = () => {
    const blob = new Blob([output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = mode === 'y2j' ? 'data.json' : 'data.yaml';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <SegmentedControl
          label="Mode"
          value={mode}
          onChange={(v) => setMode(v as 'format' | 'y2j' | 'j2y')}
          options={[
            { value: 'format', label: 'Format YAML' },
            { value: 'y2j', label: 'YAML → JSON' },
            { value: 'j2y', label: 'JSON → YAML' },
          ]}
        />
        <Field label="Indent">
          <SegmentedControl
            label="Indent"
            size="xs"
            value={String(indent)}
            onChange={(v) => setIndent(Number(v))}
            options={[{ value: '2', label: '2' }, { value: '4', label: '4' }]}
          />
        </Field>
        {(showSortKeys || mode !== 'y2j') && <Checkbox checked={sortKeys} onChange={setSortKeys} label="Sort keys" />}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <Pane
          title={inLabel}
          className="min-h-[220px]"
          accept=".yaml,.yml,.json,.txt"
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput('')}
        >
          <PlainTextArea
            label={inLabel}
            placeholder="Type, paste or drop a text file"
            value={input}
            onChange={setInput}
          />
        </Pane>
        <Pane
          title={outLabel}
          className="min-h-[220px]"
          meta={
            error
              ? <span className="text-danger">{error}</span>
              : <span className="text-success">✓ Valid</span>
          }
          actions={
            <>
              <CopyButton iconOnly size="xs" label={`Copy ${outLabel.toLowerCase()}`} text={output} />
              <IconButton icon={Download} size="xs" label="Download" onClick={downloadOutput} />
            </>
          }
        >
          <PlainTextArea label={outLabel} readOnly value={output} />
        </Pane>
      </div>
    </div>
  );
}


const XML_SAMPLE = `<?xml version="1.0" encoding="UTF-8"?><catalog><book id="bk101" lang="en"><author>Gambardella, Matthew</author><title>XML Developer's Guide</title><price currency="USD">44.95</price></book><book id="bk102"><author>Ralls, Kim</author><title>Midnight Rain</title><price currency="USD">5.95</price><!-- on sale --></book></catalog>`;

function formatXmlString(xml: string, indentStr: string): string {
  const tokens = xml.replace(/>\s+</g, '><').replace(/(>)(<)(\/*)/g, '$1\n$2$3').split('\n');
  let pad = 0;
  return tokens
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      if (/^<\/\w/.test(trimmed)) pad = Math.max(0, pad - 1);
      const out = `${indentStr.repeat(pad)}${trimmed}`;
      if (/^<\w[^>]*[^/]>.*$/.test(trimmed) && !/<\/\w+>/.test(trimmed) && !trimmed.startsWith('<?') && !trimmed.startsWith('<!--')) {
        pad++;
      }
      return out;
    })
    .filter(Boolean)
    .join('\n');
}

function xmlStats(doc: Document): { elements: number; depth: number } {
  let elements = 0;
  let maxDepth = 0;
  const walk = (el: Element, d: number) => {
    elements++;
    if (d > maxDepth) maxDepth = d;
    for (const child of Array.from(el.children)) walk(child, d + 1);
  };
  walk(doc.documentElement, 1);
  return { elements, depth: maxDepth };
}

function XmlStudio({ initialMode }: { initialMode: 'format' | 'minify' | 'validate' }) {
  const [mode, setMode] = useState<'format' | 'minify' | 'validate'>(initialMode);
  const [indent, setIndent] = useState<'2' | '4' | 'tab'>('2');
  const [input, setInput] = useState(XML_SAMPLE);

  const { output, error, stats } = useMemo(() => {
    if (!input.trim()) return { output: '', error: null as string | null, stats: null as { elements: number; depth: number } | null };
    const doc = new DOMParser().parseFromString(input, 'application/xml');
    const parseErr = doc.querySelector('parsererror');
    if (parseErr) return { output: '', error: parseErr.textContent?.trim() || 'Malformed XML', stats: null };
    const st = xmlStats(doc);
    if (mode === 'validate') return { output: '✓ Well-formed XML', error: null, stats: st };
    if (mode === 'minify') return { output: input.replace(/>\s+</g, '><').trim(), error: null, stats: st };
    const ind = indent === 'tab' ? '\t' : indent === '4' ? '    ' : '  ';
    return { output: formatXmlString(input, ind), error: null, stats: st };
  }, [input, mode, indent]);

  useToolStatus(
    error ? { text: 'Not well-formed', tone: 'error' }
      : stats ? `Well-formed · ${stats.elements} elements · depth ${stats.depth}` : 'Paste XML',
  );

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={error ?? output}
      inputLabel="XML"
      outputLabel={mode === 'validate' ? 'Result' : mode === 'minify' ? 'Minified' : 'Formatted'}
      outputMeta={
        error ? <span className="text-danger">Error</span>
          : stats ? <span className="text-success">✓ Well-formed</span> : undefined
      }
      downloadName={mode === 'validate' ? undefined : 'formatted.xml'}
      options={
        <>
          <SegmentedControl
            label="Mode"
            value={mode}
            onChange={(v) => setMode(v as 'format' | 'minify' | 'validate')}
            options={[{ value: 'format', label: 'Format' }, { value: 'minify', label: 'Minify' }, { value: 'validate', label: 'Validate' }]}
          />
          {mode === 'format' && (
            <Field label="Indent">
              <SegmentedControl
                label="Indent"
                size="xs"
                value={indent}
                onChange={(v) => setIndent(v as '2' | '4' | 'tab')}
                options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: 'tab', label: 'Tab' }]}
              />
            </Field>
          )}
          <p className="pb-1.5 text-xs text-secondary">
            Checks well-formedness (matching tags, quoted attributes, one root). DTD/XSD schema validation isn’t performed.
          </p>
        </>
      }
    />
  );
}


const CSV_SQL_SAMPLE = `id,name,email,signed_up,active
1,Ada Lovelace,ada@example.com,2024-03-01,true
2,Alan Turing,alan@example.com,2024-04-12,false
3,Grace O'Hopper,grace@example.com,2024-05-20,true`;

const JSON_SQL_SAMPLE = `[
  { "id": 1, "name": "Ada Lovelace", "score": 9.5 },
  { "id": 2, "name": "Alan Turing", "score": 8 }
]`;

type SqlDialect = 'postgres' | 'mysql' | 'sqlite' | 'mssql' | 'sqlserver';

function quoteIdent(name: string, dialect: SqlDialect): string {
  if (dialect === 'mysql') return `\`${name.replace(/`/g, '``')}\``;
  if (dialect === 'mssql' || dialect === 'sqlserver') return `[${name.replace(/]/g, ']]')}]`;
  return `"${name.replace(/"/g, '""')}"`;
}

const isInt = (s: string) => /^-?\d+$/.test(s);
const isNum = (s: string) => /^-?\d+(\.\d+)?$/.test(s);
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const isBool = (s: string) => s === 'true' || s === 'false';

function columnType(values: unknown[]): string {
  const list = values.map((v) => String(v ?? ''));
  if (list.every(isBool)) return 'BOOLEAN';
  if (list.every(isInt)) return 'BIGINT';
  if (list.every(isNum)) return 'NUMERIC';
  if (list.every(isDate)) return 'DATE';
  return 'TEXT';
}

function sqlLiteral(v: unknown, emptyToNull: boolean): string {
  if (v === null || v === undefined || (emptyToNull && v === '')) return 'NULL';
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v === 'boolean') return v ? 'TRUE' : 'FALSE';
  const s = String(v);
  if (isNum(s)) return s;
  if (isBool(s)) return s === 'true' ? 'TRUE' : 'FALSE';
  return `'${s.replace(/'/g, "''")}'`;
}

function SqlInsertStudio({ initialFormat }: { initialFormat: 'csv' | 'json' }) {
  const [dialect, setDialect] = useState<SqlDialect>('postgres');
  const [fmt, setFmt] = useState<'csv' | 'json'>(initialFormat);
  const [table, setTable] = useState('users');
  const [batchSize, setBatchSize] = useState(100);
  const [createTable, setCreateTable] = useState(true);
  const [emptyNull, setEmptyNull] = useState(true);
  const [input, setInput] = useState(initialFormat === 'json' ? JSON_SQL_SAMPLE : CSV_SQL_SAMPLE);

  const { sql, rowCount, error } = useMemo(() => {
    try {
      let rows: Array<Record<string, unknown>> = [];
      if (fmt === 'csv') {
        const parsed = Papa.parse<Record<string, unknown>>(input.trim(), { header: true, skipEmptyLines: true });
        rows = parsed.data;
      } else {
        const parsed = JSON.parse(input);
        rows = Array.isArray(parsed) ? parsed : [parsed];
      }
      if (!rows.length) return { sql: '', rowCount: 0, error: '' };
      const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r || {}))));
      const tName = quoteIdent(table || 'records', dialect);
      const colList = cols.map((c) => quoteIdent(c, dialect)).join(', ');
      const lines: string[] = [];
      if (createTable) {
        const defs = cols.map((c) => `  ${quoteIdent(c, dialect)} ${columnType(rows.map((r) => r?.[c]))}`);
        lines.push(`CREATE TABLE ${tName} (\n${defs.join(',\n')}\n);`);
      }
      const step = Math.max(1, batchSize);
      for (let i = 0; i < rows.length; i += step) {
        const chunk = rows.slice(i, i + step);
        const values = chunk
          .map((r) => `(${cols.map((c) => sqlLiteral(r?.[c], emptyNull)).join(', ')})`)
          .join(',\n  ');
        lines.push(`INSERT INTO ${tName} (${colList}) VALUES\n  ${values};`);
      }
      return { sql: lines.join('\n\n'), rowCount: rows.length, error: '' };
    } catch {
      return { sql: '', rowCount: 0, error: fmt === 'json' ? 'Invalid JSON.' : 'Invalid CSV.' };
    }
  }, [dialect, fmt, table, batchSize, createTable, emptyNull, input]);

  useToolStatus(error ? { text: error, tone: 'error' } : `${rowCount} rows → SQL`);

  const downloadSql = () => {
    const blob = new Blob([sql], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(table || 'records').replace(/[^\w.-]+/g, '_')}.sql`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <Field label="Dialect">
          <Select value={dialect} onChange={(e) => setDialect(e.target.value as SqlDialect)}>
            <option value="postgres">PostgreSQL</option>
            <option value="mysql">MySQL / MariaDB</option>
            <option value="sqlite">SQLite</option>
            <option value="sqlserver">SQL Server</option>
          </Select>
        </Field>
        <SegmentedControl
          label="Input"
          size="xs"
          value={fmt}
          onChange={(v) => setFmt(v as 'csv' | 'json')}
          options={[{ value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }]}
        />
        <Field label="Table">
          <Input value={table} onChange={(e) => setTable(e.target.value)} className="w-36 font-mono" />
        </Field>
        <Field label="Rows per INSERT">
          <NumberInput
            min={1}
            max={10000}
            step={1}
            value={batchSize}
            onChange={setBatchSize}
          />
        </Field>
        <Checkbox checked={createTable} onChange={setCreateTable} label="CREATE TABLE" />
        <Checkbox checked={emptyNull} onChange={setEmptyNull} label="Empty → NULL" />
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <Pane
          title={fmt.toUpperCase()}
          className="min-h-[220px]"
          accept=".csv,.tsv,.json,.txt"
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput('')}
        >
          <PlainTextArea
            label={fmt.toUpperCase()}
            placeholder="Type, paste or drop a text file"
            value={input}
            onChange={setInput}
          />
        </Pane>
        <Pane
          title="SQL"
          className="min-h-[220px]"
          meta={error ? <span className="text-danger">{error}</span> : undefined}
          actions={
            <>
              <CopyButton iconOnly size="xs" label="Copy sql" text={sql} />
              <IconButton icon={Download} size="xs" label="Download" disabled={Boolean(error)} onClick={downloadSql} />
            </>
          }
        >
          <PlainTextArea label="SQL" readOnly value={sql} />
        </Pane>
      </div>
    </div>
  );
}


function SqlInClauseTool() {
  const [dialect, setDialect] = useState<SqlDialect>('postgres');
  const [column, setColumn] = useState('id');
  const [quoting, setQuoting] = useState<'auto' | 'always' | 'never'>('auto');
  const [dedupe, setDedupe] = useState(true);
  const [input, setInput] = useState('1042\n1043\n1050\n1043\n1099');

  const { sql, count } = useMemo(() => {
    const raw = input.split(/[\r\n,]+/).map((s) => s.trim()).filter(Boolean);
    const items = dedupe ? Array.from(new Set(raw)) : raw;
    const formatted = items.map((v) => {
      if (quoting === 'never') return v;
      if (quoting === 'always') return `'${v.replace(/'/g, "''")}'`;
      return isNum(v) ? v : `'${v.replace(/'/g, "''")}'`;
    });
    const col = column.trim() ? `${quoteIdent(column.trim(), dialect)} ` : '';
    return {
      sql: items.length ? `${col}IN (\n  ${formatted.join(', ')}\n)` : '',
      count: items.length,
    };
  }, [dialect, column, quoting, dedupe, input]);

  useToolStatus(`${input.split(/[\r\n,]+/).filter((s) => s.trim()).length} values → SQL`);

  const picker = useFilePicker({
    onFiles: async (files) => {
      const t = await files[0]?.text();
      if (t !== undefined) setInput(t);
    },
  });

  return (
    <ToolPage wide>
      <ToolActions>
        {picker.input}
        <IconButton icon={FolderOpen} label="Open file" size="xs" onClick={picker.open} />
        <IconButton icon={X} label="Clear" size="xs" onClick={() => setInput('')} />
        <CopyButton iconOnly size="xs" text={sql} label="Copy sql" disabled={!sql} />
        <IconButton icon={Download} label="Download" size="xs" disabled={!sql} onClick={() => downloadText(sql, 'in-clause.sql')} />
      </ToolActions>
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Dialect">
          <Select value={dialect} onChange={(e) => setDialect(e.target.value as SqlDialect)}>
            <option value="postgres">PostgreSQL</option>
            <option value="mysql">MySQL / MariaDB</option>
            <option value="sqlite">SQLite</option>
            <option value="mssql">SQL Server</option>
          </Select>
        </Field>
        <Field label="Column" className="w-36">
          <Input value={column} onChange={(e) => setColumn(e.target.value)} className="mono" />
        </Field>
        <SegmentedControl
          value={quoting}
          onChange={(v) => setQuoting(v as 'auto' | 'always' | 'never')}
          options={[
            { value: 'auto', label: 'Auto' },
            { value: 'always', label: "'Always'" },
            { value: 'never', label: 'Never' },
          ]}
        />
        <Checkbox checked={dedupe} onChange={setDedupe} label="Remove duplicates" />
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <div className="card flex flex-col gap-2 p-3">
          <span className="label">Values (one per line)</span>
          <Textarea
            aria-label="Values (one per line)"
            placeholder="Type, paste or drop a text file"
            rows={12}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            className="mono text-[13px]"
          />
        </div>
        <div className="card flex flex-col gap-2 p-3">
          <span className="label">SQL</span>
          <Textarea aria-label="SQL" readOnly rows={12} value={sql} className="mono text-[13px]" />
        </div>
      </div>
    </ToolPage>
  );
}

export const developerSqlLiveTools: Record<string, ComponentType> = {
  'sql-formatter': () => <SqlFormatStudio initialMode="format" />,
  'sql-minifier': () => <SqlFormatStudio initialMode="minify" />,
  'yaml-formatter': () => <YamlStudio initialMode="format" showSortKeys />,
  'yaml-json': () => <YamlStudio initialMode="y2j" />,
  'xml-formatter': () => <XmlStudio initialMode="format" />,
  'xml-validator': () => <XmlStudio initialMode="validate" />,
  'csv-to-sql': () => <SqlInsertStudio initialFormat="csv" />,
  'json-to-sql': () => <SqlInsertStudio initialFormat="json" />,
  'sql-insert-generator': () => <SqlInsertStudio initialFormat="csv" />,
  'sql-in-clause': () => <SqlInClauseTool />,
};
