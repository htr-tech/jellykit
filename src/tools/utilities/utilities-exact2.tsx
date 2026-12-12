import { useMemo, useState, type ComponentType } from 'react';
import { ArrowLeftRight, Lock, LockOpen } from 'lucide-react';
import { Checkbox, CopyButton, Field, IconButton, Input, NumberInput, SegmentedControl, Select, ToolPage, cn, useToolStatus } from '../shared/kit';
import { convertBase, formatInBase, fromRoman, numberToWords, ordinalWords, parseInBase, toRoman, twosComplement } from './number-helpers';
import { formatNumber } from './calc-kit';
import { nearestNamedRatio, pct } from './calc-math';

const RATIO_PRESETS = [
  { label: '16:9', w: 16, h: 9, note: 'HD video, screens' },
  { label: '4:3', w: 4, h: 3, note: 'Classic displays' },
  { label: '1:1', w: 1, h: 1, note: 'Square posts' },
  { label: '3:2', w: 3, h: 2, note: '35mm photos' },
  { label: '21:9', w: 21, h: 9, note: 'Ultrawide' },
  { label: '9:16', w: 9, h: 16, note: 'Stories, Reels' },
  { label: '4:5', w: 4, h: 5, note: 'Portrait posts' },
  { label: '16:10', w: 16, h: 10, note: 'Laptops' },
];
const COMMON_WIDTHS = [320, 640, 854, 1024, 1280, 1366, 1600, 1920, 2560, 3840];
function gcd(a: number, b: number): number {
  a = Math.abs(Math.round(a)); b = Math.abs(Math.round(b));
  while (b) [a, b] = [b, a % b];
  return a || 1;
}
function AspectRatioLiveExact() {
  const [w, setW] = useState(1920);
  const [h, setH] = useState(1080);
  const [rw, setRw] = useState(16);
  const [rh, setRh] = useState(9);
  const [locked, setLocked] = useState(true);
  const g = gcd(w, h);
  const sw = w > 0 && h > 0 ? Math.round(w / g) : 0;
  const sh = w > 0 && h > 0 ? Math.round(h / g) : 0;
  const named = w > 0 && h > 0 ? nearestNamedRatio(w, h) : null;
  const ratio = rw > 0 && rh > 0 ? rw / rh : w / h;
  useToolStatus(w > 0 && h > 0 ? `${w} × ${h} = ${sw}:${sh} (${(w / h).toFixed(4)})` : 'Enter dimensions');
  const setWidth = (v: number) => { setW(v); if (locked && ratio > 0) setH(v > 0 ? Math.round(v / ratio) : 0); };
  const setHeight = (v: number) => { setH(v); if (locked && ratio > 0) setW(v > 0 ? Math.round(v * ratio) : 0); };
  const setRatio = (a: number, b: number) => { setRw(a); setRh(b); if (a > 0 && b > 0) setH(Math.round(w / (a / b))); };
  return (
    <ToolPage>
    <div className="grid gap-4 md:grid-cols-[1fr_260px]">
      <div className="flex flex-col gap-4">
        <section className="card-flat p-4">
          <h2 className="mb-3 text-2xs font-medium tracking-wider text-muted uppercase">Ratio</h2>
          <div className="flex items-center gap-2">
            <NumberInput aria-label="Ratio width" value={rw} min={0} step={0.01} onChange={(v) => setRatio(v, rh)} className="w-24" />
            <span className="text-muted">:</span>
            <NumberInput aria-label="Ratio height" value={rh} min={0} step={0.01} onChange={(v) => setRatio(rw, v)} className="w-24" />
            <IconButton icon={ArrowLeftRight} label="Swap orientation" onClick={() => { setRatio(rh, rw); setW(h); setH(w); }} />
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {RATIO_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                title={p.note}
                onClick={() => setRatio(p.w, p.h)}
                className={cn('h-7 rounded-md border px-2.5 text-xs', rw === p.w && rh === p.h ? 'border-accent bg-accent-muted text-accent' : 'border-default bg-elevated text-secondary hover:bg-hover')}
              >
                {p.label}
              </button>
            ))}
          </div>
        </section>
        <section className="card-flat p-4">
          <h2 className="mb-3 text-2xs font-medium tracking-wider text-muted uppercase">Dimensions</h2>
          <div className="flex items-end gap-2">
            <Field label="Width">{(id) => <NumberInput id={id} value={w} min={0} suffix="px" onChange={setWidth} className="w-32" />}</Field>
            <IconButton icon={locked ? Lock : LockOpen} label={locked ? 'Unlock ratio' : 'Lock ratio'} aria-pressed={locked} active={locked} onClick={() => setLocked(!locked)} className="mb-0.5" />
            <Field label="Height">{(id) => <NumberInput id={id} value={h} min={0} suffix="px" onChange={setHeight} className="w-32" />}</Field>
          </div>
          <dl className="mt-4 grid grid-cols-3 gap-3 text-sm">
            <div><dt className="text-2xs text-muted uppercase">Simplified</dt><dd className="flex items-center gap-1 font-mono">{sw}:{sh} <CopyButton iconOnly size="xs" label="Copy ratio" text={`${sw}:${sh}`} /></dd></div>
            <div><dt className="text-2xs text-muted uppercase">Decimal</dt><dd className="font-mono">{w > 0 && h > 0 ? (w / h).toFixed(4) : '-'}</dd></div>
            <div><dt className="text-2xs text-muted uppercase">Closest standard</dt><dd className="font-mono">{named ?? '-'}</dd></div>
          </dl>
          <p className="mt-3 font-mono text-xs text-muted">aspect-ratio: {sw} / {sh};</p>
        </section>
      </div>
      <div className="flex flex-col gap-4">
        <div className="flex h-[260px] items-center justify-center rounded-[var(--r-lg)] border border-[var(--edge)] bg-inset">
          <div className="flex items-center justify-center rounded-sm border border-accent/60 bg-accent-muted font-mono text-xs text-accent" style={{ width: ratio >= 1 ? 240 : 240 * ratio, height: ratio >= 1 ? 240 / ratio : 240 }}>
            {rw}:{rh}
          </div>
        </div>
        <section>
          <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Common sizes at {rw}:{rh}</h2>
          <ul className="divide-y divide-subtle rounded-[var(--r-lg)] border border-[var(--edge)] font-mono text-xs">
            {COMMON_WIDTHS.map((cw) => (
              <li key={cw}>
                <button type="button" onClick={() => { setW(cw); setH(Math.round(cw / ratio)); }} className="flex w-full justify-between px-3 py-1.5 text-secondary hover:bg-hover">
                  <span>{cw}</span><span>× {Math.round(cw / ratio)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
    </ToolPage>
  );
}

function NumBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return <input aria-label={label} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-28 rounded-md border border-default bg-inset px-2 text-center text-sm text-primary tabular-nums focus:border-accent focus:outline-none" />;
}
function PctCard({ title, children, result, suffix = '' }: { title: string; children: React.ReactNode; result: number; suffix?: string }) {
  const ok = Number.isFinite(result);
  const text = ok ? `${formatNumber(result, 4)}${suffix}` : '-';
  return (
    <section className="flex flex-col gap-3 card-flat p-4">
      <h2 className="text-2xs font-medium tracking-wider text-muted uppercase">{title}</h2>
      <div className="flex flex-wrap items-center gap-2 text-sm text-secondary">{children}</div>
      <div className="flex items-center gap-2 border-t border-subtle pt-3">
        <span className="text-xl font-semibold text-primary tabular-nums" aria-live="polite">{text}</span>
        <CopyButton iconOnly size="xs" label={`Copy ${title} result`} text={ok ? String(Number(result.toPrecision(12))) : ''} disabled={!ok} />
      </div>
    </section>
  );
}
const parsePct = (s: string) => (s.trim() === '' ? NaN : Number(s.replace(/,/g, '')));
function PercentageLiveExact() {
  const [a, setA] = useState('15'); const [b, setB] = useState('240');
  const [c, setC] = useState('36'); const [d, setD] = useState('240');
  const [e, setE] = useState('80'); const [f, setF] = useState('100');
  const [g, setG] = useState('120'); const [h, setH] = useState('20');
  const [i, setI] = useState('90'); const [j, setJ] = useState('110');
  const [k, setK] = useState('60'); const [l, setL] = useState('100');
  useToolStatus('Results update as you type');
  return (
    <ToolPage>
    <div className="grid gap-3 md:grid-cols-2">
      <PctCard title="Percent of" result={pct.of(parsePct(a), parsePct(b))}>
        What is <NumBox label="Percent" value={a} onChange={setA} /> % of <NumBox label="Value" value={b} onChange={setB} /> ?
      </PctCard>
      <PctCard title="What percent" result={pct.whatPercent(parsePct(c), parsePct(d))} suffix="%">
        <NumBox label="Part" value={c} onChange={setC} /> is what % of <NumBox label="Whole" value={d} onChange={setD} /> ?
      </PctCard>
      <PctCard title="Percentage change" result={pct.change(parsePct(e), parsePct(f))} suffix="%">
        From <NumBox label="Original value" value={e} onChange={setE} /> to <NumBox label="New value" value={f} onChange={setF} />
      </PctCard>
      <PctCard title="Increase / decrease" result={pct.increase(parsePct(g), parsePct(h))}>
        <NumBox label="Value" value={g} onChange={setG} /> changed by <NumBox label="Percent (negative to decrease)" value={h} onChange={setH} /> %
      </PctCard>
      <PctCard title="Percentage difference" result={pct.difference(parsePct(i), parsePct(j))} suffix="%">
        Between <NumBox label="First value" value={i} onChange={setI} /> and <NumBox label="Second value" value={j} onChange={setJ} />
      </PctCard>
      <PctCard title="Margin & markup" result={pct.margin(parsePct(k), parsePct(l))} suffix={`% margin · ${formatNumber(pct.markup(parsePct(k), parsePct(l)), 2)}% markup`}>
        Cost <NumBox label="Cost" value={k} onChange={setK} /> price <NumBox label="Price" value={l} onChange={setL} />
      </PctCard>
    </div>
    </ToolPage>
  );
}

const BASES = [
  [2, 'Binary'], [8, 'Octal'], [10, 'Decimal'], [16, 'Hexadecimal'],
  [32, 'Base 32 (digits 0-9a-v)'], [36, 'Base 36'],
] as const;
const CURRENCIES: Record<string, string[]> = {
  USD: ['dollar', 'dollars', 'cent', 'cents'],
  EUR: ['euro', 'euros', 'cent', 'cents'],
  GBP: ['pound', 'pounds', 'penny', 'pence'],
  INR: ['rupee', 'rupees', 'paisa', 'paise'],
  AUD: ['dollar', 'dollars', 'cent', 'cents'],
  JPY: ['yen', 'yen', 'sen', 'sen'],
};
function ConvRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 border-b border-[var(--line-soft)] py-2 last:border-b-0">
      <span className="w-36 shrink-0 text-sm text-secondary">{label}</span>
      <span className="min-w-0 flex-1 font-mono text-sm font-semibold break-all">{value}</span>
      <CopyButton text={value} iconOnly size="xs" label={`Copy ${label}`} />
    </div>
  );
}
function NumberConverterExact({ mode: initialMode = 'base', style: initialStyle = 'standard' }: { mode?: 'base' | 'roman' | 'words'; style?: 'standard' | 'cheque' }) {
  const [mode, setMode] = useState<'base' | 'roman' | 'words'>(initialMode);
  const [raw, setRaw] = useState('255');
  const [fromBase, setFromBase] = useState(10);
  const [customBase, setCustomBase] = useState(5);
  const [romanRaw, setRomanRaw] = useState('2024');
  const [wordsRaw, setWordsRaw] = useState('1234.56');
  const [style, setStyle] = useState<'standard' | 'cheque'>(initialStyle);
  const [british, setBritish] = useState(false);
  const [currency, setCurrency] = useState('USD');
  const baseVal = useMemo(() => { try { return { v: parseInBase(raw, fromBase), error: null }; } catch (e) { return { v: null, error: (e as Error).message }; } }, [raw, fromBase]);
  const roman = useMemo(() => {
    try { return /^\d+$/.test(romanRaw.trim()) ? { text: toRoman(Number(romanRaw)), label: 'Roman numeral' } : { text: String(fromRoman(romanRaw)), label: 'Number' }; }
    catch (e) { return { error: (e as Error).message }; }
  }, [romanRaw]);
  const words = useMemo(() => {
    try {
      const text = numberToWords(wordsRaw, { style, british, currency: CURRENCIES[currency] });
      const intMatch = wordsRaw.trim().replace(/[\s,_]/g, '').match(/^-?\d+$/);
      return { text, ordinal: intMatch ? ordinalWords(BigInt(intMatch[0])) : null };
    } catch (e) { return { error: (e as Error).message }; }
  }, [wordsRaw, style, british, currency]);
  const error = mode === 'base' ? baseVal.error : mode === 'roman' ? ('error' in roman ? roman.error : null) : ('error' in words ? words.error : null);
  useToolStatus(error ? { text: error, tone: 'error' } : mode === 'base' && baseVal.v !== null ? `${baseVal.v.toString().length}-digit decimal` : '');
  return (
    <ToolPage>
      <SegmentedControl label="Converter" value={mode} onChange={setMode} options={[{ value: 'base', label: 'Number bases' }, { value: 'roman', label: 'Roman numerals' }, { value: 'words', label: 'Number to words' }]} />
      {mode === 'base' && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px]">
            <Field label="Number">{(id) => <Input id={id} value={raw} onChange={(e) => setRaw(e.target.value)} className="font-mono text-base" />}</Field>
            <Field label="From base">
              {(id) => (
                <Select id={id} value={String(fromBase)} onChange={(e) => setFromBase(Number(e.target.value))}>
                  {Array.from({ length: 35 }, (_, i) => i + 2).map((b) => <option key={b} value={b}>{BASES.find(([v]) => v === b)?.[1] ?? `Base ${b}`}</option>)}
                </Select>
              )}
            </Field>
          </div>
          {baseVal.error && <p className="text-sm font-semibold text-danger">{baseVal.error}</p>}
          {baseVal.v !== null && (
            <section className="card p-4">
              {BASES.map(([b, label]) => <ConvRow key={b} label={label} value={formatInBase(baseVal.v, b)} />)}
              <div className="flex items-center gap-3 py-2">
                <NumberInput aria-label="Custom base" value={customBase} min={2} max={36} onChange={setCustomBase} className="w-20" />
                <span className="min-w-0 flex-1 font-mono text-sm font-semibold break-all">{convertBase(raw, fromBase, Math.max(2, Math.min(36, customBase)))}</span>
              </div>
              {baseVal.v >= -(2n ** 63n) && baseVal.v < 2n ** 64n && (
                <p className="mt-2 font-mono text-xs text-secondary">
                  {[8, 16, 32].filter((b) => baseVal.v < 2n ** BigInt(b - 1) && baseVal.v >= -(2n ** BigInt(b - 1))).map((b) => `int${b}: ${twosComplement(baseVal.v, b)}`).join('  ·  ') || 'Too large for 32-bit two’s complement'}
                </p>
              )}
            </section>
          )}
        </>
      )}
      {mode === 'roman' && (
        <>
          <Field label="Number (1–3999) or Roman numeral">{(id) => <Input id={id} value={romanRaw} onChange={(e) => setRomanRaw(e.target.value)} className="font-mono text-2xl uppercase" />}</Field>
          <section className="card p-4">
            {'error' in roman ? <p className="text-sm font-semibold text-danger">{roman.error}</p> : <ConvRow label={roman.label} value={roman.text} />}
          </section>
        </>
      )}
      {mode === 'words' && (
        <>
          <Field label="Number">{(id) => <Input id={id} value={wordsRaw} onChange={(e) => setWordsRaw(e.target.value)} className="font-mono text-base" />}</Field>
          <div className="flex flex-wrap items-center gap-4">
            <SegmentedControl label="Style" size="xs" value={style} onChange={setStyle} options={[{ value: 'standard', label: 'Words' }, { value: 'cheque', label: 'Cheque / invoice' }]} />
            {style === 'cheque' && <Select aria-label="Currency" value={currency} onChange={(e) => setCurrency(e.target.value)} className="w-28">{Object.keys(CURRENCIES).map((c) => <option key={c}>{c}</option>)}</Select>}
            <Checkbox label="British “and”" checked={british} onChange={setBritish} />
          </div>
          <section className="card p-4">
            {'error' in words ? <p className="text-sm font-semibold text-danger">{words.error}</p> : (
              <>
                <ConvRow label={style === 'cheque' ? 'Amount in words' : 'In words'} value={words.text} />
                {words.ordinal && style === 'standard' && <ConvRow label="Ordinal" value={words.ordinal} />}
              </>
            )}
          </section>
        </>
      )}
    </ToolPage>
  );
}

export const utilitiesExact2Tools: Record<string, ComponentType> = {
  'aspect-ratio': AspectRatioLiveExact,
  'percentage-calculator': PercentageLiveExact,
  'percentage-change': PercentageLiveExact,
  'number-base-converter': () => <NumberConverterExact mode="base" />,
  'roman-numerals': () => <NumberConverterExact mode="roman" />,
  'number-to-words': () => <NumberConverterExact mode="words" />,
  'amount-in-words': () => <NumberConverterExact mode="words" style="cheque" />,
};
