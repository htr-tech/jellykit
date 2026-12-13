import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, ChevronRight, ChevronsUpDown, Download, FolderOpen, Lightbulb, Search, Table2, Undo2, X } from 'lucide-react';
import { Button, Checkbox, Input, Select, Switch, ToolActions, useToolStatus } from '../shared/kit';
import { usePendingFile } from '../shared/ui';
import { DELIM_LABELS, detectDelimiter, formatCsvRows, parseCsvRows, type DelimChar } from './data-stats';

type CsvTab = 'table' | 'columns' | 'chart';
type ChartKind = 'bar' | 'line' | 'area' | 'histogram' | 'scatter' | 'pie';
type Measure = 'count' | 'sum' | 'avg' | 'min' | 'max';
type FilterOp = 'contains' | 'equals' | 'notEquals' | 'startsWith' | 'gt' | 'gte' | 'lt' | 'lte' | 'empty' | 'not_empty';

interface Dataset {
  name: string;
  size: number;
  delim: DelimChar;
  hasHeader: boolean;
  headers: string[];
  rows: string[][];
}

interface FilterRule {
  col: number;
  op: FilterOp;
  val: string;
}

function downloadBlob(blob: Blob, filename: string) {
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

function inferColType(values: string[]): 'INTEGER' | 'NUMBER' | 'BOOLEAN' | 'DATE' | 'TEXT' | 'EMPTY' {
  const nonEmpty = values.map((v) => v.trim()).filter(Boolean);
  if (nonEmpty.length === 0) return 'EMPTY';
  if (nonEmpty.every((v) => /^(true|false|yes|no)$/i.test(v))) return 'BOOLEAN';
  if (nonEmpty.every((v) => /^-?\d+$/.test(v))) return 'INTEGER';
  if (nonEmpty.every((v) => /^-?\d+(\.\d+)?$/.test(v))) return 'NUMBER';
  if (nonEmpty.every((v) => /^\d{4}-\d{2}-\d{2}/.test(v))) return 'DATE';
  return 'TEXT';
}

function toTitleCase(s: string): string {
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

function makeDataset(text: string, name: string, size: number, hasHeader = true): Dataset {
  const delim = detectDelimiter(text);
  const matrix = parseCsvRows(text, delim, false);
  const colCount = matrix.reduce((m, r) => Math.max(m, r.length), 0);
  const pad = (r: string[]) => Array.from({ length: colCount }, (_, i) => r[i] ?? '');
  if (matrix.length === 0) {
    return { name, size, delim, hasHeader, headers: [], rows: [] };
  }
  const headers = hasHeader
    ? pad(matrix[0]).map((h, i) => h.trim() || `column_${i + 1}`)
    : Array.from({ length: colCount }, (_, i) => `column_${i + 1}`);
  const rows = (hasHeader ? matrix.slice(1) : matrix).map(pad);
  return { name, size, delim, hasHeader, headers, rows };
}

function CsvStudio({ initialTab = 'table', tip }: { initialTab?: CsvTab; tip?: string }) {
  const [rawText, setRawText] = useState('');
  usePendingFile((f) => { void f.text().then(setRawText); });
  const [data, setData] = useState<Dataset | null>(null);
  const [history, setHistory] = useState<Dataset[]>([]);
  const [tab, setTab] = useState<CsvTab>(initialTab);
  const [tipOpen, setTipOpen] = useState(Boolean(tip));
  const [search, setSearch] = useState('');
  const [sortCol, setSortCol] = useState<number | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [selCol, setSelCol] = useState<number | null>(null);
  const [filters, setFilters] = useState<FilterRule[]>([]);
  const [filterOp, setFilterOp] = useState<FilterOp>('contains');
  const [filterVal, setFilterVal] = useState('');
  const [dragOver, setDragOver] = useState(false);

  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [findScope, setFindScope] = useState<'all' | 'col'>('all');
  const [findRegex, setFindRegex] = useState(false);
  const [findCase, setFindCase] = useState(false);
  const [findWhole, setFindWhole] = useState(false);

  const [renameVal, setRenameVal] = useState('');
  const [convertType, setConvertType] = useState<'number' | 'integer' | 'boolean' | 'date' | 'text'>('number');
  const [mergeCols, setMergeCols] = useState<number[]>([]);
  const [mergeSep, setMergeSep] = useState(' ');
  const [mergeName, setMergeName] = useState('');
  const [fillVal, setFillVal] = useState('');
  const [splitDelim, setSplitDelim] = useState(',');
  const [mergeOpen, setMergeOpen] = useState(false);
  const [parseOpen, setParseOpen] = useState(false);
  const [findOpen, setFindOpen] = useState(true);
  const [colOpen, setColOpen] = useState(true);
  const [readError, setReadError] = useState(false);

  const [exportFmt, setExportFmt] = useState<'csv' | 'tsv' | 'json'>('csv');
  const [exportFiltered, setExportFiltered] = useState(false);

  const [chartKind, setChartKind] = useState<ChartKind>('bar');
  const [chartX, setChartX] = useState(0);
  const [chartMeasure, setChartMeasure] = useState<Measure>('count');
  const svgRef = useRef<SVGSVGElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const commit = (next: Dataset) => {
    if (data) setHistory((h) => [...h.slice(-19), data]);
    setData(next);
  };

  const undo = () => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const prev = h[h.length - 1];
      setData(prev);
      return h.slice(0, -1);
    });
  };

  const loadText = (text: string, name = 'pasted.csv') => {
    setRawText(text);
    const ds = makeDataset(text, name, new Blob([text]).size, true);
    if (ds.headers.length === 0) {
      setData(null);
      setReadError(true);
      setHistory([]);
      setFilters([]);
      setSelCol(null);
      setSortCol(null);
      setChartX(0);
      setMergeCols([]);
      return;
    }
    setReadError(false);
    setData(ds);
    setHistory([]);
    setFilters([]);
    setSelCol(null);
    setSortCol(null);
    setChartX(0);
    setMergeCols([]);
  };

  const loadFile = async (f: File) => {
    loadText(await f.text(), f.name);
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      const text = e.clipboardData?.getData('text/plain');
      if (text && text.trim()) {
        loadText(text, 'pasted.csv');
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  useEffect(() => {
    if (data && selCol !== null && data.headers[selCol] !== undefined) {
      setRenameVal(data.headers[selCol]);
    }
  }, [data, selCol]);

  const metrics = useMemo(() => {
    if (!data) return null;
    const totalCells = data.rows.length * data.headers.length;
    let missing = 0;
    const seen = new Set<string>();
    let dups = 0;
    for (const r of data.rows) {
      for (const c of r) if (!c.trim()) missing++;
      const key = JSON.stringify(r);
      if (seen.has(key)) dups++;
      else seen.add(key);
    }
    const missingPct = totalCells > 0 ? ((missing / totalCells) * 100).toFixed(1) : '0.0';
    return { missing, missingPct, dups };
  }, [data]);

  const colProfiles = useMemo(() => {
    if (!data) return [];
    return data.headers.map((name, idx) => {
      const vals = data.rows.map((r) => r[idx] ?? '');
      const type = inferColType(vals);
      const nonEmpty = vals.filter((v) => v.trim().length > 0);
      const missing = vals.length - nonEmpty.length;
      const freq = new Map<string, number>();
      for (const v of nonEmpty) freq.set(v, (freq.get(v) || 0) + 1);
      const unique = freq.size;
      const allTop = [...freq.entries()].sort((a, b) => b[1] - a[1]);
      const top = allTop.slice(0, 2);
      const isNumeric = type === 'INTEGER' || type === 'NUMBER';
      const nums = nonEmpty.map(Number).filter((n) => Number.isFinite(n));
      const numStats = isNumeric && nums.length > 0
        ? {
            min: Math.min(...nums),
            max: Math.max(...nums),
            mean: nums.reduce((a, b) => a + b, 0) / nums.length,
          }
        : null;
      let mean: number | null = null;
      let median: number | null = null;
      let std: number | null = null;
      let sum: number | null = null;
      const hist: { title: string; height: number }[] = [];
      if (isNumeric && nums.length > 0) {
        sum = nums.reduce((a, b) => a + b, 0);
        mean = sum / nums.length;
        const sn = [...nums].sort((a, b) => a - b);
        const mid = Math.floor(sn.length / 2);
        median = sn.length % 2 === 1 ? sn[mid] : (sn[mid - 1] + sn[mid]) / 2;
        std = nums.length > 1 ? Math.sqrt(nums.reduce((a, b) => a + (b - mean!) ** 2, 0) / (nums.length - 1)) : 0;
        const min = sn[0];
        const max = sn[sn.length - 1];
        if (max > min) {
          const bw = (max - min) / 20;
          const counts = Array.from({ length: 20 }, () => 0);
          for (const v of nums) {
            const bi = Math.min(19, Math.floor((v - min) / bw));
            counts[bi]++;
          }
          const maxC = Math.max(...counts);
          const fmtBin = (x: number) => String(+x.toFixed(2));
          counts.forEach((c, i) => {
            const lo = min + i * bw;
            const hi = i === 19 ? max : min + (i + 1) * bw;
            hist.push({ title: `${fmtBin(lo)}–${fmtBin(hi)}: ${c}`, height: c === 0 ? 2 : Math.round((c / maxC) * 100) });
          });
        }
      }
      const sortedVals = [...nonEmpty].sort((a, b) =>
        numStats ? Number(a) - Number(b) : a.localeCompare(b),
      );
      const minVal = sortedVals[0] ?? '-';
      const maxVal = sortedVals[sortedVals.length - 1] ?? '-';
      const lens = nonEmpty.map((v) => v.length);
      return {
        name, idx, type, values: nonEmpty.length, missing,
        missingPct: vals.length ? ((missing / vals.length) * 100).toFixed(1) : '0.0',
        unique, top, allTop, minVal, maxVal, numStats, isNumeric, mean, median, std, sum, hist,
        shortest: lens.length ? Math.min(...lens) : 0,
        longest: lens.length ? Math.max(...lens) : 0,
      };
    });
  }, [data]);

  const filteredRows = useMemo(() => {
    if (!data) return [];
    let rows = data.rows;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      rows = rows.filter((r) => r.some((c) => c.toLowerCase().includes(q)));
    }
    for (const f of filters) {
      rows = rows.filter((r) => {
        const cell = r[f.col] ?? '';
        const low = cell.toLowerCase();
        const fv = f.val.toLowerCase();
        if (f.op === 'empty') return cell.trim() === '';
        if (f.op === 'not_empty') return cell.trim() !== '';
        if (f.op === 'contains') return low.includes(fv);
        if (f.op === 'equals') return low === fv;
        if (f.op === 'notEquals') return low !== fv;
        if (f.op === 'startsWith') return low.startsWith(fv);
        const cn = Number(cell);
        const fn = Number(f.val);
        if (!Number.isFinite(cn) || !Number.isFinite(fn)) return false;
        if (f.op === 'gt') return cn > fn;
        if (f.op === 'gte') return cn >= fn;
        if (f.op === 'lt') return cn < fn;
        return cn <= fn;
      });
    }
    if (sortCol !== null) {
      rows = [...rows].sort((a, b) => {
        const x = a[sortCol] ?? '';
        const y = b[sortCol] ?? '';
        const nx = Number(x);
        const ny = Number(y);
        const cmp = x !== '' && y !== '' && Number.isFinite(nx) && Number.isFinite(ny)
          ? nx - ny
          : x.localeCompare(y, undefined, { numeric: true });
        return sortDir === 'asc' ? cmp : -cmp;
      });
    }
    return rows;
  }, [data, search, filters, sortCol, sortDir]);

  const parseIssue = useMemo(() => {
    if (!data || !rawText) return '';
    const text = rawText;
    let inQ = false;
    let quoteRow = 0;
    let row = 1;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '"') {
        if (inQ && text[i + 1] === '"') { i++; continue; }
        if (!inQ) quoteRow = row;
        inQ = !inQ;
      } else if (ch === '\n') {
        row++;
      }
    }
    let ragged = 0;
    if (!inQ) {
      const cc = data.headers.length;
      const matrixRows = data.hasHeader ? [data.headers, ...data.rows] : data.rows;
      for (let r = 1; r < matrixRows.length; r++) {
        if ((matrixRows[r] ?? []).slice(cc).some((v) => v !== '') || data.rows.some((rw) => rw.length !== cc)) ragged++;
      }
    } else {
      if (data.rows.length >= 2) ragged = 1;
    }
    const out: string[] = [];
    if (inQ) out.push(`Row ${quoteRow}: Quoted field unterminated`);
    if (ragged > 0) out.push(`${ragged} row${ragged === 1 ? '' : 's'} had a different number of fields and was padded or trimmed.`);
    return out.join(' ');
  }, [rawText, data]);

  const chartData = useMemo(() => {
    if (!data || data.headers.length === 0) return [];
    const groups = new Map<string, number[]>();
    const yIdx = Math.min(data.headers.length - 1, chartX === 0 && data.headers.length > 1 ? 1 : chartX);
    for (const r of filteredRows) {
      const k = (r[chartX] ?? '').trim() || '(empty)';
      const arr = groups.get(k) ?? [];
      const yNum = Number(r[yIdx]);
      arr.push(Number.isFinite(yNum) ? yNum : 1);
      groups.set(k, arr);
    }
    return [...groups.entries()].slice(0, 14).map(([label, vals]) => {
      let value = vals.length;
      if (chartMeasure === 'sum') value = vals.reduce((a, b) => a + b, 0);
      else if (chartMeasure === 'avg') value = vals.reduce((a, b) => a + b, 0) / vals.length;
      else if (chartMeasure === 'min') value = Math.min(...vals);
      else if (chartMeasure === 'max') value = Math.max(...vals);
      return { label, value };
    });
  }, [data, filteredRows, chartX, chartMeasure]);

  useToolStatus(
    data
      ? `${data.rows.length} rows × ${data.headers.length} columns${search.trim() || filters.length ? ` · ${filteredRows.length} match` : ''} · ${formatBytes(data.size)}`
      : 'Open a CSV or TSV file',
  );

  const trimSpaces = () => {
    if (!data) return;
    commit({ ...data, rows: data.rows.map((r) => r.map((c) => c.trim())) });
  };
  const dedupeRows = () => {
    if (!data) return;
    const seen = new Set<string>();
    const rows = data.rows.filter((r) => {
      const k = JSON.stringify(r);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    commit({ ...data, rows });
  };
  const removeEmptyRows = () => {
    if (!data) return;
    commit({ ...data, rows: data.rows.filter((r) => r.some((c) => c.trim().length > 0)) });
  };
  const removeEmptyCols = () => {
    if (!data) return;
    const keep = data.headers.map((_, i) => i).filter((i) => data.rows.some((r) => (r[i] ?? '').trim().length > 0));
    if (keep.length === data.headers.length) return;
    commit({ ...data, headers: keep.map((i) => data.headers[i]), rows: data.rows.map((r) => keep.map((i) => r[i] ?? '')) });
    setSelCol(null);
  };
  const runReplaceAll = () => {
    if (!data || !findText) return;
    let re: RegExp;
    try {
      const flags = findCase ? 'g' : 'gi';
      re = findRegex ? new RegExp(findText, flags) : new RegExp(findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags);
    } catch {
      return;
    }
    const targetCol = findScope === 'col' ? selCol : null;
    const rows = data.rows.map((r) =>
      r.map((c, ci) => {
        if (targetCol !== null && ci !== targetCol) return c;
        if (findWhole) {
          return (findCase ? c === findText : c.toLowerCase() === findText.toLowerCase()) ? replaceText : c;
        }
        return c.replace(re, replaceText);
      }),
    );
    commit({ ...data, rows });
  };

  const applyCase = (kind: 'upper' | 'lower' | 'title') => {
    if (!data || selCol === null) return;
    const rows = data.rows.map((r) =>
      r.map((c, ci) => (ci !== selCol ? c : kind === 'upper' ? c.toUpperCase() : kind === 'lower' ? c.toLowerCase() : toTitleCase(c))),
    );
    commit({ ...data, rows });
  };

  const applyRename = () => {
    if (!data || selCol === null || !renameVal.trim()) return;
    const headers = data.headers.map((h, i) => (i === selCol ? renameVal.trim() : h));
    commit({ ...data, headers });
  };

  const applyConvert = () => {
    if (!data || selCol === null) return;
    const rows = data.rows.map((r) =>
      r.map((c, ci) => {
        if (ci !== selCol) return c;
        if (convertType === 'integer') { const n = Number(c); return Number.isFinite(n) ? String(Math.round(n)) : c; }
        if (convertType === 'number') { const n = Number(c); return Number.isFinite(n) ? String(n) : c; }
        if (convertType === 'boolean') return /^(true|1|yes)$/i.test(c.trim()) ? 'true' : 'false';
        if (convertType === 'date') { const d = new Date(c); return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : c; }
        return String(c);
      }),
    );
    commit({ ...data, rows });
  };

  const applyFill = () => {
    if (!data || selCol === null) return;
    const rows = data.rows.map((r) =>
      r.map((c, ci) => (ci === selCol && c.trim() === '' ? fillVal : c)),
    );
    commit({ ...data, rows });
  };

  const splitSelectedCol = () => {
    if (!data || selCol === null) return;
    const base = data.headers[selCol];
    const parts = data.rows.map((r) => (r[selCol] ?? '').split(splitDelim || ','));
    const headers = [
      ...data.headers.slice(0, selCol),
      `${base} 1`,
      `${base} 2`,
      ...data.headers.slice(selCol + 1),
    ];
    const rows = data.rows.map((r, ri) => [
      ...r.slice(0, selCol),
      parts[ri][0] ?? '',
      parts[ri][1] ?? '',
      ...r.slice(selCol + 1),
    ]);
    commit({ ...data, headers, rows });
    setSelCol(null);
  };

  const deleteSelectedCol = () => {
    if (!data || selCol === null) return;
    const headers = data.headers.filter((_, i) => i !== selCol);
    const rows = data.rows.map((r) => r.filter((_, i) => i !== selCol));
    commit({ ...data, headers, rows });
    setSelCol(null);
  };

  const runMerge = () => {
    if (!data || mergeCols.length < 2) return;
    const sorted = [...mergeCols].sort((a, b) => a - b);
    const name = mergeName.trim() || sorted.map((i) => data.headers[i]).join('_');
    const headers = [...data.headers, name];
    const rows = data.rows.map((r) => [...r, sorted.map((i) => r[i] ?? '').filter(Boolean).join(mergeSep)]);
    commit({ ...data, headers, rows });
    setMergeCols([]);
    setMergeName('');
  };

  const doExport = () => {
    if (!data) return;
    const rowsOut = exportFiltered ? filteredRows : data.rows;
    const base = (data.name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-') || 'data') + '-clean';
    if (exportFmt === 'json') {
      const objs = rowsOut.map((r) => Object.fromEntries(data.headers.map((h, i) => [h, r[i] ?? ''])));
      downloadBlob(new Blob([JSON.stringify(objs, null, 2)], { type: 'application/json' }), `${base}.json`);
      return;
    }
    const delim: DelimChar = exportFmt === 'tsv' ? '\t' : ',';
    const text = '\uFEFF' + formatCsvRows([data.headers, ...rowsOut], delim, 'needed', false);
    downloadBlob(new Blob([text], { type: exportFmt === 'tsv' ? 'text/tab-separated-values;charset=utf-8' : 'text/csv;charset=utf-8' }), `${base}.${exportFmt}`);
  };

  const downloadChartSvg = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    downloadBlob(new Blob([xml], { type: 'image/svg+xml' }), 'chart.svg');
  };

  const downloadChartPng = () => {
    if (!svgRef.current) return;
    const xml = new XMLSerializer().serializeToString(svgRef.current);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 960;
      c.height = 420;
      const ctx = c.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        c.toBlob((b) => { if (b) downloadBlob(b, 'chart.png'); }, 'image/png');
      }
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
  };

  const selectedProfile = selCol !== null ? colProfiles[selCol] : null;
  const maxVal = Math.max(1, ...chartData.map((d) => d.value));

  return (
    <div
      className="flex h-full min-h-0 flex-col"
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) loadFile(f);
      }}
    >
      <input ref={fileRef} type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) loadFile(f); e.target.value = ''; }} />

      {data && (
        <ToolActions>
          <Button icon={Undo2} size="sm" disabled={history.length === 0} onClick={undo}>Undo</Button>
          <Button icon={FolderOpen} size="sm" onClick={() => fileRef.current?.click()}>Open…</Button>
          <Button variant="primary" icon={Download} size="sm" onClick={doExport}>Export</Button>
        </ToolActions>
      )}

      {tip && tipOpen && (
        <div className="flex shrink-0 items-center gap-3 border-b border-[var(--edge)] bg-[var(--cat)] px-4 py-2 text-[13px] font-semibold text-[#111]">
          <Lightbulb className="size-4 shrink-0" aria-hidden="true" />
          <p className="min-w-0 flex-1">{tip}</p>
          <button type="button" aria-label="Dismiss tip" onClick={() => setTipOpen(false)} className="rounded p-0.5 hover:bg-[rgb(17_17_17/0.1)]">
            <X className="size-4" />
          </button>
        </div>
      )}

      {!data ? (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
          <input type="file" accept=".csv,.tsv,.txt,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) loadFile(f); e.target.value = ''; }} />
          <div className="dropzone gap-5 px-6 py-12 md:py-16 w-full max-w-xl" data-over={dragOver ? '' : undefined}>
            <span className="dropzone-icon" aria-hidden="true"><Table2 /></span>
            <div className="flex flex-col gap-2">
              <p className="font-bold tracking-tight text-[26px] leading-none md:text-[32px]">Drop a CSV or TSV file</p>
              <p className="mx-auto max-w-md text-[14px] text-secondary">
                Delimiter, column types, missing values and duplicates are detected automatically
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button type="button" onClick={() => fileRef.current?.click()} className="btn btn-primary btn-lg">
                Choose file
              </button>
              <span className="flex items-center gap-1.5 text-xs text-secondary max-md:hidden">
                or paste{' '}
                <span className="inline-flex items-center gap-0.5" aria-label="Ctrl V">
                  <kbd className="min-w-[20px] rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--surface)] px-1 text-center font-mono text-[10.5px] leading-[16px] font-bold text-primary shadow-[1.5px_1.5px_0_var(--shadow-color)]">Ctrl</kbd>
                  <kbd className="min-w-[20px] rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--surface)] px-1 text-center font-mono text-[10.5px] leading-[16px] font-bold text-primary shadow-[1.5px_1.5px_0_var(--shadow-color)]">V</kbd>
                </span>
              </span>
            </div>
            <p className="local-note">Your files stay on this device</p>
          </div>
          {readError && (
            <div role="alert" className="flex w-full max-w-xl gap-3 rounded-[var(--r-lg)] border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-[4px_4px_0_var(--danger)]">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--coral)] text-[#111]">
                <AlertCircle className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-black tracking-tight text-primary uppercase">This file could not be read as CSV.</p>
                <p className="mt-1 text-sm text-secondary">It may not be a delimited text file, or it uses an unusual encoding.</p>
                <p className="mt-1 text-sm font-medium text-primary">Check the file is plain-text CSV/TSV saved as UTF-8.</p>
              </div>
              <button type="button" aria-label="Dismiss" onClick={() => setReadError(false)} className="self-start rounded p-1 text-primary hover:bg-hover">
                <X className="size-4" />
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col transform-gpu">
            {/* Summary strip */}
            <div className="flex shrink-0 flex-wrap items-center gap-x-5 gap-y-1 border-b border-[var(--edge)] px-3 py-2 text-xs">
              <span className="font-medium text-primary">{data.name}</span>
              <span className="text-secondary"><b className="font-medium text-primary tabular-nums">{data.rows.length}</b> rows</span>
              <span className="text-secondary"><b className="font-medium text-primary tabular-nums">{data.headers.length}</b> columns</span>
              {metrics && (
                <>
                  <span className="text-secondary">Missing values: {metrics.missingPct}%</span>
                  <span className="text-secondary text-warning">Duplicates: {metrics.dups}</span>
                </>
              )}
              <span className="text-muted">Delimiter: {DELIM_LABELS[data.delim]}</span>
            </div>
            {parseIssue && (
              <div className="shrink-0 border-b border-[var(--edge)] bg-[var(--warning-bg,var(--field))] px-3 py-2 text-xs font-medium text-warning">
                {parseIssue}
              </div>
            )}

            {/* Tab bar + search */}
            <div className="flex shrink-0 items-center gap-3 border-b border-[var(--edge)] px-3">
              <div role="tablist" aria-label="View" className="flex items-center gap-4 overflow-x-auto">
                {([['table', 'Table'], ['columns', 'Columns'], ['chart', 'Chart']] as const).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={tab === k}
                    tabIndex={tab === k ? 0 : -1}
                    onClick={() => setTab(k)}
                    className={`relative flex h-11 shrink-0 items-center gap-1.5 text-[13px] font-bold whitespace-nowrap transition-colors duration-[var(--dur-fast)] ${tab === k ? 'text-primary' : 'text-muted hover:text-primary'}`}
                  >
                    {label}
                    {tab === k && <span className="anim-fade absolute inset-x-0 bottom-0 h-1 bg-[var(--ink)]" aria-hidden="true" />}
                  </button>
                ))}
              </div>
              <div className="relative ml-auto w-64 max-sm:w-40">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                <input
                  type="text"
                  aria-label="Search all columns"
                  placeholder="Search rows"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  spellCheck={false}
                  className="field h-9 w-full rounded-md pl-7 pr-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)]"
                />
              </div>
            </div>

            {/* Active filter pills */}
            {filters.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-1.5 text-2xs">
                {filters.map((f, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1 rounded border border-[var(--edge)] bg-[var(--field)] px-2 py-0.5">
                    <span>{data.headers[f.col]} {f.op} {f.val}</span>
                    <button type="button" onClick={() => setFilters((prev) => prev.filter((_, i) => i !== idx))} aria-label="Remove filter">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {/* Main content */}
            <div className="min-h-0 flex-1 overflow-auto">
              {tab === 'table' && (() => {
                if (filteredRows.length === 0 && (search.trim() || filters.length > 0)) {
                  return <p className="p-8 text-center text-sm text-muted">No rows match the current search and filters.</p>;
                }
                const gridCols = `56px ${data.headers.map(() => '96px').join(' ')}`;
                const gridW = 56 + data.headers.length * 96;
                const usedIdx = new Set<number>();
                const shown = filteredRows.slice(0, 500).map((row) => {
                  let oi = data.rows.indexOf(row);
                  while (oi >= 0 && usedIdx.has(oi)) oi = data.rows.indexOf(row, oi + 1);
                  if (oi >= 0) usedIdx.add(oi);
                  return { row, oi };
                });
                return (
                  <div role="grid" aria-label={`${data.name} data`} aria-rowcount={shown.length + 1} aria-colcount={data.headers.length} className="relative h-full overflow-auto" tabIndex={0}>
                    <div role="row" className="sticky top-0 z-[2] grid border-b border-default bg-solid-elevated" style={{ gridTemplateColumns: gridCols, width: gridW, height: 34 }}>
                      <div className="sticky left-0 z-[3] border-r border-subtle bg-solid-elevated" />
                      {colProfiles.map((cp) => (
                        <div key={cp.idx} role="columnheader" aria-sort="none" className={`group flex min-w-0 items-center border-r border-subtle ${selCol === cp.idx ? 'bg-[var(--cat)]/20' : ''}`}>
                          <button
                            type="button"
                            onClick={() => setSelCol(cp.idx)}
                            className="flex h-full min-w-0 flex-1 flex-col justify-center px-2.5 text-left"
                            title={`${cp.name}: click for column details`}
                          >
                            <span className="truncate text-xs font-medium text-primary">{cp.name}</span>
                            <span className="text-[9.5px] tracking-wide text-muted uppercase">{cp.type}</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Sort by ${cp.name}`}
                            onClick={() => {
                              if (sortCol === cp.idx) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                              else { setSortCol(cp.idx); setSortDir('asc'); }
                            }}
                            className="mr-1 rounded p-1 text-muted opacity-0 hover:bg-hover group-hover:opacity-100 focus-visible:opacity-100"
                          >
                            {sortCol === cp.idx ? (sortDir === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />) : <ChevronsUpDown className="size-3" />}
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="relative" style={{ height: shown.length * 28, width: gridW }}>
                      {shown.map(({ row, oi }, ri) => (
                        <div
                          key={ri}
                          role="row"
                          aria-rowindex={oi + 2}
                          className="absolute left-0 grid border-b border-subtle hover:bg-hover/50"
                          style={{ top: ri * 28, height: 28, gridTemplateColumns: gridCols, width: gridW }}
                        >
                          <div role="rowheader" className="sticky left-0 z-[1] flex items-center justify-end border-r border-subtle bg-solid pr-2 font-mono text-2xs text-muted tabular-nums">{oi + 1}</div>
                          {data.headers.map((_, ci) => {
                            const profile = colProfiles.find((p) => p.idx === ci);
                            const numeric = profile?.type === 'INTEGER' || profile?.type === 'NUMBER';
                            const val = row[ci];
                            return (
                              <div
                                key={ci}
                                role="gridcell"
                                title={val}
                                className={`truncate px-2.5 font-mono text-[11.5px] leading-[28px] ${numeric ? 'text-right tabular-nums' : ''} ${val === '' || val === undefined ? 'text-disabled' : 'text-primary'}`}
                              >
                                {val === '' || val === undefined ? '-' : val}
                              </div>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}

              {tab === 'columns' && (
                <div className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                  {colProfiles.map((cp) => (
                    <button
                      key={cp.idx}
                      type="button"
                      onClick={() => setSelCol(cp.idx)}
                      className={`card flex flex-col gap-1.5 p-4 text-left transition ${selCol === cp.idx ? 'ring-2 ring-[var(--cat)]' : 'hover:bg-hover'}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-bold">{cp.name}</span>
                        <span className="rounded bg-[var(--field)] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted">{cp.type}</span>
                      </div>
                      <div className="text-xs text-muted">{cp.unique} unique</div>
                      <div className="text-xs text-muted">{cp.missingPct}% missing</div>
                      {cp.numStats ? (
                        <div className="font-mono text-2xs text-muted">
                          <span className="block">min {cp.numStats.min}</span>
                          <span className="block">mean {Number(cp.numStats.mean.toFixed(4))}</span>
                          <span className="block">max {cp.numStats.max}</span>
                        </div>
                      ) : (
                        <div className="flex flex-col gap-0.5 pt-1 text-2xs text-muted">
                          {cp.top.map(([val, cnt]) => (
                            <div key={val} className="flex justify-between gap-2">
                              <span className="truncate">{val}</span>
                              <span className="font-mono">{cnt}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </button>
                  ))}
                </div>
              )}

              {tab === 'chart' && (
                <div className="flex flex-col gap-4 p-4">
                  <h2 className="text-sm font-bold">Chart</h2>
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]" role="radiogroup">
                      {(['bar', 'line', 'area', 'histogram', 'scatter', 'pie'] as ChartKind[]).map((k) => (
                        <button
                          key={k}
                          type="button"
                          role="radio"
                          aria-checked={chartKind === k}
                          onClick={() => setChartKind(k)}
                          className={`h-7 rounded-[3px] px-2.5 text-xs font-semibold capitalize transition ${chartKind === k ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'}`}
                        >
                          {k}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center gap-1.5 text-xs">
                      <span className="text-muted">Group by (X)</span>
                      <Select value={String(chartX)} onChange={(e) => setChartX(Number(e.target.value))} className="h-7 w-auto pr-7 text-xs">
                        {data.headers.map((h, i) => <option key={i} value={i}>{h}</option>)}
                      </Select>
                    </label>
                    <label className="flex items-center gap-1.5 text-xs">
                      <span className="text-muted">Measure</span>
                      <Select value={chartMeasure} onChange={(e) => setChartMeasure(e.target.value as Measure)} className="h-7 w-auto pr-7 text-xs">
                        <option value="count">Count</option>
                        <option value="sum">Sum</option>
                        <option value="avg">Average</option>
                        <option value="min">Min</option>
                        <option value="max">Max</option>
                      </Select>
                    </label>
                    <div className="ms-auto flex items-center gap-1.5">
                      <Button size="sm" onClick={downloadChartPng}>PNG</Button>
                      <Button size="sm" onClick={downloadChartSvg}>SVG</Button>
                    </div>
                  </div>

                  <div className="card p-4">
                    <svg ref={svgRef} viewBox="0 0 720 300" className="h-[300px] w-full">
                      {chartKind !== 'pie' && [0, 1, 2, 3, 4].map((t) => {
                        const v = (maxVal / 4) * t;
                        return (
                          <text key={t} x={40} y={254 - t * 55} textAnchor="end" fontSize="10" fill="currentColor" opacity="0.7">
                            {Number(v.toFixed(1))}
                          </text>
                        );
                      })}
                      {(chartKind === 'bar' || chartKind === 'histogram') && chartData.map((d, i) => {
                        const bw = 640 / Math.max(1, chartData.length);
                        const h = (d.value / maxVal) * 220;
                        const x = 48 + i * bw + 4;
                        const y = 250 - h;
                        return (
                          <g key={d.label}>
                            <rect x={x} y={y} width={Math.max(4, bw - 8)} height={h} fill="var(--cat)" rx="2" />
                            <text x={x + Math.max(4, bw - 8) / 2} y={268} textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7">
                              {d.label.slice(0, 10)}
                            </text>
                          </g>
                        );
                      })}
                      {(chartKind === 'line' || chartKind === 'area' || chartKind === 'scatter') && (
                        <>
                          <polyline
                            fill="none"
                            stroke="var(--cat)"
                            strokeWidth="2.5"
                            points={chartData.map((d, i) => `${48 + (i / Math.max(1, chartData.length - 1)) * 620},${250 - (d.value / maxVal) * 220}`).join(' ')}
                          />
                          {chartData.map((d, i) => (
                            <circle
                              key={d.label}
                              cx={48 + (i / Math.max(1, chartData.length - 1)) * 620}
                              cy={250 - (d.value / maxVal) * 220}
                              r="4"
                              fill="var(--ink)"
                            />
                          ))}
                        </>
                      )}
                      {chartKind !== 'pie' && (
                        <>
                          <text x={360} y={292} textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7">
                            {data.headers[chartX] ?? ''}
                          </text>
                          <text x={12} y={150} textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.7" transform="rotate(-90 12 150)">
                            {{ count: 'Count', sum: 'Sum', avg: 'Average', min: 'Min', max: 'Max' }[chartMeasure]}
                          </text>
                        </>
                      )}
                      {chartKind === 'pie' && (() => {
                        const total = chartData.reduce((a, b) => a + b.value, 0) || 1;
                        let angle = 0;
                        return chartData.map((d, i) => {
                          const slice = (d.value / total) * Math.PI * 2;
                          const x1 = 360 + 110 * Math.cos(angle);
                          const y1 = 150 + 110 * Math.sin(angle);
                          angle += slice;
                          const x2 = 360 + 110 * Math.cos(angle);
                          const y2 = 150 + 110 * Math.sin(angle);
                          const large = slice > Math.PI ? 1 : 0;
                          const opacity = 0.45 + ((i * 37) % 55) / 100;
                          return (
                            <path
                              key={d.label}
                              d={`M 360 150 L ${x1} ${y1} A 110 110 0 ${large} 1 ${x2} ${y2} Z`}
                              fill="var(--cat)"
                              fillOpacity={opacity}
                              stroke="var(--surface)"
                              strokeWidth="1.5"
                            />
                          );
                        });
                      })()}
                    </svg>
                    <p className="mt-2 text-2xs text-muted">
                      Charts reflect the current search and filters. Values are aggregated directly; no inference is applied.
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right aside (300px) */}
          <aside aria-label="Data" className="shrink-0 overflow-y-auto border-l border-[var(--edge)] bg-[var(--surface)]" style={{ width: 300 }}>
            {selectedProfile && (
              <>
                <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="label">{selectedProfile.name}</h3>
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label="Deselect column" onClick={() => setSelCol(null)} className="inline-flex shrink-0 items-center justify-center rounded-md transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-35 size-7 text-primary hover:bg-hover active:bg-active">
                        <X className="size-4" strokeWidth={2.25} />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-3 gap-2">
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="label">Values</span>
                          <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.values}</span>
                        </div>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="label">Missing</span>
                          <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.missing}</span>
                        </div>
                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span className="label">Unique</span>
                          <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.unique}</span>
                        </div>
                      </div>
                      {selectedProfile.isNumeric ? (
                        <>
                          <div className="grid grid-cols-3 gap-2">
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="label">Min</span>
                              <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.minVal}</span>
                            </div>
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="label">Max</span>
                              <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.maxVal}</span>
                            </div>
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="label">Mean</span>
                              <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.mean !== null ? String(+selectedProfile.mean.toFixed(3)) : '-'}</span>
                            </div>
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="label">Median</span>
                              <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.median !== null ? String(+selectedProfile.median.toFixed(3)) : '-'}</span>
                            </div>
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="label">Std dev</span>
                              <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.std !== null ? String(+selectedProfile.std.toFixed(3)) : '-'}</span>
                            </div>
                            <div className="flex min-w-0 flex-col gap-0.5">
                              <span className="label">Sum</span>
                              <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.sum !== null ? String(+selectedProfile.sum.toFixed(3)) : '-'}</span>
                            </div>
                          </div>
                          {selectedProfile.hist.length > 0 && (
                            <div>
                              <p className="mb-1 text-2xs tracking-wider text-muted uppercase">Distribution</p>
                              <div className="flex h-12 items-end gap-px" aria-label="Histogram" role="img">
                                {selectedProfile.hist.map((b, i) => (
                                  <div key={i} className="flex-1 rounded-t-[1px] bg-[var(--ink)]" title={b.title} style={{ height: `${b.height}%` }} />
                                ))}
                              </div>
                            </div>
                          )}
                        </>
                      ) : (
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="label">Min</span>
                            <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.minVal}</span>
                          </div>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="label">Max</span>
                            <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.maxVal}</span>
                          </div>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="label">Shortest</span>
                            <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.shortest} chars</span>
                          </div>
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="label">Longest</span>
                            <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{selectedProfile.longest} chars</span>
                          </div>
                        </div>
                      )}
                      <div>
                        <p className="mb-1 text-2xs tracking-wider text-muted uppercase">Most common</p>
                        <ul className="flex flex-col gap-0.5">
                          {selectedProfile.allTop.map(([val, cnt]) => (
                            <li key={val} className="flex items-center gap-2 text-xs">
                              <span className="w-28 truncate font-mono text-primary" title={val}>{val}</span>
                              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover">
                                <span className="block h-full border-r-2 border-[var(--edge)] bg-[var(--cat)]" style={{ width: `${selectedProfile.values ? (cnt / selectedProfile.values) * 100 : 0}%` }} />
                              </span>
                              <span className="w-10 text-right text-muted tabular-nums">{cnt}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </section>
                <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
                  <div className="mb-3 flex items-center justify-between">
                    <h3 className="label">Filter this column</h3>
                  </div>
                  <div className="flex flex-col gap-2.5">
                    <div className="flex gap-1.5">
                      <div className="relative w-32 shrink-0">
                        <Select aria-label="Condition" value={filterOp} onChange={(e) => setFilterOp(e.target.value as FilterOp)} className="h-9 w-full font-medium">
                          <option value="contains">contains</option>
                          <option value="equals">equals</option>
                          <option value="notEquals">is not</option>
                          <option value="startsWith">starts with</option>
                          <option value="gt">&gt;</option>
                          <option value="gte">≥</option>
                          <option value="lt">&lt;</option>
                          <option value="lte">≤</option>
                          <option value="empty">is empty</option>
                          <option value="not_empty">is not empty</option>
                        </Select>
                      </div>
                      {filterOp !== 'empty' && filterOp !== 'not_empty' && (
                        <Input aria-label="Filter value" spellCheck={false} placeholder="Value" value={filterVal} onChange={(e) => setFilterVal(e.target.value)} />
                      )}
                    </div>
                    <Button size="sm" disabled={filterOp !== 'empty' && filterOp !== 'not_empty' && !filterVal.trim()} onClick={() => { setFilters((f) => [...f, { col: selectedProfile.idx, op: filterOp, val: filterVal }]); setFilterVal(''); }}>
                      Add filter
                    </Button>
                  </div>
                </section>
              </>
            )}

            <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="label">Clean dataset</h3>
              </div>
              <div className="flex flex-col gap-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <Button size="sm" onClick={trimSpaces}>Trim spaces</Button>
                  <Button size="sm" onClick={dedupeRows}>Dedupe{metrics && metrics.dups > 0 ? ` (${metrics.dups})` : ''}</Button>
                  <Button size="sm" onClick={removeEmptyRows}>Empty rows</Button>
                  <Button size="sm" onClick={removeEmptyCols}>Empty columns</Button>
                </div>
              </div>
            </section>

            <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
              <div className={`flex items-center justify-between ${findOpen ? 'mb-3' : ''}`}>
                <button type="button" aria-expanded={findOpen} onClick={() => setFindOpen((v) => !v)} className="label -ml-1 flex items-center gap-1 rounded px-1 hover:bg-hover">
                  <ChevronRight className={`size-3.5 transition-transform ${findOpen ? 'rotate-90' : ''}`} strokeWidth={3} />Find &amp; replace
                </button>
              </div>
              {findOpen && (
                <div className="flex flex-col gap-2.5">
                  <Input aria-label="Find" spellCheck={false} value={findText} onChange={(e) => setFindText(e.target.value)} placeholder="Find" />
                  <Input aria-label="Replace with" spellCheck={false} value={replaceText} onChange={(e) => setReplaceText(e.target.value)} placeholder="Replace with" />
                  <div className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]" role="radiogroup">
                    <button type="button" role="radio" aria-checked={findScope === 'all'} onClick={() => setFindScope('all')} className={`flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35 h-6 text-2xs ${findScope === 'all' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'}`}>All columns</button>
                    <button type="button" role="radio" aria-checked={findScope === 'col'} onClick={() => setFindScope('col')} disabled={selCol === null} className={`flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35 h-6 text-2xs ${findScope === 'col' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'}`}>{selCol !== null && data ? `“${data.headers[selCol]}”` : 'Selected column'}</button>
                  </div>
                  <div className="flex flex-wrap gap-x-3 gap-y-1">
                    <Checkbox checked={findRegex} onChange={setFindRegex} label="Regex" />
                    <Checkbox checked={findCase} onChange={setFindCase} label="Match case" />
                    <Checkbox checked={findWhole} onChange={setFindWhole} label="Whole cell" />
                  </div>
                  <Button size="sm" disabled={!findText} onClick={runReplaceAll}>Replace all</Button>
                </div>
              )}
            </section>

            <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
              <div className={`flex items-center justify-between ${colOpen ? 'mb-3' : ''}`}>
                <button type="button" aria-expanded={colOpen} onClick={() => setColOpen((v) => !v)} className="label -ml-1 flex items-center gap-1 rounded px-1 hover:bg-hover">
                  <ChevronRight className={`size-3.5 transition-transform ${colOpen ? 'rotate-90' : ''}`} strokeWidth={3} />Column{selCol !== null && data ? ` · ${data.headers[selCol]}` : ''}
                </button>
              </div>
              {colOpen && (
                <div className="flex flex-col gap-2.5">
                  {selCol === null ? (
                    <p className="text-xs text-muted">Select a column header to rename, convert, split or delete it.</p>
                  ) : (
                    <>
                      <div className="flex gap-1.5">
                        <Input aria-label="Column name" spellCheck={false} value={renameVal} onChange={(e) => setRenameVal(e.target.value)} />
                        <Button size="sm" disabled={!renameVal.trim() || renameVal.trim() === data.headers[selCol]} onClick={applyRename}>Rename</Button>
                      </div>
                      <div className="flex gap-1.5">
                        <Button size="toolbar" onClick={() => applyCase('upper')}>UPPER</Button>
                        <Button size="toolbar" onClick={() => applyCase('lower')}>lower</Button>
                        <Button size="toolbar" onClick={() => applyCase('title')}>Title</Button>
                      </div>
                      <div className="flex gap-1.5">
                        <div className="relative flex-1">
                          <Select aria-label="Convert to type" value={convertType} onChange={(e) => setConvertType(e.target.value as typeof convertType)} className="h-9 w-full font-medium">
                            <option value="number">Number</option>
                            <option value="integer">Integer</option>
                            <option value="boolean">Boolean</option>
                            <option value="date">Date (ISO)</option>
                            <option value="text">Text</option>
                          </Select>
                        </div>
                        <Button size="sm" onClick={applyConvert}>Convert</Button>
                      </div>
                      <div className="flex gap-1.5">
                        <Input aria-label="Fill missing with" spellCheck={false} placeholder="Fill missing with…" value={fillVal} onChange={(e) => setFillVal(e.target.value)} />
                        <Button size="sm" disabled={!selectedProfile || selectedProfile.missing === 0} onClick={applyFill}>{selectedProfile?.missing ? `Fill ${selectedProfile.missing}` : 'Fill'}</Button>
                      </div>
                      <div className="flex gap-1.5">
                        <Input aria-label="Split delimiter" spellCheck={false} value={splitDelim} onChange={(e) => setSplitDelim(e.target.value)} className="h-9 w-16 font-mono" />
                        <Button size="sm" onClick={splitSelectedCol} className="flex-1">Split column</Button>
                      </div>
                      <Button variant="ghost" size="sm" className="border-2 border-[var(--danger)] font-bold text-danger hover:bg-danger-muted" onClick={deleteSelectedCol}>Delete column</Button>
                    </>
                  )}
                </div>
              )}
            </section>

            <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
              <div className={`flex items-center justify-between ${mergeOpen ? 'mb-3' : ''}`}>
                <button type="button" aria-expanded={mergeOpen} onClick={() => setMergeOpen((v) => !v)} className="label -ml-1 flex items-center gap-1 rounded px-1 hover:bg-hover">
                  <ChevronRight className={`size-3.5 transition-transform ${mergeOpen ? 'rotate-90' : ''}`} strokeWidth={3} />Merge columns
                </button>
              </div>
              {mergeOpen && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                    {data.headers.map((h, i) => (
                      <Checkbox
                        key={i}
                        checked={mergeCols.includes(i)}
                        onChange={(on) => setMergeCols((prev) => (on ? [...prev, i] : prev.filter((x) => x !== i)))}
                        label={h}
                      />
                    ))}
                  </div>
                  <div className="flex gap-1.5">
                    <Input aria-label="Separator" placeholder="sep" spellCheck={false} value={mergeSep} onChange={(e) => setMergeSep(e.target.value)} className="h-9 w-16 font-mono" />
                    <Input aria-label="New column name" placeholder="New column name" value={mergeName} onChange={(e) => setMergeName(e.target.value)} />
                  </div>
                  <Button size="sm" disabled={mergeCols.length < 2} onClick={runMerge}>Merge {mergeCols.length || ''} columns</Button>
                </div>
              )}
            </section>

            <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="label">Export</h3>
              </div>
              <div className="flex flex-col gap-2.5">
                <div className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]" role="radiogroup">
                  {(['csv', 'tsv', 'json'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      role="radio"
                      aria-checked={exportFmt === k}
                      onClick={() => setExportFmt(k)}
                      className={`flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35 h-7 text-xs ${exportFmt === k ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'}`}
                    >
                      {k.toUpperCase()}
                    </button>
                  ))}
                </div>
                <Switch
                  checked={exportFiltered}
                  onChange={setExportFiltered}
                  disabled={!search.trim() && filters.length === 0}
                  label="Only rows matching search & filters"
                />
                <Button variant="secondary" size="sm" icon={Download} onClick={doExport}>
                  Download {exportFmt.toUpperCase()}
                </Button>
              </div>
            </section>

            <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
              <div className={`flex items-center justify-between ${parseOpen ? 'mb-3' : ''}`}>
                <button type="button" aria-expanded={parseOpen} onClick={() => setParseOpen((v) => !v)} className="label -ml-1 flex items-center gap-1 rounded px-1 hover:bg-hover">
                  <ChevronRight className={`size-3.5 transition-transform ${parseOpen ? 'rotate-90' : ''}`} strokeWidth={3} />Parsing
                </button>
              </div>
              {parseOpen && data && (
                <div className="flex flex-col gap-2.5">
                  <Switch
                    checked={data.hasHeader}
                    onChange={(next) => {
                      if (rawText) {
                        const ds = makeDataset(rawText, data.name, data.size, next);
                        commit(ds);
                        setSelCol(null);
                      }
                    }}
                    label="First row is a header"
                  />
                </div>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
}

export const dataCsvLiveTools: Record<string, ComponentType> = {
  'csv-studio': () => <CsvStudio initialTab="table" />,
  'csv-analyzer': () => <CsvStudio initialTab="columns" />,
  'csv-cleaner': () => (
    <CsvStudio
      initialTab="table"
      tip="Cleaning operations are in the panel on the right. Every change can be undone."
    />
  ),
  'csv-chart': () => <CsvStudio initialTab="chart" />,
  'csv-duplicates': () => (
    <CsvStudio
      initialTab="table"
      tip="The duplicate count is shown above the table. Use “Dedupe” in Clean dataset to remove them."
    />
  ),
  'csv-missing': () => <CsvStudio initialTab="columns" />,
  'csv-split-column': () => (
    <CsvStudio
      initialTab="table"
      tip="Select a column header, then use “Split column” in the panel."
    />
  ),
  'csv-merge-columns': () => (
    <CsvStudio
      initialTab="table"
      tip="Select a column header, then use “Merge columns” in the panel."
    />
  ),
  'csv-sort-filter': () => (
    <CsvStudio
      initialTab="table"
      tip="Click a column header to sort. Add filters above the table."
    />
  ),
};
