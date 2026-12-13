import { useState, type CSSProperties } from 'react';
import { RotateCcw } from 'lucide-react';
import { toolBySlug, type Tool } from '../../data/catalog';
import {
  Button,
  Checkbox,
  ColorInput,
  CopyButton,
  Field,
  Input,
  PanelSection,
  Select,
  Slider,
  ToolActions,
  ToolLayout,
  useToolStatus,
} from '../shared/kit';

type Control =
  | { key: string; label: string; type: 'range'; min: number; max: number; unit?: string; default: number; step?: number }
  | { key: string; label: string; type: 'color'; default: string }
  | { key: string; label: string; type: 'text'; default: string }
  | { key: string; label: string; type: 'toggle'; default: boolean }
  | { key: string; label: string; type: 'select'; default: string; options: Array<{ value: string; label: string }> };

type Values = Record<string, string | number | boolean>;

type CssGenerator = {
  id: string;
  preview: string;
  controls: Control[];
  css: (v: Values) => string;
  style: (v: Values) => CSSProperties;
  stage?: (v: Values) => string;
  label?: (v: Values) => string;
};

function hexToRgb(hex: string): [number, number, number] {
  const raw = hex.replace('#', '');
  const value = parseInt(raw.length === 3 ? raw.replace(/./g, '$&$&') : raw.padEnd(6, '0').slice(0, 6), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

const rgba = (hex: string, alpha: number) => `rgba(${hexToRgb(hex).join(', ')}, ${+alpha.toFixed(3)})`;

function shade(hex: string, amount: number): string {
  const [r, g, b] = hexToRgb(hex).map((c) =>
    Math.round(Math.min(255, Math.max(0, amount > 0 ? c + (255 - c) * amount : c * (1 + amount)))),
  );
  return `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

const num = (v: Values, key: string) => Number(v[key]);
const str = (v: Values, key: string) => String(v[key]);

function blobRadius(seed: number, complexity: number): string {
  let state = seed >>> 0;
  const spread = 20 + 0.6 * complexity;
  const next = () =>
    Math.round(50 - spread / 2 + ((state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296) * spread);
  const [a, b, c, d] = [next(), next(), next(), next()];
  return `${a}% ${100 - a}% ${b}% ${100 - b}% / ${c}% ${d}% ${100 - d}% ${100 - c}%`;
}

function noiseUrl(freq: number, octaves: number, alpha: number): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${octaves}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`;
  return `url("data:image/svg+xml,${svg.replace(/"/g, "'").replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
}

function textShadowCss(v: Values): string {
  const layers = Math.max(1, num(v, 'layers'));
  const color = rgba(str(v, 'color'), num(v, 'opacity') / 100);
  if (layers === 1) return `${num(v, 'x')}px ${num(v, 'y')}px ${num(v, 'blur')}px ${color}`;
  return Array.from({ length: layers }, (_, i) => {
    const scale = (i + 1) / layers;
    return `${Math.round(num(v, 'x') * scale)}px ${Math.round(num(v, 'y') * scale)}px ${num(v, 'blur')}px ${color}`;
  }).join(', ');
}

function neumorphismCss(v: Values): string {
  const base = str(v, 'color');
  const distance = num(v, 'distance');
  const blur = num(v, 'blur');
  const intensity = num(v, 'intensity') / 100;
  const dark = shade(base, -(1.4 * intensity));
  const light = shade(base, 2.2 * intensity);
  const shape = str(v, 'shape');
  const shadow =
    shape === 'pressed'
      ? `inset ${distance}px ${distance}px ${blur}px ${dark}, inset -${distance}px -${distance}px ${blur}px ${light}`
      : `${distance}px ${distance}px ${blur}px ${dark}, -${distance}px -${distance}px ${blur}px ${light}`;
  const bg =
    shape === 'concave'
      ? `linear-gradient(145deg, ${shade(base, -0.07)}, ${shade(base, 0.07)})`
      : shape === 'convex'
        ? `linear-gradient(145deg, ${shade(base, 0.07)}, ${shade(base, -0.07)})`
        : base;
  return `border-radius: ${num(v, 'radius')}px;
background: ${bg};
box-shadow: ${shadow};`;
}

function buttonCss(v: Values): string {
  const bg = str(v, 'bg');
  const fg = str(v, 'fg');
  const style = str(v, 'style');
  const base = `  padding: ${num(v, 'py')}px ${num(v, 'px')}px;
  border-radius: ${num(v, 'radius')}px;
  font-size: ${num(v, 'font')}px;
  font-weight: ${str(v, 'weight')};
  cursor: pointer;
  transition: transform 120ms ease, box-shadow 120ms ease, background 120ms ease;`;
  const look =
    style === 'outline'
      ? `  background: transparent;
  color: ${bg};
  border: 2px solid ${bg};`
      : style === 'brutal'
        ? `  background: ${bg};
  color: ${fg};
  border: 2px solid #111111;
  box-shadow: 4px 4px 0 #111111;`
        : style === 'soft'
          ? `  background: ${bg};
  color: ${fg};
  border: 0;
  box-shadow: 0 6px 18px ${rgba(bg, 0.45)};`
          : `  background: ${bg};
  color: ${fg};
  border: 0;`;
  const hover =
    style === 'brutal'
      ? '  transform: translate(-2px, -2px);\n  box-shadow: 6px 6px 0 #111111;'
      : style === 'outline'
        ? `  background: ${bg};
  color: ${fg};`
        : `  background: ${shade(bg, -0.12)};`;
  const active =
    style === 'brutal'
      ? '  transform: translate(2px, 2px);\n  box-shadow: 1px 1px 0 #111111;'
      : '  transform: translateY(1px);';
  return `.button {
${look}
${base}
}
.button:hover {
${hover}
}
.button:active {
${active}
}`;
}

function parseCss(css: string): CSSProperties {
  const out: Record<string, string> = {};
  for (const chunk of css.split(/;\s*\n?|\n/)) {
    const m = chunk.trim().match(/^([a-z-]+)\s*:\s*(.+)$/i);
    if (!m) continue;
    const prop = m[1].replace(/^-webkit-/, 'Webkit-').replace(/-([a-z])/gi, (_, c: string) => c.toUpperCase());
    out[prop] = m[2].replace(/;$/, '');
  }
  return out as CSSProperties;
}

export const CSS_GENERATORS: Record<string, CssGenerator> = {
  'text-shadow': {
    id: 'text-shadow',
    preview: 'text',
    controls: [
      { key: 'text', label: 'Preview text', type: 'text', default: 'Jellykit' },
      { key: 'x', label: 'Offset X', type: 'range', min: -40, max: 40, unit: 'px', default: 6 },
      { key: 'y', label: 'Offset Y', type: 'range', min: -40, max: 40, unit: 'px', default: 6 },
      { key: 'blur', label: 'Blur', type: 'range', min: 0, max: 40, unit: 'px', default: 0 },
      { key: 'color', label: 'Shadow color', type: 'color', default: '#111111' },
      { key: 'opacity', label: 'Shadow opacity', type: 'range', min: 0, max: 100, unit: '%', default: 100 },
      { key: 'fg', label: 'Text color', type: 'color', default: '#FFD84D' },
      { key: 'size', label: 'Font size', type: 'range', min: 16, max: 160, unit: 'px', default: 96 },
      { key: 'layers', label: 'Layers (3D)', type: 'range', min: 1, max: 12, default: 1 },
    ],
    css: (v) => `color: ${str(v, 'fg')};
text-shadow: ${textShadowCss(v)};`,
    style: (v) => ({
      color: str(v, 'fg'),
      textShadow: textShadowCss(v),
      fontSize: num(v, 'size'),
      fontWeight: 900,
      letterSpacing: '-0.04em',
    }),
    label: (v) => str(v, 'text'),
  },
  glassmorphism: {
    id: 'glassmorphism',
    preview: 'glass',
    controls: [
      { key: 'blur', label: 'Blur', type: 'range', min: 0, max: 40, unit: 'px', default: 14 },
      { key: 'tint', label: 'Tint', type: 'color', default: '#ffffff' },
      { key: 'alpha', label: 'Transparency', type: 'range', min: 0, max: 100, unit: '%', default: 22 },
      { key: 'saturate', label: 'Saturation', type: 'range', min: 100, max: 200, unit: '%', default: 160 },
      { key: 'border', label: 'Border opacity', type: 'range', min: 0, max: 100, unit: '%', default: 35 },
      { key: 'radius', label: 'Radius', type: 'range', min: 0, max: 48, unit: 'px', default: 20 },
    ],
    css: (v) => `background: ${rgba(str(v, 'tint'), num(v, 'alpha') / 100)};
backdrop-filter: blur(${num(v, 'blur')}px) saturate(${num(v, 'saturate')}%);
-webkit-backdrop-filter: blur(${num(v, 'blur')}px) saturate(${num(v, 'saturate')}%);
border: 1px solid ${rgba(str(v, 'tint'), num(v, 'border') / 100)};
border-radius: ${num(v, 'radius')}px;
box-shadow: 0 8px 32px rgba(0, 0, 0, 0.18);`,
    style: (v) => ({
      background: rgba(str(v, 'tint'), num(v, 'alpha') / 100),
      backdropFilter: `blur(${num(v, 'blur')}px) saturate(${num(v, 'saturate')}%)`,
      WebkitBackdropFilter: `blur(${num(v, 'blur')}px) saturate(${num(v, 'saturate')}%)`,
      border: `1px solid ${rgba(str(v, 'tint'), num(v, 'border') / 100)}`,
      borderRadius: num(v, 'radius'),
      boxShadow: '0 8px 32px rgba(0,0,0,.18)',
    }),
    stage: () =>
      'radial-gradient(circle at 25% 30%, #FF6B5E 0 18%, transparent 19%), radial-gradient(circle at 75% 70%, #4D6FFF 0 22%, transparent 23%), linear-gradient(135deg, #FFD84D, #B8A7FF)',
  },
  neumorphism: {
    id: 'neumorphism',
    preview: 'surface',
    controls: [
      { key: 'color', label: 'Surface color', type: 'color', default: '#e0e5ec' },
      {
        key: 'shape',
        label: 'Shape',
        type: 'select',
        default: 'flat',
        options: [
          { value: 'flat', label: 'Flat' },
          { value: 'concave', label: 'Concave' },
          { value: 'convex', label: 'Convex' },
          { value: 'pressed', label: 'Pressed' },
        ],
      },
      { key: 'distance', label: 'Distance', type: 'range', min: 2, max: 40, unit: 'px', default: 14 },
      { key: 'blur', label: 'Blur', type: 'range', min: 0, max: 80, unit: 'px', default: 28 },
      { key: 'intensity', label: 'Intensity', type: 'range', min: 5, max: 60, unit: '%', default: 18 },
      { key: 'radius', label: 'Radius', type: 'range', min: 0, max: 100, unit: 'px', default: 32 },
    ],
    css: neumorphismCss,
    style: (v) => parseCss(neumorphismCss(v)),
    stage: (v) => str(v, 'color'),
  },
  'neo-brutalism': {
    id: 'neo-brutalism',
    preview: 'box',
    controls: [
      { key: 'bg', label: 'Background', type: 'color', default: '#FFD84D' },
      { key: 'ink', label: 'Border & shadow', type: 'color', default: '#111111' },
      { key: 'border', label: 'Border width', type: 'range', min: 1, max: 6, unit: 'px', default: 2 },
      { key: 'offset', label: 'Shadow offset', type: 'range', min: 0, max: 16, unit: 'px', default: 6 },
      { key: 'radius', label: 'Radius', type: 'range', min: 0, max: 24, unit: 'px', default: 8 },
      { key: 'hover', label: 'Tactile hover/press', type: 'toggle', default: true },
    ],
    css: (v) => {
      const offset = num(v, 'offset');
      const base = `.card {
  background: ${str(v, 'bg')};
  border: ${num(v, 'border')}px solid ${str(v, 'ink')};
  border-radius: ${num(v, 'radius')}px;
  box-shadow: ${offset}px ${offset}px 0 ${str(v, 'ink')};
  transition: transform 120ms ease, box-shadow 120ms ease;
}`;
      return v.hover
        ? `${base}
.card:hover {
  transform: translate(-2px, -2px);
  box-shadow: ${offset + 2}px ${offset + 2}px 0 ${str(v, 'ink')};
}
.card:active {
  transform: translate(${Math.round(offset / 2)}px, ${Math.round(offset / 2)}px);
  box-shadow: ${Math.round(offset / 3)}px ${Math.round(offset / 3)}px 0 ${str(v, 'ink')};
}`
        : base;
    },
    style: (v) => ({
      background: str(v, 'bg'),
      border: `${num(v, 'border')}px solid ${str(v, 'ink')}`,
      borderRadius: num(v, 'radius'),
      boxShadow: `${num(v, 'offset')}px ${num(v, 'offset')}px 0 ${str(v, 'ink')}`,
    }),
  },
  button: {
    id: 'button',
    preview: 'button',
    controls: [
      { key: 'text', label: 'Label', type: 'text', default: 'Get started' },
      { key: 'bg', label: 'Background', type: 'color', default: '#4D6FFF' },
      { key: 'fg', label: 'Text', type: 'color', default: '#ffffff' },
      { key: 'px', label: 'Padding X', type: 'range', min: 4, max: 48, unit: 'px', default: 22 },
      { key: 'py', label: 'Padding Y', type: 'range', min: 2, max: 28, unit: 'px', default: 12 },
      { key: 'radius', label: 'Radius', type: 'range', min: 0, max: 40, unit: 'px', default: 10 },
      { key: 'font', label: 'Font size', type: 'range', min: 11, max: 28, unit: 'px', default: 16 },
      {
        key: 'weight',
        label: 'Weight',
        type: 'select',
        default: '700',
        options: ['400', '500', '600', '700', '800', '900'].map((value) => ({ value, label: value })),
      },
      {
        key: 'style',
        label: 'Style',
        type: 'select',
        default: 'solid',
        options: [
          { value: 'solid', label: 'Solid' },
          { value: 'outline', label: 'Outline' },
          { value: 'brutal', label: 'Neo-brutal' },
          { value: 'soft', label: 'Soft shadow' },
        ],
      },
    ],
    css: buttonCss,
    style: (v) => parseCss(buttonCss(v).split('\n}')[0].replace(/^\.button \{\n/, '')),
    label: (v) => str(v, 'text'),
  },
  blob: {
    id: 'blob',
    preview: 'blob',
    controls: [
      { key: 'seed', label: 'Shape', type: 'range', min: 1, max: 999, default: 42 },
      { key: 'complexity', label: 'Randomness', type: 'range', min: 0, max: 100, unit: '%', default: 60 },
      { key: 'bg', label: 'Fill', type: 'color', default: '#B8F34A' },
      { key: 'outline', label: 'Ink outline', type: 'toggle', default: true },
    ],
    css: (v) => `border-radius: ${blobRadius(num(v, 'seed'), num(v, 'complexity'))};
background: ${str(v, 'bg')};${v.outline ? '\nborder: 2px solid #111;' : ''}`,
    style: (v) => ({
      borderRadius: blobRadius(num(v, 'seed'), num(v, 'complexity')),
      background: str(v, 'bg'),
      border: v.outline ? '2px solid #111' : undefined,
    }),
  },
  noise: {
    id: 'noise',
    preview: 'box',
    controls: [
      { key: 'bg', label: 'Base color', type: 'color', default: '#4D6FFF' },
      { key: 'freq', label: 'Grain size', type: 'range', min: 20, max: 200, default: 80 },
      { key: 'octaves', label: 'Detail', type: 'range', min: 1, max: 6, default: 3 },
      { key: 'opacity', label: 'Strength', type: 'range', min: 5, max: 100, unit: '%', default: 45 },
    ],
    css: (v) => `background-color: ${str(v, 'bg')};
background-image: ${noiseUrl(num(v, 'freq') / 100, num(v, 'octaves'), num(v, 'opacity') / 100)};`,
    style: (v) => ({
      backgroundColor: str(v, 'bg'),
      backgroundImage: noiseUrl(num(v, 'freq') / 100, num(v, 'octaves'), num(v, 'opacity') / 100),
      border: '2px solid #111',
    }),
  },
};

export function CssGeneratorTool({ generator, tool }: { generator: string; tool?: Tool }) {
  const spec = CSS_GENERATORS[generator] ?? CSS_GENERATORS['neo-brutalism'];
  const defaults = () => Object.fromEntries(spec.controls.map((c) => [c.key, c.default]));
  const [values, setValues] = useState<Values>(defaults);
  const css = spec.css(values);
  const style = spec.style(values);
  useToolStatus(`${css.split('\n').length} lines of CSS`);

  const set = (key: string, value: string | number | boolean) => setValues((prev) => ({ ...prev, [key]: value }));
  const label = spec.label?.(values);

  const panel = (
    <PanelSection title={tool?.name ?? 'Controls'}>
      {spec.controls.map((control) => {
        if (control.type === 'range') {
          return (
            <Slider
              key={control.key}
              label={control.label}
              min={control.min}
              max={control.max}
              step={control.step ?? 1}
              value={Number(values[control.key])}
              onChange={(value) => set(control.key, value)}
              format={(value) => `${value}${control.unit ?? ''}`}
            />
          );
        }
        if (control.type === 'color') {
          return (
            <ColorInput
              key={control.key}
              label={control.label}
              value={String(values[control.key])}
              onChange={(value) => set(control.key, value)}
            />
          );
        }
        if (control.type === 'select') {
          return (
            <Field key={control.key} label={control.label}>
              {(id) => (
                <Select id={id} value={String(values[control.key])} onChange={(e) => set(control.key, e.target.value)}>
                  {control.options.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          );
        }
        if (control.type === 'toggle') {
          return (
            <Checkbox
              key={control.key}
              label={control.label}
              checked={Boolean(values[control.key])}
              onChange={(checked) => set(control.key, checked)}
            />
          );
        }
        return (
          <Field key={control.key} label={control.label}>
            {(id) => (
              <Input id={id} value={String(values[control.key])} onChange={(e) => set(control.key, e.target.value)} />
            )}
          </Field>
        );
      })}
    </PanelSection>
  );

  const stage = spec.stage?.(values);
  let preview;
  if (spec.preview === 'text') {
    preview = (
      <span style={style} className="max-w-full text-center leading-none break-words">
        {label}
      </span>
    );
  } else if (spec.preview === 'button') {
    preview = (
      <button type="button" style={style}>
        {label}
      </button>
    );
  } else if (spec.preview === 'glass') {
    preview = (
      <div style={style} className="flex h-56 w-80 max-w-full flex-col justify-end p-6 text-white">
        <span className="text-xl font-black">Frosted card</span>
        <span className="text-sm opacity-90">Content stays readable on busy backgrounds.</span>
      </div>
    );
  } else if (spec.preview === 'blob') {
    preview = <div style={style} className="size-64 max-w-full transition-[border-radius] duration-500" />;
  } else if (spec.preview === 'surface') {
    preview = <div style={style} className="size-56" />;
  } else {
    preview = (
      <div
        style={style}
        className="flex h-48 w-72 max-w-full items-end p-5 text-[#111] transition-[transform,box-shadow] duration-150 hover:-translate-x-0.5 hover:-translate-y-0.5"
      >
        <span className="text-xl font-black uppercase">Preview</span>
      </div>
    );
  }

  return (
    <ToolLayout panel={panel} panelTitle="Controls" panelWidth={320}>
      <ToolActions>
        <Button variant="ghost" icon={RotateCcw} onClick={() => setValues(defaults())}>
          Reset
        </Button>
        <CopyButton text={css} label="Copy CSS" />
      </ToolActions>
      <div className="flex h-full min-h-0 flex-col gap-4 p-5">
        <div
          className="flex min-h-[300px] flex-1 items-center justify-center overflow-hidden rounded-[var(--r-lg)] border border-[var(--edge)] p-8"
          style={{ background: stage ?? 'var(--paper-2)' }}
        >
          {preview}
        </div>
        <pre
          className="card-flat max-h-64 shrink-0 overflow-auto p-4 font-mono text-[12.5px] leading-relaxed"
          aria-label="Generated CSS"
        >
          {css}
        </pre>
      </div>
    </ToolLayout>
  );
}

function makeCssTool(slug: string, generator: string) {
  return function CssGeneratorPage() {
    return <CssGeneratorTool generator={generator} tool={toolBySlug[slug]} />;
  };
}

export const cssGeneratorTools = {
  'text-shadow-generator': makeCssTool('text-shadow-generator', 'text-shadow'),
  'glassmorphism-generator': makeCssTool('glassmorphism-generator', 'glassmorphism'),
  'css-button-generator': makeCssTool('css-button-generator', 'button'),
  'css-blob-generator': makeCssTool('css-blob-generator', 'blob'),
  'css-noise-generator': makeCssTool('css-noise-generator', 'noise'),
  'neumorphism-generator': makeCssTool('neumorphism-generator', 'neumorphism'),
  'neo-brutalism-generator': makeCssTool('neo-brutalism-generator', 'neo-brutalism'),
};
