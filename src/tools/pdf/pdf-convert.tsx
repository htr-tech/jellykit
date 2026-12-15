import { useState, type ComponentType } from 'react';
import {
  AlignLeft,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  FileText,
  Images,
  Presentation,
  Upload,
  X,
} from 'lucide-react';
import { Button, IconButton, Notice, ToolActions, cn, copyText, toast, useToolStatus } from '../shared/kit';
import {
  PdfDropStage,
  PdfErrorBanner,
  PdfProcessingBanner,
  PdfTipBanner,
  downloadBytes,
  downloadZip,
  formatBytes,
  pdfStem,
  readPdfFile,
} from './pdf-kit';
import {
  convertDocxToPdf,
  convertPptxToPdf,
  extractPdfImagesLive,
  extractPdfTextAndHtml,
  renderPdfPagesToImages,
} from '../../engines/pdf-convert';
import { inspectPdfWords } from '../../engines/pdf-inspect-crypto';
import { readSpreadsheet, spreadsheetToPdf } from '../../engines/spreadsheet-pdf';


type ImgExportFormat = 'png' | 'jpeg' | 'webp';

const IMAGE_FORMATS: Array<[ImgExportFormat, string]> = [
  ['png', 'PNG (lossless)'],
  ['jpeg', 'JPEG (smaller)'],
  ['webp', 'WebP'],
];
const IMAGE_DPIS = [72, 150, 200, 300];

function SegButton({
  active,
  children,
  onClick,
}: {
  active: boolean;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      onClick={onClick}
      className={cn(
        'flex-1 rounded-[3px] px-2.5 text-xs font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35 h-7',
        active ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover',
      )}
    >
      {children}
    </button>
  );
}

function PdfToImagesLive({ defaultFormat = 'png' }: { defaultFormat?: ImgExportFormat }) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; pageCount: number } | null>(null);
  const [format, setFormat] = useState<ImgExportFormat>(defaultFormat);
  const [dpi, setDpi] = useState(150);
  const [quality, setQuality] = useState(90);
  const [pagesText, setPagesText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(
    file
      ? `${file.pageCount} of ${file.pageCount} pages at ${dpi} DPI`
      : 'Open a PDF',
  );

  const totalPages = file ? (pagesText.trim() ? file.pageCount : file.pageCount) : 0;
  const rangeExpr = pagesText.trim().toLowerCase();
  const renderedCount =
    !file || !pagesText.trim()
      ? totalPages
      : rangeExpr === 'odd'
        ? Math.ceil(file.pageCount / 2)
        : rangeExpr === 'even'
          ? Math.floor(file.pageCount / 2)
          : file.pageCount;

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    try {
      const bytes = await readPdfFile(f);
      const { inspectPdfMetadata } = await import('../../engines/pdf-assembly');
      const meta = await inspectPdfMetadata(bytes);
      setFile({ name: f.name, bytes, pageCount: meta.pageCount });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    }
  };

  const convert = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await renderPdfPagesToImages(file.bytes, file.name, {
        format: format === 'jpeg' ? 'jpg' : format,
        scale: dpi / 72,
        quality: quality / 100,
        pageRange: pagesText.trim() || undefined,
      });
      if (res.pages.length === 1) {
        const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
        downloadBytes(res.pages[0].bytes, res.pages[0].fileName, mime);
      } else {
        downloadZip(
          res.pages.map((p) => ({ name: p.fileName, bytes: p.bytes })),
          `${pdfStem(file.name)}-images.zip`,
        );
      }
      toast(`Converted ${res.pages.length} page${res.pages.length === 1 ? '' : 's'}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to convert PDF pages.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={Images}
        title="Drop a PDF to convert to images"
        hint="PNG or JPEG at 72–300 DPI. Multiple pages download as a ZIP."
        align="center"
        mobileAlign="center"
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Rendering PDF pages…" />}
          </>
        }
      />
    );
  }

  return (
    <>
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          onClick={() => setFile(null)}
          className="max-sm:px-2"
        >
          <span className="max-sm:sr-only">Close</span>
        </Button>
        <Button
          variant="primary"
          icon={Download}
          onClick={convert}
          disabled={busy}
          className="max-sm:px-2.5"
        >
          {busy ? 'Converting…' : `Convert ${renderedCount} pages`}
        </Button>
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <p className="text-sm">
            <span className="font-medium">{file.name}</span>
            <span className="text-muted">
              {' '}· {file.pageCount} page{file.pageCount === 1 ? '' : 's'} · {formatBytes(file.bytes.byteLength)}
            </span>
          </p>
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Rendering PDF pages locally…" />}

          <div className="card-flat grid gap-4 p-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-primary">Format</label>
              <div
                role="radiogroup"
                aria-label="Format"
                className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]"
              >
                {IMAGE_FORMATS.map(([id, label]) => (
                  <SegButton key={id} active={format === id} onClick={() => setFormat(id)}>
                    {label}
                  </SegButton>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-primary">Resolution</label>
              <div
                role="radiogroup"
                aria-label="Resolution"
                className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]"
              >
                {IMAGE_DPIS.map((value) => (
                  <SegButton key={value} active={dpi === value} onClick={() => setDpi(value)}>
                    {value} DPI
                  </SegButton>
                ))}
              </div>
            </div>
            {format !== 'png' && (
              <div className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between">
                  <label className="cursor-default text-xs font-semibold text-primary select-none">Quality</label>
                  <span className="font-mono text-xs font-bold text-primary tabular-nums">{quality}%</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={100}
                  step={1}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="range"
                  style={
                    {
                      '--from': '0%',
                      '--to': `${(((quality - 30) / 70) * 100).toFixed(2)}%`,
                    } as React.CSSProperties
                  }
                />
              </div>
            )}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-primary">Pages</label>
              <input
                className="field h-9 w-full rounded-md px-2.5 font-mono text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50"
                spellCheck={false}
                placeholder={`All (1-${file.pageCount})`}
                value={pagesText}
                onChange={(e) => setPagesText(e.target.value)}
              />
              <p className="text-xs text-muted">Leave empty for all pages, or e.g. 1-3, 8</p>
            </div>
          </div>
          <p className="text-xs text-muted">
            A Letter/A4 page at 300 DPI is about 2550 × 3300 pixels. Rendering uses pdf.js in this browser.
          </p>
        </div>
      </div>
    </>
  );
}


function PdfExtractImagesLive() {
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<Awaited<ReturnType<typeof extractPdfImagesLive>> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(
    busy
      ? ({ text: 'Reading PDF…', tone: 'busy' } as const)
      : result
        ? `${result.images.length} image${result.images.length === 1 ? '' : 's'} extracted${result.skipped ? ` · ${result.skipped} skipped` : ''}`
        : 'Open a PDF',
  );

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setFile(f);
    setResult(null);
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      setResult(await extractPdfImagesLive(bytes));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract images.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={Images}
        title="Drop a PDF"
        hint="Saves the photos and graphics embedded in the document at their original resolution."
        onFiles={load}
        below={<PdfErrorBanner error={error} onDismiss={() => setError(null)} />}
      />
    );
  }

  return (
    <>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => { setFile(null); setResult(null); setError(null); }}>
          Close
        </Button>
        <Button
          variant="primary"
          icon={Download}
          disabled={!result?.images.length}
          onClick={() => {
            if (result) {
              downloadZip(
                result.images.map((i) => ({ name: i.name, bytes: i.bytes })),
                `${pdfStem(file.name)}-images.zip`,
              );
            }
          }}
        >
          Download all as ZIP
        </Button>
      </ToolActions>
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8 max-w-6xl">
          {busy && <PdfProcessingBanner message="Extracting images…" />}
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {result && result.images.length === 0 && (
        <p className="card p-6 text-center font-semibold">No extractable images in this PDF.</p>
      )}
      {result && result.skipped > 0 && (
        <Notice tone="info">
          {result.skipped} image{result.skipped === 1 ? ' uses' : 's use'} an encoding this tool can’t export yet (such as CMYK, 1-bit or JBIG2). Use PDF to Images to render pages instead.
        </Notice>
      )}
      {result && result.images.length > 0 && (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          {result.images.map((im) => (
            <li key={im.name} className="card flex flex-col overflow-hidden p-0">
              <div className="checker flex aspect-square items-center justify-center border-b border-[var(--edge)]">
                {im.mime === 'image/jp2' ? (
                  <span className="font-mono text-xs">JPEG 2000</span>
                ) : (
                  <img src={im.previewUrl} alt={im.name} className="max-h-full max-w-full object-contain" />
                )}
              </div>
              <div className="flex items-center gap-2 px-3 py-2 text-xs">
                <span className="min-w-0 flex-1">
                  <b className="block truncate">{im.name}</b>
                  <span className="text-secondary">
                    {im.width}×{im.height} · {formatBytes(im.bytes.byteLength)}
                  </span>
                </span>
                <IconButton
                  icon={Download}
                  label={`Download ${im.name}`}
                  size="xs"
                  onClick={() => downloadBytes(im.bytes, im.name, im.mime)}
                />
              </div>
            </li>
          ))}
          </ul>
        )}
        </div>
      </div>
    </>
  );
}


interface WordStats {
  words: number;
  charsNoSpaces: number;
  pages: number;
  readTime: string;
  speakTime: string;
  wordsPerPage: number;
  lines: number;
  emptyPages: number;
  perPage: Array<{ page: number; words: number; chars: number }>;
}

function minutesLabel(words: number, perMinute: number): string {
  const mins = Math.max(1, Math.ceil(words / perMinute));
  return `${mins} min`;
}

function WordStatsCards({ stats }: { stats: WordStats }) {
  const cards: Array<[string, string, boolean]> = [
    ['Words', stats.words.toLocaleString(), true],
    ['Characters (no spaces)', stats.charsNoSpaces.toLocaleString(), true],
    ['Reading time', stats.readTime, true],
    ['Speaking time', stats.speakTime, false],
    ['Pages', String(stats.pages), false],
    ['Words per page', String(stats.wordsPerPage), false],
    ['Lines', String(stats.lines), false],
    ['Pages without text', String(stats.emptyPages), false],
  ];
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
      {cards.map(([label, value, accent]) => (
        <div key={label} className={cn('card p-3', accent && 'card-accent')}>
          <span className="label">{label}</span>
          <p className="mt-1 text-[22px] font-black">{value}</p>
        </div>
      ))}
    </div>
  );
}

function PdfWordTable({ stats }: { stats: WordStats }) {
  return (
    <div className="card overflow-hidden p-0">
      <div className="overflow-auto" style={{ maxHeight: 520 }}>
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <caption className="sr-only">Per page</caption>
          <thead className="sticky top-0 z-10">
            <tr>
              {['Page', 'Words', 'Characters'].map((h) => (
                <th
                  key={h}
                  scope="col"
                  className="border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-[11px] font-bold uppercase tracking-wider text-right"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {stats.perPage.map((row) => (
              <tr key={row.page} className="[&:not(:last-child)>td]:border-b [&>td]:border-[var(--line-soft)]">
                <td className="px-3 py-1.5 text-right align-top font-mono tabular-nums">{row.page}</td>
                <td className="px-3 py-1.5 text-right align-top font-mono tabular-nums">{row.words}</td>
                <td className="px-3 py-1.5 text-right align-top font-mono tabular-nums">{row.chars}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PdfTextExtractLive({ mode }: { mode: 'text' | 'html' | 'words' }) {
  const [file, setFile] = useState<{ name: string } | null>(null);
  const [output, setOutput] = useState('');
  const [pageBreakText, setPageBreakText] = useState('');
  const [markBreaks, setMarkBreaks] = useState(true);
  const [htmlDoc, setHtmlDoc] = useState('');
  const [wordStats, setWordStats] = useState<WordStats | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const displayedText = mode === 'text' ? (markBreaks ? pageBreakText : output) : output;
  const wordCount = displayedText.trim() ? displayedText.trim().split(/\s+/).length : 0;

  useToolStatus(
    file
      ? mode === 'text'
        ? `${wordStats?.pages ?? 0} pages · ${wordCount} words`
        : `${wordStats?.words ?? 0} words · ${wordStats?.pages ?? 0} pages`
      : 'Open a PDF',
  );

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const [rep, extracted] = await Promise.all([
        inspectPdfWords(bytes),
        extractPdfTextAndHtml(bytes),
      ]);
      setWordStats({
        words: rep.totalWords,
        charsNoSpaces: rep.totalCharactersNoSpaces,
        pages: rep.pageCount,
        readTime: minutesLabel(rep.totalWords, 200),
        speakTime: minutesLabel(rep.totalWords, 130),
        wordsPerPage: Math.round(rep.totalWords / Math.max(1, rep.pageCount)),
        lines: rep.totalLines,
        emptyPages: rep.pages.filter((p) => p.words === 0).length,
        perPage: rep.pages.map((p) => ({ page: p.pageNumber, words: p.words, chars: p.charactersNoSpaces })),
      });
      setPageBreakText(extracted.plainText);
      setOutput(
        mode === 'html'
          ? extracted.fullHtmlDocument
          : extracted.pages.map((p) => p.text).join('\n\n').trim(),
      );
      setHtmlDoc(extracted.fullHtmlDocument);
      setFile({ name: f.name });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract text.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    const hint =
      mode === 'html'
        ? 'Converts the text layer to clean HTML. Scanned PDFs have no text.'
        : mode === 'words'
          ? 'Counts words, characters and reading time from the text layer.'
          : 'Extracts the text layer from every page as plain text.';
    return (
      <PdfDropStage
        icon={mode === 'html' ? Code2 : AlignLeft}
        title="Drop a PDF"
        hint={hint}
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Extracting text layer…" />}
          </>
        }
      />
    );
  }

  const copyLabel = mode === 'html' ? 'Copy HTML' : 'Copy';
  const downloadLabel = mode === 'html' ? 'Download .html' : 'Download .txt';

  return (
    <>
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          onClick={() => {
            setFile(null);
            setOutput('');
            setPageBreakText('');
            setHtmlDoc('');
            setWordStats(null);
          }}
          className="max-sm:px-2"
        >
          <span className="max-sm:sr-only">Close</span>
        </Button>
        {mode !== 'words' && (
          <>
            <Button
              variant="secondary"
              icon={Copy}
              onClick={() => {
                const text = mode === 'html' ? htmlDoc : displayedText;
                void copyText(text).then(() => toast('Copied', 'success'));
              }}
              className="max-sm:px-2"
            >
              <span className="max-sm:sr-only">{copyLabel}</span>
            </Button>
            <Button
              variant="primary"
              icon={Download}
              className="max-sm:px-2.5"
              onClick={() =>
                downloadBytes(
                  new TextEncoder().encode(mode === 'html' ? htmlDoc : displayedText),
                  `${pdfStem(file.name)}.${mode === 'html' ? 'html' : 'txt'}`,
                  mode === 'html' ? 'text/html' : 'text/plain',
                )
              }
            >
              <span className="max-sm:sr-only">{downloadLabel}</span>
            </Button>
          </>
        )}
      </ToolActions>

      {mode === 'words' && wordStats ? (
        <div className="h-full overflow-y-auto">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            <WordStatsCards stats={wordStats} />
            <PdfWordTable stats={wordStats} />
          </div>
        </div>
      ) : mode === 'html' && wordStats ? (
        <div className="h-full overflow-y-auto">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            <WordStatsCards stats={wordStats} />
            <section className="card flex flex-col gap-2 p-3">
              <span className="label">HTML preview (sanitized, no scripts)</span>
              <iframe
                title="HTML preview"
                sandbox=""
                srcDoc={htmlDoc}
                className="h-[520px] w-full border border-[var(--edge)] bg-white"
              />
            </section>
          </div>
        </div>
      ) : (
        <div className="h-full overflow-y-auto">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            <div className="flex items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-primary select-none">
                <input
                  type="checkbox"
                  checked={markBreaks}
                  onChange={(e) => setMarkBreaks(e.target.checked)}
                  className="size-4 cursor-pointer accent-[var(--ink)]"
                />
                Mark page breaks
              </label>
            </div>
            <textarea
              aria-label="Extracted text"
              readOnly
              value={displayedText}
              className="card h-[65vh] w-full resize-none p-4 font-mono text-[13px] leading-relaxed"
            />
          </div>
        </div>
      )}
    </>
  );
}


function OfficeToPdfLive({ kind }: { kind: 'docx' | 'pptx' | 'xlsx' }) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; rawFiles: File[] } | null>(null);
  const [paper, setPaper] = useState<'a4' | 'letter'>('a4');
  const [landscape, setLandscape] = useState(kind === 'xlsx');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(file ? `${file.name} · ${formatBytes(file.bytes.byteLength)}` : 'Ready');

  const meta =
    kind === 'docx'
      ? {
          icon: FileText,
          title: 'Drop a Word document (.docx)',
          hint: 'Rendered on this device and saved as a PDF with selectable text. Nothing is uploaded.',
          accept: '.docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          tip: 'Layout follows the document closely (text, tables, images, headers). Old .doc files need to be saved as .docx first.',
        }
      : kind === 'pptx'
        ? {
            icon: Presentation,
            title: 'Drop a PowerPoint presentation (.pptx)',
            hint: 'Rendered on this device and saved as a PDF with selectable text. Nothing is uploaded.',
            accept: '.pptx,.ppt,application/vnd.openxmlformats-officedocument.presentationml.presentation',
            tip: 'Slides keep their text, shapes, images and charts; animations become still slides. Old .ppt files need to be saved as .pptx first.',
          }
        : {
            icon: FileSpreadsheet,
            title: 'Drop Excel (.xlsx) or CSV files',
            hint: 'Cell formats, merged cells, colours, borders and images are kept. Choose sheets, paper and fit, then save as a PDF. Nothing is uploaded.',
            accept: '.xlsx,.xlsm,.xls,.csv,.tsv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv',
            tip: 'Keeps number formats, merged cells, colours, borders and images. Choose sheets, paper, orientation and fit to width. Charts aren’t drawn yet; old .xls files need saving as .xlsx first.',
          };

  const extOk = (name: string) => {
    if (kind === 'docx') return /\.docx$/i.test(name);
    if (kind === 'pptx') return /\.pptx$/i.test(name);
    return /\.(xlsx|xlsm|csv|tsv)$/i.test(name);
  };

  const load = async (files: File[]) => {
    const valid = files.filter((f) => extOk(f.name));
    const f = valid[0];
    if (!f) return;
    setError(null);
    try {
      const bytes = await readPdfFile(f);
      const useAll = kind === 'xlsx' && valid.length > 1;
      setFile({ name: useAll ? `${valid.length} files` : f.name, bytes, rawFiles: useAll ? valid : [f] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read file.');
    }
  };

  const convert = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      if (kind === 'docx') {
        const res = await convertDocxToPdf(file.bytes, { pageSize: paper });
        downloadBytes(res.pdfBytes, `${pdfStem(file.name)}.pdf`, 'application/pdf');
      } else if (kind === 'pptx') {
        const res = await convertPptxToPdf(file.bytes);
        downloadBytes(res.pdfBytes, `${pdfStem(file.name)}.pdf`, 'application/pdf');
      } else {
        const sheets = (await Promise.all(file.rawFiles.map((f) => readSpreadsheet(f)))).flat();
        const bytes = await spreadsheetToPdf(sheets, landscape, paper);
        downloadBytes(bytes, `${pdfStem(file.name)}.pdf`, 'application/pdf');
      }
      toast('PDF downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <>
        <PdfTipBanner text={meta.tip} />
        <PdfDropStage
          icon={meta.icon}
          title={meta.title}
          hint={meta.hint}
          accept={meta.accept}
          multiple={kind === 'xlsx'}
          align="center"
          mobileAlign="center"
          onFiles={load}
          below={<PdfErrorBanner error={error} onDismiss={() => setError(null)} />}
        />
      </>
    );
  }

  return (
    <>
      <PdfTipBanner text={meta.tip} />
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={() => setFile(null)} className="max-sm:px-2">
          <span className="max-sm:sr-only">Close</span>
        </Button>
        <Button variant="primary" icon={Upload} onClick={convert} disabled={busy} className="max-sm:px-2.5">
          {busy ? 'Converting…' : 'Convert & Download PDF'}
        </Button>
      </ToolActions>
      <div className="mx-auto flex min-h-0 w-full max-w-[680px] flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
        <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-4 py-3">
          <div className="min-w-0">
            <div className="truncate text-[14px] font-semibold text-[var(--ink)]">{file.name}</div>
            <div className="text-[12px] text-[var(--ink-2)]">{formatBytes(file.bytes.byteLength)}</div>
          </div>
          <Button variant="ghost" size="sm" icon={X} onClick={() => setFile(null)}>
            Change file
          </Button>
        </div>
        <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
        {busy && <PdfProcessingBanner message="Converting document to PDF locally…" />}
        <div className="space-y-4 rounded-lg border border-[var(--edge)] bg-[var(--surface)] p-5">
          {kind !== 'pptx' && (
            <div className="flex flex-wrap items-center gap-4">
              <div className="grid grid-cols-2 rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]">
                {(['a4', 'letter'] as const).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setPaper(sz)}
                    className={cn(
                      'h-8 rounded-[3px] px-4 text-[12px] font-semibold uppercase',
                      paper === sz ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-[var(--ink-2)]',
                    )}
                  >
                    {sz}
                  </button>
                ))}
              </div>
              {kind === 'xlsx' && (
                <label className="flex cursor-pointer items-center gap-2 text-[13px] font-medium text-[var(--ink)]">
                  <input
                    type="checkbox"
                    checked={landscape}
                    onChange={(e) => setLandscape(e.target.checked)}
                    className="h-4 w-4 accent-[var(--ink)]"
                  />
                  <span>Landscape</span>
                </label>
              )}
            </div>
          )}
          <div className="flex justify-end">
            <Button variant="primary" size="md" icon={Upload} onClick={convert} disabled={busy}>
              {busy ? 'Converting…' : 'Convert & Download PDF'}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}

export const pdfConvertLiveTools: Record<string, ComponentType> = {
  'pdf-to-images': () => <PdfToImagesLive defaultFormat="png" />,
  'pdf-to-png': () => <PdfToImagesLive defaultFormat="png" />,
  'pdf-to-jpg': () => <PdfToImagesLive defaultFormat="jpeg" />,
  'pdf-to-webp': () => <PdfToImagesLive defaultFormat="webp" />,
  'pdf-images': PdfExtractImagesLive,
  'pdf-to-text': () => <PdfTextExtractLive mode="text" />,
  'pdf-to-html': () => <PdfTextExtractLive mode="html" />,
  'pdf-word-counter': () => <PdfTextExtractLive mode="words" />,
  'docx-to-pdf': () => <OfficeToPdfLive kind="docx" />,
  'pptx-to-pdf': () => <OfficeToPdfLive kind="pptx" />,
  'xlsx-to-pdf': () => <OfficeToPdfLive kind="xlsx" />,
};
