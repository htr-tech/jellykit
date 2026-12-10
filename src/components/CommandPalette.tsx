import { useEffect, useId, useMemo, useRef, useState, type ComponentType } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, CornerDownLeft, Home, Keyboard, Search, Settings, Shield, Star } from 'lucide-react';
import { categories, tools, type Tool } from '../data/catalog';
import toolIcons from '../data/toolIcons.json';
import { LiveIcon } from './Icon';
import { useStore } from '../lib/store';

const cn = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');


const MAC = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);
const MAC_KEYS: Record<string, string> = { mod: '⌘', shift: '⇧', alt: '⌥', ctrl: '⌃', enter: '↵', esc: 'Esc', backspace: '⌫', delete: '⌦', up: '↑', down: '↓', left: '←', right: '→' };
const PC_KEYS: Record<string, string> = { mod: 'Ctrl', shift: 'Shift', alt: 'Alt', ctrl: 'Ctrl', enter: 'Enter', esc: 'Esc', backspace: 'Backspace', delete: 'Del', up: '↑', down: '↓', left: '←', right: '→' };

function Kbd({ combo }: { combo: string }) {
  const keys = combo.split('+').map((k) => (MAC ? MAC_KEYS : PC_KEYS)[k] ?? (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)));
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={keys.join(' ')}>
      {keys.map((key, i) => (
        <kbd key={i} className="min-w-[20px] rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--surface)] px-1 text-center font-mono text-[10.5px] leading-[16px] font-bold text-primary shadow-[1.5px_1.5px_0_var(--shadow-color)]">
          {key}
        </kbd>
      ))}
    </span>
  );
}

type Item = {
  id: string;
  label: string;
  hint: string;
  icon?: ComponentType<{ className?: string; strokeWidth?: number }>;
  tool?: Tool;
  cat?: string;
  group: string;
  shortcut?: string;
  run: () => void;
};
const catById = Object.fromEntries(categories.map((c) => [c.id, c]));
const iconNames = toolIcons as Record<string, string>;

function PaletteIcon({ item }: { item: Item }) {
  if (item.tool) {
    const name = iconNames[item.tool.slug] ?? catById[item.tool.cat]?.icon ?? 'braces';
    return (
      <span data-cat={item.tool.cat} aria-hidden="true" className="flex shrink-0 items-center justify-center border-[var(--edge)] bg-[var(--cat)] text-[#111] size-8 rounded-[5px] border-2">
        <LiveIcon name={name} className="size-4" strokeWidth={2.25} />
      </span>
    );
  }
  const Icon = item.icon;
  return (
    <span data-cat={item.cat} className={cn('flex size-8 shrink-0 items-center justify-center rounded-[5px] border border-[var(--edge)]', item.cat ? 'bg-[var(--cat)] text-[#111]' : 'bg-[var(--surface)]')}>
      {Icon ? <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" />
        : item.cat && catById[item.cat] ? <LiveIcon name={catById[item.cat].icon} className="size-4" strokeWidth={2.25} /> : null}
    </span>
  );
}

export default function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const { favorites, recents } = useStore();
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listId = useId();

  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      setQ('');
      setActive(0);
      requestAnimationFrame(() => inputRef.current?.focus());
    } else if (!open && d.open) d.close();
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const go = (path: string) => () => { onClose(); navigate(path); };
    const toItem = (group: string) => (t: Tool): Item => ({
      id: `${group}:${t.slug}`, tool: t, label: t.name, hint: t.desc, group,
      run: go(`/tools/${t.slug}/`),
    });
    const nav: Item[] = [
      { id: 'nav:home', label: 'Go to Home', hint: 'Drop a file to get started', icon: Home, group: 'Navigation', run: go('/') },
      { id: 'nav:recent', label: 'Recent', hint: 'Files and tools you used', icon: Clock, group: 'Navigation', run: go('/recent/') },
      { id: 'nav:favorites', label: 'Favorites', hint: 'Your starred tools', icon: Star, group: 'Navigation', run: go('/favorites/') },
      { id: 'nav:settings', label: 'Settings', hint: 'Theme, local data, recent files', icon: Settings, group: 'Navigation', run: go('/settings/') },
      { id: 'nav:privacy', label: 'Privacy Center', hint: 'How local processing works', icon: Shield, group: 'Navigation', run: go('/privacy/') },
      { id: 'nav:shortcuts', label: 'Keyboard shortcuts', hint: 'Show all shortcuts', icon: Keyboard, group: 'Navigation', shortcut: 'shift+?', run: () => {} },
    ];
    const cats: Item[] = categories.map((c) => ({
      id: `cat:${c.id}`, label: c.title, hint: c.desc, icon: undefined, group: 'Categories', cat: c.id,
      run: go(`/${c.id}/`),
    }));
    const term = q.trim();
    if (!term) {
      const recTools = recents.slice(0, 5).map((r) => tools.find((t) => t.slug === r.slug)).filter((t): t is Tool => !!t);
      const favTools = favorites.map((s) => tools.find((t) => t.slug === s)).filter((t): t is Tool => !!t);
      const seen = new Set([...recTools, ...favTools].map((t) => t.slug));
      return [
        ...favTools.map(toItem('Favorites')),
        ...recTools.filter((t) => !favorites.includes(t.slug)).map(toItem('Recent')),
        ...cats,
        ...tools.filter((t) => !seen.has(t.slug)).map((t) => toItem(catById[t.cat]?.name ?? '')(t)),
        ...nav,
      ];
    }
    const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
    const scoreTerm = (term: string, t: Tool) => {
      const name = norm(t.name);
      const parts = name.split(/[\s\-⇄/]+/);
      if (name === term) return 100;
      if (name.startsWith(term)) return 80;
      if (parts.some((p) => p.startsWith(term))) return 65;
      if (name.includes(term)) return 50;
      if (norm(catById[t.cat]?.name ?? '').startsWith(term)) return 22;
      if (norm(t.desc).includes(term)) return 15;
      let matched = 0, first = -1, last = -1;
      for (let a = 0; a < name.length && matched < term.length; a++) {
        if (name[a] === term[matched]) { if (first < 0) first = a; last = a; matched++; }
      }
      if (matched < term.length) return 0;
      const coverage = term.length / (last - first + 1);
      return term.length >= 2 && coverage > 0.5 ? 10 * coverage : 0;
    };
    const lower = norm(term);
    const words = lower.trim().split(/\s+/).filter(Boolean);
    const found = tools
      .map((t) => ({ t, score: words.reduce((sum, w) => sum + scoreTerm(w, t), 0) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.t);
    const favSet = new Set(favorites);
    const favItems = found.filter((t) => favSet.has(t.slug)).map(toItem('Favorites'));
    const toolItems = found.filter((t) => !favSet.has(t.slug)).map(toItem('Tools'));
    const catItems = cats.filter((c) => c.label.toLowerCase().includes(lower) || c.id.includes(lower));
    return [
      ...favItems,
      ...toolItems,
      ...catItems,
      ...nav.filter((n) => n.label.toLowerCase().includes(lower)),
    ];
  }, [q, favorites, recents, navigate, onClose]);

  useEffect(() => setActive(0), [q]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search tools"
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === dialogRef.current) onClose(); }}
      className="glass-floating anim-pop m-auto mt-[11vh] w-[min(94vw,720px)] overflow-hidden rounded-xl p-0 text-primary max-md:mt-3"
    >
      {open && (
        <div
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(items.length - 1, a + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); items[active]?.run(); }
            else if (e.key === 'Home' && e.ctrlKey) setActive(0);
            else if (e.key === 'End' && e.ctrlKey) setActive(items.length - 1);
          }}
          className="relative"
        >
          <div className="relative flex h-16 items-center gap-3 border-b border-[var(--edge)] px-5">
            <Search className="size-5 shrink-0" strokeWidth={2.75} aria-hidden="true" />
            <input
              ref={inputRef}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tools, categories, recent files…"
              className="h-full flex-1 bg-transparent text-[18px] font-semibold tracking-[-0.01em] text-primary placeholder:text-[var(--ink-4)] focus:outline-none"
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={items[active] ? `${listId}-${active}` : undefined}
              aria-autocomplete="list"
              spellCheck={false}
              autoComplete="off"
            />
            <Kbd combo="esc" />
          </div>
          <div ref={listRef} id={listId} role="listbox" aria-label="Results" className="relative max-h-[min(60vh,460px)] overflow-y-auto p-2">
            {items.length === 0 && <p className="px-3 py-10 text-center text-[15px] font-semibold">Nothing matches “{q}”.</p>}
            {(() => {
              let last = '';
              return items.map((item, i) => {
                const header = item.group !== last ? item.group : null;
                last = item.group;
                return (
                  <div key={item.id}>
                    {header && (
                      <div className="label px-3 pt-3 pb-1.5" aria-hidden="true">
                        {header === 'Favorites' && <Star className="me-1 inline size-3 fill-current" />}
                        {header}
                      </div>
                    )}
                    <div
                      id={`${listId}-${i}`}
                      data-index={i}
                      role="option"
                      aria-selected={i === active}
                      onMouseMove={() => setActive(i)}
                      onClick={item.run}
                      className={cn(
                        'flex h-12 cursor-pointer items-center gap-3 rounded-md border-2 px-2.5 transition-colors duration-[var(--dur-fast)]',
                        i === active ? 'border-[var(--edge)] bg-[var(--yellow)] text-[#111] [&_.text-secondary]:text-[#2a2824]' : 'border-transparent',
                      )}
                    >
                      <PaletteIcon item={item} />
                      <span className="max-w-[55%] shrink-0 truncate text-[14.5px] font-bold">{item.label}</span>
                      <span className="min-w-0 truncate text-xs text-secondary">{item.hint}</span>
                      <span className="ms-auto shrink-0">
                        {item.shortcut ? <Kbd combo={item.shortcut} /> : i === active && <CornerDownLeft className="size-4" strokeWidth={2.5} aria-hidden="true" />}
                      </span>
                    </div>
                  </div>
                );
              });
            })()}
          </div>
          <div className="relative flex h-11 items-center gap-4 border-t border-[var(--edge)] bg-[var(--surface-2)] px-5 text-xs font-semibold">
            <span className="flex items-center gap-1"><Kbd combo="up" /><Kbd combo="down" /> navigate</span>
            <span className="flex items-center gap-1"><Kbd combo="enter" /> open</span>
            <span className="local-note ms-auto">552 tools · runs locally</span>
          </div>
        </div>
      )}
    </dialog>
  );
}
