import { baseName, extName, targetFormat } from './file-signature';

export const FORMATS: Record<string, { label: string; ext: string; lossy: boolean; alpha: boolean }> = {
  'image/png': { label: 'PNG', ext: 'png', lossy: false, alpha: true },
  'image/jpeg': { label: 'JPEG', ext: 'jpg', lossy: true, alpha: false },
  'image/webp': { label: 'WebP', ext: 'webp', lossy: true, alpha: true },
  'image/avif': { label: 'AVIF', ext: 'avif', lossy: true, alpha: true },
};

export class ImageError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

export function createCanvas(w: number, h: number): HTMLCanvasElement | OffscreenCanvas {
  const width = Math.max(1, Math.round(w));
  const height = Math.max(1, Math.round(h));
  if (typeof OffscreenCanvas !== 'undefined' && 'convertToBlob' in OffscreenCanvas.prototype) {
    return new OffscreenCanvas(width, height);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function ctx2d(canvas: HTMLCanvasElement | OffscreenCanvas, opts?: CanvasRenderingContext2DSettings) {
  const ctx = canvas.getContext('2d', opts as never) as CanvasRenderingContext2D | null;
  if (!ctx) throw new ImageError('A canvas could not be created. The image may be too large for this browser.', 'too-large');
  return ctx;
}

export async function decodeImage(file: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new ImageError('This image could not be decoded.', 'decode');
  }
}

export async function canvasToBlob(canvas: HTMLCanvasElement | OffscreenCanvas, type: string, quality?: number): Promise<Blob> {
  let blob: Blob | null;
  if ('convertToBlob' in canvas) {
    blob = await canvas.convertToBlob({ type, quality });
  } else {
    blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
  }
  if (!blob) throw new ImageError('The image could not be encoded.', 'encode');
  if (blob.type !== type) throw new ImageError(`This browser cannot encode ${type.replace('image/', '').toUpperCase()} images.`, 'unsupported-format');
  return blob;
}

export function assertCanvasSize(w: number, h: number) {
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua);
  const limit = /iPhone|iPad|iPod/.test(ua) ? 16e6 : isSafari ? 167e5 : 12e7;
  if (w * h > limit || w > 32767 || h > 32767) {
    throw new ImageError(`The output (${Math.round(w)} × ${Math.round(h)}) is larger than this browser can render.`, 'too-large');
  }
}

export function fitWithin(w: number, h: number, max: number) {
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), scale };
}

export function resizeCanvas(src: ImageBitmap, w: number, h: number, background?: string): HTMLCanvasElement | OffscreenCanvas {
  let cur = src as ImageBitmap | HTMLCanvasElement | OffscreenCanvas;
  let cw = src.width;
  let ch = src.height;
  while (cw / 2 >= 1.0001 * w && ch / 2 >= 1.0001 * h) {
    const nw = Math.round(cw / 2);
    const nh = Math.round(ch / 2);
    const next = createCanvas(nw, nh);
    const ctx = ctx2d(next);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(cur as CanvasImageSource, 0, 0, nw, nh);
    cur = next;
    cw = nw;
    ch = nh;
  }
  const out = createCanvas(w, h);
  const ctx = ctx2d(out);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(cur as CanvasImageSource, 0, 0, w, h);
  return out;
}

const encodeCache = new Map<string, Promise<boolean>>();
export function canEncode(type: string): Promise<boolean> {
  let promise = encodeCache.get(type);
  if (!promise) {
    promise = new Promise<boolean>((resolve) => {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 2;
        c.getContext('2d')?.fillRect(0, 0, 2, 2);
        c.toBlob((b) => resolve(!!b && b.type === type), type, 0.8);
      } catch {
        resolve(false);
      }
    });
    encodeCache.set(type, promise);
  }
  return promise;
}

export interface BatchOptions {
  format: string;
  quality: number;
  background: string;
  suffix: string;
  resize:
    | { mode: 'none' }
    | { mode: 'fit'; maxW: number; maxH: number }
    | { mode: 'scale'; percent: number }
    | { mode: 'exact'; w: number; h: number };
}

export interface BatchResult {
  file: File;
  ok: true;
  result: { blob: Blob; width: number; height: number; sourceWidth: number; sourceHeight: number };
  name: string;
}
export interface BatchFailure {
  file: File;
  ok: false;
  error: string;
}

async function prepareInput(file: File): Promise<Blob> {
  if (file.type === 'image/svg+xml' || extName(file.name) === 'svg') {
    const { rasterizeSvg, inspectSvg } = await import('../tools/design/svg');
    const { sanitizeSvgKeepUse } = await import('../tools/design/svg');
    const clean = sanitizeSvgKeepUse(await file.text());
    const info = inspectSvg(clean);
    return rasterizeSvg(clean, 2 * info.intrinsic.w, 2 * info.intrinsic.h);
  }
  if (/^image\/hei[cf]/.test(file.type) || ['heic', 'heif'].includes(extName(file.name))) {
    const { default: heic2any } = await import('heic2any');
    const res = await heic2any({ blob: file, toType: 'image/png', quality: 1 });
    return Array.isArray(res) ? res[0] : res;
  }
  return file;
}

export async function processOne(file: File, opts: BatchOptions, signal?: AbortSignal): Promise<BatchResult['result']> {
  const input = await prepareInput(file);
  const fmt = targetFormat(file, opts.format);
  const r = opts.resize;
  const bmp = await decodeImage(input);
  try {
    let w = bmp.width;
    let h = bmp.height;
    if (r.mode === 'exact') { w = r.w; h = r.h; }
    else if (r.mode === 'scale') { w = bmp.width * (r.percent / 100); h = bmp.height * (r.percent / 100); }
    else if (r.mode === 'fit' && Math.max(w, h) > Math.max(r.maxW, r.maxH)) {
      ({ w, h } = fitWithin(w, h, Math.max(r.maxW, r.maxH)));
    }
    w = Math.max(1, Math.round(w));
    h = Math.max(1, Math.round(h));
    assertCanvasSize(w, h);
    const background = fmt === 'image/jpeg' ? (opts.background ?? '#ffffff') : opts.background;
    const canvas = resizeCanvas(bmp, w, h, background);
    return {
      blob: await canvasToBlob(canvas, fmt, opts.quality),
      width: w,
      height: h,
      sourceWidth: bmp.width,
      sourceHeight: bmp.height,
    };
  } finally {
    bmp.close();
  }
}

export function outputName(file: File, opts: BatchOptions): string {
  return `${baseName(file.name)}${opts.suffix}.${FORMATS[targetFormat(file, opts.format)].ext}`;
}

export async function runBatch(
  files: File[],
  opts: BatchOptions,
  onProgress: (progress: { done: number; total: number; label?: string }, results: Array<BatchResult | BatchFailure>) => void,
  signal?: AbortSignal,
): Promise<Array<BatchResult | BatchFailure>> {
  const results: Array<BatchResult | BatchFailure> = [];
  for (let i = 0; i < files.length; i++) {
    if (signal?.aborted) throw new DOMException('Operation cancelled', 'AbortError');
    onProgress({ done: i, total: files.length, label: `${i + 1} / ${files.length} · ${files[i].name}` }, [...results]);
    try {
      const result = await processOne(files[i], opts, signal);
      results.push({ file: files[i], ok: true, result, name: outputName(files[i], opts) });
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') throw err;
      results.push({ file: files[i], ok: false, error: err instanceof Error ? err.message : 'Could not be processed' });
    }
  }
  onProgress({ done: files.length, total: files.length, label: 'Done' }, [...results]);
  return results;
}

const SHEET_FONT = '"Helvetica Neue", Arial, sans-serif';

export async function contactSheet({
  files, names, cols, cell, gap, background, captions, title, format, quality,
}: {
  files: File[];
  names: string[];
  cols: number;
  cell: number;
  gap: number;
  background: string;
  captions: boolean;
  title: string;
  format: string;
  quality: number;
}, progress?: (done: number, total: number, label?: string) => void): Promise<{ blob: Blob; width: number; height: number }> {
  const rows = Math.ceil(files.length / cols);
  const captionH = captions ? Math.round(0.12 * cell) + 8 : 0;
  const titleH = title ? Math.round(0.3 * cell) + gap : 0;
  const width = cols * cell + (cols + 1) * gap;
  const height = rows * (cell + captionH) + (rows + 1) * gap + titleH;
  assertCanvasSize(width, height);
  const canvas = createCanvas(width, height);
  const ctx = ctx2d(canvas);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  const m = background.match(/^#([0-9a-f]{6})$/i);
  const dark = m
    ? ((parseInt(m[1], 16) >> 16) * 0.299 + ((parseInt(m[1], 16) >> 8) & 255) * 0.587 + (parseInt(m[1], 16) & 255) * 0.114) / 255 < 0.5
    : false;
  if (title) {
    ctx.fillStyle = dark ? '#f5f2ea' : '#111111';
    ctx.font = `800 ${Math.round(0.16 * cell)}px ${SHEET_FONT}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(title, gap, gap + titleH / 2 - gap / 2, width - 2 * gap);
  }
  for (let i = 0; i < files.length; i++) {
    const x = gap + (i % cols) * (cell + gap);
    const y = titleH + gap + Math.floor(i / cols) * (cell + captionH + gap);
    try {
      const bmp = await decodeImage(files[i]);
      const scale = Math.min(cell / bmp.width, cell / bmp.height);
      const dw = bmp.width * scale;
      const dh = bmp.height * scale;
      ctx.imageSmoothingQuality = 'high';
      const resized = resizeCanvas(bmp, Math.max(1, Math.round(dw)), Math.max(1, Math.round(dh)));
      ctx.drawImage(resized as CanvasImageSource, x + (cell - dw) / 2, y + (cell - dh) / 2, dw, dh);
      bmp.close();
    } catch {
      ctx.fillStyle = dark ? '#333' : '#ddd';
      ctx.fillRect(x, y, cell, cell);
    }
    if (captions) {
      ctx.fillStyle = dark ? '#cfcac0' : '#333333';
      ctx.font = `500 ${Math.max(10, Math.round(0.075 * cell))}px ${SHEET_FONT}`;
      ctx.textBaseline = 'top';
      ctx.textAlign = 'center';
      const label = names[i] ?? '';
      let clipped = label;
      if (ctx.measureText(label).width > cell) {
        let lo = 0;
        let hi = label.length;
        while (lo < hi) {
          const mid = (lo + hi + 1) >> 1;
          if (ctx.measureText(label.slice(0, mid) + '…').width <= cell) lo = mid;
          else hi = mid - 1;
        }
        clipped = label.slice(0, lo) + '…';
      }
      ctx.fillText(clipped, x + cell / 2, y + cell + 4);
      ctx.textAlign = 'left';
    }
    progress?.(i + 1, files.length, `Image ${i + 1} of ${files.length}`);
  }
  return { blob: await canvasToBlob(canvas, format, quality), width, height };
}
