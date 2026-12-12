import { useMemo, useRef, useState, type ComponentType } from 'react';
import {
  CopyButton,
  Input,
  Pane,
  PanelSection,
  PlainTextArea,
  Switch,
  ToolLayout,
  useDebounced,
  useToolStatus,
} from '../shared/kit';


const DEFAULT_PATTERN = '([\\w.]+)@([\\w.]+\\.\\w+)';
const DEFAULT_TEXT = 'Contact: ada@example.com, grace.hopper@navy.mil\nOrders: #1042 on 2026-03-14, #1043 on 2026-04-02\nVisit https://example.org/docs?id=7 for details.';
const MARK_COLORS = ['bg-[#B8A7FF]/70', 'bg-[#FFD84D]/80'];
const TEXT_CLS = 'font-mono text-[12.5px] leading-[22px] whitespace-pre-wrap break-words';

const REGEX_PATTERNS = [
  { name: 'Email address', pattern: '[\\w.+-]+@[\\w-]+\\.[\\w.-]+', flags: 'g', sample: 'Write to ada@example.com or grace.hopper+news@navy.mil' },
  { name: 'URL', pattern: 'https?:\\/\\/[^\\s/$.?#].[^\\s]*', flags: 'gi', sample: 'Docs at https://example.com/docs?page=2 and http://localhost:3000' },
  { name: 'Phone (international)', pattern: '\\+?\\d{1,3}[\\s.-]?\\(?\\d{2,4}\\)?[\\s.-]?\\d{3,4}[\\s.-]?\\d{3,4}', flags: 'g', sample: 'Call +1 (415) 555-0132 or +44 20 7946 0958' },
  { name: 'ISO date (YYYY-MM-DD)', pattern: '\\b(\\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\\d|3[01])\\b', flags: 'g', sample: 'Released 2024-03-09, patched 2024-12-31' },
  { name: 'Time (24h HH:MM)', pattern: '\\b([01]\\d|2[0-3]):([0-5]\\d)\\b', flags: 'g', sample: 'Standup at 09:30, deploy at 17:45' },
  { name: 'IPv4 address', pattern: '\\b(?:(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\.){3}(?:25[0-5]|2[0-4]\\d|1?\\d?\\d)\\b', flags: 'g', sample: 'Hosts 192.168.1.10 and 10.0.0.255, not 999.1.1.1' },
  { name: 'Hex color', pattern: '#(?:[0-9a-fA-F]{3}){1,2}\\b', flags: 'g', sample: 'Brand #4D6FFF, ink #111, error #FF6B5E' },
  { name: 'UUID', pattern: '\\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\\b', flags: 'gi', sample: 'id: 3f2b8c1e-7d4a-4f6b-9c2e-1a5b7d9e0f12' },
  { name: 'Slug', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', flags: 'gm', sample: 'my-first-post\nNot A Slug\nlocal-first-2025' },
  { name: 'Strong password', pattern: '^(?=.*[a-z])(?=.*[A-Z])(?=.*\\d)(?=.*[^\\w\\s]).{12,}$', flags: 'gm', sample: 'weakpass\nC0rrect-Horse-Battery!' },
  { name: 'Hashtag', pattern: '(?<![\\w#])#[\\p{L}\\p{N}_]+', flags: 'gu', sample: 'Shipping #localfirst and #WebAssembly today' },
  { name: 'Duplicate words', pattern: '\\b(\\w+)\\s+\\1\\b', flags: 'gi', sample: 'This is is a test of the the editor' },
  { name: 'Trailing whitespace', pattern: '[ \\t]+$', flags: 'gm', sample: 'line one   \nline two\t\nclean line' },
  { name: 'HTML tag', pattern: '<\\/?([a-z][a-z0-9]*)\\b[^>]*>', flags: 'gi', sample: '<p class="note">Hello <b>world</b></p>' },
  { name: 'Semantic version', pattern: '\\bv?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-([\\w.-]+))?\\b', flags: 'g', sample: 'Upgrade from v1.4.2 to 2.0.0-beta.3' },
  { name: 'Credit card (digits)', pattern: '\\b(?:\\d[ -]?){13,16}\\b', flags: 'g', sample: 'Card 4242 4242 4242 4242 expires 12/29' },
];

const REGEX_FLAGS = [
  { flag: 'g', name: 'Global', description: 'Find all matches' },
  { flag: 'i', name: 'Ignore case', description: 'Case-insensitive' },
  { flag: 'm', name: 'Multiline', description: '^ and $ match lines' },
  { flag: 's', name: 'Dot all', description: '. matches newline' },
  { flag: 'u', name: 'Unicode', description: 'Unicode mode' },
  { flag: 'y', name: 'Sticky', description: 'Match at lastIndex' },
];

const CHEATSHEET: Array<[string, string]> = [
  ['.', 'Any character except newline'], ['\\d', 'Digit 0–9'], ['\\w', 'Word character'],
  ['\\s', 'Whitespace'], ['^ $', 'Start / end'], ['* + ?', 'Quantifiers'],
  ['{m,n}', 'Range quantifier'], ['(…)', 'Capture group'], ['(?:…)', 'Non-capturing'],
  ['[abc]', 'Character class'], ['a|b', 'Alternation'], ['(?<=…)', 'Lookbehind'],
];

interface MatchRow { index: number; end: number; text: string; groups: Array<string | undefined>; replaced?: string }

function runRegex(pattern: string, flags: string, input: string, replacement?: string) {
  const t0 = performance.now();
  try {
    const re = new RegExp(pattern, flags);
    const matches: MatchRow[] = [];
    let m: RegExpExecArray | null;
    let guard = 0;
    while ((m = re.exec(input)) !== null && guard++ < 5000) {
      matches.push({ index: m.index, end: m.index + m[0].length, text: m[0], groups: m.slice(1) });
      if (!flags.includes('g') && !flags.includes('y')) break;
      if (m[0].length === 0) re.lastIndex++;
    }
    return { matches, replaced: replacement !== undefined ? input.replace(new RegExp(pattern, flags), replacement) : undefined, elapsedMs: Math.max(0.2, performance.now() - t0), error: null as string | null, truncated: false };
  } catch (e) {
    return { matches: [], replaced: undefined, elapsedMs: 0, error: e instanceof Error ? e.message.replace(/^Invalid regular expression: /, '') : 'Invalid pattern', truncated: false };
  }
}

function Highlighted({ text, matches }: { text: string; matches: MatchRow[] }) {
  const nodes: React.ReactNode[] = [];
  let pos = 0;
  matches.forEach((m, i) => {
    if (m.index > pos) nodes.push(text.slice(pos, m.index));
    if (m.end > m.index) {
      nodes.push(<mark key={i} className={`rounded-[2px] text-transparent ${MARK_COLORS[i % 2]}`}>{text.slice(m.index, m.end)}</mark>);
    }
    pos = Math.max(pos, m.end);
  });
  nodes.push(text.slice(pos));
  return <>{nodes}</>;
}

function captureGroupNames(pattern: string): string[] {
  const names: string[] = [];
  const re = /\(\?<([A-Za-z_$][\w$]*)>/g;
  let m;
  while ((m = re.exec(pattern))) names.push(m[1]);
  return names;
}

function RegexStudio({ libraryOpenDefault = false }: { libraryOpenDefault?: boolean }) {
  const [pattern, setPattern] = useState(DEFAULT_PATTERN);
  const [flags, setFlags] = useState('g');
  const [text, setText] = useState(DEFAULT_TEXT);
  const [showReplace, setShowReplace] = useState(false);
  const [replacement, setReplacement] = useState('<$1 at $2>');
  const backdropRef = useRef<HTMLDivElement>(null);

  const debPattern = useDebounced(pattern, 120);
  const debText = useDebounced(text, 120);
  const debReplace = useDebounced(replacement, 120);
  const res = useMemo(
    () => (debPattern ? runRegex(debPattern, flags + (flags.includes('d') ? '' : 'd'), debText, showReplace ? debReplace : undefined) : null),
    [debPattern, flags, debText, showReplace, debReplace],
  );
  const matches = res?.matches ?? [];
  const error = res?.error ?? null;
  const groupNames = useMemo(() => captureGroupNames(debPattern), [debPattern]);

  useToolStatus(
    error ? { text: error.split('.')[0], tone: 'error' }
      : res ? `${matches.length}${res.truncated ? '+' : ''} match${matches.length === 1 ? '' : 'es'} · ${res.elapsedMs.toFixed(1)} ms`
        : 'Enter a pattern',
  );

  const panel = (
    <>
      <PanelSection title={`Matches (${matches.length}${res?.truncated ? '+' : ''})`}>
        {matches.length === 0 && <p className="text-xs text-muted">{error ? 'Fix the pattern to see matches.' : 'No matches.'}</p>}
        <ol className="flex flex-col gap-1.5">
          {matches.slice(0, 200).map((m, i) => (
            <li key={i} className="rounded-md border border-subtle bg-elevated p-2 font-mono text-2xs">
              <div className="mb-1 flex items-center justify-between text-muted">
                <span>Match {i + 1}</span>
                <span>{m.index}–{m.end}</span>
              </div>
              <div className="break-all text-primary">{m.text || <span className="text-muted">(empty)</span>}</div>
              {m.groups.length > 0 && (
                <dl className="mt-1.5 flex flex-col gap-0.5 border-t border-subtle pt-1.5">
                  {m.groups.map((g, gi) => (
                    <div key={gi} className="flex gap-2">
                      <dt className="shrink-0 text-muted">{groupNames[gi] ? `<${groupNames[gi]}>` : `$${gi + 1}`}</dt>
                      <dd className="break-all text-[var(--syn-string)]">{g ?? <span className="text-disabled">undefined</span>}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </li>
          ))}
        </ol>
        {matches.length > 200 && <p className="text-xs text-muted">Showing the first 200 matches.</p>}
      </PanelSection>
      <PanelSection title="Pattern library" collapsible defaultOpen={libraryOpenDefault}>
        <ul className="flex flex-col gap-1">
          {REGEX_PATTERNS.map((p) => (
            <li key={p.name}>
              <button
                type="button"
                className="w-full rounded-md px-2 py-1.5 text-left hover:bg-[var(--hover)]"
                onClick={() => { setPattern(p.pattern); setFlags(p.flags); setText(p.sample); setShowReplace(false); }}
              >
                <span className="block text-xs font-bold">{p.name}</span>
                <code className="block truncate font-mono text-2xs text-secondary">/{p.pattern}/{p.flags}</code>
              </button>
            </li>
          ))}
        </ul>
      </PanelSection>
      <PanelSection title="Cheatsheet" collapsible defaultOpen={false}>
        <dl className="flex flex-col gap-1">
          {CHEATSHEET.map(([k, v]) => (
            <div key={k} className="flex gap-3 text-2xs">
              <dt className="w-24 shrink-0 font-mono text-primary">{k}</dt>
              <dd className="text-muted">{v}</dd>
            </div>
          ))}
        </dl>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Matches" panelWidth={300}>
      <div className="flex h-full min-h-0 flex-col gap-3 p-3">
        <div className="flex flex-col gap-1.5">
          <div className={`flex items-center rounded-md border bg-inset font-mono text-sm ${error ? 'border-danger/50' : 'border-default focus-within:border-accent'}`}>
            <span className="pl-3 text-muted select-none">/</span>
            <input
              aria-label="Regular expression"
              value={pattern}
              onChange={(e) => setPattern(e.target.value)}
              spellCheck={false}
              className="h-9 min-w-0 flex-1 bg-transparent px-1 text-primary focus:outline-none"
              placeholder="pattern"
            />
            <span className="text-muted select-none">/</span>
            <div className="flex items-center gap-0.5 px-2" role="group" aria-label="Flags">
              {REGEX_FLAGS.map((f) => (
                <button
                  key={f.flag}
                  type="button"
                  title={`${f.name}: ${f.description}`}
                  aria-pressed={flags.includes(f.flag)}
                  aria-label={`${f.name} flag`}
                  onClick={() => setFlags((prev) => (prev.includes(f.flag) ? prev.replace(f.flag, '') : prev + f.flag))}
                  className={`h-6 w-5 rounded-sm text-xs ${flags.includes(f.flag) ? 'bg-accent-muted text-accent' : 'text-muted hover:bg-hover hover:text-secondary'}`}
                >
                  {f.flag}
                </button>
              ))}
            </div>
            <CopyButton text={`/${pattern}/${flags}`} iconOnly label="Copy regex literal" size="xs" />
          </div>
          {error && <p role="alert" className="text-xs text-danger">{error}</p>}
          <div className="flex items-center gap-3">
            <Switch label="Replace" checked={showReplace} onChange={setShowReplace} />
            {showReplace && (
              <Input aria-label="Replacement" value={replacement} onChange={(e) => setReplacement(e.target.value)} className="flex-1 font-mono" placeholder="Replacement, e.g. $1 or $<name>" />
            )}
          </div>
        </div>
        <div className={`grid min-h-0 flex-1 gap-3 ${showReplace ? 'md:grid-cols-2 max-md:grid-rows-2' : ''}`}>
          <Pane title="Test string" meta={`${text.length.toLocaleString()} chars`} onOpenFile={(t) => setText(t)} onClear={() => setText('')}>
            <div className="relative min-h-0 flex-1 overflow-hidden bg-inset">
              <div ref={backdropRef} aria-hidden="true" className={`${TEXT_CLS} pointer-events-none absolute inset-0 overflow-hidden px-3 py-2.5 text-transparent`}>
                <Highlighted text={text} matches={matches} />
                {'\n'}
              </div>
              <textarea
                aria-label="Test string"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onScroll={(e) => { if (backdropRef.current) backdropRef.current.scrollTop = e.currentTarget.scrollTop; }}
                spellCheck={false}
                className={`${TEXT_CLS} absolute inset-0 size-full resize-none bg-transparent px-3 py-2.5 text-primary focus:outline-none`}
              />
            </div>
          </Pane>
          {showReplace && (
            <Pane title="Result" actions={<CopyButton text={res?.replaced ?? ''} iconOnly size="xs" label="Copy result" />}>
              <PlainTextArea label="Replacement result" value={res?.replaced ?? ''} readOnly />
            </Pane>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}

export const developerRegexLiveTools: Record<string, ComponentType> = {
  'regex-tester': () => <RegexStudio libraryOpenDefault={false} />,
  'regex-library': () => <RegexStudio libraryOpenDefault={true} />,
};
