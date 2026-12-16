import { categoryLiveSlugs, lazyLiveTool, liveToolSlugs } from './lazy-map';
import type { ComponentType } from 'react';

export const liveTools: Record<string, ComponentType> = Object.fromEntries(
  [...liveToolSlugs].filter((slug) => !categoryLiveSlugs.includes(slug))
    .map((slug) => [slug, lazyLiveTool(slug)!]),
);

export { liveToolSlugs };

