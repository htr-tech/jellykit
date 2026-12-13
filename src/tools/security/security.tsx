import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { RefreshCw } from 'lucide-react';
import { PASSPHRASE_WORDS } from './wordlist';
import {
  Button,
  Checkbox,
  CopyButton,
  Field,
  Input,
  NumberInput,
  SegmentedControl,
  Slider,
  ToolPage,
  cn,
  useToolStatus,
} from '../shared/kit';


function randInt(max: number): number {
  if (max <= 0 || max > 0x100000000) throw new RangeError('max out of range');
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % max;
  }
}

const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.<>/?~',
};
const AMBIGUOUS = /[Il1O0o]/g;

const PRESETS = {
  alnum: 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789',
  lower: 'abcdefghijklmnopqrstuvwxyz0123456789',
  hex: '0123456789abcdef',
  digits: '0123456789',
  base58: '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz',
};
type Alphabet = keyof typeof PRESETS | 'custom';

function entropyBits(poolSize: number, length: number): number {
  return poolSize > 1 ? length * Math.log2(poolSize) : 0;
}

function randomBytes(n: number): Uint8Array {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return a;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function toBase64(bytes: Uint8Array, url = false): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  const out = btoa(s);
  return url ? out.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : out;
}

function randomString(length: number, alphabet: string): string {
  const chars = [...new Set(alphabet)].join('');
  if (!chars) return '';
  const n = Math.max(1, Math.min(4096, length));
  return Array.from({ length: n }, () => chars[randInt(chars.length)]).join('');
}

type PasswordOpts = { length: number; lower: boolean; upper: boolean; digits: boolean; symbols: boolean; avoidAmbiguous: boolean };

function generatePassword(opts: PasswordOpts): string {
  const sets = (Object.keys(SETS) as Array<keyof typeof SETS>)
    .filter((k) => opts[k])
    .map((k) => (opts.avoidAmbiguous ? SETS[k].replace(AMBIGUOUS, '') : SETS[k]));
  if (!sets.length) return '';
  const all = sets.join('');
  const size = Math.max(sets.length, Math.min(256, Math.floor(opts.length)));
  const chars = sets.map((s) => s[randInt(s.length)]);
  while (chars.length < size) chars.push(all[randInt(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

function poolSize(opts: PasswordOpts): number {
  return (Object.keys(SETS) as Array<keyof typeof SETS>)
    .filter((k) => opts[k])
    .reduce((sum, k) => sum + (opts.avoidAmbiguous ? SETS[k].replace(AMBIGUOUS, '') : SETS[k]).length, 0);
}

type PassphraseOpts = { words: number; separator: string; capitalize: boolean; includeNumber: boolean };

function generatePassphrase(opts: PassphraseOpts): string {
  const count = Math.max(2, Math.min(20, opts.words));
  const picked = Array.from({ length: count }, () => {
    const w = PASSPHRASE_WORDS[randInt(PASSPHRASE_WORDS.length)];
    return opts.capitalize ? w[0].toUpperCase() + w.slice(1) : w;
  });
  if (opts.includeNumber) picked[randInt(picked.length)] += String(randInt(10));
  return picked.join(opts.separator);
}

function passphraseEntropy(opts: PassphraseOpts): number {
  const count = Math.max(2, Math.min(20, opts.words));
  return count * Math.log2(PASSPHRASE_WORDS.length) + (opts.includeNumber ? Math.log2(10 * count) : 0);
}

function strengthLabel(bits: number): { label: string; level: number } {
  if (bits < 40) return { label: 'Weak', level: 0 };
  if (bits < 60) return { label: 'Fair', level: 1 };
  if (bits < 80) return { label: 'Strong', level: 2 };
  if (bits < 128) return { label: 'Very strong', level: 3 };
  return { label: 'Excellent', level: 4 };
}

function crackTime(bits: number): string {
  const seconds = 2 ** bits / 2 / 1e10;
  if (seconds > 31557600 * 1e12) return 'far longer than the age of the universe';
  const units: Array<[number, string]> = [
    [31557600 * 1e9, 'billion years'],
    [31557600 * 1e6, 'million years'],
    [315576 * 1e5, 'thousand years'],
    [31557600, 'years'],
    [86400, 'days'],
    [3600, 'hours'],
    [60, 'minutes'],
  ];
  for (const [unit, name] of units) {
    if (seconds >= unit) return `${Math.round(seconds / unit).toLocaleString('en-US')} ${name}`;
  }
  return seconds < 1 ? 'instantly' : `${Math.round(seconds)} seconds`;
}


type Mode = 'password' | 'passphrase' | 'random' | 'secret';

function PasswordLab({ preset }: { preset?: { mode?: Mode; alphabet?: Alphabet } }) {
  const [mode, setMode] = useState<Mode>(preset?.mode ?? 'password');
  const [pw, setPw] = useState<PasswordOpts>({ length: 20, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: false });
  const [pp, setPp] = useState<PassphraseOpts>({ words: 6, separator: '-', capitalize: true, includeNumber: true });
  const [rs, setRs] = useState<{ length: number; alphabet: Alphabet; custom: string }>({
    length: 32,
    alphabet: preset?.alphabet ?? 'alnum',
    custom: '',
  });
  const [keyBytes, setKeyBytes] = useState(32);
  const [count, setCount] = useState(5);
  const [list, setList] = useState<string[]>([]);

  const makeOne = useCallback(() => {
    if (mode === 'password') return generatePassword(pw);
    if (mode === 'passphrase') return generatePassphrase(pp);
    if (mode === 'random') return randomString(rs.length, rs.alphabet === 'custom' ? rs.custom : PRESETS[rs.alphabet]);
    return toHex(randomBytes(keyBytes));
  }, [mode, pw, pp, rs, keyBytes]);

  const regenerate = useCallback(() => {
    setList(Array.from({ length: count }, makeOne));
  }, [count, makeOne]);

  useEffect(() => {
    regenerate();
  }, [regenerate]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        regenerate();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [regenerate]);

  const entropy = useMemo(() => {
    if (mode === 'password') return entropyBits(poolSize(pw), pw.length);
    if (mode === 'passphrase') return passphraseEntropy(pp);
    if (mode === 'random') return entropyBits(new Set(rs.alphabet === 'custom' ? rs.custom : PRESETS[rs.alphabet]).size, rs.length);
    return 8 * keyBytes;
  }, [mode, pw, pp, rs, keyBytes]);

  const roundedBits = Math.round(entropy);
  useToolStatus(`Generated with crypto.getRandomValues · ${roundedBits} bits`);

  const [main, ...rest] = list;
  const strength = strengthLabel(roundedBits);

  const encodings =
    mode === 'secret' && main
      ? (() => {
          const bytes = new Uint8Array((main.match(/../g) ?? []).map((h) => parseInt(h, 16)));
          return [
            ['Hex', main],
            ['Base64', toBase64(bytes)],
            ['Base64URL', toBase64(bytes, true)],
          ] as Array<[string, string]>;
        })()
      : null;

  return (
    <ToolPage>
      <SegmentedControl<Mode>
        label="Generator"
        value={mode}
        onChange={setMode}
        options={[
          { value: 'password', label: 'Password' },
          { value: 'passphrase', label: 'Passphrase' },
          { value: 'random', label: 'Random string' },
          { value: 'secret', label: 'Secret key' },
        ]}
      />

      <section className="card card-accent flex flex-col gap-4 p-5">
        <div className="flex items-start gap-3">
          <output
            aria-live="polite"
            className="min-w-0 flex-1 font-mono text-[22px] leading-snug font-bold break-all select-all md:text-[26px]"
          >
            {main}
          </output>
          <div className="flex shrink-0 gap-1.5">
            <CopyButton text={main ?? ''} iconOnly />
            <Button icon={RefreshCw} onClick={regenerate}>
              New
            </Button>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <div className="flex h-3 gap-1" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={cn(
                  'flex-1 border border-[var(--edge)]',
                  i <= strength.level
                    ? strength.level < 1
                      ? 'bg-[#FF6B5E]'
                      : strength.level < 2
                        ? 'bg-[#FFD84D]'
                        : 'bg-[#B8F34A]'
                    : 'bg-transparent',
                )}
              />
            ))}
          </div>
          <p className="text-sm">
            <b>{strength.label}</b> · {roundedBits} bits of entropy · ~{crackTime(entropy)} to brute-force offline
          </p>
        </div>
      </section>

      <section className="card grid gap-5 p-5 md:grid-cols-2">
        {mode === 'password' && (
          <>
            <Slider label="Length" min={6} max={128} value={pw.length} onChange={(v) => setPw({ ...pw, length: v })} />
            <div className="grid grid-cols-2 gap-2">
              <Checkbox label="Lowercase a–z" checked={pw.lower} onChange={(v) => setPw({ ...pw, lower: v })} />
              <Checkbox label="Uppercase A–Z" checked={pw.upper} onChange={(v) => setPw({ ...pw, upper: v })} />
              <Checkbox label="Digits 0–9" checked={pw.digits} onChange={(v) => setPw({ ...pw, digits: v })} />
              <Checkbox label="Symbols !@#" checked={pw.symbols} onChange={(v) => setPw({ ...pw, symbols: v })} />
              <Checkbox label="Avoid look-alikes (Il1O0)" checked={pw.avoidAmbiguous} onChange={(v) => setPw({ ...pw, avoidAmbiguous: v })} />
            </div>
          </>
        )}

        {mode === 'passphrase' && (
          <>
            <Slider label="Words" min={3} max={12} value={pp.words} onChange={(v) => setPp({ ...pp, words: v })} />
            <div className="flex flex-col gap-2">
              <Field label="Separator">
                {(id) => (
                  <Input
                    id={id}
                    value={pp.separator}
                    onChange={(e) => setPp({ ...pp, separator: e.target.value.slice(0, 3) })}
                    className="w-20 font-mono"
                  />
                )}
              </Field>
              <Checkbox label="Capitalize words" checked={pp.capitalize} onChange={(v) => setPp({ ...pp, capitalize: v })} />
              <Checkbox label="Add a digit" checked={pp.includeNumber} onChange={(v) => setPp({ ...pp, includeNumber: v })} />
              <p className="text-2xs text-secondary">
                Word list: {PASSPHRASE_WORDS.length} words ({Math.log2(PASSPHRASE_WORDS.length).toFixed(1)} bits per word).
              </p>
            </div>
          </>
        )}

        {mode === 'random' && (
          <>
            <Slider label="Length" min={1} max={256} value={rs.length} onChange={(v) => setRs({ ...rs, length: v })} />
            <div className="flex flex-col gap-2">
              <SegmentedControl<Alphabet>
                label="Characters"
                size="xs"
                value={rs.alphabet}
                onChange={(v) => setRs({ ...rs, alphabet: v })}
                options={[
                  { value: 'alnum', label: 'A-z 0-9' },
                  { value: 'lower', label: 'a-z 0-9' },
                  { value: 'hex', label: 'Hex' },
                  { value: 'digits', label: 'Digits' },
                  { value: 'base58', label: 'Base58' },
                  { value: 'custom', label: 'Custom' },
                ]}
              />
              {rs.alphabet === 'custom' && (
                <Input
                  aria-label="Custom characters"
                  value={rs.custom}
                  onChange={(e) => setRs({ ...rs, custom: e.target.value })}
                  placeholder="Characters to use"
                  className="font-mono"
                />
              )}
            </div>
          </>
        )}

        {mode === 'secret' && (
          <>
            <Field label="Key size">
              <SegmentedControl<string>
                label="Key size"
                value={String(keyBytes)}
                onChange={(v) => setKeyBytes(Number(v))}
                options={[16, 24, 32, 48, 64].map((b) => ({ value: String(b), label: `${8 * b}-bit` }))}
              />
            </Field>
            <p className="text-sm text-secondary">
              Use for HMAC/JWT secrets, session keys and API tokens. 256-bit (32 bytes) is the usual choice.
            </p>
          </>
        )}

        <Field label="How many">
          {(id) => <NumberInput id={id} value={count} min={1} max={50} onChange={setCount} className="w-24" />}
        </Field>
      </section>

      {encodings && (
        <section className="card flex flex-col gap-2 p-5">
          <h2 className="label">Same key, other encodings</h2>
          {encodings.map(([name, value]) => (
            <div key={name} className="flex items-center gap-3">
              <span className="w-24 shrink-0 text-xs font-bold uppercase">{name}</span>
              <code className="min-w-0 flex-1 font-mono text-[13px] break-all">{value}</code>
              <CopyButton text={value} iconOnly size="xs" label={`Copy ${name}`} />
            </div>
          ))}
        </section>
      )}

      {rest.length > 0 && (
        <section className="card p-5">
          <div className="mb-2 flex items-center">
            <h2 className="label">More</h2>
            <span className="ml-auto">
              <CopyButton text={() => list.join('\n')} label="Copy all" size="sm" className="h-7! px-2! text-xs! gap-1!" />
            </span>
          </div>
          <ul className="flex flex-col gap-1.5">
            {rest.map((item, i) => (
              <li key={i} className="flex items-center gap-2">
                <code className="min-w-0 flex-1 font-mono text-[14px] break-all">{item}</code>
                <CopyButton text={item} iconOnly size="xs" />
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-secondary">Generated on this device with the Web Crypto CSPRNG. Nothing is stored or transmitted.</p>
    </ToolPage>
  );
}

export const securityLiveTools: Record<string, ComponentType> = {
  'password-generator': () => <PasswordLab />,
  'passphrase-generator': () => <PasswordLab preset={{ mode: 'passphrase' }} />,
  'random-string': () => <PasswordLab preset={{ mode: 'random', alphabet: 'alnum' }} />,
  'random-hex': () => <PasswordLab preset={{ mode: 'random', alphabet: 'hex' }} />,
  'pin-generator': () => <PasswordLab preset={{ mode: 'random', alphabet: 'digits' }} />,
  'secret-generator': () => <PasswordLab preset={{ mode: 'secret' }} />,
  'random-base64': () => <PasswordLab preset={{ mode: 'secret' }} />,
};
