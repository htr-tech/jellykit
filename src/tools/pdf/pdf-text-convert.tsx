import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { Download, Printer } from 'lucide-react';
import {
  Button,
  Checkbox,
  Field,
  Input,
  PanelSection,
  SegmentedControl,
  Slider,
  Textarea,
  ToolActions,
  ToolLayout,
  downloadBlob,
  toast,
  useTextHandoff,
  useToolStatus,
} from '../shared/kit';
import { convertTextToPdf } from '../../engines/pdf-convert';


type SourceMode = 'text' | 'markdown' | 'html';
type FontKind = 'Helvetica' | 'Times' | 'Courier';
type PaperSize = 'letter' | 'a4';

const SAMPLES: Record<SourceMode, string> = {
  text: 'Meeting notes: 14 March\n\nAttendees: Ada, Alan, Grace\n\n1. Ship the offline mode.\n2. Review the PDF export.\n3. Plan the next release.\n\nEverything was converted on this device.',
  markdown: '# Project brief\n\nA **local-first** toolbox. Nothing is uploaded.\n\n## Goals\n\n- Fast\n- Private\n- Works offline\n\n| Tool | Status |\n| --- | --- |\n| PDF | Done |\n| Images | Done |\n\n> Printed from Markdown in your browser.',
  html: '<h1>Invoice summary</h1><p>Generated in your <em>browser</em>.</p><ul><li>Design: $2,400</li><li>Hosting: $180</li></ul>',
};

const PRINT_CSS = `@page{size:${'A4'};}@page{margin:18mm}body{font:12pt/1.55 Georgia,"Times New Roman",serif;color:#111;max-width:720px;margin:0 auto}h1,h2,h3{font-family:Helvetica,Arial,sans-serif;line-height:1.2}code,pre{font-family:ui-monospace,Menlo,monospace;font-size:10pt}pre{background:#f4f4f4;padding:10px;white-space:pre-wrap}table{border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 8px}img{max-width:100%}blockquote{border-left:3px solid #999;margin:0;padding-left:12px;color:#444}`;

function buildPrintHtml(title: string, body: string, paper: PaperSize): string {
  const css = PRINT_CSS.replace('size:A4;', `size:${paper === 'a4' ? 'A4' : 'letter'}`);
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:"><title>${title.replace(/</g, '&lt;')}</title><style>${css}</style></head><body>${title ? `<h1>${title.replace(/</g, '&lt;')}</h1>` : ''}${body}</body></html>`;
}

export function PdfTextConvertTool({ initialMode }: { initialMode: SourceMode }) {
  const [mode, setMode] = useState<SourceMode>(initialMode);
  const [content, setContent] = useState(SAMPLES[initialMode]);
  const [title, setTitle] = useState('');
  const [fontSize, setFontSize] = useState(11);
  const [font, setFont] = useState<FontKind>('Helvetica');
  const [paper, setPaper] = useState<PaperSize>('letter');
  const [marginPt, setMarginPt] = useState(54);
  const [pageNumbers, setPageNumbers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [sanitized, setSanitized] = useState('');
  const printRef = useRef<HTMLIFrameElement>(null);
  useTextHandoff(null, setContent);

  useEffect(() => {
    if (mode === 'text') return;
    let alive = true;
    const raw = mode === 'markdown' ? (marked.parse(content, { gfm: true, async: false }) as string) : content;
    const html = DOMPurify.sanitize(raw, {
      FORBID_TAGS: ['style', 'form', 'input', 'iframe', 'object', 'embed'],
      FORBID_ATTR: ['style'],
    }).replace(/<img[^>]+src="(?!data:)[^"]*"[^>]*>/gi, '');
    if (alive) setSanitized(html);
    return () => { alive = false; };
  }, [content, mode]);

  const previewBody = mode === 'text'
    ? `<pre style="font:inherit;white-space:pre-wrap;background:none;padding:0">${content.replace(/[&<]/g, (c) => (c === '&' ? '&amp;' : '&lt;'))}</pre>`
    : sanitized;
  const srcDoc = buildPrintHtml(title || 'Document', previewBody, paper).replace('<body><h1>Document</h1>', '<body>');

  useToolStatus(
    mode === 'text'
      ? `${content.split('\n').length} lines · built-in PDF fonts (Latin characters)`
      : 'Use Print → Save as PDF. Your browser renders it, so every language and emoji works.',
  );

  const downloadPdf = async () => {
    setBusy(true);
    try {
      const result = await convertTextToPdf(content, {
        title: title.trim() || undefined,
        pageSize: paper,
        fontFamily: font === 'Courier' ? 'courier' : font === 'Times' ? 'times' : 'helvetica',
        fontSize,
        marginPt,
        showPageNumbers: pageNumbers,
      });
      const stem = (title || 'document').replace(/[^\w-]+/g, '-').toLowerCase();
      downloadBlob(new Blob([result.pdfBytes as BlobPart], { type: 'application/pdf' }), `${stem}.pdf`);
      toast('PDF downloaded', 'success');
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Failed to generate PDF', 'error');
    } finally {
      setBusy(false);
    }
  };

  const panel = useMemo(() => (
    <>
      <PanelSection title="Source">
        <SegmentedControl
          label="Source"
          value={mode}
          onChange={(m) => { setMode(m); setContent(SAMPLES[m]); }}
          options={[{ value: 'text', label: 'Text' }, { value: 'markdown', label: 'Markdown' }, { value: 'html', label: 'HTML' }]}
        />
        <Field label="Title (optional)">
          {(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}
        </Field>
        <SegmentedControl
          label="Paper"
          size="xs"
          value={paper}
          onChange={setPaper}
          options={[{ value: 'letter', label: 'Letter' }, { value: 'a4', label: 'A4' }]}
        />
      </PanelSection>
      {mode === 'text' && (
        <PanelSection title="PDF layout">
          <SegmentedControl
            label="Font"
            size="xs"
            value={font}
            onChange={setFont}
            options={[
              { value: 'Helvetica', label: 'Sans' },
              { value: 'Times', label: 'Serif' },
              { value: 'Courier', label: 'Mono' },
            ]}
          />
          <Slider label="Font size" min={7} max={24} value={fontSize} onChange={setFontSize} format={(v) => `${v} pt`} />
          <Slider label="Margins" min={18} max={108} value={marginPt} onChange={setMarginPt} format={(v) => `${(v / 72).toFixed(2)} in`} />
          <Checkbox label="Page numbers" checked={pageNumbers} onChange={setPageNumbers} />
        </PanelSection>
      )}
    </>
  ), [mode, title, paper, font, fontSize, marginPt, pageNumbers]);

  return (
    <ToolLayout panel={panel} panelTitle="Text to PDF">
      <ToolActions>
        <Button
          icon={Printer}
          onClick={() => {
            const el = printRef.current;
            if (el) {
              el.srcdoc = srcDoc;
              el.onload = () => el.contentWindow?.print();
            }
          }}
        >
          Print / Save as PDF
        </Button>
        {mode === 'text' && (
          <Button variant="primary" icon={Download} disabled={busy} onClick={() => void downloadPdf()}>
            {busy ? 'Generating…' : 'Download PDF'}
          </Button>
        )}
      </ToolActions>
      <div className="grid h-full min-h-0 gap-3 p-3 lg:grid-cols-2">
        <Textarea aria-label={`${mode} input`} value={content} onChange={(e) => setContent(e.target.value)} mono={mode !== 'text'} className="h-full min-h-[300px]" />
        {mode !== 'text' ? (
          <iframe title="Print preview" sandbox="" srcDoc={srcDoc} className="card h-full min-h-[300px] w-full bg-white p-0" />
        ) : (
          <div className="card overflow-auto bg-white p-8 font-serif text-[13px] whitespace-pre-wrap text-[#111]">
            {title && <h2 className="mb-3 text-xl font-bold">{title}</h2>}
            {content}
          </div>
        )}
      </div>
      <iframe ref={printRef} title="Print" aria-hidden tabIndex={-1} className="pointer-events-none fixed -left-[9999px] h-0 w-0 opacity-0" />
    </ToolLayout>
  );
}

export const pdfTextConvertLiveTools: Record<string, ComponentType> = {
  'text-to-pdf': () => <PdfTextConvertTool initialMode="text" />,
  'markdown-to-pdf': () => <PdfTextConvertTool initialMode="markdown" />,
  'html-to-pdf': () => <PdfTextConvertTool initialMode="html" />,
};
