import { useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Copy, Download, Shuffle, Upload, X } from 'lucide-react';
import { Button, Checkbox, CopyButton, Field, NumberInput, SegmentedControl, ToolPage, useToolStatus } from '../shared/kit';
import { FIND_INPUT, LINE_INPUT } from './text-samples';


const TEXTAREA_CLS =
  'min-h-0 w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]';

const ICON_BTN_CLS =
  'inline-flex shrink-0 items-center justify-center rounded-md transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-35 size-7 text-primary hover:bg-hover active:bg-active';

const RADIO_CLS =
  'flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35';
const RADIO_ON = 'bg-[var(--ink)] text-[var(--paper)]';
const RADIO_OFF = 'text-primary hover:bg-hover';

function IconBtn({ label, onClick, icon: Icon }: { label: string; onClick: () => void; icon: typeof Copy }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className={ICON_BTN_CLS}>
      <Icon className="size-4" aria-hidden="true" />
    </button>
  );
}

function Panel({
  title,
  sub,
  actions,
  children,
}: {
  title: string;
  sub?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat min-h-[220px]">
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
        <h2 className="label text-primary">{title}</h2>
        {sub}
        <div className="ml-auto flex items-center gap-0.5">{actions}</div>
      </header>
      {children}
    </section>
  );
}

function RadioBar<T extends string>({
  label,
  value,
  onChange,
  options,
  small = false,
}: {
  label: string;
  value: T;
  onChange: (v: T) => void;
  options: Array<{ value: T; label: string }>;
  small?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={value === opt.value}
          onClick={() => onChange(opt.value)}
          className={`${RADIO_CLS} ${small ? 'h-6 text-2xs' : 'h-7 text-xs'} ${value === opt.value ? RADIO_ON : RADIO_OFF}`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

function InputPanel({
  title,
  ariaLabel,
  value,
  onChange,
  sans = false,
  placeholder = 'Type, paste or drop a text file',
}: {
  title: string;
  ariaLabel: string;
  value: string;
  onChange: (v: string) => void;
  sans?: boolean;
  placeholder?: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <Panel
      title={title}
      actions={
        <>
          <input
            ref={fileRef}
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            type="file"
            accept=".txt,.md,.log,.csv,text/*"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void f.text().then(onChange);
            }}
          />
          <IconBtn label="Open file" icon={Upload} onClick={() => fileRef.current?.click()} />
          <IconBtn label="Clear" icon={X} onClick={() => onChange('')} />
        </>
      }
    >
      <textarea
        aria-label={ariaLabel}
        placeholder={placeholder}
        spellCheck={false}
        wrap="soft"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${TEXTAREA_CLS}${sans ? ' font-sans text-[14px]' : ''}`}
      />
    </Panel>
  );
}

function OutputPanel({
  title,
  sub,
  ariaLabel,
  value,
  copyLabel,
  sans = false,
  filename,
}: {
  title: string;
  sub?: ReactNode;
  ariaLabel: string;
  value: string;
  copyLabel: string;
  sans?: boolean;
  filename: string;
}) {
  return (
    <Panel
      title={title}
      sub={sub}
      actions={
        <>
          <CopyButton iconOnly label={copyLabel} text={value} className={ICON_BTN_CLS} />
          <IconBtn
            label="Download"
            icon={Download}
            onClick={() => {
              const blob = new Blob([value], { type: 'text/plain;charset=utf-8' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = filename;
              a.click();
              URL.revokeObjectURL(url);
            }}
          />
        </>
      }
    >
      <textarea
        aria-label={ariaLabel}
        readOnly
        spellCheck={false}
        wrap="soft"
        value={value}
        className={`${TEXTAREA_CLS}${sans ? ' font-sans text-[14px]' : ''}`}
      />
    </Panel>
  );
}


const LOREM_WORDS =
  'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(
    ' ',
  );

const LOREM_CLASSIC = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit.';

function loremText(unit: 'paragraphs' | 'sentences' | 'words', count: number, classic: boolean, seed: number): string {
  let state = seed >>> 0 || 1;
  const rand = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
  const word = () => LOREM_WORDS[Math.floor(rand() * LOREM_WORDS.length)];
  const sentence = () => {
    const len = 6 + Math.floor(10 * rand());
    const parts = Array.from({ length: len }, word);
    if (len > 8 && rand() < 0.5) parts[Math.floor(len / 2)] += ',';
    const text = parts.join(' ');
    return text[0].toUpperCase() + text.slice(1) + '.';
  };
  const n = Math.max(1, Math.min(1000, Math.floor(count)));
  if (unit === 'words') {
    const out = Array.from({ length: n }, word);
    if (classic) out.splice(0, Math.min(5, n), ...['lorem', 'ipsum', 'dolor', 'sit', 'amet'].slice(0, Math.min(5, n)));
    return out.join(' ');
  }
  if (unit === 'sentences') {
    const out = Array.from({ length: n }, sentence);
    if (classic) out[0] = LOREM_CLASSIC;
    return out.join(' ');
  }
  const paragraphs = Array.from({ length: n }, () =>
    Array.from({ length: 4 + Math.floor(4 * rand()) }, sentence).join(' '),
  );
  if (classic) paragraphs[0] = `${LOREM_CLASSIC} ${paragraphs[0]}`;
  return paragraphs.join('\n\n');
}

function LoremTool() {
  const [unit, setUnit] = useState<'paragraphs' | 'sentences' | 'words'>('paragraphs');
  const [count, setCount] = useState(3);
  const [classic, setClassic] = useState(true);
  const [wrap, setWrap] = useState(false);
  const [seed, setSeed] = useState(42);

  const text = useMemo(() => loremText(unit, count, classic, seed), [unit, count, classic, seed]);
  const shown = wrap && unit === 'paragraphs'
    ? text
        .split('\n\n')
        .map((p) => `<p>${p}</p>`)
        .join('\n')
    : text;

  const words = text.split(/\s+/).filter(Boolean).length;
  useToolStatus(`${words} words · ${text.length} characters`);

  const max = unit === 'words' ? 1000 : 50;

  return (
    <ToolPage>
      <div className="card flex flex-wrap items-end gap-4 p-4">
        <Field label="Generate">
          <SegmentedControl
            label="Unit"
            value={unit}
            onChange={setUnit}
            options={[
              { value: 'paragraphs', label: 'Paragraphs' },
              { value: 'sentences', label: 'Sentences' },
              { value: 'words', label: 'Words' },
            ]}
          />
        </Field>
        <Field label="How many">
          {(id) => <NumberInput id={id} value={count} min={1} max={max} onChange={setCount} className="w-24" />}
        </Field>
        <Checkbox checked={classic} onChange={setClassic} label="Start with “Lorem ipsum…”" />
        {unit === 'paragraphs' && (
          <Checkbox checked={wrap} onChange={setWrap} label="Wrap in <p> tags" />
        )}
        <div className="ml-auto flex gap-2">
          <Button variant="secondary" icon={Shuffle} onClick={() => setSeed((prev) => (0x41c64e6d * prev + 12345) % 0x7fffffff)}>
            Shuffle
          </Button>
          <CopyButton text={shown} />
        </div>
      </div>
      <article className="card p-6 text-[15px] leading-relaxed whitespace-pre-wrap">{shown}</article>
    </ToolPage>
  );
}


function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function FindReplaceTool() {
  const [find, setFind] = useState('dog');
  const [replace, setReplace] = useState('cat');
  const [useRegex, setUseRegex] = useState(false);
  const [matchCase, setMatchCase] = useState(false);
  const [wholeWords, setWholeWords] = useState(true);
  const [input, setInput] = useState(FIND_INPUT);

  const { output, count } = useMemo(() => {
    if (find === '') return { output: input, count: 0 };
    let pattern = useRegex ? find : escapeRegExp(find);
    if (wholeWords) pattern = `\\b${pattern}\\b`;
    let re: RegExp;
    try {
      re = new RegExp(pattern, matchCase ? 'g' : 'gi');
    } catch {
      return { output: input, count: 0 };
    }
    let n = 0;
    const out = input.replace(re, (...args) => {
      n++;
      return replace;
    });
    return { output: out, count: n };
  }, [input, find, replace, useRegex, matchCase, wholeWords]);

  useToolStatus(`${count} ${count === 1 ? 'replacement' : 'replacements'}`);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <div className="flex min-w-[200px] flex-1 flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Find</label>
          <input
            className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 w-full h-9 font-mono"
            spellCheck={false}
            aria-invalid={false}
            placeholder="Text"
            value={find}
            onChange={(e) => setFind(e.target.value)}
          />
        </div>
        <div className="flex min-w-[200px] flex-1 flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Replace with</label>
          <input
            className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 w-full h-9 font-mono"
            spellCheck={false}
            value={replace}
            onChange={(e) => setReplace(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 pb-1.5">
          <Checkbox checked={useRegex} onChange={setUseRegex} label="Regex" />
          <Checkbox checked={matchCase} onChange={setMatchCase} label="Match case" />
          <Checkbox checked={wholeWords} onChange={setWholeWords} label="Whole words" />
        </div>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <InputPanel title="Input" ariaLabel="Input" value={input} onChange={setInput} sans />
        <OutputPanel
          title="Output"
          sub={
            <span className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">
              {count} replaced
            </span>
          }
          ariaLabel="Output"
          value={output}
          copyLabel="Copy output"
          sans
          filename="replaced.txt"
        />
      </div>
    </div>
  );
}


function LineNumbersTool() {
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [start, setStart] = useState(1);
  const [separator, setSeparator] = useState('. ');
  const [align, setAlign] = useState(true);
  const [skipEmpty, setSkipEmpty] = useState(false);
  const [input, setInput] = useState(LINE_INPUT);

  const output = useMemo(() => {
    if (input === '') return '';
    const lines = input.split(/\r?\n/);
    if (mode === 'remove') {
      return lines.map((l) => l.replace(/^\s*\d+\s*[.):\-\]]?\s?/, '')).join('\n');
    }
    const nums: Array<number | null> = [];
    let next = start;
    for (const l of lines) {
      if (skipEmpty && l.trim() === '') {
        nums.push(null);
      } else {
        nums.push(next++);
      }
    }
    const maxNum = next - 1;
    const width = align ? String(Math.max(Math.abs(start), Math.abs(maxNum))).length : 0;
    return lines
      .map((l, i) => {
        const n = nums[i];
        if (n === null) return l;
        const label = align ? String(n).padStart(width, ' ') : String(n);
        return `${label}${separator}${l}`;
      })
      .join('\n');
  }, [input, mode, start, separator, align, skipEmpty]);

  const lineCount = output === '' ? 0 : output.split('\n').length;
  useToolStatus(`${lineCount} lines`);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <RadioBar
          label="Mode"
          value={mode}
          onChange={setMode}
          options={[
            { value: 'add', label: 'Add numbers' },
            { value: 'remove', label: 'Remove numbers' },
          ]}
        />
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Start at</label>
          <div className="relative w-20">
            <input
              inputMode="decimal"
              className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 h-9 w-full tabular-nums"
              step={1}
              type="number"
              value={start}
              onChange={(e) => setStart(Number(e.target.value) || 1)}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Separator</label>
          <input
            className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 h-9 w-20 font-mono"
            spellCheck={false}
            value={separator}
            onChange={(e) => setSeparator(e.target.value)}
          />
        </div>
        <div className="flex gap-4 pb-1.5">
          <Checkbox checked={align} onChange={setAlign} label="Align numbers" />
          <Checkbox checked={skipEmpty} onChange={setSkipEmpty} label="Skip empty lines" />
        </div>
      </div>
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <InputPanel title="Input" ariaLabel="Input" value={input} onChange={setInput} />
        <OutputPanel title="Output" ariaLabel="Output" value={output} copyLabel="Copy output" filename="numbered.txt" />
      </div>
    </div>
  );
}

export const textSimpleLiveTools: Record<string, ComponentType> = {
  'find-replace': FindReplaceTool,
  'line-numbers': LineNumbersTool,
  'lorem-ipsum': LoremTool,
};
