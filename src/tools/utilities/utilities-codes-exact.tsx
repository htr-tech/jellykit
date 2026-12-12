import { useMemo, useState, type ComponentType } from 'react';
import { Download } from 'lucide-react';
import { Button, Checkbox, ColorInput, Field, Input, SegmentedControl, Slider, ToolActions, ToolPage, downloadBlob, downloadText, useToolStatus } from '../shared/kit';
import { BarcodeError, barcodeSvg, encodeBarcode } from './barcode-engine';

const FORMATS = [
  { value: 'code128', label: 'Code 128', sample: 'JELLYKIT-2025', hint: 'Letters, digits and symbols, shipping labels, inventory' },
  { value: 'ean13', label: 'EAN-13', sample: '400638133393', hint: '12 digits: retail products (check digit added)' },
  { value: 'upca', label: 'UPC-A', sample: '03600029145', hint: '11 digits: US/Canada retail (check digit added)' },
  { value: 'ean8', label: 'EAN-8', sample: '9638507', hint: '7 digits: small packages (check digit added)' },
  { value: 'code39', label: 'Code 39', sample: 'ABC-1234', hint: 'A–Z, 0–9 and - . $ / + % space' },
];
function BarcodeExact({ format: initial = 'code128' }: { format?: string }) {
  const [format, setFormat] = useState(initial);
  const [value, setValue] = useState(() => FORMATS.find((f) => f.value === initial)?.sample ?? 'JELLYKIT-2025');
  const [barWidth, setBarWidth] = useState(3);
  const [height, setHeight] = useState(110);
  const [showText, setShowText] = useState(true);
  const [fg, setFg] = useState('#111111');
  const [bg, setBg] = useState('#ffffff');
  const def = FORMATS.find((f) => f.value === format) ?? FORMATS[0];
  const result = useMemo(() => {
    try {
      return { svg: barcodeSvg(encodeBarcode(format, value), { module: barWidth, height, showText, fg, bg }), error: null };
    } catch (e) {
      return { svg: '', error: e instanceof BarcodeError ? e.message : "Couldn’t encode this value." };
    }
  }, [format, value, barWidth, height, showText, fg, bg]);
  useToolStatus(result.error ? { text: result.error, tone: 'error' } : `${def.label} ready`);
  const downloadPng = () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 2 * img.width; c.height = 2 * img.height;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => b && downloadBlob(b, `barcode-${format}.png`), 'image/png');
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(result.svg)}`;
  };
  return (
    <ToolPage wide>
      <ToolActions>
        <Button icon={Download} disabled={!result.svg} onClick={() => downloadText(result.svg, `barcode-${format}.svg`, 'image/svg+xml')}>SVG</Button>
        <Button variant="primary" icon={Download} disabled={!result.svg} onClick={downloadPng}>PNG</Button>
      </ToolActions>
      <section className="card flex flex-col gap-4 p-5">
        <SegmentedControl label="Format" value={format} onChange={(v) => { setFormat(v); setValue(FORMATS.find((f) => f.value === v)?.sample ?? ''); }} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} />
        <Field label="Value" hint={def.hint}>
          {(id) => <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!result.error} className="h-11 font-mono text-[17px]" />}
        </Field>
      </section>
      <div className="card checker flex min-h-[220px] items-center justify-center overflow-auto p-6">
        {result.error ? <p className="bg-[var(--surface)] p-3 font-bold text-danger">{result.error}</p> : <div aria-label={`Barcode for ${value}`} role="img" dangerouslySetInnerHTML={{ __html: result.svg }} />}
      </div>
      <section className="card grid gap-4 p-5 md:grid-cols-3">
        <Slider label="Bar width" min={1} max={6} value={barWidth} onChange={setBarWidth} format={(v) => `${v}px`} />
        <Slider label="Height" min={40} max={240} value={height} onChange={setHeight} format={(v) => `${v}px`} />
        <div className="flex flex-col gap-2">
          <Checkbox label="Show text" checked={showText} onChange={setShowText} />
          <ColorInput label="Bars" value={fg} onChange={setFg} />
          <ColorInput label="Background" value={bg} onChange={setBg} />
        </div>
      </section>
    </ToolPage>
  );
}

export const barcodeLiveTools: Record<string, ComponentType> = {
  'barcode-generator': () => <BarcodeExact format="code128" />,
  'ean-barcode': () => <BarcodeExact format="ean13" />,
  'upc-barcode': () => <BarcodeExact format="upca" />,
};
