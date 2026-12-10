import raw from './directory.json';

export type DirLink = { name: string; href: string };
export type DirTool = {
  name: string;
  href: string;
  desc: string;
  open: string;
};
export type DirSection = {
  id: string;
  title: string;
  pageHref: string;
  pageText: string;
  tools: DirTool[];
  alsoOnLabel: string;
  alsoOn: DirLink[];
};
export type Directory = {
  title: string;
  intro: string;
  pills: { name: string; count: number; href: string }[];
  glanceHead: string[];
  glance: { name: string; href: string; count: number; covers: string; most: DirLink[] }[];
  sections: DirSection[];
};

type RawDirectory = Omit<Directory, 'glance'> & {
  glance: { name: string; href: string; count: number; covers: string; most: { text: string; href: string }[] }[];
};
const rawDir = raw as unknown as RawDirectory;

export const directory: Directory = {
  ...rawDir,
  glance: rawDir.glance.map((g) => ({
    ...g,
    most: g.most.map((m) => ({ name: m.text, href: m.href })),
  })),
};

export const categoryCounts: Record<string, number> = Object.fromEntries(
  directory.pills.map((p) => [p.href.replace(/\//g, ''), p.count]),
);
export const sectionByCat: Record<string, DirSection> = Object.fromEntries(
  directory.sections.map((s) => [s.id, s]),
);
