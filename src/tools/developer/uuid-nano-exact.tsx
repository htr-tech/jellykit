import { useCallback, useEffect, useMemo, useState, type ComponentType } from 'react';
import { Download, RefreshCw } from 'lucide-react';
import {
  Button,
  CopyButton,
  downloadText,
  Field,
  Input,
  KeyValue,
  NumberInput,
  Pane,
  PlainTextArea,
  SegmentedControl,
  Switch,
  ToolActions,
  ToolPage,
  useHotkey,
  useToolStatus,
} from '../shared/kit';


function uuidString(bytes: Uint8Array): string {
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
function uuidV4(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (15 & b[6]) | 64;
  b[8] = (63 & b[8]) | 128;
  return uuidString(b);
}
function uuidV7(now = Date.now()): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  let ms = BigInt(now);
  for (let i = 5; i >= 0; i--) { b[i] = Number(255n & ms); ms >>= 8n; }
  b[6] = (15 & b[6]) | 112;
  b[8] = (63 & b[8]) | 128;
  return uuidString(b);
}
function nanoId(len: number): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

function inspectUuid(value: string) {
  const t = value.trim().toLowerCase().replace(/^urn:uuid:/, '').replace(/[{}]/g, '');
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(t)) {
    return { valid: false, version: null as number | null, variant: null as string | null, timestamp: null as Date | null };
  }
  if (t === '00000000-0000-0000-0000-000000000000') {
    return { valid: true, version: 0, variant: 'nil', timestamp: null };
  }
  const version = parseInt(t[14], 16);
  const variantByte = parseInt(t[19], 16);
  let timestamp: Date | null = null;
  if (version === 7) timestamp = new Date(parseInt(t.replace(/-/g, '').slice(0, 12), 16));
  if (version === 1) {
    const h = t.replace(/-/g, '');
    timestamp = new Date(Number((BigInt('0x' + h.slice(13, 16) + h.slice(8, 12) + h.slice(0, 8)) - 0x1b21dd213814000n) / 10000n));
  }
  return {
    valid: true,
    version,
    variant: variantByte >= 8 && variantByte <= 11 ? 'RFC 9562' : variantByte < 8 ? 'NCS (legacy)' : variantByte <= 13 ? 'Microsoft' : 'Reserved',
    timestamp,
  };
}

function UuidStudio({ kind = 'uuid' }: { kind?: 'uuid' | 'nano' }) {
  const [version, setVersion] = useState(kind === 'nano' ? 'nano' : '4');
  const [length, setLength] = useState(21);
  const [count, setCount] = useState(10);
  const [uppercase, setUppercase] = useState(false);
  const [hyphens, setHyphens] = useState(true);
  const [braces, setBraces] = useState(false);
  const [ids, setIds] = useState<string[]>([]);
  const [inspect, setInspect] = useState('');

  const generate = useCallback(() => {
    const n = Math.min(10000, Math.max(1, Math.floor(count) || 1));
    const out: string[] = [];
    for (let i = 0; i < n; i++) {
      out.push(version === 'nano' ? nanoId(length) : version === '4' ? uuidV4() : uuidV7());
    }
    setIds(out);
  }, [count, version, length]);
  useEffect(() => { generate(); }, [generate]);
  useHotkey('mod+enter', generate);

  const output = useMemo(() => version === 'nano'
    ? ids.join('\n')
    : ids.map((s) => {
        let out = hyphens === false ? s.replace(/-/g, '') : s;
        if (uppercase) out = out.toUpperCase();
        if (braces) out = `{${out}}`;
        return out;
      }).join('\n'), [ids, uppercase, hyphens, braces, version]);

  const info = inspect.trim() ? inspectUuid(inspect) : null;
  useToolStatus(`${ids.length.toLocaleString()} ${version === 'nano' ? 'Nano IDs' : `UUID v${version}`} generated with the browser's cryptographic RNG`);

  return (
    <ToolPage>
      <ToolActions>
        <CopyButton text={output} label="Copy all" />
        <Button variant="primary" icon={Download} onClick={() => downloadText(output + '\n', version === 'nano' ? 'nanoids.txt' : `uuids-v${version}.txt`)}>Export</Button>
      </ToolActions>
      <div className="flex flex-wrap items-end gap-4">
        <Field label="Version">
          <SegmentedControl
            label="UUID version"
            value={version}
            onChange={setVersion}
            options={[{ value: '4', label: 'v4 · random' }, { value: '7', label: 'v7 · time-ordered' }, { value: 'nano', label: 'Nano ID' }]}
          />
        </Field>
        {version === 'nano' && (
          <Field label="Length">
            {(id) => <NumberInput id={id} value={length} min={4} max={64} onChange={setLength} className="w-20" />}
          </Field>
        )}
        <Field label="How many">
          {(id) => <NumberInput id={id} value={count} min={1} max={10000} onChange={setCount} className="w-24" />}
        </Field>
        {version !== 'nano' && (
          <>
            <Switch label="Uppercase" checked={uppercase} onChange={setUppercase} />
            <Switch label="Hyphens" checked={hyphens} onChange={setHyphens} />
            <Switch label="Braces" checked={braces} onChange={setBraces} />
          </>
        )}
        <Button icon={RefreshCw} onClick={generate} title="Regenerate (mod+enter)" className="ml-auto">Regenerate</Button>
      </div>
      <Pane title={version === 'nano' ? 'Nano IDs' : 'UUIDs'} meta={`${ids.length.toLocaleString()} × ${version === 'nano' ? `${length} chars` : `v${version}`}`}>
        <PlainTextArea label={version === 'nano' ? 'Generated Nano IDs' : 'Generated UUIDs'} value={output} readOnly className="min-h-[320px]" />
      </Pane>
      <section className="card-flat p-3">
        <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Inspect a UUID</h2>
        <Input aria-label="UUID to inspect" placeholder="Paste a UUID" value={inspect} onChange={(e) => setInspect(e.target.value)} className="font-mono" />
        {info && (
          <dl className="mt-2">
            <KeyValue k="Valid" v={info.valid ? 'Yes' : 'No: expected 8-4-4-4-12 hex digits'} />
            {info.valid && (
              <>
                <KeyValue k="Version" v={info.version === 0 ? 'Nil UUID' : `v${info.version}`} />
                <KeyValue k="Variant" v={info.variant ?? ''} />
                {info.timestamp && <KeyValue k="Timestamp" v={`${info.timestamp.toISOString()} (${info.timestamp.toLocaleString()})`} />}
              </>
            )}
          </dl>
        )}
      </section>
    </ToolPage>
  );
}

export const uuidNanoExactTools: Record<string, ComponentType> = {
  'uuid-generator': () => <UuidStudio kind="uuid" />,
  'nanoid-generator': () => <UuidStudio kind="nano" />,
};
