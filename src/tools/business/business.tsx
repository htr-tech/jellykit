import { useState, type ComponentType } from 'react';
import { documentLiveTools } from './documents';
import { Check, Copy } from 'lucide-react';
import { Field, Input, Select, ToolPage, cn, copyText, toast, useToolStatus } from '../shared/kit';
import { toolBySlug } from '../../data/catalog';


const money = (x: number) =>
  Number.isFinite(x) ? x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '-';

const pct = (x: number) =>
  Number.isFinite(x) ? `${Number(x.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 })}%` : '-';

const multiple = (x: number) => (Number.isFinite(x) ? `${Number(x.toFixed(2)).toLocaleString('en-US', { maximumFractionDigits: 2 })}×` : '-');

const integer = (x: number) => (Number.isFinite(x) ? Math.ceil(x).toLocaleString('en-US') : '-');

const decimal = (x: number, maxFrac = 6) =>
  Number.isFinite(x) ? Number(x.toFixed(maxFrac)).toLocaleString('en-US', { maximumFractionDigits: maxFrac }) : '-';

const num = (raw: string) => {
  const v = Number.parseFloat(String(raw ?? '').replace(/,/g, ''));
  return Number.isFinite(v) ? v : 0;
};


type FieldSpec = {
  key: string;
  label: string;
  default: string;
  suffix?: string;
  options?: { value: string; label: string }[];
};

type Result = { label: string; value: string; sub?: string; error?: boolean };

type CalcOutput = { primary: Result; more?: Result[]; status: string };

type CalcSpec = {
  fields: FieldSpec[];
  note?: string;
  emptyMsg?: string;
  compute: (v: Record<string, string>) => CalcOutput;
};

const errorOut = (message = 'Enter numbers in every field.'): CalcOutput => ({
  primary: { label: '', value: message, error: true },
  more: [],
  status: message,
});

function ResultCopy({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    const ok = await copyText(text);
    if (ok) {
      setCopied(true);
      toast('Copied to clipboard');
      setTimeout(() => setCopied(false), 1200);
    } else {
      toast('Clipboard access was blocked by the browser', 'error');
    }
  };
  const Icon = copied ? Check : Copy;
  return (
    <button
      type="button"
      aria-label="Copy result"
      title="Copy result"
      onClick={onClick}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] hover:bg-hover active:bg-active"
    >
      <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" />
    </button>
  );
}

function ResultCard({ result, big }: { result: Result; big?: boolean }) {
  if (result.error) {
    return (
      <div className="card p-5" role="alert">
        <span className="label">{result.label}</span>
        <p className="mt-2 text-[16px] font-bold">{result.value}</p>
      </div>
    );
  }
  return (
    <div className={cn('card relative flex flex-col gap-1 p-5', big && 'card-accent')}>
      <span className="label">{result.label}</span>
      <span
        className={cn(
          'font-mono font-bold tracking-tight tabular-nums break-all',
          big ? 'text-[34px] leading-tight md:text-[40px]' : 'text-[22px]',
        )}
      >
        {result.value}
      </span>
      {result.sub && <span className="text-[13px] text-secondary">{result.sub}</span>}
      <span className="absolute top-3 right-3">
        <ResultCopy text={result.value} />
      </span>
    </div>
  );
}

function CalculatorLive({ spec, title }: { spec: CalcSpec; title: string }) {
  const defaults = () => Object.fromEntries(spec.fields.map((f) => [f.key, f.default]));
  const [values, setValues] = useState<Record<string, string>>(defaults);
  const parseNum = (raw: string) => {
    const t = String(raw ?? '').replace(/[\s,_]/g, '');
    return t === '' ? NaN : Number(t);
  };
  const missingOrInvalid = spec.fields.some((f) => {
    if (f.options) return false;
    if (/\(optional\)/i.test(f.label)) return false;
    const raw = String(values[f.key] ?? '').trim().replace(/,/g, '');
    if (!raw) return true;
    return !Number.isFinite(Number(raw));
  });
  const errMsg = spec.emptyMsg ?? 'Enter numbers in every field.';
  const computed = missingOrInvalid
    ? {
        primary: { label: title, value: errMsg, error: true },
        status: errMsg,
      }
    : spec.compute(values);
  const out = computed.primary.error
    ? { ...computed, primary: { ...computed.primary, label: title } }
    : computed;
  useToolStatus(out.primary.error ? { text: out.status, tone: 'error' } : out.status);

  return (
    <ToolPage wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label="Inputs" className="card flex flex-col gap-4 p-5">
          {spec.fields.map((f) =>
            f.options ? (
              <Field key={f.key} label={f.label}>
                {(id) => (
                  <Select id={id} value={values[f.key]} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}>
                    {f.options!.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            ) : (
              <Field key={f.key} label={f.label}>
                {(id) => (
                  <div className="relative">
                    <Input
                      id={id}
                      inputMode="decimal"
                      spellCheck={false}
                      value={values[f.key]}
                      onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                      aria-invalid={'' !== String(values[f.key] ?? '').trim() && Number.isNaN(parseNum(values[f.key]))}
                      className={cn('h-10 w-full font-mono text-[15px] tabular-nums', f.suffix && 'pr-14')}
                    />
                    {f.suffix && (
                      <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">
                        {f.suffix}
                      </span>
                    )}
                  </div>
                )}
              </Field>
            ),
          )}
          {spec.note && (
            <p className="border-t border-[var(--edge)] pt-3 font-mono text-[12px] font-semibold">{spec.note}</p>
          )}
        </section>
        <section aria-label="Results" aria-live="polite" className="flex flex-col gap-3">
          <ResultCard result={out.primary} big />
          {out.more && out.more.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              {out.more.map((r) => (
                <ResultCard key={r.label} result={r} />
              ))}
            </div>
          )}
        </section>
      </div>
    </ToolPage>
  );
}


const CALCULATORS: Record<string, CalcSpec> = {
  'profit-margin': {
    fields: [
      { key: 'cost', label: 'Cost', default: '40' },
      { key: 'price', label: 'Selling price', default: '65' },
    ],
    note: 'Margin = profit ÷ price · Markup = profit ÷ cost',
    compute: (v) => {
      const cost = num(v.cost);
      const price = num(v.price);
      if (price === 0) return errorOut();
      const profit = price - cost;
      const margin = price !== 0 ? (profit / price) * 100 : NaN;
      const markup = cost !== 0 ? (profit / cost) * 100 : NaN;
      const marginText = pct(margin);
      return {
        primary: { label: 'Gross margin', value: marginText },
        more: [
          { label: 'Profit', value: money(profit) },
          { label: 'Markup', value: pct(markup) },
        ],
        status: `Gross margin: ${marginText}`,
      };
    },
  },
  'markup-calculator': {
    fields: [
      { key: 'cost', label: 'Cost', default: '40' },
      { key: 'markup', label: 'Markup', default: '50', suffix: '%' },
    ],
    note: 'Price = cost × (1 + markup)',
    compute: (v) => {
      const cost = num(v.cost);
      const markup = num(v.markup);
      const price = cost * (1 + markup / 100);
      const profit = price - cost;
      const margin = price !== 0 ? (profit / price) * 100 : NaN;
      return {
        primary: { label: 'Selling price', value: money(price) },
        more: [
          { label: 'Profit', value: money(profit) },
          { label: 'Gross margin', value: pct(margin) },
        ],
        status: `Selling price: ${money(price)}`,
      };
    },
  },
  'break-even-calculator': {
    fields: [
      { key: 'fixed', label: 'Fixed costs', default: '12000' },
      { key: 'price', label: 'Price per unit', default: '50' },
      { key: 'variable', label: 'Variable cost per unit', default: '20' },
    ],
    note: 'Break-even units = fixed costs ÷ (price − variable cost)',
    compute: (v) => {
      const fixed = num(v.fixed);
      const price = num(v.price);
      const variable = num(v.variable);
      const contribution = price - variable;
      if (price <= variable) {
        return errorOut('The price must be higher than the variable cost per unit to ever break even.');
      }
      const units = fixed / contribution;
      const revenue = Number.isFinite(units) ? Math.ceil(units) * price : NaN;
      const unitsText = integer(units);
      return {
        primary: {
          label: 'Break-even units',
          value: unitsText,
          sub: Number.isFinite(units) ? `${money(units)} exactly` : undefined,
        },
        more: [
          { label: 'Break-even revenue', value: money(revenue) },
          { label: 'Contribution margin per unit', value: money(contribution) },
        ],
        status: `Break-even units: ${unitsText}`,
      };
    },
  },
  'revenue-calculator': {
    fields: [
      { key: 'units', label: 'Units sold', default: '1200' },
      { key: 'price', label: 'Price per unit', default: '29' },
      { key: 'discount', label: 'Average discount', default: '0', suffix: '%' },
      { key: 'growth', label: 'Monthly growth (projection)', default: '5', suffix: '%' },
      { key: 'months', label: 'Project over', default: '12', suffix: 'months' },
    ],
    note: 'Revenue = units × price × (1 − discount); projected with compound monthly growth',
    compute: (v) => {
      const units = num(v.units);
      const price = num(v.price);
      const discount = num(v.discount);
      const growth = num(v.growth);
      const months = num(v.months);
      const current = units * price * (1 - discount / 100);
      const g = growth / 100;
      let total = 0;
      for (let i = 0; i < months; i++) total += current * Math.pow(1 + g, i);
      const finalMonth = current * Math.pow(1 + g, Math.max(0, months - 1));
      const currentText = money(current);
      return {
        primary: { label: 'Revenue this period', value: currentText },
        more: [
          { label: `Total over ${months} months`, value: money(total) },
          { label: 'Final month revenue', value: money(finalMonth) },
        ],
        status: `Revenue this period: ${currentText}`,
      };
    },
  },
  'commission-calculator': {
    fields: [
      { key: 'sale', label: 'Sale amount', default: '18000' },
      { key: 'rate', label: 'Commission rate', default: '5', suffix: '%' },
      { key: 'base', label: 'Base pay (optional)', default: '0' },
    ],
    compute: (v) => {
      const sale = num(v.sale);
      const rate = num(v.rate);
      const base = num(v.base);
      const commission = sale * (rate / 100);
      const total = commission + base;
      return {
        primary: { label: 'Commission', value: money(commission) },
        more: [{ label: 'Total earnings', value: money(total) }],
        status: `Commission: ${money(commission)}`,
      };
    },
  },
  'salary-calculator': {
    fields: [
      {
        key: 'mode',
        label: 'I know my',
        default: 'hourly',
        options: [
          { value: 'hourly', label: 'Hourly rate' },
          { value: 'annual', label: 'Annual salary' },
        ],
      },
      { key: 'amount', label: 'Amount', default: '35' },
      { key: 'hours', label: 'Hours per week', default: '40' },
      { key: 'weeks', label: 'Paid weeks per year', default: '52' },
    ],
    note: 'Annual = hourly × hours per week × weeks per year',
    compute: (v) => {
      const amount = num(v.amount);
      const hours = num(v.hours);
      const weeks = num(v.weeks);
      if (hours <= 0 || weeks <= 0) {
        return {
          primary: { label: 'Hourly ↔ Annual Salary', value: 'Enter numbers in every field.', error: true },
          more: [],
          status: 'Enter numbers in every field.',
        };
      }
      const isAnnual = v.mode === 'annual';
      const annual = isAnnual ? amount : amount * hours * weeks;
      const hourly = isAnnual ? (hours * weeks !== 0 ? amount / (hours * weeks) : NaN) : amount;
      const monthly = annual / 12;
      const weekly = weeks !== 0 ? annual / weeks : NaN;
      const daily = weeks !== 0 ? annual / (weeks * 5) : NaN;
      const primary = isAnnual
        ? { label: 'Hourly rate', value: money(hourly) }
        : { label: 'Annual salary', value: money(annual) };
      return {
        primary,
        more: [
          { label: 'Monthly', value: money(monthly) },
          { label: 'Weekly', value: money(weekly) },
          { label: 'Daily (5-day week)', value: money(daily) },
        ],
        status: `${primary.label}: ${primary.value}`,
      };
    },
  },
  'roi-calculator': {
    fields: [
      { key: 'invested', label: 'Amount invested', default: '5000' },
      { key: 'returned', label: 'Amount returned', default: '7250' },
      { key: 'years', label: 'Holding period (optional)', default: '', suffix: 'years' },
    ],
    emptyMsg: 'Enter the amount invested and returned.',
    note: 'ROI = (returned − invested) ÷ invested',
    compute: (v) => {
      const invested = num(v.invested);
      const returned = num(v.returned);
      const years = num(v.years);
      if (invested === 0) {
        return {
          primary: { label: 'ROI Calculator', value: 'Enter the amount invested and returned.', error: true },
          more: [],
          status: 'Enter the amount invested and returned.',
        };
      }
      const profit = returned - invested;
      const roi = invested !== 0 ? (profit / invested) * 100 : NaN;
      const roiText = pct(roi);
      const more: Result[] = [{ label: 'Net profit', value: money(profit) }];
      if (years > 0 && Number.isFinite(roi)) {
        const annualized = (Math.pow(1 + roi / 100, 1 / years) - 1) * 100;
        more.push({ label: 'Annualized return', value: pct(annualized) });
      }
      return {
        primary: { label: 'Return on investment', value: roiText },
        more,
        status: `Return on investment: ${roiText}`,
      };
    },
  },
  'roas-calculator': {
    fields: [
      { key: 'spend', label: 'Ad spend', default: '2000' },
      { key: 'revenue', label: 'Revenue from ads', default: '7400' },
    ],
    note: 'ROAS = revenue ÷ ad spend',
    compute: (v) => {
      const spend = num(v.spend);
      const revenue = num(v.revenue);
      if (spend === 0) return errorOut();
      const roas = revenue / spend;
      const roasText = multiple(roas);
      return {
        primary: { label: 'Return on ad spend', value: roasText },
        more: [
          { label: 'ROAS %', value: pct(roas * 100) },
          { label: 'Revenue minus spend', value: money(revenue - spend) },
        ],
        status: `Return on ad spend: ${roasText}`,
      };
    },
  },
  'conversion-rate': {
    fields: [
      { key: 'visitors', label: 'Visitors', default: '12500' },
      { key: 'conversions', label: 'Conversions', default: '310' },
    ],
    compute: (v) => {
      const visitors = num(v.visitors);
      const conversions = num(v.conversions);
      if (visitors === 0) return errorOut();
      const rate = (conversions / visitors) * 100;
      const perConversion = conversions > 0 ? visitors / conversions : NaN;
      const rateText = pct(rate);
      return {
        primary: { label: 'Conversion rate', value: rateText },
        more: [{ label: 'Visitors per conversion', value: decimal(perConversion) }],
        status: `Conversion rate: ${rateText}`,
      };
    },
  },
  'ctr-calculator': {
    fields: [
      { key: 'impressions', label: 'Impressions', default: '48000' },
      { key: 'clicks', label: 'Clicks', default: '960' },
    ],
    note: 'CTR = clicks ÷ impressions',
    compute: (v) => {
      const impressions = num(v.impressions);
      const clicks = num(v.clicks);
      if (impressions === 0) return errorOut();
      const ctr = (clicks / impressions) * 100;
      const ctrText = pct(ctr);
      return {
        primary: { label: 'Click-through rate', value: ctrText },
        status: `Click-through rate: ${ctrText}`,
      };
    },
  },
  'cpm-calculator': {
    fields: [
      { key: 'cost', label: 'Campaign cost', default: '750' },
      { key: 'impressions', label: 'Impressions', default: '150000' },
    ],
    note: 'CPM = cost ÷ impressions × 1,000',
    compute: (v) => {
      const cost = num(v.cost);
      const impressions = num(v.impressions);
      if (impressions === 0) return errorOut();
      const cpm = (cost / impressions) * 1000;
      const cpmText = money(cpm);
      return {
        primary: { label: 'Cost per 1,000 impressions', value: cpmText },
        status: `Cost per 1,000 impressions: ${cpmText}`,
      };
    },
  },
  'cpc-calculator': {
    fields: [
      { key: 'cost', label: 'Campaign cost', default: '750' },
      { key: 'clicks', label: 'Clicks', default: '1200' },
    ],
    note: 'CPC = cost ÷ clicks',
    compute: (v) => {
      const cost = num(v.cost);
      const clicks = num(v.clicks);
      if (clicks === 0) return errorOut();
      const cpc = cost / clicks;
      const cpcText = money(cpc);
      return {
        primary: { label: 'Cost per click', value: cpcText },
        status: `Cost per click: ${cpcText}`,
      };
    },
  },
  'freelance-rate-calculator': {
    fields: [
      { key: 'income', label: 'Desired yearly take-home', default: '60000' },
      { key: 'costs', label: 'Yearly business costs', default: '6000' },
      { key: 'tax', label: 'Tax rate', default: '25', suffix: '%' },
      { key: 'hours', label: 'Billable hours per week', default: '25' },
      { key: 'weeksOff', label: 'Weeks off per year', default: '6' },
    ],
    note: 'Rate = (income ÷ (1 − tax) + costs) ÷ billable hours per year',
    compute: (v) => {
      const income = num(v.income);
      const costs = num(v.costs);
      const tax = num(v.tax);
      const hours = num(v.hours);
      const weeksOff = num(v.weeksOff);
      if (tax >= 100 || hours <= 0 || weeksOff >= 52) {
        return {
          primary: { label: 'Freelance Rate Calculator', value: 'Enter numbers in every field.', error: true },
          more: [],
          status: 'Enter numbers in every field.',
        };
      }
      const billableHours = hours * (52 - weeksOff);
      const revenueNeeded = income / (1 - tax / 100) + costs;
      const hourly = billableHours > 0 ? revenueNeeded / billableHours : NaN;
      const hourlyText = money(hourly);
      return {
        primary: { label: 'Hourly rate', value: hourlyText },
        more: [
          { label: 'Day rate (8 h)', value: money(hourly * 8) },
          {
            label: 'Revenue needed per year',
            value: money(revenueNeeded),
            sub: `${billableHours.toLocaleString('en-US', { maximumFractionDigits: 0 })} billable hours`,
          },
          { label: 'Per month', value: money(revenueNeeded / 12) },
        ],
        status: `Hourly rate: ${hourlyText}`,
      };
    },
  },
};

function makeCalculator(slug: string): ComponentType {
  const spec = CALCULATORS[slug];
  const title = toolBySlug[slug]?.name ?? slug;
  return function LiveCalculator() {
    return <CalculatorLive spec={spec} title={title} />;
  };
}

export const businessLiveTools: Record<string, ComponentType> = {
  ...Object.fromEntries(Object.keys(CALCULATORS).map((slug) => [slug, makeCalculator(slug)])),
  ...documentLiveTools,
};
