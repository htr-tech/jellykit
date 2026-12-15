import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  ListOrdered,
  PanelTop,
  Search,
  Stamp,
  X,
} from 'lucide-react';
import {
  Button,
  ColorInput,
  Field,
  Input,
  NumberInput,
  SegmentedControl,
  Slider,
  ToolActions,
  cn,
  toast,
  useToolStatus,
} from '../shared/kit';
import {
  PdfDropStage,
  PdfErrorBanner,
  PdfProcessingBanner,
  PdfTipBanner,
  downloadBytes,
  pdfStem,
  readPdfFile,
} from './pdf-kit';
import {
  applyHeaderFooterToPdf,
  applyPageNumbersToPdf,
  applyWatermarkToPdf,
  formatBatesNumber,
  formatStampDate,
  hexToRgb01,
  parsePageRanges,
} from '../../engines/pdf-editor-studio';
import { inspectPdfMetadata } from '../../engines/pdf-assembly';
import {
  analyzeWatermarks,
  removeWatermarks,
  type WatermarkAnalysis,
} from '../../engines/pdf-watermark-remover';
import { openPdfJsDocument } from '../../engines/pdf-shared';

function hexToRgbString(hex: string): string {
  const { r, g, b } = hexToRgb01(hex);
  return `rgb(${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)})`;
}

function pageCountLabel(count: number): string {
  return `${count} page${count === 1 ? '' : 's'}`;
}

function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function timeLabel(date = new Date()): string {
  const hours = date.getHours();
  return `${String(hours % 12 || 12).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')} ${hours >= 12 ? 'PM' : 'AM'}`;
}


const WATERMARK_PRESETS = ['CONFIDENTIAL', 'DRAFT', 'COPY', 'SAMPLE', 'DO NOT COPY', 'APPROVED'];
const WATERMARK_BARS = [65, 71, 77, 83, 89, 95, 66, 72, 78, 84, 90, 96, 67, 73];

function PdfWatermarkLive() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; pageCount: number } | null>(
    null,
  );
  const [text, setText] = useState('CONFIDENTIAL');
  const [color, setColor] = useState('#d03030');
  const [pagesExpr, setPagesExpr] = useState('all');
  const [fontSize, setFontSize] = useState(64);
  const [opacity, setOpacity] = useState(18);
  const [angle, setAngle] = useState(-35);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(file ? pageCountLabel(file.pageCount) : 'Open a PDF');

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), pageCount: 0 });
    try {
      const bytes = await readPdfFile(f);
      const info = await inspectPdfMetadata(bytes);
      setFile({ name: f.name, bytes, pageCount: info.pageCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!file || !text.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const out = await applyWatermarkToPdf(file.bytes, {
        text: text.trim(),
        fontSize,
        opacity: opacity / 100,
        angle,
        color,
        layout: 'diagonal',
        pageRange: pagesExpr,
      });
      downloadBytes(out, `${pdfStem(file.name)}-watermarked.pdf`, 'application/pdf');
      toast('Watermarked PDF downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add watermark.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={Stamp}
        title="Drop a PDF"
        hint="Stamp CONFIDENTIAL, DRAFT or your own text across every page."
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Opening PDF…" />}
          </>
        }
      />
    );
  }

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          onClick={() => void apply()}
          disabled={busy || !text.trim()}
        >
          Add watermark &amp; download
        </Button>
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Stamping watermark locally…" />}

          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_300px]">
            <section className="card flex flex-col gap-4 p-5">
              <Field label="Text">
                {(id) => (
                  <Input
                    id={id}
                    aria-invalid={false}
                    className="font-bold"
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                )}
              </Field>

              <div className="flex flex-wrap gap-1.5">
                {WATERMARK_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={cn('chip text-xs', text === preset && 'chip-on')}
                    onClick={() => setText(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Color">
                  <ColorInput label="Watermark color" value={color} onChange={setColor} />
                </Field>
                <Field label="Pages" hint="“all” or ranges like 1-3, 5">
                  {(id) => (
                    <Input
                      id={id}
                      className="font-mono"
                      value={pagesExpr}
                      onChange={(e) => setPagesExpr(e.target.value)}
                    />
                  )}
                </Field>
              </div>

              <Slider
                label="Size"
                min={12}
                max={160}
                value={fontSize}
                onChange={setFontSize}
                defaultValue={64}
                format={(v) => `${v}pt`}
              />
              <Slider
                label="Opacity"
                min={5}
                max={100}
                value={opacity}
                onChange={setOpacity}
                defaultValue={18}
                format={(v) => `${v}%`}
              />
              <Slider
                label="Angle"
                min={-90}
                max={90}
                value={angle}
                onChange={setAngle}
                defaultValue={-35}
                format={(v) => `${v}°`}
              />
            </section>

            <section className="flex flex-col items-center gap-2">
              <span className="label">Preview</span>
              <div
                className="relative flex aspect-[8.5/11] w-full max-w-[260px] items-center justify-center overflow-hidden border border-[var(--edge)] bg-white shadow-[6px_6px_0_var(--ink)]"
                aria-hidden="true"
              >
                <div className="absolute inset-x-6 top-8 space-y-2">
                  {WATERMARK_BARS.map((w, i) => (
                    <div key={i} className="h-1.5 bg-[#e5e1d8]" style={{ width: `${w}%` }} />
                  ))}
                </div>
                <span
                  className="relative font-black whitespace-nowrap"
                  style={{
                    color: hexToRgbString(color),
                    opacity: opacity / 100,
                    fontSize: `${fontSize * 0.42}px`,
                    transform: `rotate(${-angle}deg)`,
                    fontFamily: 'Helvetica, Arial, sans-serif',
                  }}
                >
                  {text}
                </span>
              </div>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}


const PAGE_NUMBER_PRESETS = ['{n}', 'Page {n}', 'Page {n} of {total}', '{n} / {total}', '— {n} —'];
const PAGE_NUMBER_POSITIONS = [
  'top-left',
  'top-center',
  'top-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
] as const;
type PageNumberPosition = (typeof PAGE_NUMBER_POSITIONS)[number];
const PAGE_NUMBER_BARS = [70, 77, 84, 91, 98, 75, 82, 89, 96];

const PAGE_NUMBER_STYLES: Record<PageNumberPosition, CSSProperties> = {
  'top-left': { top: 8, left: 8 },
  'top-center': { top: 8, left: '50%', transform: 'translateX(-50%)' },
  'top-right': { top: 8, right: 8 },
  'bottom-left': { bottom: 8, left: 8 },
  'bottom-center': { bottom: 8, left: '50%', transform: 'translateX(-50%)' },
  'bottom-right': { bottom: 8, right: 8 },
};

function PdfPageNumbersLive() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; pageCount: number } | null>(
    null,
  );
  const [formatTpl, setFormatTpl] = useState('Page {n} of {total}');
  const [startNumber, setStartNumber] = useState(1);
  const [pagesExpr, setPagesExpr] = useState('all');
  const [color, setColor] = useState('#333333');
  const [fontSize, setFontSize] = useState(10);
  const [marginPt, setMarginPt] = useState(28);
  const [position, setPosition] = useState<PageNumberPosition>('bottom-center');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(file ? pageCountLabel(file.pageCount) : 'Open a PDF');

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), pageCount: 0 });
    try {
      const bytes = await readPdfFile(f);
      const info = await inspectPdfMetadata(bytes);
      setFile({ name: f.name, bytes, pageCount: info.pageCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const out = await applyPageNumbersToPdf(file.bytes, {
        format: 'custom',
        customTemplate: formatTpl,
        position,
        startNumber,
        fontSize,
        marginX: marginPt,
        marginY: marginPt,
        color,
        pageRange: pagesExpr,
      });
      downloadBytes(out, `${pdfStem(file.name)}-numbered.pdf`, 'application/pdf');
      toast('Numbered PDF downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add page numbers.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={ListOrdered}
        title="Drop a PDF"
        hint="Add page numbers in any corner, with your own format and starting number."
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Opening PDF…" />}
          </>
        }
      />
    );
  }

  const targetCount = parsePageRanges(pagesExpr, file.pageCount).length;
  const lastNumber = startNumber + targetCount - 1;
  const previewLabel = formatTpl
    .replace(/\{n\}|\{page\}/gi, String(startNumber))
    .replace(/\{total\}|\{pages\}/gi, String(lastNumber));

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button variant="primary" icon={Download} onClick={() => void apply()} disabled={busy}>
          Add numbers &amp; download
        </Button>
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Adding page numbers locally…" />}

          <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px]">
            <section className="card flex flex-col gap-4 p-5">
              <Field
                label="Format"
                hint="{n} is the page number, {total} the last number"
              >
                {(id) => (
                  <Input
                    id={id}
                    className="font-mono"
                    value={formatTpl}
                    onChange={(e) => setFormatTpl(e.target.value)}
                  />
                )}
              </Field>

              <div className="flex flex-wrap gap-1.5">
                {PAGE_NUMBER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={cn(
                      'chip font-mono text-xs',
                      formatTpl === preset && 'chip-on',
                    )}
                    onClick={() => setFormatTpl(preset)}
                  >
                    {preset}
                  </button>
                ))}
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Start at">
                  {(id) => (
                    <NumberInput
                      id={id}
                      min={0}
                      step={1}
                      value={startNumber}
                      onChange={setStartNumber}
                    />
                  )}
                </Field>
                <Field label="Pages" hint="“all” or e.g. 2-">
                  {(id) => (
                    <Input
                      id={id}
                      className="font-mono"
                      value={pagesExpr}
                      onChange={(e) => setPagesExpr(e.target.value)}
                    />
                  )}
                </Field>
                <Field label="Color">
                  <ColorInput label="Number color" value={color} onChange={setColor} />
                </Field>
              </div>

              <Slider
                label="Font size"
                min={6}
                max={36}
                value={fontSize}
                onChange={setFontSize}
                defaultValue={10}
                format={(v) => `${v}pt`}
              />
              <Slider
                label="Margin"
                min={8}
                max={96}
                value={marginPt}
                onChange={setMarginPt}
                defaultValue={28}
                format={(v) => `${v}pt`}
              />
            </section>

            <section className="flex flex-col items-center gap-3">
              <span className="label">Position</span>
              <div className="relative aspect-[8.5/11] w-full max-w-[240px] border border-[var(--edge)] bg-white shadow-[6px_6px_0_var(--ink)]">
                {PAGE_NUMBER_POSITIONS.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    aria-label={pos.replace('-', ' ')}
                    aria-pressed={position === pos}
                    className={cn(
                      'absolute flex h-8 w-16 items-center justify-center font-mono text-[10px] font-bold text-[#111] border-2',
                      position === pos
                        ? 'border-[#111] bg-[var(--cat)]'
                        : 'border-dashed border-[#bbb] hover:border-[#111]',
                    )}
                    style={PAGE_NUMBER_STYLES[pos]}
                    onClick={() => setPosition(pos)}
                  >
                    {position === pos ? previewLabel : null}
                  </button>
                ))}
                <div className="absolute inset-x-6 top-14 space-y-2" aria-hidden="true">
                  {PAGE_NUMBER_BARS.map((w, i) => (
                    <div key={i} className="h-1.5 bg-[#e5e1d8]" style={{ width: `${w}%` }} />
                  ))}
                </div>
              </div>
              <p className="text-center text-xs text-secondary">
                {position.replace('-', ' ')} · rotated pages are numbered upright
              </p>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}


async function renderPagePreview(bytes: Uint8Array, pageNumber: number): Promise<string> {
  const doc = await openPdfJsDocument(bytes);
  try {
    const safePage = Math.min(Math.max(1, pageNumber), doc.numPages);
    const page = await doc.getPage(safePage);
    const baseViewport = page.getViewport({ scale: 1 });
    const scale = Math.max(0.2, 1000 / Math.max(1, baseViewport.width));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport }).promise;
    return canvas.toDataURL('image/png');
  } finally {
    await doc.cleanup();
  }
}

function formatPageList(pages: number[], total: number): string {
  if (pages.length === total && total > 1) return `all ${total} pages`;
  if (pages.length > 4) return `${pages.length} pages`;
  return `page${pages.length === 1 ? '' : 's'} ${pages.join(', ')}`;
}

const REMOVER_TIP =
  'Removes watermarks that PDF software added (Acrobat, Word, stamping tools, Jellykit’s Add Watermark). Watermarks burned into scanned pages can’t be removed here. Only use it on documents you own or may edit.';

function PdfWatermarkRemoverLive() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [analysis, setAnalysis] = useState<WatermarkAnalysis | null>(null);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [preview, setPreview] = useState<{
    before: string;
    after: string;
    page: number;
  } | null>(null);
  const [position, setPosition] = useState(50);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const status = error
    ? { text: 'This PDF could not be processed.', tone: 'error' as const }
    : file && analysis
      ? `${file.name} · ${pageCountLabel(analysis.pageCount)} · ${
          analysis.finds.filter((item) => item.likely).length
            ? `${analysis.finds.filter((item) => item.likely).length} kind${analysis.finds.filter((item) => item.likely).length === 1 ? '' : 's'} of watermark found`
            : 'no separate watermark found'
        }`
      : 'Open a PDF';
  useToolStatus(status);

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    setPreview(null);
    try {
      const bytes = await readPdfFile(f);
      const found = await analyzeWatermarks(bytes, '', Date.now());
      setFile({ name: f.name, bytes });
      setAnalysis(found);
      setSelected(new Set(found.finds.filter((item) => item.likely).map((item) => item.id)));
      setPage(found.finds.find((item) => item.likely)?.pages[0] ?? 1);
      setPosition(50);
      setQuery('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze PDF watermarks.');
    } finally {
      setBusy(false);
    }
  };

  const runFind = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const found = await analyzeWatermarks(file.bytes, query, Date.now());
      setAnalysis(found);
      setSelected(new Set(found.finds.filter((item) => item.likely).map((item) => item.id)));
      setPage(found.finds.find((item) => item.likely)?.pages[0] ?? 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect PDF watermarks.');
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!file || !analysis) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    setPreview(null);
    void (async () => {
      try {
        const before = await renderPagePreview(file.bytes, page);
        if (cancelled) return;
        let after = before;
        if (selected.size > 0) {
          const out = await removeWatermarks(file.bytes, analysis, selected);
          after = await renderPagePreview(out, page);
        }
        if (!cancelled) setPreview({ before, after, page });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to render page preview.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, analysis, page, selected]);

  const apply = async () => {
    if (!file || !analysis || selected.size === 0) return;
    setDownloading(true);
    setError(null);
    try {
      const out = await removeWatermarks(file.bytes, analysis, selected);
      downloadBytes(out, `${pdfStem(file.name)}-no-watermark.pdf`, 'application/pdf');
      toast('PDF downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove watermarks.');
    } finally {
      setDownloading(false);
    }
  };

  const updatePosition = (clientX: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    setPosition(Math.min(100, Math.max(0, ((clientX - rect.left) / rect.width) * 100)));
  };

  if (!file || !analysis) {
    return (
      <PdfDropStage
        icon={Eraser}
        title="Drop a PDF with a watermark"
        hint="Finds watermarks added by PDF software (“DRAFT”, “CONFIDENTIAL”, stamps, logos and overlays) and removes them. Nothing is uploaded."
        align="center"
        mobileAlign="center"
        maxWidth="max-w-xl"
        tip={REMOVER_TIP}
        onFiles={load}
        below={
          <>
            <p className="max-w-xl text-center text-2xs text-muted">
              Only remove watermarks from documents you own or have permission to edit.
            </p>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Scanning PDF for watermarks…" />}
          </>
        }
      />
    );
  }

  const prevDisabled = page <= 1;
  const nextDisabled = page >= analysis.pageCount;

  return (
    <>
      <PdfTipBanner text={REMOVER_TIP} />
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          onClick={() => {
            setFile(null);
            setAnalysis(null);
            setSelected(new Set());
            setPreview(null);
            setError(null);
          }}
        >
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          onClick={() => void apply()}
          disabled={selected.size === 0 || downloading}
        >
          Remove &amp; download
        </Button>
      </ToolActions>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-auto">
          <div className="flex h-full min-h-0 flex-col gap-2 p-3">
            {error && (
              <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            )}
            {busy && <PdfProcessingBanner message="Scanning PDF for watermarks…" />}
            <div className="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous page with a watermark"
                disabled={prevDisabled}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex shrink-0 items-center justify-center rounded-md transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-35 size-8 text-primary hover:bg-hover active:bg-active"
              >
                <ChevronLeft className="size-4" strokeWidth={2.5} aria-hidden="true" />
              </button>
              <p className="text-[13px] font-semibold">
                Page {page} of {analysis.pageCount}
              </p>
              <button
                type="button"
                aria-label="Next page with a watermark"
                disabled={nextDisabled}
                onClick={() => setPage((p) => Math.min(analysis.pageCount, p + 1))}
                className="inline-flex shrink-0 items-center justify-center rounded-md transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-35 size-8 text-primary hover:bg-hover active:bg-active"
              >
                <ChevronRight className="size-4" strokeWidth={2.5} aria-hidden="true" />
              </button>
              <span className="ms-auto text-2xs text-muted max-sm:hidden">
                Drag the divider to compare before and after.
              </span>
            </div>

            <div className="card flex min-h-[420px] flex-1 flex-col overflow-hidden bg-white p-0">
              <div
                ref={stageRef}
                className="checker relative touch-none overflow-hidden rounded-[var(--r-lg)] border border-[var(--edge)] select-none min-h-[420px] w-full flex-1 rounded-none border-0"
              >
                {preview && preview.page === page && (
                  <>
                    <img
                      alt="Original"
                      className="absolute inset-0 size-full object-contain"
                      draggable={false}
                      src={preview.before}
                    />
                    <div
                      className="absolute inset-0"
                      style={{ clipPath: `inset(0px 0px 0px ${position}%)` }}
                    >
                      <img
                        alt="Result"
                        className="size-full object-contain"
                        draggable={false}
                        src={preview.after}
                      />
                    </div>
                  </>
                )}
                <div
                  className="pointer-events-none absolute inset-y-0"
                  style={{ left: `${position}%` }}
                >
                  <div className="absolute inset-y-0 -translate-x-1/2 border-l border-white/80 shadow-[0_0_0_1px_rgba(0,0,0,0.3)]" />
                </div>
                <button
                  type="button"
                  role="slider"
                  aria-label="Comparison divider"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={Math.round(position)}
                  className="absolute top-1/2 flex size-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/70 bg-black/60 text-xs text-white"
                  style={{ left: `${position}%` }}
                  onPointerDown={(e) => {
                    draggingRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updatePosition(e.clientX);
                  }}
                  onPointerMove={(e) => {
                    if (draggingRef.current) updatePosition(e.clientX);
                  }}
                  onPointerUp={(e) => {
                    draggingRef.current = false;
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowLeft') setPosition((p) => Math.max(0, p - 5));
                    if (e.key === 'ArrowRight') setPosition((p) => Math.min(100, p + 5));
                  }}
                >
                  ⇆
                </button>
                <span className="absolute top-2 left-2 rounded-sm bg-black/60 px-1.5 py-0.5 text-2xs text-white">
                  Original
                </span>
                <span className="absolute top-2 right-2 rounded-sm bg-black/60 px-1.5 py-0.5 text-2xs text-white">
                  Without watermark
                </span>
              </div>
            </div>
          </div>
        </div>

        <aside
          aria-label="Watermarks"
          className="shrink-0 overflow-y-auto border-l border-[var(--edge)] bg-[var(--surface)]"
          style={{ width: 320 }}
        >
          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="label">Found</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              {analysis.finds.filter((item) => item.likely).length === 0 ? (
                <p className="text-[13px]">
                  No separate watermark object was found. If the watermark is part of a scanned
                  page, it can’t be removed as an object: convert the page to an image with{' '}
                  <Link className="font-bold underline" to="/tools/pdf-to-images/">
                    PDF to Images
                  </Link>{' '}
                  and use{' '}
                  <Link className="font-bold underline" to="/tools/image-watermark-remover/">
                    Remove Watermark from Image
                  </Link>
                  .
                </p>
              ) : (
                analysis.finds
                  .filter((item) => item.likely)
                  .map((item) => (
                  <label key={item.id} className="flex items-start gap-2 text-[13px]">
                    <input
                      type="checkbox"
                      checked={selected.has(item.id)}
                      onChange={(e) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          if (e.target.checked) next.add(item.id);
                          else next.delete(item.id);
                          return next;
                        })
                      }
                      className="mt-0.5 size-4 cursor-pointer accent-[var(--ink)]"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium text-primary">{item.label}</span>
                      <span className="block text-2xs text-muted">
                        {formatPageList(item.pages, analysis.pageCount)}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>
          </section>

          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="label">Look for text</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              <Field label="Watermark text (e.g. DRAFT)">
                {(id) => (
                  <Input
                    id={id}
                    placeholder="Type the watermark’s words"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') void runFind();
                    }}
                  />
                )}
              </Field>
              <Button icon={Search} onClick={() => void runFind()} disabled={busy}>
                Find
              </Button>
              <p className="text-2xs text-muted">
                Finds text drawn with standard PDF fonts. Text in embedded fonts is found by its
                size, angle and transparency above instead.
              </p>
            </div>
          </section>

          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="flex items-center justify-between mb-3">
              <h3 className="label">Note</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              <p className="text-2xs text-muted">
                Only remove watermarks from documents you own or have permission to edit. The rest
                of each page is left exactly as it was.
              </p>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}


type StampMode = 'header-footer' | 'date' | 'bates';
type SlotKey =
  | 'topLeft'
  | 'topCenter'
  | 'topRight'
  | 'bottomLeft'
  | 'bottomCenter'
  | 'bottomRight';

const STAMP_SLOTS: Array<[SlotKey, string]> = [
  ['topLeft', 'top left'],
  ['topCenter', 'top center'],
  ['topRight', 'top right'],
  ['bottomLeft', 'bottom left'],
  ['bottomCenter', 'bottom center'],
  ['bottomRight', 'bottom right'],
];

const EMPTY_SLOTS: Record<SlotKey, string> = {
  topLeft: '',
  topCenter: '',
  topRight: '',
  bottomLeft: '',
  bottomCenter: '',
  bottomRight: '',
};

const STAMP_DEFAULTS: Record<
  StampMode,
  { slots: Record<SlotKey, string>; font: 'sans' | 'serif' | 'mono' }
> = {
  'header-footer': {
    slots: {
      ...EMPTY_SLOTS,
      topLeft: '{file}',
      topRight: '{date}',
      bottomCenter: 'Page {page} of {pages}',
    },
    font: 'sans',
  },
  date: {
    slots: {
      ...EMPTY_SLOTS,
      topRight: '{date} {time}',
    },
    font: 'sans',
  },
  bates: {
    slots: {
      ...EMPTY_SLOTS,
      bottomRight: '{bates}',
    },
    font: 'mono',
  },
};

const PREVIEW_BARS = [90, 70, 85, 60, 80, 75];

function slotPreviewStyle(key: SlotKey, marginPx: string): CSSProperties {
  switch (key) {
    case 'topLeft':
      return { top: marginPx, left: marginPx };
    case 'topCenter':
      return { top: marginPx, left: '50%', transform: 'translateX(-50%)' };
    case 'topRight':
      return { top: marginPx, right: marginPx };
    case 'bottomLeft':
      return { bottom: marginPx, left: marginPx };
    case 'bottomCenter':
      return { bottom: marginPx, left: '50%', transform: 'translateX(-50%)' };
    default:
      return { bottom: marginPx, right: marginPx };
  }
}

function PdfStampShell({ initialMode }: { initialMode: StampMode }) {
  const defaults = STAMP_DEFAULTS[initialMode];
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; pageCount: number } | null>(
    null,
  );
  const [slots, setSlots] = useState<Record<SlotKey, string>>(() => ({ ...defaults.slots }));
  const [pagesExpr, setPagesExpr] = useState('all');
  const [startNumber, setStartNumber] = useState(1);
  const [dateValue, setDateValue] = useState(todayISO);
  const [fontStyle, setFontStyle] = useState<'sans' | 'serif' | 'mono'>(defaults.font);
  const [batesPrefix, setBatesPrefix] = useState('DOC-');
  const [batesDigits, setBatesDigits] = useState(6);
  const [fontSize, setFontSize] = useState(9);
  const [marginPt, setMarginPt] = useState(28);
  const [color, setColor] = useState('#333333');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(file ? pageCountLabel(file.pageCount) : 'Open a PDF');

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const info = await inspectPdfMetadata(bytes);
      setFile({ name: f.name, bytes, pageCount: info.pageCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const out = await applyHeaderFooterToPdf(file.bytes, {
        headerLeft: slots.topLeft,
        headerCenter: slots.topCenter,
        headerRight: slots.topRight,
        footerLeft: slots.bottomLeft,
        footerCenter: slots.bottomCenter,
        footerRight: slots.bottomRight,
        fontSize,
        color,
        marginX: marginPt,
        marginY: marginPt,
        pageRange: pagesExpr,
        startNumber,
        filename: file.name,
        dateValue,
        fontStyle,
        batesPrefix,
        batesDigits,
      });
      const suffix = initialMode === 'bates' ? 'bates' : 'stamped';
      downloadBytes(out, `${pdfStem(file.name)}-${suffix}.pdf`, 'application/pdf');
      toast('PDF downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to apply stamps.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={PanelTop}
        title="Drop a PDF"
        hint="Add headers, footers, dates or Bates numbers to every page."
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Opening PDF…" />}
          </>
        }
      />
    );
  }

  const targetPages = parsePageRanges(pagesExpr, file.pageCount);
  const targetCount = Math.max(1, targetPages.length);
  const lastNumber = startNumber + targetCount - 1;
  const dateLong = formatStampDate(dateValue, 'MMM D, YYYY');
  const currentTime = timeLabel();

  const resolvePreview = (tpl: string): string => {
    if (!tpl) return '';
    return tpl
      .replace(/\{page\}|\{n\}/gi, String(startNumber))
      .replace(/\{pages\}|\{total\}/gi, String(lastNumber))
      .replace(/\{date\}/gi, dateLong)
      .replace(/\{isodate\}/gi, dateValue)
      .replace(/\{time\}/gi, currentTime)
      .replace(/\{file\}/gi, file.name)
      .replace(/\{bates\}/gi, formatBatesNumber(startNumber, batesPrefix, batesDigits));
  };

  const marginPx = `${(marginPt / 3).toFixed(5)}px`;
  const previewFontFamily =
    fontStyle === 'serif' ? 'serif' : fontStyle === 'mono' ? 'monospace' : 'sans-serif';

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => setFile(null)}>
          Close
        </Button>
        <Button variant="primary" icon={Download} onClick={() => void apply()} disabled={busy}>
          Apply &amp; download
        </Button>
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Applying stamps locally…" />}

          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <section className="card flex flex-col gap-3 p-4">
              <p className="text-sm">
                <b>{file.name}</b> · {pageCountLabel(file.pageCount)}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {STAMP_SLOTS.map(([key, label]) => (
                  <Field key={key} label={label}>
                    {(id) => (
                      <Input
                        id={id}
                        placeholder="-"
                        className="font-mono text-xs"
                        value={slots[key]}
                        onChange={(e) =>
                          setSlots((prev) => ({ ...prev, [key]: e.target.value }))
                        }
                      />
                    )}
                  </Field>
                ))}
              </div>
              <p className="text-xs">
                Tokens:{' '}
                <code className="font-mono">
                  {'{page} {pages} {date} {isodate} {time} {file} {bates}'}
                </code>
              </p>
            </section>

            <section className="card flex flex-col gap-3 p-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Pages" hint="all, 2-, odd, 1-3, 7">
                  {(id) => (
                    <Input
                      id={id}
                      className="font-mono"
                      value={pagesExpr}
                      onChange={(e) => setPagesExpr(e.target.value)}
                    />
                  )}
                </Field>
                <Field label="Start numbering at">
                  {(id) => (
                    <NumberInput
                      id={id}
                      min={0}
                      max={9999999}
                      step={1}
                      value={startNumber}
                      onChange={setStartNumber}
                    />
                  )}
                </Field>
                <Field label="Date">
                  {(id) => (
                    <Input
                      id={id}
                      type="date"
                      value={dateValue}
                      onChange={(e) => setDateValue(e.target.value)}
                    />
                  )}
                </Field>
                <Field label="Font">
                  <SegmentedControl
                    label="Font"
                    size="xs"
                    value={fontStyle}
                    onChange={(v) => setFontStyle(v as 'sans' | 'serif' | 'mono')}
                    options={[
                      { value: 'sans', label: 'Sans' },
                      { value: 'serif', label: 'Serif' },
                      { value: 'mono', label: 'Mono' },
                    ]}
                  />
                </Field>
                {initialMode === 'bates' && (
                  <>
                    <Field label="Bates prefix">
                      {(id) => (
                        <Input
                          id={id}
                          className="font-mono"
                          value={batesPrefix}
                          onChange={(e) => setBatesPrefix(e.target.value)}
                        />
                      )}
                    </Field>
                    <Field label="Digits">
                      {(id) => (
                        <NumberInput
                          id={id}
                          min={1}
                          max={12}
                          step={1}
                          value={batesDigits}
                          onChange={setBatesDigits}
                        />
                      )}
                    </Field>
                  </>
                )}
              </div>

              <Slider
                label="Text size"
                min={6}
                max={24}
                value={fontSize}
                onChange={setFontSize}
                defaultValue={9}
                format={(v) => `${v} pt`}
              />
              <Slider
                label="Margin"
                min={8}
                max={72}
                value={marginPt}
                onChange={setMarginPt}
                defaultValue={28}
                format={(v) => `${v} pt`}
              />
              <ColorInput label="Color" value={color} onChange={setColor} />
            </section>
          </div>

          <section className="card p-4" aria-label="Preview of the first stamped page">
            <span className="label">First page preview</span>
            <div
              className="relative mx-auto mt-3 aspect-[8.5/11] w-full max-w-[340px] border border-[var(--edge)] bg-white text-[#333] shadow-[var(--sh)]"
              style={{
                fontFamily: previewFontFamily,
                fontSize: `${fontSize}px`,
                color: hexToRgbString(color),
              }}
            >
              {STAMP_SLOTS.map(([key]) => {
                const value = resolvePreview(slots[key]);
                if (!value) return null;
                return (
                  <span
                    key={key}
                    className="absolute max-w-[45%] truncate"
                    style={slotPreviewStyle(key, marginPx)}
                  >
                    {value}
                  </span>
                );
              })}
              <div
                className="absolute inset-x-8 top-16 flex flex-col gap-2"
                aria-hidden="true"
              >
                {PREVIEW_BARS.map((w, i) => (
                  <span
                    key={i}
                    className="h-2 rounded-full bg-[#ddd]"
                    style={{ width: `${w}%` }}
                  />
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

export const pdfStampsLiveTools: Record<string, ComponentType> = {
  'pdf-watermark': PdfWatermarkLive,
  'pdf-page-numbers': PdfPageNumbersLive,
  'pdf-watermark-remover': PdfWatermarkRemoverLive,
  'pdf-header-footer': () => <PdfStampShell initialMode="header-footer" />,
  'pdf-add-date': () => <PdfStampShell initialMode="date" />,
  'pdf-bates': () => <PdfStampShell initialMode="bates" />,
};
