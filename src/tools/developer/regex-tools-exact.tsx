import { useMemo, useState, type ComponentType } from 'react';
import { Checkbox, Field, Input, SegmentedControl, TransformLayout, useDebounced, useTextHandoff, useToolStatus } from '../shared/kit';


type Mode = 'escape' | 'split' | 'extract';
const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

interface RegexMatch { index: number; end: number; text: string; groups: Array<string | undefined>; named?: Record<string, string | undefined> }

function runRegex(pattern: string, flags: string, input: string, maxMatches = 100000): { matches: RegexMatch[]; groupNames: string[]; error: string | null } {
  try {
    const re = new RegExp(pattern, flags);
    const matches: RegexMatch[] = [];
    const groupNames = [...pattern.matchAll(/\(\?<([A-Za-z_$][\w$]*)>/g)].map((m) => m[1]);
    let m: RegExpExecArray | null;
    while ((m = re.exec(input)) !== null && matches.length < maxMatches) {
      matches.push({ index: m.index, end: m.index + m[0].length, text: m[0], groups: m.slice(1), named: m.groups });
      if (!flags.includes('g') && !flags.includes('y')) break;
      if (m[0].length === 0) re.lastIndex++;
    }
    return { matches, groupNames, error: null };
  } catch (e) {
    return { matches: [], groupNames: [], error: e instanceof Error ? e.message.replace(/^Invalid regular expression: /, '') : 'Invalid pattern' };
  }
}

function RegexTools({ mode }: { mode: Mode }) {
  const [input, setInput] = useState(
    mode === 'escape' ? 'Price: $9.99 (incl. tax) [promo] *today*'
      : mode === 'split' ? 'apples, pears;bananas  |  kiwis,plums'
        : 'Orders #1042 on 2026-03-14 and #1043 on 2026-04-02; refund #990 on 2026-04-09.',
  );
  const [pattern, setPattern] = useState(mode === 'split' ? '\\s*[,;|]\\s*' : '#(\\d+) on (\\d{4}-\\d{2}-\\d{2})');
  const [flags, setFlags] = useState('g');
  const [capture, setCapture] = useState('0');
  const [unique, setUnique] = useState(false);
  const [dropEmpty, setDropEmpty] = useState(true);
  const [outputKind, setOutputKind] = useState('regex');
  useTextHandoff(null, setInput);

  const debInput = useDebounced(input, 120);
  const debPattern = useDebounced(pattern, 120);
  const res = useMemo(
    () => (mode === 'escape' ? null : runRegex(debPattern, (flags.includes('g') ? flags : flags + 'g') + (flags.includes('d') ? '' : 'd'), debInput)),
    [mode, debPattern, flags, debInput],
  );
  const error = res?.error ?? null;

  const output = useMemo(() => {
    if (mode === 'escape') {
      const esc = escapeRegex(input);
      return outputKind === 'regex' ? esc : `new RegExp(${JSON.stringify(esc)})`;
    }
    if (!res) return '';
    if (mode === 'extract') {
      let vals = res.matches.map((m) => capture === '0' ? m.text : /^\d+$/.test(capture) ? (m.groups[Number(capture) - 1] ?? '') : (m.named?.[capture] ?? ''));
      if (unique) vals = [...new Set(vals)];
      return vals.join('\n');
    }
    const parts: string[] = [];
    let pos = 0;
    for (const m of res.matches) {
      if (m.end !== m.index || m.index !== pos || pos === 0) parts.push(debInput.slice(pos, m.index));
      pos = m.end;
    }
    parts.push(debInput.slice(pos));
    return (dropEmpty ? parts.filter((p) => p.trim()) : parts).join('\n');
  }, [mode, input, outputKind, res, capture, unique, dropEmpty, debInput]);

  const lines = output ? output.split('\n').length : 0;
  useToolStatus(
    error ? { text: error, tone: 'error' }
      : mode === 'escape' ? 'Safe to use inside a regular expression'
        : mode === 'split' ? `${lines} parts` : `${lines} matches`,
  );

  const groupOptions = res?.groupNames.length ? res.groupNames : Array.from({ length: res?.matches[0]?.groups.length ?? 0 }, (_, i) => String(i + 1));
  const captureVal = groupOptions.includes(capture) || capture === '0' ? capture : '0';

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={output}
      inputLabel="Text"
      outputLabel={mode === 'escape' ? 'Escaped pattern' : mode === 'split' ? 'Parts (one per line)' : 'Matches (one per line)'}
      outputMeta={error ? <span className="text-danger">{error}</span> : undefined}
      options={mode === 'escape' ? (
        <SegmentedControl label="Output" value={outputKind} onChange={setOutputKind} options={[{ value: 'regex', label: 'Pattern' }, { value: 'literal-js', label: 'new RegExp(…)' }]} />
      ) : (
        <>
          <Field label="Pattern" className="min-w-[260px] flex-1">
            {(id) => <Input id={id} value={pattern} onChange={(e) => setPattern(e.target.value)} className="font-mono" spellCheck={false} aria-invalid={!!error} />}
          </Field>
          <Field label="Flags">
            {(id) => <Input id={id} value={flags} onChange={(e) => setFlags(e.target.value.replace(/[^dgimsuvy]/g, ''))} className="w-20 font-mono" />}
          </Field>
          {mode === 'extract' ? (
            <>
              <Field label="Capture">
                {(id) => (
                  <div id={id}>
                    <SegmentedControl
                      label="Capture"
                      size="xs"
                      value={captureVal}
                      onChange={setCapture}
                      options={[{ value: '0', label: 'Whole match' }, ...groupOptions.slice(0, 5).map((g) => ({ value: g, label: /^\d+$/.test(g) ? `Group ${g}` : g }))]}
                    />
                  </div>
                )}
              </Field>
              <Checkbox label="Unique only" checked={unique} onChange={setUnique} />
            </>
          ) : (
            <Checkbox label="Drop empty parts" checked={dropEmpty} onChange={setDropEmpty} />
          )}
        </>
      )}
    />
  );
}

export const regexToolsExact: Record<string, ComponentType> = {
  'regex-escape': () => <RegexTools mode="escape" />,
  'regex-splitter': () => <RegexTools mode="split" />,
  'regex-match-extractor': () => <RegexTools mode="extract" />,
};
