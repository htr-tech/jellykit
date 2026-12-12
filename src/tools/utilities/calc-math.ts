const decimals = (s: string) => {
  const i = String(s).indexOf('.');
  return i < 0 ? 0 : Math.min(6, String(s).length - i - 1);
};

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function cagr(start: number, end: number, years: number) {
  return start <= 0 || end < 0 || years <= 0 ? NaN : Math.pow(end / start, 1 / years) - 1;
}

export function compoundInterest(o: { principal: number; rate: number; years: number; monthly: number; periodsPerYear: number }) {
  const factor = Math.pow(1 + o.rate / 100 / o.periodsPerYear, o.periodsPerYear / 12);
  let balance = o.principal;
  let contributed = o.principal;
  const rows: Array<{ year: number; balance: number; contributions: number; interest: number }> = [];
  const months = Math.round(12 * o.years);
  for (let m = 1; m <= months; m++) {
    balance = balance * factor + o.monthly;
    contributed += o.monthly;
    if (m % 12 === 0 || m === months) rows.push({ year: Math.ceil(m / 12), balance, contributions: contributed, interest: balance - contributed });
  }
  return { final: balance, contributed, interest: balance - contributed, rows };
}

export function dateDiff(a: Date, b: Date) {
  const [from, to] = a <= b ? [a, b] : [b, a];
  const x = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  const y = new Date(to.getFullYear(), to.getMonth(), to.getDate());
  let years = y.getFullYear() - x.getFullYear();
  let months = y.getMonth() - x.getMonth();
  let days = y.getDate() - x.getDate();
  if (days < 0) { months--; days += new Date(y.getFullYear(), y.getMonth(), 0).getDate(); }
  if (months < 0) { years--; months += 12; }
  const totalDays = Math.round((Date.UTC(y.getFullYear(), y.getMonth(), y.getDate()) - Date.UTC(x.getFullYear(), x.getMonth(), x.getDate())) / 864e5);
  const fullWeeks = Math.floor(totalDays / 7);
  let business = 5 * fullWeeks;
  for (let i = 0; i < totalDays % 7; i++) {
    const dow = (x.getDay() + 7 * fullWeeks + i) % 7;
    if (dow !== 0 && dow !== 6) business++;
  }
  return { sign: a <= b ? 1 : -1, years, months, days, totalDays, weeks: totalDays / 7, business };
}

export function formatHms(seconds: number) {
  if (!Number.isFinite(seconds)) return '-';
  let t = Math.round(Math.abs(seconds));
  const h = Math.floor(t / 3600);
  t -= 3600 * h;
  const m = Math.floor(t / 60);
  t -= 60 * m;
  return `${seconds < 0 ? '-' : ''}${h}:${String(m).padStart(2, '0')}:${String(t).padStart(2, '0')}`;
}

export function loan(principal: number, annualRate: number, months: number, extra = 0) {
  const r = annualRate / 100 / 12;
  const n = Math.max(1, Math.round(months));
  const payment = r === 0 ? principal / n : (principal * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
  const schedule: Array<{ month: number; payment: number; principal: number; interest: number; balance: number }> = [];
  let balance = principal;
  let totalPaid = 0;
  for (let m = 1; m <= n && balance > 1e-8; m++) {
    const interest = balance * r;
    let principalPart = payment - interest + extra;
    if (principalPart > balance) principalPart = balance;
    const paid = principalPart + interest;
    balance -= principalPart;
    totalPaid += paid;
    schedule.push({ month: m, payment: paid, principal: principalPart, interest, balance: Math.max(0, balance) });
  }
  return { payment, totalPaid, totalInterest: totalPaid - principal, schedule };
}

export function parseDuration(raw: string): number {
  const t = raw.trim().toLowerCase();
  if (!t) return NaN;
  if (/^-?\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(t)) {
    const neg = t.startsWith('-');
    const parts = t.replace('-', '').split(':').map(Number);
    const [h, m, s] = parts.length === 3 ? parts : [0, parts[0], parts[1]];
    return (neg ? -1 : 1) * (3600 * h + 60 * m + s);
  }
  let total = 0;
  let found = false;
  for (const match of t.matchAll(/(-?\d+(?:\.\d+)?)\s*(d|h|m|s)?/g)) {
    found = true;
    const v = Number(match[1]);
    const unit = match[2] ?? 'm';
    total += v * (unit === 'd' ? 86400 : unit === 'h' ? 3600 : unit === 'm' ? 60 : 1);
  }
  return found ? total : NaN;
}

export function ppi(width: number, height: number, diagonal: number) {
  return Math.sqrt(width * width + height * height) / diagonal;
}

export function printSize(pixels: number, dpi: number) {
  const inches = pixels / dpi;
  return { inches, cm: 2.54 * inches };
}

export function simplifyRatio(a: number, b: number): [number, number] {
  const scale = Math.pow(10, Math.max(decimals(String(a)), decimals(String(b))));
  let x = Math.round(a * scale);
  let y = Math.round(b * scale);
  const gcd = (u: number, v: number): number => {
    u = Math.abs(u); v = Math.abs(v);
    while (v > 1e-9) [u, v] = [v, u % v];
    return u;
  };
  const g = gcd(x, y) || 1;
  return [x / g, y / g];
}

export function stackedDiscount(base: number, discounts: number[]) {
  const final = discounts.reduce((acc, d) => acc * (1 - d / 100), base);
  return { final, saved: base - final, effective: base ? 1 - final / base : 0 };
}

export function nearestNamedRatio(w: number, h: number): string | null {
  const r = w / h;
  let best: [string, number] | null = null;
  for (const item of [['1:1', 1], ['5:4', 1.25], ['4:3', 4 / 3], ['3:2', 1.5], ['16:10', 1.6], ['16:9', 16 / 9], ['2:1', 2], ['21:9', 64 / 27], ['32:9', 32 / 9], ['4:5', 0.8], ['3:4', 0.75], ['2:3', 2 / 3], ['9:16', 9 / 16]] as Array<[string, number]>) {
    if (!best || Math.abs(item[1] - r) < Math.abs(best[1] - r)) best = item;
  }
  return best && Math.abs(best[1] - r) / r < 0.01 ? best[0] : null;
}

export const pct = {
  of: (p: number, v: number) => (p / 100) * v,
  whatPercent: (part: number, whole: number) => (whole === 0 ? NaN : (part / whole) * 100),
  change: (from: number, to: number) => (from === 0 ? NaN : ((to - from) / Math.abs(from)) * 100),
  increase: (v: number, p: number) => v * (1 + p / 100),
  decrease: (v: number, p: number) => v * (1 - p / 100),
  difference: (a: number, b: number) => (a + b === 0 ? NaN : (Math.abs(a - b) / ((a + b) / 2)) * 100),
  margin: (cost: number, price: number) => (price === 0 ? NaN : ((price - cost) / price) * 100),
  markup: (cost: number, price: number) => (cost === 0 ? NaN : ((price - cost) / cost) * 100),
};

export function tip(amount: number, rate: number, people: number, roundUp = false) {
  let total = amount + (amount * rate) / 100;
  let perPerson = total / Math.max(1, people);
  if (roundUp) { perPerson = Math.ceil(perPerson); total = perPerson * Math.max(1, people); }
  return { tip: total - amount, total, perPerson };
}
