import { useMemo, useRef, useState, type ComponentType } from 'react';
import { Copy, Eraser, Upload, X } from 'lucide-react';
import { Button, Checkbox, ToolPage, useToolStatus } from '../shared/kit';


const TEXTAREA_CLS =
  'min-h-0 w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]';

const ICON_BTN_CLS =
  'inline-flex shrink-0 items-center justify-center rounded-md transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-35 size-7 text-primary hover:bg-hover active:bg-active';

const RADIO_CLS =
  'flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35 h-7 text-xs';

function IconBtn({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: typeof Copy }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={ICON_BTN_CLS}>
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}


const WS_TEXT_DEFAULT =
  'Hello\u00a0world\u200b!\tTabbed   spaces  \nNormal line\n\u202eevil.txt\u202c reversed\n';

type BadCharInfo = { symbol: string; name: string };

const BAD_CHARS: Record<string, BadCharInfo> = {
  '\u00A0': { symbol: '⍽', name: 'No-break space' },
  '\u200B': { symbol: '⟦ZW⟧', name: 'Zero-width space' },
  '\u200C': { symbol: '⟦ZWNJ⟧', name: 'Zero-width non-joiner' },
  '\u200D': { symbol: '⟦ZWJ⟧', name: 'Zero-width joiner' },
  '\u2060': { symbol: '⟦WJ⟧', name: 'Word joiner' },
  '\uFEFF': { symbol: '⟦BOM⟧', name: 'Byte order mark' },
  '\u00AD': { symbol: '⟦SHY⟧', name: 'Soft hyphen' },
  '\u200E': { symbol: '⟦LRM⟧', name: 'Left-to-right mark' },
  '\u200F': { symbol: '⟦RLM⟧', name: 'Right-to-left mark' },
  '\u202A': { symbol: '⟦LRE⟧', name: 'Left-to-right embedding' },
  '\u202B': { symbol: '⟦RLE⟧', name: 'Right-to-left embedding' },
  '\u202D': { symbol: '⟦LRO⟧', name: 'Left-to-right override' },
  '\u202E': { symbol: '⟦RLO⟧', name: 'RTL override' },
  '\u202C': { symbol: '⟦PDF⟧', name: 'Pop directional formatting' },
  '\u2066': { symbol: '⟦LRI⟧', name: 'Left-to-right isolate' },
  '\u2067': { symbol: '⟦RLI⟧', name: 'Right-to-left isolate' },
  '\u2068': { symbol: '⟦FSI⟧', name: 'First strong isolate' },
  '\u2069': { symbol: '⟦PDI⟧', name: 'Pop directional isolate' },
};

const BIDI_CHARS = new Set(['\u200E', '\u200F', '\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066', '\u2067', '\u2068', '\u2069']);

function codeUnitLabel(ch: string): string {
  return 'U+' + (ch.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, '0');
}

function WhitespaceVisualizerTool() {
  const [text, setText] = useState(WS_TEXT_DEFAULT);
  const [show, setShow] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  const chars = useMemo(() => [...text], [text]);

  const stats = useMemo(() => {
    const badCounts = new Map<string, number>();
    let spaces = 0;
    let tabs = 0;
    let trailingLines = 0;
    let badTotal = 0;
    let hasBidi = false;
    const lines = text.split('\n');
    for (const line of lines) {
      if (/[ \t]$/.test(line)) trailingLines++;
    }
    for (const ch of chars) {
      if (ch === ' ') spaces++;
      else if (ch === '\t') tabs++;
      else if (BAD_CHARS[ch]) {
        badCounts.set(ch, (badCounts.get(ch) ?? 0) + 1);
        badTotal++;
        if (BIDI_CHARS.has(ch)) hasBidi = true;
      }
    }
    return { badCounts, spaces, tabs, trailingLines, badTotal, hasBidi };
  }, [chars, text]);

  useToolStatus(
    stats.badTotal
      ? { text: `${stats.badTotal} suspicious invisible character${stats.badTotal === 1 ? '' : 's'}`, tone: 'error' }
      : 'No suspicious characters',
  );

  const cleaned = useMemo(() => {
    let out = '';
    for (const ch of chars) {
      if (ch === '\u00A0') out += ' ';
      else if (BAD_CHARS[ch]) continue;
      else out += ch;
    }
    return out;
  }, [chars]);

  const removeInvisible = () => setText(cleaned);

  const renderRevealed = () => {
    const nodes: React.ReactNode[] = [];
    chars.forEach((ch, i) => {
      if (ch === '\n') {
        nodes.push(
          <span key={i}>
            <span className="ws-mark">¶</span>
            {'\n'}
          </span>,
        );
      } else if (ch === '\t') {
        nodes.push(
          <span key={i} title="Tab (U+0009)" className="ws-mark">
            {'→\t'}
          </span>,
        );
      } else if (ch === ' ') {
        if (show) {
          nodes.push(
            <span key={i} title="Space (U+0020)" className="ws-mark">
              ·
            </span>,
          );
        } else {
          nodes.push(' ');
        }
      } else if (BAD_CHARS[ch]) {
        const info = BAD_CHARS[ch];
        nodes.push(
          <span key={i} title={`${info.name} (${codeUnitLabel(ch)})`} className="ws-bad">
            {info.symbol}
          </span>,
        );
      } else {
        nodes.push(ch);
      }
    });
    return nodes;
  };

  const copyText = async () => {
    try {
      await navigator.clipboard.writeText(cleaned);
    } catch {
    }
  };

  return (
    <ToolPage wide>
      <div className="grid gap-3 lg:grid-cols-2">
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat min-h-[280px]">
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
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void f.text().then(setText);
                }}
              />
              <IconBtn label="Open file" icon={Upload} onClick={() => fileRef.current?.click()} />
              <IconBtn label="Clear" icon={X} onClick={() => setText('')} />
            </div>
          </header>
          <textarea
            aria-label="Text to inspect"
            spellCheck={false}
            wrap="soft"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={TEXTAREA_CLS}
          />
        </section>

        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat min-h-[280px]">
          <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
            <h2 className="label text-primary">Revealed</h2>
            <div className="ml-auto flex items-center gap-0.5">
              <Checkbox checked={show} onChange={setShow} label="Show spaces & tabs" />
            </div>
          </header>
          <pre className="min-h-0 flex-1 overflow-auto bg-inset p-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
            {renderRevealed()}
          </pre>
        </section>
      </div>

      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <div className="card p-4">
          <span className="label">Found</span>
          {stats.badTotal === 0 && stats.spaces === 0 && stats.tabs === 0 && stats.trailingLines === 0 && (
            <p className="mt-2 text-sm text-secondary">No special whitespace or invisible characters.</p>
          )}
          <ul className="mt-2 flex flex-wrap gap-2">
            {[...stats.badCounts.entries()].map(([ch, count]) => {
              const info = BAD_CHARS[ch];
              return (
                <li key={ch} className="chip chip-danger">
                  <span className="font-mono">{info.symbol}</span> {info.name}{' '}
                  <b className="tabular-nums">×{count}</b>
                </li>
              );
            })}
            {stats.spaces > 0 && (
              <li className="chip">
                <span className="font-mono">·</span> Space <b className="tabular-nums">×{stats.spaces}</b>
              </li>
            )}
            {stats.tabs > 0 && (
              <li className="chip">
                <span className="font-mono">→</span> Tab <b className="tabular-nums">×{stats.tabs}</b>
              </li>
            )}
            {stats.trailingLines > 0 && (
              <li className="chip">
                Trailing whitespace on {stats.trailingLines} line{stats.trailingLines === 1 ? '' : 's'}
              </li>
            )}
          </ul>
          {stats.hasBidi && (
            <p className="mt-3 text-xs font-medium text-danger">
              Bidirectional control characters can make text display differently from how it is stored (a “Trojan Source” risk in code).
            </p>
          )}
        </div>
        <div className="flex items-start gap-2 md:flex-col">
          <Button variant="primary" icon={Eraser} onClick={removeInvisible}>
            Remove invisible characters
          </Button>
          <Button icon={Copy} onClick={copyText}>
            Copy cleaned text
          </Button>
        </div>
      </div>
    </ToolPage>
  );
}


const FINDER_TEXT_DEFAULT =
  'Our product helps teams work faster. Our product is simple to use, and our product is private by design.\nTeams love that it is fast. It is fast because everything runs locally. Everything runs locally, so the the files never leave the device.';

const STOP_WORDS = new Set(
  'a an and are as at be but by for from has have he her his i in is it its of on or our she so that the their them they this to was we were will with you your'.split(
    ' ',
  ),
);

function tokensOf(s: string): string[] {
  return (
    s
      .toLowerCase()
      .match(/[\p{L}\p{N}'’]+/gu)
      ?.map((w) => w.replace(/^['’]+|['’]+$/g, ''))
      .filter(Boolean) ?? []
  );
}

function findDoubled(text: string): string[] {
  return [...text.matchAll(/\b([\p{L}]+)\s+\1\b/giu)].map((m) => m[1]);
}

function findRepeatedWords(text: string, minLength: number, ignoreCommon: boolean): Array<{ text: string; count: number }> {
  const counts = new Map<string, number>();
  for (const w of tokensOf(text)) {
    if (w.length < minLength) continue;
    if (ignoreCommon && STOP_WORDS.has(w)) continue;
    counts.set(w, (counts.get(w) ?? 0) + 1);
  }
  return [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([w, count]) => ({ text: w, count }))
    .sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
}

function findRepeatedPhrases(text: string, minWords: number): Array<{ text: string; count: number }> {
  const toks = tokensOf(text);
  const counts = new Map<string, number>();
  for (let n = minWords; n <= 8; n++) {
    for (let i = 0; i + n <= toks.length; i++) {
      const slice = toks.slice(i, i + n);
      if (slice.every((w) => STOP_WORDS.has(w))) continue;
      const phrase = slice.join(' ');
      counts.set(phrase, (counts.get(phrase) ?? 0) + 1);
    }
  }
  const candidates = [...counts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([phrase, count]) => ({ phrase, count }));
  candidates.sort((a, b) => b.phrase.split(' ').length - a.phrase.split(' ').length);
  const kept: Array<{ phrase: string; count: number }> = [];
  for (const cand of candidates) {
    if (kept.some((k) => k.count === cand.count && ` ${k.phrase} `.includes(` ${cand.phrase} `))) continue;
    kept.push(cand);
  }
  return kept
    .sort((a, b) => b.count - a.count || b.phrase.length - a.phrase.length)
    .map(({ phrase, count }) => ({ text: phrase, count }));
}

function FinderTool({ initialMode }: { initialMode: 'words' | 'phrases' }) {
  const [mode, setMode] = useState<'words' | 'phrases'>(initialMode);
  const [ignoreCommon, setIgnoreCommon] = useState(true);
  const [minLength, setMinLength] = useState(3);
  const [minWords, setMinWords] = useState(2);
  const [text, setText] = useState(FINDER_TEXT_DEFAULT);
  const fileRef = useRef<HTMLInputElement>(null);

  const rows = useMemo(
    () =>
      mode === 'words'
        ? findRepeatedWords(text, minLength, ignoreCommon)
        : findRepeatedPhrases(text, minWords),
    [text, mode, minLength, ignoreCommon, minWords],
  );
  const doubled = useMemo(() => findDoubled(text), [text]);

  const nounPlural = mode === 'words' ? 'words' : 'phrases';
  let status = `${rows.length} repeated ${nounPlural}`;
  if (doubled.length) {
    status += ` · ${doubled.length} doubled word${doubled.length === 1 ? '' : 's'} (“${doubled[0]} ${doubled[0]}”)`;
  }
  useToolStatus(status);

  const copyLabel = `Copy repeated ${nounPlural}`;
  const copyRows = async () => {
    try {
      await navigator.clipboard.writeText(rows.map((r) => `${r.count}\t${r.text}`).join('\n'));
    } catch {
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <div
          role="radiogroup"
          aria-label="Find"
          className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]"
        >
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'words'}
            onClick={() => setMode('words')}
            className={`${RADIO_CLS} ${mode === 'words' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'}`}
          >
            Words
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={mode === 'phrases'}
            onClick={() => setMode('phrases')}
            className={`${RADIO_CLS} ${mode === 'phrases' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'}`}
          >
            Phrases
          </button>
        </div>

        {mode === 'words' ? (
          <>
            <Checkbox
              checked={ignoreCommon}
              onChange={setIgnoreCommon}
              label="Ignore common words (the, and, of…)"
            />
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-primary">Min length</label>
              <div className="relative">
                <input
                  inputMode="decimal"
                  className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 h-9 w-full tabular-nums"
                  min={1}
                  max={20}
                  step={1}
                  type="number"
                  value={minLength}
                  onChange={(e) => setMinLength(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
                />
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-1">
            <label className="text-xs font-semibold text-primary">Min words</label>
            <div className="relative">
              <input
                inputMode="decimal"
                className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 h-9 w-full tabular-nums"
                min={2}
                max={8}
                step={1}
                type="number"
                value={minWords}
                onChange={(e) => setMinWords(Math.max(2, Math.min(8, Number(e.target.value) || 2)))}
              />
            </div>
          </div>
        )}
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat min-h-[220px]">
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
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void f.text().then(setText);
                }}
              />
              <IconBtn label="Open file" icon={Upload} onClick={() => fileRef.current?.click()} />
              <IconBtn label="Clear" icon={X} onClick={() => setText('')} />
            </div>
          </header>
          <textarea
            aria-label="Text"
            placeholder="Type, paste or drop a text file"
            spellCheck={false}
            wrap="soft"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={`${TEXTAREA_CLS} font-sans text-[14px]`}
          />
        </section>

        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat min-h-[220px]">
          <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
            <h2 className="label text-primary">
              {mode === 'words' ? 'Repeated words' : 'Repeated phrases'}
            </h2>
            <div className="ml-auto flex items-center gap-0.5">
              <IconBtn label={copyLabel} icon={Copy} onClick={copyRows} />
            </div>
          </header>
          <div className="min-h-0 flex-1 overflow-auto p-2">
            {doubled.length > 0 && (
              <p className="mb-2 rounded-md border border-[var(--edge)] bg-[var(--yellow)] p-2 text-sm font-bold text-[#111]">
                Doubled: {doubled.map((d) => `“${d} ${d}”`).join(', ')}
              </p>
            )}
            <div className="card overflow-hidden p-0 shadow-none">
              <div className="overflow-auto" style={{ maxHeight: '9999px' }}>
                <table className="w-full border-separate border-spacing-0 text-[13px]">
                  <caption className="sr-only">{mode === 'words' ? 'Words' : 'Phrases'}</caption>
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th
                        scope="col"
                        className="border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-[11px] font-bold tracking-wider uppercase text-right"
                      >
                        Count
                      </th>
                      <th
                        scope="col"
                        className="border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-[11px] font-bold tracking-wider uppercase"
                      >
                        {mode === 'words' ? 'Word' : 'Phrase'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr key={r.text} className="[&:not(:last-child)>td]:border-b [&>td]:border-[var(--line-soft)]">
                        <td className="px-3 py-1.5 align-top text-right font-mono tabular-nums">{r.count}</td>
                        <td className="px-3 py-1.5 align-top">{r.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

export const textFinderLiveTools: Record<string, ComponentType> = {
  'whitespace-visualizer': WhitespaceVisualizerTool,
  'duplicate-word-finder': () => <FinderTool initialMode="words" />,
  'repeated-phrase-finder': () => <FinderTool initialMode="phrases" />,
};
