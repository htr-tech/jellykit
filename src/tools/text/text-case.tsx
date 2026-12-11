import { useState, type ComponentType } from 'react';
import { usePendingFile } from '../shared/ui';
import { X } from 'lucide-react';
import { CopyButton, ToolPage, useToolStatus } from '../shared/kit';


const MINOR_WORDS = new Set('a an and as at but by for if in nor of on or per the to vs via with'.split(' '));

function capFirst(w: string): string {
  return w ? w[0].toLocaleUpperCase() + w.slice(1).toLocaleLowerCase() : w;
}

function titleCaseLine(line: string): string {
  let index = 0;
  return line.replace(/[\p{L}\p{N}][\p{L}\p{N}'’]*/gu, (word) => {
    const first = index++ === 0;
    const lower = word.toLocaleLowerCase();
    if (!first && MINOR_WORDS.has(lower)) return lower;
    if (word.length > 1 && word === word.toLocaleUpperCase() && /\p{L}/u.test(word)) return word;
    return capFirst(word);
  });
}

function sentenceCaseLine(line: string): string {
  return line
    .toLocaleLowerCase()
    .replace(/(^\s*|[.!?]\s+)(\p{L})/gu, (_m, gap: string, ch: string) => gap + ch.toLocaleUpperCase())
    .replace(/\bi\b/g, 'I');
}

function alternatingCaseLine(line: string): string {
  let i = 0;
  return [...line]
    .map((ch) => {
      if (!/\p{L}/u.test(ch)) return ch;
      const out = i % 2 ? ch.toLocaleUpperCase() : ch.toLocaleLowerCase();
      i++;
      return out;
    })
    .join('');
}

function inverseCaseLine(line: string): string {
  return [...line]
    .map((ch) => (ch === ch.toLocaleUpperCase() ? ch.toLocaleLowerCase() : ch.toLocaleUpperCase()))
    .join('');
}

function wordParts(line: string): string[] {
  return line
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function convertLine(line: string, id: string): string {
  switch (id) {
    case 'lower':
      return line.toLocaleLowerCase();
    case 'upper':
      return line.toLocaleUpperCase();
    case 'title':
      return titleCaseLine(line);
    case 'sentence':
      return sentenceCaseLine(line);
    case 'alternating':
      return alternatingCaseLine(line);
    case 'inverse':
      return inverseCaseLine(line);
    default:
      break;
  }
  const parts = wordParts(line);
  if (!parts.length) return line;
  switch (id) {
    case 'camel':
      return parts.map((w, i) => (i ? capFirst(w) : w.toLocaleLowerCase())).join('');
    case 'pascal':
      return parts.map(capFirst).join('');
    case 'snake':
      return parts.map((w) => w.toLocaleLowerCase()).join('_');
    case 'screaming':
      return parts.map((w) => w.toLocaleUpperCase()).join('_');
    case 'kebab':
      return parts.map((w) => w.toLocaleLowerCase()).join('-');
    case 'train':
      return parts.map(capFirst).join('-');
    case 'dot':
      return parts.map((w) => w.toLocaleLowerCase()).join('.');
    case 'path':
      return parts.map((w) => w.toLocaleLowerCase()).join('/');
    default:
      return line;
  }
}

function convert(text: string, id: string): string {
  return text
    .split('\n')
    .map((line) => convertLine(line, id))
    .join('\n');
}

type CaseVariant = { id: string; label: string; example: string };

const VARIANTS: CaseVariant[] = [
  { id: 'lower', label: 'lowercase', example: 'hello world' },
  { id: 'upper', label: 'UPPERCASE', example: 'HELLO WORLD' },
  { id: 'title', label: 'Title Case', example: 'Hello World' },
  { id: 'sentence', label: 'Sentence case', example: 'Hello world' },
  { id: 'camel', label: 'camelCase', example: 'helloWorld' },
  { id: 'pascal', label: 'PascalCase', example: 'HelloWorld' },
  { id: 'snake', label: 'snake_case', example: 'hello_world' },
  { id: 'screaming', label: 'SCREAMING_SNAKE', example: 'HELLO_WORLD' },
  { id: 'kebab', label: 'kebab-case', example: 'hello-world' },
  { id: 'train', label: 'Train-Case', example: 'Hello-World' },
  { id: 'dot', label: 'dot.case', example: 'hello.world' },
  { id: 'path', label: 'path/case', example: 'hello/world' },
  { id: 'alternating', label: 'aLtErNaTiNg', example: 'hElLo wOrLd' },
  { id: 'inverse', label: 'iNVERSE', example: 'hELLO wORLD' },
];

const DEFAULT_INPUT = 'Everything runs locally in your browser';

function CaseStudio({ lead }: { lead?: string }) {
  const [input, setInput] = useState(DEFAULT_INPUT);
  usePendingFile((f) => { void f.text().then(setInput); });
  useToolStatus('Converted locally as you type');

  const ordered = lead
    ? [...VARIANTS.filter((v) => v.id === lead), ...VARIANTS.filter((v) => v.id !== lead)]
    : VARIANTS;

  return (
    <ToolPage>
      <section className="card-flat flex min-h-0 min-w-0 flex-col overflow-hidden">
        <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
          <h2 className="label text-primary">Input</h2>
          <div className="ml-auto flex items-center gap-0.5">
            <button
              type="button"
              aria-label="Clear"
              onClick={() => setInput('')}
              className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] hover:bg-hover active:bg-active"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          </div>
        </header>
        <textarea
          aria-label="Text to convert"
          placeholder="Type or paste text"
          spellCheck={false}
          wrap="soft"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className="min-h-[110px] w-full min-w-0 flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-sans text-[14px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
        />
      </section>

      <ul className="grid gap-2 sm:grid-cols-2">
        {ordered.map((v) => {
          const out = convert(input, v.id);
          return (
            <li
              key={v.id}
              className={`card flex min-w-0 items-start gap-2 p-3${v.id === lead ? ' card-accent sm:col-span-2' : ''}`}
            >
              <div className="min-w-0 flex-1">
                <p className="mb-1 text-2xs font-medium tracking-wider text-muted uppercase">{v.label}</p>
                <p className="font-mono text-sm break-words whitespace-pre-wrap text-primary">
                  {out || <span className="text-disabled">{v.example}</span>}
                </p>
              </div>
              <CopyButton iconOnly label={`Copy ${v.label}`} text={out} disabled={!out} className="size-7" />
            </li>
          );
        })}
      </ul>
    </ToolPage>
  );
}

export const textCaseLiveTools: Record<string, ComponentType> = {
  'case-converter': () => <CaseStudio />,
  'lowercase': () => <CaseStudio lead="lower" />,
  'uppercase': () => <CaseStudio lead="upper" />,
  'title-case': () => <CaseStudio lead="title" />,
  'sentence-case': () => <CaseStudio lead="sentence" />,
  'camel-case': () => <CaseStudio lead="camel" />,
  'pascal-case': () => <CaseStudio lead="pascal" />,
  'snake-case': () => <CaseStudio lead="snake" />,
  'constant-case': () => <CaseStudio lead="screaming" />,
  'kebab-case': () => <CaseStudio lead="kebab" />,
  'dot-case': () => <CaseStudio lead="dot" />,
  'path-case': () => <CaseStudio lead="path" />,
};
