import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  FileArchive, FileAudio, FileCode, FileImage, FileJson, FileQuestion,
  FileSpreadsheet, FileText, FileType2, FileVideo, X,
} from 'lucide-react';
import { toolBySlug } from '../data/catalog';
import { setPendingFile } from '../lib/pending';
import { formatBytes, relativeTime, removeRecentFile, type RecentFile } from '../lib/recent-files';
import { toast } from '../tools/shared/kit';

const KIND_ICONS: Record<string, typeof FileImage> = {
  image: FileImage, svg: FileImage, pdf: FileText, csv: FileSpreadsheet, json: FileJson,
  zip: FileArchive, audio: FileAudio, video: FileVideo, font: FileType2,
  sql: FileCode, yaml: FileCode, xml: FileCode, html: FileCode,
  markdown: FileText, text: FileText,
};
const KIND_CAT: Record<string, string> = {
  image: 'images', svg: 'design', pdf: 'pdf', csv: 'data', json: 'data', zip: 'files',
  audio: 'media', video: 'media', font: 'design', markdown: 'text', text: 'text',
  sql: 'developer', yaml: 'developer', xml: 'developer', html: 'developer',
};

function useThumbUrl(blob?: Blob): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) { setUrl(null); return; }
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  return url;
}

export function RecentFileCard({ file }: { file: RecentFile }) {
  const navigate = useNavigate();
  const thumbUrl = useThumbUrl(file.thumb);
  const tool = toolBySlug[file.toolId];
  const Icon = KIND_ICONS[file.kind] ?? FileQuestion;
  const open = () => {
    if (!tool) return;
    if (file.blob) setPendingFile(new File([file.blob], file.name, { type: file.type }));
    else toast(`Choose “${file.name}” again: copies of files aren’t kept (change this in Settings)`, 'info', 4200);
    navigate(`/tools/${file.toolId}/`);
  };
  return (
    <div id={file.id} data-cat={KIND_CAT[file.kind] ?? tool?.cat} className="group relative w-full">
      <button type="button" onClick={open} className="card press flex w-full flex-col overflow-hidden text-left">
        <span className="stripes relative flex aspect-[4/3] items-center justify-center overflow-hidden border-b border-[var(--edge)] bg-[var(--cat-soft)]">
          {thumbUrl ? (
            <img src={thumbUrl} alt="" className="size-full object-cover" />
          ) : (
            <span className="flex size-14 items-center justify-center rounded-[8px] border border-[var(--edge)] bg-[var(--cat)] text-[#111] shadow-[var(--sh)]">
              <Icon className="size-7" strokeWidth={2.25} />
            </span>
          )}
          <span className="absolute bottom-2 left-2 rounded-[3px] border border-[var(--edge)] bg-[var(--surface)] px-1.5 text-[10px] font-bold">
            {file.format || file.kind}
          </span>
          {file.blob && (
            <span className="absolute top-2 left-2 rounded-[3px] border border-[var(--edge)] bg-[var(--mint)] px-1.5 text-[9px] font-bold text-[#111]">
              Saved copy
            </span>
          )}
        </span>
        <span className="flex flex-col gap-0.5 p-3">
          <span className="truncate text-[14px] font-black">{file.name}</span>
          <span className="truncate text-[12px] text-secondary">{formatBytes(file.size)} · {relativeTime(file.openedAt)}</span>
          {tool && <span className="mt-1 truncate text-[10.5px] font-bold">→ {tool.name}</span>}
        </span>
      </button>
      <button
        type="button"
        onClick={() => void removeRecentFile(file.id)}
        aria-label={`Remove ${file.name} from recent files`}
        className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--surface)] opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100"
      >
        <X className="size-3.5" strokeWidth={3} aria-hidden="true" />
      </button>
    </div>
  );
}
