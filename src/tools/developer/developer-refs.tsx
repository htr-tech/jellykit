import { useMemo, useState, type ComponentType } from 'react';
import { Copy, Search } from 'lucide-react';
import { cn, CopyButton, IconButton, Input, SegmentedControl, ToolPage, useToolStatus } from '../shared/kit';
import {
  ASCII_ENTRIES, GIT_ENTRIES, HEADER_ENTRIES, HTTP_STATUS_GROUPS, MIME_TYPES,
} from './refs-data';


function SearchBox({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder: string;
}) {
  return (
    <label className="field flex h-11 min-w-[260px] flex-1 items-center gap-2 rounded-md px-3 shadow-[var(--sh-sm)]">
      <Search className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      <input
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-full flex-1 bg-transparent text-[15px] font-semibold focus:outline-none"
      />
    </label>
  );
}

function Chips({
  options,
  value,
  onChange,
  label,
}: {
  options: string[];
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={value === option}
          onClick={() => onChange(option)}
          className={value === option ? 'chip chip-on' : 'chip'}
        >
          {option}
        </button>
      ))}
    </div>
  );
}


const HEADER_CATS = ['All', 'Request', 'Caching', 'General', 'Response', 'Representation', 'Security', 'CORS', 'Proxy'];

function HttpHeadersRefTool() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HEADER_ENTRIES.filter(
      (h) => (cat === 'All' || h.cat === cat) && (!q || h.name.toLowerCase().includes(q) || h.desc.toLowerCase().includes(q)),
    );
  }, [query, cat]);

  useToolStatus(`${items.length} of ${HEADER_ENTRIES.length} entries`);

  return (
    <ToolPage wide>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} label="Search HTTP headers" placeholder="Search headers, e.g. cache, cors, cookie" />
        <Chips options={HEADER_CATS} value={cat} onChange={setCat} label="Filter by group" />
      </div>
      <ul className="card divide-y-2 divide-[var(--line-soft)] p-2">
        {items.map((h) => (
          <li key={h.name} className="grid gap-x-4 gap-y-1 px-2 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div className="flex items-start gap-2">
              <code className="font-mono text-[13.5px] font-black break-all">{h.name}</code>
              <span className="ml-auto shrink-0 rounded-[3px] border-[1.5px] border-[var(--edge)] px-1 font-mono text-[9.5px] font-black uppercase">
                {h.cat}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <p className="text-[14px]">{h.desc}</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-[4px] bg-[var(--surface-2)] px-2 py-1 font-mono text-[12px]">
                  {h.example}
                </code>
                <CopyButton iconOnly size="xs" text={h.example} />
              </div>
            </div>
          </li>
        ))}
        {!items.length && <li className="p-6 text-center font-bold">Nothing matches “{query}”.</li>}
      </ul>
    </ToolPage>
  );
}


const GIT_CATS = ['All', 'Start', 'Everyday', 'Inspect', 'Branches', 'Rewrite', 'Remote', 'Save work', 'Undo', 'Release', 'Advanced'];

function GitCommandsRefTool() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GIT_ENTRIES.filter(
      (g) => (cat === 'All' || g.cat === cat) && (!q || g.cmd.toLowerCase().includes(q) || g.desc.toLowerCase().includes(q)),
    );
  }, [query, cat]);

  useToolStatus(`${items.length} of ${GIT_ENTRIES.length} entries`);

  return (
    <ToolPage wide>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} label="Search Git commands" placeholder="Search commands, e.g. undo, stash, rebase" />
        <Chips options={GIT_CATS} value={cat} onChange={setCat} label="Filter by group" />
      </div>
      <ul className="card divide-y-2 divide-[var(--line-soft)] p-2">
        {items.map((g) => (
          <li key={g.cmd} className="grid gap-x-4 gap-y-1 px-2 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <div className="flex items-start gap-2">
              <code className="font-mono text-[13.5px] font-black break-all">{g.cmd}</code>
              <span className="ml-auto shrink-0 rounded-[3px] border-[1.5px] border-[var(--edge)] px-1 font-mono text-[9.5px] font-black uppercase">
                {g.cat}
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              <p className="text-[14px]">{g.desc}</p>
              {g.example ? (
                <div className="flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-[4px] bg-[var(--surface-2)] px-2 py-1 font-mono text-[12px]">
                    {g.example}
                  </code>
                  <CopyButton iconOnly size="xs" text={g.example} />
                </div>
              ) : (
                <CopyButton size="sm" text={g.cmd} label="Copy command" />
              )}
            </div>
          </li>
        ))}
        {!items.length && <li className="p-6 text-center font-bold">Nothing matches “{query}”.</li>}
      </ul>
    </ToolPage>
  );
}


function HttpStatusRefTool() {
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HTTP_STATUS_GROUPS.map((g, gi) => ({
      ...g,
      cls: gi + 1,
      items: g.items.filter((it) => (group === 'all' || String(it.code)[0] === group)
        && (!q || String(it.code).startsWith(q) || it.name.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q))),
    })).filter((g) => g.items.length > 0);
  }, [query, group]);

  const total = filtered.reduce((sum, g) => sum + g.items.length, 0);
  useToolStatus(`${total} status codes`);

  return (
    <ToolPage wide>
      <div className="flex flex-wrap items-center gap-3">
        <Input
          aria-label="Search status codes"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search: 404, redirect, rate limit…"
          className="h-10 max-w-sm flex-1 text-[15px]"
          autoFocus
        />
        <SegmentedControl
          label="Class"
          value={group}
          onChange={setGroup}
          options={[{ value: 'all', label: 'All' }, ...[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n}xx` }))]}
        />
      </div>
      {filtered.map((g) => (
        <section key={g.cls} aria-labelledby={`cls-${g.cls}`}>
          <h2 id={`cls-${g.cls}`} className="label mb-2">{g.label}</h2>
          <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {g.items.map((it) => (
              <li key={it.code} className="card flex gap-3 p-4">
                <span
                  className={cn(`flex h-11 w-16 shrink-0 items-center justify-center border border-[var(--edge)] font-mono text-lg font-black text-[#111] ${g.badge}`)}
                >
                  {it.code}
                </span>
                <div className="min-w-0">
                  <p className="font-bold">{it.name}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-secondary">{it.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!total && <p className="text-sm text-secondary">No status codes match “{query}”.</p>}
    </ToolPage>
  );
}


function MimeLookupTool() {
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^\./, '');
    return MIME_TYPES.filter(([ext, mime, desc]) => !q || ext.includes(q) || mime.includes(q) || desc.toLowerCase().includes(q));
  }, [query]);

  useToolStatus(`${items.length} of ${MIME_TYPES.length} types`);

  return (
    <ToolPage>
      <Input
        autoFocus
        spellCheck={false}
        aria-label="Search by extension or MIME type"
        placeholder=".webp, application/json, spreadsheet…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className="w-full h-12 text-[16px]"
      />
      <div className="card flex items-center gap-3 p-4 text-sm">
        <span className="text-secondary">Drop any file here to see its MIME type, detected from its contents, not just the name.</span>
      </div>
      <div className="card overflow-hidden p-0">
        <div className="overflow-auto">
          <table className="w-full border-separate border-spacing-0 text-[13px]">
            <caption className="sr-only">MIME types</caption>
            <thead className="sticky top-0 z-10">
              <tr>
                {['Extension', 'MIME type', 'Description', ''].map((h) => (
                  <th
                    key={h}
                    scope="col"
                    className="border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-[11px] font-bold tracking-wider uppercase"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map(([ext, mime, desc]) => (
                <tr key={ext} className="[&:not(:last-child)>td]:border-b [&>td]:border-[var(--line-soft)]">
                  <td className="px-3 py-1.5 align-top"><span className="font-mono font-bold">{ext}</span></td>
                  <td className="px-3 py-1.5 align-top"><code className="font-mono break-all">{mime}</code></td>
                  <td className="px-3 py-1.5 align-top">{desc}</td>
                  <td className="px-3 py-1.5 align-top">
                    <IconButton icon={Copy} label={`Copy ${mime}`} size="xs" onClick={() => void navigator.clipboard.writeText(mime)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </ToolPage>
  );
}


const ASCII_CATS = ['All', 'Control', 'Letters', 'Symbols', 'Digits'];

function asciiGroup(code: number): string {
  if (code < 32 || code === 127) return 'Control';
  if (code >= 48 && code <= 57) return 'Digits';
  if ((code >= 65 && code <= 90) || (code >= 97 && code <= 122)) return 'Letters';
  return 'Symbols';
}

function AsciiTableTool() {
  const [query, setQuery] = useState('');
  const [cat, setCat] = useState('All');

  const rows = useMemo(() => {
    const raw = query.trim();
    const q = raw.toLowerCase();
    const detail = (r: (typeof ASCII_ENTRIES)[number]) =>
      `dec ${r.code} · ${r.hex.toLowerCase()} · oct ${r.code.toString(8).padStart(3, '0')} · bin ${r.code.toString(2).padStart(8, '0')} · ${r.name.toLowerCase()}`;
    const title = (r: (typeof ASCII_ENTRIES)[number]) => r.code < 32 || r.code === 127 ? r.name : r.code === 32 ? 'Space' : String.fromCharCode(r.code);
    return ASCII_ENTRIES.filter(
      (r) =>
        (cat === 'All' || asciiGroup(r.code) === cat) &&
        (!q || String(r.code).includes(q) || title(r).toLowerCase().includes(q) || detail(r).includes(q) || (q.length === 1 && title(r) === raw)),
    );
  }, [query, cat]);

  useToolStatus(`${rows.length} of ${ASCII_ENTRIES.length} entries`);

  return (
    <ToolPage wide>
      <div className="flex flex-wrap items-center gap-3">
        <SearchBox value={query} onChange={setQuery} label="Search ASCII table" placeholder="Search a character, number or name" />
        <Chips options={ASCII_CATS} value={cat} onChange={setCat} label="Filter by group" />
      </div>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8">
        {rows.map((r) => (
          <li key={r.code} className="card flex flex-col items-center gap-1 p-2 text-center">
            <span className="font-mono text-[13px] font-black">{r.name}</span>
            <span className="font-mono text-[11px]">{r.code} · {r.hex}</span>
            {r.copy && (
              <IconButton
                icon={Copy}
                label="Copy"
                size="xs"
                onClick={() => void navigator.clipboard.writeText(String.fromCharCode(r.code))}
              />
            )}
          </li>
        ))}
      </ul>
    </ToolPage>
  );
}

export const developerRefsLiveTools: Record<string, ComponentType> = {
  'http-headers-reference': () => <HttpHeadersRefTool />,
  'git-commands': () => <GitCommandsRefTool />,
  'http-status': () => <HttpStatusRefTool />,
  'mime-lookup': () => <MimeLookupTool />,
  'ascii-table': () => <AsciiTableTool />,
};
