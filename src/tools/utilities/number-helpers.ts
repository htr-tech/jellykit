// @ts-nocheck
const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';

export function parseInBase(raw: string, base: number): bigint {
  let s = raw.trim().toLowerCase().replace(/[\s_,']/g, '');
  const neg = s.startsWith('-');
  if (neg) s = s.slice(1);
  if (base === 16) s = s.replace(/^0x/, '');
  if (base === 2) s = s.replace(/^0b/, '');
  if (base === 8) s = s.replace(/^0o/, '');
  if (!s) throw Error('Enter a number.');
  let v = 0n;
  const b = BigInt(base);
  for (const ch of s) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= base) throw Error(`“${ch}” isn’t a valid base-${base} digit.`);
    v = v * b + BigInt(d);
  }
  return neg ? -v : v;
}

export function formatInBase(v: bigint, base: number): string {
  if (v === 0n) return '0';
  const neg = v < 0n;
  let n = neg ? -v : v;
  const b = BigInt(base);
  let out = '';
  while (n > 0n) { out = DIGITS[Number(n % b)] + out; n /= b; }
  return (neg ? '-' : '') + out;
}

const ROMAN: Array<[number, string]> = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 3999) throw Error('Roman numerals cover 1–3999.');
  let out = '';
  for (const [val, sym] of ROMAN) while (n >= val) { out += sym; n -= val; }
  return out;
}
export function fromRoman(raw: string): number {
  const s = raw.trim().toUpperCase();
  if (!/^[MDCLXVI]+$/.test(s)) throw Error('Use the letters I, V, X, L, C, D and M.');
  const vals: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
  let n = 0;
  for (let i = 0; i < s.length; i++) n += vals[s[i]] < (vals[s[i + 1]] ?? 0) ? -vals[s[i]] : vals[s[i]];
  if (n < 1 || n > 3999 || toRoman(n) !== s) throw Error(`“${s}” isn’t a standard Roman numeral${n >= 1 && n <= 3999 ? ` (did you mean ${toRoman(n)}?)` : ''}.`);
  return n;
}

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion', 'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion'];

function tripleToWords(n: number, british: boolean): string {
  const h = Math.floor(n / 100), rest = n % 100;
  const parts: string[] = [];
  if (h) parts.push(`${ONES[h]} hundred`);
  if (rest) {
    const txt = rest < 20 ? ONES[rest] : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${ONES[rest % 10]}` : ''}`;
    parts.push(h && british ? `and ${txt}` : txt);
  }
  return parts.join(' ');
}

export function integerToWords(n: bigint, british = false): string {
  if (n === 0n) return 'zero';
  if (n < 0n) return `minus ${integerToWords(-n, british)}`;
  const groups: number[] = [];
  for (let t = n; t > 0n; t /= 1000n) groups.push(Number(t % 1000n));
  if (groups.length > SCALES.length) throw Error('That number is too large to write out.');
  const parts = groups.map((g, i) => (g ? `${tripleToWords(g, british)}${SCALES[i] ? ` ${SCALES[i]}` : ''}` : '')).filter(Boolean).reverse();
  if (british && groups[0] > 0 && groups[0] < 100 && groups.length > 1 && !parts[parts.length - 1].startsWith('and')) {
    parts[parts.length - 1] = `and ${parts[parts.length - 1]}`;
  }
  return parts.join(' ');
}

export function numberToWords(raw: string, opts: { style: string; british: boolean; currency: string[] }): string {
  const m = raw.trim().replace(/[\s,_]/g, '').match(/^(-?)(\d+)(?:\.(\d+))?$/);
  if (!m) throw Error('Enter a number like 1234.56.');
  const n = BigInt(m[2]) * (m[1] ? -1n : 1n);
  const frac = m[3] ?? '';
  if (opts.style === 'cheque') {
    const cents = Math.round(100 * Number(`0.${frac || '0'}`));
    const whole = n + (cents === 100 ? 1n : 0n);
    const rem = cents % 100;
    const [sing, plur, centS, centP] = opts.currency;
    const words = integerToWords(whole < 0n ? -whole : whole, opts.british);
    const str = `${words} ${whole === 1n ? sing : plur} and ${String(rem).padStart(2, '0')}/100`;
    return `${whole < 0n ? 'Minus ' : ''}${str[0].toUpperCase()}${str.slice(1)}${rem ? ` (${integerToWords(BigInt(rem))} ${rem === 1 ? centS : centP})` : ''}`;
  }
  const words = integerToWords(n, opts.british);
  return frac ? `${words} point ${[...frac].map((c) => ONES[Number(c)]).join(' ')}` : words;
}

export function ordinalWords(n: bigint): string {
  const words = integerToWords(n);
  const last = words.match(/(\w+)$/)[1];
  const irregular: Record<string, string> = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth' };
  const repl = irregular[last] ?? (last.endsWith('y') ? `${last.slice(0, -1)}ieth` : `${last}th`);
  return words.slice(0, -last.length) + repl;
}

export function convertBase(raw: string, from: number, to: number) { return formatInBase(parseInBase(raw, from), to); }
export function twosComplement(v: bigint, bits: number) {
  const mod = 1n << BigInt(bits);
  if (v >= mod / 2n || v < -(mod / 2n)) throw Error(`Doesn’t fit in ${bits} signed bits.`);
  return formatInBase(((v % mod) + mod) % mod, 2).padStart(bits, '0');
}
