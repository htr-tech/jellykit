import { useMemo, useState, type ComponentType } from 'react';
import { CopyButton, Notice, ToolPage, cn, useToolStatus } from '../shared/kit';
import { FANCY_MAPS, FANCY_STYLE_ORDER } from './fancy-data';


const DEFAULT_INPUT = 'Everything runs on your device';
const NOTE =
  'These are real Unicode characters, so they work in bios, posts and names. Screen readers may spell them out letter by letter, and some apps or fonts don’t show every style, keep important text plain.';

function mapChar(id: string, ch: string): string {
  const m = FANCY_MAPS[id];
  if (m && Object.prototype.hasOwnProperty.call(m, ch)) return m[ch];
  if (ch === ' ') return id === 'fullwidth' ? '\u3000' : ' ';
  return ch;
}

const COMBINING_MARKS: Record<string, string> = {
  strikethrough: '\u0336',
  underline: '\u0332',
  'double-underline': '\u0333',
  slashed: '\u0338',
};

function applyStyle(text: string, id: string): string {
  if (id in COMBINING_MARKS) {
    const mark = COMBINING_MARKS[id];
    return Array.from(text, (ch) => (/\s/.test(ch) ? ch : ch + mark)).join('');
  }
  if (id === 'spaced') return Array.from(text).join(' ');
  if (id === 'small-caps' || id === 'parenthesized' || id === 'subscript') {
    return Array.from(text.toLowerCase(), (ch) => mapChar(id, ch)).join('');
  }
  if (id === 'circled-negative' || id === 'squared' || id === 'squared-negative') {
    return Array.from(text.toUpperCase(), (ch) => mapChar(id, ch)).join('');
  }
  if (id === 'upside-down') {
    return Array.from(text, (ch) => mapChar(id, ch)).reverse().join('');
  }
  return Array.from(text, (ch) => mapChar(id, ch)).join('');
}

const REVERSE: Record<string, string> = (() => {
  const out: Record<string, string> = { '\u3000': ' ' };
  for (const id of Object.keys(FANCY_MAPS)) {
    for (const [plain, styled] of Object.entries(FANCY_MAPS[id])) {
      out[styled] = plain;
    }
  }
  return out;
})();

function toPlain(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u0332\u0333\u0336\u0338]/g, '')
    .replace(/[\u{1F130}-\u{1F149}]/gu, (e) => String.fromCodePoint(e.codePointAt(0)! - 127280 + 65))
    .replace(/[\u{1F150}-\u{1F169}]/gu, (e) => String.fromCodePoint(e.codePointAt(0)! - 127312 + 65))
    .replace(/[\u{1F170}-\u{1F189}]/gu, (e) => String.fromCodePoint(e.codePointAt(0)! - 127344 + 65))
    .replace(/[ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀᴛᴜᴠᴡʏᴢ]/g, (e) => Object.entries(FANCY_MAPS['small-caps'] ?? {}).find(([, t]) => t === e)?.[0] ?? e)
    .replace(/[ɐɔǝɟƃɥᴉɾʞɯɹʇʌʍʎ∀ꓭƆꓷƎℲ⅁ſꓘ⅂ԀΌꓤ⊥∩Λ⅄Ɩᄅㄣϛㄥ˙¡¿„⅋‾؛]/g, (e) => REVERSE[e] ?? e);
}

function FancyTool({ leadId, initialMode }: { leadId?: string; initialMode: 'style' | 'plain' }) {
  const [mode, setMode] = useState<'style' | 'plain'>(initialMode);
  const [text, setText] = useState(DEFAULT_INPUT);
  useToolStatus('28 styles · copy any line');

  const ordered = useMemo(() => {
    if (!leadId) return FANCY_STYLE_ORDER;
    const lead = FANCY_STYLE_ORDER.find((s) => s.id === leadId);
    if (!lead) return FANCY_STYLE_ORDER;
    return [lead, ...FANCY_STYLE_ORDER.filter((s) => s.id !== leadId)];
  }, [leadId]);

  const plain = useMemo(() => toPlain(text), [text]);

  return (
    <ToolPage>
      <div
        role="radiogroup"
        aria-label="Direction"
        className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]"
      >
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'style'}
          onClick={() => setMode('style')}
          className={`h-7 flex-1 rounded-[3px] px-2.5 text-xs font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] ${
            mode === 'style' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'
          }`}
        >
          Style my text
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'plain'}
          onClick={() => setMode('plain')}
          className={`h-7 flex-1 rounded-[3px] px-2.5 text-xs font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] ${
            mode === 'plain' ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover'
          }`}
        >
          Back to plain text
        </button>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor="fancy-text" className="text-xs font-semibold text-primary">
          {mode === 'style' ? 'Your text' : 'Fancy text to clean up'}
        </label>
        <textarea
          id="fancy-text"
          spellCheck={false}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 resize-none px-3 py-2 leading-relaxed w-full text-base"
        />
      </div>

      {mode === 'style' ? (
        <ul className="flex flex-col gap-2" aria-label="Styles">
          {ordered.map((s) => {
            const out = applyStyle(text, s.id);
            return (
              <li key={s.id} className={cn('card flex items-center gap-3 px-4 py-3', s.id === leadId && 'card-accent')} data-cat="text">
                <div className="min-w-0 flex-1">
                  <p className="label">{s.label}</p>
                  <p className="mt-0.5 truncate text-lg" data-style={s.id}>
                    {out}
                  </p>
                </div>
                <CopyButton iconOnly label={`Copy ${s.label}`} text={out} className="size-8" />
              </li>
            );
          })}
        </ul>
      ) : (
        <section className="card flex items-start gap-3 p-4">
          <p className="min-w-0 flex-1 text-base break-words" aria-label="Plain text">
            {plain}
          </p>
          <CopyButton label="Copy" text={plain} />
        </section>
      )}

      <Notice>{NOTE}</Notice>
    </ToolPage>
  );
}

export const textFancyLiveTools: Record<string, ComponentType> = {
  'fancy-text-generator': () => <FancyTool initialMode="style" />,
  'bold-text-generator': () => <FancyTool leadId="bold" initialMode="style" />,
  'italic-text-generator': () => <FancyTool leadId="italic" initialMode="style" />,
  'cursive-text-generator': () => <FancyTool leadId="script" initialMode="style" />,
  'strikethrough-text': () => <FancyTool leadId="strikethrough" initialMode="style" />,
  'upside-down-text': () => <FancyTool leadId="upside-down" initialMode="style" />,
  'small-caps-text': () => <FancyTool leadId="small-caps" initialMode="style" />,
  'bubble-text': () => <FancyTool leadId="circled" initialMode="style" />,
  'fancy-to-plain-text': () => <FancyTool initialMode="plain" />,
};
