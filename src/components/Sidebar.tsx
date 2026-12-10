import { Link } from 'react-router-dom';
import { CatIcon, LiveIcon, Logo } from './Icon';
import { categories } from '../data/catalog';
import { toggleTheme, useStore } from '../lib/store';

export default function Sidebar({ onSearch }: { onSearch: () => void }) {
  const { resolved } = useStore();
  return (
    <aside className="flex w-[248px] flex-col border-e border-[var(--line)] bg-[var(--paper-2)]">
      <div className="flex h-14 items-center gap-2 px-4">
        <Link to="/" className="flex items-center gap-2 font-bold"><Logo /> Jellykit</Link>
        <button type="button" onClick={onSearch} aria-label="Search tools" className="ms-auto rounded-md p-1.5 hover:bg-[var(--hover)]">
          <LiveIcon name="search" />
        </button>
      </div>
      <nav className="flex-1 overflow-auto px-2 py-3 text-[13px]">
        <Link to="/tools/" className="block rounded-md px-2 py-1.5 font-semibold hover:bg-[var(--hover)]">All tools</Link>
        {categories.map((c) => (
          <Link key={c.id} to={`/${c.id}/`} className="flex items-center gap-2 rounded-md px-2 py-1.5 hover:bg-[var(--hover)]">
            <CatIcon cat={c.id} className="size-4" /> {c.name}
          </Link>
        ))}
      </nav>
      <button type="button" onClick={toggleTheme} className="m-3 rounded-md border border-[var(--line)] px-3 py-1.5 text-[12px]">
        {resolved === 'dark' ? 'Light mode' : 'Dark mode'}
      </button>
    </aside>
  );
}
