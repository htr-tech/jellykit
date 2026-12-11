import { Link } from 'react-router-dom';
import { Trash2, Star, Clock, Sun, Moon, Laptop, ArrowRight, Code2 } from 'lucide-react';
import { DashboardBar } from '../components/TopBar';
import Footer from '../components/Footer';
import { ToolRow } from '../components/ToolCard';
import { CatIcon, LiveIcon } from '../components/Icon';
import { RecentFileCard } from '../components/RecentFileCard';
import { toolBySlug } from '../data/catalog';
import {
  useStore, setTheme, clearRecents, toggleSidebar, setRecentFilesOn, setKeepCopiesOn,
  localDataBytes, formatBytes, eraseAllLocalData, type Theme,
} from '../lib/store';
import { useRecentFiles, recentFilesBytes, relativeTime, clearRecentFiles, updatePreferences } from '../lib/recent-files';
import { getToolIcon } from '../lib/tool-icon';

function PageShell({ title, label, subtitle, bar = true, action, children }: { title: string; label?: string; subtitle?: string; bar?: boolean; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="h-full overflow-y-auto">
      {bar && <DashboardBar title={label ?? title} />}
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-24 md:px-10 md:pt-12">
        <header className="mb-10 flex flex-wrap items-end gap-6 border-b border-[var(--edge)] pb-6">
          <div className="min-w-0 flex-1">
            <h1 className="text-[52px] leading-[0.86] font-extrabold tracking-[-0.05em] md:text-[80px]">{title}</h1>
            {subtitle && <p className="mt-4 max-w-2xl text-[17px] leading-snug font-medium">{subtitle}</p>}
          </div>
          {action}
        </header>
        {children}
      </div>
      <Footer />
    </div>
  );
}

export function PrivacyPage(_props: { onSearch: () => void }) {
  const bytes = localDataBytes();
  return (
    <div className="h-full overflow-y-auto">
      <article data-cat="security" className="mx-auto max-w-[1080px] px-4 pt-8 pb-24 md:px-10 md:pt-12">
        <header className="card card-ink anim-rise mb-12 p-6 md:p-10">
          <p className="local-note text-[var(--paper)]">Privacy Center</p>
          <h1 className="mt-4 text-[52px] leading-[0.86] font-black tracking-[-0.055em] uppercase md:text-[88px]">
            Your files <br />stay <span className="mark rotate-[-1.5deg] bg-[var(--cyan)] !text-[#111] [--shadow-color:var(--paper)]">here.</span>
          </h1>
          <p className="mt-6 max-w-2xl text-[18px] leading-snug font-medium">
            Your files are processed inside this browser. Nothing is uploaded for processing. No account is required. What is stored, is stored in this browser, and you can erase it at any time.
          </p>
        </header>

        <section className="grid gap-3 border-t border-[var(--edge)] py-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
          <h2 className="text-[20px] leading-tight font-black tracking-[-0.02em] uppercase">What happens to your files</h2>
          <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
            <p>When you open a file, the browser gives this page read access to that file only. Tools read it into memory as an <code className="font-mono text-xs text-primary">ArrayBuffer</code> or <code className="font-mono text-xs text-primary">Blob</code> and process it with JavaScript, WebAssembly, Canvas and Web Workers running on your device.</p>
            <p>Results are produced as local Blobs and saved through your browser's normal download mechanism. There are no API routes, no server functions and no third-party trackers in this application.</p>
            <p>Heavy work (image filters, CSV profiling, ZIP, PDF assembly, regular expressions) runs in Web Workers, background threads in this same tab: so the interface stays responsive.</p>
          </div>
        </section>

        <section className="grid gap-3 border-t border-[var(--edge)] py-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
          <h2 className="text-[20px] leading-tight font-black tracking-[-0.02em] uppercase">What the network is used for</h2>
          <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
            <p>The only network requests are for this application's own code and styles, from the server that hosts it, the same as any website. After the first visit those files are cached on your device so the tools keep working offline.</p>
            <p>To prevent content from making requests on its own, untrusted markup is sanitized: SVG files have scripts and external references removed, and the Markdown preview blocks remote images unless you explicitly allow them.</p>
          </div>
        </section>

        <section className="grid gap-3 border-t border-[var(--edge)] py-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
          <h2 className="text-[20px] leading-tight font-black tracking-[-0.02em] uppercase">What is stored on this device</h2>
          <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
            <p>Using IndexedDB in this browser profile:</p>
            <ul className="list-disc pl-5">
              <li>Favorite and recently used tools</li>
              <li>Recent files: name, size, type and a small thumbnail (turn off in Settings)</li>
              <li>Copies of recent files, only if you enable "Keep copies" in Settings</li>
              <li>Preferences (such as sidebar state); the theme choice is kept in local storage</li>
              <li>Projects you explicitly save (for example in the Photo Editor), including their source images</li>
            </ul>
            <p>Clearing site data in your browser, or using the button below, removes everything.</p>
            <div className="card mt-1 flex flex-wrap items-center gap-4 p-4">
              <div className="text-sm">
                <p className="font-bold">{formatBytes(bytes)} used<span className="text-[var(--ink-3)]"> of ~10.0 GB available</span></p>
                <p className="text-[var(--ink-3)]">Stored in this browser profile only. Not synced.</p>
              </div>
              <button
                type="button"
                onClick={() => { if (window.confirm('Erase all local data?')) eraseAllLocalData(); }}
                className="ml-auto inline-flex h-8 shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md border-2 border-[var(--danger)] px-3 text-[13px] font-bold text-[var(--danger)] transition-[background,color,box-shadow,filter,transform] duration-[var(--dur-fast)] ease-[var(--ease)] hover:bg-[var(--danger)] hover:text-[var(--paper)]"
              >
                <Trash2 className="size-4 shrink-0" /> Erase local data
              </button>
            </div>
          </div>
        </section>

        <section className="grid gap-3 border-t border-[var(--edge)] py-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
          <h2 className="text-[20px] leading-tight font-black tracking-[-0.02em] uppercase">Offline</h2>
          <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
            <p>Offline files are being cached in the background. This finishes after the first visit.</p>
          </div>
        </section>

        <section className="grid gap-3 border-t border-[var(--edge)] py-8 md:grid-cols-[220px_minmax(0,1fr)] md:gap-10">
          <h2 className="text-[20px] leading-tight font-black tracking-[-0.02em] uppercase">Browser capabilities</h2>
          <div className="flex flex-col gap-3 text-[15px] leading-relaxed">
            <p>Some features depend on what this browser supports. Tools adapt automatically.</p>
          </div>
        </section>
      </article>
      <Footer />
    </div>
  );
}

export function BlogPage(_props: { onSearch: () => void }) {
  return (
    <PageShell title="Blog">
      <div className="card-flat flex flex-col items-center gap-2 p-10 text-center">
        <p className="text-[15px] font-bold">No posts in this clone yet</p>
        <p className="max-w-[46ch] text-[13px] text-[var(--ink-3)]">
          The original site has comparison posts such as Jellykit vs iLovePDF, Smallpdf, TinyPNG and CloudConvert. They are not copied here.
        </p>
        <Link to="/tools/" className="btn btn-secondary mt-3">Browse all tools <ArrowRight className="size-4" /></Link>
      </div>
    </PageShell>
  );
}

function Toggle({
  checked,
  onChange,
  onText = 'On',
  offText = 'Off',
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  onText?: string;
  offText?: string;
  ariaLabel: string;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium text-primary select-none">
      <span>{checked ? onText : offText}</span>
      <button
        type="button"
        role="switch"
        aria-label={ariaLabel}
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={[
          'relative h-6 w-11 shrink-0 rounded-md border border-[var(--edge)] transition-[background] duration-[var(--dur)]',
          checked ? 'bg-[var(--cat)]' : 'bg-[var(--surface)]',
        ].join(' ')}
      >
        <span
          className={[
            'absolute top-[2px] left-[2px] size-4 rounded-[3px] border border-[var(--edge)] transition-transform duration-[var(--dur)] ease-[var(--ease)]',
            checked ? 'translate-x-[19px] bg-[var(--ink)]' : 'bg-[var(--surface)]',
          ].join(' ')}
        />
      </button>
    </label>
  );
}

function Row({ title, children, control }: { title: string; children: React.ReactNode; control: React.ReactNode }) {
  return (
    <div className="grid items-start gap-4 border-t border-[var(--edge)] py-6 first-of-type:border-t-0 first-of-type:pt-0 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-10">
      <div>
        <h2 className="text-[18px] leading-tight font-black tracking-[-0.02em] uppercase">{title}</h2>
        <div className="mt-1.5 text-[14px] leading-relaxed text-[var(--ink-3)]">{children}</div>
      </div>
      <div className="flex flex-wrap items-center gap-3 md:justify-end">{control}</div>
    </div>
  );
}

const btn =
  'inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--edge)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-primary shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 active:shadow-none disabled:pointer-events-none disabled:opacity-40';

const themeOptions: { id: Theme; label: string; icon: typeof Sun; swatch: [string, string] }[] = [
  { id: 'light', label: 'Light', icon: Sun, swatch: ['#f4f0e8', '#111111'] },
  { id: 'dark', label: 'Dark', icon: Moon, swatch: ['#101010', '#f5f2ea'] },
  { id: 'system', label: 'System', icon: Laptop, swatch: ['#f4f0e8', '#101010'] },
];

export function SettingsPage(_props: { onSearch: () => void }) {
  const { theme, favorites, recents, sidebarCollapsed, recentFilesOn, keepCopiesOn } = useStore();
  const recentFileList = useRecentFiles();
  const bytes = Math.max(localDataBytes(), recentFilesBytes());

  return (
    <PageShell
      title="Settings"
      subtitle="Everything here is stored in this browser only. Nothing is synced or sent anywhere."
    >
      <div>
        <Row
          title="Theme"
          control={
            <div role="radiogroup" aria-label="Theme" className="flex flex-wrap gap-3">
              {themeOptions.map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setTheme(opt.id)}
                    style={active ? { outline: '3px solid var(--focus)', outlineOffset: 2 } : undefined}
                    className="card press flex w-[118px] flex-col items-start gap-2 p-2.5 text-left"
                  >
                    <span
                      className="flex h-12 w-full overflow-hidden rounded-[4px] border border-[var(--edge)]"
                      aria-hidden="true"
                    >
                      <span className="flex-1" style={{ background: opt.swatch[0] }} />
                      <span className="flex-1" style={{ background: opt.swatch[1] }} />
                    </span>
                    <span className="flex items-center gap-1.5 text-[13px] font-black uppercase">
                      <Icon className="size-4" strokeWidth={2.5} /> {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>
          }
        >
          Light is the default. Dark keeps the same bold borders and colors. System follows your device.
        </Row>

        <Row
          title="Recent files"
          control={
            <>
              <Toggle
                checked={recentFilesOn}
                onChange={(v) => { setRecentFilesOn(v); void updatePreferences({ rememberFiles: v }); }}
                ariaLabel="Remember recent files"
              />
              <button type="button" disabled={recentFileList.length === 0} className={btn} onClick={() => void clearRecentFiles()}>
                <Trash2 className="size-4 shrink-0" strokeWidth={2.25} /> Clear
              </button>
            </>
          }
        >
          Remember the names, sizes and small thumbnails of files you open so they appear on the dashboard and in{' '}
          <Link to="/recent/" className="font-bold underline decoration-2 underline-offset-2">Recent</Link>.
        </Row>

        <Row
          title="Keep copies of recent files"
          control={
            <Toggle
              checked={keepCopiesOn}
              onChange={(v) => { setKeepCopiesOn(v); void updatePreferences({ keepFileCopies: v }); }}
              ariaLabel="Keep copies of recent files"
            />
          }
        >
          Store a copy of each recent file (up to 25 MB) in this browser so it reopens in one click. Off by default.
        </Row>

        <Row
          title="Sidebar"
          control={
            <Toggle
              checked={!sidebarCollapsed}
              onChange={() => toggleSidebar()}
              onText="Expanded"
              offText="Collapsed"
              ariaLabel="Sidebar expanded"
            />
          }
        >
          Collapse the sidebar to icons for more room. You can also toggle it from the sidebar itself.
        </Row>

        <Row
          title="Recently used tools"
          control={
            <button type="button" disabled={recents.length === 0} className={btn} onClick={clearRecents}>
              <Trash2 className="size-4 shrink-0" strokeWidth={2.25} /> Clear tool history
            </button>
          }
        >
          The list of tools you opened, used to order search results and the dashboard.
        </Row>

        <Row
          title="Local data"
          control={
            <button
              type="button"
              onClick={() => {
                if (window.confirm('Erase all local data?')) eraseAllLocalData();
              }}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--danger)] bg-[var(--surface)] px-3 text-[13px] font-semibold text-[var(--danger)] shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
            >
              <Trash2 className="size-4 shrink-0" strokeWidth={2.25} /> Erase all local data
            </button>
          }
        >
          {formatBytes(bytes)} stored by this app in this browser. Includes saved projects, favorites, history and
          preferences.{' '}
          <Link to="/privacy/" className="font-bold underline decoration-2 underline-offset-2">How your data is handled →</Link>
        </Row>

        <Row
          title="Open source"
          control={
            <a
              href="https://github.com/htr-tech/jellykit"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-[var(--edge)] bg-[var(--yellow)] px-3 text-[13px] font-bold text-[#111] shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px active:translate-x-0.5 active:translate-y-0.5 active:shadow-none"
            >
              <Code2 className="size-4 shrink-0" strokeWidth={2.25} /> Open source
            </a>
          }
        >
          Jellykit is free, with no accounts. The source code is open source on GitHub.
        </Row>
      </div>
      <span className="hidden">{favorites.length}</span>
    </PageShell>
  );
}

export function FavoritesPage(_props: { onSearch: () => void }) {
  const { favorites } = useStore();
  const list = favorites.map((s) => toolBySlug[s]).filter(Boolean);
  return (
    <PageShell title="Your tools" label="Library · Favorites" subtitle="Star any tool to pin it here and to the top of search. Favorites are stored in this browser.">
      {list.length === 0 ? (
        <div className="card-flat stripes flex flex-col items-start gap-3 p-8">
          <span className="flex size-12 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--yellow)] text-[#111] shadow-[var(--sh)]">
            <Star className="size-6" />
          </span>
          <p className="text-[22px] font-extrabold">No favorites yet</p>
          <div className="max-w-lg text-[15px]">Open a tool and tap the ☆ next to its name. Some good places to start:</div>
          <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {['photo-editor','screenshot-studio','image-compress','pdf-editor','pdf-studio','pdf-compress','pdf-merge','csv-studio'].map((s) => {
              const t = toolBySlug[s];
              if (!t) return null;
              return (
                <li key={s}>
                  <Link data-cat={t.cat} data-tool={s} className="card press group flex min-h-[64px] min-w-0 items-center gap-2.5 p-2.5 pe-3 shadow-[var(--sh-sm)] hover:shadow-[var(--sh)]" to={`/tools/${t.slug}/`}>
                    <span data-cat={t.cat} aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[5px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111]">
                      <CatIcon cat={t.cat} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] leading-tight font-extrabold tracking-[-0.01em]">{t.name}</span>
                      <span className="line-clamp-2 block text-[12px] leading-snug text-[var(--ink-3)]">{t.desc}</span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-[var(--ink-4)]" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ) : (
        <div className="grid gap-1 sm:grid-cols-2">
          {list.map((t) => <ToolRow key={t.slug} tool={t} />)}
        </div>
      )}
    </PageShell>
  );
}

export function RecentPage(_props: { onSearch: () => void }) {
  const { recents } = useStore();
  const recentFileList = useRecentFiles();
  const tools = recents.map((r) => ({ tool: toolBySlug[r.slug], at: r.at })).filter((x): x is { tool: NonNullable<typeof x.tool>; at: number } => Boolean(x.tool));
  const clearAll = () => { void clearRecentFiles(); clearRecents(); };
  return (
    <PageShell
      title="Recent" label="Library · Recent"
      subtitle="Files you opened and tools you used, remembered in this browser only. Names and small thumbnails are kept; the files themselves are not, unless you turn that on in Settings."
      action={(recentFileList.length > 0 || tools.length > 0) ? (
        <button
          type="button"
          onClick={clearAll}
          className="inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap transition-[background,color,box-shadow,filter,transform] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-40 tactile h-8 px-3 text-[13px] gap-1.5 rounded-md"
        >
          <Trash2 className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" /> Clear history
        </button>
      ) : undefined}
    >
      {recentFileList.length === 0 && tools.length === 0 ? (
        <div className="card-flat stripes flex flex-col items-start gap-3 p-8">
          <span className="flex size-12 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--yellow)] text-[#111] shadow-[var(--sh)]">
            <Clock className="size-6" />
          </span>
          <p className="text-[22px] font-extrabold">Nothing yet</p>
          <div className="max-w-lg text-[15px]">Open a file in any tool and it will appear here. <Link to="/" className="font-bold underline decoration-2 underline-offset-2">Drop something on the dashboard →</Link></div>
        </div>
      ) : (
        <div className="flex flex-col gap-14">
          {recentFileList.length > 0 && (
            <section aria-labelledby="files-h">
              <div className="mb-4 flex flex-wrap items-end gap-3">
                <h2 id="files-h" className="text-[24px] leading-none font-extrabold">Files <span className="font-mono text-[16px]">{recentFileList.length}</span></h2>
                <span className="h-0.5 min-w-6 flex-1 bg-[var(--ink)]" aria-hidden="true" />
              </div>
              <ul className="grid grid-cols-1 grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {recentFileList.map((f) => <li key={f.id}><RecentFileCard file={f} /></li>)}
              </ul>
              <p className="mt-3 font-mono text-[11px] font-bold">{formatBytes(recentFilesBytes())} stored for this list</p>
            </section>
          )}
          {tools.length > 0 && (
            <section aria-labelledby="tools-h">
              <div className="mb-4 flex items-end gap-3">
                <h2 id="tools-h" className="text-[24px] leading-none font-extrabold">Tools you used</h2>
                <span className="h-0.5 flex-1 bg-[var(--ink)]" aria-hidden="true" />
              </div>
              <ul className="card divide-y-2 divide-[var(--line-soft)] p-2">
                {tools.slice(0, 12).map(({ tool, at }) => (
                  <li key={tool.slug}>
                    <Link data-cat={tool.cat} data-tool={tool.slug} to={`/tools/${tool.slug}/`} className="group flex min-w-0 items-center gap-3 rounded-md px-2 py-2 hover:bg-hover">
                      <span data-cat={tool.cat} aria-hidden="true" className="flex shrink-0 items-center justify-center border-[var(--edge)] bg-[var(--cat)] text-[#111] size-8 rounded-[5px] border-2">
                        <LiveIcon name={getToolIcon(tool.slug, tool.cat)} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14px] font-bold">{tool.name}</span>
                        <span className="block truncate text-[12px] text-secondary">{relativeTime(at)} · opened 1×</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" strokeWidth={2.75} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </PageShell>
  );
}

export function NotFoundPage(_props: { onSearch: () => void }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6 text-center">
      <p className="font-mono text-[120px] leading-none font-black tracking-tighter">404</p>
      <p className="text-[22px] font-black uppercase">This page doesn’t exist</p>
      <p className="max-w-sm text-[15px]">The tool may have moved or been renamed. Search with ⌘K or head back to the dashboard.</p>
      <Link to="/" className="btn btn-primary btn-lg mt-2">Go to dashboard</Link>
    </div>
  );
}
