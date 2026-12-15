// @ts-nocheck
import {
  PDFDocument,
  StandardFonts,
  LineCapStyle,
  BlendMode,
  degrees,
  rgb,
  PDFString,
  PDFName,
  PDFArray,
  PDFDict,
  PDFRef,
  PDFNull,
  PDFCheckBox,
  PDFDropdown,
  PDFOptionList,
  PDFRadioGroup,
  PDFTextField,
  pushGraphicsState,
  popGraphicsState,
  setFillingColor,
  rectangle,
  fill,
} from 'pdf-lib';
import { PdfPasswordError, openPdfJsDocument } from './pdf-shared';
import { unlockPdf } from './pdf-inspect-crypto';


let uidCounter = 0;
export function uid(prefix = 'id') {
  uidCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}`;
}

const DEFAULT_SETTINGS = {
  pageNumbers: { enabled: false, text: '{n} / {total}', size: 10, color: '#111111', align: 'center', position: 'bottom', start: 1 },
  header: { enabled: false, text: '', size: 10, color: '#111111', align: 'center' },
  footer: { enabled: false, text: '', size: 10, color: '#111111', align: 'center' },
  watermark: { enabled: false, text: 'CONFIDENTIAL', size: 64, color: '#ff2d2d', opacity: 0.15, angle: 45 },
  background: null,
  border: { enabled: false, width: 2, color: '#111111', inset: 18 },
  margins: 0,
  flattenForms: false,
  sanitizeMetadata: false,
};

export function pageFromSource(doc, index) {
  const page = doc.pages[index];
  return {
    id: uid('page'),
    source: { doc: doc.id, index },
    width: page.width,
    height: page.height,
    rotation: page.rotation,
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    elements: [],
    redactions: [],
  };
}

export function blankPage(width = 595.28, height = 841.89) {
  return {
    id: uid('page'),
    source: null,
    width,
    height,
    rotation: 0,
    crop: { top: 0, right: 0, bottom: 0, left: 0 },
    elements: [],
    redactions: [],
  };
}

export function displayedSize(page) {
  return page.rotation % 180 === 0 ? { w: page.width, h: page.height } : { w: page.height, h: page.width };
}

export function normalizeRect(rect) {
  return {
    x: Math.min(rect.x, rect.x + rect.w),
    y: Math.min(rect.y, rect.y + rect.h),
    w: Math.abs(rect.w),
    h: Math.abs(rect.h),
  };
}

export function elementBounds(el) {
  if (el.kind === 'ink') {
    const xs = el.points.map((p) => p[0]);
    const ys = el.points.map((p) => p[1]);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  }
  return normalizeRect(el);
}

export function hexToRgb(hex) {
  const raw = String(hex).replace('#', '');
  const value = Number.parseInt(
    raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw.padEnd(6, '0').slice(0, 6),
    16,
  );
  return Number.isNaN(value)
    ? [0, 0, 0]
    : [((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255];
}

export function initialState(sources) {
  return {
    pages: sources.flatMap((src) => src.pages.map((_p, index) => pageFromSource(src, index))),
    settings: DEFAULT_SETTINGS,
    metadata: { title: '', author: '', subject: '', keywords: '' },
    forms: {},
  };
}

export function intersects(a, b) {
  const x = normalizeRect(a);
  const y = normalizeRect(b);
  return x.x < y.x + y.w && y.x < x.x + x.w && x.y < y.y + y.h && y.y < x.y + x.h;
}

export function normRotation(angle) {
  return ((90 * Math.round(angle / 90)) % 360 + 360) % 360;
}

export function pageToView(point, page) {
  const { width: w, height: h } = page;
  switch (page.rotation) {
    case 90:
      return { x: h - point.y, y: point.x };
    case 180:
      return { x: w - point.x, y: h - point.y };
    case 270:
      return { x: point.y, y: w - point.x };
    default:
      return { x: point.x, y: point.y };
  }
}

export function viewToPage(point, page) {
  const { width: w, height: h } = page;
  switch (page.rotation) {
    case 90:
      return { x: point.y, y: h - point.x };
    case 180:
      return { x: w - point.x, y: h - point.y };
    case 270:
      return { x: w - point.y, y: point.x };
    default:
      return { x: point.x, y: point.y };
  }
}

export function translateElement(el, dx, dy) {
  if (el.kind === 'ink') {
    return {
      ...el,
      x: el.x + dx,
      y: el.y + dy,
      points: el.points.map(([x, y]) => [x + dx, y + dy]),
    };
  }
  return { ...el, x: el.x + dx, y: el.y + dy };
}


function inferredFont(fontName, fontFamily) {
  const name = `${fontName} ${fontFamily}`.toLowerCase();
  return {
    font: /courier|mono|consol|menlo/.test(name)
      ? 'courier'
      : /times|serif|georgia|garamond|roman|minion|cambria/.test(name) && !/sans/.test(name)
        ? 'times'
        : 'helvetica',
    bold: /bold|black|heavy|semibold|demi/.test(name),
    italic: /italic|oblique/.test(name),
  };
}

export async function pageText(pdf, index) {
  const page = await pdf.getPage(index + 1);
  const [x1, y1, , y2] = page.view;
  const height = y2 - y1;
  const content = await page.getTextContent();
  const boxes = [];
  let rotatedItems = 0;
  for (const item of content.items) {
    if (!('str' in item) || !item.str.trim()) continue;
    const [a, b, c, d, e, f] = item.transform;
    if (Math.abs(b) > 0.001 || Math.abs(c) > 0.001 || a <= 0 || d <= 0) {
      rotatedItems += 1;
      continue;
    }
    const size = Math.hypot(c, d) || d;
    let fontName = '';
    try {
      if (page.commonObjs.has(item.fontName)) fontName = page.commonObjs.get(item.fontName)?.name ?? '';
    } catch {}
    const style = content.styles[item.fontName];
    const x = e - x1;
    const y = height - (f - y1);
    boxes.push({
      str: item.str,
      x,
      y: y - 0.9 * size,
      w: item.width,
      h: 1.15 * size,
      size: Math.round(10 * size) / 10,
      ...inferredFont(fontName, style?.fontFamily ?? ''),
    });
  }
  return { boxes, rotatedItems };
}

const defaultBoxMeasure = (text) => text.length;

export function findInBoxes(boxes, term, measure = defaultBoxMeasure) {
  const needle = term.toLowerCase();
  if (!needle) return [];
  const out = [];
  for (const box of boxes) {
    const haystack = box.str.toLowerCase();
    const refer = measure(box.str, box) || 1;
    for (let at = haystack.indexOf(needle); at >= 0; at = haystack.indexOf(needle, at + needle.length)) {
      const x = (measure(box.str.slice(0, at), box) / refer) * box.w;
      const x2 = (measure(box.str.slice(0, at + needle.length), box) / refer) * box.w;
      const pad = Math.max(1, 0.12 * box.size);
      out.push({ x: box.x + x - pad, y: box.y - pad / 2, w: x2 - x + 2 * pad, h: box.h + pad });
    }
  }
  return out;
}

export function lineTail(boxes, box) {
  const baseline = (b) => b.y + 0.9 * b.size;
  const row = boxes
    .filter(
      (b) =>
        b !== box &&
        Math.abs(baseline(b) - baseline(box)) <= 0.25 * Math.max(box.size, b.size) &&
        b.x >= box.x + box.w - 0.5,
    )
    .sort((a, b) => a.x - b.x);
  const tails = [];
  let end = box.x + box.w;
  for (const b of row) {
    const gap = b.x - end;
    if (gap > 1.2 * Math.max(box.size, b.size)) break;
    tails.push({ box: b, gap: Math.max(0, gap) });
    end = b.x + b.w;
  }
  return tails;
}

export function tailOffsets(start, tails, measure) {
  const offsets = [];
  let x = start;
  tails.forEach((tail, index) => {
    const at = x + tail.gap;
    offsets.push(at);
    x = at + measure(index);
  });
  return offsets;
}


class RangeParseError extends Error {}

export function formatRanges(indices) {
  const sorted = [...new Set(indices)].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(i === j ? `${sorted[i] + 1}` : `${sorted[i] + 1}-${sorted[j] + 1}`);
    i = j + 1;
  }
  return parts.join(', ');
}

export function parseRanges(input, pageCount) {
  const parts = input
    .split(/[,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);
  if (!parts.length) throw new RangeParseError('Enter at least one page or range, e.g. 1-3, 5');
  return parts.map((part) => {
    if (/^(odd|even)$/i.test(part)) {
      const start = part.toLowerCase() === 'odd' ? 0 : 1;
      const out = [];
      for (let i = start; i < pageCount; i += 2) out.push(i);
      if (!out.length) throw new RangeParseError('This document has no even pages.');
      return out;
    }
    let from;
    let to;
    const match = part.match(/^(\d*)\s*(?:-|–|to)\s*(\d*)$/i);
    if (match) {
      from = match[1] ? parseInt(match[1], 10) : 1;
      to = match[2] ? parseInt(match[2], 10) : pageCount;
    } else if (/^\d+$/.test(part)) {
      from = to = parseInt(part, 10);
    } else {
      throw new RangeParseError(`“${part}” isn’t a page number or range.`);
    }
    if (from < 1 || to < 1) throw new RangeParseError('Page numbers start at 1.');
    if (from > pageCount || to > pageCount) {
      throw new RangeParseError(`This document has ${pageCount} page${pageCount === 1 ? '' : 's'}; “${part}” is out of range.`);
    }
    const out = [];
    if (from <= to) {
      for (let i = from; i <= to; i++) out.push(i - 1);
    } else {
      for (let i = from; i >= to; i--) out.push(i - 1);
    }
    return out;
  });
}


export class PdfOpenError extends Error {
  code;
  constructor(message, code) {
    super(message);
    this.code = code;
  }
}

export async function openPdf(blob, password) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  try {
    return await openPdfJsDocument(bytes, password);
  } catch (err) {
    if (err instanceof PdfPasswordError || err?.name === 'PasswordException') {
      throw new PdfOpenError('This PDF is protected with a password.', 'password');
    }
    throw new PdfOpenError('This PDF could not be opened. It may be damaged or not a PDF.', 'invalid');
  }
}

export async function renderPage(pdfPage, opts = {}) {
  const rotate = (pdfPage.rotate + (opts.rotate ?? 0)) % 360;
  const base = pdfPage.getViewport({ scale: 1, rotation: rotate });
  const scale = opts.scale ?? (opts.width ?? base.width) / base.width;
  const viewport = pdfPage.getViewport({ scale, rotation: rotate });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('render');
  const background = opts.background ?? '#ffffff';
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await pdfPage.render({ canvasContext: ctx, viewport, background }).promise;
  return canvas;
}

export function displaySize(pdfPage, extraRotation = 0) {
  const viewport = pdfPage.getViewport({ scale: 1, rotation: (pdfPage.rotate + extraRotation) % 360 });
  return { w: viewport.width, h: viewport.height };
}

export class ThumbnailCache {
  width;
  urls;
  pending;
  queue;
  active;

  constructor(width = 200) {
    this.width = width;
    this.urls = new Map();
    this.pending = new Map();
    this.queue = [];
    this.active = 0;
  }

  run(task) {
    return new Promise((resolve, reject) => {
      const start = () => {
        this.active += 1;
        task()
          .then(resolve, reject)
          .finally(() => {
            this.active -= 1;
            this.queue.shift()?.();
          });
      };
      if (this.active < 2) start();
      else this.queue.push(start);
    });
  }

  get(key) {
    return this.urls.get(key);
  }

  load(key, pdf, pageIndex, rotation) {
    const cached = this.urls.get(key);
    if (cached) return Promise.resolve(cached);
    let pending = this.pending.get(key);
    if (!pending) {
      pending = this.run(async () => {
        const page = await pdf.getPage(pageIndex + 1);
        const canvas = await renderPage(page, {
          width: this.width * (window.devicePixelRatio > 1 ? 2 : 1),
          rotate: rotation,
        });
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
        page.cleanup();
        if (!blob) throw new Error('render');
        const url = URL.createObjectURL(blob);
        this.urls.set(key, url);
        return url;
      });
      this.pending.set(key, pending);
      pending.finally(() => this.pending.delete(key));
    }
    return pending;
  }

  dispose() {
    this.urls.forEach((url) => URL.revokeObjectURL(url));
    this.urls.clear();
  }
}


export function isWinAnsiSafe(text) {
  return !/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/.test(text);
}

export function pdfBlob(bytes) {
  return new Blob([bytes], { type: 'application/pdf' });
}

export function pdfErrorInfo(error) {
  const code = error?.code;
  const message = error?.message ?? '';
  if (code === 'password' || code === 'encrypted' || /password|encrypt/i.test(message)) {
    return {
      title: 'This PDF is password-protected.',
      reason: 'Encrypted PDFs can’t be modified without removing the protection first.',
      action: 'Remove the password with Unlock PDF (it runs in this browser too), then try again.',
    };
  }
  return {
    title: 'This PDF could not be processed.',
    reason: 'It may be encrypted, corrupted, or unsupported by this browser.',
    action: 'Try another PDF, or remove the password using the original application.',
  };
}

export async function textToPng(text, fontSize, color, bold) {
  const lines = text.split('\n');
  const font = `${bold ? 700 : 400} ${4 * fontSize}px ui-sans-serif, -apple-system, "Segoe UI", "Noto Sans", "Hiragino Sans", "Microsoft YaHei", sans-serif`;
  const measure = document.createElement('canvas').getContext('2d');
  if (!measure) throw new Error('encode');
  measure.font = font;
  const width = Math.max(1, ...lines.map((line) => measure.measureText(line).width));
  const lineHeight = 1.2 * fontSize * 4;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(width) + 4;
  canvas.height = Math.ceil(lineHeight * lines.length);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('encode');
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, 0, i * lineHeight + 0.1 * fontSize * 4));
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), 'image/png');
  });
}


const STORE_NAMES = ['kv', 'favorites', 'recents', 'projects', 'files', 'pdfSessions', 'pdfBlobs'];

class MemoryStore {
  persistent = false;
  data = new Map(STORE_NAMES.map((name) => [name, new Map()]));
  async get(store, key) {
    return this.data.get(store).get(key);
  }
  async getAll(store) {
    return [...this.data.get(store).values()];
  }
  async put(store, key, value) {
    this.data.get(store).set(key, value);
  }
  async delete(store, key) {
    this.data.get(store).delete(key);
  }
  async clear(store) {
    this.data.get(store).clear();
  }
}

class IndexedDbStore {
  db;
  persistent = true;
  constructor(db) {
    this.db = db;
  }
  async get(store, key) {
    return new Promise((resolve, reject) => {
      const request = this.db.transaction(store, 'readonly').objectStore(store).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  async getAll(store) {
    return new Promise((resolve, reject) => {
      const request = this.db.transaction(store, 'readonly').objectStore(store).getAll();
      request.onsuccess = () => resolve(request.result ?? []);
      request.onerror = () => reject(request.error);
    });
  }
  async put(store, key, value) {
    await new Promise((resolve, reject) => {
      const tx = this.db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve(undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new DOMException('AbortError', 'AbortError'));
    });
  }
  async delete(store, key) {
    return new Promise((resolve, reject) => {
      const request = this.db.transaction(store, 'readwrite').objectStore(store).delete(key);
      request.onsuccess = () => resolve(undefined);
      request.onerror = () => reject(request.error);
    });
  }
  async clear(store) {
    return new Promise((resolve, reject) => {
      const request = this.db.transaction(store, 'readwrite').objectStore(store).clear();
      request.onsuccess = () => resolve(undefined);
      request.onerror = () => reject(request.error);
    });
  }
}

let storePromise = null;

async function openStore() {
  if (typeof indexedDB === 'undefined') return new MemoryStore();
  try {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('everything-local', 3);
      request.onupgradeneeded = () => {
        for (const name of STORE_NAMES) {
          if (!request.result.objectStoreNames.contains(name)) request.result.createObjectStore(name);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('IndexedDB blocked'));
    });
    return new IndexedDbStore(db);
  } catch {
    return new MemoryStore();
  }
}

export function getStore() {
  storePromise ??= openStore();
  return storePromise;
}

export async function clearAllLocalData() {
  const store = await getStore();
  await Promise.all(STORE_NAMES.map((name) => store.clear(name)));
}

export async function estimateStorage() {
  if (typeof navigator === 'undefined' || !navigator.storage?.estimate) return null;
  const estimate = await navigator.storage.estimate();
  const persisted = (await navigator.storage.persisted?.()) ?? false;
  return { usage: estimate.usage ?? 0, persisted, quota: estimate.quota ?? 0 };
}


const D = (color) => rgb(...hexToRgb(color));
const x = {
  helvetica: [
    StandardFonts.Helvetica,
    StandardFonts.HelveticaBold,
    StandardFonts.HelveticaOblique,
    StandardFonts.HelveticaBoldOblique,
  ],
  times: [
    StandardFonts.TimesRoman,
    StandardFonts.TimesRomanBold,
    StandardFonts.TimesRomanItalic,
    StandardFonts.TimesRomanBoldItalic,
  ],
  courier: [
    StandardFonts.Courier,
    StandardFonts.CourierBold,
    StandardFonts.CourierOblique,
    StandardFonts.CourierBoldOblique,
  ],
};

function S(e, t, a) {
    let r = "";
    for (let n of t)
        try {
            e.encodeText(n), r += n;
        }
        catch {
            r += "\n" === n ? "\n" : "?", a.add("Some characters can't be drawn with the built-in PDF fonts and were replaced with “?”.");
        }
    return r;
}
function k(e, t, a) {
    let r = 0;
    for (let n of t)
        r += e.widthOfTextAtSize(n, a);
    return r;
}
let M = (e, t, a) => ({ x: e.x0 + t, y: e.y0 + e.height - a });
function A(e, t, a, r, n) { let i = n * Math.PI / 180, o = Math.cos(i), s = Math.sin(i), l = e - a, f = t - r; return { x: a + l * o - f * s, y: r + l * s + f * o }; }
async function v(e, t, a, r) {
    let n = await a(t.font, t.bold, t.italic), i = S(n, t.text, r), o = t.letterSpacing, s = e => k(n, e, t.size) + o * Math.max(0, [...e].length - 1), l = void 0 !== t.replaces ? i.split("\n") : function (e, t, a) {
        let r = [];
        for (let n of e.split("\n")) {
            let e = n.split(/(\s+)/), i = "";
            for (let n of e) {
                let e = i + n;
                i && t(e.trimEnd()) > a && n.trim() ? (r.push(i.trimEnd()), i = n.trimStart()) : i = e;
            }
            r.push(i.trimEnd());
        }
        return r;
    }(i, s, Math.max(t.w, t.size)), f = t.size * t.lineHeight, c = n.heightAtSize(t.size, { descender: !1 }), d = (f - n.heightAtSize(t.size)) / 2, u = t.x + t.w / 2, h = t.y + t.h / 2, g = (a, r) => { let n = A(t.x + a, t.y + r, u, h, t.rotation); return M(e, n.x, n.y); }, p = (0, degrees)(-t.rotation), y = D(t.color);
    if (t.background && t.cover) {
        let a = M(e, t.cover.x, t.cover.y + t.cover.h);
        e.page.drawRectangle({ ...a, width: t.cover.w, height: t.cover.h, color: D(t.background), opacity: 1 });
    }
    else if (t.background) {
        let a = g(0, t.h);
        e.page.drawRectangle({ ...a, width: t.w, height: t.h, color: D(t.background), rotate: p, opacity: 1 });
    }
    if (l.forEach((a, r) => {
        let i = s(a), l = "center" === t.align ? (t.w - i) / 2 : "right" === t.align ? t.w - i : 0, u = r * f + d + c;
        if (0 === o)
            e.page.drawText(a, { ...g(l, u), size: t.size, font: n, color: y, opacity: t.opacity, rotate: p });
        else {
            let r = l;
            for (let i of a)
                e.page.drawText(i, { ...g(r, u), size: t.size, font: n, color: y, opacity: t.opacity, rotate: p }), r += n.widthOfTextAtSize(i, t.size) + o;
        }
        let h = Math.max(.5, t.size / 16);
        t.underline && e.page.drawLine({ start: g(l, u + .12 * t.size), end: g(l + i, u + .12 * t.size), thickness: h, color: y, opacity: t.opacity }), t.strike && e.page.drawLine({ start: g(l, u - .32 * c), end: g(l + i, u - .32 * c), thickness: h, color: y, opacity: t.opacity });
    }), t.tail?.length) {
        let n = l[0] ?? "", i = "center" === t.align ? (t.w - s(n)) / 2 : "right" === t.align ? t.w - s(n) : 0, o = await Promise.all(t.tail.map(async (e) => ({ r: e, font: await a(e.font, e.bold, e.italic) }))), f = o.map(({ r: e, font: t }) => S(t, e.text, r)), c = tailOffsets(i + s(n), t.tail, e => k(o[e].font, f[e], o[e].r.size));
        o.forEach(({ r: a, font: r }, n) => { let i = 1.15 * a.size, o = a.dy + (i - r.heightAtSize(a.size)) / 2 + r.heightAtSize(a.size, { descender: !1 }); e.page.drawText(f[n], { ...g(c[n], o), size: a.size, font: r, color: D(a.color), opacity: t.opacity, rotate: p }); });
    }
}
async function N(e, t, a) {
    let i = t.x + t.w / 2, o = t.y + t.h / 2, s = () => M(e, A(t.x, t.y + t.h, i, o, t.rotation).x, A(t.x, t.y + t.h, i, o, t.rotation).y);
    switch (t.kind) {
        case "text": return v(e, t, a.fonts, a.warnings);
        case "image": {
            let r = await a.image(t.asset);
            if (!r)
                return void a.warnings.add("An image could not be embedded and was skipped.");
            return e.page.drawImage(r, { ...s(), width: t.w, height: t.h, rotate: (0, degrees)(-t.rotation), opacity: t.opacity });
        }
        case "rect": return e.page.drawRectangle({ ...s(), width: t.w, height: t.h, rotate: (0, degrees)(-t.rotation), color: t.fill ? D(t.fill) : void 0, borderColor: t.stroke ? D(t.stroke) : void 0, borderWidth: t.stroke ? t.strokeWidth : 0, opacity: t.opacity, borderOpacity: t.opacity });
        case "ellipse": {
            let a = M(e, i, o);
            return e.page.drawEllipse({ ...a, xScale: t.w / 2, yScale: t.h / 2, rotate: (0, degrees)(-t.rotation), color: t.fill ? D(t.fill) : void 0, borderColor: t.stroke ? D(t.stroke) : void 0, borderWidth: t.stroke ? t.strokeWidth : 0, opacity: t.opacity, borderOpacity: t.opacity });
        }
        case "line":
        case "arrow": {
            let a = M(e, t.x, t.y), r = M(e, t.x + t.w, t.y + t.h), i = { thickness: t.strokeWidth, color: D(t.stroke), opacity: t.opacity, lineCap: LineCapStyle.Round };
            if (e.page.drawLine({ start: a, end: r, ...i }), "arrow" === t.kind) {
                let n = Math.atan2(r.y - a.y, r.x - a.x), o = Math.max(8, 4 * t.strokeWidth);
                for (let t of [-1, 1])
                    e.page.drawLine({ start: r, end: { x: r.x - o * Math.cos(n + .45 * t), y: r.y - o * Math.sin(n + .45 * t) }, ...i });
            }
            return;
        }
        case "ink": {
            if (t.points.length < 2)
                return;
            let a = t.points.map(([e, t], a) => `${a ? "L" : "M"}${e.toFixed(2)} ${t.toFixed(2)}`).join(" ");
            return e.page.drawSvgPath(a, { x: e.x0, y: e.y0 + e.height, borderColor: D(t.color), borderWidth: t.width, borderOpacity: t.highlighter ? Math.min(t.opacity, .45) : t.opacity, borderLineCap: LineCapStyle.Round, blendMode: t.highlighter ? BlendMode.Multiply : void 0 });
        }
        case "highlight": return e.page.drawRectangle({ ...M(e, t.x, t.y + t.h), width: t.w, height: t.h, color: D(t.color), opacity: Math.min(t.opacity, .45), blendMode: BlendMode.Multiply });
        case "underline":
        case "strike": {
            let a = "underline" === t.kind ? t.y + t.h : t.y + t.h / 2;
            return e.page.drawLine({ start: M(e, t.x, a), end: M(e, t.x + t.w, a), thickness: Math.max(1, t.h / 12), color: D(t.color), opacity: t.opacity });
        }
        case "note":
        case "link": {
            let r = M(e, t.x, t.y + t.h), n = M(e, t.x + t.w, t.y), i = [r.x, r.y, n.x, n.y];
            if ("link" === t.kind && !/^(https?:|mailto:)/i.test(t.url))
                return void a.warnings.add("A link with an unsupported address was skipped (only http, https and mailto).");
            let o = "note" === t.kind ? a.doc.context.obj({ Type: "Annot", Subtype: "Text", Rect: i, Contents: PDFString.of(t.text), Name: "Comment", C: hexToRgb(t.color), T: PDFString.of("Jellykit"), F: 4 }) : a.doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: i, Border: [0, 0, 0], F: 4, A: { Type: "Action", S: "URI", URI: PDFString.of(t.url) } });
            e.page.node.addAnnot(a.doc.context.register(o));
            return;
        }
    }
}
function C(e, t, a) { return e.replaceAll("{n}", String(t)).replaceAll("{total}", String(a)); }
async function T(e, t, a, r, n, i, o) {
    let s = e.getCropBox(), l = e.getRotation().angle % 360, f = (l / 90 % 4 + 4) % 4, c = f % 2 ? s.height : s.width, d = f % 2 ? s.width : s.height, u = (e, t) => { let a = [e, t, c - e, d - t][f], r = [t, c - e, d - t, e][f]; return { x: s.x + a, y: s.y + s.height - r }; }, h = await i("helvetica", !1, !1), g = async (t, a, r) => { let n = S(h, r, o), i = k(h, n, t.size), s = "left" === t.align ? 28 : "right" === t.align ? c - 28 - i : (c - i) / 2, f = a ? 28 + t.size : d - 28; e.drawText(n, { ...u(s, f), size: t.size, font: h, color: D(t.color), rotate: (0, degrees)(l) }); };
    if (n.header.enabled && n.header.text && await g(n.header, !0, C(n.header.text, a, r)), n.footer.enabled && n.footer.text && await g(n.footer, !1, C(n.footer.text, a, r)), n.pageNumbers.enabled && await g(n.pageNumbers, "top" === n.pageNumbers.position, C(n.pageNumbers.text, a + n.pageNumbers.start - 1, r + n.pageNumbers.start - 1)), n.watermark.enabled && n.watermark.text) {
        let t = await i("helvetica", !0, !1), a = S(t, n.watermark.text, o), r = k(t, a, n.watermark.size), s = n.watermark.angle * Math.PI / 180, f = c / 2 - Math.cos(s) * r / 2, h = d / 2 + Math.sin(s) * r / 2;
        e.drawText(a, { ...u(f, h), size: n.watermark.size, font: t, color: D(n.watermark.color), opacity: n.watermark.opacity, rotate: (0, degrees)(l + n.watermark.angle) });
    }
    if (n.border.enabled) {
        let t = n.border.inset;
        e.drawRectangle({ x: s.x + t, y: s.y + t, width: s.width - 2 * t, height: s.height - 2 * t, borderColor: D(n.border.color), borderWidth: n.border.width });
    }
}
let R = e => elementBounds(e);
async function E(e, opts = {}) {
    let t, { state: a } = e, r = new Set, pageList = e.pageIds ? a.pages.filter(t => e.pageIds.includes(t.id)) : a.pages;
    if (!pageList.length)
        throw Error("There are no pages to export.");
    let checkAbort = () => {
        if (opts.signal?.aborted)
            throw new DOMException("Operation cancelled", "AbortError");
    }, report = (done, total) => opts.onProgress?.({ done, total }), totalSteps = pageList.length * 2;
    checkAbort();
    report(0, totalSteps);
    let m = new Map(e.sources.map(e => [e.id, e.bytes])), P = e.sources.find(e => pageList.some(t => t.source?.doc === e.id))?.id, S = P ? await PDFDocument.load(m.get(P), { updateMetadata: !1 }) : await PDFDocument.create(), k = S.getPages();
    for (let e = S.getPageCount() - 1; e >= 0; e--)
        S.removePage(e);
    let A = new Map, v = async (e) => (A.has(e) || A.set(e, await PDFDocument.load(m.get(e), { updateMetadata: !1 })), A.get(e)), C = new Map, E = async (e, t, a) => { let r = x[e][+!!t + 2 * !!a]; return C.has(r) || C.set(r, await S.embedFont(r)), C.get(r); }, z = new Map(e.assets.map(e => [e.id, e])), I = new Map, j = async (e) => {
        if (!I.has(e)) {
            let t = z.get(e);
            try {
                I.set(e, t ? "png" === t.type ? await S.embedPng(t.bytes) : await S.embedJpg(t.bytes) : null);
            }
            catch {
                I.set(e, null);
            }
        }
        return I.get(e);
    }, B = new Set;
    for (let idx = 0; idx < pageList.length; idx++) {
        let t = pageList[idx];
        checkAbort();
        let o, s = e.rasterized?.[t.id];
        if (t.redactions.length && t.source && !s)
            throw Error("A page with redactions was not flattened; export stopped so nothing is leaked.");
        if (s) {
            o = S.addPage([t.width, t.height]);
            let e = "png" === s.type ? await S.embedPng(s.bytes) : await S.embedJpg(s.bytes);
            o.drawImage(e, { x: 0, y: 0, width: t.width, height: t.height });
        }
        else if (t.source && t.source.doc === P && !B.has(t.source.index))
            B.add(t.source.index), o = S.addPage(k[t.source.index]);
        else if (t.source) {
            let [e] = await S.copyPages(await v(t.source.doc), [t.source.index]);
            o = S.addPage(e);
        }
        else
            o = S.addPage([t.width, t.height]);
        o.setRotation((0, degrees)(t.rotation));
        let l = o.getCropBox(), f = { page: o, x0: l.x, y0: l.y, height: l.height }, d = t.redactions.filter(e => !e.fill), u = t.elements.filter(e => "text" === e.kind && !!e.replaces || !d.some(t => intersects(t, R(e))));
        for (let e of (u.length < t.elements.length && r.add("Items you added that overlap a redaction were removed with it."), u))
            await N(f, e, { fonts: E, image: j, warnings: r, doc: S });
        if (t.redactions.length && !s)
            for (let e of t.redactions)
                o.drawRectangle({ ...M(f, e.x, e.y + e.h), width: e.w, height: e.h, color: D(e.fill ?? "#000000") });
        let { top: h, right: g, bottom: p, left: y } = t.crop;
        (h || g || p || y) && o.setCropBox(l.x + y, l.y + p, Math.max(1, l.width - y - g), Math.max(1, l.height - h - p));
        let m = a.settings.margins;
        if (m > 0) {
            let e = o.getMediaBox(), t = o.getCropBox();
            o.setMediaBox(e.x - m, e.y - m, e.width + 2 * m, e.height + 2 * m), o.setCropBox(t.x - m, t.y - m, t.width + 2 * m, t.height + 2 * m);
        }
        a.settings.background && function (e, t, a) {
            let r = t.getMediaBox(), o = e.context.contentStream([pushGraphicsState(), setFillingColor(D(a)), rectangle(r.x, r.y, r.width, r.height), fill(), popGraphicsState()]), s = e.context.register(o), l = t.node.Contents(), f = PDFArray.withContext(e.context);
            if (f.push(s), l instanceof PDFArray)
                for (let e = 0; e < l.size(); e++)
                    f.push(l.get(e));
            else
                l && f.push(t.node.get(PDFName.of("Contents")));
            t.node.set(PDFName.of("Contents"), f);
        }(S, o, a.settings.background);
        report(idx + 1, totalSteps);
    }
    let O = S.getPages();
    for (let e = 0; e < O.length; e++) {
        checkAbort();
        await T(O[e], pageList[e], e + 1, O.length, a.settings, E, r);
        report(pageList.length + e + 1, totalSteps);
    }
    checkAbort();
    if (P)
        try {
            let e = S.getForm();
            for (let [t, r] of Object.entries(a.forms)) {
                let a = e.getFieldMaybe(t);
                a && (a instanceof PDFTextField && "string" == typeof r ? a.setText(r) : a instanceof PDFCheckBox && "boolean" == typeof r ? r ? a.check() : a.uncheck() : a instanceof PDFDropdown && "string" == typeof r ? a.select(r) : a instanceof PDFRadioGroup ? a.select(Array.isArray(r) ? r : String(r)) : a instanceof PDFOptionList && a.select(Array.isArray(r) ? r : String(r)));
            }
            a.settings.flattenForms && e.getFields().length && e.flatten();
        }
        catch {
            r.add("Some form fields couldn't be updated (unusual or XFA form).");
        }
    let U = a.metadata;
    a.settings.sanitizeMetadata && (S.context.trailerInfo.Info = S.context.register(S.context.obj({})), S.catalog.delete(PDFName.of("Metadata")), S.catalog.delete(PDFName.of("OpenAction")), S.catalog.delete(PDFName.of("Names")), S.catalog.delete(PDFName.of("PieceInfo"))), U.title && S.setTitle(U.title), U.author && S.setAuthor(U.author), U.subject && S.setSubject(U.subject), U.keywords && S.setKeywords(U.keywords.split(",").map(e => e.trim()).filter(Boolean)), S.setProducer("Jellykit PDF Editor (local, in-browser)"), !function (e, t) {
        let a = e.context, r = e => {
            if (e instanceof PDFRef && t.has(e.toString()))
                return PDFNull;
            if (e instanceof PDFArray)
                for (let t = 0; t < e.size(); t++)
                    e.set(t, r(e.get(t)));
            if (e instanceof PDFDict)
                for (let [t, a] of e.entries())
                    e.set(t, r(a));
            return e;
        };
        if (t.size)
            for (let [e, n] of a.enumerateIndirectObjects())
                t.has(e.toString()) || r(n instanceof PDFDict || n instanceof PDFArray ? n : n.dict);
        let n = new Set, o = e => {
            if (e instanceof PDFRef) {
                let t = e.toString();
                n.has(t) || (n.add(t), o(a.lookup(e)));
            }
            else if (e instanceof PDFArray)
                for (let t = 0; t < e.size(); t++)
                    o(e.get(t));
            else if (e instanceof PDFDict)
                for (let [, t] of e.entries())
                    o(t);
            else
                e && "object" == typeof e && "dict" in e && o(e.dict);
        };
        for (let [e] of (o(a.trailerInfo.Root), o(a.trailerInfo.Info), a.enumerateIndirectObjects()))
            n.has(e.toString()) || a.delete(e);
    }(S, (t = new Set(S.getPages().map(e => e.ref.toString())), new Set(k.map(e => e.ref.toString()).filter(e => !t.has(e)))));
    checkAbort();
    report(totalSteps, totalSteps);
    let $ = await S.save({ useObjectStreams: !0 });
    checkAbort();
    if ((await PDFDocument.load($, { updateMetadata: !1 })).getPageCount() !== pageList.length)
        throw Error("Export validation failed (page count mismatch).");
    return { bytes: $, pageCount: pageList.length, warnings: [...r] };
}

export async function exportEditorPdf(payload, options = {}) {
  const result = await E(payload, options);
  return result;
}

export function createPdfBlob(bytes) {
  return pdfBlob(bytes);
}


async function inspectSecurity(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  let doc;
  try {
    doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  } catch {
    return { encrypted: false };
  }
  if (!doc.isEncrypted) return { encrypted: false };
  try {
    const encrypt = doc.context.lookup(doc.context.trailerInfo.Encrypt);
    if (encrypt instanceof PDFDict) {
      const filter = encrypt.lookup(PDFName.of('Filter'));
      const filterName = filter instanceof PDFName ? filter.decodeText() : null;
      if (filterName !== 'Standard') {
        return {
          encrypted: true,
          unsupported: `This PDF uses ${filterName ? `the “${filterName}”` : 'an unknown'} security handler (certificate or DRM based), which can’t be opened with a password.`,
        };
      }
      const valueOf = (name) => {
        const obj = encrypt.lookup(PDFName.of(name));
        return obj && typeof obj.asNumber === 'function' ? obj.asNumber() : undefined;
      };
      const version = valueOf('V') ?? 0;
      const revision = valueOf('R') ?? 2;
      if (revision < 2 || revision > 6 || version > 5) {
        return { encrypted: true, unsupported: `Encryption revision ${revision} isn’t supported.` };
      }
    }
  } catch {}
  let needsPassword = false;
  try {
    const opened = await openPdfJsDocument(bytes);
    try {
      await opened.loadingTask.destroy();
    } catch {}
  } catch (err) {
    if (err instanceof PdfPasswordError || err?.name === 'PasswordException') needsPassword = true;
    else return { encrypted: false };
  }
  return { encrypted: true, needsPassword };
}

async function unlockFile(file, password) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const unlocked = await unlockPdf(bytes, password ?? '');
  return { bytes: unlocked.bytes };
}

export const pdfOps = {
  async call(method, payload, options) {
    switch (method) {
      case 'security':
        return inspectSecurity(payload.file);
      case 'unlock':
        return unlockFile(payload.file, payload.password);
      case 'editorExport':
        return exportEditorPdf(payload, options);
      default:
        throw new Error(`Unknown PDF operation: ${method}`);
    }
  },
};
