import { useEffect, useState, type ComponentType } from 'react';
import { AlertTriangle, KeyRound } from 'lucide-react';
import { Checkbox, CopyButton, Field, Input, NumberInput, SegmentedControl, Select, Textarea, ToolPage, TransformLayout, useDebounced, useToolStatus } from '../shared/kit';


const ALGS = ['HS256', 'HS384', 'HS512', 'RS256', 'RS384', 'RS512', 'PS256', 'ES256', 'ES384', 'EdDSA'];
const enc = new TextEncoder();
function b64url(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const b64json = (v: unknown) => b64url(enc.encode(JSON.stringify(v)));
const hashOf = (alg: string) => `SHA-${alg.slice(2) === 'DSA' ? '512' : alg.slice(2)}`;
function pemToBytes(pem: string, label: string) {
  const m = pem.match(new RegExp(`-----BEGIN ${label}-----([\\s\\S]+?)-----END ${label}-----`));
  if (!m) throw Error(`Paste a PEM ${label} (-----BEGIN ${label}-----).`);
  return Uint8Array.from(atob(m[1].replace(/\s+/g, '')), (c) => c.charCodeAt(0));
}
async function signJwt(header: Record<string, unknown>, payload: unknown, key: string, alg: string) {
  const h = { ...header, alg, typ: header.typ ?? 'JWT' };
  const body = `${b64json(h)}.${b64json(payload)}`;
  let importParams: AlgorithmIdentifier | RsaHashedImportParams | EcKeyImportParams;
  let signParams: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
  if (alg.startsWith('HS')) { importParams = { name: 'HMAC', hash: hashOf(alg) }; signParams = 'HMAC'; }
  else if (alg.startsWith('RS')) { importParams = { name: 'RSASSA-PKCS1-v1_5', hash: hashOf(alg) }; signParams = 'RSASSA-PKCS1-v1_5'; }
  else if (alg.startsWith('PS')) { importParams = { name: 'RSA-PSS', hash: hashOf(alg) }; signParams = { name: 'RSA-PSS', saltLength: Number(alg.slice(2)) / 8 }; }
  else if (alg.startsWith('ES')) { importParams = { name: 'ECDSA', namedCurve: alg === 'ES256' ? 'P-256' : 'P-384' }; signParams = { name: 'ECDSA', hash: hashOf(alg) }; }
  else { importParams = { name: 'Ed25519' }; signParams = 'Ed25519'; }
  let cryptoKey: CryptoKey;
  try {
    cryptoKey = alg.startsWith('HS')
      ? await crypto.subtle.importKey('raw', enc.encode(key), importParams, false, ['sign'])
      : await crypto.subtle.importKey('pkcs8', pemToBytes(key, 'PRIVATE KEY'), importParams, false, ['sign']);
  } catch (e) { throw Error((e as Error).message.startsWith('Paste') ? (e as Error).message : `This key doesn’t match ${alg}. Use a PKCS#8 “PRIVATE KEY” of the right type.`); }
  const sig = new Uint8Array(await crypto.subtle.sign(signParams, cryptoKey, enc.encode(body)));
  return `${body}.${b64url(sig)}`;
}
const nowSec = () => Math.floor(Date.now() / 1000);
function JwtGeneratorExact() {
  const [alg, setAlg] = useState('HS256');
  const [header, setHeader] = useState('{\n  "typ": "JWT"\n}');
  const [payload, setPayload] = useState(() => JSON.stringify({ sub: '1234567890', name: 'Ada Lovelace', iat: nowSec(), exp: nowSec() + 3600 }, null, 2));
  const [key, setKey] = useState('your-256-bit-secret');
  const [token, setToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebounced({ alg, header, payload, key }, 250);
  useEffect(() => {
    let alive = true;
    (async () => {
      let h: Record<string, unknown>, p: unknown;
      try { h = JSON.parse(debounced.header); p = JSON.parse(debounced.payload); }
      catch (e) { throw Error(`Invalid JSON: ${(e as Error).message}`); }
      if (!debounced.key) throw Error(debounced.alg.startsWith('HS') ? 'Enter a secret.' : 'Paste a PEM private key.');
      return signJwt(h, p, debounced.key, debounced.alg);
    })().then((t) => { if (alive) { setToken(t); setError(null); } }, (e) => { if (alive) { setToken(''); setError((e as Error).message); } });
    return () => { alive = false; };
  }, [debounced]);
  useToolStatus(error ? { text: error, tone: 'error' } : token ? `Signed with ${alg} · ${token.length} characters` : '');
  const [h, p, s] = token.split('.');
  const addClaim = (k: string, v: number) => {
    try { setPayload(JSON.stringify({ ...JSON.parse(payload), [k]: v }, null, 2)); } catch {}
  };
  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card flex flex-col gap-3 p-4">
          <Field label="Algorithm">{(id) => (
          <Select id={id} value={alg} onChange={(e) => { const v = e.target.value; setAlg(v); if (!v.startsWith('HS') && !key.includes('BEGIN')) setKey(''); }}>
            {ALGS.map((a) => <option key={a} value={a}>{a}</option>)}
          </Select>
        )}</Field>
        <Field label="Header">{(id) => <Textarea id={id} rows={4} mono value={header} onChange={(e) => setHeader(e.target.value)} />}</Field>
        <Field label="Payload">{(id) => <Textarea id={id} rows={9} mono value={payload} onChange={(e) => setPayload(e.target.value)} />}</Field>
        <div className="flex flex-wrap gap-1.5">
          <button type="button" className="chip" onClick={() => addClaim('iat', nowSec())}>iat = now</button>
          {([['exp +1h', 3600], ['exp +1d', 86400], ['exp +30d', 2592000]] as const).map(([label, delta]) => (
            <button key={label} type="button" className="chip" onClick={() => addClaim('exp', nowSec() + Number(delta))}>{label}</button>
          ))}
          <button type="button" className="chip" onClick={() => addClaim('nbf', nowSec())}>nbf = now</button>
        </div>
        {alg.startsWith('HS') ? (
          <Field label="Secret">{(id) => <Input id={id} value={key} onChange={(e) => setKey(e.target.value)} className="font-mono" autoComplete="off" />}</Field>
        ) : (
          <Field label="Private key (PKCS#8 PEM)" hint={<span>Need one? <a className="font-semibold underline" href={`${import.meta.env.BASE_URL}tools/key-pair-generator/`}>Generate a key pair</a> (PEM tab).</span>}>
            {(id) => <Textarea id={id} rows={6} mono value={key} onChange={(e) => setKey(e.target.value)} placeholder="-----BEGIN PRIVATE KEY-----" className="text-[11px]" />}
          </Field>
        )}
      </section>
      <section className="card flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between">
          <span className="label flex items-center gap-1.5"><KeyRound className="size-3.5" strokeWidth={2.5} aria-hidden="true" /> Token</span>
          <CopyButton text={token} disabled={!token} />
        </div>
        {error ? <p className="text-sm font-semibold text-danger">{error}</p> : (
          <p className="font-mono text-xs break-all" aria-label="Signed token" data-testid="jwt-token">
            <span className="text-[var(--syn-key)]">{h}</span>.<span className="text-[var(--syn-str)]">{p}</span>.<span className="text-[var(--syn-fn)]">{s}</span>
          </p>
        )}
        <div role="status" className="flex gap-2.5 rounded-[var(--r)] border-2 border-[var(--edge)] bg-[color-mix(in_srgb,var(--yellow)_35%,var(--surface))] p-3 text-[13px] leading-relaxed text-primary">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />
          <div className="min-w-0">Tokens signed here are real. Don’t use production secrets in a browser you don’t trust, although nothing leaves this page.</div>
        </div>
        </section>
      </div>
    </ToolPage>
  );
}

const STOP_WORDS = new Set(['a', 'an', 'and', 'the', 'of', 'in', 'on', 'at', 'to', 'for', 'or', 'by', 'with', 'is', 'are']);
const TRANSLIT: Record<string, string> = { ß: 'ss', æ: 'ae', Æ: 'AE', ø: 'o', Ø: 'O', œ: 'oe', Œ: 'OE', đ: 'd', Đ: 'D', ł: 'l', Ł: 'L', þ: 'th', '&': ' and ' };
function slugify(s: string, opts: { separator: string; lowercase: boolean; maxLength: number; stopWords: boolean }) {
  let r = s.replace(/[ßæÆøØœŒđĐłŁþ&]/g, (c) => TRANSLIT[c] ?? c);
  r = r.normalize('NFKD').replace(/[\u0300-\u036f]/g, '');
  if (opts.lowercase) r = r.toLowerCase();
  let words = r.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (opts.stopWords && words.length > 2) {
    const filtered = words.filter((w) => !STOP_WORDS.has(w.toLowerCase()));
    if (filtered.length) words = filtered;
  }
  let out = words.join(opts.separator);
  if (opts.maxLength > 0 && out.length > opts.maxLength) {
    out = out.slice(0, opts.maxLength);
    const last = out.lastIndexOf(opts.separator);
    if (last > 0.6 * opts.maxLength) out = out.slice(0, last);
  }
  return out;
}
function SlugGeneratorExact() {
  const [input, setInput] = useState('10 Things I Learned Building a Local-First App (2025 Edition)\nCrème Brûlée: A Café Guide');
  const [opts, setOpts] = useState({ separator: '-', lowercase: true, maxLength: 0, stopWords: false });
  const lines = input.split('\n');
  const output = lines.map((line) => slugify(line, opts)).join('\n');
  const nonEmpty = lines.filter(Boolean).length;
  useToolStatus(`${nonEmpty} slug${nonEmpty === 1 ? '' : 's'}`);
  return (
    <TransformLayout
      input={input} setInput={setInput} output={output}
      inputLabel="Titles (one per line)" outputLabel="Slugs" mono={false} downloadName="slugs.txt"
      options={
        <>
          <Field label="Separator"><SegmentedControl label="Separator" value={opts.separator} onChange={(v) => setOpts({ ...opts, separator: v })} options={[{ value: '-', label: 'hyphen -' }, { value: '_', label: 'underscore _' }, { value: '.', label: 'dot .' }]} /></Field>
          <Field label="Max length">{(id) => <NumberInput id={id} value={opts.maxLength} min={0} max={200} onChange={(v) => setOpts({ ...opts, maxLength: v })} className="w-24" suffix="0 = ∞" />}</Field>
          <Checkbox label="Lowercase" checked={opts.lowercase} onChange={(v) => setOpts({ ...opts, lowercase: v })} />
          <Checkbox label="Drop stop words (a, the, of…)" checked={opts.stopWords} onChange={(v) => setOpts({ ...opts, stopWords: v })} />
        </>
      }
    />
  );
}

export const developerExact3: Record<string, ComponentType> = {
  'jwt-generator': JwtGeneratorExact,
  'slug-generator': SlugGeneratorExact,
};
