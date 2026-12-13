import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { Import, Plus, Send, Square, Trash2, X } from 'lucide-react';
import {
  Button,
  Checkbox,
  CopyButton,
  Field,
  formatBytes,
  IconButton,
  Input,
  SegmentedControl,
  Select,
  Tabs,
  Textarea,
  ToolActions,
  ToolPage,
  useToolStatus,
} from '../shared/kit';


const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];
const TARGETS = [
  { value: 'curl', label: 'cURL' }, { value: 'fetch', label: 'fetch' }, { value: 'axios', label: 'Axios' },
  { value: 'httpie', label: 'HTTPie' }, { value: 'python', label: 'Python' }, { value: 'node', label: 'Node.js' },
  { value: 'go', label: 'Go' }, { value: 'php', label: 'PHP' },
];

interface RequestState {
  method: string;
  url: string;
  headers: Array<{ key: string; value: string; on: boolean }>;
  body: string;
  bodyType: string;
}
interface ResponseState {
  status: number; statusText: string; ms: number; size: number;
  headers: Array<[string, string]>; body: string; json: boolean; type: string;
}

const shQuote = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
const prettyJson = (s: string) => { try { return JSON.stringify(JSON.parse(s), null, 2); } catch { return JSON.stringify(s); } };
const indentStr = (s: string, n: number) => s.replace(/\n/g, '\n' + ' '.repeat(n));

function generateCode(req: RequestState, target: string): string {
  const headers = req.headers.filter((h) => h.key && h.on !== false);
  if (!headers.some((h) => h.key.toLowerCase() === 'content-type') && req.bodyType !== 'none' && req.body) {
    headers.push({ key: 'Content-Type', value: req.bodyType === 'json' ? 'application/json' : req.bodyType === 'form' ? 'application/x-www-form-urlencoded' : 'text/plain', on: true });
  }
  const body = req.bodyType !== 'none' && req.body && !['GET', 'HEAD'].includes(req.method) ? req.body : '';
  const isJson = req.bodyType === 'json' && !!body;
  switch (target) {
    case 'curl':
      return [`curl${req.method !== 'GET' ? ` -X ${req.method}` : ''} ${shQuote(req.url)}`, ...headers.map((h) => `  -H ${shQuote(`${h.key}: ${h.value}`)}`), ...(body ? [`  --data ${shQuote(body)}`] : [])].join(' \\\n');
    case 'httpie':
      return `http ${req.method} ${shQuote(req.url)}${headers.map((h) => ` ${shQuote(`${h.key}:${h.value}`)}`).join('')}${body ? ` <<< ${shQuote(body)}` : ''}`;
    case 'fetch': {
      const parts = [`  method: "${req.method}"`];
      if (headers.length) parts.push(`  headers: {\n${headers.map((h) => `    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)}`).join(',\n')}\n  }`);
      if (body) parts.push(`  body: ${isJson ? `JSON.stringify(${indentStr(prettyJson(body), 2)})` : JSON.stringify(body)}`);
      return `const res = await fetch(${JSON.stringify(req.url)}, {\n${parts.join(',\n')}\n});\nconst data = await res.${isJson || headers.some((h) => /json/i.test(h.value)) ? 'json' : 'text'}();\nconsole.log(res.status, data);`;
    }
    case 'axios': {
      const parts = [`  method: "${req.method.toLowerCase()}"`, `  url: ${JSON.stringify(req.url)}`];
      if (headers.length) parts.push(`  headers: {\n${headers.map((h) => `    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)}`).join(',\n')}\n  }`);
      if (body) parts.push(`  data: ${isJson ? indentStr(prettyJson(body), 2) : JSON.stringify(body)}`);
      return `import axios from "axios";\n\nconst { data, status } = await axios({\n${parts.join(',\n')}\n});\nconsole.log(status, data);`;
    }
    case 'node': return generateCode(req, 'fetch').replace(/^/, '// Node.js 18+ has fetch built in\n');
    case 'python': {
      const parts = ['import requests', ''];
      if (headers.length) parts.push(`headers = {\n${headers.map((h) => `    ${JSON.stringify(h.key)}: ${JSON.stringify(h.value)},`).join('\n')}\n}`);
      const args = [JSON.stringify(req.url)];
      if (headers.length) args.push('headers=headers');
      if (body) args.push(isJson ? `json=${prettyJson(body).replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None')}` : `data=${JSON.stringify(body)}`);
      parts.push(`response = requests.${req.method.toLowerCase()}(${args.join(', ')})`, 'print(response.status_code, response.text)');
      return parts.join('\n');
    }
    case 'go':
      return `package main\n\nimport (\n\t"fmt"\n\t"io"\n\t"net/http"${body ? '\n\t"strings"' : ''}\n)\n\nfunc main() {\n\treq, _ := http.NewRequest(${JSON.stringify(req.method)}, ${JSON.stringify(req.url)}, ${body ? `strings.NewReader(${JSON.stringify(body)})` : 'nil'})\n${headers.map((h) => `\treq.Header.Set(${JSON.stringify(h.key)}, ${JSON.stringify(h.value)})`).join('\n')}\n\tres, err := http.DefaultClient.Do(req)\n\tif err != nil {\n\t\tpanic(err)\n\t}\n\tdefer res.Body.Close()\n\tb, _ := io.ReadAll(res.Body)\n\tfmt.Println(res.StatusCode, string(b))\n}`;
    case 'php':
      return `<?php\n$ch = curl_init(${JSON.stringify(req.url)});\ncurl_setopt($ch, CURLOPT_CUSTOMREQUEST, ${JSON.stringify(req.method)});\ncurl_setopt($ch, CURLOPT_RETURNTRANSFER, true);\n${headers.length ? `curl_setopt($ch, CURLOPT_HTTPHEADER, [\n${headers.map((h) => `    ${JSON.stringify(`${h.key}: ${h.value}`)},`).join('\n')}\n]);\n` : ''}${body ? `curl_setopt($ch, CURLOPT_POSTFIELDS, ${JSON.stringify(body)});\n` : ''}$response = curl_exec($ch);\necho curl_getinfo($ch, CURLINFO_HTTP_CODE), " ", $response;`;
    default: return '';
  }
}

function tokenize(s: string): string[] {
  const out: string[] = [];
  let buf = '', quote: string | null = null, hasQuote = false;
  const src = s.replace(/\\\r?\n/g, ' ');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && i + 1 < src.length) buf += src[++i];
      else buf += ch;
    } else if (ch === "'" || ch === '"') { quote = ch; hasQuote = true; }
    else if (ch === '\\' && i + 1 < src.length) buf += src[++i];
    else if (/\s/.test(ch)) { if (buf || hasQuote) out.push(buf); buf = ''; hasQuote = false; }
    else buf += ch;
  }
  if (quote) throw Error('Unclosed quote in the command.');
  if (buf || hasQuote) out.push(buf);
  return out;
}

function parseCurl(cmd: string): RequestState {
  const t = tokenize(cmd.trim());
  if (t[0] !== 'curl') throw Error('The command must start with curl.');
  const out: RequestState = { method: 'GET', url: '', headers: [], body: '', bodyType: 'none' };
  const next = (i: number, flag: string) => {
    if (i + 1 >= t.length) throw Error(`${flag} needs a value.`);
    return t[++i];
  };
  for (let i = 1; i < t.length; i++) {
    const a = t[i];
    if (a === '-X' || a === '--request') out.method = next(i, a).toUpperCase();
    else if (a === '-H' || a === '--header') {
      const h = next(i, a), idx = h.indexOf(':');
      if (idx > 0) out.headers.push({ key: h.slice(0, idx).trim(), value: h.slice(idx + 1).trim(), on: true });
    } else if (['-d', '--data', '--data-raw', '--data-binary', '--data-ascii', '--data-urlencode'].includes(a)) {
      out.body = out.body ? `${out.body}&${next(i, a)}` : next(i, a);
    } else if (a === '--json') { out.body = next(i, a); out.bodyType = 'json'; }
    else if (a === '-u' || a === '--user') out.headers.push({ key: 'Authorization', value: `Basic ${btoa(next(i, a))}`, on: true });
    else if (a === '-A' || a === '--user-agent') out.headers.push({ key: 'User-Agent', value: next(i, a), on: true });
    else if (a === '-b' || a === '--cookie') out.headers.push({ key: 'Cookie', value: next(i, a), on: true });
    else if (a === '-e' || a === '--referer') out.headers.push({ key: 'Referer', value: next(i, a), on: true });
    else if (a === '-I' || a === '--head') out.method = 'HEAD';
    else if (a === '-L' || a === '--location' || a === '-k' || a === '--insecure' || a === '-s' || a === '--silent' || a === '-i' || a === '--include') continue;
    else if (a.startsWith('-')) continue;
    else if (!out.url) out.url = a;
  }
  if (out.body && out.bodyType === 'none') out.bodyType = 'text';
  return out;
}

function HttpStudio({ preset }: { preset: { tab?: string; target?: string; mode?: string } }) {
  const codeDefault = preset.tab === 'code';
  const [req, setReq] = useState<RequestState>({
    method: 'GET',
    url: 'https://httpbin.org/get?hello=world',
    headers: [{ key: 'Accept', value: 'application/json', on: true }],
    body: '',
    bodyType: 'none',
  });
  const [section, setSection] = useState(codeDefault ? 'code' : 'request');
  const [target, setTarget] = useState(preset.target && TARGETS.some((t) => t.value === preset.target) ? preset.target : 'curl');
  const [response, setResponse] = useState<ResponseState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [importOpen, setImportOpen] = useState(preset.mode === 'import');
  const [curlText, setCurlText] = useState('');
  const [importErr, setImportErr] = useState<string | null>(null);
  const [respTab, setRespTab] = useState('body');
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('jk-draft:http-client');
      if (saved) setReq(JSON.parse(saved));
    } catch {}
  }, []);
  useEffect(() => {
    try { localStorage.setItem('jk-draft:http-client', JSON.stringify(req)); } catch {}
  }, [req]);

  const generated = useMemo(() => generateCode(req, target), [req, target]);
  const host = (() => { try { return new URL(req.url).host; } catch { return null; } })();

  const send = async () => {
    if (!host) { setError('Enter a full URL starting with http:// or https://'); return; }
    setSending(true); setError(null); setResponse(null);
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 30000);
    const t0 = performance.now();
    try {
      const headers = new Headers();
      for (const h of req.headers) if (h.key && h.on !== false) headers.set(h.key, h.value);
      const hasBody = req.bodyType !== 'none' && req.body && !['GET', 'HEAD'].includes(req.method);
      if (hasBody && !headers.has('Content-Type')) {
        headers.set('Content-Type', req.bodyType === 'json' ? 'application/json' : req.bodyType === 'form' ? 'application/x-www-form-urlencoded' : 'text/plain');
      }
      const res = await fetch(req.url, {
        method: req.method, headers, body: hasBody ? req.body : undefined,
        signal: controller.signal, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store',
      });
      const buf = await res.arrayBuffer();
      const type = res.headers.get('content-type') ?? '';
      let body = new TextDecoder().decode(buf.slice(0, 2000000));
      let json = false;
      if (/json/i.test(type) || /^\s*[{[]/.test(body)) {
        try { body = JSON.stringify(JSON.parse(body), null, 2); json = true; } catch {}
      }
      setResponse({ status: res.status, statusText: res.statusText, ms: Math.round(performance.now() - t0), size: buf.byteLength, headers: [...res.headers], body, json, type });
    } catch (e) {
      setError((e as Error).name === 'AbortError'
        ? 'The request was cancelled or took longer than 30 seconds.'
        : 'The browser blocked or couldn’t complete this request. Most often this is CORS: the server doesn’t allow requests from other websites. It can also be a network error, a mixed-content block (http from https), or an invalid certificate. Use “Code” to run the same request from a terminal.');
    } finally {
      clearTimeout(timer); setSending(false);
    }
  };

  useToolStatus(
    error ? { text: 'Request failed', tone: 'error' }
      : response ? `${response.status} ${response.statusText} · ${response.ms} ms · ${formatBytes(response.size)}`
        : host ? `Will send directly from your browser to ${host}` : '',
  );

  const updateHeader = (idx: number, patch: Partial<{ key: string; value: string; on: boolean }>) =>
    setReq((prev) => ({ ...prev, headers: prev.headers.map((h, i) => (i === idx ? { ...h, ...patch } : h)) }));

  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialogRef.current;
    if (!d) return;
    if (importOpen && !d.open) d.showModal();
    else if (!importOpen && d.open) d.close();
  }, [importOpen]);
  const dialog: ReactNode = importOpen && (
    <dialog ref={dialogRef} aria-label="Import a cURL command" className="glass-floating anim-pop m-auto max-h-[85vh] w-[min(92vw,520px)] overflow-hidden rounded-xl p-0 text-primary open:flex open:flex-col">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--edge)] pe-2.5 ps-5">
        <h2 className="text-[17px] font-black tracking-tight uppercase">Import a cURL command</h2>
        <button type="button" aria-label="Close" onClick={() => setImportOpen(false)} className="rounded-md p-1.5 text-primary hover:bg-hover"><X className="size-5" strokeWidth={2.5} /></button>
      </header>
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="flex flex-col gap-2 p-4">
          <Field label="cURL" hint="In browser dev tools: Network → right-click a request → Copy as cURL">
            {(id) => <Textarea id={id} rows={8} mono value={curlText} onChange={(e) => setCurlText(e.target.value)} placeholder="curl 'https://api.example.com' -H 'Authorization: Bearer …'" />}
          </Field>
          {importErr && <p className="text-sm font-bold text-danger">{importErr}</p>}
        </div>
      </div>
      <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--edge)] bg-[var(--surface-2)] px-5 py-3">
        <Button variant="ghost" onClick={() => setImportOpen(false)}>Cancel</Button>
        <Button variant="primary" onClick={() => { try { setReq(parseCurl(curlText)); setImportErr(null); setImportOpen(false); } catch (e) { setImportErr((e as Error).message); } }}>Import</Button>
      </footer>
    </dialog>
  );

  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="ghost" icon={Import} onClick={() => setImportOpen(true)}>Import cURL</Button>
      </ToolActions>
      <section className="card flex flex-col gap-3 p-4">
        <div className="flex flex-wrap gap-2">
          <Select aria-label="Method" value={req.method} onChange={(e) => setReq({ ...req, method: e.target.value })} className="w-28 font-mono font-black">
            {METHODS.map((m) => <option key={m}>{m}</option>)}
          </Select>
          <Input aria-label="URL" value={req.url} onChange={(e) => setReq({ ...req, url: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} className="h-9 min-w-[240px] flex-1 font-mono" spellCheck={false} />
          {sending
            ? <Button icon={Square} onClick={() => abortRef.current?.abort()}>Cancel</Button>
            : <Button variant="primary" icon={Send} onClick={() => void send()} disabled={(!codeDefault || section !== 'code') && !host}>Send</Button>}
        </div>
        <p className="text-xs">
          <b>Sent directly by your browser</b>, no proxy, no server of ours. Cookies aren’t included. Servers must allow cross-origin requests (CORS) for the browser to show the response.
        </p>
        <Tabs label="Request sections" value={section} onChange={setSection} items={[{ value: 'request', label: 'Headers & body' }, { value: 'code', label: 'Code' }]} />
        {section === 'request' ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              <span className="label">Headers</span>
              {req.headers.map((h, i) => (
                <div key={i} className="grid grid-cols-[auto_minmax(0,1fr)_minmax(0,1.4fr)_auto] items-center gap-2">
                  <Checkbox label="" checked={h.on !== false} onChange={(on) => updateHeader(i, { on })} />
                  <Input aria-label={`Header ${i + 1} name`} value={h.key} onChange={(e) => updateHeader(i, { key: e.target.value })} placeholder="Header" className="font-mono" />
                  <Input aria-label={`Header ${i + 1} value`} value={h.value} onChange={(e) => updateHeader(i, { value: e.target.value })} placeholder="Value" className="font-mono" />
                  <IconButton icon={Trash2} size="sm" label={`Remove header ${i + 1}`} onClick={() => setReq({ ...req, headers: req.headers.filter((_, j) => j !== i) })} />
                </div>
              ))}
              <Button variant="ghost" icon={Plus} className="self-start" onClick={() => setReq({ ...req, headers: [...req.headers, { key: '', value: '', on: true }] })}>Add header</Button>
            </div>
            <div className="flex flex-col gap-2">
              <SegmentedControl label="Body" size="xs" value={req.bodyType} onChange={(v) => setReq({ ...req, bodyType: v })} options={[{ value: 'none', label: 'No body' }, { value: 'json', label: 'JSON' }, { value: 'text', label: 'Text' }, { value: 'form', label: 'Form' }]} />
              {req.bodyType !== 'none' && (
                <Textarea
                  aria-label="Request body"
                  rows={7}
                  mono
                  value={req.body}
                  onChange={(e) => setReq({ ...req, body: e.target.value })}
                  placeholder={req.bodyType === 'json' ? '{ "name": "Ada" }' : req.bodyType === 'form' ? 'name=Ada&role=admin' : ''}
                />
              )}
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl label="Language" size="xs" value={target} onChange={setTarget} options={TARGETS} />
              <span className="ml-auto"><CopyButton text={generated} /></span>
            </div>
            <pre aria-label="Generated code" className="card-flat max-h-[420px] overflow-auto p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre">{generated}</pre>
          </div>
        )}
      </section>
      {error && (
        <div className="card border-[var(--danger)] p-4 text-sm" role="alert">
          <p className="font-black uppercase">Couldn’t get a response</p>
          <p className="mt-1">{error}</p>
        </div>
      )}
      {response && (
        <section className="card flex min-w-0 flex-col gap-3 p-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className={`rounded-md border border-[var(--edge)] px-2 py-0.5 font-mono text-[15px] font-black text-[#111] ${response.status < 300 ? 'bg-[var(--mint)]' : response.status < 400 ? 'bg-[var(--yellow)]' : 'bg-[var(--coral)]'}`}>
              {response.status} {response.statusText}
            </span>
            <span className="font-mono text-xs">{response.ms} ms · {formatBytes(response.size)} · {response.type || 'unknown type'}</span>
            <span className="ml-auto"><CopyButton text={response.body} label="Copy body" /></span>
          </div>
          <Tabs label="Response" value={respTab} onChange={setRespTab} items={[{ value: 'body', label: 'Body' }, { value: 'headers', label: `Headers (${response.headers.length})` }]} />
          {respTab === 'body'
            ? <pre className="max-h-[520px] overflow-auto rounded-md border border-[var(--edge)] bg-[var(--field)] p-3 font-mono text-[12.5px] leading-relaxed whitespace-pre-wrap break-all">{response.body || '(empty body)'}</pre>
            : (
              <div className="rounded-md border border-[var(--edge)] p-2">
                {response.headers.map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[200px_minmax(0,1fr)] gap-3 border-b border-[var(--line-soft)] py-1 font-mono text-xs last:border-0"><b>{k}</b><span className="break-all">{v}</span></div>
                ))}
                <p className="mt-2 text-2xs text-secondary">Browsers only expose headers the server lists in Access-Control-Expose-Headers.</p>
              </div>
            )}
        </section>
      )}
      {dialog}
    </ToolPage>
  );
}

export const httpClientExactTools: Record<string, ComponentType> = {
  'http-client': () => <HttpStudio preset={{ tab: 'request', target: 'curl' }} />,
  'curl-converter': () => <HttpStudio preset={{ tab: 'code', mode: 'import', target: 'curl' }} />,
  'curl-generator': () => <HttpStudio preset={{ tab: 'code', target: 'curl' }} />,
  'fetch-generator': () => <HttpStudio preset={{ tab: 'code', target: 'fetch' }} />,
  'axios-generator': () => <HttpStudio preset={{ tab: 'code', target: 'axios' }} />,
  'httpie-generator': () => <HttpStudio preset={{ tab: 'code', target: 'httpie' }} />,
};
