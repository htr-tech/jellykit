import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, Copy, Download, Upload, RotateCcw, Info } from 'lucide-react';
import { copyText, downloadBlob, downloadText } from '../../lib/utils';
import { subscribePending, takePendingFile } from '../../lib/pending';
import { useToolShell } from '../../components/shell/ToolShell';
import { recordRecentFiles } from '../../lib/recent-files';

export function Panel({ title, right, children, className = '' }: { title?: string; right?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card p-4 md:p-5 ${className}`}>
      {(title || right) && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          {title && <h2 className="text-[15px] font-extrabold tracking-[-0.01em]">{title}</h2>}
          {right && <div className="ms-auto flex flex-wrap items-center gap-2">{right}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="flex items-baseline gap-2">
        <span className="label">{label}</span>
        {hint && <span className="text-[11px] text-[var(--ink-4)]">{hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function TextArea({
  value, onChange, placeholder, rows = 8, mono = true, ariaLabel, readOnly, invalid,
}: {
  value: string;
  onChange?: (v: string) => void;
  placeholder?: string;
  rows?: number;
  mono?: boolean;
  ariaLabel?: string;
  readOnly?: boolean;
  invalid?: boolean;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
      placeholder={placeholder}
      rows={rows}
      readOnly={readOnly}
      aria-label={ariaLabel}
      aria-invalid={invalid || undefined}
      spellCheck={false}
      className={`field w-full resize-y p-3 text-[13.5px] leading-relaxed ${mono ? 'mono' : ''}`}
    />
  );
}

export function TextInput({
  value, onChange, placeholder, type = 'text', mono, ariaLabel, min, max, step, invalid, disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  type?: string;
  mono?: boolean;
  ariaLabel?: string;
  min?: number;
  max?: number;
  step?: number | string;
  invalid?: boolean;
  disabled?: boolean;
}) {
  const [show, setShow] = useState(false);
  const isPassword = type === 'password';
  return (
    <span className="flex items-stretch gap-1.5">
      <input
        type={isPassword && show ? 'text' : type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        spellCheck={false}
        className={`field h-9 min-w-0 flex-1 px-2.5 text-[13.5px] ${mono ? 'mono' : ''}`}
      />
      {isPassword && (
        <button type="button" className="btn btn-secondary btn-sm h-9" onClick={() => setShow((s) => !s)}>
          {show ? 'Hide' : 'Show'}
        </button>
      )}
    </span>
  );
}

export function Select({ value, onChange, options, ariaLabel }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; ariaLabel?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label={ariaLabel} className="field h-9 w-full text-[13.5px] font-semibold">
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

export function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="inline-flex flex-wrap gap-1 rounded-md border border-[var(--edge)] bg-[var(--surface-2)] p-1">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-[6px] px-2.5 py-1 text-[12px] font-bold transition-colors ${value === o.value ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-[var(--ink-2)] hover:bg-[var(--hover)]'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: string; accent?: boolean }) {
  return (
    <div className={`rounded-[var(--r)] border border-[var(--edge)] p-3 ${accent ? 'bg-[color-mix(in_srgb,var(--cat)_18%,var(--surface))]' : 'bg-[var(--surface)]'}`}>
      <p className="label">{label}</p>
      <p className="mt-1 font-mono text-[22px] leading-none font-black tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-[11.5px] text-[var(--ink-3)]">{hint}</p>}
    </div>
  );
}

export function CopyButton({ text, label = 'Copy', small }: { text: string; label?: string; small?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={`btn btn-secondary ${small ? 'btn-sm' : ''}`}
      disabled={!text}
      onClick={async () => {
        const ok = await copyText(text);
        if (ok) { setDone(true); setTimeout(() => setDone(false), 1400); }
      }}
    >
      {done ? <Check className="size-4" /> : <Copy className="size-4" />}
      {done ? 'Copied' : label}
    </button>
  );
}

export function DownloadTextButton({ text, filename, label = 'Download', mime = 'text/plain;charset=utf-8' }: { text: string; filename: string; label?: string; mime?: string }) {
  return (
    <button type="button" className="btn btn-primary" disabled={!text} onClick={() => downloadText(text, filename, mime)}>
      <Download className="size-4" /> {label}
    </button>
  );
}

export function DownloadBlobButton({ blob, filename, label = 'Download' }: { blob: Blob | null; filename: string; label?: string }) {
  return (
    <button type="button" className="btn btn-primary" disabled={!blob} onClick={() => blob && downloadBlob(blob, filename)}>
      <Download className="size-4" /> {label}
    </button>
  );
}

export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-[var(--r)] border border-[var(--edge)] bg-[var(--surface-2)] px-3 py-2 text-[12.5px] leading-snug text-[var(--ink-2)]">
      <Info className="mt-0.5 size-3.5 shrink-0" /> <span>{children}</span>
    </p>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="rounded-[var(--r)] border border-[var(--danger)] bg-[var(--danger-soft)] px-3 py-2 text-[12.5px] font-semibold text-[var(--danger)]">
      {children}
    </p>
  );
}

export function FileDrop({
  accept, multiple, onFiles, label = 'Drop a file here, or click to choose', hint, icon,
}: {
  accept?: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
  label?: string;
  hint?: string;
  icon?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const { tool } = useToolShell();
  const remember = (files: File[]) => { if (tool?.id) void recordRecentFiles(files, tool.id).catch(() => {}); };
  return (
    <div
      className="dropzone cursor-pointer px-5 py-7"
      data-over={over || undefined}
      onClick={() => inputRef.current?.click()}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inputRef.current?.click(); } }}
      role="button"
      tabIndex={0}
      aria-label={label}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const files = Array.from(e.dataTransfer.files || []);
        if (files.length) { const picked = multiple ? files : files.slice(0, 1); remember(picked); onFiles(picked); }
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          if (files.length) { const picked = multiple ? files : files.slice(0, 1); remember(picked); onFiles(picked); }
          e.target.value = '';
        }}
      />
      <span className="dropzone-icon mb-3" aria-hidden="true">{icon || <Upload />}</span>
      <p className="text-[14.5px] font-bold">{label}</p>
      {hint && <p className="mt-1 text-[12.5px] text-[var(--ink-3)]">{hint}</p>}
    </div>
  );
}

export function ResetButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="btn btn-secondary" onClick={onClick}>
      <RotateCcw className="size-4" /> Reset
    </button>
  );
}

let restorePending: File | null = null;

export function usePendingFile(onFile: (file: File) => void) {
  const cb = useRef(onFile);
  cb.current = onFile;
  useEffect(() => {
    let f: File | null = null;
    if (restorePending) {
      f = restorePending;
      restorePending = null;
    } else {
      f = takePendingFile();
    }
    if (f) {
      cb.current(f);
      return () => {
        restorePending = f;
        window.setTimeout(() => {
          if (restorePending === f) restorePending = null;
        }, 0);
      };
    }
    return subscribePending(() => {
      const next = takePendingFile();
      if (next) cb.current(next);
    });
  }, []);
}

export function textStats(text: string) {
  const chars = text.length;
  const charsNoSpaces = text.replace(/\s/g, '').length;
  const words = (text.trim().match(/\S+/g) || []).length;
  const lines = text === '' ? 0 : text.split(/\r\n|\r|\n/).length;
  const sentences = (text.match(/[^.!?]+[.!?]+(\s|$)|[^.!?]+$/g) || []).filter((s) => s.trim().length > 0).length;
  const paragraphs = text.trim() === '' ? 0 : text.trim().split(/\n\s*\n/).filter((p) => p.trim().length > 0).length;
  const bytes = new TextEncoder().encode(text).length;
  return { chars, charsNoSpaces, words, lines, sentences, paragraphs, bytes };
}
