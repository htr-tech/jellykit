import { useMemo, useRef, useState, type ComponentType } from 'react';
import { X } from 'lucide-react';
import { ToolLayout, useToolStatus } from '../shared/kit';
import { usePendingFile } from '../shared/ui';
import { analyzeText, formatMinutes, formatNumber } from './text-stats';



function StatCell({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <span className="label">{label}</span>
      <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{value}</span>
      {sub && <span className="text-2xs text-muted">{sub}</span>}
    </div>
  );
}

function CounterTool() {
  const [text, setText] = useState('');
  const [wpm, setWpm] = useState(238);
  const fileRef = useRef<HTMLInputElement>(null);

  const stats = useMemo(() => analyzeText(text, { wpm: Math.max(50, wpm) }), [text, wpm]);
  useToolStatus(`${formatNumber(stats.words)} words · ${formatNumber(stats.characters)} characters`);

  const maxCount = stats.topWords[0]?.[1] ?? 1;

  const openFile = (file: File | undefined) => {
    if (!file) return;
    void file.text().then((value) => setText(value));
  };
  usePendingFile((f) => openFile(f));

  return (
    <ToolLayout panel={<>        <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="label">Counts</h3>
          </div>
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              <StatCell label="Words" value={formatNumber(stats.words)} />
              <StatCell label="Characters" value={formatNumber(stats.characters)} sub={`${formatNumber(stats.charactersNoSpaces)} without spaces`} />
              <StatCell label="Sentences" value={formatNumber(stats.sentences)} />
              <StatCell label="Paragraphs" value={formatNumber(stats.paragraphs)} />
              <StatCell label="Lines" value={formatNumber(stats.lines)} />
              <StatCell label="Unique words" value={formatNumber(stats.uniqueWords)} />
              <StatCell label="Bytes (UTF-8)" value={formatNumber(stats.bytes)} />
            </div>
          </div>
        </section>

        <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="label">Readability</h3>
          </div>
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-x-3 gap-y-4">
              <StatCell label="Reading time" value={formatMinutes(stats.readingTimeMin)} />
              <StatCell label="Speaking time" value={formatMinutes(stats.speakingTimeMin)} />
              <StatCell label="Avg sentence" value={`${stats.avgSentenceWords.toFixed(1)} words`} />
              <StatCell label="Avg word" value={`${stats.avgWordLength.toFixed(1)} chars`} />
            </div>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="label">Longest word</span>
              <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">
                <span className="font-mono text-sm break-all">{stats.longestWord || '-'}</span>
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="counter-wpm" className="text-xs font-semibold text-primary">
                Reading speed (words per minute)
              </label>
              <div className="relative">
                <input
                  id="counter-wpm"
                  inputMode="decimal"
                  className="field h-9 w-full rounded-md px-2.5 text-[13px] text-primary tabular-nums placeholder:text-[var(--ink-4)] disabled:opacity-50"
                  min={50}
                  max={1000}
                  step={1}
                  type="number"
                  value={wpm}
                  onChange={(e) => setWpm(Math.max(50, Number(e.target.value) || 0))}
                />
              </div>
            </div>
          </div>
        </section>

        <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="label">Most frequent words</h3>
          </div>
          <div className="flex flex-col gap-2.5">
            {stats.topWords.length === 0 && (
              <p className="text-xs text-muted">Common words like “the” and “and” are excluded.</p>
            )}
            {stats.topWords.length > 0 && (
              <ul className="flex flex-col gap-1.5">
                {stats.topWords.map(([word, count]) => (
                  <li key={word} className="flex items-center gap-2 text-xs">
                    <span className="w-24 truncate text-primary">{word}</span>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-hover">
                      <span className="block h-full rounded-full bg-accent/70" style={{ width: `${(count / maxCount) * 100}%` }} />
                    </span>
                    <span className="w-6 text-right text-muted tabular-nums">{count}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section></>} panelTitle="Statistics" mobilePanelLabel="Statistics">
      <div className="flex h-full p-3">
          <section className="card-flat flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
              <h2 className="label text-primary">Text</h2>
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
                  onClick={() => setText('')}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] hover:bg-hover active:bg-active"
                >
                  <X className="size-4" aria-hidden="true" />
                </button>
              </div>
            </header>
            <textarea
              aria-label="Text to analyze"
              placeholder="Paste or type text to analyze. Statistics update as you type."
              spellCheck={false}
              wrap="soft"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="min-h-0 w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-sans text-[14px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
            />
          </section>
      </div>
    </ToolLayout>
  );

}

export const textCounterLiveTools: Record<string, ComponentType> = {
  'word-counter': CounterTool,
  'character-counter': CounterTool,
  'text-analyzer': CounterTool,
  'reading-time': CounterTool,
  'sentence-counter': CounterTool,
  'paragraph-counter': CounterTool,
  'line-counter': CounterTool,
};
