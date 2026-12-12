import { useEffect, useState, type ComponentType } from 'react';
import { Check, X } from 'lucide-react';
import { CopyButton, Kbd, MiniTable, ToolPage, cn, useToolStatus } from '../shared/kit';


const KEY_LOCATIONS = ['Standard', 'Left', 'Right', 'Numpad'];
const APP_SHORTCUTS: [string, string][] = [
  ['mod+k', 'Search everything'],
  ['mod+o', 'Open a file'],
  ['mod+v', 'Paste a file or text'],
  ['mod+s', 'Save / export (in tools that support it)'],
  ['mod+z', 'Undo'],
  ['mod+shift+z', 'Redo'],
  ['mod+e', 'Export (Photo Editor, Screenshot Studio)'],
  ['?', 'Show keyboard shortcuts'],
  ['esc', 'Close dialogs, clear selection'],
  ['v / c / t / r / o / a / l / b / e', 'Photo Editor tools'],
  ['r / shift+r', 'Rotate selected PDF pages'],
  ['alt+left / alt+right', 'Move selected PDF pages'],
];

type KeySnap = {
  key: string;
  code: string;
  keyCode: number;
  location: number;
  mods: string[];
  repeat: boolean;
};

function KeyboardTester() {
  const [snap, setSnap] = useState<KeySnap | null>(null);
  const [recent, setRecent] = useState<KeySnap[]>([]);
  const [held, setHeld] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (e.key === 'Tab' || e.key === 'Escape' || (e.metaKey && ['k', 'w', 't', 'r', 'q'].includes(e.key.toLowerCase()))) return;
      e.preventDefault();
      const next: KeySnap = {
        key: e.key,
        code: e.code,
        keyCode: e.keyCode,
        location: e.location,
        mods: [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta'].filter(Boolean) as string[],
        repeat: e.repeat,
      };
      setSnap(next);
      setHeld((prev) => new Set(prev).add(e.code));
      if (!e.repeat) setRecent((prev) => [next, ...prev].slice(0, 20));
    };
    const onUp = (e: KeyboardEvent) => {
      setHeld((prev) => {
        const next = new Set(prev);
        next.delete(e.code);
        return next;
      });
    };
    const onBlur = () => setHeld(new Set());
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  useToolStatus(snap ? `event.key = "${snap.key}" · event.code = "${snap.code}"` : 'Press any key');

  const big = snap ? (snap.key === ' ' ? 'Space' : snap.key) : 'Press a key';

  return (
    <ToolPage wide>
      <section className={cn('card flex flex-col items-center justify-center gap-3 p-10 text-center', snap && 'card-accent')} aria-live="polite">
        <span className="font-mono text-[64px] leading-none font-black break-all">{big}</span>
        {snap && (
          <div className="flex flex-wrap justify-center gap-2">
            {snap.mods.map((m) => (
              <span key={m} className="chip chip-on">{m}</span>
            ))}
            {snap.repeat && <span className="chip">repeating</span>}
          </div>
        )}
      </section>
      {snap && (
        <div className="grid gap-3 sm:grid-cols-4">
          {[
            ['event.key', JSON.stringify(snap.key)],
            ['event.code', JSON.stringify(snap.code)],
            ['keyCode (legacy)', String(snap.keyCode)],
            ['Location', KEY_LOCATIONS[snap.location] ?? String(snap.location)],
          ].map(([label, value]) => (
            <div key={label} className="card p-4">
              <span className="label">{label}</span>
              <p className="mt-1 font-mono text-[18px] font-bold break-all">{value}</p>
            </div>
          ))}
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section>
          <h2 className="label mb-2">
            Recent keys {held.size > 0 && <span className="normal-case">· held: {[...held].join(' + ')}</span>}
          </h2>
          <MiniTable
            caption="Key log"
            columns={['key', 'code', 'modifiers']}
            rows={recent.map((k) => [<b className="font-mono">{k.key === ' ' ? 'Space' : k.key}</b>, <span className="font-mono">{k.code}</span>, k.mods.join(' + ') || '-'])}
            maxHeight={320}
          />
        </section>
        <section>
          <h2 className="label mb-2">Shortcuts in this app</h2>
          <MiniTable
            caption="App shortcuts"
            columns={['Keys', 'Action']}
            rows={APP_SHORTCUTS.map(([keys, action]) => [keys.includes('/') ? <span className="font-mono text-xs">{keys}</span> : <Kbd combo={keys} />, action])}
            maxHeight={320}
          />
        </section>
      </div>
    </ToolPage>
  );
}


function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

type UaInfo = { browser: { name: string; version: string }; engine: { name: string; version: string }; os: { name: string; version: string }; device: string; bot: boolean };

function parseUa(ua: string): UaInfo {
  const grab = (re: RegExp) => ua.match(re)?.[1] ?? '';
  const bot = /bot|crawler|spider|crawling|slurp|bingpreview|facebookexternalhit|headless/i.test(ua);
  let browser = { name: 'Unknown', version: '' };
  const candidates: [string, RegExp][] = [
    ['Edge', /Edg(?:e|A|iOS)?\/([\d.]+)/],
    ['Opera', /(?:OPR|Opera)\/([\d.]+)/],
    ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Vivaldi', /Vivaldi\/([\d.]+)/],
    ['Brave', /Brave\/([\d.]+)/],
    ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/],
    ['Safari', /Version\/([\d.]+).*Safari/],
  ];
  for (const [name, re] of candidates) {
    const m = ua.match(re);
    if (m) {
      browser = { name, version: m[1] ?? '' };
      break;
    }
  }
  if (/HeadlessChrome\/([\d.]+)/.test(ua)) browser = { name: 'Headless Chrome', version: grab(/HeadlessChrome\/([\d.]+)/) };
  let engine = { name: 'Unknown', version: '' };
  if (/Gecko\/\d/.test(ua) && /Firefox/.test(ua)) engine = { name: 'Gecko', version: grab(/rv:([\d.]+)/) };
  else if (/AppleWebKit/.test(ua) && /(Chrome|CriOS|Edg|OPR)/.test(ua) && !/iPhone|iPad|iPod/.test(ua)) engine = { name: 'Blink', version: grab(/(?:Chrome|CriOS)\/([\d.]+)/) };
  else if (/AppleWebKit/.test(ua)) engine = { name: 'WebKit', version: grab(/AppleWebKit\/([\d.]+)/) };
  else if (/Trident/.test(ua)) engine = { name: 'Trident', version: grab(/Trident\/([\d.]+)/) };
  let os = { name: 'Unknown', version: '' };
  if (/Windows NT/.test(ua)) {
    const v = grab(/Windows NT ([\d.]+)/);
    const map: Record<string, string> = { '10.0': '10 / 11', '6.3': '8.1', '6.2': '8', '6.1': '7', '6.0': 'Vista', '5.1': 'XP' };
    os = { name: 'Windows', version: map[v] ?? v };
  } else if (/iPhone|iPad|iPod/.test(ua)) os = { name: /iPad/.test(ua) ? 'iPadOS' : 'iOS', version: grab(/OS ([\d_]+)/).replace(/_/g, '.') };
  else if (/Android/.test(ua)) os = { name: 'Android', version: grab(/Android ([\d.]+)/) };
  else if (/CrOS/.test(ua)) os = { name: 'ChromeOS', version: grab(/CrOS \S+ ([\d.]+)/) };
  else if (/Mac OS X/.test(ua)) os = { name: 'macOS', version: grab(/Mac OS X ([\d_.]+)/).replace(/_/g, '.') };
  else if (/Linux/.test(ua)) os = { name: 'Linux', version: '' };
  let device = 'Desktop';
  if (bot) device = 'Bot';
  else if (/SmartTV|SMART-TV|AppleTV|GoogleTV|HbbTV|Tizen.+TV|webOS.+TV/i.test(ua)) device = 'TV';
  else if (/iPad|Tablet|PlayBook|Silk/.test(ua) || (/Android/.test(ua) && !/Mobile/.test(ua))) device = 'Tablet';
  else if (/Mobi|iPhone|iPod|Android.+Mobile|Windows Phone/i.test(ua)) device = 'Mobile';
  else if (!ua.trim()) device = 'Unknown';
  return { browser, engine, os, device, bot };
}

async function collectBrowserInfo() {
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; saveData?: boolean };
    userAgentData?: { platform?: string };
    getBattery?: () => Promise<{ level: number; charging: boolean }>;
  };
  let gpu = 'Unavailable';
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    }
  } catch {
    gpu = 'Unavailable';
  }
  const storage = await navigator.storage?.estimate?.().catch(() => undefined);
  const canEncode = (type: string) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    return new Promise<boolean>((resolve) => canvas.toBlob((blob) => resolve(!!blob && blob.type === type), type));
  };
  const [webp, avif] = await Promise.all([canEncode('image/webp'), canEncode('image/avif')]);
  const ua = parseUa(navigator.userAgent);
  const battery = await nav.getBattery?.().catch(() => undefined);
  return {
    groups: [
      {
        title: 'Browser',
        items: [
          ['Browser', `${ua.browser.name}${ua.browser.version ? ` ${ua.browser.version}` : ''}`],
          ['Engine', ua.engine.name || 'Unknown'],
          ['Operating system', `${ua.os.name}${ua.os.version ? ` ${ua.os.version}` : ''}`],
          ['Device', ua.device],
          ['Platform', nav.userAgentData?.platform || navigator.platform || 'Unknown'],
          ['Battery', battery ? `${Math.round(100 * battery.level)}%${battery.charging ? ', charging' : ''}` : 'Not available in this browser'],
        ],
      },
      {
        title: 'Screen',
        items: [
          ['Screen', `${screen.width} × ${screen.height}`],
          ['Window', `${innerWidth} × ${innerHeight}`],
          ['Device pixel ratio', String(devicePixelRatio)],
          ['Color depth', `${screen.colorDepth}-bit`],
          ['Color scheme', matchMedia('(prefers-color-scheme: dark)').matches ? 'Dark' : 'Light'],
          ['Reduced motion', matchMedia('(prefers-reduced-motion: reduce)').matches ? 'Yes' : 'No'],
          ['Pointer', matchMedia('(pointer: coarse)').matches ? 'Touch (coarse)' : 'Mouse / trackpad (fine)'],
          ['HDR display', matchMedia('(dynamic-range: high)').matches ? 'Yes' : 'No'],
        ],
      },
      {
        title: 'System',
        items: [
          ['Language', navigator.languages?.join(', ') || navigator.language],
          ['Time zone', Intl.DateTimeFormat().resolvedOptions().timeZone],
          ['CPU threads', String(navigator.hardwareConcurrency ?? 'Unknown')],
          ['Memory (approx.)', nav.deviceMemory ? `${nav.deviceMemory} GB or more` : 'Not reported'],
          ['GPU', gpu],
          ['Storage quota', storage?.quota ? `${formatBytes(storage.usage ?? 0)} used of ${formatBytes(storage.quota)}` : 'Unknown'],
          ['Connection', nav.connection?.effectiveType ? `${nav.connection.effectiveType}${nav.connection.saveData ? ', data saver' : ''}` : 'Not reported'],
          ['Online', navigator.onLine ? 'Yes' : 'No'],
          ['Cookies enabled', navigator.cookieEnabled ? 'Yes' : 'No'],
        ],
      },
    ] as { title: string; items: [string, string][] }[],
    features: [
      ['Web Workers', typeof Worker !== 'undefined'],
      ['OffscreenCanvas', typeof OffscreenCanvas !== 'undefined'],
      ['WebAssembly', typeof WebAssembly !== 'undefined'],
      ['WebGL 2', !!document.createElement('canvas').getContext('webgl2')],
      ['WebGPU', 'gpu' in navigator],
      ['Web Crypto', !!crypto?.subtle],
      ['IndexedDB', typeof indexedDB !== 'undefined'],
      ['Service Worker', 'serviceWorker' in navigator],
      ['File System Access', 'showOpenFilePicker' in window],
      ['Clipboard (async)', !!navigator.clipboard?.write],
      ['Web Share', 'share' in navigator],
      ['WebCodecs', typeof (window as { VideoEncoder?: unknown }).VideoEncoder !== 'undefined'],
      ['Compression Streams', typeof CompressionStream !== 'undefined'],
      ['View Transitions', 'startViewTransition' in document],
      ['WebP encoding', webp],
      ['AVIF encoding', avif],
    ] as [string, boolean][],
  };
}

function BrowserInfo() {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof collectBrowserInfo>> | null>(null);
  useEffect(() => {
    void collectBrowserInfo().then(setInfo);
  }, []);
  useToolStatus(info ? `${info.features.filter((f) => f[1]).length}/${info.features.length} features supported` : 'Reading browser capabilities…');
  const report = info
    ? [
        ...info.groups.flatMap((g) => g.items.map(([k, v]) => `${k}: ${v}`)),
        ...info.features.map(([k, v]) => `${k}: ${v ? 'yes' : 'no'}`),
      ].join('\n')
    : '';
  return (
    <ToolPage wide>
      <div className="flex items-center">
        <p className="text-sm text-secondary">Read directly from this browser. Nothing is sent anywhere.</p>
        <span className="ml-auto">{info && <CopyButton text={report} label="Copy report" />}</span>
      </div>
      {info && (
        <div className="grid gap-4 lg:grid-cols-3">
          {info.groups.map((group) => (
            <section key={group.title} className="card p-5">
              <h2 className="label mb-3">{group.title}</h2>
              <dl className="flex flex-col gap-2 text-sm">
                {group.items.map(([k, v]) => (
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
              {info.features.map(([name, supported]) => (
                <li key={name} className="flex items-center gap-2">
                  {supported ? <Check className="size-4 text-success" aria-label="Supported" /> : <X className="size-4 text-danger" aria-label="Not supported" />}
                  {name}
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </ToolPage>
  );
}

export const developerLiveTools: Record<string, ComponentType> = {
  'keyboard-tester': KeyboardTester,
  'browser-info': BrowserInfo,
};
