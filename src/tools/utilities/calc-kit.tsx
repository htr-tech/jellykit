import type { ReactNode } from 'react';
import { CopyButton, Field, Input, ToolPage, cn } from '../shared/kit';

const parseNum = (raw: string) => {
  const s = raw.replace(/[\s,_]/g, '');
  return s === '' ? NaN : Number(s);
};

export const num = parseNum;
export const fmt = (x: number, digits = 4) => (Number.isFinite(x) ? x.toLocaleString(undefined, { maximumFractionDigits: digits }) : '-');
export const money = (x: number, digits = 2) => (Number.isFinite(x) ? x.toLocaleString(undefined, { minimumFractionDigits: digits, maximumFractionDigits: digits }) : '-');
export const formatNumber = (x: number, digits = 2) => (Number.isFinite(x) ? x.toLocaleString(undefined, { maximumFractionDigits: digits }) : '-');

export function CalcLayout({ inputs, results, below }: { inputs: ReactNode; results: ReactNode; below?: ReactNode }) {
  return (
    <ToolPage wide>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <section aria-label="Inputs" className="card flex flex-col gap-4 p-5">
          {inputs}
        </section>
        <section aria-label="Results" aria-live="polite" className="flex flex-col gap-3">
          {results}
        </section>
      </div>
      {below}
    </ToolPage>
  );
}

export function NumField({
  label,
  value,
  onChange,
  prefix,
  suffix,
  hint,
  placeholder,
}: {
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  prefix?: string;
  suffix?: string;
  hint?: ReactNode;
  placeholder?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="relative">
          {prefix && <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-mono text-sm text-muted">{prefix}</span>}
          <Input
            id={id}
            inputMode="decimal"
            value={value}
            placeholder={placeholder}
            onChange={(e) => onChange(e.target.value)}
            aria-invalid={value.trim() !== '' && Number.isNaN(parseNum(value))}
            className={cn('h-10 font-mono text-[15px] tabular-nums', prefix && 'pl-8', suffix && 'pr-14')}
          />
          {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
        </div>
      )}
    </Field>
  );
}

export function ResultCard({
  label,
  value,
  sub,
  primary,
  copy,
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  primary?: boolean;
  copy?: string;
  className?: string;
}) {
  return (
    <div className={cn('card relative flex flex-col gap-1 p-5', primary && 'card-accent', className)}>
      <span className="label">{label}</span>
      <span className={cn('font-mono font-bold tracking-tight tabular-nums break-all', primary ? 'text-[34px] leading-tight md:text-[40px]' : 'text-[22px]')}>
        {value}
      </span>
      {sub && <span className="text-[13px] text-secondary">{sub}</span>}
      {copy !== undefined && (
        <span className="absolute top-3 right-3">
          <CopyButton iconOnly size="xs" text={copy} label="Copy result" />
        </span>
      )}
    </div>
  );
}

export function ResultGrid({ children }: { children: ReactNode }) {
  return <div className="grid gap-3 sm:grid-cols-2">{children}</div>;
}

export function MiniTable({
  columns,
  rows,
  numeric = [],
  caption,
  className,
  maxHeight = 420,
  onRowClick,
  selected,
}: {
  columns: string[];
  rows: Array<Array<ReactNode>>;
  numeric?: number[];
  caption?: string;
  className?: string;
  maxHeight?: number;
  onRowClick?: (index: number) => void;
  selected?: number;
}) {
  return (
    <div className={cn('card overflow-hidden p-0', className)}>
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10">
            <tr>
              {columns.map((c, i) => (
                <th key={i} scope="col" className={cn('border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-[11px] font-bold tracking-wider uppercase', numeric.includes(i) && 'text-right')}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr
                key={i}
                onClick={onRowClick ? () => onRowClick(i) : undefined}
                className={cn('[&:not(:last-child)>td]:border-b [&>td]:border-[var(--line-soft)]', onRowClick && 'cursor-pointer hover:bg-[var(--hover)]', selected === i && 'bg-[var(--cat-soft)]')}
              >
                {row.map((cell, j) => (
                  <td key={j} className={cn('px-3 py-1.5 align-top', numeric.includes(j) && 'text-right font-mono tabular-nums')}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
