import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, XCircle } from 'lucide-react';
import { Badge, cn, CopyButton, highlightCode, Input, Pane, ToolPage, useTextHandoff, useToolStatus } from '../shared/kit';
import { base64ToBytes } from '../shared/cross-helpers';
import { relativeFrom } from '../utilities/time-helpers';


class JwtError extends Error { part: string; constructor(msg: string, part: string) { super(msg); this.part = part; } }
function decodePart(s: string, part: string) {
  let bytes: Uint8Array;
  try { bytes = base64ToBytes(s); } catch { throw new JwtError(`The ${part} is not valid Base64URL.`, part); }
  const text = new TextDecoder().decode(bytes);
  try { return JSON.parse(text); } catch { throw new JwtError(`The ${part} decodes but is not valid JSON.`, part); }
}
const CLAIM_NAMES: Record<string, string> = {
  iss: 'Issuer', sub: 'Subject', aud: 'Audience', exp: 'Expires at', nbf: 'Not valid before', iat: 'Issued at',
  jti: 'JWT ID', auth_time: 'Authenticated at', azp: 'Authorized party', scope: 'Scope', nonce: 'Nonce',
  alg: 'Signing algorithm', typ: 'Token type', kid: 'Key ID',
};
function parseJwt(raw: string) {
  const token = raw.trim().replace(/^Bearer\s+/i, '');
  if (!token) throw new JwtError('Paste a token to decode.', 'structure');
  const parts = token.split('.');
  if (parts.length === 5) throw new JwtError('This looks like an encrypted JWE (5 parts). Encrypted tokens cannot be decoded without the key.', 'structure');
  if (parts.length !== 3) throw new JwtError(`A JWT has 3 parts separated by dots; this has ${parts.length}.`, 'structure');
  const header = decodePart(parts[0], 'header');
  if (typeof header !== 'object' || header === null || Array.isArray(header)) throw new JwtError('The header must be a JSON object.', 'header');
  const payload = decodePart(parts[1], 'payload');
  const now = Date.now();
  const times: Array<{ claim: string; value: number; date: Date }> = [];
  if (payload && typeof payload === 'object' && !Array.isArray(payload)) {
    for (const claim of ['iat', 'nbf', 'exp', 'auth_time']) {
      const v = payload[claim];
      if (typeof v === 'number' && Number.isFinite(v)) times.push({ claim, value: v, date: new Date(1000 * v) });
    }
  }
  return {
    header, payload, signature: parts[2], parts, times,
    expired: typeof payload?.exp === 'number' ? 1000 * payload.exp < now : null,
    notYetValid: typeof payload?.nbf === 'number' ? 1000 * payload.nbf > now : null,
  };
}
function JsonBlock({ value }: { value: unknown }) {
  return <pre className="overflow-auto p-3 font-mono text-[12.5px] leading-[20px] whitespace-pre-wrap break-all text-primary">{highlightCode(JSON.stringify(value, null, 2), 'json')}</pre>;
}
function Notice({ tone = 'info', title, children }: { tone?: 'info' | 'warning'; title?: string; children: ReactNode }) {
  const Icon = tone === 'warning' ? AlertTriangle : Info;
  return (
    <div role={tone === 'warning' ? 'status' : undefined} className={cn('flex gap-2.5 rounded-[var(--r)] border-2 p-3 text-[13px] leading-relaxed', tone === 'warning' ? 'border-[var(--edge)] bg-[color-mix(in_srgb,var(--yellow)_35%,var(--surface))] text-primary' : 'border-[var(--edge)] bg-[var(--surface)] text-primary')}>
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />
      <div className="min-w-0">{title && <p className="mb-0.5 font-bold text-primary">{title}</p>}{children}</div>
    </div>
  );
}
function VerifySignature({ jwt }: { jwt: ReturnType<typeof parseJwt> }) {
  const [secret, setSecret] = useState('');
  const [valid, setValid] = useState<boolean | null>(null);
  const alg = String(jwt.header.alg ?? '');
  const hash = ({ HS256: 'SHA-256', HS384: 'SHA-384', HS512: 'SHA-512' } as Record<string, string>)[alg];
  useEffect(() => {
    if (!secret || !hash) { setValid(null); return; }
    let alive = true;
    (async () => {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash }, false, ['sign']);
      const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${jwt.parts[0]}.${jwt.parts[1]}`));
      const b64 = btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      if (alive) setValid(b64 === jwt.parts[2]);
    })().catch(() => { if (alive) setValid(false); });
    return () => { alive = false; };
  }, [secret, hash, jwt]);
  if (!hash) return (
    <p className="text-xs text-muted">Signature verification here supports HMAC tokens (HS256/384/512). This token uses {alg || 'an unknown algorithm'}.</p>
  );
  return (
    <div className="flex flex-col gap-2">
      <label className="text-xs text-secondary" htmlFor="jwt-secret">Verify with shared secret ({alg}): computed locally with Web Crypto</label>
      <div className="flex items-center gap-2">
        <Input id="jwt-secret" type="password" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder="Secret" className="font-mono" autoComplete="off" />
        {valid === true && <Badge tone="success"><CheckCircle2 className="mr-1 size-3" /> Signature valid</Badge>}
        {valid === false && <Badge tone="danger"><XCircle className="mr-1 size-3" /> Invalid</Badge>}
      </div>
    </div>
  );
}
function JwtDecoderExact() {
  const [raw, setRaw] = useState('');
  useTextHandoff(null, (text) => setRaw(text.trim()));
  const res = useMemo(() => {
    if (!raw.trim()) return null;
    try { return { ok: true as const, jwt: parseJwt(raw) }; }
    catch (e) { return { ok: false as const, error: e instanceof JwtError ? e.message : 'This token could not be decoded.' }; }
  }, [raw]);
  useToolStatus(res ? res.ok ? { text: 'Decoded locally · signature not verified', tone: 'success' } : { text: res.error, tone: 'error' } : 'Paste a JWT');
  const parts = raw.trim().replace(/^Bearer\s+/i, '').split('.');
  const claims = res?.ok && res.jwt.payload && typeof res.jwt.payload === 'object' ? res.jwt.payload : null;
  return (
    <ToolPage wide>
      <Notice tone="warning" title="Decoding does not verify the signature.">
        Anyone can create a token with any claims. Only trust a JWT after your server verifies its signature. This token never leaves your browser.
      </Notice>
      <div className="grid gap-4 lg:grid-cols-2">
        <Pane title="Encoded token" onClear={() => setRaw('')}
          actions={raw ? undefined : (
            <button type="button" className="mr-1 text-2xs text-accent hover:underline" onClick={() => setRaw('eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsInJvbGUiOiJhZG1pbiIsImlhdCI6MTc1OTU3MjgwMCwiZXhwIjoxOTE3MzM5MjAwfQ.E3wSB2OFFn7mbo4w3J7KNaExbU4b3ukFZGcNOTX6yUo')}>Sample</button>
          )}>
          <div className="relative min-h-[220px] flex-1 bg-inset">
            <textarea aria-label="JWT" value={raw} onChange={(e) => setRaw(e.target.value)} spellCheck={false} placeholder="eyJhbGciOi…" className="absolute inset-0 z-10 resize-none bg-transparent p-3 font-mono text-[12.5px] leading-[20px] break-all text-transparent caret-[var(--text-primary)] placeholder:text-muted focus:outline-none" />
            <div aria-hidden="true" className="pointer-events-none p-3 font-mono text-[12.5px] leading-[20px] break-all">
              {parts.map((p, i) => (
                <span key={i}>
                  <span className={cn(i === 0 && 'text-[#ec8a8a]', i === 1 && 'text-[#c49cf0]', i === 2 && 'text-[var(--syn-fn)]', i > 2 && 'text-secondary')}>{p}</span>
                  {i < parts.length - 1 && <span className="text-muted">.</span>}
                </span>
              ))}
            </div>
          </div>
          {res && !res.ok && <p role="alert" className="border-t border-danger/20 bg-danger-muted px-3 py-2 text-xs text-danger">{res.error}</p>}
        </Pane>
        <div className="flex flex-col gap-4">
          <Pane title={<span className="text-[#ec8a8a]">Header</span>} actions={res?.ok ? <CopyButton iconOnly size="xs" label="Copy header" text={JSON.stringify(res.jwt.header, null, 2)} /> : undefined}>
            {res?.ok ? <JsonBlock value={res.jwt.header} /> : <p className="p-3 text-xs text-muted">-</p>}
          </Pane>
          <Pane title={<span className="text-[#c49cf0]">Payload</span>}
            meta={res?.ok && res.jwt.expired !== null ? (res.jwt.expired ? 'expired' : 'not expired') : undefined}
            actions={res?.ok ? <CopyButton iconOnly size="xs" label="Copy payload" text={JSON.stringify(res.jwt.payload, null, 2)} /> : undefined}>
            {res?.ok ? <JsonBlock value={res.jwt.payload} /> : <p className="p-3 text-xs text-muted">-</p>}
          </Pane>
        </div>
      </div>
      {res?.ok && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card-flat p-3">
            <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Claims</h2>
            <dl className="text-sm">
              {claims && Object.entries(claims).map(([key, value]) => {
                const t = res.jwt.times.find((x) => x.claim === key);
                return (
                  <div key={key} className="grid grid-cols-[110px_1fr] gap-3 border-b border-subtle py-1.5 last:border-0">
                    <dt className="truncate font-mono text-xs text-[var(--syn-key)]" title={CLAIM_NAMES[key]}>
                      {key}{CLAIM_NAMES[key] && <span className="block font-sans text-2xs text-muted">{CLAIM_NAMES[key]}</span>}
                    </dt>
                    <dd className="min-w-0 break-all text-xs text-primary">
                      {t ? (
                        <>{t.date.toLocaleString()} <span className="text-muted">({relativeFrom(t.date)})</span>
                          {key === 'exp' && res.jwt.expired && <Badge tone="danger" className="ml-2">Expired</Badge>}
                          {key === 'nbf' && res.jwt.notYetValid && <Badge tone="warning" className="ml-2">Not yet valid</Badge>}</>
                      ) : <span className="font-mono">{typeof value === 'string' ? value : JSON.stringify(value)}</span>}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
          <section className="flex flex-col gap-3 card-flat p-3">
            <h2 className="flex items-center gap-1.5 text-2xs font-medium tracking-wider text-muted uppercase"><ShieldAlert className="size-3" aria-hidden="true" /> Signature</h2>
            <p className="font-mono text-xs break-all text-[var(--syn-fn)]">{res.jwt.signature || '(none)'}</p>
            {String(res.jwt.header.alg).toLowerCase() === 'none' && (
              <p className="flex items-center gap-1.5 text-xs text-warning"><AlertTriangle className="size-3.5" /> “alg: none” means the token is unsigned.</p>
            )}
            <VerifySignature jwt={res.jwt} />
          </section>
        </div>
      )}
    </ToolPage>
  );
}

export const jwtDecoderExact: Record<string, ComponentType> = { 'jwt-decoder': JwtDecoderExact };
