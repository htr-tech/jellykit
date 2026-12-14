import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Info, Lightbulb, Loader2, OctagonAlert, X, type LucideIcon } from 'lucide-react';
import { FileDropZone, cn } from '../shared/kit';
import { useToolShell } from '../../components/shell/ToolShell';
import { downloadBytes, formatBytes } from '../../engines/pdf-shared';
import { zipSync } from 'fflate';

export { downloadBytes, formatBytes };

export async function readPdfFile(file: File): Promise<Uint8Array> {
  if (file.size > 50 * 1024 * 1024) {
    throw new Error('This file is larger than 50 MB. Use a smaller file, or split it into parts first.');
  }
  if (typeof file.arrayBuffer === 'function') {
    return new Uint8Array(await file.arrayBuffer());
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array((reader.result as ArrayBuffer) || new ArrayBuffer(0)));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
}

export function pdfStem(fileName: string): string {
  return (fileName || 'document').replace(/\.[^.]+$/i, '') || 'document';
}

export function downloadZip(entries: Array<{ name: string; bytes: Uint8Array }>, zipName: string) {
  const map: Record<string, Uint8Array> = {};
  const seen = new Map<string, number>();
  for (const item of entries) {
    const clean = item.name.replace(/^\/+/, '') || 'file.bin';
    const n = seen.get(clean) ?? 0;
    seen.set(clean, n + 1);
    const finalName = n === 0 ? clean : clean.replace(/(\.[^.]+)?$/, (ext) => `-${n + 1}${ext}`);
    map[finalName] = item.bytes;
  }
  const zipped = zipSync(map, { level: 6 });
  downloadBytes(zipped, zipName, 'application/zip');
}

export function PdfTipBanner({ text }: { text: string }) {
  const [dismissed, setDismissed] = useState(false);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const { tipSlotRef } = useToolShell();
  useEffect(() => setSlot(tipSlotRef?.current ?? null), [tipSlotRef]);
  if (dismissed || !text) return null;
  const banner = (
    <div
      className="flex shrink-0 items-center gap-3 border-b border-[var(--edge)] bg-[var(--cat)] px-4 py-2 text-[13px] font-semibold text-[#111]"
    >
      <Lightbulb className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      <p className="min-w-0 flex-1">{text}</p>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Dismiss tip"
        className="rounded p-0.5 hover:bg-[rgb(17_17_17/0.1)]"
      >
        <X className="size-4" strokeWidth={2.5} />
      </button>
    </div>
  );
  return slot ? createPortal(banner, slot) : banner;
}

export function PdfInfoNotice({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('flex gap-2.5 rounded-[var(--r)] border-2 border-[var(--edge)] bg-[var(--surface)] p-3 text-[13px] leading-relaxed text-primary', className)}>
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0">{text}</div>
    </div>
  );
}

export function PdfDropStage({
  icon,
  title,
  hint,
  accept = '.pdf,application/pdf',
  multiple = false,
  chooseLabel,
  onFiles,
  tip,
  infoNotice,
  align = 'top',
  mobileAlign = 'top',
  maxWidth,
  centerGap = 3,
  below,
  className,
}: {
  icon: LucideIcon;
  title: string;
  hint: ReactNode;
  accept?: string;
  multiple?: boolean;
  chooseLabel?: string;
  onFiles: (files: File[]) => void;
  tip?: string;
  infoNotice?: string;
  align?: 'center' | 'top';
  mobileAlign?: 'center' | 'top';
  maxWidth?: string | null;
  centerGap?: 3 | 4;
  below?: ReactNode;
  className?: string;
}) {
  const dropzone = (
    <FileDropZone
      icon={icon}
      title={title}
      hint={hint}
      accept={accept}
      multiple={multiple}
      chooseLabel={chooseLabel}
      onFiles={onFiles}
      className="w-full"
    />
  );
  if (align === 'center') {
    const widthClass = maxWidth === null ? '' : (maxWidth ?? 'w-full max-w-xl');
    return (
      <div className={cn('flex h-full flex-col items-center justify-center p-6', centerGap === 4 ? 'gap-4' : 'gap-3')}>
        {tip && <PdfTipBanner text={tip} />}
        <FileDropZone
          icon={icon}
          title={title}
          hint={hint}
          accept={accept}
          multiple={multiple}
          chooseLabel={chooseLabel}
          onFiles={onFiles}
          className={widthClass || undefined}
        />
        {below}
        {infoNotice && <PdfInfoNotice text={infoNotice} className={widthClass} />}
      </div>
    );
  }
  return (
    <div className={className ?? 'h-full overflow-y-auto'}>
      <div className={cn('mx-auto flex w-full flex-col gap-5 px-4 py-6 md:px-8 md:py-8', maxWidth ?? 'max-w-4xl')}>
        {tip && <PdfTipBanner text={tip} />}
        {dropzone}
        {below}
        {infoNotice && <PdfInfoNotice text={infoNotice} />}
      </div>
    </div>
  );
}

export function PdfProcessingBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-md border border-[var(--edge)] bg-[var(--surface)] px-4 py-3 text-[13px] font-medium text-[var(--ink)]"
    >
      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--ink-2)]" aria-hidden="true" />
      <span>{message}</span>
    </div>
  );
}

export type ErrorInfo = { title: string; reason?: string; action?: string };
export const COMMON_ERRORS = {
  pdfOpen: {
    title: 'This PDF could not be processed.',
    reason: 'It may be encrypted, corrupted, or unsupported by this browser.',
    action: 'Try another PDF, or remove the password using the original application.',
  },
  pdfDamaged: {
    title: 'This PDF couldn’t be processed.',
    reason: 'This file isn’t a readable PDF. It may be damaged.',
    action: 'Make sure the file is a complete, undamaged PDF.',
  },
  layoutCreate: {
    title: 'This layout couldn’t be created.',
    reason: 'This file isn’t a readable PDF. It may be damaged.',
    action: 'Check the page range and margins, or try another PDF.',
  },
} as const;

export function pdfErrorInfo(message: string): ErrorInfo | null {
  const m = String(message ?? '');
  const prefixed = /^“([^”]+)” could not be opened\. (.*)$/.exec(m);
  if (prefixed) {
    const inner = pdfErrorInfo(prefixed[2]);
    return inner
      ? { ...inner, title: `“${prefixed[1]}” could not be opened. ${inner.title}` }
      : { ...COMMON_ERRORS.pdfOpen, title: `“${prefixed[1]}” could not be opened. ${COMMON_ERRORS.pdfOpen.title}` };
  }
  if (/^This layout couldn’t be created\./.test(m)) return COMMON_ERRORS.layoutCreate;
  if (/does not appear to be a valid PDF/i.test(m)) return COMMON_ERRORS.pdfDamaged;
  if (
    /Failed to parse PDF|Invalid PDF structure|No PDF header|InvalidPDFException|MissingPDFException|Unexpected server response|password|encrypted|corrupt|Unable to open PDF|Unable to read PDF/i.test(m)
  ) {
    return COMMON_ERRORS.pdfOpen;
  }
  return null;
}

export function PdfErrorCard({ info, className }: { info: ErrorInfo; className?: string }) {
  return (
    <div
      role="alert"
      className={cn('flex gap-3 rounded-[var(--r-lg)] border border-[var(--edge)] bg-[var(--surface)] p-4 shadow-[4px_4px_0_var(--danger)]', className)}
    >
      <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--coral)] text-[#111]" aria-hidden="true">
        <OctagonAlert className="size-4" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-black tracking-tight text-primary uppercase">{info.title}</p>
        {info.reason && <p className="mt-1 text-sm text-secondary">{info.reason}</p>}
        {info.action && <p className="mt-1 text-sm font-medium text-primary">{info.action}</p>}
      </div>
    </div>
  );
}

export function PdfErrorBanner({ error, onDismiss, className }: { error: string | null; onDismiss?: () => void; className?: string }) {
  if (!error) return null;
  const info = pdfErrorInfo(error);
  if (info) return <PdfErrorCard info={info} className={className} />;
  return (
    <div
      role="alert"
      className={cn('flex items-center gap-2.5 rounded-md border border-[var(--danger)] bg-[var(--danger)]/10 px-4 py-3 text-[13px] font-medium text-[var(--danger)]', className)}
    >
      <span className="min-w-0 flex-1">{error}</span>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss error"
          className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-black/10"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}
