import { useSyncExternalStore } from 'react';

export type Recent = { slug: string; name: string; cat: string; at: number };
export type Theme = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';

type State = {
  favorites: string[];
  recents: Recent[];
  theme: Theme;
  resolved: ResolvedTheme;
  sidebarCollapsed: boolean;
  recentFilesOn: boolean;
  keepCopiesOn: boolean;
};

const KEY_FAV = 'jk_favorites';
const KEY_RECENT = 'jk_recents';
const KEY_THEME = 'jk_theme';
const KEY_SIDEBAR = 'jk_sidebar_collapsed';
const KEY_RECENT_FILES = 'jk_recent_files_on';
const KEY_KEEP_COPIES = 'jk_recent_copies_on';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function readBool(key: string, fallback: boolean): boolean {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    return raw === '1' || raw === 'true';
  } catch {
    return fallback;
  }
}

function readTheme(): Theme {
  try {
    const stored = localStorage.getItem(KEY_THEME);
    if (!stored) return 'system';
    const v = stored.replace(/^"|"$/g, '');
    if (v === 'dark' || v === 'light' || v === 'system') return v;
  } catch {}
  return 'system';
}

function resolve(theme: Theme): ResolvedTheme {
  if (theme !== 'system') return theme;
  try {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

let state: State = {
  favorites: read<string[]>(KEY_FAV, []),
  recents: read<Recent[]>(KEY_RECENT, []),
  theme: readTheme(),
  resolved: 'light',
  sidebarCollapsed: readBool(KEY_SIDEBAR, false),
  recentFilesOn: readBool(KEY_RECENT_FILES, true),
  keepCopiesOn: readBool(KEY_KEEP_COPIES, false),
};

const listeners = new Set<() => void>();
function emit() {
  for (const l of listeners) l();
}

function applyTheme(theme: Theme): ResolvedTheme {
  const r = resolve(theme);
  if (typeof document !== 'undefined') {
    if (r === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
    else document.documentElement.removeAttribute('data-theme');
  }
  return r;
}
state = { ...state, resolved: applyTheme(state.theme) };

function save() {
  try {
    localStorage.setItem(KEY_FAV, JSON.stringify(state.favorites));
    localStorage.setItem(KEY_RECENT, JSON.stringify(state.recents));
    localStorage.setItem(KEY_THEME, JSON.stringify(state.theme));
    localStorage.setItem(KEY_SIDEBAR, state.sidebarCollapsed ? '1' : '0');
    localStorage.setItem(KEY_RECENT_FILES, state.recentFilesOn ? '1' : '0');
    localStorage.setItem(KEY_KEEP_COPIES, state.keepCopiesOn ? '1' : '0');
  } catch {}
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot() {
  return state;
}

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  const onChange = () => {
    if (state.theme === 'system') {
      state = { ...state, resolved: applyTheme('system') };
      emit();
    }
  };
  if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onChange);
  else if (typeof mq.addListener === 'function') mq.addListener(onChange);
}

export function useStore(): State {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

export function toggleFavorite(slug: string) {
  const has = state.favorites.includes(slug);
  state = {
    ...state,
    favorites: has ? state.favorites.filter((s) => s !== slug) : [...state.favorites, slug],
  };
  save();
  emit();
}

export function addRecent(slug: string, name: string, cat: string) {
  if (!slug) return;
  if (!state.recentFilesOn) return;
  const next = [{ slug, name, cat, at: Date.now() }, ...state.recents.filter((r) => r.slug !== slug)].slice(0, 12);
  state = { ...state, recents: next };
  save();
  emit();
}

export function clearRecents() {
  state = { ...state, recents: [] };
  save();
  emit();
}

export function setTheme(theme: Theme) {
  state = { ...state, theme, resolved: applyTheme(theme) };
  save();
  emit();
}

export function toggleTheme() {
  setTheme(state.resolved === 'dark' ? 'light' : 'dark');
}

export function toggleSidebar() {
  state = { ...state, sidebarCollapsed: !state.sidebarCollapsed };
  save();
  emit();
}

export function setSidebarCollapsed(v: boolean) {
  state = { ...state, sidebarCollapsed: v };
  save();
  emit();
}

export function setRecentFilesOn(v: boolean) {
  state = { ...state, recentFilesOn: v };
  if (!v) state = { ...state, recents: [] };
  save();
  emit();
}

export function setKeepCopiesOn(v: boolean) {
  state = { ...state, keepCopiesOn: v };
  save();
  emit();
}

export function localDataBytes(): number {
  try {
    let total = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('jk_')) continue;
      const v = localStorage.getItem(k) || '';
      total += (k.length + v.length) * 2;
    }
    return total;
  } catch {
    return 0;
  }
}

export function formatBytes(n: number): string {
  if (n <= 0) return '0 B';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export function eraseAllLocalData() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('jk_')) keys.push(k);
    }
    for (const k of keys) localStorage.removeItem(k);
  } catch {}
  try {
    window.location.reload();
  } catch {}
}

export function isFavorite(slug: string): boolean {
  return state.favorites.includes(slug);
}
