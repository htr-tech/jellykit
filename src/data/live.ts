import liveMetaRaw from './liveMeta.json';
import { categories, tools, toolBySlug, type Tool } from './catalog';

export type LiveToolMeta = {
  impl?: string;
  keywords?: string[];
  related?: string[];
  accepts?: string[];
  alsoIn?: string[];
  featured?: boolean;
};

const liveData = liveMetaRaw as { popular: string[]; meta: Record<string, LiveToolMeta> };
export const livePopularSlugs: string[] = liveData.popular;

export function liveMetaFor(slug: string): LiveToolMeta {
  return liveData.meta[slug] ?? { impl: slug, keywords: [], related: [], accepts: [], alsoIn: [], featured: false };
}

export function liveToolHref(slug: string): string {
  return `/tools/${slug}/`;
}

export function liveCategoryName(cat: string): string {
  return categories.find((c) => c.id === cat)?.name ?? cat;
}

export function liveCategoryHref(cat: string): string {
  return `/${cat}/`;
}

export function liveRelatedTools(toolOrSlug: string | Tool, limit = 12): Tool[] {
  const tool = typeof toolOrSlug === 'string' ? toolBySlug[toolOrSlug] : toolOrSlug;
  if (!tool) return [];
  const meta = liveMetaFor(tool.slug);
  const out: Tool[] = [];
  const add = (candidate: Tool | undefined) => {
    if (candidate && candidate.slug !== tool.slug && !out.includes(candidate)) out.push(candidate);
  };

  for (const slug of meta.related ?? []) add(toolBySlug[slug]);

  const impl = meta.impl ?? tool.slug;
  for (const t of tools) {
    if ((liveMetaFor(t.slug).impl ?? t.slug) === impl) add(t);
  }

  const sharedAccepts = new Set((meta.accepts ?? []).filter((a) => a !== 'any'));
  const scored = tools
    .filter((t) => t.cat === tool.cat || (liveMetaFor(t.slug).alsoIn ?? []).includes(tool.cat))
    .map((t) => {
      const m = liveMetaFor(t.slug);
      const score =
        2 * (m.accepts ?? []).filter((a) => sharedAccepts.has(a)).length +
        (m.featured ? 1 : 0) +
        (livePopularSlugs.includes(t.slug) ? 1 : 0);
      return { t, score };
    })
    .sort((a, b) => b.score - a.score);
  for (const { t } of scored) add(t);
  return out.slice(0, limit);
}
