import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Download } from 'lucide-react';
import {
  Button, Checkbox, ColorInput, CopyButton, Field, Input, PanelSection,
  SegmentedControl, Select, Slider, Textarea, ToolActions, ToolLayout,
  downloadBlob, downloadText, useToolStatus,
} from '../shared/kit';
import { QrTooLongError, drawQr, makeQr, qrPayload, qrSvg } from './qr-engine';

const KINDS = [
  { value: 'url', label: 'Link' },
  { value: 'text', label: 'Text' },
  { value: 'wifi', label: 'Wi-Fi' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'sms', label: 'SMS' },
  { value: 'vcard', label: 'Contact' },
  { value: 'geo', label: 'Location' },
];
const FIELDS: Record<string, Array<{ key: string; label: string; area?: boolean; options?: string[]; type?: string }>> = {
  url: [{ key: 'url', label: 'URL' }],
  text: [{ key: 'text', label: 'Text', area: true }],
  wifi: [
    { key: 'ssid', label: 'Network name (SSID)' },
    { key: 'password', label: 'Password' },
    { key: 'security', label: 'Security', options: ['WPA', 'WEP', 'nopass'] },
    { key: 'hidden', label: 'Hidden network', type: 'check' },
  ],
  email: [{ key: 'to', label: 'To' }, { key: 'subject', label: 'Subject' }, { key: 'body', label: 'Message', area: true }],
  phone: [{ key: 'phone', label: 'Phone number' }],
  sms: [{ key: 'phone', label: 'Phone number' }, { key: 'message', label: 'Message', area: true }],
  vcard: [
    { key: 'first', label: 'First name' }, { key: 'last', label: 'Last name' },
    { key: 'org', label: 'Organization' }, { key: 'title', label: 'Job title' },
    { key: 'phone', label: 'Phone' }, { key: 'email', label: 'Email' }, { key: 'url', label: 'Website' },
  ],
  geo: [{ key: 'lat', label: 'Latitude' }, { key: 'lng', label: 'Longitude' }],
};
const DEFAULTS: Record<string, string> = {
  url: 'https://example.com', text: 'Everything runs in your browser.',
  ssid: 'Home Wi-Fi', password: '', security: 'WPA', first: 'Ada', last: 'Lovelace',
  lat: '51.5007', lng: '-0.1246', phone: '+1 415 555 0100',
};
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (255 & n) * 0.114) / 255);
};

function QrExact({ kind: initial = 'url' }: { kind?: string }) {
  const [kind, setKind] = useState(initial);
  const [values, setValues] = useState<Record<string, string>>(DEFAULTS);
  const [ecc, setEcc] = useState('M');
  const [fg, setFg] = useState('#111111');
  const [bg, setBg] = useState('#ffffff');
  const [margin, setMargin] = useState(4);
  const [rounded, setRounded] = useState(false);
  const [pngScale, setPngScale] = useState(16);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const payload = qrPayload(kind, values);
  const result = useMemo(() => {
    if (!payload.trim()) return { m: null, error: 'Enter some content.' };
    try { return { m: makeQr(payload, ecc), error: null }; }
    catch (e) { return { m: null, error: e instanceof QrTooLongError ? e.message : "Couldn’t create the QR code." }; }
  }, [payload, ecc]);
  const style = { fg, bg, margin, rounded };
  useEffect(() => {
    if (result.m && canvasRef.current) drawQr(canvasRef.current.getContext('2d'), result.m, style, pngScale);
  }, [result.m, fg, bg, margin, rounded, pngScale]);
  useToolStatus(result.error ? { text: result.error, tone: 'error' } : `Version ${result.m!.version} · ${result.m!.size}×${result.m!.size} modules · ${new TextEncoder().encode(payload).length} bytes`);
  const lowContrast = /^#[0-9a-f]{6}$/i.test(fg) && /^#[0-9a-f]{6}$/i.test(bg) && lum(bg) - lum(fg) < 0.4;
  const panel = (
    <>
      <PanelSection title="Content">
        <Field label="Type">{(id) => <Select id={id} value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}</Select>}</Field>
        {FIELDS[kind].map((f) => f.type === 'check' ? (
          <Checkbox key={f.key} label={f.label} checked={values[f.key] === 'true'} onChange={(v) => setValues({ ...values, [f.key]: String(v) })} />
        ) : f.options ? (
          <Field key={f.key} label={f.label}>
            <SegmentedControl label={f.label} size="xs" value={values[f.key] || f.options[0]} onChange={(v) => setValues({ ...values, [f.key]: v })} options={f.options.map((o) => ({ value: o, label: o === 'nopass' ? 'Open' : o }))} />
          </Field>
        ) : (
          <Field key={f.key} label={f.label}>
            {(id) => f.area ? <Textarea id={id} rows={3} value={values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} /> : <Input id={id} value={values[f.key] ?? ''} onChange={(e) => setValues({ ...values, [f.key]: e.target.value })} />}
          </Field>
        ))}
      </PanelSection>
      <PanelSection title="Style">
        <Field label="Error correction" hint="Higher survives damage and logos, but makes a denser code">
          <SegmentedControl label="Error correction" value={ecc} onChange={setEcc} options={['L', 'M', 'Q', 'H'].map((v) => ({ value: v, label: v }))} />
        </Field>
        <ColorInput label="Foreground" value={fg} onChange={setFg} />
        <ColorInput label="Background" value={bg} onChange={setBg} />
        {lowContrast && <p className="text-xs font-bold text-danger">Low contrast: many scanners need a dark code on a light background.</p>}
        <Slider label="Quiet zone" min={0} max={10} value={margin} onChange={setMargin} format={(v) => `${v} modules`} />
        <Slider label="PNG size" min={4} max={40} value={pngScale} onChange={setPngScale} format={(v) => `${v * ((result.m?.size ?? 25) + 2 * margin)}px`} />
        <Checkbox label="Round dots" checked={rounded} onChange={setRounded} />
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panel={panel} panelTitle="QR code" panelWidth={320}>
      <ToolActions>
        <CopyButton text={payload} label="Copy content" />
        <Button icon={Download} disabled={!result.m} onClick={() => result.m && downloadText(qrSvg(result.m, style), 'qr-code.svg', 'image/svg+xml')}>SVG</Button>
        <Button variant="primary" icon={Download} disabled={!result.m} onClick={() => canvasRef.current?.toBlob((b) => b && downloadBlob(b, 'qr-code.png'), 'image/png')}>PNG</Button>
      </ToolActions>
      <div className="flex h-full flex-col items-center justify-center gap-4 p-6">
        {result.m ? (
          <canvas ref={canvasRef} aria-label={`QR code for ${payload.slice(0, 80)}`} className="card max-h-[70vh] max-w-full p-0 [image-rendering:pixelated]" style={{ width: Math.min(480, (result.m.size + 2 * margin) * pngScale) }} />
        ) : <p className="card p-6 font-bold">{result.error}</p>}
        <code className="max-w-xl truncate font-mono text-xs text-secondary">{payload.split('\n')[0]}</code>
      </div>
    </ToolLayout>
  );
}

export const qrExactTools: Record<string, ComponentType> = {
  'qr-generator': () => <QrExact kind="url" />,
  'wifi-qr': () => <QrExact kind="wifi" />,
  'vcard-qr': () => <QrExact kind="vcard" />,
};
