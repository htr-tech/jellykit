import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Download, EyeOff, Search, Trash2, X } from 'lucide-react';
import {
  Button,
  Checkbox,
  Field,
  IconButton,
  Input,
  SegmentedControl,
  ToolActions,
  toast,
  useToolStatus,
} from '../shared/kit';
import {
  PdfDropStage,
  PdfErrorBanner,
  PdfProcessingBanner,
  downloadBytes,
  pdfStem,
  readPdfFile,
} from './pdf-kit';
import { openPdfJsDocument } from '../../engines/pdf-shared';
import {
  exportSecureRedactedPdf,
  findTextRedactionMatches,
  type RedactionRect,
} from '../../engines/pdf-editor-studio';

type DpiChoice = '150' | '200' | '300';

interface RedactFile {
  name: string;
  bytes: Uint8Array;
}

export function PdfRedactLive() {
  const [file, setFile] = useState<RedactFile | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [pageIndex, setPageIndex] = useState(0);
  const [pageUrl, setPageUrl] = useState<string | null>(null);
  const [rects, setRects] = useState<RedactionRect[]>([]);
  const [query, setQuery] = useState('');
  const [dpi, setDpi] = useState<DpiChoice>('200');
  const [flattenAll, setFlattenAll] = useState(false);
  const [drag, setDrag] = useState<{ sx: number; sy: number; cx: number; cy: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const docRef = useRef<Awaited<ReturnType<typeof openPdfJsDocument>> | null>(null);
  const pageUrlRef = useRef<string | null>(null);

  const pageRects = rects.filter((r) => r.pageIndex === pageIndex);
  const touchedPages = new Set(rects.map((r) => r.pageIndex)).size;

  useToolStatus(
    file
      ? `${rects.length} redaction${rects.length === 1 ? '' : 's'} on ${touchedPages} page(s) · drag on the page to add`
      : 'Open a PDF',
  );

  useEffect(() => {
    return () => {
      if (pageUrlRef.current) URL.revokeObjectURL(pageUrlRef.current);
      const doc = docRef.current;
      docRef.current = null;
      if (doc) void doc.cleanup();
    };
  }, []);

  useEffect(() => {
    const doc = docRef.current;
    if (!file || !doc) return;
    let cancelled = false;
    setPageUrl(null);
    (async () => {
      try {
        const page = await doc.getPage(pageIndex + 1);
        const base = page.getViewport({ scale: 1 });
        const scale = Math.max(1, Math.min(2.2, 1400 / Math.max(1, base.width)));
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport }).promise;
        if (cancelled) return;
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
        if (cancelled || !blob) return;
        const url = URL.createObjectURL(blob);
        if (pageUrlRef.current) URL.revokeObjectURL(pageUrlRef.current);
        pageUrlRef.current = url;
        setPageUrl(url);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Unable to render this page.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, pageIndex]);

  const load = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setBusy(true);
    try {
      const bytes = await readPdfFile(f);
      const doc = await openPdfJsDocument(bytes.slice());
      if (docRef.current) void docRef.current.cleanup();
      docRef.current = doc;
      setFile({ name: f.name, bytes });
      setNumPages(doc.numPages);
      setPageIndex(0);
      setRects([]);
      setQuery('');
      setFlattenAll(false);
      setDpi('200');
      setDrag(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open PDF.');
    } finally {
      setBusy(false);
    }
  };

  const closeFile = () => {
    setFile(null);
    setNumPages(0);
    setPageIndex(0);
    setRects([]);
    setQuery('');
    setDrag(null);
    if (pageUrlRef.current) {
      URL.revokeObjectURL(pageUrlRef.current);
      pageUrlRef.current = null;
    }
    setPageUrl(null);
    const doc = docRef.current;
    docRef.current = null;
    if (doc) void doc.cleanup();
  };

  const markMatches = async () => {
    if (!file) return;
    const needle = query.trim();
    if (!needle) return;
    setError(null);
    setMarking(true);
    try {
      const found = await findTextRedactionMatches(file.bytes, needle, { color: 'black' });
      if (found.length) {
        setRects((prev) => {
          const existing = new Set(
            prev.map((r) => `${r.pageIndex}:${r.x.toFixed(3)}:${r.y.toFixed(3)}:${r.width.toFixed(3)}:${r.height.toFixed(3)}`),
          );
          const fresh = found.filter(
            (r) => !existing.has(`${r.pageIndex}:${r.x.toFixed(3)}:${r.y.toFixed(3)}:${r.width.toFixed(3)}:${r.height.toFixed(3)}`),
          );
          return fresh.length ? [...prev, ...fresh] : prev;
        });
        if (found[0]) setPageIndex((p) => (p < numPages ? p : 0));
        toast(`Marked ${found.length} match${found.length === 1 ? '' : 'es'} across ${new Set(found.map((r) => r.pageIndex)).size} page(s)`);
      } else {
        toast(`No matches for “${needle}” on any page`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Text search failed.');
    } finally {
      setMarking(false);
    }
  };

  const exportPdf = async () => {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const out = await exportSecureRedactedPdf(file.bytes, rects, {
        dpi: Number(dpi),
        rasterizeAllPages: flattenAll,
      });
      downloadBytes(out, `${pdfStem(file.name)}-redacted.pdf`, 'application/pdf');
      toast(
        rects.length || flattenAll
          ? 'Redacted PDF downloaded: covered pages were flattened into images'
          : 'Exported PDF downloaded with no redactions applied',
        'success',
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Redaction export failed.');
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={EyeOff}
        title="Drop a PDF to redact"
        hint="Black boxes are burned into the page, the hidden text is removed, not just covered."
        align="center"
        maxWidth={null}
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
        <IconButton
          icon={ArrowLeft}
          label="Previous page"
          disabled={pageIndex === 0}
          onClick={() => setPageIndex((p) => Math.max(0, p - 1))}
        />
        <span className="font-mono text-xs tabular-nums">
          {pageIndex + 1} / {numPages}
        </span>
        <IconButton
          icon={ArrowRight}
          label="Next page"
          disabled={pageIndex >= numPages - 1}
          onClick={() => setPageIndex((p) => Math.min(numPages - 1, p + 1))}
        />
        <Button variant="ghost" size="sm" icon={X} onClick={closeFile}>
          Close
        </Button>
        <Button
          variant="primary"
          size="sm"
          icon={Download}
          disabled={busy || (rects.length === 0 && !flattenAll)}
          onClick={() => void exportPdf()}
        >
          Export redacted PDF
        </Button>
      </ToolActions>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-auto">
          <div className="flex h-full min-h-0 justify-center overflow-auto bg-[var(--surface-2)] p-6">
            <div
              role="application"
              aria-label={`Page ${pageIndex + 1}. Drag to draw a redaction box.`}
              className="relative h-max w-full max-w-[860px] cursor-crosshair touch-none border border-[var(--edge)] bg-white shadow-[var(--sh)] select-none"
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                const r = e.currentTarget.getBoundingClientRect();
                const sx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
                const sy = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
                setDrag({ sx, sy, cx: sx, cy: sy });
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (!drag) return;
                const r = e.currentTarget.getBoundingClientRect();
                const cx = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
                const cy = Math.max(0, Math.min(1, (e.clientY - r.top) / r.height));
                setDrag({ ...drag, cx, cy });
              }}
              onPointerUp={() => {
                if (!drag) return;
                const x = Math.min(drag.sx, drag.cx);
                const y = Math.min(drag.sy, drag.cy);
                const width = Math.abs(drag.cx - drag.sx);
                const height = Math.abs(drag.cy - drag.sy);
                if (width > 0.005 && height > 0.005) {
                  setRects((prev) => [
                    ...prev,
                    {
                      id: `draw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                      pageIndex,
                      x,
                      y,
                      width,
                      height,
                      color: 'black',
                    },
                  ]);
                }
                setDrag(null);
              }}
              onPointerCancel={() => setDrag(null)}
            >
              {pageUrl ? (
                <img alt="" draggable={false} className="block w-full" src={pageUrl} />
              ) : (
                <div className="flex aspect-[595/842] w-full items-center justify-center text-xs font-semibold text-secondary">
                  Rendering page…
                </div>
              )}
              {pageRects.map((rect) => (
                <div
                  key={rect.id}
                  className="pointer-events-none absolute"
                  style={{
                    left: `${rect.x * 100}%`,
                    top: `${rect.y * 100}%`,
                    width: `${rect.width * 100}%`,
                    height: `${rect.height * 100}%`,
                    background: rect.color === 'white' ? '#ffffff' : '#000000',
                  }}
                />
              ))}
              {drag && (
                <div
                  className="pointer-events-none absolute border border-black bg-black/70"
                  style={{
                    left: `${Math.min(drag.sx, drag.cx) * 100}%`,
                    top: `${Math.min(drag.sy, drag.cy) * 100}%`,
                    width: `${Math.abs(drag.cx - drag.sx) * 100}%`,
                    height: `${Math.abs(drag.cy - drag.sy) * 100}%`,
                  }}
                />
              )}
            </div>
          </div>
        </div>

        <aside
          aria-label="Redact"
          className="shrink-0 overflow-y-auto border-l border-[var(--edge)] bg-[var(--surface)]"
          style={{ width: 288 }}
        >
          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="label">Find &amp; redact</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              <div className="flex gap-2">
                <Input
                  aria-label="Text to redact"
                  placeholder="Name, email, account no."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void markMatches();
                  }}
                />
                <Button variant="secondary" size="sm" icon={Search} disabled={marking} onClick={() => void markMatches()}>
                  Mark
                </Button>
              </div>
              <p className="text-2xs text-secondary">
                Marks the whole text run containing the match. Always review the result.
              </p>
            </div>
          </section>

          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="label">This page · {pageRects.length}</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              {pageRects.length ? (
                <ul className="flex flex-col gap-1.5">
                  {pageRects.map((rect, i) => (
                    <li key={rect.id} className="flex items-center gap-2 text-xs">
                      <span className="min-w-0 flex-1 truncate font-mono">
                        Box {i + 1} · {Math.round(rect.width * 100)}×{Math.round(rect.height * 100)}%
                      </span>
                      {rect.label ? <span className="max-w-[84px] truncate text-muted">{rect.label}</span> : null}
                      <button
                        type="button"
                        aria-label={`Remove box ${i + 1}`}
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded text-secondary hover:bg-hover hover:text-primary"
                        onClick={() => setRects((prev) => prev.filter((r) => r.id !== rect.id))}
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs">Drag on the page to cover something.</p>
              )}
              {rects.length > 0 && (
                <Button variant="ghost" size="xs" icon={Trash2} className="self-start" onClick={() => setRects([])}>
                  Clear all redactions
                </Button>
              )}
            </div>
          </section>

          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="label">Export</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              <Field label="Resolution of redacted pages">
                {() => (
                  <SegmentedControl<DpiChoice>
                    label="Resolution"
                    size="xs"
                    value={dpi}
                    onChange={setDpi}
                    options={[
                      { value: '150', label: '150 DPI' },
                      { value: '200', label: '200' },
                      { value: '300', label: '300' },
                    ]}
                    className="w-full"
                  />
                )}
              </Field>
              <Checkbox
                label="Flatten every page (removes all text, links and hidden data)"
                checked={flattenAll}
                onChange={setFlattenAll}
              />
              <p className="text-2xs text-secondary">
                Redacted pages become images: their text can’t be selected or searched afterwards. Metadata is removed.
              </p>
              <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
              {busy && <PdfProcessingBanner message="Building redacted PDF…" />}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
