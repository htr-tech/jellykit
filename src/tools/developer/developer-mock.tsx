import { useMemo, useState, type ComponentType } from 'react';
import { Dices, Download, Plus, Trash2 } from 'lucide-react';
import {
  Button, CopyButton, Field, IconButton, Input, MiniTable, NumberInput, PanelSection, SegmentedControl, Select,
  ToolActions, ToolLayout, downloadText, useToolStatus,
} from '../shared/kit';


type MockFormat = 'json' | 'csv' | 'sql' | 'ts';

type FieldKind =
  | 'id'
  | 'uuid'
  | 'firstName'
  | 'lastName'
  | 'fullName'
  | 'email'
  | 'username'
  | 'phone'
  | 'company'
  | 'jobTitle'
  | 'street'
  | 'city'
  | 'country'
  | 'zip'
  | 'lat'
  | 'lng'
  | 'integer'
  | 'decimal'
  | 'price'
  | 'boolean'
  | 'date'
  | 'datetime'
  | 'timestamp'
  | 'word'
  | 'sentence'
  | 'paragraph'
  | 'color'
  | 'url'
  | 'ipv4'
  | 'status'
  | 'enum'
  | 'constant';

interface FieldDef {
  name: string;
  kind: FieldKind;
  min?: number;
  max?: number;
  options?: string;
  nullRate?: number;
}

const FIELD_KINDS: Array<{ value: FieldKind; label: string }> = [
  { value: 'id', label: 'Sequential ID' },
  { value: 'uuid', label: 'UUID' },
  { value: 'firstName', label: 'First name' },
  { value: 'lastName', label: 'Last name' },
  { value: 'fullName', label: 'Full name' },
  { value: 'email', label: 'Email (example.com)' },
  { value: 'username', label: 'Username' },
  { value: 'phone', label: 'Phone (555)' },
  { value: 'company', label: 'Company' },
  { value: 'jobTitle', label: 'Job title' },
  { value: 'street', label: 'Street address' },
  { value: 'city', label: 'City' },
  { value: 'country', label: 'Country' },
  { value: 'zip', label: 'Postal code' },
  { value: 'lat', label: 'Latitude' },
  { value: 'lng', label: 'Longitude' },
  { value: 'integer', label: 'Integer (range)' },
  { value: 'decimal', label: 'Decimal (range)' },
  { value: 'price', label: 'Price' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'date', label: 'Date' },
  { value: 'datetime', label: 'ISO date-time' },
  { value: 'timestamp', label: 'Unix timestamp' },
  { value: 'word', label: 'Word' },
  { value: 'sentence', label: 'Sentence' },
  { value: 'paragraph', label: 'Paragraph' },
  { value: 'color', label: 'Hex color' },
  { value: 'url', label: 'URL (example.com)' },
  { value: 'ipv4', label: 'IPv4 (documentation range)' },
  { value: 'status', label: 'Status' },
  { value: 'enum', label: 'One of…' },
  { value: 'constant', label: 'Constant' },
];

const FIRST = 'Ada Alan Grace Linus Margaret Ken Barbara Dennis Radia Tim Katherine Guido Frances Donald Hedy Bjarne Sophie John Mary Lin Wei Priya Arjun Fatima Omar Yuki Hiro Elena Mateo Lucia Noah Emma Liam Olivia Amara Kofi Zara Ivan Nadia'.split(' ');
const LAST = 'Lovelace Turing Hopper Torvalds Hamilton Thompson Liskov Ritchie Perlman Berners Johnson Rossum Allen Knuth Lamarr Stroustrup Wilson Smith Garcia Chen Wang Patel Sharma Khan Ali Tanaka Sato Ivanova Rossi Silva Martin Müller Novak Okafor Mensah Haddad Kowalski Nguyen Kim'.split(' ');
const COMPANY1 = 'Acme Globex Initech Umbrella Stark Wayne Soylent Hooli Vandelay Wonka Cyberdyne Tyrell Aperture Monarch Oscorp Pied'.split(' ');
const COMPANY2 = 'Labs Systems Industries Works Group Analytics Dynamics Studio Logistics Partners Robotics Foods'.split(' ');
const JOBS = 'Software Engineer|Product Designer|Data Analyst|Engineering Manager|Account Executive|Support Specialist|Marketing Lead|DevOps Engineer|QA Engineer|Researcher|Technical Writer|CTO'.split('|');
const CITIES = 'Springfield|Riverside|Fairview|Franklin|Greenville|Bristol|Clinton|Madison|Georgetown|Salem|Ashland|Oakland|Milton|Newport|Kingston'.split('|');
const COUNTRIES = 'United States|Canada|United Kingdom|Germany|France|India|Japan|Brazil|Australia|Netherlands|Spain|Kenya|Mexico|Sweden|Singapore'.split('|');
const STREETS = 'Main|Oak|Pine|Maple|Cedar|Elm|Lake|Hill|Park|River|Sunset|Mill'.split('|');
const WORDS = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim minim veniam quis nostrud exercitation ullamco laboris nisi aliquip commodo consequat'.split(' ');
const STATUSES = ['active', 'pending', 'inactive', 'archived'];

type Row = Record<string, unknown>;

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  const s = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function generateRows(fields: FieldDef[], count: number, seed: number): Row[] {
  let a = seed >>> 0 || 1;
  const rng = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const randInt = (min: number, max: number) => Math.floor(min + rng() * (max - min + 1));
  const hex = (len: number) => Array.from({ length: len }, () => Math.floor(rng() * 16).toString(16)).join('');
  const sentence = () => {
    const s = Array.from({ length: randInt(6, 14) }, () => pick(WORDS)).join(' ');
    return s[0].toUpperCase() + s.slice(1) + '.';
  };
  const out: Row[] = [];
  const base = Date.UTC(2025, 0, 1);
  for (let i = 0; i < count; i++) {
    const firstName = pick(FIRST);
    const lastName = pick(LAST);
    const row: Row = {};
    for (const f of fields) {
      if (!f.name) continue;
      if (f.nullRate && rng() < f.nullRate) {
        row[f.name] = null;
        continue;
      }
      const min = f.min ?? 0;
      const max = f.max ?? 100;
      let value: unknown;
      switch (f.kind) {
        case 'id': value = i + (f.min ?? 1); break;
        case 'uuid': value = `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[randInt(0, 3)]}${hex(3)}-${hex(12)}`; break;
        case 'firstName': value = firstName; break;
        case 'lastName': value = lastName; break;
        case 'fullName': value = `${firstName} ${lastName}`; break;
        case 'email':
          value = `${firstName}.${lastName}${randInt(1, 99)}`.toLowerCase().normalize('NFKD').replace(/[^a-z0-9.]/g, '') + '@example.com';
          break;
        case 'username':
          value = `${firstName.toLowerCase()}_${lastName.toLowerCase().slice(0, 4)}${randInt(1, 999)}`.normalize('NFKD').replace(/[^a-z0-9_]/g, '');
          break;
        case 'phone': value = `+1-555-${String(randInt(100, 999))}-${String(randInt(1000, 9999))}`; break;
        case 'company': value = `${pick(COMPANY1)} ${pick(COMPANY2)}`; break;
        case 'jobTitle': value = pick(JOBS); break;
        case 'street': value = `${randInt(1, 9999)} ${pick(STREETS)} St`; break;
        case 'city': value = pick(CITIES); break;
        case 'country': value = pick(COUNTRIES); break;
        case 'zip': value = String(randInt(10000, 99999)); break;
        case 'lat': value = +(180 * rng() - 90).toFixed(6); break;
        case 'lng': value = +(360 * rng() - 180).toFixed(6); break;
        case 'integer': value = randInt(min, max); break;
        case 'decimal': value = +(min + rng() * (max - min)).toFixed(2); break;
        case 'price': value = +(Math.max(min, 1) + rng() * (Math.max(max, 2) - Math.max(min, 1))).toFixed(2); break;
        case 'boolean': value = 0.5 > rng(); break;
        case 'date': value = new Date(base - 864e5 * randInt(0, 1095)).toISOString().slice(0, 10); break;
        case 'datetime': value = new Date(base - Math.floor(3 * rng() * 31536e6)).toISOString(); break;
        case 'timestamp': value = Math.floor((base - 3 * rng() * 31536e6) / 1e3); break;
        case 'word': value = pick(WORDS); break;
        case 'sentence': value = sentence(); break;
        case 'paragraph': value = Array.from({ length: randInt(3, 5) }, sentence).join(' '); break;
        case 'color': value = `#${hex(6)}`; break;
        case 'url': value = `https://example.com/${pick(WORDS)}/${randInt(1, 9999)}`; break;
        case 'ipv4': value = `${pick(['192.0.2', '198.51.100', '203.0.113'])}.${randInt(1, 254)}`; break;
        case 'status': value = pick(STATUSES); break;
        case 'enum': value = pick((f.options ?? 'a,b,c').split(',').map((s) => s.trim()).filter(Boolean)); break;
        case 'constant': value = f.options ?? ''; break;
      }
      row[f.name] = value;
    }
    out.push(row);
  }
  return out;
}

function rowsToCsv(rows: Row[], cols: string[]): string {
  return [cols.map(csvCell).join(','), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(','))].join('\n');
}

function rowsToTs(rows: Row[], fields: FieldDef[], name = 'Row'): string {
  const iface = `export interface ${name} {\n${fields
    .filter((f) => f.name)
    .map((f) => {
      const key = /^[A-Za-z_$][\w$]*$/.test(f.name) ? f.name : JSON.stringify(f.name);
      const type = ['id', 'integer', 'decimal', 'price', 'lat', 'lng', 'timestamp'].includes(f.kind)
        ? 'number'
        : f.kind === 'boolean'
          ? 'boolean'
          : 'string';
      return `  ${key}: ${type}${f.nullRate ? ' | null' : ''};`;
    })
    .join('\n')}\n}`;
  return `${iface}\n\nexport const data: ${name}[] = ${JSON.stringify(rows, null, 2)};\n`;
}


type SqlDialect = 'postgres' | 'mysql' | 'sqlite' | 'sqlserver';

function quoteIdent(name: string, dialect: SqlDialect): string {
  if (dialect === 'mysql') return '`' + name.replace(/`/g, '``') + '`';
  if (dialect === 'sqlserver') return '[' + name.replace(/]/g, ']]') + ']';
  return '"' + name.replace(/"/g, '""') + '"';
}

const SQL_TYPES: Record<SqlDialect, Record<string, string>> = {
  postgres: { integer: 'BIGINT', decimal: 'NUMERIC', boolean: 'BOOLEAN', date: 'DATE', timestamp: 'TIMESTAMP', text: 'TEXT' },
  mysql: { integer: 'BIGINT', decimal: 'DECIMAL(18,6)', boolean: 'TINYINT(1)', date: 'DATE', timestamp: 'DATETIME', text: 'TEXT' },
  sqlite: { integer: 'INTEGER', decimal: 'REAL', boolean: 'INTEGER', date: 'TEXT', timestamp: 'TEXT', text: 'TEXT' },
  sqlserver: { integer: 'BIGINT', decimal: 'DECIMAL(18,6)', boolean: 'BIT', date: 'DATE', timestamp: 'DATETIME2', text: 'NVARCHAR(MAX)' },
};

function inferColumnKind(values: unknown[]): string {
  const present = values.filter((v) => v !== null && v !== undefined && v !== '');
  if (!present.length) return 'text';
  if (present.every((v) => typeof v === 'boolean' || /^(true|false)$/i.test(String(v)))) return 'boolean';
  if (present.every((v) => /^-?\d{1,15}$/.test(String(v)))) return 'integer';
  if (present.every((v) => /^-?\d*\.?\d+(e[+-]?\d+)?$/i.test(String(v)))) return 'decimal';
  if (present.every((v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)))) return 'date';
  if (present.every((v) => /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(String(v)))) return 'timestamp';
  return 'text';
}

function sqlValue(value: unknown, kind: string, dialect: SqlDialect, emptyAsNull: boolean): string {
  if (value === null || value === undefined || (emptyAsNull && value === '')) return 'NULL';
  if (kind === 'integer' || kind === 'decimal') {
    const n = Number(value);
    return Number.isFinite(n) ? String(n) : 'NULL';
  }
  if (kind === 'boolean') {
    const t = /^(true|1|yes|y|t)$/i.test(String(value));
    if (dialect === 'mysql' || dialect === 'sqlserver' || dialect === 'sqlite') return t ? '1' : '0';
    return t ? 'TRUE' : 'FALSE';
  }
  if (typeof value === 'object') value = JSON.stringify(value);
  const prefix = dialect === 'sqlserver' && /[^\x00-\x7f]/.test(String(value)) ? 'N' : '';
  return `${prefix}'${String(value).replace(/'/g, "''")}'`;
}

function toInserts(
  cols: string[],
  rows: unknown[][],
  opts: { table: string; dialect: SqlDialect; batch: number; createTable: boolean; emptyAsNull: boolean },
): string {
  const kinds = cols.map((_, i) => inferColumnKind(rows.map((r) => r[i])));
  const table = quoteIdent(opts.table || 'my_table', opts.dialect);
  const colList = cols.map((c) => quoteIdent(c, opts.dialect)).join(', ');
  const out: string[] = [];
  if (opts.createTable) {
    out.push(
      `CREATE TABLE ${table} (\n${cols
        .map((c, i) => `  ${quoteIdent(c, opts.dialect)} ${SQL_TYPES[opts.dialect][kinds[i]]}`)
        .join(',\n')}\n);\n`,
    );
  }
  const batch = Math.max(1, opts.batch);
  for (let i = 0; i < rows.length; i += batch) {
    const values = rows
      .slice(i, i + batch)
      .map((r) => `(${cols.map((_, c) => sqlValue(r[c], kinds[c], opts.dialect, opts.emptyAsNull)).join(', ')})`);
    out.push(`INSERT INTO ${table} (${colList}) VALUES\n  ${values.join(',\n  ')};`);
  }
  return out.join('\n');
}


const ROW_PRESETS = [10, 100, 1000, 10000];

const DEFAULT_FIELDS: FieldDef[] = [
  { name: 'id', kind: 'id' },
  { name: 'name', kind: 'fullName' },
  { name: 'email', kind: 'email' },
  { name: 'age', kind: 'integer', min: 18, max: 75 },
  { name: 'plan', kind: 'enum', options: 'free, pro, team' },
  { name: 'createdAt', kind: 'datetime' },
];

function MockDataStudio({ initialFormat = 'json' }: { initialFormat?: MockFormat }) {
  const [fields, setFields] = useState<FieldDef[]>(DEFAULT_FIELDS);
  const [count, setCount] = useState(100);
  const [seed, setSeed] = useState(1);
  const [format, setFormat] = useState<MockFormat>(initialFormat);
  const [table, setTable] = useState('users');

  const rows = useMemo(() => generateRows(fields, count, seed), [fields, count, seed]);
  const cols = fields.map((f) => f.name).filter(Boolean);

  const output = useMemo(() => {
    switch (format) {
      case 'csv': return rowsToCsv(rows, cols);
      case 'sql':
        return toInserts(cols, rows.map((r) => cols.map((c) => r[c])), {
          table,
          dialect: 'postgres',
          batch: 500,
          createTable: true,
          emptyAsNull: true,
        });
      case 'ts': return rowsToTs(rows, fields);
      default: return JSON.stringify(rows, null, 2);
    }
  }, [rows, cols, fields, format, table]);

  useToolStatus(
    `${count.toLocaleString()} synthetic rows · ${(new Blob([output]).size / 1024).toFixed(0)} KB · values are fake (example.com, 555 numbers)`,
  );

  const updateField = (index: number, patch: Partial<FieldDef>) =>
    setFields(fields.map((f, i) => (i === index ? { ...f, ...patch } : f)));

  const panel = (
    <>
      <PanelSection title="Rows">
        <div className="flex flex-wrap gap-1.5">
          {ROW_PRESETS.map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={count === n}
              onClick={() => setCount(n)}
              className={`chip ${count === n ? 'chip-on' : ''}`}
            >
              {n.toLocaleString()}
            </button>
          ))}
        </div>
        <Field label="Custom count">
          {(id) => <NumberInput id={id} value={count} min={1} max={50000} onChange={setCount} />}
        </Field>
        <Button variant="secondary" icon={Dices} onClick={() => setSeed(Math.floor(1e9 * Math.random()))}>
          New random values
        </Button>
      </PanelSection>
      <PanelSection title="Export">
        <SegmentedControl
          label="Format"
          size="xs"
          value={format}
          onChange={(v) => setFormat(v as MockFormat)}
          options={[
            { value: 'json', label: 'JSON' },
            { value: 'csv', label: 'CSV' },
            { value: 'sql', label: 'SQL' },
            { value: 'ts', label: 'TS' },
          ]}
        />
        {format === 'sql' && (
          <Field label="Table">
            {(id) => <Input id={id} value={table} onChange={(e) => setTable(e.target.value)} />}
          </Field>
        )}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Mock data" panelWidth={300}>
      <ToolActions>
        <CopyButton text={output} />
        <Button variant="primary" icon={Download} onClick={() => downloadText(output, `mock-data.${format}`)}>
          Download .{format}
        </Button>
      </ToolActions>
      <div className="flex h-full min-h-0 flex-col gap-4 overflow-auto p-4">
        <section className="card flex flex-col gap-2 p-4" aria-label="Schema">
          <span className="label">Schema</span>
          {fields.map((f, i) => (
            <div
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto] items-center gap-2"
            >
              <Input
                aria-label={`Field ${i + 1} name`}
                value={f.name}
                onChange={(e) => updateField(i, { name: e.target.value })}
                className="font-mono"
              />
              <Select
                aria-label={`Field ${i + 1} type`}
                value={f.kind}
                onChange={(e) => updateField(i, { kind: e.target.value as FieldKind })}
              >
                {FIELD_KINDS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
              {f.kind === 'enum' || f.kind === 'constant' ? (
                <Input
                  aria-label={`Field ${i + 1} options`}
                  value={f.options ?? ''}
                  onChange={(e) => updateField(i, { options: e.target.value })}
                  placeholder={f.kind === 'enum' ? 'a, b, c' : 'value'}
                />
              ) : ['integer', 'decimal', 'price'].includes(f.kind) ? (
                <div className="flex gap-1">
                  <Input
                    aria-label={`Field ${i + 1} min`}
                    inputMode="decimal"
                    value={String(f.min ?? 0)}
                    onChange={(e) => updateField(i, { min: Number(e.target.value) || 0 })}
                    className="w-0 flex-1"
                  />
                  <Input
                    aria-label={`Field ${i + 1} max`}
                    inputMode="decimal"
                    value={String(f.max ?? 100)}
                    onChange={(e) => updateField(i, { max: Number(e.target.value) || 0 })}
                    className="w-0 flex-1"
                  />
                </div>
              ) : (
                <Select
                  aria-label={`Field ${i + 1} empty values`}
                  value={String(f.nullRate ?? 0)}
                  onChange={(e) => updateField(i, { nullRate: Number(e.target.value) })}
                >
                  <option value="0">Never null</option>
                  <option value="0.1">10% null</option>
                  <option value="0.3">30% null</option>
                </Select>
              )}
              <IconButton
                icon={Trash2}
                size="sm"
                label={`Remove field ${i + 1}`}
                onClick={() => setFields(fields.filter((_, j) => j !== i))}
              />
            </div>
          ))}
          <Button
            variant="ghost"
            icon={Plus}
            className="self-start"
            onClick={() => setFields([...fields, { name: `field${fields.length + 1}`, kind: 'word' }])}
          >
            Add field
          </Button>
        </section>
        <MiniTable
          caption="Preview (first 8 rows)"
          columns={cols}
          rows={rows.slice(0, 8).map((r) => cols.map((c) => (r[c] === null ? 'null' : String(r[c]))))}
        />
      </div>
    </ToolLayout>
  );
}

export const developerMockLiveTools: Record<string, ComponentType> = {
  'mock-data-generator': () => <MockDataStudio initialFormat="json" />,
  'mock-json': () => <MockDataStudio initialFormat="json" />,
  'mock-csv': () => <MockDataStudio initialFormat="csv" />,
};
