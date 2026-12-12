import { useMemo, useRef, useState, type ComponentType } from 'react';
import { Delete, History } from 'lucide-react';
import { cn, CopyButton, SegmentedControl, ToolPage, useToolStatus } from '../shared/kit';
import { ScientificCalculatorProTool } from './scientific-pro';

interface HistItem {
  expr: string;
  result: string;
  value: number;
}

class MathParseError extends Error {}

const SCI_FUNCS: Record<string, (x: number, degrees: boolean) => number> = {
  sin: (x, d) => Math.sin(d ? (x * Math.PI) / 180 : x),
  cos: (x, d) => Math.cos(d ? (x * Math.PI) / 180 : x),
  tan: (x, d) => Math.tan(d ? (x * Math.PI) / 180 : x),
  asin: (x, d) => (d ? (180 * Math.asin(x)) / Math.PI : Math.asin(x)),
  acos: (x, d) => (d ? (180 * Math.acos(x)) / Math.PI : Math.acos(x)),
  atan: (x, d) => (d ? (180 * Math.atan(x)) / Math.PI : Math.atan(x)),
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  ln: Math.log,
  log: Math.log10,
  log2: Math.log2,
  exp: Math.exp,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  sign: Math.sign,
};
const SCI_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  'π': Math.PI,
  e: Math.E,
  tau: 2 * Math.PI,
  phi: (1 + Math.sqrt(5)) / 2,
};

function formatSciResult(v: number): string {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'Not a number' : v > 0 ? '∞' : '−∞';
  if (Math.abs(v) >= 1e15 || (Math.abs(v) < 1e-9 && v !== 0)) {
    return v.toExponential(10).replace(/\.?0+e/, 'e');
  }
  return String(Number(v.toPrecision(14)));
}

type SciTok = { t: 'num'; v: number } | { t: 'id'; v: string } | { t: 'op'; v: string };

function evalSci(raw: string, degrees: boolean, ans: number): number {
  const s = raw
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/√/g, 'sqrt');
  const a: SciTok[] = [];
  let n = 0;
  while (n < s.length) {
    const e = s[n];
    if (/\s/.test(e)) { n++; continue; }
    if (/[0-9.]/.test(e)) {
      const m = s.slice(n).match(/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i);
      if (!m) throw new MathParseError(`Unexpected “${e}”`);
      a.push({ t: 'num', v: Number(m[0]) });
      n += m[0].length;
    } else if (/[a-zπ]/i.test(e)) {
      const m = s.slice(n).match(/^(π|[a-z][a-z0-9]*)/i);
      if (!m) throw new MathParseError(`Unexpected “${e}”`);
      a.push({ t: 'id', v: m[0].toLowerCase() });
      n += m[0].length;
    } else if ('+-*/^%()!,'.includes(e)) {
      a.push({ t: 'op', v: e });
      n++;
    } else {
      throw new MathParseError(`Unexpected “${e}”`);
    }
  }
  if (!a.length) throw new MathParseError('Empty expression');
  n = 0;

  const peek = () => a[n];
  const isOp = (v: string) => peek()?.t === 'op' && peek()!.v === v;
  const expect = (v: string) => {
    if (!isOp(v)) throw new MathParseError(`Expected “${v}”`);
    n++;
  };

  function parseAdd(): number {
    let v = parseMul();
    while (isOp('+') || isOp('-')) {
      const op = a[n++].v;
      v = op === '+' ? v + parseMul() : v - parseMul();
    }
    return v;
  }
  function parseMul(): number {
    let v = parsePow();
    for (;;) {
      if (isOp('*')) { n++; v *= parsePow(); }
      else if (isOp('/')) { n++; v /= parsePow(); }
      else if (isOp('%')) { n++; v %= parsePow(); }
      else {
        const p = peek();
        if (!(p && (p.t === 'num' || p.t === 'id' || isOp('(')))) return v;
        v *= parsePow();
      }
    }
  }
  function parsePow(): number {
    const v = parseUnary();
    return isOp('^') ? (n++, Math.pow(v, parsePow())) : v;
  }
  function parseUnary(): number {
    if (isOp('-')) { n++; return -parseUnary(); }
    if (isOp('+')) { n++; return parseUnary(); }
    return parsePostfix();
  }
  function parsePostfix(): number {
    let v = parsePrimary();
    while (isOp('!')) {
      n++;
      if (!Number.isInteger(v) || v < 0 || v > 170) {
        throw new MathParseError('Factorial needs a whole number from 0 to 170');
      }
      let r = 1;
      for (let i = 2; i <= v; i++) r *= i;
      v = r;
    }
    return v;
  }
  function parsePrimary(): number {
    const t = a[n++];
    if (!t) throw new MathParseError('Expression ends unexpectedly');
    if (t.t === 'num') return t.v;
    if (t.t === 'op' && t.v === '(') { const v = parseAdd(); expect(')'); return v; }
    if (t.t === 'id') {
      if (t.v === 'ans') return ans;
      if (t.v in SCI_CONSTANTS) return SCI_CONSTANTS[t.v];
      const fn = SCI_FUNCS[t.v];
      if (fn) {
        expect('(');
        const arg = parseAdd();
        if (t.v === 'log' && isOp(',')) {
          n++;
          const base = parseAdd();
          expect(')');
          return Math.log(arg) / Math.log(base);
        }
        expect(')');
        return fn(arg, degrees);
      }
      throw new MathParseError(`Unknown name “${t.v}”`);
    }
    throw new MathParseError(`Unexpected “${t.v}”`);
  }

  const value = parseAdd();
  if (n < a.length) throw new MathParseError(`Unexpected “${a[n].v}”`);
  return value;
}

const SCI_KEYS: Array<[string, string, 'fn' | 'op' | 'num']> = [
  ['sin(', 'sin', 'fn'], ['cos(', 'cos', 'fn'], ['tan(', 'tan', 'fn'],
  ['(', '(', 'op'], [')', ')', 'op'], ['⌫', '⌫', 'op'],
  ['asin(', 'sin⁻¹', 'fn'], ['acos(', 'cos⁻¹', 'fn'], ['atan(', 'tan⁻¹', 'fn'],
  ['^', 'xʸ', 'op'], ['sqrt(', '√', 'fn'], ['C', 'AC', 'op'],
  ['ln(', 'ln', 'fn'], ['log(', 'log', 'fn'], ['!', 'n!', 'fn'],
  ['7', '7', 'num'], ['8', '8', 'num'], ['9', '9', 'num'],
  ['pi', 'π', 'fn'], ['e', 'e', 'fn'], ['%', 'mod', 'op'],
  ['4', '4', 'num'], ['5', '5', 'num'], ['6', '6', 'num'],
  ['abs(', '|x|', 'fn'], ['exp(', 'eˣ', 'fn'], ['/', '÷', 'op'],
  ['1', '1', 'num'], ['2', '2', 'num'], ['3', '3', 'num'],
  ['ans', 'ANS', 'fn'], ['*', '×', 'op'], ['-', '−', 'op'],
  ['0', '0', 'num'], ['.', '.', 'num'], ['+', '+', 'op'],
];

function ScientificCalculatorTool() {
  const [expr, setExpr] = useState('');
  const [unit, setUnit] = useState<'deg' | 'rad'>('deg');
  const [history, setHistory] = useState<HistItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const ans = history[0]?.value ?? 0;

  const result = useMemo(() => {
    if (!expr.trim()) return { value: null, error: null };
    try {
      return { value: evalSci(expr, unit === 'deg', ans), error: null };
    } catch (e) {
      return { value: null, error: e instanceof MathParseError ? e.message : 'Invalid expression' };
    }
  }, [expr, unit, ans]);

  const commit = () => {
    if (result.value === null) return;
    const formatted = formatSciResult(result.value);
    setHistory((prev) => [{ expr, result: formatted, value: result.value! }, ...prev].slice(0, 30));
    setExpr(Number.isFinite(result.value) ? formatted : '');
  };

  useToolStatus(
    result.error
      ? { text: result.error, tone: 'error' }
      : result.value !== null
        ? `= ${formatSciResult(result.value)}`
        : `Angles in ${unit === 'deg' ? 'degrees' : 'radians'}`,
  );

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-4 p-4">
          <div className="flex items-center gap-3">
            <SegmentedControl
              label="Angle unit"
              size="xs"
              value={unit}
              onChange={setUnit}
              options={[{ value: 'deg', label: 'DEG' }, { value: 'rad', label: 'RAD' }]}
            />
            <span className="ml-auto text-xs text-secondary">Type freely: Enter to evaluate</span>
          </div>

          <div className="rounded-md border border-[var(--edge)] bg-[var(--field)] p-3">
            <input
              ref={inputRef}
              aria-label="Expression"
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { e.preventDefault(); commit(); }
              }}
              placeholder="e.g. 2^10 + sqrt(81) × sin(30)"
              spellCheck={false}
              autoFocus
              className="w-full bg-transparent text-right font-mono text-[20px] focus:outline-none"
            />
            <output
              aria-live="polite"
              className={cn(
                'mt-1 block min-h-[44px] text-right font-mono text-[34px] leading-tight font-black break-all',
                result.error && 'text-[18px] text-danger',
              )}
            >
              {result.error ?? (result.value !== null ? formatSciResult(result.value) : '0')}
            </output>
          </div>

          <div className="grid grid-cols-6 gap-2">
            {SCI_KEYS.map(([insert, label, kind]) => (
              <button
                key={insert}
                type="button"
                aria-label={insert === '⌫' ? 'Backspace' : insert === 'C' ? 'Clear' : label}
                onClick={() => {
                  const el = inputRef.current;
                  const start = el?.selectionStart ?? expr.length;
                  const end = el?.selectionEnd ?? expr.length;
                  if (insert === 'C') {
                    setExpr('');
                    requestAnimationFrame(() => { const e = inputRef.current; if (e) { e.selectionStart = e.selectionEnd = 0; } });
                  } else if (insert === '⌫') {
                    if (start === end && start > 0) {
                      setExpr((p) => p.slice(0, start - 1) + p.slice(start));
                      requestAnimationFrame(() => { const e = inputRef.current; if (e) { e.selectionStart = e.selectionEnd = start - 1; } });
                    } else if (start !== end) {
                      setExpr((p) => p.slice(0, start) + p.slice(end));
                      requestAnimationFrame(() => { const e = inputRef.current; if (e) { e.selectionStart = e.selectionEnd = start; } });
                    }
                  } else {
                    setExpr((p) => p.slice(0, start) + insert + p.slice(end));
                    const next = start + insert.length;
                    requestAnimationFrame(() => { const e = inputRef.current; if (e) { e.selectionStart = e.selectionEnd = next; } });
                  }
                  inputRef.current?.focus();
                }}
                className={cn(
                  'press flex h-12 items-center justify-center rounded-md border border-[var(--edge)] font-mono text-[15px] font-black shadow-[var(--sh-sm)]',
                  kind === 'num'
                    ? 'bg-[var(--surface)]'
                    : kind === 'fn'
                      ? 'bg-[var(--surface-2)] text-[13px]'
                      : 'bg-[var(--cat)] text-[#111]',
                )}
              >
                {insert === '⌫' ? <Delete className="size-4" strokeWidth={2.5} /> : label}
              </button>
            ))}
            <button
              type="button"
              onClick={commit}
              className="press col-span-6 h-12 rounded-md border border-[var(--edge)] bg-[var(--ink)] font-mono text-[18px] font-black text-[var(--paper)] shadow-[var(--sh-sm)]"
            >
              =
            </button>
          </div>
        </section>

        <section className="card flex flex-col p-4">
          <h2 className="label mb-2 flex items-center gap-2">
            <History className="size-3.5" strokeWidth={3} />
            {' '}History
          </h2>
          {history.length === 0 ? (
            <p className="text-sm text-secondary">Results appear here. Use ANS to reuse the last one.</p>
          ) : (
            <ul className="flex flex-col divide-y-2 divide-[var(--line-soft)]">
              {history.map((h, i) => (
                <li key={i} className="flex items-center gap-2 py-2">
                  <button
                    type="button"
                    onClick={() => setExpr(h.expr)}
                    className="min-w-0 flex-1 text-left hover:underline"
                  >
                    <span className="block truncate font-mono text-xs text-secondary">{h.expr}</span>
                    <span className="block truncate font-mono text-[17px] font-black">= {h.result}</span>
                  </button>
                  <CopyButton iconOnly size="xs" text={h.result} />
                </li>
              ))}
            </ul>
          )}
          <p className="mt-auto pt-4 text-2xs text-secondary">
            Functions: sin cos tan asin acos atan sinh cosh tanh sqrt cbrt abs ln log log2 exp floor ceil round · constants: pi e tau phi · log(x, base)
          </p>
        </section>
      </div>
    </ToolPage>
  );
}
export const utilityScientificLiveTools: Record<string, ComponentType> = {
  'scientific-calculator': () => <ScientificCalculatorTool />,
  'scientific-calculator-pro': () => <ScientificCalculatorProTool />,
};
