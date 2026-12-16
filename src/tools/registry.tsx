import { Suspense, lazy, type ComponentType } from 'react';
import { liveTools } from './shared';
import { toolBySlug } from '../data/catalog';


function LoadingTool() {
  return (
    <div className="card p-6 text-[13px] font-semibold text-[var(--ink-3)]">
      Loading tool…
    </div>
  );
}

const markupSlugs = ['html-formatter', 'html-minifier', 'css-formatter', 'css-minifier'] as const;
const markupLoader = () => import('./developer').then((m) => m.developerTools);

function lazyCategory(
  loader: () => Promise<Record<string, ComponentType>>,
  slugs: readonly string[],
): Record<string, ComponentType> {
  return Object.fromEntries(
    slugs.map((slug) => {
      const Lazy = lazy(async () => ({ default: (await loader())[slug] }));
      return [
        slug,
        function LazyTool() {
          return (
            <Suspense fallback={<LoadingTool />}>
              <Lazy />
            </Suspense>
          );
        },
      ];
    }),
  );
}

export const toolComponents: Record<string, ComponentType> = {
  ...lazyCategory(markupLoader, markupSlugs),
  ...liveTools,
} as Record<string, ComponentType>;

Object.keys(toolComponents).forEach((k) => { if (!toolBySlug[k]) delete toolComponents[k]; });

export const implementedCount = Object.keys(toolComponents).length;
