import { diffLines, createTwoFilesPatch } from 'diff';
import { unzlibSync, zlibSync } from 'fflate';
import {
  AlreadyEncryptedError,
  PasswordEncodingError,
  encryptPDF,
  type EncryptPDFOptions
} from '@pdfsmaller/pdf-encrypt-lite';
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFRawStream,
  PDFRef,
  PDFStream,
  PDFString,
  StandardFonts,
  decodePDFRawStream,
  rgb
} from 'pdf-lib';
import type { PDFPageProxy } from 'pdfjs-dist';
import {
  downloadBytes,
  formatBytes,
  openPdfJsDocument,
  rasterizePdfJsPage
} from './pdf-shared';

export { downloadBytes, formatBytes, openPdfJsDocument };

export interface PdfPermissionsOptions {
  allowPrinting: boolean;
  allowHighQualityPrint: boolean;
  allowModifying: boolean;
  allowCopying: boolean;
  allowAnnotating: boolean;
  allowFillingForms: boolean;
  allowExtraction: boolean;
  allowAssembly: boolean;
}

export const DEFAULT_PDF_PERMISSIONS: PdfPermissionsOptions = {
  allowPrinting: true,
  allowHighQualityPrint: true,
  allowModifying: true,
  allowCopying: true,
  allowAnnotating: true,
  allowFillingForms: true,
  allowExtraction: true,
  allowAssembly: true
};

export function decodePdfText(obj: unknown): string {
  if (obj instanceof PDFString || obj instanceof PDFHexString) {
    return obj.decodeText();
  }
  if (obj instanceof PDFName) {
    return obj.decodeText();
  }
  return obj ? String(obj) : '';
}

function normalizeEncryptOptions(
  ownerPassword?: string | null,
  perms: Partial<PdfPermissionsOptions> = {}
): EncryptPDFOptions {
  return {
    ownerPassword: ownerPassword || undefined,
    allowPrinting: perms.allowPrinting ?? true,
    allowHighQualityPrint: perms.allowHighQualityPrint ?? true,
    allowModifying: perms.allowModifying ?? true,
    allowCopying: perms.allowCopying ?? true,
    allowAnnotating: perms.allowAnnotating ?? true,
    allowFillingForms: perms.allowFillingForms ?? true,
    allowExtraction: perms.allowExtraction ?? true,
    allowAssembly: perms.allowAssembly ?? true
  };
}

function mapEncryptError(err: unknown): Error {
  if (err instanceof AlreadyEncryptedError || (err instanceof Error && err.name === 'AlreadyEncryptedError')) {
    return new Error(
      'This PDF already has an /Encrypt dictionary. Unlock or remove its password first.'
    );
  }
  if (err instanceof PasswordEncodingError || (err instanceof Error && err.name === 'PasswordEncodingError')) {
    return new Error(
      'Password contains characters outside PDFDocEncoding. Use standard ASCII/Latin-1 characters.'
    );
  }
  return err instanceof Error ? err : new Error('Failed to encrypt PDF.');
}


export async function createSamplePdf(
  variant: 'report' | 'deck' | 'metadata' | 'modified' = 'report'
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(
    variant === 'deck'
      ? 'Jellykit Local Presentation Deck'
      : variant === 'modified'
        ? 'Jellykit Q4 Engineering Summary (Revised)'
        : 'Jellykit Q4 Engineering Summary'
  );
  doc.setAuthor('Vishal Arora');
  doc.setSubject('Offline Browser PDF Processing & Inspection');
  doc.setKeywords(['jellykit', 'offline', 'pdf', 'local']);
  doc.setCreator('Jellykit Site Local Engine');
  doc.setProducer('pdf-lib + Jellykit');

  const xmpPayload = `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/">
      <dc:title><rdf:Alt><rdf:li xml:lang="x-default">Jellykit Local Sample PDF</rdf:li></rdf:Alt></dc:title>
      <dc:creator><rdf:Seq><rdf:li>Vishal Arora</rdf:li></rdf:Seq></dc:creator>
    </rdf:Description>
  </rdf:RDF>
</x:xmpmeta>
<?xpacket end="w"?>`;
  const xmpStream = doc.context.flateStream(new TextEncoder().encode(xmpPayload), {
    Type: PDFName.of('Metadata'),
    Subtype: PDFName.of('XML')
  });
  doc.catalog.set(PDFName.of('Metadata'), doc.context.register(xmpStream));

  const helvetica = await doc.embedFont(StandardFonts.Helvetica);
  const helveticaBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const courier = await doc.embedFont(StandardFonts.Courier);
  const times = await doc.embedFont(StandardFonts.TimesRoman);

  if (variant === 'deck') {
    const slides: Array<{ title: string; subtitle: string; bullets: string[]; accent: [number, number, number] }> = [
      {
        title: 'Jellykit Site: Offline First',
        subtitle: 'Slide 1 — Zero-Upload Browser Architecture',
        bullets: [
          'Every PDF tool runs strictly in local browser memory',
          'Supports keyboard navigation: Left, Right, Space, F',
          'Built-in presenter timer for live talks and reviews'
        ],
        accent: [1, 0.85, 0.3]
      },
      {
        title: 'Inspect, Compress & Protect',
        subtitle: 'Slide 2 — Pure TypeScript + WebAssembly Engines',
        bullets: [
          'RC4 128-bit user & owner permission encryption',
          'Stream-level size breakdown across fonts & images',
          'Visual pixel diff + line-by-line text comparison'
        ],
        accent: [0.43, 0.91, 0.72]
      },
      {
        title: 'Ready for Production',
        subtitle: 'Slide 3 — Export & Share Safely',
        bullets: [
          'Strip XMP & Info dictionary metadata in one click',
          'Extract and manage /EmbeddedFiles attachments',
          'Works completely offline as a PWA & Chrome Extension'
        ],
        accent: [0.5, 0.85, 1]
      }
    ];

    for (let idx = 0; idx < slides.length; idx++) {
      const s = slides[idx];
      const page = doc.addPage([842, 474]);
      page.drawRectangle({
        x: 0,
        y: 0,
        width: 842,
        height: 474,
        color: rgb(0.96, 0.94, 0.91)
      });
      page.drawRectangle({
        x: 36,
        y: 380,
        width: 770,
        height: 62,
        color: rgb(s.accent[0], s.accent[1], s.accent[2]),
        borderColor: rgb(0.07, 0.07, 0.07),
        borderWidth: 2
      });
      page.drawText(s.title, { x: 52, y: 402, size: 24, font: helveticaBold, color: rgb(0.07, 0.07, 0.07) });
      page.drawText(s.subtitle, { x: 40, y: 342, size: 15, font: helveticaBold, color: rgb(0.25, 0.25, 0.25) });
      s.bullets.forEach((b, bIdx) => {
        page.drawText(`•  ${b}`, {
          x: 52,
          y: 282 - bIdx * 42,
          size: 16,
          font: helvetica,
          color: rgb(0.07, 0.07, 0.07)
        });
      });
      page.drawText(`Slide ${idx + 1} of ${slides.length}`, {
        x: 710,
        y: 28,
        size: 11,
        font: courier,
        color: rgb(0.3, 0.3, 0.3)
      });
    }
    return doc.save();
  }

  const p1 = doc.addPage([595.28, 841.89]);
  p1.drawRectangle({
    x: 42,
    y: 720,
    width: 511,
    height: 74,
    color: rgb(1, 0.85, 0.3),
    borderColor: rgb(0.07, 0.07, 0.07),
    borderWidth: 2
  });
  p1.drawText(
    variant === 'modified'
      ? 'JELLYKIT ENGINEERING REPORT (REV B)'
      : 'JELLYKIT ENGINEERING REPORT',
    { x: 58, y: 752, size: 18, font: helveticaBold, color: rgb(0.07, 0.07, 0.07) }
  );
  p1.drawText('Local Browser PDF Inspection & Encryption Fixture', {
    x: 58,
    y: 732,
    size: 11,
    font: courier,
    color: rgb(0.15, 0.15, 0.15)
  });

  const bodyLinesP1 =
    variant === 'modified'
      ? [
          '1. Executive Summary',
          'All document pipelines run 100% locally in browser memory.',
          'Latency dropped by 42% after enabling worker-based rendering.',
          'Compression presets include Screen 72dpi, Ebook 150dpi, and Lossless.',
          'Zero telemetry or server uploads occur during inspection.'
        ]
      : [
          '1. Executive Summary',
          'All document pipelines run 100% locally in browser memory.',
          'Compression presets include Screen 72dpi, Ebook 150dpi, and Lossless.',
          'Password protection uses RC4 128-bit permission flags.',
          'Zero telemetry or server uploads occur during inspection.'
        ];

  bodyLinesP1.forEach((line, i) => {
    p1.drawText(line, {
      x: 48,
      y: 668 - i * 26,
      size: i === 0 ? 14 : 11.5,
      font: i === 0 ? helveticaBold : times,
      color: rgb(0.08, 0.08, 0.08)
    });
  });

  const p2 = doc.addPage([792, 612]);
  p2.drawRectangle({
    x: 42,
    y: 520,
    width: 708,
    height: 48,
    color: rgb(0.43, 0.91, 0.72),
    borderColor: rgb(0.07, 0.07, 0.07),
    borderWidth: 2
  });
  p2.drawText('PAGE 2 — METRICS, FONTS & ATTACHMENTS', {
    x: 58,
    y: 538,
    size: 15,
    font: helveticaBold,
    color: rgb(0.07, 0.07, 0.07)
  });
  p2.drawText(
    variant === 'modified'
      ? 'Updated benchmark figures confirm offline rendering stability across desktop and extension targets.'
      : 'Benchmark figures confirm offline rendering stability across desktop and extension targets.',
    { x: 48, y: 472, size: 12, font: helvetica, color: rgb(0.1, 0.1, 0.1) }
  );
  p2.drawText('Monospace Audit Token: JK-M93-LOCAL-VERIFIED', {
    x: 48,
    y: 432,
    size: 11,
    font: courier,
    color: rgb(0.2, 0.2, 0.2)
  });

  await doc.attach(
    new TextEncoder().encode(
      JSON.stringify({ generatedBy: 'Jellykit Site', localOnly: true, variant }, null, 2)
    ),
    'manifest-sample.json',
    { mimeType: 'application/json', description: 'Sample JSON attachment' }
  );

  return doc.save();
}

export async function createSampleEncryptedPdf(
  userPassword = 'jellykit',
  ownerPassword = 'jellykit-owner'
): Promise<Uint8Array> {
  const base = await createSamplePdf('report');
  return encryptPDF(base, userPassword, {
    ownerPassword,
    allowPrinting: true,
    allowCopying: false,
    allowModifying: false
  });
}


export async function protectPdf(
  pdfBytes: Uint8Array,
  userPassword: string,
  options: {
    ownerPassword?: string | null;
    permissions?: Partial<PdfPermissionsOptions>;
  } = {}
): Promise<Uint8Array> {
  if (!userPassword) {
    throw new Error('User open password is required to password-protect a PDF.');
  }
  try {
    return await encryptPDF(
      pdfBytes,
      userPassword,
      normalizeEncryptOptions(options.ownerPassword, options.permissions)
    );
  } catch (err) {
    throw mapEncryptError(err);
  }
}

export async function restrictPdf(
  pdfBytes: Uint8Array,
  ownerPassword: string,
  permissions: Partial<PdfPermissionsOptions>,
  userPassword = ''
): Promise<Uint8Array> {
  if (!ownerPassword) {
    throw new Error('Owner password is required to enforce PDF permission restrictions.');
  }
  try {
    return await encryptPDF(pdfBytes, userPassword, normalizeEncryptOptions(ownerPassword, permissions));
  } catch (err) {
    throw mapEncryptError(err);
  }
}

export type PageRasterizer = (
  page: PDFPageProxy,
  scale: number
) => Promise<{ bytes: Uint8Array; format: 'png' | 'jpeg'; widthPt: number; heightPt: number }>;

async function defaultBrowserRasterizer(
  page: PDFPageProxy,
  scale: number,
  jpegQuality?: number
): Promise<{ bytes: Uint8Array; format: 'png' | 'jpeg'; widthPt: number; heightPt: number }> {
  return rasterizePdfJsPage(page, { scale, jpegQuality });
}

export async function unlockPdf(
  pdfBytes: Uint8Array,
  password: string,
  options: { scale?: number; rasterizer?: PageRasterizer } = {}
): Promise<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number }> {
  try {
    const { decryptPdfLive } = await import('./pdf-encrypt-live');
    const res = await decryptPdfLive(pdfBytes, password);
    const doc = await PDFDocument.load(res.bytes, { ignoreEncryption: true });
    return { bytes: res.bytes, wasEncrypted: true, pageCount: doc.getPageCount() };
  } catch {
  }
  try {
    const plain = await PDFDocument.load(pdfBytes);
    const out = await PDFDocument.create();
    const pages = await out.copyPages(plain, plain.getPageIndices());
    for (const p of pages) out.addPage(p);
    const bytes = await out.save();
    return { bytes, wasEncrypted: false, pageCount: pages.length };
  } catch {
  }

  const pdfDoc = await openPdfJsDocument(pdfBytes, password);
  const scale = options.scale ?? 2;
  const rasterize = options.rasterizer ?? ((p, s) => defaultBrowserRasterizer(p, s));

  try {
    const unlocked = await PDFDocument.create();
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const rendered = await rasterize(page, scale);
      const pdfPage = unlocked.addPage([rendered.widthPt, rendered.heightPt]);
      const embedded =
        rendered.format === 'jpeg'
          ? await unlocked.embedJpg(rendered.bytes)
          : await unlocked.embedPng(rendered.bytes);
      pdfPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: rendered.widthPt,
        height: rendered.heightPt
      });
    }
    const bytes = await unlocked.save();
    return { bytes, wasEncrypted: true, pageCount: pdfDoc.numPages };
  } finally {
    await pdfDoc.cleanup();
  }
}

export async function changePdfPassword(
  pdfBytes: Uint8Array,
  options: {
    oldPassword?: string;
    newUserPassword: string;
    newOwnerPassword?: string;
    permissions?: Partial<PdfPermissionsOptions>;
    rasterizer?: PageRasterizer;
  }
): Promise<{ bytes: Uint8Array; wasEncrypted: boolean; pageCount: number }> {
  if (!options.newUserPassword && !options.newOwnerPassword) {
    throw new Error('Provide a new user password or owner password.');
  }
  const unlocked = await unlockPdf(pdfBytes, options.oldPassword ?? '', {
    scale: 2,
    rasterizer: options.rasterizer
  });
  try {
    const encrypted = await encryptPDF(
      unlocked.bytes,
      options.newUserPassword,
      normalizeEncryptOptions(options.newOwnerPassword, options.permissions)
    );
    return {
      bytes: encrypted,
      wasEncrypted: unlocked.wasEncrypted,
      pageCount: unlocked.pageCount
    };
  } catch (err) {
    throw mapEncryptError(err);
  }
}


export type CompressPreset = 'screen' | 'ebook' | 'lossless';

export interface CompressPdfResult {
  bytes: Uint8Array;
  originalBytes: number;
  compressedBytes: number;
  savingsPct: number;
  pageCount: number;
  mode: CompressPreset;
}

export async function compressPdf(
  pdfBytes: Uint8Array,
  preset: CompressPreset = 'ebook',
  options: { dpi?: number; jpegQuality?: number; pruneMetadata?: boolean; rasterizer?: PageRasterizer } = {}
): Promise<CompressPdfResult> {
  const originalBytes = pdfBytes.byteLength;

  if (preset === 'lossless') {
    const doc = await PDFDocument.load(pdfBytes, {
      ignoreEncryption: true,
      updateMetadata: false
    });
    if (options.pruneMetadata !== false && doc.catalog.has(PDFName.of('Metadata'))) {
      const ref = doc.catalog.get(PDFName.of('Metadata'));
      doc.catalog.delete(PDFName.of('Metadata'));
      if (ref instanceof PDFRef) doc.context.delete(ref);
    }
    const bytes = await doc.save({ useObjectStreams: true, addDefaultPage: false });
    const compressedBytes = bytes.byteLength;
    const savingsPct =
      originalBytes > 0 ? Math.round(((originalBytes - compressedBytes) / originalBytes) * 1000) / 10 : 0;
    return {
      bytes,
      originalBytes,
      compressedBytes,
      savingsPct,
      pageCount: doc.getPageCount(),
      mode: preset
    };
  }

  const targetDpi = options.dpi ?? (preset === 'screen' ? 72 : 150);
  const quality = options.jpegQuality ?? (preset === 'screen' ? 0.62 : 0.8);
  const scale = targetDpi / 72;
  const pdfDoc = await openPdfJsDocument(pdfBytes);

  try {
    const out = await PDFDocument.create();
    const rasterize =
      options.rasterizer ?? ((p, s) => defaultBrowserRasterizer(p, s, quality));
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const rendered = await rasterize(page, scale);
      const pdfPage = out.addPage([rendered.widthPt, rendered.heightPt]);
      const img =
        rendered.format === 'jpeg'
          ? await out.embedJpg(rendered.bytes)
          : await out.embedPng(rendered.bytes);
      pdfPage.drawImage(img, {
        x: 0,
        y: 0,
        width: rendered.widthPt,
        height: rendered.heightPt
      });
    }
    const bytes = await out.save({ useObjectStreams: true });
    const compressedBytes = bytes.byteLength;
    const savingsPct =
      originalBytes > 0 ? Math.round(((originalBytes - compressedBytes) / originalBytes) * 1000) / 10 : 0;
    return {
      bytes,
      originalBytes,
      compressedBytes,
      savingsPct,
      pageCount: pdfDoc.numPages,
      mode: preset
    };
  } finally {
    await pdfDoc.cleanup();
  }
}

export async function optimizePdfLossless(
  pdfBytes: Uint8Array,
  options: { level?: number; source?: PDFDocument } = {}
): Promise<CompressPdfResult> {
  const originalBytes = pdfBytes.byteLength;
  const src =
    options.source ??
    (await PDFDocument.load(pdfBytes, {
      ignoreEncryption: true,
      updateMetadata: false
    }));
  const out = await PDFDocument.create();
  (await out.copyPages(src, src.getPageIndices())).forEach((p) => out.addPage(p));
  const title = src.getTitle();
  if (title) out.setTitle(title);
  const author = src.getAuthor();
  if (author) out.setAuthor(author);

  const level = Math.max(1, Math.min(9, Math.round(options.level ?? 9))) as
    | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;
  const ctx = out.context;
  const flate = PDFName.of('FlateDecode');
  const filterKey = PDFName.of('Filter');
  const parmsKey = PDFName.of('DecodeParms');

  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const { dict } = obj;
    const filter = dict.get(filterKey);
    const parms = dict.get(parmsKey);
    const contents = obj.getContents();
    if (filter === undefined) {
      if (parms !== undefined) continue;
      const packed = zlibSync(contents, { level });
      if (packed.length < contents.length) {
        dict.set(filterKey, flate);
        ctx.assign(ref, PDFRawStream.of(dict, packed));
      }
    } else if (filter instanceof PDFName && filter.decodeText() === 'FlateDecode') {
      try {
        const raw = unzlibSync(contents);
        const packed = zlibSync(raw, { level });
        if (packed.length < contents.length) {
          ctx.assign(ref, PDFRawStream.of(dict, packed));
        }
      } catch {
      }
    }
  }

  const dictSignature = (dict: PDFDict) =>
    dict
      .entries()
      .filter(([key]) => key.decodeText() !== 'Length')
      .map(([key, value]) => `${key.toString()}=${value.toString()}`)
      .sort()
      .join(';');
  const buckets = new Map<string, Array<{ ref: PDFRef; sig: string; bytes: Uint8Array }>>();
  const duplicates = new Map<string, PDFRef>();
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const bytes = obj.getContents();
    const sig = dictSignature(obj.dict);
    let h1 = 2166136261;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < bytes.length; i++) {
      h1 = Math.imul(h1 ^ bytes[i], 16777619);
      h2 = Math.imul(h2 + bytes[i], 2654435761) ^ (h2 >>> 13);
    }
    const bucketKey = `${bytes.length}:${h1 >>> 0}:${h2 >>> 0}`;
    const bucket = buckets.get(bucketKey) ?? [];
    const existing = bucket.find(
      (e) => e.sig === sig && e.bytes.length === bytes.length && e.bytes.every((b, i) => b === bytes[i])
    );
    if (existing) duplicates.set(ref.toString(), existing.ref);
    else bucket.push({ ref, sig, bytes });
    buckets.set(bucketKey, bucket);
  }

  if (duplicates.size) {
    const visited = new Set<PDFObject>();
    const rewrite = (val: PDFObject): PDFObject => {
      if (val instanceof PDFRef) return duplicates.get(val.toString()) ?? val;
      if (visited.has(val)) return val;
      visited.add(val);
      if (val instanceof PDFDict) {
        for (const [key, entry] of val.entries()) val.set(key, rewrite(entry));
      } else if (val instanceof PDFArray) {
        for (let i = 0, n = val.size(); i < n; i++) val.set(i, rewrite(val.get(i)));
      }
      return val;
    };
    for (const [, obj] of ctx.enumerateIndirectObjects()) rewrite(obj);
    for (const [key, val] of Object.entries(ctx.trailerInfo)) {
      if (val !== undefined) (ctx.trailerInfo as Record<string, PDFObject>)[key] = rewrite(val);
    }
  }

  const reachable = new Set<string>();
  const stack: PDFObject[] = Object.values(ctx.trailerInfo).filter((v): v is PDFObject => v !== undefined);
  const seen = new Set<PDFObject>();
  while (stack.length) {
    const cur = stack.pop()!;
    if (cur instanceof PDFRef) {
      const key = cur.toString();
      if (reachable.has(key)) continue;
      reachable.add(key);
      const target = ctx.lookup(cur);
      if (target) stack.push(target);
      continue;
    }
    if (seen.has(cur)) continue;
    seen.add(cur);
    if (cur instanceof PDFDict) for (const [, v] of cur.entries()) stack.push(v);
    else if (cur instanceof PDFArray) for (let i = 0, n = cur.size(); i < n; i++) stack.push(cur.get(i));
    else if (cur instanceof PDFRawStream) for (const [, v] of cur.dict.entries()) stack.push(v);
  }
  for (const [ref] of ctx.enumerateIndirectObjects()) {
    if (!reachable.has(ref.toString())) ctx.delete(ref);
  }

  let bytes = await out.save({ useObjectStreams: true, addDefaultPage: false });
  try {
    const check = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    if (check.getPageCount() !== src.getPageCount()) throw new Error('page count mismatch');
  } catch {
    const fallback = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
    const baseline = await PDFDocument.create();
    (await baseline.copyPages(fallback, fallback.getPageIndices())).forEach((p) => baseline.addPage(p));
    const t = fallback.getTitle();
    if (t) baseline.setTitle(t);
    const a = fallback.getAuthor();
    if (a) baseline.setAuthor(a);
    bytes = await baseline.save({ useObjectStreams: true, addDefaultPage: false });
  }
  const compressedBytes = bytes.byteLength;
  const savingsPct =
    originalBytes > 0 ? Math.round(((originalBytes - compressedBytes) / originalBytes) * 1000) / 10 : 0;
  return { bytes, originalBytes, compressedBytes, savingsPct, pageCount: src.getPageCount(), mode: 'lossless' };
}


export interface PageTextMetrics {
  pageNumber: number;
  text: string;
  words: number;
  characters: number;
  charactersNoSpaces: number;
  lines: number;
  readingTimeSec: number;
}

export interface PdfWordCountReport {
  pageCount: number;
  totalWords: number;
  totalCharacters: number;
  totalCharactersNoSpaces: number;
  totalLines: number;
  readingTimeLabel: string;
  pages: PageTextMetrics[];
  fullText: string;
}

function formatReadingTime(totalWords: number): string {
  const seconds = Math.max(1, Math.round((totalWords / 200) * 60));
  if (seconds < 60) return `${seconds} sec`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return rem === 0 ? `${mins} min` : `${mins}m ${rem}s`;
}

export async function extractPdfPagesText(
  pdfBytes: Uint8Array,
  password?: string
): Promise<PageTextMetrics[]> {
  const pdfDoc = await openPdfJsDocument(pdfBytes, password);
  try {
    const pages: PageTextMetrics[] = [];
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const content = await page.getTextContent();
      const chunks: string[] = [];
      for (const item of content.items) {
        if ('str' in item) {
          chunks.push(item.str);
          if (item.hasEOL) chunks.push('\n');
          else chunks.push(' ');
        }
      }
      const text = chunks
        .join('')
        .replace(/[ \t]+\n/g, '\n')
        .replace(/[ \t]{2,}/g, ' ')
        .trim();
      const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
      const characters = text.length;
      const charactersNoSpaces = text.replace(/\s+/g, '').length;
      const lines = text ? text.split(/\r?\n/).length : 0;
      pages.push({
        pageNumber: pageNum,
        text,
        words,
        characters,
        charactersNoSpaces,
        lines,
        readingTimeSec: Math.round((words / 200) * 60)
      });
    }
    return pages;
  } finally {
    await pdfDoc.cleanup();
  }
}

export async function inspectPdfWords(pdfBytes: Uint8Array): Promise<PdfWordCountReport> {
  const pages = await extractPdfPagesText(pdfBytes);
  const totalWords = pages.reduce((s, p) => s + p.words, 0);
  const totalCharacters = pages.reduce((s, p) => s + p.characters, 0);
  const totalCharactersNoSpaces = pages.reduce((s, p) => s + p.charactersNoSpaces, 0);
  const totalLines = pages.reduce((s, p) => s + p.lines, 0);
  const fullText = pages.map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`).join('\n\n');
  return {
    pageCount: pages.length,
    totalWords,
    totalCharacters,
    totalCharactersNoSpaces,
    totalLines,
    readingTimeLabel: formatReadingTime(totalWords),
    pages,
    fullText
  };
}

export interface PdfTextDiffPart {
  value: string;
  added: boolean;
  removed: boolean;
}

export interface PdfTextCompareResult {
  leftPages: number;
  rightPages: number;
  parts: PdfTextDiffPart[];
  addedLines: number;
  removedLines: number;
  unchangedLines: number;
  patch: string;
}

export async function comparePdfText(
  leftBytes: Uint8Array,
  rightBytes: Uint8Array
): Promise<PdfTextCompareResult> {
  const [left, right] = await Promise.all([
    extractPdfPagesText(leftBytes),
    extractPdfPagesText(rightBytes)
  ]);
  const leftText = left.map((p) => p.text).join('\n');
  const rightText = right.map((p) => p.text).join('\n');
  const raw = diffLines(leftText, rightText);

  let addedLines = 0;
  let removedLines = 0;
  let unchangedLines = 0;
  const parts: PdfTextDiffPart[] = raw.map((part) => {
    const count =
      part.count ??
      part.value.replace(/\n$/, '').split('\n').filter((l) => l.length > 0).length;
    if (part.added) addedLines += count;
    else if (part.removed) removedLines += count;
    else unchangedLines += count;
    return {
      value: part.value,
      added: Boolean(part.added),
      removed: Boolean(part.removed)
    };
  });

  return {
    leftPages: left.length,
    rightPages: right.length,
    parts,
    addedLines,
    removedLines,
    unchangedLines,
    patch: createTwoFilesPatch('left.pdf.txt', 'right.pdf.txt', leftText, rightText, '', '')
  };
}

export interface PixelDiffResult {
  diffData: Uint8ClampedArray;
  changedPixels: number;
  totalPixels: number;
  diffPercent: number;
}

export function computePixelDiffImageData(
  dataA: Uint8ClampedArray,
  dataB: Uint8ClampedArray,
  width: number,
  height: number,
  threshold = 18
): PixelDiffResult {
  const totalPixels = Math.max(1, width * height);
  const diffData = new Uint8ClampedArray(totalPixels * 4);
  let changedPixels = 0;

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const dr = Math.abs((dataA[idx] ?? 255) - (dataB[idx] ?? 255));
    const dg = Math.abs((dataA[idx + 1] ?? 255) - (dataB[idx + 1] ?? 255));
    const db = Math.abs((dataA[idx + 2] ?? 255) - (dataB[idx + 2] ?? 255));
    const delta = (dr + dg + db) / 3;
    if (delta > threshold) {
      changedPixels++;
      diffData[idx] = 255;
      diffData[idx + 1] = 68;
      diffData[idx + 2] = 94;
      diffData[idx + 3] = 255;
    } else {
      const luma = Math.round(
        0.299 * (dataA[idx] ?? 255) + 0.587 * (dataA[idx + 1] ?? 255) + 0.114 * (dataA[idx + 2] ?? 255)
      );
      const faded = Math.round(255 - (255 - luma) * 0.25);
      diffData[idx] = faded;
      diffData[idx + 1] = faded;
      diffData[idx + 2] = faded;
      diffData[idx + 3] = 255;
    }
  }

  return {
    diffData,
    changedPixels,
    totalPixels,
    diffPercent: Math.round((changedPixels / totalPixels) * 10000) / 100
  };
}


export interface PdfVersionInfo {
  headerVersion: string;
  catalogVersion: string | null;
  effectiveVersion: string;
  isEncrypted: boolean;
  isLinearized: boolean;
  hasXrefStream: boolean;
  hasEofMarker: boolean;
  fileSizeBytes: number;
}

export async function inspectPdfVersion(pdfBytes: Uint8Array): Promise<PdfVersionInfo> {
  const headText = new TextDecoder('latin1').decode(pdfBytes.subarray(0, 2048));
  const tailText = new TextDecoder('latin1').decode(
    pdfBytes.subarray(Math.max(0, pdfBytes.byteLength - 2048))
  );
  const headerMatch = headText.match(/%PDF-(\d+\.\d+)/);
  const headerVersion = headerMatch ? headerMatch[1] : 'Unknown';
  const isLinearized = /\/Linearized\b/.test(headText);
  const hasXrefStream = /\/Type\s*\/XRef\b/.test(tailText);
  const hasEofMarker = /%%EOF/.test(tailText);

  let catalogVersion: string | null = null;
  let isEncrypted = false;
  try {
    const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
    isEncrypted = doc.isEncrypted;
    const verObj = doc.catalog.get(PDFName.of('Version'));
    if (verObj instanceof PDFName) {
      catalogVersion = verObj.decodeText().replace(/^\//, '');
    }
  } catch {
  }

  return {
    headerVersion,
    catalogVersion,
    effectiveVersion: catalogVersion || headerVersion,
    isEncrypted,
    isLinearized,
    hasXrefStream,
    hasEofMarker,
    fileSizeBytes: pdfBytes.byteLength
  };
}

export interface PdfPageDimensionItem {
  pageNumber: number;
  widthPt: number;
  heightPt: number;
  widthMm: number;
  heightMm: number;
  widthIn: number;
  heightIn: number;
  rotation: number;
  orientation: 'Portrait' | 'Landscape' | 'Square';
  paperFormat: string;
  mediaBoxWidth: number;
  mediaBoxHeight: number;
  cropBoxWidth: number;
  cropBoxHeight: number;
}

function matchPaperFormat(widthPt: number, heightPt: number): string {
  const minDim = Math.min(widthPt, heightPt);
  const maxDim = Math.max(widthPt, heightPt);
  const presets: Array<{ name: string; w: number; h: number }> = [
    { name: 'A4', w: 595.28, h: 841.89 },
    { name: 'US Letter', w: 612, h: 792 },
    { name: 'US Legal', w: 612, h: 1008 },
    { name: 'A3', w: 841.89, h: 1190.55 },
    { name: 'A5', w: 419.53, h: 595.28 },
    { name: 'Tabloid', w: 792, h: 1224 },
    { name: '16:9 Slide', w: 474, h: 842 }
  ];
  for (const p of presets) {
    if (Math.abs(minDim - p.w) <= 6 && Math.abs(maxDim - p.h) <= 6) {
      return p.name;
    }
  }
  return 'Custom';
}

export async function inspectPdfDimensions(pdfBytes: Uint8Array): Promise<PdfPageDimensionItem[]> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  return doc.getPages().map((page, idx) => {
    const { width, height } = page.getSize();
    const mediaBox = page.getMediaBox();
    const cropBox = page.getCropBox();
    const rotation = page.getRotation().angle;
    const effectiveW = rotation === 90 || rotation === 270 ? height : width;
    const effectiveH = rotation === 90 || rotation === 270 ? width : height;
    const orientation: PdfPageDimensionItem['orientation'] =
      Math.abs(effectiveW - effectiveH) < 1
        ? 'Square'
        : effectiveW > effectiveH
          ? 'Landscape'
          : 'Portrait';
    return {
      pageNumber: idx + 1,
      widthPt: Math.round(effectiveW * 100) / 100,
      heightPt: Math.round(effectiveH * 100) / 100,
      widthMm: Math.round((effectiveW / 72) * 25.4 * 10) / 10,
      heightMm: Math.round((effectiveH / 72) * 25.4 * 10) / 10,
      widthIn: Math.round((effectiveW / 72) * 100) / 100,
      heightIn: Math.round((effectiveH / 72) * 100) / 100,
      rotation,
      orientation,
      paperFormat: matchPaperFormat(effectiveW, effectiveH),
      mediaBoxWidth: Math.round(mediaBox.width),
      mediaBoxHeight: Math.round(mediaBox.height),
      cropBoxWidth: Math.round(cropBox.width),
      cropBoxHeight: Math.round(cropBox.height)
    };
  });
}

export interface PdfFontItem {
  name: string;
  baseName: string;
  subtype: string;
  encoding: string;
  isSubset: boolean;
  isEmbedded: boolean;
  pages: number[];
  sizeBytes: number;
}

export function storedStreamLength(stream: PDFStream): number {
  return stream instanceof PDFRawStream ? stream.contents.length : stream.getContents().length;
}

function fontDescriptorStreamSize(doc: PDFDocument, desc: PDFDict | undefined): number | null {
  if (!desc) return null;
  for (const key of ['FontFile', 'FontFile2', 'FontFile3']) {
    const raw = desc.get(PDFName.of(key));
    if (!raw) continue;
    const obj = doc.context.lookup(raw);
    return obj instanceof PDFStream ? storedStreamLength(obj) : 0;
  }
  return null;
}

function collectFontsFromResources(
  doc: PDFDocument,
  resources: PDFDict | undefined,
  pageNum: number,
  fontMap: Map<string, PdfFontItem>,
  visited: Set<PDFRef>
): void {
  if (!resources) return;

  const fontsDict = resources.lookupMaybe(PDFName.of('Font'), PDFDict);
  if (fontsDict) {
    for (const key of fontsDict.keys()) {
      const fontObj = fontsDict.lookupMaybe(key, PDFDict);
      if (!fontObj) continue;
      const baseFontObj = fontObj.get(PDFName.of('BaseFont'));
      const rawName =
        baseFontObj instanceof PDFName
          ? baseFontObj.decodeText().replace(/^\//, '')
          : key.decodeText().replace(/^\//, '');
      const subsetMatch = rawName.match(/^[A-Z]{6}\+(.+)$/);
      const isSubset = Boolean(subsetMatch);
      const baseName = subsetMatch ? subsetMatch[1] : rawName;
      const subtypeObj = fontObj.get(PDFName.of('Subtype'));
      const subtype = subtypeObj instanceof PDFName ? subtypeObj.decodeText().replace(/^\//, '') : 'Unknown';

      const encObj = fontObj.get(PDFName.of('Encoding'));
      const encoding =
        encObj instanceof PDFName
          ? encObj.decodeText().replace(/^\//, '')
          : encObj
            ? 'Custom'
            : 'Default';

      let isEmbedded = false;
      let sizeBytes = 0;
      const desc = fontObj.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
      const descSize = fontDescriptorStreamSize(doc, desc);
      if (descSize !== null) {
        isEmbedded = true;
        sizeBytes = descSize;
      }
      const descendants = fontObj.lookupMaybe(PDFName.of('DescendantFonts'), PDFArray);
      if (!isEmbedded && descendants && descendants.size() > 0) {
        const cidFont = doc.context.lookup(descendants.get(0));
        if (cidFont instanceof PDFDict) {
          const cidDesc = cidFont.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
          const cidSize = fontDescriptorStreamSize(doc, cidDesc);
          if (cidSize !== null) {
            isEmbedded = true;
            sizeBytes = cidSize;
          }
        }
      }

      const mapKey = `${rawName}::${subtype}`;
      const existing = fontMap.get(mapKey);
      if (existing) {
        if (!existing.pages.includes(pageNum)) existing.pages.push(pageNum);
      } else {
        fontMap.set(mapKey, {
          name: rawName,
          baseName,
          subtype,
          encoding,
          isSubset,
          isEmbedded,
          pages: [pageNum],
          sizeBytes
        });
      }
    }
  }

  const xobjDict = resources.lookupMaybe(PDFName.of('XObject'), PDFDict);
  if (xobjDict) {
    for (const key of xobjDict.keys()) {
      const rawVal = xobjDict.get(key);
      if (rawVal instanceof PDFRef) {
        if (visited.has(rawVal)) continue;
        visited.add(rawVal);
      }
      const xobj = doc.context.lookup(rawVal);
      if (xobj instanceof PDFStream) {
        const subRes = xobj.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
        if (subRes) {
          collectFontsFromResources(doc, subRes, pageNum, fontMap, visited);
        }
      }
    }
  }
}

export async function inspectPdfFonts(pdfBytes: Uint8Array): Promise<PdfFontItem[]> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const fontMap = new Map<string, PdfFontItem>();
  const visited = new Set<PDFRef>();
  doc.getPages().forEach((page, idx) => {
    const res = page.node.Resources();
    collectFontsFromResources(doc, res, idx + 1, fontMap, visited);
  });
  return Array.from(fontMap.values()).sort((a, b) => a.baseName.localeCompare(b.baseName));
}

export interface PdfColorSpaceEntry {
  colorSpace: string;
  sources: string[];
  pages: number[];
}

function recordColorSpace(
  map: Map<string, PdfColorSpaceEntry>,
  name: string,
  source: string,
  pageNum: number
): void {
  const clean = name.replace(/^\//, '') || 'Unknown';
  const entry = map.get(clean);
  if (entry) {
    if (!entry.sources.includes(source)) entry.sources.push(source);
    if (!entry.pages.includes(pageNum)) entry.pages.push(pageNum);
  } else {
    map.set(clean, { colorSpace: clean, sources: [source], pages: [pageNum] });
  }
}

function extractColorSpaceName(doc: PDFDocument, val: unknown): string {
  const resolved = doc.context.lookup(val as PDFRef);
  if (resolved instanceof PDFName) return resolved.decodeText();
  if (resolved instanceof PDFArray && resolved.size() > 0) {
    const first = doc.context.lookup(resolved.get(0));
    if (first instanceof PDFName) return first.decodeText();
  }
  return 'Custom';
}

function decodeContentText(doc: PDFDocument, contents: unknown): string {
  if (!contents) return '';
  const resolved = doc.context.lookup(contents as PDFRef);
  const decodeOne = (s: PDFStream): string => {
    try {
      if (s instanceof PDFRawStream) {
        return new TextDecoder('latin1').decode(decodePDFRawStream(s).decode());
      }
      return new TextDecoder('latin1').decode(s.getContents());
    } catch {
      return '';
    }
  };
  if (resolved instanceof PDFStream) return decodeOne(resolved);
  if (resolved instanceof PDFArray) {
    let out = '';
    for (let i = 0; i < resolved.size(); i++) {
      const item = doc.context.lookup(resolved.get(i));
      if (item instanceof PDFStream) out += '\n' + decodeOne(item);
    }
    return out;
  }
  return '';
}

export async function inspectPdfColorSpaces(pdfBytes: Uint8Array): Promise<PdfColorSpaceEntry[]> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const map = new Map<string, PdfColorSpaceEntry>();

  doc.getPages().forEach((page, idx) => {
    const pageNum = idx + 1;
    const res = page.node.Resources();
    if (res) {
      const csDict = res.lookupMaybe(PDFName.of('ColorSpace'), PDFDict);
      if (csDict) {
        for (const k of csDict.keys()) {
          const csName = extractColorSpaceName(doc, csDict.get(k));
          recordColorSpace(map, csName, 'Page Resource', pageNum);
        }
      }
      const xobjDict = res.lookupMaybe(PDFName.of('XObject'), PDFDict);
      if (xobjDict) {
        for (const k of xobjDict.keys()) {
          const xobj = doc.context.lookup(xobjDict.get(k));
          if (xobj instanceof PDFStream) {
            const sub = xobj.dict.get(PDFName.of('Subtype'));
            if (sub instanceof PDFName && sub.decodeText() === '/Image') {
              const cs = xobj.dict.get(PDFName.of('ColorSpace'));
              if (cs) {
                recordColorSpace(map, extractColorSpaceName(doc, cs), 'Image XObject', pageNum);
              }
            }
          }
        }
      }
    }

    const ops = decodeContentText(doc, page.node.get(PDFName.of('Contents')));
    if (/\b(?:rg|RG)\b/.test(ops)) recordColorSpace(map, 'DeviceRGB', 'Vector Operator', pageNum);
    if (/\b(?:k|K)\b/.test(ops)) recordColorSpace(map, 'DeviceCMYK', 'Vector Operator', pageNum);
    if (/\b(?:g|G)\b/.test(ops)) recordColorSpace(map, 'DeviceGray', 'Vector Operator', pageNum);
  });

  return Array.from(map.values()).sort((a, b) => a.colorSpace.localeCompare(b.colorSpace));
}

export interface PdfSizeCategory {
  category: string;
  bytes: number;
  objectCount: number;
  percent: number;
}

export interface PdfSizeAnalysis {
  totalFileBytes: number;
  totalObjectBytes: number;
  overheadBytes: number;
  objectCount: number;
  categories: PdfSizeCategory[];
}

export async function analyzePdfSize(pdfBytes: Uint8Array): Promise<PdfSizeAnalysis> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const buckets = new Map<string, { bytes: number; count: number }>();
  const addBucket = (cat: string, bytes: number) => {
    const cur = buckets.get(cat) ?? { bytes: 0, count: 0 };
    cur.bytes += bytes;
    cur.count += 1;
    buckets.set(cat, cur);
  };

  const indirect = doc.context.enumerateIndirectObjects();
  let totalObjectBytes = 0;

  for (const [, obj] of indirect) {
    const size = obj.sizeInBytes();
    totalObjectBytes += size;
    if (obj instanceof PDFStream) {
      const type = obj.dict.get(PDFName.of('Type'));
      const subtype = obj.dict.get(PDFName.of('Subtype'));
      const typeStr = type instanceof PDFName ? type.decodeText() : '';
      const subStr = subtype instanceof PDFName ? subtype.decodeText() : '';
      if (subStr === '/Image') addBucket('Images', size);
      else if (typeStr === '/Metadata') addBucket('Metadata & XMP', size);
      else if (typeStr === '/EmbeddedFile') addBucket('Embedded Files', size);
      else if (
        obj.dict.has(PDFName.of('Length1')) ||
        subStr === '/Type1C' ||
        subStr === '/CIDFontType0C' ||
        subStr === '/OpenType'
      ) {
        addBucket('Fonts', size);
      } else {
        addBucket('Page Content & Streams', size);
      }
    } else if (obj instanceof PDFDict) {
      const type = obj.get(PDFName.of('Type'));
      const typeStr = type instanceof PDFName ? type.decodeText() : '';
      if (typeStr === '/Font' || typeStr === '/FontDescriptor') addBucket('Fonts', size);
      else if (typeStr === '/Catalog' || typeStr === '/Pages' || typeStr === '/Page') {
        addBucket('Structure & Pages', size);
      } else {
        addBucket('Other Objects', size);
      }
    } else {
      addBucket('Other Objects', size);
    }
  }

  const totalFileBytes = pdfBytes.byteLength;
  const overheadBytes = Math.max(0, totalFileBytes - totalObjectBytes);
  if (overheadBytes > 0) {
    buckets.set('Header, XRef & Trailer', { bytes: overheadBytes, count: 1 });
  }

  const denom = Math.max(1, totalFileBytes);
  const categories: PdfSizeCategory[] = Array.from(buckets.entries())
    .map(([category, info]) => ({
      category,
      bytes: info.bytes,
      objectCount: info.count,
      percent: Math.round((info.bytes / denom) * 1000) / 10
    }))
    .sort((a, b) => b.bytes - a.bytes);

  return {
    totalFileBytes,
    totalObjectBytes,
    overheadBytes,
    objectCount: indirect.length,
    categories
  };
}

export interface PdfImageInfo {
  id: string;
  name: string;
  width: number;
  height: number;
  colorSpace: string;
  encoding: string;
  sizeBytes: number;
}

export interface PdfAnnotationSummary {
  type: string;
  count: number;
}

export interface PdfInspectionExtras {
  images: PdfImageInfo[];
  annotations: PdfAnnotationSummary[];
  annotationCount: number;
  javaScriptCount: number;
  hasJavaScript: boolean;
  embeddedFonts: Array<{ name: string; sizeBytes: number }>;
}

function objectNumberValue(doc: PDFDocument, raw: unknown): number {
  const resolved = doc.context.lookup(raw as PDFRef);
  return resolved instanceof PDFNumber ? resolved.asNumber() : 0;
}

function imageEncodingLabel(doc: PDFDocument, dict: PDFDict): string {
  const raw = doc.context.lookup(dict.get(PDFName.of('Filter')) as PDFRef);
  const names: string[] = [];
  if (raw instanceof PDFName) names.push(raw.decodeText());
  else if (raw instanceof PDFArray) {
    for (let i = 0; i < raw.size(); i++) {
      const item = doc.context.lookup(raw.get(i));
      if (item instanceof PDFName) names.push(item.decodeText());
    }
  }
  const labels: Record<string, string> = {
    '/DCTDecode': 'JPEG',
    '/JPXDecode': 'JPEG 2000',
    '/FlateDecode': 'Flate',
    '/LZWDecode': 'LZW',
    '/CCITTFaxDecode': 'CCITT Fax',
    '/RunLengthDecode': 'RunLength',
    '/ASCII85Decode': 'ASCII85',
    '/ASCIIHexDecode': 'ASCIIHex'
  };
  const mapped = names.map((n) => labels[n] ?? n.replace(/^\//, ''));
  return mapped.length ? mapped.join(' + ') : 'Raw';
}

function collectImagesFromResources(
  doc: PDFDocument,
  resources: PDFDict | undefined,
  visitedRefs: Set<PDFRef>,
  visitedStreams: Set<PDFStream>,
  out: PdfImageInfo[]
): void {
  if (!resources) return;
  const xobjDict = resources.lookupMaybe(PDFName.of('XObject'), PDFDict);
  if (!xobjDict) return;
  for (const key of xobjDict.keys()) {
    const raw = xobjDict.get(key);
    if (raw instanceof PDFRef) {
      if (visitedRefs.has(raw)) continue;
      visitedRefs.add(raw);
    }
    const resolved = doc.context.lookup(raw);
    if (!(resolved instanceof PDFStream)) continue;
    if (visitedStreams.has(resolved)) continue;
    visitedStreams.add(resolved);
    const sub = resolved.dict.get(PDFName.of('Subtype'));
    const subName = sub instanceof PDFName ? sub.decodeText() : '';
    if (subName === '/Image') {
      const csRaw = resolved.dict.get(PDFName.of('ColorSpace'));
      const colorSpace = csRaw ? extractColorSpaceName(doc, csRaw) : 'DeviceGray';
      const keyName = key.decodeText().replace(/^\//, '');
      out.push({
        id: raw instanceof PDFRef ? raw.toString() : keyName,
        name: keyName,
        width: objectNumberValue(doc, resolved.dict.get(PDFName.of('Width'))),
        height: objectNumberValue(doc, resolved.dict.get(PDFName.of('Height'))),
        colorSpace,
        encoding: imageEncodingLabel(doc, resolved.dict),
        sizeBytes: storedStreamLength(resolved)
      });
    }
    const subRes = resolved.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
    if (subRes) collectImagesFromResources(doc, subRes, visitedRefs, visitedStreams, out);
  }
}

function collectPdfImages(doc: PDFDocument): PdfImageInfo[] {
  const images: PdfImageInfo[] = [];
  const visitedRefs = new Set<PDFRef>();
  const visitedStreams = new Set<PDFStream>();
  for (const page of doc.getPages()) {
    collectImagesFromResources(doc, page.node.Resources(), visitedRefs, visitedStreams, images);
  }
  return images;
}

function collectPdfAnnotations(doc: PDFDocument): { annotations: PdfAnnotationSummary[]; annotationCount: number } {
  const counts = new Map<string, number>();
  let annotationCount = 0;
  for (const page of doc.getPages()) {
    const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    if (!annots) continue;
    for (let i = 0; i < annots.size(); i++) {
      const annot = doc.context.lookup(annots.get(i));
      if (!(annot instanceof PDFDict)) continue;
      const sub = annot.get(PDFName.of('Subtype'));
      const type = sub instanceof PDFName ? sub.decodeText().replace(/^\//, '') : 'Unknown';
      counts.set(type, (counts.get(type) ?? 0) + 1);
      annotationCount++;
    }
  }
  const annotations = Array.from(counts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => b.count - a.count || a.type.localeCompare(b.type));
  return { annotations, annotationCount };
}

function countPdfJavaScript(doc: PDFDocument): number {
  let count = 0;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    const dict = obj instanceof PDFDict ? obj : obj instanceof PDFStream ? obj.dict : null;
    if (!dict) continue;
    if (dict.has(PDFName.of('JS')) || dict.has(PDFName.of('JavaScript'))) count++;
    else {
      const actionType = dict.get(PDFName.of('S'));
      if (actionType instanceof PDFName && actionType.decodeText() === '/JavaScript') count++;
    }
  }
  return count;
}

function collectEmbeddedFonts(doc: PDFDocument): Array<{ name: string; sizeBytes: number }> {
  const fontMap = new Map<string, PdfFontItem>();
  const visited = new Set<PDFRef>();
  doc.getPages().forEach((page, idx) => {
    collectFontsFromResources(doc, page.node.Resources(), idx + 1, fontMap, visited);
  });
  return Array.from(fontMap.values())
    .filter((f) => f.isEmbedded)
    .map((f) => ({ name: f.baseName, sizeBytes: f.sizeBytes }))
    .sort((a, b) => b.sizeBytes - a.sizeBytes || a.name.localeCompare(b.name));
}

export async function inspectPdfExtras(pdfBytes: Uint8Array): Promise<PdfInspectionExtras> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const images = collectPdfImages(doc);
  const { annotations, annotationCount } = collectPdfAnnotations(doc);
  const javaScriptCount = countPdfJavaScript(doc);
  return {
    images,
    annotations,
    annotationCount,
    javaScriptCount,
    hasJavaScript: javaScriptCount > 0,
    embeddedFonts: collectEmbeddedFonts(doc)
  };
}

export interface PdfSizeLiveCategory {
  name: string;
  label: string;
  count: number;
  bytes: number;
  widthPct: number;
  roundedPct: number;
  color: string;
}

export interface PdfSizeLiveResult {
  totalBytes: number;
  pageCount: number;
  categories: PdfSizeLiveCategory[];
}

export async function analyzePdfSizeLive(pdfBytes: Uint8Array): Promise<PdfSizeLiveResult> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const totalBytes = pdfBytes.byteLength;
  const pageCount = doc.getPageCount();

  let pageContentBytes = 0;
  let contentStreamCount = 0;
  for (const page of doc.getPages()) {
    const rawContents = page.node.get(PDFName.of('Contents'));
    if (!rawContents) continue;
    const resolved = doc.context.lookup(rawContents);
    const streams: PDFStream[] = [];
    if (resolved instanceof PDFStream) streams.push(resolved);
    else if (resolved instanceof PDFArray) {
      for (let i = 0; i < resolved.size(); i++) {
        const item = doc.context.lookup(resolved.get(i));
        if (item instanceof PDFStream) streams.push(item);
      }
    }
    for (const s of streams) {
      pageContentBytes += storedStreamLength(s);
      contentStreamCount++;
    }
  }

  const images = collectPdfImages(doc);
  const imagesBytes = images.reduce((sum, img) => sum + img.sizeBytes, 0);

  const embeddedFonts = collectEmbeddedFonts(doc);
  const fontsBytes = embeddedFonts.reduce((sum, f) => sum + f.sizeBytes, 0);

  let xmpBytes = 0;
  if (doc.catalog.has(PDFName.of('Metadata'))) {
    const metaObj = doc.context.lookup(doc.catalog.get(PDFName.of('Metadata')));
    if (metaObj instanceof PDFStream) xmpBytes = storedStreamLength(metaObj);
  }

  const accounted = pageContentBytes + imagesBytes + fontsBytes + xmpBytes;
  const structureBytes = Math.max(0, totalBytes - accounted);

  const raw: Array<{ name: string; count: number; bytes: number; color: string }> = [];
  if (pageContentBytes > 0) raw.push({ name: 'Page content', count: contentStreamCount, bytes: pageContentBytes, color: 'rgb(77, 111, 255)' });
  if (imagesBytes > 0) raw.push({ name: 'Images', count: images.length, bytes: imagesBytes, color: 'rgb(255, 176, 32)' });
  if (fontsBytes > 0) raw.push({ name: 'Fonts', count: embeddedFonts.length, bytes: fontsBytes, color: 'rgb(43, 182, 115)' });
  if (xmpBytes > 0) raw.push({ name: 'Metadata', count: 1, bytes: xmpBytes, color: 'rgb(155, 107, 255)' });
  if (structureBytes > 0 || raw.length === 0) raw.push({ name: 'Structure & overhead', count: 0, bytes: structureBytes, color: 'rgb(255, 107, 94)' });

  const denom = Math.max(1, totalBytes);
  const categories: PdfSizeLiveCategory[] = raw
    .map((cat) => {
      const exact = (cat.bytes / denom) * 100;
      return {
        ...cat,
        label: cat.count > 0 ? `${cat.name} (${cat.count})` : cat.name,
        widthPct: Number(exact.toFixed(4)),
        roundedPct: Math.round(exact)
      };
    })
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name));

  return { totalBytes, pageCount, categories };
}

export interface PdfStructureNode {
  label: string;
  detail: string;
  children?: PdfStructureNode[];
}

export interface PdfStructureReport {
  pageCount: number;
  objectCount: number;
  hasOutlines: boolean;
  outlineCount: number;
  hasAcroForm: boolean;
  acroFormFieldCount: number;
  isTagged: boolean;
  hasXmpMetadata: boolean;
  hasEmbeddedFiles: boolean;
  tree: PdfStructureNode;
}

export async function inspectPdfStructure(pdfBytes: Uint8Array): Promise<PdfStructureReport> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const catalog = doc.catalog;
  const indirect = doc.context.enumerateIndirectObjects();

  const outlinesDict = catalog.lookupMaybe(PDFName.of('Outlines'), PDFDict);
  const outlineTitles: string[] = [];
  if (outlinesDict) {
    let curr = outlinesDict.lookupMaybe(PDFName.of('First'), PDFDict);
    let guard = 0;
    while (curr && guard < 100) {
      guard++;
      const t = curr.get(PDFName.of('Title'));
      if (t) outlineTitles.push(decodePdfText(t));
      curr = curr.lookupMaybe(PDFName.of('Next'), PDFDict);
    }
  }

  const acroDict = catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
  const acroFields = acroDict?.lookupMaybe(PDFName.of('Fields'), PDFArray);
  const acroFormFieldCount = acroFields ? acroFields.size() : 0;

  const isTagged = catalog.has(PDFName.of('StructTreeRoot'));
  const hasXmpMetadata = catalog.has(PDFName.of('Metadata'));
  const namesDict = catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const hasEmbeddedFiles = Boolean(namesDict?.has(PDFName.of('EmbeddedFiles')));

  const pagesChildren: PdfStructureNode[] = doc.getPages().map((p, idx) => {
    const { width, height } = p.getSize();
    const annots = p.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
    return {
      label: `Page ${idx + 1}`,
      detail: `${Math.round(width)}×${Math.round(height)} pt · ${annots ? annots.size() : 0} annotations`
    };
  });

  const tree: PdfStructureNode = {
    label: 'PDF Catalog (/Root)',
    detail: `${doc.getPageCount()} pages · ${indirect.length} indirect objects`,
    children: [
      {
        label: '/Pages Tree',
        detail: `${doc.getPageCount()} leaf page(s)`,
        children: pagesChildren
      },
      {
        label: '/Outlines (Bookmarks)',
        detail: outlinesDict ? `${outlineTitles.length} top-level item(s)` : 'None',
        children: outlineTitles.map((t) => ({ label: t, detail: 'Bookmark' }))
      },
      {
        label: '/AcroForm',
        detail: acroDict ? `${acroFormFieldCount} field(s)` : 'None'
      },
      {
        label: '/StructTreeRoot (Tagged PDF)',
        detail: isTagged ? 'Present' : 'Not tagged'
      },
      {
        label: '/Metadata (XMP)',
        detail: hasXmpMetadata ? 'XML stream present' : 'None'
      },
      {
        label: '/Names /EmbeddedFiles',
        detail: hasEmbeddedFiles ? 'Present' : 'None'
      }
    ]
  };

  return {
    pageCount: doc.getPageCount(),
    objectCount: indirect.length,
    hasOutlines: Boolean(outlinesDict),
    outlineCount: outlineTitles.length,
    hasAcroForm: Boolean(acroDict),
    acroFormFieldCount,
    isTagged,
    hasXmpMetadata,
    hasEmbeddedFiles,
    tree
  };
}


export interface PdfMetadataSnapshot {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  creationDate: string;
  modificationDate: string;
  hasXmpMetadata: boolean;
  xmpBytes: number;
  infoEntryCount: number;
}

export async function inspectPdfMetadata(pdfBytes: Uint8Array): Promise<PdfMetadataSnapshot> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const xmpObj = doc.catalog.lookup(PDFName.of('Metadata'));
  const hasXmpMetadata = doc.catalog.has(PDFName.of('Metadata'));
  const xmpBytes = xmpObj instanceof PDFStream ? xmpObj.sizeInBytes() : 0;

  let infoEntryCount = 0;
  const infoRef = doc.context.trailerInfo.Info;
  const infoObj = infoRef ? doc.context.lookup(infoRef) : undefined;
  if (infoObj instanceof PDFDict) {
    infoEntryCount = infoObj.keys().length;
  }

  return {
    title: doc.getTitle() ?? '',
    author: doc.getAuthor() ?? '',
    subject: doc.getSubject() ?? '',
    keywords: doc.getKeywords() ?? '',
    creator: doc.getCreator() ?? '',
    producer: doc.getProducer() ?? '',
    creationDate: doc.getCreationDate()?.toISOString() ?? '',
    modificationDate: doc.getModificationDate()?.toISOString() ?? '',
    hasXmpMetadata,
    xmpBytes,
    infoEntryCount
  };
}

export async function removePdfMetadata(pdfBytes: Uint8Array): Promise<{
  bytes: Uint8Array;
  before: PdfMetadataSnapshot;
  after: PdfMetadataSnapshot;
  removedFields: string[];
}> {
  const before = await inspectPdfMetadata(pdfBytes);
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const removedFields: string[] = [];

  if (doc.catalog.has(PDFName.of('Metadata'))) {
    const metaRef = doc.catalog.get(PDFName.of('Metadata'));
    doc.catalog.delete(PDFName.of('Metadata'));
    if (metaRef instanceof PDFRef) doc.context.delete(metaRef);
    removedFields.push('XMP /Metadata');
  }

  const infoRef = doc.context.trailerInfo.Info;
  const infoObj = infoRef ? doc.context.lookup(infoRef) : undefined;
  if (infoObj instanceof PDFDict) {
    for (const k of [...infoObj.keys()]) {
      removedFields.push(k.decodeText().replace(/^\//, ''));
      infoObj.delete(k);
    }
  }
  if (infoRef instanceof PDFRef) {
    doc.context.delete(infoRef);
  }
  doc.context.trailerInfo.Info = undefined;

  const bytes = await doc.save({ useObjectStreams: false });
  const after = await inspectPdfMetadata(bytes);
  return { bytes, before, after, removedFields };
}

export interface PdfAttachmentItem {
  name: string;
  description: string;
  mimeType: string;
  sizeBytes: number;
  bytes: Uint8Array;
}

function collectNameTreeAttachments(
  doc: PDFDocument,
  node: PDFDict,
  out: PdfAttachmentItem[]
): void {
  const namesArr = node.lookupMaybe(PDFName.of('Names'), PDFArray);
  if (namesArr) {
    for (let i = 0; i + 1 < namesArr.size(); i += 2) {
      const nameObj = doc.context.lookup(namesArr.get(i));
      const fileSpec = doc.context.lookup(namesArr.get(i + 1));
      if (!(fileSpec instanceof PDFDict)) continue;
      const efDict = fileSpec.lookupMaybe(PDFName.of('EF'), PDFDict);
      const streamObj = efDict?.lookup(PDFName.of('F')) ?? efDict?.lookup(PDFName.of('UF'));
      let bytes: Uint8Array = new Uint8Array(0);
      let mimeType = 'application/octet-stream';
      if (streamObj instanceof PDFRawStream) {
        bytes = decodePDFRawStream(streamObj).decode();
        const sub = streamObj.dict.get(PDFName.of('Subtype'));
        if (sub instanceof PDFName) {
          mimeType = sub.decodeText().replace(/^\//, '').replace(/#2F/gi, '/');
        }
      } else if (streamObj instanceof PDFStream) {
        bytes = streamObj.getContents();
      }
      const ufName = fileSpec.get(PDFName.of('UF')) ?? fileSpec.get(PDFName.of('F'));
      const fileName = decodePdfText(ufName) || decodePdfText(nameObj) || `attachment-${out.length + 1}`;
      const desc = decodePdfText(fileSpec.get(PDFName.of('Desc')));
      out.push({
        name: fileName,
        description: desc,
        mimeType,
        sizeBytes: bytes.byteLength,
        bytes
      });
    }
  }

  const kidsArr = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
  if (kidsArr) {
    for (let i = 0; i < kidsArr.size(); i++) {
      const kid = doc.context.lookup(kidsArr.get(i));
      if (kid instanceof PDFDict) {
        collectNameTreeAttachments(doc, kid, out);
      }
    }
  }
}

export async function inspectPdfAttachments(pdfBytes: Uint8Array): Promise<PdfAttachmentItem[]> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true, updateMetadata: false });
  const names = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const ef = names?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
  if (!ef) return [];
  const items: PdfAttachmentItem[] = [];
  collectNameTreeAttachments(doc, ef, items);
  return items;
}

export async function addPdfAttachment(
  pdfBytes: Uint8Array,
  filename: string,
  fileBytes: Uint8Array,
  options: { mimeType?: string; description?: string } = {}
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(pdfBytes, { updateMetadata: false });
  await doc.attach(fileBytes, filename, {
    mimeType: options.mimeType || 'application/octet-stream',
    description: options.description || ''
  });
  return doc.save();
}

export interface PdfFullInspection {
  fileName: string;
  version: PdfVersionInfo;
  dimensions: PdfPageDimensionItem[];
  metadata: PdfMetadataSnapshot;
  fonts: PdfFontItem[];
  colorSpaces: PdfColorSpaceEntry[];
  sizeAnalysis: PdfSizeAnalysis;
  structure: PdfStructureReport;
  attachments: PdfAttachmentItem[];
  extras: PdfInspectionExtras;
}

export async function inspectPdfOverview(
  pdfBytes: Uint8Array,
  fileName = 'document.pdf'
): Promise<PdfFullInspection> {
  const [version, dimensions, metadata, fonts, colorSpaces, sizeAnalysis, structure, attachments, extras] =
    await Promise.all([
      inspectPdfVersion(pdfBytes),
      inspectPdfDimensions(pdfBytes),
      inspectPdfMetadata(pdfBytes),
      inspectPdfFonts(pdfBytes),
      inspectPdfColorSpaces(pdfBytes),
      analyzePdfSize(pdfBytes),
      inspectPdfStructure(pdfBytes),
      inspectPdfAttachments(pdfBytes),
      inspectPdfExtras(pdfBytes)
    ]);

  return {
    fileName,
    version,
    dimensions,
    metadata,
    fonts,
    colorSpaces,
    sizeAnalysis,
    structure,
    attachments,
    extras
  };
}

