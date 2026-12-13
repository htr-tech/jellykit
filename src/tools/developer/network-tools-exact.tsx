import { useMemo, useState, type ComponentType } from 'react';
import { CopyButton, Field, Input, SegmentedControl, Slider, ToolPage, useToolStatus } from '../shared/kit';


function parseIpv4(s: string): number | null {
  const m = s.trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((v, i) => v > 255 || m[i + 1].length > 1 && m[i + 1].startsWith('0'))) return null;
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}
const fmtIp = (v: number) => [v >>> 24, (v >>> 16) & 255, (v >>> 8) & 255, 255 & v].join('.');
const maskOf = (prefix: number) => prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
function subnetOf(raw: string) {
  const [ipStr, maskStr] = raw.trim().split(/[\s/]+/);
  const ip = parseIpv4(ipStr ?? '');
  if (ip === null) throw Error('Enter an IPv4 address like 192.168.1.10/24.');
  let prefix = 32;
  if (maskStr !== undefined) {
    if (/^\d{1,2}$/.test(maskStr) && Number(maskStr) <= 32) prefix = Number(maskStr);
    else {
      const mask = parseIpv4(maskStr);
      const p = mask === null ? null : ((~mask >>> 0) & (mask + 1)) === 0 ? 32 - Math.log2(mask + 1) : null;
      if (p === null) throw Error('The prefix must be 0–32 or a contiguous mask like 255.255.255.0.');
      prefix = p;
    }
  }
  const mask = maskOf(prefix);
  const network = (ip & mask) >>> 0;
  const broadcast = (network | ~mask >>> 0) >>> 0;
  const total = 2 ** (32 - prefix);
  const x = prefix >= 31;
  const a = ip >>> 24, b = (ip >>> 16) & 255;
  const type = a === 10 || a === 172 && b >= 16 && b < 32 || a === 192 && b === 168 ? 'Private (RFC 1918)'
    : a === 127 ? 'Loopback' : a === 169 && b === 254 ? 'Link-local'
      : a === 100 && b >= 64 && b < 128 ? 'Carrier-grade NAT (RFC 6598)'
        : a >= 224 && a < 240 ? 'Multicast' : a >= 240 ? (ip === 0xffffffff ? 'Broadcast' : 'Reserved')
          : a === 0 ? 'This network'
            : a === 192 && b === 0 && ((ip >>> 8) & 255) === 2 || a === 198 && b === 51 && ((ip >>> 8) & 255) === 100 || a === 203 && b === 0 && ((ip >>> 8) & 255) === 113 ? 'Documentation (TEST-NET)' : 'Public';
  return {
    address: fmtIp(ip), prefix, network: fmtIp(network), broadcast: fmtIp(broadcast),
    mask: fmtIp(mask), wildcard: fmtIp(~mask >>> 0), first: fmtIp(x ? network : network + 1),
    last: fmtIp(x ? broadcast : broadcast - 1), total, usable: prefix === 32 ? 1 : prefix === 31 ? 2 : total - 2,
    type, className: a < 128 ? 'A' : a < 192 ? 'B' : a < 224 ? 'C' : a < 240 ? 'D (multicast)' : 'E (reserved)',
    binary: [ip >>> 24, (ip >>> 16) & 255, (ip >>> 8) & 255, 255 & ip].map((n) => n.toString(2).padStart(8, '0')).join('.'),
  };
}
function fmtIpv6(v: bigint, compress = true) {
  const groups = Array.from({ length: 8 }, (_, i) => Number((v >> BigInt((7 - i) * 16)) & 65535n).toString(16));
  if (!compress) return groups.map((g) => g.padStart(4, '0')).join(':');
  let best = -1, bestLen = 0;
  for (let i = 0; i < 8;) {
    if (groups[i] !== '0') { i++; continue; }
    let j = i; while (j < 8 && groups[j] === '0') j++;
    if (j - i > bestLen && j - i >= 2) { best = i; bestLen = j - i; }
    i = j;
  }
  return best < 0 ? groups.join(':') : `${groups.slice(0, best).join(':')}::${groups.slice(best + bestLen).join(':')}`;
}
function parseIpv6(raw: string): bigint | null {
  const t = raw.trim().replace(/^\[|\]$/g, '').split('%')[0];
  const ipv4 = t.match(/(\d+\.\d+\.\d+\.\d+)$/);
  let s = t;
  if (ipv4) {
    const v = parseIpv4(ipv4[1]);
    if (v === null) return null;
    s = `${s.slice(0, -ipv4[1].length)}${(v >>> 16).toString(16)}:${(65535 & v).toString(16)}`;
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length === 2 && halves[1] ? halves[1].split(':') : [];
  const missing = 8 - left.length - right.length;
  if (halves.length === 1 && missing !== 0 || missing < +(halves.length === 2)) return null;
  const groups = [...left, ...Array(halves.length === 2 ? missing : 0).fill('0'), ...right];
  if (groups.length !== 8 || groups.some((g) => !/^[0-9a-f]{1,4}$/i.test(g))) return null;
  return groups.reduce((acc, g) => (acc << 16n) | BigInt(parseInt(g, 16)), 0n);
}
function splitSubnets(raw: string, prefix: number, max = 256) {
  const base = subnetOf(raw);
  if (prefix < base.prefix || prefix > 32) throw Error(`Choose a prefix between /${base.prefix} and /32.`);
  const count = 2 ** (prefix - base.prefix), step = 2 ** (32 - prefix), start = parseIpv4(base.network)!;
  return Array.from({ length: Math.min(count, max) }, (_, i) => `${fmtIp(start + i * step)}/${prefix}`);
}
function rangeToCidr(first: string, last: string) {
  let a = parseIpv4(first), b = parseIpv4(last);
  if (a === null || b === null) throw Error('Enter two IPv4 addresses.');
  if (a > b) throw Error('The start address must come before the end.');
  const out: string[] = [];
  while (a <= b) {
    let prefix = 32;
    while (prefix > 0) {
      const mask = maskOf(prefix - 1), size = 2 ** (32 - (prefix - 1));
      if (((a & mask) >>> 0) !== a || a + size - 1 > b) break;
      prefix--;
    }
    out.push(`${fmtIp(a)}/${prefix}`);
    a += 2 ** (32 - prefix);
    if (a > 0xffffffff) break;
  }
  return out;
}
function ipv6Info(raw: string) {
  const [addr, prefixStr] = raw.trim().split('/');
  const v = parseIpv6(addr);
  if (v === null) throw Error('Enter an IPv6 address like 2001:db8::1/64.');
  const prefix = prefixStr === undefined ? 128 : Number(prefixStr);
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 128) throw Error('The prefix must be 0–128.');
  const hostBits = BigInt(128 - prefix);
  const mask = (1n << 128n) - 1n ^ ((1n << hostBits) - 1n);
  const net = v & mask;
  const last = net | ((1n << hostBits) - 1n);
  const reverse = fmtIpv6(v, false).replace(/:/g, '').split('').reverse().join('.');
  const top = Number(v >> 112n);
  const type = v === 0n ? 'Unspecified' : v === 1n ? 'Loopback' : v >> 32n === 65535n ? 'IPv4-mapped'
    : (top & 65472) === 65152 ? 'Link-local' : (top & 65024) === 64512 ? 'Unique local (private)'
      : (top & 65280) === 65280 ? 'Multicast' : top === 8193 && Number((v >> 96n) & 65535n) === 3512 ? 'Documentation'
        : (top & 57344) === 8192 ? 'Global unicast' : 'Reserved';
  return {
    address: fmtIpv6(v), expanded: fmtIpv6(v, false), prefix, network: `${fmtIpv6(net)}/${prefix}`,
    first: fmtIpv6(net), last: fmtIpv6(last), total: hostBits > 60n ? `2^${hostBits}` : (1n << hostBits).toLocaleString(),
    type, reverse: `${reverse}.ip6.arpa`,
  };
}
function convertIp(raw: string) {
  const t = raw.trim();
  const ip = parseIpv4(t);
  const dotted = ip !== null ? fmtIp(ip) : (() => {
    const n = /^0x[0-9a-f]{1,8}$/i.test(t) ? parseInt(t, 16) : /^\d{1,10}$/.test(t) ? Number(t) : NaN;
    return Number.isFinite(n) && n >= 0 && n <= 0xffffffff ? fmtIp(n >>> 0) : null;
  })();
  const v = parseIpv4(dotted ?? t);
  if (v === null) throw Error('Enter an IPv4 address like 8.8.8.8.');
  return {
    dotted: fmtIp(v), decimal: String(v), hex: `0x${v.toString(16).padStart(8, '0').toUpperCase()}`,
    binary: v.toString(2).padStart(32, '0').replace(/(.{8})(?!$)/g, '$1.'),
    mapped: `::ffff:${fmtIp(v)}`, reverse: `${fmtIp(v).split('.').reverse().join('.')}.in-addr.arpa`,
  };
}
function tryEval<T>(fn: () => T) { try { return { value: fn(), error: null as string | null }; } catch (e) { return { value: null as T | null, error: (e as Error).message }; } }
function Rows({ rows }: { rows: Array<[string, string, string?]> }) {
  return (
    <dl className="grid grid-cols-1 divide-y-2 divide-[var(--line-soft)]">
      {rows.map(([label, value, copy]) => (
        <div key={label} className="flex items-center gap-3 py-1.5">
          <dt className="w-40 shrink-0 text-sm text-secondary">{label}</dt>
          <dd className="min-w-0 flex-1 font-mono text-sm font-semibold break-all">{value}</dd>
          {copy !== undefined && <CopyButton text={copy} iconOnly label={`Copy ${label}`} size="xs" />}
        </div>
      ))}
    </dl>
  );
}

function NetworkTools({ mode }: { mode?: string }) {
  const [tab, setTab] = useState(mode && ['subnet', 'split', 'range', 'ipv6', 'convert'].includes(mode) ? mode : 'subnet');
  const [cidr, setCidr] = useState('192.168.1.10/24');
  const [newPrefix, setNewPrefix] = useState(26);
  const [first, setFirst] = useState('10.0.0.5');
  const [last, setLast] = useState('10.0.0.40');
  const [v6, setV6] = useState('2001:db8:85a3::8a2e:370:7334/64');
  const [ip, setIp] = useState('8.8.8.8');
  const sub = useMemo(() => tryEval(() => subnetOf(cidr)), [cidr]);
  const split = useMemo(() => tryEval(() => splitSubnets(cidr, Math.max(newPrefix, sub.value?.prefix ?? 0))), [cidr, newPrefix, sub.value?.prefix]);
  const range = useMemo(() => tryEval(() => rangeToCidr(first, last)), [first, last]);
  const six = useMemo(() => tryEval(() => ipv6Info(v6)), [v6]);
  const conv = useMemo(() => tryEval(() => convertIp(ip)), [ip]);
  const err = (tab === 'subnet' || tab === 'split') ? sub.error : tab === 'range' ? range.error : tab === 'ipv6' ? six.error : conv.error;
  useToolStatus(err ? { text: err, tone: 'error' } : tab === 'subnet' && sub.value ? `${sub.value.network}/${sub.value.prefix} · ${sub.value.usable.toLocaleString()} usable hosts` : '');
  return (
    <ToolPage>
      <SegmentedControl label="Tool" value={tab} onChange={setTab} className="flex-wrap" options={[{ value: 'subnet', label: 'Subnet' }, { value: 'split', label: 'Split' }, { value: 'range', label: 'Range → CIDR' }, { value: 'ipv6', label: 'IPv6' }, { value: 'convert', label: 'Convert IP' }]} />
      {(tab === 'subnet' || tab === 'split') && <Field label="IPv4 address with prefix or mask" hint="e.g. 10.0.0.0/8, 172.16.5.4 255.255.240.0">{(id) => <Input id={id} value={cidr} onChange={(e) => setCidr(e.target.value)} className="font-mono text-base" />}</Field>}
      {err && <p className="text-sm font-semibold text-danger">{err}</p>}
      {tab === 'subnet' && sub.value && (
        <section className="card p-4">
          <Rows rows={[
            ['Network', `${sub.value.network}/${sub.value.prefix}`, `${sub.value.network}/${sub.value.prefix}`],
            ['Netmask', sub.value.mask, sub.value.mask],
            ['Wildcard', sub.value.wildcard, sub.value.wildcard],
            ['Broadcast', sub.value.broadcast, sub.value.broadcast],
            ['Usable range', `${sub.value.first}: ${sub.value.last}`, `${sub.value.first}-${sub.value.last}`],
            ['Usable hosts', sub.value.usable.toLocaleString()],
            ['Total addresses', sub.value.total.toLocaleString()],
            ['Type', sub.value.type],
            ['Class', sub.value.className],
            ['Binary', sub.value.binary],
          ]} />
        </section>
      )}
      {tab === 'split' && sub.value && split.value && (
        <section className="card flex flex-col gap-3 p-4">
          <Slider label="New prefix" min={sub.value.prefix} max={32} value={Math.max(newPrefix, sub.value.prefix)} onChange={setNewPrefix} format={(v) => `/${v} · ${2 ** (v - sub.value!.prefix)} subnets`} />
          <div className="flex items-center justify-between">
            <span className="label">Subnets{split.value.length >= 256 ? ' (first 256)' : ''}</span>
            <CopyButton text={split.value.join('\n')} />
          </div>
          <ol className="grid grid-cols-2 gap-1 font-mono text-sm sm:grid-cols-3">{split.value.map((s) => <li key={s}>{s}</li>)}</ol>
        </section>
      )}
      {tab === 'range' && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <Field label="First address">{(id) => <Input id={id} value={first} onChange={(e) => setFirst(e.target.value)} className="font-mono" />}</Field>
            <Field label="Last address">{(id) => <Input id={id} value={last} onChange={(e) => setLast(e.target.value)} className="font-mono" />}</Field>
          </div>
          {range.value && (
            <section className="card flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between">
                <span className="label">{range.value.length} CIDR block{range.value.length === 1 ? '' : 's'}</span>
                <CopyButton text={range.value.join('\n')} />
              </div>
              <ul className="font-mono text-sm">{range.value.map((s) => <li key={s}>{s}</li>)}</ul>
            </section>
          )}
        </>
      )}
      {tab === 'ipv6' && (
        <>
          <Field label="IPv6 address (optionally /prefix)">{(id) => <Input id={id} value={v6} onChange={(e) => setV6(e.target.value)} className="font-mono" />}</Field>
          {six.value && <section className="card p-4"><Rows rows={[
            ['Compressed', six.value.address, six.value.address], ['Expanded', six.value.expanded, six.value.expanded],
            ['Network', six.value.network, six.value.network], ['First', six.value.first], ['Last', six.value.last],
            ['Addresses', six.value.total], ['Type', six.value.type], ['Reverse DNS', six.value.reverse, six.value.reverse],
          ]} /></section>}
        </>
      )}
      {tab === 'convert' && (
        <>
          <Field label="IPv4 address, decimal or hex" hint="8.8.8.8 · 134744072 · 0x08080808">{(id) => <Input id={id} value={ip} onChange={(e) => setIp(e.target.value)} className="font-mono" />}</Field>
          {conv.value && <section className="card p-4"><Rows rows={Object.entries({
            'Dotted decimal': conv.value.dotted, Integer: conv.value.decimal, Hex: conv.value.hex, Binary: conv.value.binary,
            'IPv4-mapped IPv6': conv.value.mapped, 'Reverse DNS': conv.value.reverse,
          }).map(([k, v]) => [k, v, v])} /></section>}
        </>
      )}
      <p className="text-xs text-secondary">Pure arithmetic in your browser, no lookups, no DNS, no network requests.</p>
    </ToolPage>
  );
}

export const networkToolsExact: Record<string, ComponentType> = {
  'subnet-calculator': () => <NetworkTools mode="subnet" />,
  'cidr-splitter': () => <NetworkTools mode="split" />,
  'ip-range-to-cidr': () => <NetworkTools mode="range" />,
  'ipv6-calculator': () => <NetworkTools mode="ipv6" />,
  'ip-converter': () => <NetworkTools mode="convert" />,
};
