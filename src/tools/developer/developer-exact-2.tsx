import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Check, Copy, Download, Plus, Trash2, X } from 'lucide-react';
import {
  Button, Checkbox, cn, copyImageBlob, CopyButton, downloadBlob, Field, formatBytes, IconButton,
  Input, PanelSection, Select, Slider, Textarea, toast, ToolActions, ToolLayout, ToolPage,
  useTextHandoff, useToolStatus,
} from '../shared/kit';


const cap = (s: string, re: RegExp) => s.match(re)?.[1] ?? '';

export function parseUserAgent(ua: string) {
  const bot = /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|headless/i.test(ua);
  let browser = { name: 'Unknown', version: '' };
  for (const [name, re] of [
    ['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ['Opera', /(?:OPR|Opera)\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Vivaldi', /Vivaldi\/([\d.]+)/],
    ['Brave', /Brave\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/],
    ['Internet Explorer', /(?:MSIE |rv:)([\d.]+)\) like Gecko|MSIE ([\d.]+)/],
  ] as const) {
    const m = ua.match(re);
    if (m) { browser = { name, version: m[1] ?? m[2] ?? '' }; break; }
  }
  if (/HeadlessChrome\/([\d.]+)/.test(ua)) browser = { name: 'Headless Chrome', version: cap(ua, /HeadlessChrome\/([\d.]+)/) };
  let engine = { name: 'Unknown', version: '' };
  if (/Gecko\/\d/.test(ua) && /Firefox/.test(ua)) engine = { name: 'Gecko', version: cap(ua, /rv:([\d.]+)/) };
  else if (/AppleWebKit/.test(ua) && /(Chrome|CriOS|Edg|OPR)/.test(ua) && !/iPhone|iPad|iPod/.test(ua)) engine = { name: 'Blink', version: cap(ua, /(?:Chrome|CriOS)\/([\d.]+)/) };
  else if (/AppleWebKit/.test(ua)) engine = { name: 'WebKit', version: cap(ua, /AppleWebKit\/([\d.]+)/) };
  else if (/Trident/.test(ua)) engine = { name: 'Trident', version: cap(ua, /Trident\/([\d.]+)/) };
  let os = { name: 'Unknown', version: '' };
  if (/Windows NT/.test(ua)) {
    const v = cap(ua, /Windows NT ([\d.]+)/);
    os = { name: 'Windows', version: ({ '10.0': '10 / 11', '6.3': '8.1', '6.2': '8', '6.1': '7', '6.0': 'Vista', '5.1': 'XP' } as Record<string, string>)[v] ?? v };
  } else if (/iPhone|iPad|iPod/.test(ua)) os = { name: /iPad/.test(ua) ? 'iPadOS' : 'iOS', version: cap(ua, /OS ([\d_]+)/).replace(/_/g, '.') };
  else if (/Android/.test(ua)) os = { name: 'Android', version: cap(ua, /Android ([\d.]+)/) };
  else if (/CrOS/.test(ua)) os = { name: 'ChromeOS', version: cap(ua, /CrOS \S+ ([\d.]+)/) };
  else if (/Mac OS X/.test(ua)) os = { name: 'macOS', version: cap(ua, /Mac OS X ([\d_.]+)/).replace(/_/g, '.') };
  else if (/Linux/.test(ua)) os = { name: 'Linux', version: '' };
  let device = 'Desktop';
  if (bot) device = 'Bot';
  else if (/SmartTV|SMART-TV|AppleTV|GoogleTV|HbbTV|Tizen.+TV|webOS.+TV/i.test(ua)) device = 'TV';
  else if (/iPad|Tablet|PlayBook|Silk/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = 'Tablet';
  else if (/Mobi|iPhone|iPod|Android.+Mobile|Windows Phone/i.test(ua)) device = 'Mobile';
  else if (!ua.trim()) device = 'Unknown';
  return { browser, engine, os, device, bot };
}

function UserAgentTool({ initial }: { initial?: { text?: string } }) {
  const [ua, setUa] = useState('');
  const [hints, setHints] = useState<Record<string, string> | null>(null);
  useEffect(() => { setUa((v) => v || navigator.userAgent); }, []);
  useTextHandoff(initial, (text) => setUa(text.trim()));
  useEffect(() => {
    const data = (navigator as Navigator & { userAgentData?: { getHighEntropyValues(keys: string[]): Promise<Record<string, unknown>> } }).userAgentData;
    data?.getHighEntropyValues(['platform', 'platformVersion', 'architecture', 'model', 'fullVersionList'])
      .then((v) => setHints({
        Platform: String(v.platform ?? ''), 'Platform version': String(v.platformVersion ?? ''),
        Architecture: String(v.architecture ?? ''), Model: String(v.model || '-'),
        Brands: Array.isArray(v.fullVersionList)
          ? (v.fullVersionList as Array<{ brand: string; version: string }>).filter((b) => !/Not.?A.?Brand/i.test(b.brand)).map((b) => `${b.brand} ${b.version}`).join(', ')
          : '',
      })).catch(() => {});
  }, []);
  const p = useMemo(() => parseUserAgent(ua), [ua]);
  useToolStatus(`${p.browser.name} on ${p.os.name}`);
  const rows = [
    ['Browser', `${p.browser.name} ${p.browser.version}`],
    ['Engine', `${p.engine.name} ${p.engine.version}`],
    ['Operating system', `${p.os.name} ${p.os.version}`],
    ['Device type', p.device],
  ];
  return (
    <ToolPage>
      <section className="card flex flex-col gap-2 p-4">
        <label htmlFor="ua" className="label">User-Agent string</label>
        <Textarea id="ua" value={ua} onChange={(e) => setUa(e.target.value)} rows={3} mono />
        <Button size="sm" variant="ghost" className="self-start" onClick={() => setUa(navigator.userAgent)}>Use this browser’s User-Agent</Button>
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        {rows.map(([k, v]) => (
          <div key={k} className="card p-4">
            <span className="label">{k}</span>
            <p className="mt-1 text-[20px] font-bold">{v.trim() || 'Unknown'}</p>
          </div>
        ))}
      </div>
      {p.bot && <p className="card card-accent p-3 text-sm font-semibold">This looks like a bot or crawler.</p>}
      {hints && ua === navigator.userAgent && (
        <section className="card p-4">
          <h2 className="label mb-2">Client hints from this browser</h2>
          <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-[auto_1fr]">
            {Object.entries(hints).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-secondary">{k}</dt>
                <dd className="font-mono">{v || '-'}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      <p className="text-xs text-secondary">User-Agent strings are easy to fake and often frozen by browsers, so treat results as hints.</p>
    </ToolPage>
  );
}

async function readBrowserInfo() {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; saveData?: boolean };
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
  };
  let gpu = 'Unavailable';
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    }
  } catch {}
  const storage = await nav.storage?.estimate?.().catch(() => undefined);
  const canEncode = async (type: string) => {
    const c = document.createElement('canvas');
    c.width = c.height = 2;
    return new Promise<boolean>((res) => c.toBlob((b) => res(!!b && b.type === type), type));
  };
  const [webp, avif] = await Promise.all([canEncode('image/webp'), canEncode('image/avif')]);
  const ua = parseUserAgent(navigator.userAgent);
  const battery = await nav.getBattery?.().catch(() => undefined);
  return {
    groups: [
      { title: 'Browser', items: [
        ['Browser', `${ua.browser.name}${ua.browser.version ? ` ${ua.browser.version}` : ''}`],
        ['Engine', ua.engine.name || 'Unknown'],
        ['Operating system', `${ua.os.name}${ua.os.version ? ` ${ua.os.version}` : ''}`],
        ['Device', ua.device],
        ['Platform', (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform || navigator.platform || 'Unknown'],
        ['Battery', battery ? `${Math.round(100 * battery.level)}%${battery.charging ? ', charging' : ''}` : 'Not available in this browser'],
      ] },
      { title: 'Screen', items: [
        ['Screen', `${screen.width} × ${screen.height}`],
        ['Window', `${innerWidth} × ${innerHeight}`],
        ['Device pixel ratio', String(devicePixelRatio)],
        ['Color depth', `${screen.colorDepth}-bit`],
        ['Color scheme', matchMedia('(prefers-color-scheme: dark)').matches ? 'Dark' : 'Light'],
        ['Reduced motion', matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Yes' : 'No'],
        ['Pointer', matchMedia('(pointer: coarse)').matches ? 'Touch (coarse)' : 'Mouse / trackpad (fine)'],
        ['HDR display', matchMedia('(dynamic-range: high)').matches ? 'Yes' : 'No'],
      ] },
      { title: 'System', items: [
        ['Language', navigator.languages?.join(', ') || navigator.language],
        ['Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone],
        ['CPU threads', String(navigator.hardwareConcurrency ?? 'Unknown')],
        ['Memory (approx.)', nav.deviceMemory ? `${nav.deviceMemory} GB or more` : 'Not reported'],
        ['GPU', gpu],
        ['Storage quota', storage?.quota ? `${formatBytes(storage.usage ?? 0)} used of ${formatBytes(storage.quota)}` : 'Unknown'],
        ['Connection', nav.connection?.effectiveType ? `${nav.connection.effectiveType}${nav.connection.saveData ? ', data saver' : ''}` : 'Not reported'],
        ['Online', navigator.onLine ? 'Yes' : 'No'],
        ['Cookies enabled', navigator.cookieEnabled ? 'Yes' : 'No'],
      ] },
    ],
    features: [
      ['Web Workers', typeof Worker !== 'undefined'],
      ['OffscreenCanvas', typeof OffscreenCanvas !== 'undefined'],
      ['WebAssembly', typeof WebAssembly !== 'undefined'],
      ['WebGL 2', !!document.createElement('canvas').getContext('webgl2')],
      ['WebGPU', 'gpu' in navigator],
      ['Web Crypto', !!globalThis.crypto?.subtle],
      ['IndexedDB', typeof indexedDB !== 'undefined'],
      ['Service Worker', 'serviceWorker' in navigator],
      ['File System Access', 'showOpenFilePicker' in window],
      ['Clipboard (async)', !!navigator.clipboard?.write],
      ['Web Share', 'share' in navigator],
      ['WebCodecs', typeof (window as unknown as { VideoEncoder?: unknown }).VideoEncoder !== 'undefined'],
      ['Compression Streams', typeof CompressionStream !== 'undefined'],
      ['View Transitions', 'startViewTransition' in document],
      ['WebP encoding', webp],
      ['AVIF encoding', avif],
    ] as Array<[string, boolean]>,
  };
}

function BrowserInfoTool() {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof readBrowserInfo>> | null>(null);
  useEffect(() => { void readBrowserInfo().then(setInfo); }, []);
  useToolStatus(info ? `${info.features.filter((f) => f[1]).length}/${info.features.length} features supported` : 'Reading browser capabilities…');
  const text = info ? [...info.groups.flatMap((g) => g.items.map(([k, v]) => `${k}: ${v}`)), ...info.features.map(([k, v]) => `${k}: ${v ? 'yes' : 'no'}`)].join('\n') : '';
  return (
    <ToolPage wide>
      <div className="flex items-center">
        <p className="text-sm text-secondary">Read directly from this browser. Nothing is sent anywhere.</p>
        <span className="ml-auto">{info && <CopyButton text={text} label="Copy report" />}</span>
      </div>
      {info && (
        <div className="grid gap-4 lg:grid-cols-3">
          {info.groups.map((g) => (
            <section key={g.title} className="card p-5">
              <h2 className="label mb-3">{g.title}</h2>
              <dl className="flex flex-col gap-2 text-sm">
                {g.items.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="text-secondary">{k}</dt>
                    <dd className="text-right font-mono break-all">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <section className="card p-5">
            <h2 className="label mb-3">Features</h2>
            <ul className="grid grid-cols-1 gap-1.5 text-sm">
              {info.features.map(([k, v]) => (
                <li key={k} className="flex items-center gap-2">
                  {v ? <Check className="size-4 text-success" aria-label="Supported" /> : <X className="size-4 text-danger" aria-label="Not supported" />}
                  {k}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </ToolPage>
  );
}

const MONTHS3 = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS3 = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *',
};
class CronError extends Error {}
interface FieldSpec { name: string; min: number; max: number; values: Set<number>; any: boolean }

function parseField(raw: string, name: string, min: number, max: number, names?: string[]): FieldSpec {
  const values = new Set<number>();
  const val = (s: string) => {
    const up = s.toUpperCase();
    if (names) {
      const idx = names.indexOf(up);
      if (idx >= 0) return idx + min;
    }
    if (!/^\d+$/.test(up)) throw new CronError(`“${s}” isn’t valid in the ${name} field`);
    const n = Number(up);
    if (name === 'day of week' && n === 7) return 0;
    if (n < min || n > max) throw new CronError(`${name} must be between ${min} and ${max} (got ${s})`);
    return n;
  };
  for (const part of raw.split(',')) {
    if (!part) throw new CronError(`Empty value in the ${name} field`);
    const [base, stepStr] = part.split('/');
    const step = stepStr === undefined ? 1 : Number(stepStr);
    if (!Number.isInteger(step) || step < 1) throw new CronError(`Invalid step “/${stepStr}” in the ${name} field`);
    let lo: number, hi: number;
    if (base === '*' || base === '?') [lo, hi] = [min, max];
    else if (base.includes('-')) {
      const [a, b] = base.split('-');
      if ((lo = val(a)) > (hi = val(b))) throw new CronError(`Range ${base} goes backwards in the ${name} field`);
    } else {
      lo = val(base);
      hi = stepStr !== undefined ? max : lo;
    }
    for (let n = lo; n <= hi; n += step) values.add(name === 'day of week' && n === 7 ? 0 : n);
  }
  return { name, min, max, values, any: raw === '*' || raw === '?' };
}

function parseCron(expr: string) {
  let s = expr.trim().replace(/\s+/g, ' ');
  if (!s) throw new CronError('Enter a cron expression, e.g. */15 * * * *');
  if (s.startsWith('@')) {
    const m = MACROS[s.toLowerCase()];
    if (!m) throw new CronError(`Unknown macro ${s}`);
    s = m;
  }
  const f = s.split(' ');
  if (f.length !== 5 && f.length !== 6) throw new CronError(`Expected 5 fields (minute hour day month weekday), got ${f.length}`);
  const seconds = f.length === 6 ? f.shift()! : null;
  const [min, hour, dom, month, dow] = f;
  return {
    seconds: seconds ? parseField(seconds, 'second', 0, 59) : null,
    minute: parseField(min, 'minute', 0, 59),
    hour: parseField(hour, 'hour', 0, 23),
    dom: parseField(dom, 'day of month', 1, 31),
    month: parseField(month, 'month', 1, 12, MONTHS3),
    dow: parseField(dow, 'day of week', 0, 7, DAYS3),
  };
}
const pad2 = (n: number) => String(n).padStart(2, '0');
const joinList = <T,>(v: T[], fn: (x: T) => string) => v.length <= 1 ? v.map(fn).join('') : `${v.slice(0, -1).map(fn).join(', ')} and ${fn(v[v.length - 1])}`;
function stepOf(f: FieldSpec) {
  const v = [...f.values].sort((a, b) => a - b);
  if (v.length < 2 || v[0] !== f.min) return null;
  const step = v[1] - v[0];
  for (let i = 1; i < v.length; i++) if (v[i] - v[i - 1] !== step) return null;
  return v[v.length - 1] + step > f.max ? step : null;
}
function describeCron(e: ReturnType<typeof parseCron>) {
  const mins = [...e.minute.values].sort((a, b) => a - b);
  const hours = [...e.hour.values].sort((a, b) => a - b);
  const mStep = stepOf(e.minute), hStep = stepOf(e.hour);
  let t = e.minute.any && e.hour.any ? 'Every minute'
    : mStep && e.hour.any ? `Every ${mStep} minutes`
      : mStep ? `Every ${mStep} minutes during hour${hours.length > 1 ? 's' : ''} ${joinList(hours, pad2)}`
        : e.hour.any ? mins.length === 1 ? `At minute ${mins[0]} of every hour` : `At minutes ${joinList(mins, String)} of every hour`
          : hStep && mins.length === 1 ? `At minute ${mins[0]}, every ${hStep} hours`
            : hours.length * mins.length <= 6 ? `At ${joinList(hours.flatMap((h) => mins.map((m) => 60 * h + m)), (n) => `${pad2(Math.floor(n / 60))}:${pad2(n % 60)}`)}`
              : `At minute${mins.length > 1 ? 's' : ''} ${joinList(mins, String)} past hour${hours.length > 1 ? 's' : ''} ${joinList(hours, String)}`;
  if (e.seconds && !e.seconds.any) {
    const sv = [...e.seconds.values].sort((a, b) => a - b);
    t = `At second ${joinList(sv, String)}, ${t[0].toLowerCase()}${t.slice(1)}`;
  }
  const parts = [t];
  if (!e.dom.any) parts.push(`on day ${joinList([...e.dom.values].sort((a, b) => a - b), String)} of the month`);
  if (!e.dow.any) {
    const dv = [...e.dow.values].sort((a, b) => a - b);
    const weekdays = dv.length === 5 && [1, 2, 3, 4, 5].every((x) => dv.includes(x));
    const contiguous = dv.length > 2 && dv.every((x, i) => i === 0 || x === dv[i - 1] + 1);
    const label = weekdays ? 'Monday through Friday' : contiguous ? `${DAYS[dv[0]]} through ${DAYS[dv[dv.length - 1]]}` : joinList(dv, (d) => DAYS[d]);
    parts.push(`${e.dom.any ? '' : 'or '}${weekdays || contiguous ? '' : 'on '}${label}`.trim());
  }
  if (!e.month.any) parts.push(`in ${joinList([...e.month.values].sort((a, b) => a - b), (m) => MONTHS[m - 1])}`);
  return parts.join(', ');
}
function nextRuns(e: ReturnType<typeof parseCron>, from: Date) {
  const out: Date[] = [];
  const d = new Date(from);
  d.setMilliseconds(0);
  if (e.seconds) d.setSeconds(d.getSeconds() + 1);
  else { d.setSeconds(0); d.setMinutes(d.getMinutes() + 1); }
  const limit = new Date(from.getTime() + 158112e6);
  while (out.length < 8 && d < limit) {
    if (!e.month.values.has(d.getMonth() + 1)) { d.setMonth(d.getMonth() + 1, 1); d.setHours(0, 0, 0); continue; }
    const domOk = e.dom.values.has(d.getDate()), dowOk = e.dow.values.has(d.getDay());
    const dayOk = (e.dom.any || e.dow.any) ? domOk && dowOk : domOk || dowOk;
    if (!dayOk) { d.setDate(d.getDate() + 1); d.setHours(0, 0, 0); continue; }
    if (!e.hour.values.has(d.getHours())) { d.setHours(d.getHours() + 1, 0, 0); continue; }
    if (!e.minute.values.has(d.getMinutes())) { d.setMinutes(d.getMinutes() + 1, 0); continue; }
    if (e.seconds && !e.seconds.values.has(d.getSeconds())) { d.setSeconds(d.getSeconds() + 1); continue; }
    out.push(new Date(d));
    if (e.seconds) d.setSeconds(d.getSeconds() + 1);
    else d.setMinutes(d.getMinutes() + 1, 0);
  }
  return out;
}
const CRON_EXAMPLES = [
  { expr: '*/5 * * * *', label: 'Every 5 minutes' },
  { expr: '0 * * * *', label: 'Every hour' },
  { expr: '0 9 * * 1-5', label: 'Weekdays at 9:00' },
  { expr: '30 2 * * 0', label: 'Sundays at 2:30' },
  { expr: '0 0 1 * *', label: 'First of every month' },
  { expr: '0 */6 * * *', label: 'Every 6 hours' },
  { expr: '15 14 1,15 * *', label: '1st & 15th at 14:15' },
  { expr: '@daily', label: 'Daily at midnight' },
];
const CRON_FIELD_NAMES = ['minute', 'hour', 'day (month)', 'month', 'day (week)'];

function CronHelperTool() {
  const [expr, setExpr] = useState('0 9 * * 1-5');
  const res = useMemo(() => {
    try {
      const parsed = parseCron(expr);
      return { desc: describeCron(parsed), runs: nextRuns(parsed, new Date()), error: null as string | null };
    } catch (e) { return { desc: '', runs: [] as Date[], error: (e as Error).message }; }
  }, [expr]);
  useToolStatus(res.error ? { text: res.error, tone: 'error' } : res.desc);
  const parts = expr.trim().split(/\s+/);
  return (
    <ToolPage>
      <section className="card flex flex-col gap-4 p-5">
        <label htmlFor="cron" className="label">Cron expression</label>
        <div className="flex gap-2">
          <Input id="cron" value={expr} onChange={(e) => setExpr(e.target.value)} className="h-14 flex-1 font-mono text-[22px] font-bold tracking-wide" aria-invalid={!!res.error} spellCheck={false} />
          <CopyButton text={expr} iconOnly />
        </div>
        {parts.length === 5 && !expr.startsWith('@') && (
          <div className="grid grid-cols-5 gap-2 text-center" aria-hidden="true">
            {parts.map((p, i) => (
              <div key={i} className="border-t border-[var(--edge)] pt-1.5">
                <div className="font-mono text-sm font-bold">{p}</div>
                <div className="text-2xs text-secondary uppercase">{CRON_FIELD_NAMES[i]}</div>
              </div>
            ))}
          </div>
        )}
        <p className={cn('text-[19px] leading-snug font-semibold', res.error && 'text-danger')} aria-live="polite">
          {res.error ?? `“${res.desc}”`}
        </p>
      </section>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-5">
          <h2 className="label mb-3">Next runs (your time zone)</h2>
          {res.runs.length ? (
            <ol className="flex flex-col gap-1.5 font-mono text-sm">
              {res.runs.map((d, i) => (
                <li key={i} className="flex justify-between gap-3">
                  <span>{d.toLocaleString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: parts.length === 6 ? '2-digit' : undefined })}</span>
                </li>
              ))}
            </ol>
          ) : <p className="text-sm text-secondary">{res.error ? 'Fix the expression to see upcoming runs.' : 'No runs in the next 5 years.'}</p>}
        </section>
        <section className="card p-5">
          <h2 className="label mb-3">Examples</h2>
          <ul className="flex flex-col gap-1">
            {CRON_EXAMPLES.map((ex) => (
              <li key={ex.expr}>
                <button type="button" onClick={() => setExpr(ex.expr)} className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-1.5 text-left hover:bg-[var(--hover)]">
                  <span className="font-mono text-sm font-semibold">{ex.expr}</span>
                  <span className="text-xs text-secondary">{ex.label}</span>
                </button>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-2xs text-secondary">Syntax: * any · , list · - range · / step · names like MON or JAN. A 6th leading field is read as seconds.</p>
        </section>
      </div>
    </ToolPage>
  );
}

interface ChmodMode { bits: boolean[][]; setuid: boolean; setgid: boolean; sticky: boolean }
function parseOctalMode(raw: string): ChmodMode {
  const s = raw.trim().replace(/^0o?/i, (m) => raw.trim().length > 3 ? '' : m);
  if (!/^[0-7]{1,4}$/.test(s)) throw Error('Use 3 or 4 octal digits, e.g. 755 or 4755.');
  const v = parseInt(s, 8);
  return { bits: [6, 3, 0].map((sh) => [(v >> (sh + 2)) & 1, (v >> (sh + 1)) & 1, (v >> sh) & 1].map(Boolean)), setuid: !!(2048 & v), setgid: !!(1024 & v), sticky: !!(512 & v) };
}
function octalOf(m: ChmodMode) {
  const t = m.bits.map(([r, w, x]) => 4 * +r + 2 * +w + +x).join('');
  const sp = 4 * +m.setuid + 2 * +m.setgid + +m.sticky;
  return sp ? `${sp}${t}` : t;
}
function symbolicOf(m: ChmodMode) {
  return m.bits.map(([r, w, x], i) => {
    const sp = i === 0 ? m.setuid : i === 1 ? m.setgid : m.sticky;
    return `${r ? 'r' : '-'}${w ? 'w' : '-'}${sp ? (i === 2 ? (x ? 't' : 'T') : (x ? 's' : 'S')) : (x ? 'x' : '-')}`;
  }).join('');
}
function parseSymbolic(raw: string): ChmodMode {
  const t = raw.trim().replace(/^[-dlcbps](?=[-r][-w])/, '');
  if (!/^([-r][-w][-xsS]){2}[-r][-w][-xtT]$/.test(t)) throw Error('Use 9 characters like rwxr-xr-x (s/S/t/T allowed).');
  const m: ChmodMode = { bits: [[false, false, false], [false, false, false], [false, false, false]], setuid: false, setgid: false, sticky: false };
  for (let i = 0; i < 3; i++) {
    const [r, w, x] = t.slice(3 * i, 3 * i + 3);
    m.bits[i] = [r === 'r', w === 'w', /[xst]/.test(x)];
    if (/[sS]/.test(x)) { if (i === 0) m.setuid = true; else m.setgid = true; }
    if (/[tT]/.test(x)) m.sticky = true;
  }
  return m;
}
function applyChmod(m: ChmodMode, expr: string, isDir = false): ChmodMode {
  const a: ChmodMode = { ...m, bits: m.bits.map((b) => [...b]) };
  for (const chunk of expr.split(',').map((s) => s.trim()).filter(Boolean)) {
    const match = chunk.match(/^([ugoa]*)([-+=])([rwxXst]*)$/);
    if (!match) throw Error(`“${chunk}” isn’t a chmod expression (e.g. u+x, go-w, a=r).`);
    const who = (match[1] || 'a').replace('a', 'ugo');
    const hasX = a.bits.some((b) => b[2]);
    for (const whoChar of new Set(who)) {
      const idx = 'ugo'.indexOf(whoChar);
      const perms = [match[3].includes('r'), match[3].includes('w'), match[3].includes('x') || (match[3].includes('X') && (isDir || hasX))];
      if (match[2] === '=') a.bits[idx] = perms;
      else perms.forEach((on, j) => { if (on) a.bits[idx][j] = match[2] === '+'; });
      const on = match[2] !== '-';
      if (match[3].includes('s')) { if (idx === 0) a.setuid = on; if (idx === 1) a.setgid = on; }
      else if (match[2] === '=' && idx === 0) a.setuid = false;
      else if (match[2] === '=' && idx === 1) a.setgid = false;
      if (match[3].includes('t')) a.sticky = on;
    }
  }
  return a;
}
const CHMOD_OWNERS = ['Owner', 'Group', 'Others'];
const CHMOD_PERMS = ['Read', 'Write', 'Execute'];
const CHMOD_PRESETS = [['644', 'Files'], ['755', 'Scripts & folders'], ['600', 'Private keys'], ['700', 'Private folders'], ['775', 'Shared folders'], ['1777', '/tmp']];

function ChmodCalculatorTool() {
  const [mode, setMode] = useState<ChmodMode>(() => parseOctalMode('755'));
  const [octal, setOctal] = useState('755');
  const [symbolic, setSymbolic] = useState('rwxr-xr-x');
  const [expr, setExpr] = useState('u+x,go-w');
  const [umask, setUmask] = useState('022');
  const [file, setFile] = useState('file');
  const [err, setErr] = useState<string | null>(null);
  const apply = (m: ChmodMode) => { setMode(m); setOctal(octalOf(m)); setSymbolic(symbolicOf(m)); setErr(null); };
  const tryApply = (fn: () => ChmodMode) => { try { apply(fn()); } catch (e) { setErr((e as Error).message); } };
  const applied = useMemo(() => { try { return { mode: applyChmod(mode, expr), error: null as string | null }; } catch (e) { return { mode: null, error: (e as Error).message }; } }, [mode, expr]);
  const umaskRes = useMemo(() => {
    try {
      if (!/^0?[0-7]{3}$/.test(umask.trim())) throw Error();
      const v = parseInt(umask, 8);
      return { file: (438 & ~v).toString(8).padStart(3, '0'), dir: (511 & ~v).toString(8).padStart(3, '0') };
    } catch { return null; }
  }, [umask]);
  const oct = octalOf(mode), sym = symbolicOf(mode);
  const cmd = `chmod ${oct} ${file || 'file'}`;
  useToolStatus(err ? { text: err, tone: 'error' } : `${oct} · ${sym}`);
  return (
    <ToolPage>
      <section className="card overflow-x-auto p-4">
        <table className="w-full min-w-[300px] text-sm">
          <thead><tr>
            <th className="w-16 sm:w-24" />
            {CHMOD_PERMS.map((p) => <th key={p} className="label pb-2 text-center">{p}</th>)}
            <th className="label pb-2 text-center">Octal</th>
          </tr></thead>
          <tbody>
            {CHMOD_OWNERS.map((owner, i) => (
              <tr key={owner} className="border-t border-[var(--line-soft)]">
                <th scope="row" className="py-2 text-left font-bold">{owner}</th>
                {CHMOD_PERMS.map((perm, j) => (
                  <td key={perm} className="text-center">
                    <Checkbox aria-label={`${owner} ${perm}`} checked={mode.bits[i][j]} onChange={(v) => apply({ ...mode, bits: mode.bits.map((b, bi) => bi === i ? b.map((x, xj) => xj === j ? v : x) : b) })} />
                  </td>
                ))}
                <td className="text-center font-mono text-lg font-black">{oct.slice(-3)[i]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-3 flex flex-wrap gap-4 border-t border-[var(--line-soft)] pt-3">
          <Checkbox label="setuid" checked={mode.setuid} onChange={(v) => apply({ ...mode, setuid: v })} />
          <Checkbox label="setgid" checked={mode.setgid} onChange={(v) => apply({ ...mode, setgid: v })} />
          <Checkbox label="sticky" checked={mode.sticky} onChange={(v) => apply({ ...mode, sticky: v })} />
        </div>
      </section>
      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <Field label="Octal">{(id) => <Input id={id} value={octal} onChange={(e) => { setOctal(e.target.value); tryApply(() => parseOctalMode(e.target.value)); }} className="font-mono text-lg" aria-invalid={!!err} />}</Field>
        <Field label="Symbolic">{(id) => <Input id={id} value={symbolic} onChange={(e) => { setSymbolic(e.target.value); tryApply(() => parseSymbolic(e.target.value)); }} className="font-mono text-lg" />}</Field>
        <div className="flex flex-wrap gap-1.5 sm:col-span-2">
          {CHMOD_PRESETS.map(([val, label]) => (
            <button key={val} type="button" className={`chip ${oct === val ? 'chip-on' : ''}`} onClick={() => apply(parseOctalMode(val))}>{val} · {label}</button>
          ))}
        </div>
        {err && <p className="text-sm font-semibold text-danger sm:col-span-2">{err}</p>}
      </section>
      <section className="card flex flex-col gap-2 p-4">
        <ul className="text-sm">
          {[
            ...CHMOD_OWNERS.map((owner, i) => {
              const perms = [mode.bits[i][0] && 'read', mode.bits[i][1] && 'write', mode.bits[i][2] && 'execute'].filter(Boolean);
              return `${owner} can ${perms.length ? perms.join(', ') : 'do nothing'}`;
            }),
            ...(mode.setuid ? ['Runs with the owner’s privileges (setuid)'] : []),
            ...(mode.setgid ? ['Runs with the group’s privileges / new files inherit the group (setgid)'] : []),
            ...(mode.sticky ? ['Only owners can delete their files in this directory (sticky)'] : []),
          ].map((line) => <li key={line}>• {line}</li>)}
        </ul>
        <div className="flex items-end gap-2">
          <Field label="File" className="flex-1">{(id) => <Input id={id} value={file} onChange={(e) => setFile(e.target.value)} className="font-mono" />}</Field>
          <code className="mb-2 font-mono text-sm font-bold">{cmd}</code>
          <CopyButton text={cmd} iconOnly label="Copy command" />
        </div>
      </section>
      <section className="card grid grid-cols-1 gap-3 p-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <Field label="Apply a chmod expression" hint="u, g, o, a with + - = and r w x X s t">{(id) => <Input id={id} value={expr} onChange={(e) => setExpr(e.target.value)} className="font-mono" />}</Field>
          {applied.mode ? (
            <p className="font-mono text-sm">{oct} → <b>{octalOf(applied.mode)}</b> ({symbolicOf(applied.mode)}) <button type="button" className="font-sans text-xs font-bold underline" onClick={() => apply(applied.mode!)}>Use</button></p>
          ) : <p className="text-sm font-semibold text-danger">{applied.error}</p>}
        </div>
        <div className="flex flex-col gap-1">
          <Field label="umask">{(id) => <Input id={id} value={umask} onChange={(e) => setUmask(e.target.value)} className="font-mono" />}</Field>
          {umaskRes ? (
            <p className="font-mono text-sm">New files {umaskRes.file} ({symbolicOf(parseOctalMode(umaskRes.file))}) · folders {umaskRes.dir} ({symbolicOf(parseOctalMode(umaskRes.dir))})</p>
          ) : <p className="text-sm font-semibold text-danger">A umask is 3 octal digits, e.g. 022.</p>}
        </div>
      </section>
    </ToolPage>
  );
}

const TRACKING_RE = [
  /^utm_/i, /^mtm_/i, /^pk_/i, /^hsa_/i, /^vero_/i, /^oly_/i, /^ref_?src$/i, /^_hs(enc|mi)$/i,
  /^(fbclid|gclid|gclsrc|dclid|gbraid|wbraid|msclkid|yclid|twclid|ttclid|li_fat_id|igshid|igsh|mc_cid|mc_eid|mkt_tok|_ga|_gl|s_cid|ncid|cmpid|spm|scid|si|feature|wickedid|rb_clickid|epik|srsltid)$/i,
];
const isTracking = (key: string) => TRACKING_RE.some((re) => re.test(key));
const DEFAULT_PORTS: Record<string, string> = { 'http:': '80', 'https:': '443', 'ftp:': '21', 'ws:': '80', 'wss:': '443' };
const withScheme = (s: string) => /^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`;

function buildQuery(rows: Array<{ key: string; value: string }>, plus = false) {
  const q = rows.filter((r) => r.key).map((r) => `${encodeURIComponent(r.key)}=${encodeURIComponent(r.value)}`).join('&');
  return plus ? q.replace(/%20/g, '+') : q;
}
function buildUtm(e: { url: string; source: string; medium: string; campaign: string; term: string; content: string; id: string }) {
  const u = new URL(withScheme(e.url.trim()));
  const set = (k: string, v: string) => v.trim() ? u.searchParams.set(k, v.trim()) : u.searchParams.delete(k);
  set('utm_source', e.source); set('utm_medium', e.medium); set('utm_campaign', e.campaign);
  set('utm_term', e.term); set('utm_content', e.content); set('utm_id', e.id);
  return u.href;
}
function cleanUrl(raw: string, opts: { removeAllParams?: boolean; removeHash?: boolean; extra?: string[] } = {}) {
  const u = new URL(withScheme(raw.trim()));
  const removed: string[] = [];
  for (const key of [...new Set([...u.searchParams.keys()])]) {
    if (opts.removeAllParams || isTracking(key) || opts.extra?.includes(key)) { removed.push(key); u.searchParams.delete(key); }
  }
  if (opts.removeHash && u.hash) { removed.push('#' + u.hash.slice(1)); u.hash = ''; }
  return { url: u.href.replace(/\?$/, ''), removed };
}
function parseUrl(raw: string) {
  const u = new URL(withScheme(raw.trim()));
  return {
    href: u.href, protocol: u.protocol, username: decodeURIComponent(u.username), password: u.password ? '••••' : '',
    host: u.host, hostname: u.hostname, port: u.port || DEFAULT_PORTS[u.protocol] || '', defaultPort: !u.port,
    pathname: u.pathname, segments: u.pathname.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } }),
    search: u.search, params: [...u.searchParams].map(([key, value]) => ({ key, value, tracking: isTracking(key) })),
    hash: u.hash, origin: u.origin,
  };
}

function KvRow({ k, v, mono = true, tone }: { k: string; v: string; mono?: boolean; tone?: string }) {
  return (
    <div className="grid grid-cols-[120px_minmax(0,1fr)_auto] items-center gap-3 border-b border-[var(--line-soft)] py-2 last:border-0">
      <span className="label">{k}</span>
      <span className={cn('break-all', mono && 'font-mono text-[13px]', tone === 'warn' && 'font-bold text-danger')}>
        {v || <span className="text-secondary">-</span>}
      </span>
      {v ? <CopyButton iconOnly size="xs" text={v} /> : <span />}
    </div>
  );
}
function UrlParseClean({ initial, clean }: { initial?: { text?: string }; clean: boolean }) {
  const [raw, setRaw] = useState('https://shop.example.com:8443/products/summer%20hat?id=72&color=red&utm_source=newsletter&utm_campaign=spring&fbclid=IwAR0x#reviews');
  const [removeAll, setRemoveAll] = useState(false);
  const [removeHash, setRemoveHash] = useState(false);
  useTextHandoff(initial, setRaw);
  const res = useMemo(() => {
    try { return { p: parseUrl(raw), c: cleanUrl(raw, { removeAllParams: removeAll, removeHash }), error: null as string | null }; }
    catch { return { p: null, c: null, error: 'This doesn’t look like a valid URL.' }; }
  }, [raw, removeAll, removeHash]);
  const trackCount = res.p?.params.filter((p) => p.tracking).length ?? 0;
  useToolStatus(res.error ? { text: res.error, tone: 'error' } : `${res.p?.params.length ?? 0} parameters · ${trackCount} tracking`);
  return (
    <ToolPage wide>
      <section className="card p-4">
        <Field label="URL">{(id) => <Textarea id={id} rows={2} mono value={raw} onChange={(e) => setRaw(e.target.value)} spellCheck={false} />}</Field>
      </section>
      {res.p && res.c && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <section className={cn('card flex flex-col gap-3 p-4', clean && 'lg:order-2')}>
            <h2 className="label">Clean link</h2>
            <p className="rounded-md border border-[var(--edge)] bg-[var(--field)] p-3 font-mono text-[13px] break-all">{res.c.url}</p>
            <div className="flex flex-wrap items-center gap-3">
              <CopyButton text={res.c.url} label="Copy clean link" />
              <Checkbox label="Remove all parameters" checked={removeAll} onChange={setRemoveAll} />
              <Checkbox label="Remove #fragment" checked={removeHash} onChange={setRemoveHash} />
            </div>
            <p className="text-sm">{res.c.removed.length ? <>Removed: <b className="font-mono">{res.c.removed.join(', ')}</b></> : 'Nothing to remove: this link has no tracking parameters.'}</p>
          </section>
          <section className="card p-4">
            <h2 className="label mb-1">Parts</h2>
            <KvRow k="Protocol" v={res.p.protocol} />
            <KvRow k="Host" v={res.p.hostname} />
            <KvRow k="Port" v={`${res.p.port}${res.p.defaultPort && res.p.port ? ' (default)' : ''}`} />
            <KvRow k="Path" v={res.p.pathname} />
            {res.p.segments.length > 1 && <KvRow k="Segments" v={res.p.segments.join('  /  ')} />}
            <KvRow k="Query" v={res.p.search} />
            <KvRow k="Fragment" v={res.p.hash} />
            <KvRow k="Origin" v={res.p.origin} />
            {res.p.username && <KvRow k="User" v={res.p.username} tone="warn" />}
          </section>
          {res.p.params.length > 0 && (
            <section className="card p-4 lg:col-span-2">
              <h2 className="label mb-1">Query parameters</h2>
              {res.p.params.map((p, i) => (
                <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] items-center gap-3 border-b border-[var(--line-soft)] py-1.5 last:border-0">
                  <span className="font-mono text-[13px] font-bold break-all">{p.key} {p.tracking && <span className="ml-1 rounded-[3px] border border-[var(--edge)] bg-[var(--coral)] px-1 text-[9px] text-[#111] uppercase">tracking</span>}</span>
                  <span className="font-mono text-[13px] break-all">{p.value}</span>
                  <CopyButton iconOnly size="xs" text={p.value} />
                </div>
              ))}
            </section>
          )}
        </div>
      )}
    </ToolPage>
  );
}
function QueryStringBuilder() {
  const [base, setBase] = useState('https://example.com/search');
  const [rows, setRows] = useState([{ key: 'q', value: 'local first tools' }, { key: 'page', value: '2' }]);
  const [plus, setPlus] = useState(false);
  const q = buildQuery(rows, plus);
  const result = base ? `${base.replace(/\?.*$/, '')}${q ? `?${q}` : ''}` : q;
  useToolStatus(`${rows.filter((r) => r.key).length} parameters`);
  return (
    <ToolPage wide>
      <section className="card flex flex-col gap-3 p-4">
        <Field label="Base URL (optional)">{(id) => <Input id={id} value={base} onChange={(e) => setBase(e.target.value)} className="font-mono" />}</Field>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] gap-2">
            <Input aria-label={`Key ${i + 1}`} placeholder="key" value={r.key} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, key: e.target.value } : x))} className="font-mono" />
            <Input aria-label={`Value ${i + 1}`} placeholder="value" value={r.value} onChange={(e) => setRows(rows.map((x, j) => j === i ? { ...x, value: e.target.value } : x))} className="font-mono" />
            <IconButton icon={Trash2} label={`Remove parameter ${i + 1}`} onClick={() => setRows(rows.filter((_, j) => j !== i))} />
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" icon={Plus} onClick={() => setRows([...rows, { key: '', value: '' }])}>Add parameter</Button>
          <Checkbox label="Encode spaces as +" checked={plus} onChange={setPlus} />
        </div>
      </section>
      <section className="card card-accent flex flex-col gap-2 p-4">
        <span className="label">Result</span>
        <p className="font-mono text-[14px] font-bold break-all">{result}</p>
        <CopyButton text={result} />
      </section>
    </ToolPage>
  );
}
function UtmBuilder() {
  const [form, setForm] = useState({ url: 'https://example.com/pricing', source: 'newsletter', medium: 'email', campaign: 'spring-launch', term: '', content: '', id: '' });
  const res = useMemo(() => { try { return { url: buildUtm(form), error: null as string | null }; } catch { return { url: '', error: 'Enter a valid website URL.' }; } }, [form]);
  useToolStatus(res.error ? { text: res.error, tone: 'error' } : 'UTM link ready');
  const field = (key: keyof typeof form, label: string, hint?: string) => (
    <Field key={key} label={label} hint={hint}>{(id) => <Input id={id} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />}</Field>
  );
  return (
    <ToolPage wide>
      <section className="card grid gap-3 p-4 md:grid-cols-2">
        <div className="md:col-span-2">{field('url', 'Website URL')}</div>
        {field('source', 'Source *', 'Where traffic comes from: google, newsletter, linkedin')}
        {field('medium', 'Medium *', 'Marketing medium: cpc, email, social, banner')}
        {field('campaign', 'Campaign *', 'Campaign name: spring_sale, launch')}
        {field('id', 'Campaign ID')}
        {field('term', 'Term', 'Paid search keywords')}
        {field('content', 'Content', 'Differentiates ads or links (A/B)')}
      </section>
      {res.url && (
        <section className="card card-accent flex flex-col gap-2 p-4">
          <span className="label">Tracked link</span>
          <p className="font-mono text-[14px] font-bold break-all">{res.url}</p>
          <CopyButton text={res.url} />
        </section>
      )}
    </ToolPage>
  );
}
function UrlTools({ mode }: { mode: 'parse' | 'clean' | 'query' | 'utm' }) {
  if (mode === 'query') return <QueryStringBuilder />;
  if (mode === 'utm') return <UtmBuilder />;
  return <UrlParseClean clean={mode === 'clean'} />;
}

const KEYWORDS = 'break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return super switch this throw try typeof var void while with yield async await static get set as interface type enum implements private public protected readonly declare namespace abstract satisfies keyof infer';
const LANGS: Record<string, { label: string; line?: string[]; block?: Array<[string, string]>; strings: string[]; keywords: string[]; types?: string[]; markup?: boolean }> = {
  javascript: { label: 'JavaScript', line: ['//'], block: [['/*', '*/']], strings: ['"', "'", '`'], keywords: (KEYWORDS + ' true false null undefined').split(' '), types: 'Array Object String Number Boolean Promise Map Set Date RegExp Error Math JSON console window document'.split(' ') },
  typescript: { label: 'TypeScript', line: ['//'], block: [['/*', '*/']], strings: ['"', "'", '`'], keywords: (KEYWORDS + ' true false null undefined').split(' '), types: 'string number boolean any unknown never void object Array Record Partial Promise Map Set Date Readonly'.split(' ') },
  python: { label: 'Python', line: ['#'], block: [['"""', '"""'], ["'''", "'''"]], strings: ['"', "'"], keywords: 'and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield True False None self match case'.split(' '), types: 'int float str bool list dict set tuple bytes object print len range type'.split(' ') },
  css: { label: 'CSS', block: [['/*', '*/']], strings: ['"', "'"], keywords: '@media @import @keyframes @font-face @supports @layer !important from to'.split(' ') },
  html: { label: 'HTML', block: [['<!--', '-->']], strings: ['"', "'"], keywords: [], markup: true },
  json: { label: 'JSON', strings: ['"'], keywords: ['true', 'false', 'null'] },
  bash: { label: 'Shell', line: ['#'], strings: ['"', "'"], keywords: 'if then else elif fi for while do done case esac in function return export local echo cd sudo set unset source exit'.split(' ') },
  go: { label: 'Go', line: ['//'], block: [['/*', '*/']], strings: ['"', '`'], keywords: 'break case chan const continue default defer else fallthrough for func go goto if import interface map package range return select struct switch type var true false nil'.split(' '), types: 'int int64 string bool byte rune float64 error any'.split(' ') },
  rust: { label: 'Rust', line: ['//'], block: [['/*', '*/']], strings: ['"'], keywords: 'as async await break const continue crate dyn else enum extern false fn for if impl in let loop match mod move mut pub ref return self Self static struct super trait true type unsafe use where while'.split(' '), types: 'i32 i64 u8 u32 u64 usize f64 bool str String Vec Option Result Box'.split(' ') },
  java: { label: 'Java / C#', line: ['//'], block: [['/*', '*/']], strings: ['"', "'"], keywords: 'abstract boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long namespace new null package private protected public return short static super switch this throw throws try using var void volatile while true false'.split(' '), types: 'String Integer List Map Object System'.split(' ') },
  c: { label: 'C / C++', line: ['//'], block: [['/*', '*/']], strings: ['"', "'"], keywords: 'auto break case char class const continue default delete do double else enum extern float for goto if include define inline int long namespace new nullptr private public return short signed sizeof static struct switch template this typedef union unsigned using virtual void volatile while true false'.split(' '), types: 'std string vector size_t uint8_t int32_t'.split(' ') },
  sql: { label: 'SQL', line: ['--'], block: [['/*', '*/']], strings: ["'", '"'], keywords: 'select from where and or not insert into values update set delete create table alter drop index join left right inner outer on group by order having limit offset as distinct union all null is in like between case when then else end primary key foreign references default'.split(' ') },
  php: { label: 'PHP', line: ['//', '#'], block: [['/*', '*/']], strings: ['"', "'"], keywords: 'abstract and array as break case catch class const continue declare default do echo else elseif extends final fn for foreach function global if implements include interface namespace new or private protected public require return static switch throw trait try use var while true false null'.split(' ') },
  ruby: { label: 'Ruby', line: ['#'], strings: ['"', "'"], keywords: 'alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require attr_accessor'.split(' ') },
  yaml: { label: 'YAML', line: ['#'], strings: ['"', "'"], keywords: ['true', 'false', 'null', 'yes', 'no'] },
  plain: { label: 'Plain text', strings: [], keywords: [] },
};
const LANG_OPTIONS = Object.entries(LANGS).map(([value, t]) => ({ value, label: t.label }));
function detectLang(src: string) {
  const t = src.slice(0, 4000);
  return /^\s*[{[]/.test(t) && /"\s*:/.test(t) ? 'json'
    : /^\s*<(!doctype|html|div|[a-z]+[\s>])/i.test(t) ? 'html'
      : /\b(def |import \w+$|from \w+ import|print\()/m.test(t) && !/[;{}]\s*$/m.test(t) ? 'python'
        : /\bfunc \w+\(|package main/.test(t) ? 'go'
          : /\bfn \w+\(|let mut |impl /.test(t) ? 'rust'
            : /^\s*(select|insert|update|create table)\b/im.test(t) ? 'sql'
              : /^#!\/bin\/(ba)?sh|^\s*(echo|sudo|cd|export) /m.test(t) ? 'bash'
                : /<\?php/.test(t) ? 'php'
                  : /[.#]?[\w-]+\s*\{[^}]*:\s*[^}]*;/.test(t) && !/function|=>|const /.test(t) ? 'css'
                    : /:\s*(string|number|boolean)\b|interface \w+|type \w+ =/.test(t) ? 'typescript'
                      : /\b(const|let|function|=>|console\.)/.test(t) ? 'javascript'
                        : /public (static )?(void|class)|System\.out/.test(t) ? 'java'
                          : /#include|std::/.test(t) ? 'c'
                            : /^\s*[\w-]+:\s/m.test(t) ? 'yaml' : 'plain';
}
const THEMES = [
  { name: 'Ink', dark: true, bg: '#161616', fg: '#f2efe6', colors: { plain: '#f2efe6', comment: '#7d7a70', string: '#b8e986', number: '#ffb86b', keyword: '#ff7a8a', type: '#7cc7ff', function: '#ffd84d', punct: '#c9c5b9', tag: '#ff7a8a', attr: '#ffd84d', property: '#7cc7ff' } },
  { name: 'Paper', dark: false, bg: '#fbf8f1', fg: '#1b1b1b', colors: { plain: '#1b1b1b', comment: '#8a867b', string: '#2f7d32', number: '#b5520b', keyword: '#c2185b', type: '#1d5fbf', function: '#6a3fb5', punct: '#55524a', tag: '#c2185b', attr: '#b5520b', property: '#1d5fbf' } },
  { name: 'Midnight', dark: true, bg: '#0f172a', fg: '#e2e8f0', colors: { plain: '#e2e8f0', comment: '#64748b', string: '#86efac', number: '#fca5a5', keyword: '#c4b5fd', type: '#67e8f9', function: '#93c5fd', punct: '#94a3b8', tag: '#f9a8d4', attr: '#fde68a', property: '#67e8f9' } },
  { name: 'Solar', dark: false, bg: '#fdf6e3', fg: '#586e75', colors: { plain: '#586e75', comment: '#93a1a1', string: '#2aa198', number: '#d33682', keyword: '#859900', type: '#b58900', function: '#268bd2', punct: '#657b83', tag: '#268bd2', attr: '#b58900', property: '#268bd2' } },
];
const BACKGROUNDS: Record<string, string[] | null> = {
  Sunset: ['#ff9a8b', '#ff6a88', '#ff99ac'], Acid: ['#d4fc79', '#96e6a1'], Ocean: ['#4facfe', '#00f2fe'],
  Violet: ['#a18cd1', '#fbc2eb'], Mono: ['#e5e5e5', '#bdbdbd'], Yellow: ['#FFD84D', '#FFD84D'], None: null,
};
const CODE_SAMPLE = `// Everything runs in your browser
async function compress(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  return canvas.convertToBlob({ type: "image/webp", quality: 0.8 });
}`;
const CODE_FONT = 'ui-monospace, "SF Mono", "JetBrains Mono", Menlo, Consolas, monospace';

function tokenizeCode(src: string, lang: string) {
  const spec = LANGS[lang] ?? LANGS.plain;
  const lines: Array<Array<{ text: string; kind: string }>> = [[]];
  const push = (chunk: string, kind: string) => {
    chunk.split('\n').forEach((line, i) => {
      if (i) lines.push([]);
      if (line) {
        const arr = lines[lines.length - 1];
        const prev = arr[arr.length - 1];
        if (prev && prev.kind === kind) prev.text += line;
        else arr.push({ text: line, kind });
      }
    });
  };
  const kw = new Set(spec.keywords.map((w) => lang === 'sql' ? w.toLowerCase() : w));
  const types = new Set(spec.types ?? []);
  let i = 0, inTag = false;
  while (i < src.length) {
    const rest = src.slice(i);
    const block = spec.block?.find(([open]) => rest.startsWith(open));
    if (block) {
      const end = src.indexOf(block[1], i + block[0].length);
      const n = end < 0 ? src.length : end + block[1].length;
      push(src.slice(i, n), lang === 'python' ? 'string' : 'comment');
      i = n; continue;
    }
    if (spec.line?.some((p) => rest.startsWith(p)) && !(lang === 'bash' && i > 0 && /\S/.test(src[i - 1]) && src[i - 1] !== ' ')) {
      const nl = src.indexOf('\n', i);
      const n = nl < 0 ? src.length : nl;
      push(src.slice(i, n), 'comment'); i = n; continue;
    }
    if (spec.markup && !inTag && rest[0] === '<' && /^<\/?[a-zA-Z!]/.test(rest)) {
      const m = rest.match(/^<\/?[a-zA-Z0-9-:!]+/)!;
      push(m[0], 'tag'); i += m[0].length; inTag = true; continue;
    }
    if (spec.markup && inTag) {
      if (rest[0] === '>' || rest.startsWith('/>')) {
        const s = rest[0] === '>' ? '>' : '/>';
        push(s, 'tag'); i += s.length; inTag = false; continue;
      }
      const m = rest.match(/^[a-zA-Z_:][\w:.-]*/);
      if (m) { push(m[0], 'attr'); i += m[0].length; continue; }
    }
    const quote = spec.strings.find((q) => rest.startsWith(q));
    if (quote) {
      let n = i + quote.length;
      while (n < src.length && !src.startsWith(quote, n)) {
        if (src[n] === '\\') n++;
        else if (src[n] === '\n' && quote !== '`' && lang !== 'python') break;
        n++;
      }
      n = Math.min(src.length, n + (src.startsWith(quote, n) ? quote.length : 0));
      push(src.slice(i, n), (lang === 'json' || lang === 'yaml') && /^\s*:/.test(src.slice(n)) ? 'property' : 'string');
      i = n; continue;
    }
    const num = rest.match(/^(0x[0-9a-fA-F_]+|0b[01_]+|\d[\d_]*(\.\d+)?([eE][-+]?\d+)?)/);
    if (num && !/[\w$]/.test(src[i - 1] ?? '')) { push(num[0], 'number'); i += num[0].length; continue; }
    const word = rest.match(/^[@$]?[A-Za-z_][\w$-]*/);
    if (word) {
      let w = word[0];
      if (!spec.markup && lang !== 'css' && lang !== 'yaml' && w.includes('-')) w = w.split('-')[0];
      const key = lang === 'sql' ? w.toLowerCase() : w;
      const next = src.slice(i + word[0].length).match(/^\s*(.)/)?.[1];
      let kind = 'plain';
      if (kw.has(key)) kind = 'keyword';
      else if (types.has(w) || (/^[A-Z][a-z]/.test(w) && lang !== 'plain' && lang !== 'yaml')) kind = 'type';
      else if ((lang === 'css' || lang === 'yaml') && next === ':') kind = 'property';
      else if (next === '(' && lang !== 'plain') kind = 'function';
      push(word[0], kind); i += word[0].length; continue;
    }
    if (/[{}()[\];,.:=<>+\-*/%!&|^~?]/.test(src[i]) && lang !== 'plain') { push(src[i], 'punct'); i++; continue; }
    push(src[i], 'plain'); i++;
  }
  return lines;
}

function CodeToImageTool({ initial }: { initial?: { text?: string; files?: File[] } }) {
  const [code, setCode] = useState(CODE_SAMPLE);
  const [lang, setLang] = useState('auto');
  const [themeName, setThemeName] = useState(THEMES[0].name);
  const [bgName, setBgName] = useState('Sunset');
  const [fontSize, setFontSize] = useState(15);
  const [padding, setPadding] = useState(56);
  const [controls, setControls] = useState(true);
  const [lineNums, setLineNums] = useState(false);
  const [title, setTitle] = useState('compress.ts');
  const [scale, setScale] = useState(2);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useTextHandoff(initial, (text, file) => { setCode(text); if (file) setTitle(file.name); });
  const detected = detectLang(code);
  const resolvedLang = lang === 'auto' ? detected : lang;
  const tokens = useMemo(() => tokenizeCode(code.replace(/\t/g, '  ').replace(/\s+$/, ''), resolvedLang), [code, resolvedLang]);
  const theme = THEMES.find((t) => t.name === themeName) ?? THEMES[0];

  const draw = (canvas: HTMLCanvasElement, mult: number) => {
    const ctx = canvas.getContext('2d')!;
    ctx.font = `${fontSize}px ${CODE_FONT}`;
    const charW = ctx.measureText('M').width;
    const lineH = Math.round(1.6 * fontSize);
    const numW = lineNums ? (String(tokens.length).length + 2) * charW : 0;
    const maxChars = Math.max(20, ...tokens.map((line) => line.reduce((n, t) => n + [...t.text].length, 0)));
    const bar = 40 * +controls;
    const w = Math.ceil(numW + maxChars * charW + 56);
    const h = Math.ceil(bar + tokens.length * lineH + 56 - 8 * +controls);
    const pad = BACKGROUNDS[bgName] ? padding : 0;
    const ow = w + 2 * pad, oh = h + 2 * pad;
    canvas.width = ow * mult; canvas.height = oh * mult;
    canvas.style.width = `${ow}px`; canvas.style.height = `${oh}px`;
    ctx.scale(mult, mult);
    const grad = BACKGROUNDS[bgName];
    if (grad) {
      const g = ctx.createLinearGradient(0, 0, ow, oh);
      grad.forEach((c, i) => g.addColorStop(i / Math.max(1, grad.length - 1), c));
      ctx.fillStyle = g; ctx.fillRect(0, 0, ow, oh);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    if (grad) { ctx.beginPath(); ctx.roundRect(pad + 8, pad + 8, w, h, 10); ctx.fill(); }
    ctx.fillStyle = theme.bg;
    ctx.beginPath(); ctx.roundRect(pad, pad, w, h, 10); ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = '#111'; ctx.stroke();
    if (controls) {
      ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.beginPath(); ctx.arc(pad + 22 + 20 * i, pad + 20, 6, 0, 2 * Math.PI); ctx.fillStyle = c; ctx.fill(); });
      if (title) {
        ctx.font = `600 ${Math.max(11, fontSize - 3)}px ui-sans-serif, system-ui, sans-serif`;
        ctx.fillStyle = theme.dark ? 'rgba(255,255,255,0.55)' : 'rgba(0,0,0,0.5)';
        ctx.textAlign = 'center'; ctx.fillText(title, pad + w / 2, pad + 24); ctx.textAlign = 'left';
      }
    }
    ctx.font = `${fontSize}px ${CODE_FONT}`;
    ctx.textBaseline = 'middle';
    tokens.forEach((line, li) => {
      const y = pad + bar + 28 - 8 * +controls + li * lineH + lineH / 2;
      if (lineNums) {
        ctx.fillStyle = theme.colors.comment; ctx.textAlign = 'right';
        ctx.fillText(String(li + 1), pad + 28 + numW - 1.5 * charW, y);
        ctx.textAlign = 'left';
      }
      let x = pad + 28 + numW;
      for (const tok of line) { ctx.fillStyle = (theme.colors as Record<string, string>)[tok.kind] ?? theme.fg; ctx.fillText(tok.text, x, y); x += [...tok.text].length * charW; }
    });
  };
  useEffect(() => { if (canvasRef.current) draw(canvasRef.current, Math.min(2, window.devicePixelRatio || 1)); });
  const makeBlob = () => new Promise<Blob>((resolve, reject) => {
    const c = document.createElement('canvas');
    draw(c, scale);
    c.toBlob((b) => b ? resolve(b) : reject(Error('encode')), 'image/png');
  });
  useToolStatus(`${LANG_OPTIONS.find((o) => o.value === resolvedLang)?.label ?? resolvedLang} · ${tokens.length} lines`);
  const panel = (
    <>
      <PanelSection title="Code">
        <Field label="Language">{(id) => (
          <Select id={id} value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="auto">Auto-detect ({LANGS[detected]?.label})</option>
            {LANG_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </Select>
        )}</Field>
        <Field label="Window title">{(id) => <Input id={id} value={title} onChange={(e) => setTitle(e.target.value)} />}</Field>
        <Checkbox label="Window controls" checked={controls} onChange={setControls} />
        <Checkbox label="Line numbers" checked={lineNums} onChange={setLineNums} />
      </PanelSection>
      <PanelSection title="Style">
        <Field label="Theme">{(id) => <Select id={id} value={themeName} onChange={(e) => setThemeName(e.target.value)}>{THEMES.map((t) => <option key={t.name}>{t.name}</option>)}</Select>}</Field>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Background">
          {Object.entries(BACKGROUNDS).map(([name, colors]) => (
            <button key={name} type="button" role="radio" aria-checked={bgName === name} aria-label={name} title={name} onClick={() => setBgName(name)}
              className={`size-8 rounded-md border border-[var(--edge)] ${bgName === name ? 'shadow-[var(--sh-sm)] outline-2 outline-offset-2 outline-[var(--ink)]' : ''}`}
              style={{ background: colors ? `linear-gradient(135deg, ${colors.join(',')})` : 'repeating-conic-gradient(#ddd 0 25%, #fff 0 50%) 0 0/10px 10px' }} />
          ))}
        </div>
        <Slider label="Font size" min={10} max={28} value={fontSize} onChange={setFontSize} format={(v) => `${v}px`} />
        {BACKGROUNDS[bgName] && <Slider label="Padding" min={16} max={128} value={padding} onChange={setPadding} format={(v) => `${v}px`} />}
        <Slider label="Export scale" min={1} max={4} value={scale} onChange={setScale} format={(v) => `${v}×`} />
      </PanelSection>
    </>
  );
  return (
    <ToolLayout panel={panel} panelTitle="Code image">
      <ToolActions>
        <Button icon={Copy} onClick={async () => {
          const ok = await copyImageBlob(await makeBlob());
          toast(ok ? 'Image copied' : 'This browser can’t copy images, use Export', ok ? 'success' : 'error');
        }}>Copy image</Button>
        <Button variant="primary" icon={Download} onClick={async () => downloadBlob(await makeBlob(), `${(title || 'code').replace(/\.[^.]+$/, '')}.png`)}>Export PNG</Button>
      </ToolActions>
      <div className="flex flex-col gap-4 p-6">
        <Textarea value={code} onChange={(e) => setCode(e.target.value)} rows={8} mono aria-label="Code" spellCheck={false} />
        <div className="overflow-auto">
          <canvas ref={canvasRef} aria-label="Code image preview" className="max-w-full" style={{ width: 'auto', height: 'auto' }} />
        </div>
      </div>
    </ToolLayout>
  );
}

export const developerExact2: Record<string, ComponentType> = {
  'cron-helper': () => <CronHelperTool />,
  'user-agent': () => <UserAgentTool />,
  'browser-info': () => <BrowserInfoTool />,
  'chmod-calculator': () => <ChmodCalculatorTool />,
  'query-string-builder': () => <UrlTools mode="query" />,
  'query-string-parser': () => <UrlTools mode="parse" />,
  'url-parser': () => <UrlTools mode="parse" />,
  'url-cleaner': () => <UrlTools mode="clean" />,
  'utm-cleaner': () => <UrlTools mode="clean" />,
  'utm-builder': () => <UrlTools mode="utm" />,
  'code-to-image': () => <CodeToImageTool />,
};
