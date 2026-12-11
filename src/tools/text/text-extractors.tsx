import { useMemo, useState, type ComponentType } from 'react';
import { ArrowUp, Download } from 'lucide-react';
import {
  Button,
  Checkbox,
  CopyButton,
  Pane,
  PanelSection,
  PlainTextArea,
  SegmentedControl,
  Switch,
  ToolActions,
  ToolLayout,
  downloadText,
  useDebounced,
  useToolStatus,
} from '../shared/kit';


type ExtractKind = { label: string; status: string; pattern: RegExp; excludeEmails?: boolean };

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`)\]]+[^\s<>"'`)\].,;:!?]/gi;
const EMAIL_RE = /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

export const EXTRACT_KINDS: ExtractKind[] = [
  { label: 'URLs', status: 'urls', pattern: URL_RE },
  { label: 'Emails', status: 'emails', pattern: EMAIL_RE },
  { label: 'Hashtags', status: 'hashtags', pattern: /(?<![\w#])#[\p{L}\p{N}_]+/gu },
  {
    label: 'Mentions',
    status: 'mentions',
    pattern: /(?<![\w@])@[A-Za-z0-9_](?:[A-Za-z0-9_.]*[A-Za-z0-9_])?(?![\w@.]*\.[A-Za-z]{2,})/g,
    excludeEmails: true,
  },
  { label: 'Numbers', status: 'numbers', pattern: /-?\b\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?\b|-?\b\d+(?:\.\d+)?\b/g },
  { label: 'Phone numbers', status: 'phone numbers', pattern: /\+?\d[\d\s().-]{7,}\d/g },
];

export function countLines(value: string): number {
  return value === '' ? 0 : value.split(/\r?\n/).length;
}

const collatorNatural = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
const collatorBase = new Intl.Collator(undefined, { sensitivity: 'base' });
const splitLines = (v: string) => v.split(/\r?\n/);
const dedupe = (lines: string[], key: (l: string) => string) => {
  const seen = new Set<string>();
  return lines.filter((l) => {
    const k = key(l);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
};

export function cleanText(input: string, options: boolean[]): string {
  if (input === '') return '';
  const cleanOps: Array<(text: string) => string> = [
    (t) => splitLines(t).map((l) => l.trim()).join('\n'),
    (t) => t.replace(/[^\S\r\n]+/g, ' ').replace(/ +$/gm, '').replace(/^ +/gm, (m) => (m.length > 1 ? '' : m)),
    (t) => splitLines(t).filter((l) => l.trim() !== '').join('\n'),
    (t) => dedupe(splitLines(t), (l) => l).join('\n'),
    (t) => dedupe(splitLines(t), (l) => l.toLowerCase().trim()).join('\n'),
    (t) => splitLines(t).map((l) => l.replace(/^\s*\d+[.):\]]?\s+/, '')).join('\n'),
    (t) => [...splitLines(t)].sort(collatorBase.compare).join('\n'),
    (t) => [...splitLines(t)].sort((a, b) => collatorBase.compare(b, a)).join('\n'),
    (t) => [...splitLines(t)].sort(collatorNatural.compare).join('\n'),
    (t) => [...splitLines(t)].sort((a, b) => a.length - b.length || collatorBase.compare(a, b)).join('\n'),
    (t) => [...splitLines(t)].reverse().join('\n'),
    (t) => {
      const arr = [...splitLines(t)];
      const r = new Uint32Array(arr.length);
      crypto.getRandomValues(r);
      for (let i = arr.length - 1; i > 0; i--) {
        const j = r[i] % (i + 1);
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr.join('\n');
    },
    (t) => t.replace(URL_RE, ''),
    (t) => t.replace(EMAIL_RE, ''),
    (t) => t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
    (t) => t.replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"')
      .replace(/\u2026/g, '...').replace(/[\u2013\u2014]/g, '-'),
  ];
  return options.reduce((text, on, i) => (on ? cleanOps[i](text) : text), input);
}

const CLEAN_DEFS = [
  { id: 'trimLines', label: 'Trim whitespace on each line', group: 'Whitespace' },
  { id: 'collapseSpaces', label: 'Remove extra spaces', group: 'Whitespace' },
  { id: 'removeEmptyLines', label: 'Remove empty lines', group: 'Lines' },
  { id: 'dedupeLines', label: 'Remove duplicate lines', group: 'Lines' },
  { id: 'dedupeLinesInsensitive', label: 'Remove duplicates (ignore case)', group: 'Lines' },
  { id: 'removeLineNumbers', label: 'Remove leading line numbers', group: 'Lines' },
  { id: 'sortAsc', label: 'Sort A → Z', group: 'Order' },
  { id: 'sortDesc', label: 'Sort Z → A', group: 'Order' },
  { id: 'sortNatural', label: 'Sort naturally (2 before 10)', group: 'Order' },
  { id: 'sortLength', label: 'Sort by length', group: 'Order' },
  { id: 'reverseLines', label: 'Reverse line order', group: 'Order' },
  { id: 'shuffleLines', label: 'Shuffle lines', group: 'Order' },
  { id: 'removeUrls', label: 'Remove URLs', group: 'Content' },
  { id: 'removeEmails', label: 'Remove email addresses', group: 'Content' },
  { id: 'stripHtml', label: 'Strip HTML tags', group: 'Content' },
  { id: 'smartQuotesToStraight', label: 'Smart quotes → straight quotes', group: 'Content' },
] as const;

const CLEAN_GROUPS = ['Whitespace', 'Lines', 'Order', 'Content'];
const SORT_IDS = ['sortAsc', 'sortDesc', 'sortNatural', 'sortLength', 'shuffleLines'];

const lineOp = (fn: (lines: string[]) => string[]) => (text: string) => fn(text.split(/\r?\n/)).join('\n');

const CLEAN_OPS: Record<string, (text: string) => string> = {
  trimLines: lineOp((lines) => lines.map((l) => l.trim())),
  collapseSpaces: (t) => t.replace(/[^\S\r\n]+/g, ' ').replace(/ +$/gm, '').replace(/^ +/gm, (m) => (m.length > 1 ? '' : m)),
  removeEmptyLines: lineOp((lines) => lines.filter((l) => l.trim() !== '')),
  dedupeLines: lineOp((lines) => dedupe(lines, (l) => l)),
  dedupeLinesInsensitive: lineOp((lines) => dedupe(lines, (l) => l.toLowerCase().trim())),
  removeLineNumbers: lineOp((lines) => lines.map((l) => l.replace(/^\s*\d+[.):\]]?\s+/, ''))),
  sortAsc: lineOp((lines) => [...lines].sort(collatorBase.compare)),
  sortDesc: lineOp((lines) => [...lines].sort((a, b) => collatorBase.compare(b, a))),
  sortNatural: lineOp((lines) => [...lines].sort(collatorNatural.compare)),
  sortLength: lineOp((lines) => [...lines].sort((a, b) => a.length - b.length || collatorBase.compare(a, b))),
  reverseLines: lineOp((lines) => [...lines].reverse()),
  shuffleLines: lineOp((lines) => {
    const arr = [...lines];
    const r = new Uint32Array(arr.length);
    crypto.getRandomValues(r);
    for (let i = arr.length - 1; i > 0; i--) {
      const j = r[i] % (i + 1);
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }),
  removeUrls: (t) => t.replace(URL_RE, ''),
  removeEmails: (t) => t.replace(EMAIL_RE, ''),
  stripHtml: (t) => t.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'"),
  smartQuotesToStraight: (t) => t.replace(/[\u2018\u2019\u201A\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/\u2026/g, '...').replace(/[\u2013\u2014]/g, '-'),
};

function cleanWithOps(text: string, ops: Set<string>): string {
  let out = text;
  for (const def of CLEAN_DEFS) if (ops.has(def.id)) out = CLEAN_OPS[def.id](out);
  return out;
}

const LIVE_EXTRACT: Array<{ id: string; label: string; re: RegExp }> = [
  { id: 'urls', label: 'URLs', re: URL_RE },
  { id: 'emails', label: 'Emails', re: EMAIL_RE },
  { id: 'hashtags', label: 'Hashtags', re: /(?<![\w#])#[\p{L}\p{N}_]+/gu },
  { id: 'mentions', label: 'Mentions', re: /(?<![\w@])@[A-Za-z0-9_](?:[A-Za-z0-9_.]*[A-Za-z0-9_])?(?![\w@.]*\.[A-Za-z]{2,})/g },
  { id: 'numbers', label: 'Numbers', re: /-?\b\d{1,3}(?:[,\s]\d{3})*(?:\.\d+)?\b|-?\b\d+(?:\.\d+)?\b/g },
  { id: 'phones', label: 'Phone numbers', re: /\+?\d[\d\s().-]{7,}\d/g },
];

function extractMatches(text: string, kindId: string, unique = true): string[] {
  const kind = LIVE_EXTRACT.find((k) => k.id === kindId)!;
  const re = new RegExp(kind.re.source, kind.re.flags);
  const matches = [...text.matchAll(re)].map((m) => m[0].trim());
  const list = unique ? [...new Set(matches)] : matches;
  if (kindId === 'mentions') {
    const handles = new Set(extractMatches(text, 'emails', false).map((e) => '@' + e.split('@')[1]));
    return list.filter((m) => !handles.has(m));
  }
  return list;
}

function extractItems(text: string, kindId: string, unique = true): string {
  return extractMatches(text, kindId, unique).join('\n');
}

type ExtractorPreset = { mode?: 'clean' | 'extract'; kind?: string; ops?: string };

function ExtractorTool({ preset }: { preset: ExtractorPreset }) {
  const [input, setInput] = useState('');
  const [mode, setMode] = useState<'clean' | 'extract'>(preset.mode ?? 'clean');
  const [ops, setOps] = useState<Set<string>>(
    () => new Set(preset.ops ? preset.ops.split(',') : ['trimLines', 'removeEmptyLines', 'dedupeLines']),
  );
  const [kind, setKind] = useState(preset.kind ?? 'urls');
  const [uniqueOnly, setUniqueOnly] = useState(true);

  const debounced = useDebounced(input, input.length > 100000 ? 250 : 50);
  const result = useMemo(
    () => (mode === 'clean' ? cleanWithOps(debounced, ops) : extractItems(debounced, kind, uniqueOnly)),
    [debounced, ops, mode, kind, uniqueOnly],
  );
  const inLines = debounced ? debounced.split('\n').length : 0;
  const outLines = result ? result.split('\n').length : 0;
  const kindLabel = LIVE_EXTRACT.find((k) => k.id === kind)!.label.toLowerCase();
  useToolStatus(
    mode === 'clean'
      ? `${inLines.toLocaleString()} → ${outLines.toLocaleString()} lines`
      : `${outLines.toLocaleString()} ${kindLabel} found`,
  );

  const toggleOp = (id: string, on: boolean) => {
    setOps((prev) => {
      const next = new Set(prev);
      if (on && SORT_IDS.includes(id)) SORT_IDS.forEach((s) => next.delete(s));
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  return (
    <ToolLayout
      panel={
        <>
          <PanelSection>
            <SegmentedControl
              label="Mode"
              value={mode}
              onChange={setMode}
              className="w-full"
              options={[
                { value: 'clean', label: 'Clean' },
                { value: 'extract', label: 'Extract' },
              ]}
            />
          </PanelSection>
          {mode === 'clean'
            ? CLEAN_GROUPS.map((group) => (
                <PanelSection key={group} title={group}>
                  {CLEAN_DEFS.filter((d) => d.group === group).map((d) => (
                    <Checkbox
                      key={d.id}
                      label={d.label}
                      checked={ops.has(d.id)}
                      onChange={(on) => toggleOp(d.id, on)}
                    />
                  ))}
                </PanelSection>
              ))
            : (
                <PanelSection title="Extract">
                  <div className="flex flex-col gap-1" role="radiogroup" aria-label="What to extract">
                    {LIVE_EXTRACT.map((k) => (
                      <label key={k.id} className="flex cursor-pointer items-center gap-2 text-sm text-secondary">
                        <input
                          type="radio"
                          name="extract"
                          checked={kind === k.id}
                          onChange={() => setKind(k.id)}
                          className="accent-[var(--accent)]"
                        />
                        {k.label}
                      </label>
                    ))}
                  </div>
                  <Switch label="Unique only" checked={uniqueOnly} onChange={setUniqueOnly} />
                </PanelSection>
              )}
        </>
      }
      panelTitle="Operations"
    >
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={ArrowUp}
          disabled={!result}
          onClick={() => setInput(result)}
          title="Replace input with the result"
        >
          Apply
        </Button>
        <CopyButton text={result} disabled={!result} />
        <Button
          variant="primary"
          icon={Download}
          disabled={!result}
          onClick={() => downloadText(result + '\n', mode === 'clean' ? 'cleaned.txt' : `${kind}.txt`)}
        >
          Export
        </Button>
      </ToolActions>
      <div className="grid h-full min-h-0 gap-3 p-3 max-md:grid-rows-2 md:grid-cols-2">
        <Pane
          title="Input"
          meta={`${inLines.toLocaleString()} lines`}
          onOpenFile={(text) => setInput(text)}
          onClear={() => setInput('')}
        >
          <PlainTextArea
            label="Input text"
            value={input}
            onChange={setInput}
            wrap={false}
            onDropText={(text) => setInput(text)}
            placeholder="Paste text, a list, or a log file"
          />
        </Pane>
        <Pane title={mode === 'clean' ? 'Result' : 'Extracted'} meta={`${outLines.toLocaleString()} lines`}>
          <PlainTextArea label="Result" value={result} readOnly wrap={false} />
        </Pane>
      </div>
    </ToolLayout>
  );
}

const PRESETS: Record<string, ExtractorPreset> = {
  'extract-urls': { mode: 'extract', kind: 'urls' },
  'extract-emails': { mode: 'extract', kind: 'emails' },
  'extract-hashtags': { mode: 'extract', kind: 'hashtags' },
  'extract-mentions': { mode: 'extract', kind: 'mentions' },
  'extract-numbers': { mode: 'extract', kind: 'numbers' },
  'extract-phone-numbers': { mode: 'extract', kind: 'phones' },
};

function makeExtractor(slug: string): ComponentType {
  return function BoundExtractor() {
    return <ExtractorTool preset={PRESETS[slug] ?? {}} />;
  };
}

export const textExtractorLiveTools: Record<string, ComponentType> = Object.fromEntries(
  Object.keys(PRESETS).map((slug) => [slug, makeExtractor(slug)]),
);
