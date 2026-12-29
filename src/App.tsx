import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import CommandPalette from './components/CommandPalette';
import { MobileHeader, MobileBottomNav, MobileBrowseSheet } from './components/TopBar';
import { categories } from './data/catalog';
import Home from './pages/Home';

const ToolsIndex = lazy(() => import('./pages/ToolsIndex'));
const Category = lazy(() => import('./pages/Category'));
const ToolPage = lazy(() => import('./pages/ToolPage'));
const { PrivacyPage, BlogPage, SettingsPage, FavoritesPage, RecentPage, NotFoundPage } = {
  PrivacyPage: lazy(() => import('./pages/SimplePages').then((m) => ({ default: m.PrivacyPage }))),
  BlogPage: lazy(() => import('./pages/SimplePages').then((m) => ({ default: m.BlogPage }))),
  SettingsPage: lazy(() => import('./pages/SimplePages').then((m) => ({ default: m.SettingsPage }))),
  FavoritesPage: lazy(() => import('./pages/SimplePages').then((m) => ({ default: m.FavoritesPage }))),
  RecentPage: lazy(() => import('./pages/SimplePages').then((m) => ({ default: m.RecentPage }))),
  NotFoundPage: lazy(() => import('./pages/SimplePages').then((m) => ({ default: m.NotFoundPage }))),
};
function PageLoading() {
  return <div className="flex h-full items-center justify-center text-[13px] font-semibold text-[var(--ink-3)]">Loading…</div>;
}

function Layout() {
  const { pathname } = useLocation();
  const isToolDetail = /^\/tools\/[^/]+\/?$/.test(pathname);
  const isToolsIndex = /^\/tools\/?$/.test(pathname);
  const showMobileChrome = !isToolDetail && !isToolsIndex;
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);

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
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:start-2 focus:z-[300] focus:rounded-md focus:border-2 focus:border-[var(--edge)] focus:bg-[var(--yellow)] focus:px-3 focus:py-1.5 focus:font-bold focus:text-[#111]">
        Skip to content
      </a>
      <div className="max-md:hidden flex h-full">
        <Sidebar onSearch={openSearch} />
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        {showMobileChrome && <MobileHeader />}
        <main id="main" className="min-h-0 flex-1 overflow-hidden">
          <Suspense fallback={<PageLoading />}>
            <Routes>
              <Route path="/" element={<Home onSearch={openSearch} />} />
              <Route path="/tools/" element={<ToolsIndex onSearch={openSearch} />} />
              <Route path="/tools/:slug/" element={<ToolPage onSearch={openSearch} />} />
              <Route path="/:cat/" element={<Category onSearch={openSearch} />} />
              <Route path="/privacy/" element={<PrivacyPage onSearch={openSearch} />} />
              <Route path="/blog/" element={<BlogPage onSearch={openSearch} />} />
              <Route path="/settings/" element={<SettingsPage onSearch={openSearch} />} />
              <Route path="/favorites/" element={<FavoritesPage onSearch={openSearch} />} />
              <Route path="/recent/" element={<RecentPage onSearch={openSearch} />} />
              <Route path="/404" element={<NotFoundPage onSearch={openSearch} />} />
              <Route path="/404/" element={<NotFoundPage onSearch={openSearch} />} />
              <Route path="*" element={<NotFoundPage onSearch={openSearch} />} />
            </Routes>
          </Suspense>
        </main>
        {showMobileChrome && <MobileBottomNav active={activeTab} onBrowse={() => setBrowseOpen(true)} onSearch={openSearch} />}
      </div>
      <MobileBrowseSheet open={browseOpen && showMobileChrome} onClose={() => setBrowseOpen(false)} />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Layout />
    </BrowserRouter>
  );
}
