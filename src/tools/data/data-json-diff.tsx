import { useMemo, useState } from 'react';
import { createTwoFilesPatch } from 'diff';
import { ArrowLeftRight, Download } from 'lucide-react';
import {
  Button, Checkbox, Pane, PlainTextArea, SegmentedControl, ToolActions, useToolStatus,
} from '../shared/kit';

const SAMPLE_LEFT = `function greet(name) {
  const message = "Hello, " + name;
  console.log(message);
  return message;
}`;
const SAMPLE_RIGHT = `function greet(name, punctuation = "!") {
  const message = \`Hello, \${name}\${punctuation}\`;
  console.log(message);
  return message;
}`;

function sortJsonKeys(val: unknown): unknown {
  if (Array.isArray(val)) return val.map(sortJsonKeys);
  if (val && typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(val as Record<string, unknown>).sort()) {
      out[k] = sortJsonKeys((val as Record<string, unknown>)[k]);
    }
    return out;
  }
  return val;
}

type Seg = { text: string; hl: boolean };

function inlineDiff(a: string, b: string): { left: Seg[]; right: Seg[] } {
  const tok = (s: string) => s.match(/[A-Za-z0-9_]+|\s+|[^A-Za-z0-9_\s]/g) ?? [];
  const A = tok(a);
  const B = tok(b);
  const n = A.length;
  const m = B.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const left: Seg[] = [];
  const right: Seg[] = [];
  const push = (arr: Seg[], text: string, hl: boolean) => {
    if (!text) return;
    const prev = arr[arr.length - 1];
    if (prev && prev.hl === hl) prev.text += text;
    else arr.push({ text, hl });
  };
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) {
      push(left, A[i], false);
      push(right, B[j], false);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      push(left, A[i], true);
      i++;
    } else {
      push(right, B[j], true);
      j++;
    }
  }
  while (i < n) push(left, A[i++], true);
  while (j < m) push(right, B[j++], true);
  return { left, right };
}

type Row = {
  leftNo: number | null;
  rightNo: number | null;
  leftText: string | null;
  rightText: string | null;
  leftChanged: boolean;
  rightChanged: boolean;
  kind: 'same' | 'change' | 'del' | 'add';
  leftSegs?: Seg[];
  rightSegs?: Seg[];
};

function buildRows(a: string, b: string, ignoreWs: boolean): Row[] {
  if (!a && !b) return [];
  const A = a ? a.split('\n') : [];
  const B = b ? b.split('\n') : [];
  const norm = (s: string) => (ignoreWs ? s.replace(/\s+/g, ' ').trim() : s);
  const n = A.length;
  const m = B.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = norm(A[i]) === norm(B[j]) ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const rows: Row[] = [];
  let i = 0;
  let j = 0;
  let pendingDel: number[] = [];
  let pendingAdd: number[] = [];
  const flush = () => {
    const len = Math.max(pendingDel.length, pendingAdd.length);
    for (let k = 0; k < len; k++) {
      const di = pendingDel[k];
      const ai = pendingAdd[k];
      if (di !== undefined && ai !== undefined) {
        const seg = inlineDiff(A[di], B[ai]);
        rows.push({
          leftNo: di + 1, rightNo: ai + 1, leftText: A[di], rightText: B[ai],
          leftChanged: true, rightChanged: true, kind: 'change',
          leftSegs: seg.left, rightSegs: seg.right,
        });
      } else if (di !== undefined) {
        rows.push({ leftNo: di + 1, rightNo: null, leftText: A[di], rightText: null, leftChanged: true, rightChanged: false, kind: 'del' });
      } else if (ai !== undefined) {
        rows.push({ leftNo: null, rightNo: ai + 1, leftText: null, rightText: B[ai], leftChanged: false, rightChanged: true, kind: 'add' });
      }
    }
    pendingDel = [];
    pendingAdd = [];
  };
  while (i < n && j < m) {
    if (norm(A[i]) === norm(B[j])) {
      flush();
      rows.push({
        leftNo: i + 1, rightNo: j + 1, leftText: A[i], rightText: B[j],
        leftChanged: false, rightChanged: false, kind: 'same',
      });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      pendingDel.push(i++);
    } else {
      pendingAdd.push(j++);
    }
  }
  while (i < n) pendingDel.push(i++);
  while (j < m) pendingAdd.push(j++);
  flush();
  return rows;
}

function Segs({ segs, tone }: { segs: Seg[]; tone: 'danger' | 'success' }) {
  return (
    <>
      {segs.map((s, i) =>
        s.hl ? (
          <span key={i} className={`rounded-[2px] ${tone === 'danger' ? 'bg-danger/35' : 'bg-success/35'}`}>{s.text}</span>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

function JsonDiffTool() {
  const [left, setLeft] = useState('');
  const [right, setRight] = useState('');
  const [mode, setMode] = useState<'text' | 'json'>('json');
  const [view, setView] = useState<'split' | 'unified'>('split');
  const [ignoreWs, setIgnoreWs] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);

  const normalized = useMemo(() => {
    let a = left;
    let b = right;
    let errSide: '' | 'original' | 'modified' = '';
    const isEmpty = (s: string) => !s.trim();
    if (mode === 'json' && (!isEmpty(left) || !isEmpty(right))) {
      const parse = (s: string): { ok: true; value: unknown } | { ok: false } => {
        if (isEmpty(s)) return { ok: true, value: undefined };
        try { return { ok: true, value: JSON.parse(s) }; } catch { return { ok: false }; }
      };
      const pl = parse(left);
      const pr = parse(right);
      if (!pl.ok) errSide = 'original';
      else if (!pr.ok) errSide = 'modified';
      else {
        a = isEmpty(left) ? '' : JSON.stringify(sortJsonKeys(pl.value), null, 2);
        b = isEmpty(right) ? '' : JSON.stringify(sortJsonKeys(pr.value), null, 2);
      }
    }
    if (ignoreCase) {
      a = a.toLowerCase();
      b = b.toLowerCase();
    }
    return { a, b, errSide };
  }, [left, right, mode, ignoreCase]);

  const rows = useMemo(
    () => (normalized.errSide ? [] : buildRows(normalized.a, normalized.b, ignoreWs)),
    [normalized, ignoreWs],
  );

  const stats = useMemo(() => {
    let added = 0;
    let removed = 0;
    for (const r of rows) {
      if (r.kind === 'change') { added++; removed++; }
      else if (r.kind === 'add') added++;
      else if (r.kind === 'del') removed++;
    }
    return { added, removed };
  }, [rows]);

  const unifiedRows = useMemo(() => {
    const out: Row[] = [];
    let i = 0;
    while (i < rows.length) {
      const r = rows[i];
      if (r.kind === 'same') { out.push(r); i++; continue; }
      const run: Row[] = [];
      while (i < rows.length && rows[i].kind !== 'same') run.push(rows[i++]);
      for (const x of run) if (x.kind !== 'add') out.push({ ...x, kind: 'del' });
      for (const x of run) if (x.kind !== 'del') out.push({ ...x, kind: 'add' });
    }
    return out;
  }, [rows]);

  const hasInput = Boolean(left || right);
  const identical = hasInput && !normalized.errSide && rows.length > 0 && stats.added === 0 && stats.removed === 0;
  const empty = !hasInput;

  useToolStatus(
    empty
      ? 'Paste two texts to compare'
      : normalized.errSide
        ? { text: `The ${normalized.errSide} text is not valid JSON`, tone: 'error' }
        : identical
          ? { text: 'No differences', tone: 'success' }
          : `${stats.added} addition${stats.added === 1 ? '' : 's'}, ${stats.removed} deletion${stats.removed === 1 ? '' : 's'}`,
  );

  const exportPatch = () => {
    const patch = createTwoFilesPatch('original', 'modified', normalized.a, normalized.b);
    const blob = new Blob([patch], { type: 'text/x-patch;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'changes.diff';
    a.click();
    URL.revokeObjectURL(url);
  };

  const lineCell = 'font-mono text-[12px] leading-[20px] whitespace-pre-wrap break-all px-2 align-top';
  const numCell = 'w-10 px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ToolActions>
        <Button variant="ghost" icon={ArrowLeftRight} size="sm" onClick={() => { setLeft(right); setRight(left); }}>Swap</Button>
        <Button variant="primary" icon={Download} size="sm" disabled={!hasInput || Boolean(normalized.errSide)} onClick={exportPatch}>Export patch</Button>
      </ToolActions>

      <div className="grid h-[38%] min-h-[160px] shrink-0 gap-3 p-3 pb-0 md:grid-cols-2 max-md:h-[46%] max-md:grid-rows-2">
        <Pane
          title="Original"
          meta={left ? `${left.split('\n').length} lines` : undefined}
          accept=".json,.txt,.js,.ts,.css,.html,.md,.csv"
          onOpenFile={(text) => setLeft(text)}
          onClear={() => setLeft('')}
        >
          <PlainTextArea
            label="Original text"
            placeholder="Paste or drop the original version"
            value={left}
            onChange={setLeft}
            wrap={false}
          />
        </Pane>
        <Pane
          title="Modified"
          meta={right ? `${right.split('\n').length} lines` : undefined}
          accept=".json,.txt,.js,.ts,.css,.html,.md,.csv"
          onOpenFile={(text) => setRight(text)}
          onClear={() => setRight('')}
        >
          <PlainTextArea
            label="Modified text"
            placeholder="Paste or drop the modified version"
            value={right}
            onChange={setRight}
            wrap={false}
          />
        </Pane>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-3 px-3 py-2.5">
        <SegmentedControl
          label="Comparison mode"
          value={mode}
          onChange={(v) => setMode(v as 'text' | 'json')}
          options={[
            { value: 'text', label: 'Text / code' },
            { value: 'json', label: 'JSON (semantic)' },
          ]}
        />
        <SegmentedControl
          label="Layout"
          value={view}
          onChange={(v) => setView(v as 'split' | 'unified')}
          options={[
            { value: 'split', label: 'Side by side' },
            { value: 'unified', label: 'Unified' },
          ]}
        />
        <Checkbox checked={ignoreWs} onChange={setIgnoreWs} label="Ignore whitespace" />
        <Checkbox checked={ignoreCase} onChange={setIgnoreCase} label="Ignore case" />
        {!hasInput && (
          <Button
            variant="ghost"
            size="toolbar"
            className="ml-auto"
            onClick={() => { setLeft(SAMPLE_LEFT); setRight(SAMPLE_RIGHT); }}
          >
            Load sample
          </Button>
        )}
      </div>

      <div
        className="mx-3 mb-3 min-h-0 flex-1 overflow-auto rounded-[var(--r-lg)] border border-[var(--edge)] bg-inset"
        aria-label="Differences"
        role="region"
      >
        {!empty && !normalized.errSide && !identical && rows.length > 0 && (
          <div className="flex items-center gap-2 px-3 py-1.5 text-xs font-semibold">
            <span className="text-success">+{stats.added}</span>
            <span className="text-danger">−{stats.removed}</span>
          </div>
        )}
        {empty ? (
          <p className="p-6 text-center text-sm text-muted">Differences appear here.</p>
        ) : normalized.errSide ? (
          <p className="p-6 text-center text-sm text-danger">
            The {normalized.errSide} text is not valid JSON. Switch to Text mode or fix the JSON.
          </p>
        ) : identical ? (
          <p className="p-6 text-center text-sm text-success">
            The two inputs are identical{mode === 'json' ? ' (semantically)' : ''}.
          </p>
        ) : view === 'unified' ? (
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              <col className="w-10" />
              <col className="w-10" />
              <col className="w-5" />
              <col />
            </colgroup>
            <tbody>
              {unifiedRows.map((r, idx) => {
                const rowBg = r.kind === 'del' ? 'bg-danger/10' : r.kind === 'add' ? 'bg-success/10' : '';
                if (r.kind === 'same') {
                  return (
                    <tr key={idx}>
                      <td className={numCell}>{r.leftNo}</td>
                      <td className={`${numCell} border-r border-subtle`}>{r.rightNo}</td>
                      <td className="w-5 text-center align-top font-mono text-xs leading-[20px] select-none" />
                      <td className={lineCell}>{r.leftText}</td>
                    </tr>
                  );
                }
                const del = r.kind === 'del';
                return (
                  <tr key={idx} className={rowBg}>
                    <td className={numCell}>{del ? r.leftNo ?? '' : ''}</td>
                    <td className={`${numCell} border-r border-subtle`}>{!del ? r.rightNo ?? '' : ''}</td>
                    <td className={`w-5 text-center align-top font-mono text-xs leading-[20px] select-none ${del ? 'text-danger' : 'text-success'}`}>
                      {del ? '−' : '+'}
                    </td>
                    <td className={lineCell}>
                      {del
                        ? (r.leftSegs ? <Segs segs={r.leftSegs} tone="danger" /> : r.leftText)
                        : (r.rightSegs ? <Segs segs={r.rightSegs} tone="success" /> : r.rightText)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <table className="w-full table-fixed border-collapse">
            <colgroup>
              <col className="w-10" />
              <col />
              <col className="w-10" />
              <col />
            </colgroup>
            <tbody>
              {rows.map((r, idx) => (
                <tr key={idx}>
                  <td className={`${numCell} border-r border-subtle ${r.leftChanged || r.kind === 'add' ? 'bg-danger/10' : ''}`}>{r.leftNo ?? ''}</td>
                  <td className={`${lineCell} w-1/2 border-r border-subtle ${r.leftChanged || r.kind === 'add' ? 'bg-danger/10' : ''}`}>
                    {r.leftSegs ? <Segs segs={r.leftSegs} tone="danger" /> : r.leftText}
                  </td>
                  <td className={`${numCell} border-r border-subtle ${r.rightChanged || r.kind === 'del' ? 'bg-success/10' : ''}`}>{r.rightNo ?? ''}</td>
                  <td className={`${lineCell} w-1/2 ${r.rightChanged || r.kind === 'del' ? 'bg-success/10' : ''}`}>
                    {r.rightSegs ? <Segs segs={r.rightSegs} tone="success" /> : r.rightText}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export { JsonDiffTool };
