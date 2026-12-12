import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { Dices, RefreshCw } from 'lucide-react';
import { Button, Checkbox, CopyButton, Field, NumberInput, SegmentedControl, ToolActions, ToolPage, useToolStatus } from '../shared/kit';

function secureRange(min: number, max: number): number {
  if (!Number.isInteger(min) || !Number.isInteger(max) || max < min) throw Error('Invalid range');
  const span = max - min + 1;
  if (span > 0x100000000) {
    const a = secureRange(0, Math.floor((span - 1) / 0x100000000));
    return min + 0x100000000 * a + secureRange(0, Math.min(0x100000000, span - 0x100000000 * a) - 1);
  }
  const limit = Math.floor(0x100000000 / span) * span;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return min + (buf[0] % span);
  }
}
function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = secureRange(0, i);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function sample<T>(arr: T[], count: number): T[] {
  return shuffle(arr).slice(0, Math.max(0, Math.min(count, arr.length)));
}
function randomColor() {
  const rgb = [secureRange(0, 255), secureRange(0, 255), secureRange(0, 255)];
  const [r, g, b] = rgb.map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, s = max - min;
  const sat = s === 0 ? 0 : s / (1 - Math.abs(2 * l - 1));
  const hue = s === 0 ? 0 : max === r ? ((g - b) / s + 6) % 6 : max === g ? (b - r) / s + 2 : (r - g) / s + 4;
  return { hex: `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`, rgb, hsl: [Math.round(60 * hue), Math.round(100 * sat), Math.round(100 * l)] };
}

function RandomNumberExact() {
  const [cfg, setCfg] = useState({ min: 1, max: 100, count: 1, unique: false, decimals: 0, sort: false });
  const [out, setOut] = useState<number[] | string>([]);
  const generate = useCallback(() => setOut((() => {
    const e = cfg;
    if (e.max < e.min) return 'The maximum must be at least the minimum.';
    if (e.count < 1 || e.count > 1e5) return 'Generate between 1 and 100,000 numbers.';
    const t = 10 ** Math.max(0, Math.min(10, e.decimals));
    const lo = Math.ceil(e.min * t), hi = Math.floor(e.max * t);
    if (hi < lo) return 'No values with that many decimals fit in the range.';
    if (e.unique && hi - lo + 1 < e.count) return `Only ${hi - lo + 1} unique values exist in that range.`;
    let vals: number[];
    if (e.unique) {
      if (hi - lo + 1 <= 4 * e.count && hi - lo < 2e6) vals = sample(Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), e.count);
      else { const set = new Set<number>(); while (set.size < e.count) set.add(secureRange(lo, hi)); vals = [...set]; }
    } else vals = Array.from({ length: e.count }, () => secureRange(lo, hi));
    vals = vals.map((v) => v / t);
    return e.sort ? vals.sort((a, b) => a - b) : vals;
  })()), [cfg]);
  useEffect(() => { generate(); }, [generate]);
  const text = Array.isArray(out) ? out.join(cfg.count > 20 ? '\n' : ', ') : '';
  useToolStatus(typeof out === 'string' ? { text: out, tone: 'error' } : `${out.length} number${out.length === 1 ? '' : 's'} · crypto.getRandomValues`);
  return (
    <>
      <section className="card grid grid-cols-2 gap-3 p-4 md:grid-cols-4">
        <Field label="Min">{(id) => <NumberInput id={id} value={cfg.min} onChange={(v) => setCfg({ ...cfg, min: v })} />}</Field>
        <Field label="Max">{(id) => <NumberInput id={id} value={cfg.max} onChange={(v) => setCfg({ ...cfg, max: v })} />}</Field>
        <Field label="How many">{(id) => <NumberInput id={id} value={cfg.count} min={1} max={1e5} onChange={(v) => setCfg({ ...cfg, count: v })} />}</Field>
        <Field label="Decimals">{(id) => <NumberInput id={id} value={cfg.decimals} min={0} max={10} onChange={(v) => setCfg({ ...cfg, decimals: v })} />}</Field>
        <Checkbox label="No duplicates" checked={cfg.unique} onChange={(v) => setCfg({ ...cfg, unique: v })} />
        <Checkbox label="Sort" checked={cfg.sort} onChange={(v) => setCfg({ ...cfg, sort: v })} />
      </section>
      <section className="card card-accent flex flex-col items-start gap-3 p-6" aria-live="polite">
        {typeof out === 'string' ? <p className="font-bold">{out}</p> : out.length === 1 ? <p className="font-mono text-[72px] leading-none font-black">{out[0]}</p> : <pre className="max-h-96 w-full overflow-auto font-mono text-[15px] font-bold whitespace-pre-wrap">{text}</pre>}
        <div className="flex gap-2">
          <Button variant="primary" icon={RefreshCw} onClick={generate}>Generate</Button>
          {text && <CopyButton text={text} />}
        </div>
      </section>
    </>
  );
}

function RandomColorExact() {
  const [count, setCount] = useState(8);
  const [colors, setColors] = useState(() => Array.from({ length: 8 }, randomColor));
  useToolStatus(`${colors.length} random colors`);
  return (
    <>
      <div className="flex items-end gap-3">
        <Field label="How many">{(id) => <NumberInput id={id} value={count} min={1} max={64} onChange={setCount} />}</Field>
        <Button variant="primary" icon={RefreshCw} onClick={() => setColors(Array.from({ length: count }, randomColor))}>Generate</Button>
        <CopyButton text={colors.map((c) => c.hex).join(' ')} label="Copy all" />
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        {colors.map((c, i) => (
          <li key={i} className="card overflow-hidden p-0">
            <div className="h-24 border-b border-[var(--edge)]" style={{ background: c.hex }} />
            <div className="flex flex-col gap-0.5 p-2 font-mono text-[11px]">
              <span className="flex items-center justify-between text-[13px] font-black">{c.hex.toUpperCase()} <CopyButton iconOnly size="xs" text={c.hex} /></span>
              <span>rgb({c.rgb.join(', ')})</span>
              <span>hsl({c.hsl[0]}, {c.hsl[1]}%, {c.hsl[2]}%)</span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

const FIRST = 'Ada Alan Grace Linus Margaret Ken Barbara Dennis Radia Tim Katherine Guido Frances Donald Hedy Bjarne Sophie John Mary Lin Wei Priya Arjun Fatima Omar Yuki Hiro Elena Mateo Lucia Noah Emma Liam Olivia Amara Kofi Zara Ivan Nadia'.split(' ');
const LAST = 'Lovelace Turing Hopper Torvalds Hamilton Thompson Liskov Ritchie Perlman Berners Johnson Rossum Allen Knuth Lamarr Stroustrup Wilson Smith Garcia Chen Wang Patel Sharma Khan Ali Tanaka Sato Ivanova Rossi Silva Martin Müller Novak Okafor Mensah Haddad Kowalski Nguyen Kim'.split(' ');
function generateName(kind: string, count: number, seed: number) {
  let s = seed >>> 0 || 1;
  const rand = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pick = (arr: string[]) => arr[Math.floor(rand() * arr.length)];
  const num = (lo: number, hi: number) => Math.floor(lo + rand() * (hi - lo + 1));
  return Array.from({ length: count }, () => {
    const f = pick(FIRST), l = pick(LAST);
    switch (kind) {
      case 'firstName': return f;
      case 'lastName': return l;
      case 'username': return `${f.toLowerCase()}_${l.toLowerCase().slice(0, 4)}${num(1, 999)}`;
      default: return `${f} ${l}`;
    }
  });
}

function RandomNameExact() {
  const [count, setCount] = useState(10);
  const [kind, setKind] = useState('fullName');
  const [seed, setSeed] = useState(() => secureRange(1, 1e9));
  const names = generateName(kind, count, seed);
  useToolStatus(`${names.length} made-up names`);
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <SegmentedControl label="Kind" value={kind} onChange={setKind} options={[{ value: 'fullName', label: 'Full name' }, { value: 'firstName', label: 'First' }, { value: 'lastName', label: 'Last' }, { value: 'username', label: 'Username' }]} />
        <Field label="How many">{(id) => <NumberInput id={id} value={count} min={1} max={1000} onChange={setCount} />}</Field>
        <Button variant="primary" icon={RefreshCw} onClick={() => setSeed(secureRange(1, 1e9))}>Generate</Button>
        <CopyButton text={names.join('\n')} label="Copy all" />
      </div>
      <ul className="card grid grid-cols-1 gap-x-6 p-4 font-semibold sm:grid-cols-2 lg:grid-cols-3">
        {names.map((name, i) => <li key={i} className="border-b border-[var(--line-soft)] py-1.5">{name}</li>)}
      </ul>
    </>
  );
}

function RandomPickerExact() {
  const [raw, setRaw] = useState('Ada\nAlan\nGrace\nLinus\nMargaret\nKen');
  const [count, setCount] = useState(1);
  const [picked, setPicked] = useState<string[]>([]);
  const entries = raw.split('\n').map((s) => s.trim()).filter(Boolean);
  useToolStatus(`${entries.length} entries`);
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card flex flex-col gap-3 p-4">
        <Field label="Entries (one per line)">{(id) => <textarea id={id} rows={10} value={raw} onChange={(e) => setRaw(e.target.value)} className="field w-full resize-none rounded-md px-3 py-2 leading-relaxed font-mono text-[12.5px]" />}</Field>
        <div className="flex flex-wrap items-end gap-2">
          <Field label="Pick">{(id) => <NumberInput id={id} value={count} min={1} max={Math.max(1, entries.length)} onChange={setCount} />}</Field>
          <Button variant="primary" icon={Dices} onClick={() => setPicked(sample(entries, count))} disabled={!entries.length}>Pick</Button>
          <Button icon={RefreshCw} onClick={() => setPicked(shuffle(entries))} disabled={!entries.length}>Shuffle all</Button>
        </div>
      </section>
      <section className="card card-accent flex flex-col gap-2 p-5" aria-live="polite">
        <span className="label">Result</span>
        {picked.length === 0 ? <p className="font-bold">Press Pick or Shuffle.</p> : picked.length === 1 ? <p className="text-[48px] leading-none font-black break-words">{picked[0]}</p> : <ol className="list-decimal pl-6 text-[17px] font-bold">{picked.map((p, i) => <li key={i}>{p}</li>)}</ol>}
        {picked.length > 0 && <CopyButton text={picked.join('\n')} />}
      </section>
    </div>
  );
}

const DIE_PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function DiceRollerExact() {
  const [dice, setDice] = useState(2);
  const [sides, setSides] = useState(6);
  const [rolls, setRolls] = useState<number[]>([]);
  const [coin, setCoin] = useState<string | null>(null);
  const total = rolls.reduce((a, b) => a + b, 0);
  useToolStatus(rolls.length ? `Total ${total}` : 'Roll the dice or flip a coin');
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="card flex flex-col gap-4 p-5">
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Dice">{(id) => <NumberInput id={id} value={dice} min={1} max={20} onChange={setDice} />}</Field>
          <Field label="Sides">
            <SegmentedControl label="Sides" size="xs" value={String(sides)} onChange={(v) => setSides(Number(v))} options={[4, 6, 8, 10, 12, 20, 100].map((v) => ({ value: String(v), label: `d${v}` }))} />
          </Field>
        </div>
        <Button variant="primary" icon={Dices} onClick={() => setRolls(Array.from({ length: dice }, () => secureRange(1, sides)))}>Roll {dice}d{sides}</Button>
        <div className="flex flex-wrap gap-3" aria-live="polite">
          {rolls.map((v, i) => sides === 6 ? (
            <div key={i} className="grid size-16 grid-cols-3 grid-rows-3 gap-0.5 rounded-[10px] border border-[var(--edge)] bg-[var(--surface)] p-2 shadow-[var(--sh-sm)]" aria-label={`Die showing ${v}`}>
              {Array.from({ length: 9 }, (_, n) => <span key={n} className={DIE_PIPS[v].includes(n) ? 'm-auto size-2.5 rounded-full bg-[var(--ink)]' : ''} />)}
            </div>
          ) : (
            <div key={i} className="flex size-16 items-center justify-center rounded-[10px] border border-[var(--edge)] bg-[var(--surface)] font-mono text-[22px] font-black shadow-[var(--sh-sm)]">{v}</div>
          ))}
        </div>
        {rolls.length > 1 && <p className="font-mono text-[18px] font-black">Total: {total}</p>}
      </section>
      <section className="card flex flex-col items-start gap-4 p-5">
        <span className="label">Coin flip</span>
        <Button variant="secondary" onClick={() => setCoin(secureRange(0, 1) ? 'Heads' : 'Tails')}>Flip a coin</Button>
        {coin && <p className="flex size-32 items-center justify-center rounded-full border-4 border-[var(--edge)] bg-[var(--yellow)] text-[24px] font-black text-[#111] uppercase" aria-live="polite">{coin}</p>}
      </section>
    </div>
  );
}

const GENERATOR_OPTIONS = [
  { value: 'number', label: 'Numbers' },
  { value: 'color', label: 'Colors' },
  { value: 'name', label: 'Names' },
  { value: 'picker', label: 'Picker' },
  { value: 'dice', label: 'Dice' },
];
function RandomHub({ mode: initial }: { mode: string }) {
  const [mode, setMode] = useState(initial);
  return (
    <ToolPage wide>
      <ToolActions>
        <SegmentedControl label="Generator" size="xs" value={mode} onChange={setMode} options={GENERATOR_OPTIONS} />
      </ToolActions>
      {mode === 'number' ? <RandomNumberExact />
        : mode === 'color' ? <RandomColorExact />
          : mode === 'name' ? <RandomNameExact />
            : mode === 'picker' ? <RandomPickerExact />
              : <DiceRollerExact />}
    </ToolPage>
  );
}

export const randomLiveTools: Record<string, ComponentType> = {
  'random-number': () => <RandomHub mode="number" />,
  'random-color': () => <RandomHub mode="color" />,
  'random-name': () => <RandomHub mode="name" />,
  'random-picker': () => <RandomHub mode="picker" />,
  'dice-roller': () => <RandomHub mode="dice" />,
};
