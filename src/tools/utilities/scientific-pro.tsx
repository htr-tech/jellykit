import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Delete, History, Trash2 } from 'lucide-react';
import { cn, CopyButton, IconButton, Kbd, SegmentedControl, Select, ToolPage, useToolStatus } from '../shared/kit';




class CalcError extends Error {
  kind: string;
  constructor(message: string, kind = 'syntax') {
    super(message);
    this.kind = kind;
    this.name = 'CalcError';
  }
}
const syntaxErr = (m: string) => new CalcError(m, 'syntax');
const mathErr = (m: string) => new CalcError(m, 'math');
const DIV_ZERO = 'Can’t divide by zero';

const PHYSICAL_CONSTANTS = [
  { id: 'c', symbol: 'c', name: 'Speed of light in vacuum', value: 299792458, unit: 'm/s' },
  { id: 'g', symbol: 'g', name: 'Standard gravity', value: 9.80665, unit: 'm/s²' },
  { id: 'h', symbol: 'h', name: 'Planck constant', value: 6.62607015e-34, unit: 'J·s' },
  { id: 'na', symbol: 'Nₐ', name: 'Avogadro constant', value: 6.02214076e23, unit: 'mol⁻¹' },
  { id: 'k', symbol: 'k', name: 'Boltzmann constant', value: 1.380649e-23, unit: 'J/K' },
];
const CONSTANTS: Record<string, number> = Object.fromEntries([
  { id: 'pi', symbol: 'π', name: 'Pi', value: Math.PI },
  { id: 'e', symbol: 'e', name: 'Euler’s number', value: Math.E },
  { id: 'phi', symbol: 'φ', name: 'Golden ratio', value: (1 + Math.sqrt(5)) / 2 },
  { id: 'tau', symbol: 'τ', name: 'Tau (2π)', value: 2 * Math.PI },
  ...PHYSICAL_CONSTANTS,
].map((c) => [c.id, c.value]));

const SIN30 = Math.SQRT1_2;
const SIN60 = Math.sqrt(3) / 2;
const SIN_TAB = [0, SIN30, 1, SIN30, 0, -SIN30, -1, -SIN30];
const SIN15_TAB = [0, 0.5, SIN60, 1, SIN60, 0.5, 0, -0.5, -SIN60, -1, -SIN60, -0.5];
const LANCZOS = [0.9999999999998099, 676.5203681218851, -1259.1392167224028, 771.32342877765313,
  -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];

function gammaN(z: number): number {
  if (Number.isInteger(z)) {
    if (z <= 0) throw mathErr('Γ isn’t defined for zero or negative whole numbers');
    return z <= 171 ? factorialInt(z - 1) : Infinity;
  }
  if (z < 0.5) return Math.PI / (Math.sin(Math.PI * z) * gammaN(1 - z));
  const t = z - 1;
  let n = LANCZOS[0];
  const a = t + 7.5;
  for (let i = 1; i < 9; i++) n += LANCZOS[i] / (t + i);
  const r = Math.pow(a, (t + 0.5) / 2);
  return Math.sqrt(2 * Math.PI) * r * (r * Math.exp(-a)) * n;
}
function factorialInt(n: number): number {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}
function factorialCalc(n: number): number {
  if (Number.isInteger(n)) {
    if (n < 0) throw mathErr('Factorial isn’t defined for negative whole numbers');
    return n > 170 ? Infinity : factorialInt(n);
  }
  return gammaN(n + 1);
}
function wholeNumbers(name: string, ...vals: number[]) {
  for (const v of vals) if (!Number.isInteger(v)) throw mathErr(`${name} needs whole numbers`);
}
function nPr(n: number, r: number): number {
  wholeNumbers('nPr', n, r);
  if (n < 0 || r < 0 || r > n) throw mathErr('nPr needs whole numbers with n ≥ r ≥ 0');
  let out = 1;
  for (let k = n - r + 1; k <= n && Number.isFinite(out); k++) out *= k;
  return out;
}
function nCr(n: number, r: number): number {
  wholeNumbers('nCr', n, r);
  if (n < 0 || r < 0 || r > n) throw mathErr('nCr needs whole numbers with n ≥ r ≥ 0');
  const k = Math.min(r, n - r);
  let out = 1;
  for (let i = 1; i <= k && Number.isFinite(out); i++) out = (out * (n - k + i)) / i;
  return out < Number.MAX_SAFE_INTEGER ? Math.round(out) : out;
}
function gcd2(a: number, b: number): number {
  a = Math.abs(a); b = Math.abs(b);
  for (; b;) [a, b] = [b, a % b];
  return a;
}
function modCalc(a: number, b: number): number {
  if (b === 0) throw mathErr(DIV_ZERO);
  const r = a - b * Math.floor(a / b);
  return Math.abs(r - b) < 1e-15 * Math.abs(b) ? 0 : r;
}
function continuedFraction(x: number, tol = 1000): [number, number] | null {
  let [n, a, r, s] = [0, 1, 1, 0];
  let l = x;
  for (let i = 0; i < 32; i++) {
    const q = Math.floor(l);
    const na = q * a + n;
    const ns = q * s + r;
    if (ns > tol) break;
    [n, a, r, s] = [a, na, s, ns];
    if (Math.abs(x - a / s) <= 1e-12 * Math.max(1, Math.abs(x))) return [a, s];
    const frac = l - q;
    if (frac === 0) break;
    l = 1 / frac;
  }
  return null;
}
function powCalc(base: number, exp: number): number {
  if (base === 0 && exp < 0) throw mathErr(DIV_ZERO);
  if (base < 0 && !Number.isInteger(exp)) {
    const cf = continuedFraction(base);
    if (cf && cf[1] % 2 === 1) return (cf[0] % 2 === 0 ? 1 : -1) * Math.pow(-base, exp);
    throw mathErr('A negative number to a fractional power has no real result');
  }
  return Math.pow(base, exp);
}
function logCalc(x: number, base: number): number {
  if (x <= 0) throw mathErr('Logarithm needs a positive number');
  if (base <= 0 || base === 1) throw mathErr('Log base must be positive and not 1');
  if (base === 10) return Math.log10(x);
  if (base === 2) return Math.log2(x);
  const y = Math.log(x) / Math.log(base);
  const k = Math.round(y);
  return Math.abs(y - k) < 1e-12 && Math.pow(base, k) === x ? k : y;
}
const prec15 = (x: number) => Number(x.toPrecision(15));

type FnDef = { min: number; max: number; label: string; usage: string; run: (args: number[], ctx: EvalCtx) => number };
type EvalCtx = { angle: string; ans: number; memory: number; random: () => number };

function exactTrig(x: number, angle: string): [number, number] | null {
  if (!Number.isFinite(x)) throw mathErr('Angle is too large');
  const deg = angle === 'deg' ? x : angle === 'grad' ? (9 * x) / 10 : (180 * x) / Math.PI;
  const snapped = 15 * Math.round(deg / 15);
  if (deg === snapped || (snapped !== 0 && Math.abs(deg - snapped) <= 1e-12 * Math.abs(deg))) {
    const k = (((snapped % 360) + 360) % 360);
    if (k % 45 === 0) return [SIN_TAB[k / 45], SIN_TAB[(k / 45 + 2) % 8]];
    if (k % 30 === 0) return [SIN15_TAB[k / 30], SIN15_TAB[(k / 30 + 3) % 12]];
  }
  return null;
}
const trigFn = (label: string, fn: (s: number, c: number) => number) => ({
  min: 1, max: 1, label, usage: `${label}(x)`,
  run: ([x]: number[], ctx: EvalCtx) => {
    const exact = exactTrig(x, ctx.angle);
    if (exact) return fn(...exact);
    const r = ctx.angle === 'rad' ? x : ((x % 360) * Math.PI) / 180;
    return fn(Math.sin(r), Math.cos(r));
  },
});
const invTrigFn = (label: string, fn: (x: number) => number, ok: (x: number) => boolean, msg: string) => ({
  min: 1, max: 1, label, usage: `${label}(x)`,
  run: ([x]: number[], ctx: EvalCtx) => {
    if (!ok(x)) throw mathErr(msg);
    const r = fn(x);
    return ctx.angle === 'rad' ? r : ctx.angle === 'deg' ? (180 * r) / Math.PI : (200 * r) / Math.PI;
  },
});

const FUNCTIONS: Record<string, FnDef> = {
  sin: trigFn('sin', (s) => s),
  cos: trigFn('cos', (_s, c) => c),
  tan: trigFn('tan', (s, c) => { if (c === 0) throw mathErr('tan is undefined at this angle'); return s / c; }),
  sec: trigFn('sec', (_s, c) => { if (c === 0) throw mathErr('sec is undefined at this angle'); return 1 / c; }),
  csc: trigFn('csc', (s) => { if (s === 0) throw mathErr('csc is undefined at this angle'); return 1 / s; }),
  cot: trigFn('cot', (s, c) => { if (s === 0) throw mathErr('cot is undefined at this angle'); return c / s; }),
  asin: invTrigFn('sin⁻¹', Math.asin, (x) => x >= -1 && x <= 1, 'sin⁻¹ needs a value from −1 to 1'),
  acos: invTrigFn('cos⁻¹', Math.acos, (x) => x >= -1 && x <= 1, 'cos⁻¹ needs a value from −1 to 1'),
  atan: invTrigFn('tan⁻¹', Math.atan, () => true, ''),
  asec: invTrigFn('sec⁻¹', (x) => Math.acos(1 / x), (x) => Math.abs(x) >= 1, 'sec⁻¹ needs a value ≤ −1 or ≥ 1'),
  acsc: invTrigFn('csc⁻¹', (x) => Math.asin(1 / x), (x) => Math.abs(x) >= 1, 'csc⁻¹ needs a value ≤ −1 or ≥ 1'),
  acot: invTrigFn('cot⁻¹', (x) => (x === 0 ? Math.PI / 2 : Math.atan(1 / x)), () => true, ''),
  sinh: { min: 1, max: 1, label: 'sinh', usage: 'sinh(x)', run: ([x]) => Math.sinh(x) },
  cosh: { min: 1, max: 1, label: 'cosh', usage: 'cosh(x)', run: ([x]) => Math.cosh(x) },
  tanh: { min: 1, max: 1, label: 'tanh', usage: 'tanh(x)', run: ([x]) => Math.tanh(x) },
  asinh: { min: 1, max: 1, label: 'sinh⁻¹', usage: 'sinh⁻¹(x)', run: ([x]) => Math.asinh(x) },
  acosh: { min: 1, max: 1, label: 'cosh⁻¹', usage: 'cosh⁻¹(x)', run: ([x]) => {
    if (x < 1) throw mathErr('cosh⁻¹ needs a value of at least 1');
    return Math.acosh(x);
  } },
  atanh: { min: 1, max: 1, label: 'tanh⁻¹', usage: 'tanh⁻¹(x)', run: ([x]) => {
    if (x <= -1 || x >= 1) throw mathErr('tanh⁻¹ needs a value between −1 and 1');
    return Math.atanh(x);
  } },
  ln: { min: 1, max: 1, label: 'ln', usage: 'ln(x)', run: ([x]) => {
    if (x <= 0) throw mathErr('ln needs a positive number');
    return Math.log(x);
  } },
  log: { min: 1, max: 2, label: 'log', usage: 'log(x) or log(x, base)', run: ([x, b]) => logCalc(x, b ?? 10) },
  log2: { min: 1, max: 1, label: 'log₂', usage: 'log₂(x)', run: ([x]) => logCalc(x, 2) },
  log10: { min: 1, max: 1, label: 'log₁₀', usage: 'log₁₀(x)', run: ([x]) => logCalc(x, 10) },
  logb: { min: 2, max: 2, label: 'logb', usage: 'logb(x, base)', run: ([x, b]) => logCalc(x, b) },
  exp: { min: 1, max: 1, label: 'exp', usage: 'exp(x)', run: ([x]) => Math.exp(x) },
  sqrt: { min: 1, max: 1, label: '√', usage: '√(x)', run: ([x]) => {
    if (x < 0) throw mathErr('Square root of a negative number isn’t real');
    return Math.sqrt(x);
  } },
  cbrt: { min: 1, max: 1, label: '∛', usage: '∛(x)', run: ([x]) => Math.cbrt(x) },
  root: { min: 2, max: 2, label: 'root', usage: 'root(x, n)', run: ([x, n]) => {
    if (n === 0) throw mathErr('The 0th root isn’t defined');
    let r: number;
    if (Number.isInteger(n)) {
      if (x < 0 && n % 2 === 0) throw mathErr('Even root of a negative number isn’t real');
      r = x < 0 ? -Math.pow(-x, 1 / n) : Math.pow(x, 1 / n);
    } else {
      if (x < 0) throw mathErr('Root of a negative number isn’t real');
      r = Math.pow(x, 1 / n);
    }
    const k = Math.round(r);
    return k !== 0 && Math.pow(k, n) === x ? k : r;
  } },
  abs: { min: 1, max: 1, label: 'abs', usage: 'abs(x)', run: ([x]) => Math.abs(x) },
  floor: { min: 1, max: 1, label: 'floor', usage: 'floor(x)', run: ([x]) => Math.floor(prec15(x)) },
  ceil: { min: 1, max: 1, label: 'ceil', usage: 'ceil(x)', run: ([x]) => Math.ceil(prec15(x)) },
  round: { min: 1, max: 2, label: 'round', usage: 'round(x) or round(x, decimals)', run: ([x, d = 0]) => {
    if (!Number.isInteger(d) || d < 0 || d > 15) throw mathErr('round(x, n) needs n from 0 to 15');
    const m = 10 ** d;
    return (Math.sign(x) * Math.round(prec15(Math.abs(x) * m))) / m;
  } },
  sign: { min: 1, max: 1, label: 'sign', usage: 'sign(x)', run: ([x]) => Math.sign(x) },
  gamma: { min: 1, max: 1, label: 'Γ', usage: 'Γ(x)', run: ([x]) => gammaN(x) },
  fact: { min: 1, max: 1, label: 'fact', usage: 'fact(x)', run: ([x]) => factorialCalc(x) },
  mod: { min: 2, max: 2, label: 'mod', usage: 'mod(a, b) or a mod b', run: ([a, b]) => modCalc(a, b) },
  npr: { min: 2, max: 2, label: 'nPr', usage: 'nPr(n, r) or n nPr r', run: ([n, r]) => nPr(n, r) },
  ncr: { min: 2, max: 2, label: 'nCr', usage: 'nCr(n, r) or n nCr r', run: ([n, r]) => nCr(n, r) },
  gcd: { min: 2, max: 99, label: 'gcd', usage: 'gcd(a, b, …)', run: (args) => {
    wholeNumbers('gcd', ...args);
    return args.reduce(gcd2);
  } },
  lcm: { min: 2, max: 99, label: 'lcm', usage: 'lcm(a, b, …)', run: (args) => {
    wholeNumbers('lcm', ...args);
    return args.reduce((a, b) => (a === 0 || b === 0 ? 0 : Math.abs((a / gcd2(a, b)) * b)));
  } },
  rand: { min: 0, max: 0, label: 'rand', usage: 'rand', run: (_a, ctx) => ctx.random() },
};

const ALIASES: Record<string, string> = {
  arcsin: 'asin', arccos: 'acos', arctan: 'atan', arcsec: 'asec', arccsc: 'acsc', arccot: 'acot',
  arsinh: 'asinh', arcosh: 'acosh', artanh: 'atanh', arcsinh: 'asinh', arccosh: 'acosh', arctanh: 'atanh',
  sgn: 'sign', random: 'rand', ans: 'ans', m: 'm', pi: 'pi', e: 'e', phi: 'phi', tau: 'tau',
  c: 'c', g: 'g', h: 'h', na: 'na', nₐ: 'na', k: 'k',
};
for (const k of Object.keys(FUNCTIONS)) ALIASES[k] = k;
const NAME_MATCH = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
const INVERSE_NAMES: Record<string, string> = {
  sin: 'asin', cos: 'acos', tan: 'atan', sec: 'asec', csc: 'acsc', cot: 'acot',
  sinh: 'asinh', cosh: 'acosh', tanh: 'atanh',
};
const INFIX_FNS = new Set(['mod', 'ncr', 'npr']);
const GLYPH_NAMES: Record<string, string> = { π: 'pi', φ: 'phi', τ: 'tau', '√': 'sqrt', '∛': 'cbrt', Γ: 'gamma' };
const SUPERSCRIPTS = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const OP_CHARS: Record<string, string> = {
  '+': '+', '-': '-', '−': '-', '–': '-', '*': '*', '×': '*', '·': '*', '⋅': '*',
  '/': '/', '÷': '/', '^': '^', '(': '(', ')': ')', ',': ',', ';': ',', '!': '!', '%': '%',
};
const DISPLAY_OPS: Record<string, string> = { '*': '×', '/': '÷', '-': '−', sup: 'power', ncr: 'nCr', npr: 'nPr' };
const srcOf = (tok: Token) => DISPLAY_OPS[String(tok.v)] && tok.t === 'op' ? (tok.v === 'sup' ? tok.src : DISPLAY_OPS[String(tok.v)]) : tok.src;

type Token = { t: 'num' | 'op' | 'name'; v: string | number; src: string; n?: number };

function precedence(tok: Token): number {
  if (tok.t === 'op') {
    if (tok.v === '+' || tok.v === '-') return 10;
    if (tok.v === '*' || tok.v === '/') return 20;
    if (tok.v === '^') return 50;
    if (tok.v === '!' || tok.v === '%' || tok.v === 'sup') return 60;
    return tok.v === '(' ? 20 : 0;
  }
  if (tok.t === 'name' && INFIX_FNS.has(String(tok.v))) return tok.v === 'mod' ? 20 : 30;
  return 20;
}
const checkNum = (v: number) => {
  if (Number.isNaN(v)) throw mathErr('Math error: no real result');
  if (!Number.isFinite(v)) throw mathErr('Result is too large');
  return v;
};
function closeOpenParens(e: string): string {
  let depth = 0;
  for (const c of e) {
    if (c === '(') depth++;
    else if (c === ')' && depth > 0) depth--;
  }
  return e.trimEnd() + ')'.repeat(depth);
}

type Ast =
  | { k: 'num'; v: number }
  | { k: 'id'; v: string }
  | { k: 'neg'; a: Ast }
  | { k: 'post'; op: string; a: Ast; n?: number }
  | { k: 'call'; fn: string; args: Ast[] }
  | { k: 'bin'; op: string; a: Ast; b: Ast };

function tokenize(expr: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) { i++; continue; }
    const num = /^(\d+\.?\d*|\.\d+)/.exec(expr.slice(i));
    if (num || ch === '.') {
      if (!num) throw syntaxErr('A lone “.” isn’t a number');
      let src = num[0];
      let v = Number(src);
      const exp = /^[eE]([+\-−]?)(\d+)/.exec(expr.slice(i + src.length));
      if (exp) {
        v = Number(`${src}e${exp[1] ? (exp[1] === '+' ? '+' : '-') : ''}${exp[2]}`);
        src += exp[0];
      } else if (expr[i + src.length] === 'E' && !/[a-zA-Z]/.test(expr[i + src.length + 1] ?? '')) {
        throw syntaxErr('Exponent missing after ×10ˣ (E)');
      }
      if (expr[i + src.length] === '.') throw syntaxErr('Invalid number: too many “.”');
      out.push({ t: 'num', v, src });
      i += src.length;
      continue;
    }
    if (SUPERSCRIPTS.includes(ch) || (ch === '⁻' && SUPERSCRIPTS.includes(expr[i + 1] ?? ''))) {
      let j = ch === '⁻' ? i + 1 : i;
      let s = '';
      while (j < expr.length && SUPERSCRIPTS.includes(expr[j])) s += SUPERSCRIPTS.indexOf(expr[j++]);
      out.push({ t: 'op', v: 'sup', n: (ch === '⁻' ? -1 : 1) * Number(s), src: expr.slice(i, j) });
      i = j;
      continue;
    }
    if (ch === '*' && expr[i + 1] === '*') { out.push({ t: 'op', v: '^', src: '**' }); i += 2; continue; }
    if (OP_CHARS[ch]) { out.push({ t: 'op', v: OP_CHARS[ch], src: ch }); i++; continue; }
    if (GLYPH_NAMES[ch]) { out.push({ t: 'name', v: GLYPH_NAMES[ch], src: ch }); i++; continue; }
    const word = /^[a-zA-Zₐ]+/.exec(expr.slice(i));
    if (word) {
      let src = word[0];
      if (src === 'x' || src === 'X') { out.push({ t: 'op', v: '*', src }); i += src.length; continue; }
      const parts = splitName(src.toLowerCase());
      if (!parts) throw syntaxErr(`Unknown name “${src}”`);
      let at = i;
      for (let n = 0; n < parts.length; n++) {
        let name = parts[n];
        let piece = expr.slice(at, at + name.length);
        at += name.length;
        if (n === parts.length - 1) {
          if (name === 'log') {
            const m = /^(?:(2|10)(?=\s*\()|(₂|₁₀))/.exec(expr.slice(at));
            if (m) {
              name = m[1] === '2' || m[2] === '₂' ? 'log2' : 'log10';
              piece += m[0];
              at += m[0].length;
            }
          }
          if (INVERSE_NAMES[name] && expr.startsWith('⁻¹', at)) {
            name = INVERSE_NAMES[name];
            piece += '⁻¹';
            at += 2;
          }
        }
        out.push({ t: 'name', v: ALIASES[name], src: piece });
      }
      i = at;
      continue;
    }
    throw syntaxErr(`Unexpected “${ch}”`);
  }
  return out;
}
function splitName(s: string): string[] | null {
  const out: string[] = [];
  let i = 0;
  while (i < s.length) {
    const match = NAME_MATCH.find((n) => s.startsWith(n, i));
    if (!match) return null;
    out.push(match);
    i += match.length;
  }
  return out;
}

function evaluateAst(node: Ast, ctx: EvalCtx): number {
  switch (node.k) {
    case 'num': return node.v;
    case 'id': return node.v === 'ans' ? ctx.ans : node.v === 'm' ? ctx.memory : CONSTANTS[node.v];
    case 'neg': return -evaluateAst(node.a, ctx);
    case 'post': {
      const a = evaluateAst(node.a, ctx);
      if (node.op === '!') return checkNum(factorialCalc(a));
      if (node.op === '%') return a / 100;
      return checkNum(powCalc(a, node.n!));
    }
    case 'call': return checkNum(FUNCTIONS[node.fn].run(node.args.map((a) => evaluateAst(a, ctx)), ctx));
    case 'bin': {
      const a = evaluateAst(node.a, ctx);
      if ((node.op === '+' || node.op === '-') && node.b.k === 'post' && node.b.op === '%') {
        const r = (a * evaluateAst(node.b.a, ctx)) / 100;
        return checkNum(node.op === '+' ? a + r : a - r);
      }
      const b = evaluateAst(node.b, ctx);
      switch (node.op) {
        case '+': return checkNum(a + b);
        case '-': return checkNum(a - b);
        case '*': return checkNum(a * b);
        case '/': if (b === 0) throw mathErr(DIV_ZERO); return checkNum(a / b);
        case '^': return checkNum(powCalc(a, b));
        case 'mod': return checkNum(modCalc(a, b));
        case 'ncr': return checkNum(nCr(a, b));
        case 'npr': return checkNum(nPr(a, b));
      }
    }
  }
  throw syntaxErr('Invalid expression');
}

function calcEvaluate(expr: string, ctx: EvalCtx): { ok: true; value: number; expr: string } | { ok: false; error: string; kind: string } {
  try {
    const valueOut = (() => {
      const tokens = tokenize(closeOpenParens(expr));
      if (!tokens.length) throw syntaxErr('Empty expression');
      let pos = 0;
      const peek = () => tokens[pos];
      const isOp = (v: string) => peek()?.t === 'op' && peek().v === v;
      const parse = (minPrec: number): Ast => {
        let left = ((): Ast => {
          const tok = tokens[pos++];
          if (!tok) throw syntaxErr('Expression is incomplete');
          if (tok.t === 'num') return { k: 'num', v: Number(tok.v) };
          if (tok.t === 'op') {
            if (tok.v === '(') {
              if (isOp(')')) throw syntaxErr('Empty brackets');
              const inner = parse(0);
              if (!isOp(')')) throw syntaxErr(peek() ? `Unexpected “${srcOf(peek()!)}”` : 'Missing “)”');
              pos++;
              return inner;
            }
            if (tok.v === '-') return { k: 'neg', a: parse(40) };
            if (tok.v === '+') return parse(40);
            if (tok.v === ')' || tok.v === ',') throw syntaxErr(`Unexpected “${tok.src}”`);
            throw syntaxErr(`“${srcOf(tok)}” needs a number before it`);
          }
          if (String(tok.v) in CONSTANTS || tok.v === 'ans' || tok.v === 'm') return { k: 'id', v: String(tok.v) };
          const fn = FUNCTIONS[String(tok.v)];
          if (INFIX_FNS.has(String(tok.v)) && !isOp('(')) throw syntaxErr(`“${fn.label}” needs a number before it`);
          const args: Ast[] = [];
          if (isOp('(')) {
            pos++;
            if (!isOp(')')) {
              args.push(parse(0));
              while (isOp(',')) { pos++; args.push(parse(0)); }
              if (!isOp(')')) throw syntaxErr(peek() ? `Unexpected “${srcOf(peek()!)}”` : 'Missing “)”');
              pos++;
            } else pos++;
          } else if (fn.min > 0) {
            if (!peek()) throw syntaxErr(`${fn.label} needs ${fn.min === 1 ? 'a value' : `${fn.min} values`}: ${fn.usage}`);
            args.push(parse(50));
          }
          if (args.length < fn.min || args.length > fn.max) {
            throw syntaxErr(fn.min === 0 ? `${fn.label} takes no value`
              : `${fn.label} needs ${fn.min === fn.max ? (fn.min === 1 ? 'a value' : `${fn.min} values`) : `${fn.min}${fn.max > 2 ? ' or more' : `–${fn.max}`} values`}: ${fn.usage}`);
          }
          return { k: 'call', fn: String(tok.v), args };
        })();
        for (;;) {
          const op = peek();
          if (!op || precedence(op) <= minPrec) return left;
          if (op.t === 'op') {
            switch (op.v) {
              case '+': case '-': case '*': case '/': pos++; left = { k: 'bin', op: op.v, a: left, b: parse(precedence(op)) }; break;
              case '^': pos++; left = { k: 'bin', op: '^', a: left, b: parse(49) }; break;
              case '!': case '%': pos++; left = { k: 'post', op: op.v, a: left }; break;
              case 'sup': pos++; left = { k: 'post', op: 'sup', a: left, n: op.n }; break;
              case '(': left = { k: 'bin', op: '*', a: left, b: parse(20) }; break;
            }
          } else if (op.t === 'name' && INFIX_FNS.has(String(op.v))) {
            pos++;
            left = { k: 'bin', op: String(op.v), a: left, b: parse(precedence(op)) };
          } else if (op.t === 'num' && tokens[pos - 1]?.t === 'num') {
            throw syntaxErr(`Missing operator between ${tokens[pos - 1].src} and ${op.src}`);
          } else left = { k: 'bin', op: '*', a: left, b: parse(20) };
        }
      };
      const ast = parse(0);
      if (pos < tokens.length) {
        const t = tokens[pos];
        throw syntaxErr(t.t === 'op' && t.v === ')' ? 'Unmatched “)”' : `Unexpected “${srcOf(t)}”`);
      }
      return evaluateAst(ast, ctx);
    })();
    return { ok: true, value: valueOut === 0 ? 0 : checkNum(valueOut), expr: closeOpenParens(expr) };
  } catch (err) {
    if (err instanceof CalcError) return { ok: false, error: err.message, kind: err.kind };
    return { ok: false, error: 'Invalid expression', kind: 'syntax' };
  }
}

function mulberry(seed: number) {
  let t = seed >>> 0;
  return () => {
    let e = (t = (t + 0x6d2b79f5) >>> 0);
    e = Math.imul(e ^ (e >>> 15), 1 | e);
    e ^= e + Math.imul(e ^ (e >>> 7), 61 | e);
    return ((e ^ (e >>> 14)) >>> 0) / 0x100000000;
  };
}

const trimZeros = (s: string) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s);
function formatExp(mantissa: string, exp: number, plain: boolean): string {
  return plain ? `${mantissa}e${exp}` : `${mantissa}×10${String(exp).replace(/[0-9-]/g, (c) => (c === '-' ? '⁻' : SUPERSCRIPTS[Number(c)]))}`;
}
function fmtNumber(v: number, opts: { notation?: string; plain?: boolean; group?: boolean; digits?: number } = {}): string {
  const { notation = 'auto', plain = false, group = false } = opts;
  const digits = Math.max(0, Math.min(15, Math.round(opts.digits ?? 4)));
  if (Number.isNaN(v)) return 'Error';
  if (!Number.isFinite(v)) return v > 0 ? '∞' : plain ? '-∞' : '−∞';
  const expParts = (d: number): [string, number] => {
    const [m, e] = v.toExponential(d).split('e');
    return [m, Number(e)];
  };
  let s: string;
  if (notation === 'fix') s = Math.abs(v) >= 1e21 ? formatExp(...expParts(digits), plain) : v.toFixed(digits);
  else if (notation === 'sci') s = formatExp(...expParts(digits), plain);
  else if (notation === 'eng') {
    const [, e] = expParts(14);
    let p = 3 * Math.floor(e / 3);
    let m = (v / 10 ** p).toFixed(digits);
    if (Math.abs(Number(m)) >= 1e3) { p += 3; m = (v / 10 ** p).toFixed(digits); }
    s = v === 0 ? formatExp((0).toFixed(digits), 0, plain) : formatExp(m, p, plain);
  } else if (v === 0) s = '0';
  else if (Number.isInteger(v) && Math.abs(v) < 1e15) s = String(v);
  else {
    const r = Number(v.toPrecision(12));
    const p = Math.floor(Math.log10(Math.abs(r)));
    if (p >= 12 || p < -9) {
      const [m, e] = r.toExponential(11).split('e');
      s = formatExp(trimZeros(m), Number(e), plain);
    } else s = trimZeros(r.toFixed(Math.max(0, 11 - p)));
  }
  if (/^-[0.]+(?:$|e|×)/.test(s)) s = s.slice(1);
  if (group && !plain) s = s.replace(/^(-?)(\d+)/, (_m, sign, num) => sign + num.replace(/\B(?=(\d{3})+(?!\d))/g, ','));
  return plain ? s : s.replace(/^-/, '−');
}

type KeyDef = {
  id: string; kind: string; label: ReactNode; aria: string; action?: string;
  insert?: string; op?: boolean; wide?: boolean; second?: { label: string; aria: string; insert: string; op?: boolean };
};
const makeFn = (id: string, label: string, aria: string, second?: { label: string; aria: string; insert: string }, insert?: string): KeyDef =>
  ({ id, kind: 'fn', label, aria, insert: insert ?? `${label}(`, second });
const makeInv = (id: string, aria: string): KeyDef =>
  ({ id, kind: 'fn', label: id, aria, insert: `${id}(`, second: { label: `${id}⁻¹`, aria: `Inverse ${id}`, insert: `${id}⁻¹(` } });

const LEFT_KEYS: KeyDef[] = [
  { id: 'shift', kind: 'ctl', action: 'shift', label: '2nd', aria: '2nd functions' },
  { id: 'mc', kind: 'mem', action: 'mc', label: 'MC', aria: 'Memory clear' },
  { id: 'mr', kind: 'mem', action: 'mr', label: 'MR', aria: 'Memory recall' },
  { id: 'ms', kind: 'mem', action: 'ms', label: 'MS', aria: 'Memory store' },
  { id: 'mplus', kind: 'mem', action: 'mplus', label: 'M+', aria: 'Add to memory' },
  { id: 'mminus', kind: 'mem', action: 'mminus', label: 'M−', aria: 'Subtract from memory' },
  makeInv('sin', 'Sine'), makeInv('cos', 'Cosine'), makeInv('tan', 'Tangent'),
  makeInv('sinh', 'Hyperbolic sine'), makeInv('cosh', 'Hyperbolic cosine'), makeInv('tanh', 'Hyperbolic tangent'),
  makeInv('sec', 'Secant'), makeInv('csc', 'Cosecant'), makeInv('cot', 'Cotangent'),
  makeFn('ln', 'ln', 'Natural logarithm', { label: 'eˣ', aria: 'e to the power', insert: 'e^(' }),
  makeFn('log', 'log', 'Logarithm base 10', { label: '10ˣ', aria: '10 to the power', insert: '10^(' }),
  makeFn('log2', 'log₂', 'Logarithm base 2', { label: '2ˣ', aria: '2 to the power', insert: '2^(' }),
  { id: 'sq', kind: 'fn', label: 'x²', aria: 'Square', insert: '²', op: true, second: { label: 'x³', aria: 'Cube', insert: '³', op: true } },
  { id: 'pow', kind: 'fn', label: 'xʸ', aria: 'Power', insert: '^', op: true, second: { label: 'ʸ√x', aria: 'nth root: root(x, n)', insert: 'root(' } },
  makeFn('sqrt', '√', 'Square root', { label: '∛', aria: 'Cube root', insert: '∛(' }),
  { id: 'recip', kind: 'fn', label: 'x⁻¹', aria: 'Reciprocal', insert: '⁻¹', op: true, second: { label: '|x|', aria: 'Absolute value', insert: 'abs(' } },
  makeFn('logb', 'logₙ', 'Logarithm to any base: logb(x, base)', undefined, 'logb('),
  { id: 'fact', kind: 'fn', label: 'n!', aria: 'Factorial', insert: '!', op: true, second: { label: 'Γ', aria: 'Gamma function', insert: 'Γ(' } },
  { id: 'ncr', kind: 'fn', label: 'nCr', aria: 'Combinations', insert: ' nCr ', op: true, second: { label: 'nPr', aria: 'Permutations', insert: ' nPr ', op: true } },
  makeFn('gcd', 'gcd', 'Greatest common divisor: gcd(a, b)', { label: 'lcm', aria: 'Least common multiple: lcm(a, b)', insert: 'lcm(' }),
  { id: 'mod', kind: 'fn', label: 'mod', aria: 'Modulo', insert: ' mod ', op: true },
  makeFn('floor', '⌊x⌋', 'Floor', { label: '⌈x⌉', aria: 'Ceiling', insert: 'ceil(' }, 'floor('),
  makeFn('round', 'rnd', 'Round: round(x) or round(x, decimals)', { label: 'sgn', aria: 'Sign', insert: 'sign(' }, 'round('),
  { id: 'rand', kind: 'fn', label: 'rand', aria: 'Random number from 0 to 1', insert: 'rand' },
  { id: 'pi', kind: 'fn', label: 'π', aria: 'Pi', insert: 'π', second: { label: 'τ', aria: 'Tau (2π)', insert: 'τ' } },
  { id: 'e', kind: 'fn', label: 'e', aria: 'Euler’s number', insert: 'e' },
  { id: 'phi', kind: 'fn', label: 'φ', aria: 'Golden ratio', insert: 'φ' },
  { id: 'const', kind: 'fn', action: 'const', label: 'const', aria: 'Physical constants' },
  { id: 'comma', kind: 'fn', label: ',', aria: 'Comma (separates values)', insert: ',' },
  { id: 'pct', kind: 'fn', label: '%', aria: 'Percent', insert: '%', op: true },
];
const numKey = (d: string): KeyDef => ({ id: d, kind: 'num', label: d, aria: d, insert: d });
const opKey = (id: string, label: string, aria: string): KeyDef => ({ id, kind: 'op', label, aria, insert: label, op: true });
const RIGHT_KEYS: KeyDef[] = [
  { id: '(', kind: 'fn', label: '(', aria: 'Open bracket', insert: '(' },
  { id: ')', kind: 'fn', label: ')', aria: 'Close bracket', insert: ')' },
  { id: 'sign', kind: 'fn', action: 'sign', label: '±', aria: 'Change sign' },
  { id: 'del', kind: 'danger', action: 'del', label: <Delete className="size-[18px]" strokeWidth={2.5} aria-hidden="true" />, aria: 'Delete' },
  { id: 'ac', kind: 'danger', action: 'ac', label: 'AC', aria: 'All clear' },
  numKey('7'), numKey('8'), numKey('9'), opKey('mul', '×', 'Multiply'), opKey('div', '÷', 'Divide'),
  numKey('4'), numKey('5'), numKey('6'), opKey('add', '+', 'Plus'), opKey('sub', '−', 'Minus'),
  numKey('1'), numKey('2'), numKey('3'),
  { id: 'exp', kind: 'fn', action: 'exp', label: '×10ˣ', aria: 'Times ten to the power (EXP)' },
  { id: 'ans', kind: 'fn', label: 'Ans', aria: 'Last answer', insert: 'Ans' },
  { ...numKey('0'), wide: true }, { id: 'dot', kind: 'num', label: '.', aria: 'Decimal point', insert: '.' },
  { id: 'eq', kind: 'eq', action: 'eq', label: '=', aria: 'Equals', wide: true },
];
const KEY_BG: Record<string, string> = {
  num: 'bg-[var(--surface)]', fn: 'bg-[var(--surface-2)]', op: 'bg-[var(--cat)] text-[#111]',
  mem: 'bg-[var(--surface-2)]', ctl: 'bg-[var(--surface-2)]', danger: 'bg-[var(--coral)] text-[#111]',
  eq: 'bg-[var(--ink)] text-[var(--paper)]',
};
const KEY_SIZE: Record<string, string> = {
  num: 'text-[18px]', fn: 'text-[13px]', op: 'text-[20px]', mem: 'text-[12px]',
  ctl: 'text-[13px]', danger: 'text-[14px]', eq: 'text-[22px]',
};

function CalcKey({ k, shift, onPress }: { k: KeyDef; shift: boolean; onPress: (k: KeyDef) => void }) {
  const isSecond = shift && !!k.second;
  const key = isSecond ? k.second! : k;
  const active = isSecond || (k.action === 'shift' && shift);
  return (
    <button
      type="button"
      data-const-key={k.action === 'const' || undefined}
      aria-label={key.aria}
      aria-pressed={k.action === 'shift' ? shift : undefined}
      title={key.aria}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onPress(k)}
      className={cn(
        'press flex h-11 touch-manipulation flex-col items-center justify-center gap-0.5 rounded-md border border-[var(--edge)] font-mono leading-none font-black shadow-[var(--sh-sm)] select-none',
        k.wide && 'col-span-2', KEY_SIZE[k.kind],
        active ? 'bg-[var(--yellow)] text-[#111]' : KEY_BG[k.kind],
      )}
    >
      {k.second && <span className="text-[9px] leading-none font-bold opacity-60">{isSecond ? k.label : k.second.label}</span>}
      <span className="leading-none">{key.label}</span>
    </button>
  );
}

const TRAILING_NUM = /(?:(?:\d+\.?\d*|\.\d+)(?:E[+−-]?\d*)?|[A-Za-zπφτₐ]+)$/;
const SUP_CHARS = /[!%⁰¹²³⁴⁵⁶⁷⁸⁹⁻]/;
function findTokenStart(s: string): number {
  let t = s.length;
  while (t > 0 && SUP_CHARS.test(s[t - 1])) t--;
  if (s[t - 1] === ')') {
    let depth = 0;
    for (let i = t - 1; i >= 0; i--) {
      if (s[i] === ')') depth++;
      else if (s[i] === '(' && --depth === 0) {
        t = i;
        const fn = /[A-Za-z√∛Γ₀-₉ₐ]+(?:⁻¹)?$/.exec(s.slice(0, t));
        return fn ? t - fn[0].length : t;
      }
    }
    return -1;
  }
  const m = TRAILING_NUM.exec(s.slice(0, t));
  return m ? t - m[0].length : t < s.length ? t : -1;
}
const OP_POST_KEYS = new Set(['+', '−', '×', '÷', '^', '!', '%', '²', '³']);
const KEY_CHAR_MAP: Record<string, string> = { '*': '×', '/': '÷', '-': '−' };
const KEY_CHARS = /^[0-9.,;+−×÷^()!%a-zA-Zπφτ√∛²³]$/;
const normaliseInput = (s: string) => s.replace(/\*\*/g, '^').replace(/[*/-]/g, (c) => KEY_CHAR_MAP[c] ?? c);
const ANGLE_LABEL: Record<string, string> = { deg: 'degrees', rad: 'radians', grad: 'gradians' };
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function ScientificCalculatorProTool() {
  const [expr, setExpr] = useState('');
  const [angle, setAngle] = useState('deg');
  const [notation, setNotation] = useState('auto');
  const [digits, setDigits] = useState(4);
  const [shift, setShift] = useState(false);
  const [memory, setMemory] = useState(0);
  const [ans, setAns] = useState(0);
  const [history, setHistory] = useState<Array<{ id: number; expr: string; value: number }>>([]);
  const [result, setResult] = useState<{ expr: string; value: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [seed, setSeed] = useState(randomSeed);
  const [constOpen, setConstOpen] = useState(false);
  const [coarse] = useState(() => window.matchMedia?.('(pointer: coarse)').matches ?? false);

  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const constRef = useRef<HTMLDivElement>(null);
  const caretRef = useRef<number | null>(null);
  const pendingCaret = useRef<number | null>(null);
  const historyId = useRef(1);
  const fmtOpts = { notation, digits };
  const formatGroup = (v: number) => fmtNumber(v, { ...fmtOpts, group: true });
  const formatPlain = (v: number) => fmtNumber(v, { ...fmtOpts, plain: true });

  const live = useMemo(() => (expr.trim() ? calcEvaluate(expr, { angle, ans, memory, random: mulberry(seed) }) : null), [expr, angle, ans, memory, seed]);
  const displayValue = result ? result.value : live?.ok ? live.value : null;
  const setExprAt = (next: string, caret = next.length) => {
    pendingCaret.current = caret;
    setExpr(next);
  };
  useLayoutEffect(() => {
    const el = inputRef.current;
    const caret = pendingCaret.current;
    if (el && caret !== null) {
      pendingCaret.current = null;
      caretRef.current = caret;
      if (document.activeElement === el) el.setSelectionRange(caret, caret);
      if (caret >= el.value.length) el.scrollLeft = el.scrollWidth;
    }
  }, [expr]);

  const selection = (): [number, number] => {
    const el = inputRef.current;
    if (el && document.activeElement === el) return [el.selectionStart ?? expr.length, el.selectionEnd ?? expr.length];
    const c = Math.min(caretRef.current ?? expr.length, expr.length);
    return [c, c];
  };
  const insert = (text: string, isOp = false) => {
    setError(null);
    if (result) {
      setResult(null);
      setExprAt(isOp ? `Ans${text}` : text);
      return;
    }
    const [a, b] = selection();
    setExprAt(expr.slice(0, a) + text + expr.slice(b), a + text.length);
  };
  const backspace = () => {
    setError(null);
    setResult(null);
    const [a, b] = selection();
    if (a !== b) return setExprAt(expr.slice(0, a) + expr.slice(b), a);
    const cut = (() => {
      const s = expr.slice(0, a).replace(/\s+$/, '');
      if (s.length < a && s.length > 0 && !/(?:mod|nCr|nPr)$/.test(s)) return s;
      const m = /(?:[A-Za-z√∛Γ₀-₉ₐ]+(?:⁻¹)?\(|\s*(?:mod|nCr|nPr)\s*|Ans|Nₐ|⁻¹)$/.exec(s);
      return m && m[0].length > 1 ? s.slice(0, -m[0].length) : s.slice(0, -1);
    })();
    setExprAt(cut + expr.slice(a), cut.length);
  };
  const clearAll = () => {
    setError(null);
    setResult(null);
    setShift(false);
    setConstOpen(false);
    setExprAt('');
  };
  const equals = () => {
    if (result) return result.value;
    if (!expr.trim()) return null;
    const r = calcEvaluate(expr, { angle, ans, memory, random: mulberry(seed) });
    if (!r.ok) { setError(r.error); return null; }
    setAns(r.value);
    setHistory((h) => [{ id: historyId.current++, expr: r.expr, value: r.value }, ...h].slice(0, 100));
    setResult({ expr: r.expr, value: r.value });
    setError(null);
    setSeed(randomSeed());
    setExprAt(r.expr);
    return r.value;
  };
  const toggleSign = () => {
    setError(null);
    if (result) { setResult(null); setExprAt('−Ans'); return; }
    const [a, b] = selection();
    const cut = (() => {
      const open = findTokenStart(expr.slice(0, a));
      if (open < 0) return /^(?:[(+\-−×÷*/^,E\s])[−-]$/.test(expr) ? expr.slice(0, -1) : expr + '−';
      const head = expr.slice(0, open);
      const tail = expr.slice(open);
      if (tail.startsWith('(−') && tail.endsWith(')') && findTokenStart(tail.slice(2, -1)) === -1) return head + tail.slice(2, -1);
      const last = head.at(-1);
      if (last === '+') return head.slice(0, -1) + '−' + tail;
      if (last === '−' || last === '-') {
        const unary = head.length === 1 || /[(+\-−×÷*/^,E\s]/.test(head.at(-2) ?? '');
        return head.slice(0, -1) + (unary ? '' : '+') + tail;
      }
      return last === undefined || /[(+\-−×÷*/^,E\s]/.test(last) ? head + '−' + tail : `${head}(−${tail})`;
    })();
    setExprAt(cut + expr.slice(b), cut.length);
  };
  const expKey = () => {
    const [a] = selection();
    insert(!result && /[\d.]$/.test(expr.slice(0, a)) ? 'E' : '1E');
  };
  const press = (k: KeyDef) => {
    const def = shift && k.second ? k.second : k;
    if (k.action !== 'shift' && k.action !== 'const') setShift(false);
    if (k.action !== 'const') setConstOpen(false);
    switch (k.action) {
      case 'shift': setShift((v) => !v); return;
      case 'const': setConstOpen((v) => !v); return;
      case 'mc': setMemory(0); return;
      case 'mr': insert('M'); return;
      case 'ms': case 'mplus': case 'mminus': {
        const v = result || expr.trim() ? equals() : ans;
        if (v === null) return;
        setMemory((m) => k.action === 'ms' ? v : k.action === 'mplus' ? m + v : m - v);
        return;
      }
      case 'del': return backspace();
      case 'ac': return clearAll();
      case 'sign': return toggleSign();
      case 'exp': return expKey();
      case 'eq': return void equals();
    }
    if (def.insert) insert(def.insert, def.op);
  };
  const typeChar = (ch: string): boolean => {
    const mapped = KEY_CHAR_MAP[ch] ?? ch;
    if (!KEY_CHARS.test(mapped)) return false;
    insert(mapped, OP_POST_KEYS.has(mapped));
    return true;
  };
  const onKeyDown = useRef<(e: KeyboardEvent) => void>(() => {});
  useLayoutEffect(() => {
    onKeyDown.current = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey !== e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (!(t === inputRef.current || (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) || (t?.closest?.('[role="dialog"]') && !rootRef.current?.contains(t)))) {
        if (constOpen && e.key === 'Escape') { e.preventDefault(); setConstOpen(false); return; }
        if ((e.key === 'Enter' || e.key === ' ') && t?.closest?.("button, a, [role='radio']")) return;
        if (e.key === 'Enter' || e.key === '=') { e.preventDefault(); equals(); }
        else if (e.key === 'Escape' || e.key === 'Delete') { e.preventDefault(); clearAll(); }
        else if (e.key === 'Backspace') { e.preventDefault(); backspace(); }
        else if (typeChar(e.key)) e.preventDefault();
      }
    };
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyDown.current(e);
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  useEffect(() => {
    if (!constOpen) return;
    const close = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!constRef.current?.contains(t) && !t?.closest?.('[data-const-key]')) setConstOpen(false);
    };
    window.addEventListener('pointerdown', close);
    return () => window.removeEventListener('pointerdown', close);
  }, [constOpen]);

  useToolStatus(error
    ? { text: error, tone: 'error' }
    : result ? { text: `= ${formatGroup(result.value)}`, tone: 'success' }
      : live?.ok ? `= ${formatGroup(live.value)}` : `Angles in ${ANGLE_LABEL[angle]}`);
  const inlineError = result || error || !live || live.ok ? null : live.error;

  return (
    <ToolPage wide>
      <div ref={rootRef} className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
        <section aria-label="Calculator" className="card @container flex min-w-0 flex-col gap-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-center gap-2" onMouseDown={(e) => e.preventDefault()}>
            <SegmentedControl label="Angle unit" size="xs" value={angle} onChange={setAngle} options={[
              { value: 'deg', label: 'DEG', title: 'Degrees' },
              { value: 'rad', label: 'RAD', title: 'Radians' },
              { value: 'grad', label: 'GRAD', title: 'Gradians (400 per turn)' },
            ]} />
            <SegmentedControl label="Number format" size="xs" value={notation} onChange={setNotation} options={[
              { value: 'auto', label: 'Norm', title: 'Up to 12 significant digits' },
              { value: 'fix', label: 'Fix', title: 'Fixed number of decimals' },
              { value: 'sci', label: 'Sci', title: 'Scientific notation (×10ⁿ)' },
              { value: 'eng', label: 'Eng', title: 'Engineering notation (exponent a multiple of 3)' },
            ]} />
          </div>
          {notation !== 'auto' && (
            <label className="-mt-1 flex items-center gap-2 text-xs font-semibold">
              Decimals
              <Select aria-label="Decimals" value={String(digits)} onChange={(e) => setDigits(Number(e.target.value))} className="w-[72px]">
                {Array.from({ length: 13 }, (_, i) => <option key={i} value={i}>{i}</option>)}
              </Select>
            </label>
          )}
          <div className="rounded-md border border-[var(--edge)] bg-[var(--field)] p-3">
            <div className="flex min-w-0 items-center gap-1.5 font-mono text-[10px] font-black tracking-wider uppercase">
              <span className="rounded-[3px] border-[1.5px] border-[var(--edge)] px-1 leading-[15px]">{angle}</span>
              {shift && <span className="rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--yellow)] px-1 leading-[15px] text-[#111]">2nd</span>}
              {memory !== 0 && <span className="truncate rounded-[3px] border-[1.5px] border-[var(--edge)] px-1 leading-[15px] normal-case" title="Memory">M = {formatGroup(memory)}</span>}
              <span className="ml-auto truncate tracking-normal text-secondary normal-case">Ans = {formatGroup(ans)}</span>
            </div>
            <input
              ref={inputRef}
              aria-label="Expression"
              value={expr}
              inputMode={coarse ? 'none' : undefined}
              autoFocus={!coarse}
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              placeholder="e.g. 2sin(30) + √(16) × 3!"
              onChange={(e) => {
                const pos = e.target.selectionStart ?? e.target.value.length;
                const a = normaliseInput(e.target.value.slice(0, pos));
                setError(null);
                setResult(null);
                setExprAt(a + normaliseInput(e.target.value.slice(pos)), a.length);
              }}
              onSelect={(e) => { caretRef.current = e.currentTarget.selectionStart; }}
              onMouseUp={(e) => { if (result && (e.currentTarget.selectionStart ?? 0) < e.currentTarget.value.length) setResult(null); }}
              onKeyDown={(e) => {
                if (e.metaKey || e.ctrlKey) return;
                if (e.key === 'Enter' || e.key === '=' || e.key === 'Escape') {
                  e.preventDefault();
                  if (e.key === 'Escape') clearAll(); else equals();
                } else if (result && (e.key.length === 1 && e.key !== ' ' ? typeChar(e.key) && e.preventDefault() : /^(Arrow|Home|End)/.test(e.key) && setResult(null))) {
                }
              }}
              className="mt-2 w-full bg-transparent text-right font-mono text-[19px] text-primary placeholder:text-[var(--ink-4)] focus:outline-none"
            />
            <div className="mt-1 flex min-h-[48px] items-end gap-2">
              <CopyButton iconOnly size="xs" label="Copy result" text={() => (displayValue === null ? '' : formatPlain(displayValue))} disabled={displayValue === null} />
              <output
                aria-live="polite"
                className={cn(
                  'min-w-0 flex-1 text-right font-mono leading-tight tabular-nums break-all',
                  error ? 'text-[16px] font-black text-danger' : inlineError ? 'text-[13px] font-semibold text-muted'
                    : cn('text-[28px] font-black sm:text-[34px]', result ? 'text-primary' : 'text-muted'),
                )}
              >
                {error ?? (result ? formatGroup(result.value) : live?.ok ? formatGroup(live.value) : inlineError ?? '0')}
              </output>
            </div>
          </div>

          <div className="grid gap-3 @xl:grid-cols-[6fr_5fr]">
            <div className="relative grid grid-cols-6 content-start gap-1.5">
              {LEFT_KEYS.map((k) => <CalcKey key={k.id} k={k} shift={shift} onPress={press} />)}
              {constOpen && (
                <div ref={constRef} role="menu" aria-label="Physical constants" className="card anim-pop absolute inset-x-0 bottom-[56px] z-30 p-1.5">
                  <p className="label px-2 pt-1 pb-1.5">Physical constants</p>
                  {PHYSICAL_CONSTANTS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="menuitem"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => { insert(c.symbol); setConstOpen(false); }}
                      className="flex w-full items-center gap-3 rounded-md px-2 py-1.5 text-left hover:bg-hover"
                    >
                      <span className="w-8 shrink-0 font-mono text-[17px] font-black">{c.symbol}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-semibold">{c.name}</span>
                        <span className="block truncate font-mono text-2xs text-secondary">{fmtNumber(c.value)} {c.unit}</span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-5 content-start gap-1.5">
              {RIGHT_KEYS.map((k) => <CalcKey key={k.id} k={k} shift={shift} onPress={press} />)}
            </div>
          </div>
        </section>

        <section aria-label="History" className="card flex min-w-0 flex-col p-4">
          <div className="mb-2 flex items-center gap-2">
            <h2 className="label flex items-center gap-2"><History className="size-3.5" strokeWidth={3} aria-hidden="true" /> History</h2>
            {history.length > 0 && <span className="label text-muted">{history.length}</span>}
            <span className="ml-auto"><IconButton icon={Trash2} label="Clear history" size="xs" onClick={() => setHistory([])} disabled={!history.length} /></span>
          </div>
          {history.length === 0
            ? <p className="text-sm text-secondary">Results appear here. Click an expression to edit it again, or a result to insert it into the current calculation.</p>
            : (
              <ul className="flex max-h-[460px] flex-col divide-y-2 divide-[var(--line-soft)] overflow-y-auto pr-1">
                {history.map((h) => (
                  <li key={h.id} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <button type="button" title="Edit this expression" onClick={() => { setError(null); setResult(null); setExprAt(h.expr); }} className="block w-full truncate text-left font-mono text-xs text-secondary hover:underline">{h.expr}</button>
                      <button type="button" title="Insert this result" onClick={() => {
                        let s = String(Number(h.value.toPrecision(15))).replace('e+', 'E').replace('e', 'E').replace(/-/g, '−');
                        insert(h.value < 0 ? `(${s})` : s);
                      }} className="block w-full truncate text-left font-mono text-[17px] font-black hover:underline">= {formatGroup(h.value)}</button>
                    </div>
                    <CopyButton iconOnly size="xs" text={formatPlain(h.value)} label="Copy result" />
                  </li>
                ))}
              </ul>
            )}
          <div className="mt-auto flex flex-col gap-2 pt-4 text-2xs text-secondary">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="flex items-center gap-1"><Kbd combo="enter" /> equals</span>
              <span className="flex items-center gap-1"><Kbd combo="backspace" /> delete</span>
              <span className="flex items-center gap-1"><Kbd combo="esc" /> clear</span>
              <span className="flex items-center gap-1"><Kbd combo="^" /> power</span>
              <span className="flex items-center gap-1"><Kbd combo="!" /> factorial</span>
            </p>
            <p className="leading-relaxed">You can also type: sin cos tan sec csc cot (asin… or sin⁻¹ for inverses), sinh cosh tanh, ln log log2 logb(x, base), exp sqrt cbrt root(x, n), abs floor ceil round(x, n) sign, a mod b, n nCr r, n nPr r, gcd(a, b), lcm(a, b), rand · pi e phi tau c g h NA k · Ans, M. 50 + 10% = 55.</p>
          </div>
        </section>
      </div>
    </ToolPage>
  );
}

