import { useEffect, useRef, useState, type ComponentType } from 'react';
import { unzlibSync } from 'fflate';
import { Trash2, Type } from 'lucide-react';
import { usePendingFile } from '../shared/ui';
import {
  Button,
  ErrorNotice,
  Field,
  FileDropZone,
  IconButton,
  Input,
  KeyValue,
  PanelSection,
  Slider,
  Tabs,
  ToolLayout,
  formatBytes,
  useFilePicker,
  useToolStatus,
} from '../shared/kit';


export interface FontMeta {
  format: string;
  tables: string[];
  copyright?: string;
  family?: string;
  subfamily?: string;
  fullName?: string;
  version?: string;
  postscriptName?: string;
  manufacturer?: string;
  designer?: string;
  license?: string;
  unitsPerEm?: number;
  glyphCount?: number;
}

const tagAt = (view: DataView, offset: number) =>
  String.fromCharCode(view.getUint8(offset), view.getUint8(offset + 1), view.getUint8(offset + 2), view.getUint8(offset + 3));

function readSfntTables(view: DataView, base = 0): Map<string, DataView> {
  const count = view.getUint16(base + 4);
  const tables = new Map<string, DataView>();
  for (let i = 0; i < count; i++) {
    const rec = base + 12 + 16 * i;
    const offset = view.getUint32(rec + 8);
    const length = view.getUint32(rec + 12);
    if (offset + length <= view.byteLength) tables.set(tagAt(view, rec), new DataView(view.buffer, view.byteOffset + offset, length));
  }
  return tables;
}

function readNameTable(view: DataView): Map<number, string> {
  const names = new Map<number, string>();
  if (view.byteLength < 6) return names;
  const count = view.getUint16(2);
  const stringOffset = view.getUint16(4);
  const entries: Array<{ id: number; rank: number; value: string }> = [];
  for (let i = 0; i < count; i++) {
    const rec = 6 + 12 * i;
    if (rec + 12 > view.byteLength) break;
    const platform = view.getUint16(rec);
    const language = view.getUint16(rec + 4);
    const nameId = view.getUint16(rec + 6);
    const length = view.getUint16(rec + 8);
    const start = stringOffset + view.getUint16(rec + 10);
    if (start + length > view.byteLength) continue;
    let value: string;
    let rank: number;
    if (platform === 3 || platform === 0) {
      value = '';
      for (let j = 0; j + 1 < length; j += 2) value += String.fromCharCode(view.getUint16(start + j));
      rank = platform === 3 && language === 1033 ? 0 : 1;
    } else if (platform === 1) {
      value = String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + start, length));
      rank = 2;
    } else continue;
    entries.push({ id: nameId, rank, value: value.replace(/\0/g, '').trim() });
  }
  entries.sort((a, b) => a.rank - b.rank);
  for (const entry of entries) if (!names.has(entry.id) && entry.value) names.set(entry.id, entry.value);
  return names;
}

export function readFontMeta(buffer: ArrayBuffer): FontMeta {
  const view = new DataView(buffer);
  if (view.byteLength < 12) return { format: 'Unknown', tables: [] };
  const magic = tagAt(view, 0);
  let format: string;
  let tables: Map<string, DataView>;
  if (magic === 'wOF2') return { format: 'WOFF2', tables: [] };
  if (magic === 'wOFF') {
    format = 'WOFF';
    tables = new Map();
    const count = view.getUint16(12);
    for (let i = 0; i < count; i++) {
      const rec = 44 + 20 * i;
      const tag = tagAt(view, rec);
      const offset = view.getUint32(rec + 4);
      const compLength = view.getUint32(rec + 8);
      const origLength = view.getUint32(rec + 12);
      if (!['name', 'head', 'maxp'].includes(tag)) {
        tables.set(tag, new DataView(new ArrayBuffer(0)));
        continue;
      }
      const raw = new Uint8Array(view.buffer, view.byteOffset + offset, compLength);
      const data = compLength < origLength ? unzlibSync(raw) : raw;
      tables.set(tag, new DataView(data.buffer, data.byteOffset, data.byteLength));
    }
  } else if (magic === 'ttcf') {
    format = 'Collection';
    tables = readSfntTables(view, view.getUint32(12));
  } else if (magic === 'OTTO') {
    format = 'OpenType';
    tables = readSfntTables(view);
  } else {
    if (view.getUint32(0) !== 65536 && magic !== 'true') return { format: 'Unknown', tables: [] };
    format = 'TrueType';
    tables = readSfntTables(view);
  }
  const meta: FontMeta = { format, tables: [...tables.keys()].sort() };
  const nameTable = tables.get('name');
  if (nameTable) {
    const names = readNameTable(nameTable);
    meta.copyright = names.get(0);
    meta.family = names.get(16) ?? names.get(1);
    meta.subfamily = names.get(17) ?? names.get(2);
    meta.fullName = names.get(4);
    meta.version = names.get(5);
    meta.postscriptName = names.get(6);
    meta.manufacturer = names.get(8);
    meta.designer = names.get(9);
    meta.license = names.get(13);
  }
  const head = tables.get('head');
  if (head && head.byteLength >= 20) meta.unitsPerEm = head.getUint16(18);
  const maxp = tables.get('maxp');
  if (maxp && maxp.byteLength >= 6) meta.glyphCount = maxp.getUint16(4);
  return meta;
}

const WATERFALL_SIZES = [12, 14, 16, 20, 24, 32, 40, 48, 64, 80];
const GLYPHS = [
  ...`ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!?&@#$%*()[]{}<>/\\|+-=_.,:;'"\u201C\u201D\u2018\u2019\u20AC\u00A3\u00A5\u00A9\u00AE\u2122\u00B0\u00A7\u00B6\u2022\u2026\u2013\u2014`,
];

let fontCounter = 0;

interface LoadedFont {
  id: string;
  file: File;
  family: string;
  face: FontFace;
  meta: FontMeta;
}

function FontInspectorTool() {
  const [fonts, setFonts] = useState<LoadedFont[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [text, setText] = useState('Sphinx of black quartz, judge my vow.');
  const [size, setSize] = useState(48);
  const [mode, setMode] = useState('specimen');
  const [error, setError] = useState<{ title: string; reason?: string; action?: string } | null>(null);
  const fontsRef = useRef(fonts);
  fontsRef.current = fonts;

  const loadFiles = async (files: File[]) => {
    setError(null);
    for (const file of files) {
      try {
        const buffer = await file.arrayBuffer();
        const meta = readFontMeta(buffer);
        const family = `local-font-${++fontCounter}`;
        const face = new FontFace(family, buffer);
        await face.load();
        document.fonts.add(face);
        const entry: LoadedFont = { id: family, file, family, face, meta };
        setFonts((prev) => [...prev, entry]);
        setActiveId(family);
      } catch {
        setError({
          title: `\u201C${file.name}\u201D could not be loaded as a font.`,
          reason: "The file may be damaged, or its format isn't supported by this browser.",
          action: 'Try a TTF, OTF, WOFF or WOFF2 file.',
        });
      }
    }
  };

  const { open, input } = useFilePicker({ accept: '.ttf,.otf,.woff,.woff2,.ttc', multiple: true, onFiles: (files) => void loadFiles(files) });
  const pending = useRef(false);
  usePendingFile((file) => {
    if (pending.current) return;
    pending.current = true;
    void loadFiles([file]);
  });
  useEffect(
    () => () => {
      fontsRef.current.forEach((entry) => document.fonts.delete(entry.face));
    },
    [],
  );

  const active = fonts.find((entry) => entry.id === activeId) ?? fonts[0];
  useToolStatus(active ? `${active.meta.fullName ?? active.file.name} · ${active.meta.format}` : 'Drop font files to preview');

  if (!fonts.length) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
        <FileDropZone
          onFiles={(files) => void loadFiles(files)}
          multiple
          accept=".ttf,.otf,.woff,.woff2,.ttc"
          title="Drop font files"
          hint="TTF, OTF, WOFF, WOFF2, loaded into this page only, never installed"
          icon={Type}
          className="w-full max-w-xl"
        />
        {error && <ErrorNotice error={error} className="w-full max-w-xl" onDismiss={() => setError(null)} />}
      </div>
    );
  }

  const meta = active.meta;
  const panel = (
    <>
      <PanelSection
        title="Fonts"
        actions={
          <Button size="xs" variant="ghost" onClick={open}>
            Add
          </Button>
        }
      >
        {input}
        <ul className="flex flex-col gap-0.5">
          {fonts.map((entry) => (
            <li key={entry.id} className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setActiveId(entry.id)}
                className={`min-w-0 flex-1 truncate rounded-md px-2 py-1 text-left text-sm ${entry.id === active.id ? 'bg-active text-primary' : 'text-secondary hover:bg-hover'}`}
                style={{ fontFamily: entry.family }}
              >
                {entry.meta.fullName ?? entry.file.name}
              </button>
              <IconButton
                icon={Trash2}
                label="Remove font"
                size="xs"
                onClick={() => {
                  document.fonts.delete(entry.face);
                  setFonts((prev) => prev.filter((item) => item.id !== entry.id));
                }}
              />
            </li>
          ))}
        </ul>
      </PanelSection>
      <PanelSection title="Metadata">
        <dl>
          <KeyValue k="Family" v={meta.family ?? '-'} />
          <KeyValue k="Style" v={meta.subfamily ?? '-'} />
          <KeyValue k="Format" v={meta.format} />
          <KeyValue k="Version" v={meta.version ?? '-'} />
          <KeyValue k="Glyphs" v={meta.glyphCount?.toLocaleString() ?? '-'} />
          <KeyValue k="Units/em" v={meta.unitsPerEm ?? '-'} />
          <KeyValue k="Designer" v={meta.designer ?? meta.manufacturer ?? '-'} />
          <KeyValue k="File" v={`${active.file.name} · ${formatBytes(active.file.size)}`} />
        </dl>
        {meta.format === 'WOFF2' && <p className="text-2xs text-muted">WOFF2 metadata is compressed; the font itself renders normally.</p>}
        {meta.license && <p className="line-clamp-4 text-2xs text-muted">{meta.license}</p>}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panel} panelTitle="Font" panelWidth={300}>
      <div className="flex flex-col gap-4 p-4">
        {error && <ErrorNotice error={error} onDismiss={() => setError(null)} />}
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Preview text" className="min-w-[240px] flex-1">
            {(id) => <Input id={id} value={text} onChange={(event) => setText(event.target.value)} />}
          </Field>
          <Slider label="Size" min={8} max={160} value={size} onChange={setSize} format={(value) => `${value}px`} className="w-48" />
        </div>
        <Tabs
          label="Preview mode"
          value={mode}
          onChange={setMode}
          className="border-b border-[var(--edge)]"
          items={[
            { value: 'specimen', label: 'Specimen' },
            { value: 'waterfall', label: 'Waterfall' },
            { value: 'glyphs', label: 'Glyphs' },
          ]}
        />
        <div style={{ fontFamily: `${active.family}, var(--font-sans)` }} className="text-primary">
          {mode === 'specimen' && (
            <div className="flex flex-col gap-6">
              <p style={{ fontSize: size, lineHeight: 1.15 }} className="break-words">
                {text}
              </p>
              <p style={{ fontSize: Math.max(12, size / 3), lineHeight: 1.6 }} className="max-w-[70ch] text-secondary">
                Typography is the craft of endowing human language with a durable visual form. Every glyph here is rendered by your browser from the local file, the font never leaves this device.
              </p>
            </div>
          )}
          {mode === 'waterfall' && (
            <ul className="flex flex-col gap-3">
              {WATERFALL_SIZES.map((px) => (
                <li key={px} className="flex items-baseline gap-4 border-b border-subtle pb-3">
                  <span className="w-10 shrink-0 font-mono text-2xs text-muted" style={{ fontFamily: 'var(--font-mono)' }}>
                    {px}px
                  </span>
                  <span className="truncate" style={{ fontSize: px }}>
                    {text}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {mode === 'glyphs' && (
            <ul className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1.5">
              {GLYPHS.map((char, i) => (
                <li key={i} className="flex aspect-square flex-col items-center justify-center rounded-md border border-subtle bg-panel">
                  <span className="text-3xl leading-none">{char}</span>
                  <span className="mt-1 font-mono text-[9px] text-muted" style={{ fontFamily: 'var(--font-mono)' }}>
                    U+{char.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </ToolLayout>
  );
}

export const fontLiveTools: Record<string, ComponentType> = {
  'font-inspector': FontInspectorTool,
};
