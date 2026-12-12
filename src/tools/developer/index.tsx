import { useMemo, useState } from 'react';
import { SegmentedControl as LiveSegmented, TransformLayout as LiveTransformLayout, useToolStatus } from '../shared/kit';

const MARKUP_SAMPLES: Record<'html' | 'css', string> = {
  html: '<!doctype html><html><head><title>Demo</title><style>body{margin:0;font-family:system-ui}</style></head><body><header class="top"><h1>Hello <em>world</em></h1><nav><a href="/">Home</a> <a href="/about">About</a></nav></header><main><p>Everything runs <strong>locally</strong>.</p><ul><li>One</li><li>Two</li></ul></main></body></html>',
  css: '.card{background:#fff;border:2px solid #111;box-shadow:4px 4px 0 #111}.card:hover{transform:translate(-2px,-2px)}@media (max-width:600px){.card,.panel{padding:12px;margin:0 auto}}',
};
const HTML_VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', '!doctype']);
const HTML_RAW_TAGS = new Set(['script', 'style', 'pre', 'textarea']);
const HTML_INLINE_TAGS = new Set(['a', 'abbr', 'b', 'bdi', 'bdo', 'cite', 'code', 'data', 'dfn', 'em', 'i', 'kbd', 'mark', 'q', 's', 'samp', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'var', 'label']);
type HtmlToken = { t: 'comment' | 'text' | 'open' | 'close' | 'self' | 'raw'; name?: string; s: string };

function tokenizeHtml(src: string): HtmlToken[] {
  const out: HtmlToken[] = [];
  let i = 0;
  while (i < src.length) {
    if (src.startsWith('<!--', i)) {
      const end = src.indexOf('-->', i + 4);
      const stop = end < 0 ? src.length : end + 3;
      out.push({ t: 'comment', s: src.slice(i, stop) });
      i = stop;
    } else if (src[i] === '<' && /[a-zA-Z!/]/.test(src[i + 1] ?? '')) {
      let j = i + 1;
      let quote: string | null = null;
      for (; j < src.length; j++) {
        const ch = src[j];
        if (quote) {
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '>') break;
      }
      const raw = src.slice(i, j + 1);
      const isClose = raw.startsWith('</');
      const name = (raw.match(/^<\/?\s*([a-zA-Z0-9!:-]+)/)?.[1] ?? '').toLowerCase();
      const isSelf = !isClose && (HTML_VOID_TAGS.has(name) || /\/\s*>$/.test(raw));
      out.push({ t: isClose ? 'close' : isSelf ? 'self' : 'open', name, s: raw });
      i = j + 1;
      if (!isClose && !isSelf && HTML_RAW_TAGS.has(name)) {
        const closeAt = src.toLowerCase().indexOf(`</${name}`, i);
        const stop = closeAt < 0 ? src.length : closeAt;
        if (stop > i) out.push({ t: 'raw', name, s: src.slice(i, stop) });
        i = stop;
      }
    } else {
      const next = src.indexOf('<', i + 1);
      const stop = next < 0 ? src.length : next;
      out.push({ t: 'text', s: src.slice(i, stop) });
      i = stop;
    }
  }
  return out;
}

function splitCss(code: string): { code: boolean; s: string }[] {
  const out: { code: boolean; s: string }[] = [];
  let i = 0;
  let buf = '';
  while (i < code.length) {
    const ch = code[i];
    if (ch === '/' && code[i + 1] === '*') {
      const end = code.indexOf('*/', i + 2);
      const stop = end < 0 ? code.length : end + 2;
      out.push({ code: true, s: buf }, { code: false, s: code.slice(i, stop) });
      buf = '';
      i = stop;
    } else if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < code.length && code[j] !== ch) j += code[j] === '\\' ? 2 : 1;
      out.push({ code: true, s: buf }, { code: false, s: code.slice(i, j + 1) });
      buf = '';
      i = j + 1;
    } else {
      buf += ch;
      i++;
    }
  }
  out.push({ code: true, s: buf });
  return out.filter((p) => p.s);
}

function minifyCss(code: string): string {
  return splitCss(code)
    .map((p) =>
      p.code ? p.s.replace(/\s+/g, ' ').replace(/\s*([{}:;,>~+])\s*/g, '$1').replace(/;}/g, '}') : p.s.startsWith('/*') ? (p.s.startsWith('/*!') ? p.s : '') : p.s,
    )
    .join('')
    .replace(/\s*([{}:;,>])\s*/g, '$1')
    .trim();
}

function formatHtml(src: string, indent = '  '): string {
  const lines: string[] = [];
  let depth = 0;
  let buf = '';
  const flush = () => {
    if (buf.trim()) lines.push(indent.repeat(Math.max(0, depth)) + buf.trim());
    buf = '';
  };
  for (const tok of tokenizeHtml(src)) {
    const inline = tok.name && HTML_INLINE_TAGS.has(tok.name);
    if (tok.t === 'text') {
      const text = tok.s.replace(/\s+/g, ' ');
      if (text.trim()) buf += text;
      continue;
    }
    if (inline || (tok.t === 'self' && ['br', 'img', 'wbr'].includes(tok.name ?? '') && buf)) {
      buf += tok.s;
      continue;
    }
    flush();
    if (tok.t === 'close') {
      depth--;
      lines.push(indent.repeat(Math.max(0, depth)) + tok.s);
    } else if (tok.t === 'raw') {
      if (tok.name === 'pre' || tok.name === 'textarea') lines.push(tok.s);
      else {
        const rawLines = tok.s.replace(/^\s*\n|\n\s*$/g, '').split('\n');
        const nonEmpty = rawLines.filter((l) => l.trim());
        const minIndent = Math.min(...nonEmpty.map((l) => l.match(/^\s*/)![0].length));
        for (const line of rawLines) lines.push(line.trim() ? indent.repeat(depth) + line.slice(Number.isFinite(minIndent) ? minIndent : 0) : '');
      }
    } else {
      lines.push(indent.repeat(Math.max(0, depth)) + tok.s);
      if (tok.t === 'open') depth++;
    }
  }
  flush();
  return lines.join('\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

function minifyHtml(src: string, removeComments = true): string {
  return tokenizeHtml(src)
    .map((tok) => {
      if (tok.t === 'comment') return removeComments && !/^<!--\[if/.test(tok.s) ? '' : tok.s;
      if (tok.t === 'raw') {
        if (tok.name === 'style') return minifyCss(tok.s);
        if (tok.s.trim() && tok.name === 'script') return tok.s.trim();
        return tok.s;
      }
      if (tok.t === 'text') return tok.s.trim() ? tok.s.replace(/\s+/g, ' ') : /\n/.test(tok.s) ? '' : ' ';
      return tok.s.replace(/\s+/g, ' ').replace(/\s*(\/?)>$/, '$1>');
    })
    .join('')
    .replace(/>\s+</g, (m) => (m.includes('\n') ? '><' : '> <'))
    .trim();
}

function formatCss(src: string, indent = '  '): string {
  const code = splitCss(src).map((p) => (p.code ? p.s.replace(/\s+/g, ' ') : p.s)).join('');
  const nextSig = (from: number): string => {
    let quote: string | null = null;
    for (let i = from; i < code.length; i++) {
      const ch = code[i];
      if (quote) {
        if (ch === quote && code[i - 1] !== '\\') quote = null;
      } else if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '/' && code[i + 1] === '*') i = Math.max(i, code.indexOf('*/', i + 2) + 1 || code.length);
      else if (ch === '{' || ch === ';' || ch === '}') return ch;
    }
    return '}';
  };
  let out = '';
  let level = 0;
  let parens = 0;
  let stmt = '';
  let quote: string | null = null;
  let comment = false;
  const skipSpaces = (i: number) => {
    while (code[i + 1] === ' ') i++;
    return i;
  };
  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    if (comment) {
      out += ch;
      if (ch === '/' && code[i - 1] === '*') comment = false;
      continue;
    }
    if (quote) {
      out += ch;
      if (ch === quote && code[i - 1] !== '\\') quote = null;
      continue;
    }
    if (ch === '/' && code[i + 1] === '*') {
      comment = true;
      out += ch;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      stmt += ch;
    } else if (ch === '{') {
      out = out.trimEnd() + ' {\n' + indent.repeat(++level);
      stmt = '';
      i = skipSpaces(i);
    } else if (ch === '}') {
      level = Math.max(0, level - 1);
      out = out.trimEnd() + '\n' + indent.repeat(level) + '}\n' + (level === 0 ? '\n' : '') + indent.repeat(level);
      stmt = '';
      i = skipSpaces(i);
    } else if (ch === ';') {
      out = out.trimEnd() + ';\n' + indent.repeat(level);
      stmt = '';
      i = skipSpaces(i);
    } else {
      const atRule = stmt.trimStart().startsWith('@');
      const inBlock = !atRule && nextSig(i) !== '{';
      if (ch === '(') parens++;
      if (ch === ')') parens = Math.max(0, parens - 1);
      if (ch === ':' && ((inBlock && parens === 0 && !stmt.includes(':')) || (atRule && parens > 0))) {
        out = out.trimEnd() + ': ';
        i = skipSpaces(i);
      } else if (ch === ',' && parens === 0 && !inBlock && !atRule) {
        out = out.trimEnd() + ',\n' + indent.repeat(level);
        i = skipSpaces(i);
      } else if (ch === ',' && parens === 0) {
        out = out.trimEnd() + ', ';
        i = skipSpaces(i);
      } else {
        if (ch === ' ' && /\s$/.test(out)) continue;
        out += ch;
      }
      stmt += ch;
    }
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function MarkupFormatterTool({ slug }: { slug: string }) {
  const defaultLang: 'html' | 'css' = slug.startsWith('css-') ? 'css' : 'html';
  const defaultOp: 'format' | 'minify' = slug.endsWith('-minifier') ? 'minify' : 'format';
  const [lang, setLang] = useState<'html' | 'css'>(defaultLang);
  const [op, setOp] = useState<'format' | 'minify'>(defaultOp);
  const [indentChoice, setIndentChoice] = useState('2');
  const [input, setInput] = useState(MARKUP_SAMPLES[defaultLang]);
  const indent = indentChoice === 'tab' ? '\t' : ' '.repeat(Number(indentChoice));
  const output = useMemo(() => {
    if (lang === 'html') return op === 'format' ? formatHtml(input, indent) : minifyHtml(input);
    return op === 'format' ? formatCss(input, indent) : minifyCss(input);
  }, [lang, op, input, indent]);
  const inputBytes = new Blob([input]).size;
  const outputBytes = new Blob([output]).size;
  useToolStatus(`${inputBytes.toLocaleString()} → ${outputBytes.toLocaleString()} bytes${op === 'minify' && inputBytes ? ` (−${Math.max(0, Math.round((1 - outputBytes / inputBytes) * 100))}%)` : ''}`);
  return (
    <LiveTransformLayout
      input={input}
      setInput={setInput}
      output={output}
      inputLabel={lang.toUpperCase()}
      outputLabel={op === 'format' ? 'Formatted' : 'Minified'}
      downloadName={`${op === 'format' ? 'formatted' : 'min'}.${lang}`}
      options={
        <>
          <LiveSegmented label="Language" value={lang} onChange={(v) => { setLang(v); setInput(MARKUP_SAMPLES[v]); }} options={[{ value: 'html', label: 'HTML' }, { value: 'css', label: 'CSS' }]} />
          <LiveSegmented label="Operation" value={op} onChange={setOp} options={[{ value: 'format', label: 'Beautify' }, { value: 'minify', label: 'Minify' }]} />
          {op === 'format' && <LiveSegmented label="Indent" size="xs" value={indentChoice} onChange={setIndentChoice} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: 'tab', label: 'Tab' }]} />}
        </>
      }
    />
  );
}

export const developerTools = {
  'html-formatter': () => <MarkupFormatterTool slug="html-formatter" />,
  'html-minifier': () => <MarkupFormatterTool slug="html-minifier" />,
  'css-formatter': () => <MarkupFormatterTool slug="css-formatter" />,
  'css-minifier': () => <MarkupFormatterTool slug="css-minifier" />,
};
