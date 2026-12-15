import { useEffect, useRef, useState, type ComponentType } from 'react';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Download,
  Files,
  GripVertical,
  ImagePlus,
  Plus,
  Scissors,
  Trash2,
  X,
} from 'lucide-react';
import { Button, FileDropZone, ToolActions, cn, toast, useToolStatus } from '../shared/kit';
import {
  PdfDropStage,
  PdfErrorBanner,
  PdfProcessingBanner,
  PdfTipBanner,
  downloadBytes,
  downloadZip,
  formatBytes,
  pdfErrorInfo,
  pdfStem,
  readPdfFile,
} from './pdf-kit';
import {
  extractPdfPages,
  inspectPdfMetadata,
  interleavePdfs,
  mergePdfs,
  parsePageRange,
  renderPdfThumbnails,
} from '../../engines/pdf-assembly';
import { convertImagesToPdf } from '../../engines/pdf-convert';
import { formatRanges, parseRanges } from '../../engines/pdf-editor-live';


interface MergeItem {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number | null;
  error?: string | null;
  range: string;
}

function PdfMergeLive() {
  const [items, setItems] = useState<MergeItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addRef = useRef<HTMLInputElement>(null);

  const validItems = items.filter((it) => it.pageCount != null && !it.error);
  const totalPages = validItems.reduce((sum, it) => sum + (it.pageCount ?? 0), 0);
  useToolStatus(
    items.length === 0
      ? 'Add PDFs to merge'
      : `${validItems.length} PDFs · ${totalPages} page${totalPages === 1 ? '' : 's'}`,
  );

  const addFiles = async (files: File[]) => {
    const next: MergeItem[] = files.map((f) => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: f.name,
      bytes: new Uint8Array(0),
      pageCount: null,
      range: '',
    }));
    setItems((prev) => [...prev, ...next]);
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const id = next[i].id;
      try {
        const bytes = await readPdfFile(f);
        const meta = await inspectPdfMetadata(bytes);
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, bytes, pageCount: meta.pageCount, error: null } : it)));
      } catch (err) {
        const msg = pdfErrorInfo(err instanceof Error ? err.message : '')?.title ?? 'Unable to read one of the PDF files.';
        setItems((prev) => prev.map((it) => (it.id === id ? { ...it, error: msg } : it)));
      }
    }
  };

  const move = (idx: number, delta: number) => {
    setItems((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = prev.slice();
      const [row] = copy.splice(idx, 1);
      copy.splice(target, 0, row);
      return copy;
    });
  };

  const doMerge = async () => {
    if (validItems.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const merged = await mergePdfs(
        validItems.map((it) => ({ name: it.name, bytes: it.bytes, range: it.range.trim() || undefined })),
      );
      downloadBytes(merged, 'merged.pdf', 'application/pdf');
      toast(`Merged ${validItems.length} PDF${validItems.length === 1 ? '' : 's'}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to merge PDFs.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <input
        ref={addRef}
        type="file"
        accept=".pdf,application/pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) void addFiles(list);
          e.target.value = '';
        }}
      />
      <ToolActions>
        <Button variant="ghost" icon={Plus} onClick={() => addRef.current?.click()} disabled={busy}>
          Add PDFs
        </Button>
        <Button variant="primary" icon={Download} onClick={doMerge} disabled={validItems.length === 0 || busy}>
          {busy ? 'Merging…' : `Merge${items.length > 1 ? ` ${validItems.length} files` : ''}`}
        </Button>
      </ToolActions>

      <div className="h-full">
        <div className="h-full overflow-y-auto">
          <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
            {items.length === 0 ? (
              <>
                <FileDropZone
                  icon={Files}
                  title="Drop PDFs to merge"
                  hint="Drag to set the order. Optionally choose page ranges per file."
                  multiple
                  onFiles={(list) => void addFiles(list)}
                />
                <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
                {busy && <PdfProcessingBanner message="Reading PDF files…" />}
              </>
            ) : (
              <>
                <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
                {busy && <PdfProcessingBanner message="Processing PDFs locally…" />}
                <ul
                  className="divide-y divide-subtle overflow-hidden rounded-[var(--r-lg)] border border-[var(--edge)]"
                  aria-label="Files to merge"
                >
                  {items.map((it, idx) => (
                    <li key={it.id} draggable className="flex items-center gap-2 bg-panel/40 px-2 py-2">
                      <GripVertical className="size-4 shrink-0 text-muted" strokeWidth={2} aria-hidden="true" />
                      <span className="w-5 shrink-0 text-right text-2xs text-muted tabular-nums">{idx + 1}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm text-primary">{it.name}</p>
                            <p className="text-2xs text-muted">
                              {it.error ? (
                                <span className="text-danger">{it.error}</span>
                              ) : it.pageCount == null ? (
                                'Reading…'
                              ) : (
                                `${it.pageCount} page${it.pageCount === 1 ? '' : 's'} · ${formatBytes(it.bytes.byteLength)}`
                              )}
                            </p>
                          </div>
                          {it.pageCount != null && !it.error && (
                          <input
                            type="text"
                            value={it.range}
                            onChange={(e) =>
                              setItems((prev) =>
                                prev.map((row) => (row.id === it.id ? { ...row, range: e.target.value } : row)),
                              )
                            }
                            placeholder={`All (1-${it.pageCount})`}
                            aria-label={`Page range for ${it.name}`}
                            spellCheck={false}
                            className="field h-9 w-32 rounded-md px-2.5 font-mono text-xs text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50"
                          />
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => move(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Move up"
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] hover:bg-hover active:bg-active disabled:pointer-events-none disabled:opacity-35"
                      >
                        <ArrowUp className="size-4" strokeWidth={2.25} />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(idx, 1)}
                        disabled={idx === items.length - 1}
                        aria-label="Move down"
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] hover:bg-hover active:bg-active disabled:pointer-events-none disabled:opacity-35"
                      >
                        <ArrowDown className="size-4" strokeWidth={2.25} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setItems((prev) => prev.filter((row) => row.id !== it.id))}
                        aria-label="Remove"
                        className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] hover:bg-hover active:bg-active disabled:pointer-events-none disabled:opacity-35"
                      >
                        <Trash2 className="size-4" strokeWidth={2.25} />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-muted">
                  Output: {totalPages} page{totalPages === 1 ? '' : 's'}. Files are combined on this device; nothing is uploaded.
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </>
  );
}


interface ImgItem {
  id: string;
  name: string;
  file: File;
  url: string;
}

function ImagesToPdfLive() {
  const [items, setItems] = useState<ImgItem[]>([]);
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('fit');
  const [margin, setMargin] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const addRef = useRef<HTMLInputElement>(null);

  useToolStatus(`${items.length} image${items.length === 1 ? '' : 's'}`);

  const addFiles = (files: File[]) => {
    setError(null);
    const next = files
      .filter((f) => f.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name))
      .map((f) => ({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: f.name,
        file: f,
        url: URL.createObjectURL(f),
      }));
    if (!next.length) return;
    setItems((prev) => [...prev, ...next]);
  };

  const remove = (id: string) => {
    setItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((x) => x.id !== id);
    });
  };

  const buildPdf = async () => {
    if (!items.length) return;
    setBusy(true);
    setError(null);
    try {
      const payload = await Promise.all(
        items.map(async (it) => ({
          name: it.name,
          bytes: await readPdfFile(it.file),
          mime: it.file.type || 'image/png',
        })),
      );
      const res = await convertImagesToPdf(payload, {
        pageSize,
        orientation: 'auto',
        marginPt: margin,
      });
      downloadBytes(res.pdfBytes, 'images.pdf', 'application/pdf');
      toast('PDF created', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to convert images to PDF.');
    } finally {
      setBusy(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <input
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            if (list.length) addFiles(list);
            e.target.value = '';
          }}
        />
        <FileDropZone
          icon={ImagePlus}
          title="Drop images to combine into a PDF"
          hint="One image per page, in the order you choose"
          accept="image/*"
          multiple
          onFiles={addFiles}
          className="w-full max-w-xl"
        />
        <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
      </div>
    );
  }

  return (
    <>
      <input
        ref={addRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const list = Array.from(e.target.files ?? []);
          if (list.length) addFiles(list);
          e.target.value = '';
        }}
      />
      <ToolActions>
        <Button variant="ghost" icon={ImagePlus} onClick={() => addRef.current?.click()}>
          Add images
        </Button>
        <Button variant="primary" icon={Download} onClick={buildPdf} disabled={busy}>
          {busy ? 'Creating…' : 'Create PDF'}
        </Button>
      </ToolActions>
      <div className="mx-auto flex min-h-0 w-full max-w-[920px] flex-1 flex-col gap-4 overflow-y-auto p-4 md:p-6">
        <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
        {busy && <PdfProcessingBanner message="Building PDF from images…" />}
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[var(--edge)] bg-[var(--surface)] px-4 py-3">
          <div className="flex items-center gap-2 text-[13px]">
            <span className="font-semibold text-[var(--ink)]">Page size</span>
            <select
              value={pageSize}
              onChange={(e) => setPageSize(e.target.value as 'fit' | 'a4' | 'letter')}
              className="field h-8 px-2.5 text-[13px]"
            >
              <option value="fit">Fit to image</option>
              <option value="a4">A4</option>
              <option value="letter">Letter</option>
            </select>
          </div>
          <div className="flex items-center gap-2 text-[13px]">
            <span className="font-semibold text-[var(--ink)]">Margin</span>
            <select
              value={margin}
              onChange={(e) => setMargin(Number(e.target.value))}
              className="field h-8 px-2.5 text-[13px]"
            >
              <option value={0}>None</option>
              <option value={18}>Small (18 pt)</option>
              <option value={36}>Medium (36 pt)</option>
              <option value={54}>Large (54 pt)</option>
            </select>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="secondary" icon={ImagePlus} onClick={() => addRef.current?.click()}>
              Add more
            </Button>
            <Button variant="primary" icon={Download} onClick={buildPdf} disabled={busy}>
              Download PDF
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {items.map((it, idx) => (
            <div key={it.id} className="group relative overflow-hidden rounded-lg border border-[var(--edge)] bg-[var(--surface)]">
              <img src={it.url} alt={it.name} className="h-36 w-full bg-[var(--field)] object-contain p-2" />
              <div className="flex items-center justify-between gap-2 border-t border-[var(--edge)] px-2.5 py-1.5">
                <span className="truncate text-[11px] font-medium text-[var(--ink)]">
                  {idx + 1}. {it.name}
                </span>
                <button
                  type="button"
                  onClick={() => remove(it.id)}
                  aria-label={`Remove ${it.name}`}
                  className="text-[var(--ink-3)] hover:text-[var(--danger)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}


type SplitShellMode = 'split' | 'extract' | 'odd-even' | 'delete-blank';
type SplitMode = 'pick' | 'remove' | 'ranges' | 'each' | 'every-n';

const SPLIT_MODES: Array<[SplitMode, string]> = [
  ['pick', 'Pick'],
  ['remove', 'Remove'],
  ['ranges', 'Ranges'],
  ['each', 'Each'],
  ['every-n', 'Every N'],
];

function SplitRadio({ active }: { active: boolean }) {
  return cn(
    'flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35 h-7 text-xs',
    active ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover',
  );
}

function PdfSplitLive({ mode }: { mode: SplitShellMode }) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; pageCount: number } | null>(null);
  const [thumbs, setThumbs] = useState<Array<{ pageNumber: number; dataUrl: string }>>([]);
  const [picked, setPicked] = useState<number[]>([]);
  const [splitMode, setSplitMode] = useState<SplitMode>(mode === 'delete-blank' ? 'remove' : 'pick');
  const [rangeText, setRangeText] = useState(mode === 'odd-even' ? '' : '');
  const [everyN, setEveryN] = useState(2);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSplitMode(mode === 'delete-blank' ? 'remove' : 'pick');
  }, [mode]);

  const parsed = file && rangeText.trim() ? parsePageRange(rangeText, file.pageCount).indices : [];
  const selected = rangeText.trim() ? parsed : picked.map((n) => n - 1);
  const selectedCount = selected.length;

  const groups: number[][] = !file
    ? []
    : splitMode === 'each'
      ? Array.from({ length: file.pageCount }, (_, i) => [i])
      : splitMode === 'every-n'
        ? Array.from({ length: Math.ceil(file.pageCount / Math.max(1, everyN)) }, (_, i) =>
            Array.from(
              { length: Math.min(Math.max(1, everyN), file.pageCount - i * Math.max(1, everyN)) },
              (_, j) => i * Math.max(1, everyN) + j,
            ),
          )
        : splitMode === 'ranges'
          ? (() => {
              try {
                return parseRanges(rangeText, file.pageCount);
              } catch {
                return [];
              }
            })()
          : splitMode === 'remove'
            ? selected.length > 0
              ? [Array.from({ length: file.pageCount }, (_, i) => i).filter((i) => !selected.includes(i))]
              : []
            : [selected.slice().sort((a, b) => a - b)];

  const outputCount = groups.filter((g) => g.length > 0).length;

  useToolStatus(
    file
      ? `${file.pageCount} page${file.pageCount === 1 ? '' : 's'} · ${outputCount} output file${outputCount === 1 ? '' : 's'}`
      : 'Open a PDF to split',
  );

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const meta = await inspectPdfMetadata(bytes);
      setFile({ name: f.name, bytes, pageCount: meta.pageCount });
      setPicked([]);
      setRangeText('');
      try {
        const rendered = await renderPdfThumbnails(bytes, { maxPages: 40, targetWidth: 140 });
        setThumbs(rendered.map((r) => ({ pageNumber: r.pageNumber, dataUrl: r.dataUrl })));
      } catch {
        setThumbs([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const hint =
    splitMode === 'remove'
      ? 'Click the pages to delete (Shift-click for a range). The rest are saved as one PDF.'
      : splitMode === 'pick'
        ? 'Click pages to pick them (Shift-click for a range). They are extracted into one PDF.'
        : splitMode === 'ranges'
          ? 'Type page ranges such as 1-3, 5-7. Each range becomes its own PDF.'
          : splitMode === 'each'
            ? 'Every page becomes its own PDF, downloaded as a ZIP.'
            : 'Enter the number of pages per file. Each chunk becomes its own PDF.';

  const run = async () => {
    if (!file) return;
    const validGroups = groups.filter((g) => g.length > 0);
    if (!validGroups.length) return;
    setBusy(true);
    setError(null);
    try {
      const stem = pdfStem(file.name);
      const outputs = await Promise.all(validGroups.map((g) => extractPdfPages(file.bytes, g)));
      const rangeLabel = (g: number[]) => formatRanges(g).replace(/[, ]+/g, '_');
      if (outputs.length === 1) {
        downloadBytes(
          outputs[0],
          splitMode === 'remove' ? `${stem}-edited.pdf` : `${stem}-pages-${rangeLabel(validGroups[0])}.pdf`,
          'application/pdf',
        );
      } else {
        const pad = String(outputs.length).length;
        downloadZip(
          outputs.map((bytes, i) => ({
            name: `${stem}-${String(i + 1).padStart(pad, '0')}-p${rangeLabel(validGroups[i])}.pdf`,
            bytes,
          })),
          `${stem}-split.zip`,
        );
      }
      toast(`Created ${outputs.length} PDF${outputs.length === 1 ? '' : 's'}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process PDF.');
    } finally {
      setBusy(false);
    }
  };

  const togglePage = (num: number, shift: boolean) => {
    setRangeText('');
    setPicked((prev) => {
      if (shift && prev.length) {
        const anchor = prev[prev.length - 1];
        const start = Math.min(anchor, num);
        const end = Math.max(anchor, num);
        const next = new Set(prev);
        for (let p = start; p <= end; p++) next.add(p);
        return [...next].sort((a, b) => a - b);
      }
      return prev.includes(num) ? prev.filter((x) => x !== num) : [...prev, num].sort((a, b) => a - b);
    });
  };

  if (!file) {
    return (
      <>
        {mode === 'odd-even' && <PdfTipBanner text="Type “odd” or “even” as the page range." />}
        <PdfDropStage
          icon={Scissors}
          title="Drop a PDF to split"
          hint="Extract pages, split by ranges, every page, or every N pages"
          align="center"
          mobileAlign="center"
          maxWidth="max-w-xl"
          onFiles={load}
          below={
            <>
              <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
              {busy && <PdfProcessingBanner message="Opening PDF…" />}
            </>
          }
        />
      </>
    );
  }

  const primaryLabel =
    splitMode === 'pick'
      ? 'Extract'
      : splitMode === 'remove'
        ? `Remove ${selectedCount} page${selectedCount === 1 ? '' : 's'}`
        : 'Split';

  return (
    <>
      {mode === 'odd-even' && <PdfTipBanner text="Type “odd” or “even” as the page range." />}
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          onClick={() => {
            setFile(null);
            setThumbs([]);
            setPicked([]);
            setRangeText('');
          }}
          className="max-sm:px-2"
        >
          <span className="max-sm:sr-only">Close</span>
        </Button>
        <Button
          variant="primary"
          icon={Download}
          onClick={run}
          disabled={busy || outputCount === 0}
          className="max-sm:px-2.5"
        >
          {primaryLabel}
        </Button>
      </ToolActions>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-auto">
          <div className="flex flex-col gap-3 p-4">
            <p className="text-sm">
              <span className="font-medium">{file.name}</span>
              <span className="text-muted">
                {' '}· {file.pageCount} page{file.pageCount === 1 ? '' : 's'} · {formatBytes(file.bytes.byteLength)}
              </span>
            </p>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Processing PDF locally…" />}
            <div className="grid gap-2" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))' }}>
              {(thumbs.length
                ? thumbs
                : Array.from({ length: file.pageCount }, (_, i) => ({ pageNumber: i + 1, dataUrl: '' }))
              ).map((p) => {
                const isSel = selected.includes(p.pageNumber - 1);
                return (
                  <button
                    key={p.pageNumber}
                    type="button"
                    aria-pressed={isSel}
                    aria-label={`Page ${p.pageNumber}`}
                    onClick={(e) => togglePage(p.pageNumber, e.shiftKey)}
                    className="flex flex-col items-center gap-1 rounded-md p-1.5 hover:bg-hover"
                  >
                    <span
                      className={cn(
                        'block aspect-[3/4] w-full overflow-hidden rounded-sm bg-white ring-1',
                        isSel ? 'ring-2 ring-[var(--accent)]' : 'ring-black/20',
                      )}
                    >
                      {p.dataUrl ? (
                        <img alt="" className="size-full object-contain" src={p.dataUrl} />
                      ) : (
                        <span className="flex size-full items-center justify-center text-[13px] font-semibold text-zinc-400">
                          {p.pageNumber}
                        </span>
                      )}
                    </span>
                    <span className="text-2xs text-secondary">{p.pageNumber}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <aside
          aria-label="Split"
          className="shrink-0 overflow-y-auto border-l border-[var(--edge)] bg-[var(--surface)]"
          style={{ width: 288 }}
        >
          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="label">Split mode</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              <div
                role="radiogroup"
                aria-label="Split mode"
                className="inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]"
              >
                {SPLIT_MODES.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={splitMode === id}
                    onClick={() => setSplitMode(id)}
                    className={SplitRadio({ active: splitMode === id })}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {(splitMode === 'pick' || splitMode === 'remove') && (
                <>
                  <p className="text-xs text-muted">{hint}</p>
                  <div className="flex flex-col gap-1">
                    <label htmlFor="split-pages" className="text-xs font-semibold text-primary">
                      Or type pages
                    </label>
                <input
                  id="split-pages"
                  className="field h-9 w-full rounded-md px-2.5 font-mono text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50"
                  spellCheck={false}
                  placeholder="e.g. 1-3, 7"
                  value={rangeText}
                  onChange={(e) => {
                    setRangeText(e.target.value);
                    setPicked([]);
                  }}
                />
              </div>
              <div className="flex gap-2 text-xs">
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() => {
                    setRangeText(`1-${file.pageCount}`);
                    setPicked(Array.from({ length: file.pageCount }, (_, i) => i + 1));
                  }}
                >
                  All
                </button>
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() => {
                    setRangeText('');
                    setPicked([]);
                  }}
                >
                  None
                </button>
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() => {
                    const odd = Array.from({ length: file.pageCount }, (_, i) => i + 1).filter((n) => n % 2 === 1);
                    setRangeText(odd.join(', '));
                    setPicked(odd);
                  }}
                >
                  Odd
                </button>
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() => {
                    const even = Array.from({ length: file.pageCount }, (_, i) => i + 1).filter((n) => n % 2 === 0);
                    setRangeText(even.join(', '));
                    setPicked(even);
                  }}
                >
                  Even
                </button>
                </div>
                </>
              )}
              {splitMode === 'ranges' && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="split-ranges" className="text-xs font-semibold text-primary">
                    Ranges (one file each)
                  </label>
                  <input
                    id="split-ranges"
                    className="field h-9 w-full rounded-md px-2.5 font-mono text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50"
                    spellCheck={false}
                    placeholder="e.g. 1-3, 4-6, 7-"
                    value={rangeText}
                    onChange={(e) => {
                      setRangeText(e.target.value);
                      setPicked([]);
                    }}
                  />
                </div>
              )}
              {error && <p className="text-xs text-danger">{error}</p>}
              {splitMode === 'every-n' && (
                <div className="flex flex-col gap-1">
                  <label htmlFor="split-every-n" className="text-xs font-semibold text-primary">
                    Pages per file
                  </label>
                  <input
                    id="split-every-n"
                    type="number"
                    min={1}
                    max={Math.max(1, file.pageCount)}
                    value={everyN}
                    onChange={(e) => setEveryN(Math.max(1, Number(e.target.value) || 1))}
                    className="field h-9 w-full rounded-md px-2.5 text-[13px]"
                  />
                </div>
              )}
            </div>
          </section>
          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="label">Output</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              {outputCount === 0 ? (
                <p className="text-xs text-muted">No pages chosen yet.</p>
              ) : (
                <ul className="flex max-h-60 flex-col gap-0.5 overflow-y-auto font-mono text-xs">
                  {groups
                    .filter((g) => g.length > 0)
                    .slice(0, 200)
                    .map((g, i) => (
                      <li key={i} className="flex justify-between text-secondary">
                        <span>File {i + 1}</span>
                        <span className="text-muted">pages {formatRanges(g)}</span>
                      </li>
                    ))}
                </ul>
              )}
              {outputCount > 1 && (
                <p className="text-2xs text-muted">Multiple files download as a ZIP.</p>
              )}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}


interface InterleaveDoc {
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

function PdfInterleaveLive() {
  const [front, setFront] = useState<InterleaveDoc | null>(null);
  const [back, setBack] = useState<InterleaveDoc | null>(null);
  const [reverseBack, setReverseBack] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(
    front && back
      ? `${front.pageCount} front + ${back.pageCount} back pages`
      : 'Add the front and back PDFs',
  );

  const readOne = async (f: File): Promise<InterleaveDoc> => {
    const bytes = await readPdfFile(f);
    const meta = await inspectPdfMetadata(bytes);
    return { name: f.name, bytes, pageCount: meta.pageCount };
  };

  const loadFiles = async (files: File[]) => {
    setError(null);
    try {
      if (!front) {
        const first = files[0];
        if (!first) return;
        setFront({ name: first.name, bytes: new Uint8Array(await first.arrayBuffer()), pageCount: 0 });
        if (files[1]) {
          const [a, b] = await Promise.all([readOne(first), readOne(files[1])]);
          setFront(a);
          setBack(b);
        }
      } else if (!back) {
        const second = files[0];
        if (!second) return;
        const [a, b] = await Promise.all([
          inspectPdfMetadata(front.bytes).then((meta) => ({
            name: front.name,
            bytes: front.bytes,
            pageCount: meta.pageCount,
          })),
          readOne(second),
        ]);
        setFront(a);
        setBack(b);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF.');
    }
  };

  const run = async () => {
    if (!front || !back) return;
    setBusy(true);
    setError(null);
    try {
      const out = await interleavePdfs(front.bytes, back.bytes, { reverseB: reverseBack });
      downloadBytes(out, `${pdfStem(front.name)}-interleaved.pdf`, 'application/pdf');
      toast('Interleaved PDF downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to interleave PDFs.');
    } finally {
      setBusy(false);
    }
  };

  if (!front) {
    return (
      <PdfDropStage
        icon={ArrowLeftRight}
        title="Drop the front and back PDFs"
        hint="For one-sided scanners: scan all fronts, then all backs. Pages are merged as front 1, back 1, front 2…"
        multiple
        onFiles={(files) => void loadFiles(files)}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Reading PDF files…" />}
          </>
        }
      />
    );
  }

  if (!back) {
    return (
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <FileDropZone
            icon={ArrowLeftRight}
            title="Now drop the back pages PDF"
            hint={`Fronts: ${front.name}. The second PDF is usually scanned last-page-first, so it’s reversed by default.`}
            multiple
            onFiles={(files) => void loadFiles(files)}
          />
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Reading PDF files…" />}
        </div>
      </div>
    );
  }

  return (
    <>
      <ToolActions>
        <Button
          variant="ghost"
          icon={X}
          onClick={() => {
            setFront(null);
            setBack(null);
          }}
          className="max-sm:px-2"
        >
          <span className="max-sm:sr-only">Close</span>
        </Button>
        <Button variant="primary" icon={Download} onClick={run} disabled={busy} className="max-sm:px-2.5">
          Interleave & download
        </Button>
      </ToolActions>
      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Interleaving pages locally…" />}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="card p-4">
              <p className="text-2xs font-semibold uppercase tracking-wide text-muted">Front pages</p>
              <p className="truncate text-sm font-medium text-primary">{front.name}</p>
              <p className="text-2xs text-muted">
                {front.pageCount} page{front.pageCount === 1 ? '' : 's'} · {formatBytes(front.bytes.byteLength)}
              </p>
            </div>
            <div className="card p-4">
              <p className="text-2xs font-semibold uppercase tracking-wide text-muted">Back pages</p>
              <p className="truncate text-sm font-medium text-primary">{back.name}</p>
              <p className="text-2xs text-muted">
                {back.pageCount} page{back.pageCount === 1 ? '' : 's'} · {formatBytes(back.bytes.byteLength)}
              </p>
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-primary">
            <input
              type="checkbox"
              checked={reverseBack}
              onChange={(e) => setReverseBack(e.target.checked)}
              className="size-4 accent-[var(--ink)]"
            />
            Reverse back pages
          </label>
        </div>
      </div>
    </>
  );
}

export const pdfAssembleLiveTools: Record<string, ComponentType> = {
  'pdf-merge': PdfMergeLive,
  'images-to-pdf': ImagesToPdfLive,
  'pdf-interleave': PdfInterleaveLive,
  'pdf-split': () => <PdfSplitLive mode="split" />,
  'pdf-extract': () => <PdfSplitLive mode="extract" />,
  'pdf-extract-odd-even': () => <PdfSplitLive mode="odd-even" />,
  'pdf-delete-blank': () => <PdfSplitLive mode="delete-blank" />,
};
