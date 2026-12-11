import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, ClipboardPaste, X } from 'lucide-react';
import { setPendingFile } from '../lib/pending';
import { detectFile, FILE_KIND_LABEL } from '../engines/file-signature';
import { toolBySlug } from '../data/catalog';
import toolIcons from '../data/toolIcons.json';
import { LiveIcon } from './Icon';
import { formatBytes } from '../tools/shared/kit';

const KINDS = ['Image', 'PDF', 'CSV', 'JSON', 'ZIP', 'Text', 'Audio', 'Video', 'SVG', 'Font'];

type OpenWithItem = { action: string; name: string; slug: string };

const OPEN_WITH: Record<string, OpenWithItem[]> = {
  text: [
    { action: 'Open in Markdown Editor', name: 'Markdown Editor', slug: 'markdown-editor' },
    { action: 'Count words', name: 'Text Analyzer', slug: 'text-analyzer' },
    { action: 'Clean text', name: 'Text Cleaner', slug: 'text-cleaner' },
    { action: 'Compare', name: 'Diff Checker', slug: 'diff-checker' },
    { action: 'Convert case', name: 'Case Converter', slug: 'case-converter' },
    { action: 'Redact', name: 'Text Redactor', slug: 'text-redactor' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
  ],
  image: [
    { action: 'Edit in Photo Editor', name: 'Photo Editor', slug: 'photo-editor' },
    { action: 'Compress', name: 'Image Compressor', slug: 'image-compress' },
    { action: 'Resize', name: 'Image Resizer', slug: 'image-resize' },
    { action: 'Crop', name: 'Image Cropper', slug: 'image-crop' },
    { action: 'Convert format', name: 'Image Converter', slug: 'image-convert' },
    { action: 'View', name: 'Image Viewer', slug: 'image-viewer' },
    { action: 'Present screenshot', name: 'Screenshot Studio', slug: 'screenshot-studio' },
  ],
  pdf: [
    { action: 'Open in PDF Studio', name: 'PDF Studio', slug: 'pdf-studio' },
    { action: 'Edit in PDF Editor', name: 'PDF Editor', slug: 'pdf-editor' },
    { action: 'View', name: 'PDF Viewer', slug: 'pdf-viewer' },
    { action: 'Merge', name: 'Merge PDF', slug: 'pdf-merge' },
    { action: 'Split', name: 'Split PDF', slug: 'pdf-split' },
    { action: 'Extract pages', name: 'Extract Pages', slug: 'pdf-extract' },
    { action: 'Compress', name: 'Compress PDF', slug: 'pdf-compress' },
  ],
  csv: [
    { action: 'Open in CSV Studio', name: 'CSV Studio', slug: 'csv-studio' },
    { action: 'Analyze', name: 'CSV Analyzer', slug: 'csv-analyzer' },
    { action: 'Clean', name: 'CSV Cleaner', slug: 'csv-cleaner' },
    { action: 'Chart', name: 'CSV Charts', slug: 'csv-chart' },
    { action: 'Validate', name: 'CSV Validator', slug: 'csv-validator' },
    { action: 'Convert to JSON', name: 'CSV to JSON', slug: 'csv-to-json' },
    { action: 'Clean text', name: 'Text Cleaner', slug: 'text-cleaner' },
  ],
  json: [
    { action: 'Open in JSON Studio', name: 'JSON Studio', slug: 'json-studio' },
    { action: 'Format', name: 'JSON Formatter', slug: 'json-formatter' },
    { action: 'Validate', name: 'JSON Validator', slug: 'json-validator' },
    { action: 'Convert to CSV', name: 'JSON to CSV', slug: 'json-to-csv' },
    { action: 'Convert YAML ⇄ JSON', name: 'YAML ⇄ JSON', slug: 'yaml-json' },
    { action: 'Compare', name: 'Diff Checker', slug: 'diff-checker' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
  ],
  zip: [
    { action: 'Open ZIP', name: 'ZIP Extractor', slug: 'zip-tool' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
    { action: 'Rename files', name: 'Batch Rename', slug: 'batch-rename' },
    { action: 'Find duplicates', name: 'Duplicate File Finder', slug: 'duplicate-files' },
    { action: 'Compare files', name: 'File Compare', slug: 'file-compare' },
  ],
  svg: [
    { action: 'Open SVG', name: 'SVG Viewer', slug: 'svg-tools' },
    { action: 'Optimize SVG', name: 'SVG Optimizer', slug: 'svg-optimizer' },
    { action: 'Convert to PNG', name: 'SVG to PNG', slug: 'svg-to-png' },
    { action: 'Convert format', name: 'Image Converter', slug: 'image-convert' },
    { action: 'Make favicons', name: 'Favicon Generator', slug: 'favicon-generator' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
  ],
  markdown: [
    { action: 'Open in Markdown Editor', name: 'Markdown Editor', slug: 'markdown-editor' },
    { action: 'Count words', name: 'Text Analyzer', slug: 'text-analyzer' },
    { action: 'Clean text', name: 'Text Cleaner', slug: 'text-cleaner' },
    { action: 'Compare', name: 'Diff Checker', slug: 'diff-checker' },
    { action: 'Convert to HTML', name: 'Markdown to HTML', slug: 'markdown-to-html' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
  ],
  audio: [
    { action: 'Inspect audio', name: 'Audio Inspector', slug: 'audio-inspector' },
    { action: 'Trim audio', name: 'Audio Trimmer', slug: 'audio-trimmer' },
    { action: 'Spectrogram', name: 'Audio Spectrogram', slug: 'audio-spectrogram' },
    { action: 'Convert to WAV', name: 'Audio to WAV Converter', slug: 'audio-converter' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
  ],
  video: [
    { action: 'Extract frames', name: 'Video Frame Extractor', slug: 'video-frames' },
    { action: 'Make GIF', name: 'Video to GIF', slug: 'video-to-gif' },
    { action: 'Inspect video', name: 'Video Metadata', slug: 'video-inspector' },
    { action: 'Trim', name: 'Trim Video', slug: 'video-trim' },
    { action: 'Compress', name: 'Compress Video', slug: 'video-compress' },
    { action: 'Extract audio', name: 'Extract Audio from Video', slug: 'extract-audio' },
    { action: 'Convert to WAV', name: 'Audio to WAV Converter', slug: 'audio-converter' },
  ],
  font: [
    { action: 'Preview font', name: 'Font Preview', slug: 'font-inspector' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
    { action: 'Rename files', name: 'Batch Rename', slug: 'batch-rename' },
    { action: 'Find duplicates', name: 'Duplicate File Finder', slug: 'duplicate-files' },
    { action: 'Compare files', name: 'File Compare', slug: 'file-compare' },
  ],
  html: [
    { action: 'Format HTML', name: 'HTML Formatter', slug: 'html-formatter' },
    { action: 'Convert to Markdown', name: 'HTML to Markdown', slug: 'html-to-markdown' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
    { action: 'Rename files', name: 'Batch Rename', slug: 'batch-rename' },
    { action: 'Find duplicates', name: 'Duplicate File Finder', slug: 'duplicate-files' },
  ],
  sql: [
    { action: 'Format SQL', name: 'SQL Formatter', slug: 'sql-formatter' },
    { action: 'Compare', name: 'Diff Checker', slug: 'diff-checker' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
    { action: 'Rename files', name: 'Batch Rename', slug: 'batch-rename' },
    { action: 'Find duplicates', name: 'Duplicate File Finder', slug: 'duplicate-files' },
  ],
  yaml: [
    { action: 'Format YAML', name: 'YAML Formatter', slug: 'yaml-formatter' },
    { action: 'Convert YAML ⇄ JSON', name: 'YAML ⇄ JSON', slug: 'yaml-json' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
    { action: 'Rename files', name: 'Batch Rename', slug: 'batch-rename' },
    { action: 'Find duplicates', name: 'Duplicate File Finder', slug: 'duplicate-files' },
  ],
  xml: [
    { action: 'Format XML', name: 'XML Formatter', slug: 'xml-formatter' },
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
    { action: 'Rename files', name: 'Batch Rename', slug: 'batch-rename' },
    { action: 'Find duplicates', name: 'Duplicate File Finder', slug: 'duplicate-files' },
    { action: 'Compare files', name: 'File Compare', slug: 'file-compare' },
  ],
  unknown: [
    { action: 'Inspect file', name: 'File Inspector', slug: 'file-inspector' },
    { action: 'Add to ZIP', name: 'ZIP Creator', slug: 'zip-create' },
    { action: 'Analyze sizes', name: 'File Size Analyzer', slug: 'file-size-analyzer' },
    { action: 'Rename files', name: 'Batch Rename', slug: 'batch-rename' },
    { action: 'Find duplicates', name: 'Duplicate File Finder', slug: 'duplicate-files' },
    { action: 'Compare files', name: 'File Compare', slug: 'file-compare' },
    { action: 'Compute hash', name: 'Hash Generator', slug: 'hash-generator' },
  ],
};

const iconNames = toolIcons as Record<string, string>;

export default function Dropzone() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [info, setInfo] = useState<null | { file: File; kind: string; format: string }>(null);
  const navigate = useNavigate();

  async function handleFile(file: File) {
    const detected = await detectFile(file);
    setInfo({ file, kind: detected.kind, format: detected.format });
  }

  function openTool(slug: string) {
    if (!info) return;
    setPendingFile(info.file);
    navigate(`/tools/${slug}/`);
  }

  function reset() {
    setInfo(null);
  }

  async function pasteFromClipboard() {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => t.startsWith('image/') || t === 'application/pdf' || t === 'application/zip' || t.startsWith('text/'))
          || item.types[0];
        if (!type) continue;
        const blob = await item.getType(type);
        const extByMime: Record<string, string> = {
          'application/pdf': 'pdf',
          'application/zip': 'zip',
          'application/x-zip-compressed': 'zip',
          'text/plain': 'txt',
          'text/html': 'html',
          'text/csv': 'csv',
          'application/json': 'json',
        };
        const ext = extByMime[type] || type.split('/')[1]?.split('+')[0]?.replace(/[^a-z0-9]/gi, '') || 'bin';
        const file = new File([blob], `pasted.${ext}`, { type });
        handleFile(file);
        return;
      }
    } catch {
      inputRef.current?.click();
    }
  }

  useEffect(() => {
    function onPaste(e: ClipboardEvent) {
      const tag = (document.activeElement as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const items = e.clipboardData?.items;
      if (items) {
        for (const item of Array.from(items)) {
          if (item.kind === 'file') {
            const file = item.getAsFile();
            if (file) {
              e.preventDefault();
              handleFile(file);
              return;
            }
          }
        }
      }
      const text = e.clipboardData?.getData('text/plain');
      if (text) {
        e.preventDefault();
        handleFile(new File([text], 'pasted.txt', { type: 'text/plain' }));
      }
    }
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const tools = info ? (OPEN_WITH[info.kind] || OPEN_WITH.unknown) : [];

  if (info) {
    const kindLabel = FILE_KIND_LABEL[info.kind] || 'File';
    return (
      <section aria-label="Open a file" data-cat="text" className="dropzone dropzone-left mt-5 min-h-[220px] max-w-xl items-stretch justify-stretch overflow-hidden p-0 text-start">
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          multiple
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            e.target.value = '';
          }}
        />
        <div className="anim-rise grid h-full grid-cols-1 md:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
          <div className="flex flex-col gap-3 border-b border-[var(--edge)] p-5 md:border-e md:border-b-0">
            <div className="flex items-center gap-2">
              <span className="rounded-[4px] border border-[var(--edge)] bg-[var(--ink)] px-2 py-0.5 text-[11px] font-semibold text-[var(--paper)]">
                {kindLabel} detected
              </span>
              <button type="button" aria-label="Clear and drop something else" className="ms-auto rounded-md border border-[var(--edge)] bg-[var(--surface)] p-1 hover:bg-[var(--hover)]" onClick={reset}>
                <X className="size-4" />
              </button>
            </div>
            <p className="truncate text-[19px] leading-tight font-black">{info.file.name}</p>
            <p className="font-mono text-xs font-bold">{info.format} · {formatBytes(info.file.size)}</p>
            <p className="local-note mt-auto">Read by this tab only, not uploaded</p>
          </div>
          <div className="flex flex-col gap-1.5 p-4" role="list" aria-label="Open with">
            <p className="label mb-1">Open with</p>
            {tools.map((t, i) => {
              const tool = toolBySlug[t.slug];
              const cat = tool?.cat || 'utilities';
              const iconName = iconNames[t.slug] || 'file';
              const cls = i === 0
                ? 'anim-rise group flex h-12 items-center gap-3 rounded-md border-2 px-2.5 text-start transition-[transform,box-shadow,background] duration-[var(--dur-fast)] focus-visible:outline-none border-[var(--edge)] bg-[var(--ink)] text-[var(--paper)] shadow-[3px_3px_0_var(--cat,var(--yellow))]'
                : 'anim-rise group flex h-12 items-center gap-3 rounded-md border-2 px-2.5 text-start transition-[transform,box-shadow,background] duration-[var(--dur-fast)] focus-visible:outline-none border-[var(--edge)] bg-[var(--surface)] hover:-translate-x-px hover:-translate-y-px hover:shadow-[var(--sh)] focus-visible:shadow-[3px_3px_0_var(--focus)]';
              return (
                <button
                  key={t.slug}
                  type="button"
                  role="listitem"
                  data-action="true"
                  className={cls}
                  style={{ animationDelay: `${40 + i * 30}ms` }}
                  onClick={() => openTool(t.slug)}
                >
                  <span data-cat={cat} aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[5px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111]">
                    <LiveIcon name={iconName} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] font-black">{t.action}</span>
                    <span className="block truncate text-xs opacity-80">{t.name}</span>
                  </span>
                  {i === 0 && (
                    <span className="inline-flex items-center gap-0.5 max-md:hidden" aria-label="Enter">
                      <kbd className="min-w-[20px] rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--surface)] px-1 text-center font-mono text-[10.5px] leading-[16px] font-bold text-[var(--ink)] shadow-[1.5px_1.5px_0_var(--shadow-color)]">Enter</kbd>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="Open a file"
      data-cat="text"
      data-over={over || undefined}
      className="dropzone dropzone-left mt-5 min-h-[220px] max-w-xl items-stretch justify-stretch overflow-hidden p-0 text-start"
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) handleFile(f);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        tabIndex={-1}
        aria-hidden="true"
        multiple
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = '';
        }}
      />
      <div className="relative flex h-full flex-col items-start justify-between gap-3 p-4 md:p-5">
        <div className="flex w-full items-start justify-between gap-4">
          <span className="dropzone-icon" aria-hidden="true">
            <Plus strokeWidth={2} />
          </span>
          <span className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2 py-1 text-[11px] font-semibold text-[var(--ink-3)] max-sm:hidden">
            Universal drop
          </span>
        </div>
        <div>
          <p className="text-[28px] leading-[0.88] font-extrabold tracking-[-0.03em] md:text-[34px]">Drop anything</p>
          <p className="mt-2 text-[17px] font-bold">We’ll figure out what it is.</p>
          <ul className="mt-3 flex flex-wrap gap-1.5 [@media(max-height:820px)]:hidden" aria-label="Supported kinds">
            {KINDS.map((k) => (
              <li key={k} className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--ink-2)]">
                {k}
              </li>
            ))}
          </ul>
        </div>
        <div className="flex w-full flex-wrap items-center gap-3">
          <button type="button" className="btn btn-primary btn-lg" onClick={() => inputRef.current?.click()}>
            Choose file
          </button>
          <button type="button" className="btn btn-secondary btn-lg max-md:hidden" onClick={pasteFromClipboard}>
            <ClipboardPaste className="size-4" />
            Paste
            <span className="inline-flex items-center gap-0.5" aria-label="⌘ V">
              <kbd className="keycap">⌘</kbd>
              <kbd className="keycap">V</kbd>
            </span>
          </button>
          <span className="local-note ms-auto">Nothing leaves this device</span>
        </div>
      </div>
    </section>
  );
}
