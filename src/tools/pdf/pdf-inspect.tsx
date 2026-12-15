import { PDFDocument } from 'pdf-lib';
import {
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import {
  BookOpen,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileDiff,
  FileSearch,
  Maximize,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Presentation,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  Button,
  Field,
  FileDropZone,
  IconButton,
  Input,
  Notice,
  PanelSection,
  SegmentedControl,
  Slider,
  ToolActions,
  cn,
  formatPercent,
  toast,
  useToolStatus,
} from '../shared/kit';
import {
  PdfDropStage,
  PdfErrorBanner,
  PdfProcessingBanner,
  PdfTipBanner,
  downloadBytes,
  formatBytes,
  pdfStem,
  readPdfFile,
} from './pdf-kit';
import {
  analyzePdfSizeLive,
  compressPdf,
  computePixelDiffImageData,
  inspectPdfExtras,
  inspectPdfMetadata,
  inspectPdfOverview,
  inspectPdfVersion,
  openPdfJsDocument,
  optimizePdfLossless,
  removePdfMetadata,
  type PdfFullInspection,
  type PdfInspectionExtras,
  type PdfMetadataSnapshot,
  type PdfSizeLiveResult,
  type PdfVersionInfo,
} from '../../engines/pdf-inspect-crypto';


const TH_BASE =
  'border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-[11px] font-bold tracking-wider uppercase';
const TD_BASE = 'px-3 py-1.5 align-top';
const TD_RIGHT = 'px-3 py-1.5 align-top text-right font-mono tabular-nums';
const TR_CLASS = '[&:not(:last-child)>td]:border-b [&>td]:border-[var(--line-soft)]';

function DataTable({
  caption,
  cols,
  rows,
  emptyRow,
  maxHeight = 420,
}: {
  caption: string;
  cols: Array<{ label: string; right?: boolean }>;
  rows: ReactNode[][];
  emptyRow?: ReactNode[];
  maxHeight?: number;
}) {
  const bodyRows = rows.length > 0 ? rows : [emptyRow ?? cols.map(() => '')];
  return (
    <div className="card overflow-hidden p-0">
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10">
            <tr>
              {cols.map((c, i) => (
                <th key={i} scope="col" className={cn(TH_BASE, c.right && 'text-right')}>
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bodyRows.map((row, ri) => (
              <tr key={ri} className={TR_CLASS}>
                {cols.map((c, ci) => (
                  <td key={ci} className={c.right ? TD_RIGHT : TD_BASE}>
                    {row[ci] ?? null}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


type InspectorTab = 'overview' | 'pages' | 'fonts' | 'attachments' | 'media';
type InspectorInitial = 'structure' | 'pages' | 'fonts' | 'attachments' | 'media' | 'version';

const INSPECTOR_INITIAL_TAB: Record<InspectorInitial, InspectorTab> = {
  structure: 'overview',
  version: 'overview',
  pages: 'pages',
  fonts: 'fonts',
  attachments: 'attachments',
  media: 'media',
};

function pageSizeSummary(report: PdfFullInspection): string {
  const labels = Array.from(
    new Set(report.dimensions.map((d) => `${d.paperFormat} ${d.orientation.toLowerCase()}`)),
  );
  return labels.length > 0 ? labels.join(', ') : 'Unknown';
}

function PdfInspectorLive({ initialTab }: { initialTab: InspectorInitial }) {
  const defaultTab = INSPECTOR_INITIAL_TAB[initialTab];
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [report, setReport] = useState<PdfFullInspection | null>(null);
  const [tab, setTab] = useState<InspectorTab>(defaultTab);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(
    file && report
      ? `PDF ${report.version.effectiveVersion || report.version.headerVersion} · ${report.structure.pageCount} pages · ${report.fonts.length} fonts · ${report.attachments.length} attachments`
      : 'Open a PDF',
  );

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const ov = await inspectPdfOverview(bytes, f.name);
      setFile({ name: f.name, bytes });
      setReport(ov);
      setTab(defaultTab);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to inspect PDF.');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setFile(null);
    setReport(null);
    setTab(defaultTab);
    setError(null);
  };

  if (!file || !report) {
    return (
      <PdfDropStage
        icon={FileSearch}
        title="Drop a PDF to inspect"
        hint="Pages, sizes, fonts, attachments, color spaces and more."
        maxWidth="max-w-4xl"
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Inspecting PDF structure…" />}
          </>
        }
      />
    );
  }

  const notEmbedded = report.fonts.filter((f) => !f.isEmbedded).length;
  const fontsSummary =
    report.fonts.length === 0
      ? '0'
      : notEmbedded > 0
        ? `${report.fonts.length} (${notEmbedded} not embedded)`
        : String(report.fonts.length);

  const overviewCards: Array<[string, string]> = [
    ['PDF version', report.version.effectiveVersion || report.version.headerVersion],
    ['Pages', String(report.structure.pageCount)],
    ['Page sizes', pageSizeSummary(report)],
    ['Objects', String(report.structure.objectCount)],
    ['Encrypted', report.version.isEncrypted ? 'Yes' : 'No'],
    ['Form fields', String(report.structure.acroFormFieldCount)],
    ['JavaScript', report.extras.hasJavaScript ? `${report.extras.javaScriptCount} found` : 'None found'],
    ['Tagged (accessible)', report.structure.isTagged ? 'Yes' : 'No'],
    ['Fast web view', report.version.isLinearized ? 'Yes' : 'No'],
    ['Fonts', fontsSummary],
    ['Attachments', String(report.attachments.length)],
    ['Annotations', String(report.extras.annotationCount)],
  ];

  const tabs: Array<{ id: InspectorTab; label: string }> = [
    { id: 'overview', label: 'Overview' },
    { id: 'pages', label: `Pages (${report.structure.pageCount})` },
    { id: 'fonts', label: `Fonts (${report.fonts.length})` },
    { id: 'attachments', label: `Attachments (${report.attachments.length})` },
    { id: 'media', label: 'Images & annotations' },
  ];

  const imageSpaces = new Map<string, number>();
  for (const img of report.extras.images) {
    imageSpaces.set(img.colorSpace, (imageSpaces.get(img.colorSpace) ?? 0) + 1);
  }

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={close}>
          Close
        </Button>
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <p className="text-sm">
            <b>{file.name}</b>
            {' · '}
            {formatBytes(file.bytes.byteLength)}
          </p>

          <div role="tablist" aria-label="Inspector sections" className="flex items-center gap-4 overflow-x-auto">
            {tabs.map((t) => {
              const selected = tab === t.id;
              return (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setTab(t.id)}
                  className={cn(
                    'relative flex h-11 shrink-0 items-center gap-1.5 text-[13px] font-bold whitespace-nowrap transition-colors duration-[var(--dur-fast)]',
                    selected ? 'text-primary' : 'text-muted hover:text-primary',
                  )}
                >
                  {t.label}
                  {selected && (
                    <span className="anim-fade absolute inset-x-0 bottom-0 h-1 bg-[var(--ink)]" aria-hidden="true" />
                  )}
                </button>
              );
            })}
          </div>

          {tab === 'overview' && (
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {overviewCards.map(([label, value]) => (
                <div key={label} className="card p-3">
                  <span className="label">{label}</span>
                  <p className="mt-1 text-[17px] font-black">{value}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'pages' && (
            <DataTable
              caption="Pages"
              maxHeight={640}
              cols={[
                { label: 'Page', right: true },
                { label: 'Size (pt)' },
                { label: 'Paper' },
                { label: 'Orientation' },
                { label: 'Rotation', right: true },
                { label: 'Media box' },
                { label: 'Crop box' },
              ]}
              rows={report.dimensions.map((d) => [
                String(d.pageNumber),
                `${Math.round(d.widthPt)} × ${Math.round(d.heightPt)}`,
                d.paperFormat,
                d.orientation.toLowerCase(),
                `${d.rotation}°`,
                `${Math.round(d.mediaBoxWidth)}×${Math.round(d.mediaBoxHeight)}`,
                `${Math.round(d.cropBoxWidth)}×${Math.round(d.cropBoxHeight)}`,
              ])}
              emptyRow={['No pages']}
            />
          )}

          {tab === 'fonts' && (
            <DataTable
              caption="Fonts"
              cols={[
                { label: 'Font' },
                { label: 'Type' },
                { label: 'Embedded' },
                { label: 'Subset' },
                { label: 'Encoding' },
                { label: 'Pages' },
              ]}
              rows={report.fonts.map((f) => [
                f.baseName || f.name,
                f.subtype,
                f.isEmbedded ? 'Yes' : 'No: viewer substitutes',
                f.isSubset ? 'Yes' : 'No',
                f.encoding,
                f.pages.join(', '),
              ])}
              emptyRow={['No fonts found', '', '', '', '', '']}
            />
          )}

          {tab === 'attachments' &&
            (report.attachments.length === 0 ? (
              <p className="card p-6">No embedded file attachments.</p>
            ) : (
              <div className="card flex flex-col divide-y divide-[var(--line-soft)] overflow-hidden p-0">
                {report.attachments.map((a, i) => (
                  <div key={`${a.name}-${i}`} className="flex items-center gap-3 p-4">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-primary">{a.name}</p>
                      <p className="text-xs text-secondary">
                        {formatBytes(a.sizeBytes)} · {a.mimeType}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Download}
                      onClick={() => downloadBytes(a.bytes, a.name, a.mimeType)}
                    >
                      Save
                    </Button>
                  </div>
                ))}
              </div>
            ))}

          {tab === 'media' && (
            <div className="grid gap-4 md:grid-cols-2">
              <DataTable
                caption="Image color spaces"
                cols={[{ label: 'Color space' }, { label: 'Images', right: true }]}
                rows={Array.from(imageSpaces.entries()).map(([cs, count]) => [cs, String(count)])}
                emptyRow={['No images', '']}
              />
              <DataTable
                caption="Annotations"
                cols={[{ label: 'Type' }, { label: 'Count', right: true }]}
                rows={report.extras.annotations.map((a) => [a.type, String(a.count)])}
                emptyRow={['None', '']}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
}


type MetadataView = 'meta' | 'strip' | 'size';

const METADATA_FIELDS: Array<{ key: 'title' | 'author' | 'subject' | 'keywords' | 'creator' | 'producer'; label: string }> = [
  { key: 'title', label: 'Title' },
  { key: 'author', label: 'Author' },
  { key: 'subject', label: 'Subject' },
  { key: 'keywords', label: 'Keywords (comma-separated)' },
  { key: 'creator', label: 'Creator (app that made the original)' },
  { key: 'producer', label: 'Producer (app that wrote the PDF)' },
];

function PdfMetadataLive({ initialView }: { initialView: MetadataView }) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [meta, setMeta] = useState<PdfMetadataSnapshot | null>(null);
  const [version, setVersion] = useState<PdfVersionInfo | null>(null);
  const [sizeLive, setSizeLive] = useState<PdfSizeLiveResult | null>(null);
  const [extras, setExtras] = useState<PdfInspectionExtras | null>(null);
  const [view, setView] = useState<MetadataView>(initialView);
  const [draft, setDraft] = useState({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useToolStatus(
    file && meta && version && sizeLive
      ? `PDF ${version.effectiveVersion || version.headerVersion} · ${sizeLive.pageCount} pages · ${formatBytes(file.bytes.byteLength)}`
      : file
        ? ({ tone: 'busy', text: 'Reading…' } as const)
        : 'Open a PDF',
  );

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    setFile({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
    try {
      const bytes = await readPdfFile(f);
      const [snap, ver, size, ex] = await Promise.all([
        inspectPdfMetadata(bytes),
        inspectPdfVersion(bytes),
        analyzePdfSizeLive(bytes),
        inspectPdfExtras(bytes),
      ]);
      setMeta(snap);
      setVersion(ver);
      setSizeLive(size);
      setExtras(ex);
      setDraft({
        title: snap.title,
        author: snap.author,
        subject: snap.subject,
        keywords: snap.keywords,
        creator: snap.creator,
        producer: snap.producer,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF metadata.');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    setFile(null);
    setMeta(null);
    setVersion(null);
    setSizeLive(null);
    setExtras(null);
    setView(initialView);
    setError(null);
  };

  const saveMeta = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const doc = await PDFDocument.load(file.bytes, { ignoreEncryption: true, updateMetadata: false });
      doc.setTitle(draft.title);
      doc.setAuthor(draft.author);
      doc.setSubject(draft.subject);
      doc.setKeywords(
        draft.keywords
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      );
      doc.setCreator(draft.creator);
      doc.setProducer(draft.producer);
      const out = await doc.save();
      downloadBytes(out, `${pdfStem(file.name)}-metadata.pdf`, 'application/pdf');
      toast('PDF saved with updated metadata', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update metadata.');
    } finally {
      setBusy(false);
    }
  };

  const stripMeta = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const res = await removePdfMetadata(file.bytes);
      downloadBytes(res.bytes, `${pdfStem(file.name)}-metadata-removed.pdf`, 'application/pdf');
      toast('Metadata removed & downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove metadata.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={FileSearch}
        title="Drop a PDF"
        hint={
          view === 'size'
            ? 'See exactly what makes the file large, images, fonts or page content.'
            : 'View, edit or remove title, author, software and XMP metadata.'
        }
        maxWidth="max-w-4xl"
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Reading PDF metadata…" />}
          </>
        }
      />
    );
  }

  if (!meta || !version || !sizeLive || !extras) {
    return (
      <>
        <ToolActions>
          <Button variant="ghost" icon={X} onClick={close}>
            Close
          </Button>
        </ToolActions>
        <div className="h-full overflow-y-auto">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
            <div className="flex flex-wrap items-center gap-3">
              <p className="min-w-0 flex-1 truncate font-semibold">{file.name}</p>
              <SegmentedControl
                label="View"
                value={view}
                onChange={(v) => setView(v as MetadataView)}
                options={[
                  { value: 'meta', label: 'Metadata' },
                  { value: 'strip', label: 'Remove metadata' },
                  { value: 'size', label: 'Size analysis' },
                ]}
              />
            </div>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {view === 'size' && <p className="card p-4 text-sm">Analyzing…</p>}
          </div>
        </div>
      </>
    );
  }

  const fieldChips: Array<[string, string]> = (
    [
      ['Title', meta.title],
      ['Author', meta.author],
      ['Subject', meta.subject],
      ['Keywords', meta.keywords],
      ['Creator app', meta.creator],
      ['Producer app', meta.producer],
    ] as Array<[string, string]>
  ).filter(([, v]) => Boolean(v));
  const fieldCount = fieldChips.length + (meta.hasXmpMetadata ? 1 : 0);
  const pageCount = sizeLive.pageCount;
  const perPage = sizeLive.totalBytes / Math.max(1, pageCount);
  const largestImages = [...extras.images].sort((a, b) => b.sizeBytes - a.sizeBytes);
  const embeddedFonts = [...extras.embeddedFonts].sort((a, b) => b.sizeBytes - a.sizeBytes);

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={close}>
          Close
        </Button>
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 truncate font-semibold">{file.name}</p>
            <SegmentedControl
              label="View"
              value={view}
              onChange={(v) => setView(v as MetadataView)}
              options={[
                { value: 'meta', label: 'Metadata' },
                { value: 'strip', label: 'Remove metadata' },
                { value: 'size', label: 'Size analysis' },
              ]}
            />
          </div>

          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Saving PDF locally…" />}

          {view === 'meta' && (
            <div className="grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
              <section className="card flex flex-col gap-3 p-5">
                {METADATA_FIELDS.map(({ key, label }) => (
                  <Field key={key} label={label}>
                    {(id) => (
                      <Input
                        id={id}
                        value={draft[key]}
                        onChange={(e) => setDraft({ ...draft, [key]: e.target.value })}
                      />
                    )}
                  </Field>
                ))}
                <Button
                  variant="primary"
                  icon={Download}
                  onClick={() => void saveMeta()}
                  disabled={busy}
                  className="self-start"
                >
                  Save PDF with this metadata
                </Button>
              </section>
              <section className="card p-5 text-sm">
                <h2 className="label mb-3">Document</h2>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
                  <dt className="text-secondary">Created</dt>
                  <dd className="font-mono">
                    {meta.creationDate ? new Date(meta.creationDate).toLocaleString() : '-'}
                  </dd>
                  <dt className="text-secondary">Modified</dt>
                  <dd className="font-mono">
                    {meta.modificationDate ? new Date(meta.modificationDate).toLocaleString() : '-'}
                  </dd>
                  <dt className="text-secondary">PDF version</dt>
                  <dd className="font-mono">{version.effectiveVersion || version.headerVersion}</dd>
                  <dt className="text-secondary">Pages</dt>
                  <dd className="font-mono">{pageCount}</dd>
                  <dt className="text-secondary">XMP metadata</dt>
                  <dd>{meta.hasXmpMetadata ? 'Present' : 'None'}</dd>
                </dl>
              </section>
            </div>
          )}

          {view === 'strip' && (
            <section className="card flex flex-col items-start gap-4 p-6">
              <p className="text-[22px] font-black uppercase">
                {fieldCount > 0
                  ? `${fieldCount} metadata field${fieldCount === 1 ? '' : 's'} found`
                  : 'No metadata fields found'}
              </p>
              <ul className="flex flex-wrap gap-2">
                {fieldChips.map(([label, value]) => (
                  <li key={label} className="chip">
                    <b>{label}:</b>{' '}
                    <span className="max-w-[260px] truncate">{value}</span>
                  </li>
                ))}
                {meta.hasXmpMetadata && (
                  <li className="chip">
                    <b>XMP:</b> <span className="max-w-[260px] truncate">present</span>
                  </li>
                )}
              </ul>
              <Button
                variant="primary"
                icon={ShieldCheck}
                onClick={() => void stripMeta()}
                disabled={busy}
              >
                Remove all &amp; download
              </Button>
              <p className="text-xs text-secondary">
                Clears the document info dictionary and XMP metadata. Page content is unchanged. Text
                inside pages (like a name in a footer) is not metadata and isn’t removed.
              </p>
            </section>
          )}

          {view === 'size' && (
            <div className="flex flex-col gap-4">
              <section className="card flex flex-col gap-3 p-5">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-[32px] font-black">
                    {formatBytes(sizeLive.totalBytes)}
                  </span>
                  <span className="text-secondary">
                    total · {pageCount} {pageCount === 1 ? 'page' : 'pages'} ·{' '}
                    {formatBytes(perPage)} per page
                  </span>
                </div>
                <div
                  className="flex h-10 overflow-hidden border border-[var(--edge)]"
                  aria-hidden="true"
                >
                  {sizeLive.categories.map((cat) => (
                    <div
                      key={cat.name}
                      title={`${cat.name}: ${formatBytes(cat.bytes)}`}
                      className="border-r-2 border-[var(--edge)] last:border-r-0"
                      style={{ width: `${cat.widthPct}%`, background: cat.color }}
                    />
                  ))}
                </div>
                <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                  {sizeLive.categories.map((cat) => (
                    <li key={cat.name} className="flex items-center gap-2">
                      <span
                        className="size-3 border border-[var(--edge)]"
                        style={{ background: cat.color }}
                      />
                      <span className="flex-1">{cat.label}</span>
                      <span className="font-mono text-xs">
                        {formatBytes(cat.bytes)} · {cat.roundedPct}%
                      </span>
                    </li>
                  ))}
                </ul>
              </section>

              <div className="grid gap-4 lg:grid-cols-2">
                <DataTable
                  caption="Largest images"
                  cols={[
                    { label: 'Image' },
                    { label: 'Pixels' },
                    { label: 'Encoding' },
                    { label: 'Size', right: true },
                  ]}
                  rows={largestImages.map((img) => [
                    img.name,
                    `${img.width} × ${img.height}`,
                    img.encoding,
                    formatBytes(img.sizeBytes),
                  ])}
                  emptyRow={['No embedded images', '', '', '']}
                />
                <DataTable
                  caption="Embedded fonts"
                  cols={[{ label: 'Font' }, { label: 'Size', right: true }]}
                  rows={embeddedFonts.map((f) => [f.name, formatBytes(f.sizeBytes)])}
                  emptyRow={['No embedded fonts', '']}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}


function PdfCompressLive() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; pageCount: number } | null>(null);
  const [preset, setPreset] = useState<'lossless' | 'strong'>('lossless');
  const [dpi, setDpi] = useState(120);
  const [quality, setQuality] = useState(75);
  const [result, setResult] = useState<{ bytes: Uint8Array } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sourceRef = useRef<PDFDocument | null>(null);

  useToolStatus(
    busy
      ? ({ text: 'Compressing PDF…', tone: 'busy' } as const)
      : result && file
        ? `${formatBytes(file.bytes.byteLength)} → ${formatBytes(result.bytes.byteLength)}`
        : file
          ? `${file.pageCount} page${file.pageCount === 1 ? '' : 's'} · ${formatBytes(file.bytes.byteLength)}`
          : 'Open a PDF to compress',
  );

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setResult(null);
    sourceRef.current = null;
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const ov = await inspectPdfOverview(bytes, f.name);
      setFile({ name: f.name, bytes, pageCount: ov.structure.pageCount });
      setPreset('lossless');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      if (preset === 'lossless') {
        sourceRef.current ??= await PDFDocument.load(file.bytes, {
          ignoreEncryption: true,
          updateMetadata: false
        });
        const res = await optimizePdfLossless(file.bytes, { source: sourceRef.current });
        setResult({ bytes: res.bytes });
      } else {
        const res = await compressPdf(file.bytes, 'screen', {
          dpi,
          jpegQuality: quality / 100,
        });
        setResult(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Compression failed.');
    } finally {
      setBusy(false);
    }
  };
  const savings = file && result ? 1 - result.bytes.byteLength / file.bytes.byteLength : 0;

  if (!file) {
    return (
      <PdfDropStage
        icon={Minimize2}
        title="Drop a PDF to compress"
        hint="Results vary by document; scanned PDFs shrink the most"
        align="center"
        mobileAlign="center"
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Opening PDF locally…" />}
          </>
        }
      />
    );
  }

  return (
    <>
      <ToolActions>
        <Button
          size="sm"
          variant="ghost"
          icon={X}
          onClick={() => {
            setFile(null);
            setResult(null);
            setError(null);
            sourceRef.current = null;
          }}
        >
          Close
        </Button>
        {result ? (
          <Button
            variant="primary"
            icon={Download}
            onClick={() =>
              downloadBytes(result.bytes, `${pdfStem(file.name)}-compressed.pdf`, 'application/pdf')
            }
          >
            Download
          </Button>
        ) : (
          <Button variant="primary" icon={Minimize2} onClick={() => void run()} disabled={busy}>
            Compress
          </Button>
        )}
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <p className="text-sm">
            <span className="font-medium">{file.name}</span>
            <span className="text-muted">
              {' '}
              · {file.pageCount} {file.pageCount === 1 ? 'page' : 'pages'} ·{' '}
              {formatBytes(file.bytes.byteLength)}
            </span>
          </p>

          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              aria-pressed={preset === 'lossless'}
              onClick={() => {
                setPreset('lossless');
                setResult(null);
              }}
              className={cn(
                'flex flex-col gap-1 rounded-lg border p-3 text-left',
                preset === 'lossless'
                  ? 'border-accent bg-accent-muted'
                  : 'border-subtle bg-panel hover:border-default',
              )}
            >
              <span className="text-sm font-medium text-primary">Optimize structure</span>
              <span className="text-xs text-secondary">
                Lossless. Removes unused objects and compresses the file’s internal structure. Text
                stays selectable. Savings are usually modest.
              </span>
            </button>
            <button
              type="button"
              aria-pressed={preset === 'strong'}
              onClick={() => {
                setPreset('strong');
                setResult(null);
              }}
              className={cn(
                'flex flex-col gap-1 rounded-lg border p-3 text-left',
                preset === 'strong'
                  ? 'border-accent bg-accent-muted'
                  : 'border-subtle bg-panel hover:border-default',
              )}
            >
              <span className="text-sm font-medium text-primary">Reduce to images</span>
              <span className="text-xs text-secondary">
                Strong. Renders every page as a JPEG at the chosen resolution. Text is no longer
                selectable or searchable. Best for scans.
              </span>
            </button>
          </div>

          {preset === 'strong' && (
            <div className="grid gap-4 card-flat p-4 sm:grid-cols-2">
              <SegmentedControl
                label="Resolution"
                value={String(dpi)}
                onChange={(v) => {
                  setDpi(Number(v));
                  setResult(null);
                }}
                options={[72, 96, 120, 150, 200].map((v) => ({ value: String(v), label: String(v) }))}
              />
              <Slider
                label="JPEG quality"
                min={20}
                max={95}
                value={quality}
                onChange={(v) => {
                  setQuality(v);
                  setResult(null);
                }}
                format={(v) => `${v}%`}
              />
            </div>
          )}

          <Notice tone="warning">
            Client-side compression can’t match desktop software in every case. Output quality and
            size vary by document, always check the result.
          </Notice>
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Compressing PDF…" />}
          {result && (
            <div className="flex items-center gap-6 card-flat p-4">
              <div>
                <p className="text-2xs tracking-wider text-muted uppercase">Original</p>
                <p className="text-lg font-semibold tabular-nums">
                  {formatBytes(file.bytes.byteLength)}
                </p>
              </div>
              <div>
                <p className="text-2xs tracking-wider text-muted uppercase">Compressed</p>
                <p className="text-lg font-semibold tabular-nums">
                  {formatBytes(result.bytes.byteLength)}
                </p>
              </div>
              <div>
                <p className="text-2xs tracking-wider text-muted uppercase">Savings</p>
                <p
                  className={cn(
                    'text-lg font-semibold tabular-nums',
                    savings > 0 ? 'text-success' : 'text-warning',
                  )}
                >
                  {formatPercent(savings, 0)}
                </p>
              </div>
              {savings <= 0 && (
                <p className="text-xs text-warning">
                  The result isn’t smaller.{' '}
                  {preset === 'lossless'
                    ? 'Try “Reduce to images”.'
                    : 'Lower the resolution or quality, or keep the original.'}
                </p>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}


interface ComparePage {
  width: number;
  height: number;
  orig: HTMLCanvasElement;
  changed: HTMLCanvasElement;
  diff: HTMLCanvasElement;
  changedPixels: number;
  totalPixels: number;
  diffPercent: number;
  same: boolean;
}

type CompareView = 'side' | 'overlay' | 'blink' | 'diff';

function SourceCanvas({
  source,
  width,
  height,
  ariaLabel,
}: {
  source: HTMLCanvasElement;
  width: number;
  height: number;
  ariaLabel: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);
  }, [source, width, height]);
  return (
    <canvas
      ref={ref}
      aria-label={ariaLabel}
      className="block w-full border border-[var(--edge)] bg-white"
      width={width}
      height={height}
    />
  );
}

function CompareMain({
  page,
  index,
  view,
  origName,
  changedName,
}: {
  page: ComparePage;
  index: number;
  view: CompareView;
  origName: string;
  changedName: string;
}) {
  const overlayRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (view === 'side') return;
    const canvas = overlayRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const drawOrig = () => {
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, page.width, page.height);
      ctx.drawImage(page.orig, 0, 0, page.width, page.height);
    };
    const drawChanged = () => {
      ctx.globalAlpha = 1;
      ctx.clearRect(0, 0, page.width, page.height);
      ctx.drawImage(page.changed, 0, 0, page.width, page.height);
    };

    if (view === 'diff') {
      ctx.clearRect(0, 0, page.width, page.height);
      ctx.drawImage(page.diff, 0, 0, page.width, page.height);
      return;
    }
    if (view === 'overlay') {
      drawOrig();
      ctx.globalAlpha = 0.5;
      ctx.drawImage(page.changed, 0, 0, page.width, page.height);
      ctx.globalAlpha = 1;
      return;
    }
    let showOrig = true;
    drawOrig();
    const id = window.setInterval(() => {
      showOrig = !showOrig;
      if (showOrig) drawOrig();
      else drawChanged();
    }, 550);
    return () => window.clearInterval(id);
  }, [page, view]);

  if (view === 'side') {
    return (
      <div className="h-full overflow-auto p-4">
        <div className="grid grid-cols-2 gap-3">
          <figure className="flex flex-col gap-1">
            <figcaption className="label truncate">Original · {origName}</figcaption>
            <SourceCanvas
              source={page.orig}
              width={page.width}
              height={page.height}
              ariaLabel={`Original page ${index + 1}`}
            />
          </figure>
          <figure className="flex flex-col gap-1">
            <figcaption className="label truncate">Changed · {changedName}</figcaption>
            <SourceCanvas
              source={page.changed}
              width={page.width}
              height={page.height}
              ariaLabel={`Changed page ${index + 1}`}
            />
          </figure>
        </div>
      </div>
    );
  }

  const modeLabel = view === 'overlay' ? 'Overlay' : view === 'blink' ? 'Blink' : 'Diff';
  return (
    <div className="h-full overflow-auto p-4">
      <canvas
        ref={overlayRef}
        aria-label={`${modeLabel} page ${index + 1}`}
        className="block w-full border border-[var(--edge)] bg-white"
        width={page.width}
        height={page.height}
      />
    </div>
  );
}

async function renderCompareSide(
  doc: PDFDocumentProxy | null,
  pageNum: number,
  width: number,
  height: number,
  scale: number
): Promise<HTMLCanvasElement> {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  if (doc) {
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport }).promise;
  }
  return canvas;
}

function PdfCompareLive() {
  const [orig, setOrig] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [changed, setChanged] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [pages, setPages] = useState<ComparePage[]>([]);
  const [computing, setComputing] = useState(false);
  const [index, setIndex] = useState(0);
  const [view, setView] = useState<CompareView>('side');
  const [error, setError] = useState<string | null>(null);

  const totalPages = pages.length;
  const currentPage = pages[Math.min(index, Math.max(0, totalPages - 1))];
  const changedPages = pages.filter((p) => !p.same).length;
  const bothLoaded = Boolean(orig && changed);

  useToolStatus(
    bothLoaded && totalPages > 0 && currentPage
      ? `Page ${Math.min(index + 1, totalPages)} of ${totalPages} · ${currentPage.diffPercent.toFixed(2)}% of pixels differ · ${changedPages} page(s) with visual changes`
      : 'Choose an original and a changed PDF',
  );

  useEffect(() => {
    setPages([]);
    setComputing(false);
    if (!orig && !changed) return;
    let cancelled = false;
    setComputing(true);
    setError(null);
    setIndex(0);
    void (async () => {
      let docA: PDFDocumentProxy | null = null;
      let docB: PDFDocumentProxy | null = null;
      try {
        docA = orig ? await openPdfJsDocument(orig.bytes) : null;
        docB = changed ? await openPdfJsDocument(changed.bytes) : null;
        if (cancelled || !docA || !docB) return;
        const total = Math.max(docA.numPages, docB.numPages);
        const result: ComparePage[] = [];
        for (let p = 1; p <= total; p++) {
          if (cancelled) break;
          const hasA = p <= docA.numPages;
          const hasB = p <= docB.numPages;
          const basePage: PDFPageProxy =
            (hasA ? await docA.getPage(p) : await docB.getPage(p));
          const baseVp = basePage.getViewport({ scale: 1 });
          const width = 900;
          const height = Math.max(1, Math.floor((width * baseVp.height) / baseVp.width));
          const scale = width / baseVp.width;
          const [origCanvas, changedCanvas] = await Promise.all([
            renderCompareSide(hasA ? docA : null, p, width, height, scale),
            renderCompareSide(hasB ? docB : null, p, width, height, scale),
          ]);
          if (cancelled) break;
          const a = origCanvas.getContext('2d')?.getImageData(0, 0, width, height);
          const b = changedCanvas.getContext('2d')?.getImageData(0, 0, width, height);
          if (!a || !b) throw new Error('Unable to read canvas pixels.');
          const diff = computePixelDiffImageData(a.data, b.data, width, height, 18);
          const diffCanvas = document.createElement('canvas');
          diffCanvas.width = width;
          diffCanvas.height = height;
          diffCanvas
            .getContext('2d')
            ?.putImageData(
              new ImageData(new Uint8ClampedArray(diff.diffData), width, height),
              0,
              0,
            );
          result.push({
            width,
            height,
            orig: origCanvas,
            changed: changedCanvas,
            diff: diffCanvas,
            changedPixels: diff.changedPixels,
            totalPixels: diff.totalPixels,
            diffPercent: (diff.changedPixels / diff.totalPixels) * 100,
            same: diff.changedPixels === 0,
          });
        }
        if (!cancelled) setPages(result);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Comparison failed.');
        }
      } finally {
        if (docA) void docA.cleanup();
        if (docB) void docB.cleanup();
        if (!cancelled) setComputing(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orig, changed]);

  const loadSlot = async (slot: 'orig' | 'changed', files: File[]) => {
    setError(null);
    try {
      if (slot === 'orig' && files.length >= 2) {
        const [a, b] = await Promise.all([readPdfFile(files[0]), readPdfFile(files[1])]);
        setChanged({ name: files[1].name, bytes: b });
        setOrig({ name: files[0].name, bytes: a });
        return;
      }
      const f = files[0];
      if (!f) return;
      const bytes = await readPdfFile(f);
      if (slot === 'orig') setOrig({ name: f.name, bytes });
      else setChanged({ name: f.name, bytes });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF.');
    }
  };

  const removeSlot = (slot: 'orig' | 'changed') => {
    if (slot === 'orig') setOrig(null);
    else setChanged(null);
    setIndex(0);
  };

  const resetComparison = () => {
    setOrig(null);
    setChanged(null);
    setPages([]);
    setIndex(0);
    setView('side');
    setError(null);
  };

  if (!bothLoaded) {
    return (
      <>
        <div className="grid h-full gap-4 overflow-auto p-6 md:grid-cols-2">
          <div className="flex flex-col gap-2">
            <span className="label">Original</span>
            {orig ? (
              <p className="card flex items-center gap-2 p-4 font-bold">
                {orig.name}
                <IconButton
                  icon={X}
                  label="Remove"
                  onClick={() => removeSlot('orig')}
                  className="ml-auto"
                />
              </p>
            ) : (
              <FileDropZone
                icon={FileDiff}
                title="Drop the original PDF"
                hint="Or drop both files at once."
                accept=".pdf,application/pdf"
                multiple
                onFiles={(files) => void loadSlot('orig', files)}
              />
            )}
          </div>
          <div className="flex flex-col gap-2">
            <span className="label">Changed</span>
            {changed ? (
              <p className="card flex items-center gap-2 p-4 font-bold">
                {changed.name}
                <IconButton
                  icon={X}
                  label="Remove"
                  onClick={() => removeSlot('changed')}
                  className="ml-auto"
                />
              </p>
            ) : (
              <FileDropZone
                icon={FileDiff}
                title="Drop the changed PDF"
                hint="Pages are compared visually, pixel by pixel."
                accept=".pdf,application/pdf"
                onFiles={(files) => void loadSlot('changed', files)}
              />
            )}
          </div>
        </div>
        {error && <PdfErrorBanner error={error} onDismiss={() => setError(null)} />}
      </>
    );
  }

  if (computing || totalPages === 0 || !currentPage) {
    return (
      <>
        <ToolActions>
          <Button variant="ghost" icon={X} onClick={resetComparison}>
            New comparison
          </Button>
        </ToolActions>
        <div className="flex min-h-0 flex-1 flex-col gap-5 p-4 md:p-8">
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {computing && <PdfProcessingBanner message="Comparing PDF pages locally…" />}
        </div>
      </>
    );
  }

  const safeIndex = Math.min(index, totalPages - 1);
  return (
    <>
      <ToolActions>
        <IconButton
          icon={ChevronLeft}
          label="Previous page"
          onClick={() => setIndex((i) => Math.max(0, Math.min(totalPages - 1, i) - 1))}
          disabled={safeIndex === 0}
        />
        <span className="font-mono text-xs">
          {safeIndex + 1} / {totalPages}
        </span>
        <IconButton
          icon={ChevronRight}
          label="Next page"
          onClick={() => setIndex((i) => Math.min(totalPages - 1, i + 1))}
          disabled={safeIndex === totalPages - 1}
        />
        <Button variant="ghost" icon={X} onClick={resetComparison}>
          New comparison
        </Button>
      </ToolActions>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-auto">
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          <CompareMain
            page={currentPage}
            index={safeIndex}
            view={view}
            origName={orig!.name}
            changedName={changed!.name}
          />
        </div>

        <aside
          aria-label="Compare"
          className="shrink-0 overflow-y-auto border-l border-[var(--edge)] bg-[var(--surface)]"
          style={{ width: 288 }}
        >
          <PanelSection title="View">
            <SegmentedControl
              label="View"
              size="xs"
              value={view}
              onChange={(v) => setView(v as CompareView)}
              options={[
                { value: 'side', label: 'Side' },
                { value: 'overlay', label: 'Overlay' },
                { value: 'blink', label: 'Blink' },
                { value: 'diff', label: 'Diff' },
              ]}
            />
          </PanelSection>

          <PanelSection title={`Pages · ${changedPages} changed`}>
            <ul className="flex max-h-[50vh] flex-col gap-1 overflow-auto" role="listbox" aria-label="Pages">
              {pages.map((p, i) => {
                const selected = i === safeIndex;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => setIndex(i)}
                      className={cn(
                        'flex w-full items-center gap-2 rounded-md border-2 px-2 py-1 text-left text-sm',
                        selected
                          ? 'border-[var(--edge)] bg-[var(--ink)] text-[var(--paper)]'
                          : 'border-transparent hover:border-[var(--edge)]',
                      )}
                    >
                      <span
                        className={cn(
                          'size-3 shrink-0 rounded-full border-2 border-current',
                          p.same ? 'bg-[var(--mint)]' : 'bg-[var(--coral)]',
                        )}
                        aria-hidden="true"
                      />
                      Page {i + 1}
                      <span className="ml-auto font-mono text-[11px]">
                        {p.same ? 'same' : `${p.diffPercent.toFixed(1)}%`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <p className="text-2xs text-secondary">
              Visual comparison only: it shows where pages look different, not a text-level diff.
            </p>
          </PanelSection>
        </aside>
      </div>
    </>
  );
}


function PdfReaderLive({ screenshot }: { screenshot: boolean }) {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [dims, setDims] = useState<Array<{ w: number; h: number }>>([]);
  const [zoom, setZoom] = useState(1.25);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageInput, setPageInput] = useState('1');
  const [searchText, setSearchText] = useState('');
  const [captureMode, setCaptureMode] = useState(screenshot);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rendered, setRendered] = useState<Record<number, string>>({});
  const [dragRect, setDragRect] = useState<{
    page: number;
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  } | null>(null);

  const docRef = useRef<PDFDocumentProxy | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const objectUrlsRef = useRef<Map<number, string>>(new Map());
  const renderGenRef = useRef(0);

  const activeCapture = captureMode;

  useToolStatus(
    file && dims.length
      ? screenshot
        ? `Page ${pageIndex + 1} of ${dims.length} · ${Math.round(zoom * 100)}% · drag on a page to capture`
        : activeCapture
          ? `Page ${pageIndex + 1} of ${dims.length} · ${Math.round(zoom * 100)}% · drag on a page to capture`
          : `Page ${pageIndex + 1} of ${dims.length} · ${Math.round(zoom * 100)}%`
      : 'Open a PDF',
  );

  const revokeAll = () => {
    for (const url of objectUrlsRef.current.values()) URL.revokeObjectURL(url);
    objectUrlsRef.current.clear();
  };

  useEffect(() => {
    return () => {
      renderGenRef.current += 1;
      revokeAll();
      const doc = docRef.current;
      docRef.current = null;
      if (doc) void doc.cleanup();
    };
  }, []);

  const jumpToPage = (idx: number) => {
    if (!dims.length) return;
    const clamped = Math.max(0, Math.min(dims.length - 1, idx));
    setPageIndex(clamped);
    setPageInput(String(clamped + 1));
    const el = pageRefs.current[clamped];
    const container = scrollRef.current;
    if (el && container) {
      const delta =
        el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
      container.scrollTo({ top: Math.max(0, delta - 24), behavior: 'auto' });
    }
  };

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const doc = await openPdfJsDocument(bytes);
      const previous = docRef.current;
      docRef.current = doc;
      if (previous) void previous.cleanup();
      revokeAll();
      renderGenRef.current += 1;
      const list: Array<{ w: number; h: number }> = [];
      for (let n = 1; n <= doc.numPages; n++) {
        const page = await doc.getPage(n);
        const vp = page.getViewport({ scale: 1 });
        list.push({ w: vp.width, h: vp.height });
      }
      setRendered({});
      setDims(list);
      setZoom(1.25);
      setPageIndex(0);
      setPageInput('1');
      setSearchText('');
      setCaptureMode(screenshot);
      setFile({ name: f.name, bytes });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    renderGenRef.current += 1;
    revokeAll();
    const doc = docRef.current;
    docRef.current = null;
    if (doc) void doc.cleanup();
    setFile(null);
    setDims([]);
    setRendered({});
    setZoom(1.25);
    setPageIndex(0);
    setPageInput('1');
    setSearchText('');
    setCaptureMode(screenshot);
    setError(null);
    setDragRect(null);
  };

  useEffect(() => {
    const doc = docRef.current;
    const container = scrollRef.current;
    if (!file || !doc || !container || dims.length === 0) return;

    revokeAll();
    setRendered({});
    const generation = ++renderGenRef.current;
    const started = new Set<number>();

    const renderPage = async (idx: number) => {
      if (started.has(idx)) return;
      started.add(idx);
      try {
        const page = await doc.getPage(idx + 1);
        const dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
        const viewport = page.getViewport({ scale: zoom * dpr });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport }).promise;
        if (generation !== renderGenRef.current) return;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!blob || generation !== renderGenRef.current) return;
        const url = URL.createObjectURL(blob);
        objectUrlsRef.current.set(idx, url);
        setRendered((prev) => ({ ...prev, [idx]: url }));
      } catch {
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const idx = Number((entry.target as HTMLElement).dataset.pageIndex);
          if (Number.isFinite(idx)) void renderPage(idx);
        }
      },
      { root: container, rootMargin: '0px' },
    );
    for (const el of pageRefs.current) {
      if (el) observer.observe(el);
    }

    return () => {
      observer.disconnect();
      if (renderGenRef.current === generation) renderGenRef.current += 1;
    };
  }, [file, dims, zoom]);

  const handleScroll = () => {
    const container = scrollRef.current;
    if (!container || dims.length === 0) return;
    const containerTop = container.getBoundingClientRect().top;
    let active = 0;
    for (let i = 0; i < pageRefs.current.length; i++) {
      const el = pageRefs.current[i];
      if (!el) continue;
      const rel = el.getBoundingClientRect().top - containerTop;
      if (rel <= 120) active = i;
      else break;
    }
    if (active !== pageIndex) {
      setPageIndex(active);
      setPageInput(String(active + 1));
    }
  };

  const fitWidth = () => {
    const container = scrollRef.current;
    const dim = dims[Math.min(pageIndex, Math.max(0, dims.length - 1))];
    if (!container || !dim) return;
    const available = Math.max(120, container.clientWidth - 64);
    const next = Math.max(0.25, Math.min(4, Math.round((available / dim.w) * 100) / 100));
    setZoom(next);
  };

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const q = searchText.trim().toLowerCase();
    const doc = docRef.current;
    if (!q || !doc) return;
    try {
      for (let offset = 1; offset <= doc.numPages; offset++) {
        const pnum = ((pageIndex + offset - 1) % doc.numPages) + 1;
        const page = await doc.getPage(pnum);
        const tc = await page.getTextContent();
        const text = tc.items.map((item) => ('str' in item ? item.str : '')).join(' ');
        if (text.toLowerCase().includes(q)) {
          jumpToPage(pnum - 1);
          toast(`Found on page ${pnum}`);
          return;
        }
      }
      toast('No matches found', 'error');
    } catch {
      toast('Search failed', 'error');
    }
  };

  const captureRegion = async (
    pageIdx: number,
    region: { x: number; y: number; w: number; h: number; displayW: number },
  ) => {
    const doc = docRef.current;
    if (!doc) return;
    try {
      const page = await doc.getPage(pageIdx + 1);
      const viewport = page.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport }).promise;
      const factor = canvas.width / region.displayW;
      const sx = Math.max(0, Math.round(region.x * factor));
      const sy = Math.max(0, Math.round(region.y * factor));
      const sw = Math.max(1, Math.min(canvas.width - sx, Math.round(region.w * factor)));
      const sh = Math.max(1, Math.min(canvas.height - sy, Math.round(region.h * factor)));
      const out = document.createElement('canvas');
      out.width = sw;
      out.height = sh;
      out.getContext('2d')?.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
      if (!blob) return;
      downloadBytes(
        new Uint8Array(await blob.arrayBuffer()),
        `${pdfStem(file?.name ?? 'document')}-page-${pageIdx + 1}-capture.png`,
        'image/png',
      );
      toast('Screenshot cropped & downloaded', 'success');
    } catch {
      toast('Unable to capture PDF region', 'error');
    }
  };

  const startCapture = (e: ReactPointerEvent<HTMLDivElement>, pageIdx: number) => {
    if (!activeCapture) return;
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
    }
    setDragRect({ page: pageIdx, x0: x, y0: y, x1: x, y1: y });

    const move = (ev: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const mx = Math.max(0, Math.min(r.width, ev.clientX - r.left));
      const my = Math.max(0, Math.min(r.height, ev.clientY - r.top));
      setDragRect({ page: pageIdx, x0: x, y0: y, x1: mx, y1: my });
    };
    const up = (ev: PointerEvent) => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      const r = el.getBoundingClientRect();
      const ux = Math.max(0, Math.min(r.width, ev.clientX - r.left));
      const uy = Math.max(0, Math.min(r.height, ev.clientY - r.top));
      setDragRect(null);
      const sx = Math.min(x, ux);
      const sy = Math.min(y, uy);
      const sw = Math.abs(ux - x);
      const sh = Math.abs(uy - y);
      if (sw < 4 || sh < 4) return;
      void captureRegion(pageIdx, {
        x: sx,
        y: sy,
        w: sw,
        h: sh,
        displayW: r.width,
      });
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };

  if (!file || dims.length === 0) {
    return (
      <>
        <PdfTipBanner text={screenshot ? 'Drag a rectangle on any page to capture it.' : ''} />
        <div className="p-4 md:p-8">
          {!screenshot && busy && <PdfProcessingBanner message="Opening PDF locally…" />}
          <FileDropZone
            icon={BookOpen}
            title="Drop a PDF to read"
            hint="Renders on this device with pdf.js. Nothing is uploaded."
            accept=".pdf,application/pdf"
            onFiles={(files) => void load(files)}
          />
          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
        </div>
      </>
    );
  }

  return (
    <>
      <PdfTipBanner text={activeCapture ? 'Drag a rectangle on any page to capture it.' : ''} />
      <ToolActions>
        <Button
          variant={activeCapture ? 'primary' : 'ghost'}
          icon={Camera}
          aria-pressed={activeCapture}
          onClick={() => setCaptureMode((v) => !v)}
        >
          Capture
        </Button>
        <Button variant="ghost" icon={X} onClick={close} className="max-sm:hidden">
          Close
        </Button>
      </ToolActions>

      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-full min-h-0 flex-col">
          <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2">
            <IconButton
              icon={Minus}
              label="Zoom out"
              onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100))}
            />
            <span className="w-14 text-center font-mono text-sm font-bold">
              {Math.round(zoom * 100)}%
            </span>
            <IconButton
              icon={Plus}
              label="Zoom in"
              onClick={() => setZoom((z) => Math.min(4, Math.round((z + 0.25) * 100) / 100))}
            />
            <IconButton icon={Maximize2} label="Fit width" onClick={fitWidth} />
            <span className="mx-1 h-5 w-0.5 bg-[var(--line-soft)]" />
            <IconButton
              icon={ChevronUp}
              label="Previous page"
              onClick={() => jumpToPage(pageIndex - 1)}
            />
            <input
              className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 h-8 w-14 text-center font-mono"
              spellCheck={false}
              aria-label="Page number"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                const n = Number.parseInt(pageInput, 10);
                if (Number.isFinite(n)) jumpToPage(n - 1);
                else setPageInput(String(pageIndex + 1));
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const n = Number.parseInt(pageInput, 10);
                  if (Number.isFinite(n)) jumpToPage(n - 1);
                  else setPageInput(String(pageIndex + 1));
                }
              }}
            />
            <span className="text-sm text-secondary">/ {dims.length}</span>
            <IconButton
              icon={ChevronDown}
              label="Next page"
              onClick={() => jumpToPage(pageIndex + 1)}
            />
            <form className="ml-auto flex items-center gap-1.5" onSubmit={(e) => void handleSearch(e)}>
              <Search className="size-4 text-secondary" strokeWidth={2} aria-hidden="true" />
              <input
                className="field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50 h-8 w-44"
                spellCheck={false}
                id="pdf-search"
                aria-label="Search in document"
                placeholder="Search text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
              />
              <Button type="submit" variant="secondary">
                Find
              </Button>
            </form>
          </div>

          {error && (
            <div className="px-3 pt-3">
              <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            </div>
          )}

          <div className="flex min-h-0 flex-1">
            <div
              ref={scrollRef}
              onScroll={handleScroll}
              className="min-w-0 flex-1 overflow-auto bg-[var(--surface-2)] px-8 py-8"
            >
              <div className="flex flex-col gap-10">
                {dims.map((d, idx) => {
                  const rect = dragRect && dragRect.page === idx ? dragRect : null;
                  const left = rect ? Math.min(rect.x0, rect.x1) : 0;
                  const top = rect ? Math.min(rect.y0, rect.y1) : 0;
                  const width = rect ? Math.abs(rect.x1 - rect.x0) : 0;
                  const height = rect ? Math.abs(rect.y1 - rect.y0) : 0;
                  return (
                    <div
                      key={idx}
                      data-page={idx + 1}
                      data-page-index={idx}
                      ref={(el) => {
                        pageRefs.current[idx] = el;
                      }}
                      className={cn(
                        'relative mx-auto bg-white shadow-[4px_4px_0_var(--ink)] ring-2 ring-[var(--ink)]',
                        activeCapture && 'cursor-crosshair touch-none',
                      )}
                      style={{ width: d.w * zoom, height: d.h * zoom }}
                      onPointerDown={
                        activeCapture ? (e) => startCapture(e, idx) : undefined
                      }
                    >
                      {rendered[idx] && (
                        <img
                          alt={`Page ${idx + 1}`}
                          className="size-full select-none"
                          draggable={false}
                          src={rendered[idx]}
                        />
                      )}
                      {rect && (
                        <div
                          className="pointer-events-none absolute border-2 border-[var(--ink)] bg-[var(--cat)]/30"
                          style={{ left, top, width, height }}
                        />
                      )}
                      <span className="absolute -bottom-6 left-0 font-mono text-[11px] text-secondary">
                        {idx + 1}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}


function PdfPresentationLive() {
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array } | null>(null);
  const [total, setTotal] = useState(0);
  const [index, setIndex] = useState(0);
  const [slideUrl, setSlideUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const docRef = useRef<PDFDocumentProxy | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const urlRef = useRef<string | null>(null);
  const genRef = useRef(0);

  useToolStatus(
    file && total > 0
      ? `Slide ${index + 1} of ${total} · ← → to navigate · F for full screen`
      : 'Open a PDF',
  );

  useEffect(() => {
    return () => {
      genRef.current += 1;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = null;
      const doc = docRef.current;
      docRef.current = null;
      if (doc) void doc.cleanup();
    };
  }, []);

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const doc = await openPdfJsDocument(bytes);
      const previous = docRef.current;
      docRef.current = doc;
      if (previous) void previous.cleanup();
      setFile({ name: f.name, bytes });
      setTotal(doc.numPages);
      setIndex(0);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    genRef.current += 1;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    const doc = docRef.current;
    docRef.current = null;
    if (doc) void doc.cleanup();
    setFile(null);
    setTotal(0);
    setIndex(0);
    setSlideUrl(null);
    setError(null);
  };

  useEffect(() => {
    const doc = docRef.current;
    if (!file || !doc || total === 0) return;
    let cancelled = false;
    const generation = ++genRef.current;
    void (async () => {
      try {
        const page = await doc.getPage(index + 1);
        const viewport = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport }).promise;
        if (cancelled || generation !== genRef.current) return;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (!blob || cancelled || generation !== genRef.current) return;
        const url = URL.createObjectURL(blob);
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = url;
        setSlideUrl(url);
      } catch {
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, total, index]);

  const toggleFullscreen = () => {
    const el = containerRef.current;
    if (!el) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void el.requestFullscreen?.();
    }
  };

  useEffect(() => {
    if (!file || total === 0) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setIndex((i) => Math.min(total - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [file, total]);

  if (!file || total === 0) {
    return (
      <PdfDropStage
        icon={Presentation}
        title="Drop slides (PDF)"
        hint="Present full screen with the keyboard. Exported Keynote, PowerPoint and Google Slides PDFs work great."
        maxWidth="max-w-4xl"
        onFiles={load}
        below={
          <>
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && <PdfProcessingBanner message="Opening PDF locally…" />}
          </>
        }
      />
    );
  }

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={close}>
          Close
        </Button>
        <Button variant="primary" icon={Maximize} onClick={toggleFullscreen}>
          Full screen
        </Button>
      </ToolActions>

      <div ref={containerRef} className="flex h-full min-h-0 flex-col">
        <div className="relative flex min-h-0 flex-1 items-center justify-center bg-[#111]">
          {slideUrl && (
            <img
              alt={`Slide ${index + 1}`}
              className="max-h-full max-w-full object-contain"
              draggable={false}
              src={slideUrl}
            />
          )}
          <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-md border-2 border-[#111] bg-[#fffdf8] px-2 py-1 text-[#111] shadow-[3px_3px_0_#000] transition-opacity">
            <IconButton
              icon={ChevronLeft}
              label="Previous slide"
              disabled={index === 0}
              onClick={() => setIndex((i) => Math.max(0, i - 1))}
            />
            <span className="font-mono text-sm font-black">
              {index + 1} / {total}
            </span>
            <IconButton
              icon={ChevronRight}
              label="Next slide"
              disabled={index === total - 1}
              onClick={() => setIndex((i) => Math.min(total - 1, i + 1))}
            />
          </div>
        </div>
      </div>
    </>
  );
}


export const pdfInspectLiveTools: Record<string, ComponentType> = {
  'pdf-structure': () => <PdfInspectorLive initialTab="structure" />,
  'pdf-page-counter': () => <PdfInspectorLive initialTab="structure" />,
  'pdf-page-dimensions': () => <PdfInspectorLive initialTab="pages" />,
  'pdf-version': () => <PdfInspectorLive initialTab="version" />,
  'pdf-fonts': () => <PdfInspectorLive initialTab="fonts" />,
  'pdf-attachments': () => <PdfInspectorLive initialTab="attachments" />,
  'pdf-color-space': () => <PdfInspectorLive initialTab="media" />,
  'pdf-inspector': () => <PdfMetadataLive initialView="meta" />,
  'pdf-remove-metadata': () => <PdfMetadataLive initialView="strip" />,
  'pdf-size-analyzer': () => <PdfMetadataLive initialView="size" />,
  'pdf-compress': PdfCompressLive,
  'pdf-compare': PdfCompareLive,
  'pdf-viewer': () => <PdfReaderLive screenshot={false} />,
  'pdf-screenshot': () => <PdfReaderLive screenshot={true} />,
  'pdf-presentation': PdfPresentationLive,
};
