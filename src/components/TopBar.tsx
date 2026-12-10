import { Link } from 'react-router-dom';
import { LiveIcon, Logo } from './Icon';
import { categories } from '../data/catalog';

export function DashboardBar({ title, onSearch, home }: { title: string; onSearch?: () => void; home?: boolean }) {
  return (
    <header className="flex h-14 items-center gap-2 border-b border-[var(--line)] px-4">
      {home ? <Logo size={20} /> : <Link to="/" className="font-semibold"><LiveIcon name="chevron-left" /></Link>}
      <span className="text-[13px] font-bold">{title}</span>
      {onSearch && (
        <button type="button" onClick={onSearch} aria-label="Search" className="ms-auto rounded-md p-1.5 hover:bg-[var(--hover)]">
          <LiveIcon name="search" />
        </button>
      )}
    </header>
  );
}

export function BreadcrumbBar({ label }: { label: string }) {
  return (
    <header className="flex h-14 items-center gap-2 border-b border-[var(--line)] px-4 text-[13px]">
      <Link to="/">Home</Link>
      <span>/</span>
      <span className="font-bold">{label}</span>
    </header>
  );
}

export function MobileHeader() {
  return (
    <header className="flex h-12 items-center justify-between border-b border-[var(--line)] px-3 md:hidden">
      <Link to="/" className="flex items-center gap-2 font-bold"><Logo size={20} /> Jellykit</Link>
    </header>
  );
}

export function MobileBottomNav({ active, onBrowse, onSearch }: { active: string | null; onBrowse: () => void; onSearch: () => void }) {
  return (
    <nav className="flex h-14 items-center justify-around border-t border-[var(--line)] md:hidden">
      <Link to="/" className={active === 'home' ? 'font-bold' : ''}>Home</Link>
      <button type="button" onClick={onBrowse} className={active === 'browse' ? 'font-bold' : ''}>Browse</button>
      <button type="button" onClick={onSearch}>Search</button>
    </nav>
  );
}

export function MobileBrowseSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] bg-[var(--paper)] p-4 md:hidden">
      <button type="button" onClick={onClose} className="mb-3 rounded-md border border-[var(--line)] px-3 py-1">Close</button>
      <nav className="flex flex-col gap-2">
        <Link to="/tools/" onClick={onClose}>All tools</Link>
        {categories.map((c) => (
          <Link key={c.id} to={`/${c.id}/`} onClick={onClose}>{c.name}</Link>
        ))}
      </nav>
    </div>
  );
}
