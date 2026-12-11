import { createElement, type ComponentType, type ReactNode } from 'react';
import { zipSync } from 'fflate';
import { ToolPage, sanitizeFilename } from './kit';


export interface Rgba { r: number; g: number; b: number; a: number }
const clamp = (v: number, lo = 0, hi = 255) => Math.min(hi, Math.max(lo, v));
const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

export function rgbToHsl({ r, g, b }: Rgba) {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    h = (max === rn ? (gn - bn) / d + (gn < bn ? 6 : 0) : max === gn ? (bn - rn) / d + 2 : (rn - gn) / d + 4) * 60;
  }
  return { h, s: 100 * s, l: 100 * l };
}
export function hslToRgb({ h, s, l }: { h: number; s: number; l: number }, a = 1): Rgba {
  const sn = s / 100, ln = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const f = (n: number) => ln - sn * Math.min(ln, 1 - ln) * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: 255 * f(0), g: 255 * f(8), b: 255 * f(4), a };
}
function hsvToRgb({ h, s, v }: { h: number; s: number; v: number }, a = 1): Rgba {
  const sn = s / 100, vn = v / 100;
  const f = (n: number) => { const k = (n + h / 60) % 6; return vn - vn * sn * Math.max(0, Math.min(k, 4 - k, 1)); };
  return { r: 255 * f(5), g: 255 * f(3), b: 255 * f(1), a };
}
const NAMED: Record<string, string> = {
  black: '#000000', white: '#ffffff', red: '#ff0000', green: '#008000', blue: '#0000ff', yellow: '#ffff00',
  cyan: '#00ffff', magenta: '#ff00ff', gray: '#808080', grey: '#808080', orange: '#ffa500', purple: '#800080',
  pink: '#ffc0cb', brown: '#a52a2a', navy: '#000080', teal: '#008080', olive: '#808000', maroon: '#800000',
  lime: '#00ff00', aqua: '#00ffff', silver: '#c0c0c0', gold: '#ffd700', indigo: '#4b0082', violet: '#ee82ee',
  coral: '#ff7f50', salmon: '#fa8072', crimson: '#dc143c', tomato: '#ff6347', turquoise: '#40e0d0',
  rebeccapurple: '#663399', transparent: '#00000000',
};
export function parseColor(input: string): Rgba | null {
  let s = input.trim().toLowerCase();
  if (NAMED[s]) s = NAMED[s];
  const hex = s.match(/^#?([0-9a-f]{3,8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    const pair = (i: number) => parseInt(h.slice(i, i + 2), 16);
    return { r: pair(0), g: pair(2), b: pair(4), a: h.length === 8 ? round(pair(6) / 255, 3) : 1 };
  }
  const parts = (s: string) => s.split(/[\s,/]+/).filter(Boolean);
  const alpha = (s?: string) => s === undefined ? 1 : s.endsWith('%') ? parseFloat(s) / 100 : parseFloat(s);
  const rgb = s.match(/^rgba?\(([^)]+)\)$/);
  if (rgb) {
    const p = parts(rgb[1]);
    if (p.length < 3) return null;
    const ch = (v: string) => v.endsWith('%') ? parseFloat(v) / 100 * 255 : parseFloat(v);
    const o = { r: ch(p[0]), g: ch(p[1]), b: ch(p[2]), a: alpha(p[3]) };
    return [o.r, o.g, o.b, o.a].some(Number.isNaN) ? null : { r: clamp(o.r), g: clamp(o.g), b: clamp(o.b), a: clamp(o.a, 0, 1) };
  }
  const hsl = s.match(/^(hsla?|hsv)\(([^)]+)\)$/);
  if (hsl) {
    const p = parts(hsl[2]);
    if (p.length < 3) return null;
    const h = parseFloat(p[0]), sa = parseFloat(p[1]), v = parseFloat(p[2]);
    if ([h, sa, v].some(Number.isNaN)) return null;
    const hue = (h % 360 + 360) % 360;
    return hsl[1] === 'hsv' ? hsvToRgb({ h: hue, s: sa, v }, alpha(p[3])) : hslToRgb({ h: hue, s: sa, l: v }, alpha(p[3]));
  }
  return null;
}
export function rgbToHex({ r, g, b, a }: Rgba, withAlpha = a < 1) {
  const h = (v: number) => Math.round(clamp(v)).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}${withAlpha ? h(255 * a) : ''}`;
}
export function formatRgb(c: Rgba) {
  const [r, g, b] = [c.r, c.g, c.b].map(Math.round);
  return c.a < 1 ? `rgb(${r} ${g} ${b} / ${round(c.a, 2)})` : `rgb(${r}, ${g}, ${b})`;
}
export function formatHsl(c: Rgba) {
  const { h, s, l } = rgbToHsl(c);
  return c.a < 1 ? `hsl(${round(h)} ${round(s)}% ${round(l)}% / ${round(c.a, 2)})` : `hsl(${round(h)}, ${round(s)}%, ${round(l)}%)`;
}
export function formatHsv(c: Rgba) {
  const rn = c.r / 255, gn = c.g / 255, bn = c.b / 255;
  const max = Math.max(rn, gn, bn), delta = max - Math.min(rn, gn, bn);
  const { h } = rgbToHsl({ ...c, a: 1 });
  const s = max === 0 ? 0 : delta / max * 100;
  return `hsv(${round(h)}, ${round(s)}%, ${round(100 * max)}%)`;
}
function luminance(c: Rgba) {
  const f = (v: number) => { const n = v / 255; return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
}
function contrast(a: Rgba, b: Rgba) {
  const blend = a.a < 1 ? { r: a.r * a.a + b.r * (1 - a.a), g: a.g * a.a + b.g * (1 - a.a), b: a.b * a.a + b.b * (1 - a.a), a: 1 } : a;
  const la = luminance(blend), lb = luminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}
export function wcag(fg: Rgba, bg: Rgba) {
  const ratio = contrast(fg, bg);
  return { ratio, aaNormal: ratio >= 4.5, aaLarge: ratio >= 3, aaaNormal: ratio >= 7, aaaLarge: ratio >= 4.5, uiComponents: ratio >= 3 };
}
export function suggestAccessible(fg: Rgba, bg: Rgba, target = 4.5): Rgba | null {
  if (contrast(fg, bg) >= target) return fg;
  const hsl = rgbToHsl(fg);
  let best: Rgba | null = null, bestDiff = Infinity;
  for (let l = 0; l <= 100; l += 0.5) {
    const cand = hslToRgb({ ...hsl, l }, 1);
    if (contrast(cand, bg) >= target) {
      const diff = Math.abs(l - hsl.l);
      if (diff < bestDiff) { bestDiff = diff; best = cand; }
    }
  }
  return best;
}
export function readableTextOn(bg: Rgba): Rgba {
  return contrast({ r: 255, g: 255, b: 255, a: 1 }, bg) >= contrast({ r: 0, g: 0, b: 0, a: 1 }, bg)
    ? { r: 255, g: 255, b: 255, a: 1 } : { r: 17, g: 17, b: 17, a: 1 };
}
export function randomColor(): Rgba {
  const v = crypto.getRandomValues(new Uint8Array(3));
  return hslToRgb({ h: v[0] / 255 * 360, s: 45 + v[1] / 255 * 45, l: 40 + v[2] / 255 * 25 });
}
const mix = (a: Rgba, b: Rgba, t: number): Rgba => ({ r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: a.a + (b.a - a.a) * t });
export const tints = (c: Rgba, n = 5) => Array.from({ length: n }, (_, i) => mix(c, { r: 255, g: 255, b: 255, a: 1 }, (i + 1) / (n + 1)));
export const shades = (c: Rgba, n = 5) => Array.from({ length: n }, (_, i) => mix(c, { r: 0, g: 0, b: 0, a: 1 }, (i + 1) / (n + 1)));
function rotateHue(c: Rgba, deg: number): Rgba {
  const h = rgbToHsl(c);
  return hslToRgb({ ...h, h: ((h.h + deg) % 360 + 360) % 360 }, c.a);
}
export function harmony(c: Rgba, type: string): Rgba[] {
  switch (type) {
    case 'complementary': return [c, rotateHue(c, 180)];
    case 'analogous': return [rotateHue(c, -30), c, rotateHue(c, 30)];
    case 'triadic': return [c, rotateHue(c, 120), rotateHue(c, 240)];
    case 'split': return [c, rotateHue(c, 150), rotateHue(c, 210)];
    case 'tetradic': return [c, rotateHue(c, 90), rotateHue(c, 180), rotateHue(c, 270)];
    case 'monochromatic': {
      const { h, s } = rgbToHsl(c);
      return [20, 35, 50, 65, 80].map((l) => hslToRgb({ h, s, l }));
    }
    default: return [c];
  }
}
export function scale(c: Rgba) {
  const { h, s } = rgbToHsl(c);
  return [[50, 97], [100, 94], [200, 86], [300, 76], [400, 64], [500, 52], [600, 43], [700, 35], [800, 27], [900, 20], [950, 12]]
    .map(([stop, l]) => ({ stop, color: hslToRgb({ h, s: Math.min(100, s * (l > 85 || l < 20 ? 0.9 : 1)), l }) }));
}

export function num(s: string) {
  const t = s.replace(/[\s,_]/g, '');
  return t === '' ? NaN : Number(t);
}
export function CalcLayout({ inputs, results, below }: { inputs: ReactNode; results?: ReactNode; below?: ReactNode }) {
  return createElement(ToolPage as ComponentType<{ wide?: boolean; children?: ReactNode }>, { wide: true },
    createElement('div', { className: 'grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]' },
      createElement('section', { 'aria-label': 'Inputs', className: 'card flex flex-col gap-4 p-5' }, inputs),
      createElement('section', { 'aria-label': 'Results', 'aria-live': 'polite', className: 'flex flex-col gap-3' }, results),
    ),
    below,
  );
}
export function clampCss(min: number, max: number, vpMin: number, vpMax: number, root = 16) {
  const slope = (max - min) / (vpMax - vpMin);
  const intercept = min - slope * vpMin;
  return {
    value: `clamp(${+(min / root).toFixed(4)}rem, ${+(intercept / root).toFixed(4)}rem + ${+(100 * slope).toFixed(4)}vw, ${+(max / root).toFixed(4)}rem)`,
    slope, intercept,
  };
}

export const cssName = (s: string) => s.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'sprite';
const validHex = (c: string, fallback: string) => /^#[0-9a-f]{3,8}$/i.test(c) ? c : fallback;
export function placeholderSvg(o: { width: number; height: number; bg: string; fg: string; text: string; fontSize: number; pattern: string }) {
  const { width: w, height: h } = o;
  const bg = validHex(o.bg, '#cccccc'), fg = validHex(o.fg, '#333333');
  const pat = o.pattern === 'cross'
    ? `<path d="M0 0L${w} ${h}M${w} 0L0 ${h}" stroke="${fg}" stroke-opacity="0.25" stroke-width="${Math.max(1, Math.round(Math.min(w, h) / 200))}"/>`
    : o.pattern === 'grid'
      ? `<defs><pattern id="g" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="${fg}" stroke-opacity="0.15"/></pattern></defs><rect width="100%" height="100%" fill="url(#g)"/>`
      : '';
  const lines = o.text.split('\n');
  const lh = 1.2 * o.fontSize;
  const y0 = h / 2 - (lines.length - 1) * lh / 2;
  const tspans = lines.map((line, i) => `<tspan x="50%" y="${(y0 + i * lh).toFixed(1)}">${line.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)}</tspan>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/>${pat}<text fill="${fg}" font-family="system-ui, -apple-system, 'Segoe UI', sans-serif" font-weight="700" font-size="${o.fontSize}" text-anchor="middle" dominant-baseline="central">${tspans}</text></svg>`;
}
export function packSprites(items: Array<{ w: number; h: number }>, opts: { padding: number; mode: string; cols: number }) {
  const pad = opts.padding;
  if (!items.length) return { positions: [] as Array<{ x: number; y: number }>, width: 0, height: 0 };
  if (opts.mode === 'grid') {
    const cw = Math.max(...items.map((s) => s.w)), ch = Math.max(...items.map((s) => s.h));
    const cols = Math.max(1, Math.min(items.length, opts.cols || Math.ceil(Math.sqrt(items.length))));
    const rows = Math.ceil(items.length / cols);
    return {
      positions: items.map((_, i) => ({ x: pad + i % cols * (cw + pad), y: pad + Math.floor(i / cols) * (ch + pad) })),
      width: pad + cols * (cw + pad), height: pad + rows * (ch + pad),
    };
  }
  const area = items.reduce((n, s) => n + (s.w + pad) * (s.h + pad), 0);
  const maxW = Math.max(Math.max(...items.map((s) => s.w)) + 2 * pad, Math.ceil(1.15 * Math.sqrt(area)));
  const order = items.map((_, i) => i).sort((a, b) => items[b].h - items[a].h || items[b].w - items[a].w);
  const positions: Array<{ x: number; y: number }> = new Array(items.length);
  let x = pad, y = pad, rowH = 0, width = 0;
  for (const idx of order) {
    const s = items[idx];
    if (x > pad && x + s.w + pad > maxW) { x = pad; y += rowH + pad; rowH = 0; }
    positions[idx] = { x, y };
    x += s.w + pad; rowH = Math.max(rowH, s.h); width = Math.max(width, x);
  }
  return { positions, width, height: y + rowH + pad };
}
export function spriteCss(file: string, prefix: string, frames: Array<{ name: string; x: number; y: number; w: number; h: number }>) {
  return [`.${prefix} {\n  background-image: url("${file}");\n  background-repeat: no-repeat;\n  display: inline-block;\n}`,
    ...frames.map((f) => `.${prefix}-${f.name} {\n  width: ${f.w}px;\n  height: ${f.h}px;\n  background-position: ${f.x ? `-${f.x}px` : '0'} ${f.y ? `-${f.y}px` : '0'};\n}`)].join('\n\n') + '\n';
}
export function createCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  const a = Math.max(1, Math.round(w)), b = Math.max(1, Math.round(h));
  if (typeof OffscreenCanvas !== 'undefined' && 'convertToBlob' in OffscreenCanvas.prototype) return new OffscreenCanvas(a, b);
  const c = document.createElement('canvas'); c.width = a; c.height = b; return c;
}
export function ctx2d(canvas: HTMLCanvasElement | OffscreenCanvas, opts?: CanvasRenderingContext2DSettings): CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D {
  const ctx = (canvas instanceof OffscreenCanvas ? canvas.getContext('2d', opts) : canvas.getContext('2d', opts)) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;
  if (!ctx) throw Error('A canvas could not be created. The image may be too large for this browser.');
  return ctx;
}
export function resizeCanvas(src: HTMLCanvasElement | OffscreenCanvas, w: number, h: number, bg?: string) {
  let cur: HTMLCanvasElement | OffscreenCanvas = src, cw = src.width, ch = src.height;
  while (cw / 2 >= 1.0001 * w && ch / 2 >= 1.0001 * h) {
    const nw = Math.round(cw / 2), nh = Math.round(ch / 2);
    const c = createCanvas(nw, nh), ctx = ctx2d(c);
    ctx.imageSmoothingQuality = 'high'; ctx.drawImage(cur, 0, 0, nw, nh);
    cur = c; cw = nw; ch = nh;
  }
  const out = createCanvas(w, h), ctx = ctx2d(out);
  if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur, 0, 0, w, h);
  return out;
}
export async function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas, type: string, quality?: number): Promise<Blob> {
  const blob = 'convertToBlob' in canvas ? await canvas.convertToBlob({ type, quality }) : await new Promise<Blob | null>((res) => (canvas as HTMLCanvasElement).toBlob(res, type, quality));
  if (!blob) throw Error('The image could not be encoded.');
  if (blob.type !== type) throw Error(`This browser cannot encode ${type.replace('image/', '').toUpperCase()} images.`);
  return blob;
}
export async function buildZip(files: Array<{ name: string; data: Blob | Uint8Array }>): Promise<Blob> {
  const seen = new Set<string>();
  const entries: Record<string, Uint8Array> = {};
  for (const f of files) {
    let name = f.name.replace(/\\/g, '/').split('/').filter((p) => p && p !== '.' && p !== '..').map((p) => sanitizeFilename(p, '_')).join('/') || 'file';
    if (seen.has(name)) {
      const dot = name.lastIndexOf('.');
      const stem = dot > 0 ? name.slice(0, dot) : name;
      const ext = dot > 0 ? name.slice(dot + 1) : '';
      for (let i = 2; ; i++) {
        const cand = ext ? `${stem} (${i}).${ext}` : `${stem} (${i})`;
        if (!seen.has(cand)) { name = cand; break; }
      }
    }
    seen.add(name);
    entries[name] = f.data instanceof Uint8Array ? f.data : new Uint8Array(await f.data.arrayBuffer());
  }
  return new Blob([zipSync(entries, { level: 0 }) as BlobPart], { type: 'application/zip' });
}

export class Base64Error extends Error {}
function bytesToBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 32768) as unknown as number[]);
  return btoa(s);
}
export function toUrlSafe(s: string, pad = false) {
  const out = s.replace(/\+/g, '-').replace(/\//g, '_');
  return pad ? out : out.replace(/=+$/, '');
}
export function base64ToBytes(raw: string): Uint8Array {
  let s = raw.trim();
  const m = s.match(/^data:([^;,]*)(;[^,]*)?,/);
  if (m) s = s.slice(m[0].length);
  s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const bad = s.match(/[^A-Za-z0-9+/=]/);
  if (bad) throw new Base64Error(`Invalid character “${bad[0]}”. Base64 may only contain A–Z, a–z, 0–9, +, / (or - and _ for URL-safe) and = padding.`);
  const body = s.replace(/=+$/, '');
  if (body.includes('=')) throw new Base64Error('Padding (=) can only appear at the end.');
  if (body.length % 4 === 1) throw new Base64Error('The input length is not valid Base64, it may be truncated.');
  const bin = atob(body + '='.repeat((4 - body.length % 4) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
export function dataUrlMime(s: string) { return s.trim().match(/^data:([^;,]+)/)?.[1] ?? null; }
export function decodeToText(s: string) {
  const bytes = base64ToBytes(s);
  try { return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), validUtf8: true, bytes }; }
  catch { return { text: new TextDecoder('utf-8').decode(bytes), validUtf8: false, bytes }; }
}
export function encodeText(s: string, urlSafe = false) {
  return urlSafe ? toUrlSafe(bytesToBase64(new TextEncoder().encode(s))) : bytesToBase64(new TextEncoder().encode(s));
}
export function sniffSignature(e: Uint8Array) {
  const starts = (b: number[], off = 0) => e.length >= off + b.length && b.every((v, i) => e[off + i] === v);
  const ascii = (a: number, b: number) => { let s = ''; for (let i = a; i < Math.min(b, e.length); i++) s += String.fromCharCode(e[i]); return s; };
  if (starts([137, 80, 78, 71, 13, 10, 26, 10])) return { kind: 'image', mime: 'image/png', format: 'PNG' };
  if (starts([255, 216, 255])) return { kind: 'image', mime: 'image/jpeg', format: 'JPEG' };
  if (ascii(0, 6) === 'GIF87a' || ascii(0, 6) === 'GIF89a') return { kind: 'image', mime: 'image/gif', format: 'GIF' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return { kind: 'image', mime: 'image/webp', format: 'WebP' };
  if (ascii(4, 8) === 'ftyp') {
    const t = ascii(8, 12);
    if (t === 'avif' || t === 'avis') return { kind: 'image', mime: 'image/avif', format: 'AVIF' };
    if (['heic', 'heix', 'mif1', 'msf1', 'hevc'].includes(t)) return { kind: 'image', mime: 'image/heic', format: 'HEIC' };
  }
  if (starts([66, 77])) return { kind: 'image', mime: 'image/bmp', format: 'BMP' };
  if (starts([73, 73, 42, 0]) || starts([77, 77, 0, 42])) return { kind: 'image', mime: 'image/tiff', format: 'TIFF' };
  if (starts([0, 0, 1, 0])) return { kind: 'image', mime: 'image/x-icon', format: 'ICO' };
  if (ascii(0, 5) === '%PDF-') { const v = ascii(5, 8).replace(/[^\d.]/g, ''); return { kind: 'pdf', mime: 'application/pdf', format: v ? `PDF ${v}` : 'PDF' }; }
  if (starts([0, 1, 0, 0]) || ascii(0, 4) === 'true') return { kind: 'font', mime: 'font/ttf', format: 'TrueType' };
  if (ascii(0, 4) === 'OTTO') return { kind: 'font', mime: 'font/otf', format: 'OpenType' };
  if (ascii(0, 4) === 'wOFF') return { kind: 'font', mime: 'font/woff', format: 'WOFF' };
  if (ascii(0, 4) === 'wOF2') return { kind: 'font', mime: 'font/woff2', format: 'WOFF2' };
  if (starts([80, 75, 3, 4]) || starts([80, 75, 5, 6])) return { kind: 'zip', mime: 'application/zip', format: 'ZIP' };
  if (ascii(0, 3) === 'ID3' || (e[0] === 255 && (e[1] & 224) === 224 && (e[1] & 6) !== 0)) return { kind: 'audio', mime: 'audio/mpeg', format: 'MP3' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WAVE') return { kind: 'audio', mime: 'audio/wav', format: 'WAV' };
  if (ascii(0, 4) === 'fLaC') return { kind: 'audio', mime: 'audio/flac', format: 'FLAC' };
  if (ascii(0, 4) === 'OggS') return { kind: 'audio', mime: 'audio/ogg', format: 'Ogg' };
  if (ascii(4, 8) === 'ftyp') {
    const t = ascii(8, 12);
    return /^(M4A |M4B )/.test(t) ? { kind: 'audio', mime: 'audio/mp4', format: 'M4A' }
      : /^qt  /.test(t) ? { kind: 'video', mime: 'video/quicktime', format: 'QuickTime' } : { kind: 'video', mime: 'video/mp4', format: 'MP4' };
  }
  if (starts([26, 69, 223, 163])) return { kind: 'video', mime: 'video/webm', format: 'WebM / Matroska' };
  if (ascii(0, 4) === 'RIFF' && ascii(8, 11) === 'AVI') return { kind: 'video', mime: 'video/x-msvideo', format: 'AVI' };
  return null;
}
