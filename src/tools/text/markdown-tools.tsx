import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { Checkbox, MiniTable, SegmentedControl, TransformLayout, useToolStatus } from '../shared/kit';


type Mode = 'to-html' | 'from-html' | 'toc' | 'links' | 'format';

const SAMPLE_MD = `# Project Jellykit

A local-first toolbox. **No uploads**, ever.

## Features
* Images — edit, compress, convert
* PDFs — merge, split, sign
+ Data: CSV and JSON

## Install
\`\`\`bash
pnpm install
\`\`\`

## Links
See the [docs](https://example.com/docs) and ![logo](logo.png).

[changelog]: https://example.com/changelog
`;

const SAMPLE_HTML =
  '<h1>Release notes</h1><p>This release adds <strong>dark mode</strong> and <a href="https://example.com/blog">a blog post</a>.</p><ul><li>Faster PDF export</li><li>New <code>--json</code> flag</li></ul><pre><code class="language-js">const x = 1;</code></pre><table><tr><th>Plan</th><th>Price</th></tr><tr><td>Free</td><td>$0</td></tr></table>';

function htmlToMarkdown(html: string): string {
  const fragment = DOMPurify.sanitize(html, { RETURN_DOM_FRAGMENT: true }) as DocumentFragment;
  const walk = (node: Node, ctx: { pre?: boolean; list?: string; depth: number }): string => {
    if (node.nodeType === 3) {
      const t = node.textContent ?? '';
      return ctx.pre ? t : t.replace(/\s+/g, ' ').replace(/([\\`*_\[\]#])/g, '\\$1');
    }
    if (node.nodeType === 9 || node.nodeType === 11) {
      return Array.from(node.childNodes, (c) => walk(c, ctx)).join('');
    }
    if (node.nodeType !== 1) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const children = (c: typeof ctx = ctx) => Array.from(el.childNodes, (n) => walk(n, c)).join('');
    switch (tag) {
      case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6':
        return `\n\n${'#'.repeat(Number(tag[1]))} ${children().trim()}\n\n`;
      case 'p': case 'div': case 'section': case 'article': case 'header': case 'footer': case 'main':
        return `\n\n${children().trim()}\n\n`;
      case 'br': return '  \n';
      case 'hr': return '\n\n---\n\n';
      case 'strong': case 'b': { const s = children().trim(); return s ? `**${s}**` : ''; }
      case 'em': case 'i': { const s = children().trim(); return s ? `_${s}_` : ''; }
      case 'del': case 's': case 'strike': return `~~${children()}~~`;
      case 'code': return ctx.pre ? children() : `\`${el.textContent ?? ''}\``;
      case 'pre': {
        const lang = (el.querySelector('code')?.className.match(/language-(\S+)/) ?? [])[1] ?? '';
        return `\n\n\`\`\`${lang}\n${(el.textContent ?? '').replace(/\n$/, '')}\n\`\`\`\n\n`;
      }
      case 'a': {
        const href = el.getAttribute('href') ?? '';
        const label = children().trim() || href;
        return href ? `[${label}](${href}${el.getAttribute('title') ? ` "${el.getAttribute('title')}"` : ''})` : label;
      }
      case 'img': return `![${el.getAttribute('alt') ?? ''}](${el.getAttribute('src') ?? ''})`;
      case 'blockquote': return `\n\n${children().trim().split('\n').map((l) => `> ${l}`).join('\n')}\n\n`;
      case 'ul': case 'ol': {
        let idx = 0;
        const items = Array.from(el.children).filter((c) => c.tagName === 'LI').map((li) => {
          idx++;
          const body = Array.from(li.childNodes, (n) => walk(n, { ...ctx, list: tag, depth: ctx.depth + 1 }))
            .join('').trim().replace(/\n{2,}/g, '\n');
          const bullet = tag === 'ol' ? `${idx}.` : '-';
          return `${'  '.repeat(ctx.depth)}${bullet} ${body.replace(/\n/g, `\n${'  '.repeat(ctx.depth + 1)}`)}`;
        });
        return `${ctx.depth ? '\n' : '\n\n'}${items.join('\n')}${ctx.depth ? '' : '\n\n'}`;
      }
      case 'table': {
        const rows = Array.from(el.querySelectorAll('tr')).map((tr) =>
          Array.from(tr.children, (cell) => walk(cell, ctx).trim().replace(/\|/g, '\\|').replace(/\n/g, ' ')),
        );
        if (!rows.length) return '';
        const cols = Math.max(...rows.map((r) => r.length));
        const line = (r: string[]) => `| ${Array.from({ length: cols }, (_, i) => r[i] ?? '').join(' | ')} |`;
        return `\n\n${[line(rows[0]), `| ${Array(cols).fill('---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n')}\n\n`;
      }
      case 'script': case 'style': case 'head': return '';
      default: return children();
    }
  };
  return walk(fragment, { depth: 0 })
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, (m) => (m.startsWith('  ') ? '  \n' : '\n'))
    .trim() + '\n';
}

function makeToc(md: string, minLevel: number, maxLevel: number, ordered: boolean): string {
  const seen = new Map<string, number>();
  const lines: string[] = [];
  let inFence = false;
  for (const line of md.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (inFence) continue;
    const m = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!m) continue;
    const level = m[1].length;
    const title = m[2].replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '');
    const base = title.toLowerCase().replace(/<[^>]+>/g, '').replace(/[^\p{L}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    const slug = n ? `${base}-${n}` : base;
    if (level < minLevel || level > maxLevel) continue;
    lines.push(`${'  '.repeat(level - minLevel)}${ordered ? '1.' : '-'} [${title}](#${slug})`);
  }
  return lines.join('\n');
}

interface LinkRow { text: string; url: string; line: number; kind: string }
function extractLinks(md: string): LinkRow[] {
  const rows: LinkRow[] = [];
  md.split('\n').forEach((line, i) => {
    for (const m of line.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
      rows.push({ text: m[2], url: m[3], line: i + 1, kind: m[1] ? 'image' : 'link' });
    }
    for (const m of line.matchAll(/<(https?:\/\/[^>\s]+)>/g)) {
      rows.push({ text: m[1], url: m[1], line: i + 1, kind: 'autolink' });
    }
    const ref = line.match(/^\s{0,3}\[([^\]]+)\]:\s*<?(\S+?)>?(?:\s+.*)?$/);
    if (ref) rows.push({ text: ref[1], url: ref[2], line: i + 1, kind: 'reference' });
  });
  return rows;
}

function formatMarkdown(md: string): string {
  const out: string[] = [];
  let fence = false;
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; out.push(line.trimEnd()); continue; }
    if (fence) { out.push(line); continue; }
    if (i + 1 < lines.length && line.trim() && /^\s*(=+|-+)\s*$/.test(lines[i + 1]) && !/^\s*[-*+]\s/.test(line) && !/^\s*-{3,}\s*$/.test(line)) {
      out.push(`${lines[i + 1].includes('=') ? '#' : '##'} ${line.trim()}`);
      i++;
      continue;
    }
    line = line.replace(/^(#{1,6})([^#\s])/, '$1 $2').replace(/^(#{1,6}\s.*?)\s+#+\s*$/, '$1');
    line = line.replace(/^(\s*)[*+-]\s+(?=\S)/, '$1- ');
    line = /\S {2}$/.test(line) ? line.replace(/\s+$/, '  ') : line.trimEnd();
    const heading = /^#{1,6}\s/.test(line);
    if (heading && out.length && out[out.length - 1] !== '') out.push('');
    out.push(line);
    if (heading && lines[i + 1]?.trim()) out.push('');
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
}

function MarkdownTools({ mode }: { mode: Mode }) {
  const [md, setMd] = useState(mode === 'from-html' ? SAMPLE_HTML : SAMPLE_MD);
  const [depth, setDepth] = useState('3');
  const [numbered, setNumbered] = useState(false);
  const [htmlOut, setHtmlOut] = useState('');
  const [mdOut, setMdOut] = useState('');

  useEffect(() => {
    let alive = true;
    if (mode === 'to-html') {
      void Promise.all([marked.parse(md, { gfm: true, async: false })]).then(([parsed]) => {
        if (alive) setHtmlOut(DOMPurify.sanitize(parsed));
      });
    } else if (mode === 'from-html') {
      if (alive) setMdOut(htmlToMarkdown(md));
    }
    return () => { alive = false; };
  }, [md, mode]);

  const links = useMemo(() => (mode === 'links' ? extractLinks(md) : []), [md, mode]);
  const output =
    mode === 'to-html' ? htmlOut
      : mode === 'from-html' ? mdOut
        : mode === 'toc' ? makeToc(md, 1, Number(depth), numbered)
          : mode === 'format' ? formatMarkdown(md)
            : links.map((r) => r.url).join('\n');

  useToolStatus(
    mode === 'links' ? `${links.length} links`
      : mode === 'toc' ? `${output.split('\n').filter(Boolean).length} headings`
        : `${new Blob([output]).size.toLocaleString()} bytes`,
  );

  const outputNode: ReactNode = mode === 'links'
    ? (
      <div className="min-h-0 flex-1 overflow-auto p-2">
        <MiniTable
          caption="Links"
          className="shadow-none"
          maxHeight={9999}
          columns={['Line', 'Kind', 'Text', 'URL']}
          numeric={[0]}
          rows={links.map((r) => [String(r.line), r.kind, r.text, <code key="u" className="font-mono text-xs break-all">{r.url}</code>])}
        />
      </div>
    )
    : undefined;

  const options = mode === 'toc' ? (
    <>
      <SegmentedControl label="Depth" size="xs" value={depth} onChange={setDepth} options={[{ value: '2', label: 'H1–H2' }, { value: '3', label: 'H1–H3' }, { value: '6', label: 'All' }]} />
      <Checkbox label="Numbered" checked={numbered} onChange={setNumbered} />
    </>
  ) : undefined;

  return (
    <TransformLayout
      input={md}
      setInput={setMd}
      output={output}
      inputLabel={mode === 'from-html' ? 'HTML' : 'Markdown'}
      outputLabel={
        mode === 'to-html' ? 'HTML (sanitized)'
          : mode === 'from-html' ? 'Markdown'
            : mode === 'toc' ? 'Table of contents'
              : mode === 'links' ? 'Links'
                : 'Formatted Markdown'
      }
      downloadName={mode === 'to-html' ? 'document.html' : 'document.md'}
      outputNode={outputNode}
      options={options}
    />
  );
}

export const markdownToolsExact: Record<string, ComponentType> = {
  'markdown-to-html': () => <MarkdownTools mode="to-html" />,
  'html-to-markdown': () => <MarkdownTools mode="from-html" />,
  'markdown-toc': () => <MarkdownTools mode="toc" />,
  'markdown-link-extractor': () => <MarkdownTools mode="links" />,
  'markdown-formatter': () => <MarkdownTools mode="format" />,
};
