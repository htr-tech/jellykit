import { useMemo, useState, type ComponentType } from 'react';
import { createTwoFilesPatch, diffLines } from 'diff';
import { Download } from 'lucide-react';
import { Checkbox, CopyButton, Field, IconButton, Pane, PlainTextArea, SegmentedControl, Select, Textarea, ToolPage, useToolStatus } from '../shared/kit';
import { ResultCard, ResultGrid } from '../utilities/calc-kit';
import { JsonDiffTool } from './data-json-diff';

function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}


export type DelimChar = ',' | '\t' | ';' | '|';

export const DELIM_LABELS: Record<DelimChar, string> = {
  ',': 'Comma',
  '\t': 'Tab',
  ';': 'Semicolon',
  '|': 'Pipe',
};

export const DELIM_OPTIONS: Array<{ value: DelimChar; label: string }> = [
  { value: ',', label: 'Comma ,' },
  { value: '\t', label: 'Tab ⇥' },
  { value: ';', label: 'Semicolon ;' },
  { value: '|', label: 'Pipe |' },
];

export function detectDelimiter(text: string): DelimChar {
  const first = (text.split(/\r?\n/).find((l) => l.trim().length > 0) || '');
  const cands: DelimChar[] = [',', '\t', ';', '|'];
  let best: DelimChar = ',';
  let bestCount = 0;
  for (const d of cands) {
    let count = 0;
    let inQ = false;
    for (let i = 0; i < first.length; i++) {
      const ch = first[i];
      if (ch === '"') {
        if (inQ && first[i + 1] === '"') i++;
        else inQ = !inQ;
      } else if (!inQ && ch === d) count++;
    }
    if (count > bestCount) { bestCount = count; best = d; }
  }
  return best;
}

export function parseCsvRows(text: string, delim: DelimChar, trimCells = false): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else inQ = false;
      } else cell += c;
    } else if (c === '"' && cell.trim() === '') {
      inQ = true;
      cell = '';
    } else if (c === delim) {
      row.push(trimCells ? cell.trim() : cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(trimCells ? cell.trim() : cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += c;
    }
  }
  if (cell !== '' || row.length > 0) {
    row.push(trimCells ? cell.trim() : cell);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

export function formatCsvRows(
  rows: string[][],
  delim: DelimChar,
  quotes: 'needed' | 'always' = 'needed',
  crlf = false,
): string {
  const eol = crlf ? '\r\n' : '\n';
  return rows.map((r) => r.map((raw) => {
    const s = raw ?? '';
    const need = quotes === 'always' || /["\n\r]/.test(s) || s.includes(delim) || /^\s|\s$/.test(s);
    return need ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(delim)).join(eol);
}


const DEFAULT_STATS_INPUT = '23, 29, 20, 32, 23, 21, 33, 25, 27, 23, 31, 26, 24, 88';

function fmtStat(n: number | null, maxDec = 6): string {
  if (n === null || !Number.isFinite(n)) return '-';
  const v = Number(n.toFixed(maxDec));
  return Math.abs(v) >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: maxDec }) : v.toString();
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return NaN;
  const idx = (sorted.length - 1) * (p / 100);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

function StatisticsTool() {
  const [raw, setRaw] = useState(DEFAULT_STATS_INPUT);

  const stats = useMemo(() => {
    const nums = raw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean).map(Number).filter(Number.isFinite);
    if (!nums.length) return null;
    const sorted = [...nums].sort((a, b) => a - b);
    const n = sorted.length;
    const sum = sorted.reduce((a, b) => a + b, 0);
    const mean = sum / n;
    const ss = sorted.reduce((a, v) => a + (v - mean) ** 2, 0);
    const counts = new Map<number, number>();
    for (const v of sorted) counts.set(v, (counts.get(v) ?? 0) + 1);
    const maxFreq = Math.max(...counts.values());
    const modes = maxFreq > 1 ? [...counts].filter(([, c]) => c === maxFreq).map(([v]) => v) : [];
    const q1 = quantile(sorted, 25);
    const q3 = quantile(sorted, 75);
    const iqr = q3 - q1;
    const stdDev = Math.sqrt(ss / n);
    const allPos = sorted.every((v) => v > 0);
    const min = sorted[0];
    const max = sorted[n - 1];
    const binCount = Math.max(1, Math.min(30, Math.ceil(Math.log2(n) + 1)));
    const bins = min === max
      ? [{ from: min, to: max, count: n }]
      : (() => {
          const step = (max - min) / binCount;
          const out = Array.from({ length: binCount }, (_, i) => ({ from: min + i * step, to: min + (i + 1) * step, count: 0 }));
          for (const v of sorted) out[Math.min(binCount - 1, Math.floor((v - min) / step))].count++;
          return out;
        })();
    const maxBin = Math.max(1, ...bins.map((b) => b.count));
    return {
      count: n, sum, mean, median: quantile(sorted, 50), modes, min, max, range: max - min,
      variance: ss / n, sampleVariance: n > 1 ? ss / (n - 1) : NaN,
      stdDev, sampleStdDev: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN,
      q1, q3, iqr,
      p10: quantile(sorted, 10), p90: quantile(sorted, 90),
      p95: quantile(sorted, 95), p99: quantile(sorted, 99),
      outliers: sorted.filter((v) => v < q1 - 1.5 * iqr || v > q3 + 1.5 * iqr),
      geometricMean: allPos ? Math.exp(sorted.reduce((a, v) => a + Math.log(v), 0) / n) : null,
      harmonicMean: allPos ? n / sorted.reduce((a, v) => a + 1 / v, 0) : null,
      skewness: stdDev ? sorted.reduce((a, v) => a + ((v - mean) / stdDev) ** 3, 0) / n : 0,
      cv: mean ? stdDev / Math.abs(mean) : NaN,
      bins, maxBin,
    };
  }, [raw]);

  useToolStatus(
    stats
      ? `${stats.count} values · mean ${fmtStat(stats.mean, 4)} · median ${fmtStat(stats.median)}`
      : { text: 'Enter some numbers', tone: 'error' },
  );

  return (
    <ToolPage wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label="Inputs" className="card flex flex-col gap-4 p-5">
          <Field label="Numbers" hint="Separate with commas, spaces or new lines, paste a spreadsheet column">
            {(id) => (
              <Textarea
                id={id}
                rows={10}
                mono
                spellCheck={false}
                value={raw}
                onChange={(e) => setRaw(e.target.value)}
              />
            )}
          </Field>
        </section>

        <section aria-label="Results" className="flex flex-col gap-3">
          {!stats ? null : (
            <>
              <ResultGrid>
                <ResultCard primary label="Mean" value={fmtStat(stats.mean)} copy={fmtStat(stats.mean)} />
                <ResultCard primary label="Median" value={fmtStat(stats.median)} copy={fmtStat(stats.median)} />
              </ResultGrid>

              <ResultGrid>
                <ResultCard label="Mode" value={stats.modes.length ? stats.modes.map((m) => fmtStat(m)).join(', ') : 'No repeats'} />
                <ResultCard label="Count · Sum" value={`${stats.count} · ${fmtStat(stats.sum)}`} />
                <ResultCard label="Min · Max" value={`${fmtStat(stats.min)} · ${fmtStat(stats.max)}`} sub={`Range ${fmtStat(stats.range)}`} />
                <ResultCard label="Standard deviation" value={fmtStat(stats.sampleStdDev)} sub={`Population ${fmtStat(stats.stdDev)}`} copy={String(stats.sampleStdDev)} />
                <ResultCard label="Variance" value={fmtStat(stats.sampleVariance)} sub={`Population ${fmtStat(stats.variance)}`} />
                <ResultCard label="Quartiles" value={`${fmtStat(stats.q1)} · ${fmtStat(stats.q3)}`} sub={`IQR ${fmtStat(stats.iqr)}`} />
                <ResultCard label="Percentiles" value={`P10 ${fmtStat(stats.p10)} · P90 ${fmtStat(stats.p90)}`} sub={`P95 ${fmtStat(stats.p95)} · P99 ${fmtStat(stats.p99)}`} />
                <ResultCard label="Outliers (1.5 × IQR)" value={stats.outliers.length ? stats.outliers.map((v) => fmtStat(v)).join(', ') : 'None'} />
                <ResultCard label="Geometric · Harmonic mean" value={`${fmtStat(stats.geometricMean)} · ${fmtStat(stats.harmonicMean)}`} sub={stats.geometricMean === null ? 'Need all values > 0' : undefined} />
                <ResultCard label="Skewness · CV" value={`${fmtStat(stats.skewness, 3)} · ${fmtStat(100 * stats.cv, 1)}%`} />
              </ResultGrid>

              <section className="card p-4" aria-label="Frequency distribution">
                <span className="label">Distribution</span>
                <div className="mt-3 flex h-36 items-end gap-1">
                  {stats.bins.map((b, i) => (
                    <div key={i} title={`${fmtStat(b.from)}–${fmtStat(b.to)}: ${b.count}`} className="flex h-full flex-1 flex-col justify-end">
                      <div
                        style={{ height: `${(b.count / stats.maxBin) * 100}%`, minHeight: `${4 * Number(!!b.count)}px` }}
                        className="rounded-t-[2px] border border-[var(--edge)] bg-[var(--cat)]"
                      />
                    </div>
                  ))}
                </div>
                <div className="mt-1 flex justify-between font-mono text-[11px]">
                  <span>{fmtStat(stats.min)}</span>
                  <span>{fmtStat(stats.max)}</span>
                </div>
              </section>
            </>
          )}
        </section>
      </div>
    </ToolPage>
  );
}



const SAMPLE_TSV = `name\tcity\tscore\nAda Lovelace\tLondon\t98\nAlan Turing\tWilmslow\t95`;
const SAMPLE_CSV_RAGGED = `name,city,score\n"Lovelace, Ada",London,98\nAlan Turing,Wilmslow,95\n  Grace Hopper ,New York,97\nLinus,Helsinki`;

function CsvDelimiterStudio({ mode }: { mode: 'tsv-to-csv' | 'csv-to-tsv' | 'delimiter' | 'formatter' | 'validator' }) {
  const isValidator = mode === 'validator';
  const [input, setInput] = useState(mode === 'tsv-to-csv' ? SAMPLE_TSV : SAMPLE_CSV_RAGGED);
  const [inDelim, setInDelim] = useState<string>(mode === 'tsv-to-csv' ? '\t' : '');
  const [outDelim, setOutDelim] = useState<DelimChar>(mode === 'csv-to-tsv' ? '\t' : ',');
  const [quotes, setQuotes] = useState<'needed' | 'always'>('needed');
  const [trimCells, setTrimCells] = useState(true);
  const [crlf, setCrlf] = useState(false);

  const detected = useMemo(() => detectDelimiter(input), [input]);
  const activeIn: DelimChar = (inDelim || detected) as DelimChar;
  const rows = useMemo(() => parseCsvRows(input, activeIn, trimCells), [input, activeIn, trimCells]);
  const colCount = rows[0]?.length ?? 0;

  const problems = useMemo(() => {
    const out: Array<{ line: number; msg: string }> = [];
    for (let i = 1; i < rows.length; i++) {
      if (rows[i].length !== colCount) {
        out.push({ line: i + 1, msg: `Row has ${rows[i].length} fields, header has ${colCount}` });
      }
    }
    return out;
  }, [rows, colCount]);

  const output = useMemo(() => formatCsvRows(rows, outDelim, quotes, crlf), [rows, outDelim, quotes, crlf]);
  const dataRows = Math.max(0, rows.length - 1);

  useToolStatus(
    rows.length === 0
      ? `0 rows × 0 columns · ${DELIM_LABELS[activeIn]}-separated · valid`
      : problems.length > 0
        ? { text: `${problems.length} problem${problems.length === 1 ? '' : 's'} · ${dataRows} rows × ${colCount} columns`, tone: 'error' }
        : `${dataRows} rows × ${colCount} columns · ${DELIM_LABELS[activeIn]}-separated · valid`,
  );

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) setInput(await f.text());
    e.target.value = '';
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <Field label="Input delimiter">
          <Select value={inDelim} onChange={(e) => setInDelim(e.target.value)}>
            <option value="">Detect ({DELIM_LABELS[activeIn]})</option>
            {DELIM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        </Field>

        {!isValidator && (
          <>
            <Field label="Output delimiter">
              <Select value={outDelim} onChange={(e) => setOutDelim(e.target.value as DelimChar)}>
                {DELIM_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            </Field>

            <SegmentedControl
              label="Quotes"
              size="xs"
              value={quotes}
              onChange={(v) => setQuotes(v as 'needed' | 'always')}
              options={[
                { value: 'needed', label: 'When needed' },
                { value: 'always', label: 'Always' },
              ]}
            />

            <Checkbox checked={trimCells} onChange={setTrimCells} label="Trim cells" />
            <Checkbox checked={crlf} onChange={setCrlf} label="Windows line endings" />
          </>
        )}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <Pane
          title="Input"
          className="min-h-[220px]"
          accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput('')}
        >
          <PlainTextArea
            label="Input"
            placeholder="Type, paste or drop a text file"
            value={input}
            onChange={setInput}
          />
        </Pane>

        <Pane
          title={isValidator ? 'Problems' : 'Output'}
          className="min-h-[220px]"
          actions={
            <>
              <CopyButton
                iconOnly
                size="xs"
                label={isValidator ? 'Copy problems' : 'Copy output'}
                text={isValidator ? problems.map((p) => `Line ${p.line}: ${p.msg}`).join('\n') : output}
              />
              <IconButton
                icon={Download}
                size="xs"
                label="Download"
                disabled={isValidator && problems.length === 0}
                onClick={() => downloadText(isValidator ? problems.map((p) => `Line ${p.line}: ${p.msg}`).join('\n') : output, isValidator ? 'problems.txt' : `data.${outDelim === '\t' ? 'tsv' : 'csv'}`, isValidator ? 'text/plain;charset=utf-8' : 'text/csv;charset=utf-8')}
              />
            </>
          }
        >
          {isValidator ? (
            <div className="min-h-0 flex-1 overflow-auto p-3">
              {problems.length === 0 ? (
                <p className="text-sm font-semibold text-success">✓ Valid: {dataRows} rows, {colCount} columns, {DELIM_LABELS[activeIn].toLowerCase()}-separated</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {problems.map((p, i) => (
                    <li key={i} className="rounded-md border-2 px-2 py-1.5 text-sm border-[var(--danger)] font-bold">
                      <span className="mr-2 font-mono text-xs">Line {p.line}</span>{p.msg}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <PlainTextArea label="Output" readOnly value={output} placeholder="Output appears here" />
          )}
        </Pane>
      </div>
    </div>
  );
}

export const dataStatsLiveTools: Record<string, ComponentType> = {
  'statistics-calculator': () => <StatisticsTool />,
  'standard-deviation': () => <StatisticsTool />,
  'percentile-calculator': () => <StatisticsTool />,
  'json-diff': () => <JsonDiffTool />,
  'tsv-to-csv': () => <CsvDelimiterStudio mode="tsv-to-csv" />,
  'csv-to-tsv': () => <CsvDelimiterStudio mode="csv-to-tsv" />,
  'csv-delimiter-converter': () => <CsvDelimiterStudio mode="delimiter" />,
  'csv-formatter': () => <CsvDelimiterStudio mode="formatter" />,
  'csv-validator': () => <CsvDelimiterStudio mode="validator" />,
};
