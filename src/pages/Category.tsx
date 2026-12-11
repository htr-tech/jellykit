import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Search, X } from 'lucide-react';
import { BreadcrumbBar } from '../components/TopBar';
import Footer from '../components/Footer';
import { CatIcon, LiveIcon } from '../components/Icon';
import { ToolDirCard } from '../components/ToolCard';
import { categories, categoryById, toolsInCategory } from '../data/catalog';
import { sectionByCat, categoryCounts } from '../data/directory';
import { livePopularSlugs } from '../data/live';
import { useStore } from '../lib/store';
import categoryPagesRaw from '../data/categoryPages.json';

type CatTool = { slug: string; name: string; desc: string; cat: string; icon: string; tags: string[] };
type CatLink = { slug: string; name: string; desc: string; cat: string; icon: string };

export type CategoryPage = {
  index: string;
  crumb: string;
  hero: { title: string; desc: string; icon: string };
  searchPlaceholder: string;
  searchAria: string;
  sortButtons: string[];
  filters: { label: string; count: number }[];
  featured: CatLink[];
  popular: CatLink[];
  tools: CatTool[];
  otherCats: { name: string; href: string; icon: string }[];
  sidebar: { name: string; href: string }[];
};

const categoryPages = categoryPagesRaw as unknown as Record<string, CategoryPage>;


function PhotoEditorPreview() {
  return (
    <div className="flex h-full w-full items-center gap-3">
      <div className="relative h-full flex-1 overflow-hidden rounded-[4px] border border-[var(--edge)] bg-[var(--cat)]">
        <div className="absolute top-[18%] right-[18%] size-[22%] rounded-full border border-[var(--edge)] bg-[var(--yellow)]" />
        <svg viewBox="0 0 100 60" preserveAspectRatio="none" className="absolute inset-x-0 bottom-0 h-[62%] w-full">
          <path d="M0 60 L0 38 L28 14 L52 40 L68 26 L100 52 L100 60 Z" fill="var(--surface)" stroke="var(--ink)" strokeWidth="3" />
        </svg>
      </div>
      <div className="flex w-[34%] flex-col gap-2.5">
        {[70, 40, 85].map((pct) => (
          <div key={pct} className="relative h-2.5 rounded-full border border-[var(--edge)] bg-[var(--surface)]">
            <div
              className="absolute top-1/2 size-4 -translate-y-1/2 rounded-[3px] border border-[var(--edge)] bg-[var(--cat)]"
              style={{ left: `calc(${pct}% - 8px)` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}

function ScreenshotStudioPreview() {
  return (
    <div className="flex h-24 w-40 items-center justify-center rounded-[6px] border border-[var(--edge)] bg-[var(--cat)] p-3">
      <div className="h-full w-full overflow-hidden rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] shadow-[var(--sh)]">
        <div className="flex h-3 items-center gap-1 border-b border-[var(--edge)] px-1">
          <span className="size-1.5 rounded-full bg-[var(--ink)]" />
          <span className="size-1.5 rounded-full bg-[var(--ink)]" />
          <span className="size-1.5 rounded-full bg-[var(--ink)]" />
        </div>
        <div className="p-1.5">
          <div className="flex w-full flex-col gap-1.5">
            <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '90%' }} />
            <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '70%' }} />
            <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '80%' }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function ImageCompressPreview() {
  return (
    <div className="flex items-end gap-3">
      <div className="flex h-20 w-16 items-end justify-center rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] pb-1 font-mono text-[11px] font-black">4.2MB</div>
      <span className="font-mono text-lg leading-none font-black">→</span>
      <div className="flex h-10 w-10 items-end justify-center rounded-[4px] border border-[var(--edge)] bg-[var(--cat)] pb-0.5 font-mono text-[10px] font-black">980K</div>
    </div>
  );
}

function PdfEditorPreview() {
  return (
    <div className="flex h-20 w-36 flex-col justify-end rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] p-2">
      <svg viewBox="0 0 120 34" className="h-9 w-full">
        <path
          d="M4 26 C 18 4, 22 30, 34 16 S 52 2, 58 22 S 76 30, 86 12 S 104 20, 116 8"
          fill="none"
          stroke="var(--ink)"
          strokeWidth="3"
          strokeLinecap="round"
        />
      </svg>
      <div className="h-0.5 w-full bg-[var(--ink)]" />
      <span className="mt-0.5 font-mono text-[9px] font-bold">SIGN HERE ✕</span>
    </div>
  );
}

function PdfStudioPreview() {
  return (
    <div className="flex items-center gap-1.5">
      <div className="flex h-12 w-9 items-start justify-start rounded-[3px] border border-[var(--edge)] bg-[var(--surface)] p-1 font-mono text-[10px] font-black">1</div>
      <div className="flex h-12 w-9 rotate-90 items-start justify-start rounded-[3px] border border-[var(--edge)] bg-[var(--surface)] p-1 font-mono text-[10px] font-black">2</div>
      <div className="flex h-12 w-9 items-start justify-start rounded-[3px] border border-[var(--edge)] bg-[var(--surface)] p-1 font-mono text-[10px] font-black">3</div>
      <span className="font-mono text-xl font-black">↻</span>
    </div>
  );
}

function PdfCompressPreview() {
  return (
    <div className="flex flex-col items-center gap-0.5 font-mono font-black">
      <span className="text-[15px] line-through decoration-2">12.4 MB</span>
      <span className="font-mono text-lg leading-none font-black">↓</span>
      <span className="rounded-[4px] border border-[var(--edge)] bg-[var(--cat)] px-2 py-0.5 text-[17px]">3.2 MB</span>
    </div>
  );
}

const CSV_ROWS = [
  ['1', 'Ada', 'Paris', '12'],
  ['2', 'Lin', 'Oslo', '8'],
  ['3', 'Mo', 'Rome', '21'],
];

function CsvStudioPreview() {
  return (
    <div className="grid grid-cols-4 overflow-hidden rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] font-mono text-[9px] font-bold">
      {['id', 'name', 'city', 'qty'].map((h, i) => (
        <span key={h} className={`border-b-2 border-[var(--edge)] bg-[var(--cat)] px-1.5 py-0.5 ${i < 3 ? 'border-r' : ''}`}>{h}</span>
      ))}
      {CSV_ROWS.map((row) =>
        row.map((cell, i) => (
          <span key={`${row[0]}-${i}`} className={`border-[var(--edge)] px-1.5 py-0.5 ${i < 3 ? 'border-r' : ''}`}>{cell}</span>
        )),
      )}
    </div>
  );
}

function JsonStudioPreview() {
  return (
    <div className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-3 py-2 font-mono text-[11px] leading-snug font-bold">
      {'{'}
      <div className="pl-3">
        <span className="bg-[var(--cat)] px-0.5">"tool"</span>: "json",
      </div>
      <div className="pl-3">"local": true</div>
      {'}'}
    </div>
  );
}

function RegexTesterPreview() {
  return (
    <div className="flex flex-col gap-1.5 font-mono text-[11px] font-bold">
      <span className="self-start rounded-[4px] border border-[var(--edge)] bg-[var(--ink)] px-1.5 py-0.5 text-[var(--paper)]">/\d{'{'}4{'}'}-\d{'{'}2{'}'}/g</span>
      <span>
        due <mark className="bg-[var(--cat)] px-0.5 text-[#111] ring-2 ring-[var(--ink)]">2025-03</mark> or{' '}
        <mark className="bg-[var(--cat)] px-0.5 text-[#111] ring-2 ring-[var(--ink)]">2025-04</mark>
      </span>
    </div>
  );
}

function DiffCheckerPreview() {
  return (
    <div className="w-40 overflow-hidden rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] font-mono text-[10px] leading-[18px] font-bold">
      <div className="bg-[color-mix(in_srgb,var(--coral)_45%,transparent)] px-1.5">− color: red;</div>
      <div className="bg-[color-mix(in_srgb,var(--acid)_60%,transparent)] px-1.5">+ color: ink;</div>
      <div className="px-1.5">&nbsp; margin: 0;</div>
    </div>
  );
}

function IconTilePreview({ icon }: { icon: string }) {
  return (
    <span className="flex size-20 rotate-[-4deg] items-center justify-center rounded-[10px] border border-[var(--edge)] bg-[var(--cat)] text-[#111] shadow-[var(--sh)] transition-transform duration-[var(--dur)] group-hover:rotate-0">
      <LiveIcon name={icon} className="size-10" strokeWidth={2} />
    </span>
  );
}

function MarkdownEditorPreview() {
  return (
    <div className="flex items-center gap-2">
      <div className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2 py-1.5 font-mono text-[10px] leading-snug font-bold">
        # Title
        <br />
        **bold** _it_
      </div>
      <span className="font-mono text-lg leading-none font-black">→</span>
      <div className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2 py-1.5 text-[10px] leading-snug">
        <b className="text-[13px] font-black">Title</b>
        <br />
        <b>bold</b> <i>it</i>
      </div>
    </div>
  );
}

function ColorToolsPreview() {
  return (
    <div className="flex items-center gap-2">
      <div className="size-16 rounded-[6px] border border-[var(--edge)] bg-[var(--cat)]" />
      <div className="flex flex-col gap-1 font-mono text-[10px] font-bold">
        <span>#FF8FC7</span>
        <span>rgb(255 143 199)</span>
        <span>oklch(79% .14 350)</span>
      </div>
    </div>
  );
}

function GradientGeneratorPreview() {
  return (
    <div
      className="h-16 w-36 rounded-[6px] border border-[var(--edge)]"
      style={{ background: 'linear-gradient(110deg, var(--yellow), var(--pink) 50%, var(--blue))' }}
    />
  );
}

function SvgToolsPreview() {
  return (
    <svg viewBox="0 0 80 60" className="h-20 w-28">
      <path d="M10 50 C 20 5, 60 5, 70 50" fill="none" stroke="var(--ink)" strokeWidth="3" />
      <line x1="10" y1="50" x2="22" y2="10" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 2" />
      <line x1="70" y1="50" x2="58" y2="10" stroke="var(--ink)" strokeWidth="1.5" strokeDasharray="3 2" />
      <rect x="6" y="46" width="8" height="8" fill="var(--cat)" stroke="var(--ink)" strokeWidth="2" />
      <rect x="66" y="46" width="8" height="8" fill="var(--cat)" stroke="var(--ink)" strokeWidth="2" />
      <circle cx="22" cy="10" r="4" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
      <circle cx="58" cy="10" r="4" fill="var(--surface)" stroke="var(--ink)" strokeWidth="2" />
    </svg>
  );
}

function FileInspectorPreview() {
  return (
    <div className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2 py-1.5 font-mono text-[10px] leading-snug font-bold">
      <span className="bg-[var(--cat)] px-0.5">89 50 4E 47</span> 0D 0A 1A 0A
      <br />
      00 00 00 0D 49 48 44 52
      <br />
      <span className="label">→ PNG image</span>
    </div>
  );
}

function ZipToolPreview() {
  return (
    <div className="flex items-end gap-2">
      <div className="flex flex-col gap-1">
        {['a.png', 'b.pdf', 'c.csv'].map((f) => (
          <span key={f} className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] leading-none font-black">{f}</span>
        ))}
      </div>
      <span className="font-mono text-lg leading-none font-black">→</span>
      <div className="relative flex h-16 w-14 items-center justify-center rounded-[4px] border border-[var(--edge)] bg-[var(--cat)] font-mono text-[11px] font-black">
        <div className="absolute inset-y-0 left-1/2 w-1.5 -translate-x-1/2 border-x border-[var(--edge)] bg-[repeating-linear-gradient(0deg,var(--ink)_0_3px,transparent_3px_6px)]" />
        <span className="relative mt-9 bg-[var(--surface)] px-0.5">ZIP</span>
      </div>
    </div>
  );
}

const CALC_KEYS: Array<[string, boolean]> = [
  ['7', false], ['8', false], ['9', false], ['÷', true],
  ['4', false], ['5', false], ['6', false], ['×', true],
  ['1', false], ['2', false], ['3', false], ['=', true],
];

function ScientificCalculatorPreview() {
  return (
    <div className="flex w-28 flex-col gap-1.5 rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] p-2">
      <div className="rounded-[3px] border border-[var(--edge)] bg-[var(--field)] px-1.5 text-right font-mono text-[13px] font-black">1,024</div>
      <div className="grid grid-cols-4 gap-1">
        {CALC_KEYS.map(([key, accent]) => (
          <span
            key={key}
            className={`flex h-4 items-center justify-center rounded-[2px] border border-[var(--edge)] font-mono text-[9px] font-black ${
              accent ? 'bg-[var(--cat)] text-[#111]' : 'bg-[var(--surface)]'
            }`}
          >
            {key}
          </span>
        ))}
      </div>
    </div>
  );
}

function UnitConverterPreview() {
  return (
    <div className="flex items-center gap-2 font-mono font-black">
      <div className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2 py-1 text-[15px]">1 mi</div>
      <span className="text-lg">=</span>
      <span className="rounded-[4px] border border-[var(--edge)] bg-[var(--cat)] px-2 py-1 text-[15px]">1.609 km</span>
    </div>
  );
}

function CompoundInterestPreview() {
  return (
    <svg viewBox="0 0 120 70" className="h-20 w-36">
      <path d="M4 66 L4 4 M4 66 L116 66" stroke="var(--ink)" strokeWidth="2.5" />
      <path d="M8 60 C 40 58, 60 46, 76 34 S 104 10, 114 6 L114 64 L8 64 Z" fill="var(--cat)" stroke="var(--ink)" strokeWidth="2.5" />
      <text x="62" y="58" fontSize="11" fontWeight="900" fontFamily="ui-monospace,monospace" fill="#111">+7%/yr</text>
    </svg>
  );
}

function InvoicePreview() {
  return (
    <div className="flex w-36 flex-col gap-1.5 rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] p-2.5">
      <div className="flex items-center justify-between">
        <span className="font-mono text-[11px] font-black">INVOICE</span>
        <span className="font-mono text-[9px] font-black">#001</span>
      </div>
      <div className="flex w-full flex-col gap-1.5">
        <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '80%' }} />
        <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '60%' }} />
        <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '70%' }} />
      </div>
      <div className="mt-1 flex justify-end">
        <span className="rounded-[3px] border border-[var(--edge)] bg-[var(--cat)] px-1.5 font-mono text-[11px] font-black text-[#111]">
          $3,480
        </span>
      </div>
    </div>
  );
}

function ReceiptPreview() {
  return (
    <div className="flex w-24 flex-col gap-1 rounded-[0] border border-[var(--edge)] bg-[var(--surface)] px-2 pt-2 pb-3 font-mono text-[9px] font-black [clip-path:polygon(0_0,100%_0,100%_100%,90%_94%,80%_100%,70%_94%,60%_100%,50%_94%,40%_100%,30%_94%,20%_100%,10%_94%,0_100%)]">
      <span className="text-center text-[10px]">RECEIPT</span>
      <span className="border-t-2 border-dashed border-[var(--edge)]" />
      <span className="flex justify-between">
        <span>Coffee</span>
        <span>4.50</span>
      </span>
      <span className="flex justify-between">
        <span>Bagel</span>
        <span>3.20</span>
      </span>
      <span className="flex justify-between">
        <span>Tax</span>
        <span>0.62</span>
      </span>
      <span className="border-t-2 border-dashed border-[var(--edge)]" />
      <span className="flex justify-between text-[10px]">
        <span>PAID</span>
        <span className="rounded-[2px] border border-[var(--edge)] bg-[var(--cat)] px-0.5 text-[#111]">8.32</span>
      </span>
    </div>
  );
}

function QuotePreview() {
  return (
    <div className="relative">
      <div className="flex w-36 flex-col gap-1.5 rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] p-2.5">
        <span className="font-mono text-[11px] font-black">QUOTE</span>
        <div className="flex w-full flex-col gap-1.5">
          <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '85%' }} />
          <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '65%' }} />
          <div className="h-1.5 rounded-full bg-[var(--ink)] opacity-80" style={{ width: '75%' }} />
        </div>
        <span className="mt-1 self-end font-mono text-[11px] font-black">$12,900</span>
      </div>
      <span className="absolute -top-3 -right-5 rotate-[8deg] rounded-[4px] border border-[var(--edge)] bg-[var(--cat)] px-1.5 py-0.5 font-mono text-[9px] font-black text-[#111] shadow-[var(--sh-sm)]">
        VALID 30 DAYS
      </span>
    </div>
  );
}

function SocialImageMakerPreview() {
  return (
    <div className="flex items-end gap-2">
      <div className="flex h-16 w-16 items-end justify-start rounded-[4px] border border-[var(--edge)] bg-[var(--cat)] p-1 font-mono text-[9px] font-black text-[#111]">1:1</div>
      <div className="flex h-20 w-11 items-end justify-start rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] p-1 font-mono text-[9px] font-black">9:16</div>
      <div className="flex h-10 w-20 items-end justify-start rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] p-1 font-mono text-[9px] font-black">16:9</div>
    </div>
  );
}

function SocialCharacterCounterPreview() {
  return (
    <div className="text-center">
      <div className="text-[34px] leading-none font-black tracking-tight">1,248</div>
      <div className="label mt-1">words · 5 min read</div>
    </div>
  );
}

function PasswordPreview() {
  return (
    <div className="flex w-40 flex-col gap-2">
      <div className="rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] px-2 py-1 font-mono text-[12px] font-black tracking-widest">
        k#9Qv!r2Lm@x
      </div>
      <div className="flex gap-1">
        <div className="h-2.5 flex-1 rounded-[2px] border border-[var(--edge)] bg-[var(--cat)]" />
        <div className="h-2.5 flex-1 rounded-[2px] border border-[var(--edge)] bg-[var(--cat)]" />
        <div className="h-2.5 flex-1 rounded-[2px] border border-[var(--edge)] bg-[var(--cat)]" />
        <div className="h-2.5 flex-1 rounded-[2px] border border-[var(--edge)] bg-[var(--surface)]" />
      </div>
    </div>
  );
}

function RedactPreview() {
  return (
    <div className="flex w-40 flex-col gap-1.5 rounded-[4px] border border-[var(--edge)] bg-[var(--surface)] p-2.5 text-[10px] font-bold">
      <span>
        Name: <span className="inline-block h-2.5 w-16 bg-[var(--ink)] align-middle" />
      </span>
      <span>
        Card: <span className="inline-block h-2.5 w-20 bg-[var(--ink)] align-middle" />
      </span>
      <span>
        Mail: <span className="inline-block h-2.5 w-14 bg-[var(--cat)] align-middle ring-2 ring-[var(--ink)]" />
      </span>
    </div>
  );
}

const AUDIO_BARS: Array<[number, boolean]> = [
  [20, true], [45, true], [70, true], [35, true], [90, true],
  [60, false], [30, false], [75, false], [50, false], [85, false], [40, false],
  [25, true], [65, true], [45, true], [20, true],
];

function AudioInspectorPreview() {
  return (
    <div className="flex h-16 items-center gap-[3px]">
      {AUDIO_BARS.map(([h, dim], i) => (
        <div key={i} className={`w-1.5 rounded-full bg-[var(--ink)] ${dim ? 'opacity-30' : ''}`} style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}

function VideoFramesPreview() {
  return (
    <div className="flex gap-1 rounded-[4px] border border-[var(--edge)] bg-[var(--ink)] px-1.5 py-2.5">
      <div className="h-10 w-9 rounded-[2px] bg-[var(--surface)]" />
      <div className="h-10 w-9 rounded-[2px] bg-[var(--surface)]" />
      <div className="h-10 w-9 rounded-[2px] bg-[var(--cat)]" />
      <div className="h-10 w-9 rounded-[2px] bg-[var(--surface)]" />
    </div>
  );
}

const previewBySlug: Record<string, () => React.ReactElement> = {
  'photo-editor': PhotoEditorPreview,
  'screenshot-studio': ScreenshotStudioPreview,
  'image-compress': ImageCompressPreview,
  'pdf-editor': PdfEditorPreview,
  'pdf-studio': PdfStudioPreview,
  'pdf-compress': PdfCompressPreview,
  'csv-studio': CsvStudioPreview,
  'json-studio': JsonStudioPreview,
  'regex-tester': RegexTesterPreview,
  'diff-checker': DiffCheckerPreview,
  'jwt-decoder': () => <IconTilePreview icon="key-round" />,
  'markdown-editor': MarkdownEditorPreview,
  'text-cleaner': () => <IconTilePreview icon="eraser" />,
  'color-tools': ColorToolsPreview,
  'gradient-generator': GradientGeneratorPreview,
  'svg-tools': SvgToolsPreview,
  'file-inspector': FileInspectorPreview,
  'zip-tool': ZipToolPreview,
  'scientific-calculator-pro': ScientificCalculatorPreview,
  'unit-converter': UnitConverterPreview,
  'compound-interest': CompoundInterestPreview,
  'invoice-generator': InvoicePreview,
  'receipt-generator': ReceiptPreview,
  'quote-generator': QuotePreview,
  'social-image-maker': SocialImageMakerPreview,
  'social-character-counter': SocialCharacterCounterPreview,
  'caption-formatter': () => <IconTilePreview icon="message-square-text" />,
  'password-generator': PasswordPreview,
  'text-redactor': RedactPreview,
  'audio-inspector': AudioInspectorPreview,
  'audio-trimmer': () => <IconTilePreview icon="scissors" />,
  'video-frames': VideoFramesPreview,
};

function FeaturedPreview({ slug }: { slug: string }) {
  const Preview = previewBySlug[slug];
  return Preview ? <Preview /> : null;
}


function LiveCategoryPage({ catId, page, onSearch }: { catId: string; page: CategoryPage; onSearch: () => void }) {
  const category = categoryById[catId];
  const { recents } = useStore();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(page.sortButtons[0] ?? 'Recommended');
  const [filter, setFilter] = useState('All');

  useEffect(() => {
    document.title = `${category.name} | Jellykit`;
    return () => {
      document.title = 'Jellykit';
    };
  }, [category.name]);

  const isFiltering = q.trim().length > 0 || filter !== 'All';

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    let items = page.tools.filter((t) => {
      if (!term) return true;
      const hay = `${t.name} ${t.desc} ${t.slug}`.toLowerCase();
      return hay.includes(term);
    });
    if (filter !== 'All') {
      const tag = filter.replace(/^Works with\s+/i, '');
      items = items.filter((t) => t.tags.includes(tag));
    }
    if (sort === 'A–Z') {
      items = [...items].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sort === 'Popular') {
      const rank = new Map(livePopularSlugs.map((slug, i) => [slug, i]));
      items = [...items].sort((a, b) => (rank.get(a.slug) ?? 999) - (rank.get(b.slug) ?? 999));
    } else if (sort === 'Recently used') {
      const rank = new Map(recents.map((r, i) => [r.slug, i]));
      items = [...items].sort((a, b) => (rank.get(a.slug) ?? 999) - (rank.get(b.slug) ?? 999));
    }
    return items;
  }, [page.tools, q, sort, filter, recents]);

  const featuredCols = page.featured.length >= 3 ? 'md:grid-cols-[1.3fr_1fr_1fr]' : 'md:grid-cols-[1.3fr_1fr]';

  return (
    <div className="h-full overflow-y-auto" data-cat={catId}>
      <BreadcrumbBar label={page.crumb} />

      <div className="mx-auto max-w-[1320px] px-4 pt-6 pb-24 md:px-10 md:pt-10">
        <nav aria-label="Categories" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:hidden">
          {categories.map((c) => (
            <Link
              key={c.id}
              to={`/${c.id}/`}
              data-cat={c.id}
              aria-current={c.id === catId ? 'page' : undefined}
              className={[
                'chip shrink-0 gap-1.5',
                c.id === catId ? 'bg-[var(--cat)] text-[#111] shadow-[var(--sh-sm)]' : '',
              ].join(' ')}
            >
              <CatIcon cat={c.id} className="size-3.5" />
              {c.name}
            </Link>
          ))}
        </nav>

        <header
          className="card relative mt-4 overflow-hidden p-6 md:mt-0 md:p-10"
          style={{ background: 'color-mix(in srgb, var(--cat) 30%, var(--surface))' }}
        >
          <LiveIcon
            name={page.hero.icon}
            strokeWidth={1.5}
            className="pointer-events-none absolute -end-6 -bottom-10 size-72 text-[var(--ink)] opacity-[0.07] max-md:size-44"
          />
          <p className="label relative flex items-center gap-2">
            <span className="rounded-[4px] border border-[var(--edge-strong)] bg-[var(--surface)] px-1 text-[var(--ink)]">
              {page.index}
            </span>
            Category
          </p>
          <h1 className="relative mt-3 text-[48px] leading-[0.95] font-extrabold tracking-[-0.04em] md:text-[80px]">
            {page.hero.title}
          </h1>
          <p className="relative mt-4 max-w-2xl text-[17px] leading-snug font-medium text-[var(--ink-2)] md:text-[19px]">
            {page.hero.desc}
          </p>
          <div className="relative mt-6 flex flex-wrap items-center gap-3">
            <span className="rounded-md bg-[var(--ink)] px-3 py-1.5 text-[13px] font-semibold text-[var(--paper)]">
              {page.tools.length} tools
            </span>
            <span className="local-note">Everything runs locally</span>
          </div>
        </header>

        {!isFiltering && (
        <section aria-labelledby="featured-h" className="mt-12">
          <div className="mb-4 flex items-end gap-4">
            <h2 id="featured-h" className="text-[24px] leading-none font-extrabold tracking-[-0.03em]">
              Featured
            </h2>
            <span className="h-px flex-1 bg-[var(--edge)]" aria-hidden="true" />
          </div>
          <div className={`grid grid-cols-1 gap-5 ${featuredCols}`}>
            {page.featured.map((f) => (
              <Link
                key={f.slug}
                to={`/tools/${f.slug}/`}
                data-cat={f.cat}
                data-tool={f.slug}
                className="card press press-lg group flex min-h-[300px] min-w-0 flex-col overflow-hidden"
              >
                <div className="flex items-center justify-between border-b border-[var(--edge)] px-4 py-2.5">
                  <span className="label">{category.name}</span>
                  <span className="flex items-center gap-1.5">
                    <span className="label">Featured</span>
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  dir="ltr"
                  className="stripes flex min-h-[150px] flex-1 items-center justify-center border-b border-[var(--edge)] bg-[var(--cat-soft)] px-6 py-6 text-[var(--ink)]"
                >
                  <FeaturedPreview slug={f.slug} />
                </div>
                <div className="flex flex-col gap-1.5 p-4">
                  <div className="flex items-center gap-3">
                    <span
                      data-cat={f.cat}
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-[5px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111]"
                    >
                      <LiveIcon name={f.icon} className="size-4" />
                    </span>
                    <h3 className="text-[21px] leading-none font-extrabold tracking-[-0.025em]">{f.name}</h3>
                  </div>
                  <p className="text-[14px] leading-snug text-secondary">{f.desc}</p>
                  <span className="mt-2 flex items-center justify-between text-[12px] font-semibold tracking-[0.08em]">
                    <span />
                    <span className="flex items-center gap-1.5 transition-transform group-hover:translate-x-1">
                      Open <ArrowRight className="size-4" strokeWidth={3} />
                    </span>
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
        )}

        {!isFiltering && page.popular.length > 0 && (
          <section aria-labelledby="popular-h" className="mt-12">
            <div className="mb-4 flex items-end gap-4">
              <h2 id="popular-h" className="text-[24px] leading-none font-extrabold tracking-[-0.03em]">
                Popular
              </h2>
              <span className="h-px flex-1 bg-[var(--edge)]" aria-hidden="true" />
            </div>
            <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {page.popular.map((p) => (
                <li key={p.slug} className="flex">
                  <Link
                    to={`/tools/${p.slug}/`}
                    data-cat={p.cat}
                    data-tool={p.slug}
                    className="card press group flex min-h-[64px] w-full min-w-0 items-center gap-2.5 p-2.5 pe-3 shadow-[var(--sh-sm)] hover:shadow-[var(--sh)]"
                  >
                    <span
                      data-cat={p.cat}
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-[5px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111]"
                    >
                      <LiveIcon name={p.icon} className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] leading-tight font-extrabold tracking-[-0.01em]">
                        {p.name}
                      </span>
                      <span className="line-clamp-2 block text-[12px] leading-snug text-secondary">{p.desc}</span>
                    </span>
                    <ArrowUpRight
                      className="size-4 shrink-0 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                      strokeWidth={2.75}
                      aria-hidden="true"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section aria-labelledby="all-h" className="mt-12">
          <div className="mb-5 flex flex-wrap items-end gap-4">
            <h2 id="all-h" className="text-[24px] leading-none font-extrabold tracking-[-0.03em]">
              All {category.name} tools
            </h2>
            <span className="h-px min-w-8 flex-1 bg-[var(--edge)]" aria-hidden="true" />
            <div className="field flex h-10 w-full items-center gap-2 rounded-md px-2.5 shadow-[var(--sh-sm)] sm:w-72">
              <Search className="size-4 shrink-0" strokeWidth={2.5} aria-hidden="true" />
              <input
                id="cat-search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={page.searchPlaceholder}
                aria-label={page.searchAria}
                className="h-full min-w-0 flex-1 bg-transparent text-[14px] font-semibold placeholder:text-[var(--ink-4)] focus:outline-none"
              />
              {q && (
                <button
                  type="button"
                  aria-label="Clear filter"
                  onClick={() => setQ('')}
                  className="flex size-6 shrink-0 items-center justify-center rounded text-[var(--ink-3)] hover:bg-[var(--hover)] hover:text-[var(--ink)]"
                >
                  <X className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-center gap-2" role="group" aria-label="Sort tools">
            <span className="label me-1">Sort</span>
            {page.sortButtons.map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={sort === label}
                onClick={() => setSort(label)}
                className={`chip ${sort === label ? 'chip-on' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>

          {page.filters.length > 0 && (
            <div className="mb-5 flex flex-wrap gap-2" role="group" aria-label="Filter by input">
              {page.filters.map((f) => (
                <button
                  key={f.label}
                  type="button"
                  aria-pressed={filter === f.label}
                  onClick={() => setFilter(f.label)}
                  className={`chip ${filter === f.label ? 'chip-on' : ''}`}
                >
                  {f.label.startsWith('Works with') ? `Works with ${f.label.replace(/^Works with\s+/, '')}` : f.label}
                  {f.count > 0 && <span className="font-mono text-[10px] opacity-70">{f.count}</span>}
                </button>
              ))}
            </div>
          )}

          {list.length === 0 ? (
            <div className="card-flat p-10 text-center">
              <p className="text-[15px] font-bold">No tools match “{q}”.</p>
              <button
                type="button"
                className="btn btn-secondary mt-4"
                onClick={() => {
                  setQ('');
                  setFilter('All');
                }}
              >
                Clear search
              </button>
            </div>
          ) : (
            <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {list.map((t) => (
                <li key={t.slug} className="flex">
                  <Link
                    to={`/tools/${t.slug}/`}
                    data-cat={t.cat}
                    data-tool={t.slug}
                    className="card press group flex min-h-[148px] w-full min-w-0 flex-col gap-3 p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        data-cat={t.cat}
                        aria-hidden="true"
                        className="flex size-10 shrink-0 items-center justify-center rounded-[6px] border-2 border-[var(--edge)] bg-[var(--cat)] text-[#111]"
                      >
                        <LiveIcon name={t.icon} className="size-5" />
                      </span>
                      <span className="flex items-center gap-1.5">
                        {t.tags.length > 0 ? (
                          t.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-[3px] border-[1.5px] border-[var(--edge)] px-1 text-[9.5px] leading-4 font-semibold"
                            >
                              {tag}
                            </span>
                          ))
                        ) : (
                          <ArrowUpRight
                            className="size-5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 rtl:-scale-x-100"
                            strokeWidth={2.75}
                            aria-hidden="true"
                          />
                        )}
                      </span>
                    </div>
                    <div className="mt-auto">
                      <h3 className="text-[16px] leading-[1.1] font-bold tracking-[-0.02em]">{t.name}</h3>
                      <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-secondary">{t.desc}</p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <nav aria-label="Other categories" className="mt-16 border-t border-[var(--edge)] pt-6">
          <p className="label mb-3">Other categories</p>
          <ul className="flex flex-wrap gap-2">
            {page.otherCats.map((o) => (
              <li key={o.href} data-cat={o.href.replace(/\//g, '')}>
                <Link to={o.href} className="chip gap-2 ps-1.5">
                  <span className="flex size-5 items-center justify-center rounded-[3px] border-[1.5px] border-[var(--edge)] bg-[var(--cat)] text-[#111]">
                    <LiveIcon name={o.icon} className="size-3" strokeWidth={2.75} />
                  </span>
                  {o.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}


function GenericCategoryPage({ cat }: { cat: string }) {
  const category = categoryById[cat];
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    if (!category) return [];
    const term = q.trim().toLowerCase();
    const dirTools = sectionByCat[category.id]?.tools ?? [];
    return dirTools.filter((t) => !term || `${t.name} ${t.desc}`.toLowerCase().includes(term));
  }, [category, q]);

  if (!category) return <Navigate to="/404" replace />;
  const index = categories.findIndex((c) => c.id === category.id);
  const crumb = `${String(index + 1).padStart(2, '0')} / ${String(categories.length).padStart(2, '0')} · ${category.name}`;

  return (
    <div className="h-full overflow-y-auto" data-cat={category.id}>
      <BreadcrumbBar label={crumb} />
      <div className="mx-auto flex w-full max-w-[1180px] flex-col gap-6 px-4 pt-8 pb-24 md:px-10 md:pt-12">
        <header className="flex flex-col gap-4">
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12px] font-semibold text-[var(--ink-3)]">
            <Link to="/" className="hover:underline">Home</Link>
            <span>/</span>
            <Link to="/tools/" className="hover:underline">All tools</Link>
            <span>/</span>
            <span className="text-[var(--ink)]">{category.name}</span>
          </nav>
          <div className="flex flex-wrap items-end gap-4">
            <span className="flex size-12 items-center justify-center rounded-md border border-[var(--edge)] bg-[var(--cat)] text-[#111]">
              <CatIcon cat={category.id} className="size-6" />
            </span>
            <div>
              <h1 className="text-[44px] leading-[0.9] font-extrabold tracking-[-0.05em] md:text-[64px]">{category.title}</h1>
              <p className="mt-1 max-w-[60ch] text-[14px] text-[var(--ink-3)]">{category.desc}</p>
            </div>
            <span className="chip ms-auto chip-on font-mono">{categoryCounts[category.id] ?? toolsInCategory(category.id).length} tools</span>
          </div>
          <div className="relative max-w-xl">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[var(--ink-3)]" strokeWidth={2.5} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search ${category.name} tools…`}
              aria-label={`Search ${category.name} tools`}
              className="field h-10 w-full rounded-md ps-9 pe-3 text-[13.5px] font-semibold shadow-[var(--sh-sm)]"
            />
          </div>
        </header>

        {list.length === 0 ? (
          <div className="card-flat p-10 text-center">
            <p className="text-[15px] font-bold">No tools match “{q}”.</p>
            <button type="button" className="btn btn-secondary mt-4" onClick={() => setQ('')}>Clear search</button>
          </div>
        ) : (
          <ul className="grid items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((t) => <ToolDirCard key={t.href} tool={t} />)}
          </ul>
        )}
        <p className="text-center text-[12.5px] text-[var(--ink-3)]">
          {list.length} of {toolsInCategory(category.id).length} tools · Nothing you open leaves this device.
        </p>
      </div>
      <Footer />
    </div>
  );
}

export default function Category({ onSearch }: { onSearch: () => void }) {
  const { cat = '' } = useParams();
  if (!categoryById[cat]) return <Navigate to="/404" replace />;
  const page = categoryPages[cat];
  if (page) return <LiveCategoryPage catId={cat} page={page} onSearch={onSearch} />;
  return <GenericCategoryPage cat={cat} />;
}
