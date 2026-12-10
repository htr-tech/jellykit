import categoryPages from '../data/categoryPages.json';
import { categoryById } from '../data/catalog';

const iconMap: Record<string, string> = {};
for (const page of Object.values(categoryPages as Record<string, { tools?: Array<{ slug: string; icon?: string }> }>)) {
  for (const t of page.tools ?? []) {
    if (t.slug && t.icon && !iconMap[t.slug]) iconMap[t.slug] = t.icon;
  }
}

export function getToolIcon(slug: string, cat?: string): string {
  return iconMap[slug] || (cat ? categoryById[cat]?.icon : undefined) || 'sparkles';
}
