import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  Archive,
  Download,
  File as FileIcon,
  FolderDown,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Lock,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { unzipSync, zipSync } from 'fflate';
import { usePendingFile } from '../shared/ui';
import {
  Badge,
  Button,
  ErrorNotice,
  Field,
  FileDropZone,
  IconButton,
  Input,
  MiniTable,
  SegmentedControl,
  Tabs,
  ToolActions,
  ToolPage,
  baseName,
  cn,
  downloadBlob,
  filesFromDataTransfer,
  formatBytes,
  formatPercent,
  sanitizeFilename,
  toast,
  useDropTarget,
  useFilePicker,
  useToolStatus,
  type PathedFile,
} from '../shared/kit';


const CHART_COLORS = ['#4D6FFF', '#FF6B5E', '#B8F34A', '#B8A7FF', '#FFD84D', '#FF8FC7', '#5CE1A3', '#FF9F43', '#46D4E6', '#E35BFF'];

const pathedFromFiles = (files: File[]): PathedFile[] => files.map((file) => ({ file, path: file.webkitRelativePath || file.name }));

function typeGroup(file: File): string {
  const type = file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (type.startsWith('image/')) return 'Images';
  if (type.startsWith('video/')) return 'Video';
  if (type.startsWith('audio/')) return 'Audio';
  if (type === 'application/pdf') return 'PDF';
  if (/^(zip|rar|7z|gz|tar|bz2|xz|tgz)$/.test(ext)) return 'Archives';
  if (/^(docx?|xlsx?|pptx?|odt|ods|odp|rtf|pages|numbers|key|epub)$/.test(ext)) return 'Documents';
  if (/^(js|ts|tsx|jsx|py|rb|go|rs|java|c|cpp|h|cs|php|swift|kt|sh|css|scss|html|vue|svelte)$/.test(ext)) return 'Code';
  if (/^(json|csv|tsv|xml|yaml|yml|sql|parquet|db|sqlite)$/.test(ext)) return 'Data';
  if (type.startsWith('text/') || /^(txt|md|log)$/.test(ext)) return 'Text';
  if (/^(ttf|otf|woff2?)$/.test(ext)) return 'Fonts';
  return 'Other';
}

function FolderInspectorTool({ defaultView = 'largest' }: { defaultView?: 'largest' | 'types' | 'folders' }) {
  const [files, setFiles] = useState<PathedFile[]>([]);
  const [view, setView] = useState<'largest' | 'types' | 'folders'>(defaultView);
  const pending = useRef(false);
  usePendingFile((file) => {
    if (pending.current) return;
    pending.current = true;
    setFiles(pathedFromFiles([file]));
  });

  const total = files.reduce((sum, entry) => sum + entry.file.size, 0);
  const groups = useMemo(() => {
    const map = new Map<string, { size: number; count: number }>();
    const groupKey = (entry: PathedFile) =>
      view === 'folders'
        ? entry.path.includes('/')
          ? entry.path.split('/').slice(0, Math.min(2, entry.path.split('/').length - 1)).join('/')
          : '(top level)'
        : typeGroup(entry.file);
    for (const entry of files) {
      const key = groupKey(entry);
      const prev = map.get(key) ?? { size: 0, count: 0 };
      prev.size += entry.file.size;
      prev.count++;
      map.set(key, prev);
    }
    return [...map].sort((a, b) => b[1].size - a[1].size);
  }, [files, view]);
  const largest = useMemo(() => [...files].sort((a, b) => b.file.size - a.file.size).slice(0, 200), [files]);

  useToolStatus(files.length ? `${files.length.toLocaleString()} files · ${formatBytes(total)}` : 'Drop files or a folder');

  if (!files.length) {
    return (
      <ToolPage>
        <FileDropZone
          onFiles={(list) => setFiles(list.map((file) => ({ file, path: file.name })))}
          onPathed={setFiles}
          folders
          multiple
          title="Drop a folder"
          hint="See which files and file types take up the most space. Files are only measured, never read or uploaded."
          icon={HardDrive}
        />
      </ToolPage>
    );
  }

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={() => setFiles([])}>
          Clear
        </Button>
      </ToolActions>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="card card-accent p-5">
          <span className="label">Total size</span>
          <p className="mt-1 font-mono text-[34px] font-black">{formatBytes(total)}</p>
        </div>
        <div className="card p-5">
          <span className="label">Files</span>
          <p className="mt-1 font-mono text-[34px] font-black">{files.length.toLocaleString()}</p>
        </div>
        <div className="card p-5">
          <span className="label">Largest file</span>
          <p className="mt-1 truncate font-mono text-[20px] font-bold">{formatBytes(largest[0]?.file.size ?? 0)}</p>
          <p className="truncate text-xs text-secondary">{largest[0]?.path}</p>
        </div>
      </div>
      <SegmentedControl
        label="Group by"
        value={view}
        onChange={setView}
        options={[
          { value: 'largest', label: 'Largest files' },
          { value: 'types', label: 'By type' },
          { value: 'folders', label: 'By folder' },
        ]}
      />
      {view === 'largest' ? (
        <MiniTable
          caption="Largest files"
          columns={['File', 'Size', 'Share']}
          numeric={[1, 2]}
          rows={largest.map((entry) => [
            <span key="p" className="font-mono text-xs break-all">
              {entry.path}
            </span>,
            formatBytes(entry.file.size),
            formatPercent(total ? entry.file.size / total : 0, 1),
          ])}
          maxHeight={560}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="card flex flex-col gap-2 p-5" aria-hidden="true">
            <div className="flex h-10 overflow-hidden border border-[var(--edge)]">
              {groups.map(([name, info], i) => (
                <div
                  key={name}
                  title={`${name}: ${formatBytes(info.size)}`}
                  style={{ width: `${(info.size / (total || 1)) * 100}%`, background: CHART_COLORS[i % CHART_COLORS.length] }}
                  className="border-r-2 border-[var(--edge)] last:border-r-0"
                />
              ))}
            </div>
            <ul className="mt-2 flex flex-col gap-1.5 text-sm">
              {groups.slice(0, 12).map(([name, info], i) => (
                <li key={name} className="flex items-center gap-2">
                  <span className="size-3 shrink-0 border border-[var(--edge)]" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  <span className="min-w-0 flex-1 truncate">{name}</span>
                  <span className="font-mono text-xs tabular-nums">{formatBytes(info.size)}</span>
                </li>
              ))}
            </ul>
          </div>
          <MiniTable
            caption="Groups"
            columns={[view === 'types' ? 'Type' : 'Folder', 'Files', 'Size', 'Share']}
            numeric={[1, 2, 3]}
            rows={groups.map(([name, info]) => [name, info.count.toLocaleString(), formatBytes(info.size), formatPercent(total ? info.size / total : 0, 1)])}
          />
        </div>
      )}
    </ToolPage>
  );
}


const ZIP_METHODS: Record<number, string> = { 0: 'Stored', 8: 'Deflate', 9: 'Deflate64', 12: 'BZIP2', 14: 'LZMA', 93: 'Zstandard', 99: 'AES' };
const ZIP_ERROR = {
  title: 'THIS ARCHIVE COULD NOT BE OPENED.',
  reason: 'It may be corrupted, encrypted, or use a compression method browsers cannot decode.',
  action: 'Try re-creating the archive with standard ZIP compression.',
};

interface ZipEntry {
  name: string;
  compressedSize: number;
  size: number;
  method: number;
  encrypted: boolean;
  isDirectory: boolean;
  modified: Date | null;
}

export function readZipDirectory(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error('No ZIP directory found, the file may be truncated or not a ZIP archive.');
  let count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  if (count === 65535 || offset === 0xffffffff) {
    const loc = eocd - 20;
    if (loc >= 0 && view.getUint32(loc, true) === 0x07064b50) {
      const z64 = Number(view.getBigUint64(loc + 8, true));
      if (view.getUint32(z64, true) === 0x06064b50) {
        count = Number(view.getBigUint64(z64 + 32, true));
        offset = Number(view.getBigUint64(z64 + 48, true));
      }
    }
  }
  const entries: ZipEntry[] = [];
  const utf8 = new TextDecoder();
  const latin = new TextDecoder('latin1');
  let p = offset;
  for (let n = 0; n < count; n++) {
    if (p + 46 > bytes.length || view.getUint32(p, true) !== 0x02014b50) throw new Error('The ZIP directory is damaged.');
    const flags = view.getUint16(p + 8, true);
    const method = view.getUint16(p + 10, true);
    const time = view.getUint16(p + 12, true);
    const date = view.getUint16(p + 14, true);
    let compressedSize = view.getUint32(p + 20, true);
    let size = view.getUint32(p + 24, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const nameBytes = bytes.subarray(p + 46, p + 46 + nameLen);
    const name = (flags & 2048 ? utf8 : latin).decode(nameBytes);
    let ep = p + 46 + nameLen;
    const extraEnd = ep + extraLen;
    while (ep + 4 <= extraEnd) {
      const id = view.getUint16(ep, true);
      const len = view.getUint16(ep + 2, true);
      if (id === 1) {
        let q = ep + 4;
        if (size === 0xffffffff) {
          size = Number(view.getBigUint64(q, true));
          q += 8;
        }
        if (compressedSize === 0xffffffff) compressedSize = Number(view.getBigUint64(q, true));
      }
      ep += 4 + len;
    }
    let modified: Date | null = null;
    if (date) {
      const d = new Date(1980 + (date >> 9), ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2);
      modified = Number.isNaN(d.getTime()) ? null : d;
    }
    entries.push({ name, compressedSize, size, method, encrypted: (flags & 1) === 1, isDirectory: name.endsWith('/'), modified });
    p = extraEnd + commentLen;
  }
  return entries;
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function mimeForName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const map: Record<string, string> = {
    txt: 'text/plain', md: 'text/markdown', html: 'text/html', htm: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json',
    xml: 'application/xml', csv: 'text/csv', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
    webp: 'image/webp', pdf: 'application/pdf', zip: 'application/zip', mp3: 'audio/mpeg', mp4: 'video/mp4',
  };
  return map[ext] ?? 'application/octet-stream';
}

function ProgressCard({ title, progress, onCancel, className }: { title: string; progress: { done: number; total: number; label?: string } | null; onCancel?: () => void; className?: string }) {
  const ratio = progress && progress.total > 0 ? progress.done / progress.total : null;
  const pct = ratio === null ? null : Math.round(100 * Math.min(1, Math.max(0, ratio)));
  return (
    <div className={cn('card w-full max-w-sm p-4', className)} aria-live="polite">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <span className="text-sm font-black tracking-tight text-primary uppercase">{title}</span>
        {pct !== null && <span className="font-mono text-sm font-bold text-primary tabular-nums">{pct}%</span>}
      </div>
      <div role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct ?? undefined} className="relative h-3.5 w-full overflow-hidden rounded-[3px] border border-[var(--edge)] bg-[var(--field)]">
        <div
          className={cn('stripes absolute inset-y-0 left-0 border-r-2 border-[var(--edge)] bg-[var(--cat)] transition-[width] duration-150', pct === null && 'w-1/3 animate-pulse')}
          style={pct === null ? undefined : { width: `${pct}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="truncate text-xs font-medium text-secondary">
          {progress?.label ?? (progress && progress.total > 1 ? `${progress.done} / ${progress.total}` : 'Working…')}
        </span>
        {onCancel && (
          <Button size="xs" variant="ghost" icon={X} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

async function buildZip(files: Array<{ name: string; data: Blob | Uint8Array }>): Promise<Blob> {
  const input: Record<string, Uint8Array> = {};
  for (const f of files) {
    input[f.name] = f.data instanceof Uint8Array ? f.data : new Uint8Array(await f.data.arrayBuffer());
  }
  return new Blob([zipSync(input, { level: 0 }) as BlobPart], { type: 'application/zip' });
}

function ZipExtractView({ file, onClose }: { file: File; onClose: () => void }) {
  const [entries, setEntries] = useState<ZipEntry[] | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [error, setError] = useState<{ title: string; reason?: string; action?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const canFolder = 'showDirectoryPicker' in window;

  useEffect(() => {
    let active = true;
    setEntries(null);
    file
      .arrayBuffer()
      .then((buf) => {
        const list = readZipDirectory(new Uint8Array(buf));
        if (!active) return;
        setEntries(list);
        setSelected(new Set(list.filter((e) => !e.isDirectory && !e.encrypted).map((e) => e.name)));
      })
      .catch((err: unknown) => {
        if (active) setError({ ...ZIP_ERROR, reason: (err as Error).message || ZIP_ERROR.reason });
      });
    return () => {
      active = false;
    };
  }, [file]);

  const files = useMemo(() => (entries ?? []).filter((e) => !e.isDirectory), [entries]);
  const visible = useMemo(() => files.filter((e) => !filter || e.name.toLowerCase().includes(filter.toLowerCase())), [files, filter]);
  const totalSize = files.reduce((sum, e) => sum + e.size, 0);
  const selectedSize = files.filter((e) => selected.has(e.name)).reduce((sum, e) => sum + e.size, 0);
  const encryptedCount = files.filter((e) => e.encrypted).length;
  const oddMethodCount = files.filter((e) => e.method !== 0 && e.method !== 8).length;

  useToolStatus(busy ? { text: 'Extracting…', tone: 'busy' } : entries ? `${files.length} files · ${formatBytes(totalSize)} uncompressed · ${selected.size} selected` : 'Reading archive…');

  const extract = async (mode: 'folder' | 'zip' | 'download') => {
    const names = [...selected];
    if (!names.length) return;
    let dir: FileSystemDirectoryHandle | null = null;
    if (mode === 'folder') {
      try {
        const picker = (window as unknown as { showDirectoryPicker: (opts: { mode: string }) => Promise<FileSystemDirectoryHandle> }).showDirectoryPicker;
        dir = await picker({ mode: 'readwrite' });
      } catch {
        return;
      }
    }
    setBusy(true);
    setError(null);
    abortRef.current = new AbortController();
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const wanted = new Set(names);
      const out = unzipSync(bytes, { filter: (f) => wanted.has(f.name) });
      const result = names.filter((n) => out[n]).map((name) => ({ name, bytes: out[name] }));
      if (mode === 'folder' && dir) {
        for (const item of result) {
          const parts = item.name.replace(/\\/g, '/').split('/').filter(Boolean);
          let handle: FileSystemDirectoryHandle = dir;
          for (const part of parts.slice(0, -1)) handle = await handle.getDirectoryHandle(part, { create: true });
          const fh = await handle.getFileHandle(parts[parts.length - 1], { create: true });
          const writable = await (fh as unknown as { createWritable: () => Promise<WritableStream & { write: (d: Uint8Array) => Promise<void>; close: () => Promise<void> }> }).createWritable();
          await writable.write(item.bytes);
          await writable.close();
        }
        toast(`Saved ${result.length} file${result.length === 1 ? '' : 's'} to the folder`);
      } else if (mode === 'zip') {
        downloadBlob(await buildZip(result.map((r) => ({ name: r.name, data: r.bytes }))), `${baseName(file.name)}-selection.zip`);
      } else {
        for (const item of result.slice(0, 20)) {
          downloadBlob(new Blob([item.bytes as BlobPart], { type: mimeForName(item.name) }), item.name.split('/').pop() || 'file');
        }
        if (result.length > 20) toast('Only the first 20 files were downloaded. Use “Save to folder” or “Download as ZIP” for more.', 'info');
      }
    } catch (err) {
      setError({ ...ZIP_ERROR, reason: (err as Error).message || ZIP_ERROR.reason });
    } finally {
      setBusy(false);
    }
  };

  const allVisibleSelected = visible.length > 0 && visible.every((e) => selected.has(e.name));

  return (
    <div className="flex flex-col gap-3">
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={onClose}>
          Close
        </Button>
        {canFolder && (
          <Button size="sm" icon={FolderDown} disabled={!selected.size || busy} onClick={() => void extract('folder')}>
            Save to folder
          </Button>
        )}
        <Button size="sm" variant={canFolder ? 'ghost' : 'secondary'} icon={Archive} disabled={!selected.size || busy} onClick={() => void extract('zip')}>
          As ZIP
        </Button>
        <Button variant="primary" icon={Download} disabled={!selected.size || busy} onClick={() => void extract('download')}>
          Extract {selected.size ? `(${selected.size})` : ''}
        </Button>
      </ToolActions>
      <div className="flex flex-wrap items-center gap-3">
        <Archive className="size-4 text-muted" aria-hidden="true" />
        <span className="font-medium">{file.name}</span>
        <span className="text-xs text-muted">
          {formatBytes(file.size)} compressed
          {totalSize > 0 && ` · ${formatBytes(totalSize)} uncompressed (${formatPercent(1 - file.size / totalSize, 0)} saved)`}
        </span>
      </div>
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      {encryptedCount > 0 && (
        <p className="text-xs text-warning">
          {encryptedCount} encrypted file{encryptedCount === 1 ? '' : 's'} can’t be extracted in the browser.
        </p>
      )}
      {oddMethodCount > 0 && (
        <p className="text-xs text-warning">
          {oddMethodCount} file{oddMethodCount === 1 ? ' uses' : 's use'} a compression method browsers can’t decode.
        </p>
      )}
      {busy && <ProgressCard title="Extracting" progress={null} onCancel={() => abortRef.current?.abort()} />}
      {entries && (
        <>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
              <Input aria-label="Filter files" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by name" className="pl-7" />
            </div>
            <span className="text-xs text-muted">{formatBytes(selectedSize)} selected</span>
          </div>
          <div className="overflow-hidden rounded-[var(--r-lg)] border border-[var(--edge)]">
            <table className="w-full text-sm">
              <thead className="bg-elevated text-left text-2xs tracking-wider text-muted uppercase">
                <tr>
                  <th className="w-8 px-3 py-2">
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={allVisibleSelected}
                      onChange={(e) =>
                        setSelected((prev) => {
                          const next = new Set(prev);
                          visible.forEach((entry) => {
                            if (e.target.checked && !entry.encrypted) next.add(entry.name);
                            else next.delete(entry.name);
                          });
                          return next;
                        })
                      }
                      className="accent-[var(--accent)]"
                    />
                  </th>
                  <th className="px-2 py-2 font-medium">Name</th>
                  <th className="px-2 py-2 text-right font-medium max-sm:hidden">Size</th>
                  <th className="px-2 py-2 text-right font-medium max-md:hidden">Compressed</th>
                  <th className="px-2 py-2 font-medium max-md:hidden">Method</th>
                  <th className="px-3 py-2 font-medium max-lg:hidden">Modified</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-subtle">
                {visible.slice(0, 2000).map((entry) => (
                  <tr key={entry.name} className={cn('hover:bg-hover/50', selected.has(entry.name) && 'bg-accent-muted/40')}>
                    <td className="px-3 py-1.5">
                      <input
                        type="checkbox"
                        aria-label={`Select ${entry.name}`}
                        disabled={entry.encrypted}
                        checked={selected.has(entry.name)}
                        onChange={(e) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (e.target.checked) next.add(entry.name);
                            else next.delete(entry.name);
                            return next;
                          })
                        }
                        className="accent-[var(--accent)]"
                      />
                    </td>
                    <td className="max-w-0 truncate px-2 py-1.5 font-mono text-xs">
                      <FileIcon className="mr-1.5 inline size-3 text-muted" aria-hidden="true" />
                      <span className="text-muted">{entry.name.includes('/') ? entry.name.slice(0, entry.name.lastIndexOf('/') + 1) : ''}</span>
                      <span className="text-primary">{entry.name.split('/').pop()}</span>
                      {entry.encrypted && <Lock className="ml-1.5 inline size-3 text-warning" aria-label="Encrypted" />}
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono text-xs text-secondary tabular-nums max-sm:hidden">{formatBytes(entry.size)}</td>
                    <td className="px-2 py-1.5 text-right font-mono text-xs text-muted tabular-nums max-md:hidden">{formatBytes(entry.compressedSize)}</td>
                    <td className="px-2 py-1.5 text-xs text-muted max-md:hidden">{ZIP_METHODS[entry.method] ?? `#${entry.method}`}</td>
                    <td className="px-3 py-1.5 text-xs text-muted max-lg:hidden">{entry.modified ? formatDate(entry.modified.getTime()) : '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {visible.length > 2000 && (
              <p className="px-3 py-2 text-xs text-muted">Showing 2,000 of {visible.length.toLocaleString()} files. Use the filter to narrow down.</p>
            )}
            {visible.length === 0 && <p className="px-3 py-6 text-center text-sm text-muted">No files match.</p>}
          </div>
        </>
      )}
    </div>
  );
}

function ZipCreateView({ initialFiles }: { initialFiles: PathedFile[] }) {
  const [files, setFiles] = useState<PathedFile[]>(initialFiles);
  const [name, setName] = useState('archive');
  const [level, setLevel] = useState('6');
  const [progress, setProgress] = useState<{ done: number; total: number; label?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ title: string; reason?: string; action?: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const add = (next: PathedFile[]) => setFiles((prev) => [...prev, ...next]);
  const { open, input } = useFilePicker({ multiple: true, onFiles: (list) => add(pathedFromFiles(list)) });
  const total = files.reduce((sum, entry) => sum + entry.file.size, 0);

  useToolStatus(busy ? { text: 'Creating archive…', tone: 'busy' } : `${files.length} file${files.length === 1 ? '' : 's'} · ${formatBytes(total)}`);

  const create = async () => {
    setBusy(true);
    setError(null);
    abortRef.current = new AbortController();
    try {
      const input: Record<string, Uint8Array> = {};
      for (let i = 0; i < files.length; i++) {
        setProgress({ done: i, total: files.length, label: `${i} / ${files.length}` });
        input[files[i].path] = new Uint8Array(await files[i].file.arrayBuffer());
      }
      const out = zipSync(input, { level: Number(level) as 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 });
      downloadBlob(new Blob([out as BlobPart], { type: 'application/zip' }), `${sanitizeFilename(name || 'archive')}.zip`);
      toast(`Created ${formatBytes(out.byteLength)} archive`);
    } catch {
      setError({
        title: 'The archive could not be created.',
        reason: 'A file may have become unreadable, or the archive was too large for this tab’s memory.',
        action: 'Try fewer or smaller files.',
      });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div
      className={cn('flex flex-col gap-3 rounded-lg', dragging && 'ring-2 ring-accent')}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        void filesFromDataTransfer(e.dataTransfer).then(add);
      }}
    >
      <ToolActions>
        <Button variant="primary" icon={Archive} disabled={!files.length || busy} onClick={() => void create()}>
          Create ZIP
        </Button>
      </ToolActions>
      {input}
      <input
        ref={folderRef}
        type="file"
        className="hidden"
        multiple
        {...({ webkitdirectory: '' } as Record<string, string>)}
        onChange={(e) => {
          add(pathedFromFiles(Array.from(e.target.files ?? [])));
          e.target.value = '';
        }}
      />
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Archive name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} className="w-56" />}</Field>
        <Field label="Compression">
          <SegmentedControl
            label="Compression"
            value={level}
            onChange={setLevel}
            options={[
              { value: '0', label: 'Store' },
              { value: '1', label: 'Fast' },
              { value: '6', label: 'Balanced' },
              { value: '9', label: 'Smallest' },
            ]}
          />
        </Field>
        <div className="ml-auto flex gap-2">
          <Button icon={Plus} onClick={open}>
            Add files
          </Button>
          <Button icon={FolderPlus} onClick={() => folderRef.current?.click()}>
            Add folder
          </Button>
        </div>
      </div>
      {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
      {busy && <ProgressCard title="Creating archive" progress={progress} onCancel={() => abortRef.current?.abort()} />}
      {files.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[var(--r-sm)] border border-dashed border-[var(--ink)] py-14 text-center">
          <FolderOpen className="size-6 text-muted" strokeWidth={1.5} aria-hidden="true" />
          <p className="text-sm text-primary">Drop files or folders here</p>
          <p className="text-xs text-muted">Folder structure is preserved inside the archive.</p>
        </div>
      ) : (
        <ul className="divide-y divide-subtle overflow-hidden rounded-[var(--r-lg)] border border-[var(--edge)]">
          {files.slice(0, 1000).map((entry, i) => (
            <li key={`${entry.path}-${i}`} className="flex items-center gap-3 px-3 py-1.5">
              <FileIcon className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-primary">{entry.path}</span>
              <span className="font-mono text-2xs text-muted tabular-nums">{formatBytes(entry.file.size)}</span>
              <IconButton icon={Trash2} label={`Remove ${entry.path}`} size="xs" onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))} />
            </li>
          ))}
          {files.length > 1000 && <li className="px-3 py-2 text-xs text-muted">and {files.length - 1000} more…</li>}
        </ul>
      )}
    </div>
  );
}

function ReadyStatus() {
  useToolStatus('Ready');
  return null;
}

function ZipBrowserTool({ initialTab = 'extract' }: { initialTab?: 'extract' | 'create' }) {
  const [files, setFiles] = useState<PathedFile[]>([]);
  const [tab, setTab] = useState<'extract' | 'create'>(initialTab);
  const [zipFile, setZipFile] = useState<File | null>(null);
  const pending = useRef(false);
  usePendingFile((file) => {
    if (pending.current) return;
    pending.current = true;
    if (/\.zip$/i.test(file.name)) {
      setZipFile(file);
      setTab('extract');
    } else {
      setFiles((prev) => [...prev, { file, path: file.webkitRelativePath || file.name }]);
      setTab('create');
    }
  });
  const { open, input } = useFilePicker({ accept: '.zip,application/zip', onFiles: (list) => setZipFile(list[0]) });
  const { over, handlers } = useDropTarget((list) => setZipFile(list[0]), tab === 'extract' && !zipFile);

  return (
    <ToolPage wide>
      <Tabs
        label="Mode"
        value={tab}
        onChange={(value) => setTab(value as 'extract' | 'create')}
        items={[
          { value: 'extract', label: 'Extract' },
          { value: 'create', label: 'Create' },
        ]}
      />
      {tab === 'extract' &&
        (zipFile ? (
          <ZipExtractView file={zipFile} onClose={() => setZipFile(null)} />
        ) : (
          <div
            {...handlers}
            className={cn(
              'flex flex-col items-center gap-3 rounded-[var(--r-sm)] border border-dashed py-16 text-center',
              over ? 'border-accent bg-accent-muted' : 'border-[var(--ink)]',
            )}
          >
            <ReadyStatus />
            {input}
            <Archive className="size-6 text-muted" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-md font-medium">Drop a ZIP archive</p>
            <p className="text-xs text-muted">Contents are listed instantly; only the files you choose are decompressed.</p>
            <Button onClick={open}>Choose a ZIP</Button>
            <Badge>Processed locally</Badge>
          </div>
        ))}
      {tab === 'create' && <ZipCreateView initialFiles={files} />}
    </ToolPage>
  );
}

export const filesLiveTools: Record<string, ComponentType> = {
  'folder-inspector': () => <FolderInspectorTool defaultView="types" />,
  'file-size-analyzer': () => <FolderInspectorTool defaultView="largest" />,
  'zip-browser': () => <ZipBrowserTool initialTab="extract" />,
  'zip-tool': () => <ZipBrowserTool initialTab="extract" />,
  'zip-create': () => <ZipBrowserTool initialTab="create" />,
};
