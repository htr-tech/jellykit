import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Clock, Loader2, Search, Waypoints } from 'lucide-react';
import { toolBySlug, categoryById, tools as allTools } from '../data/catalog';
import {
  liveCategoryHref,
  liveCategoryName,
  liveRelatedTools,
  liveToolHref,
} from '../data/live';
import { useStore, addRecent } from '../lib/store';
import { takePendingFile } from '../lib/pending';
import { CatIcon, LiveIcon } from '../components/Icon';
import categoryPages from '../data/categoryPages.json';

const toolIconMap: Record<string, string> = {};
for (const page of Object.values(categoryPages as Record<string, { tools?: Array<{ slug: string; icon?: string }> }>)) {
  for (const t of page.tools ?? []) {
    if (t.slug && t.icon && !toolIconMap[t.slug]) toolIconMap[t.slug] = t.icon;
  }
}
import { FavoriteButton } from '../components/ToolCard';
import { ToolShellContext, type ToolStatusTone } from '../components/shell/ToolShell';
import { toolComponents } from '../tools/registry';
import { liveToolSlugs } from '../tools/shared';

export default function ToolPage({ onSearch }: { onSearch: () => void }) {
  const { slug = '' } = useParams();
  return <ToolPageInner key={slug} slug={slug} onSearch={onSearch} />;
}

function ToolPageInner({ slug, onSearch }: { slug: string; onSearch: () => void }) {
  const tool = toolBySlug[slug];
  const category = tool ? categoryById[tool.cat] : undefined;
  useStore();
  const [relatedOpen, setRelatedOpen] = useState(false);
  const relatedBtnRef = useRef<HTMLButtonElement | null>(null);
  const [relatedPos, setRelatedPos] = useState<{ top: number; left: number } | null>(null);
  const [localOpen, setLocalOpen] = useState(false);
  const [hasPending, setHasPending] = useState(false);
  const [initialFile, setInitialFile] = useState<File | null>(null);
  const [status, setStatusState] = useState<{ text: string; tone: ToolStatusTone }>({
    text: 'Ready',
    tone: 'idle',
  });
  const [headerActions, setHeaderActionsState] = useState<ReactNode>(null);

  useEffect(() => {
    if (tool) addRecent(tool.slug, tool.name, tool.cat);
    const f = takePendingFile();
      if (f) setInitialFile(f);
  }, [tool?.slug]);

const EXACT_FILE_PROP_SLUGS = new Set([
  'pdf-color-space', 'docx-to-pdf', 'pptx-to-pdf', 'xlsx-to-pdf',
]);
useEffect(() => {
  if (!initialFile || !tool) return;
  if (tool.cat === 'images' || tool.cat === 'media' || EXACT_FILE_PROP_SLUGS.has(tool.slug)) return;
  let tries = 0;
  let timer: ReturnType<typeof setTimeout>;
  const tryInject = () => {
    const root = document.querySelector('main .anim-workspace');
    const inputs = root ? Array.from(root.querySelectorAll<HTMLInputElement>('input[type="file"]')) : [];
    const input = inputs.find((el) => {
      if ((el as unknown as { webkitdirectory?: boolean }).webkitdirectory === true) return false;
      const accept = (el.getAttribute('accept') || '').toLowerCase();
      if (!accept) return true;
      const ext = initialFile.name.includes('.') ? '.' + initialFile.name.split('.').pop()!.toLowerCase() : '';
      return accept.split(',').some((a) => a.trim() === initialFile.type.toLowerCase() || (ext && a.trim() === ext));
    }) || inputs.find((el) => (el as unknown as { webkitdirectory?: boolean }).webkitdirectory !== true);
    if (input) {
      const dt = new DataTransfer();
      dt.items.add(initialFile);
      Object.defineProperty(input, 'files', { value: dt.files, configurable: true });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if (++tries < 12) timer = setTimeout(tryInject, 100);
  };
  timer = setTimeout(tryInject, 180);
  return () => clearTimeout(timer);
}, [initialFile, tool?.slug]);

  useEffect(() => {
    if (!tool) return;
    document.title = `${tool.name} | Jellykit`;
    return () => {
      document.title = 'Jellykit';
    };
  }, [tool?.slug, tool?.name]);

  useEffect(() => {
    if (!relatedOpen || !relatedBtnRef.current) return;
    const r = relatedBtnRef.current.getBoundingClientRect();
    setRelatedPos({ top: r.bottom + 8, left: r.left });
  }, [relatedOpen]);


  const setStatus = useCallback((text: string, tone: ToolStatusTone = 'idle') => {
    setStatusState({ text, tone });
  }, []);
  const setStatusText = useCallback((text: string) => {
    setStatusState({ text, tone: 'idle' });
  }, []);
  const setHeaderActions = useCallback((actions: ReactNode) => {
    setHeaderActionsState(actions);
  }, []);

  const actionsSlotRef = useRef<HTMLDivElement>(null);
  const tipSlotRef = useRef<HTMLDivElement>(null);
  const shellValue = useMemo(
    () => ({ setStatusText, setHeaderActions, setStatus, actionsSlotRef, tipSlotRef, tool: { id: slug, name: tool?.name, cat: tool?.cat } }),
    [setStatusText, setHeaderActions, setStatus, slug, tool?.name, tool?.cat],
  );

  const related = useMemo(() => {
    if (!tool) return [];
    return liveRelatedTools(tool, 6);
  }, [tool]);

  if (!tool || !category) return <Navigate to="/404" replace />;
  const Component = toolComponents[tool.slug];
  const implementedCount = allTools.filter((t) => toolComponents[t.slug]).length;
  const isLive = liveToolSlugs.has(tool.slug);

  const header = (
    <header className="relative z-10 flex h-[var(--header-height)] shrink-0 items-center gap-2 border-b border-[var(--edge)] bg-[var(--surface)] px-2 md:px-4">
      <Link
        to={liveCategoryHref(tool.cat)}
        aria-label={`Back to ${category.name}`}
        className="flex size-9 items-center justify-center rounded-md hover:bg-hover md:hidden"
      >
        <ArrowLeft className="size-5" strokeWidth={2.5} />
      </Link>
      <div className="flex min-w-0 items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-[6px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111] max-md:hidden"
        >
          {toolIconMap[tool.slug] ? (
            <LiveIcon name={toolIconMap[tool.slug]} className="size-5" />
          ) : (
            <CatIcon cat={tool.cat} className="size-5" />
          )}
        </span>
        <div className="min-w-0">
          <nav aria-label="Breadcrumb" className="max-md:hidden">
            <Link
              className="label hover:underline hover:decoration-2 hover:underline-offset-2"
              to={liveCategoryHref(tool.cat)}
            >
              {category.name}
            </Link>
          </nav>
          <h1 className="truncate text-[17px] leading-tight font-bold tracking-[-0.02em]">{tool.name}</h1>
        </div>
        <FavoriteButton slug={tool.slug} />
        <div className="relative">
          <button
            ref={relatedBtnRef}
            type="button"
            aria-expanded={relatedOpen}
            aria-label="Related tools"
            onClick={() => setRelatedOpen((v) => !v)}
            className={[
              'flex h-8 items-center gap-1.5 rounded-md border-2 px-2 text-[11px] font-bold transition-colors',
              relatedOpen
                ? 'border-[var(--edge)] bg-[var(--ink)] text-[var(--paper)]'
                : 'border-transparent hover:border-[var(--edge)]',
            ].join(' ')}
          >
            <Waypoints className="size-4" strokeWidth={2.5} aria-hidden="true" />
            <span className="max-lg:hidden">Related</span>
          </button>
          {relatedOpen && relatedPos && createPortal(
            <>
              <div className="fixed inset-0 z-30" onClick={() => setRelatedOpen(false)} />
              <div
                className="card anim-pop z-40 w-[min(92vw,340px)] p-3"
                style={{ position: 'fixed', top: relatedPos.top, left: Math.min(relatedPos.left, window.innerWidth - 360) }}
                data-cat={tool.cat}
              >
                <p className="label mb-2">You may also need</p>
                <ul className="flex flex-col gap-0.5">
                  {related.map((r) => (
                    <li key={r.slug}>
                      <Link
                        to={liveToolHref(r.slug)}
                        onClick={() => setRelatedOpen(false)}
                        className="flex items-center gap-2.5 rounded-md border-2 border-transparent px-1.5 py-1.5 hover:border-[var(--edge)] hover:bg-[var(--surface-2)]"
                      >
                        <span
                          aria-hidden="true"
                          className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111]"
                          data-cat={r.cat}
                        >
                          <CatIcon cat={r.cat} className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[13.5px] font-black">{r.name}</span>
                          <span className="block truncate text-[11.5px] text-secondary">{r.desc}</span>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <Link
                  to={liveCategoryHref(tool.cat)}
                  onClick={() => setRelatedOpen(false)}
                  className="mt-2 flex items-center gap-1 px-1.5 text-[11px] font-bold hover:underline hover:decoration-2"
                >
                  All {liveCategoryName(tool.cat)} tools{' '}
                  <ArrowRight className="size-3.5" strokeWidth={3} aria-hidden="true" />
                </Link>
              </div>
            </>,
            document.body
          )}
        </div>
      </div>
      <div ref={actionsSlotRef} className="ml-auto flex min-w-0 items-center gap-2">
        {headerActions}
      </div>
      <span className="ml-1 max-md:hidden">
        <div className="relative">
          <button
            type="button"
            aria-expanded={localOpen}
            onClick={() => setLocalOpen((v) => !v)}
            className="flex h-8 items-center gap-2 rounded-md border border-[var(--edge)] bg-[var(--mint)] pe-2.5 ps-2 text-[12px] font-semibold text-[#111] shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
          >
            <span className="size-2 rounded-full border-[1.5px] border-[#111] bg-white" aria-hidden="true" />
            Local
          </button>
          {localOpen && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setLocalOpen(false)} />
              <div
                role="dialog"
                aria-label="Processing locally"
                className="card shadow-[var(--sh-lg)] anim-pop absolute end-0 top-full z-40 mt-2 w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain p-4"
                style={{ maxHeight: '80vh' }}
                data-cat={tool.cat}
              >
                <div className="flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--mint)] text-[#111]">
                    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" className="size-4" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path><path d="m9 12 2 2 4-4"></path></svg>
                  </span>
                  <p className="text-[15px] font-bold tracking-tight">Processing locally</p>
                </div>
                <p className="mt-3 text-sm leading-relaxed">This operation runs inside your browser. Your file is not uploaded.</p>
                <p className="mt-2 text-xs leading-relaxed text-secondary">No account. Recent files and saved projects stay in this browser’s storage until you clear them.</p>
                <a href={`${import.meta.env.BASE_URL}privacy/`} className="mt-3 inline-block text-xs font-bold underline decoration-2 underline-offset-4">How it works →</a>
              </div>
            </>
          )}
        </div>
      </span>
      <button
        type="button"
        aria-label="Search tools"
        onClick={onSearch}
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md text-primary hover:bg-hover active:bg-active md:hidden"
      >
        <Search className="size-[18px]" strokeWidth={2.25} />
      </button>
    </header>
  );

  const body = (
    <>
      {hasPending && (
        <p className="mb-3 rounded-[var(--r)] border border-[var(--edge)] bg-[color-mix(in_srgb,var(--cat)_18%,var(--surface))] px-3 py-2 text-[12.5px] font-semibold">
          A file was handed over from the home page drop box. Pick it in the tool below to continue.
        </p>
      )}
      {Component ? (
        <Component {...({ initialFile } as any)} />
      ) : (
        <div className="card flex flex-col items-center gap-3 p-8 text-center md:p-12">
          <span className="flex size-12 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--surface-2)]">
            <Clock className="size-6 text-[var(--ink-3)]" />
          </span>
          <h2 className="text-[20px] font-extrabold tracking-[-0.02em]">
            {tool.name} is not rebuilt in this clone yet
          </h2>
          <p className="max-w-[56ch] text-[14px] leading-relaxed text-[var(--ink-3)]">
            This clone has the full catalog of {allTools.length} tools and {implementedCount} working tools.{' '}
            {tool.name} is catalogued, but its function is not implemented yet.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link to={liveCategoryHref(tool.cat)} className="btn btn-primary">
              Other {category.name} tools
            </Link>
            <Link to="/tools/" className="btn btn-secondary">
              All working tools
            </Link>
          </div>
          {related.length > 0 && (
            <div className="mt-4 w-full max-w-[560px] text-start">
              <p className="label mb-2">Related {category.name} tools</p>
              <div className="grid gap-1 sm:grid-cols-2">
                {related.slice(0, 6).map((r) => (
                  <Link
                    key={r.slug}
                    to={liveToolHref(r.slug)}
                    className="flex items-center gap-2 rounded-md border border-[var(--edge)] bg-[var(--surface)] px-2.5 py-2 text-[13px] font-bold hover:bg-[var(--hover)]"
                  >
                    <CatIcon cat={r.cat} className="size-3.5" /> <span className="truncate">{r.name}</span>
                    {toolComponents[r.slug] && (
                      <span className="ms-auto rounded-[4px] bg-[var(--mint)] px-1 text-[10px] font-bold text-[#111]">
                        works
                      </span>
                    )}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );

  const footer = (
    <footer className="relative z-10 flex h-7 shrink-0 items-center gap-3 border-t border-[var(--edge)] bg-[var(--surface)] px-4 text-[11.5px] font-medium text-[var(--ink-3)] max-md:hidden">
      <span
        className={[
          'flex min-w-0 items-center gap-2 truncate tabular-nums',
          status.tone === 'error' ? 'text-danger' : '',
          status.tone === 'success' ? 'text-success' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-live="polite"
      >
        {status.tone === 'busy' ? (
          <Loader2 className="size-3 animate-spin" aria-hidden="true" />
        ) : (
          <span
            aria-hidden="true"
            className={[
              'size-2 rounded-full border-[1.5px] border-[var(--edge)]',
              status.tone === 'error' ? 'bg-[var(--coral)]' : 'bg-[var(--mint)]',
            ].join(' ')}
          />
        )}
        {status.text}
      </span>
      <span className="ml-auto shrink-0 text-muted">Runs in this browser · nothing uploaded</span>
    </footer>
  );

  return (
    <ToolShellContext.Provider value={shellValue}>
      <div className="h-full overflow-y-auto" data-cat={tool.cat}>
        {isLive ? (
          <>
            <div className="flex h-full flex-col">
              <div className="anim-workspace flex h-full min-h-0 flex-col" data-cat={tool.cat} data-tool={slug}>
                {header}
                <div ref={tipSlotRef} />
                <div className="flex min-h-0 flex-1 flex-col">{body}</div>
                {footer}
              </div>
            </div>
              </>
        ) : (
          <div className="flex min-h-full flex-col">
            <div className="anim-workspace flex flex-col" data-cat={tool.cat}>
              {header}
              <div className="flex-1 bg-[var(--paper)]">
                <div className="mx-auto w-full max-w-[1080px] px-3 py-4 md:px-6 md:py-6">{body}</div>
              </div>
              {footer}
            </div>
              </div>
        )}
      </div>
    </ToolShellContext.Provider>
  );
}
