import { useState, type ComponentType } from 'react';
import { ArrowDownUp } from 'lucide-react';
import { CopyButton, Field, IconButton, Input, Select, ToolPage, cn, useToolStatus } from '../shared/kit';

type Unit = { id: string; name: string; symbol: string; factor?: number; toBase?: (v: number) => number; fromBase?: (v: number) => number };
type Category = { id: string; name: string; units: Unit[] };
const m = (id: string, name: string, symbol: string, factor: number): Unit => ({ id, name, symbol, factor });
const CATEGORIES: Category[] = [
  { id: 'length', name: 'Length', units: [m('nm', 'Nanometer', 'nm', 1e-9), m('um', 'Micrometer', 'µm', 1e-6), m('mm', 'Millimeter', 'mm', 0.001), m('cm', 'Centimeter', 'cm', 0.01), m('m', 'Meter', 'm', 1), m('km', 'Kilometer', 'km', 1e3), m('in', 'Inch', 'in', 0.0254), m('ft', 'Foot', 'ft', 0.3048), m('yd', 'Yard', 'yd', 0.9144), m('mi', 'Mile', 'mi', 1609.344), m('nmi', 'Nautical mile', 'nmi', 1852), m('pt', 'Point (typographic)', 'pt', 0.0254 / 72), m('px', 'CSS pixel (96 dpi)', 'px', 0.0254 / 96)] },
  { id: 'area', name: 'Area', units: [m('mm2', 'Square millimeter', 'mm²', 1e-6), m('cm2', 'Square centimeter', 'cm²', 1e-4), m('m2', 'Square meter', 'm²', 1), m('ha', 'Hectare', 'ha', 1e4), m('km2', 'Square kilometer', 'km²', 1e6), m('in2', 'Square inch', 'in²', 64516e-8), m('ft2', 'Square foot', 'ft²', 0.09290304), m('yd2', 'Square yard', 'yd²', 0.83612736), m('ac', 'Acre', 'ac', 4046.8564224), m('mi2', 'Square mile', 'mi²', 2589988.110336)] },
  { id: 'volume', name: 'Volume', units: [m('ml', 'Milliliter', 'mL', 0.001), m('l', 'Liter', 'L', 1), m('m3', 'Cubic meter', 'm³', 1e3), m('tsp', 'Teaspoon (US)', 'tsp', 0.00492892159375), m('tbsp', 'Tablespoon (US)', 'tbsp', 0.01478676478125), m('floz', 'Fluid ounce (US)', 'fl oz', 0.0295735295625), m('cup', 'Cup (US)', 'cup', 0.2365882365), m('pt', 'Pint (US)', 'pt', 0.473176473), m('qt', 'Quart (US)', 'qt', 0.946352946), m('gal', 'Gallon (US)', 'gal', 3.785411784), m('galuk', 'Gallon (UK)', 'gal (UK)', 4.54609), m('in3', 'Cubic inch', 'in³', 0.016387064), m('ft3', 'Cubic foot', 'ft³', 28.316846592)] },
  { id: 'mass', name: 'Mass', units: [m('mg', 'Milligram', 'mg', 1e-6), m('g', 'Gram', 'g', 0.001), m('kg', 'Kilogram', 'kg', 1), m('t', 'Metric ton', 't', 1e3), m('oz', 'Ounce', 'oz', 0.028349523125), m('lb', 'Pound', 'lb', 0.45359237), m('st', 'Stone', 'st', 6.35029318), m('ton', 'Short ton (US)', 'ton', 907.18474)] },
  { id: 'temperature', name: 'Temperature', units: [
    { id: 'c', name: 'Celsius', symbol: '°C', toBase: (v) => v, fromBase: (v) => v },
    { id: 'f', name: 'Fahrenheit', symbol: '°F', toBase: (v) => ((v - 32) * 5) / 9, fromBase: (v) => (9 * v) / 5 + 32 },
    { id: 'k', name: 'Kelvin', symbol: 'K', toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 },
    { id: 'r', name: 'Rankine', symbol: '°R', toBase: (v) => ((v - 491.67) * 5) / 9, fromBase: (v) => (v + 273.15) * 9 / 5 },
  ] },
  { id: 'speed', name: 'Speed', units: [m('mps', 'Meters per second', 'm/s', 1), m('kph', 'Kilometers per hour', 'km/h', 1 / 3.6), m('mph', 'Miles per hour', 'mph', 0.44704), m('kn', 'Knot', 'kn', 1852 / 3600), m('fps', 'Feet per second', 'ft/s', 0.3048)] },
  { id: 'time', name: 'Time', units: [m('ns', 'Nanosecond', 'ns', 1e-9), m('us', 'Microsecond', 'µs', 1e-6), m('ms', 'Millisecond', 'ms', 0.001), m('s', 'Second', 's', 1), m('min', 'Minute', 'min', 60), m('h', 'Hour', 'h', 3600), m('d', 'Day', 'd', 86400), m('wk', 'Week', 'wk', 604800), m('mo', 'Month (avg)', 'mo', 2629746), m('yr', 'Year (avg)', 'yr', 31556952)] },
  { id: 'data', name: 'Data', units: [m('bit', 'Bit', 'bit', 1 / 8), m('B', 'Byte', 'B', 1), m('KB', 'Kilobyte', 'KB', 1e3), m('MB', 'Megabyte', 'MB', 1e6), m('GB', 'Gigabyte', 'GB', 1e9), m('TB', 'Terabyte', 'TB', 1e12), m('KiB', 'Kibibyte', 'KiB', 1024), m('MiB', 'Mebibyte', 'MiB', 1048576), m('GiB', 'Gibibyte', 'GiB', 1073741824), m('TiB', 'Tebibyte', 'TiB', 1099511627776)] },
  { id: 'pressure', name: 'Pressure', units: [m('pa', 'Pascal', 'Pa', 1), m('kpa', 'Kilopascal', 'kPa', 1e3), m('bar', 'Bar', 'bar', 1e5), m('atm', 'Atmosphere', 'atm', 101325), m('psi', 'Pounds per sq inch', 'psi', 6894.757293168), m('mmhg', 'mm of mercury', 'mmHg', 133.322387415)] },
  { id: 'energy', name: 'Energy', units: [m('j', 'Joule', 'J', 1), m('kj', 'Kilojoule', 'kJ', 1e3), m('cal', 'Calorie', 'cal', 4.184), m('kcal', 'Kilocalorie', 'kcal', 4184), m('wh', 'Watt-hour', 'Wh', 3600), m('kwh', 'Kilowatt-hour', 'kWh', 36e5), m('btu', 'BTU', 'BTU', 1055.05585262)] },
  { id: 'angle', name: 'Angle', units: [m('deg', 'Degree', '°', Math.PI / 180), m('rad', 'Radian', 'rad', 1), m('grad', 'Gradian', 'grad', Math.PI / 200), m('turn', 'Turn', 'turn', 2 * Math.PI), m('arcmin', 'Arcminute', '′', Math.PI / 10800), m('arcsec', 'Arcsecond', '″', Math.PI / 648e3)] },
];

function convertUnit(v: number, from: Unit, to: Unit) {
  const base = from.toBase ? from.toBase(v) : v * (from.factor ?? 1);
  return to.fromBase ? to.fromBase(base) : base / (to.factor ?? 1);
}
function fmtUnit(v: number, digits = 10) {
  if (!Number.isFinite(v)) return '-';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e15 || a < 1e-9) return v.toExponential(6).replace(/\.?0+e/, 'e');
  return Number(v.toPrecision(digits)).toLocaleString(undefined, { maximumFractionDigits: 12 });
}

function UnitConverterExact({ category: initial = 'length' }: { category?: string }) {
  const defaultCat = CATEGORIES.find((c) => c.id === initial) ?? CATEGORIES[0];
  const [cat, setCat] = useState(defaultCat.id);
  const active = CATEGORIES.find((c) => c.id === cat) ?? CATEGORIES[0];
  const [fromId, setFromId] = useState(defaultCat.id === 'length' ? 'm' : defaultCat.units[0].id);
  const [toId, setToId] = useState(defaultCat.id === 'length' ? 'ft' : defaultCat.units[1]?.id ?? defaultCat.units[0].id);
  const [raw, setRaw] = useState('1');
  const from = active.units.find((u) => u.id === fromId) ?? active.units[0];
  const to = active.units.find((u) => u.id === toId) ?? active.units[1] ?? active.units[0];
  const value = Number(raw.replace(/,/g, ''));
  const valid = raw.trim() !== '' && Number.isFinite(value);
  const result = valid ? convertUnit(value, from, to) : NaN;
  useToolStatus(valid ? `${fmtUnit(value)} ${from.symbol} = ${fmtUnit(result)} ${to.symbol}` : { text: 'Enter a number', tone: 'error' });
  return (
    <ToolPage>
      <div role="tablist" aria-label="Category" className="flex flex-wrap gap-1">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            role="tab"
            type="button"
            aria-selected={c.id === cat}
            onClick={() => { setCat(c.id); setFromId(c.units[0].id); setToId(c.units[1]?.id ?? c.units[0].id); }}
            className={cn('h-7 rounded-md px-2.5 text-sm', c.id === cat ? 'bg-active text-primary' : 'text-secondary hover:bg-hover')}
          >
            {c.name}
          </button>
        ))}
      </div>
      <div className="grid items-end gap-3 card-flat p-4 md:grid-cols-[1fr_auto_1fr]">
        <div className="flex flex-col gap-2">
          <Field label="From">
            {(id) => (
              <Select id={id} value={from.id} onChange={(e) => setFromId(e.target.value)}>
                {active.units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
              </Select>
            )}
          </Field>
          <Input aria-label="Value" value={raw} onChange={(e) => setRaw(e.target.value)} inputMode="decimal" className="h-10 text-lg tabular-nums" aria-invalid={!valid} />
        </div>
        <IconButton icon={ArrowDownUp} label="Swap units" variant="secondary" className="mb-1.5 md:rotate-90" onClick={() => { setFromId(to.id); setToId(from.id); }} />
        <div className="flex flex-col gap-2">
          <Field label="To">
            {(id) => (
              <Select id={id} value={to.id} onChange={(e) => setToId(e.target.value)}>
                {active.units.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.symbol})</option>)}
              </Select>
            )}
          </Field>
          <div className="flex h-10 items-center gap-2 rounded-md border border-default bg-elevated px-2 text-lg tabular-nums">
            <span className="min-w-0 flex-1 truncate">{valid ? fmtUnit(result) : '-'}</span>
            <CopyButton iconOnly size="xs" label="Copy result" text={valid ? String(Number(result.toPrecision(12))) : ''} disabled={!valid} />
          </div>
        </div>
      </div>
      <section>
        <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">{valid ? `${fmtUnit(value)} ${from.symbol} in every ${active.name.toLowerCase()} unit` : 'All units'}</h2>
        <ul className="divide-y divide-subtle rounded-[var(--r-lg)] border border-[var(--edge)]">
          {active.units.map((u) => {
            const v = valid ? convertUnit(value, from, u) : NaN;
            return (
              <li key={u.id} className={cn('flex items-center gap-3 px-3 py-2', u.id === from.id && 'bg-hover/40')}>
                <span className="w-44 truncate text-sm text-secondary">{u.name}</span>
                <span className="min-w-0 flex-1 truncate text-right font-mono text-sm text-primary tabular-nums">{valid ? fmtUnit(v) : '-'}</span>
                <span className="w-12 text-xs text-muted">{u.symbol}</span>
                <CopyButton iconOnly size="xs" label={`Copy ${u.name}`} text={valid ? String(Number(v.toPrecision(12))) : ''} disabled={!valid} />
              </li>
            );
          })}
        </ul>
        {active.id === 'data' && <p className="mt-2 text-xs text-muted">KB/MB/GB are decimal (1000); KiB/MiB/GiB are binary (1024).</p>}
      </section>
    </ToolPage>
  );
}

export const unitConverterLiveTools: Record<string, ComponentType> = {
  'unit-converter': () => <UnitConverterExact category="length" />,
  'length-converter': () => <UnitConverterExact category="length" />,
  'area-converter': () => <UnitConverterExact category="area" />,
  'volume-converter': () => <UnitConverterExact category="volume" />,
  'weight-converter': () => <UnitConverterExact category="mass" />,
  'temperature-converter': () => <UnitConverterExact category="temperature" />,
  'speed-converter': () => <UnitConverterExact category="speed" />,
  'bytes-converter': () => <UnitConverterExact category="data" />,
};
