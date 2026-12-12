import { useEffect, useMemo, useState } from 'react';
import { Clock, Plus, X } from 'lucide-react';
import { Button, CopyButton, Field, IconButton, Input, SegmentedControl, Select, ToolPage, useToolStatus } from '../shared/kit';
import { dayOfYear, formatInZone, isoWeek, parseTimeInput, relativeFrom, rfc2822, zoneOffset, zonedToUtc } from './time-helpers';

const ALL_ZONES = () => Intl.supportedValuesOf?.('timeZone') ?? ['UTC', 'America/New_York', 'America/Los_Angeles', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];
function zoneOffsetMinutes(zone: string, at: number): number {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(at);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  return Math.round((Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'), get('second')) - 1000 * Math.floor(at / 1000)) / 60000);
}

export function TimeZoneExact() {
  const zones = useMemo(ALL_ZONES, []);
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [primary, setPrimary] = useState(localZone);
  const [dateStr, setDateStr] = useState(() => {
    const d = new Date(); d.setMinutes(0, 0, 0);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00`;
  });
  const [others, setOthers] = useState(() => [...new Set(['UTC', 'America/New_York', 'Europe/London', 'Asia/Kolkata', 'Asia/Tokyo'].filter((z) => z !== localZone))]);
  const [newZone, setNewZone] = useState('Australia/Sydney');
  const at = (() => {
    const m = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m) return NaN;
    const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    const r = utc - 60000 * zoneOffsetMinutes(primary, utc);
    return utc - 60000 * zoneOffsetMinutes(primary, r);
  })();
  const valid = Number.isFinite(at);
  useToolStatus(valid ? `${others.length + 1} zones` : 'Enter a date and time');
  const row = (zone: string, isPrimary: boolean) => {
    const off = valid ? zoneOffsetMinutes(zone, at) : 0;
    const time = valid ? new Intl.DateTimeFormat(undefined, { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(at) : '-';
    const date = valid ? new Intl.DateTimeFormat(undefined, { timeZone: zone, weekday: 'short', month: 'short', day: 'numeric' }).format(at) : '';
    const hour = valid ? Number(new Intl.DateTimeFormat('en-US', { timeZone: zone, hour: 'numeric', hourCycle: 'h23' }).format(at)) : 12;
    const working = hour >= 9 && hour < 18;
    return (
      <li key={zone} className={isPrimary ? 'card card-accent flex items-center gap-4 p-4' : 'card flex items-center gap-4 p-4'}>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{zone.replace(/_/g, ' ')}</p>
          <p className="text-xs text-secondary">UTC{off >= 0 ? '+' : '−'}{String(Math.floor(Math.abs(off) / 60)).padStart(2, '0')}:{String(Math.abs(off) % 60).padStart(2, '0')} · {date}</p>
        </div>
        {!isPrimary && <span className={working ? 'chip chip-on text-2xs' : 'chip text-2xs'}>{working ? 'Working hours' : hour < 7 || hour >= 22 ? 'Night' : 'Off hours'}</span>}
        <span className="font-mono text-[28px] font-bold tabular-nums">{time}</span>
        {!isPrimary && <IconButton icon={X} label={`Remove ${zone}`} size="xs" onClick={() => setOthers((o) => o.filter((z) => z !== zone))} />}
      </li>
    );
  };
  return (
    <ToolPage wide>
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <Field label="Date & time" className="min-w-[220px] flex-1">
          {(id) => <Input id={id} type="datetime-local" value={dateStr} onChange={(e) => setDateStr(e.target.value)} className="h-10 font-mono" />}
        </Field>
        <Field label="In time zone" className="min-w-[240px] flex-1">
          {(id) => (
            <Select id={id} value={primary} onChange={(e) => setPrimary(e.target.value)}>
              {zones.map((z) => <option key={z} value={z}>{z}</option>)}
            </Select>
          )}
        </Field>
        {valid && <CopyButton text={new Date(at).toISOString()} label="Copy UTC ISO" />}
      </div>
      <ul className="flex flex-col gap-3">
        {row(primary, true)}
        {others.filter((z) => z !== primary).map((z) => row(z, false))}
      </ul>
      <div className="flex flex-wrap items-end gap-2">
        <Field label="Add a time zone" className="min-w-[240px]">
          {(id) => (
            <Select id={id} value={newZone} onChange={(e) => setNewZone(e.target.value)}>
              {zones.map((z) => <option key={z} value={z}>{z}</option>)}
            </Select>
          )}
        </Field>
        <Button icon={Plus} onClick={() => !others.includes(newZone) && setOthers((o) => [...o, newZone])}>Add</Button>
      </div>
      <p className="text-xs text-secondary">Daylight-saving rules come from this browser’s time zone database.</p>
    </ToolPage>
  );
}

const FALLBACK_ZONES = ['UTC', 'America/Los_Angeles', 'America/New_York', 'Europe/London', 'Europe/Berlin', 'Asia/Kolkata', 'Asia/Tokyo', 'Australia/Sydney'];
const ALL_TIMEZONES = () => Intl.supportedValuesOf?.('timeZone') ?? FALLBACK_ZONES;
function TimestampRow({ label, value }: { label: string; value: string }) {
  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <span className="w-40 shrink-0 text-xs text-muted">{label}</span>
      <code className="min-w-0 flex-1 truncate font-mono text-sm text-primary">{value}</code>
      <CopyButton iconOnly size="xs" label={`Copy ${label}`} text={value} />
    </li>
  );
}
export function UnixTimestampExact() {
  const [raw, setRaw] = useState(() => String(Math.floor(Date.now() / 1000)));
  const [unit, setUnit] = useState('auto');
  const [now, setNow] = useState(() => Date.now());
  const [zones, setZones] = useState(() => [...new Set([Intl.DateTimeFormat().resolvedOptions().timeZone, ...FALLBACK_ZONES.slice(0, 5)])]);
  const [addZone, setAddZone] = useState('');
  const allZones = useMemo(ALL_TIMEZONES, []);
  const [convert, setConvert] = useState(() => {
    const d = new Date();
    const p = (n: number) => String(n).padStart(2, '0');
    return { local: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`, zone: Intl.DateTimeFormat().resolvedOptions().timeZone };
  });
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id); }, []);
  const parsed = parseTimeInput(raw, unit === 'auto' ? undefined : unit);
  const date = parsed?.date;
  useToolStatus(parsed ? `Interpreted as ${parsed.interpretation}` : { text: 'Unrecognized date or timestamp', tone: 'error' });
  const converted = useMemo(() => {
    const m = convert.local.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/);
    if (!m) return null;
    try { return zonedToUtc(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] ?? 0), convert.zone); }
    catch { return null; }
  }, [convert]);
  return (
    <ToolPage>
      <section className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Input aria-label="Timestamp or date" value={raw} onChange={(e) => setRaw(e.target.value)} className="h-9 min-w-[240px] flex-1 font-mono text-md" placeholder="1700000000, 2026-01-01T00:00:00Z, or now" />
          <SegmentedControl label="Unit" value={unit} onChange={setUnit} options={[{ value: 'auto', label: 'Auto' }, { value: 's', label: 's' }, { value: 'ms', label: 'ms' }, { value: 'us', label: 'µs' }, { value: 'ns', label: 'ns' }]} />
          <Button icon={Clock} onClick={() => setRaw(String(Math.floor(Date.now() / 1000)))}>Now</Button>
        </div>
        <p className="text-xs text-muted">Current Unix time: <span className="font-mono text-secondary tabular-nums">{Math.floor(now / 1000)}</span></p>
      </section>
      {date ? (
        <ul className="divide-y divide-subtle card-flat">
          <TimestampRow label="Unix seconds" value={String(Math.floor(date.getTime() / 1000))} />
          <TimestampRow label="Unix milliseconds" value={String(date.getTime())} />
          <TimestampRow label="ISO 8601 (UTC)" value={date.toISOString()} />
          <TimestampRow label="Local time" value={date.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'long' })} />
          <TimestampRow label="RFC 2822" value={rfc2822(date)} />
          <TimestampRow label="Relative" value={relativeFrom(date, now)} />
          <TimestampRow label="Day of year · ISO week" value={`Day ${dayOfYear(date)} · Week ${isoWeek(date)}`} />
        </ul>
      ) : (
        <p className="rounded-lg border border-danger/25 bg-danger-muted p-3 text-sm text-danger">Couldn’t read that as a date. Try a Unix timestamp (seconds or milliseconds) or an ISO date like 2026-04-01T09:30:00Z.</p>
      )}
      {date && (
        <section>
          <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Time zones</h2>
          <ul className="divide-y divide-subtle rounded-[var(--r-lg)] border border-[var(--edge)]">
            {zones.map((z) => (
              <li key={z} className="flex items-center gap-3 px-3 py-2">
                <span className="w-44 shrink-0 truncate text-sm text-secondary">{z.replace(/_/g, ' ')}</span>
                <span className="w-24 shrink-0 font-mono text-2xs text-muted">{zoneOffset(date, z)}</span>
                <span className="min-w-0 flex-1 truncate text-sm text-primary">{formatInZone(date, z)}</span>
                <IconButton icon={X} label={`Remove ${z}`} size="xs" onClick={() => setZones((prev) => prev.filter((x) => x !== z))} />
              </li>
            ))}
          </ul>
          <div className="mt-2 flex items-center gap-2">
            <Select aria-label="Add time zone" value={addZone} onChange={(e) => setAddZone(e.target.value)} className="w-72">
              <option value="">Add a time zone…</option>
              {allZones.map((z) => <option key={z} value={z}>{z}</option>)}
            </Select>
            <Button icon={Plus} disabled={!addZone} onClick={() => { setZones((prev) => [...new Set([...prev, addZone])]); setAddZone(''); }}>Add</Button>
          </div>
        </section>
      )}
      <section className="card-flat p-3">
        <h2 className="mb-2 text-2xs font-medium tracking-wider text-muted uppercase">Date → timestamp</h2>
        <div className="flex flex-wrap items-end gap-3">
          <Field label="Date & time">{(id) => <Input id={id} type="datetime-local" step={1} value={convert.local} onChange={(e) => setConvert({ ...convert, local: e.target.value })} className="w-60" />}</Field>
          <Field label="In time zone">{(id) => <Select id={id} value={convert.zone} onChange={(e) => setConvert({ ...convert, zone: e.target.value })} className="w-64">{allZones.map((z) => <option key={z} value={z}>{z}</option>)}</Select>}</Field>
        </div>
        {converted && (
          <ul className="mt-3 divide-y divide-subtle rounded-md border border-subtle">
            <TimestampRow label="Unix seconds" value={String(Math.floor(converted.getTime() / 1000))} />
            <TimestampRow label="Unix milliseconds" value={String(converted.getTime())} />
            <TimestampRow label="ISO 8601 (UTC)" value={converted.toISOString()} />
          </ul>
        )}
      </section>
    </ToolPage>
  );
}
