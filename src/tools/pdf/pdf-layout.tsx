import { useEffect, useRef, useState, type ComponentType } from 'react';
import { Download, Info, Layers, LayoutGrid, ScanLine, X } from 'lucide-react';
import {
  Button,
  Checkbox,
  Field,
  Input,
  NumberInput,
  SegmentedControl,
  Select,
  ToolActions,
  toast,
  useToolStatus,
} from '../shared/kit';
import {
  PdfDropStage,
  PdfErrorBanner,
  PdfProcessingBanner,
  downloadBytes,
  formatBytes,
  pdfStem,
  readPdfFile,
} from './pdf-kit';
import {
  addPdfMargins,
  createBookletPdf,
  createNUpPdf,
  cropPdfPages,
  flattenPdfForms,
  inspectPdfMetadata,
  parsePageRange,
  renderPdfThumbnails,
  resizePdfPages,
  type LayoutPaperPreset,
  type PageSizePreset,
  type PdfThumbnailItem,
} from '../../engines/pdf-assembly';
import { openPdfJsDocument } from '../../engines/pdf-shared';

type LayoutMode = 'n-up' | 'booklet' | 'crop' | 'resize' | 'margins' | 'flatten';

const MM_TO_PT = 72 / 25.4;
const mmToPt = (mm: number) => (Number.isFinite(mm) ? mm * MM_TO_PT : 0);

const LAYOUT_META: Record<
  LayoutMode,
  {
    icon: typeof LayoutGrid;
    title: string;
    hint: string;
    suffix: string;
    actionLabel: string;
  }
> = {
  'n-up': {
    icon: LayoutGrid,
    title: 'Drop a PDF',
    hint: 'Pages are processed in this browser; nothing is uploaded.',
    suffix: 'n-up',
    actionLabel: 'Download PDF',
  },
  booklet: {
    icon: LayoutGrid,
    title: 'Drop a PDF',
    hint: 'Pages are processed in this browser; nothing is uploaded.',
    suffix: 'booklet',
    actionLabel: 'Download PDF',
  },
  crop: {
    icon: LayoutGrid,
    title: 'Drop a PDF',
    hint: 'Pages are processed in this browser; nothing is uploaded.',
    suffix: 'cropped',
    actionLabel: 'Download PDF',
  },
  resize: {
    icon: LayoutGrid,
    title: 'Drop a PDF',
    hint: 'Pages are processed in this browser; nothing is uploaded.',
    suffix: 'resized',
    actionLabel: 'Download PDF',
  },
  margins: {
    icon: LayoutGrid,
    title: 'Drop a PDF',
    hint: 'Pages are processed in this browser; nothing is uploaded.',
    suffix: 'margins',
    actionLabel: 'Download PDF',
  },
  flatten: {
    icon: Layers,
    title: 'Drop a filled-in PDF form',
    hint: 'Text fields, checkboxes and dropdowns become part of the page.',
    suffix: 'flattened',
    actionLabel: 'Flatten & download',
  },
};

const PAPER_OPTIONS: Array<{ value: LayoutPaperPreset; label: string }> = [
  { value: 'source', label: 'Same as pages' },
  { value: 'A3', label: 'A3' },
  { value: 'A4', label: 'A4' },
  { value: 'A5', label: 'A5' },
  { value: 'Letter', label: 'Letter' },
  { value: 'Legal', label: 'Legal' },
  { value: 'Tabloid', label: 'Tabloid' },
];

const RESIZE_PAPERS: PageSizePreset[] = ['A3', 'A4', 'A5', 'Letter', 'Legal', 'Tabloid'];

interface LoadedFile {
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

interface LayoutResult {
  bytes: Uint8Array;
  pageCount: number;
  previews: PdfThumbnailItem[];
  flattenedFieldCount?: number;
}

interface LayoutOptions {
  perSheet: 2 | 4 | 6 | 8 | 9 | 16;
  paper: LayoutPaperPreset;
  orientation: 'auto' | 'portrait' | 'landscape';
  marginMm: number;
  gapMm: number;
  order: 'across' | 'down';
  pagesExpr: string;
  borders: boolean;
  topMm: number;
  rightMm: number;
  bottomMm: number;
  leftMm: number;
  resizePaper: PageSizePreset;
  resizeMarginMm: number;
  marginsMode: 'enlarge' | 'shrink';
  bookletMarginMm: number;
  bookletGutterMm: number;
}

function parseSelectedPages(expr: string, pageCount: number): number[] | undefined {
  const trimmed = expr.trim();
  if (!trimmed || /^all$/i.test(trimmed)) return undefined;
  const parsed = parsePageRange(trimmed, pageCount);
  if (parsed.invalidTokens.length > 0 || parsed.indices.length === 0) {
    throw new Error('Enter valid pages, e.g. all, 1-4, odd, 2-.');
  }
  return parsed.indices;
}

async function computeLayoutOutput(
  mode: LayoutMode,
  file: LoadedFile,
  opts: LayoutOptions
): Promise<LayoutResult> {
  let bytes: Uint8Array;
  let inputPages = file.pageCount;

  let flattenedFieldCount = 0;
  if (mode === 'flatten') {
    const res = await flattenPdfForms(file.bytes);
    bytes = res.bytes;
    flattenedFieldCount = res.flattenedFieldCount;
  } else if (mode === 'n-up') {
    const pageIndices = parseSelectedPages(opts.pagesExpr, file.pageCount);
    bytes = await createNUpPdf(file.bytes, {
      nUp: opts.perSheet,
      sheetPreset: opts.paper,
      orientation: opts.orientation,
      marginPt: mmToPt(opts.marginMm),
      gutterPt: mmToPt(opts.gapMm),
      order: opts.order,
      drawBorders: opts.borders,
      pageIndices,
    });
  } else if (mode === 'booklet') {
    const res = await createBookletPdf(file.bytes, {
      sheetPreset: opts.paper,
      marginPt: mmToPt(opts.bookletMarginMm),
      gutterPt: mmToPt(opts.bookletGutterMm),
    });
    bytes = res.bytes;
  } else if (mode === 'crop') {
    const pageIndices = parseSelectedPages(opts.pagesExpr, file.pageCount);
    bytes = await cropPdfPages(file.bytes, {
      top: opts.topMm,
      right: opts.rightMm,
      bottom: opts.bottomMm,
      left: opts.leftMm,
      unit: 'mm',
      pageIndices,
    });
  } else if (mode === 'resize') {
    const pageIndices = parseSelectedPages(opts.pagesExpr, file.pageCount);
    bytes = await resizePdfPages(file.bytes, {
      preset: opts.resizePaper,
      orientation: opts.orientation,
      marginPt: mmToPt(opts.resizeMarginMm),
      pageIndices,
    });
  } else {
    const pageIndices = parseSelectedPages(opts.pagesExpr, inputPages);
    bytes = await addPdfMargins(file.bytes, {
      top: opts.topMm,
      right: opts.rightMm,
      bottom: opts.bottomMm,
      left: opts.leftMm,
      unit: 'mm',
      pageIndices,
      mode: opts.marginsMode,
    });
  }

  const info = await inspectPdfMetadata(bytes);
  const previews =
    mode === 'flatten'
      ? []
      : await renderPdfThumbnails(bytes, { maxPages: 120, targetWidth: 360 });
  return { bytes, pageCount: info.pageCount, previews, flattenedFieldCount };
}

async function detectWhiteMarginsMm(bytes: Uint8Array): Promise<{
  top: number;
  right: number;
  bottom: number;
  left: number;
}> {
  const pdf = await openPdfJsDocument(bytes);
  try {
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: 1 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    const ctx = canvas.getContext('2d');
    if (!ctx) return { top: 0, right: 0, bottom: 0, left: 0 };
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport }).promise;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);

    let minX = canvas.width;
    let minY = canvas.height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < canvas.height; y++) {
      for (let x = 0; x < canvas.width; x++) {
        const i = (y * canvas.width + x) * 4;
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        if (data[i + 3] > 16 && lum < 245) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return { top: 0, right: 0, bottom: 0, left: 0 };

    const pxToMm = 25.4 / 72;
    const round = (value: number) => Math.max(0, Math.round(value * 10) / 10);
    return {
      top: round(minY * pxToMm),
      right: round((canvas.width - 1 - maxX) * pxToMm),
      bottom: round((canvas.height - 1 - maxY) * pxToMm),
      left: round(minX * pxToMm),
    };
  } finally {
    await pdf.cleanup();
  }
}

function PdfLayoutLive({ mode }: { mode: LayoutMode }) {
  const meta = LAYOUT_META[mode];

  const [file, setFile] = useState<LoadedFile | null>(null);
  const [result, setResult] = useState<LayoutResult | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [perSheet, setPerSheet] = useState<2 | 4 | 6 | 8 | 9 | 16>(2);
  const [paper, setPaper] = useState<LayoutPaperPreset>(mode === 'n-up' ? 'A4' : 'source');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginMm, setMarginMm] = useState(6);
  const [gapMm, setGapMm] = useState(4);
  const [order, setOrder] = useState<'across' | 'down'>('across');
  const [pagesExpr, setPagesExpr] = useState('all');
  const [borders, setBorders] = useState(false);

  const [cropTop, setCropTop] = useState(10);
  const [cropRight, setCropRight] = useState(10);
  const [cropBottom, setCropBottom] = useState(10);
  const [cropLeft, setCropLeft] = useState(10);

  const [resizePaper, setResizePaper] = useState<PageSizePreset>('A4');
  const [resizeMarginMm, setResizeMarginMm] = useState(0);

  const [marginTop, setMarginTop] = useState(15);
  const [marginRight, setMarginRight] = useState(15);
  const [marginBottom, setMarginBottom] = useState(15);
  const [marginLeft, setMarginLeft] = useState(15);
  const [marginsMode, setMarginsMode] = useState<'enlarge' | 'shrink'>('enlarge');

  const [bookletMargin, setBookletMargin] = useState(0);
  const [bookletGutter, setBookletGutter] = useState(0);

  const [detecting, setDetecting] = useState(false);

  const runIdRef = useRef(0);

  const options: LayoutOptions = {
    perSheet,
    paper,
    orientation,
    marginMm,
    gapMm,
    order,
    pagesExpr,
    borders,
    topMm: mode === 'crop' ? cropTop : marginTop,
    rightMm: mode === 'crop' ? cropRight : marginRight,
    bottomMm: mode === 'crop' ? cropBottom : marginBottom,
    leftMm: mode === 'crop' ? cropLeft : marginLeft,
    resizePaper,
    resizeMarginMm,
    marginsMode,
    bookletMarginMm: bookletMargin,
    bookletGutterMm: bookletGutter,
  };

  const status = !file
    ? 'Open a PDF'
    : !result
      ? mode === 'flatten'
        ? `${file.pageCount} page${file.pageCount === 1 ? '' : 's'}`
        : 'Ready'
      : mode === 'flatten'
        ? `${result.flattenedFieldCount ?? 0} form field${result.flattenedFieldCount === 1 ? '' : 's'} flattened`
        : `${result.pageCount} page${result.pageCount === 1 ? '' : 's'} · ${formatBytes(result.bytes.byteLength)}`;
  useToolStatus(status);

  const handleFiles = async (files: File[]) => {
    const chosen = files[0];
    if (!chosen) return;
    setError(null);
    setLoadingFile(true);
    setResult(null);
    if (mode !== 'flatten') {
      setFile({
        name: chosen.name,
        bytes: new Uint8Array(await chosen.arrayBuffer()),
        pageCount: 0,
      });
    }
    try {
      const bytes = await readPdfFile(chosen);
      const info = await inspectPdfMetadata(bytes);
      setFile({ name: chosen.name, bytes, pageCount: info.pageCount });
    } catch (err) {
      setError(
        mode === 'flatten'
          ? err instanceof Error
            ? err.message
            : 'Unable to read PDF.'
          : `This layout couldn’t be created. ${err instanceof Error ? err.message : 'The PDF couldn’t be processed.'} Check the page range and margins, or try another PDF.`,
      );
    } finally {
      setLoadingFile(false);
    }
  };

  const optionKey = JSON.stringify([
    file?.name,
    file?.bytes.byteLength,
    perSheet,
    paper,
    orientation,
    marginMm,
    gapMm,
    order,
    pagesExpr,
    borders,
    cropTop,
    cropRight,
    cropBottom,
    cropLeft,
    resizePaper,
    resizeMarginMm,
    marginTop,
    marginRight,
    marginBottom,
    marginLeft,
    marginsMode,
    bookletMargin,
    bookletGutter,
  ]);

  useEffect(() => {
    if (!file || mode === 'flatten') return;
    const runId = ++runIdRef.current;
    setProcessing(true);
    setError(null);
    const timer = window.setTimeout(() => {
      computeLayoutOutput(mode, file, options)
        .then((next) => {
          if (runId !== runIdRef.current) return;
          setResult(next);
        })
        .catch((err) => {
          if (runId !== runIdRef.current) return;
          setResult(null);
          const msg = err instanceof Error ? err.message : 'Failed to process PDF.';
          setError(
            /Invalid PDF structure|does not appear to be a valid PDF|No PDF header|InvalidPDFException|corrupt|Unable to open PDF/i.test(msg)
              ? 'This layout couldn’t be created. This file isn’t a readable PDF. It may be damaged. Check the page range and margins, or try another PDF.'
              : msg,
          );
        })
        .finally(() => {
          if (runId !== runIdRef.current) return;
          setProcessing(false);
        });
    }, 20);
    return () => {
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [optionKey]);

  const reset = () => {
    runIdRef.current++;
    setFile(null);
    setResult(null);
    setError(null);
    setProcessing(false);
    setLoadingFile(false);
  };

  const download = async () => {
    if (!file) return;
    if (mode === 'flatten') {
      setProcessing(true);
      setError(null);
      try {
        const res = await flattenPdfForms(file.bytes);
        const out = {
          bytes: res.bytes,
          pageCount: file.pageCount,
          previews: [],
          flattenedFieldCount: res.flattenedFieldCount,
        };
        setResult(out);
        downloadBytes(out.bytes, `${pdfStem(file.name)}-${meta.suffix}.pdf`, 'application/pdf');
        toast('PDF downloaded', 'success');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to flatten PDF.');
      } finally {
        setProcessing(false);
      }
      return;
    }
    if (!result) return;
    downloadBytes(result.bytes, `${pdfStem(file.name)}-${meta.suffix}.pdf`, 'application/pdf');
    toast('PDF downloaded', 'success');
  };

  const handleDetectMargins = async () => {
    if (!file) return;
    setDetecting(true);
    setError(null);
    try {
      const found = await detectWhiteMarginsMm(file.bytes);
      setCropTop(found.top);
      setCropRight(found.right);
      setCropBottom(found.bottom);
      setCropLeft(found.left);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to detect margins.');
    } finally {
      setDetecting(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={meta.icon}
        title={meta.title}
        hint={meta.hint}
        chooseLabel="Choose file"
        onFiles={handleFiles}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {(loadingFile || processing) && <PdfProcessingBanner message="Opening PDF…" />}
          </>
        }
      />
    );
  }

  const pagesInput = (
    <Field label="Pages" hint="all, 1-4, odd, 2-">
      {(id) => (
        <Input
          id={id}
          value={pagesExpr}
          onChange={(e) => setPagesExpr(e.target.value)}
          className="font-mono"
        />
      )}
    </Field>
  );

  if (mode === 'flatten') {
    return (
      <>
        <ToolActions>
          <Button variant="ghost" icon={X} onClick={reset}>
            Close
          </Button>
          <Button variant="primary" icon={Download} onClick={() => void download()} disabled={processing}>
            Flatten &amp; download
          </Button>
        </ToolActions>
        <div className="h-full overflow-y-auto">
          <div className="mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8 max-w-4xl">
            <section className="card flex flex-col gap-3 p-5">
              <p>
                <b>{file.name}</b> · {file.pageCount} pages · {formatBytes(file.bytes.byteLength)}
              </p>
              <p className="text-sm">
                Flattening turns form fields into regular page content: values stay visible and print
                correctly, but can no longer be edited. Comments and other annotations are left as they
                are.
              </p>
              <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
              {result && (
              <p
                className="rounded-md border border-[var(--edge)] bg-[var(--mint)] p-3 font-bold text-[#111]"
                role="status"
              >
                {(result.flattenedFieldCount ?? 0) > 0
                  ? `${result.flattenedFieldCount} field${result.flattenedFieldCount === 1 ? '' : 's'} flattened · ${formatBytes(result.bytes.byteLength)}`
                  : 'This PDF has no form fields, the downloaded copy is unchanged apart from being re-saved.'}
              </p>
              )}
            </section>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} aria-label="Close" onClick={reset}>
          <span className="max-md:hidden">Close</span>
        </Button>
        <Button variant="primary" icon={Download} onClick={download} disabled={!result || processing}>
          Download PDF
        </Button>
      </ToolActions>
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8 max-w-6xl">
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
            <section className="card flex flex-col gap-4 p-4" aria-label="Layout options">
              <p className="text-sm">
                <b>{file.name}</b>
              </p>

              {processing && !result && <PdfProcessingBanner message="Processing PDF…" />}

              {mode === 'n-up' && (
                <>
                  <Field label="Pages per sheet">
                    <SegmentedControl<2 | 4 | 6 | 8 | 9 | 16>
                      value={perSheet}
                      onChange={setPerSheet}
                      options={[
                        { value: 2, label: '2' },
                        { value: 4, label: '4' },
                        { value: 6, label: '6' },
                        { value: 8, label: '8' },
                        { value: 9, label: '9' },
                        { value: 16, label: '16' },
                      ]}
                    />
                  </Field>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Paper">
                      {(id) => (
                        <Select
                          id={id}
                          value={paper}
                          onChange={(e) => setPaper(e.target.value as LayoutPaperPreset)}
                        >
                          {PAPER_OPTIONS.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field label="Orientation">
                      <SegmentedControl<'auto' | 'portrait' | 'landscape'>
                        value={orientation}
                        onChange={setOrientation}
                        size="xs"
                        options={[
                          { value: 'auto', label: 'Auto' },
                          { value: 'portrait', label: 'Portrait' },
                          { value: 'landscape', label: 'Landscape' },
                        ]}
                      />
                    </Field>
                    <Field label="Margin (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={marginMm}
                          onChange={setMarginMm}
                          min={0}
                          max={50}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Gap (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={gapMm}
                          onChange={setGapMm}
                          min={0}
                          max={50}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Order">
                      <SegmentedControl<'across' | 'down'>
                        value={order}
                        onChange={setOrder}
                        size="xs"
                        options={[
                          { value: 'across', label: 'Across ⟶' },
                          { value: 'down', label: 'Down ↓' },
                        ]}
                      />
                    </Field>
                    {pagesInput}
                  </div>
                  <Checkbox
                    checked={borders}
                    onChange={setBorders}
                    label="Draw a thin border around each page"
                  />
                  <p className="text-xs text-secondary">
                    Pages are placed as artwork on new sheets, so links and form fields aren’t carried
                    over.
                  </p>
                </>
              )}

              {mode === 'booklet' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Paper">
                      {(id) => (
                        <Select
                          id={id}
                          value={paper}
                          onChange={(e) => setPaper(e.target.value as LayoutPaperPreset)}
                        >
                          {PAPER_OPTIONS.map((p) => (
                            <option key={p.value} value={p.value}>
                              {p.label}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field label="Margin (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={bookletMargin}
                          onChange={setBookletMargin}
                          min={0}
                          max={50}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Gutter (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={bookletGutter}
                          onChange={setBookletGutter}
                          min={0}
                          max={50}
                          step={0.5}
                        />
                      )}
                    </Field>
                  </div>
                  <div className="flex gap-2.5 rounded-[var(--r)] border-2 p-3 text-[13px] leading-relaxed border-[var(--edge)] bg-[var(--surface)] text-primary">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      Print double-sided, flipping on the <b>short edge</b>, then fold the stack in half.
                      Blank pages are added so the count is a multiple of four.
                    </div>
                  </div>
                  <p className="text-xs text-secondary">
                    Pages are placed as artwork on new sheets, so links and form fields aren’t carried
                    over.
                  </p>
                </>
              )}

              {mode === 'crop' && (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Field label="Top (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={cropTop}
                          onChange={setCropTop}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Right (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={cropRight}
                          onChange={setCropRight}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Bottom (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={cropBottom}
                          onChange={setCropBottom}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Left (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={cropLeft}
                          onChange={setCropLeft}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                  </div>
                  <div className="flex flex-wrap items-end gap-3">
                    <Button
                      variant="secondary"
                      icon={ScanLine}
                      onClick={handleDetectMargins}
                      disabled={detecting}
                    >
                      Detect white margins
                    </Button>
                    <div className="min-w-[160px] flex-1">{pagesInput}</div>
                  </div>
                  <p className="text-xs text-secondary">
                    Cropping changes the visible area (the crop box). Content outside it is hidden, not
                    deleted, use Redact PDF to remove sensitive content.
                  </p>
                </>
              )}

              {mode === 'resize' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <Field label="Paper">
                      {(id) => (
                        <Select
                          id={id}
                          value={resizePaper}
                          onChange={(e) => setResizePaper(e.target.value as PageSizePreset)}
                        >
                          {RESIZE_PAPERS.map((p) => (
                            <option key={p} value={p}>
                              {p}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                    <Field label="Orientation">
                      <SegmentedControl<'auto' | 'portrait' | 'landscape'>
                        value={orientation}
                        onChange={setOrientation}
                        size="xs"
                        options={[
                          { value: 'auto', label: 'Auto' },
                          { value: 'portrait', label: 'Portrait' },
                          { value: 'landscape', label: 'Landscape' },
                        ]}
                      />
                    </Field>
                    <Field label="Margin (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={resizeMarginMm}
                          onChange={setResizeMarginMm}
                          min={0}
                          max={50}
                          step={0.5}
                        />
                      )}
                    </Field>
                    {pagesInput}
                  </div>
                  <p className="text-xs text-secondary">
                    Each page is scaled to fit the new paper size and centered. Links and form fields move
                    with the content.
                  </p>
                </>
              )}

              {mode === 'margins' && (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Field label="Top (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={marginTop}
                          onChange={setMarginTop}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Right (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={marginRight}
                          onChange={setMarginRight}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Bottom (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={marginBottom}
                          onChange={setMarginBottom}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                    <Field label="Left (mm)">
                      {(id) => (
                        <NumberInput
                          id={id}
                          value={marginLeft}
                          onChange={setMarginLeft}
                          min={0}
                          max={500}
                          step={0.5}
                        />
                      )}
                    </Field>
                  </div>
                  <SegmentedControl<'enlarge' | 'shrink'>
                    value={marginsMode}
                    onChange={setMarginsMode}
                    label="Page size"
                    options={[
                      { value: 'enlarge', label: 'Enlarge pages' },
                      { value: 'shrink', label: 'Keep size, shrink content' },
                    ]}
                  />
                  {pagesInput}
                </>
              )}
            </section>

            <section className="card flex min-h-[320px] flex-col gap-3 p-4" aria-label="Preview">
              <div className="flex items-center justify-between">
                <span className="label">Preview</span>
                {result && <span className="font-mono text-xs">{result.pageCount} pages</span>}
              </div>
              {result ? (
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {result.previews.map((item, i) => (
                    <li key={i} className="flex flex-col items-center gap-1">
                      <img
                        alt={`Result page ${i + 1}`}
                        className="max-h-64 w-auto border border-[var(--edge)] bg-white shadow-[var(--sh-sm)]"
                        src={item.dataUrl}
                      />
                      <span className="font-mono text-2xs">{i + 1}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="m-auto text-sm text-secondary">No preview</p>
              )}
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export const pdfLayoutLiveTools: Record<string, ComponentType> = {
  'pdf-n-up': () => <PdfLayoutLive mode="n-up" />,
  'pdf-booklet': () => <PdfLayoutLive mode="booklet" />,
  'pdf-crop': () => <PdfLayoutLive mode="crop" />,
  'pdf-resize': () => <PdfLayoutLive mode="resize" />,
  'pdf-margins': () => <PdfLayoutLive mode="margins" />,
  'pdf-flatten': () => <PdfLayoutLive mode="flatten" />,
};
