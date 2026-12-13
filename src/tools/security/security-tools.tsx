import { Fragment, useEffect, useId, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import exifr from 'exifr';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileLock2,
  FolderOpen,
  Info,
  KeyRound,
  Lock,
  LockOpen,
  MapPin,
  RefreshCw,
  ScanEye,
  ShieldAlert,
  ShieldCheck,
  TriangleAlert,
  X,
  XCircle,
} from 'lucide-react';
import {
  Button,
  CopyButton,
  ErrorNotice,
  Field,
  FileDropZone,
  Input,
  SegmentedControl,
  Select,
  Switch,
  Tabs,
  ToolActions,
  ToolPage,
  cn,
  copyText,
  downloadBlob,
  formatBytes,
  toast,
  baseName,
  useFilePicker,
  useObjectUrl,
  useToolStatus,
} from '../shared/kit';
import { usePendingFile } from '../shared/ui';


function Notice({ tone = 'info', title, children }: { tone?: 'info' | 'warning'; title?: string; children: ReactNode }) {
  const warning = tone === 'warning';
  return (
    <div
      role={warning ? 'status' : undefined}
      className={cn(
        'flex gap-2.5 rounded-[var(--r)] border-2 p-3 text-[13px] leading-relaxed border-[var(--edge)] text-primary',
        warning ? 'bg-[color-mix(in_srgb,var(--yellow)_35%,var(--surface))]' : 'bg-[var(--surface)]',
      )}
    >
      {warning ? (
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      ) : (
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      )}
      <div className="min-w-0">
        {title && <p className="mb-0.5 font-bold text-primary">{title}</p>}
        {children}
      </div>
    </div>
  );
}

function IconAction({ label, onClick, icon: Icon, disabled }: { label: string; onClick: () => void; icon: typeof Copy; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] hover:bg-hover active:bg-active disabled:pointer-events-none disabled:opacity-35"
    >
      <Icon className="size-4" strokeWidth={2.25} aria-hidden="true" />
    </button>
  );
}

function PaneCard({
  title,
  actions,
  children,
  className,
}: {
  title: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('flex min-h-0 min-w-0 flex-col overflow-hidden card-flat', className)}>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
        <h2 className="label text-primary">{title}</h2>
        {actions && <div className="ml-auto flex items-center gap-0.5">{actions}</div>}
      </header>
      {children}
    </section>
  );
}


function b64urlToText(part: string): string {
  const b = part.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc1OTU3MjgwMCwiZXhwIjoxOTE3MzM5MjAwfQ.E3wSB2OFFn7mbo4w3J7KNaExbU4b3ukFZGcNOTX6yUo';

function fmtClaimDate(sec: number): string {
  const d = new Date(sec * 1000);
  const diffSec = Math.round((d.getTime() - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  const years = Math.round(abs / (86400 * 365));
  if (abs >= 86400 * 365) {
    if (years === 1 && diffSec < 0) return `${d.toLocaleString()} (last year)`;
    const rel = `${years} ${years === 1 ? 'year' : 'years'}`;
    return `${d.toLocaleString()} (${diffSec >= 0 ? `in ${rel}` : `${rel} ago`})`;
  }
  const rel = abs >= 86400
    ? `${Math.round(abs / 86400)} d`
    : abs >= 3600
      ? `${Math.round(abs / 3600)} h`
      : `${Math.round(abs / 60)} min`;
  return `${d.toLocaleString()} (${diffSec >= 0 ? `in ${rel}` : `${rel} ago`})`;
}

const CLAIM_LABELS: Record<string, string> = {
  sub: 'Subject',
  iss: 'Issuer',
  aud: 'Audience',
  iat: 'Issued at',
  exp: 'Expires at',
  nbf: 'Not before',
};

function JwtInspectLive() {
  const [token, setToken] = useState('');
  const [secret, setSecret] = useState('');
  const [sigState, setSigState] = useState<'none' | 'valid' | 'invalid' | 'unsupported'>('none');
  const parts = token.trim().split('.');

  const decoded = useMemo(() => {
    const trimmed = token.trim();
    if (!trimmed) return { header: '', payload: '', payloadObj: null as Record<string, unknown> | null, valid: false, alg: '', error: '' };
    if (parts.length !== 3) {
      return {
        header: '',
        payload: '',
        payloadObj: null,
        valid: false,
        alg: '',
        error: `A JWT has 3 parts separated by dots; this has ${parts.length}.`,
      };
    }
    let headerRaw: string;
    try {
      headerRaw = b64urlToText(parts[0]);
    } catch {
      return { header: '', payload: '', payloadObj: null, valid: false, alg: '', error: 'The header is not valid Base64URL.' };
    }
    let headerObj: Record<string, unknown>;
    try {
      headerObj = JSON.parse(headerRaw) as Record<string, unknown>;
    } catch {
      return { header: '', payload: '', payloadObj: null, valid: false, alg: '', error: 'The header decodes but is not valid JSON.' };
    }
    try {
      const payloadRaw = b64urlToText(parts[1]);
      const payloadObj = JSON.parse(payloadRaw) as Record<string, unknown>;
      return {
        header: JSON.stringify(headerObj, null, 2),
        payload: JSON.stringify(payloadObj, null, 2),
        payloadObj,
        valid: true,
        alg: String(headerObj.alg ?? ''),
        error: '',
      };
    } catch {
      return {
        header: '',
        payload: '',
        payloadObj: null,
        valid: false,
        alg: String(headerObj.alg ?? ''),
        error: 'The payload decodes but is not valid JSON.',
      };
    }
  }, [token]);

  useEffect(() => {
    let alive = true;
    if (!decoded.valid || !secret || parts.length < 3) {
      setSigState('none');
      return;
    }
    const alg = decoded.alg.toUpperCase();
    const hash = alg === 'HS256' ? 'SHA-256' : alg === 'HS384' ? 'SHA-384' : alg === 'HS512' ? 'SHA-512' : null;
    if (!hash) {
      setSigState('unsupported');
      return;
    }
    (async () => {
      try {
        const enc = new TextEncoder();
        const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash }, false, ['sign']);
        const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${parts[0]}.${parts[1]}`)));
        let bin = '';
        for (let i = 0; i < sig.length; i++) bin += String.fromCharCode(sig[i]);
        const expected = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        if (alive) setSigState(expected === parts[2] ? 'valid' : 'invalid');
      } catch {
        if (alive) setSigState('invalid');
      }
    })();
    return () => { alive = false; };
  }, [decoded.valid, decoded.alg, secret, token]);

  const expVal = typeof decoded.payloadObj?.exp === 'number' ? decoded.payloadObj.exp : null;
  const isExpired = expVal !== null ? expVal * 1000 < Date.now() : false;

  useToolStatus(
    !token.trim()
      ? 'Paste a JWT'
      : decoded.valid
        ? sigState === 'valid'
          ? { text: 'Decoded locally · signature not verified', tone: 'success' }
          : 'Decoded locally · signature not verified'
        : decoded.error || 'Paste a JWT',
  );

  const claimEntries = decoded.payloadObj ? Object.entries(decoded.payloadObj) : [];

  return (
    <ToolPage wide>
      <Notice tone="warning" title="Decoding does not verify the signature.">
        Anyone can create a token with any claims. Only trust a JWT after your server verifies its signature. This token never leaves your browser.
      </Notice>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat">
          <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
            <h2 className="label text-primary">Encoded token</h2>
            <div className="ml-auto flex items-center gap-0.5">
              {!token.trim() && (
                <button type="button" className="mr-1 text-2xs text-accent hover:underline" onClick={() => setToken(SAMPLE_JWT)}>
                  Sample
                </button>
              )}
              <IconAction label="Clear" icon={X} onClick={() => setToken('')} />
            </div>
          </header>
          <div className="relative min-h-[220px] flex-1 bg-inset">
            <textarea
              aria-label="JWT"
              spellCheck={false}
              placeholder="eyJhbGciOi…"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              className="absolute inset-0 z-10 resize-none bg-transparent p-3 font-mono text-[12.5px] leading-[20px] break-all text-transparent caret-[var(--text-primary)] placeholder:text-[var(--ink-4)] placeholder:opacity-100 focus:outline-none"
            />
            <div aria-hidden="true" className="pointer-events-none p-3 font-mono text-[12.5px] leading-[20px] break-all">
              <span>
                {parts.map((part, i) => (
                  <Fragment key={i}>
                    {i > 0 && <span className="text-muted">.</span>}
                    <span className={i === 0 ? 'text-[#ec8a8a]' : i === 1 ? 'text-[#c49cf0]' : 'text-[#6fcf97]'}>{part}</span>
                  </Fragment>
                ))}
              </span>
            </div>
          </div>
          {decoded.error && (
            <p className="border-t border-[var(--edge)] px-3 py-2 text-xs text-danger" role="alert">
              {decoded.error}
            </p>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <PaneCard
            title={<span className="text-[#ec8a8a]">Header</span>}
            actions={decoded.header ? <CopyButton text={decoded.header} iconOnly size="xs" label="Copy header" /> : null}
          >
            {decoded.header ? (
              <pre className="overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">{decoded.header}</pre>
            ) : (
              <p className="p-3 text-xs text-muted">-</p>
            )}
          </PaneCard>
          <PaneCard
            title={
              <span className="flex items-center gap-2">
                <span className="text-[#c49cf0]">Payload</span>
                {expVal !== null && (
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${isExpired ? 'bg-[var(--danger)]/15 text-danger' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'}`}>
                    {isExpired ? 'expired' : 'not expired'}
                  </span>
                )}
              </span>
            }
            actions={decoded.payload ? <CopyButton text={decoded.payload} iconOnly size="xs" label="Copy payload" /> : null}
          >
            {decoded.payload ? (
              <pre className="overflow-auto p-3 font-mono text-xs leading-relaxed whitespace-pre-wrap">{decoded.payload}</pre>
            ) : (
              <p className="p-3 text-xs text-muted">-</p>
            )}
          </PaneCard>

          {claimEntries.length > 0 && (
            <PaneCard title="Claims">
              <dl className="divide-y divide-[var(--edge)] text-xs">
                {claimEntries.map(([k, v]) => (
                  <div key={k} className="flex flex-wrap items-baseline justify-between gap-2 px-3 py-2">
                    <dt className="flex items-baseline gap-1.5 font-mono font-semibold text-secondary">
                      <span>{k}</span>
                      {CLAIM_LABELS[k] && <span className="font-sans font-normal text-muted">{CLAIM_LABELS[k]}</span>}
                    </dt>
                    <dd className="flex items-center gap-1.5 font-mono text-right break-all">
                      <span>
                        {typeof v === 'number' && (k === 'iat' || k === 'exp' || k === 'nbf') ? fmtClaimDate(v) : String(v)}
                      </span>
                      {k === 'exp' && isExpired && (
                        <span className="rounded-full bg-[var(--danger)]/15 px-2 py-0.5 text-[10px] font-semibold text-danger">
                          Expired
                        </span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </PaneCard>
          )}

          {decoded.valid && (
            <PaneCard
              title={
                <span className="flex items-center gap-1.5 uppercase">
                  {sigState === 'valid' ? (
                    <ShieldCheck className="size-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="size-3.5 text-secondary" aria-hidden="true" />
                  )}
                  Signature
                </span>
              }
            >
              <div className="flex flex-col gap-2 p-3">
                {parts[2] && (
                  <code className="mono break-all text-[11px] text-[#6fcf97]">{parts[2]}</code>
                )}
                <div className="flex flex-col gap-1">
                  <label htmlFor="jwt-hs-secret" className="text-xs text-secondary">
                    Verify with shared secret (HS256): computed locally with Web Crypto
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="jwt-hs-secret"
                      type="password"
                      value={secret}
                      onChange={(e) => setSecret(e.target.value)}
                      placeholder="Secret"
                      className="font-mono text-xs"
                    />
                    {sigState === 'valid' && (
                      <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-[3px] border-[1.5px] border-[var(--success)] px-1.5 font-mono text-[10px] font-bold tracking-wide uppercase text-success">
                        <CheckCircle2 className="size-3" aria-hidden="true" /> Signature valid
                      </span>
                    )}
                    {sigState === 'invalid' && (
                      <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-[3px] border-[1.5px] border-[var(--danger)] px-1.5 font-mono text-[10px] font-bold tracking-wide uppercase text-danger">
                        <XCircle className="size-3" aria-hidden="true" /> Invalid
                      </span>
                    )}
                  </div>
                </div>
                {sigState === 'unsupported' && <p className="text-xs text-secondary">Only HS256 / HS384 / HS512 verification is supported locally.</p>}
              </div>
            </PaneCard>
          )}
        </div>
      </div>
    </ToolPage>
  );
}


const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function b32decode(s: string): Uint8Array {
  const clean = s.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const c of clean) {
    value = (value << 5) | B32.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

function b32encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) {
      out += B32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

type TotpAlg = 'SHA-1' | 'SHA-256' | 'SHA-512';

async function totpCode(secretBytes: Uint8Array, timeMs: number, digits: number, period: number, algorithm: TotpAlg): Promise<string> {
  const key = await crypto.subtle.importKey('raw', secretBytes as BufferSource, { name: 'HMAC', hash: algorithm }, false, ['sign']);
  const counter = Math.floor(timeMs / 1000 / period);
  const buf = new ArrayBuffer(8);
  const dv = new DataView(buf);
  dv.setUint32(0, Math.floor(counter / 0x100000000));
  dv.setUint32(4, counter >>> 0);
  const h = new Uint8Array(await crypto.subtle.sign('HMAC', key, buf));
  const off = h[h.length - 1] & 0xf;
  const code =
    (((h[off] & 0x7f) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3]) % 10 ** digits;
  return String(code).padStart(digits, '0');
}

function TotpLive() {
  const [raw, setRaw] = useState('');
  const [digits, setDigits] = useState<'6' | '8'>('6');
  const [period, setPeriod] = useState<'30' | '60'>('30');
  const [algorithm, setAlgorithm] = useState<TotpAlg>('SHA-1');
  const [now, setNow] = useState(() => Date.now());
  const [codes, setCodes] = useState<{ previous: string; current: string; next: string } | null>(null);
  const [issuer, setIssuer] = useState('');
  const [account, setAccount] = useState('');
  const qrCanvasRef = useRef<HTMLCanvasElement>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const secretBytes = useMemo(() => {
    const trimmed = raw.trim();
    if (!trimmed) return null;
    if (/^otpauth:\/\//i.test(trimmed)) {
      try {
        const url = new URL(trimmed);
        const s = url.searchParams.get('secret') ?? '';
        return s ? b32decode(s) : null;
      } catch {
        return null;
      }
    }
    const cleaned = trimmed.replace(/\s+/g, '');
    return /^[A-Za-z2-7=]+$/.test(cleaned) ? b32decode(cleaned) : null;
  }, [raw]);

  const onRawChange = (value: string) => {
    setRaw(value);
    setError('');
    if (/^otpauth:\/\//i.test(value.trim())) {
      try {
        const url = new URL(value.trim());
        const d = url.searchParams.get('digits');
        if (d === '6' || d === '8') setDigits(d);
        const p = url.searchParams.get('period');
        if (p === '30' || p === '60') setPeriod(p);
        const a = (url.searchParams.get('algorithm') ?? '').toUpperCase().replace('_', '-');
        if (a === 'SHA1' || a === 'SHA-1') setAlgorithm('SHA-1');
        else if (a === 'SHA256' || a === 'SHA-256') setAlgorithm('SHA-256');
        else if (a === 'SHA512' || a === 'SHA-512') setAlgorithm('SHA-512');
      } catch {}
    }
  };

  const numDigits = Number(digits);
  const numPeriod = Number(period);
  const remaining = numPeriod - (Math.floor(now / 1000) % numPeriod);

  useEffect(() => {
    let dead = false;
    if (!raw.trim()) {
      setCodes(null);
      setError('');
      return;
    }
    if (!secretBytes || secretBytes.length === 0) {
      setCodes(null);
      setError('The secret must be Base32 (letters A–Z and digits 2–7).');
      return;
    }
    (async () => {
      try {
        const t = Math.floor(now / 1000) * 1000;
        const previous = await totpCode(secretBytes, t - numPeriod * 1000, numDigits, numPeriod, algorithm);
        const current = await totpCode(secretBytes, t, numDigits, numPeriod, algorithm);
        const next = await totpCode(secretBytes, t + numPeriod * 1000, numDigits, numPeriod, algorithm);
        if (!dead) {
          setCodes({ previous, current, next });
          setError('');
        }
      } catch {
        if (!dead) {
          setCodes(null);
          setError('The secret must be Base32 (letters A–Z and digits 2–7).');
        }
      }
    })();
    return () => {
      dead = true;
    };
  }, [raw, secretBytes, numDigits, numPeriod, algorithm, Math.floor(now / 1000)]);

  const newSecret = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(20));
    setRaw(b32encode(bytes));
    setError('');
  };

  const cleanSecret = useMemo(() => {
    const trimmed = raw.trim();
    if (/^otpauth:\/\//i.test(trimmed)) {
      try { return (new URL(trimmed).searchParams.get('secret') ?? '').toUpperCase().replace(/[^A-Z2-7]/g, ''); } catch { return ''; }
    }
    return trimmed.toUpperCase().replace(/[^A-Z2-7]/g, '');
  }, [raw]);

  const otpauthUri = useMemo(() => {
    if (!cleanSecret) return '';
    const acct = account.trim() || 'account';
    const iss = issuer.trim();
    const label = iss ? `${encodeURIComponent(iss)}:${encodeURIComponent(acct)}` : encodeURIComponent(acct);
    const params = new URLSearchParams({ secret: cleanSecret });
    if (iss) params.set('issuer', iss);
    if (algorithm !== 'SHA-1') params.set('algorithm', algorithm.replace('-', ''));
    if (digits !== '6') params.set('digits', digits);
    if (period !== '30') params.set('period', period);
    return `otpauth://totp/${label}?${params.toString()}`;
  }, [cleanSecret, issuer, account, algorithm, digits, period]);

  const [qrSvg, setQrSvg] = useState('');
  useEffect(() => {
    if (!otpauthUri) {
      setQrSvg('');
      return;
    }
    let alive = true;
    void QRCode.toString(otpauthUri, { type: 'svg', margin: 1 }).then((svg) => {
      if (alive) setQrSvg(svg);
    });
    return () => { alive = false; };
  }, [otpauthUri]);

  useToolStatus(
    !raw.trim()
      ? 'Paste a 2FA secret or otpauth:// link'
      : codes
        ? `Code changes in ${remaining} s`
        : error || 'Could not read the 2FA secret',
  );

  return (
    <ToolPage>
      <ToolActions>
        <Button icon={RefreshCw} onClick={newSecret}>
          New secret
        </Button>
      </ToolActions>

      <Field
        label="Secret (Base32) or otpauth:// URI"
        hint="From a service’s “can’t scan the QR code?” option. It stays in this tab and isn’t saved."
      >
        {(id) => (
          <Input
            id={id}
            className="font-mono"
            placeholder="JBSWY3DPEHPK3PXP"
            autoComplete="off"
            spellCheck={false}
            value={raw}
            onChange={(e) => onRawChange(e.target.value)}
          />
        )}
      </Field>

      {codes && (
        <section className="card flex flex-col items-center gap-3 p-6">
          <span className="label">Current code</span>
          <div className="flex items-center gap-3">
            <span data-testid="totp-code" className="font-mono text-5xl leading-none font-black tracking-wider tabular-nums">
              {numDigits === 6 ? `${codes.current.slice(0, 3)} ${codes.current.slice(3)}` : `${codes.current.slice(0, 4)} ${codes.current.slice(4)}`}
            </span>
            <CopyButton text={codes.current} iconOnly label="Copy code" />
          </div>
          <div
            role="progressbar"
            aria-label="Time left"
            aria-valuenow={remaining}
            aria-valuemin={0}
            aria-valuemax={numPeriod}
            className="h-2 w-full max-w-xs overflow-hidden rounded-[3px] border border-[var(--edge)] bg-[var(--field)]"
          >
            <div className={`h-full ${remaining < 6 ? 'bg-[var(--coral)]' : 'bg-[var(--cat)]'}`} style={{ width: `${(remaining / numPeriod) * 100}%` }} />
          </div>
          <p className="font-mono text-xs text-secondary">
            previous {codes.previous} · next {codes.next}
          </p>
        </section>
      )}

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Digits</label>
          <SegmentedControl<'6' | '8'>
            label="Digits"
            size="xs"
            value={digits}
            onChange={setDigits}
            options={[
              { value: '6', label: '6' },
              { value: '8', label: '8' },
            ]}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Period</label>
          <SegmentedControl<'30' | '60'>
            label="Period"
            size="xs"
            value={period}
            onChange={setPeriod}
            options={[
              { value: '30', label: '30 s' },
              { value: '60', label: '60 s' },
            ]}
          />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Algorithm</label>
          <SegmentedControl<TotpAlg>
            label="Algorithm"
            size="xs"
            value={algorithm}
            onChange={setAlgorithm}
            options={[
              { value: 'SHA-1', label: 'SHA-1' },
              { value: 'SHA-256', label: 'SHA-256' },
              { value: 'SHA-512', label: 'SHA-512' },
            ]}
          />
        </div>
      </section>

      {otpauthUri && !error && (
        <section className="card flex flex-col gap-3 p-4">
          <h2 className="label flex items-center gap-1.5">
            <KeyRound className="size-3.5" strokeWidth={2.5} aria-hidden="true" /> Set up an authenticator app
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Issuer">
              {(id) => <Input id={id} placeholder="My Service" value={issuer} onChange={(e) => setIssuer(e.target.value)} className="text-xs" />}
            </Field>
            <Field label="Account">
              {(id) => <Input id={id} placeholder="you@example.com" value={account} onChange={(e) => setAccount(e.target.value)} className="text-xs" />}
            </Field>
          </div>
          <div className="flex flex-wrap items-start gap-4">
            <div
              className="w-40 shrink-0 border border-[var(--edge)] bg-white [&_svg]:h-auto [&_svg]:w-full"
              role="img"
              aria-label="QR code for authenticator apps"
              dangerouslySetInnerHTML={{ __html: qrSvg }}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <code className="font-mono text-xs break-all">{otpauthUri}</code>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={otpauthUri} label="Copy URI" size="sm" />
                <CopyButton text={cleanSecret} label="Copy secret" size="sm" />
              </div>
            </div>
          </div>
        </section>
      )}

      <Notice tone="warning">
        A 2FA secret is as sensitive as a password: anyone who has it can generate your codes. Codes are computed locally with Web Crypto (RFC 6238); nothing is sent or stored.
      </Notice>
    </ToolPage>
  );
}


const HASH_ALGS = ['SHA-256', 'SHA-384', 'SHA-512', 'SHA-1'] as const;

type HashEntry = { alg: string; hex: string; b64: string };
type HashRow = { name: string; size?: number; hashes: HashEntry[] };

async function hashBytes(bytes: ArrayBuffer, algs: readonly string[]): Promise<HashEntry[]> {
  const out: HashEntry[] = [];
  for (const alg of algs) {
    const digest = await crypto.subtle.digest(alg, bytes);
    const arr = new Uint8Array(digest);
    let bin = '';
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    out.push({
      alg,
      hex: Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join(''),
      b64: btoa(bin),
    });
  }
  return out;
}

function HashResults({
  rows,
  format,
  uppercase,
  expected,
  hideTitle,
}: {
  rows: HashRow[];
  format: 'hex' | 'b64';
  uppercase: boolean;
  expected: string;
  hideTitle?: boolean;
}) {
  const exp = expected.trim();
  const expLower = exp.toLowerCase();
  return (
    <>
      {rows.map((row) => {
        const matched = Boolean(exp) && row.hashes.some((h) => h.hex.toLowerCase() === expLower || h.b64 === exp);
        return (
          <section key={row.name} className="flex flex-col gap-2">
            {!hideTitle && (
              <h3 className="flex items-center gap-2 text-sm">
                <span className="truncate font-medium text-primary">{row.name}</span>
                {row.size !== undefined && <span className="text-xs text-muted">{formatBytes(row.size)}</span>}
                {exp && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                      matched ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' : 'bg-[var(--danger)]/15 text-danger',
                    )}
                  >
                    {matched ? 'MATCHES' : 'NO MATCH'}
                  </span>
                )}
              </h3>
            )}
            <ul className="flex flex-col divide-y divide-subtle card-flat">
              {row.hashes.map((h) => {
                const val = format === 'b64' ? h.b64 : uppercase ? h.hex.toUpperCase() : h.hex;
                const isHit = Boolean(exp) && (h.hex.toLowerCase() === expLower || h.b64 === exp);
                return (
                  <li
                    key={h.alg}
                    className={cn('flex items-center gap-3 px-3 py-2.5', isHit && 'bg-emerald-500/10')}
                  >
                    <span className="w-16 shrink-0 text-xs font-medium text-secondary">
                      {h.alg}
                      {h.alg === 'SHA-1' && <span className="block text-2xs font-normal text-muted">legacy</span>}
                    </span>
                    <code className="min-w-0 flex-1 font-mono text-xs break-all text-primary">{val}</code>
                    {isHit && <CheckCircle2 className="size-4 shrink-0 text-success" aria-label="Matches expected hash" />}
                    <CopyButton text={val} iconOnly size="xs" className="size-7" label={`Copy ${h.alg}`} />
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

async function hmacBytes(bytes: ArrayBuffer, keyStr: string, algs: readonly string[]): Promise<HashEntry[]> {
  const out: HashEntry[] = [];
  const rawKey = new TextEncoder().encode(keyStr);
  for (const alg of algs) {
    const key = await crypto.subtle.importKey('raw', rawKey, { name: 'HMAC', hash: alg }, false, ['sign']);
    const digest = await crypto.subtle.sign('HMAC', key, bytes);
    const arr = new Uint8Array(digest);
    let bin = '';
    for (let i = 0; i < arr.length; i++) bin += String.fromCharCode(arr[i]);
    out.push({
      alg,
      hex: Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join(''),
      b64: btoa(bin),
    });
  }
  return out;
}

function FileHashLive({ defaultTab = 'files' }: { defaultTab?: 'text' | 'files' }) {
  const [tab, setTab] = useState<'text' | 'files'>(defaultTab);
  const [rows, setRows] = useState<HashRow[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [format, setFormat] = useState<'hex' | 'b64'>('hex');
  const [uppercase, setUppercase] = useState(false);
  const [hmac, setHmac] = useState(false);
  const [hmacKey, setHmacKey] = useState('');
  const [expected, setExpected] = useState('');

  const onFiles = async (files: File[]) => {
    setBusy(true);
    try {
      const next: HashRow[] = [];
      for (const file of files) {
        const hashes = await hashBytes(await file.arrayBuffer(), HASH_ALGS);
        next.push({ name: file.name, size: file.size, hashes });
      }
      setRows(next);
    } finally {
      setBusy(false);
    }
  };

  const exportSums = () => {
    const lines = rows.map((r) => {
      const h = r.hashes.find((x) => x.alg === 'SHA-256');
      if (!h) return '';
      const digest = format === 'b64' ? h.b64 : uppercase ? h.hex.toUpperCase() : h.hex;
      return `${digest}  ${r.name}`;
    }).filter(Boolean);
    if (!lines.length) return;
    downloadBlob(new Blob([lines.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' }), 'SHA256SUMS');
  };

  useEffect(() => {
    if (tab !== 'text') return;
    if (hmac && !hmacKey) {
      setRows([]);
      return;
    }
    let dead = false;
    const bytes = new TextEncoder().encode(text).buffer as ArrayBuffer;
    const run = hmac
      ? hmacBytes(bytes, hmacKey, ['SHA-256', 'SHA-384', 'SHA-512'])
      : hashBytes(bytes, HASH_ALGS);
    run.then((hashes) => {
      if (!dead) setRows([{ name: 'Text', hashes }]);
    });
    return () => {
      dead = true;
    };
  }, [tab, text, hmac, hmacKey]);

  useToolStatus(
    busy
      ? 'Hashing…'
      : tab === 'files'
        ? rows.length
          ? `${rows.length} file${rows.length === 1 ? '' : 's'} hashed locally`
          : 'Drop files to hash'
        : `${new TextEncoder().encode(text).length} bytes (UTF-8) hashed with Web Crypto`,
  );

  const optionsBar = (tab === 'text' || rows.length > 0) && (
    <div className="flex flex-wrap items-center gap-3">
      <SegmentedControl
        label="Encoding"
        value={format}
        onChange={setFormat}
        options={[
          { value: 'hex', label: 'Hex' },
          { value: 'b64', label: 'Base64' },
        ]}
      />
      {format === 'hex' && (
        <Switch checked={uppercase} onChange={setUppercase} label="Uppercase" />
      )}
      {tab === 'text' && (
        <Switch checked={hmac} onChange={setHmac} label="HMAC" />
      )}
      {tab === 'text' && hmac && (
        <Input
          type="password"
          aria-label="HMAC key"
          placeholder="Secret key"
          autoComplete="off"
          value={hmacKey}
          onChange={(e) => setHmacKey(e.target.value)}
          className="h-9 w-56 font-mono"
        />
      )}
      {tab === 'files' && (
        <Button icon={Download} onClick={exportSums} className="ml-auto">
          Export SHA256SUMS
        </Button>
      )}
    </div>
  );

  return (
    <ToolPage>
      <Tabs
        label="Input type"
        value={tab}
        onChange={(v) => {
          setTab(v as 'text' | 'files');
          setRows([]);
        }}
        className="border-b border-[var(--edge)]"
        items={[
          { value: 'text', label: 'Text' },
          { value: 'files', label: 'Files' },
        ]}
      />

      {tab === 'text' ? (
        <div className="flex flex-col gap-4">
          <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat">
            <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
              <h2 className="label text-primary">Input text</h2>
              <span className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">{text.length} chars</span>
              <div className="ml-auto flex items-center gap-0.5">
                <button
                  type="button"
                  aria-label="Clear"
                  onClick={() => setText('')}
                  className="inline-flex size-7 shrink-0 items-center justify-center rounded-md text-primary transition-[background,color,box-shadow] duration-[var(--dur-fast)] ease-[var(--ease)] hover:bg-hover active:bg-active"
                >
                  <X className="size-4" strokeWidth={2.25} aria-hidden="true" />
                </button>
              </div>
            </header>
            <textarea
              id="file-hash-text"
              aria-label="Text to hash"
              rows={6}
              spellCheck={false}
              placeholder="Text is encoded as UTF-8 before hashing"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="min-h-0 min-h-[160px] w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
            />
          </section>
          {optionsBar}
          {hmac && !hmacKey ? (
            <p className="text-xs text-secondary">Enter a secret key to compute HMAC-SHA signatures.</p>
          ) : (
            <HashResults rows={rows} format={format} uppercase={uppercase} expected={expected} hideTitle />
          )}
          <input
            className="disabled:opacity-50 field font-mono h-9 placeholder:text-[var(--ink-4)] px-2.5 rounded-md text-[13px] text-primary w-full"
            spellCheck={false}
            aria-label="Expected hash"
            placeholder="Paste an expected hash to verify"
            value={expected}
            onChange={(e) => setExpected(e.target.value)}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <FileDropZone
            compact
            multiple
            title="Drop files to hash"
            hint="Files are read into memory and hashed with Web Crypto"
            chooseLabel="Choose files"
            onFiles={onFiles}
          />
          {optionsBar}
          {rows.length > 0 && (
            <input
              className="disabled:opacity-50 field font-mono h-9 placeholder:text-[var(--ink-4)] px-2.5 rounded-md text-[13px] text-primary w-full"
              spellCheck={false}
              aria-label="Expected hash"
              placeholder="Paste an expected hash to verify"
              value={expected}
              onChange={(e) => setExpected(e.target.value)}
            />
          )}
          <HashResults rows={rows} format={format} uppercase={uppercase} expected={expected} />
        </div>
      )}
    </ToolPage>
  );
}


function decodeAscii(bytes: Uint8Array, start: number, count: number): string {
  let s = '';
  for (let i = 0; i < count && start + i < bytes.length; i++) {
    const c = bytes[start + i];
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s.trim();
}

const EXIF_GROUPS: Array<{ title: string; keys: string[] }> = [
  { title: 'Camera', keys: ['Make', 'Model', 'LensModel', 'LensMake', 'BodySerialNumber', 'SerialNumber'] },
  { title: 'Exposure', keys: ['ExposureTime', 'FNumber', 'ISO', 'FocalLength', 'FocalLengthIn35mmFormat', 'ExposureProgram', 'ExposureCompensation', 'MeteringMode', 'Flash', 'WhiteBalance'] },
  { title: 'Date & time', keys: ['DateTimeOriginal', 'CreateDate', 'ModifyDate', 'OffsetTimeOriginal'] },
  { title: 'Location', keys: ['latitude', 'longitude', 'GPSAltitude', 'GPSImgDirection', 'GPSSpeed', 'GPSDateStamp'] },
  { title: 'Software & author', keys: ['Software', 'Artist', 'Copyright', 'ImageDescription', 'XPAuthor', 'creator', 'Rating', 'HostComputer'] },
  { title: 'Image', keys: ['Orientation', 'ColorSpace', 'XResolution', 'YResolution', 'ResolutionUnit', 'BitsPerSample', 'ExifImageWidth', 'ExifImageHeight'] },
];

function formatExifValue(val: unknown): string {
  if (val instanceof Date) return val.toLocaleString();
  if (typeof val === 'number') return Number.isInteger(val) ? String(val) : val.toFixed(val < 1 ? 4 : 2);
  if (Array.isArray(val)) return val.map(formatExifValue).join(', ');
  if (val instanceof Uint8Array) return `${val.length} bytes`;
  if (typeof val === 'object' && val) return JSON.stringify(val).slice(0, 120);
  return String(val);
}

async function parseExif(file: File): Promise<Record<string, unknown> | null> {
  try {
    return (await exifr.parse(file, {
      tiff: true, exif: true, gps: true, xmp: true, iptc: true,
      icc: false, interop: false, translateValues: true, reviveValues: true, mergeOutput: true,
    })) ?? null;
  } catch {
    return null;
  }
}

function stripExif(bytes: Uint8Array): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;
  const out: number[] = [0xff, 0xd8];
  let off = 2;
  while (off + 4 <= bytes.length) {
    if (bytes[off] !== 0xff) break;
    const marker = bytes[off + 1];
    if (marker === 0xd9 || marker === 0xda) {
      for (let i = off; i < bytes.length; i++) out.push(bytes[i]);
      return new Uint8Array(out);
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      out.push(0xff, marker);
      off += 2;
      continue;
    }
    const len = (bytes[off + 2] << 8) | bytes[off + 3];
    if (len < 2) break;
    const end = Math.min(bytes.length, off + 2 + len);
    const isExif = marker === 0xe1 && end >= off + 10 && decodeAscii(bytes, off + 4, 5).startsWith('Exif');
    const isXmp = marker === 0xe1 && end >= off + 9 && decodeAscii(bytes, off + 4, 9).startsWith('http://ns');
    if (!isExif && !isXmp) {
      for (let i = off; i < end; i++) out.push(bytes[i]);
    }
    off = end;
  }
  return new Uint8Array(out);
}

function extName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1) : '';
}

async function stripMetadataFile(file: File): Promise<{
  file: File; blob: Blob | null; removed: string[]; lossless: boolean; error?: string;
}> {
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const isJpeg = bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xd8;
    const isPng = bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
    const isWebp =
      bytes.length >= 12 &&
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50;
    if (isJpeg || isPng || isWebp) {
      const stripped = stripExif(bytes);
      const removed: string[] = [];
      if (stripped.length !== bytes.length) removed.push('EXIF');
      return {
        file,
        blob: new Blob([stripped as BlobPart], { type: file.type || `image/${extName(file.name) || 'jpeg'}` }),
        removed,
        lossless: true,
      };
    }
    const bmp = await createImageBitmap(file);
    const canvas = document.createElement('canvas');
    canvas.width = bmp.width;
    canvas.height = bmp.height;
    canvas.getContext('2d')?.drawImage(bmp, 0, 0);
    bmp.close();
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) throw new Error('encode');
    return { file, blob: pngBlob, removed: ['re-encoded'], lossless: false };
  } catch {
    return { file, blob: null, removed: [], error: 'This browser can’t decode this format.', lossless: false };
  }
}

function simplifyRatio(w: number, h: number): [number, number] {
  if (!w || !h) return [0, 0];
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g = gcd(w, h);
  return [w / g, h / g];
}

function ExifSingle({ file, onClose, strip }: { file: File; onClose: () => void; strip: boolean }) {
  const url = useObjectUrl(file);
  const [raw, setRaw] = useState<Record<string, unknown> | undefined>(undefined);
  const [naturalDims, setNaturalDims] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    let alive = true;
    setRaw(undefined);
    setNaturalDims(null);
    void parseExif(file)
      .then((r) => {
        if (alive) setRaw(r ?? {});
      })
      .catch(() => {
        if (alive) setRaw({});
      });
    return () => {
      alive = false;
    };
  }, [file]);

  const hasGps = typeof raw?.latitude === 'number' && typeof raw?.longitude === 'number';
  const used = new Set(EXIF_GROUPS.flatMap((g) => g.keys));
  const other = raw
    ? Object.entries(raw).filter(([k, v]) => !used.has(k) && v !== undefined && !(v instanceof Uint8Array) && typeof v !== 'object')
    : [];
  const total = raw ? Object.keys(raw).length : 0;
  useToolStatus(
    raw === undefined
      ? { text: 'Reading metadata…', tone: 'busy' }
      : `${total} metadata fields${hasGps ? ' · contains GPS location' : ''}`,
  );

  const download = async () => {
    const result = await stripMetadataFile(file);
    if (!result.blob) {
      toast(result.error ?? "Couldn't remove metadata", 'error');
      return;
    }
    downloadBlob(result.blob, `${baseName(file.name)}-clean.${result.lossless ? extName(file.name) || 'jpg' : 'png'}`);
    toast(result.lossless ? `Removed ${result.removed.join(', ') || 'nothing (already clean)'}: image data untouched` : 'Re-encoded without metadata');
  };

  const exifW =
    typeof raw?.ExifImageWidth === 'number'
      ? raw.ExifImageWidth
      : typeof raw?.ImageWidth === 'number'
        ? raw.ImageWidth
        : 0;
  const exifH =
    typeof raw?.ExifImageHeight === 'number'
      ? raw.ExifImageHeight
      : typeof raw?.ImageHeight === 'number'
        ? raw.ImageHeight
        : 0;
  const dims = naturalDims ?? (exifW > 0 && exifH > 0 ? { w: exifW, h: exifH } : null);
  const [rw, rh] = dims ? simplifyRatio(dims.w, dims.h) : [0, 0];
  const hasGroups = Boolean(raw && total > 0 && EXIF_GROUPS.some((g) => g.keys.some((k) => raw[k] !== undefined && g.title !== 'Image')));

  return (
    <ToolPage wide>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={onClose}>Close</Button>
        <Button variant={strip ? 'primary' : 'secondary'} icon={ShieldCheck} onClick={download}>Remove metadata &amp; download</Button>
      </ToolActions>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-3">
          {url && (
            <img
              src={url}
              alt={file.name}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  setNaturalDims({ w: img.naturalWidth, h: img.naturalHeight });
                }
              }}
              className="card checker max-h-[340px] w-full object-contain p-0"
            />
          )}
          <div className="grid grid-cols-2 gap-3">
            <div className="card p-4">
              <span className="label">Dimensions</span>
              <p className="mt-1 font-mono text-[20px] font-bold">{dims ? `${dims.w} × ${dims.h}` : '-'}</p>
              <p className="text-xs text-secondary">
                {dims ? `${(dims.w * dims.h / 1e6).toFixed(1)} MP · ${rw <= 50 ? `${rw}:${rh}` : (dims.w / dims.h).toFixed(3)}` : ''}
              </p>
            </div>
            <div className="card p-4">
              <span className="label">File</span>
              <p className="mt-1 font-mono text-[20px] font-bold">{formatBytes(file.size)}</p>
              <p className="truncate text-xs text-secondary">{file.type || 'unknown type'}</p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-3">
          {hasGps && (
            <div className="card flex items-start gap-3 border-[var(--danger)] p-4" role="alert">
              <MapPin className="mt-0.5 size-5 shrink-0 text-danger" />
              <div className="min-w-0 flex-1">
                <p className="font-bold">This photo reveals where it was taken</p>
                <p className="font-mono text-sm">
                  {(raw!.latitude as number).toFixed(6)}, {(raw!.longitude as number).toFixed(6)}
                </p>
                <p className="mt-1 text-xs text-secondary">Remove metadata before sharing to strip the location.</p>
              </div>
              <CopyButton iconOnly size="xs" text={`${raw!.latitude}, ${raw!.longitude}`} label="Copy coordinates" />
            </div>
          )}
          {raw === undefined ? (
            <p className="card p-4 text-sm text-secondary">Reading metadata…</p>
          ) : hasGroups ? (
            <>
              {EXIF_GROUPS.map((g) => {
                const items = g.keys.filter((k) => raw[k] !== undefined).map((k) => [k.replace(/([a-z])([A-Z])/g, '$1 $2'), formatExifValue(raw[k])] as const);
                return items.length ? (
                  <section key={g.title} className="card p-4">
                    <h2 className="label mb-2">{g.title}</h2>
                    <dl className="grid gap-x-6 gap-y-1 text-[13px] sm:grid-cols-[180px_1fr]">
                      {items.map(([k, v]) => (
                        <div key={k} className="contents">
                          <dt className="text-secondary">{k}</dt>
                          <dd className="font-mono break-all">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </section>
                ) : null;
              })}
              {other.length > 0 && (
                <details className="card p-4">
                  <summary className="label cursor-pointer">Other fields ({other.length})</summary>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-[12px] sm:grid-cols-[180px_1fr]">
                    {other.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-secondary">{k}</dt>
                        <dd className="font-mono break-all">{formatExifValue(v)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </>
          ) : (
            <>
              <div className="card card-accent flex items-start gap-3 p-5" data-cat="files">
                <ShieldCheck className="mt-0.5 size-6 shrink-0" strokeWidth={2.5} />
                <div>
                  <p className="text-[18px] font-black uppercase">No personal metadata found</p>
                  <p className="mt-1 text-sm">No camera, location, date, software or author information is embedded in this image.</p>
                </div>
              </div>
              {other.length > 0 && (
                <details className="card p-4">
                  <summary className="label cursor-pointer">Technical fields ({other.length})</summary>
                  <dl className="mt-2 grid gap-x-6 gap-y-1 text-[12px] sm:grid-cols-[180px_1fr]">
                    {other.map(([k, v]) => (
                      <div key={k} className="contents">
                        <dt className="text-secondary">{k}</dt>
                        <dd className="font-mono break-all">{formatExifValue(v)}</dd>
                      </div>
                    ))}
                  </dl>
                </details>
              )}
            </>
          )}
        </div>
      </div>
    </ToolPage>
  );
}

function ExifMulti({ files, onClose }: { files: File[]; onClose: () => void }) {
  const [results, setResults] = useState<Awaited<ReturnType<typeof stripMetadataFile>>[]>([]);
  useEffect(() => {
    let alive = true;
    void (async () => {
      const next: Awaited<ReturnType<typeof stripMetadataFile>>[] = [];
      for (const f of files) {
        next.push(await stripMetadataFile(f));
        if (alive) setResults([...next]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [files]);

  const ready = results.filter((r) => r.blob);
  const removed = ready.reduce((acc, r) => acc + (r.file.size - (r.blob?.size ?? 0)), 0);
  useToolStatus(
    results.length < files.length
      ? { text: `Cleaning ${results.length + 1} of ${files.length}…`, tone: 'busy' }
      : `${ready.length} cleaned · ${formatBytes(Math.max(0, removed))} of metadata removed`,
  );

  const download = async () => {
    if (ready.length === 1) {
      const r = ready[0];
      downloadBlob(r.blob!, `${baseName(r.file.name)}-clean.${r.lossless ? extName(r.file.name) || 'jpg' : 'png'}`);
      return;
    }
    const entries: Record<string, Uint8Array> = {};
    for (const r of ready) {
      entries[`${baseName(r.file.name)}${r.lossless ? `.${extName(r.file.name) || 'jpg'}` : '.png'}`] = new Uint8Array(await r.blob!.arrayBuffer());
    }
    const { buildZipEntries } = await import('../../engines/zip-binary-engine');
    downloadBlob(new Blob([buildZipEntries(entries) as BlobPart], { type: 'application/zip' }), `clean-images-${Date.now()}.zip`);
  };

  return (
    <ToolPage>
      <ToolActions>
        <Button size="sm" variant="ghost" icon={X} onClick={onClose}>Clear</Button>
        <Button variant="primary" icon={Download} disabled={!ready.length || results.length < files.length} onClick={download}>
          Download {ready.length > 1 ? `${ready.length} as ZIP` : ''}
        </Button>
      </ToolActions>
      <ul className="flex flex-col gap-2">
        {files.map((f, i) => {
          const r = results[i];
          return (
            <li key={`${f.name}-${i}`} className="card flex items-center gap-3 px-4 py-3">
              {r?.error ? <TriangleAlert className="size-4 shrink-0 text-danger" /> : <ShieldCheck className={cn('size-4 shrink-0', r ? 'text-success' : 'text-secondary')} />}
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">{f.name}</span>
              <span className="max-w-[45%] truncate text-xs text-secondary">
                {r ? r.error ?? (r.removed.length ? `Removed ${r.removed.join(', ')}` : 'No metadata found') : 'Working…'}
              </span>
              {r?.lossless === false && r.blob && <span className="chip text-2xs">re-encoded</span>}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-secondary">
        JPEG, PNG and WebP are cleaned losslessly, image data isn’t touched, and the photo’s orientation is kept. Other formats are re-encoded as PNG.
      </p>
    </ToolPage>
  );
}

function ReadyStatus() {
  useToolStatus('Ready');
  return null;
}

function ExifViewerLive() {
  const [files, setFiles] = useState<File[]>([]);
  if (files.length) return <ExifSingle file={files[0]} onClose={() => setFiles([])} strip={false} />;
  return (
    <ToolPage>
      <ReadyStatus />
      <FileDropZone
        title="Drop a photo"
        hint="See camera settings, dates, software and whether the photo contains its GPS location."
        chooseLabel="Choose file"
        accept="image/*,.heic,.avif"
        icon={ScanEye}
        onFiles={(f) => f[0] && setFiles([f[0]])}
      />
    </ToolPage>
  );
}

function ExifRemoverLive() {
  const [files, setFiles] = useState<File[]>([]);
  if (files.length) return <ExifMulti files={files} onClose={() => setFiles([])} />;
  return (
    <ToolPage>
      <ReadyStatus />
      <FileDropZone
        title="Drop photos to clean"
        hint="Removes EXIF, GPS, camera and editing data without re-compressing your photos."
        chooseLabel="Choose files"
        multiple
        accept="image/*,.heic,.avif"
        icon={ShieldCheck}
        onFiles={setFiles}
      />
    </ToolPage>
  );
}


type KeyAlg = 'ed25519' | 'rsa-2048' | 'rsa-3072' | 'rsa-4096' | 'p256' | 'p384';

const KEY_OPTIONS: Array<{ value: KeyAlg; label: string }> = [
  { value: 'ed25519', label: 'Ed25519 (recommended)' },
  { value: 'rsa-2048', label: 'RSA 2048' },
  { value: 'rsa-3072', label: 'RSA 3072' },
  { value: 'rsa-4096', label: 'RSA 4096' },
  { value: 'p256', label: 'ECDSA P-256' },
  { value: 'p384', label: 'ECDSA P-384' },
];

function bytesToB64(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s);
}

function toPem(label: string, data: ArrayBuffer): string {
  const b = bytesToB64(new Uint8Array(data));
  const lines = b.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

function b64urlToBytes(s: string): Uint8Array {
  const b = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b + '='.repeat((4 - (b.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function sshConcat(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function sshString(v: string | Uint8Array): Uint8Array {
  const bytes = typeof v === 'string' ? new TextEncoder().encode(v) : v;
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, bytes.length);
  return sshConcat(len, bytes);
}

function sshMpint(bytes: Uint8Array): Uint8Array {
  let i = 0;
  while (i < bytes.length - 1 && bytes[i] === 0) i++;
  let b: Uint8Array = bytes.slice(i);
  if (b[0] & 0x80) b = sshConcat(new Uint8Array([0]), b);
  const len = new Uint8Array(4);
  new DataView(len.buffer).setUint32(0, b.length);
  return sshConcat(len, b);
}

async function generateKeyPair(alg: KeyAlg): Promise<CryptoKeyPair> {
  if (alg.startsWith('rsa-')) {
    const bits = Number(alg.split('-')[1]);
    return crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    );
  }
  if (alg === 'ed25519') {
    return crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  }
  return crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: alg === 'p256' ? 'P-256' : 'P-384' }, true, ['sign', 'verify']);
}

function sshU32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0);
  return b;
}

async function sshPublicKeyBlob(alg: KeyAlg, pub: CryptoKey): Promise<{ type: string; blob: Uint8Array }> {
  let type: string;
  let blob: Uint8Array;
  if (alg === 'p256' || alg === 'p384') {
    const curve = alg === 'p256' ? 'nistp256' : 'nistp384';
    type = `ecdsa-sha2-${curve}`;
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pub));
    blob = sshConcat(sshString(type), sshString(curve), sshString(raw));
  } else if (alg === 'ed25519') {
    type = 'ssh-ed25519';
    const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pub));
    blob = sshConcat(sshString(type), sshString(raw));
  } else {
    type = 'ssh-rsa';
    const jwk = await crypto.subtle.exportKey('jwk', pub);
    blob = sshConcat(sshString(type), sshMpint(b64urlToBytes(jwk.e || '')), sshMpint(b64urlToBytes(jwk.n || '')));
  }
  return { type, blob };
}

async function sshPublicKey(alg: KeyAlg, pub: CryptoKey, comment: string): Promise<string> {
  const { type, blob } = await sshPublicKeyBlob(alg, pub);
  return `${type} ${bytesToB64(blob)}${comment.trim() ? ' ' + comment.trim() : ''}`;
}

async function sshPrivateKey(alg: KeyAlg, pair: CryptoKeyPair, comment: string): Promise<string> {
  const { type, blob: pubBlob } = await sshPublicKeyBlob(alg, pair.publicKey);
  const pubJwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  const privJwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  let body: Uint8Array;
  if (alg.startsWith('rsa')) {
    body = sshConcat(
      sshString(type),
      sshMpint(b64urlToBytes(privJwk.n || '')),
      sshMpint(b64urlToBytes(privJwk.e || '')),
      sshMpint(b64urlToBytes(privJwk.d || '')),
      sshMpint(b64urlToBytes(privJwk.qi || '')),
      sshMpint(b64urlToBytes(privJwk.p || '')),
      sshMpint(b64urlToBytes(privJwk.q || '')),
    );
  } else if (alg === 'ed25519') {
    const x = b64urlToBytes(pubJwk.x || '');
    const d = b64urlToBytes(privJwk.d || '');
    body = sshConcat(sshString(type), sshString(x), sshString(sshConcat(d, x)));
  } else {
    const curve = alg === 'p256' ? 'nistp256' : 'nistp384';
    const x = b64urlToBytes(pubJwk.x || '');
    const y = b64urlToBytes(pubJwk.y || '');
    const d = b64urlToBytes(privJwk.d || '');
    body = sshConcat(sshString(type), sshString(curve), sshString(sshConcat(Uint8Array.of(4), x, y)), sshMpint(d));
  }
  const check = crypto.getRandomValues(new Uint32Array(1))[0];
  let privSection = sshConcat(sshU32(check), sshU32(check), body, sshString(comment.trim()));
  const padLen = (8 - (privSection.length % 8)) % 8;
  privSection = sshConcat(privSection, Uint8Array.from({ length: padLen }, (_, i) => i + 1));
  const full = sshConcat(
    new TextEncoder().encode('openssh-key-v1\0'),
    sshString('none'),
    sshString('none'),
    sshString(new Uint8Array(0)),
    sshU32(1),
    sshString(pubBlob),
    sshString(privSection),
  );
  const b64 = bytesToB64(full).replace(/.{70}/g, '$&\n').replace(/\n$/, '');
  return `-----BEGIN OPENSSH PRIVATE KEY-----\n${b64}\n-----END OPENSSH PRIVATE KEY-----\n`;
}

function KeyValueCard({ label, value, filename, copyLabel = 'Copy' }: { label: string; value: string; filename: string; copyLabel?: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="label">{label}</span>
        <div className="flex gap-2">
          <CopyButton text={value} label={copyLabel} size="sm" />
          <Button size="sm" icon={Download} onClick={() => downloadBlob(new Blob([value.endsWith('\n') ? value : `${value}\n`], { type: 'text/plain;charset=utf-8' }), filename)}>
            {filename}
          </Button>
        </div>
      </div>
      <textarea
        readOnly
        value={value}
        rows={Math.min(12, value.split('\n').length + 1)}
        aria-label={label}
        spellCheck={false}
        className="field w-full resize-none rounded-md px-3 py-2 font-mono text-[11px] leading-[21.125px] text-primary"
      />
    </div>
  );
}

function KeyPairLive({ defaultAlg = 'ed25519', defaultFmt = 'openssh' }: { defaultAlg?: KeyAlg; defaultFmt?: 'openssh' | 'pem' | 'jwk' }) {
  const [alg, setAlg] = useState<KeyAlg>(defaultAlg);
  const [comment, setComment] = useState('');
  const [fmt, setFmt] = useState<'openssh' | 'pem' | 'jwk'>(defaultFmt);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [out, setOut] = useState<{
    ssh: string;
    sshPriv: string;
    pub: string;
    priv: string;
    pubJwk: string;
    privJwk: string;
    fingerprint: string;
    baseFile: string;
    shortAlg: string;
  } | null>(null);

  const run = async () => {
    setBusy(true);
    setError('');
    setOut(null);
    try {
      const pair = await generateKeyPair(alg);
      const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
      const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
      const pub = toPem('PUBLIC KEY', spki);
      const priv = toPem('PRIVATE KEY', pkcs8);
      const ssh = await sshPublicKey(alg, pair.publicKey, comment);
      const sshPriv = await sshPrivateKey(alg, pair, comment);
      const pubJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.publicKey), null, 2);
      const privJwk = JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey), null, 2);
      const fpDigest = new Uint8Array(await crypto.subtle.digest('SHA-256', spki));
      let bin = '';
      for (let i = 0; i < fpDigest.length; i++) bin += String.fromCharCode(fpDigest[i]);
      const fingerprint = `SHA256:${btoa(bin).replace(/=+$/, '')}`;
      const baseFile = alg.startsWith('rsa') ? 'id_rsa' : alg.startsWith('p') ? 'id_ecdsa' : 'id_ed25519';
      const shortAlg =
        alg === 'ed25519'
          ? 'Ed25519'
          : alg === 'p256'
            ? 'ECDSA P-256'
            : alg === 'p384'
              ? 'ECDSA P-384'
              : alg.toUpperCase().replace('-', ' ');
      setOut({ ssh, sshPriv, pub, priv, pubJwk, privJwk, fingerprint, baseFile, shortAlg });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(/Ed25519/.test(alg) ? 'This browser cannot make Ed25519 keys. Pick ECDSA or RSA, or use a newer browser.' : `Key generation failed: ${msg}`);
    }
    setBusy(false);
  };

  useToolStatus(
    busy
      ? 'Generating key pair…'
      : out
        ? `${out.shortAlg} · ${out.fingerprint}`
        : error
          ? 'Key generation failed'
          : 'Choose a key type and generate',
  );

  return (
    <ToolPage>
      <ToolActions>
        <Button variant="primary" icon={KeyRound} onClick={run} disabled={busy}>
          {out ? 'Generate new' : 'Generate key pair'}
        </Button>
      </ToolActions>

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <Field label="Key type">
          {(id) => (
            <Select id={id} value={alg} onChange={(e) => setAlg(e.target.value as KeyAlg)}>
              {KEY_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Comment" hint="Usually you@machine (SSH only).">
          {(id) => <Input id={id} placeholder="you@laptop" value={comment} onChange={(e) => setComment(e.target.value)} />}
        </Field>
      </section>

      {error && <p className="text-sm font-semibold text-danger" role="alert">{error}</p>}

      {out && (
        <>
          <Tabs
            label="Format"
            value={fmt}
            onChange={(v) => setFmt(v as 'openssh' | 'pem' | 'jwk')}
            className="border-b border-[var(--edge)]"
            items={[
              { value: 'openssh', label: 'OpenSSH' },
              { value: 'pem', label: 'PEM' },
              { value: 'jwk', label: 'JWK' },
            ]}
          />
          <section className="card flex flex-col gap-4 p-4">
            {fmt === 'openssh' && (
              <>
                <KeyValueCard
                  label="Public key (authorized_keys, GitHub, servers)"
                  value={out.ssh}
                  filename={`${out.baseFile}.pub`}
                  copyLabel="Copy"
                />
                <KeyValueCard
                  label="Private key (~/.ssh)"
                  value={out.sshPriv}
                  filename={out.baseFile}
                  copyLabel="Copy"
                />
                <p className="font-mono text-xs">Fingerprint: {out.fingerprint}</p>
                <p className="text-xs text-secondary">
                  Save the private key to <code>~/.ssh/{out.baseFile}</code> and run <code>chmod 600 ~/.ssh/{out.baseFile}</code>. It isn’t passphrase-protected; add one with <code>ssh-keygen -p -f ~/.ssh/{out.baseFile}</code>.
                </p>
              </>
            )}
            {fmt === 'pem' && (
              <>
                <KeyValueCard label="Public key (SPKI)" value={out.pub} filename="public.pem" copyLabel="Copy" />
                <KeyValueCard label="Private key (PKCS#8)" value={out.priv} filename="private.pem" copyLabel="Copy" />
              </>
            )}
            {fmt === 'jwk' && (
              <>
                <KeyValueCard label="Public JWK" value={out.pubJwk} filename="public.jwk.json" copyLabel="Copy" />
                <KeyValueCard label="Private JWK" value={out.privJwk} filename="private.jwk.json" copyLabel="Copy" />
              </>
            )}
          </section>
        </>
      )}
      <Notice>
        Keys are generated by your browser’s Web Crypto with a secure random source and exist only in this tab. Keep private keys private, never paste them into websites.
      </Notice>
    </ToolPage>
  );
}


const EVRY_ENC = new TextEncoder();
const EVRY_DEC = new TextDecoder();
const EVRY_MAGIC = EVRY_ENC.encode('EVRY');
const EVRY_ITERATIONS = 600000;

async function deriveAesKey(password: string, salt: Uint8Array, iterations = EVRY_ITERATIONS): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', EVRY_ENC.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations, hash: 'SHA-256' },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function base64ToBytes(s: string): Uint8Array {
  const bin = atob(s.replace(/\s+/g, ''));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

async function encryptPayload(data: Uint8Array, password: string, filename = ''): Promise<Uint8Array> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const header = new Uint8Array(37);
  header.set(EVRY_MAGIC, 0);
  header[4] = 1;
  new DataView(header.buffer).setUint32(5, EVRY_ITERATIONS);
  header.set(salt, 9);
  header.set(nonce, 25);
  const nameBytes = EVRY_ENC.encode(filename).subarray(0, 65535);
  const envelope = new Uint8Array(2 + nameBytes.length + data.length);
  new DataView(envelope.buffer).setUint16(0, nameBytes.length);
  envelope.set(nameBytes, 2);
  envelope.set(data, 2 + nameBytes.length);
  const key = await deriveAesKey(password, salt, EVRY_ITERATIONS);
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce as BufferSource, additionalData: header as BufferSource }, key, envelope as BufferSource),
  );
  const out = new Uint8Array(37 + ct.length);
  out.set(header, 0);
  out.set(ct, 37);
  return out;
}

async function decryptPayload(data: Uint8Array, password: string): Promise<Uint8Array> {
  if (data.length < 37 + 16) throw new Error('This isn’t a file encrypted with this tool (format EVRY v1).');
  const magic = EVRY_DEC.decode(data.slice(0, 4));
  if (magic !== 'EVRY' || data[4] !== 1) throw new Error('This isn’t a file encrypted with this tool (format EVRY v1).');
  const iterations = new DataView(data.buffer, data.byteOffset).getUint32(5);
  if (iterations < 1000 || iterations > 10000000) throw new Error('The file header is damaged.');
  const header = data.slice(0, 37);
  const salt = data.slice(9, 25);
  const nonce = data.slice(25, 37);
  const ct = data.slice(37);
  const key = await deriveAesKey(password, salt, iterations);
  const pt = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: nonce as BufferSource, additionalData: header as BufferSource },
      key,
      ct as BufferSource,
    ),
  );
  const nameLen = new DataView(pt.buffer).getUint16(0);
  return pt.subarray(2 + nameLen);
}

function PasswordField({
  id,
  label,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-semibold text-primary">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          spellCheck={false}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="field h-9 flex-1 rounded-md px-2.5 font-mono text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50"
        />
        <button
          type="button"
          aria-label="Show password"
          aria-pressed={show}
          onClick={() => setShow((v) => !v)}
          className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-semibold whitespace-nowrap text-primary transition-[background,color,box-shadow,filter,transform] duration-[var(--dur-fast)] ease-[var(--ease)] select-none hover:bg-hover active:bg-active"
        >
          {show ? <EyeOff className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" /> : <Eye className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

function EncryptLab({ preset }: { preset: { tab: 'file' | 'text'; dir: 'encrypt' | 'decrypt' } }) {
  const [tab, setTab] = useState<'file' | 'text'>(preset.tab);
  const [dir, setDir] = useState<'encrypt' | 'decrypt'>(preset.dir);
  const [text, setText] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [textOut, setTextOut] = useState('');
  const [doneMsg, setDoneMsg] = useState('');
  const [fileOut, setFileOut] = useState<{ name: string; blob: Blob; size: number } | null>(null);
  const uid = useId();
  const textId = `${uid}-text`;
  const pwId = `${uid}-pw`;
  const confirmId = `${uid}-confirm`;

  const encrypting = dir === 'encrypt';
  const canRun =
    !busy &&
    password.length > 0 &&
    (encrypting ? confirm === password : true) &&
    (tab === 'text' ? text.trim().length > 0 : file !== null);

  const switchTab = (next: 'file' | 'text') => {
    setTab(next);
    setError('');
    setDoneMsg('');
    setTextOut('');
    setFileOut(null);
  };
  const switchDir = (next: 'encrypt' | 'decrypt') => {
    setDir(next);
    setError('');
    setText('');
    setTextOut('');
    setFileOut(null);
    setConfirm('');
  };

  const run = async () => {
    setBusy(true);
    setError('');
    setDoneMsg('');
    setTextOut('');
    setFileOut(null);
    try {
      if (tab === 'text') {
        if (encrypting) {
          const out = await encryptPayload(EVRY_ENC.encode(text), password);
          setTextOut(bytesToBase64(out));
          setDoneMsg('Encrypted: share the text and tell the recipient the password separately.');
        } else {
          let bytes: Uint8Array;
          try {
            bytes = base64ToBytes(text);
          } catch {
            throw new Error('That isn’t valid Base64 ciphertext.');
          }
          const out = await decryptPayload(bytes, password);
          setTextOut(EVRY_DEC.decode(out));
          setDoneMsg('Decrypted');
        }
      } else if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        if (encrypting) {
          const out = await encryptPayload(bytes, password, file.name);
          const name = `${file.name}.enc`;
          const blob = new Blob([out as BlobPart], { type: 'application/octet-stream' });
          downloadBlob(blob, name);
          setFileOut({ name, blob, size: out.length });
          setDoneMsg(`Encrypted ${formatBytes(file.size)} → ${name}`);
        } else {
          const out = await decryptPayload(bytes, password);
          const name = file.name.endsWith('.enc') ? file.name.slice(0, -4) : `${file.name}.decrypted`;
          const blob = new Blob([out as BlobPart], { type: 'application/octet-stream' });
          downloadBlob(blob, name);
          setFileOut({ name, blob, size: out.length });
          setDoneMsg(`Decrypted ${formatBytes(file.size)} → ${name}`);
        }
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setError(
        encrypting
          ? `Encryption failed: ${msg}`
          : msg.includes('valid Base64') || msg.includes('EVRY v1') || msg.includes('header is damaged') || msg.includes('too short')
            ? msg
            : 'Wrong password, or the file was changed after it was encrypted.',
      );
    }
    setBusy(false);
  };

  useToolStatus(
    error
      ? { text: error, tone: 'error' }
      : doneMsg
        ? { text: doneMsg, tone: 'success' }
        : 'AES-256-GCM · PBKDF2-SHA-256 · 600,000 iterations',
  );

  return (
    <ToolPage>
      <Tabs
        label="Input"
        value={tab}
        onChange={(v) => switchTab(v as 'file' | 'text')}
        className="border-b border-[var(--edge)]"
        items={[
          { value: 'file', label: 'File' },
          { value: 'text', label: 'Text' },
        ]}
      />

      <SegmentedControl<'encrypt' | 'decrypt'>
        label="Direction"
        value={dir}
        onChange={switchDir}
        options={[
          { value: 'encrypt', label: 'Encrypt' },
          { value: 'decrypt', label: 'Decrypt' },
        ]}
      />

      <ToolActions>
        <Button variant="primary" icon={encrypting ? Lock : LockOpen} disabled={!canRun} onClick={run}>
          {encrypting ? 'Encrypt' : 'Decrypt'}
        </Button>
      </ToolActions>

      {tab === 'text' ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={textId} className="text-xs font-semibold text-primary">
            {encrypting ? 'Text to encrypt' : 'Encrypted text (Base64)'}
          </label>
          <textarea
            id={textId}
            rows={6}
            spellCheck={false}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={cn(
              'field w-full resize-none rounded-md px-3 py-2 leading-relaxed text-primary placeholder:text-[var(--ink-4)]',
              encrypting ? 'text-[13px]' : 'text-[13px] font-mono text-[12.5px]',
            )}
          />
        </div>
      ) : (
        file ? (
          <section className="card flex items-center gap-3 p-4">
            <FileLock2 className="size-5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate font-semibold">{file.name}</span>
            <span className="font-mono text-xs">{formatBytes(file.size)}</span>
            <Button
              variant="ghost"
              icon={X}
              onClick={() => {
                setFile(null);
                setFileOut(null);
                setError('');
              }}
            >
              Remove
            </Button>
          </section>
        ) : (
          <FileDropZone
            title="Drop any file"
            hint="Encrypt it into a .enc file, or drop a .enc file made here to decrypt it."
            chooseLabel="Choose file"
            icon={FileLock2}
            onFiles={async (files) => {
              const next = files[0] ?? null;
              setFile(next);
              setFileOut(null);
              setError('');
              if (next) {
                const head = new Uint8Array(await next.slice(0, 64).arrayBuffer());
                const isEncrypted = head.length > 53 && [69, 86, 82, 89].every((b, i) => head[i] === b) && head[4] === 1;
                setDir(isEncrypted ? 'decrypt' : 'encrypt');
              }
            }}
          />
        )
      )}

      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <PasswordField
          id={pwId}
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete={encrypting ? 'new-password' : 'off'}
        />
        {encrypting && (
          <div>
            <PasswordField id={confirmId} label="Confirm password" value={confirm} onChange={setConfirm} autoComplete="new-password" />
            {confirm.length > 0 && confirm !== password && (
              <p className="mt-1 text-xs font-semibold text-danger">Passwords don’t match.</p>
            )}
          </div>
        )}
        {encrypting && password && password.length < 10 && (
          <p className="text-xs text-secondary sm:col-span-2">
            Use a long passphrase: anyone with the encrypted file can try passwords offline.
          </p>
        )}
      </section>

      {error && (
        <ErrorNotice
          error={{
            title: encrypting ? 'Couldn’t encrypt.' : 'Couldn’t decrypt.',
            reason: error,
            action: encrypting ? 'Try again.' : 'Check the password. Files must have been encrypted with this tool.',
          }}
          onDismiss={() => setError('')}
        />
      )}

      {doneMsg && !error && (
        <p className="rounded-md border border-[var(--edge)] bg-[var(--mint)] p-3 font-bold text-[#111]" role="status">
          {doneMsg}
        </p>
      )}

      {tab === 'text' && textOut && (
        <section className="card flex flex-col gap-2 p-4">
          <div className="flex items-center justify-between">
            <span className="label">{encrypting ? 'Encrypted (Base64)' : 'Decrypted text'}</span>
            <div className="flex gap-2">
              <CopyButton text={textOut} label="Copy" size="sm" />
              <Button
                size="sm"
                icon={Download}
                onClick={() => downloadBlob(new Blob([textOut], { type: 'text/plain' }), encrypting ? 'message.enc.txt' : 'message.txt')}
              >
                Save
              </Button>
            </div>
          </div>
          <textarea
            readOnly
            rows={6}
            spellCheck={false}
            aria-label="Output"
            value={textOut}
            className="field w-full resize-none rounded-md px-3 py-2 font-mono text-[12.5px] leading-relaxed text-primary"
          />
        </section>
      )}

      {fileOut && (
        <section className="card flex items-center gap-3 p-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-[14px] font-bold">{fileOut.name}</p>
            <p className="font-mono text-xs text-secondary">{formatBytes(fileOut.size)}</p>
          </div>
          <Button icon={Download} onClick={() => downloadBlob(fileOut.blob, fileOut.name)}>
            Download
          </Button>
        </section>
      )}

      <Notice title="How it works">
        Your password is stretched with PBKDF2-SHA-256 (600,000 iterations, random 16-byte salt) into an AES-256-GCM key; a random 12-byte nonce is used per file, and the header is authenticated so tampering is detected. The format is documented in the source (“EVRY” v1). There’s no recovery: if the password is lost, the data is too.
      </Notice>
    </ToolPage>
  );
}


type RedactKind = 'email' | 'phone' | 'card' | 'iban' | 'ip' | 'url' | 'ssn' | 'custom';

type RedactMatch = { start: number; end: number; kind: RedactKind };

const REDACT_OPTIONS: Array<{ key: Exclude<RedactKind, 'custom'>; label: string }> = [
  { key: 'email', label: 'Email addresses' },
  { key: 'phone', label: 'Phone numbers' },
  { key: 'card', label: 'Payment card numbers' },
  { key: 'iban', label: 'IBANs' },
  { key: 'ip', label: 'IP addresses' },
  { key: 'url', label: 'URLs' },
  { key: 'ssn', label: 'US Social Security numbers' },
];

const TAG_NAMES: Record<RedactKind, string> = {
  email: 'EMAIL',
  phone: 'PHONE',
  card: 'CARD',
  iban: 'IBAN',
  ip: 'IP',
  url: 'URL',
  ssn: 'SSN',
  custom: 'REDACTED',
};

const DEFAULT_REDACT_TEXT = `Hi team: the customer is Ada Lovelace (ada.lovelace@example.com, +44 20 7946 0958).
She paid with card 4242 4242 4242 4242 and asked for a refund to IBAN GB82 WEST 1234 5698 7654 32.
Server logs show requests from 203.0.113.42. Ticket: https://support.example.com/t/88231`;

function luhnValid(digits: string): boolean {
  let sum = 0;
  let alt = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let n = digits.charCodeAt(i) - 48;
    if (alt) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
    alt = !alt;
  }
  return sum % 10 === 0;
}

function findMatches(
  text: string,
  enabled: Record<Exclude<RedactKind, 'custom'>, boolean>,
  customWords: string[],
): RedactMatch[] {
  const found: RedactMatch[] = [];
  const add = (kind: RedactKind, re: RegExp, validate?: (m: string) => boolean) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) {
      if (m[0].length === 0) {
        re.lastIndex++;
        continue;
      }
      if (validate && !validate(m[0])) continue;
      found.push({ start: m.index, end: m.index + m[0].length, kind });
    }
  };
  if (enabled.email) add('email', /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g);
  if (enabled.phone) add('phone', /(?:\+\d{1,3}[\s.-]?)?\(\d{3}\)[\s.-]?\d{3}[\s.-]?\d{4}\b|\+\d{1,3}[\d ()-]{6,}\d/g);
  if (enabled.card) add('card', /\b\d(?:[ -]?\d){12,18}\b/g, (m) => {
    const d = m.replace(/[ -]/g, '');
    return d.length >= 13 && d.length <= 19 && luhnValid(d);
  });
  if (enabled.iban) add('iban', /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g);
  if (enabled.ip) add('ip', /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, (m) => m.split('.').every((p) => Number(p) <= 255));
  if (enabled.url) add('url', /https?:\/\/[^\s<>"']+/g);
  if (enabled.ssn) add('ssn', /\b\d{3}-\d{2}-\d{4}\b/g);
  for (const word of customWords) {
    if (!word) continue;
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    add('custom', new RegExp(escaped, 'g'));
  }
  found.sort((a, b) => a.start - b.start || b.end - a.end);
  const result: RedactMatch[] = [];
  let lastEnd = -1;
  for (const m of found) {
    if (m.start < lastEnd) continue;
    result.push(m);
    lastEnd = m.end;
  }
  return result;
}

function replacementFor(kind: RedactKind, original: string, style: string): string {
  if (style === 'tag') return `[${TAG_NAMES[kind]}]`;
  if (style === 'last4') {
    if (kind === 'email') {
      const at = original.indexOf('@');
      if (at > 0) return `${original[0]}${'•'.repeat(Math.max(1, at - 1))}${original.slice(at)}`;
    }
    if (kind === 'card' || kind === 'iban' || kind === 'phone') {
      const total = original.replace(/[\s+-]/g, '').length;
      let seen = 0;
      const keepFrom = Math.max(0, total - 4);
      return Array.from(original)
        .map((ch) => {
          if (ch === ' ' || ch === '-' || ch === '+') return ch;
          const keep = seen >= keepFrom;
          seen++;
          return keep ? ch : '•';
        })
        .join('');
    }
    return '█'.repeat(original.length);
  }
  return '█'.repeat(original.length);
}

function TextRedactorLive() {
  const [text, setText] = useState(DEFAULT_REDACT_TEXT);
  const [enabled, setEnabled] = useState({ email: true, phone: true, card: true, iban: true, ip: true, url: false, ssn: true });
  const [style, setStyle] = useState('mask');
  const [custom, setCustom] = useState('Ada Lovelace');
  const [busy, setBusy] = useState(false);
  const { open, input } = useFilePicker({
    onFiles: async (files) => {
      const file = files[0];
      if (!file) return;
      setText(await file.text());
    },
  });
  usePendingFile((f) => { void f.text().then(setText); });
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const customWords = useMemo(
    () =>
      custom
        .split(/\r?\n/)
        .map((w) => w.trim())
        .filter(Boolean),
    [custom],
  );

  const matches = useMemo(() => findMatches(text, enabled, customWords), [text, enabled, customWords]);
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const m of matches) c[m.kind] = (c[m.kind] || 0) + 1;
    return c;
  }, [matches]);

  const redacted = useMemo(() => {
    if (!matches.length) return text;
    let out = '';
    let pos = 0;
    for (const m of matches) {
      out += text.slice(pos, m.start);
      out += replacementFor(m.kind, text.slice(m.start, m.end), style);
      pos = m.end;
    }
    return out + text.slice(pos);
  }, [text, matches, style]);

  const highlighted = useMemo(() => {
    if (!matches.length) return text;
    const nodes: ReactNode[] = [];
    let pos = 0;
    matches.forEach((m, i) => {
      if (m.start > pos) nodes.push(text.slice(pos, m.start));
      nodes.push(
        <mark key={i} className="redact-mark" title={m.kind}>
          {text.slice(m.start, m.end)}
        </mark>,
      );
      pos = m.end;
    });
    if (pos < text.length) nodes.push(text.slice(pos));
    return nodes;
  }, [text, matches]);

  const n = matches.length;
  useToolStatus(`${n} ${n === 1 ? 'item' : 'items'} redacted`);

  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      <div className="flex shrink-0 flex-wrap items-end gap-3">
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {REDACT_OPTIONS.map((opt) => {
            const count = counts[opt.key] || 0;
            return (
              <label key={opt.key} className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-primary select-none">
                <input
                  type="checkbox"
                  checked={enabled[opt.key]}
                  onChange={(e) => setEnabled({ ...enabled, [opt.key]: e.target.checked })}
                  className="size-4 cursor-pointer accent-[var(--ink)]"
                />
                {opt.label}
                {enabled[opt.key] && count > 0 ? ` (${count})` : ''}
              </label>
            );
          })}
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs font-semibold text-primary">Replace with</label>
          <SegmentedControl
            label="Replacement style"
            value={style}
            onChange={setStyle}
            options={[
              { value: 'mask', label: '█████' },
              { value: 'tag', label: '[EMAIL]' },
              { value: 'last4', label: '•••• 4242' },
            ]}
          />
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat min-h-[220px]">
          <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
            <h2 className="label text-primary">Input</h2>
            <div className="ml-auto flex items-center gap-0.5">
              {input}
              <IconAction label="Open file" icon={FolderOpen} onClick={open} />
              <IconAction
                label="Clear"
                icon={X}
                onClick={() => {
                  setText('');
                  inputRef.current?.focus();
                }}
              />
            </div>
          </header>
          <textarea
            ref={inputRef}
            aria-label="Input"
            placeholder="Type, paste or drop a text file"
            spellCheck={false}
            wrap="soft"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-0 w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-sans text-[14px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
          />
        </section>

        <section className="flex min-h-0 min-w-0 flex-col overflow-hidden card-flat min-h-[220px]">
          <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
            <h2 className="label text-primary">Redacted</h2>
            <span className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">{n} found</span>
            <div className="ml-auto flex items-center gap-0.5">
              <IconAction
                label="Copy redacted"
                icon={Copy}
                disabled={!text}
                onClick={async () => {
                  const ok = await copyText(redacted);
                  toast(ok ? 'Copied to clipboard' : 'Clipboard access was blocked by the browser', ok ? 'info' : 'error');
                }}
              />
              <IconAction
                label="Download"
                icon={Download}
                disabled={!text}
                onClick={() => downloadBlob(new Blob([redacted], { type: 'text/plain;charset=utf-8' }), 'redacted.txt')}
              />
            </div>
          </header>
          <textarea
            aria-label="Redacted"
            readOnly
            spellCheck={false}
            wrap="soft"
            value={redacted}
            className="min-h-0 w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-sans text-[14px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]"
          />
        </section>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor="redact-custom" className="text-xs font-semibold text-primary">
            Also redact these words or names (one per line)
          </label>
          <textarea
            id="redact-custom"
            rows={3}
            spellCheck={false}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
            className="field w-full resize-none rounded-md px-3 py-2 text-[13px] leading-relaxed text-primary placeholder:text-[var(--ink-4)]"
          />
        </div>
        <div className="card max-h-48 overflow-auto p-3 text-[13px] leading-relaxed whitespace-pre-wrap">
          <span className="label mb-1 block">Highlighted matches</span>
          {highlighted}
        </div>
      </div>
    </div>
  );
}


export const securityExtraTools: Record<string, ComponentType> = {
  'jwt-inspect': () => <JwtInspectLive />,
  'totp-generator': () => <TotpLive />,
  'file-hash': () => <FileHashLive defaultTab="files" />,
  'hash-generator': () => <FileHashLive defaultTab="text" />,
  'exif-viewer': () => <ExifViewerLive />,
  'exif-remover': () => <ExifRemoverLive />,
  'key-pair-generator': () => <KeyPairLive />,
  'ssh-key-generator': () => <KeyPairLive />,
  'rsa-key-generator': () => <KeyPairLive defaultAlg="rsa-3072" defaultFmt="pem" />,
  'encrypt-text': () => <EncryptLab preset={{ tab: 'text', dir: 'encrypt' }} />,
  'decrypt-text': () => <EncryptLab preset={{ tab: 'text', dir: 'decrypt' }} />,
  'encrypt-file': () => <EncryptLab preset={{ tab: 'file', dir: 'encrypt' }} />,
  'decrypt-file': () => <EncryptLab preset={{ tab: 'file', dir: 'decrypt' }} />,
  'text-redactor': () => <TextRedactorLive />,
};
