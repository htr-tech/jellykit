import { Link } from 'react-router-dom';
import { DashboardBar } from '../components/TopBar';
import Footer from '../components/Footer';
import { CatIcon } from '../components/Icon';
import { ToolDirCard } from '../components/ToolCard';
import { directory } from '../data/directory';

function Dot() {
  return <span className="mx-1 text-[var(--ink-3)]">·</span>;
}

export default function ToolsIndex(_props: { onSearch?: () => void }) {
  const { pills, glanceHead, glance, sections } = directory;
  return (
    <div className="h-full overflow-y-auto">
      <DashboardBar title="All tools" />
      <div className="mx-auto max-w-[1180px] px-4 pt-8 pb-24 md:px-10 md:pt-12">
        <header className="mb-10 flex flex-wrap items-end gap-6 border-b border-[var(--edge)] pb-6">
          <div className="min-w-0 flex-1">
            <h1 className="text-[52px] leading-[0.86] font-extrabold tracking-[-0.05em] md:text-[80px]">
              {directory.title}
            </h1>
            <p className="mt-4 max-w-2xl text-[17px] leading-snug font-medium">{directory.intro}</p>
          </div>
        </header>

        <div className="flex flex-wrap gap-2">
          {pills.map((p) => (
            <Link
              key={p.href}
              to={p.href}
              data-cat={p.href.replace(/\//g, '')}
              className="inline-flex h-8 items-center gap-1.5 rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2.5 text-[13px] font-bold shadow-[var(--sh-sm)] transition-transform hover:-translate-x-px hover:-translate-y-px hover:shadow-[var(--sh)]"
            >
              {p.name}
              <span className="font-mono text-[11px] font-bold opacity-70">{p.count}</span>
            </Link>
          ))}
        </div>

        <h2 className="mt-12 mb-5 text-[30px] leading-[0.95] font-extrabold tracking-[-0.04em] md:text-[38px]">
          Categories at a glance
        </h2>
        <div className="overflow-x-auto rounded-[4px] border border-[var(--edge)]">
          <table className="w-full border-collapse text-left text-[14px]">
            <thead>
              <tr>
                {glanceHead.map((h, i) => (
                  <th key={h} className={`border-b border-[var(--edge)] px-3 py-3 font-black whitespace-nowrap${i === 3 ? ' hidden md:table-cell' : ''}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {glance.map((row, i) => (
                <tr key={row.name} className={i === glance.length - 1 ? '' : 'border-b border-[var(--edge)]'}>
                  <th className="px-3 py-3 text-left align-middle whitespace-nowrap">
                    <Link
                      to={row.href}
                      data-cat={row.href.replace(/\//g, '')}
                      className="font-bold underline decoration-2 underline-offset-2 hover:decoration-[3px]"
                    >
                      {row.name}
                    </Link>
                  </th>
                  <td className="px-3 py-3 align-middle">{row.count}</td>
                  <td className="px-3 py-3 align-middle text-[var(--ink-3)]">{row.covers}</td>
                  <td className="hidden px-3 py-3 align-middle md:table-cell">
                    {row.most.map((m, j) => (
                      <span key={m.href + j}>
                        {j > 0 && <span className="mx-1 text-[var(--ink-3)]">·</span>}
                        <Link
                          to={m.href}
                          className="underline decoration-2 underline-offset-2 hover:decoration-[3px]"
                        >
                          {m.name}
                        </Link>
                      </span>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-16">
          {sections.map((s) => (
            <section
              key={s.id}
              id={s.id}
              data-cat={s.id}
              aria-labelledby={`${s.id}-h`}
              className="mb-14 scroll-mt-6"
            >
              <div className="mb-5 flex flex-wrap items-end gap-x-4 gap-y-2">
                <span
                  data-cat={s.id}
                  className="flex size-10 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--cat)] text-[#111]"
                >
                  <CatIcon cat={s.id} className="size-5" />
                </span>
                <h2
                  id={`${s.id}-h`}
                  className="text-[30px] leading-[0.95] font-extrabold tracking-[-0.04em] md:text-[38px]"
                >
                  {s.title}
                </h2>
                <Link
                  to={s.pageHref}
                  className="ms-auto text-[14px] font-bold hover:underline hover:decoration-2"
                >
                  {s.pageText}
                </Link>
              </div>
              <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
                {s.tools.map((t) => (
                  <ToolDirCard key={t.href} tool={t} />
                ))}
              </ul>
              {s.alsoOn.length > 0 && (
                <p className="mt-4 text-[13px] text-[var(--ink-2)]">
                  {s.alsoOnLabel}:{' '}
                  {s.alsoOn.map((a, i) => (
                    <span key={a.href + i}>
                      {i > 0 && <>{' '}<Dot />{' '}</>}
                      <Link to={a.href} className="underline decoration-2 underline-offset-2">{a.name}</Link>
                    </span>
                  ))}
                </p>
              )}
            </section>
          ))}
        </div>
      </div>
      <Footer />
    </div>
  );
}
