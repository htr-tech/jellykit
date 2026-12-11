export type SignatureInfo = { kind: string; mime: string; format: string };

export const FILE_KIND_LABEL: Record<string, string> = {
  image: 'Image', svg: 'SVG', pdf: 'PDF', csv: 'CSV', json: 'JSON', zip: 'ZIP archive',
  markdown: 'Markdown', text: 'Text', sql: 'SQL', yaml: 'YAML', xml: 'XML', html: 'HTML',
  font: 'Font', audio: 'Audio', video: 'Video', unknown: 'File',
};

export const FORMATS: Record<string, { label: string; ext: string; lossy: boolean; alpha: boolean }> = {
  'image/png': { label: 'PNG', ext: 'png', lossy: false, alpha: true },
  'image/jpeg': { label: 'JPEG', ext: 'jpg', lossy: true, alpha: false },
  'image/webp': { label: 'WebP', ext: 'webp', lossy: true, alpha: true },
  'image/avif': { label: 'AVIF', ext: 'avif', lossy: true, alpha: true },
};

function starts(bytes: Uint8Array, pat: number[], at = 0): boolean {
  if (bytes.length < at + pat.length) return false;
  for (let i = 0; i < pat.length; i++) if (bytes[at + i] !== pat[i]) return false;
  return true;
}
function ascii(bytes: Uint8Array, start: number, end: number): string {
  let s = '';
  for (let i = start; i < Math.min(end, bytes.length); i++) s += String.fromCharCode(bytes[i]);
  return s;
}

export function sniffSignature(bytes: Uint8Array): SignatureInfo | null {
  if (starts(bytes, [137, 80, 78, 71, 13, 10, 26, 10])) return { kind: 'image', mime: 'image/png', format: 'PNG' };
  if (starts(bytes, [255, 216, 255])) return { kind: 'image', mime: 'image/jpeg', format: 'JPEG' };
  if (ascii(bytes, 0, 6) === 'GIF87a' || ascii(bytes, 0, 6) === 'GIF89a') return { kind: 'image', mime: 'image/gif', format: 'GIF' };
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP') return { kind: 'image', mime: 'image/webp', format: 'WebP' };
  if (ascii(bytes, 4, 8) === 'ftyp') {
    const brand = ascii(bytes, 8, 12);
    if (brand === 'avif' || brand === 'avis') return { kind: 'image', mime: 'image/avif', format: 'AVIF' };
    if (['heic', 'heix', 'mif1', 'msf1', 'hevc'].includes(brand)) return { kind: 'image', mime: 'image/heic', format: 'HEIC' };
  }
  if (starts(bytes, [66, 77])) return { kind: 'image', mime: 'image/bmp', format: 'BMP' };
  if (starts(bytes, [73, 73, 42, 0]) || starts(bytes, [77, 77, 0, 42])) return { kind: 'image', mime: 'image/tiff', format: 'TIFF' };
  if (starts(bytes, [0, 0, 1, 0])) return { kind: 'image', mime: 'image/x-icon', format: 'ICO' };
  if (ascii(bytes, 0, 5) === '%PDF-') {
    const v = ascii(bytes, 5, 8).replace(/[^\d.]/g, '');
    return { kind: 'pdf', mime: 'application/pdf', format: v ? `PDF ${v}` : 'PDF' };
  }
  if (starts(bytes, [0, 1, 0, 0]) || ascii(bytes, 0, 4) === 'true') return { kind: 'font', mime: 'font/ttf', format: 'TrueType' };
  if (ascii(bytes, 0, 4) === 'OTTO') return { kind: 'font', mime: 'font/otf', format: 'OpenType' };
  if (ascii(bytes, 0, 4) === 'wOFF') return { kind: 'font', mime: 'font/woff', format: 'WOFF' };
  if (ascii(bytes, 0, 4) === 'wOF2') return { kind: 'font', mime: 'font/woff2', format: 'WOFF2' };
  if (starts(bytes, [80, 75, 3, 4]) || starts(bytes, [80, 75, 5, 6])) return { kind: 'zip', mime: 'application/zip', format: 'ZIP' };
  if (ascii(bytes, 0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0 && (bytes[1] & 6) !== 0)) return { kind: 'audio', mime: 'audio/mpeg', format: 'MP3' };
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WAVE') return { kind: 'audio', mime: 'audio/wav', format: 'WAV' };
  if (ascii(bytes, 0, 4) === 'fLaC') return { kind: 'audio', mime: 'audio/flac', format: 'FLAC' };
  if (ascii(bytes, 0, 4) === 'OggS') return { kind: 'audio', mime: 'audio/ogg', format: 'Ogg' };
  if (ascii(bytes, 4, 8) === 'ftyp') {
    const t = ascii(bytes, 8, 12);
    return /^(M4A |M4B )/.test(t) ? { kind: 'audio', mime: 'audio/mp4', format: 'M4A' }
      : /^qt  /.test(t) ? { kind: 'video', mime: 'video/quicktime', format: 'QuickTime' }
        : { kind: 'video', mime: 'video/mp4', format: 'MP4' };
  }
  if (starts(bytes, [26, 69, 223, 163])) return { kind: 'video', mime: 'video/webm', format: 'WebM / Matroska' };
  if (ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 11) === 'AVI') return { kind: 'video', mime: 'video/x-msvideo', format: 'AVI' };
  return null;
}

export function classifyText(text: string, ext = ''): string {
  const r = text.trimStart();
  if (ext === 'svg' || /^(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(r)) return 'svg';
  if (['json', 'geojson', 'jsonl'].includes(ext)) return 'json';
  if (ext === 'csv' || ext === 'tsv') return 'csv';
  if (['md', 'markdown', 'mdx'].includes(ext)) return 'markdown';
  if (ext === 'sql') return 'sql';
  if (ext === 'yaml' || ext === 'yml') return 'yaml';
  if (ext === 'html' || ext === 'htm' || /^<!doctype html/i.test(r) || /^<html[\s>]/i.test(r)) return 'html';
  if (['xml', 'rss', 'atom', 'plist', 'xsd', 'xsl', 'kml', 'gpx'].includes(ext) || /^<\?xml\s/.test(r)) return 'xml';
  if (/^[{[]/.test(r) && (/^\[\s*$/.test(r) || /^[{[]\s*["{[\]}\d\-tfn]/.test(r))) return 'json';
  if (/^\s*(select|insert|update|delete|create|alter|with|drop)\s/i.test(r)) return 'sql';
  const lines = r.split(/\r?\n/, 6).filter(Boolean);
  if (lines.length >= 2) for (const delim of [',', '\t', ';', '|']) {
    const counts = lines.map((l) => l.split(delim).length - 1);
    if (counts[0] > 0 && counts.every((c) => c === counts[0])) return 'csv';
  }
  return /^#{1,6}\s|\n#{1,6}\s|\n[-*]\s|\[[^\]]+\]\([^)]+\)/.test(r) ? 'markdown' : 'text';
}

function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return true;
  let bad = 0;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 0 || (b < 9 || (b > 13 && b < 32))) bad++;
  }
  return bad / bytes.length < 0.02;
}

export function detectFileFromBytes(name: string, browserMime: string, head: Uint8Array): SignatureInfo {
  const dot = name.lastIndexOf('.');
  const ext = dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
  const sig = sniffSignature(head);
  if (sig) return sig;
  if (looksLikeText(head)) {
    const kind = classifyText(new TextDecoder('utf-8', { fatal: false }).decode(head), ext);
    const mime = browserMime || ({
      svg: 'image/svg+xml', json: 'application/json',
      csv: ext === 'tsv' ? 'text/tab-separated-values' : 'text/csv',
      markdown: 'text/markdown', sql: 'application/sql', yaml: 'application/yaml',
      xml: 'application/xml', html: 'text/html',
    } as Record<string, string>)[kind] || 'text/plain';
    return { kind, mime, format: kind === 'text' ? (ext ? ext.toUpperCase() : 'Text') : kind.toUpperCase() };
  }
  return { kind: 'unknown', mime: browserMime || 'application/octet-stream', format: ext ? ext.toUpperCase() : 'Binary' };
}

export async function detectFile(file: File): Promise<SignatureInfo & { file: File; mime: string }> {
  const head = new Uint8Array(await file.slice(0, 512).arrayBuffer());
  const r = detectFileFromBytes(file.name, file.type, head);
  return { file, ...r, mime: file.type || r.mime };
}

export function extName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}
export function baseName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}
export function targetFormat(file: File, format: string): string {
  if (format !== 'keep') return format;
  const map: Record<string, string> = {
    'image/png': 'image/png', 'image/jpeg': 'image/jpeg', 'image/webp': 'image/webp', 'image/avif': 'image/avif',
  };
  return map[file.type] ?? 'image/png';
}
