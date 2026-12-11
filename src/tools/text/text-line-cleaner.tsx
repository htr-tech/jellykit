import { useMemo, useRef, useState, type ComponentType } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import { ToolActions, ToolLayout, copyText, downloadText, toast, useDebounced, useToolStatus } from '../shared/kit';
import { usePendingFile } from '../shared/ui';
import { cleanText, countLines, EXTRACT_KINDS } from './text-extractors';


type OptionDef = { label: string; group: string };

const CLEAN_OPTIONS: OptionDef[] = [
  { group: 'Whitespace', label: 'Trim whitespace on each line' },
  { group: 'Whitespace', label: 'Remove extra spaces' },
  { group: 'Lines', label: 'Remove empty lines' },
  { group: 'Lines', label: 'Remove duplicate lines' },
  { group: 'Lines', label: 'Remove duplicates (ignore case)' },
  { group: 'Lines', label: 'Remove leading line numbers' },
  { group: 'Order', label: 'Sort A → Z' },
  { group: 'Order', label: 'Sort Z → A' },
  { group: 'Order', label: 'Sort naturally (2 before 10)' },
  { group: 'Order', label: 'Sort by length' },
  { group: 'Order', label: 'Reverse line order' },
  { group: 'Order', label: 'Shuffle lines' },
  { group: 'Content', label: 'Remove URLs' },
  { group: 'Content', label: 'Remove email addresses' },
  { group: 'Content', label: 'Strip HTML tags' },
  { group: 'Content', label: 'Smart quotes → straight quotes' },
];

const GROUPS = ['Whitespace', 'Lines', 'Order', 'Content'];

const EXTRACT_TYPES = EXTRACT_KINDS.map((k) => k.label);

function extractItems(input: string, type: number, unique: boolean): string {
  const spec = EXTRACT_KINDS[type] ?? EXTRACT_KINDS[0];
  const extract = (text: string, idx: number) =>
    [...text.matchAll(new RegExp(EXTRACT_KINDS[idx].pattern.source, EXTRACT_KINDS[idx].pattern.flags))]
      .map((m) => m[0].trim());
  let matches = extract(input, type);
  if (spec.excludeEmails) {
    const handles = new Set(extract(input, 1).map((e) => '@' + e.split('@')[1]));
    matches = matches.filter((m) => !handles.has(m));
  }
  const list = unique ? [...new Set(matches)] : matches;
  return list.join('\n');
}

function LineCleanerTool({ defaults }: { defaults: number[] }) {
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<boolean[]>(() => CLEAN_OPTIONS.map((_, i) => defaults.includes(i)));
  const [mode, setMode] = useState<'clean' | 'extract'>('clean');
  const [extractType, setExtractType] = useState(0);
  const [uniqueOnly, setUniqueOnly] = useState(true);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const debounced = useDebounced(input, 50);
  const inLines = countLines(input);
  const result = useMemo(
    () => (mode === 'clean' ? cleanText(debounced, options) : extractItems(debounced, extractType, uniqueOnly)),
    [debounced, options, mode, extractType, uniqueOnly],
  );
  const outLines = countLines(result);
  useToolStatus(`${inLines} → ${outLines} lines`);

  const toggle = (index: number) =>
    setOptions((prev) => prev.map((v, i) => (i === index ? !v : v)));

  const applyResult = () => setInput(result);

  const onCopy = async () => {
    if (!result) return;
    const ok = await copyText(result);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
      toast('Copied to clipboard');
    }
  };

  const onExport = () => {
    if (!result) return;
    downloadText(result, 'cleaned-text.txt');
  };

  const openFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((text) => setInput(text));
  };
  usePendingFile((f) => openFile(f));

  return (
    <>
      <ToolActions>
        <button
          type="button"
          onClick={applyResult}
          className="tactile inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-primary"
        >
          <Check className="size-4" aria-hidden="true" />
          Apply
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="tactile inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-primary"
        >
          <Copy className="size-4" aria-hidden="true" />
          {copied ? 'Copied' : 'Copy'}
        </button>
        <button
          type="button"
          onClick={onExport}
          className="tactile inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-semibold text-primary"
        >
          <Download className="size-4" aria-hidden="true" />
          Export
        </button>
      </ToolActions>

      <ToolLayout panel={<>
          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="flex flex-col gap-2.5">
              <div role="radiogroup" aria-label="Mode" className="inline-flex w-full rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]">
                {(['clean', 'extract'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    role="radio"
                    aria-checked={mode === m}
                    onClick={() => setMode(m)}
                    className={`h-7 flex-1 rounded-[3px] px-2.5 text-xs font-semibold whitespace-nowrap transition-[color,background] ${
                      mode === m ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'
                    }`}
                  >
                    {m === 'clean' ? 'Clean' : 'Extract'}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {mode === 'clean' ? (
            GROUPS.map((group) => (
              <section key={group} className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="label">{group}</h3>
                </div>
                <div className="flex flex-col gap-2.5">
                  {CLEAN_OPTIONS.map((opt, i) =>
                    opt.group === group ? (
                      <label key={opt.label} className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-primary select-none">
                        <input
                          className="size-4 cursor-pointer accent-[var(--ink)]"
                          type="checkbox"
                          checked={options[i]}
                          onChange={() => toggle(i)}
                        />
                        {opt.label}
                      </label>
                    ) : null,
                  )}
                </div>
              </section>
            ))
          ) : (
            <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="label">Extract</h3>
              </div>
              <div className="flex flex-col gap-2.5">
                {EXTRACT_TYPES.map((label, i) => (
                  <label key={label} className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-primary select-none">
                    <input
                      className="size-4 cursor-pointer accent-[var(--ink)]"
                      type="radio"
                      name="extract-type"
                      checked={extractType === i}
                      onChange={() => setExtractType(i)}
                    />
                    {label}
                  </label>
                ))}
                <label className="mt-1 inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-primary select-none">
                  <input
                    className="size-4 cursor-pointer accent-[var(--ink)]"
                    type="checkbox"
                    checked={uniqueOnly}
                    onChange={(e) => setUniqueOnly(e.target.checked)}
                  />
                  Unique only
                </label>
              </div>
            </section>
          )}
</>} panelTitle="Operations" mobilePanelLabel="Operations">
        <div className="grid h-full min-h-0 gap-3 p-3 max-md:grid-rows-2 md:grid-cols-2">

            <section className="card-flat flex min-h-0 min-w-0 flex-col overflow-hidden">
              <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
                <h2 className="label text-primary">Input</h2>
                <span className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">{inLines} lines</span>
                <div className="ml-auto flex items-center gap-0.5">
                  <input
                    ref={fileRef}
                    className="hidden"
                    tabIndex={-1}
                    aria-hidden="true"
                    type="file"
                    accept=".txt,.md,.log,.csv,text/*"
                    onChange={(e) => openFile(e.target.files?.[0])}
                  />
                  <button
                    type="button"
                    aria-label="Open file"
                    onClick={() => fileRef.current?.click()}
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] hover:bg-hover active:bg-active"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true"><path d="M6 2h9l5 5v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Z" /><path d="M14 2v6h6" /></svg>
                  </button>
                  <button
                    type="button"
                    aria-label="Clear"
                    onClick={() => setInput('')}
                    className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] hover:bg-hover active:bg-active"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </header>
              <textarea
                aria-label="Input text"
                placeholder="Paste text, a list, or a log file"
                spellCheck={false}
                wrap="off"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                className="min-h-0 w-full flex-1 resize-none whitespace-pre rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
              />
            </section>

            <section className="card-flat flex min-h-0 min-w-0 flex-col overflow-hidden">
              <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
                <h2 className="label text-primary">Result</h2>
                <span className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">{outLines} lines</span>
                <div className="ml-auto flex items-center gap-0.5"></div>
              </header>
              <textarea
                aria-label="Result"
                readOnly
                spellCheck={false}
                wrap="off"
                value={result}
                className="min-h-0 w-full flex-1 resize-none whitespace-pre rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
              />
            </section>
          </div>
      </ToolLayout>
    </>
  );
}

function makeLineCleaner(defaults: number[]): ComponentType {
  return function BoundLineCleaner() {
    return <LineCleanerTool defaults={defaults} />;
  };
}

export const textLineCleanerLiveTools: Record<string, ComponentType> = {
  'remove-duplicate-lines': makeLineCleaner([3]),
  'sort-lines': makeLineCleaner([8]),
  'reverse-lines': makeLineCleaner([10]),
  'shuffle-lines': makeLineCleaner([11]),
  'remove-empty-lines': makeLineCleaner([2]),
  'trim-whitespace': makeLineCleaner([0]),
  'remove-extra-spaces': makeLineCleaner([1]),
  'strip-html-tags': makeLineCleaner([14]),
  'smart-quotes': makeLineCleaner([15]),
  'text-cleaner': makeLineCleaner([0, 2, 3]),
};
