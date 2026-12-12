import { useMemo, useState, type ComponentType } from 'react';
import Papa from 'papaparse';
import { Checkbox, Field, Input, NumberInput, SegmentedControl, Select, TransformLayout, useTextHandoff, useToolStatus } from '../shared/kit';


type Dialect = 'postgres' | 'mysql' | 'sqlite' | 'sqlserver';
const DIALECTS = [
  { value: 'postgres', label: 'PostgreSQL' },
  { value: 'mysql', label: 'MySQL / MariaDB' },
  { value: 'sqlite', label: 'SQLite' },
  { value: 'sqlserver', label: 'SQL Server' },
];
const CSV_SAMPLE = 'id,name,email,signed_up,active\n1,Ada Lovelace,ada@example.com,2024-03-01,true\n2,Alan Turing,alan@example.com,2024-04-12,false\n3,Grace O\'Hopper,grace@example.com,2024-05-20,true';
const JSON_SAMPLE = '[\n  { "id": 1, "name": "Ada Lovelace", "score": 9.5 },\n  { "id": 2, "name": "Alan Turing", "score": 8 }\n]';

function quoteIdent(name: string, dialect: Dialect) {
  return dialect === 'mysql' ? `\`${name.replace(/`/g, '``')}\``
    : dialect === 'sqlserver' ? `[${name.replace(/]/g, ']]')}]`
      : `"${name.replace(/"/g, '""')}"`;
}
const TYPES: Record<Dialect, Record<string, string>> = {
  postgres: { integer: 'BIGINT', decimal: 'NUMERIC', boolean: 'BOOLEAN', date: 'DATE', timestamp: 'TIMESTAMP', text: 'TEXT' },
  mysql: { integer: 'BIGINT', decimal: 'DECIMAL(18,6)', boolean: 'TINYINT(1)', date: 'DATE', timestamp: 'DATETIME', text: 'TEXT' },
  sqlite: { integer: 'INTEGER', decimal: 'REAL', boolean: 'INTEGER', date: 'TEXT', timestamp: 'TEXT', text: 'TEXT' },
  sqlserver: { integer: 'BIGINT', decimal: 'DECIMAL(18,6)', boolean: 'BIT', date: 'DATE', timestamp: 'DATETIME2', text: 'NVARCHAR(MAX)' },
};

function inClause(items: string[], opts: { column: string; quote: string; dedupe: boolean; perLine: number; dialect: Dialect }) {
  let vals = items.map((s) => s.trim()).filter(Boolean);
  if (opts.dedupe) vals = [...new Set(vals)];
  const numeric = vals.every((v) => /^-?\d+(\.\d+)?$/.test(v));
  const fmt = vals.map((v) => opts.quote === 'never' || (opts.quote === 'auto' && numeric) ? v : `'${v.replace(/'/g, "''")}'`);
  const lines: string[] = [];
  for (let i = 0; i < fmt.length; i += Math.max(1, opts.perLine)) lines.push(fmt.slice(i, i + opts.perLine).join(', '));
  const col = opts.column.trim() ? `${quoteIdent(opts.column.trim(), opts.dialect)} ` : '';
  return `${col}IN (\n  ${lines.join(',\n  ')}\n)`;
}

function jsonToTable(data: unknown): { columns: string[]; rows: unknown[][] } {
  const arr = (Array.isArray(data) ? data : data && typeof data === 'object' ? (Object.values(data).find(Array.isArray) ?? [data]) : [])
    .filter((v): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v));
  if (!arr.length) throw Error('Expected an array of objects, e.g. [{"id": 1, "name": "Ada"}].');
  const columns = [...new Set(arr.flatMap((o) => Object.keys(o)))];
  return { columns, rows: arr.map((o) => columns.map((c) => o[c] ?? null)) };
}

function literal(value: unknown, kind: string, dialect: Dialect, emptyAsNull = true) {
  if (value == null || (emptyAsNull && value === '')) return 'NULL';
  if (kind === 'integer' || kind === 'decimal') {
    const n = Number(value);
    return Number.isFinite(n) ? String(n) : 'NULL';
  }
  if (kind === 'boolean') {
    const b = /^(true|1|yes|y|t)$/i.test(String(value));
    return dialect === 'mysql' || dialect === 'sqlserver' || dialect === 'sqlite' ? (b ? '1' : '0') : (b ? 'TRUE' : 'FALSE');
  }
  if (typeof value === 'object') value = JSON.stringify(value);
  return `${dialect === 'sqlserver' && /[^\x00-\x7f]/.test(String(value)) ? 'N' : ''}'${String(value).replace(/'/g, "''")}'`;
}

function toInserts(columns: string[], rows: unknown[][], opts: { table: string; dialect: Dialect; batch: number; createTable: boolean; emptyAsNull: boolean }) {
  const kinds = columns.map((_, ci) => {
    const vals = rows.map((r) => r[ci]).filter((v) => v != null && v !== '');
    if (!vals.length) return 'text';
    if (vals.every((v) => typeof v === 'boolean' || /^(true|false)$/i.test(String(v)))) return 'boolean';
    if (vals.every((v) => /^-?\d{1,15}$/.test(String(v)))) return 'integer';
    if (vals.every((v) => /^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(String(v)))) return 'decimal';
    if (vals.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)))) return 'date';
    if (vals.every((v) => /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(String(v)))) return 'timestamp';
    return 'text';
  });
  const table = quoteIdent(opts.table || 'my_table', opts.dialect);
  const colList = columns.map((c) => quoteIdent(c, opts.dialect)).join(', ');
  const blocks: string[] = [];
  if (opts.createTable) blocks.push(`CREATE TABLE ${table} (\n${columns.map((c, i) => `  ${quoteIdent(c, opts.dialect)} ${TYPES[opts.dialect][kinds[i]]}`).join(',\n')}\n);\n`);
  const size = Math.max(1, opts.batch);
  for (let i = 0; i < rows.length; i += size) {
    const tuples = rows.slice(i, i + size).map((r) => `(${columns.map((_, ci) => literal(r[ci], kinds[ci], opts.dialect, opts.emptyAsNull)).join(', ')})`);
    blocks.push(`INSERT INTO ${table} (${colList}) VALUES\n  ${tuples.join(',\n  ')};`);
  }
  return blocks.join('\n');
}

function SqlTools({ mode, from }: { mode: 'insert' | 'in'; from?: 'csv' | 'json' }) {
  const [fromState, setFromState] = useState<'csv' | 'json'>(from ?? 'csv');
  const [input, setInput] = useState(mode === 'in' ? '1042\n1043\n1050\n1043\n1099' : (from ?? 'csv') === 'json' ? JSON_SAMPLE : CSV_SAMPLE);
  const [dialect, setDialect] = useState<Dialect>('postgres');
  const [table, setTable] = useState('users');
  const [batch, setBatch] = useState(100);
  const [createTable, setCreateTable] = useState(true);
  const [emptyAsNull, setEmptyAsNull] = useState(true);
  const [column, setColumn] = useState('id');
  const [quote, setQuote] = useState('auto');
  const [dedupe, setDedupe] = useState(true);
  useTextHandoff(null, setInput);

  const res = useMemo(() => {
    if (!input.trim()) return { out: '', error: null as string | null, rows: 0 };
    try {
      if (mode === 'in') {
        const items = input.split(/[\n,;\t]+/);
        return { out: inClause(items, { column, quote, dedupe, perLine: 10, dialect }), error: null, rows: items.filter((s) => s.trim()).length };
      }
      if (fromState === 'json') {
        const { columns, rows } = jsonToTable(JSON.parse(input));
        return { out: toInserts(columns, rows, { table, dialect, batch, createTable, emptyAsNull }), error: null, rows: rows.length };
      }
      const parsed = Papa.parse<string[]>(input.trim(), { skipEmptyLines: true });
      if (parsed.data.length < 2) return { out: '', error: 'Need a header row and at least one data row.', rows: 0 };
      const [columns, ...rows] = parsed.data;
      return { out: toInserts(columns, rows, { table, dialect, batch, createTable, emptyAsNull }), error: null, rows: rows.length };
    } catch (e) {
      return { out: '', error: e instanceof SyntaxError ? 'Invalid JSON.' : (e as Error).message, rows: 0 };
    }
  }, [input, mode, fromState, dialect, table, batch, createTable, emptyAsNull, column, quote, dedupe]);

  useToolStatus(res.error ? { text: res.error, tone: 'error' } : `${res.rows} ${mode === 'in' ? 'values' : 'rows'} → SQL`);

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={res.out}
      inputLabel={mode === 'in' ? 'Values (one per line)' : fromState === 'json' ? 'JSON' : 'CSV'}
      outputLabel="SQL"
      outputMeta={res.error ? <span className="text-danger">{res.error}</span> : undefined}
      downloadName={`${table || 'query'}.sql`}
      options={
        <>
          <Field label="Dialect">
            {(id) => (
              <Select id={id} value={dialect} onChange={(e) => setDialect(e.target.value as Dialect)}>
                {DIALECTS.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
              </Select>
            )}
          </Field>
          {mode === 'insert' ? (
            <>
              <SegmentedControl label="Input" size="xs" value={fromState} onChange={(v) => { const f = v as 'csv' | 'json'; setFromState(f); setInput(f === 'json' ? JSON_SAMPLE : CSV_SAMPLE); }} options={[{ value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }]} />
              <Field label="Table">
                {(id) => <Input id={id} value={table} onChange={(e) => setTable(e.target.value)} className="w-36 font-mono" />}
              </Field>
              <Field label="Rows per INSERT">
                {(id) => <NumberInput id={id} value={batch} min={1} max={10000} onChange={setBatch} />}
              </Field>
              <Checkbox label="CREATE TABLE" checked={createTable} onChange={setCreateTable} />
              <Checkbox label="Empty → NULL" checked={emptyAsNull} onChange={setEmptyAsNull} />
            </>
          ) : (
            <>
              <Field label="Column">
                {(id) => <Input id={id} value={column} onChange={(e) => setColumn(e.target.value)} className="w-32 font-mono" />}
              </Field>
              <SegmentedControl label="Quotes" size="xs" value={quote} onChange={setQuote} options={[{ value: 'auto', label: 'Auto' }, { value: 'always', label: "'Always'" }, { value: 'never', label: 'Never' }]} />
              <Checkbox label="Remove duplicates" checked={dedupe} onChange={setDedupe} />
            </>
          )}
        </>
      }
    />
  );
}

export const sqlToolsExact: Record<string, ComponentType> = {
  'csv-to-sql': () => <SqlTools mode="insert" from="csv" />,
  'json-to-sql': () => <SqlTools mode="insert" from="json" />,
  'sql-insert-generator': () => <SqlTools mode="insert" from="csv" />,
  'sql-in-clause': () => <SqlTools mode="in" />,
};
