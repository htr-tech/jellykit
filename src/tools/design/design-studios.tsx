import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  Download, Link2, Link2Off, Plus, Shuffle, Trash2, Upload,
} from 'lucide-react';
import {
  Button, cn, ColorInput, CopyButton, downloadBlob, Field, IconButton, Input, MiniTable,
  NumberInput, PanelSection, SegmentedControl, Select, Slider, Switch, toast, ToolActions, ToolLayout,
  ToolPage, useFilePicker, useToolStatus,
} from '../shared/kit';
import { parseColor, rgbToHex, randomColor } from '../shared/cross-helpers';


async function downloadBlobSafe(blob: Blob, filename: string) {
  downloadBlob(blob, filename);
}

function baseNameOf(name: string) {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

interface ShadowLayer { id: number; x: number; y: number; blur: number; spread: number; color: string; opacity: number; inset: boolean }
let shadowLayerId = 0;
const makeLayer = (e: Partial<ShadowLayer> = {}): ShadowLayer => ({
  id: ++shadowLayerId, x: 0, y: 8, blur: 24, spread: -4, color: '#000000', opacity: 35, inset: false, ...e,
});
const SHADOW_PRESETS: Array<{ name: string; layers: Array<Partial<ShadowLayer>> }> = [
  { name: 'Subtle', layers: [{ y: 1, blur: 2, spread: 0, opacity: 30 }, { y: 1, blur: 3, spread: 1, opacity: 15 }] },
  { name: 'Medium', layers: [{ y: 4, blur: 6, spread: -1, opacity: 25 }, { y: 2, blur: 4, spread: -2, opacity: 20 }] },
  { name: 'Large', layers: [{ y: 20, blur: 25, spread: -5, opacity: 35 }, { y: 8, blur: 10, spread: -6, opacity: 25 }] },
  { name: 'Floating', layers: [{ y: 24, blur: 48, spread: -12, opacity: 50 }] },
  { name: 'Inner', layers: [{ y: 2, blur: 4, spread: 0, opacity: 30, inset: true }] },
  { name: 'Ring', layers: [{ y: 0, blur: 0, spread: 2, opacity: 100, color: '#7b9cff' }] },
];
function ShadowStudio({ tab }: { tab?: string }) {
  const radiusMode = tab === 'radius';
  const [layers, setLayers] = useState<ShadowLayer[]>(() => SHADOW_PRESETS[2].layers.map((l) => makeLayer(l)));
  const [selected, setSelected] = useState(0);
  const [corners, setCorners] = useState<number[]>(radiusMode ? [40, 8, 40, 8] : [12, 12, 12, 12]);
  const [linked, setLinked] = useState(!radiusMode);
  const [surface, setSurface] = useState('#f4f5f7');
  const [box, setBox] = useState('#ffffff');
  const [units, setUnits] = useState('px');
  const fmt = (e: number) => units === 'rem' && e !== 0 ? `${Math.round(e / 16 * 1000) / 1000}rem` : `${e}px`;
  const shadowValue = layers.map((l) => {
    const c = parseColor(l.color) ?? { r: 0, g: 0, b: 0, a: 1 };
    return `${l.inset ? 'inset ' : ''}${fmt(l.x)} ${fmt(l.y)} ${fmt(l.blur)} ${fmt(l.spread)} rgb(${c.r} ${c.g} ${c.b} / ${Math.round(l.opacity * c.a) / 100})`;
  }).join(',\n    ');
  const radiusValue = corners.every((e) => e === corners[0]) ? fmt(corners[0]) : corners.map(fmt).join(' ');
  const css = `box-shadow:\n    ${shadowValue || 'none'};\nborder-radius: ${radiusValue};`;
  const current = layers[selected];
  const update = (e: Partial<ShadowLayer>) => setLayers((ls) => ls.map((l, i) => i === selected ? { ...l, ...e } : l));
  useToolStatus(`${layers.length} shadow layer${layers.length === 1 ? '' : 's'}`);
  const panel = (
    <>
      <PanelSection
        title="Shadow layers"
        actions={<IconButton icon={Plus} label="Add layer" size="xs" onClick={() => { setLayers((ls) => [...ls, makeLayer()]); setSelected(layers.length); }} />}
      >
        <div className="flex flex-wrap gap-1">
          {layers.map((l, i) => (
            <button key={l.id} type="button" onClick={() => setSelected(i)} className={cn('h-6 rounded-sm px-2 text-xs', i === selected ? 'bg-accent-muted text-accent' : 'bg-hover text-secondary')}>
              Layer {i + 1}
            </button>
          ))}
        </div>
        {current && (
          <>
            <Slider label="Offset X" min={-100} max={100} value={current.x} onChange={(v) => update({ x: v })} format={(v) => `${v}px`} defaultValue={0} />
            <Slider label="Offset Y" min={-100} max={100} value={current.y} onChange={(v) => update({ y: v })} format={(v) => `${v}px`} defaultValue={8} />
            <Slider label="Blur" min={0} max={200} value={current.blur} onChange={(v) => update({ blur: v })} format={(v) => `${v}px`} defaultValue={24} />
            <Slider label="Spread" min={-100} max={100} value={current.spread} onChange={(v) => update({ spread: v })} format={(v) => `${v}px`} defaultValue={0} />
            <Slider label="Opacity" min={0} max={100} value={current.opacity} onChange={(v) => update({ opacity: v })} format={(v) => `${v}%`} defaultValue={35} />
            <Field label="Color"><ColorInput label="Shadow color" value={current.color} onChange={(v) => update({ color: v })} /></Field>
            <div className="flex items-center justify-between">
              <Switch label="Inset" checked={current.inset} onChange={(v) => update({ inset: v })} />
              <IconButton icon={Trash2} label="Delete layer" size="xs" disabled={layers.length <= 1} onClick={() => { setLayers((ls) => ls.filter((_, i) => i !== selected)); setSelected(0); }} />
            </div>
          </>
        )}
      </PanelSection>
      <PanelSection
        title="Border radius"
        actions={<IconButton icon={linked ? Link2 : Link2Off} label={linked ? 'Edit corners separately' : 'Link corners'} size="xs" active={linked} onClick={() => setLinked(!linked)} />}
      >
        {linked ? (
          <Slider label="All corners" min={0} max={120} value={corners[0]} onChange={(v) => setCorners([v, v, v, v])} format={(v) => `${v}px`} defaultValue={12} />
        ) : ['Top left', 'Top right', 'Bottom right', 'Bottom left'].map((label, i) => (
          <Slider key={label} label={label} min={0} max={120} value={corners[i]} onChange={(v) => setCorners((c) => c.map((x, j) => j === i ? v : x))} format={(v) => `${v}px`} />
        ))}
      </PanelSection>
      <PanelSection title="Preview & output">
        <Field label="Surface"><ColorInput label="Surface color" value={surface} onChange={setSurface} /></Field>
        <Field label="Box"><ColorInput label="Box color" value={box} onChange={setBox} /></Field>
        <Field label="Units"><SegmentedControl label="Units" value={units} onChange={setUnits} options={[{ value: 'px', label: 'px' }, { value: 'rem', label: 'rem' }]} /></Field>
      </PanelSection>
      <PanelSection title="Presets">
        <div className="grid grid-cols-3 gap-1.5">
          {SHADOW_PRESETS.map((p) => (
            <button key={p.name} type="button" onClick={() => { setLayers(p.layers.map((l) => makeLayer(l))); setSelected(0); }} className="h-7 rounded-md border border-default bg-elevated text-xs text-secondary hover:bg-hover">
              {p.name}
            </button>
          ))}
        </div>
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panel={panel} panelTitle="Shadow" panelWidth={300}>
      <ToolActions><CopyButton text={css} label="Copy CSS" /></ToolActions>
      <div className="flex h-full flex-col">
        <div className="flex min-h-[280px] flex-1 items-center justify-center p-10" style={{ background: surface }}>
          <div className="size-48 max-w-full" style={{ background: box, boxShadow: shadowValue.replace(/\n\s+/g, ' '), borderRadius: corners.map((e) => `${e}px`).join(' ') }} role="img" aria-label="Shadow preview" />
        </div>
        <pre className="shrink-0 border-t border-subtle bg-inset p-4 font-mono text-xs leading-relaxed text-primary">{css}</pre>
      </div>
    </ToolLayout>
  );
}

interface GradStop { id: string; color: string; position: number }
interface GradState { type: 'linear' | 'radial' | 'conic'; angle: number; cx: number; cy: number; shape: 'circle' | 'ellipse'; stops: GradStop[] }
interface GradPreset { name: string; stops: Array<[string, number]>; angle: number }
const GRADIENT_PRESETS: GradPreset[] = [
  { name: 'Dusk', stops: [['#1e1b4b', 0], ['#7c3aed', 55], ['#f472b6', 100]], angle: 135 },
  { name: 'Ocean', stops: [['#0f172a', 0], ['#0e7490', 60], ['#67e8f9', 100]], angle: 160 },
  { name: 'Ember', stops: [['#451a03', 0], ['#ea580c', 50], ['#fde047', 100]], angle: 120 },
  { name: 'Mint', stops: [['#064e3b', 0], ['#10b981', 50], ['#d1fae5', 100]], angle: 90 },
  { name: 'Slate', stops: [['#0b0c0e', 0], ['#2a2d35', 100]], angle: 180 },
  { name: 'Aurora', stops: [['#22d3ee', 0], ['#818cf8', 50], ['#e879f9', 100]], angle: 45 },
];
let gradStopSeq = 0;
const nextStopId = () => `s${++gradStopSeq}`;
const sortedStops = (s: GradState) => [...s.stops].sort((a, b) => a.position - b.position);
function gradientCss(s: GradState) {
  const stops = sortedStops(s).map((st) => `${st.color} ${Math.round(st.position)}%`).join(', ');
  if (s.type === 'linear') return `linear-gradient(${Math.round(s.angle)}deg, ${stops})`;
  if (s.type === 'radial') return `radial-gradient(${s.shape} at ${Math.round(s.cx)}% ${Math.round(s.cy)}%, ${stops})`;
  return `conic-gradient(from ${Math.round(s.angle)}deg at ${Math.round(s.cx)}% ${Math.round(s.cy)}%, ${stops})`;
}
function makeGradient(preset: GradPreset, base?: Partial<GradState>): GradState {
  return {
    type: base?.type ?? 'linear',
    angle: preset.angle,
    cx: base?.cx ?? 50,
    cy: base?.cy ?? 50,
    shape: base?.shape ?? 'circle',
    stops: preset.stops.map(([color, position]) => ({ id: nextStopId(), color, position })),
  };
}
function renderGradient(s: GradState, w: number, h: number): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const stops = sortedStops(s);
  let g: CanvasGradient;
  if (s.type === 'linear') {
    const rad = s.angle * Math.PI / 180;
    const i = Math.sin(rad), c = -Math.cos(rad);
    const o = Math.abs(w * i) + Math.abs(h * c);
    g = ctx.createLinearGradient(w / 2 - i * o / 2, h / 2 - c * o / 2, w / 2 + i * o / 2, h / 2 + c * o / 2);
  } else if (s.type === 'radial') {
    const cx = s.cx / 100 * w, cy = s.cy / 100 * h;
    const rx = Math.max(cx, w - cx), ry = Math.max(cy, h - cy);
    if (s.shape === 'ellipse') {
      const xr = Math.max(1, rx * Math.SQRT2), yr = Math.max(1, ry * Math.SQRT2);
      ctx.setTransform(1, 0, 0, yr / xr, cx, cy);
      g = ctx.createRadialGradient(0, 0, 0, 0, 0, xr);
      for (const st of stops) {
        const c = parseColor(st.color);
        g.addColorStop(Math.min(1, Math.max(0, st.position / 100)), c ? `rgba(${c.r},${c.g},${c.b},${c.a})` : '#000');
      }
      ctx.fillStyle = g;
      ctx.fillRect(-(4 * xr), -(4 * xr), 8 * xr, 8 * xr);
      return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error('encode')), 'image/png'));
    }
    g = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.hypot(rx, ry));
  } else {
    g = ctx.createConicGradient((s.angle - 90) * Math.PI / 180, s.cx / 100 * w, s.cy / 100 * h);
  }
  for (const st of stops) {
    const c = parseColor(st.color);
    g.addColorStop(Math.min(1, Math.max(0, st.position / 100)), c ? `rgba(${c.r},${c.g},${c.b},${c.a})` : '#000');
  }
  ctx.fillStyle = g;
  ctx.fillRect(-w, -h, 3 * w, 3 * h);
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => b ? resolve(b) : reject(new Error('encode')), 'image/png'));
}
function GradientGeneratorTool() {
  const [grad, setGrad] = useState<GradState>(() => makeGradient(GRADIENT_PRESETS[0]));
  const [selected, setSelected] = useState(() => grad.stops[0].id);
  const [w, setW] = useState(1920);
  const [h, setH] = useState(1080);
  const barRef = useRef<HTMLDivElement>(null);
  const css = gradientCss(grad);
  const barBg = gradientCss({ ...grad, type: 'linear', angle: 90 });
  useToolStatus(css);
  const patch = (p: Partial<GradState>) => setGrad((s) => ({ ...s, ...p }));
  const updateStop = (id: string, p: Partial<GradStop>) => setGrad((s) => ({ ...s, stops: s.stops.map((st) => st.id === id ? { ...st, ...p } : st) }));
  const current = grad.stops.find((s) => s.id === selected) ?? grad.stops[0];
  const addAt = (position: number) => {
    const id = nextStopId();
    setGrad((s) => ({ ...s, stops: [...s.stops, { id, color: rgbToHex(randomColor()), position: Math.round(position) }] }));
    setSelected(id);
  };
  const startDrag = (id: string, e: React.PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setSelected(id);
    const bar = barRef.current!;
    const rect = bar.getBoundingClientRect();
    const move = (ev: PointerEvent) => updateStop(id, { position: Math.round(Math.min(100, Math.max(0, (ev.clientX - rect.left) / rect.width * 100))) });
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  const panel = (
    <>
      <PanelSection title="Type">
        <SegmentedControl label="Gradient type" value={grad.type} onChange={(v) => patch({ type: v as GradState['type'] })} className="w-full" options={[{ value: 'linear', label: 'Linear' }, { value: 'radial', label: 'Radial' }, { value: 'conic', label: 'Conic' }]} />
        {grad.type !== 'radial' && <Slider label="Angle" min={0} max={360} value={grad.angle} onChange={(v) => patch({ angle: v })} format={(v) => `${v}°`} defaultValue={90} />}
        {grad.type !== 'linear' && (
          <>
            <Slider label="Center X" min={0} max={100} value={grad.cx} onChange={(v) => patch({ cx: v })} format={(v) => `${v}%`} defaultValue={50} />
            <Slider label="Center Y" min={0} max={100} value={grad.cy} onChange={(v) => patch({ cy: v })} format={(v) => `${v}%`} defaultValue={50} />
          </>
        )}
        {grad.type === 'radial' && (
          <SegmentedControl label="Shape" value={grad.shape} onChange={(v) => patch({ shape: v as GradState['shape'] })} options={[{ value: 'circle', label: 'Circle' }, { value: 'ellipse', label: 'Ellipse' }]} />
        )}
      </PanelSection>
      <PanelSection title="Stops" actions={<IconButton icon={Plus} label="Add stop" size="xs" onClick={() => addAt(50)} />}>
        <div className="relative h-6">
          <div
            ref={barRef}
            className="absolute inset-x-1 top-1 h-4 cursor-copy rounded-sm border border-black/30"
            style={{ background: barBg }}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              addAt((e.clientX - rect.left) / rect.width * 100);
            }}
            title="Click to add a stop"
          >
            {grad.stops.map((st) => (
              <button
                key={st.id}
                type="button"
                aria-label={`Stop at ${st.position}%`}
                onPointerDown={(e) => startDrag(st.id, e)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') updateStop(st.id, { position: Math.max(0, st.position - 1) });
                  if (e.key === 'ArrowRight') updateStop(st.id, { position: Math.min(100, st.position + 1) });
                }}
                className={cn('absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 cursor-ew-resize rounded-full border-2 shadow', st.id === current.id ? 'border-white' : 'border-black/50')}
                style={{ left: `${st.position}%`, background: st.color }}
              />
            ))}
          </div>
        </div>
        <ul className="flex flex-col gap-1.5">
          {sortedStops(grad).map((st) => (
            <li key={st.id} className={cn('flex items-center gap-2 rounded-md p-1', st.id === current.id && 'bg-hover')} onFocus={() => setSelected(st.id)}>
              <ColorInput label="Stop color" value={st.color} onChange={(v) => updateStop(st.id, { color: v })} className="flex-1" />
              <NumberInput aria-label="Position" value={st.position} min={0} max={100} suffix="%" onChange={(v) => updateStop(st.id, { position: Math.min(100, Math.max(0, v)) })} className="w-20" />
              <IconButton icon={Trash2} label="Remove stop" size="xs" disabled={grad.stops.length <= 2} onClick={() => setGrad((s) => ({ ...s, stops: s.stops.filter((x) => x.id !== st.id) }))} />
            </li>
          ))}
        </ul>
      </PanelSection>
      <PanelSection title="Presets">
        <div className="grid grid-cols-3 gap-1.5">
          {GRADIENT_PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => { const next = makeGradient(p, grad); setGrad(next); setSelected(next.stops[0].id); }}
              className="h-10 rounded-md border border-black/30 text-2xs text-white/90 hover:ring-1 hover:ring-strong"
              style={{ background: `linear-gradient(${p.angle}deg, ${p.stops.map(([c, pos]) => `${c} ${pos}%`).join(', ')})` }}
            >
              {p.name}
            </button>
          ))}
        </div>
      </PanelSection>
      <PanelSection title="Export image">
        <div className="flex items-center gap-2">
          <NumberInput aria-label="Width" value={w} min={1} max={8192} suffix="px" onChange={setW} />
          <span className="text-muted">×</span>
          <NumberInput aria-label="Height" value={h} min={1} max={8192} suffix="px" onChange={setH} />
        </div>
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panel={panel} panelTitle="Gradient" panelWidth={300}>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={Shuffle} onClick={() => setGrad((s) => ({ ...s, stops: s.stops.map((st) => ({ ...st, color: rgbToHex(randomColor()) })) }))}>Randomize</Button>
        <CopyButton text={`background: ${css};`} label="Copy CSS" />
        <Button
          variant="primary"
          icon={Download}
          onClick={async () => {
            try {
              downloadBlobSafe(await renderGradient(grad, Math.min(8192, Math.max(1, w)), Math.min(8192, Math.max(1, h))), `gradient-${w}x${h}.png`);
            } catch {
              toast('The image could not be created at this size', 'error');
            }
          }}
        >
          PNG
        </Button>
      </ToolActions>
      <div className="flex h-full flex-col gap-3 p-4">
        <div className="min-h-[240px] flex-1 rounded-[var(--r-lg)] border border-[var(--edge)]" style={{ background: css }} role="img" aria-label="Gradient preview" />
        <Field label="CSS"><code className="block rounded-md border border-subtle bg-inset p-3 font-mono text-xs break-all text-primary">background: {css};</code></Field>
      </div>
    </ToolLayout>
  );
}

const TYPE_RATIOS = [
  { name: 'Minor second', ratio: 1.067 }, { name: 'Major second', ratio: 1.125 },
  { name: 'Minor third', ratio: 1.2 }, { name: 'Major third', ratio: 1.25 },
  { name: 'Perfect fourth', ratio: 1.333 }, { name: 'Augmented fourth', ratio: 1.414 },
  { name: 'Perfect fifth', ratio: 1.5 }, { name: 'Golden ratio', ratio: 1.618 },
];
const TYPE_NAMES = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl'];
const TYPE_FONTS = [
  { label: 'System sans', value: 'ui-sans-serif, -apple-system, system-ui, sans-serif' },
  { label: 'System serif', value: "ui-serif, Georgia, 'Times New Roman', serif" },
  { label: 'System mono', value: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  { label: 'Rounded', value: "ui-rounded, 'SF Pro Rounded', system-ui, sans-serif" },
];
function buildTypeScale(base: number, ratio: number, above = 2, below = 7) {
  const out = [];
  for (let step = -above; step <= below; step++) {
    const px = base * ratio ** step;
    const lh = Math.max(1.05, Math.min(1.7, 1.6 - (px - base) / 100));
    out.push({ name: TYPE_NAMES[step + 2] ?? `step-${step}`, step, px, rem: px / 16, lineHeight: Math.round(100 * lh) / 100 });
  }
  return out;
}
function typeScaleCss(steps: ReturnType<typeof buildTypeScale>, { prefix = 'text', fluid = false, minViewport = 360, maxViewport = 1280, minRatioFactor = 0.85 } = {}) {
  const r3 = (v: number) => Math.round(1000 * v) / 1000;
  const vars = steps.map((e) => {
    if (!fluid || e.step <= 0) return `  --${prefix}-${e.name}: ${r3(e.rem)}rem;`;
    const min = e.px * minRatioFactor ** e.step;
    const slope = (e.px - min) / (maxViewport - minViewport);
    return `  --${prefix}-${e.name}: clamp(${r3(min / 16)}rem, ${r3((min - slope * minViewport) / 16)}rem + ${r3(100 * slope)}vw, ${r3(e.rem)}rem);`;
  });
  const leading = steps.map((e) => `  --leading-${e.name}: ${e.lineHeight};`);
  return `:root {\n${vars.join('\n')}\n\n${leading.join('\n')}\n}\n`;
}
function TypeScaleTool() {
  const [base, setBase] = useState(16);
  const [ratio, setRatio] = useState(1.25);
  const [stepsAbove, setStepsAbove] = useState(6);
  const [font, setFont] = useState(TYPE_FONTS[0].value);
  const [installed, setInstalled] = useState('');
  const [sample, setSample] = useState('The quick brown fox jumps over the lazy dog');
  const [fluid, setFluid] = useState(false);
  const steps = useMemo(() => buildTypeScale(base, ratio, 2, stepsAbove), [base, ratio, stepsAbove]);
  const css = typeScaleCss(steps, { fluid });
  const family = installed.trim() ? `${JSON.stringify(installed.trim())}, ${font}` : font;
  useToolStatus(`Base ${base}px × ${ratio} · ${steps.length} steps`);
  const panel = (
    <>
      <PanelSection title="Scale">
        <Field label="Base size (px)">{(id) => <NumberInput id={id} value={base} min={8} max={40} step={0.5} onChange={setBase} />}</Field>
        <Field label="Ratio">{(id) => (
          <Select id={id} value={String(ratio)} onChange={(e) => setRatio(Number(e.target.value))}>
            {TYPE_RATIOS.map((r) => <option key={r.ratio} value={r.ratio}>{r.ratio}: {r.name}</option>)}
          </Select>
        )}</Field>
        <Field label="Steps above base">{(id) => <NumberInput id={id} value={stepsAbove} min={1} max={7} onChange={(v) => setStepsAbove(Math.min(7, Math.max(1, v)))} />}</Field>
        <Switch label="Fluid sizes (clamp)" checked={fluid} onChange={setFluid} />
      </PanelSection>
      <PanelSection title="Preview">
        <Field label="Font">{(id) => (
          <Select id={id} value={font} onChange={(e) => setFont(e.target.value)}>
            {TYPE_FONTS.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
          </Select>
        )}</Field>
        <Field label="Installed font name (optional)" hint="Uses a font already installed on this device.">{(id) => <Input id={id} value={installed} onChange={(e) => setInstalled(e.target.value)} placeholder="e.g. Inter" />}</Field>
        <Field label="Sample text">{(id) => <Input id={id} value={sample} onChange={(e) => setSample(e.target.value)} />}</Field>
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panelTitle="Scale" panel={panel}>
      <ToolActions><CopyButton text={css} label="Copy CSS" /></ToolActions>
      <div className="flex flex-col gap-6 p-5">
        <ol className="flex flex-col divide-y divide-subtle">
          {[...steps].reverse().map((e) => (
            <li key={e.name} className="grid grid-cols-[88px_minmax(0,1fr)] items-baseline gap-4 py-3">
              <div className="font-mono text-2xs text-muted">
                <div className="text-secondary">{e.name}</div>
                {e.px.toFixed(2)}px<br />{e.rem.toFixed(3)}rem
              </div>
              <p className="truncate text-primary" style={{ fontFamily: family, fontSize: e.px, lineHeight: e.lineHeight }}>{sample}</p>
            </li>
          ))}
        </ol>
        <pre className="rounded-[var(--r-lg)] border border-[var(--edge)] bg-inset p-4 font-mono text-xs leading-relaxed text-primary">{css}</pre>
      </div>
    </ToolLayout>
  );
}

const SPACING_TAILWIND = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 40, 48, 64];
const spacingNum = (raw: string) => {
  const s = raw.replace(/[\s,_]/g, '');
  return s === '' ? NaN : Number(s);
};
const spacingFmt = (x: number, digits = 4) => Number.isFinite(x) ? x.toLocaleString(undefined, { maximumFractionDigits: digits }) : '-';
function SpacingCalculatorTool() {
  const [root, setRoot] = useState(16);
  const [pxRaw, setPxRaw] = useState('24');
  const [remRaw, setRemRaw] = useState('1.5');
  const [mode, setMode] = useState('linear');
  const [base, setBase] = useState(8);
  const [steps, setSteps] = useState(10);
  const [ratio, setRatio] = useState(1.5);
  const [prefix, setPrefix] = useState('space');
  const tokens = useMemo(() => {
    if (mode === 'tailwind') return SPACING_TAILWIND.map((v) => ({ name: String(v).replace('.', '_'), px: 4 * v }));
    if (mode === 'linear') return Array.from({ length: steps }, (_, i) => ({ name: String(i + 1), px: base * (i + 1) }));
    return Array.from({ length: steps }, (_, i) => ({ name: String(i + 1), px: Math.round(base * ratio ** i) }));
  }, [mode, base, steps, ratio]);
  const css = `:root {\n${tokens.map((t) => `  --${prefix}-${t.name}: ${spacingFmt(t.px / root, 4)}rem; /* ${t.px}px */`).join('\n')}\n}`;
  useToolStatus(`${tokens.length} spacing tokens · root ${root}px`);
  return (
    <ToolPage wide>
      <section className="card grid gap-4 p-5 md:grid-cols-3">
        <Field label="Root font size">{(id) => <NumberInput id={id} value={root} min={1} max={64} onChange={setRoot} suffix="px" />}</Field>
        <Field label="Pixels">{(id) => (
          <Input id={id} inputMode="decimal" value={pxRaw} onChange={(e) => {
            setPxRaw(e.target.value);
            const v = spacingNum(e.target.value);
            if (Number.isFinite(v)) setRemRaw(spacingFmt(v / root, 4));
          }} className="h-10 font-mono text-[16px]" />
        )}</Field>
        <Field label="Rem">{(id) => (
          <Input id={id} inputMode="decimal" value={remRaw} onChange={(e) => {
            setRemRaw(e.target.value);
            const v = spacingNum(e.target.value);
            if (Number.isFinite(v)) setPxRaw(spacingFmt(v * root, 3));
          }} className="h-10 font-mono text-[16px]" />
        )}</Field>
      </section>
      <section className="card flex flex-wrap items-end gap-4 p-5">
        <Field label="Scale"><SegmentedControl label="Scale" value={mode} onChange={setMode} options={[{ value: 'linear', label: 'Linear' }, { value: 'geometric', label: 'Geometric' }, { value: 'tailwind', label: 'Tailwind' }]} /></Field>
        {mode !== 'tailwind' && (
          <>
            <Field label="Base unit">{(id) => <NumberInput id={id} value={base} min={1} max={64} onChange={setBase} suffix="px" className="w-24" />}</Field>
            <Field label="Steps">{(id) => <NumberInput id={id} value={steps} min={2} max={24} onChange={setSteps} className="w-20" />}</Field>
          </>
        )}
        {mode === 'geometric' && <Field label="Ratio">{(id) => <NumberInput id={id} value={ratio} min={1.05} max={3} step={0.05} onChange={setRatio} className="w-24" />}</Field>}
        <Field label="Token prefix">{(id) => <Input id={id} value={prefix} onChange={(e) => setPrefix(e.target.value.replace(/[^\w-]/g, ''))} className="w-28 font-mono" />}</Field>
        <span className="ml-auto"><CopyButton text={css} label="Copy CSS" /></span>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <MiniTable
          caption="Spacing scale"
          columns={['Token', 'px', 'rem', 'Preview']}
          numeric={[1, 2]}
          maxHeight={560}
          rows={tokens.map((t) => [
            <code key="t" className="font-mono text-xs">--{prefix}-{t.name}</code>,
            String(t.px),
            spacingFmt(t.px / root, 4),
            <span key="p" className="block h-3 border border-[var(--edge)] bg-[var(--cat)]" style={{ width: Math.min(240, t.px) }} />,
          ])}
        />
        <pre className="card overflow-auto p-4 font-mono text-[12px] leading-relaxed">{css}</pre>
      </div>
    </ToolPage>
  );
}

const PAIR_FONTS = [
  { label: 'Inter (bundled)', stack: '"Inter Variable", sans-serif' },
  { label: 'System UI', stack: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
  { label: 'Helvetica / Arial', stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { label: 'Avenir / Futura', stack: "Avenir, 'Avenir Next', Futura, 'Century Gothic', sans-serif" },
  { label: 'Gill Sans / Optima', stack: "'Gill Sans', Optima, 'Trebuchet MS', sans-serif" },
  { label: 'Verdana / Tahoma', stack: 'Verdana, Tahoma, sans-serif' },
  { label: 'Georgia', stack: "Georgia, 'Times New Roman', serif" },
  { label: 'Palatino / Book Antiqua', stack: "Palatino, 'Palatino Linotype', 'Book Antiqua', serif" },
  { label: 'Garamond / Baskerville', stack: "Garamond, Baskerville, 'Baskerville Old Face', 'Hoefler Text', serif" },
  { label: 'Times', stack: "'Times New Roman', Times, serif" },
  { label: 'Didot / Bodoni', stack: "Didot, 'Bodoni 72', 'Bodoni MT', serif" },
  { label: 'Rockwell / slab', stack: "Rockwell, 'Roboto Slab', 'Courier New', serif" },
  { label: 'Monospace', stack: "ui-monospace, 'SF Mono', Menlo, Consolas, monospace" },
  { label: 'Courier', stack: "'Courier New', Courier, monospace" },
];
const PAIR_PRESETS: Array<[string, string, string]> = [
  ['Editorial', 'Didot / Bodoni', 'Georgia'],
  ['Modern', 'Inter (bundled)', 'Inter (bundled)'],
  ['Classic', 'Garamond / Baskerville', 'Helvetica / Arial'],
  ['Friendly', 'Avenir / Futura', 'Georgia'],
  ['Technical', 'Monospace', 'System UI'],
  ['Bookish', 'Palatino / Book Antiqua', 'Palatino / Book Antiqua'],
];
function fontInstalled(stack: string): boolean {
  const first = stack.split(',')[0].trim();
  if (/^(system-ui|ui-monospace|sans-serif|serif|monospace)$/.test(first) || first.includes('Inter')) return true;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return true;
  const sample = 'mmmmmmmmmmlli1WQ@#';
  return ['monospace', 'serif', 'sans-serif'].some((base) => {
    ctx.font = `72px ${base}`;
    const w = ctx.measureText(sample).width;
    ctx.font = `72px ${first}, ${base}`;
    return ctx.measureText(sample).width !== w;
  });
}
function FontPairingTool() {
  const [fonts, setFonts] = useState(PAIR_FONTS);
  const [heading, setHeading] = useState(PAIR_FONTS[10].stack);
  const [body, setBody] = useState(PAIR_FONTS[6].stack);
  const [headingWeight, setHeadingWeight] = useState(700);
  const [bodySize, setBodySize] = useState(17);
  const [headingScale, setHeadingScale] = useState(2.4);
  const [lineHeight, setLineHeight] = useState(1.6);
  const [installed, setInstalled] = useState<Set<string>>(new Set());
  useEffect(() => {
    setInstalled(new Set(fonts.filter((f) => fontInstalled(f.stack)).map((f) => f.stack)));
  }, [fonts]);
  const picker = useFilePicker({
    accept: '.ttf,.otf,.woff,.woff2',
    multiple: true,
    onFiles: async (files) => {
      for (const file of files) {
        try {
          const name = `Local ${baseNameOf(file.name)}`;
          const face = new FontFace(name, await file.arrayBuffer());
          await face.load();
          document.fonts.add(face);
          setFonts((prev) => [{ label: `${baseNameOf(file.name)} (your file)`, stack: `"${name}", sans-serif` }, ...prev]);
          toast(`Loaded ${file.name}`);
        } catch {
          toast(`${file.name} isn’t a font this browser can read`, 'error');
        }
      }
    },
  });
  const labelOf = (stack: string) => fonts.find((f) => f.stack === stack)?.label ?? stack;
  const css = `h1, h2, h3 {\n  font-family: ${heading};\n  font-weight: ${headingWeight};\n  line-height: 1.1;\n}\n\nbody {\n  font-family: ${body};\n  font-size: ${bodySize}px;\n  line-height: ${lineHeight};\n}`;
  useToolStatus(`${labelOf(heading)} + ${labelOf(body)}`);
  const fontSelect = (value: string, onChange: (v: string) => void, id?: string) => (
    <Select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      {fonts.map((f) => <option key={f.stack} value={f.stack}>{f.label}{installed.has(f.stack) ? '' : ', not installed'}</option>)}
    </Select>
  );
  const panel = (
    <>
      <PanelSection title="Pairing">
        <Field label="Heading font">{(id) => fontSelect(heading, setHeading, id)}</Field>
        <Field label="Body font">{(id) => fontSelect(body, setBody, id)}</Field>
        <Button size="sm" variant="ghost" icon={Upload} onClick={picker.open}>Load font files</Button>
        {picker.input}
      </PanelSection>
      <PanelSection title="Presets">
        <div className="grid grid-cols-2 gap-1.5">
          {PAIR_PRESETS.map(([name, headingLabel, bodyLabel]) => (
            <button
              key={name}
              type="button"
              className="chip justify-start"
              onClick={() => {
                const hd = fonts.find((f) => f.label === headingLabel);
                const bd = fonts.find((f) => f.label === bodyLabel);
                if (hd) setHeading(hd.stack);
                if (bd) setBody(bd.stack);
              }}
            >
              {name}
            </button>
          ))}
        </div>
      </PanelSection>
      <PanelSection title="Settings">
        <Slider label="Heading weight" min={100} max={900} step={100} value={headingWeight} onChange={setHeadingWeight} />
        <Slider label="Body size" min={12} max={24} value={bodySize} onChange={setBodySize} format={(v) => `${v}px`} />
        <Slider label="Heading scale" min={1.2} max={4} step={0.1} value={headingScale} onChange={setHeadingScale} format={(v) => `${v}×`} />
        <Slider label="Line height" min={1.1} max={2.1} step={0.05} value={lineHeight} onChange={setLineHeight} />
      </PanelSection>
      <PanelSection title="CSS" actions={<CopyButton size="xs" text={css} />}>
        <pre className="overflow-x-auto bg-inset p-2.5 font-mono text-[11px] leading-relaxed">{css}</pre>
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panel={panel} panelTitle="Fonts">
      <article className="mx-auto max-w-3xl px-6 py-10 md:px-10" style={{ fontFamily: body, fontSize: bodySize, lineHeight }}>
        <p style={{ fontFamily: heading, fontWeight: headingWeight, fontSize: 0.8 * bodySize, letterSpacing: '0.12em', textTransform: 'uppercase' }}>Field notes · Issue 07</p>
        <h1 style={{ fontFamily: heading, fontWeight: headingWeight, fontSize: bodySize * headingScale, lineHeight: 1.05, margin: '0.3em 0 0.4em' }}>The quiet craft of making useful things</h1>
        <p style={{ fontSize: 1.2 * bodySize, opacity: 0.8 }}>Good tools disappear into the work. They are fast, predictable and honest about what they do.</p>
        <h2 style={{ fontFamily: heading, fontWeight: headingWeight, fontSize: bodySize * (1 + (headingScale - 1) / 2), lineHeight: 1.15, margin: '1.4em 0 0.5em' }}>Everything, locally</h2>
        <p>When software runs on your own device, a whole category of worries goes away. Files don’t travel. Nothing waits on a server across the world. The quick brown fox jumps over the lazy dog, and 0123456789 numbers line up neatly in tables.</p>
        <p style={{ marginTop: '1em' }}>Pairing type is about contrast and harmony: a distinctive heading face draws the eye, while a calm body face carries long reading without fatigue. <em>Italics</em> and <strong>bold</strong> should feel like part of the same family.</p>
        <blockquote style={{ fontFamily: heading, fontWeight: headingWeight, fontSize: 1.5 * bodySize, lineHeight: 1.25, margin: '1.2em 0', paddingLeft: '0.8em', borderLeft: '4px solid var(--cat)' }}>“Make it work, make it right, make it fast.”</blockquote>
      </article>
    </ToolLayout>
  );
}
export const designStudioTools: Record<string, ComponentType> = {
  'css-shadow': () => <ShadowStudio />,
  'border-radius': () => <ShadowStudio tab="radius" />,
  'gradient-generator': GradientGeneratorTool,
  'type-scale': TypeScaleTool,
  'spacing-calculator': SpacingCalculatorTool,
  'font-pairing': FontPairingTool,
};
