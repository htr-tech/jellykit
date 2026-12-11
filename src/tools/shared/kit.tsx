import {
  createContext,
  forwardRef,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type DragEvent as ReactDragEvent,
  type CSSProperties,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowDownToLine, Check, ChevronDown, ChevronRight, Copy, Download, Eraser, FolderOpen, Info, Loader2, OctagonAlert, SlidersHorizontal, Upload, X, type LucideIcon } from 'lucide-react';
import { useToolShell, type ToolStatusTone } from '../../components/shell/ToolShell';

export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function useIsDesktop(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia('(min-width: 768px)');
      mq.addEventListener('change', cb);
      return () => mq.removeEventListener('change', cb);
    },
    () => window.matchMedia('(min-width: 768px)').matches,
    () => true,
  );
}

export function ToolActions({ children }: { children: ReactNode }) {
  const { actionsSlotRef } = useToolShell();
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setSlot(actionsSlotRef?.current ?? null);
  }, [actionsSlotRef]);
  return slot ? createPortal(children, slot) : null;
}

export function useToolStatus(value: string | { text: string; tone?: ToolStatusTone } | null | undefined) {
  const { setStatus } = useToolShell();
  const text = value == null ? '' : typeof value === 'string' ? value : value.text;
  const tone: ToolStatusTone = value == null ? 'idle' : typeof value === 'string' ? 'idle' : value.tone ?? 'idle';
  useEffect(() => {
    setStatus(text, tone);
  }, [setStatus, text, tone]);
}

export async function copyImageBlob(blob: Blob): Promise<boolean> {
  try {
    if (typeof ClipboardItem === 'undefined') return false;
    const png = blob.type === 'image/png' ? blob : await (async (b: Blob) => {
      const bmp = await createImageBitmap(b);
      const c = document.createElement('canvas');
      c.width = bmp.width; c.height = bmp.height;
      c.getContext('2d')?.drawImage(bmp, 0, 0);
      bmp.close();
      return new Promise<Blob>((resolve, reject) => c.toBlob((r) => r ? resolve(r) : reject(Error('encode')), 'image/png'));
    })(blob);
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    return true;
  } catch { return false; }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }
}

let toastContainer: HTMLDivElement | null = null;
let toastSeq = 0;
export function toast(message: string, tone: 'info' | 'error' | 'success' = 'success', duration = 2200) {
  const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const icon =
    tone === 'error'
      ? '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-octagon-alert lucide-alert-octagon size-4 text-[var(--coral)]" aria-hidden="true"><path d="M12 16h.01"></path><path d="M12 8v4"></path><path d="M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z"></path></svg>'
      : tone === 'info'
        ? '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-info size-4 text-[var(--yellow)]" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 16v-4"></path><path d="M12 8h.01"></path></svg>'
        : '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-circle-check lucide-check-circle-2 size-4 text-[var(--mint)]" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="m16 9-5.5 5.5L8 12"></path></svg>';
  if (!toastContainer || !toastContainer.isConnected) {
    toastContainer = document.createElement('div');
    toastContainer.setAttribute('aria-live', 'polite');
    toastContainer.setAttribute('aria-atomic', 'false');
    toastContainer.className = 'pointer-events-none fixed bottom-10 left-1/2 z-[200] flex -translate-x-1/2 flex-col items-center gap-2 max-md:bottom-20';
    document.body.appendChild(toastContainer);
  }
  const msg = document.createElement('div');
  msg.setAttribute('role', 'status');
  msg.className = 'anim-rise flex items-center gap-2 rounded-md border border-[var(--edge)] bg-[var(--ink)] px-4 py-2.5 text-[13px] font-semibold text-[var(--paper)] shadow-[4px_4px_0_var(--cat)]';
  msg.innerHTML = `${icon}${esc(message)}`;
  toastContainer.appendChild(msg);
  while (toastContainer.children.length > 3) toastContainer.firstElementChild?.remove();
  const id = ++toastSeq;
  setTimeout(() => { if (msg.parentElement === toastContainer) msg.remove(); void id; }, duration);
}


const BUTTON_BASE =
  'inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap transition-[background,color,box-shadow,filter,transform] duration-[var(--dur-fast)] ease-[var(--ease)] disabled:pointer-events-none disabled:opacity-40';
const BUTTON_SIZE: Record<string, string> = {
  xs: 'h-6 px-2 text-2xs gap-1 rounded-md',
  toolbar: 'h-7 px-2 text-xs gap-1 rounded-md',
  sm: 'h-8 px-3 text-[13px] gap-1.5 rounded-md',
  md: 'h-9 px-4 text-sm gap-2 rounded-md',
  lg: 'h-11 px-5 text-[15px] gap-2 rounded-md',
};
const BUTTON_VARIANT: Record<string, string> = {
  secondary: 'tactile',
  primary: 'tactile-primary',
  ghost: 'font-semibold text-primary hover:bg-hover active:bg-active',
  accent: 'tactile bg-[var(--cat)] text-[#111]',
  danger: 'tactile border-[var(--danger)] text-danger',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'secondary' | 'primary' | 'ghost' | 'accent' | 'danger';
  size?: 'xs' | 'toolbar' | 'sm' | 'md' | 'lg';
  icon?: LucideIcon;
  loading?: boolean;
  shortcut?: string;
}

export function Button({
  variant = 'secondary',
  size = 'sm',
  icon: Icon,
  className,
  children,
  loading,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cn(BUTTON_BASE, BUTTON_SIZE[size], BUTTON_VARIANT[variant], className)}
      {...rest}
    >
      {loading
        ? <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
        : Icon && <Icon className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
      {children}
    </button>
  );
}

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'ghost' | 'secondary' | 'primary';
  active?: boolean;
  shortcut?: string;
}

export function IconButton({ icon: Icon, label, size = 'sm', variant = 'ghost', active, shortcut, className, ...rest }: IconButtonProps) {
  const dims = size === 'xs' ? 'size-7' : size === 'md' ? 'size-10' : 'size-8';
  return (
    <button
      type="button"
      aria-label={label}
      aria-keyshortcuts={shortcut}
      title={label}
      className={cn(
        BUTTON_BASE,
        dims,
        'rounded-md',
        variant === 'ghost'
          ? active
            ? 'bg-[var(--ink)] text-[var(--paper)] hover:opacity-90'
            : 'text-primary hover:bg-hover active:bg-active'
          : variant === 'primary'
            ? 'tactile-primary'
            : 'tactile',
        active && variant !== 'ghost' && 'bg-[var(--ink)] text-[var(--paper)]',
        className,
      )}
      {...rest}
    >
      <Icon className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />
    </button>
  );
}

export function CopyButton({
  text,
  label = 'Copy',
  iconOnly = false,
  size = 'sm',
  variant = 'secondary',
  disabled,
  className,
  icon,
}: {
  text: string | (() => string);
  label?: string;
  iconOnly?: boolean;
  size?: 'xs' | 'sm' | 'md';
  variant?: 'secondary' | 'primary' | 'ghost';
  disabled?: boolean;
  className?: string;
  icon?: typeof Copy;
}) {
  const [copied, setCopied] = useState(false);
  const onClick = async () => {
    const ok = await copyText(typeof text === 'function' ? text() : text);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
      toast('Copied to clipboard');
    } else {
      toast('Clipboard access was blocked by the browser', 'error');
    }
  };
  const Icon = copied ? Check : icon ?? Copy;
  if (iconOnly) {
    return <IconButton icon={Icon} label={label} onClick={onClick} size={size} disabled={disabled} className={className} />;
  }
  return (
    <Button icon={Icon} onClick={onClick} size={size} variant={variant} disabled={disabled} className={className}>
      {label}
    </Button>
  );
}


const fieldBase =
  'field rounded-md px-2.5 text-[13px] text-primary placeholder:text-[var(--ink-4)] disabled:opacity-50';

function fieldSize(cls: string | undefined, fallback: string | null = 'h-9') {
  const extra = cls ?? '';
  return cn(
    !/(^|\s)(w-|min-w-|flex-1)/.test(extra) && 'w-full',
    fallback && !/(^|\s)h-/.test(extra) && fallback,
    extra,
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...rest }, ref) {
    return <input ref={ref} className={cn(fieldBase, fieldSize(className))} spellCheck={false} {...rest} />;
  },
);

export const Textarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { mono?: boolean }
>(function Textarea({ className, mono, ...rest }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(fieldBase, 'resize-none px-3 py-2 leading-relaxed', mono && 'font-mono text-[12.5px]', fieldSize(className, null))}
      spellCheck={false}
      {...rest}
    />
  );
});

function Label({ children, htmlFor, className }: { children: ReactNode; htmlFor?: string; className?: string }) {
  return (
    <label htmlFor={htmlFor} className={cn('text-xs font-semibold text-primary', className)}>
      {children}
    </label>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  className,
  ...rest
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label?: ReactNode;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'checked' | 'onChange'>) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-primary select-none', className)}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 cursor-pointer accent-[var(--ink)]"
        {...rest}
      />
      {label}
    </label>
  );
}

export function ColorInput({
  value,
  onChange,
  label,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
}) {
  const id = useId();
  const safe = /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
  return (
    <div className={cn('flex items-center gap-2', className)}>
      <input
        id={id}
        type="color"
        aria-label={label}
        className="swatch-input size-9 shrink-0"
        value={safe}
        onChange={(e) => onChange(e.target.value)}
      />
      <Input
        aria-label={`${label} hex value`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="font-mono text-xs uppercase"
        maxLength={9}
      />
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
  inline,
}: {
  label: ReactNode;
  hint?: ReactNode;
  children: ReactNode | ((id: string) => ReactNode);
  className?: string;
  inline?: boolean;
}) {
  const id = useId();
  return (
    <div className={cn(inline ? 'flex items-center justify-between gap-3' : 'flex flex-col gap-1', className)}>
      <Label htmlFor={id}>{label}</Label>
      {typeof children === 'function' ? children(id) : children}
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  className,
  ...rest
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: ReactNode;
  className?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max' | 'step'>) {
  return (
    <div className={cn('relative', className)}>
      <input
        type="number"
        inputMode="decimal"
        className={cn(fieldBase, 'h-9 w-full tabular-nums', Boolean(suffix) && 'pr-8')}
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const next = e.target.valueAsNumber;
          if (!Number.isNaN(next)) onChange(next);
        }}
        {...rest}
      />
      {suffix && (
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-2xs font-semibold text-muted">
          {suffix}
        </span>
      )}
    </div>
  );
}

export function SegmentedControl<T extends string | number>({
  value,
  onChange,
  options,
  className,
  size = 'sm',
  label,
}: {
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: ReactNode; disabled?: boolean; title?: string }>;
  className?: string;
  size?: 'xs' | 'sm';
  label?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn('inline-flex rounded-md border border-[var(--edge)] bg-[var(--field)] p-[2px]', className)}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          disabled={option.disabled}
          title={option.title}
          onClick={() => onChange(option.value)}
          className={cn(
            'flex-1 rounded-[3px] px-2.5 font-semibold whitespace-nowrap transition-[color,background] duration-[var(--dur-fast)] disabled:opacity-35',
            size === 'xs' ? 'h-6 text-2xs' : 'h-7 text-xs',
            value === option.value ? 'bg-[var(--ink)] text-[var(--paper)]' : 'text-primary hover:bg-hover',
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn('relative', className)}>
      <select
        className={cn(fieldBase, 'h-9 w-full appearance-none py-0 pl-2.5 pr-7 font-medium [&_option]:bg-[var(--surface)]')}
        {...rest}
      >
        {children}
      </select>
      <ChevronDown
        className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2 text-primary"
        strokeWidth={2.5}
        aria-hidden="true"
      />
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  onCommit,
  defaultValue,
  format,
  disabled,
  className,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  onCommit?: (value: number) => void;
  defaultValue?: number;
  format?: (value: number) => string;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const pct = ((value - min) / (max - min)) * 100;
  const zero = min < 0 && max > 0 ? ((0 - min) / (max - min)) * 100 : 0;
  const [from, to] = pct < zero ? [pct, zero] : [zero, pct];
  const reset = () => {
    if (defaultValue !== undefined) {
      onChange(defaultValue);
      onCommit?.(defaultValue);
    }
  };
  return (
    <div className={cn('flex flex-col gap-0.5', disabled && 'opacity-50', className)}>
      <div className="flex items-center justify-between">
        <label
          htmlFor={id}
          className="cursor-default text-xs font-semibold text-primary select-none"
          onDoubleClick={reset}
          title={defaultValue !== undefined ? 'Double-click to reset' : undefined}
        >
          {label}
        </label>
        <span className="font-mono text-xs font-bold text-primary tabular-nums">
          {format ? format(value) : value}
        </span>
      </div>
      <input
        id={id}
        type="range"
        className="range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        style={{ '--from': `${from}%`, '--to': `${to}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => onCommit?.(Number(e.currentTarget.value))}
        onKeyUp={(e) => onCommit?.(Number(e.currentTarget.value))}
        onDoubleClick={reset}
      />
    </div>
  );
}

export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={cn('flex cursor-pointer items-center justify-between gap-3 text-sm font-medium text-primary select-none', disabled && 'opacity-50', className)}>
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-md border border-[var(--edge)] transition-[background] duration-[var(--dur)]',
          checked ? 'bg-[var(--cat)]' : 'bg-[var(--field)]',
        )}
      >
        <span
          className={cn(
            'absolute top-[2px] left-[2px] size-4 rounded-[3px] border border-[var(--edge)] transition-transform duration-[var(--dur)] ease-[var(--ease)]',
            checked ? 'translate-x-[19px] bg-[var(--ink)]' : 'bg-[var(--surface)]',
          )}
        />
      </button>
    </label>
  );
}


export function ToolLayout({
  children,
  panel,
  panelTitle = 'Options',
  rail,
  panelWidth = 288,
  className,
  workspaceClassName,
  mobilePanelLabel,
}: {
  children: ReactNode;
  panel?: ReactNode;
  panelTitle?: string;
  rail?: ReactNode;
  panelWidth?: number;
  className?: string;
  workspaceClassName?: string;
  mobilePanelLabel?: ReactNode;
}) {
  const isDesktop = useIsDesktop();
  const [open, setOpen] = useState(false);
  if (isDesktop) {
    return (
      <div className={cn('flex min-h-0 flex-1', className)}>
        {rail && (
          <nav
            aria-label="Tools"
            className="flex w-14 shrink-0 flex-col items-center gap-1 overflow-y-auto border-r-2 border-[var(--edge)] bg-[var(--surface)] py-2"
          >
            {rail}
          </nav>
        )}
        <div className={cn('relative min-w-0 flex-1 overflow-auto', workspaceClassName)}>{children}</div>
        {panel && (
          <aside
            aria-label={panelTitle}
            className="shrink-0 overflow-y-auto border-l border-[var(--edge)] bg-[var(--surface)]"
            style={{ width: panelWidth }}
          >
            {panel}
          </aside>
        )}
      </div>
    );
  }
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <div className={cn('relative min-h-0 flex-1 overflow-auto', workspaceClassName)}>{children}</div>
      {(rail || panel) && (
        <div className="relative z-10 flex h-16 shrink-0 items-center gap-1 border-t border-[var(--edge)] bg-[var(--surface)] px-2 pb-[env(safe-area-inset-bottom)]">
          {rail && (
            <nav aria-label="Tools" className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
              {rail}
            </nav>
          )}
          {panel && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className={cn('tactile flex h-10 items-center gap-2 rounded-md px-4 text-sm', !rail && 'mx-auto')}
            >
              <SlidersHorizontal className="size-4" strokeWidth={2.5} aria-hidden="true" />
              {mobilePanelLabel ?? panelTitle}
            </button>
          )}
        </div>
      )}
      {panel && (
        <BottomSheet open={open} onClose={() => setOpen(false)} title={panelTitle}>
          {panel}
        </BottomSheet>
      )}
    </div>
  );
}

export function BottomSheet({
  open,
  onClose,
  title,
  children,
  className,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      style={{ borderBottomWidth: 0 }}
      className={cn('glass-floating anim-sheet m-0 mt-auto max-h-[80vh] w-full max-w-none rounded-t-xl border-b-0 p-0 text-primary open:flex open:flex-col', className)}
    >
      {open && (
        <>
          <div className="relative flex h-12 shrink-0 items-center justify-between border-b border-[var(--edge)] pe-2 ps-5">
            <span aria-hidden="true" className="absolute top-1.5 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-[var(--ink)]" />
            <span className="text-sm font-black uppercase">{title}</span>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-2 text-muted hover:text-primary">
              <X className="size-4" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-auto pb-[env(safe-area-inset-bottom)]">{children}</div>
        </>
      )}
    </dialog>
  );
}

export function ToolPage({
  children,
  className,
  wide,
  center,
}: {
  children: ReactNode;
  className?: string;
  wide?: boolean;
  center?: boolean;
}) {
  if (center) return <div className={cn('flex h-full flex-col items-center justify-center gap-3 p-6', className)}>{children}</div>;
  return (
    <div className="h-full overflow-y-auto">
      <div
        className={cn(
          'mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8',
          wide ? 'max-w-6xl' : 'max-w-4xl',
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

export function Badge({
  children,
  tone = 'default',
  className,
}: {
  children: ReactNode;
  tone?: 'default' | 'accent' | 'success' | 'warning' | 'danger';
  className?: string;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-5 items-center rounded-[3px] border-[1.5px] px-1.5 font-mono text-[10px] font-bold tracking-wide uppercase',
        {
          default: 'border-[var(--edge)] bg-[var(--surface)] text-primary',
          accent: 'border-[var(--edge)] bg-[var(--cat)] text-[#111]',
          success: 'border-[var(--success)] text-success',
          warning: 'border-[var(--warning)] text-warning',
          danger: 'border-[var(--danger)] text-danger',
        }[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Divider({ vertical, className }: { vertical?: boolean; className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(vertical ? 'mx-1 h-5 w-0.5 bg-[var(--line-mid)]' : 'h-0.5 w-full bg-[var(--line-soft)]', className)}
    />
  );
}

export function KeyValue({ k, v, mono }: { k: ReactNode; v: ReactNode; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[minmax(90px,38%)_1fr] gap-3 border-b border-subtle py-1.5 text-sm last:border-b-0">
      <dt className="truncate text-muted">{k}</dt>
      <dd className={cn('min-w-0 break-words text-primary', mono && 'font-mono text-xs')}>{v}</dd>
    </div>
  );
}

export function PanelSection({
  title,
  children,
  actions,
  collapsible,
  defaultOpen = true,
  className,
}: {
  title?: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={cn('border-b border-[var(--edge)] px-4 py-4 last:border-b-0', className)}>
      {title && (
        <div className={cn('flex items-center justify-between', open && 'mb-3')}>
          {collapsible ? (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setOpen(!open)}
              className="label -ml-1 flex items-center gap-1 rounded px-1 hover:bg-hover"
            >
              <ChevronRight className={cn('size-3.5 transition-transform', open && 'rotate-90')} strokeWidth={3} aria-hidden="true" />
              {title}
            </button>
          ) : (
            <h3 className="label">{title}</h3>
          )}
          {actions && <div className="flex items-center gap-1">{actions}</div>}
        </div>
      )}
      {open && <div className="flex flex-col gap-2.5">{children}</div>}
    </section>
  );
}

export function Stat({ label, value, sub, className }: { label: ReactNode; value: ReactNode; sub?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-0.5', className)}>
      <span className="label">{label}</span>
      <span className="truncate font-mono text-[16px] font-bold text-primary tabular-nums">{value}</span>
      {sub && <span className="text-2xs text-muted">{sub}</span>}
    </div>
  );
}


export function sanitizeFilename(input: string, fallback = 'file'): string {
  let name = String(input ?? '')
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[\\/:*?"<>|]/g, '-')
    .replace(/^\.+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!name || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(name.replace(/\.[^.]*$/, ''))) name = fallback;
  if (name.length > 180) {
    const dot = name.lastIndexOf('.');
    const ext = dot > 0 && name.length - dot <= 10 ? name.slice(dot) : '';
    name = name.slice(0, 180 - ext.length) + ext;
  }
  return name;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeFilename(filename, 'download');
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function formatBytes(bytes: number, digits = 1): string {
  if (!Number.isFinite(bytes)) return '-';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let n = 0;
  let v = bytes;
  while (v >= 1024 && n < units.length - 1) {
    v /= 1024;
    n++;
  }
  return `${v.toFixed(v >= 100 ? 0 : digits)} ${units[n]}`;
}

export function formatPercent(value: number, digits = 1): string {
  return Number.isFinite(value) ? `${(100 * value).toFixed(digits)}%` : '-';
}

export function useDebounced<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

export function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function baseName(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8') {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function useIsMac(): boolean {
  return useSyncExternalStore(
    () => () => undefined,
    () => /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent),
    () => true,
  );
}

const MAC_KEYS: Record<string, string> = { mod: '⌘', shift: '⇧', alt: '⌥', ctrl: '⌃', enter: '↵', esc: 'Esc', backspace: '⌫', delete: '⌦', up: '↑', down: '↓', left: '←', right: '→' };
const PC_KEYS: Record<string, string> = { mod: 'Ctrl', shift: 'Shift', alt: 'Alt', ctrl: 'Ctrl', enter: 'Enter', esc: 'Esc', backspace: 'Backspace', delete: 'Del', up: '↑', down: '↓', left: '←', right: '→' };

export function formatShortcut(combo: string, mac: boolean): string[] {
  return combo.split('+').map((k) => (mac ? MAC_KEYS : PC_KEYS)[k] ?? (k.length === 1 ? k.toUpperCase() : k[0].toUpperCase() + k.slice(1)));
}

export function Kbd({ combo, className }: { combo: string; className?: string }) {
  const keys = formatShortcut(combo, useIsMac());
  return (
    <span className={cn('inline-flex items-center gap-0.5', className)} aria-label={keys.join(' ')}>
      {keys.map((key, i) => (
        <kbd
          key={i}
          className="min-w-[20px] rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--surface)] px-1 text-center font-mono text-[10.5px] leading-[16px] font-bold text-primary shadow-[1.5px_1.5px_0_var(--shadow-color)]"
        >
          {key}
        </kbd>
      ))}
    </span>
  );
}

export function filesFromClipboardEvent(event: ClipboardEvent): File[] {
  const items = event.clipboardData?.items;
  if (!items) return [];
  const files: File[] = [];
  for (const item of Array.from(items)) {
    if (item.kind !== 'file') continue;
    const file = item.getAsFile();
    if (file) {
      const name = file.name && file.name !== 'image.png' ? file.name : `pasted-${Date.now()}.${file.type.split('/')[1] || 'bin'}`;
      files.push(new File([file], name, { type: file.type, lastModified: Date.now() }));
    }
  }
  return files;
}

export async function readTextFile(file: File): Promise<string | null> {
  const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  if (bytes.includes(0)) {
    toast(`“${file.name}” looks like a binary file, not text`, 'error', 3200);
    return null;
  }
  return file.text();
}

export interface PathedFile {
  file: File;
  path: string;
}

async function walkEntry(entry: FileSystemEntry, prefix: string, out: PathedFile[]): Promise<void> {
  if (entry.isFile) {
    const fileEntry = entry as FileSystemFileEntry;
    const file = await new Promise<File>((resolve, reject) => fileEntry.file(resolve, reject));
    out.push({ file, path: prefix + entry.name });
  } else if (entry.isDirectory) {
    const reader = (entry as FileSystemDirectoryEntry).createReader();
    for (;;) {
      const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
      if (!batch.length) break;
      for (const child of batch) await walkEntry(child, `${prefix}${entry.name}/`, out);
    }
  }
}

export async function filesFromDataTransfer(dt: DataTransfer): Promise<PathedFile[]> {
  const entries = Array.from(dt.items ?? [])
    .map((item) => item.webkitGetAsEntry?.() ?? null)
    .filter((entry): entry is FileSystemEntry => entry !== null);
  if (!entries.length) return Array.from(dt.files).map((file) => ({ file, path: file.name }));
  const out: PathedFile[] = [];
  for (const entry of entries) await walkEntry(entry, '', out);
  return out;
}

export function filesFromInput(list: FileList | null): PathedFile[] {
  return Array.from(list ?? []).map((file) => ({ file, path: file.webkitRelativePath || file.name }));
}

export function useFilePicker({ accept, multiple, onFiles }: { accept?: string; multiple?: boolean; onFiles: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const open = useCallback(() => ref.current?.click(), []);
  const input = (
    <input
      ref={ref}
      type="file"
      className="hidden"
      accept={accept}
      multiple={multiple}
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = '';
        if (files.length) onFiles(files);
      }}
    />
  );
  return { open, input };
}

function hasDraggedFiles(event: ReactDragEvent | DragEvent): boolean {
  return Array.from(event.dataTransfer?.types ?? []).includes('Files');
}

export function useDropTarget<T>(onDrop: (files: File[]) => void, enabled = true, onPathed?: (files: PathedFile[]) => void) {
  const [over, setOver] = useState(false);
  const depth = useRef(0);
  const handlers = enabled
    ? {
        onDragEnter: (event: ReactDragEvent) => {
          if (!hasDraggedFiles(event)) return;
          event.preventDefault();
          depth.current++;
          setOver(true);
        },
        onDragOver: (event: ReactDragEvent) => {
          if (!hasDraggedFiles(event)) return;
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
        },
        onDragLeave: () => {
          depth.current = Math.max(0, depth.current - 1);
          if (depth.current === 0) setOver(false);
        },
        onDrop: (event: ReactDragEvent) => {
          if (!hasDraggedFiles(event)) return;
          event.preventDefault();
          depth.current = 0;
          setOver(false);
          if (onPathed) {
            void filesFromDataTransfer(event.dataTransfer!).then((pathed) => pathed.length && onPathed(pathed));
            return;
          }
          const files = Array.from(event.dataTransfer!.files);
          if (files.length) onDrop(files);
        },
      }
    : {};
  return { over, handlers, setOver };
}

export function usePasteFiles(onFiles: (files: File[]) => void, enabled = true, onText?: (text: string) => void) {
  const filesRef = useRef(onFiles);
  filesRef.current = onFiles;
  const textRef = useRef(onText);
  textRef.current = onText;
  useEffect(() => {
    if (!enabled) return;
    const handler = (event: ClipboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      const files = filesFromClipboardEvent(event);
      if (files.length) {
        event.preventDefault();
        filesRef.current(files);
        return;
      }
      const text = event.clipboardData?.getData('text/plain');
      if (text && textRef.current) {
        event.preventDefault();
        textRef.current(text);
      }
    };
    window.addEventListener('paste', handler);
    return () => window.removeEventListener('paste', handler);
  }, [enabled]);
}

export function FileDropZone({
  onFiles,
  onPathed,
  folders,
  accept,
  multiple,
  title = 'Drop a file here',
  hint,
  icon: Icon = Upload,
  className,
  children,
  compact,
  paste = true,
  chooseLabel,
}: {
  onFiles: (files: File[]) => void;
  onPathed?: (files: PathedFile[]) => void;
  folders?: boolean;
  accept?: string;
  multiple?: boolean;
  title?: string;
  hint?: ReactNode;
  icon?: LucideIcon;
  className?: string;
  children?: ReactNode;
  compact?: boolean;
  paste?: boolean;
  chooseLabel?: string;
}) {
  const handleFiles = (files: File[]) => onFiles(files);
  const handlePathed = onPathed ?? (folders ? (pathed: PathedFile[]) => onFiles(pathed.map((p) => p.file)) : undefined);
  const { open, input } = useFilePicker({ accept, multiple, onFiles: handleFiles });
  const folderRef = useRef<HTMLInputElement>(null);
  const { over, handlers } = useDropTarget(handleFiles, true, handlePathed);
  usePasteFiles(handleFiles, paste);
  return (
    <div {...handlers} data-over={over || undefined} className={cn('dropzone', compact ? 'gap-3 px-5 py-8' : 'gap-5 px-6 py-12 md:py-16', className)}>
      {input}
      {folders && (
        <input
          ref={folderRef}
          type="file"
          className="hidden"
          multiple
          {...({ webkitdirectory: '' } as Record<string, string>)}
          onChange={(e) => {
            const pathed = filesFromInput(e.target.files);
            if (pathed.length) handlePathed?.(pathed);
            e.target.value = '';
          }}
        />
      )}
      <span className="dropzone-icon" aria-hidden="true">
        {over ? <ArrowDownToLine strokeWidth={2.25} /> : <Icon strokeWidth={2} />}
      </span>
      <div className="flex flex-col gap-2">
        <p className={cn('font-bold tracking-tight', compact ? 'text-[18px]' : 'text-[26px] leading-none md:text-[32px]')}>
          {over ? 'Drop to open' : title}
        </p>
        {hint && <p className="mx-auto max-w-md text-[14px] text-secondary">{hint}</p>}
      </div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button type="button" onClick={open} className="btn btn-primary btn-lg">
          {chooseLabel ?? `Choose ${multiple ? 'files' : 'file'}`}
        </button>
        {folders && (
          <button type="button" onClick={() => folderRef.current?.click()} className="btn btn-secondary btn-lg">
            Choose folder
          </button>
        )}
        {paste && !compact && (
          <span className="flex items-center gap-1.5 text-xs text-secondary max-md:hidden">
            or paste <Kbd combo="mod+v" />
          </span>
        )}
      </div>
      {children}
      <p className="local-note">Your files stay on this device</p>
    </div>
  );
}

export function Pane({
  title,
  meta,
  actions,
  children,
  className,
  onOpenFile,
  accept,
  onClear,
}: {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  onOpenFile?: (text: string, file?: File) => void;
  accept?: string;
  onClear?: () => void;
}) {
  const { open, input } = useFilePicker({
    accept,
    onFiles: async (files) => {
      const text = await readTextFile(files[0]);
      if (text !== null) onOpenFile?.(text, files[0]);
    },
  });
  return (
    <section className={cn('flex min-h-0 min-w-0 flex-col overflow-hidden card-flat', className)}>
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-[var(--edge)] pr-1.5 pl-3">
        <h2 className="label text-primary">{title}</h2>
        {meta && <span className="truncate font-mono text-[11px] font-semibold text-secondary tabular-nums">{meta}</span>}
        <div className="ml-auto flex items-center gap-0.5">
          {actions}
          {onOpenFile && (
            <>
              {input}
              <IconButton icon={FolderOpen} label="Open file" size="xs" onClick={open} />
            </>
          )}
          {onClear && <IconButton icon={X} label="Clear" size="xs" onClick={onClear} />}
        </div>
      </header>
      {children}
    </section>
  );
}

export function PlainTextArea({
  value,
  onChange,
  placeholder,
  label,
  readOnly,
  className,
  wrap = true,
  onDropText,
}: {
  value: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  label?: string;
  readOnly?: boolean;
  className?: string;
  wrap?: boolean;
  onDropText?: (text: string, file?: File) => void;
}) {
  return (
    <textarea
      aria-label={label}
      value={value}
      readOnly={readOnly}
      placeholder={placeholder}
      spellCheck={false}
      wrap={wrap ? 'soft' : 'off'}
      onChange={(e) => onChange?.(e.target.value)}
      onDragOver={(e) => onDropText && e.dataTransfer.types.includes('Files') && e.preventDefault()}
      onDrop={async (e) => {
        const file = e.dataTransfer.files[0];
        if (file && onDropText) {
          e.preventDefault();
          const text = await readTextFile(file);
          if (text !== null) onDropText(text, file);
        }
      }}
      className={cn(
        'min-h-0 w-full flex-1 resize-none rounded-b-[var(--r-lg)] bg-inset px-3 py-2.5 font-mono text-[13px] leading-relaxed text-primary placeholder:text-[var(--ink-4)] focus:outline-none focus-visible:shadow-[inset_0_0_0_3px_var(--focus)]',
        !wrap && 'whitespace-pre',
        className,
      )}
    />
  );
}

const CODE_CLS = 'font-mono text-[12.5px] leading-[20px] whitespace-pre [tab-size:2]';
const SQL_KEYWORDS = new Set(`select from where and or not in is null as on join left right inner outer full cross natural using group by order having limit offset
  insert into values update set delete create table view index drop alter add column primary key foreign references unique default
  distinct union all except intersect case when then else end exists between like ilike asc desc with recursive returning
  begin commit rollback transaction if replace temporary temp truncate grant revoke cascade constraint check over partition window
  rows range preceding following unbounded current row fetch first next only top true false any some lateral materialized
  database schema trigger procedure function returns language declare execute exec do loop while for each before after instead of
  int integer bigint smallint decimal numeric real float double precision varchar char text boolean bool date time timestamp interval
  json jsonb uuid serial bigserial blob clob`.split(/\s+/).filter(Boolean));
const SYN_KEY = 'text-[var(--syn-key)]', SYN_STR = 'text-[var(--syn-string)]', SYN_NUM = 'text-[var(--syn-number)]', SYN_KW = 'text-[var(--syn-keyword)]', SYN_CMT = 'text-[var(--syn-comment)] italic';

function tokenizeSql(src: string): Array<{ type: string; value: string }> {
  const out: Array<{ type: string; value: string }> = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i], two = src.slice(i, i + 2);
    let j = i;
    if (/\s/.test(ch)) { while (j < src.length && /\s/.test(src[j])) j++; out.push({ type: 'ws', value: src.slice(i, j) }); }
    else if (two === '--' || ch === '#') { while (j < src.length && src[j] !== '\n') j++; out.push({ type: 'comment', value: src.slice(i, j) }); }
    else if (two === '/*') { const e = src.indexOf('*/', i + 2); j = e < 0 ? src.length : e + 2; out.push({ type: 'comment', value: src.slice(i, j) }); }
    else if (ch === "'" || ch === '"' || ch === '`') {
      j = i + 1;
      while (j < src.length) {
        if (src[j] === ch) { if (src[j + 1] === ch) j += 2; else { j++; break; } }
        else if (src[j] === '\\' && ch === "'") j += 2;
        else j++;
      }
      out.push({ type: ch === "'" ? 'string' : 'ident', value: src.slice(i, j) });
    } else if (ch === '[') { const e = src.indexOf(']', i); j = e < 0 ? src.length : e + 1; out.push({ type: 'ident', value: src.slice(i, j) }); }
    else if (/\d/.test(ch) || (ch === '.' && /\d/.test(src[i + 1] ?? ''))) {
      while (j < src.length && /[\d.eE_xXa-fA-F]/.test(src[j])) j++;
      out.push({ type: 'number', value: src.slice(i, j) });
    } else if (/[A-Za-z_\u00c0-\uffff]/.test(ch)) {
      while (j < src.length && /[\w$\u00c0-\uffff]/.test(src[j])) j++;
      const word = src.slice(i, j);
      let k = j; while (k < src.length && src[k] === ' ') k++;
      out.push({ type: SQL_KEYWORDS.has(word.toLowerCase()) ? 'keyword' : src[k] === '(' ? 'function' : 'word', value: word });
    } else if (('$' === ch || ':' === ch || '@' === ch || '?' === ch) && /[\w?]/.test(src[i + 1] ?? '')) {
      j = i + 1; while (j < src.length && /\w/.test(src[j])) j++;
      out.push({ type: 'param', value: src.slice(i, j) });
    } else if (ch === '?') { out.push({ type: 'param', value: '?' }); j = i + 1; }
    else { out.push({ type: 'punct', value: ch }); j = i + 1; }
    i = j;
  }
  return out;
}
export function minifySql(src: string) {
  const toks = tokenizeSql(src).filter((t) => t.type !== 'comment');
  let out = '';
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i];
    if (tok.type === 'ws') {
      const prev = out[out.length - 1], next = toks[i + 1]?.value[0];
      if (!prev || !next || prev === ' ' || /[(),;=<>+\-*/]/.test(prev) || /[(),;=<>+\-*/]/.test(next)) continue;
      out += ' ';
    } else out += tok.value;
  }
  return out.trim();
}
const JSON_HL = /("(?:[^"\\\n]|\\.)*")(\s*:)?|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)|\b(true|false|null)\b|([{}[\],])/g;
const YAML_HL = /^(\s*)(- )?([^:#\n]+?:)(?=\s|$)|(#.*)$/gm;
export function highlightCode(src: string, language: string): ReactNode {
  if (src.length > 250000 || language === 'plain') return src;
  const parts: ReactNode[] = [];
  let k = 0;
  if (language === 'json') {
    let last = 0;
    for (const m of src.matchAll(JSON_HL)) {
      const idx = m.index;
      if (idx > last) parts.push(src.slice(last, idx));
      if (m[1]) { parts.push(<span key={k++} className={m[2] ? SYN_KEY : SYN_STR}>{m[1]}</span>); if (m[2]) parts.push(m[2]); }
      else if (m[3]) parts.push(<span key={k++} className={SYN_NUM}>{m[3]}</span>);
      else if (m[4]) parts.push(<span key={k++} className={SYN_KW}>{m[4]}</span>);
      else if (m[5]) parts.push(<span key={k++} className="text-muted">{m[5]}</span>);
      last = idx + m[0].length;
    }
    if (last < src.length) parts.push(src.slice(last));
    return parts;
  }
  if (language === 'sql') {
    return tokenizeSql(src).map((tok, i) => {
      switch (tok.type) {
        case 'keyword': return <span key={i} className={SYN_KW}>{tok.value}</span>;
        case 'string': return <span key={i} className={SYN_STR}>{tok.value}</span>;
        case 'number': case 'param': return <span key={i} className={SYN_NUM}>{tok.value}</span>;
        case 'comment': return <span key={i} className={SYN_CMT}>{tok.value}</span>;
        case 'function': return <span key={i} className="text-[var(--syn-fn)]">{tok.value}</span>;
        case 'ident': return <span key={i} className={SYN_KEY}>{tok.value}</span>;
        default: return tok.value;
      }
    });
  }
  if (language === 'yaml') {
    let last = 0;
    for (const m of src.matchAll(YAML_HL)) {
      const idx = m.index;
      if (idx > last) parts.push(src.slice(last, idx));
      if (m[4]) parts.push(<span key={k++} className={SYN_CMT}>{m[4]}</span>);
      else { parts.push((m[1] ?? '') + (m[2] ?? '')); parts.push(<span key={k++} className={SYN_KEY}>{m[3]}</span>); }
      last = idx + m[0].length;
    }
    if (last < src.length) parts.push(src.slice(last));
    return parts;
  }
  return src;
}

export function CodeEditor({
  value,
  onChange,
  label,
  placeholder,
  readOnly,
  className,
  language = 'plain',
  lineNumbers = true,
}: {
  value: string;
  onChange?: (value: string) => void;
  label?: string;
  placeholder?: string;
  readOnly?: boolean;
  className?: string;
  language?: string;
  lineNumbers?: boolean;
}) {
  const preRef = useRef<HTMLPreElement>(null);
  const lineCount = Math.max(1, value.split('\n').length);
  return (
    <div className={cn('relative flex min-h-0 overflow-hidden bg-inset', className)}>
      {lineNumbers && (
        <div
          aria-hidden="true"
          className="w-11 shrink-0 overflow-hidden border-r border-subtle bg-panel py-2 pr-2 text-right font-mono text-[11px] leading-[20px] text-disabled select-none"
        >
          {Array.from({ length: lineCount }, (_, i) => <div key={i}>{i + 1}</div>)}
        </div>
      )}
      <div className="relative min-w-0 flex-1">
        <pre
          ref={preRef}
          aria-hidden="true"
          className={cn(CODE_CLS, 'pointer-events-none absolute inset-0 overflow-hidden px-3 py-2 text-primary')}
        >
          {highlightCode(value, language)}
          {'\n'}
        </pre>
        <textarea
          aria-label={label}
          placeholder={placeholder}
          readOnly={readOnly}
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          wrap="off"
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          onScroll={(e) => { if (preRef.current) { preRef.current.scrollTop = e.currentTarget.scrollTop; preRef.current.scrollLeft = e.currentTarget.scrollLeft; } }}
          className={cn(CODE_CLS, 'absolute inset-0 size-full resize-none overflow-auto bg-transparent px-3 py-2 text-transparent caret-[var(--text-primary)] placeholder:text-muted focus:outline-none selection:bg-accent/30 selection:text-transparent')}
        />
      </div>
    </div>
  );
}

export function useTextHandoff(initial: { text?: string; files?: File[] } | null | undefined, setText: (text: string, file?: File) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (!done.current && initial) {
      done.current = true;
      if (initial.text !== undefined) setText(initial.text);
      else if (initial.files?.[0]) {
        void readTextFile(initial.files[0]).then((text) => text !== null && setText(text, initial.files![0]));
      }
    }
  }, [initial]);
}

export function TransformLayout({
  input,
  setInput,
  output,
  options,
  inputLabel = 'Input',
  outputLabel = 'Output',
  inputMeta,
  outputMeta,
  placeholder = 'Type, paste or drop a text file',
  downloadName,
  mono = true,
  outputNode,
  below,
}: {
  input: string;
  setInput: (value: string) => void;
  output: string;
  options?: ReactNode;
  inputLabel?: string;
  outputLabel?: string;
  inputMeta?: ReactNode;
  outputMeta?: ReactNode;
  placeholder?: string;
  downloadName?: string;
  mono?: boolean;
  outputNode?: ReactNode;
  below?: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col gap-3 p-3 md:p-4">
      {options && <div className="flex shrink-0 flex-wrap items-end gap-3">{options}</div>}
      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
        <Pane title={inputLabel} meta={inputMeta} onOpenFile={(text) => setInput(text)} onClear={() => setInput('')} className="min-h-[220px]">
          <PlainTextArea label={inputLabel} value={input} onChange={setInput} placeholder={placeholder} onDropText={(text) => setInput(text)} className={cn(!mono && 'font-sans text-[14px]')} />
        </Pane>
        <Pane
          title={outputLabel}
          meta={outputMeta}
          className="min-h-[220px]"
          actions={
            <>
              <CopyButton iconOnly size="xs" text={output} disabled={!output} label={`Copy ${outputLabel.toLowerCase()}`} />
              {downloadName && <IconButton icon={Download} label="Download" size="xs" disabled={!output} onClick={() => downloadText(output, downloadName)} />}
            </>
          }
        >
          {outputNode ?? <PlainTextArea label={outputLabel} value={output} readOnly className={cn(!mono && 'font-sans text-[14px]')} />}
        </Pane>
      </div>
      {below}
    </div>
  );
}

export function MiniTable({
  columns,
  rows,
  numeric = [],
  caption,
  className,
  maxHeight = 420,
  onRowClick,
  selected,
}: {
  columns: ReactNode[];
  rows: ReactNode[][];
  numeric?: number[];
  caption?: string;
  className?: string;
  maxHeight?: number;
  onRowClick?: (row: number) => void;
  selected?: number;
}) {
  return (
    <div className={cn('card overflow-hidden p-0', className)}>
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="w-full border-separate border-spacing-0 text-[13px]">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="sticky top-0 z-10">
            <tr>
              {columns.map((col, i) => (
                <th key={i} scope="col" className={cn('border-b border-[var(--edge)] bg-[var(--surface)] px-3 py-2 text-left font-mono text-[11px] font-bold tracking-wider uppercase', numeric.includes(i) && 'text-right')}>
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, r) => (
              <tr key={r} onClick={onRowClick ? () => onRowClick(r) : undefined} className={cn('[&:not(:last-child)>td]:border-b [&>td]:border-[var(--line-soft)]', onRowClick && 'cursor-pointer hover:bg-[var(--hover)]', selected === r && 'bg-[var(--cat-soft)]')}>
                {row.map((cell, c) => (
                  <td key={c} className={cn('px-3 py-1.5 align-top', numeric.includes(c) && 'text-right font-mono tabular-nums')}>
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function Tabs({
  value,
  onChange,
  items,
  label,
  className,
  noBorder,
}: {
  value: string;
  onChange: (value: string) => void;
  items: Array<{ value: string; label: ReactNode; badge?: ReactNode }>;
  label?: string;
  className?: string;
  noBorder?: boolean;
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  return (
    <div role="tablist" aria-label={label} className={cn('flex items-center gap-4 overflow-x-auto', !noBorder && 'border-b border-[var(--edge)]', className)}>
      {items.map((item, i) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            role="tab"
            type="button"
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(item.value)}
            onKeyDown={(event) => {
              let next = -1;
              if (event.key === 'ArrowRight') next = (i + 1) % items.length;
              if (event.key === 'ArrowLeft') next = (i - 1 + items.length) % items.length;
              if (event.key === 'Home') next = 0;
              if (event.key === 'End') next = items.length - 1;
              if (next >= 0) {
                event.preventDefault();
                refs.current[next]?.focus();
                onChange(items[next].value);
              }
            }}
            className={cn(
              'relative flex h-11 shrink-0 items-center gap-1.5 text-[13px] font-bold whitespace-nowrap transition-colors duration-[var(--dur-fast)]',
              active ? 'text-primary' : 'text-muted hover:text-primary',
            )}
          >
            {item.label}
            {item.badge}
            {active && <span className="anim-fade absolute inset-x-0 bottom-0 h-1 bg-[var(--ink)]" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );
}

export function Dialog({
  open,
  onClose,
  title,
  children,
  footer,
  className,
  labelledBy,
  position = 'center',
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  className?: string;
  labelledBy?: string;
  position?: 'center' | 'top';
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      aria-label={labelledBy || typeof title !== 'string' ? undefined : title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === ref.current) onClose();
      }}
      className={cn(
        'glass-floating anim-pop m-auto max-h-[85vh] w-[min(92vw,520px)] overflow-hidden rounded-xl p-0 text-primary open:flex open:flex-col',
        position === 'top' && 'mt-[12vh]',
        className,
      )}
    >
      {open && (
        <>
          {title && (
            <header className="flex h-14 shrink-0 items-center justify-between border-b border-[var(--edge)] pe-2.5 ps-5">
              <h2 className="text-[17px] font-black tracking-tight uppercase">{title}</h2>
              <button type="button" onClick={onClose} aria-label="Close" className="rounded-md p-1.5 text-primary hover:bg-hover">
                <X className="size-5" strokeWidth={2.5} aria-hidden="true" />
              </button>
            </header>
          )}
          <div className="min-h-0 flex-1 overflow-auto">{children}</div>
          {footer && (
            <footer className="flex shrink-0 items-center justify-end gap-2 border-t border-[var(--edge)] bg-[var(--surface-2)] px-5 py-3">
              {footer}
            </footer>
          )}
        </>
      )}
    </dialog>
  );
}

export function ErrorNotice({
  error,
  onDismiss,
  onRetry,
  className,
  compact,
}: {
  error: { title: string; reason?: string; action?: string };
  onDismiss?: () => void;
  onRetry?: () => void;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      role="alert"
      className={cn(
        'flex gap-3 rounded-[var(--r-lg)] border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-[4px_4px_0_var(--danger)]',
        className,
      )}
    >
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--coral)] text-[#111]"
        aria-hidden="true"
      >
        <OctagonAlert className="size-4" strokeWidth={2.5} />
      </span>
      <div className="min-w-0 flex-1">
        <p className={cn('font-black tracking-tight text-primary uppercase', compact ? 'text-sm' : 'text-[15px]')}>{error.title}</p>
        <p className={cn('mt-1 text-sm text-secondary', compact && 'text-xs')}>{error.reason}</p>
        <p className={cn('mt-1 text-sm font-medium text-primary', compact && 'text-xs')}>{error.action}</p>
        {onRetry && (
          <Button size="sm" className="mt-3" onClick={onRetry}>
            Try again
          </Button>
        )}
      </div>
      {onDismiss && (
        <button type="button" onClick={onDismiss} aria-label="Dismiss" className="self-start rounded p-1 text-primary hover:bg-hover">
          <X className="size-4" strokeWidth={2.5} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function Notice({
  tone = 'info',
  children,
  title,
  className,
}: {
  tone?: 'info' | 'warning';
  children?: ReactNode;
  title?: ReactNode;
  className?: string;
}) {
  const Icon = tone === 'warning' ? AlertTriangle : Info;
  return (
    <div
      role={tone === 'warning' ? 'status' : undefined}
      className={cn(
        'flex gap-2.5 rounded-[var(--r)] border-2 p-3 text-[13px] leading-relaxed',
        tone === 'warning'
          ? 'border-[var(--edge)] bg-[color-mix(in_srgb,var(--yellow)_35%,var(--surface))] text-primary'
          : 'border-[var(--edge)] bg-[var(--surface)] text-primary',
        className,
      )}
    >
      <Icon className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />
      <div className="min-w-0">
        {title && <p className="mb-0.5 font-bold text-primary">{title}</p>}
        {children}
      </div>
    </div>
  );
}

export function ProgressBar({
  value,
  className,
  label,
}: {
  value: number | null;
  className?: string;
  label?: string;
}) {
  const percent = value === null ? null : Math.round(100 * Math.min(1, Math.max(0, value)));
  return (
    <div
      role="progressbar"
      aria-label={label ?? 'Progress'}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent ?? undefined}
      className={cn(
        'relative h-3.5 w-full overflow-hidden rounded-[3px] border border-[var(--edge)] bg-[var(--field)]',
        className,
      )}
    >
      <div
        className={cn(
          'stripes absolute inset-y-0 left-0 border-r-2 border-[var(--edge)] bg-[var(--cat)] transition-[width] duration-150',
          percent === null && 'w-1/3 animate-pulse',
        )}
        style={percent === null ? undefined : { width: `${percent}%` }}
      />
    </div>
  );
}

export function ProgressCard({
  title,
  progress,
  onCancel,
  className,
}: {
  title: ReactNode;
  progress?: { label?: string; done?: number; total?: number } | null;
  onCancel?: () => void;
  className?: string;
}) {
  const total = progress?.total ?? 0;
  const fraction = progress && total > 0 ? (progress.done ?? 0) / total : null;
  return (
    <div className={cn('card w-full max-w-sm p-4', className)} aria-live="polite">
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <span className="text-sm font-black tracking-tight text-primary uppercase">{title}</span>
        {fraction !== null && (
          <span className="font-mono text-sm font-bold text-primary tabular-nums">{Math.round(100 * fraction)}%</span>
        )}
      </div>
      <ProgressBar value={fraction} label={typeof title === 'string' ? title : undefined} />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="truncate text-xs font-medium text-secondary">
          {progress?.label ?? (progress && total > 1 ? `${progress.done} / ${total}` : 'Working…')}
        </span>
        {onCancel && (
          <Button size="xs" variant="ghost" icon={X} onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}

export function SignaturePad({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: (blob: Blob, ratio: number) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [mode, setMode] = useState<'draw' | 'type'>('draw');
  const [color, setColor] = useState('#1a2b6d');
  const [text, setText] = useState('');
  const [empty, setEmpty] = useState(true);
  const lastPoint = useRef<{ x: number; y: number } | null>(null);

  const clear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
  };

  useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = window.devicePixelRatio || 1;
      canvas.width = canvas.clientWidth * dpr;
      canvas.height = canvas.clientHeight * dpr;
      if (mode === 'type' && text) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const size = 0.42 * canvas.height;
          ctx.font = `italic ${size}px "Snell Roundhand", "Segoe Script", "Brush Script MT", "Bradley Hand", cursive`;
          ctx.fillStyle = color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(text, canvas.width / 2, canvas.height / 2, 0.92 * canvas.width);
          setEmpty(false);
          return;
        }
      }
      setEmpty(true);
    });
  }, [open]);

  useEffect(() => {
    if (mode !== 'type') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!text) {
      setEmpty(true);
      return;
    }
    const size = 0.42 * canvas.height;
    ctx.font = `italic ${size}px "Snell Roundhand", "Segoe Script", "Brush Script MT", "Bradley Hand", cursive`;
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, canvas.width / 2, canvas.height / 2, 0.92 * canvas.width);
    setEmpty(false);
  }, [text, color, mode]);

  const pointFromEvent = (event: { clientX: number; clientY: number }) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    return { x: (event.clientX - rect.left) * dpr, y: (event.clientY - rect.top) * dpr };
  };

  const submit = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { data, width, height } = canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height);
    let minX = width;
    let minY = height;
    let maxX = 0;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (data[(y * width + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX <= minX || maxY <= minY) return;
    const outW = maxX - minX + 12;
    const outH = maxY - minY + 12;
    const out = document.createElement('canvas');
    out.width = outW;
    out.height = outH;
    out.getContext('2d')?.drawImage(canvas, minX - 6, minY - 6, outW, outH, 0, 0, outW, outH);
    const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, 'image/png'));
    if (blob) onDone(blob, outW / outH);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add signature"
      className="w-[min(94vw,560px)]"
      footer={
        <>
          <Button
            variant="ghost"
            icon={Eraser}
            onClick={() => {
              clear();
              setText('');
            }}
            className="mr-auto"
          >
            Clear
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" disabled={empty} onClick={submit}>
            Place signature
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center gap-3">
          <SegmentedControl
            label="Signature mode"
            value={mode}
            onChange={(value) => {
              setMode(value);
              clear();
            }}
            options={[
              { value: 'draw', label: 'Draw' },
              { value: 'type', label: 'Type' },
            ]}
          />
          <ColorInput label="Ink color" value={color} onChange={setColor} className="w-40" />
        </div>
        {mode === 'type' && (
          <Input
            aria-label="Type your name"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Type your name"
            autoFocus
          />
        )}
        <canvas
          ref={canvasRef}
          className="h-44 w-full touch-none rounded-md border border-default bg-white"
          aria-label="Signature drawing area"
          onPointerDown={(event) => {
            if (mode !== 'draw') return;
            event.currentTarget.setPointerCapture(event.pointerId);
            lastPoint.current = pointFromEvent(event);
          }}
          onPointerMove={(event) => {
            if (mode !== 'draw' || !lastPoint.current) return;
            const point = pointFromEvent(event);
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (!ctx) return;
            const dpr = window.devicePixelRatio || 1;
            ctx.strokeStyle = color;
            ctx.lineWidth = 2.6 * dpr * (event.pressure ? 0.6 + 0.8 * event.pressure : 1);
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            ctx.beginPath();
            ctx.moveTo(lastPoint.current.x, lastPoint.current.y);
            ctx.lineTo(point.x, point.y);
            ctx.stroke();
            lastPoint.current = point;
            setEmpty(false);
          }}
          onPointerUp={() => {
            lastPoint.current = null;
          }}
        />
        <p className="text-2xs text-muted">
          This places an image of your signature on the page. It is not a cryptographic digital signature.
        </p>
      </div>
    </Dialog>
  );
}

export function useHotkey(combo: string | string[], handler: () => void, opts?: { enabled?: boolean }) {
  const cb = useRef(handler);
  cb.current = handler;
  const enabled = opts?.enabled ?? true;
  const combos = Array.isArray(combo) ? combo : [combo];
  const key = combos.join('|');
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) return;
      for (const c of key.split('|')) {
        const parts = c.toLowerCase().split('+');
        const k = parts[parts.length - 1];
        const mod = parts.includes('mod') || parts.includes('ctrl');
        const shift = parts.includes('shift');
        if (mod !== (event.ctrlKey || event.metaKey)) continue;
        if (shift !== event.shiftKey) continue;
        const evKey = event.key.toLowerCase();
        const aliases: Record<string, string[]> = {
          esc: ['escape'], up: ['arrowup'], down: ['arrowdown'], left: ['arrowleft'], right: ['arrowright'],
          delete: ['delete'], backspace: ['backspace'], space: [' '], plus: ['+', '='], minus: ['-', '_'],
        };
        if (evKey === k || aliases[k]?.includes(evKey)) {
          event.preventDefault();
          cb.current();
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [key, enabled]);
}

export const LiveKitVersionContext = createContext(0);
export function useLiveKitVersion() {
  return useContext(LiveKitVersionContext);
}
