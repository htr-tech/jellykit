import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import type { Tool } from '../data/catalog';
import type { DirTool } from '../data/directory';
import { useStore, toggleFavorite } from '../lib/store';
import { CatIcon } from './Icon';

export function FavoriteButton({ slug, size = 'md' }: { slug: string; size?: 'sm' | 'md' }) {
  const { favorites } = useStore();
  const on = favorites.includes(slug);
  return (
    <button
      type="button"
      aria-label={on ? 'Remove from favorites' : 'Add to favorites'}
      aria-pressed={on}
      title={on ? 'Remove from favorites' : 'Add to favorites'}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleFavorite(slug);
      }}
      className={[
        'inline-flex shrink-0 items-center justify-center rounded-md transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-35 text-primary hover:bg-hover active:bg-active [&_svg]:transition-transform active:[&_svg]:scale-75',
        size === 'sm' ? 'size-7' : 'size-8',
        on ? 'text-[#111]' : '',
      ].join(' ')}
    >
      <Star className={size === 'sm' ? 'size-4' : 'size-[18px]'} fill={on ? 'var(--yellow)' : 'none'} strokeWidth={2.25} />
    </button>
  );
}

export function ToolRow({ tool, index }: { tool: Tool; index?: number }) {
  return (
    <Link
      to={`/tools/${tool.slug}/`}
      data-cat={tool.cat}
      className="group flex items-center gap-3 rounded-md border border-transparent px-2 py-2 transition-colors hover:border-[var(--edge)] hover:bg-[var(--surface)] hover:shadow-[var(--sh-sm)]"
    >
      {index !== undefined && (
        <span className="w-5 shrink-0 text-center font-mono text-[11px] font-bold text-[var(--ink-4)]">{index + 1}</span>
      )}
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--edge)] bg-[var(--cat)] text-[#111]">
        <CatIcon cat={tool.cat} className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13.5px] font-bold">{tool.name}</span>
        <span className="block truncate text-[12px] text-[var(--ink-3)]">{tool.desc}</span>
      </span>
    </Link>
  );
}

export function QuickTile({ tool }: { tool: Tool }) {
  return (
    <Link
      to={`/tools/${tool.slug}/`}
      data-cat={tool.cat}
      className="press flex items-center gap-2.5 rounded-[var(--r)] border border-[var(--edge)] bg-[var(--surface)] px-3 py-2.5 shadow-[var(--sh-sm)]"
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--edge)] bg-[var(--cat)] text-[#111]">
        <CatIcon cat={tool.cat} className="size-4" />
      </span>
      <span className="min-w-0 flex-1 truncate text-[13px] font-bold">{tool.name}</span>
    </Link>
  );
}

export function ToolDirCard({ tool }: { tool: DirTool }) {
  return (
    <li className="dir-card">
      <h3>
        <Link to={tool.href}>{tool.name}</Link>
      </h3>
      <p>{tool.desc}</p>
      <Link to={tool.href} className="dir-open">
        Open {tool.name} →
      </Link>
    </li>
  );
}

export function FeatureCard({ tool, badge }: { tool: Tool; badge?: string }) {
  return (
    <Link
      to={`/tools/${tool.slug}/`}
      data-cat={tool.cat}
      className="press relative flex flex-col gap-2 overflow-hidden rounded-[var(--r)] border border-[var(--edge)] bg-[var(--surface)] p-3.5 shadow-[var(--sh-sm)]"
    >
      <div className="flex items-center gap-2">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-[6px] border border-[var(--edge)] bg-[var(--cat)] text-[#111]">
          <CatIcon cat={tool.cat} className="size-4" />
        </span>
        <span className="label">
          {tool.catName}
          {badge ? ` · ${badge}` : ''}
        </span>
        <span className="ms-auto">
          <FavoriteButton slug={tool.slug} size="sm" />
        </span>
      </div>
      <h3 className="text-[16px] leading-tight font-extrabold tracking-[-0.02em]">{tool.name}</h3>
      <p className="line-clamp-2 text-[13px] leading-snug text-[var(--ink-3)]">{tool.desc}</p>
      <span className="mt-auto pt-1 text-[12px] font-bold text-[var(--ink-2)]">Open →</span>
    </Link>
  );
}
