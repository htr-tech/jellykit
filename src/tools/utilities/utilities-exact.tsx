import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { useParams } from 'react-router-dom';
import { Download, Plus, X } from 'lucide-react';
import { Button, Field, IconButton, Input, SegmentedControl, Select, Switch, Textarea, cn, downloadText, useToolStatus } from '../shared/kit';
import { FORMULAS, parseList } from './formulas';
import { toolBySlug } from '../../data/catalog';
import { CalcLayout, MiniTable, NumField, ResultCard, ResultGrid, fmt, money, num } from './calc-kit';
import { addDays as addDaysMath, cagr, compoundInterest, dateDiff, formatHms, loan, parseDuration, ppi, printSize, simplifyRatio, stackedDiscount, tip as tipMath } from './calc-math';

function CagrExact() {
  const [start, setStart] = useState('10000');
  const [end, setEnd] = useState('25000');
  const [years, setYears] = useState('6');
  const d = useMemo(() => {
    const s = num(start), e = num(end), y = num(years);
    const rate = cagr(s, e, y);
    return Number.isFinite(rate) ? { rate, total: e / s - 1, doubling: rate > 0 ? Math.log(2) / Math.log(1 + rate) : NaN } : null;
  }, [start, end, years]);
  useToolStatus(d ? `CAGR ${(100 * d.rate).toFixed(2)}%` : 'Starting value and years must be greater than zero');
  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Starting value" value={start} onChange={setStart} />
          <NumField label="Ending value" value={end} onChange={setEnd} />
          <NumField label="Period" value={years} onChange={setYears} suffix="years" />
          <p className="text-xs text-secondary">CAGR = (end ÷ start)^(1 ÷ years) − 1. It smooths out volatility to show the steady yearly rate that would produce the same result.</p>
        </>
      }
      results={
        <>
          <ResultCard primary label="Compound annual growth rate" value={d ? `${(100 * d.rate).toFixed(2)}%` : '-'} copy={d ? (100 * d.rate).toFixed(4) : undefined} />
          <ResultGrid>
            <ResultCard label="Total growth" value={d ? `${(100 * d.total).toFixed(1)}%` : '-'} sub={d ? `${money(num(end) - num(start))} gained` : undefined} />
            <ResultCard label="Doubling time" value={d && Number.isFinite(d.doubling) ? `${fmt(d.doubling, 1)} years` : '-'} sub="at this rate" />
          </ResultGrid>
        </>
      }
    />
  );
}

function DiscountExact() {
  const [price, setPrice] = useState('80');
  const [discounts, setDiscounts] = useState(['25']);
  const [tax, setTax] = useState('0');
  const x = useMemo(() => {
    const base = num(price);
    const pcts = discounts.map(num).filter(Number.isFinite);
    if (!Number.isFinite(base)) return null;
    const r = stackedDiscount(base, pcts);
    const t = num(tax) || 0;
    return { ...r, withTax: r.final * (1 + t / 100) };
  }, [price, discounts, tax]);
  useToolStatus(x ? `Sale price ${money(x.final)}` : 'Enter a price');
  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Original price" value={price} onChange={setPrice} />
          {discounts.map((v, i) => (
            <div key={i} className="flex items-end gap-2">
              <div className="flex-1">
                <NumField
                  label={i === 0 ? 'Discount' : 'Then an extra'}
                  value={v}
                  onChange={(next) => setDiscounts((prev) => prev.map((p, j) => (j === i ? next : p)))}
                  suffix="% off"
                />
              </div>
              {i > 0 && <IconButton icon={X} label="Remove discount" className="mb-1" onClick={() => setDiscounts((prev) => prev.filter((_, j) => j !== i))} />}
            </div>
          ))}
          <Button size="sm" variant="ghost" icon={Plus} className="self-start" onClick={() => setDiscounts((prev) => [...prev, '10'])} disabled={discounts.length >= 5}>
            Stack another discount
          </Button>
          <NumField label="Sales tax" value={tax} onChange={setTax} suffix="%" hint="Optional, applied after discounts." />
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label="You pay"
            value={x ? money(num(tax) ? x.withTax : x.final) : '-'}
            copy={x ? (num(tax) ? x.withTax : x.final).toFixed(2) : undefined}
            sub={x && num(tax) ? `${money(x.final)} before tax` : undefined}
          />
          <ResultGrid>
            <ResultCard label="You save" value={x ? money(x.saved) : '-'} />
            <ResultCard label="Effective discount" value={x ? `${(100 * x.effective).toFixed(1)}%` : '-'} sub={discounts.length > 1 ? "Stacked discounts multiply, they don’t add" : undefined} />
          </ResultGrid>
        </>
      }
    />
  );
}

const TIP_PRESETS = [10, 15, 18, 20, 25];
function TipExact() {
  const [bill, setBill] = useState('64.50');
  const [rate, setRate] = useState('18');
  const [people, setPeople] = useState('2');
  const [roundUp, setRoundUp] = useState(false);
  const f = useMemo(() => {
    const b = num(bill), r = num(rate), n = Math.max(1, Math.round(num(people) || 1));
    return Number.isFinite(b) && Number.isFinite(r) ? { ...tipMath(b, r, n, roundUp), n } : null;
  }, [bill, rate, people, roundUp]);
  useToolStatus(f ? `${money(f.perPerson)} per person` : 'Enter the bill');
  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Bill amount" value={bill} onChange={setBill} />
          <Field label="Tip">
            <div className="flex flex-wrap gap-2">
              {TIP_PRESETS.map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={num(rate) === v}
                  onClick={() => setRate(String(v))}
                  className={cn('chip', num(rate) === v && 'chip-on')}
                >
                  {v}%
                </button>
              ))}
            </div>
          </Field>
          <NumField label="Custom tip" value={rate} onChange={setRate} suffix="%" />
          <NumField label="People" value={people} onChange={setPeople} />
          <Switch label="Round each share up to a whole amount" checked={roundUp} onChange={setRoundUp} />
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label={f && f.n > 1 ? 'Each person pays' : 'Total'}
            value={f ? money(f.n > 1 ? f.perPerson : f.total) : '-'}
            copy={f ? (f.n > 1 ? f.perPerson : f.total).toFixed(2) : undefined}
          />
          <ResultGrid>
            <ResultCard label="Tip" value={f ? money(f.tip) : '-'} />
            <ResultCard label="Total with tip" value={f ? money(f.total) : '-'} />
          </ResultGrid>
        </>
      }
    />
  );
}

function AspectRatioExact() {
  const [a, setA] = useState('1920');
  const [b, setB] = useState('1080');
  const [c, setC] = useState('1280');
  const [d, setD] = useState('');
  const p = useMemo(() => {
    const x = num(a), y = num(b);
    if (!Number.isFinite(x) || !Number.isFinite(y) || x === 0 || y === 0) return null;
    const [sa, sb] = simplifyRatio(x, y);
    const cv = num(c), dv = num(d);
    const solved = Number.isFinite(cv) && !Number.isFinite(dv) ? { key: 'd', v: (cv * y) / x } : !Number.isFinite(cv) && Number.isFinite(dv) ? { key: 'c', v: (dv * x) / y } : null;
    return { sa, sb, decimal: x / y, solved };
  }, [a, b, c, d]);
  useToolStatus(p ? `${p.sa}:${p.sb}` : 'Enter two non-zero numbers');
  return (
    <CalcLayout
      inputs={
        <>
          <p className="label">A : B</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="A" value={a} onChange={setA} />
            <NumField label="B" value={b} onChange={setB} />
          </div>
          <p className="label mt-2">= C : D, leave one blank to solve</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="C" value={c} onChange={setC} placeholder="?" />
            <NumField label="D" value={d} onChange={setD} placeholder="?" />
          </div>
        </>
      }
      results={
        <>
          <ResultCard primary label="Simplified ratio" value={p ? `${p.sa} : ${p.sb}` : '-'} copy={p ? `${p.sa}:${p.sb}` : undefined} />
          <ResultGrid>
            <ResultCard label="As a decimal" value={p ? fmt(p.decimal, 6) : '-'} sub={p ? `1 : ${fmt(1 / p.decimal, 6)}` : undefined} />
            <ResultCard
              label={p?.solved ? `Solved ${p.solved.key.toUpperCase()}` : 'Proportion'}
              value={p?.solved ? fmt(p.solved.v, 6) : '-'}
              sub={p?.solved ? undefined : 'Leave C or D empty to solve for it'}
              copy={p?.solved ? String(p.solved.v) : undefined}
            />
          </ResultGrid>
        </>
      }
    />
  );
}

const COMPOUND_OPTIONS = [
  { value: '1', label: 'Yearly' },
  { value: '4', label: 'Quarterly' },
  { value: '12', label: 'Monthly' },
  { value: '365', label: 'Daily' },
];
function CompoundInterestExact() {
  const [principal, setPrincipal] = useState('10000');
  const [rate, setRate] = useState('7');
  const [years, setYears] = useState('20');
  const [monthly, setMonthly] = useState('200');
  const [periods, setPeriods] = useState('12');
  const g = useMemo(() => {
    const p = num(principal), r = num(rate), y = num(years), m = num(monthly) || 0;
    if (![p, r, y].every(Number.isFinite) || y <= 0 || y > 100) return null;
    return compoundInterest({ principal: p, rate: r, years: y, periodsPerYear: Number(periods), monthly: m });
  }, [principal, rate, years, monthly, periods]);
  useToolStatus(g ? `Final balance ${money(g.final)}` : 'Enter amounts to calculate');
  const multiple = g && g.contributed > 0 ? g.final / g.contributed : 0;
  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Starting amount" value={principal} onChange={setPrincipal} />
          <NumField label="Annual interest rate" value={rate} onChange={setRate} suffix="%" />
          <NumField label="Years" value={years} onChange={setYears} suffix="years" />
          <NumField label="Monthly contribution" value={monthly} onChange={setMonthly} />
          <Field label="Compounding">
            <SegmentedControl label="Compounding" value={periods} onChange={setPeriods} options={COMPOUND_OPTIONS} />
          </Field>
        </>
      }
      results={
        <>
          <ResultCard primary label="Final balance" value={g ? money(g.final) : '-'} copy={g ? g.final.toFixed(2) : undefined} sub={g ? `${multiple.toFixed(2)}× what you put in` : undefined} />
          <ResultGrid>
            <ResultCard label="Total contributed" value={g ? money(g.contributed) : '-'} />
            <ResultCard label="Interest earned" value={g ? money(g.interest) : '-'} />
          </ResultGrid>
          {g && (
            <div className="card p-4" aria-hidden>
              <span className="label">Growth</span>
              <div className="mt-3 flex h-36 items-end gap-[3px]">
                {g.rows.map((row) => {
                  const max = g.rows[g.rows.length - 1].balance || 1;
                  return (
                    <div key={row.year} className="flex h-full flex-1 flex-col justify-end" title={`Year ${row.year}: ${money(row.balance)}`}>
                      <div className="bg-[var(--cat)]" style={{ height: `${(row.interest / max) * 100}%` }} />
                      <div className="bg-[var(--ink)]" style={{ height: `${(row.contributions / max) * 100}%` }} />
                    </div>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-4 text-2xs text-secondary">
                <span className="flex items-center gap-1.5"><span className="size-2.5 bg-[var(--ink)]" /> Contributions</span>
                <span className="flex items-center gap-1.5"><span className="size-2.5 border border-[var(--edge)] bg-[var(--cat)]" /> Interest</span>
              </div>
            </div>
          )}
        </>
      }
      below={g && (
        <MiniTable
          columns={['Year', 'Balance', 'Contributed', 'Interest']}
          rows={g.rows.map((r) => [String(r.year), money(r.balance), money(r.contributions), money(r.interest)])}
          numeric={[0, 1, 2, 3]}
          caption="Year-by-year balance"
        />
      )}
    />
  );
}

type DurationEntry = { sign: 1 | -1; text: string };
function TimeCalculatorExact() {
  const [entries, setEntries] = useState<DurationEntry[]>([{ sign: 1, text: '1:45:00' }, { sign: 1, text: '2h 20m' }, { sign: -1, text: '35m' }]);
  const m = useMemo(() => {
    let total = 0, bad = 0;
    for (const e of entries) {
      const sec = parseDuration(e.text);
      if (e.text.trim() && !Number.isFinite(sec)) bad++;
      else if (Number.isFinite(sec)) total += e.sign * sec;
    }
    return { total, bad };
  }, [entries]);
  useToolStatus(m.bad ? `${m.bad} entr${m.bad === 1 ? 'y' : 'ies'} couldn’t be read` : `Total ${formatHms(m.total)}`);
  const patch = (index: number, p: Partial<DurationEntry>) => setEntries((prev) => prev.map((e, i) => (i === index ? { ...e, ...p } : e)));
  return (
    <CalcLayout
      inputs={
        <>
          <p className="text-xs text-secondary">Enter durations as 1:30:00, 1:30 (min:sec), 1h 30m 10s, 2d, or a plain number of minutes.</p>
          <ul className="flex flex-col gap-2">
            {entries.map((e, i) => {
              const valid = !e.text.trim() || Number.isFinite(parseDuration(e.text));
              return (
                <li key={i} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => patch(i, { sign: e.sign === 1 ? -1 : 1 })}
                    aria-label={e.sign === 1 ? 'Add (click to subtract)' : 'Subtract (click to add)'}
                    className={cn('chip w-10 justify-center font-mono text-base', e.sign === -1 && 'chip-on')}
                  >
                    {e.sign === 1 ? '+' : '−'}
                  </button>
                  <Input aria-label={`Duration ${i + 1}`} value={e.text} onChange={(ev) => patch(i, { text: ev.target.value })} aria-invalid={!valid} className="h-10 flex-1 font-mono text-[15px]" />
                  <IconButton icon={X} label="Remove" onClick={() => setEntries((prev) => prev.filter((_, j) => j !== i))} disabled={entries.length <= 1} />
                </li>
              );
            })}
          </ul>
          <Button size="sm" variant="ghost" icon={Plus} className="self-start" onClick={() => setEntries((prev) => [...prev, { sign: 1, text: '' }])}>
            Add duration
          </Button>
        </>
      }
      results={
        <>
          <ResultCard primary label="Total" value={formatHms(m.total)} copy={formatHms(m.total)} sub="hours : minutes : seconds" />
          <ResultGrid>
            <ResultCard label="In hours" value={fmt(m.total / 3600, 4)} />
            <ResultCard label="In minutes" value={fmt(m.total / 60, 2)} />
            <ResultCard label="In seconds" value={fmt(m.total, 0)} />
            <ResultCard label="In days" value={fmt(m.total / 86400, 4)} />
          </ResultGrid>
        </>
      }
    />
  );
}

function DpiExact({ mode: initialMode = 'print' }: { mode?: 'print' | 'resolution' }) {
  const [mode, setMode] = useState<'print' | 'resolution'>(initialMode);
  const [width, setWidth] = useState('3000');
  const [height, setHeight] = useState('2000');
  const [dpi, setDpi] = useState('300');
  const [diagonal, setDiagonal] = useState('27');
  const b = useMemo(() => {
    const w = num(width), h = num(height);
    if (!(w > 0 && h > 0)) return null;
    const d = num(dpi);
    const [rw, rh] = simplifyRatio(w, h);
    return {
      mp: (w * h) / 1e6,
      ratio: rw <= 100 && rh <= 100 ? `${rw}:${rh}` : `${fmt(w / h, 3)}:1`,
      print: d > 0 ? { w: printSize(w, d), h: printSize(h, d) } : null,
      density: num(diagonal) > 0 ? ppi(w, h, num(diagonal)) : NaN,
    };
  }, [width, height, dpi, diagonal]);
  useToolStatus(b ? `${fmt(b.mp, 1)} MP · ${b.ratio}` : 'Enter pixel dimensions');
  return (
    <CalcLayout
      inputs={
        <>
          <SegmentedControl label="Mode" value={mode} onChange={setMode} options={[{ value: 'print', label: 'Print size' }, { value: 'resolution', label: 'Screen resolution' }]} />
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Width" value={width} onChange={setWidth} suffix="px" />
            <NumField label="Height" value={height} onChange={setHeight} suffix="px" />
          </div>
          {mode === 'print' ? (
            <NumField label="Print resolution" value={dpi} onChange={setDpi} suffix="DPI" hint="300 DPI for photo prints, 150 for posters viewed from afar." />
          ) : (
            <NumField label="Diagonal" value={diagonal} onChange={setDiagonal} suffix="inches" />
          )}
        </>
      }
      results={mode === 'print' ? (
        <>
          <ResultCard primary label="Print size" value={b?.print ? `${fmt(b.print.w.inches, 2)} × ${fmt(b.print.h.inches, 2)} in` : '-'} sub={b?.print ? `${fmt(b.print.w.cm, 1)} × ${fmt(b.print.h.cm, 1)} cm` : undefined} />
          <ResultGrid>
            <ResultCard label="Megapixels" value={b ? fmt(b.mp, 2) : '-'} />
            <ResultCard label="Aspect ratio" value={b?.ratio ?? '-'} />
            <ResultCard label="Max at 300 DPI" value={b ? `${fmt(num(width) / 300, 1)} × ${fmt(num(height) / 300, 1)} in` : '-'} />
            <ResultCard label="Max at 150 DPI" value={b ? `${fmt(num(width) / 150, 1)} × ${fmt(num(height) / 150, 1)} in` : '-'} />
          </ResultGrid>
        </>
      ) : (
        <>
          <ResultCard
            primary
            label="Pixel density"
            value={b && Number.isFinite(b.density) ? `${fmt(b.density, 1)} PPI` : '-'}
            sub={b && b.density > 0 ? `Dot pitch ${fmt(25.4 / b.density, 3)} mm` : undefined}
          />
          <ResultGrid>
            <ResultCard label="Megapixels" value={b ? fmt(b.mp, 2) : '-'} />
            <ResultCard label="Aspect ratio" value={b?.ratio ?? '-'} />
          </ResultGrid>
        </>
      )}
    />
  );
}

function LoanExact({ label = 'Monthly payment' }: { label?: string }) {
  const [amount, setAmount] = useState('250000');
  const [rate, setRate] = useState('6.5');
  const [term, setTerm] = useState('30');
  const [unit, setUnit] = useState('years');
  const [extra, setExtra] = useState('0');
  const N = useMemo(() => {
    const p = num(amount), r = num(rate), t = num(term);
    if (![p, r, t].every(Number.isFinite) || p <= 0 || t <= 0) return null;
    const months = unit === 'years' ? 12 * t : t;
    if (months > 1200) return null;
    return { ...loan(p, r, months, num(extra) || 0), base: loan(p, r, months), months };
  }, [amount, rate, term, unit, extra]);
  useToolStatus(N ? `${label} ${money(N.payment)}` : 'Enter loan details');
  const saved = N ? N.base.totalInterest - N.totalInterest : 0;
  const toCsv = () => {
    if (!N) return;
    downloadText(
      ['Month,Payment,Principal,Interest,Balance', ...N.schedule.map((r) => [r.month, r.payment.toFixed(2), r.principal.toFixed(2), r.interest.toFixed(2), r.balance.toFixed(2)].join(','))].join('\n'),
      'amortization.csv', 'text/csv',
    );
  };
  return (
    <CalcLayout
      inputs={
        <>
          <NumField label="Loan amount" value={amount} onChange={setAmount} />
          <NumField label="Annual interest rate" value={rate} onChange={setRate} suffix="%" />
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <NumField label="Term" value={term} onChange={setTerm} />
            <SegmentedControl label="Term unit" value={unit} onChange={setUnit} options={[{ value: 'years', label: 'Years' }, { value: 'months', label: 'Months' }]} />
          </div>
          <NumField label="Extra monthly payment" value={extra} onChange={setExtra} hint="Optional. Pays the loan off sooner." />
        </>
      }
      results={
        <>
          <ResultCard
            primary
            label={label === 'EMI' ? 'EMI (monthly installment)' : 'Monthly payment'}
            value={N ? money(N.payment) : '-'}
            copy={N ? N.payment.toFixed(2) : undefined}
            sub={N && num(extra) > 0 ? `${money(N.payment + (num(extra) || 0))} with the extra payment` : undefined}
          />
          <ResultGrid>
            <ResultCard label="Total interest" value={N ? money(N.totalInterest) : '-'} />
            <ResultCard label="Total paid" value={N ? money(N.totalPaid) : '-'} />
            {N && num(extra) > 0 && (
              <>
                <ResultCard label="Paid off in" value={`${Math.floor(N.schedule.length / 12)}y ${N.schedule.length % 12}m`} sub={`instead of ${Math.floor(N.months / 12)}y ${N.months % 12}m`} />
                <ResultCard label="Interest saved" value={money(saved)} />
              </>
            )}
          </ResultGrid>
          {N && (
            <div className="card p-4" aria-hidden>
              <span className="label">Principal vs interest</span>
              <div className="mt-3 flex h-6 overflow-hidden border border-[var(--edge)]">
                <div className="bg-[var(--ink)]" style={{ width: `${(num(amount) / N.totalPaid) * 100}%` }} />
                <div className="flex-1 bg-[var(--cat)]" />
              </div>
              <div className="mt-2 flex justify-between text-2xs text-secondary">
                <span>Principal {Math.round((num(amount) / N.totalPaid) * 100)}%</span>
                <span>Interest {Math.round((N.totalInterest / N.totalPaid) * 100)}%</span>
              </div>
            </div>
          )}
        </>
      }
      below={N && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center">
            <h2 className="label">Amortization schedule</h2>
            <Button size="sm" variant="ghost" icon={Download} className="ml-auto" onClick={toCsv}>CSV</Button>
          </div>
          <MiniTable
            columns={['Month', 'Payment', 'Principal', 'Interest', 'Balance']}
            rows={N.schedule.map((r) => [String(r.month), money(r.payment), money(r.principal), money(r.interest), money(r.balance)])}
            numeric={[0, 1, 2, 3, 4]}
            caption="Amortization schedule"
          />
        </div>
      )}
    />
  );
}

function formatFormulaResult(item: { value: unknown; format?: string }): string {
  const v = item.value;
  if (typeof v === 'string') return v;
  if (!Number.isFinite(v)) return '-';
  const n = v as number;
  switch (item.format) {
    case 'money': return money(n);
    case 'percent': return `${fmt(n, 2)}%`;
    case 'int': return Math.round(n).toLocaleString();
    case 'multiple': return `${fmt(n, 2)}×`;
    default: return fmt(n, 6);
  }
}

export function FormulaCalc({ formula }: { formula: string }) {
  const { slug } = useParams();
  const def = (FORMULAS as Record<string, any>)[formula] ?? FORMULAS['simple-interest'];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(def.inputs.map((i: any) => [i.key, i.default])),
  );
  const out = useMemo(() => {
    const args: Record<string, unknown> = {};
    for (const field of def.inputs) {
      const raw = values[field.key] ?? '';
      args[field.key] = field.type === 'list' ? parseList(raw) : field.type === 'select' || field.type === 'text' ? raw : num(raw);
    }
    return def.compute(args);
  }, [def, values]);
  const error = typeof out === 'string' ? out : null;
  const rows: any[] = typeof out === 'string' ? [] : out;
  useToolStatus(error ? { text: error, tone: 'error' } : rows[0] ? `${rows[0].label}: ${formatFormulaResult(rows[0])}` : '');
  const set = (key: string, value: string) => setValues((prev) => ({ ...prev, [key]: value }));
  const [primary, ...more] = rows;
  return (
    <CalcLayout
      inputs={
        <>
          {def.inputs.map((field: any) =>
            field.type === 'select' ? (
              <Field key={field.key} label={field.label}>
                {(id) => (
                  <Select id={id} value={values[field.key]} onChange={(e) => set(field.key, e.target.value)}>
                    {field.options.map((o: any) => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </Select>
                )}
              </Field>
            ) : field.type === 'list' ? (
              <Field key={field.key} label={field.label} hint={field.hint}>
                {(id) => <Textarea id={id} rows={3} mono value={values[field.key]} onChange={(e) => set(field.key, e.target.value)} />}
              </Field>
            ) : field.type === 'text' ? (
              <Field key={field.key} label={field.label} hint={field.hint}>
                {(id) => <input id={id} value={values[field.key]} onChange={(e) => set(field.key, e.target.value)} className="field h-10 w-full rounded-md px-2.5 font-mono text-[15px]" />}
              </Field>
            ) : (
              <NumField key={field.key} label={field.label} value={values[field.key]} onChange={(v) => set(field.key, v)} prefix={field.prefix} suffix={field.suffix} hint={field.hint} />
            ),
          )}
          {def.explain && <p className="border-t border-[var(--edge)] pt-3 font-mono text-[12px] font-semibold">{def.explain}</p>}
        </>
      }
      results={error ? (
        <div className="card p-5" role="alert">
          <span className="label">{toolBySlug[slug ?? '']?.name ?? toolBySlug[formula]?.name ?? 'Result'}</span>
          <p className="mt-2 text-[16px] font-bold">{error}</p>
        </div>
      ) : (
        <>
          {primary && <ResultCard primary label={primary.label} value={formatFormulaResult(primary)} sub={primary.sub} copy={typeof primary.value === 'number' ? String(primary.value) : primary.value} />}
          {more.length > 0 && (
            <ResultGrid>
              {more.map((r) => <ResultCard key={r.label} label={r.label} value={formatFormulaResult(r)} sub={r.sub} copy={typeof r.value === 'number' ? String(r.value) : r.value} />)}
            </ResultGrid>
          )}
        </>
      )}
    />
  );
}

const isoDate = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const parseIsoDate = (s: string) => {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const longDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
function DateCalcExact({ mode: initialMode = 'between', days: initialDays = '90' }: { mode?: 'between' | 'add'; days?: string }) {
  const [mode, setMode] = useState<'between' | 'add'>(initialMode);
  const [start, setStart] = useState(() => isoDate(new Date()));
  const [end, setEnd] = useState(() => isoDate(addDaysMath(new Date(), 100)));
  const [daysStr, setDaysStr] = useState(initialDays);
  const diff = useMemo(() => {
    const a = parseIsoDate(start), b = parseIsoDate(end);
    return a && b ? dateDiff(a, b) : null;
  }, [start, end]);
  const resulting = useMemo(() => {
    const a = parseIsoDate(start), n = num(daysStr);
    return a && Number.isFinite(n) ? addDaysMath(a, Math.round(n)) : null;
  }, [start, daysStr]);
  useToolStatus(mode === 'between' ? (diff ? `${diff.totalDays} days` : 'Pick two dates') : resulting ? longDate(resulting) : 'Pick a date');
  return (
    <CalcLayout
      inputs={
        <>
          <SegmentedControl label="Mode" value={mode} onChange={setMode} options={[{ value: 'between', label: 'Days between' }, { value: 'add', label: 'Add / subtract days' }]} />
          <Field label={mode === 'between' ? 'Start date' : 'Date'}>
            {(id) => <Input id={id} type="date" value={start} onChange={(e) => setStart(e.target.value)} className="h-10 font-mono" />}
          </Field>
          {mode === 'between' ? (
            <Field label="End date">
              {(id) => <Input id={id} type="date" value={end} onChange={(e) => setEnd(e.target.value)} className="h-10 font-mono" />}
            </Field>
          ) : (
            <NumField label="Days to add" value={daysStr} onChange={setDaysStr} hint="Use a negative number to go back in time." />
          )}
        </>
      }
      results={mode === 'between' ? (
        <>
          <ResultCard primary label="Difference" value={diff ? `${diff.years ? `${diff.years}y ` : ''}${diff.months ? `${diff.months}m ` : ''}${diff.days}d` : '-'} sub={diff && diff.sign < 0 ? 'End date is before start date' : undefined} />
          <ResultGrid>
            <ResultCard label="Total days" value={diff ? fmt(diff.totalDays, 0) : '-'} copy={diff ? String(diff.totalDays) : undefined} />
            <ResultCard label="Weeks" value={diff ? fmt(diff.weeks, 2) : '-'} />
            <ResultCard label="Business days" value={diff ? fmt(diff.business, 0) : '-'} sub="Mon–Fri, excluding the end date; holidays not counted" />
            <ResultCard label="Hours" value={diff ? fmt(24 * diff.totalDays, 0) : '-'} />
          </ResultGrid>
        </>
      ) : (
        <ResultCard primary label="Resulting date" value={resulting ? isoDate(resulting) : '-'} sub={resulting ? longDate(resulting) : undefined} copy={resulting ? isoDate(resulting) : undefined} />
      )}
    />
  );
}

function isoWeekInfo(d: Date) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const jan1 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return { year: t.getUTCFullYear(), week: Math.ceil(((t.getTime() - jan1.getTime()) / 864e5 + 1) / 7), day };
}
function ordinal(d: Date) {
  return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5);
}
const localDateTime = (d: Date) => `${isoDate(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
function useNow(interval = 1000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), interval);
    return () => clearInterval(id);
  }, [interval]);
  return now;
}
function splitSeconds(ms: number) {
  const totalSeconds = Math.floor(Math.abs(ms) / 1000);
  let t = totalSeconds;
  const days = Math.floor(t / 86400); t -= 86400 * days;
  const hours = Math.floor(t / 3600); t -= 3600 * hours;
  const minutes = Math.floor(t / 60);
  return { negative: ms < 0, days, hours, minutes, seconds: t - 60 * minutes, totalSeconds };
}
function formatDuration(seconds: number) {
  const x = splitSeconds(seconds * 1000);
  const parts = [x.days && `${x.days}d`, x.hours && `${x.hours}h`, x.minutes && `${x.minutes}m`, (x.seconds || !x.totalSeconds) && `${x.seconds}s`].filter(Boolean);
  return (x.negative ? '−' : '') + parts.join(' ');
}
function formatIsoDuration(seconds: number) {
  const x = splitSeconds(seconds * 1000);
  const hms = `${x.hours ? `${x.hours}H` : ''}${x.minutes ? `${x.minutes}M` : ''}${x.seconds ? `${x.seconds}S` : ''}`;
  return `${x.negative ? '-' : ''}P${x.days ? `${x.days}D` : ''}${hms ? `T${hms}` : !x.days ? 'T0S' : ''}`;
}
function relativeFormat(target: Date, now: Date) {
  const seconds = (target.getTime() - now.getTime()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  for (const [unit, size] of [['year', 31536e3], ['month', 2592e3], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1]] as const) {
    if (Math.abs(seconds) >= size || unit === 'second') return rtf.format(Math.round(seconds / size), unit);
  }
  return '';
}
function businessDays(a: Date, b: Date, holidays = new Set<string>(), weekend = [0, 6]) {
  const [from, to] = a <= b ? [a, b] : [b, a];
  let count = 0;
  for (const d = new Date(from); d < to; d.setDate(d.getDate() + 1)) {
    if (!weekend.includes(d.getDay()) && !holidays.has(isoDate(d))) count++;
  }
  return a <= b ? count : -count;
}
function addWorkingDays(start: Date, offset: number, holidays = new Set<string>(), weekend = [0, 6]) {
  const d = new Date(start);
  const step = offset < 0 ? -1 : 1;
  let left = Math.abs(offset);
  while (left > 0) {
    d.setDate(d.getDate() + step);
    if (!weekend.includes(d.getDay()) && !holidays.has(isoDate(d))) left--;
  }
  return d;
}

function WeekNumberExact() {
  const [dateStr, setDateStr] = useState(() => isoDate(new Date()));
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [week, setWeek] = useState('1');
  const date = parseIsoDate(dateStr);
  const info = date ? isoWeekInfo(date) : null;
  const wDate = (y = Number(year), w = Number(week)) => {
    const jan4 = new Date(y, 0, 4);
    const dow = jan4.getDay() || 7;
    return new Date(y, 0, 4 - dow + 1 + (w - 1) * 7);
  };
  useToolStatus(info ? `ISO week ${info.week} of ${info.year}` : { text: 'Pick a date', tone: 'error' });
  return (
    <CalcLayout
      inputs={
        <>
          <Field label="Date">{(id) => <Input id={id} type="date" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="h-10 font-mono" />}</Field>
          <p className="label pt-2">Week → dates</p>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Year" value={year} onChange={setYear} />
            <NumField label="Week" value={week} onChange={setWeek} />
          </div>
        </>
      }
      results={info && date && (
        <>
          <ResultCard primary label="ISO week" value={`W${String(info.week).padStart(2, '0')}`} sub={`${info.year}-W${String(info.week).padStart(2, '0')}-${info.day}`} copy={`${info.year}-W${String(info.week).padStart(2, '0')}`} />
          <ResultGrid>
            <ResultCard label="Day of year" value={String(ordinal(date))} sub={`of ${new Date(date.getFullYear(), 1, 29).getMonth() === 1 ? 366 : 365}`} />
            <ResultCard label="Weeks in ISO year" value={String(isoWeekInfo(new Date(info.year, 11, 28)).week)} />
            <ResultCard label="Quarter" value={`Q${Math.floor(date.getMonth() / 3) + 1}`} />
            <ResultCard
              label={`Week ${week} of ${year}`}
              value={(() => { const d = wDate(); return Number.isFinite(d.getTime()) ? `${d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${new Date(d.getTime() + 5184e5).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}` : '-'; })()}
              sub="Monday to Sunday"
            />
          </ResultGrid>
        </>
      )}
    />
  );
}

function Iso8601Exact() {
  const [value, setValue] = useState(() => localDateTime(new Date()));
  const date = new Date(value);
  const valid = Number.isFinite(date.getTime());
  const offset = -date.getTimezoneOffset();
  const tz = `${offset >= 0 ? '+' : '−'}${String(Math.floor(Math.abs(offset) / 60)).padStart(2, '0')}:${String(Math.abs(offset) % 60).padStart(2, '0')}`;
  useToolStatus(valid ? date.toISOString() : { text: 'Enter a date and time', tone: 'error' });
  const rows: Array<[string, string]> = valid ? [
    ['ISO 8601 (UTC)', date.toISOString()],
    ['ISO 8601 (local offset)', `${localDateTime(date)}:${String(date.getSeconds()).padStart(2, '0')}${tz.replace('−', '-')}`],
    ['Date only', isoDate(date)],
    ['ISO week date', `${isoWeekInfo(date).year}-W${String(isoWeekInfo(date).week).padStart(2, '0')}-${isoWeekInfo(date).day}`],
    ['Ordinal date', `${date.getFullYear()}-${String(ordinal(date)).padStart(3, '0')}`],
    ['RFC 2822 / HTTP', date.toUTCString()],
    ['Unix seconds', String(Math.floor(date.getTime() / 1000))],
    ['Unix milliseconds', String(date.getTime())],
    ['Locale', date.toLocaleString()],
  ] : [];
  return (
    <CalcLayout
      inputs={<Field label="Date and time (local)">{(id) => <Input id={id} type="datetime-local" step={1} value={value} onChange={(e) => setValue(e.target.value)} className="h-10 font-mono" />}</Field>}
      results={<ResultGrid>{rows.map(([label, val], i) => <ResultCard key={label} primary={i === 0} label={label} value={<span className="font-mono text-[15px] break-all">{val}</span>} copy={val} />)}</ResultGrid>}
    />
  );
}

function RelativeTimeExact() {
  const now = useNow(10000);
  const [value, setValue] = useState(() => localDateTime(new Date(Date.now() - 2592e5)));
  const date = new Date(value);
  const valid = Number.isFinite(date.getTime());
  const x = splitSeconds(date.getTime() - now.getTime());
  useToolStatus(valid ? relativeFormat(date, now) : { text: 'Pick a date', tone: 'error' });
  return (
    <CalcLayout
      inputs={<Field label="Date and time">{(id) => <Input id={id} type="datetime-local" value={value} onChange={(e) => setValue(e.target.value)} className="h-10 font-mono" />}</Field>}
      results={valid && (
        <>
          <ResultCard primary label="Relative to now" value={relativeFormat(date, now)} copy={relativeFormat(date, now)} />
          <ResultGrid>
            <ResultCard label="Exact difference" value={formatDuration(x.totalSeconds * (x.negative ? -1 : 1))} />
            <ResultCard label="Total hours" value={(x.totalSeconds / 3600).toFixed(1)} />
          </ResultGrid>
        </>
      )}
    />
  );
}

function CountdownExact() {
  const now = useNow(1000);
  const [dateStr, setDateStr] = useState(() => `${new Date().getFullYear() + 1}-01-01T00:00`);
  const [event, setEvent] = useState('New Year');
  const date = new Date(dateStr);
  const x = splitSeconds(date.getTime() - now.getTime());
  useToolStatus(Number.isFinite(date.getTime()) ? `${x.negative ? 'Since' : 'Until'} ${event || 'the date'}: ${x.days}d ${x.hours}h ${x.minutes}m` : '');
  const longDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return (
    <CalcLayout
      inputs={
        <>
          <Field label="Event">{(id) => <Input id={id} value={event} onChange={(e) => setEvent(e.target.value)} />}</Field>
          <Field label="Date and time">{(id) => <Input id={id} type="datetime-local" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="h-10 font-mono" />}</Field>
        </>
      }
      results={Number.isFinite(date.getTime()) && (
        <>
          <div className="card card-accent p-5" aria-live="off">
            <span className="label">{x.negative ? `Since ${event}` : `Until ${event}`}</span>
            <div className="mt-2 grid grid-cols-4 gap-2 text-center">
              {[[x.days, 'days'], [x.hours, 'hours'], [x.minutes, 'minutes'], [x.seconds, 'seconds']].map(([v, lbl]) => (
                <div key={lbl as string} className="rounded-md border-2 border-[#111] bg-white p-2">
                  <div className="font-mono text-[34px] leading-none font-black tabular-nums">{v}</div>
                  <div className="label mt-1">{lbl}</div>
                </div>
              ))}
            </div>
          </div>
          <ResultGrid>
            <ResultCard label="Date" value={longDate(date)} />
            <ResultCard label="Working days left" value={x.negative ? '-' : String(businessDays(now, date))} sub="Mon–Fri" />
          </ResultGrid>
        </>
      )}
    />
  );
}

function parseFlexibleDuration(raw: string): number | null {
  const t = raw.trim();
  const iso = t.match(/^P(?:(\d+)D)?(?:T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?)?$/i);
  if (iso && t.length > 1) return (Number(iso[1]) || 0) * 86400 + (Number(iso[2]) || 0) * 3600 + (Number(iso[3]) || 0) * 60 + Number(iso[4] || 0);
  const colon = t.match(/^(-)?(\d+):(\d{1,2})(?::(\d{1,2}(?:\.\d+)?))?$/);
  if (colon) return (colon[1] ? -1 : 1) * (3600 * Number(colon[2]) + 60 * Number(colon[3]) + Number(colon[4] || 0));
  const parts = [...t.matchAll(/(\d+(?:\.\d+)?)\s*(d|days?|h|hrs?|hours?|m|mins?|minutes?|s|secs?|seconds?|w|weeks?)\b/gi)];
  if (parts.length && parts.map((p) => p[0]).join('').replace(/\s/g, '').length === t.replace(/[\s,]|and/g, '').length) {
    const mult: Record<string, number> = { w: 604800, d: 86400, h: 3600, m: 60, s: 1 };
    return parts.reduce<number>((acc, [, val, unit]) => acc + Number(val) * (mult[unit[0].toLowerCase()] ?? 0), 0);
  }
  return null;
}

function DurationCalcExact() {
  const [vals, setVals] = useState(['1h 45m', '2:20:00', '']);
  const parsed = vals.map((v) => (v.trim() ? parseFlexibleDuration(v) : 0));
  const bad = parsed.some((v) => v === null);
  const total = parsed.reduce<number>((acc, v) => acc + (v ?? 0), 0);
  useToolStatus(bad ? { text: 'Use formats like 1h 30m, 90m, 1:30:00 or PT1H30M', tone: 'error' } : `Total ${formatDuration(total)}`);
  return (
    <CalcLayout
      inputs={vals.map((v, i) => (
        <Field key={i} label={`Duration ${i + 1}`} hint={i === 0 ? '1h 30m · 90m · 1:30:00 · PT1H30M · 2d 4h' : undefined}>
          {(id) => <Input id={id} value={v} onChange={(e) => setVals((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))} className="font-mono" />}
        </Field>
      ))}
      results={!bad && (
        <>
          <ResultCard primary label="Total" value={formatDuration(total)} copy={formatDuration(total)} />
          <ResultGrid>
            <ResultCard label="ISO 8601" value={formatIsoDuration(total)} copy={formatIsoDuration(total)} />
            <ResultCard label="Clock" value={`${Math.floor(total / 3600)}:${String(Math.floor((total % 3600) / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`} />
            <ResultCard label="Hours (decimal)" value={(total / 3600).toFixed(2)} />
            <ResultCard label="Minutes" value={(total / 60).toLocaleString()} />
          </ResultGrid>
        </>
      )}
    />
  );
}

function WorkingDaysExact() {
  const [from, setFrom] = useState(() => isoDate(new Date()));
  const [to, setTo] = useState(() => isoDate(new Date(Date.now() + 2592e6)));
  const [days, setDays] = useState('10');
  const [holidays, setHolidays] = useState('');
  const holidaySet = useMemo(() => new Set(holidays.split(/[\s,]+/).filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))), [holidays]);
  const a = parseIsoDate(from), b = parseIsoDate(to);
  const count = a && b ? businessDays(a, new Date(b.getTime() + 864e5), holidaySet) : null;
  const shifted = a && Number.isFinite(Number(days)) ? addWorkingDays(a, Math.round(Number(days)), holidaySet) : null;
  useToolStatus(count !== null ? `${count} working days (inclusive)` : { text: 'Pick two dates', tone: 'error' });
  const longDate = (d: Date) => d.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  return (
    <CalcLayout
      inputs={
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">{(id) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="h-10 font-mono" />}</Field>
            <Field label="To (inclusive)">{(id) => <Input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} className="h-10 font-mono" />}</Field>
          </div>
          <NumField label="Add working days to “From”" value={days} onChange={setDays} hint="Negative to go back" />
          <Field label="Holidays to skip (optional)" hint="YYYY-MM-DD, separated by spaces or commas">
            {(id) => <Textarea id={id} rows={2} mono value={holidays} onChange={(e) => setHolidays(e.target.value)} placeholder="2025-12-25 2026-01-01" />}
          </Field>
        </>
      }
      results={count !== null && a && b && (
        <>
          <ResultCard primary label="Working days" value={String(count)} sub={`Mon–Fri${holidaySet.size ? `, minus ${holidaySet.size} holiday${holidaySet.size === 1 ? '' : 's'}` : ''}`} copy={String(count)} />
          <ResultGrid>
            <ResultCard label="Calendar days" value={String(Math.round((b.getTime() - a.getTime()) / 864e5) + 1)} />
            <ResultCard label="Weekend days" value={String(Math.round((b.getTime() - a.getTime()) / 864e5) + 1 - businessDays(a, new Date(b.getTime() + 864e5)))} />
            {shifted && <ResultCard label={`${days} working days after ${from}`} value={longDate(shifted)} copy={isoDate(shifted)} />}
          </ResultGrid>
        </>
      )}
    />
  );
}

export const utilitiesExactTools: Record<string, ComponentType> = {
  'cagr-calculator': CagrExact,
  'discount-calculator': DiscountExact,
  'tip-calculator': TipExact,
  'split-bill': TipExact,
  'ratio-calculator': AspectRatioExact,
  'proportion-calculator': AspectRatioExact,
  'compound-interest': CompoundInterestExact,
  'time-calculator': TimeCalculatorExact,
  'dpi-calculator': () => <DpiExact mode="print" />,
  'resolution-calculator': () => <DpiExact mode="resolution" />,
  'loan-calculator': () => <LoanExact />,
  'mortgage-calculator': () => <LoanExact />,
  'emi-calculator': () => <LoanExact label="EMI" />,
  'simple-interest': () => <FormulaCalc formula="simple-interest" />,
  'unit-price': () => <FormulaCalc formula="unit-price" />,
  'savings-goal': () => <FormulaCalc formula="savings-goal" />,
  'rule-of-72': () => <FormulaCalc formula="rule-of-72" />,
  'weighted-average': () => <FormulaCalc formula="weighted-average" />,
  'gcd-lcm': () => <FormulaCalc formula="gcd-lcm" />,
  'fuel-cost-calculator': () => <FormulaCalc formula="fuel-cost" />,
  'electricity-cost-calculator': () => <FormulaCalc formula="electricity-cost" />,
  'pace-calculator': () => <FormulaCalc formula="running-pace" />,
  'date-difference': () => <DateCalcExact mode="between" />,
  'add-days': () => <DateCalcExact mode="add" days="90" />,
  'week-number': WeekNumberExact,
  'iso-8601-formatter': Iso8601Exact,
  'relative-time': RelativeTimeExact,
  'countdown-timer': CountdownExact,
  'duration-calculator': DurationCalcExact,
  'working-days': WorkingDaysExact,
  'sip-calculator': () => <FormulaCalc formula="sip" />,
  'inflation-calculator': () => <FormulaCalc formula="inflation" />,
  'vat-calculator': () => <FormulaCalc formula="vat" />,
  'average-calculator': () => <FormulaCalc formula="average" />,
  'prime-checker': () => <FormulaCalc formula="prime" />,
  'factorial-calculator': () => <FormulaCalc formula="factorial" />,
  'exponent-calculator': () => <FormulaCalc formula="exponent" />,
  'logarithm-calculator': () => <FormulaCalc formula="logarithm" />,
  'modulo-calculator': () => <FormulaCalc formula="modulo" />,
  'quadratic-solver': () => <FormulaCalc formula="quadratic" />,
  'fraction-calculator': () => <FormulaCalc formula="fraction" />,
  'bmi-calculator': () => <FormulaCalc formula="bmi" />,
  'calorie-calculator': () => <FormulaCalc formula="calories" />,
  'age-calculator': () => <FormulaCalc formula="age" />,
};
