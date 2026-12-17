import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  LayoutGrid, History, Star, Code2, PanelLeftClose, PanelLeftOpen, ChevronRight,
  Shield,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { categories, toolBySlug } from '../data/catalog';
import { categoryCounts, directory } from '../data/directory';
import categoryPagesRaw from '../data/categoryPages.json';
import { useStore, toggleSidebar } from '../lib/store';
import { Logo, LogoMark, CatIcon, LiveIcon } from './Icon';

const isMac =
  typeof navigator !== 'undefined' && /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
const MOD = isMac ? '⌘' : 'Ctrl';

const KBD = 'min-w-[20px] rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--surface)] px-1 text-center font-mono text-[10.5px] leading-[16px] font-bold text-primary shadow-[1.5px_1.5px_0_var(--shadow-color)]';

function navClass({ isActive }: { isActive: boolean }) {
  return [
    'flex h-9 items-center gap-2.5 rounded-md border-2 text-[13.5px] font-bold transition-[background,transform] duration-[var(--dur-fast)] px-2',
    isActive
      ? 'border-[var(--edge)] bg-[var(--ink)] text-[var(--paper)]'
      : 'border-transparent hover:border-[var(--edge)] hover:bg-[var(--surface)]',
  ].join(' ');
}

const footLink = 'inline-flex items-center rounded-md px-1.5 py-1 transition-colors hover:bg-[var(--hover)] hover:text-[var(--ink)]';

export default function Sidebar({ onClose, onSearch }: { onClose?: () => void; onSearch: () => void }) {
  const { favorites, sidebarCollapsed: collapsed } = useStore();
  const location = useLocation();
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  function showTip(el: HTMLElement, text: string) {
    const r = el.getBoundingClientRect();
    setTip({ text, x: r.right + 6, y: r.top + r.height / 2 });
  }
  const [openCats, setOpenCats] = useState<Record<string, boolean>>({});

  const activeCat = useMemo(() => {
    const p = location.pathname;
    const toolMatch = p.match(/^\/tools\/([^/]+)\/?$/);
    if (toolMatch) {
      const t = toolBySlug[toolMatch[1]];
      if (t) return t.cat;
    }
    const catMatch = p.match(/^\/([^/]+)\/?$/);
    if (catMatch && categories.some((c) => c.id === catMatch[1])) return catMatch[1];
    return null;
  }, [location.pathname]);

  useEffect(() => {
    if (activeCat) setOpenCats((prev) => (prev[activeCat] ? prev : { ...prev, [activeCat]: true }));
  }, [activeCat]);

  function toggleCat(id: string) {
    setOpenCats((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <aside
      aria-label="Main navigation"
      className={[
        'relative z-10 flex h-full shrink-0 flex-col border-e border-[var(--edge)] bg-[var(--paper-2)] transition-[width] duration-200',
        'max-md:fixed max-md:inset-y-0 max-md:start-0 max-md:w-[var(--sidebar-width)] max-md:bg-[var(--paper-2)] max-md:shadow-[var(--sh-xl)]',
        collapsed ? 'md:w-[64px] items-center' : 'md:w-[var(--sidebar-width)]',
      ].join(' ')}
    >
      {collapsed ? (
        <div className="flex h-[var(--header-height)] w-full shrink-0 items-center justify-center border-b border-[var(--edge)]">
          <Link to="/" aria-label="Jellykit: home" className="rounded-md" onClick={onClose}>
            <LogoMark />
          </Link>
        </div>
      ) : (
        <div className="flex h-[var(--header-height)] w-full shrink-0 items-center border-b border-[var(--edge)] px-4">
          <Link to="/" aria-label="Jellykit: home" className="rounded-md" onClick={onClose}>
            <Logo />
          </Link>
          <span className="ms-auto flex items-center gap-1">
            <button
              type="button"
              aria-label="Collapse sidebar"
              onClick={toggleSidebar}
              className="flex size-8 items-center justify-center rounded-md border-2 border-transparent hover:border-[var(--edge)] max-md:hidden"
            >
              <PanelLeftClose className="size-[18px]" strokeWidth={2.25} />
            </button>
          </span>
        </div>
      )}

      {collapsed ? (
        <div className="w-full shrink-0 flex flex-col items-center gap-2 py-3">
          <button
            type="button"
            aria-label="Expand sidebar"
            onClick={toggleSidebar}
            className="flex size-8 items-center justify-center rounded-md border-2 border-transparent hover:border-[var(--edge)] max-md:hidden"
          >
            <PanelLeftOpen className="size-[18px]" />
          </button>
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search everything"
            title={`Search everything (${MOD}+K)`}
            className="tactile flex size-10 items-center justify-center rounded-md"
          >
            <LiveIcon name="search" className="size-[18px]" strokeWidth={2.5} />
          </button>
        </div>
      ) : (
        <div className="w-full shrink-0 px-3 pt-3 pb-2">
          <button
            type="button"
            onClick={onSearch}
            aria-label="Search everything"
            title={undefined}
            className="field flex h-10 w-full items-center gap-2 rounded-md bg-[var(--surface)] px-2.5 text-[13.5px] font-semibold shadow-[var(--sh-sm)] hover:bg-[var(--hover)] hover:shadow-[var(--sh)] focus:!shadow-[var(--sh-sm)] focus-visible:!shadow-[var(--sh-sm)]"
          >
            <LiveIcon name="search" className="size-4 shrink-0" strokeWidth={2.5} />
            Search everything
            <span className="ms-auto inline-flex shrink-0 items-center gap-0.5" aria-label={`${MOD} K`}>
              <kbd className={KBD}>{MOD}</kbd>
              <kbd className={KBD}>K</kbd>
            </span>
          </button>
        </div>
      )}

      <nav className={`flex min-h-0 w-full flex-1 flex-col overflow-x-hidden overflow-y-auto pb-4 ${collapsed ? 'items-center gap-1 px-2' : 'px-3'}`}>
        <div className="flex flex-col gap-0.5">
          <NavLink to="/" end className={(p) => `${navClass(p)}${collapsed ? ' w-10 justify-center' : ''}`} onClick={onClose} title={undefined} aria-label={collapsed ? 'Home' : undefined} onMouseEnter={collapsed ? (e) => showTip(e.currentTarget as HTMLElement, 'Home') : undefined} onMouseLeave={collapsed ? () => setTip(null) : undefined}>
            <LiveIcon name="home" className="size-[18px] shrink-0" strokeWidth={2.25} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">Home</span>}
          </NavLink>
          <NavLink to="/tools/" end className={(p) => `${navClass(p)}${collapsed ? ' w-10 justify-center' : ''}`} onClick={onClose} title={undefined} aria-label={collapsed ? 'All tools' : undefined} onMouseEnter={collapsed ? (e) => showTip(e.currentTarget as HTMLElement, 'All tools') : undefined} onMouseLeave={collapsed ? () => setTip(null) : undefined}>
            <LayoutGrid className="size-[18px] shrink-0" strokeWidth={2.25} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">All tools</span>}
          </NavLink>
          <NavLink to="/recent/" className={(p) => `${navClass(p)}${collapsed ? ' w-10 justify-center' : ''}`} onClick={onClose} title={undefined} aria-label={collapsed ? 'Recent' : undefined} onMouseEnter={collapsed ? (e) => showTip(e.currentTarget as HTMLElement, 'Recent') : undefined} onMouseLeave={collapsed ? () => setTip(null) : undefined}>
            <History className="size-[18px] shrink-0" strokeWidth={2.25} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">Recent</span>}
          </NavLink>
          <NavLink to="/favorites/" className={(p) => `${navClass(p)}${collapsed ? ' w-10 justify-center' : ''}`} onClick={onClose} title={undefined} aria-label={collapsed ? 'Favorites' : undefined} onMouseEnter={collapsed ? (e) => showTip(e.currentTarget as HTMLElement, 'Favorites') : undefined} onMouseLeave={collapsed ? () => setTip(null) : undefined}>
            <Star className="size-[18px] shrink-0" strokeWidth={2.25} />
            {!collapsed && <span className="min-w-0 flex-1 truncate">Favorites</span>}
            {!collapsed && favorites.length > 0 && (
              <span className="font-mono text-[11px] font-bold opacity-70">{favorites.length}</span>
            )}
          </NavLink>
        </div>

        {collapsed && <div className="my-2 h-0.5 w-6 bg-[var(--ink)]" aria-hidden="true" />}
        {!collapsed && <div className="label mt-5 mb-1.5 px-2">Tools</div>}

        <ul className={`flex flex-col gap-0.5 ${collapsed ? 'items-center' : ''}`}>
          {categories.map((c) => {
            const count = categoryCounts[c.id] ?? 0;
            const liveSub = (categoryPagesRaw as Record<string, { sidebar?: { name: string; href: string }[] }>)[c.id]?.sidebar;
            const subTools = liveSub ?? directory.glance.find((g) => g.href === `/${c.id}/`)?.most.slice(0, 2) ?? [];
            const isActive = activeCat === c.id;
            const open = collapsed ? false : !!openCats[c.id];
            return (
              <li key={c.id} data-cat={c.id}>
                {collapsed ? (
                  <NavLink
                    to={`/${c.id}/`}
                    onClick={onClose}
                    title={undefined}
                    aria-label={c.name}
                    aria-current={isActive ? 'page' : undefined}
                    onMouseEnter={(e) => showTip(e.currentTarget as HTMLElement, `${c.name} · ${count} tools`)}
                    onMouseLeave={() => setTip(null)}
                    className={() => [
                      'flex size-10 items-center justify-center rounded-md border-2',
                      isActive
                        ? 'border-[var(--edge)] bg-[var(--cat)] text-[#111] shadow-[var(--sh-sm)]'
                        : 'border-transparent text-[var(--ink)] hover:border-[var(--edge)]',
                    ].join(' ')}
                  >
                    <CatIcon cat={c.id} className="size-[18px]" />
                  </NavLink>
                ) : (
                <div
                  className={[
                    'group flex h-9 items-center rounded-md border-2 transition-colors',
                    isActive
                      ? 'border-[var(--edge)] bg-[var(--cat)] text-[#111] shadow-[var(--sh-sm)]'
                      : 'border-transparent hover:border-[var(--edge)] hover:bg-[var(--surface)]',
                  ].join(' ')}
                >
                  <NavLink
                    to={`/${c.id}/`}
                    className="flex h-full min-w-0 flex-1 items-center gap-2.5 ps-2 text-[13.5px] font-bold"
                    onClick={onClose}
                    title={undefined}
                  >
                    <span
                      className={[
                        'flex size-5 shrink-0 items-center justify-center rounded-[4px] border-[1.5px] bg-[var(--cat)]',
                        isActive ? 'border-[var(--edge)] text-[#111]' : 'border-[var(--edge-strong)] text-[var(--on-cat)]',
                      ].join(' ')}
                      aria-hidden="true"
                    >
                      <CatIcon cat={c.id} className="size-3" />
                    </span>
                    <span className="truncate">{c.name}</span>
                    <span className="ms-auto font-mono text-[11px] font-bold opacity-70">{count}</span>
                  </NavLink>
                  <button
                    type="button"
                    aria-label={`${open ? 'Collapse' : 'Expand'} ${c.name}`}
                    aria-expanded={open}
                    onClick={() => toggleCat(c.id)}
                    className="ms-0.5 flex size-7 shrink-0 items-center justify-center rounded-[4px] hover:bg-[rgb(var(--ink-rgb)/0.1)]"
                  >
                    <ChevronRight
                      className={`size-3.5 transition-transform ${open ? 'rotate-90' : ''}`}
                      strokeWidth={3}
                    />
                  </button>
                </div>
                )}
                {!collapsed && open && (
                  <ul className="anim-fade mt-1 mb-2 ms-[18px] flex flex-col border-s border-[var(--edge)] ps-2">
                    {subTools.map((t) => {
                      const subActive = location.pathname.replace(/\/+$/, '') === t.href.replace(/\/+$/, '');
                      return (
                      <li key={t.href}>
                        <Link
                          to={t.href}
                          onClick={onClose}
                          aria-current={subActive ? 'page' : undefined}
                          className={`flex h-7 items-center truncate rounded-[4px] px-2 text-[13px] font-semibold hover:underline hover:decoration-2 ${subActive ? 'bg-[var(--ink)] text-[var(--paper)]' : 'hover:bg-[var(--surface)]'}`}
                        >
                          {t.name}
                        </Link>
                      </li>
                      );
                    })}
                    <li>
                      <Link
                        to={`/${c.id}/`}
                        onClick={onClose}
                        className="flex h-7 items-center px-2 text-[11px] font-semibold hover:underline hover:decoration-2"
                      >
                        All {count} →
                      </Link>
                    </li>
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className={`flex w-full shrink-0 flex-col gap-1 border-t border-[var(--edge)] ${collapsed ? 'items-center py-2.5 px-2' : 'py-2.5 px-3'}`}>
        {!collapsed ? (
          <nav
            aria-label="Footer"
            className="flex flex-wrap items-center gap-x-1 gap-y-0.5 pt-1 text-[12px] font-semibold text-[var(--ink-3)]"
          >
            <Link to="/privacy/" onClick={onClose} className={footLink}>Privacy</Link>
            <a href="https://github.com/htr-tech/jellykit" target="_blank" rel="noopener noreferrer" onClick={onClose} className={footLink}>Open source</a>
            <Link to="/settings/" onClick={onClose} className={footLink}>Settings</Link>
          </nav>
        ) : (
          <nav aria-label="Footer" className="flex flex-col items-center gap-1 pt-1 text-[var(--ink-3)]">
            <a href="https://github.com/htr-tech/jellykit" target="_blank" rel="noopener noreferrer" onClick={onClose} aria-label="Open source on GitHub" title={undefined} onMouseEnter={(e) => showTip(e.currentTarget as HTMLElement, 'Open source')} onMouseLeave={() => setTip(null)} className="flex h-9 w-10 items-center justify-center rounded-md border-2 border-transparent hover:border-[var(--edge)] hover:bg-[var(--surface)]"><Code2 className="size-[18px]" /></a>
            <Link to="/privacy/" onClick={onClose} aria-label="Privacy" title={undefined} onMouseEnter={(e) => showTip(e.currentTarget as HTMLElement, 'Privacy')} onMouseLeave={() => setTip(null)} className="flex h-9 w-10 items-center justify-center rounded-md border-2 border-transparent hover:border-[var(--edge)] hover:bg-[var(--surface)]"><Shield className="size-[18px]" /></Link>
            <Link to="/settings/" onClick={onClose} aria-label="Settings" title={undefined} onMouseEnter={(e) => showTip(e.currentTarget as HTMLElement, 'Settings')} onMouseLeave={() => setTip(null)} className="flex h-9 w-10 items-center justify-center rounded-md border-2 border-transparent hover:border-[var(--edge)] hover:bg-[var(--surface)]"><LiveIcon name="settings" className="size-[18px]" /></Link>
          </nav>
        )}
      </div>
      {collapsed && tip && (
        <div
          role="tooltip"
          className="anim-fade pointer-events-none fixed z-[100] flex max-w-[260px] items-center gap-2 rounded-[4px] border border-[var(--edge)] bg-[var(--ink)] px-2.5 py-1.5 text-xs font-semibold text-[var(--paper)]"
          style={{ left: tip.x, top: tip.y, transform: 'translateY(-50%)' }}
        >
          <span>{tip.text}</span>
        </div>
      )}
    </aside>
  );
}
