import { useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import {
  ArrowDownToLine,
  ArrowDownUp,
  ArrowUpToLine,
  ChevronRight,
  Copy,
  Download,
  FilePlus2,
  FileStack,
  FileX2,
  PencilLine,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  SquareDashed,
  Trash2,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button, ColorInput, Field, IconButton, Input, Slider, Switch, ToolActions, cn, toast, useToolStatus } from '../shared/kit';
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
import { renderPdfThumbnails } from '../../engines/pdf-assembly';
import { applyWatermarkToPdf } from '../../engines/pdf-editor-studio';
import { convertImagesToPdf } from '../../engines/pdf-convert';
import { PdfEditorLive } from './pdf-editor-live';

interface StudioPage {
  id: string;
  docId: string | null;
  sourceIndex: number | null;
  rotation: number;
  width: number;
  height: number;
  dataUrl: string;
}

interface StudioDoc {
  id: string;
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

const TIPS: Record<string, string | undefined> = {
  'pdf-studio': undefined,
  'pdf-delete-pages': 'Select pages (Shift-click for a range), press Delete, then Export PDF.',
  'pdf-reorder': 'Drag pages to reorder them, or select pages and press Alt+← / Alt+→.',
  'pdf-rotate': 'Select pages and press R to rotate right or Shift+R to rotate left.',
  'pdf-duplicate': 'Select pages and press ⌘D / Ctrl+D to duplicate them.',
  'pdf-reverse': 'Choose Reverse in the panel, it reverses all pages, or only the selected ones.',
  'pdf-organizer': 'Drag to reorder. Select pages to rotate, duplicate, delete or extract them.',
  'pdf-annotate': 'Double-click a page to open it. Use the tool rail to highlight, draw or add text.',
  'pdf-sign': 'Open a page, choose Signature in the tool rail, then drag it into place.',
};

function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

interface StudioWatermark {
  text: string;
  color: string;
  fontSize: number;
  opacity: number;
  angle: number;
  pageRange: string;
}

async function assemblePages(docs: StudioDoc[], pages: StudioPage[], watermark?: StudioWatermark): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  const loaded = new Map<string, PDFDocument>();
  for (const doc of docs) loaded.set(doc.id, await PDFDocument.load(doc.bytes, { ignoreEncryption: true }));
  for (const p of pages) {
    if (p.sourceIndex === null || !p.docId) {
      out.addPage([p.width || 595.28, p.height || 841.89]);
      continue;
    }
    const src = loaded.get(p.docId);
    if (!src) continue;
    const [copied] = await out.copyPages(src, [p.sourceIndex]);
    if (p.rotation) {
      const current = copied.getRotation().angle;
      copied.setRotation(degrees((((current + p.rotation) % 360) + 360) % 360));
    }
    out.addPage(copied);
  }
  if (out.getPageCount() === 0) throw new Error('Add at least one page.');
  let bytes = await out.save();
  if (watermark?.text.trim()) {
    bytes = await applyWatermarkToPdf(bytes, {
      text: watermark.text.trim(),
      color: watermark.color,
      fontSize: watermark.fontSize,
      opacity: watermark.opacity,
      angle: watermark.angle,
      pageRange: watermark.pageRange,
    });
  }
  return bytes;
}

export function PdfStudioGridLive({ slug }: { slug: string }) {
  const tip = TIPS[slug];
  const [docs, setDocs] = useState<StudioDoc[]>([]);
  const [pages, setPages] = useState<StudioPage[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [undoStack, setUndoStack] = useState<StudioPage[][]>([]);
  const [redoStack, setRedoStack] = useState<StudioPage[][]>([]);
  const [thumbSize, setThumbSize] = useState(150);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [watermarkOpen, setWatermarkOpen] = useState(false);
  const [watermarkEnabled, setWatermarkEnabled] = useState(false);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [watermarkColor, setWatermarkColor] = useState('#d03030');
  const [watermarkSize, setWatermarkSize] = useState(64);
  const [watermarkOpacity, setWatermarkOpacity] = useState(18);
  const [watermarkAngle, setWatermarkAngle] = useState(-35);
  const [watermarkPages, setWatermarkPages] = useState('all');
  const [editing, setEditing] = useState<{ name: string; bytes: Uint8Array; pageIndex?: number } | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  const lastClickedRef = useRef<number>(-1);
  const dragIdRef = useRef<string | null>(null);
  const [dropTarget, setDropTarget] = useState<number | null>(null);

  useToolStatus(
    pages.length
      ? `${pages.length} page${pages.length === 1 ? '' : 's'}${selected.size ? ` · ${selected.size} selected` : ''}`
      : 'Open a PDF to organize, annotate or sign',
  );

  const resetAll = () => {
    setDocs([]);
    setPages([]);
    setSelected(new Set());
    setUndoStack([]);
    setRedoStack([]);
    setError(null);
    setWatermarkOpen(false);
  };

  const commit = (next: StudioPage[], nextSelected?: Set<string>) => {
    if (next === pages) return;
    setUndoStack((s) => [...s, pages]);
    setRedoStack([]);
    setPages(next);
    if (nextSelected) setSelected(nextSelected);
    else {
      const valid = new Set(next.map((p) => p.id));
      setSelected((prev) => new Set([...prev].filter((id) => valid.has(id))));
    }
  };

  const loadFiles = async (files: File[]) => {
    if (!files.length) return;
    setError(null);
    setBusy(true);
    let activeName = files[0].name;
    try {
      const freshDocs: StudioDoc[] = [];
      const freshPages: StudioPage[] = [];
      for (const file of files) {
        activeName = file.name;
        let bytes: Uint8Array;
        const isImage = /^image\//i.test(file.type) || /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name);
        if (isImage) {
          const raw = await file.arrayBuffer();
          const converted = await convertImagesToPdf(
            [{ name: file.name, bytes: new Uint8Array(raw), mime: file.type }],
            { pageSize: 'fit', orientation: 'auto', marginPt: 0 },
          );
          bytes = converted.pdfBytes;
        } else {
          bytes = await readPdfFile(file);
        }
        const pdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
        const pageCount = pdf.getPageCount();
        const thumbs = await renderPdfThumbnails(bytes, { maxPages: 240, targetWidth: 320 });
        const docId = newId('doc');
        freshDocs.push({ id: docId, name: file.name, bytes, pageCount });
        for (let i = 0; i < pageCount; i++) {
          const t = thumbs[i];
          freshPages.push({
            id: newId('page'),
            docId,
            sourceIndex: i,
            rotation: 0,
            width: t?.width ?? 595,
            height: t?.height ?? 842,
            dataUrl: t?.dataUrl ?? '',
          });
        }
      }
      if (freshPages.length) {
        setDocs((prev) => [...prev, ...freshDocs]);
        if (pages.length === 0) {
          setPages(freshPages);
          setUndoStack([]);
          setRedoStack([]);
          setSelected(new Set());
        } else {
          commit([...pages, ...freshPages]);
        }
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Unable to open these files.';
      setError(`“${activeName}” could not be opened. ${raw}`);
    } finally {
      setBusy(false);
    }
  };

  const selectedPages = pages.filter((p) => selected.has(p.id));
  const hasSelection = selectedPages.length > 0;

  const applyRotate = (delta: number) => {
    if (!hasSelection) return;
    commit(
      pages.map((p) => (selected.has(p.id) ? { ...p, rotation: (((p.rotation + delta) % 360) + 360) % 360 } : p)),
    );
  };

  const duplicateSelected = () => {
    if (!hasSelection) return;
    const lastIndex = pages.reduce((acc, p, i) => (selected.has(p.id) ? i : acc), -1);
    const copies = selectedPages.map((p) => ({ ...p, id: newId('page') }));
    const next = [...pages.slice(0, lastIndex + 1), ...copies, ...pages.slice(lastIndex + 1)];
    commit(next, new Set(copies.map((p) => p.id)));
  };

  const deleteSelected = () => {
    if (!hasSelection) return;
    const remaining = pages.filter((p) => !selected.has(p.id));
    if (remaining.length === 0) {
      toast('Keep at least one page in the document', 'error');
      return;
    }
    commit(remaining, new Set());
  };

  const moveSelected = (edge: 'start' | 'end') => {
    if (!hasSelection) return;
    const picked = pages.filter((p) => selected.has(p.id));
    const rest = pages.filter((p) => !selected.has(p.id));
    commit(edge === 'start' ? [...picked, ...rest] : [...rest, ...picked]);
  };

  const reversePages = () => {
    if (pages.length < 2) return;
    if (hasSelection) {
      const idxs = pages.map((p, i) => (selected.has(p.id) ? i : -1)).filter((i) => i >= 0);
      const next = pages.slice();
      for (let a = 0, b = idxs.length - 1; a < b; a++, b--) {
        const ia = idxs[a];
        const ib = idxs[b];
        [next[ia], next[ib]] = [next[ib], next[ia]];
      }
      commit(next);
    } else {
      commit(pages.slice().reverse());
    }
  };

  const insertBlank = () => {
    const anchor = pages.reduce((acc, p, i) => (selected.has(p.id) ? i : acc), pages.length - 1);
    const blank: StudioPage = {
      id: newId('page'),
      docId: null,
      sourceIndex: null,
      rotation: 0,
      width: 595,
      height: 842,
      dataUrl: '',
    };
    const next = [...pages];
    next.splice(anchor + 1, 0, blank);
    commit(next);
  };

  const extractSelected = async () => {
    if (!hasSelection) return;
    setBusy(true);
    setError(null);
    try {
      const bytes = await assemblePages(docs, selectedPages);
      downloadBytes(bytes, `${pdfStem(docs[0]?.name ?? 'document')}-pages.pdf`, 'application/pdf');
      toast(`Extracted ${selectedPages.length} page${selectedPages.length === 1 ? '' : 's'}`, 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to extract pages.');
    } finally {
      setBusy(false);
    }
  };

  const exportPdf = async () => {
    if (!pages.length) return;
    setBusy(true);
    setError(null);
    try {
      const hex = /^#[0-9a-f]{6}$/i.test(watermarkColor.trim())
        ? watermarkColor.trim()
        : /^#[0-9a-f]{3}$/i.test(watermarkColor.trim())
          ? `#${watermarkColor.trim().slice(1).split('').map((c) => c + c).join('')}`
          : '#d03030';
      const bytes = await assemblePages(
        docs,
        pages,
        watermarkEnabled
          ? {
              text: watermarkText,
              color: hex,
              fontSize: watermarkSize,
              opacity: Math.max(0.05, Math.min(1, watermarkOpacity / 100)),
              angle: watermarkAngle,
              pageRange: watermarkPages,
            }
          : undefined,
      );
      downloadBytes(bytes, `${pdfStem(docs[0]?.name ?? 'document')}-edited.pdf`, 'application/pdf');
      toast('PDF downloaded', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to export this PDF.');
    } finally {
      setBusy(false);
    }
  };

  const undo = () => {
    if (!undoStack.length) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, pages]);
    setPages(prev);
    const valid = new Set(prev.map((p) => p.id));
    setSelected((cur) => new Set([...cur].filter((id) => valid.has(id))));
  };

  const redo = () => {
    if (!redoStack.length) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, pages]);
    setPages(next);
  };

  const openEditor = (page: StudioPage) => {
    const pageIdx = pages.findIndex((p) => p.id === page.id);
    const doc = page.docId ? docs.find((d) => d.id === page.docId) : undefined;
    if (doc) {
      setEditing({
        name: doc.name,
        bytes: doc.bytes,
        pageIndex: page.sourceIndex !== null ? page.sourceIndex : pageIdx,
      });
    } else {
      const blankDoc = PDFDocument.create();
      void blankDoc.then(async (pdf) => {
        pdf.addPage([page.width || 595.28, page.height || 841.89]);
        const bytes = await pdf.save();
        setEditing({ name: 'blank.pdf', bytes, pageIndex: 0 });
      });
    }
  };

  const selectPage = (index: number, e?: { shiftKey?: boolean; ctrlKey?: boolean; metaKey?: boolean }) => {
    const page = pages[index];
    if (!page) return;
    const next = new Set(selected);
    if (e?.shiftKey && lastClickedRef.current >= 0) {
      const a = Math.min(lastClickedRef.current, index);
      const b = Math.max(lastClickedRef.current, index);
      for (let i = a; i <= b; i++) next.add(pages[i].id);
    } else if (e?.ctrlKey || e?.metaKey) {
      if (next.has(page.id)) next.delete(page.id);
      else next.add(page.id);
    } else {
      next.clear();
      next.add(page.id);
    }
    lastClickedRef.current = index;
    setSelected(next);
  };

  const removePageById = (id: string) => {
    if (pages.length <= 1) {
      toast('Keep at least one page in the document', 'error');
      return;
    }
    commit(pages.filter((p) => p.id !== id), new Set([...selected].filter((s) => s !== id)));
  };

  const duplicatePageById = (id: string) => {
    const idx = pages.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const copy = { ...pages[idx], id: newId('page') };
    const next = [...pages.slice(0, idx + 1), copy, ...pages.slice(idx + 1)];
    commit(next, new Set([copy.id]));
  };

  const rotatePageById = (id: string) => {
    commit(pages.map((p) => (p.id === id ? { ...p, rotation: (((p.rotation + 90) % 360) + 360) % 360 } : p)));
  };

  const movePage = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= pages.length || to >= pages.length) return;
    const next = pages.slice();
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    commit(next);
  };

  const onGridKeyDown = (e: KeyboardEvent<HTMLDivElement>, index: number) => {
    const page = pages[index];
    if (!page) return;
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      e.preventDefault();
      if (selected.has(page.id)) moveSelected(e.key === 'ArrowLeft' ? 'start' : 'end');
      else movePage(index, index + (e.key === 'ArrowLeft' ? -1 : 1));
      return;
    }
    if (e.key === ' ' || e.key === 'Spacebar') {
      e.preventDefault();
      selectPage(index, { ctrlKey: true });
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      openEditor(page);
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const nextIndex = Math.max(0, Math.min(pages.length - 1, index + (e.key === 'ArrowRight' ? 1 : -1)));
      const el = document.querySelector<HTMLElement>(`[data-studio-page="${nextIndex}"]`);
      el?.focus();
    }
  };

  useEffect(() => {
    if (!pages.length || editing) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        duplicateSelected();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) {
        e.preventDefault();
        redo();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'r') {
        if (!hasSelection) return;
        e.preventDefault();
        applyRotate(e.shiftKey ? -90 : 90);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (editing) {
    return (
      <PdfEditorLive
        initial={{ name: editing.name, bytes: editing.bytes, pageIndex: editing.pageIndex }}
        onExit={() => setEditing(null)}
      />
    );
  }

  if (!pages.length) {
    return (
      <>
        <input
          type="file"
          accept=".pdf,application/pdf,image/*"
          multiple
          className="hidden"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const list = Array.from(e.target.files ?? []);
            if (list.length) void loadFiles(list);
            e.target.value = '';
          }}
        />
        <PdfDropStage
          icon={FileStack}
          title="Drop PDFs or images"
          hint="Reorder, rotate, delete, merge, annotate, sign and watermark, all in this browser"
          accept=".pdf,application/pdf,image/*"
          multiple
          chooseLabel="Choose files"
          align="center"
          centerGap={4}
          maxWidth="w-full max-w-xl"
          tip={tip}
          onFiles={(list) => void loadFiles(list)}
          below={
            <>
              <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
              {busy && <PdfProcessingBanner message="Opening files…" />}
            </>
          }
        />
      </>
    );
  }

  const canUndo = undoStack.length > 0;
  const canRedo = redoStack.length > 0;

  return (
    <>
      {tip && <PdfTipBanner text={tip} />}
      <ToolActions>
        <IconButton icon={Undo2} label="Undo" onClick={undo} />
        <IconButton icon={Redo2} label="Redo" onClick={redo} disabled={!canRedo} />
        <IconButton
          icon={ZoomOut}
          label="Smaller thumbnails"
          className="max-sm:hidden"
          disabled={thumbSize <= 90}
          onClick={() => setThumbSize((s) => Math.max(90, s - 20))}
        />
        <IconButton
          icon={ZoomIn}
          label="Larger thumbnails"
          className="max-sm:hidden"
          disabled={thumbSize >= 230}
          onClick={() => setThumbSize((s) => Math.min(230, s + 20))}
        />
        <Button variant="ghost" icon={FileX2} className="max-sm:hidden" onClick={resetAll}>
          <span className="max-md:hidden">Close</span>
        </Button>
        <Button variant="primary" icon={Download} disabled={busy} onClick={() => void exportPdf()}>
          Export PDF
        </Button>
      </ToolActions>

      <div className="flex min-h-0 flex-1">
        <div className="relative min-w-0 flex-1 overflow-auto">
          <input
            ref={addInputRef}
            type="file"
            accept=".pdf,application/pdf,image/*"
            multiple
            className="hidden"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const list = Array.from(e.target.files ?? []);
              if (list.length) void loadFiles(list);
              e.target.value = '';
            }}
          />
          <div className="min-h-full">
            <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
            {busy && (
              <div className="p-4">
                <PdfProcessingBanner message="Processing PDF locally…" />
              </div>
            )}
            <div
              role="listbox"
              aria-multiselectable="true"
              aria-label="Pages. Arrow keys move, Space selects, Enter opens the annotation editor, Alt+Arrow reorders."
              className="grid gap-x-4 gap-y-5 p-5"
              style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(158px, 1fr))' }}
            >
              {pages.map((page, index) => {
                const isSelected = selected.has(page.id);
                const swap = page.rotation % 180 === 90;
                const aspect = swap
                  ? page.width / Math.max(1, page.height)
                  : page.height / Math.max(1, page.width);
                const h = swap ? thumbSize / Math.max(0.1, aspect) : thumbSize * aspect;
                const thumbH = swap ? thumbSize * (page.width / Math.max(1, page.height)) : h;
                return (
                  <div
                    key={page.id}
                    role="option"
                    aria-selected={isSelected}
                    aria-label={`Page ${index + 1}`}
                    tabIndex={index === 0 ? 0 : -1}
                    draggable
                    data-studio-page={index}
                    onKeyDown={(e) => onGridKeyDown(e, index)}
                    onClick={(e) => selectPage(index, e)}
                    onDoubleClick={() => openEditor(page)}
                    onDragStart={(e) => {
                      dragIdRef.current = page.id;
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      if (dragIdRef.current) {
                        e.preventDefault();
                        setDropTarget(index);
                      }
                    }}
                    onDragLeave={() => setDropTarget((cur) => (cur === index ? null : cur))}
                    onDrop={(e: DragEvent) => {
                      e.preventDefault();
                      const id = dragIdRef.current;
                      dragIdRef.current = null;
                      setDropTarget(null);
                      if (!id) return;
                      const from = pages.findIndex((p) => p.id === id);
                      if (from >= 0 && from !== index) movePage(from, index);
                    }}
                    className={cn(
                      'group relative flex cursor-pointer flex-col items-center gap-2 rounded-lg p-2 outline-none focus-visible:ring-2 focus-visible:ring-accent hover:bg-hover/60',
                      isSelected && 'bg-[var(--cat-tint)] ring-2 ring-[var(--cat)]',
                      dropTarget === index && 'ring-2 ring-accent',
                    )}
                  >
                    <div className="relative rounded-sm ring-1 ring-black/20">
                      <div
                        className="flex items-center justify-center overflow-hidden bg-white shadow-sm"
                        style={{ width: thumbSize, height: thumbH }}
                      >
                        {page.dataUrl ? (
                          <img
                            alt=""
                            className="size-full object-contain"
                            draggable={false}
                            src={page.dataUrl}
                            style={{ transform: page.rotation ? `rotate(${page.rotation}deg)` : undefined }}
                          />
                        ) : null}
                      </div>
                    </div>
                    <div className="relative flex w-full items-center justify-center gap-1 text-xs">
                      <span className="text-secondary">{index + 1}</span>
                      <button
                        type="button"
                        tabIndex={-1}
                        aria-label={`Annotate page ${index + 1}`}
                        className="absolute right-0 rounded p-0.5 text-muted opacity-0 group-hover:opacity-100 hover:text-primary"
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditor(page);
                        }}
                      >
                        <PencilLine className="size-3.5" strokeWidth={2.25} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <aside
          aria-label="Pages"
          className="shrink-0 overflow-y-auto border-l border-[var(--edge)] bg-[var(--surface)]"
          style={{ width: 288 }}
        >
          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="label">
                {selected.size
                  ? `${selected.size} page${selected.size === 1 ? '' : 's'} selected`
                  : 'Pages'}
              </h3>
            </div>
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-1.5">
                <Button variant="secondary" size="sm" icon={RotateCcw} disabled={!hasSelection} onClick={() => applyRotate(-90)}>
                  Rotate left
                </Button>
                <Button variant="secondary" size="sm" icon={RotateCw} disabled={!hasSelection} onClick={() => applyRotate(90)}>
                  Rotate right
                </Button>
                <Button variant="secondary" size="sm" icon={Copy} disabled={!hasSelection} onClick={duplicateSelected}>
                  Duplicate
                </Button>
                <Button variant="secondary" size="sm" icon={Trash2} disabled={!hasSelection} onClick={deleteSelected}>
                  Delete
                </Button>
                <Button variant="secondary" size="sm" icon={ArrowUpToLine} disabled={!hasSelection} onClick={() => moveSelected('start')}>
                  Move to start
                </Button>
                <Button variant="secondary" size="sm" icon={ArrowDownToLine} disabled={!hasSelection} onClick={() => moveSelected('end')}>
                  Move to end
                </Button>
                <Button variant="secondary" size="sm" icon={ArrowDownUp} onClick={reversePages}>
                  Reverse
                </Button>
                <Button variant="secondary" size="sm" icon={SquareDashed} onClick={insertBlank}>
                  Blank page
                </Button>
              </div>
              <Button variant="secondary" size="sm" icon={Scissors} disabled={!hasSelection || busy} onClick={() => void extractSelected()}>
                Extract selected to new PDF
              </Button>
              <div className="flex gap-1.5 text-xs">
                <button
                  type="button"
                  className="text-accent hover:underline"
                  onClick={() => setSelected(new Set(pages.map((p) => p.id)))}
                >
                  Select all
                </button>
                <span className="text-muted">·</span>
                <button type="button" className="text-accent hover:underline" onClick={() => setSelected(new Set())}>
                  Select none
                </button>
              </div>
              <p className="text-2xs text-muted">Drag pages to reorder. Double-click a page to annotate or sign it.</p>
            </div>
          </section>

          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="flex items-center justify-between">
              <button
                type="button"
                aria-expanded={watermarkOpen}
                className="label -ml-1 flex items-center gap-1 rounded px-1 hover:bg-hover"
                onClick={() => setWatermarkOpen((v) => !v)}
              >
                <ChevronRight className={cn('size-3.5 transition-transform', watermarkOpen && 'rotate-90')} strokeWidth={3} aria-hidden="true" />
                Watermark
              </button>
            </div>
            {watermarkOpen && (
              <div className="flex flex-col gap-2.5">
                <Switch label="Add text watermark" checked={watermarkEnabled} onChange={setWatermarkEnabled} />
                {watermarkEnabled && (
                  <>
                    <Field label="Text">{(id) => <Input id={id} value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} />}</Field>
                    <Field label="Color">
                      {() => <ColorInput label="Watermark color" value={watermarkColor} onChange={setWatermarkColor} />}
                    </Field>
                    <Slider label="Size" value={watermarkSize} min={12} max={160} step={1} onChange={setWatermarkSize} format={(v) => `${v}pt`} />
                    <Slider label="Opacity" value={watermarkOpacity} min={5} max={100} step={1} onChange={setWatermarkOpacity} format={(v) => `${v}%`} />
                    <Slider label="Angle" value={watermarkAngle} min={-90} max={90} step={1} onChange={setWatermarkAngle} format={(v) => `${v}°`} />
                    <Field label="Pages" hint="“all” or ranges like 1-3, 5">
                      {(id) => <Input id={id} value={watermarkPages} onChange={(e) => setWatermarkPages(e.target.value)} />}
                    </Field>
                    <p className="text-2xs text-muted">Applied when exporting. Latin characters only for watermarks.</p>
                  </>
                )}
              </div>
            )}
          </section>

          <section className="border-b border-[var(--edge)] px-4 py-4 last:border-b-0">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="label">Documents</h3>
            </div>
            <div className="flex flex-col gap-2.5">
              <ul className="flex flex-col gap-1 text-xs">
                {docs.map((doc) => (
                  <li key={doc.id} className="flex justify-between gap-2">
                    <span className="truncate text-secondary">{doc.name}</span>
                    <span className="shrink-0 text-muted">
                      {doc.pageCount} p · {formatBytes(doc.bytes.byteLength)}
                    </span>
                  </li>
                ))}
              </ul>
              <Button variant="secondary" size="sm" icon={FilePlus2} onClick={() => addInputRef.current?.click()}>
                Add PDFs or images
              </Button>
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
