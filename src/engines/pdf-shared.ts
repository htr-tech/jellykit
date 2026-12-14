import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import { downloadBlob } from '../lib/utils';
import { resolveAssetUrl } from '../lib/assets';

export function formatBytes(bytes: number, digits = 1): string {
  if (!Number.isFinite(bytes)) return '-';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = 0;
  let v = bytes;
  while (v >= 1024 && n < units.length - 1) { v /= 1024; n++; }
  return `${v.toFixed(v >= 100 ? 0 : digits)} ${units[n]}`;
}

interface PromiseWithResolversPolyfill<T> {
  promise: Promise<T>;
  resolve: (value: T | PromiseLike<T>) => void;
  reject: (reason?: unknown) => void;
}

const promiseCtor = Promise as unknown as {
  withResolvers?: <T>() => PromiseWithResolversPolyfill<T>;
};
if (typeof promiseCtor.withResolvers !== 'function') {
  promiseCtor.withResolvers = <T>() => {
    let resolve!: (value: T | PromiseLike<T>) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };
}

export class PdfPasswordError extends Error {
  readonly code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD';

  constructor(code: 'NEED_PASSWORD' | 'INCORRECT_PASSWORD', message: string) {
    super(message);
    this.name = 'PdfPasswordError';
    this.code = code;
  }
}

export interface PdfJsAssetConfig {
  workerSrc: string;
  cMapUrl: string;
  cMapPacked: true;
  standardFontDataUrl: string;
  wasmUrl: string;
}

export function getPdfJsAssetConfig(): PdfJsAssetConfig {
  return {
    workerSrc: resolveAssetUrl('/pdfjs/pdf.worker.min.mjs'),
    cMapUrl: resolveAssetUrl('/pdfjs/cmaps/'),
    cMapPacked: true,
    standardFontDataUrl: resolveAssetUrl('/pdfjs/standard_fonts/'),
    wasmUrl: resolveAssetUrl('/pdfjs/wasm/')
  };
}

export function configurePdfJsWorker(): void {
  const cfg = getPdfJsAssetConfig();
  if (pdfjsLib.GlobalWorkerOptions.workerSrc !== cfg.workerSrc) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = cfg.workerSrc;
  }
}

export function buildPdfJsLoadParams(data: Uint8Array, password?: string) {
  configurePdfJsWorker();
  const cfg = getPdfJsAssetConfig();
  const params: Record<string, unknown> = {
    data: data.slice(0),
    cMapUrl: cfg.cMapUrl,
    cMapPacked: cfg.cMapPacked,
    standardFontDataUrl: cfg.standardFontDataUrl,
    wasmUrl: cfg.wasmUrl
  };
  if (password !== undefined) {
    params.password = password;
  }
  if (typeof Worker === 'undefined') {
    params.useWorkerFetch = false;
  }
  return params as Parameters<typeof pdfjsLib.getDocument>[0] & { wasmUrl: string };
}

export async function openPdfJsDocument(
  pdfBytes: Uint8Array,
  password?: string
): Promise<PDFDocumentProxy> {
  try {
    return await pdfjsLib.getDocument(buildPdfJsLoadParams(pdfBytes, password)).promise;
  } catch (err) {
    if (err && typeof err === 'object' && 'name' in err && err.name === 'PasswordException') {
      const codeNum = 'code' in err ? Number((err as { code?: unknown }).code) : 1;
      const isIncorrect = codeNum === 2;
      throw new PdfPasswordError(
        isIncorrect ? 'INCORRECT_PASSWORD' : 'NEED_PASSWORD',
        isIncorrect
          ? 'Incorrect PDF password. Please verify the password and try again.'
          : 'This PDF is password-protected. Enter the password to unlock it.'
      );
    }
    throw err;
  }
}

export function downloadBytes(
  bytes: Uint8Array,
  filename: string,
  mime = 'application/pdf'
): void {
  downloadBlob(new Blob([new Uint8Array(bytes)], { type: mime }), filename);
}

export interface RasterizedPdfPage {
  bytes: Uint8Array;
  format: 'png' | 'jpeg';
  widthPt: number;
  heightPt: number;
}

export async function rasterizePdfJsPage(
  page: PDFPageProxy,
  options: {
    scale: number;
    format?: 'png' | 'jpeg';
    jpegQuality?: number;
    onCanvas?: (ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement) => void;
  }
): Promise<RasterizedPdfPage> {
  if (typeof document === 'undefined') {
    throw new Error('Canvas rendering requires a browser DOM context.');
  }
  const baseVp = page.getViewport({ scale: 1 });
  const renderVp = page.getViewport({ scale: options.scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(renderVp.width));
  canvas.height = Math.max(1, Math.round(renderVp.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D canvas context for PDF rendering.');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas: ctx.canvas, canvasContext: ctx, viewport: renderVp }).promise;
  options.onCanvas?.(ctx, canvas);

  const format = options.format ?? (options.jpegQuality !== undefined ? 'jpeg' : 'png');
  const mime = format === 'jpeg' ? 'image/jpeg' : 'image/png';
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas image encoding failed.'))),
      mime,
      format === 'jpeg' ? options.jpegQuality : undefined
    );
  });
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    format,
    widthPt: baseVp.width,
    heightPt: baseVp.height
  };
}
