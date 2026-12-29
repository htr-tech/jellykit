import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Code2, LayoutGrid, ArrowRight, Star, Clock,
  Lock, ServerOff, UserX,
} from 'lucide-react';
import { DashboardBar } from '../components/TopBar';
import Dropzone from '../components/Dropzone';
import Footer from '../components/Footer';
import { CatIcon, LiveIcon } from '../components/Icon';
import { QuickTile, ToolRow, FeatureCard, FavoriteButton } from '../components/ToolCard';
import { RecentFileCard } from '../components/RecentFileCard';
import { useRecentFiles, relativeTime } from '../lib/recent-files';
import { getToolIcon } from '../lib/tool-icon';
import {
  toolBySlug, categories, toolsInCategory, categoryCount,
  quickActions, commonTasks, featuredByCategory, mostUsed,
} from '../data/catalog';
import { useStore } from '../lib/store';
import type { Tool } from '../data/catalog';

function pick(slugs: string[]): Tool[] {
  return slugs.map((s) => toolBySlug[s]).filter(Boolean);
}

function SectionHead({ label, title, link, linkText, cat }: { label?: string; title: string; link?: string; linkText?: string; cat?: string }) {
  return (
    <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-2" data-cat={cat}>
      <div>
        {label && <p className="label">{label}</p>}
        <h2 className="mt-1 text-[26px] leading-[0.98] font-extrabold tracking-[-0.035em] md:text-[32px]">{title}</h2>
      </div>
      {link && (
        <Link to={link} className="ms-auto inline-flex items-center gap-1 text-[13.5px] font-bold hover:underline hover:decoration-2">
          {linkText} <ArrowRight className="size-3.5" />
        </Link>
      )}
    </div>
  );
}

export default function Home({ onSearch }: { onSearch: () => void }) {
  const { favorites, recents } = useStore();
  const recentFileList = useRecentFiles();
  useEffect(() => {
    document.title = 'Jellykit';
  }, []);
  const favTools = pick(favorites);
  const recentTools = pick(recents.map((r) => r.slug));
  const used = pick(mostUsed).slice(0, 20);

  return (
    <div className="h-full overflow-y-auto">
      <DashboardBar title="Dashboard" onSearch={onSearch} home />
      <div className="mx-auto flex w-full max-w-[1320px] flex-col gap-16 px-4 pt-6 pb-24 md:gap-20 md:px-10 md:pt-10">
        {/* Hero */}
        <section aria-label="Jellykit" className="grid grid-cols-1 items-stretch gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:gap-10">
          <div className="anim-rise flex flex-col justify-between gap-8">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <p className="label flex items-center gap-2">
                  <span className="inline-block size-2.5 rounded-full border border-[var(--edge)] bg-[var(--mint)]" aria-hidden="true" />
                  Runs in your browser
                </p>
              </div>
              <p className="mt-3 flex max-w-xl items-start gap-2 text-[13px] leading-snug font-medium text-[var(--ink-2)]">
                <span>
                  The open-source, near-identical clone of <strong className="font-bold text-[var(--ink)]">jellykit.site</strong> with every tool working locally in your browser. Nothing is uploaded.
                </span>
              </p>
              <h1 className="mt-4 text-[42px] leading-[0.95] font-extrabold tracking-[-0.04em] sm:text-[56px] lg:text-[clamp(40px,7vh,68px)]">
                <span className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.6em] font-bold tracking-[-0.03em]">
                  Jellykit.
                  <span className="inline-flex items-center rounded-full border border-[var(--edge)] bg-[var(--yellow)] px-2.5 py-1 text-[13px] leading-none font-bold tracking-normal text-[#111]">
                    The Opensourced
                  </span>
                </span>
                Everything
                <br />
                you need.
                <br />
                <span className="text-[0.6em] font-bold tracking-[-0.03em]">
                  Right in your <span className="mark mt-2 bg-[var(--yellow)] px-2">browser.</span>
                </span>
              </h1>
              <p className="mt-5 max-w-[34rem] text-[16px] leading-snug font-medium md:text-[17px]">
                Images. PDFs. Data. Code. Files.{' '}
                <span className="font-black">All processed directly inside your browser</span>, your files never leave this device.
              </p>
              <p className="mt-3 max-w-[34rem] text-[14px] leading-relaxed text-[var(--ink-3)] md:text-[15px]">
                551 free tools to edit photos, compress images, merge and sign PDFs, clean up data, format code and convert files. No sign-up, no install.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <a href="https://github.com/htr-tech/jellykit" target="_blank" rel="noopener noreferrer" className="press inline-flex h-11 items-center gap-2 rounded-md border border-[var(--edge)] bg-[var(--yellow)] px-4 text-[15px] font-black text-[#111] shadow-[var(--sh-sm)]">
                  <Code2 className="size-4" /> Open source
                </a>
                <Link to="/tools/" className="press inline-flex h-11 items-center gap-2 rounded-md border border-[var(--edge)] bg-[var(--surface)] px-4 text-[15px] font-black shadow-[var(--sh-sm)]">
                  <LayoutGrid className="size-4" /> All 551 tools
                </Link>
              </div>
              <div className="lg:hidden"><Dropzone /></div>
            </div>
          </div>

          {/* Desktop dropzone */}
          <div className="anim-rise self-start [animation-delay:60ms] hidden w-full lg:block">
            <Dropzone />
          </div>
        </section>

        {/* Quick actions */}
        <section data-cat="text">
          <SectionHead label="Jump in" title="Quick actions" link="/tools/" linkText="All tools" />
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
            {pick(quickActions).map((t) => <QuickTile key={t.slug} tool={t} />)}
          </div>
        </section>

        {/* Recent files + Your tools + Most used */}
        <section aria-label="Your workspace" className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <div className="mb-4 flex items-end gap-4">
              <h2 className="text-[24px] leading-none font-extrabold tracking-[-0.03em]">Recent files</h2>
              <span className="h-px flex-1 bg-[var(--edge)]" aria-hidden="true" />
              <Link to="/recent/" className="text-xs font-semibold hover:underline hover:decoration-2">All →</Link>
            </div>
            {recentFileList.length === 0 ? (
              <div className="card-flat flex flex-col items-center gap-2 p-8 text-center">
                <Clock className="size-6 text-[var(--ink-3)]" />
                <p className="text-[15px] font-bold">Nothing here yet</p>
                <p className="max-w-[36ch] text-[13px] text-[var(--ink-3)]">
                  Files you open show up here so you can pick up where you left off. Only names and thumbnails are kept, in this browser.
                </p>
              </div>
            ) : (
              <ul className="grid grid-cols-1 grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
                {recentFileList.map((f) => <li key={f.id}><RecentFileCard file={f} /></li>)}
              </ul>
            )}
            {recentTools.length > 0 && (
              <div className="mt-5 flex flex-wrap items-center gap-2">
                <span className="label me-1">Recently used</span>
                {recentTools.slice(0, 6).map((t) => (
                  <Link key={t.slug} to={`/tools/${t.slug}/`} className="chip gap-2 ps-1">
                    <span data-cat={t.cat} aria-hidden="true" className="flex shrink-0 items-center justify-center border-[var(--edge)] bg-[var(--cat)] text-[#111] size-6 rounded-[4px] border-[1.5px]">
                      <LiveIcon name={getToolIcon(t.slug, t.cat)} className="size-3.5" />
                    </span>
                    {t.name}
                    <span className="font-mono text-[10px] opacity-60">{relativeTime(recents.find((r) => r.slug === t.slug)?.at ?? Date.now())}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <div>
            <div className="mb-4 flex items-end gap-4">
              <h2 className="text-[24px] leading-none font-extrabold tracking-[-0.03em]">Your tools</h2>
              <span className="h-px flex-1 bg-[var(--edge)]" aria-hidden="true" />
            </div>
            {favTools.length === 0 ? (
              <div className="card p-3">
                <div className="flex flex-col items-start gap-2 p-3">
                  <Star className="size-6" />
                  <p className="text-[16px] font-bold">Pin your favorites</p>
                  <p className="text-[13px]">Tap the star on any tool to keep it here. Favorites are stored in this browser.</p>
                </div>
              </div>
            ) : (
              <div className="card p-3">
                <ul className="flex flex-col gap-0.5">
                  {favTools.map((t) => (
                    <li key={t.slug} className="group flex items-center gap-1 rounded-md border-2 border-transparent pr-1 hover:border-[var(--edge)] hover:bg-[var(--surface)]">
                      <Link to={`/tools/${t.slug}/`} className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2">
                        <span data-cat={t.cat} aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[5px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111]">
                          <LiveIcon name={getToolIcon(t.slug, t.cat)} className="size-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block truncate text-[14px] font-black">{t.name}</span>
                          <span className="block truncate text-[12px] text-secondary">{t.desc}</span>
                        </span>
                      </Link>
                      <FavoriteButton slug={t.slug} size="sm" />
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </section>

        <section data-cat="developer">
          <SectionHead label="Top 20" title="Most used" link="/tools/" linkText="All 551 tools" />
          <p className="-mt-3 mb-4 text-[13.5px] text-[var(--ink-3)]">The 20 tools people open most, ranked by anonymous visit counts.</p>
          <div className="grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 xl:grid-cols-3">
            {used.map((t, i) => <ToolRow key={t.slug} tool={t} index={i} />)}
          </div>
        </section>

        {/* Common tasks */}
        <section data-cat="design">
          <SectionHead title="Common tasks" />
          <div className="flex flex-wrap gap-2">
            {pick(commonTasks).map((t) => (
              <Link key={t.slug} to={`/tools/${t.slug}/`} data-cat={t.cat} className="chip">
                <span className="size-2 rounded-full border border-[var(--edge-strong)] bg-[var(--cat)]" aria-hidden="true" />
                {t.name}
              </Link>
            ))}
          </div>
        </section>

        {/* Browse categories */}
        <section data-cat="utilities">
          <SectionHead title="Browse 551 tools" link="/tools/" linkText="All 551 tools" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {categories.map((c) => (
              <Link key={c.id} to={`/${c.id}/`} data-cat={c.id} className="press flex items-center gap-3 rounded-[var(--r)] border border-[var(--edge)] bg-[var(--surface)] p-3.5 shadow-[var(--sh-sm)]">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--cat)] text-[#111]">
                  <CatIcon cat={c.id} className="size-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[14.5px] font-extrabold">{c.name}</span>
                  <span className="block truncate text-[12px] text-[var(--ink-3)]">{c.desc}</span>
                </span>
                <span className="shrink-0 font-mono text-[12px] font-bold text-[var(--ink-3)]">{categoryCount(c.id)}</span>
              </Link>
            ))}
          </div>
        </section>

        {/* Per-category sections */}
        {categories.map((c, ci) => {
          const list = toolsInCategory(c.id);
          const featured = pick(featuredByCategory[c.id] || []).filter((t) => t.cat === c.id);
          const rest = list.filter((t) => !featured.some((f) => f.slug === t.slug));
          return (
            <section key={c.id} data-cat={c.id}>
              <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-2">
                <div>
                  <p className="label">{String(ci + 1).padStart(2, '0')} {c.name}</p>
                  <h2 className="mt-1 text-[26px] leading-[0.98] font-extrabold tracking-[-0.035em] md:text-[32px]">{c.title}</h2>
                  <p className="mt-1 text-[14px] text-[var(--ink-3)]">{c.desc}</p>
                </div>
                <Link to={`/${c.id}/`} className="ms-auto inline-flex items-center gap-1 text-[13.5px] font-bold hover:underline hover:decoration-2">
                  All {list.length} {c.name} tools <ArrowRight className="size-3.5" />
                </Link>
              </div>
              {featured.length > 0 && (
                <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {featured.map((t) => <FeatureCard key={t.slug} tool={t} />)}
                </div>
              )}
              {rest.length > 0 && (
                <div className="grid grid-cols-1 gap-x-5 gap-y-0.5 sm:grid-cols-2 xl:grid-cols-3">
                  {rest.slice(0, 9).map((t) => (
                    <Link key={t.slug} to={`/tools/${t.slug}/`} className="flex min-w-0 items-baseline gap-2 rounded-md px-2 py-1.5 text-[13px] hover:bg-[var(--surface)]">
                      <span className="shrink-0 font-bold">{t.name}</span>
                      <span className="min-w-0 flex-1 truncate text-[12px] text-[var(--ink-3)]">{t.desc}</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          );
        })}

        {/* Privacy */}
        <section data-cat="security">
          <div className="card grid grid-cols-[minmax(0,1fr)] gap-8 p-6 md:grid-cols-2 md:p-10">
            <div>
              <p className="label">12 Privacy</p>
              <h2 className="mt-2 text-[30px] leading-[0.98] font-extrabold tracking-[-0.035em] md:text-[38px]">Your files are processed locally.</h2>
              <ul className="mt-6 flex flex-col gap-3.5">
                {[
                  { icon: <ServerOff className="size-4" />, b: 'No uploads', t: 'Files are read by this tab and processed with browser APIs.' },
                  { icon: <UserX className="size-4" />, b: 'No account', t: 'Nothing to sign in to. No tracking of your files.' },
                  { icon: <Lock className="size-4" />, b: 'No cloud AI', t: 'No external processing services, ever.' },
                  { icon: <Clock className="size-4" />, b: 'Works offline', t: 'Once loaded, the tools keep working without a connection.' },
                ].map((x) => (
                  <li key={x.b} className="flex items-start gap-3">
                    <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--surface-2)]">{x.icon}</span>
                    <span className="text-[14px] leading-snug"><span className="font-bold">{x.b}</span> <span className="text-[var(--ink-3)]">{x.t}</span></span>
                  </li>
                ))}
              </ul>
              <Link to="/privacy/" className="btn btn-primary mt-6">How it works <ArrowRight className="size-4" /></Link>
            </div>
            <div>
              <p className="label mb-3">Privacy tools · {categoryCount('security')}</p>
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                {toolsInCategory('security').slice(0, 8).map((t) => <ToolRow key={t.slug} tool={t} />)}
              </div>
            </div>
          </div>
        </section>

      </div>
      <Footer />
    </div>
  );
}
