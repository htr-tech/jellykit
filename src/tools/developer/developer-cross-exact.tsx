import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import {
  ArrowDownUp, ArrowLeftRight, Check, Dices, Download, FileArchive, FileUp, Image as ImageIcon,
  Lock, LockOpen, Pipette, Plus, RotateCcw, Type, X,
} from 'lucide-react';
import {
  Button, Checkbox, cn, ColorInput, copyText, CopyButton, downloadBlob, downloadText, Field, FileDropZone,
  formatBytes, IconButton, Input, NumberInput, PanelSection, PlainTextArea, Pane, SegmentedControl,
  Select, Slider, Switch, Tabs, toast, ToolActions, ToolLayout, ToolPage, useFilePicker, useHotkey,
  useTextHandoff, useToolStatus,
} from '../shared/kit';
import {
  Base64Error, CalcLayout, base64ToBytes, buildZip, canvasToBlob, clampCss, createCanvas, cssName,
  ctx2d, dataUrlMime, decodeToText, encodeText, formatHsl, formatHsv, formatRgb, harmony, hslToRgb,
  num, packSprites, parseColor, placeholderSvg, randomColor, readableTextOn, resizeCanvas, rgbToHex,
  rgbToHsl, scale, shades, sniffSignature, spriteCss, suggestAccessible, tints, toUrlSafe, wcag,
} from '../shared/cross-helpers';


function WcagRow({ label, ok, detail }: { label: string; ok: boolean; detail: string }) {
  return (
    <li className="flex items-center gap-3 border-b border-subtle py-2 last:border-0">
      <span className={cn('flex size-5 items-center justify-center rounded-sm', ok ? 'bg-success-muted text-success' : 'bg-danger-muted text-danger')}>
        {ok ? <Check className="size-3.5" /> : <X className="size-3.5" />}
      </span>
      <span className="text-sm text-primary">{label}</span>
      <span className="ml-auto text-xs text-muted">{detail}</span>
      <span className={cn('w-10 text-right text-xs font-medium', ok ? 'text-success' : 'text-danger')}>{ok ? 'Pass' : 'Fail'}</span>
    </li>
  );
}
function ContrastCheckerTool() {
  const [fgRaw, setFgRaw] = useState('#4D6FFF');
  const [bgRaw, setBgRaw] = useState('#F4F0E8');
  const fg = parseColor(fgRaw), bg = parseColor(bgRaw);
  const ok = !!fg && !!bg;
  const bgOpaque = bg ? { ...bg, a: 1 } : null;
  const result = ok && fg && bgOpaque ? wcag(fg, bgOpaque) : null;
  const aaSuggest = ok && result && !result.aaNormal ? suggestAccessible(fg!, bgOpaque!, 4.5) : null;
  const aaaSuggest = ok && result && !result.aaaNormal ? suggestAccessible(fg!, bgOpaque!, 7) : null;
  useToolStatus(result ? `Contrast ratio ${result.ratio.toFixed(2)}:1` : { text: 'Enter two valid colors', tone: 'error' });
  return (
    <ToolPage>
      <ToolActions><Button size="sm" variant="ghost" icon={ArrowLeftRight} onClick={() => { setFgRaw(bgRaw); setBgRaw(fgRaw); }}>Swap</Button></ToolActions>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Text color">{() => <ColorInput label="Text color" value={fgRaw} onChange={setFgRaw} />}</Field>
        <Field label="Background color">{() => <ColorInput label="Background color" value={bgRaw} onChange={setBgRaw} />}</Field>
      </div>
      {ok && fg && bg && bgOpaque && result && (
        <>
          <div className="grid gap-4 md:grid-cols-[1.3fr_1fr]">
            <div className="flex flex-col gap-4 rounded-[var(--r-lg)] border border-[var(--edge)] p-6" style={{ background: rgbToHex(bgOpaque), color: rgbToHex(fg) }}>
              <p className="text-3xl font-semibold tracking-tight">Large heading text</p>
              <p className="text-lg">Large text is 18pt (24px) or 14pt (18.66px) bold.</p>
              <p className="text-sm leading-relaxed">Normal body text needs a contrast ratio of at least 4.5:1 for WCAG AA and 7:1 for AAA. This sentence is set at 14px to show how body copy reads.</p>
              <div className="flex items-center gap-2">
                <span className="rounded-md border px-3 py-1.5 text-sm" style={{ borderColor: rgbToHex(fg) }}>Button</span>
                <span className="text-xs opacity-100">Small caption · 12px</span>
              </div>
            </div>
            <div className="flex flex-col gap-3">
              <div className="card-flat p-4">
                <p className="text-2xs tracking-wider text-muted uppercase">Contrast ratio</p>
                <p className="mt-1 text-[40px] leading-none font-semibold tracking-tight tabular-nums">{result.ratio.toFixed(2)}<span className="text-lg text-muted">:1</span></p>
              </div>
              <ul className="card-flat px-3">
                <WcagRow label="AA · normal text" ok={result.aaNormal} detail="≥ 4.5" />
                <WcagRow label="AA · large text" ok={result.aaLarge} detail="≥ 3" />
                <WcagRow label="AAA · normal text" ok={result.aaaNormal} detail="≥ 7" />
                <WcagRow label="AAA · large text" ok={result.aaaLarge} detail="≥ 4.5" />
                <WcagRow label="UI components & graphics" ok={result.uiComponents} detail="≥ 3" />
              </ul>
            </div>
          </div>
          {(aaSuggest || aaaSuggest) && (
            <section className="card-flat p-3">
              <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Closest accessible text colors</h2>
              <div className="flex flex-wrap gap-3">
                {([['AA', aaSuggest], ['AAA', aaaSuggest]] as const).map(([tag, color]) => color && (
                  <button key={tag} type="button" onClick={() => setFgRaw(rgbToHex(color))} className="flex items-center gap-2 rounded-md border border-default bg-elevated px-2.5 py-1.5 text-sm hover:bg-hover">
                    <span className="size-4 rounded-sm border border-black/30" style={{ background: rgbToHex(color) }} />
                    <span className="font-mono">{rgbToHex(color)}</span>
                    <span className="text-xs text-muted">meets {tag}</span>
                  </button>
                ))}
              </div>
            </section>
          )}
          {fg.a < 1 && <p className="text-xs text-muted">The text color is translucent; it is blended over the background before measuring.</p>}
        </>
      )}
      {!ok && <p className="text-sm text-danger">{fg ? 'The background color' : 'The text color'} isn’t a recognized color.</p>}
    </ToolPage>
  );
}

function NumField({ label, value, onChange, suffix, hint }: { label: string; value: string; onChange: (v: string) => void; suffix?: string; hint?: string }) {
  return (
    <Field label={label} hint={hint}>{(id) => (
      <div className="relative">
        <Input id={id} inputMode="decimal" value={value} onChange={(e) => onChange(e.target.value)} aria-invalid={value.trim() !== '' && Number.isNaN(num(value))} className={cn('h-10 font-mono text-[15px] tabular-nums', suffix && 'pr-14')} />
        {suffix && <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
      </div>
    )}</Field>
  );
}
function ResultCard({ label, value, primary, copy }: { label: string; value: ReactNode; primary?: boolean; copy?: string }) {
  return (
    <div className={cn('card relative flex flex-col gap-1 p-5', primary && 'card-accent')}>
      <span className="label">{label}</span>
      <span className={cn('font-mono font-bold tracking-tight tabular-nums break-all', primary ? 'text-[34px] leading-tight md:text-[40px]' : 'text-[22px]')}>{value}</span>
      {copy && <span className="absolute top-3 right-3"><CopyButton iconOnly size="xs" text={copy} label="Copy result" /></span>}
    </div>
  );
}
function ClampGeneratorTool() {
  const [minStr, setMinStr] = useState('18');
  const [maxStr, setMaxStr] = useState('32');
  const [vpMinStr, setVpMinStr] = useState('360');
  const [vpMaxStr, setVpMaxStr] = useState('1280');
  const [rootStr, setRootStr] = useState('16');
  const [viewport, setViewport] = useState(800);
  const [min, max, vpMin, vpMax, root] = [minStr, maxStr, vpMinStr, vpMaxStr, rootStr].map(num);
  const res = [min, max, vpMin, vpMax, root].every(Number.isFinite) && vpMax > vpMin && root > 0 ? clampCss(min, max, vpMin, vpMax, root) : null;
  const at = (v: number) => res ? Math.min(Math.max(res.intercept + res.slope * v, Math.min(min, max)), Math.max(min, max)) : 0;
  useToolStatus(res ? `font-size: ${res.value}` : { text: 'The maximum viewport must be larger than the minimum.', tone: 'error' });
  return (
    <CalcLayout
      inputs={
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumField label="Min size" value={minStr} onChange={setMinStr} suffix="px" />
            <NumField label="Max size" value={maxStr} onChange={setMaxStr} suffix="px" />
            <NumField label="From viewport" value={vpMinStr} onChange={setVpMinStr} suffix="px" />
            <NumField label="To viewport" value={vpMaxStr} onChange={setVpMaxStr} suffix="px" />
          </div>
          <NumField label="Root font size" value={rootStr} onChange={setRootStr} suffix="px" hint="Usually 16px" />
        </>
      }
      results={res && (
        <>
          <ResultCard primary label="CSS" value={<code className="font-mono text-[18px] break-all">{res.value}</code>} copy={`font-size: ${res.value};`} />
          <div className="grid gap-3 sm:grid-cols-2">
            <ResultCard label={`At ${vpMin}px`} value={`${min}px`} />
            <ResultCard label={`At ${vpMax}px`} value={`${max}px`} />
          </div>
          <div className="card flex flex-col gap-3 p-4">
            <Slider label="Preview viewport" min={Math.min(320, vpMin)} max={Math.max(1920, vpMax)} value={viewport} onChange={setViewport} format={(v) => `${v}px → ${at(v).toFixed(1)}px`} />
            <p style={{ fontSize: at(viewport) }} className="leading-tight font-black">The quick brown fox jumps over the lazy dog</p>
          </div>
        </>
      )}
    />
  );
}

const PLACEHOLDER_PRESETS = [
  ['Open Graph 1200×630', 1200, 630], ['Full HD 1920×1080', 1920, 1080], ['Square 1080×1080', 1080, 1080],
  ['Story 1080×1920', 1080, 1920], ['Avatar 400×400', 400, 400], ['Card 800×600', 800, 600],
  ['Leaderboard ad 728×90', 728, 90], ['Medium rectangle 300×250', 300, 250], ['Skyscraper 160×600', 160, 600],
] as const;
function PlaceholderImageTool() {
  const [w, setW] = useState(1200), [h, setH] = useState(630);
  const [bg, setBg] = useState('#E5E5E5'), [fg, setFg] = useState('#555555');
  const [text, setText] = useState(''), [pattern, setPattern] = useState('cross'), [format, setFormat] = useState('image/png');
  const width = Math.max(1, Math.min(8000, Math.round(w || 1)));
  const height = Math.max(1, Math.min(8000, Math.round(h || 1)));
  const label = text || `${width} × ${height}`;
  const fontSize = Math.max(10, Math.round(Math.min(width / Math.max(4, 0.62 * label.length), height / 3)));
  const svg = useMemo(() => placeholderSvg({ width, height, bg, fg, text: label, fontSize, pattern }), [width, height, bg, fg, label, fontSize, pattern]);
  const dataUri = useMemo(() => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, [svg]);
  useToolStatus(`${width} × ${height} · ${format === 'svg' ? 'SVG' : format.replace('image/', '').toUpperCase()}`);
  const download = async () => {
    const base = `placeholder-${width}x${height}`;
    if (format === 'svg') { downloadText(svg, `${base}.svg`, 'image/svg+xml'); return; }
    const img = new Image(); img.src = dataUri; await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    canvas.getContext('2d')?.drawImage(img, 0, 0, width, height);
    canvas.toBlob((blob) => blob
      ? downloadBlob(blob, `${base}.${format === 'image/jpeg' ? 'jpg' : format.slice(6)}`)
      : toast('This browser can’t encode that format', 'error'), format, 0.9);
  };
  const panel = (
    <>
      <PanelSection title="Size">
        <Field label="Preset">{(id) => (
          <Select id={id} value={`${width}x${height}`} onChange={(e) => {
            const p = PLACEHOLDER_PRESETS.find(([, a, b]) => `${a}x${b}` === e.target.value);
            if (p) { setW(p[1]); setH(p[2]); }
          }}>
            <option value="custom">Custom</option>
            {PLACEHOLDER_PRESETS.map(([name, a, b]) => <option key={name} value={`${a}x${b}`}>{name}</option>)}
          </Select>
        )}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Width">{(id) => <NumberInput id={id} value={w} min={1} max={8000} onChange={setW} suffix="px" />}</Field>
          <Field label="Height">{(id) => <NumberInput id={id} value={h} min={1} max={8000} onChange={setH} suffix="px" />}</Field>
        </div>
      </PanelSection>
      <PanelSection title="Look">
        <Field label="Text" hint="Empty shows the dimensions. Use a new line for two lines.">{(id) => <Input id={id} value={text} onChange={(e) => setText(e.target.value)} placeholder={`${width} × ${height}`} />}</Field>
        <ColorInput label="Background" value={bg} onChange={setBg} />
        <ColorInput label="Text" value={fg} onChange={setFg} />
        <SegmentedControl label="Pattern" size="xs" value={pattern} onChange={setPattern} options={[{ value: 'none', label: 'None' }, { value: 'cross', label: 'Cross' }, { value: 'grid', label: 'Grid' }]} />
      </PanelSection>
      <PanelSection title="Format">
        <SegmentedControl label="Format" size="xs" value={format} onChange={setFormat} options={[{ value: 'image/png', label: 'PNG' }, { value: 'image/jpeg', label: 'JPG' }, { value: 'image/webp', label: 'WebP' }, { value: 'svg', label: 'SVG' }]} />
        <CopyButton text={svg} label="Copy SVG" />
        <CopyButton text={dataUri} label="Copy data URI" />
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panel={panel} panelTitle="Placeholder">
      <ToolActions><Button variant="primary" icon={Download} onClick={() => void download()}>Download</Button></ToolActions>
      <div className="flex h-full min-h-0 items-center justify-center p-6">
        <img src={dataUri} alt={`Placeholder image ${width} by ${height}`} className="max-h-full max-w-full border border-[var(--edge)] shadow-[var(--sh)]" />
      </div>
    </ToolLayout>
  );
}

function SpriteSheetTool({ initial }: { initial?: { files?: File[] } }) {
  const [sprites, setSprites] = useState<Array<{ name: string; bmp: ImageBitmap }>>([]);
  const [layout, setLayout] = useState('grid');
  const [padding, setPadding] = useState(2);
  const [cols, setCols] = useState(0);
  const [prefix, setPrefix] = useState('sprite');
  const [outKind, setOutKind] = useState('css');
  const [skipped, setSkipped] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const addFiles = async (files: File[]) => {
    const loaded: Array<{ name: string; bmp: ImageBitmap }> = [];
    let fail = 0;
    for (const file of files) {
      try { loaded.push({ name: cssName(file.name), bmp: await createImageBitmap(file) }); } catch { fail++; }
    }
    setSkipped(fail);
    setSprites((prev) => {
      const names = new Set(prev.map((s) => s.name));
      return [...prev, ...loaded.map((item) => {
        let name = item.name;
        for (let n = 2; names.has(name); n++) name = `${item.name}-${n}`;
        names.add(name);
        return { ...item, name };
      })];
    });
  };
  const picker = useFilePicker({ accept: 'image/*', multiple: true, onFiles: (files) => void addFiles(files) });
  const started = useRef(false);
  useEffect(() => { if (!started.current && initial?.files?.length) { started.current = true; void addFiles(initial.files); } }, []);
  const packed = useMemo(() => packSprites(sprites.map((s) => ({ w: s.bmp.width, h: s.bmp.height })), { padding, mode: layout, cols }), [sprites, padding, layout, cols]);
  const frames = sprites.map((s, i) => ({ name: s.name, x: packed.positions[i].x, y: packed.positions[i].y, w: s.bmp.width, h: s.bmp.height }));
  const css = spriteCss('sprites.png', prefix || 'sprite', frames);
  const json = JSON.stringify({ meta: { image: 'sprites.png', size: { w: packed.width, h: packed.height } }, frames: Object.fromEntries(frames.map((f) => [f.name, { frame: { x: f.x, y: f.y, w: f.w, h: f.h } }])) }, null, 2);
  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !sprites.length) return;
    c.width = Math.max(1, packed.width); c.height = Math.max(1, packed.height);
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    sprites.forEach((s, i) => ctx.drawImage(s.bmp, packed.positions[i].x, packed.positions[i].y));
  }, [sprites, packed]);
  useToolStatus(sprites.length ? `${sprites.length} sprites · ${packed.width} × ${packed.height}${skipped ? ` · ${skipped} file(s) skipped` : ''}` : 'Drop images');
  const downloadZip = async () => {
    if (!canvasRef.current) return;
    const png = await canvasToBlob(canvasRef.current, 'image/png');
    downloadBlob(await buildZip([
      { name: 'sprites.png', data: png },
      { name: 'sprites.css', data: new TextEncoder().encode(css) },
      { name: 'sprites.json', data: new TextEncoder().encode(json) },
    ]), 'sprite-sheet.zip');
  };
  if (!sprites.length) return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6">
      <FileDropZone onFiles={(files) => void addFiles(files)} multiple accept="image/*" title="Drop icons or frames" hint="PNG, SVG-rendered PNGs, WebP or GIF frames. File names become CSS class names." icon={ImageIcon} />
    </div>
  );
  const panel = (
    <>
      <PanelSection title="Layout">
        <SegmentedControl label="Layout" value={layout} onChange={setLayout} options={[{ value: 'grid', label: 'Uniform grid' }, { value: 'packed', label: 'Packed rows' }]} />
        {layout === 'grid' && <Field label="Columns (0 = auto)">{(id) => <NumberInput id={id} value={cols} min={0} max={100} onChange={setCols} />}</Field>}
        <Slider label="Padding" min={0} max={32} value={padding} onChange={setPadding} format={(v) => `${v}px`} />
      </PanelSection>
      <PanelSection title="CSS">
        <Field label="Class prefix">{(id) => <Input id={id} value={prefix} onChange={(e) => setPrefix(e.target.value.replace(/[^a-z0-9_-]/gi, ''))} className="font-mono" />}</Field>
      </PanelSection>
      <PanelSection title={`Sprites (${sprites.length})`}>
        <ul className="flex max-h-56 flex-col gap-1 overflow-auto font-mono text-xs">
          {sprites.map((s, i) => (
            <li key={s.name} className="flex items-center justify-between gap-2">
              <span className="truncate">.{prefix}-{s.name}</span>
              <button type="button" className="text-muted hover:text-danger" aria-label={`Remove ${s.name}`} onClick={() => setSprites(sprites.filter((_, j) => j !== i))}>✕</button>
            </li>
          ))}
        </ul>
        <Button size="sm" icon={Plus} onClick={picker.open}>Add images</Button>
        {picker.input}
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panel={panel} panelTitle="Sprite sheet">
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => setSprites([])}>Clear</Button>
        <Button variant="primary" icon={FileArchive} onClick={() => void downloadZip()}>Download ZIP</Button>
      </ToolActions>
      <div className="flex flex-col gap-4 p-6">
        <div className="checker w-fit max-w-full overflow-auto border border-[var(--edge)]">
          <canvas ref={canvasRef} aria-label="Sprite sheet preview" className="block max-w-full" />
        </div>
        <section className="card flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between gap-2">
            <SegmentedControl label="Output" size="xs" value={outKind} onChange={setOutKind} options={[{ value: 'css', label: 'CSS' }, { value: 'json', label: 'JSON' }]} />
            <CopyButton text={outKind === 'css' ? css : json} />
          </div>
          <pre className="max-h-72 overflow-auto rounded-md border border-[var(--edge)] bg-[var(--field)] p-3 font-mono text-xs">{outKind === 'css' ? css : json}</pre>
        </section>
      </div>
    </ToolLayout>
  );
}

const HARMONY_OPTIONS = [
  { value: 'complementary', label: 'Complementary' }, { value: 'analogous', label: 'Analogous' },
  { value: 'triadic', label: 'Triadic' }, { value: 'split', label: 'Split' },
  { value: 'tetradic', label: 'Tetradic' }, { value: 'monochromatic', label: 'Mono' },
];
function Swatch({ color, label, onSelect, size = 'md' }: { color: { r: number; g: number; b: number; a: number }; label?: string; onSelect?: (c: { r: number; g: number; b: number; a: number }) => void; size?: 'sm' | 'md' | 'lg' }) {
  const hex = rgbToHex(color), ink = rgbToHex(readableTextOn(color));
  return (
    <button type="button" onClick={async () => { if (onSelect) onSelect(color); else if (await copyText(hex)) toast(`Copied ${hex}`); }}
      title={onSelect ? `Use ${hex}` : `Copy ${hex}`} aria-label={`${label ? label + ' ' : ''}${hex}${onSelect ? ', use this color' : ', copy'}`}
      className={cn('group relative flex min-w-0 flex-col justify-end overflow-hidden rounded-md border border-black/20 text-left transition-transform hover:scale-[1.02]', size === 'sm' ? 'h-10' : size === 'md' ? 'h-16' : 'h-24')}
      style={{ background: hex }}>
      <span className="truncate px-1.5 pb-1 font-mono text-2xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" style={{ color: ink }}>
        {label && <span className="mr-1 opacity-70">{label}</span>}{hex}
      </span>
    </button>
  );
}
function ConvertTab({ color, setColor }: { color: { r: number; g: number; b: number; a: number }; setColor: (c: { r: number; g: number; b: number; a: number }) => void }) {
  const hex = rgbToHex(color);
  const [raw, setRaw] = useState(hex);
  const [invalid, setInvalid] = useState(false);
  const hsl = rgbToHsl(color);
  useEffect(() => { setRaw((prev) => { const p = parseColor(prev); return p && rgbToHex(p) === hex ? prev : hex; }); setInvalid(false); }, [hex]);
  const canEye = 'EyeDropper' in window;
  const rows = [['HEX', hex], ['RGB', formatRgb(color)], ['HSL', formatHsl(color)], ['HSV', formatHsv(color)], ['CSS var', `--color: ${hex};`]];
  return (
    <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-3">
        <div className="flex h-40 items-end rounded-lg border border-black/30 p-3" style={{ background: hex }}>
          <span className="font-mono text-lg font-medium" style={{ color: rgbToHex(readableTextOn(color)) }}>{hex}</span>
        </div>
        <div className="flex items-center gap-2">
          <input type="color" aria-label="Pick color" className="swatch-input size-8 shrink-0" value={hex.slice(0, 7)} onChange={(e) => setColor(parseColor(e.target.value)!)} />
          <Input aria-label="Color value" aria-invalid={invalid} value={raw} onChange={(e) => { setRaw(e.target.value); const p = parseColor(e.target.value); setInvalid(!p); if (p) setColor(p); }} className={cn('h-8 font-mono', invalid && 'border-danger')} placeholder="#7b9cff, rgb(…), hsl(…), or a name" />
          {canEye && <IconButton icon={Pipette} label="Pick a color from the screen" variant="secondary" onClick={async () => { try { const res = await new (window as unknown as { EyeDropper: new () => { open(): Promise<{ sRGBHex: string }> } }).EyeDropper().open(); setColor(parseColor(res.sRGBHex)!); } catch {} }} />}
        </div>
        {invalid && <p className="text-xs text-danger">Not a recognized color. Try #rrggbb, rgb(r, g, b), hsl(h, s%, l%) or a CSS name.</p>}
        <Slider label="Hue" min={0} max={360} value={Math.round(hsl.h)} onChange={(v) => setColor(hslToRgb({ ...hsl, h: v }, color.a))} format={(v) => `${v}°`} />
        <Slider label="Saturation" min={0} max={100} value={Math.round(hsl.s)} onChange={(v) => setColor(hslToRgb({ ...hsl, s: v }, color.a))} format={(v) => `${v}%`} />
        <Slider label="Lightness" min={0} max={100} value={Math.round(hsl.l)} onChange={(v) => setColor(hslToRgb({ ...hsl, l: v }, color.a))} format={(v) => `${v}%`} />
        <Slider label="Alpha" min={0} max={100} value={Math.round(100 * color.a)} onChange={(v) => setColor({ ...color, a: v / 100 })} format={(v) => `${v}%`} />
      </div>
      <div className="flex flex-col gap-4">
        <ul className="divide-y divide-subtle card-flat">
          {rows.map(([k, v]) => (
            <li key={k} className="flex items-center gap-3 px-3 py-2">
              <span className="w-14 text-xs text-muted">{k}</span>
              <code className="min-w-0 flex-1 truncate font-mono text-sm text-primary">{v}</code>
              <CopyButton iconOnly size="xs" label={`Copy ${k}`} text={v} />
            </li>
          ))}
        </ul>
        <section>
          <h3 className="mb-1.5 text-2xs font-medium tracking-wider text-muted uppercase">Tints</h3>
          <div className="grid grid-cols-5 gap-1.5">{tints(color).map((c, i) => <Swatch key={i} color={c} size="sm" />)}</div>
        </section>
        <section>
          <h3 className="mb-1.5 text-2xs font-medium tracking-wider text-muted uppercase">Shades</h3>
          <div className="grid grid-cols-5 gap-1.5">{shades(color).map((c, i) => <Swatch key={i} color={c} size="sm" />)}</div>
        </section>
      </div>
    </div>
  );
}
function HarmonyTab({ color, setColor }: { color: { r: number; g: number; b: number; a: number }; setColor: (c: { r: number; g: number; b: number; a: number }) => void }) {
  const [kind, setKind] = useState('complementary');
  const list = harmony(color, kind);
  const css = `:root {\n${list.map((c, i) => `  --harmony-${i + 1}: ${rgbToHex(c)};`).join('\n')}\n}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl label="Harmony" value={kind} onChange={setKind} options={HARMONY_OPTIONS} />
        <CopyButton text={css} label="Copy CSS" />
      </div>
      <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${list.length}, minmax(0, 1fr))` }}>
        {list.map((c, i) => (
          <div key={i} className="flex flex-col gap-1.5">
            <Swatch color={c} size="lg" />
            <div className="flex items-center justify-between font-mono text-xs text-secondary">
              <span>{rgbToHex(c)}</span>
              <button type="button" className="text-2xs text-accent hover:underline" onClick={() => setColor(c)}>Use</button>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">Hues are rotated on the HSL color wheel. Click a swatch to copy it.</p>
    </div>
  );
}
function ScaleTab({ color }: { color: { r: number; g: number; b: number; a: number } }) {
  const [name, setName] = useState('brand');
  const stops = scale(color);
  const css = `:root {\n${stops.map((s) => `  --${name}-${s.stop}: ${rgbToHex(s.color)};`).join('\n')}\n}`;
  const tw = `${name}: {\n${stops.map((s) => `  ${s.stop}: "${rgbToHex(s.color)}",`).join('\n')}\n}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input aria-label="Scale name" value={name} onChange={(e) => setName(e.target.value.replace(/[^\w-]/g, '') || 'brand')} className="w-36 font-mono" />
        <CopyButton text={css} label="Copy CSS variables" />
        <CopyButton text={tw} label="Copy Tailwind" variant="ghost" />
      </div>
      <div className="grid grid-cols-11 gap-1 max-sm:grid-cols-6">
        {stops.map((s) => (
          <div key={s.stop} className="flex flex-col gap-1">
            <Swatch color={s.color} size="lg" />
            <span className="text-center font-mono text-2xs text-muted">{s.stop}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
function PaletteTab() {
  const [colors, setColors] = useState(() => Array.from({ length: 5 }, () => ({ color: randomColor(), locked: false })));
  const generate = () => {
    const base = randomColor(), { h, s } = rgbToHsl(base), offsets = [0, 28, 160, 200, 330];
    setColors((prev) => prev.map((c, i) => c.locked ? c : { locked: false, color: hslToRgb({ h: (h + offsets[i]) % 360, s: Math.max(30, s - 6 * i), l: [28, 45, 62, 78, 90][3 * i % 5] }) }));
  };
  useHotkey('space', generate);
  const css = `:root {\n${colors.map((c, i) => `  --palette-${i + 1}: ${rgbToHex(c.color)};`).join('\n')}\n}`;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <Button icon={Dices} onClick={generate} shortcut="space">Generate</Button>
        <CopyButton text={css} label="Copy CSS" variant="ghost" />
        <span className="text-xs text-muted">Lock colors you like, then generate again.</span>
      </div>
      <div className="grid h-64 grid-cols-5 overflow-hidden rounded-[var(--r-lg)] border border-[var(--edge)]">
        {colors.map((c, i) => {
          const ink = rgbToHex(readableTextOn(c.color));
          return (
            <div key={i} className="flex flex-col items-center justify-end gap-2 pb-4" style={{ background: rgbToHex(c.color), color: ink }}>
              <button type="button" aria-label={c.locked ? 'Unlock color' : 'Lock color'} aria-pressed={c.locked} onClick={() => setColors((prev) => prev.map((x, j) => j === i ? { ...x, locked: !x.locked } : x))} className="rounded-md p-1.5 hover:bg-black/10">
                {c.locked ? <Lock className="size-4" /> : <LockOpen className="size-4 opacity-60" />}
              </button>
              <span className="flex items-center gap-1 font-mono text-xs">
                {rgbToHex(c.color).toUpperCase()}
                <CopyButton iconOnly size="xs" label={`Copy ${rgbToHex(c.color)}`} text={rgbToHex(c.color)} />
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
function ColorTools({ tab }: { tab?: string }) {
  const [color, setColor] = useState({ r: 123, g: 156, b: 255, a: 1 });
  const [active, setActive] = useState(tab && ['convert', 'harmony', 'scale', 'palette'].includes(tab) ? tab : 'convert');
  const hex = useMemo(() => rgbToHex(color), [color]);
  useToolStatus(`${hex} · ${formatRgb(color)} · ${formatHsl(color)}`);
  return (
    <ToolPage wide>
      <ToolActions><Button size="sm" variant="ghost" icon={Dices} onClick={() => setColor(randomColor())}>Random</Button></ToolActions>
      <Tabs label="Color tools" value={active} onChange={setActive} className="border-b border-[var(--edge)]" items={[{ value: 'convert', label: 'Convert' }, { value: 'harmony', label: 'Harmonies' }, { value: 'scale', label: 'Scale' }, { value: 'palette', label: 'Palette generator' }]} />
      {active === 'convert' && <ConvertTab color={color} setColor={setColor} />}
      {active === 'harmony' && <HarmonyTab color={color} setColor={setColor} />}
      {active === 'scale' && <ScaleTab color={color} />}
      {active === 'palette' && <PaletteTab />}
    </ToolPage>
  );
}

const EXT_BY_MIME: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'application/pdf': 'pdf', 'application/zip': 'zip' };
function Base64FileTab({ initialFile }: { initialFile?: File }) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [fmt, setFmt] = useState('raw');
  const [decodeText, setDecodeText] = useState('');
  const [encoding, setEncoding] = useState(false);
  useEffect(() => {
    if (!file) return;
    setEncoding(true); setDataUrl(null);
    let alive = true;
    (async () => {
      try {
        const value = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result as string);
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(file);
        });
        if (alive) setDataUrl(value);
      } catch {}
      finally { if (alive) setEncoding(false); }
    })();
    return () => { alive = false; };
  }, [file]);
  const output = useMemo(() => {
    if (!dataUrl) return '';
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    return fmt === 'dataurl'
      ? (dataUrl.startsWith('data:;') || dataUrl.startsWith('data:base64') ? `data:application/octet-stream;base64,${b64}` : dataUrl)
      : fmt === 'url' ? toUrlSafe(b64) : b64;
  }, [dataUrl, fmt]);
  const error = useMemo(() => {
    if (!decodeText.trim()) return null;
    try { base64ToBytes(decodeText); return null; } catch (e) { return (e as Error).message; }
  }, [decodeText]);
  useToolStatus(encoding ? { text: 'Encoding…', tone: 'busy' } : file && dataUrl ? `${file.name}: ${formatBytes(file.size)} → ${formatBytes(output.length)} as Base64` : 'Drop a file to encode');
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="flex flex-col gap-3">
        <h2 className="text-2xs font-medium tracking-wider text-muted uppercase">File → Base64</h2>
        {file ? (
          <Pane title={file.name} meta={formatBytes(file.size)} onClear={() => setFile(null)} actions={
            <>
              <CopyButton iconOnly size="xs" label="Copy Base64" text={output} disabled={!output} />
              <button type="button" aria-label="Download as text" className="rounded p-1 text-muted hover:text-primary" onClick={() => downloadText(output, `${file.name}.b64.txt`)}><Download className="size-3.5" /></button>
            </>
          }>
            <div className="border-b border-subtle px-3 py-2">
              <SegmentedControl label="Output format" size="xs" value={fmt} onChange={setFmt} options={[{ value: 'raw', label: 'Base64' }, { value: 'dataurl', label: 'Data URL' }, { value: 'url', label: 'Base64URL' }]} />
            </div>
            <PlainTextArea label="Base64 output" value={output.length > 200000 ? output.slice(0, 200000) + '…' : output} readOnly className="min-h-[260px]" />
            {output.length > 200000 && <p className="border-t border-subtle px-3 py-1.5 text-2xs text-muted">Preview truncated. Copy or download to get all {output.length.toLocaleString()} characters.</p>}
          </Pane>
        ) : <FileDropZone onFiles={(files) => setFile(files[0])} title="Drop a file to encode" icon={FileUp} compact />}
      </section>
      <section className="flex flex-col gap-3">
        <h2 className="text-2xs font-medium tracking-wider text-muted uppercase">Base64 → File</h2>
        <Pane title="Base64 or data URL" onClear={() => setDecodeText('')}>
          <PlainTextArea label="Base64 to decode into a file" value={decodeText} onChange={setDecodeText} className="min-h-[260px]" placeholder="Paste Base64 to turn it back into a file" />
          {error && <p role="alert" className="border-t border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">{error}</p>}
        </Pane>
        <Button icon={Download} disabled={!decodeText.trim() || !!error} onClick={() => {
          const bytes = base64ToBytes(decodeText);
          const mime = sniffSignature(bytes)?.mime ?? dataUrlMime(decodeText) ?? 'application/octet-stream';
          downloadBlob(new Blob([bytes as BlobPart], { type: mime }), `decoded.${EXT_BY_MIME[mime] ?? 'bin'}`);
        }}>Download decoded file</Button>
      </section>
    </div>
  );
}
function Base64TextTab({ dir }: { dir?: string }) {
  const [textMode, setTextMode] = useState<'encode' | 'decode'>(dir === 'decode' ? 'decode' : 'encode');
  const [input, setInput] = useState('');
  const [urlSafe, setUrlSafe] = useState(false);
  const res = useMemo(() => {
    if (!input) return { text: '', error: null as string | null, binary: null as Uint8Array | null };
    try {
      if (textMode === 'encode') return { text: encodeText(input, urlSafe), error: null, binary: null };
      const d = decodeToText(input);
      return { text: d.validUtf8 ? d.text : '', error: null, binary: d.validUtf8 ? null : d.bytes };
    } catch (e) { return { text: '', error: e instanceof Base64Error ? e.message : 'This is not valid Base64.', binary: null }; }
  }, [input, textMode, urlSafe]);
  useToolStatus(res.error ? { text: res.error, tone: 'error' } : res.binary ? `Decoded ${formatBytes(res.binary.length)} of binary data` : input ? `${textMode === 'encode' ? 'Encoded' : 'Decoded'} locally` : 'Type or paste text');
  const mime = res.binary ? sniffSignature(res.binary)?.mime ?? dataUrlMime(input) ?? 'application/octet-stream' : null;
  return (
    <>
          <div className="flex flex-wrap items-center gap-3">
            <SegmentedControl label="Direction" value={textMode} onChange={setTextMode} options={[{ value: 'encode', label: 'Encode' }, { value: 'decode', label: 'Decode' }]} />
            {textMode === 'encode' && <Switch label="URL-safe (base64url)" checked={urlSafe} onChange={setUrlSafe} />}
            <Button size="sm" variant="ghost" icon={ArrowDownUp} className="ml-auto" disabled={!res.text} onClick={() => { setInput(res.text); setTextMode(textMode === 'encode' ? 'decode' : 'encode'); }}>Use output as input</Button>
          </div>
          <div className="grid min-h-[420px] gap-3 md:grid-cols-2">
            <Pane title={textMode === 'encode' ? 'Text' : 'Base64'} meta={input ? `${input.length.toLocaleString()} chars` : undefined} onClear={() => setInput('')}>
              <PlainTextArea label="Input" value={input} onChange={setInput} placeholder={textMode === 'encode' ? 'Text to encode (UTF-8)' : 'Base64 or data: URL to decode'} />
            </Pane>
            <Pane title={textMode === 'encode' ? 'Base64' : 'Text'} meta={res.text ? `${res.text.length.toLocaleString()} chars` : undefined} actions={<CopyButton iconOnly size="xs" label="Copy output" text={res.text} disabled={!res.text} />}>
              {res.error && <p role="alert" className="border-b border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">{res.error}</p>}
              {res.binary ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-sm text-secondary">The decoded data is binary ({mime}, {formatBytes(res.binary.length)}), not UTF-8 text.</p>
                  <Button icon={Download} onClick={() => downloadBlob(new Blob([res.binary! as BlobPart], { type: mime! }), `decoded.${EXT_BY_MIME[mime!] ?? 'bin'}`)}>Download file</Button>
                </div>
              ) : <PlainTextArea label="Output" value={res.text} readOnly />}
            </Pane>
          </div>
    </>
  );
}
function Base64Tool({ tab, dir }: { tab?: string; dir?: string }) {
  const [active, setActive] = useState(tab === 'file' ? 'file' : 'text');
  return (
    <ToolPage wide>
      <Tabs label="Mode" value={active} onChange={setActive} items={[{ value: 'text', label: 'Text' }, { value: 'file', label: 'File' }]} className="border-b border-[var(--edge)]" />
      {active === 'text' ? <Base64TextTab dir={dir} /> : <Base64FileTab />}
    </ToolPage>
  );
}

const FAVICON_FILES = [
  { name: 'favicon-16x16.png', size: 16 }, { name: 'favicon-32x32.png', size: 32 }, { name: 'favicon-48x48.png', size: 48 },
  { name: 'apple-touch-icon.png', size: 180, opaque: true }, { name: 'android-chrome-192x192.png', size: 192 },
  { name: 'android-chrome-512x512.png', size: 512 }, { name: 'maskable-512x512.png', size: 512, opaque: true, pad: 0.1 },
];
const APP_FILES = [
  ...[1024, 180, 167, 152, 120, 87, 80, 76, 60, 58, 40, 29, 20].map((size) => ({ name: `ios/AppIcon-${size}.png`, size, opaque: true })),
  ...([['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]] as const).map(([d, size]) => ({ name: `android/mipmap-${d}/ic_launcher.png`, size })),
  { name: 'android/play-store-512.png', size: 512 },
];
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];
const HEAD_SNIPPET = `<link rel="icon" href="/favicon.ico" sizes="48x48">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">\n<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">`;
function manifestJson(name: string, theme: string, bg: string) {
  return JSON.stringify({ name, short_name: name.slice(0, 12), icons: [
    { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
    { src: '/maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ], theme_color: theme, background_color: bg, display: 'standalone' }, null, 2);
}
async function loadImage(file: File) {
  const url = URL.createObjectURL(file);
  try { const img = new Image(); img.src = url; await img.decode(); return img; }
  finally { setTimeout(() => URL.revokeObjectURL(url), 0); }
}
interface IconOpts { source: 'image' | 'text'; img: HTMLImageElement | null; text: string; fg: string; bg: string; fill: boolean; shape: string; padding: number; weight: number; opaque?: boolean; extraPad?: number }
function drawIcon(o: IconOpts, size: number, extra?: { opaque?: boolean; pad?: number }) {
  const c = createCanvas(size, size), ctx = ctx2d(c);
  const opaque = extra?.opaque ?? o.opaque;
  const radius = o.shape === 'circle' ? size / 2 : o.shape === 'rounded' ? 0.22 * size : 0;
  const fill = o.fill || opaque;
  ctx.save();
  if (radius && !opaque) { ctx.beginPath(); ctx.roundRect(0, 0, size, size, radius); ctx.clip(); }
  if (fill) { ctx.fillStyle = o.bg; ctx.fillRect(0, 0, size, size); }
  const pad = size * (o.padding / 100 + (extra?.pad ?? o.extraPad ?? 0));
  const box = size - 2 * pad;
  if (o.source === 'image' && o.img) {
    const aw = o.img.naturalWidth || 512, ah = o.img.naturalHeight || 512;
    const scale = Math.min(box / aw, box / ah);
    const dw = Math.max(1, Math.round(aw * scale)), dh = Math.max(1, Math.round(ah * scale));
    if (scale < 0.5) {
      const big = createCanvas(aw, ah);
      ctx2d(big).drawImage(o.img, 0, 0, aw, ah);
      ctx.drawImage(resizeCanvas(big, dw, dh), (size - dw) / 2, (size - dh) / 2);
    } else { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(o.img, (size - dw) / 2, (size - dh) / 2, dw, dh); }
  } else if (o.text) {
    const len = [...o.text].length;
    ctx.fillStyle = o.fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    let fs = box * (len <= 1 ? 0.8 : len === 2 ? 0.62 : 0.46);
    ctx.font = `${o.weight} ${fs}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
    const tw = ctx.measureText(o.text).width;
    if (tw > box) { fs *= box / tw; ctx.font = `${o.weight} ${fs}px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`; }
    ctx.fillText(o.text, size / 2, size / 2 + 0.04 * fs);
  }
  ctx.restore();
  return c;
}
const toPngBytes = async (c: HTMLCanvasElement | OffscreenCanvas) => new Uint8Array(await (await canvasToBlob(c, 'image/png')).arrayBuffer());
function FaviconGeneratorTool({ mode, presetSource }: { mode: 'favicon' | 'ico' | 'app'; presetSource?: 'text' | 'image' }) {
  const [source, setSource] = useState<'image' | 'text'>(presetSource ?? 'image');
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [appName, setAppName] = useState('icon');
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState('E');
  const [fg, setFg] = useState('#111111');
  const [bg, setBg] = useState('#FFD84D');
  const [fill, setFill] = useState(source === 'text');
  const [shape, setShape] = useState('rounded');
  const [padding, setPadding] = useState(6 * (source === 'text' ? 1 : 0));
  const [weight, setWeight] = useState(800);
  const [siteName, setSiteName] = useState('My site');
  const [icoSizes, setIcoSizes] = useState([16, 32, 48]);
  const [encoding, setEncoding] = useState(false);
  const previewRef = useRef<HTMLDivElement>(null);
  const opts = useMemo<IconOpts>(() => ({ source, img, text, fg, bg, fill: fill || source === 'text', shape, padding, weight }), [source, img, text, fg, bg, fill, shape, padding, weight]);
  const onFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    try { setImg(await loadImage(f)); setAppName(f.name.replace(/\.[^.]+$/, '') || 'icon'); setSource('image'); setErr(null); }
    catch { setErr('This file couldn’t be opened as an image.'); }
  };
  const handoff = useRef(false);
  useTextHandoff(null, () => {});
  const ready = source === 'text' ? !!text.trim() : !!img;
  useEffect(() => {
    const el = previewRef.current;
    if (!el || !ready) return;
    el.querySelectorAll<HTMLCanvasElement>('canvas[data-size]').forEach((c) => {
      const sz = Number(c.dataset.size) * Math.min(2, window.devicePixelRatio || 1);
      const out = drawIcon(opts, sz);
      c.width = sz; c.height = sz;
      c.getContext('2d')?.drawImage(out, 0, 0);
    });
  }, [opts, ready]);
  useToolStatus(err ? { text: err, tone: 'error' } : encoding ? { text: 'Encoding…', tone: 'busy' } : ready
    ? (mode === 'app' ? `${APP_FILES.length} app icons` : mode === 'ico' ? `ICO with ${icoSizes.length} sizes` : `${FAVICON_FILES.length + 1} favicon files`)
    : 'Drop an image or switch to Text');
  const makeIco = async (sizes: number[]) => {
    const entries = await Promise.all(sizes.map(async (size) => ({ size, png: await toPngBytes(drawIcon(opts, size)) })));
    const total = 6 + 16 * entries.length + entries.reduce((n, e) => n + e.png.length, 0);
    const bytes = new Uint8Array(total), view = new DataView(bytes.buffer);
    view.setUint16(2, 1, true); view.setUint16(4, entries.length, true);
    let offset = 6 + 16 * entries.length;
    entries.forEach((e, i) => {
      if (e.size < 1 || e.size > 256) throw Error('ICO images must be 1–256 px.');
      const p = 6 + 16 * i;
      bytes[p] = e.size === 256 ? 0 : e.size; bytes[p + 1] = e.size === 256 ? 0 : e.size;
      view.setUint16(p + 4, 1, true); view.setUint16(p + 6, 32, true);
      view.setUint32(p + 8, e.png.length, true); view.setUint32(p + 12, offset, true);
      bytes.set(e.png, offset); offset += e.png.length;
    });
    return bytes;
  };
  const download = async () => {
    if (!ready) return;
    setEncoding(true);
    try {
      if (mode === 'ico') {
        const ico = await makeIco([...icoSizes].sort((a, b) => a - b));
        downloadBlob(new Blob([ico], { type: 'image/x-icon' }), 'favicon.ico');
        toast(`favicon.ico saved (${formatBytes(ico.length)})`);
        return;
      }
      const list = mode === 'app' ? APP_FILES : FAVICON_FILES;
      const files = await Promise.all(list.map(async (f) => ({ name: f.name, data: await toPngBytes(drawIcon(opts, f.size, f as { opaque?: boolean; pad?: number })) })));
      if (mode === 'favicon') {
        files.unshift({ name: 'favicon.ico', data: await makeIco([16, 32, 48]) });
        files.push({ name: 'site.webmanifest', data: new TextEncoder().encode(manifestJson(siteName, bg, bg)) });
        files.push({ name: 'favicon-snippet.html', data: new TextEncoder().encode(`${HEAD_SNIPPET}\n`) });
      }
      downloadBlob(await buildZip(files), mode === 'app' ? `${appName}-app-icons.zip` : 'favicons.zip');
      toast(`${files.length} files saved as ZIP`);
    } catch { setErr('The icons couldn’t be encoded in this browser.'); }
    finally { setEncoding(false); }
  };
  const previewSizes = mode === 'app' ? [29, 40, 60, 120, 180] : [16, 32, 48, 96, 180];
  const panel = (
    <>
      <PanelSection title="Source">
        <SegmentedControl label="Source" value={source} onChange={(v) => setSource(v as 'image' | 'text')} options={[{ value: 'image', label: 'Image' }, { value: 'text', label: 'Letter / emoji' }]} />
        {source === 'text' && (
          <>
            <Field label="Text">{(id) => <Input id={id} value={text} onChange={(e) => setText(e.target.value.slice(0, 4))} placeholder="A or 🚀" className="text-lg" />}</Field>
            <ColorInput label="Text colour" value={fg} onChange={setFg} />
            <Slider label="Weight" min={400} max={900} step={100} value={weight} onChange={setWeight} />
          </>
        )}
        {source === 'image' && img && <Button size="sm" icon={ImageIcon} onClick={() => setImg(null)}>Choose another image</Button>}
      </PanelSection>
      <PanelSection title="Shape">
        <SegmentedControl label="Shape" value={shape} onChange={setShape} options={[{ value: 'square', label: 'Square' }, { value: 'rounded', label: 'Rounded' }, { value: 'circle', label: 'Circle' }]} />
        <Slider label="Padding" min={0} max={30} value={padding} onChange={setPadding} format={(v) => `${v}%`} />
        {source === 'image' && <Checkbox label="Fill background" checked={fill} onChange={setFill} />}
        {(fill || source === 'text') && <ColorInput label="Background" value={bg} onChange={setBg} />}
      </PanelSection>
      {mode === 'ico' && (
        <PanelSection title="Sizes in the .ico">
          <div className="grid grid-cols-3 gap-2">
            {ICO_SIZES.map((sz) => <Checkbox key={sz} label={`${sz}px`} checked={icoSizes.includes(sz)} onChange={(on) => setIcoSizes(on ? [...icoSizes, sz] : icoSizes.filter((x) => x !== sz))} />)}
          </div>
        </PanelSection>
      )}
      {mode === 'favicon' && <PanelSection title="Web app manifest"><Field label="Site name">{(id) => <Input id={id} value={siteName} onChange={(e) => setSiteName(e.target.value)} />}</Field></PanelSection>}
    </>
  );
  if (source === 'image' && !img) return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
      <FileDropZone onFiles={onFiles} accept="image/*,.svg" title="Drop a logo or image" hint="PNG, SVG, JPG or WebP. Square images with some padding work best." icon={ImageIcon} />
      <Button icon={Type} onClick={() => { setSource('text'); setFill(true); setPadding(6); }}>Make one from a letter or emoji instead</Button>
      {err && <p className="text-sm font-bold text-danger">{err}</p>}
    </div>
  );
  return (
    <ToolLayout panel={panel} panelTitle="Icon">
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => { setImg(null); setSource('image'); }}>Start over</Button>
        <Button variant="primary" icon={mode === 'ico' ? Download : FileArchive} loading={encoding} disabled={!ready || (mode === 'ico' && !icoSizes.length)} onClick={() => void download()}>{mode === 'ico' ? 'Download .ico' : 'Download ZIP'}</Button>
      </ToolActions>
      <div ref={previewRef} className="flex flex-col gap-6 p-6">
        <section className="card p-5" aria-label="Icon preview">
          <span className="label">Preview</span>
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            {['#ffffff', '#1d1d1f'].map((back) => (
              <div key={back} className="flex flex-wrap items-end gap-4 rounded-md border border-[var(--edge)] p-4" style={{ background: back }}>
                {previewSizes.map((sz) => (
                  <div key={sz} className="flex flex-col items-center gap-1">
                    <canvas data-size={sz} style={{ width: sz > 96 ? 96 : sz, height: sz > 96 ? 96 : sz }} aria-label={`${sz} pixel icon`} />
                    <span className="font-mono text-[10px]" style={{ color: back === '#ffffff' ? '#555' : '#bbb' }}>{sz}</span>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="mt-4 flex max-w-sm items-center gap-2 rounded-t-lg border-2 border-b-0 border-[var(--edge)] bg-[var(--surface-2)] px-3 py-2" aria-hidden="true">
            <canvas data-size={16} style={{ width: 16, height: 16 }} />
            <span className="truncate text-xs font-semibold">{siteName}</span>
          </div>
        </section>
        {mode === 'favicon' && (
          <section className="card flex flex-col gap-3 p-5">
            <div className="flex items-center justify-between">
              <span className="label">Add to your &lt;head&gt;</span>
              <div className="flex gap-2">
                <CopyButton text={HEAD_SNIPPET} />
                <Button size="sm" icon={Download} onClick={() => downloadText(manifestJson(siteName, bg, bg), 'site.webmanifest', 'application/manifest+json')}>Manifest</Button>
              </div>
            </div>
            <pre className="overflow-x-auto rounded-md border border-[var(--edge)] bg-[var(--field)] p-3 font-mono text-xs">{HEAD_SNIPPET}</pre>
            <p className="text-xs text-secondary">The ZIP has favicon.ico (16/32/48), PNG favicons, an Apple touch icon, Android/PWA icons including a maskable one, the manifest and this snippet.</p>
          </section>
        )}
        {mode === 'app' && <p className="text-xs text-secondary">iOS icons are opaque squares (iOS rounds the corners itself); Android launcher icons keep your shape. 1024 px is the App Store size.</p>}
      </div>
    </ToolLayout>
  );
}

export const developerCrossExact: Record<string, ComponentType> = {
  'contrast-checker': ContrastCheckerTool,
  'clamp-generator': ClampGeneratorTool,
  'placeholder-image': PlaceholderImageTool,
  'sprite-sheet-generator': SpriteSheetTool,
  'color-tools': () => <ColorTools tab="convert" />,
  'palette-generator': () => <ColorTools tab="harmony" />,
  'responsive-font-calculator': ClampGeneratorTool,
  'text-favicon': () => <FaviconGeneratorTool mode="favicon" presetSource="text" />,
  'image-to-base64': () => <Base64Tool tab="file" />,
  'base64': () => <Base64Tool tab="text" dir="encode" />,
  'base64-decode': () => <Base64Tool tab="text" dir="decode" />,
  'favicon-generator': () => <FaviconGeneratorTool mode="favicon" />,
  'app-icon-generator': () => <FaviconGeneratorTool mode="app" presetSource="image" />,
};
