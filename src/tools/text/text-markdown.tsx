import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { Columns2, Download, Eye, FileCode2, PenLine } from 'lucide-react';
import {
  Button,
  CopyButton,
  Pane,
  PlainTextArea,
  SegmentedControl,
  Switch,
  ToolActions,
  baseName,
  downloadText,
  toast,
  useDebounced,
  useHotkey,
  useIsDesktop,
  useToolStatus,
} from '../shared/kit';
import { usePendingFile } from '../shared/ui';
import { analyzeText } from './text-stats';


const SAMPLE_MD = `# Markdown Editor

Write on the left, see the **sanitized preview** on the right. Everything stays in this browser, drafts autosave locally.

## Features

- GitHub-flavored Markdown: tables, task lists, ~~strikethrough~~
- Code blocks with \`inline code\`
- Export as \`.md\` or a standalone \`.html\` file

| Tool | Runs |
| ---- | ---- |
| Preview | Locally |
| Export | Locally |

- [x] Write
- [ ] Ship

> Remote images are blocked by default so previewing never contacts other servers.

\`\`\`js
const local = true;
\`\`\`
`;

function sanitizeMarkdownHtml(html: string, allowRemoteImages = false): string {
  const purifier = DOMPurify();
  purifier.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') ?? '';
      if (/^\s*(javascript|vbscript|data):/i.test(href)) node.removeAttribute('href');
      node.setAttribute('rel', 'noopener noreferrer nofollow');
      node.setAttribute('target', '_blank');
    }
    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src') ?? '';
      const local = /^\s*(data:image\/|blob:)/i.test(src);
      const remote = /^\s*(https?:|\/\/)/i.test(src);
      if (!local && !(allowRemoteImages && remote)) {
        node.setAttribute('data-blocked-src', src);
        node.removeAttribute('src');
        node.setAttribute('alt', `[${remote ? 'remote image blocked' : 'image not available'}: ${node.getAttribute('alt') || src}]`);
      }
      node.removeAttribute('srcset');
    }
  });
  return purifier.sanitize(html, {
    FORBID_TAGS: ['style', 'iframe', 'form', 'input', 'button', 'textarea', 'select', 'object', 'embed'],
    ADD_TAGS: [],
    ADD_ATTR: ['target'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto|tel):|#|\/|\.|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
  });
}

const DRAFT_KEY = 'jk-draft:markdown-editor';
function loadDraft(): Promise<{ text: string } | null> {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return Promise.resolve(raw ? JSON.parse(raw) : null);
  } catch {
    return Promise.resolve(null);
  }
}
function saveDraft(text: string): Promise<void> {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ text }));
    return Promise.resolve();
  } catch {
    return Promise.reject(new Error('storage unavailable'));
  }
}

type Layout = 'edit' | 'split' | 'preview';

function MarkdownStudio({ initialLayout = 'split' }: { initialLayout?: Layout }) {
  const [text, setText] = useState<string | null>(null);
  const [filename, setFilename] = useState('document');
  const [layout, setLayout] = useState<Layout>(initialLayout);
  const [allowRemoteImages, setAllowRemoteImages] = useState(false);
  const isDesktop = useIsDesktop();
  const fileRef = useRef<HTMLInputElement>(null);
  const handoffRef = useRef(false);
  usePendingFile((file) => {
    handoffRef.current = true;
    void file.text().then((content) => { setText(content); setFilename(baseName(file.name)); });
  });

  useEffect(() => {
    void loadDraft().then((draft) => {
      if (!handoffRef.current) setText((prev) => prev ?? draft?.text ?? SAMPLE_MD);
    });
  }, []);

  const md = text ?? '';
  const debouncedMd = useDebounced(md, 120);
  const html = useMemo(() => {
    const raw = marked.parse(debouncedMd, { gfm: true, breaks: false, async: false }) as string;
    const withTaskLists = raw.replace(/<input\b[^>]*>/g, (m) => (/checked/i.test(m) ? '☑&nbsp;' : '☐&nbsp;'));
    return sanitizeMarkdownHtml(withTaskLists, allowRemoteImages);
  }, [debouncedMd, allowRemoteImages]);
  const debouncedSave = useDebounced(md, 800);
  useEffect(() => {
    if (text !== null) void saveDraft(debouncedSave).catch(() => {});
  }, [debouncedSave, text]);

  useHotkey('mod+s', () => {
    void saveDraft(md).then(
      () => toast('Draft saved in this browser'),
      () => toast('Local storage is unavailable', 'error'),
    );
  });

  const stats = useMemo(() => analyzeText(debouncedMd), [debouncedMd]);
  useToolStatus(`${stats.words.toLocaleString()} words · ${stats.lines.toLocaleString()} lines · draft autosaved locally`);

  const fullHtmlDoc = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${filename.replace(/</g, '&lt;')}</title>
<style>body{max-width:760px;margin:40px auto;padding:0 20px;font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1d1f23}
pre{background:#f5f6f8;padding:12px 14px;border-radius:6px;overflow:auto}code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:.9em}
:not(pre)>code{background:#f0f1f3;padding:.1em .35em;border-radius:4px}table{border-collapse:collapse}th,td{border:1px solid #d9dbe0;padding:6px 10px}
blockquote{border-left:3px solid #d9dbe0;margin:0;padding-left:1em;color:#5b5f67}img{max-width:100%}h1,h2{border-bottom:1px solid #e6e7ea;padding-bottom:.3em}</style>
</head><body>
${html}
</body></html>
`;

  const effectiveLayout = isDesktop || layout !== 'split' ? layout : 'edit';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <ToolActions>
        <SegmentedControl
          label="Layout"
          value={layout}
          onChange={setLayout}
          options={[
            { value: 'edit', label: <PenLine className="size-3.5" aria-label="Editor only" />, title: 'Editor' },
            ...(isDesktop ? [{ value: 'split' as const, label: <Columns2 className="size-3.5" aria-label="Split view" />, title: 'Split' }] : []),
            { value: 'preview', label: <Eye className="size-3.5" aria-label="Preview only" />, title: 'Preview' },
          ]}
        />
        <CopyButton text={html} label="Copy HTML" variant="ghost" />
        <Button size="sm" variant="ghost" icon={FileCode2} onClick={() => downloadText(fullHtmlDoc, `${filename}.html`, 'text/html')}>
          HTML
        </Button>
        <Button variant="primary" icon={Download} onClick={() => downloadText(md, `${filename}.md`, 'text/markdown')}>
          Export .md
        </Button>
      </ToolActions>
      <div className={`grid min-h-0 flex-1 gap-3 p-3 ${effectiveLayout === 'split' ? 'md:grid-cols-2' : ''}`}>
        {effectiveLayout !== 'preview' && (
          <Pane
            title="Markdown"
            onOpenFile={(content, file) => {
              handoffRef.current = true;
              setText(content);
              if (file) setFilename(baseName(file.name));
            }}
            accept=".md,.markdown,.txt,text/*"
            onClear={() => setText('')}
          >
            <PlainTextArea label="Markdown source" value={md} onChange={setText} className="font-mono" placeholder="# Start writing…" />
          </Pane>
        )}
        {effectiveLayout !== 'edit' && (
          <Pane
            title="Preview"
            actions={
              <Switch
                label={<span className="text-2xs">Load remote images</span>}
                checked={allowRemoteImages}
                onChange={setAllowRemoteImages}
                className="mr-2 gap-2"
              />
            }
          >
            <div className="min-h-0 flex-1 overflow-auto bg-inset px-6 py-5">
              <div className="prose-md mx-auto max-w-[72ch]" dangerouslySetInnerHTML={{ __html: html }} />
            </div>
          </Pane>
        )}
      </div>
    </div>
  );
}

export const textMarkdownLiveTools: Record<string, ComponentType> = {
  'markdown-editor': () => <MarkdownStudio initialLayout="split" />,
  'markdown-preview': () => <MarkdownStudio initialLayout="preview" />,
};
