import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { ArrowLeftRight, Download, FolderOpen, X } from 'lucide-react';
import { Button, Checkbox, ToolActions, useToolStatus } from '../shared/kit';
import { usePendingFile } from '../shared/ui';


const ICON_BTN_CLS =
  'inline-flex shrink-0 items-center justify-center rounded-md transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-35 size-7 text-primary hover:bg-hover active:bg-active';

const CELL_NO =
  'w-10 border-r border-subtle px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none';
const CELL_TEXT =
  'font-mono text-[12px] leading-[20px] whitespace-pre-wrap break-all w-1/2 px-2 align-top';

function IconBtn({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: typeof FolderOpen }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={ICON_BTN_CLS}>
      <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" />
    </button>
  );
}

function RadioBar<T extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={`flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35 h-7 text-xs ${
            value === opt.value ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

type Op = { type: 'same' | 'del' | 'add'; text: string };
type Row = {
  type: 'same' | 'change' | 'del' | 'add';
  leftNo?: number;
  rightNo?: number;
  left: string;
  right: string;
};

function lineOps(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const ops: Op[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ type: 'same', text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'del', text: a[i] });
      i++;
    } else {
      ops.push({ type: 'add', text: b[j] });
      j++;
    }
  }
  while (i < n) ops.push({ type: 'del', text: a[i++] });
  while (j < m) ops.push({ type: 'add', text: b[j++] });
  return ops;
}

function buildRows(ops: Op[]): Row[] {
  const rows: Row[] = [];
  let leftNo = 1;
  let rightNo = 1;
  let k = 0;
  while (k < ops.length) {
    const op = ops[k];
    if (op.type === 'same') {
      rows.push({ type: 'same', leftNo: leftNo++, rightNo: rightNo++, left: op.text, right: op.text });
      k++;
      continue;
    }
    const dels: string[] = [];
    const adds: string[] = [];
    while (k < ops.length && ops[k].type !== 'same') {
      if (ops[k].type === 'del') dels.push(ops[k].text);
      else adds.push(ops[k].text);
      k++;
    }
    const pairs = Math.max(dels.length, adds.length);
    for (let p = 0; p < pairs; p++) {
      const hasLeft = p < dels.length;
      const hasRight = p < adds.length;
      rows.push({
        type: hasLeft && hasRight ? 'change' : hasLeft ? 'del' : 'add',
        leftNo: hasLeft ? leftNo++ : undefined,
        rightNo: hasRight ? rightNo++ : undefined,
        left: hasLeft ? dels[p] : '',
        right: hasRight ? adds[p] : '',
      });
    }
  }
  return rows;
}

function normalizeJson(text: string): { ok: true; text: string } | { ok: false } {
  try {
    const sortValue = (v: unknown): unknown => {
      if (Array.isArray(v)) return v.map(sortValue);
      if (v && typeof v === 'object') {
        return Object.fromEntries(
          Object.keys(v as Record<string, unknown>)
            .sort()
            .map((key) => [key, sortValue((v as Record<string, unknown>)[key])]),
        );
      }
      return v;
    };
    return { ok: true, text: JSON.stringify(sortValue(JSON.parse(text)), null, 2) };
  } catch {
    return { ok: false };
  }
}

function useDebounced<T>(value: T, ms: number): T {
  const [out, setOut] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setOut(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return out;
}

function DiffTool({ preset }: { preset?: { mode?: string } } = {}) {
  const [original, setOriginal] = useState('');
  const [modified, setModified] = useState('');
  usePendingFile((f) => { void f.text().then(setOriginal); });
  const [mode, setMode] = useState<'text' | 'json'>(preset?.mode === 'json' ? 'json' : 'text');
  const [layout, setLayout] = useState<'split' | 'unified'>('split');
  const [ignoreWs, setIgnoreWs] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const origRef = useRef<HTMLInputElement>(null);
  const modRef = useRef<HTMLInputElement>(null);

  const dOriginal = useDebounced(original, 250);
  const dModified = useDebounced(modified, 250);

  const result = useMemo(() => {
    if (!dOriginal && !dModified) return null;
    let aText = dOriginal;
    let bText = dModified;
    if (mode === 'json') {
      const a = normalizeJson(dOriginal);
      if (!a.ok) return { error: 'original' as const };
      const b = normalizeJson(dModified);
      if (!b.ok) return { error: 'modified' as const };
      aText = a.text;
      bText = b.text;
    }
    if (ignoreWs) {
      aText = aText.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n');
      bText = bText.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).join('\n');
    }
    if (ignoreCase) {
      aText = aText.toLowerCase();
      bText = bText.toLowerCase();
    }
    const ops = lineOps(aText ? aText.split('\n') : [], bText ? bText.split('\n') : []);
    const rows = buildRows(ops);
    const additions = rows.filter((r) => r.type === 'add' || r.type === 'change').length;
    const deletions = rows.filter((r) => r.type === 'del' || r.type === 'change').length;
    const identical = aText === bText;
    const patch =
      `--- original\n+++ modified\n` +
      [
        ...identical
          ? rows.map((r) => ` ${r.left}`)
          : [
              ...rows.flatMap((r) =>
                r.type === 'same'
                  ? [` ${r.left}`]
                  : r.type === 'change'
                    ? [`-${r.left}`, `+${r.right}`]
                    : r.type === 'del'
                      ? [`-${r.left}`]
                      : [`+${r.right}`],
              ),
            ],
      ].join('\n') +
      '\n';
    return { rows, additions, deletions, identical, patch };
  }, [dOriginal, dModified, mode, ignoreWs, ignoreCase]);

  const errorSide = result && 'error' in result ? result.error : null;
  const diff = result && !('error' in result) ? result : null;

  useToolStatus(
    errorSide
      ? { text: `The ${errorSide} text is not valid JSON`, tone: 'error' }
      : diff
        ? diff.identical
          ? { text: 'No differences', tone: 'success' }
          : `${diff.additions} addition${diff.additions === 1 ? '' : 's'}, ${diff.deletions} deletion${diff.deletions === 1 ? '' : 's'}`
        : 'Paste two texts to compare',
  );

  const swap = () => {
    setOriginal(modified);
    setModified(original);
  };

  const exportPatch = () => {
    if (!diff) return;
    const blob = new Blob([diff.patch], { type: 'text/x-diff' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'changes.diff';
    a.click();
    URL.revokeObjectURL(url);
  };

  const loadSample = () => {
    setOriginal('function greet(name) {\n  const message = "Hello, " + name;\n  console.log(message);\n  return message;\n}');
    setModified('function greet(name, punctuation = "!") {\n  const message = `Hello, ${name}${punctuation}`;\n  console.log(message);\n  return message;\n}');
  };

  const panel = (
    title: string,
    value: string,
    onChange: (v: string) => void,
    fileRef: React.RefObject<HTMLInputElement | null>,
    ariaLabel: string,
    placeholder: string,
    onJsonFile: boolean,
  ) => (
    <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat">
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
        <h2 className="label text-primary">{title}</h2>
        {value && (
          <span className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">{value.split('\n').length} lines</span>
        )}
        <div className="ml-auto flex items-center gap-0.5">
          <input
            ref={fileRef}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            type="file"
            accept=".txt,.md,.log,.csv,.json,text/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                if (onJsonFile && f.name.endsWith('.json')) setMode('json');
                void f.text().then(onChange);
              }
            }}
          />
          <IconBtn label="Open file" icon={FolderOpen} onClick={() => fileRef.current?.click()} />
          <IconBtn label="Clear" icon={X} onClick={() => onChange('')} />
        </div>
      </header>
      <textarea
        aria-label={ariaLabel}
        placeholder={placeholder}
        spellCheck={false}
        wrap="off"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-0 w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed whitespace-pre text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
      />
    </section>
  );

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={ArrowLeftRight} onClick={swap} title="Swap original and modified">
          Swap
        </Button>
        <Button variant="primary" icon={Download} onClick={exportPatch} disabled={!diff}>
          Export patch
        </Button>
      </ToolActions>

      <div className="flex h-full min-h-0 flex-col">
        <div className="grid h-[38%] min-h-[160px] shrink-0 gap-3 p-3 pb-0 md:grid-cols-2 max-md:h-[46%] max-md:grid-rows-2">
          {panel('Original', original, setOriginal, origRef, 'Original text', 'Paste or drop the original version', true)}
          {panel('Modified', modified, setModified, modRef, 'Modified text', 'Paste or drop the modified version', false)}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-3 px-3 py-2.5">
          <RadioBar
            label="Comparison mode"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'text', label: 'Text / code' },
              { value: 'json', label: 'JSON (semantic)' },
            ]}
          />
          <RadioBar
            label="Layout"
            value={layout}
            onChange={setLayout}
            options={[
              { value: 'split', label: 'Side by side' },
              { value: 'unified', label: 'Unified' },
            ]}
          />
          <Checkbox checked={ignoreWs} onChange={setIgnoreWs} label="Ignore whitespace" />
          <Checkbox checked={ignoreCase} onChange={setIgnoreCase} label="Ignore case" />
          {diff && !diff.identical && (
            <span className="ml-auto flex items-center gap-1.5">
              <span className="rounded-[3px] bg-[color-mix(in_oklab,var(--success)_18%,transparent)] px-1.5 py-0.5 text-2xs font-bold text-primary tabular-nums">
                +{diff.additions}
              </span>
              <span className="rounded-[3px] bg-[color-mix(in_oklab,var(--danger)_18%,transparent)] px-1.5 py-0.5 text-2xs font-bold text-primary tabular-nums">
                −{diff.deletions}
              </span>
            </span>
          )}
          {!original && !modified && (
            <button
              type="button"
              onClick={loadSample}
              className="ml-auto inline-flex h-7 shrink-0 items-center justify-center gap-1 rounded-md px-2 text-xs font-semibold whitespace-nowrap text-primary transition-[background,color,box-shadow] hover:bg-hover active:bg-active"
            >
              Load sample
            </button>
          )}
        </div>

        <div
          className="mx-3 mb-3 min-h-0 flex-1 overflow-auto rounded-[var(--r-lg)] border border-[var(--edge)] bg-inset"
          aria-label="Differences"
          role="region"
        >
          {!diff && !errorSide && (
            <p className="p-6 text-center text-sm text-muted">Differences appear here.</p>
          )}
          {errorSide && (
            <p className="p-6 text-center text-sm text-danger">
              The {errorSide} text is not valid JSON. Switch to Text mode or fix the JSON.
            </p>
          )}
          {diff && diff.identical && (
            <p className="p-6 text-center text-sm text-success">
              The two inputs are identical{mode === 'json' ? ' (semantically)' : ''}.
            </p>
          )}
          {diff && !diff.identical && layout === 'split' && (
            <table className="w-full table-fixed border-collapse">
              <colgroup>
                <col className="w-10" />
                <col />
                <col className="w-10" />
                <col />
              </colgroup>
              <tbody>
                {diff.rows.map((row, idx) => (
                  <tr key={idx}>
                    <td className={`${CELL_NO} ${row.type === 'del' || row.type === 'change' ? 'bg-danger/10' : ''}`}>
                      {row.leftNo ?? ''}
                    </td>
                    <td className={`${CELL_TEXT} border-r border-subtle ${row.type === 'del' || row.type === 'change' ? 'bg-danger/10' : ''}`}>
                      {row.type === 'del' || row.type === 'change' ? (
                        <span className="rounded-[2px] bg-danger/35">{row.left}</span>
                      ) : (
                        row.left
                      )}
                    </td>
                    <td className={`${CELL_NO} ${row.type === 'add' || row.type === 'change' ? 'bg-success/10' : ''}`}>
                      {row.rightNo ?? ''}
                    </td>
                    <td className={`${CELL_TEXT} ${row.type === 'add' || row.type === 'change' ? 'bg-success/10' : ''}`}>
                      {row.type === 'add' || row.type === 'change' ? (
                        <span className="rounded-[2px] bg-success/35">{row.right}</span>
                      ) : (
                        row.right
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {diff && !diff.identical && layout === 'unified' && (() => {
            type URow = { kind: 'same' | 'del' | 'add'; leftNo?: number; rightNo?: number; text: string };
            const out: URow[] = [];
            let dels: URow[] = [];
            let adds: URow[] = [];
            const flush = () => {
              out.push(...dels, ...adds);
              dels = [];
              adds = [];
            };
            for (const row of diff.rows) {
              if (row.type !== 'same') {
                if (row.type !== 'add') dels.push({ kind: 'del', leftNo: row.leftNo, text: row.left });
                if (row.type !== 'del') adds.push({ kind: 'add', rightNo: row.rightNo, text: row.right });
              } else {
                flush();
                out.push({ kind: 'same', leftNo: row.leftNo, rightNo: row.rightNo, text: row.left });
              }
            }
            flush();
            const NO_CLS = 'w-10 px-2 text-right align-top font-mono text-2xs leading-[20px] text-disabled select-none';
            const NO_BORDER_CLS = `${NO_CLS} border-r border-subtle`;
            const SIGN_CLS = 'w-5 text-center align-top font-mono text-xs leading-[20px] select-none';
            const TEXT_CLS = 'font-mono text-[12px] leading-[20px] whitespace-pre-wrap break-all';
            return (
              <table className="w-full table-fixed border-collapse">
                <colgroup>
                  <col className="w-10" />
                  <col className="w-10" />
                  <col className="w-5" />
                  <col />
                </colgroup>
                <tbody>
                  {out.map((row, idx) => (
                    <tr key={idx} className={row.kind === 'del' ? 'bg-danger/10' : row.kind === 'add' ? 'bg-success/10' : ''}>
                      <td className={NO_CLS}>{row.kind === 'add' ? '' : row.leftNo ?? ''}</td>
                      <td className={NO_BORDER_CLS}>{row.kind === 'del' ? '' : row.rightNo ?? ''}</td>
                      <td className={`${SIGN_CLS} ${row.kind === 'del' ? 'text-danger' : row.kind === 'add' ? 'text-success' : 'text-disabled'}`}>
                        {row.kind === 'del' ? '−' : row.kind === 'add' ? '+' : ''}
                      </td>
                      <td className={`${TEXT_CLS} px-2 align-top`}>
                        {row.kind === 'del' || row.kind === 'add' ? (
                          <span className={`rounded-[2px] ${row.kind === 'del' ? 'bg-danger/35' : 'bg-success/35'}`}>{row.text || ' '}</span>
                        ) : row.text || ' '}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          })()}
        </div>
      </div>
    </>
  );
}

export const textDiffLiveTools: Record<string, ComponentType> = {
  'text-diff': DiffTool,
  'markdown-diff': DiffTool,
  'diff-checker': DiffTool,
  'json-diff': () => <DiffTool preset={{ mode: 'json' }} />,
};
