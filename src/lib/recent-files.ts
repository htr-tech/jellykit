import { useSyncExternalStore } from 'react';
import { getStore } from './localDb';

export class Observable<T> {
  value: T;
  private listeners = new Set<() => void>();
  constructor(initial: T) { this.value = initial; }
  get = () => this.value;
  set = (v: T) => { this.value = v; for (const l of this.listeners) l(); };
  subscribe = (cb: () => void) => { this.listeners.add(cb); return () => { this.listeners.delete(cb); }; };
}

export type Preferences = {
  sidebarCollapsed: boolean;
  rememberFiles: boolean;
  keepFileCopies: boolean;
  exportFormats: Record<string, string>;
};
const DEFAULT_PREFS: Preferences = { sidebarCollapsed: false, rememberFiles: true, keepFileCopies: false, exportFormats: {} };
export const preferences = new Observable<Preferences>(DEFAULT_PREFS);
let prefsLoaded = false;
export async function loadPreferences(): Promise<Preferences> {
  try {
    const v = await (await getStore()).get<Partial<Preferences>>('kv', 'preferences');
    preferences.set({ ...DEFAULT_PREFS, ...(v && typeof v === 'object' ? v : {}) });
  } catch { preferences.set(DEFAULT_PREFS); }
  prefsLoaded = true;
  return preferences.get();
}
export function ensurePreferencesLoaded() { if (!prefsLoaded) void loadPreferences(); }
export async function updatePreferences(patch: Partial<Preferences>): Promise<Preferences> {
  const next = { ...preferences.get(), ...patch };
  preferences.set(next);
  await (await getStore()).put('kv', 'preferences', next);
  return next;
}

function starts(b: Uint8Array, sig: number[], off = 0): boolean {
  if (b.length < off + sig.length) return false;
  for (let i = 0; i < sig.length; i++) if (b[off + i] !== sig[i]) return false;
  return true;
}
function str(b: Uint8Array, from: number, to: number): string {
  let s = '';
  for (let i = from; i < Math.min(to, b.length); i++) s += String.fromCharCode(b[i]);
  return s;
}
export function sniffSignature(b: Uint8Array): { kind: string; mime: string; format: string } | null {
  if (starts(b, [137, 80, 78, 71, 13, 10, 26, 10])) return { kind: 'image', mime: 'image/png', format: 'PNG' };
  if (starts(b, [255, 216, 255])) return { kind: 'image', mime: 'image/jpeg', format: 'JPEG' };
  if (str(b, 0, 6) === 'GIF87a' || str(b, 0, 6) === 'GIF89a') return { kind: 'image', mime: 'image/gif', format: 'GIF' };
  if (str(b, 0, 4) === 'RIFF' && str(b, 8, 12) === 'WEBP') return { kind: 'image', mime: 'image/webp', format: 'WebP' };
  if (str(b, 4, 8) === 'ftyp') {
    const t = str(b, 8, 12);
    if (t === 'avif' || t === 'avis') return { kind: 'image', mime: 'image/avif', format: 'AVIF' };
    if (['heic', 'heix', 'mif1', 'msf1', 'hevc'].includes(t)) return { kind: 'image', mime: 'image/heic', format: 'HEIC' };
  }
  if (starts(b, [66, 77])) return { kind: 'image', mime: 'image/bmp', format: 'BMP' };
  if (starts(b, [73, 73, 42, 0]) || starts(b, [77, 77, 0, 42])) return { kind: 'image', mime: 'image/tiff', format: 'TIFF' };
  if (starts(b, [0, 0, 1, 0])) return { kind: 'image', mime: 'image/x-icon', format: 'ICO' };
  if (str(b, 0, 5) === '%PDF-') {
    const v = str(b, 5, 8).replace(/[^\d.]/g, '');
    return { kind: 'pdf', mime: 'application/pdf', format: v ? `PDF ${v}` : 'PDF' };
  }
  if (starts(b, [0, 1, 0, 0]) || str(b, 0, 4) === 'true') return { kind: 'font', mime: 'font/ttf', format: 'TrueType' };
  if (str(b, 0, 4) === 'OTTO') return { kind: 'font', mime: 'font/otf', format: 'OpenType' };
  if (str(b, 0, 4) === 'wOFF') return { kind: 'font', mime: 'font/woff', format: 'WOFF' };
  if (str(b, 0, 4) === 'wOF2') return { kind: 'font', mime: 'font/woff2', format: 'WOFF2' };
  if (starts(b, [80, 75, 3, 4]) || starts(b, [80, 75, 5, 6])) return { kind: 'zip', mime: 'application/zip', format: 'ZIP' };
  if (str(b, 0, 3) === 'ID3' || (b[0] === 255 && (b[1] & 224) === 224 && (b[1] & 6) !== 0)) return { kind: 'audio', mime: 'audio/mpeg', format: 'MP3' };
  if (str(b, 0, 4) === 'RIFF' && str(b, 8, 12) === 'WAVE') return { kind: 'audio', mime: 'audio/wav', format: 'WAV' };
  if (str(b, 0, 4) === 'fLaC') return { kind: 'audio', mime: 'audio/flac', format: 'FLAC' };
  if (str(b, 0, 4) === 'OggS') return { kind: 'audio', mime: 'audio/ogg', format: 'Ogg' };
  if (str(b, 4, 8) === 'ftyp') {
    const t = str(b, 8, 12);
    if (/^(M4A |M4B )/.test(t)) return { kind: 'audio', mime: 'audio/mp4', format: 'M4A' };
    if (/^qt  /.test(t)) return { kind: 'video', mime: 'video/quicktime', format: 'QuickTime' };
    return { kind: 'video', mime: 'video/mp4', format: 'MP4' };
  }
  if (starts(b, [26, 69, 223, 163])) return { kind: 'video', mime: 'video/webm', format: 'WebM / Matroska' };
  if (str(b, 0, 4) === 'RIFF' && str(b, 8, 11) === 'AVI') return { kind: 'video', mime: 'video/x-msvideo', format: 'AVI' };
  return null;
}
export async function detectFiles(files: File[]) {
  return Promise.all(files.map(detectFile));
}
export function classifyText(text: string, ext = ''): string {
  const r = text.trimStart();
  if (ext === 'svg' || /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(r)) return 'svg';
  if (['json', 'geojson', 'jsonl'].includes(ext)) return 'json';
  if (['csv', 'tsv'].includes(ext)) return 'csv';
  if (['md', 'markdown', 'mdx'].includes(ext)) return 'markdown';
  if (ext === 'sql') return 'sql';
  if (['yaml', 'yml'].includes(ext)) return 'yaml';
  if (['html', 'htm'].includes(ext) || /^<!doctype html/i.test(r) || /^<html[\s>]/i.test(r)) return 'html';
  if (['xml', 'rss', 'atom', 'plist', 'xsd', 'xsl', 'kml', 'gpx'].includes(ext) || /^<\?xml\s/.test(r)) return 'xml';
  if (/^[{[]/.test(r) && (/^\[\s*$/.test(r) || /^[{[]\s*["{[\]}\d\-tfn]/.test(r))) return 'json';
  if (/^\s*(select|insert|update|delete|create|alter|with|drop)\s/i.test(r)) return 'sql';
  const lines = r.split(/\r?\n/, 6).filter(Boolean);
  if (lines.length >= 2) for (const sep of [',', '\t', ';', '|']) {
    const counts = lines.map((l) => l.split(sep).length - 1);
    if (counts[0] > 0 && counts.every((c) => c === counts[0])) return 'csv';
  }
  return /^#{1,6}\s|\n#{1,6}\s|\n[-*]\s|\[[^\]]+\]\([^)]+\)/.test(r) ? 'markdown' : 'text';
}
export async function detectFile(file: File): Promise<{ file: File; kind: string; mime: string; format: string }> {
  const bytes = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase() : '';
  const sig = sniffSignature(bytes);
  let kind = 'unknown', mime = file.type || 'application/octet-stream', format = ext ? ext.toUpperCase() : 'Binary';
  if (sig) { kind = sig.kind; mime = file.type || sig.mime; format = sig.format; }
  else {
    let binary = false;
    if (bytes.length === 0) binary = true;
    else {
      let bad = 0;
      for (const n of bytes) { if (n === 0) { binary = true; break; } if (n < 9 || (n > 13 && n < 32)) bad++; }
      if (!binary) binary = bad / bytes.length >= 0.02;
    }
    if (binary) { kind = 'unknown'; mime = file.type || 'application/octet-stream'; format = ext ? ext.toUpperCase() : 'Binary'; }
    else {
      const k = classifyText(new TextDecoder('utf-8', { fatal: false }).decode(bytes), ext);
      kind = k;
      mime = file.type || ({ svg: 'image/svg+xml', json: 'application/json', csv: ext === 'tsv' ? 'text/tab-separated-values' : 'text/csv', markdown: 'text/markdown', sql: 'application/sql', yaml: 'application/yaml', xml: 'application/xml', html: 'text/html' } as Record<string, string>)[k] || 'text/plain';
      format = k === 'text' ? (ext ? ext.toUpperCase() : 'Text') : k.toUpperCase();
    }
  }
  return { file, kind, mime, format };
}

const SIZE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];
export function formatBytes(n: number, digits = 1): string {
  if (!Number.isFinite(n)) return '-';
  if (n < 1024) return `${n} B`;
  let i = 0, v = n;
  while (v >= 1024 && i < SIZE_UNITS.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(v >= 100 ? 0 : digits)} ${SIZE_UNITS[i]}`;
}
export function formatDate(t: number): string {
  return new Date(t).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
export function formatNumber(n: number, digits = 2): string {
  return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: digits }) : '-';
}
export function formatPercent(n: number, digits = 1): string {
  return Number.isFinite(n) ? `${(100 * n).toFixed(digits)}%` : '-';
}
export function relativeTime(at: number, now = Date.now()): string {
  const s = Math.round((now - at) / 1000);
  return s < -45 ? `in ${s > -3600 ? `${Math.round(-s / 60)}m` : s > -86400 ? `${Math.round(-s / 3600)}h` : `${Math.round(-s / 86400)}d`}`
    : s < 45 ? 'just now'
    : s < 3600 ? `${Math.round(s / 60)}m ago`
    : s < 86400 ? `${Math.round(s / 3600)}h ago`
    : s < 604800 ? `${Math.round(s / 86400)}d ago`
    : new Date(at).toLocaleDateString();
}

export type RecentFile = {
  id: string;
  name: string;
  size: number;
  type: string;
  kind: string;
  format: string;
  toolId: string;
  openedAt: number;
  thumb?: Blob;
  blob?: Blob;
};
export const recentFiles = new Observable<RecentFile[]>([]);
let filesLoaded = false;
const sortRecent = (list: RecentFile[]) => [...list].sort((a, b) => b.openedAt - a.openedAt);

export async function loadRecentFiles(): Promise<RecentFile[]> {
  try {
    const all = await (await getStore()).getAll<RecentFile>('files');
    recentFiles.set(sortRecent(all.filter((f) => f && typeof f.id === 'string')));
  } catch { recentFiles.set([]); }
  filesLoaded = true;
  return recentFiles.get();
}
export function ensureRecentFilesLoaded() { if (!filesLoaded) void loadRecentFiles(); }

async function makeThumb(file: File, kind: string): Promise<Blob | undefined> {
  if (kind === 'image' && typeof createImageBitmap === 'function' && file.size <= 0x3c00000) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 240 / Math.max(bmp.width, bmp.height));
      const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
      const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
      (canvas.getContext('2d') as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null)?.drawImage(bmp, 0, 0, w, h);
      bmp.close();
      return 'convertToBlob' in canvas ? await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 })
        : await new Promise<Blob | undefined>((res) => (canvas as HTMLCanvasElement).toBlob((b) => res(b ?? undefined), 'image/jpeg', 0.72));
    } catch { return undefined; }
  }
  return undefined;
}

export async function recordRecentFiles(files: File[], toolId: string): Promise<void> {
  if (!files.length) return;
  if (!filesLoaded) await loadRecentFiles();
  const prefs = await loadPreferences().catch(() => preferences.get());
  if (!prefs.rememberFiles) return;
  const store = await getStore();
  let at = Math.max(Date.now(), (recentFiles.get()[0]?.openedAt ?? 0) + 1);
  const added: RecentFile[] = [];
  for (const file of files.slice(0, 12)) {
    const info = await detectFile(file).catch(() => null);
    const kind = info?.kind ?? 'unknown';
    added.push({
      id: `${file.name}:${file.size}:${file.lastModified}`,
      name: file.name, size: file.size, type: file.type, kind,
      format: info?.format ?? '', toolId, openedAt: at++,
      thumb: await makeThumb(file, kind),
      blob: prefs.keepFileCopies && file.size <= 0x1900000 ? file : undefined,
    });
  }
  const ids = new Set(added.map((f) => f.id));
  const merged = sortRecent([...added, ...recentFiles.get().filter((f) => !ids.has(f.id))]);
  recentFiles.set(merged.slice(0, 24));
  await Promise.all(added.map((f) => store.put('files', f.id, f)));
  await Promise.all(merged.slice(24).map((f) => store.delete('files', f.id)));
}
export async function removeRecentFile(id: string): Promise<void> {
  recentFiles.set(recentFiles.get().filter((f) => f.id !== id));
  await (await getStore()).delete('files', id);
}
export async function clearRecentFiles(): Promise<void> {
  recentFiles.set([]);
  await (await getStore()).clear('files');
}
export async function dropFileCopies(): Promise<void> {
  const store = await getStore();
  const cleaned = recentFiles.get().map((f) => ({ ...f, blob: undefined }));
  recentFiles.set(cleaned);
  await Promise.all(cleaned.map((f) => store.put('files', f.id, f)));
}
export function recentFilesBytes(): number {
  return recentFiles.get().reduce((sum, f) => sum + (f.blob?.size ?? 0) + (f.thumb?.size ?? 0), 0);
}

export function useRecentFiles(): RecentFile[] {
  ensureRecentFilesLoaded();
  return useSyncExternalStore(recentFiles.subscribe, recentFiles.get, recentFiles.get);
}
export function usePreferences(): Preferences {
  ensurePreferencesLoaded();
  return useSyncExternalStore(preferences.subscribe, preferences.get, preferences.get);
}
