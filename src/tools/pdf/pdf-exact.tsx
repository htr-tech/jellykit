import React, { useMemo } from 'react';
import { Lightbulb, X } from 'lucide-react';
import { createPortal } from 'react-dom';
import { useState } from 'react';
import { useToolShell } from '../../components/shell/ToolShell';
import { LIVE_MODULE_ID, LIVE_ENTRIES, LIVE_PRESETS, loadLiveModule } from './pdf-exact-runtime';

function LiveTip({ slug }: { slug: string }) {
  const { tipSlotRef } = useToolShell();
  const [dismissed, setDismissed] = useState(false);
  const hint = LIVE_ENTRIES[slug]?.hint;
  if (!hint || dismissed || !tipSlotRef?.current) return null;
  return createPortal(
    <div className="flex shrink-0 items-center gap-3 border-b border-[var(--edge)] bg-[var(--cat)] px-4 py-2 text-[13px] font-semibold text-[#111]">
      <Lightbulb className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
      <p className="min-w-0 flex-1">{hint}</p>
      <button type="button" aria-label="Dismiss tip" onClick={() => setDismissed(true)} className="rounded p-0.5 hover:bg-[rgb(17_17_17/0.1)]">
        <X className="size-4" strokeWidth={2.5} aria-hidden="true" />
      </button>
    </div>,
    tipSlotRef.current,
  );
}

function LivePdfTool({ slug, initialFile }: { slug: string; initialFile?: File | null }) {
  const Comp = useMemo(() => {
    const mod: any = loadLiveModule(LIVE_MODULE_ID[slug]);
    return mod?.default || Object.values(mod || {})[0];
  }, [slug]);
  const initial = useMemo(() => ({ preset: LIVE_PRESETS[slug], ...(initialFile ? { files: [initialFile] } : {}) }), [slug, initialFile]);
  const tool = useMemo(() => ({ ...(LIVE_ENTRIES[slug] || {}), id: slug }), [slug]);
  return <>
    <LiveTip slug={slug} />
    {Comp ? <Comp initial={initial} preset={LIVE_PRESETS[slug]} tool={tool} /> : null}
  </>;
}

export const pdfExactTools: Record<string, React.ComponentType<{ initialFile?: File | null }>> = {};
for (const slug of Object.keys(LIVE_MODULE_ID)) {
  pdfExactTools[slug] = ({ initialFile }: { initialFile?: File | null }) => <LivePdfTool slug={slug} initialFile={initialFile} />;
}
