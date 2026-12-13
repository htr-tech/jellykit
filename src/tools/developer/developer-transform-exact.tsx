import { useMemo, useState, type ComponentType, type ReactNode } from 'react';
import {
  Checkbox,
  CopyButton,
  Field,
  MiniTable,
  SegmentedControl,
  TransformLayout,
  useTextHandoff,
  useToolStatus,
} from '../shared/kit';


const HTML_ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®',
  trade: '™', hellip: '…', mdash: '-', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“',
  rdquo: '”', laquo: '«', raquo: '»', bull: '•', middot: '·', deg: '°', euro: '€',
  pound: '£', yen: '¥', cent: '¢', sect: '§', para: '¶', times: '×', divide: '÷',
  plusmn: '±', frac12: '½', frac14: '¼', frac34: '¾', hearts: '♥', rarr: '→', larr: '←',
  uarr: '↑', darr: '↓', iexcl: '¡', iquest: '¿', eacute: 'é', egrave: 'è', aacute: 'á',
  agrave: 'à', ntilde: 'ñ', uuml: 'ü', ouml: 'ö', auml: 'ä', ccedil: 'ç', szlig: 'ß',
};
const HTML_ESCAPES: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function htmlDecode(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z][a-z0-9]*);/gi, (m, code: string) => {
    if (code[0] === '#') {
      const cp = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : m;
    }
    return HTML_ENTITIES[code] ?? HTML_ENTITIES[code.toLowerCase()] ?? m;
  });
}
function htmlEncode(s: string, opts: { nonAscii: boolean; quotes: boolean }): string {
  let out = '';
  for (const ch of s) {
    if (ch === '&' || ch === '<' || ch === '>' || ((ch === '"' || ch === "'") && opts.quotes)) out += HTML_ESCAPES[ch];
    else if (opts.nonAscii && ch.codePointAt(0)! > 126) out += `&#x${ch.codePointAt(0)!.toString(16).toUpperCase()};`;
    else out += ch;
  }
  return out;
}

function parseUrl(raw: string) {
  const t = raw.trim();
  try {
    const u = new URL(t);
    return {
      valid: true,
      parts: [
        { label: 'Protocol', value: u.protocol },
        { label: 'Host', value: u.hostname },
        { label: 'Port', value: u.port },
        { label: 'Path', value: decodeURIComponent(u.pathname) },
        { label: 'Hash', value: u.hash },
        ...(u.username ? [{ label: 'User', value: u.username }] : []),
      ].filter((p) => p.value),
      params: [...u.searchParams.entries()],
    };
  } catch {
    if (/^[?]?[^\s=&]+=[^\s]*/.test(t)) {
      return { valid: true, parts: [], params: [...new URLSearchParams(t.replace(/^\?/, '')).entries()] };
    }
    return { valid: false, parts: [], params: [] as [string, string][] };
  }
}

function UrlEncoderTool({ initialDir = 'encode' }: { initialDir?: 'encode' | 'decode' }) {
  const [dir, setDir] = useState<'encode' | 'decode'>(initialDir);
  const [encodeAs, setEncodeAs] = useState('component');
  const [plusAsSpace, setPlusAsSpace] = useState(true);
  const [input, setInput] = useState(
    dir === 'decode' ? 'https://example.com/search?q=caf%C3%A9%20%26%20cr%C3%A8me&lang=fr' : 'café & crème / 100% local?',
  );
  useTextHandoff(null, setInput);

  const result = useMemo(() => {
    try {
      let out = '';
      if (dir === 'encode') {
        if (encodeAs === 'uri') out = encodeURI(input);
        else {
          const enc = encodeURIComponent(input);
          out = encodeAs === 'form' ? enc.replace(/%20/g, '+') : enc;
        }
      } else {
        out = decodeURIComponent(plusAsSpace ? input.replace(/\+/g, ' ') : input);
      }
      return { out, error: null as string | null };
    } catch {
      return { out: '', error: 'This text contains a malformed percent-escape (like %E0%A4%A).' };
    }
  }, [input, dir, encodeAs, plusAsSpace]);

  const parsed = useMemo(() => parseUrl(dir === 'decode' ? input : result.out), [input, result.out, dir]);
  useToolStatus(
    result.error ? { text: 'Malformed input', tone: 'error' } : `${dir === 'encode' ? 'Encoded' : 'Decoded'} ${input.length} characters`,
  );

  const below: ReactNode = parsed.valid && (parsed.params.length > 0 || parsed.parts.length > 0) ? (
    <div className="grid gap-3 lg:grid-cols-2">
      {parsed.parts.length > 0 && (
        <MiniTable
          caption="URL parts"
          columns={['Part', 'Value']}
          rows={parsed.parts.map((p) => [p.label, <span key="v" className="font-mono break-all">{p.value}</span>])}
          maxHeight={240}
        />
      )}
      {parsed.params.length > 0 && (
        <MiniTable
          caption="Query parameters"
          columns={['Parameter', 'Value', '']}
          rows={parsed.params.map(([k, v]) => [
            <span key="k" className="font-mono font-semibold">{k}</span>,
            <span key="v" className="font-mono break-all">{v}</span>,
            <CopyButton key="c" iconOnly size="xs" text={v} label={`Copy ${k}`} />,
          ])}
          maxHeight={240}
        />
      )}
    </div>
  ) : null;

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={result.out}
      outputMeta={result.error ? <span className="text-danger">{result.error}</span> : undefined}
      outputLabel={dir === 'encode' ? 'Encoded' : 'Decoded'}
      options={
        <>
          <SegmentedControl label="Direction" value={dir} onChange={setDir} options={[{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }]} />
          {dir === 'encode' ? (
            <Field label="Encode as">
              {(id) => (
                <SegmentedControl
                  label="Encode as"
                  value={encodeAs}
                  onChange={setEncodeAs}
                  options={[
                    { value: 'component', label: 'Component', title: 'encodeURIComponent: for query values and path segments' },
                    { value: 'uri', label: 'Full URL', title: 'encodeURI: keeps :/?#& intact' },
                    { value: 'form', label: 'Form (+)', title: 'application/x-www-form-urlencoded' },
                  ]}
                />
              )}
            </Field>
          ) : (
            <Checkbox label="Treat + as space" checked={plusAsSpace} onChange={setPlusAsSpace} />
          )}
        </>
      }
      below={below}
    />
  );
}

function HtmlEntitiesTool({ initialDir = 'encode' }: { initialDir?: 'encode' | 'decode' }) {
  const [dir, setDir] = useState<'encode' | 'decode'>(initialDir);
  const [input, setInput] = useState(
    dir === 'decode' ? '&lt;p class=&quot;note&quot;&gt;Caf&eacute; &amp; cr&#xE8;me &copy; 2025&lt;/p&gt;' : '<p class="note">Café & crème © 2025</p>',
  );
  const [nonAscii, setNonAscii] = useState(false);
  const [quotes, setQuotes] = useState(true);
  useTextHandoff(null, setInput);

  const out = useMemo(
    () => (dir === 'encode' ? htmlEncode(input, { nonAscii, quotes }) : htmlDecode(input)),
    [input, dir, nonAscii, quotes],
  );
  useToolStatus(dir === 'encode' ? 'Escaped: safe to place inside HTML' : 'Entities decoded as plain text (nothing is rendered)');

  return (
    <TransformLayout
      input={input}
      setInput={setInput}
      output={out}
      outputLabel={dir === 'encode' ? 'Escaped HTML' : 'Decoded text'}
      options={
        <>
          <SegmentedControl label="Direction" value={dir} onChange={setDir} options={[{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }]} />
          {dir === 'encode' && (
            <div className="flex gap-4 pb-1.5">
              <Checkbox label="Escape quotes" checked={quotes} onChange={setQuotes} />
              <Checkbox label="Encode non-ASCII as &#x…;" checked={nonAscii} onChange={setNonAscii} />
            </div>
          )}
        </>
      }
    />
  );
}

export const developerTransformExactTools: Record<string, ComponentType> = {
  'url-encoder': () => <UrlEncoderTool initialDir="encode" />,
  'url-decoder': () => <UrlEncoderTool initialDir="decode" />,
  'html-entities': () => <HtmlEntitiesTool initialDir="encode" />,
  'html-decode': () => <HtmlEntitiesTool initialDir="decode" />,
};
