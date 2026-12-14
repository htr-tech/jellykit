import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import Papa from 'papaparse';
import exifr from 'exifr';
import { PDFDocument } from 'pdf-lib';
import {
  AlertTriangle,
  Binary,
  CheckCircle2,
  CopyCheck,
  Download,
  FileSearch,
  FolderArchive,
  GitCompareArrows,
  Images,
  MapPin,
  Plus,
  Search,
  TextCursorInput,
  Trash2,
  X,
} from 'lucide-react';
import {
  Button,
  Checkbox,
  ColorInput,
  CopyButton,
  Field,
  FileDropZone,
  IconButton,
  Input,
  KeyValue,
  Notice,
  NumberInput,
  PanelSection,
  ProgressBar,
  ProgressCard,
  SegmentedControl,
  Slider,
  ToolActions,
  ToolLayout,
  ToolPage,
  cn,
  downloadBlob,
  downloadText,
  formatBytes,
  formatPercent,
  sanitizeFilename,
  toast,
  useDropTarget,
  useFilePicker,
  useObjectUrl,
  useToolStatus,
} from '../shared/kit';
import { usePendingFile } from '../shared/ui';
import { FILE_KIND_LABEL, detectFile, extName, sniffSignature, targetFormat } from '../../engines/file-signature';
import { analyzeJsonText } from '../../engines/json-analyze';
import { FORMATS, canEncode, runBatch, type BatchOptions, type BatchResult, type BatchFailure } from '../../engines/file-image-batch';
import { formatDate, readZipDirectory } from './files';
import { readFontMeta } from '../design/font';
import { inspectSvg } from '../design/svg';

function sha256Hex(buffer: ArrayBuffer): Promise<string> {
  return crypto.subtle.digest('SHA-256', buffer).then((d) =>
    Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join(''),
  );
}


const EXT_TO_MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  avif: 'image/avif', heic: 'image/heic', bmp: 'image/bmp', tif: 'image/tiff', tiff: 'image/tiff',
  pdf: 'application/pdf', zip: 'application/zip', ttf: 'font/ttf', otf: 'font/otf',
  woff: 'font/woff', woff2: 'font/woff2',
};
const EXT_TO_KIND: Record<string, string> = {
  jpg: 'image', jpeg: 'image', png: 'image', gif: 'image', webp: 'image', avif: 'image',
  heic: 'image', bmp: 'image', tif: 'image', tiff: 'image', pdf: 'pdf', zip: 'zip',
  json: 'json', csv: 'csv', tsv: 'csv', svg: 'svg', md: 'markdown',
  ttf: 'font', otf: 'font', woff: 'font', woff2: 'font',
};

async function countLines(file: File, onProgress?: (p: number) => void): Promise<number> {
  let lines = 0;
  let last = 0;
  for (let n = 0; n < file.size; n += 8388608) {
    const chunk = new Uint8Array(await file.slice(n, n + 8388608).arrayBuffer());
    for (let i = 0; i < chunk.length; i++) if (chunk[i] === 10) lines++;
    last = chunk[chunk.length - 1];
    onProgress?.(Math.min(1, (n + 8388608) / file.size));
  }
  return file.size && last !== 10 ? lines + 1 : lines;
}

function SectionCard({ title, children, loading }: { title: string; children?: React.ReactNode; loading?: boolean }) {
  return (
    <section className="card-flat p-3">
      <h2 className="mb-1.5 text-2xs font-medium tracking-wider text-muted uppercase">{title}</h2>
      {loading ? <p className="py-2 text-xs text-muted">Reading…</p> : children}
    </section>
  );
}

function MetaList({ items }: { items: Array<[string, string | number | null | undefined]> }) {
  const filtered = items.filter(([, v]) => v != null && v !== '');
  return filtered.length ? (
    <dl>
      {filtered.map(([k, v]) => <KeyValue key={k} k={k} v={v} />)}
    </dl>
  ) : <p className="py-1 text-xs text-muted">No additional metadata found.</p>;
}

async function imageMeta(file: File): Promise<{ meta: Array<[string, string | number | null | undefined]>; gps: boolean }> {
  const meta: Array<[string, string | number | null | undefined]> = [];
  try {
    const bmp = await createImageBitmap(file);
    meta.push(['Dimensions', `${bmp.width} × ${bmp.height} px`], ['Megapixels', (bmp.width * bmp.height / 1e6).toFixed(2)]);
    bmp.close();
  } catch {
    meta.push(['Dimensions', 'This browser can’t decode this image format']);
  }
  let gps = false;
  try {
    const exif = await exifr.parse(file, { tiff: true, exif: true, gps: true, ifd1: false, iptc: false, xmp: false, icc: false, translateValues: true, reviveValues: true });
    if (exif) {
      const exposure = exif.ExposureTime
        ? exif.ExposureTime < 1 ? `1/${Math.round(1 / exif.ExposureTime)} s` : `${exif.ExposureTime} s`
        : undefined;
      meta.push(
        ['Camera', [exif.Make, exif.Model].filter(Boolean).join(' ') || undefined],
        ['Lens', exif.LensModel],
        ['Taken', exif.DateTimeOriginal instanceof Date ? exif.DateTimeOriginal.toLocaleString() : exif.DateTimeOriginal],
        ['Exposure', exposure],
        ['Aperture', exif.FNumber ? `ƒ/${exif.FNumber}` : undefined],
        ['ISO', exif.ISO],
        ['Focal length', exif.FocalLength ? `${exif.FocalLength} mm` : undefined],
        ['Orientation', exif.Orientation],
        ['Software', exif.Software],
        ['Color space', exif.ColorSpace],
      );
      if (typeof exif.latitude === 'number' && typeof exif.longitude === 'number') {
        gps = true;
        meta.push(['GPS location', `${exif.latitude.toFixed(6)}, ${exif.longitude.toFixed(6)}`]);
      }
    }
  } catch {}
  return { meta, gps };
}

async function pdfMeta(file: File): Promise<Array<[string, string | number | null | undefined]>> {
  const doc = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
  const { width, height } = doc.getPage(0).getSize();
  const str = (v: unknown) => v ? String(v).toLocaleString() : undefined;
  return [
    ['Pages', doc.getPageCount()],
    ['Page size', `${Math.round(width)} × ${Math.round(height)} pt (${(width / 72 * 25.4).toFixed(0)} × ${(height / 72 * 25.4).toFixed(0)} mm)`],
    ['Encrypted', doc.isEncrypted ? 'Yes' : 'No'],
    ['Title', doc.getTitle()],
    ['Author', doc.getAuthor()],
    ['Subject', doc.getSubject()],
    ['Keywords', doc.getKeywords()],
    ['Creator', doc.getCreator()],
    ['Producer', doc.getProducer()],
    ['Created', str(doc.getCreationDate())],
    ['Modified', str(doc.getModificationDate())],
  ];
}

type DetectedFile = Awaited<ReturnType<typeof detectFile>>;

async function kindMeta(detected: DetectedFile): Promise<{ meta: Array<[string, string | number | null | undefined]>; gps?: boolean; previewImage?: boolean }> {
  const file = detected.file;
  switch (detected.kind) {
    case 'image': return { ...await imageMeta(file), previewImage: true };
    case 'svg': {
      const r = inspectSvg(await file.text());
      return { meta: [
        ['Width', r.width ?? '-'], ['Height', r.height ?? '-'], ['viewBox', r.viewBox?.join(' ') ?? '-'],
        ['Elements', r.elements], ['Scripts', r.risks.scripts], ['External references', r.risks.externalRefs],
      ] };
    }
    case 'pdf': return { meta: await pdfMeta(file) };
    case 'zip': {
      const entries = readZipDirectory(new Uint8Array(await file.arrayBuffer()));
      const files = entries.filter((e) => !e.isDirectory);
      const total = files.reduce((s, e) => s + e.size, 0);
      return { meta: [
        ['Entries', `${files.length} files, ${entries.length - files.length} folders`],
        ['Uncompressed size', formatBytes(total)],
        ['Compression ratio', total ? `${((1 - file.size / total) * 100).toFixed(1)}% saved` : '-'],
        ['Encrypted entries', files.filter((e) => e.encrypted).length],
      ] };
    }
    case 'font': {
      const r = readFontMeta(await file.arrayBuffer());
      return { meta: [
        ['Family', r.family], ['Style', r.subfamily], ['Full name', r.fullName],
        ['Version', r.version], ['Glyphs', r.glyphCount], ['Designer', r.designer ?? r.manufacturer],
      ] };
    }
    case 'json': {
      const r = analyzeJsonText(await file.text(), /\.(jsonl|ndjson)$/i.test(file.name));
      if (!r.ok) return { meta: [['Valid', `No: line ${r.error.line}, column ${r.error.column}: ${r.error.message}`]] };
      return { meta: [
        ['Valid', 'Yes'], ['Depth', r.stats.depth],
        ['Keys', `${r.stats.keys.toLocaleString()} (${r.stats.uniqueKeys.toLocaleString()} unique)`],
        ['Objects', r.stats.objects.toLocaleString()], ['Arrays', r.stats.arrays.toLocaleString()],
      ] };
    }
    case 'csv': {
      const text = await file.slice(0, 65536).text();
      const parsed = Papa.parse<string[]>(text, { preview: 20 });
      const lines = await countLines(file);
      const cols = parsed.data[0]?.length ?? 0;
      const labels: Record<string, string> = { ',': 'Comma', '\t': 'Tab', ';': 'Semicolon', '|': 'Pipe' };
      const delimiter = labels[(parsed.meta as { delimiter?: string }).delimiter ?? ''] ?? (parsed.meta as { delimiter?: string }).delimiter;
      return { meta: [
        ['Rows (lines)', lines.toLocaleString()], ['Columns', cols], ['Delimiter', delimiter],
        ['Header', (parsed.data[0] ?? []).slice(0, 12).join(', ')],
      ] };
    }
    default: return { meta: [] };
  }
}

function analyzeTextInfo(bytes: Uint8Array, sampled: boolean) {
  let encoding = 'UTF-8';
  let body = bytes;
  if (bytes[0] === 239 && bytes[1] === 187 && bytes[2] === 191) { encoding = 'UTF-8 with BOM'; body = bytes.subarray(3); }
  else if (bytes[0] === 255 && bytes[1] === 254) encoding = 'UTF-16 LE';
  else if (bytes[0] === 254 && bytes[1] === 255) encoding = 'UTF-16 BE';
  let text = '';
  if (encoding.startsWith('UTF-16')) {
    text = new TextDecoder(encoding === 'UTF-16 LE' ? 'utf-16le' : 'utf-16be').decode(bytes.subarray(2));
  } else {
    try {
      text = new TextDecoder('utf-8', { fatal: true }).decode(sampled ? body.subarray(0, Math.max(0, body.length - 4)) : body);
    } catch {
      encoding = 'Not valid UTF-8';
      text = new TextDecoder('utf-8').decode(body);
    }
  }
  const crlf = (text.match(/\r\n/g) ?? []).length;
  const lf = (text.match(/(?<!\r)\n/g) ?? []).length;
  const cr = (text.match(/\r(?!\n)/g) ?? []).length;
  const endings = [crlf && 'CRLF', lf && 'LF', cr && 'CR'].filter(Boolean);
  return {
    encoding,
    lineEndings: endings.length === 0 ? 'None' : endings.length > 1 ? 'Mixed' : endings[0],
    lines: crlf + lf + cr + +!!text.length,
    characters: [...text].length,
    sampled,
  };
}

function DetectedPanel({ detected, onClose }: { detected: DetectedFile; onClose: () => void }) {
  const file = detected.file;
  const [first512, setFirst512] = useState<Uint8Array | null>(null);
  const [meta, setMeta] = useState<Awaited<ReturnType<typeof kindMeta>> | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [textInfo, setTextInfo] = useState<ReturnType<typeof analyzeTextInfo> | null>(null);
  const [sha, setSha] = useState<string | null>(null);
  const [hashing, setHashing] = useState(false);
  const previewUrl = useObjectUrl(meta?.previewImage ? file : null);

  useEffect(() => {
    let live = true;
    setMeta(null);
    setMetaError(null);
    setSha(null);
    setTextInfo(null);
    file.slice(0, 512).arrayBuffer().then((b) => live && setFirst512(new Uint8Array(b)));
    kindMeta(detected).then(
      (m) => live && setMeta(m),
      () => live && setMetaError(detected.kind === 'pdf' ? 'This PDF’s structure could not be read. It may be damaged.' : 'Metadata for this file could not be read.'),
    );
    if (['text', 'json', 'csv', 'markdown', 'sql', 'svg'].includes(detected.kind)) {
      file.slice(0, 0x1000000).arrayBuffer().then((b) =>
        live && setTextInfo(analyzeTextInfo(new Uint8Array(b), file.size > 0x1000000)),
      );
    }
    if (file.size <= 0x10000000) {
      setHashing(true);
      file.arrayBuffer().then((b) => sha256Hex(b))
        .then((hex) => live && setSha(hex))
        .catch(() => {})
        .finally(() => live && setHashing(false));
    }
    return () => { live = false; };
  }, [detected, file]);

  const ext = extName(file.name);
  const extKind = EXT_TO_KIND[ext];
  const sigMime = first512 ? sniffSignature(first512)?.mime : undefined;
  const mismatch = (!!extKind && extKind !== detected.kind && detected.kind !== 'unknown')
    || (!!EXT_TO_MIME[ext] && !!sigMime && EXT_TO_MIME[ext] !== sigMime && !(ext === 'ttf' && sigMime.startsWith('font/')));

  useToolStatus(`${file.name} · ${detected.format} · ${formatBytes(file.size)}`);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3">
        <FileSearch className="size-4 text-muted" aria-hidden="true" />
        <h2 className="min-w-0 truncate text-md font-medium">{file.name}</h2>
        <Button size="xs" variant="ghost" icon={X} className="ml-auto" onClick={onClose}>Close</Button>
      </div>

      {mismatch && (
        <Notice tone="warning" title="Extension doesn’t match contents">
          The name ends in .{ext}, but the file’s signature says it is {detected.format}. It may have been renamed.
        </Notice>
      )}
      {meta?.gps && (
        <Notice tone="warning" title="This photo contains a GPS location">
          <span className="inline-flex items-center gap-1">
            <MapPin className="size-3" />
            {' '}Sharing it may reveal where it was taken. Re-exporting it with the Image Converter removes metadata.
          </span>
        </Notice>
      )}

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <SectionCard title="File">
            <dl>
              <KeyValue k="Name" v={file.name} />
              <KeyValue k="Size" v={`${formatBytes(file.size)} (${file.size.toLocaleString()} bytes)`} />
              <KeyValue k="Type" v={`${FILE_KIND_LABEL[detected.kind]} · ${detected.format}`} />
              <KeyValue
                k="MIME"
                v={file.type
                  ? file.type === detected.mime ? file.type : `${file.type} (reported) · ${detected.mime} (detected)`
                  : `${detected.mime} (detected)`}
                mono
              />
              <KeyValue k="Last modified" v={file.lastModified ? formatDate(file.lastModified) : '-'} />
              <KeyValue
                k="SHA-256"
                v={sha
                  ? <span className="flex items-start gap-1 font-mono text-2xs break-all">{sha} <CopyButton iconOnly size="xs" label="Copy SHA-256" text={sha} /></span>
                  : hashing ? 'Computing…' : 'Skipped for files over 256 MB'}
              />
            </dl>
          </SectionCard>

          {textInfo && (
            <SectionCard title="Text">
              <dl>
                <KeyValue k="Encoding" v={textInfo.encoding} />
                <KeyValue k="Line endings" v={textInfo.lineEndings} />
                <KeyValue k="Lines" v={`${textInfo.lines.toLocaleString()}${textInfo.sampled ? ' (first 16 MB)' : ''}`} />
                <KeyValue k="Characters" v={textInfo.characters.toLocaleString()} />
              </dl>
            </SectionCard>
          )}

          {detected.kind !== 'unknown' && detected.kind !== 'text' && detected.kind !== 'markdown' && detected.kind !== 'sql' && (
            <SectionCard title={FILE_KIND_LABEL[detected.kind]} loading={!meta && !metaError}>
              {metaError
                ? <p className="flex items-center gap-1.5 text-xs text-warning"><AlertTriangle className="size-3.5" /> {metaError}</p>
                : meta && <MetaList items={meta.meta} />}
            </SectionCard>
          )}
        </div>

        <div className="flex flex-col gap-3">
          {previewUrl && (
            <SectionCard title="Preview">
              <img src={previewUrl} alt={`Preview of ${file.name}`} className="checker max-h-72 w-full rounded-md object-contain" />
            </SectionCard>
          )}
          <SectionCard title="First 512 bytes">
            {first512 ? (
              <div className="overflow-x-auto">
                <table className="font-mono text-[11px] leading-[17px]">
                  <tbody>
                    {(() => {
                      const rows: Array<{ offset: string; hex: string; ascii: string }> = [];
                      for (let r = 0; r < first512.length; r += 16) {
                        const chunk = first512.subarray(r, r + 16);
                        rows.push({
                          offset: r.toString(16).padStart(8, '0'),
                          hex: Array.from(chunk, (b) => b.toString(16).padStart(2, '0')).join(' '),
                          ascii: Array.from(chunk, (b) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '·')).join(''),
                        });
                      }
                      return rows;
                    })().map((r) => (
                      <tr key={r.offset}>
                        <td className="pr-3 text-disabled select-none">{r.offset}</td>
                        <td className="pr-3 whitespace-pre text-secondary">{r.hex}</td>
                        <td className="whitespace-pre text-muted">{r.ascii}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <p className="text-xs text-muted">Reading…</p>}
          </SectionCard>
        </div>
      </div>
    </div>
  );
}

function FileInspectorLive({ initial }: { initial?: { files?: File[] } }) {
  const [detected, setDetected] = useState<DetectedFile | null>(null);
  const onFiles = async (files: File[]) => {
    if (!files[0]) return;
    setDetected(await detectFile(files[0]));
  };
  const { over, handlers } = useDropTarget(onFiles, !!detected);
  usePendingFile((f) => void onFiles([f]));
  useEffect(() => {
    if (initial?.files?.[0]) void onFiles(initial.files);
  }, [initial]);
  return (
    <div {...handlers} className={over ? 'h-full ring-2 ring-accent ring-inset' : 'h-full'}>
      <ToolPage wide>
        {detected
          ? <DetectedPanel detected={detected} onClose={() => setDetected(null)} />
          : <FileDropZone
              onFiles={onFiles}
              title="Drop any file to inspect"
              hint="Signature, MIME, hashes, EXIF, PDF and archive metadata, read locally"
              icon={FileSearch}
            />}
      </ToolPage>
    </div>
  );
}


interface RenameOptions {
  pattern: string;
  find: string;
  replace: string;
  regex: boolean;
  start: number;
  pad: number;
  caseMode: string;
  spaces: string;
}

function renameOne(file: File, index: number, opts: RenameOptions): string {
  const ext = extName(file.name);
  const base0 = file.name.slice(0, file.name.lastIndexOf('.') > 0 ? file.name.lastIndexOf('.') : undefined);
  let stem = base0;
  if (opts.find) {
    try {
      const re = opts.regex ? new RegExp(opts.find, 'g') : new RegExp(opts.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
      stem = stem.replace(re, opts.replace);
    } catch {}
  }
  const num = String(opts.start + index).padStart(opts.pad, '0');
  const d = new Date(file.lastModified);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  let name = opts.pattern
    .replace(/\{name\}/g, stem)
    .replace(/\{n\}/g, num)
    .replace(/\{date\}/g, date)
    .replace(/\{size\}/g, formatBytes(file.size).replace(/\s/g, ''))
    .replace(/\{ext\}/g, ext);
  if (opts.caseMode === 'lower') name = name.toLowerCase();
  else if (opts.caseMode === 'upper') name = name.toUpperCase();
  else if (opts.caseMode === 'title') name = name.replace(/\b\p{L}/gu, (c) => c.toUpperCase());
  if (opts.spaces === 'dash') name = name.replace(/\s+/g, '-');
  else if (opts.spaces === 'underscore') name = name.replace(/\s+/g, '_');
  const suffix = opts.pattern.includes('{ext}') || !ext ? '' : `.${ext}`;
  return sanitizeFilename(name + suffix, `file-${num}`);
}

function BatchRenameLive({ initial }: { initial?: { files?: File[] } }) {
  const [files, setFiles] = useState<File[]>([]);
  const [opts, setOpts] = useState<RenameOptions>({
    pattern: '{name}', find: '', replace: '', regex: false, start: 1, pad: 2, caseMode: 'keep', spaces: 'keep',
  });
  const [order, setOrder] = useState('original');
  const [zipping, setZipping] = useState(false);
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (!loadedOnce.current && initial?.files?.length) {
      loadedOnce.current = true;
      setFiles(initial.files);
    }
  }, [initial]);

  const ordered = useMemo(() => {
    const arr = [...files];
    if (order === 'name') arr.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    else if (order === 'date') arr.sort((a, b) => a.lastModified - b.lastModified);
    else if (order === 'size') arr.sort((a, b) => a.size - b.size);
    return arr;
  }, [files, order]);

  const renamed = useMemo(() => {
    const seen = new Map<string, number>();
    return ordered.map((file, i) => {
      let next = renameOne(file, i, opts);
      const key = next.toLowerCase();
      const seenCount = seen.get(key) ?? 0;
      seen.set(key, seenCount + 1);
      if (seenCount > 0) {
        const s = next.lastIndexOf('.');
        const stem = s > 0 ? next.slice(0, s) : next;
        const ext = s > 0 ? next.slice(s) : '';
        next = `${stem} (${seenCount + 1})${ext}`;
      }
      return next;
    });
  }, [ordered, opts]);

  const changedCount = renamed.filter((n, i) => n !== ordered[i].name).length;
  useToolStatus(files.length ? `${changedCount} of ${files.length} names change` : 'Add files to rename');

  const downloadZip = async () => {
    setZipping(true);
    try {
      const { buildZip } = await import('../shared/cross-helpers');
      downloadBlob(await buildZip(ordered.map((f, i) => ({ name: renamed[i], data: f }))), `renamed-${timestampSuffix()}.zip`);
      toast(`Packed ${files.length} renamed files`);
    } finally {
      setZipping(false);
    }
  };

  const patch = (p: Partial<RenameOptions>) => setOpts((o) => ({ ...o, ...p }));
  const panel = (
    <>
      <PanelSection title="Pattern">
        <Field label="New name" hint="Tokens: {name} {n} {date} {size} {ext}">
          {(id) => <Input id={id} value={opts.pattern} onChange={(e) => patch({ pattern: e.target.value })} className="font-mono" />}
        </Field>
        <div className="flex flex-wrap gap-1.5">
          {['{name}', '{n}-{name}', 'photo-{n}', '{date}-{name}', '{name}-{size}'].map((p) => (
            <button key={p} type="button" className="chip font-mono text-2xs" onClick={() => patch({ pattern: p })}>{p}</button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Start number">{(id) => <NumberInput id={id} value={opts.start} min={0} onChange={(v) => patch({ start: v })} />}</Field>
          <Field label="Digits">{(id) => <NumberInput id={id} value={opts.pad} min={1} max={8} onChange={(v) => patch({ pad: v })} />}</Field>
        </div>
      </PanelSection>

      <PanelSection title="Find & replace in names">
        <Field label="Find">{(id) => <Input id={id} value={opts.find} onChange={(e) => patch({ find: e.target.value })} className="font-mono" />}</Field>
        <Field label="Replace with">{(id) => <Input id={id} value={opts.replace} onChange={(e) => patch({ replace: e.target.value })} className="font-mono" />}</Field>
        <Checkbox label="Regular expression" checked={opts.regex} onChange={(v) => patch({ regex: v })} />
      </PanelSection>

      <PanelSection title="Clean up">
        <SegmentedControl label="Case" size="xs" value={opts.caseMode} onChange={(v) => patch({ caseMode: v })} options={[
          { value: 'keep', label: 'Keep' }, { value: 'lower', label: 'lower' },
          { value: 'upper', label: 'UPPER' }, { value: 'title', label: 'Title' },
        ]} />
        <SegmentedControl label="Spaces" size="xs" value={opts.spaces} onChange={(v) => patch({ spaces: v })} options={[
          { value: 'keep', label: 'Keep spaces' }, { value: 'dash', label: '→ -' }, { value: 'underscore', label: '→ _' },
        ]} />
      </PanelSection>

      <PanelSection title="Order">
        <SegmentedControl label="Number in order of" size="xs" value={order} onChange={setOrder} options={[
          { value: 'original', label: 'As added' }, { value: 'name', label: 'Name' },
          { value: 'date', label: 'Date' }, { value: 'size', label: 'Size' },
        ]} />
      </PanelSection>
    </>
  );

  if (!files.length) {
    return (
      <div className="p-4 md:p-8">
        <FileDropZone
          onFiles={setFiles}
          folders
          multiple
          title="Drop files to rename"
          hint="Preview new names with patterns and numbering, then download them as a ZIP. Browsers can’t rename files on your disk directly."
          icon={TextCursorInput}
        />
      </div>
    );
  }

  return (
    <ToolLayout panel={panel} panelTitle="Rename rules">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFiles([])}>Clear</Button>
        <Button variant="primary" icon={Download} onClick={() => void downloadZip()} loading={zipping}>
          Download {files.length} as ZIP
        </Button>
      </ToolActions>
      <div className="flex flex-col gap-3 p-4">
        {zipping && <ProgressBar value={null} label="Packing ZIP" />}
        <ol className="card divide-y divide-[var(--line-soft)] overflow-hidden p-0">
          {ordered.map((file, i) => (
            <li key={`${file.name}-${i}`} className="grid items-center gap-x-3 gap-y-0.5 px-4 py-2 text-[13px] sm:grid-cols-[minmax(0,1fr)_24px_minmax(0,1fr)]">
              <span className="truncate text-secondary">{file.name}</span>
              <span className="text-secondary max-sm:hidden" aria-hidden="true">→</span>
              <span className={cn('truncate font-mono', renamed[i] !== file.name && 'font-bold')}>{renamed[i]}</span>
            </li>
          ))}
        </ol>
      </div>
    </ToolLayout>
  );
}


interface DupGroup {
  hash: string;
  size: number;
  files: Array<{ file: File; path: string }>;
}

function DuplicateFilesLive() {
  const [items, setItems] = useState<Array<{ file: File; path: string }>>([]);
  const [groups, setGroups] = useState<DupGroup[] | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const onFiles = async (list: Array<{ file: File; path: string }>) => {
    setItems(list);
    setGroups(null);
    const bySize = new Map<number, Array<{ file: File; path: string }>>();
    for (const entry of list) if (entry.file.size > 0) bySize.set(entry.file.size, [...(bySize.get(entry.file.size) ?? []), entry]);
    const candidates = [...bySize.values()].filter((g) => g.length > 1).flat();
    if (!candidates.length) { setGroups([]); return; }
    abortRef.current = new AbortController();
    setProgress({ done: 0, total: candidates.length });
    try {
      const hashes: string[] = [];
      for (let i = 0; i < candidates.length; i++) {
        if (abortRef.current.signal.aborted) throw new DOMException('Operation cancelled', 'AbortError');
        hashes.push(await sha256Hex(await candidates[i].file.arrayBuffer()));
        setProgress({ done: i + 1, total: candidates.length, label: `Hashed ${i + 1} of ${candidates.length}` });
      }
      const byHash = new Map<string, Array<{ file: File; path: string }>>();
      candidates.forEach((entry, i) => byHash.set(hashes[i], [...(byHash.get(hashes[i]) ?? []), entry]));
      setGroups([...byHash].filter(([, entries]) => entries.length > 1)
        .map(([hash, entries]) => ({ hash, size: entries[0].file.size, files: entries }))
        .sort((a, b) => b.size * (b.files.length - 1) - a.size * (a.files.length - 1)));
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) throw err;
    } finally {
      setProgress(null);
    }
  };

  const reclaimable = groups?.reduce((sum, g) => sum + g.size * (g.files.length - 1), 0) ?? 0;
  useToolStatus(progress
    ? { text: progress.label ?? 'Hashing…', tone: 'busy' }
    : groups ? `${groups.length} duplicate groups · ${formatBytes(reclaimable)} reclaimable` : 'Drop files or a folder');

  const exportList = () => downloadText(
    groups!.map((g) => `# ${g.hash} (${formatBytes(g.size)})\n${g.files.map((f) => f.path).join('\n')}`).join('\n\n'),
    'duplicates.txt',
  );

  if (!items.length) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(files) => void onFiles(files.map((file) => ({ file, path: file.name })))}
          onPathed={(list) => void onFiles(list)}
          folders
          multiple
          title="Drop a folder"
          hint="Finds files with identical contents using SHA-256, even when names differ. Browsers can’t delete files on disk; you get a list to act on."
          icon={CopyCheck}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => { abortRef.current?.abort(); setItems([]); setGroups(null); }}>Clear</Button>
        {groups && groups.length > 0 && <Button size="sm" icon={Download} onClick={exportList}>Export list</Button>}
      </ToolActions>
      {progress && <ProgressCard title="Hashing candidates" progress={progress} onCancel={() => abortRef.current?.abort()} className="max-w-none" />}
      {groups && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card card-accent p-5">
              <span className="label">Reclaimable</span>
              <p className="mt-1 font-mono text-[32px] font-black">{formatBytes(reclaimable)}</p>
            </div>
            <div className="card p-5">
              <span className="label">Duplicate groups</span>
              <p className="mt-1 font-mono text-[32px] font-black">{groups.length}</p>
            </div>
            <div className="card p-5">
              <span className="label">Files scanned</span>
              <p className="mt-1 font-mono text-[32px] font-black">{items.length.toLocaleString()}</p>
            </div>
          </div>
          {groups.length === 0
            ? <p className="card p-6 text-center text-[15px] font-semibold">No duplicates: every file is unique.</p>
            : <ul className="flex flex-col gap-3">
                {groups.map((g) => (
                  <li key={g.hash} className="card p-4">
                    <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
                      <b>{g.files.length} identical files · {formatBytes(g.size)} each</b>
                      <code className="truncate font-mono text-2xs text-secondary">sha256:{g.hash.slice(0, 16)}…</code>
                    </div>
                    <ul className="flex flex-col gap-0.5 font-mono text-[12.5px]">
                      {g.files.map((f) => <li key={f.path} className="truncate">{f.path}</li>)}
                    </ul>
                  </li>
                ))}
              </ul>}
        </>
      )}
    </ToolPage>
  );
}


function FileCompareLive() {
  const [fileA, setFileA] = useState<{ file: File; hash: string; bytes: Uint8Array } | null>(null);
  const [fileB, setFileB] = useState<{ file: File; hash: string; bytes: Uint8Array } | null>(null);

  const load = async (file: File, side: 'a' | 'b') => {
    const buf = await file.arrayBuffer();
    const hash = await sha256Hex(buf);
    const entry = { file, hash, bytes: new Uint8Array(buf) };
    if (side === 'a') setFileA(entry);
    else setFileB(entry);
  };

  const result = useMemo(() => {
    if (!fileA || !fileB) return null;
    const identical = fileA.hash === fileB.hash;
    const maxLen = Math.max(fileA.bytes.length, fileB.bytes.length);
    let diffCount = 0;
    let firstDiff = -1;
    for (let i = 0; i < maxLen; i++) {
      if (fileA.bytes[i] !== fileB.bytes[i]) {
        if (firstDiff < 0) firstDiff = i;
        diffCount++;
      }
    }
    return { identical, diffCount, firstDiff, maxLen };
  }, [fileA, fileB]);

  useToolStatus(
    !result
      ? 'Choose two files'
      : result.identical
        ? 'Identical'
        : `Different from byte ${result.firstDiff}`,
  );

  const around = useMemo(() => {
    if (!fileA || !fileB || !result || result.identical || result.firstDiff < 0) return null;
    const start = Math.max(0, result.firstDiff - 8);
    const len = 16;
    const slice = (bytes: Uint8Array) =>
      Array.from(bytes.slice(start, start + len), (b) => b.toString(16).padStart(2, '0')).join('');
    return {
      offsetHex: start.toString(16).padStart(8, '0'),
      aHex: slice(fileA.bytes),
      bHex: slice(fileB.bytes),
    };
  }, [fileA, fileB, result]);

  return (
    <ToolPage>
      {(fileA || fileB) && (
        <ToolActions>
          <Button variant="ghost" size="sm" onClick={() => { setFileA(null); setFileB(null); }}>Reset</Button>
        </ToolActions>
      )}

      <div className="grid gap-3 md:grid-cols-2">
        {fileA ? (
          <section className="card flex items-center gap-3 p-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[var(--ink)] text-xs font-bold text-[var(--paper)]">A</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">{fileA.file.name}</p>
              <p className="mono text-xs text-secondary">{formatBytes(fileA.file.size)} · {fileA.file.size.toLocaleString()} bytes</p>
            </div>
            <Button variant="ghost" size="xs" icon={X} onClick={() => setFileA(null)}>Change</Button>
          </section>
        ) : (
          <FileDropZone compact title="File A" chooseLabel="Choose files" icon={GitCompareArrows} onFiles={(f) => f[0] && load(f[0], 'a')} />
        )}

        {fileB ? (
          <section className="card flex items-center gap-3 p-4">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-[var(--ink)] text-xs font-bold text-[var(--paper)]">B</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14px] font-bold">{fileB.file.name}</p>
              <p className="mono text-xs text-secondary">{formatBytes(fileB.file.size)} · {fileB.file.size.toLocaleString()} bytes</p>
            </div>
            <Button variant="ghost" size="xs" icon={X} onClick={() => setFileB(null)}>Change</Button>
          </section>
        ) : (
          <FileDropZone compact title="File B" chooseLabel="Choose file" icon={GitCompareArrows} onFiles={(f) => f[0] && load(f[0], 'b')} />
        )}
      </div>

      {result && fileA && fileB && (
        <>
          <section
            className={
              result.identical
                ? 'card-accent rounded-[var(--radius-lg)] bg-[var(--cat)] px-6 py-10 text-center text-[#111]'
                : 'card p-6 text-center'
            }
          >
            <p className="text-[30px] font-black tracking-tight">
              {result.identical ? 'IDENTICAL' : 'DIFFERENT'}
            </p>
            <p className={result.identical ? 'mt-1.5 text-[14px] text-[#111]/80' : 'mt-1.5 text-[14px] text-secondary'}>
              {result.identical
                ? 'Every byte matches.'
                : `${result.diffCount.toLocaleString()} bytes differ. First difference at offset ${result.firstDiff} (0x${result.firstDiff.toString(16).toUpperCase()}).`}
            </p>
          </section>

          <section className="card flex flex-col gap-2.5 p-5">
            <h3 className="text-xs font-semibold text-secondary">SHA-256</h3>
            <div className="flex items-center gap-3 text-[13px]">
              <span className="w-4 shrink-0 font-bold">A</span>
              <code className="mono min-w-0 flex-1 break-all">{fileA.hash}</code>
            </div>
            <div className="flex items-center gap-3 text-[13px]">
              <span className="w-4 shrink-0 font-bold">B</span>
              <code className="mono min-w-0 flex-1 break-all">{fileB.hash}</code>
            </div>
          </section>

          {around && (
            <section className="card flex flex-col gap-2 p-5">
              <h3 className="text-xs font-semibold text-secondary">Bytes around the first difference</h3>
              <div className="flex items-center gap-3 font-mono text-[13px]">
                <span className="w-4 shrink-0 font-bold">A</span>
                <span className="text-secondary">{around.offsetHex}</span>
                <code className="min-w-0 flex-1 break-all">{around.aHex}</code>
              </div>
              <div className="flex items-center gap-3 font-mono text-[13px]">
                <span className="w-4 shrink-0 font-bold">B</span>
                <span className="text-secondary">{around.offsetHex}</span>
                <code className="min-w-0 flex-1 break-all">{around.bHex}</code>
              </div>
            </section>
          )}
        </>
      )}
    </ToolPage>
  );
}


const HEX_BYTES = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
const hexAscii = (b: number) => (b >= 32 && b < 127 ? String.fromCharCode(b) : '.');

function hexRow(bytes: Uint8Array, at: number, bpr: number) {
  const chunk = bytes.subarray(at, Math.min(bytes.length, at + bpr));
  return {
    offset: at.toString(16).padStart(8, '0'),
    hex: Array.from(chunk, (b) => HEX_BYTES[b]),
    ascii: Array.from(chunk, hexAscii).join(''),
  };
}

function parseHexSearch(q: string, mode: string): Uint8Array | null {
  const raw = q.trim();
  if (!raw) return null;
  const clean = raw.replace(/0x/gi, '').replace(/[\s,:-]/g, '');
  if (mode !== 'text' && /^([0-9a-f]{2})+$/i.test(clean)) {
    return Uint8Array.from(clean.match(/../g)!, (h) => parseInt(h, 16));
  }
  return mode === 'hex' ? null : new TextEncoder().encode(raw);
}

function findMatches(bytes: Uint8Array, needle: Uint8Array, limit = 1000): number[] {
  const out: number[] = [];
  if (!needle.length) return out;
  const first = needle[0];
  for (let at = bytes.indexOf(first); at >= 0 && at <= bytes.length - needle.length; at = bytes.indexOf(first, at + 1)) {
    let ok = true;
    for (let i = 1; i < needle.length; i++) if (bytes[at + i] !== needle[i]) { ok = false; break; }
    if (ok && out.push(at) >= limit) break;
  }
  return out;
}

function exportHexDump(bytes: Uint8Array, bpr = 16, limit = 0x1000000): string {
  const lines: string[] = [];
  const end = Math.min(bytes.length, limit);
  for (let at = 0; at < end; at += bpr) {
    const row = hexRow(bytes.subarray(0, end), at, bpr);
    const hex = row.hex.join(' ').padEnd(3 * bpr - 1, ' ');
    lines.push(`${row.offset}  ${hex}  ${row.ascii}`);
  }
  if (bytes.length > end) lines.push(`… ${bytes.length - end} more bytes`);
  return lines.join('\n');
}

function HexViewerLive({ initial }: { initial?: { files?: File[] } }) {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [bprStr, setBprStr] = useState('16');
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(600);
  const [selected, setSelected] = useState<number | null>(null);
  const [search, setSearch] = useState('');
  const [searchMode, setSearchMode] = useState('auto');
  const [matchIndex, setMatchIndex] = useState(0);
  const [offsetInput, setOffsetInput] = useState('');
  const gridRef = useRef<HTMLDivElement>(null);
  const bpr = Number(bprStr);

  const load = async (f: File) => {
    if (f.size > 0x20000000) {
      setError(`Files up to ${formatBytes(0x20000000)} can be viewed here.`);
      return;
    }
    setError(null);
    setFile(f);
    setBytes(new Uint8Array(await f.arrayBuffer()));
    setSelected(null);
  };
  const loadedOnce = useRef(false);
  useEffect(() => {
    if (!loadedOnce.current && initial?.files?.[0]) {
      loadedOnce.current = true;
      void load(initial.files[0]);
    }
  }, [initial]);

  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewport(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, [bytes]);

  const match = useMemo(() => {
    const needle = parseHexSearch(search, searchMode);
    return bytes && needle
      ? { list: findMatches(bytes, needle), len: needle.length }
      : { list: [] as number[], len: 0 };
  }, [bytes, search, searchMode]);

  const scrollToOffset = (off: number) => {
    setSelected(off);
    gridRef.current?.scrollTo({ top: Math.max(0, 22 * Math.floor(off / bpr) - viewport / 3) });
  };

  useEffect(() => {
    if (match.list.length) scrollToOffset(match.list[Math.min(matchIndex, match.list.length - 1)]);
  }, [match, matchIndex]);

  useToolStatus(error
    ? { text: error, tone: 'error' }
    : bytes
      ? `${formatBytes(bytes.length)} · ${selected !== null ? `offset 0x${selected.toString(16)} (${selected})` : 'click a byte to inspect'}${search ? ` · ${match.list.length}${match.list.length >= 1000 ? '+' : ''} match(es)` : ''}`
      : 'Drop any file');

  if (!bytes || !file) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone onFiles={(f) => void load(f[0])} title="Drop any file" hint="See its raw bytes in hex and ASCII. Nothing is uploaded." icon={Binary} />
        {error && <p className="text-sm font-bold text-danger">{error}</p>}
      </div>
    );
  }

  const totalRows = Math.ceil(bytes.length / bpr);
  const firstRow = Math.max(0, Math.floor(scrollTop / 22) - 5);
  const lastRow = Math.min(totalRows, firstRow + Math.ceil(viewport / 22) + 10);
  const isMatch = (at: number) => match.len > 0 && match.list.some((start) => at >= start && at < start + match.len);

  const panel = (
    <>
      <PanelSection title="Search">
        <div className="flex flex-col gap-2">
          <Input
            aria-label="Search bytes"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setMatchIndex(0); }}
            placeholder="PNG or 89 50 4e 47"
            className="w-full font-mono"
          />
          <SegmentedControl
            label="Search as"
            size="xs"
            value={searchMode}
            onChange={setSearchMode}
            options={[{ value: 'auto', label: 'Auto' }, { value: 'hex', label: 'Hex' }, { value: 'text', label: 'Text' }]}
          />
        </div>
        {search && (
          <div className="flex items-center gap-2 text-xs">
            <Search className="size-3.5" aria-hidden="true" />
            {match.list.length
              ? `${Math.min(matchIndex, match.list.length - 1) + 1} of ${match.list.length}${match.list.length >= 1000 ? '+' : ''}`
              : 'No matches'}
            <Button size="xs" disabled={!match.list.length} onClick={() => setMatchIndex((i) => (i - 1 + match.list.length) % match.list.length)}>Prev</Button>
            <Button size="xs" disabled={!match.list.length} onClick={() => setMatchIndex((i) => (i + 1) % match.list.length)}>Next</Button>
          </div>
        )}
      </PanelSection>

      <PanelSection title="Go to offset">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const raw = offsetInput;
            const off = /^0x/i.test(raw) ? parseInt(raw, 16) : Number(raw);
            if (Number.isFinite(off) && off >= 0 && off < bytes.length) scrollToOffset(off);
          }}
        >
          <Input aria-label="Offset" value={offsetInput} onChange={(e) => setOffsetInput(e.target.value)} placeholder="0x400 or 1024" className="flex-1 font-mono" />
          <Button size="sm" type="submit">Go</Button>
        </form>
      </PanelSection>

      <PanelSection title="Bytes per row">
        <SegmentedControl
          label="Bytes per row"
          size="xs"
          value={bprStr}
          onChange={setBprStr}
          options={[{ value: '8', label: '8' }, { value: '16', label: '16' }, { value: '32', label: '32' }]}
        />
      </PanelSection>

      {selected !== null && (
        <PanelSection title={`Inspector · 0x${selected.toString(16)}`}>
          <dl className="flex flex-col gap-1 font-mono text-xs">
            {(() => {
              const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
              const rem = bytes.length - selected;
              const rows: Array<[string, string]> = [];
              const push = (label: string, need: number, fn: () => string) => { if (rem >= need) rows.push([label, fn()]); };
              push('Int8 / UInt8', 1, () => `${dv.getInt8(selected)} / ${dv.getUint8(selected)}`);
              push('Int16 LE / BE', 2, () => `${dv.getInt16(selected, true)} / ${dv.getInt16(selected)}`);
              push('UInt16 LE / BE', 2, () => `${dv.getUint16(selected, true)} / ${dv.getUint16(selected)}`);
              push('Int32 LE / BE', 4, () => `${dv.getInt32(selected, true)} / ${dv.getInt32(selected)}`);
              push('UInt32 LE / BE', 4, () => `${dv.getUint32(selected, true)} / ${dv.getUint32(selected)}`);
              push('Float32 LE', 4, () => `${dv.getFloat32(selected, true)}`);
              push('Float64 LE', 8, () => `${dv.getFloat64(selected, true)}`);
              push('Int64 LE', 8, () => `${dv.getBigInt64(selected, true)}`);
              push('Binary', 1, () => bytes[selected].toString(2).padStart(8, '0'));
              return rows.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2">
                  <dt className="text-muted">{k}</dt>
                  <dd className="truncate text-right">{v}</dd>
                </div>
              ));
            })()}
          </dl>
        </PanelSection>
      )}
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Hex">
      <ToolActions>
        <Button variant="ghost" icon={X} aria-label="Close" onClick={() => { setBytes(null); setFile(null); }}>
          <span className="max-md:hidden">Close</span>
        </Button>
        <Button icon={Download} onClick={() => downloadText(exportHexDump(bytes, bpr, 0x1000000), `${file.name}.hex.txt`)}>Export dump</Button>
      </ToolActions>
      <div
        ref={gridRef}
        className="h-full overflow-auto font-mono text-[12.5px]"
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        role="grid"
        aria-label={`Hex view of ${file.name}`}
      >
        <div style={{ height: 22 * totalRows, position: 'relative' }}>
          {Array.from({ length: lastRow - firstRow }, (_, i) => {
            const n = firstRow + i;
            const at = n * bpr;
            const row = hexRow(bytes, at, bpr);
            return (
              <div
                key={n}
                role="row"
                className="absolute left-0 flex gap-4 px-4 whitespace-pre"
                style={{ top: 22 * n, height: 22, lineHeight: '22px' }}
              >
                <span className="text-muted select-none">{row.offset}</span>
                <span className="flex">
                  {row.hex.map((hex, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => setSelected(at + i)}
                      className={cn(
                        'w-[2.6ch] text-center',
                        i % 8 === 0 && i > 0 && 'ml-[1ch]',
                        selected === at + i ? 'bg-[var(--ink)] text-[var(--paper)]'
                          : isMatch(at + i) ? 'bg-[var(--yellow)] text-[#111]'
                            : 'hover:bg-hover',
                      )}
                    >
                      {hex}
                    </button>
                  ))}
                </span>
                <span className="text-secondary">
                  {[...row.ascii].map((ch, i) => (
                    <span
                      key={i}
                      className={cn(
                        selected === at + i && 'bg-[var(--ink)] text-[var(--paper)]',
                        isMatch(at + i) && 'bg-[var(--yellow)] text-[#111]',
                      )}
                    >
                      {ch}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </ToolLayout>
  );
}


function timestampSuffix(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function BatchImagesLive({ initialFiles = [] }: { initialFiles?: File[] }) {
  const isImage = (f: File) => f.type.startsWith('image/') || /\.(svg|heic|heif|avif)$/i.test(f.name);
  const [files, setFiles] = useState<File[]>(initialFiles.filter(isImage));
  const [format, setFormat] = useState('keep');
  const [quality, setQuality] = useState(85);
  const [resizeMode, setResizeMode] = useState('fit');
  const [longestSide, setLongestSide] = useState(1920);
  const [percent, setPercent] = useState(50);
  const [exactW, setExactW] = useState(1200);
  const [exactH, setExactH] = useState(800);
  const [background, setBackground] = useState('#ffffff');
  const [suffix, setSuffix] = useState('-resized');
  const [supported, setSupported] = useState(new Set(['image/png', 'image/jpeg']));
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [results, setResults] = useState<Array<BatchResult | BatchFailure> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const busy = progress !== null;

  useEffect(() => {
    Promise.all(['image/webp', 'image/avif'].map(async (t) => [t, await canEncode(t)] as const)).then((found) => {
      const set = new Set(['image/png', 'image/jpeg', ...found.filter(([, ok]) => ok).map(([t]) => t)]);
      setSupported(set);
      setFormat((f) => f === 'keep' || set.has(f) ? f : 'image/jpeg');
    });
  }, []);

  const onFiles = (incoming: File[]) => {
    const accepted = incoming.filter(isImage);
    if (accepted.length < incoming.length) {
      toast(`${incoming.length - accepted.length} non-image file${incoming.length - accepted.length === 1 ? '' : 's'} skipped`, 'info');
    }
    setFiles((prev) => [...prev, ...accepted]);
    setResults(null);
  };
  const { open, input } = useFilePicker({ accept: 'image/*,.svg,.heic,.heif,.avif', multiple: true, onFiles });
  const { over, handlers } = useDropTarget(onFiles);

  const options: BatchOptions = {
    format,
    quality: quality / 100,
    background,
    suffix,
    resize: resizeMode === 'fit'
      ? { mode: 'fit', maxW: longestSide, maxH: longestSide }
      : resizeMode === 'scale' ? { mode: 'scale', percent }
        : resizeMode === 'exact' ? { mode: 'exact', w: exactW, h: exactH }
          : { mode: 'none' },
  };

  const processAll = async () => {
    abortRef.current = new AbortController();
    setResults(null);
    try {
      const out = await runBatch(files, options, (p, partial) => {
        setProgress(p);
        setResults([...partial]);
      }, abortRef.current.signal);
      setResults(out);
      const okCount = out.filter((r) => r.ok).length;
      toast(`${okCount} of ${out.length} image${out.length === 1 ? '' : 's'} processed`, okCount === out.length ? 'success' : 'info');
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) toast('Processing stopped unexpectedly', 'error');
    } finally {
      setProgress(null);
    }
  };

  const done = results?.filter((r): r is BatchResult => r.ok) ?? [];
  const inBytes = files.reduce((s, f) => s + f.size, 0);
  const outBytes = done.reduce((s, r) => s + r.result.blob.size, 0);
  const download = async () => {
    if (done.length === 1) return downloadBlob(done[0].result.blob, done[0].name);
    const { buildZip } = await import('../shared/cross-helpers');
    downloadBlob(await buildZip(done.map((r) => ({ name: r.name, data: r.result.blob }))), `images-${timestampSuffix()}.zip`);
  };

  useToolStatus(busy
    ? { text: progress?.label ?? 'Processing…', tone: 'busy' }
    : results
      ? `${done.length} done · ${formatBytes(inBytes)} → ${formatBytes(outBytes)}`
      : `${files.length} image${files.length === 1 ? '' : 's'} · ${formatBytes(inBytes)}`);

  if (!files.length) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        {input}
        <FileDropZone
          onFiles={onFiles}
          multiple
          accept="image/*,.svg,.heic,.heif,.avif"
          title="Drop images to process in bulk"
          hint="Everything is processed on this device. Results download as a ZIP."
          icon={Images}
          className="w-full max-w-xl"
        />
      </div>
    );
  }

  const lossy = format === 'keep' || FORMATS[format].lossy;
  const panel = (
    <>
      <PanelSection title="Output format">
        <SegmentedControl
          label="Output format"
          value={format}
          onChange={setFormat}
          options={[
            { value: 'keep', label: 'Same' },
            { value: 'image/png', label: 'PNG' },
            { value: 'image/jpeg', label: 'JPEG' },
            { value: 'image/webp', label: 'WebP', disabled: !supported.has('image/webp') },
            { value: 'image/avif', label: 'AVIF', disabled: !supported.has('image/avif') },
          ]}
        />
        {!supported.has('image/avif') && <p className="text-2xs text-muted">AVIF encoding isn’t supported by this browser.</p>}
        {lossy && <Slider label="Quality" min={1} max={100} value={quality} onChange={setQuality} format={(v) => `${v}%`} />}
        {(format === 'image/jpeg' || format === 'keep') && (
          <Field label="Background for transparent pixels (JPEG)">
            <ColorInput label="Background" value={background} onChange={setBackground} />
          </Field>
        )}
      </PanelSection>

      <PanelSection title="Resize" defaultOpen collapsible={false}>
        <SegmentedControl
          label="Resize mode"
          value={resizeMode}
          onChange={setResizeMode}
          options={[
            { value: 'none', label: 'None' }, { value: 'fit', label: 'Max size' },
            { value: 'scale', label: 'Percent' }, { value: 'exact', label: 'Exact' },
          ]}
        />
        {resizeMode === 'fit' && (
          <Field label="Longest side (px)">
            {(id) => <NumberInput id={id} value={longestSide} min={16} max={16384} onChange={setLongestSide} suffix="px" />}
          </Field>
        )}
        {resizeMode === 'scale' && <Slider label="Scale" min={1} max={200} value={percent} onChange={setPercent} format={(v) => `${v}%`} />}
        {resizeMode === 'exact' && (
          <div className="flex items-center gap-2">
            <NumberInput aria-label="Width" value={exactW} min={1} max={16384} onChange={setExactW} suffix="px" />
            <span className="text-muted">×</span>
            <NumberInput aria-label="Height" value={exactH} min={1} max={16384} onChange={setExactH} suffix="px" />
          </div>
        )}
        {resizeMode === 'fit' && <p className="text-2xs text-muted">Images smaller than this are not enlarged.</p>}
      </PanelSection>

      <PanelSection title="File names">
        <Field
          label="Suffix"
          hint={files[0] ? `e.g. ${files[0].name.replace(/\.[^.]+$/, '')}${suffix}.${FORMATS[targetFormat(files[0], format)].ext}` : undefined}
        >
          {(id) => <Input id={id} value={suffix} onChange={(e) => setSuffix(e.target.value)} placeholder="-resized" />}
        </Field>
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Settings">
      {input}
      <ToolActions>
        <Button size="sm" variant="ghost" icon={Plus} onClick={open} disabled={busy}>Add</Button>
        {done.length > 0 && !busy
          ? <Button variant="primary" icon={done.length > 1 ? FolderArchive : Download} onClick={() => void download()}>
              {done.length > 1 ? `Download ZIP (${done.length})` : 'Download'}
            </Button>
          : <Button variant="primary" onClick={() => void processAll()} disabled={busy || !files.length}>
              Process {files.length} image{files.length === 1 ? '' : 's'}
            </Button>}
      </ToolActions>

      <div {...handlers} className={cn('flex min-h-full flex-col gap-3 p-3', over && 'ring-2 ring-accent ring-inset')}>
        {busy && <ProgressCard title="Processing images" progress={progress} onCancel={() => abortRef.current?.abort()} className="max-w-none" />}

        {results && !busy && done.length > 0 && (
          <div className="flex items-center gap-4 card-flat px-4 py-3 text-sm">
            <span><b className="tabular-nums">{done.length}</b> processed</span>
            <span className="text-secondary">{formatBytes(inBytes)} → <b className="text-primary">{formatBytes(outBytes)}</b></span>
            <span className={outBytes < inBytes ? 'text-success' : 'text-warning'}>
              {outBytes < inBytes ? `${formatPercent(1 - outBytes / inBytes, 0)} smaller` : `${formatPercent(outBytes / inBytes - 1, 0)} larger`}
            </span>
            <Button size="xs" variant="ghost" className="ml-auto" onClick={() => setResults(null)}>Change settings</Button>
          </div>
        )}

        <ul className="divide-y divide-subtle overflow-hidden rounded-[var(--r-lg)] border border-[var(--edge)]">
          {files.map((file, i) => {
            const res = results?.find((r) => r.file === file);
            return (
              <li key={`${file.name}-${i}`} className="flex items-center gap-3 px-3 py-2 text-sm">
                {res
                  ? res.ok
                    ? <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Done" />
                    : <AlertTriangle className="size-4 shrink-0 text-warning" aria-label="Failed" />
                  : <span className="size-4 shrink-0" />}
                <span className="min-w-0 flex-1 truncate">{file.name}</span>
                {res?.ok
                  ? (
                    <>
                      <span className="font-mono text-2xs text-muted max-sm:hidden">{res.result.width}×{res.result.height}</span>
                      <span className="font-mono text-2xs text-muted tabular-nums">
                        {formatBytes(file.size)} → <span className="text-primary">{formatBytes(res.result.blob.size)}</span>
                      </span>
                      <IconButton icon={Download} label={`Download ${res.name}`} size="xs" onClick={() => downloadBlob(res.result.blob, res.name)} />
                    </>
                  )
                  : res && !res.ok
                    ? <span className="max-w-[50%] truncate text-xs text-warning" title={res.error}>
                        {/heic|decode/i.test(res.error ?? '') || /\.heic$/i.test(file.name) ? 'This browser can’t decode this format' : res.error}
                      </span>
                    : <span className="font-mono text-2xs text-muted tabular-nums">{formatBytes(file.size)}</span>}
                {!busy && <IconButton icon={Trash2} label={`Remove ${file.name}`} size="xs" onClick={() => { setFiles((f) => f.filter((_, idx) => idx !== i)); setResults(null); }} />}
              </li>
            );
          })}
        </ul>
      </div>
    </ToolLayout>
  );
}

export const filesExtraLiveTools: Record<string, ComponentType> = {
  'file-inspector': () => <FileInspectorLive />,
  'file-type-detector': () => <FileInspectorLive />,
  'batch-rename': () => <BatchRenameLive />,
  'duplicate-files': () => <DuplicateFilesLive />,
  'file-compare': () => <FileCompareLive />,
  'hex-viewer': () => <HexViewerLive />,
  'batch-images': () => <BatchImagesLive />,
};
