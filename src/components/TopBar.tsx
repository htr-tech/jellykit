import { Link } from 'react-router-dom';
import { ArrowLeft, Sun, Moon, ShieldCheck, Code2 } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useStore, toggleTheme } from '../lib/store';
import { LiveIcon, Logo } from './Icon';
import { categories } from '../data/catalog';
import { categoryCounts } from '../data/directory';

const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

const KBD = 'min-w-[20px] rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--surface)] px-1 text-center font-mono text-[10.5px] leading-[16px] font-bold text-primary shadow-[1.5px_1.5px_0_var(--shadow-color)]';

const BROWSE_DESC: Record<string, string> = {
  security: 'Passwords, secrets, metadata removal and redaction.',
};

export function LocalPill() {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onClick(e: MouseEvent) {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex h-8 items-center gap-2 rounded-md border border-[var(--edge)] bg-[var(--mint)] pe-2.5 ps-2 text-[12px] font-semibold text-[#111] shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
      >
        <span className="size-2 rounded-full border-[1.5px] border-[#111] bg-white" aria-hidden="true" />
        Local
      </button>
      {open && (
        <div
          id={id}
          role="dialog"
          aria-label="Processing locally"
          className="card shadow-[var(--sh-lg)] anim-pop absolute top-[calc(100%+10px)] z-50 w-80 max-w-[calc(100vw-1.5rem)] overflow-y-auto overscroll-contain p-4 end-0"
          style={{ maxHeight: '80vh' }}
        >
          <div className="flex items-center gap-2">
            <span className="flex size-8 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--mint)] text-[#111]">
              <ShieldCheck className="size-4" strokeWidth={2.5} aria-hidden="true" />
            </span>
            <p className="text-[15px] font-bold tracking-tight">Processing locally</p>
          </div>
          <p className="mt-3 text-sm leading-relaxed">This operation runs inside your browser. Your file is not uploaded.</p>
          <p className="mt-2 text-xs leading-relaxed text-secondary">No account. Recent files and saved projects stay in this browser's storage until you clear them.</p>
          <Link to="/privacy/" className="mt-3 inline-block text-xs font-bold underline decoration-2 underline-offset-4">How it works →</Link>
        </div>
      )}
    </div>
  );
}

export function BreadcrumbBar({ label }: { label: string }) {
  return (
    <div className="flex h-[var(--header-height)] items-center gap-3 border-b border-[var(--edge)] bg-[var(--surface)] px-4 md:px-10 max-md:hidden">
      <Link to="/" className="flex items-center gap-1.5 text-[11px] font-semibold hover:underline hover:decoration-2">
        <ArrowLeft className="size-3.5" strokeWidth={3} />Home
      </Link>
      <span className="h-4 w-px bg-[var(--edge-strong)]" aria-hidden="true" />
      <p className="label">{label}</p>
      <span className="ms-auto">
        <div className="relative">
          <LocalPill />
        </div>
      </span>
    </div>
  );
}

export function DashboardBar({
  title = 'Dashboard',
  onSearch,
  home = false,
}: {
  title?: string;
  onSearch?: () => void;
  home?: boolean;
}) {
  const { resolved } = useStore();
  const dark = resolved === 'dark';

  if (!home) {
    return (
      <div className="flex h-[var(--header-height)] items-center gap-3 border-b border-[var(--edge)] bg-[var(--surface)] px-4 md:px-10 max-md:hidden">
        <p className="label">{title}</p>
        <span className="ml-auto">
          <div className="relative">
            <LocalPill />
          </div>
        </span>
      </div>
    );
  }

  return (
    <div className="flex h-[var(--header-height)] items-center gap-4 border-b border-[var(--edge)] bg-[var(--surface)] px-4 md:px-10 max-md:hidden">
      <p className="label">{title}</p>
      <span className="h-4 w-px bg-[var(--edge-strong)]" aria-hidden="true" />
      <p className="flex items-center gap-4 text-[12px] font-semibold">
        <button type="button" onClick={onSearch} className="flex items-center gap-1.5 rounded-md hover:underline">
          <span className="inline-flex items-center gap-0.5" aria-label={`${MOD} K`}>
            <kbd className={KBD}>{MOD}</kbd>
            <kbd className={KBD}>K</kbd>
          </span>{' '}
          search
        </button>
      </p>
      <div className="ms-auto flex items-center gap-2">
        <LocalPill />
        <button
          type="button"
          aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          onClick={toggleTheme}
          className="flex size-8 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--surface)] shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
        >
          {dark ? <Sun className="size-4" strokeWidth={2.5} /> : <Moon className="size-4" strokeWidth={2.5} />}
        </button>
        <Link
          to="/settings/"
          aria-label="Settings"
          className="flex size-8 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--surface)] shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px"
        >
          <LiveIcon name="settings" className="size-4" strokeWidth={2.5} />
        </Link>
      </div>
    </div>
  );
}

export function MobileHeader() {
  return (
    <header className="relative z-20 flex h-14 shrink-0 items-center gap-2 border-b border-[var(--edge)] bg-[var(--surface)] px-4 md:hidden">
      <Link to="/" aria-label="Jellykit: home">
        <Logo size={24} />
      </Link>
      <span className="ms-auto flex items-center gap-2">
        <LocalPill />
        <a
          data-support-link="true"
          href="https://github.com/htr-tech/jellykit"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Open source on GitHub"
          className="flex size-8 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--surface)] text-primary shadow-[var(--sh-sm)]"
        >
          <Code2 className="size-4" strokeWidth={2.5} />
        </a>
      </span>
    </header>
  );
}

const BOTTOM_ITEM = 'relative flex flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-bold';
const BOTTOM_ACTIVE = ' after:absolute after:inset-x-3 after:top-0 after:h-1 after:bg-[var(--ink)]';

export function MobileBottomNav({
  active,
  onBrowse,
  onSearch,
}: {
  active: 'home' | 'browse' | 'recent' | 'settings' | null;
  onBrowse: () => void;
  onSearch: () => void;
}) {
  return (
    <nav aria-label="Primary" className="relative z-20 flex h-16 shrink-0 items-stretch border-t border-[var(--edge)] bg-[var(--surface)] pb-[env(safe-area-inset-bottom)] md:hidden">
      <Link to="/" className={BOTTOM_ITEM + (active === 'home' ? BOTTOM_ACTIVE : '')} aria-current={active === 'home' ? 'page' : undefined}>
        <LiveIcon name="house" className="size-5" strokeWidth={2.25} />
        Home
      </Link>
      <button type="button" onClick={onBrowse} className={BOTTOM_ITEM + (active === 'browse' ? BOTTOM_ACTIVE : '')}>
        <LiveIcon name="grid-2x2" className="size-5" strokeWidth={2.25} />
        Browse
      </button>
      <button type="button" onClick={onSearch} className={BOTTOM_ITEM}>
        <span className="flex size-9 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--yellow)] text-[#111] shadow-[var(--sh-sm)]">
          <LiveIcon name="search" className="size-5" strokeWidth={2.5} />
        </span>
        <span className="sr-only">Search</span>
      </button>
      <Link to="/recent/" className={BOTTOM_ITEM + (active === 'recent' ? BOTTOM_ACTIVE : '')} aria-current={active === 'recent' ? 'page' : undefined}>
        <LiveIcon name="clock" className="size-5" strokeWidth={2.25} />
        Recent
      </Link>
      <Link to="/settings/" className={BOTTOM_ITEM + (active === 'settings' ? BOTTOM_ACTIVE : '')} aria-current={active === 'settings' ? 'page' : undefined}>
        <LiveIcon name="settings" className="size-5" strokeWidth={2.25} />
        Settings
      </Link>
    </nav>
  );
}

export function MobileBrowseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    else if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label="Browse tools"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="glass-floating anim-sheet m-0 mt-auto max-h-[80vh] w-full max-w-none rounded-t-xl border-b-0 p-0 text-primary open:flex open:flex-col"
    >
      <div className="relative flex h-12 shrink-0 items-center justify-between border-b border-[var(--edge)] pe-2 ps-5">
        <span aria-hidden="true" className="absolute top-1.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-[var(--ink)]" />
        <span className="text-sm font-black uppercase">Browse tools</span>
        <button type="button" aria-label="Close" onClick={onClose} className="rounded-md p-2 text-muted hover:text-primary">
          <LiveIcon name="x" className="size-4" strokeWidth={2} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">
        <ul className="grid grid-cols-2 gap-3 p-4">
          {categories.map((c) => (
            <li key={c.id} data-cat={c.id}>
              <Link to={`/${c.id}/`} onClick={onClose} className="card press flex h-full flex-col gap-2 p-3">
                <span className="flex items-center justify-between">
                  <span className="flex size-8 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--cat)] text-[#111]">
                    <LiveIcon name={c.icon} className="size-4" strokeWidth={2.5} />
                  </span>
                  <span className="font-mono text-xs font-black">{categoryCounts[c.id] ?? 0}</span>
                </span>
                <span className="text-[15px] font-bold">{c.name}</span>
                <span className="line-clamp-2 text-xs leading-snug text-secondary">{BROWSE_DESC[c.id] ?? c.desc}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
}
