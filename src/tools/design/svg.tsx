import { useMemo, useRef, useState, type ComponentType } from 'react';
import DOMPurify from 'dompurify';
import { Download, ImageDown, ShieldCheck } from 'lucide-react';
import { usePendingFile } from '../shared/ui';
import {
  Button,
  Checkbox,
  CopyButton,
  Field,
  FileDropZone,
  KeyValue,
  NumberInput,
  Pane,
  PanelSection,
  PlainTextArea,
  SegmentedControl,
  ToolActions,
  ToolLayout,
  baseName,
  downloadBlob,
  downloadText,
  formatBytes,
  formatPercent,
  readTextFile,
  toast,
  useDebounced,
  useObjectUrl,
  useTextHandoff,
  useToolStatus,
} from '../shared/kit';


export class SvgParseError extends Error {}

function parseSvgXml(src: string): Document {
  const doc = new DOMParser().parseFromString(src, 'image/svg+xml');
  const err = doc.querySelector('parsererror');
  if (err || doc.documentElement.nodeName.toLowerCase() !== 'svg') {
    throw new SvgParseError(err ? (err.textContent ?? '').split('\n')[0].slice(0, 200) || 'The file is not well-formed XML.' : 'The root element is not <svg>.');
  }
  return doc;
}

function parseLength(value: string | null): number | null {
  if (!value) return null;
  const m = value.match(/^\s*([\d.]+)\s*(px)?\s*$/);
  return m ? parseFloat(m[1]) : null;
}

const EDITOR_NS = /inkscape|sodipodi|sketch|figma|adobe|illustrator|serif|bx|krita|vectornator/i;
const NUMERIC_ATTRS = new Set(['d', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'transform', 'viewBox', 'stroke-width', 'offset', 'fx', 'fy']);

export const DEFAULT_OPTIMIZE = {
  removeComments: true,
  removeMetadata: true,
  removeTitleDesc: false,
  removeEditorData: true,
  removeEmptyGroups: true,
  collapseWhitespace: true,
  precision: 3 as number | null,
  removeDimensions: false,
};

export type SvgOptimizeOptions = typeof DEFAULT_OPTIMIZE;

export function sanitizeSvgKeepUse(src: string): string {
  const purifier = DOMPurify();
  const remote = /^\s*(https?:|\/\/|ftp:|javascript:|vbscript:|data:text\/html)/i;
  purifier.addHook('afterSanitizeAttributes', (node) => {
    for (const attr of ['href', 'xlink:href', 'src', 'srcset', 'action', 'formaction', 'poster', 'background']) {
      const value = node.getAttribute(attr);
      if (value && remote.test(value)) node.removeAttribute(attr);
    }
    const style = node.getAttribute('style');
    if (style && /url\s*\(\s*['"]?\s*(https?:|\/\/)/i.test(style)) node.removeAttribute('style');
    if (node.tagName.toLowerCase() === 'use') {
      const href = node.getAttribute('href') ?? node.getAttribute('xlink:href');
      if (!href || !href.startsWith('#')) node.remove();
    }
  });
  const out = purifier.sanitize(src, {
    USE_PROFILES: { svg: true, svgFilters: true },
    ADD_TAGS: ['use'],
    FORBID_TAGS: ['script', 'foreignObject', 'iframe', 'embed', 'object'],
  });
  return typeof out === 'string' ? out : String(out);
}

export function inspectSvg(src: string) {
  const root = parseSvgXml(src).documentElement;
  const vbAttr = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  const viewBox = vbAttr && vbAttr.length === 4 && vbAttr.every(Number.isFinite) ? vbAttr : null;
  const widthAttr = root.getAttribute('width');
  const heightAttr = root.getAttribute('height');
  let w = parseLength(widthAttr);
  let h = parseLength(heightAttr);
  if ((!w || !h) && viewBox) {
    const ratio = viewBox[2] / viewBox[3] || 1;
    if (w && !h) h = w / ratio;
    else if (h && !w) w = h * ratio;
    else {
      w = viewBox[2];
      h = viewBox[3];
    }
  }
  const elements = Array.from(root.querySelectorAll('*'));
  const counts = new Map<string, number>();
  let handlers = 0;
  let externalRefs = 0;
  for (const el of [root, ...elements]) {
    counts.set(el.localName, (counts.get(el.localName) ?? 0) + 1);
    for (const attr of Array.from(el.attributes)) {
      if (/^on/i.test(attr.name)) handlers++;
      if ((attr.localName === 'href' || attr.name === 'src') && /^\s*(https?:|\/\/)/i.test(attr.value)) externalRefs++;
      if (attr.name === 'style' && /url\(\s*['"]?(https?:|\/\/)/i.test(attr.value)) externalRefs++;
    }
  }
  return {
    width: widthAttr,
    height: heightAttr,
    viewBox,
    intrinsic: { w: Math.max(1, Math.round(w ?? 300)), h: Math.max(1, Math.round(h ?? 150)) },
    elements: elements.length + 1,
    tagCounts: [...counts.entries()].sort((a, b) => b[1] - a[1]),
    risks: {
      scripts: counts.get('script') ?? 0,
      handlers,
      foreignObjects: counts.get('foreignObject') ?? 0,
      externalRefs,
    },
  };
}

export function optimizeSvg(src: string, opts: SvgOptimizeOptions): string {
  const doc = parseSvgXml(src);
  const root = doc.documentElement;
  if (opts.removeComments) {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_COMMENT);
    const list: Node[] = [];
    while (walker.nextNode()) list.push(walker.currentNode);
    list.forEach((node) => node.parentNode?.removeChild(node));
  }
  const drop = (selector: string) => root.querySelectorAll(selector).forEach((el) => el.remove());
  if (opts.removeMetadata) drop('metadata');
  if (opts.removeTitleDesc) drop('title, desc');
  for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
    if (opts.removeEditorData) {
      if (el.namespaceURI && el !== root && EDITOR_NS.test(el.namespaceURI)) {
        el.remove();
        continue;
      }
      for (const attr of Array.from(el.attributes)) {
        if ((attr.prefix && EDITOR_NS.test(attr.prefix)) || (attr.name.startsWith('xmlns:') && EDITOR_NS.test(attr.name + attr.value)) || attr.name.startsWith('data-figma')) el.removeAttribute(attr.name);
      }
      el.removeAttribute('xml:space');
      if (el === root) el.removeAttribute('version');
    }
    if (opts.precision !== null) {
      for (const attr of Array.from(el.attributes)) {
        if (!NUMERIC_ATTRS.has(attr.name)) continue;
        el.setAttribute(
          attr.name,
          attr.value.replace(/-?\d*\.\d+(?:e[-+]?\d+)?|-?\d+e[-+]?\d+/gi, (m) => {
            const n = Number(m);
            return Number.isFinite(n) ? String(Number(n.toFixed(opts.precision!))).replace(/^(-?)0\./, '$1.') : m;
          }),
        );
      }
    }
  }
  if (opts.removeEmptyGroups) {
    let again = true;
    while (again) {
      again = false;
      root.querySelectorAll('g, defs').forEach((el) => {
        if (!el.children.length && !el.textContent?.trim() && !el.getAttribute('id')) {
          el.remove();
          again = true;
        }
      });
    }
  }
  if (opts.removeDimensions && root.getAttribute('viewBox')) {
    root.removeAttribute('width');
    root.removeAttribute('height');
  }
  let out = new XMLSerializer().serializeToString(doc);
  if (opts.collapseWhitespace) out = out.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim();
  return out;
}

export async function rasterizeSvg(src: string, w: number, h: number, type = 'image/png', background?: string): Promise<Blob> {
  const doc = parseSvgXml(src);
  const root = doc.documentElement;
  if (!root.getAttribute('viewBox')) {
    const rw = parseLength(root.getAttribute('width'));
    const rh = parseLength(root.getAttribute('height'));
    if (rw && rh) root.setAttribute('viewBox', `0 0 ${rw} ${rh}`);
  }
  root.setAttribute('width', String(w));
  root.setAttribute('height', String(h));
  if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), type, 0.92));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Notice({ tone, title, children }: { tone?: string; title: string; children: React.ReactNode }) {
  return (
    <div className={tone === 'warning' ? 'rounded-md border border-warning/30 bg-[color-mix(in_srgb,var(--warning)_12%,var(--surface))] p-3 text-sm' : 'rounded-md border border-[var(--edge)] bg-[var(--surface-2)] p-3 text-sm'}>
      <div className="font-bold">{title}</div>
      <div className="mt-1 text-secondary">{children}</div>
    </div>
  );
}

function SvgTool({ slug }: { slug: string }) {
  const defaultView = slug === 'svg-optimizer' ? 'code' : 'preview';
  const [input, setInput] = useState('');
  usePendingFile((f) => { void f.text().then(setInput); });
  const [fileBase, setFileBase] = useState('image');
  const [opts, setOpts] = useState<SvgOptimizeOptions>(DEFAULT_OPTIMIZE);
  const [bg, setBg] = useState('checker');
  const [scale, setScale] = useState(2);
  const [view, setView] = useState<'preview' | 'code'>(defaultView);
  const openText = (text: string, file?: File) => {
    setInput(text);
    if (file) setFileBase(baseName(file.name));
  };

  const pendingRef = useRef(false);
  usePendingFile((file) => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    void readTextFile(file).then((text) => text !== null && openText(text, file));
  });
  useTextHandoff(null, openText);

  const debounced = useDebounced(input, 200);
  const result = useMemo(() => {
    if (!debounced.trim()) return null;
    try {
      const before = inspectSvg(debounced);
      const sanitized = sanitizeSvgKeepUse(debounced);
      if (!sanitized.trim()) throw new SvgParseError('Nothing safe was left after sanitizing.');
      const optimized = optimizeSvg(sanitized, opts);
      const info = inspectSvg(optimized);
      return { ok: true as const, before, info, optimized, sanitized };
    } catch (error) {
      return { ok: false as const, error: error instanceof SvgParseError ? error.message : "This doesn't look like a valid SVG file." };
    }
  }, [debounced, opts]);
  const blob = useMemo(() => (result?.ok ? new Blob([result.optimized], { type: 'image/svg+xml' }) : null), [result]);
  const previewUrl = useObjectUrl(blob);
  const inputBytes = new TextEncoder().encode(debounced).length;
  const outBytes = blob?.size ?? 0;
  const riskCount = result?.ok ? Object.values(result.before.risks).reduce((a, b) => a + b, 0) : 0;

  useToolStatus(
    input
      ? result && !result.ok
        ? { text: result.error, tone: 'error' }
        : result?.ok
          ? `${formatBytes(inputBytes)} → ${formatBytes(outBytes)} (${formatPercent(1 - outBytes / Math.max(1, inputBytes))} smaller)`
          : ''
      : 'Drop an SVG file',
  );

  const setOpt = <K extends keyof SvgOptimizeOptions>(key: K, value: SvgOptimizeOptions[K]) => setOpts((prev) => ({ ...prev, [key]: value }));

  const downloadPng = async () => {
    if (!result?.ok) return;
    const w = Math.round(result.info.intrinsic.w * scale);
    const h = Math.round(result.info.intrinsic.h * scale);
    try {
      downloadBlob(await rasterizeSvg(result.optimized, w, h), `${fileBase}@${scale}x.png`);
    } catch {
      toast('This SVG could not be rasterized by the browser', 'error');
    }
  };

  if (!input) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="flex w-full max-w-xl flex-col gap-3">
          <FileDropZone
            onFiles={async (files) => {
              const text = await readTextFile(files[0]);
              if (text !== null) openText(text, files[0]);
            }}
            accept=".svg,image/svg+xml"
            title="Drop an SVG file"
            hint="Or paste SVG markup below"
          />
          <PlainTextArea label="Paste SVG markup" value={input} onChange={setInput} placeholder="<svg xmlns=…>" className="min-h-[120px] rounded-[var(--r-lg)] border border-[var(--edge)]" />
        </div>
      </div>
    );
  }

  const panel = result?.ok ? (
    <>
      <PanelSection title="Inspect">
        <dl>
          <KeyValue k="width" v={result.before.width ?? '-'} mono />
          <KeyValue k="height" v={result.before.height ?? '-'} mono />
          <KeyValue k="viewBox" v={result.before.viewBox?.join(' ') ?? '-'} mono />
          <KeyValue k="Render size" v={`${result.info.intrinsic.w} × ${result.info.intrinsic.h}px`} />
          <KeyValue k="Elements" v={`${result.before.elements} → ${result.info.elements}`} />
          <KeyValue k="File size" v={`${formatBytes(inputBytes)} → ${formatBytes(outBytes)}`} />
        </dl>
        <details className="text-xs text-secondary">
          <summary className="cursor-pointer text-muted hover:text-secondary">Element breakdown</summary>
          <ul className="mt-1.5 grid grid-cols-2 gap-x-3">
            {result.before.tagCounts.map(([tag, count]) => (
              <li key={tag} className="flex justify-between font-mono text-2xs">
                <span>{tag}</span>
                <span className="text-muted">{count}</span>
              </li>
            ))}
          </ul>
        </details>
      </PanelSection>
      <PanelSection title="Optimize">
        <Checkbox label="Remove comments" checked={opts.removeComments} onChange={(v) => setOpt('removeComments', v)} />
        <Checkbox label="Remove <metadata>" checked={opts.removeMetadata} onChange={(v) => setOpt('removeMetadata', v)} />
        <Checkbox label="Remove <title>/<desc>" checked={opts.removeTitleDesc} onChange={(v) => setOpt('removeTitleDesc', v)} />
        <Checkbox label="Remove editor data (Inkscape, Figma…)" checked={opts.removeEditorData} onChange={(v) => setOpt('removeEditorData', v)} />
        <Checkbox label="Remove empty groups" checked={opts.removeEmptyGroups} onChange={(v) => setOpt('removeEmptyGroups', v)} />
        <Checkbox label="Collapse whitespace" checked={opts.collapseWhitespace} onChange={(v) => setOpt('collapseWhitespace', v)} />
        <Checkbox label="Remove width/height (keep viewBox)" checked={opts.removeDimensions} onChange={(v) => setOpt('removeDimensions', v)} />
        <Field label="Number precision" hint="Lower values shrink paths but can change shapes slightly.">
          <SegmentedControl
            label="Number precision"
            value={String(opts.precision ?? 'off')}
            onChange={(v) => setOpt('precision', v === 'off' ? null : Number(v))}
            options={[{ value: 'off', label: 'Off' }, { value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }, { value: '5', label: '5' }]}
          />
        </Field>
      </PanelSection>
      <PanelSection title="Export PNG">
        <Field label="Scale">
          <SegmentedControl label="Scale" value={String(scale)} onChange={(v) => setScale(Number(v))} options={[1, 2, 3, 4, 8].map((n) => ({ value: String(n), label: `${n}×` }))} />
        </Field>
        <Field label="Custom width (px)">
          {(id) => (
            <NumberInput id={id} value={Math.round(result.info.intrinsic.w * scale)} min={1} max={16384} onChange={(v) => setScale(Math.max(0.01, v / result.info.intrinsic.w))} />
          )}
        </Field>
        <p className="text-2xs text-muted">Output {Math.round(result.info.intrinsic.w * scale)} × {Math.round(result.info.intrinsic.h * scale)}px</p>
        <Button icon={ImageDown} onClick={() => void downloadPng()}>Download PNG</Button>
      </PanelSection>
    </>
  ) : null;

  return (
    <ToolLayout panel={panel} panelTitle="SVG" panelWidth={300}>
      <ToolActions>
        <Button size="sm" variant="ghost" onClick={() => setInput('')}>Close</Button>
        <CopyButton text={result?.ok ? result.optimized : ''} disabled={!result?.ok} label="Copy SVG" />
        <Button variant="primary" icon={Download} disabled={!result?.ok} onClick={() => result?.ok && downloadText(result.optimized, `${fileBase}.min.svg`, 'image/svg+xml')}>
          Export SVG
        </Button>
      </ToolActions>
      <div className="flex h-full min-h-0 flex-col gap-3 p-3">
        {result?.ok && riskCount > 0 && (
          <Notice tone="warning" title="Unsafe content removed">
            This SVG contained{' '}
            {[
              result.before.risks.scripts && `${result.before.risks.scripts} script${result.before.risks.scripts > 1 ? 's' : ''}`,
              result.before.risks.handlers && `${result.before.risks.handlers} event handler${result.before.risks.handlers > 1 ? 's' : ''}`,
              result.before.risks.foreignObjects && `${result.before.risks.foreignObjects} foreignObject`,
              result.before.risks.externalRefs && `${result.before.risks.externalRefs} external reference${result.before.risks.externalRefs > 1 ? 's' : ''}`,
            ]
              .filter(Boolean)
              .join(', ')}
            . They were stripped from the preview and the exported file.
          </Notice>
        )}
        <div className="flex items-center gap-3">
          <SegmentedControl label="View" value={view} onChange={setView} options={[{ value: 'preview', label: 'Preview' }, { value: 'code', label: 'Code' }]} />
          {view === 'preview' && (
            <SegmentedControl label="Background" size="xs" value={bg} onChange={setBg} options={[{ value: 'checker', label: 'Transparent' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
          )}
          <span className="ml-auto flex items-center gap-1.5 text-2xs text-muted">
            <ShieldCheck className="size-3.5 text-success" aria-hidden="true" /> Sanitized · rendered as an image
          </span>
        </div>
        {result && !result.ok && (
          <p role="alert" className="rounded-md border border-danger/25 bg-danger-muted p-3 text-sm text-danger">{result.error}</p>
        )}
        {view === 'preview' ? (
          <div className={`flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-[var(--r-lg)] border border-[var(--edge)] p-6 ${bg === 'checker' ? 'checker' : bg === 'light' ? 'bg-white' : 'bg-[#111]'}`}>
            {previewUrl && <img src={previewUrl} alt="SVG preview" className="max-h-full max-w-full object-contain" style={{ minWidth: 32, minHeight: 32 }} />}
          </div>
        ) : (
          <div className="grid min-h-0 flex-1 gap-3 md:grid-cols-2 max-md:grid-rows-2">
            <Pane title="Original" meta={formatBytes(inputBytes)} onOpenFile={(text, file) => openText(text, file)} accept=".svg" onClear={() => setInput('')}>
              <PlainTextArea label="Original SVG" value={input} onChange={setInput} wrap={false} />
            </Pane>
            <Pane title="Optimized & sanitized" meta={formatBytes(outBytes)}>
              <PlainTextArea label="Optimized SVG" value={result?.ok ? result.optimized : ''} readOnly />
            </Pane>
          </div>
        )}
      </div>
    </ToolLayout>
  );
}

export const svgLiveTools: Record<string, ComponentType> = Object.fromEntries(
  ['svg-to-png', 'svg-tools', 'svg-optimizer', 'svg-inspector'].map((slug) => [slug, () => <SvgTool slug={slug} />]),
);
