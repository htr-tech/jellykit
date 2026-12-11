import { useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import { MobileHeader, MobileBottomNav, MobileBrowseSheet } from './components/TopBar';
import { categories } from './data/catalog';
import Home from './pages/Home';
import ToolsIndex from './pages/ToolsIndex';
import CommandPalette from './components/CommandPalette';

function Layout() {
  const { pathname } = useLocation();
  const [browseOpen, setBrowseOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const openSearch = () => setPaletteOpen(true);
  const activeTab = pathname === '/' ? 'home'
    : categories.some((c) => pathname === `/${c.id}/`) ? 'browse'
    : pathname === '/recent/' ? 'recent'
    : pathname === '/settings/' ? 'settings'
    : null;
  return (
    <div className="relative flex h-dvh overflow-hidden">
      <div className="max-md:hidden flex h-full">
        <Sidebar onSearch={openSearch} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileHeader />
        <main id="main" className="min-h-0 flex-1 overflow-hidden">
          <Routes>
            <Route path="/" element={<Home onSearch={openSearch} />} />
            <Route path="/tools/" element={<ToolsIndex onSearch={openSearch} />} />
            <Route path="*" element={<div className="p-6 text-sm text-[var(--ink-3)]">Jellykit</div>} />
          </Routes>
        </main>
        <MobileBottomNav active={activeTab} onBrowse={() => setBrowseOpen(true)} onSearch={openSearch} />
      </div>
      <MobileBrowseSheet open={browseOpen} onClose={() => setBrowseOpen(false)} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Layout />
    </BrowserRouter>
  );
}
