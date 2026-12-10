import React from 'react';
import {
  Activity,
  AlarmClock,
  Aperture,
  ArrowDownAZ,
  ArrowDownUp,
  ArrowLeftRight,
  ArrowRightLeft,
  Asterisk,
  AtSign,
  AudioLines,
  AudioWaveform,
  Banknote,
  Baseline,
  BetweenVerticalStart,
  Binary,
  Blend,
  Bold,
  BookOpen,
  BookOpenText,
  Box,
  Braces,
  Briefcase,
  Cake,
  Calculator,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Camera,
  CaseLower,
  CaseSensitive,
  CaseUpper,
  Check,
  ChevronDown,
  ChartColumn,
  Circle,
  CircleDollarSign,
  CircleDot,
  CircleSlash,
  Clapperboard,
  ClipboardList,
  Coffee,
  Clock4,
  Code,
  CodeXml,
  Coins,
  Columns2,
  Columns3,
  Contact,
  Copy,
  CopyCheck,
  CopyPlus,
  Cpu,
  Crop,
  Dices,
  Divide,
  Equal,
  Eye,
  FileArchive,
  FileBadge,
  FileCheck,
  FileCode,
  FileDiff,
  FileDigit,
  FileImage,
  FileKey,
  FileLock,
  FileMinus,
  FilePenLine,
  FileSearch,
  FileSignature,
  FileSpreadsheet,
  FileStack,
  FileType,
  Files,
  Film,
  Flame,
  Focus,
  FolderArchive,
  FolderOpen,
  FolderSearch,
  Frame,
  Fuel,
  Gauge,
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  GitCompareArrows,
  Globe,
  Grid2x2,
  Grid3x3,
  HandCoins,
  HardDrive,
  Hash,
  Headphones,
  Highlighter,
  Hourglass,
  Image,
  ImageDown,
  ImageMinus,
  ImagePlay,
  ImagePlus,
  Images,
  Infinity,
  Info,
  Italic,
  KeySquare,
  Keyboard,
  Landmark,
  Languages,
  Layers,
  LayoutGrid,
  LayoutPanelTop,
  Link2,
  ListFilter,
  ListMusic,
  ListOrdered,
  ListPlus,
  ListTree,
  Lock,
  LockOpen,
  Maximize,
  Merge,
  Mic,
  Minimize,
  Minimize2,
  MonitorUp,
  MousePointerClick,
  Network,
  Package,
  PackagePlus,
  PaintBucket,
  Paintbrush,
  PanelTop,
  Paperclip,
  PenLine,
  Percent,
  Phone,
  PiggyBank,
  Pilcrow,
  Pipette,
  Play,
  Presentation,
  Printer,
  QrCode,
  Quote,
  Radio,
  Receipt,
  ReceiptText,
  RefreshCw,
  RemoveFormatting,
  Repeat,
  Replace,
  Rewind,
  RotateCw,
  Rows3,
  Ruler,
  Scale,
  Scaling,
  ScanBarcode,
  ScanEye,
  ScanLine,
  ScanSearch,
  ScanText,
  ScrollText,
  ServerCog,
  Shapes,
  Sheet,
  ShieldBan,
  ShieldCheck,
  ShoppingCart,
  Shrink,
  Shuffle,
  Signature,
  Space,
  Sparkles,
  Split,
  Square,
  SquareDashed,
  SquareFunction,
  SquareRadical,
  SquareTerminal,
  Stamp,
  Strikethrough,
  Sun,
  SunMedium,
  Superscript,
  Table,
  Table2,
  Tag,
  Tags,
  Target,
  Terminal,
  TextCursor,
  TextCursorInput,
  TextQuote,
  Timer,
  TrendingUp,
  UserRound,
  Volume2,
  VolumeX,
  Wallet,
  WandSparkles,
  Webcam,
  Weight,
  WholeWord,
  Wifi,
  X,
  Zap,
  AlignLeft,
  BookMarked,
  Code2,
  FileAudio,
  FileCode2,
  FileJson,
  FileLock2,
  Fingerprint,
  FlipHorizontal2,
  FlipVertical2,
  Laugh,
  TextSelect,
  Wand2,
} from 'lucide-react';

export const catIcons: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  images: Image,
  pdf: FileTextV2,
  data: DatabaseV2,
  developer: Braces,
  text: TypeV2,
  design: PaletteV2,
  files: FolderOpen,
  utilities: Calculator,
  business: Briefcase,
  social: MegaphoneV2,
  security: ShieldCheck,
  media: Film,
};

export function CatIcon({ cat, className = 'size-5' }: { cat: string; className?: string }) {
  const Icon = catIcons[cat] || Braces;
  return <Icon className={className} aria-hidden="true" strokeWidth={2.25} />;
}

function BookBookmark({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 2v7.751a.25.25 0 0 0 .407.195l2.28-1.834a.5.5 0 0 1 .627 0l2.28 1.834A.25.25 0 0 0 16 9.751V2"/> <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H19a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H6.5a1 1 0 0 1 0-5H20"/>
    </svg>
  );
}
function FaceGrinning({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M15 10V9"/> <path d="M7.084 14.302a5.12 5.12 0 0 0 9.833 0 .24.24 0 0 0-.235-.302H7.32a.24.24 0 0 0-.235.302"/> <path d="M9 10V9"/> <circle cx="12" cy="12" r="10"/>
    </svg>
  );
}
function FileBraces({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="M10 12a1 1 0 0 0-1 1v1a1 1 0 0 1-1 1 1 1 0 0 1 1 1v1a1 1 0 0 0 1 1"/> <path d="M14 18a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1 1 1 0 0 1-1-1v-1a1 1 0 0 0-1-1"/>
    </svg>
  );
}
function FileCheckCorner({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10.5 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v6"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="m14 20 2 2 4-4"/>
    </svg>
  );
}
function FileCodeCorner({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 12.15V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-3.35"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="m5 16-3 3 3 3"/> <path d="m9 22 3-3-3-3"/>
    </svg>
  );
}
function FileHeadphone({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 6.835V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2h-.343"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="M2 19a2 2 0 0 1 4 0v1a2 2 0 0 1-4 0v-4a6 6 0 0 1 12 0v4a2 2 0 0 1-4 0v-1a2 2 0 0 1 4 0"/>
    </svg>
  );
}
function FileMinusCorner({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M20 14V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="M14 18h6"/>
    </svg>
  );
}
function FilePlay({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="M15.033 13.44a.647.647 0 0 1 0 1.12l-4.065 2.352a.645.645 0 0 1-.968-.56v-4.704a.645.645 0 0 1 .967-.56z"/>
    </svg>
  );
}
function FileTypeCorner({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 22h6a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v6"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="M3 16v-1.5a.5.5 0 0 1 .5-.5h7a.5.5 0 0 1 .5.5V16"/> <path d="M6 22h2"/> <path d="M7 14v8"/>
    </svg>
  );
}
function FileXCorner({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M11 22H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.706.706l3.588 3.588A2.4 2.4 0 0 1 20 8v5"/> <path d="M14 2v5a1 1 0 0 0 1 1h5"/> <path d="m15 17 5 5"/> <path d="m20 17-5 5"/>
    </svg>
  );
}
function FingerprintPattern({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/> <path d="M14 13.12c0 2.38 0 6.38-1 8.88"/> <path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/> <path d="M2 12a10 10 0 0 1 18-6"/> <path d="M2 16h.01"/> <path d="M21.8 16c.2-2 .131-5.354 0-6"/> <path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/> <path d="M8.65 22c.21-.66.45-1.32.57-2"/> <path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>
    </svg>
  );
}
function SquareDashedText({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M14 21h1"/> <path d="M14 3h1"/> <path d="M19 3a2 2 0 0 1 2 2"/> <path d="M21 14v1"/> <path d="M21 19a2 2 0 0 1-2 2"/> <path d="M21 9v1"/> <path d="M3 14v1"/> <path d="M3 9v1"/> <path d="M5 21a2 2 0 0 1-2-2"/> <path d="M5 3a2 2 0 0 0-2 2"/> <path d="M7 12h10"/> <path d="M7 16h6"/> <path d="M7 8h8"/> <path d="M9 21h1"/> <path d="M9 3h1"/>
    </svg>
  );
}
function SquareRoundCorner({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 11a8 8 0 0 0-8-8"/> <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>
    </svg>
  );
}
function TextAlignStart({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 5H3"/> <path d="M15 12H3"/> <path d="M17 19H3"/>
    </svg>
  );
}
function TextWrap({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m16 16-3 3 3 3"/> <path d="M3 12h14.5a1 1 0 0 1 0 7H13"/> <path d="M3 19h6"/> <path d="M3 5h18"/>
    </svg>
  );
}
function TrianglesCenterlineDashedHorizontal({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 12H8"/> <path d="M16 12h-2"/> <path d="M22 12h-2"/> <path d="M4 12H2"/> <path d="M7.298 20.288A1 1 0 0 0 8 22h8a1 1 0 0 0 .703-1.712l-3.991-3.99a1 1 0 0 0-1.424-.001z"/> <path d="M7.298 3.712A1 1 0 0 1 8 2h8a1 1 0 0 1 .703 1.712l-3.991 3.99a1 1 0 0 1-1.424.001z"/>
    </svg>
  );
}
function TrianglesCenterlineDashedVertical({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 14v2"/> <path d="M12 20v2"/> <path d="M12 2v2"/> <path d="M12 8v2"/> <path d="M20.288 16.703A1 1 0 0 0 22 16V8a1 1 0 0 0-1.712-.703l-3.99 3.991a1 1 0 0 0-.001 1.424z"/> <path d="M3.712 16.703A1 1 0 0 1 2 16V8a1 1 0 0 1 1.712-.703l3.99 3.991a1 1 0 0 1 .001 1.424z"/>
    </svg>
  );
}
function WavesHorizontal({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M2 12q2.5 2 5 0t5 0 5 0 5 0"/> <path d="M2 19q2.5 2 5 0t5 0 5 0 5 0"/> <path d="M2 5q2.5 2 5 0t5 0 5 0 5 0"/>
    </svg>
  );
}

function KeyRoundV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z" /> <circle cx="16.5" cy="7.5" r=".5" fill="currentColor" />
    </svg>
  );
}
function SigmaV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2" />
    </svg>
  );
}
function EraserV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 21H8a2 2 0 0 1-1.42-.587l-3.994-3.999a2 2 0 0 1 0-2.828l10-10a2 2 0 0 1 2.829 0l5.999 6a2 2 0 0 1 0 2.828L12.834 21" /> <path d="m5.082 11.09 8.828 8.828" />
    </svg>
  );
}
function MessageSquareTextV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M22 17a2 2 0 0 1-2 2H6.828a2 2 0 0 0-1.414.586l-2.202 2.202A.71.71 0 0 1 2 21.286V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2z" /> <path d="M7 11h10" /> <path d="M7 15h6" /> <path d="M7 7h8" />
    </svg>
  );
}
function ScissorsV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="6" cy="6" r="3" /> <path d="M8.12 8.12 12 12" /> <path d="M20 4 8.12 15.88" /> <circle cx="6" cy="18" r="3" /> <path d="M14.8 14.8 20 20" />
    </svg>
  );
}

function ClockV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}
function HouseV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" />
      <path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </svg>
  );
}
function SettingsV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function SearchV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m21 21-4.34-4.34" />
      <circle cx="11" cy="11" r="8" />
    </svg>
  );
}
function MailV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7" />
      <rect x="2" y="4" width="20" height="16" rx="2" />
    </svg>
  );
}
function FileTextV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" />
      <path d="M14 2v5a1 1 0 0 0 1 1h5" />
      <path d="M10 9H8" />
      <path d="M16 13H8" />
      <path d="M16 17H8" />
    </svg>
  );
}
function TypeV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 4v16" />
      <path d="M4 7V5a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v2" />
      <path d="M9 20h6" />
    </svg>
  );
}
function PaletteV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z" />
      <circle cx="13.5" cy="6.5" r=".5" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r=".5" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r=".5" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r=".5" fill="currentColor" />
    </svg>
  );
}
function MegaphoneV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M11 6a13 13 0 0 0 8.4-2.8A1 1 0 0 1 21 4v12a1 1 0 0 1-1.6.8A13 13 0 0 0 11 14H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z" />
      <path d="M6 14a12 12 0 0 0 2.4 7.2 2 2 0 0 0 3.2-2.4A8 8 0 0 1 10 14" />
      <path d="M8 6v8" />
    </svg>
  );
}

function AppWindowV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2" y="4" width="20" height="16" rx="2"></rect><path d="M10 4v4"></path><path d="M2 8h20"></path><path d="M6 4v4"></path>
    </svg>
  );
}
function CaptionsV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect width="18" height="14" x="3" y="5" rx="2" ry="2"></rect><path d="M7 15h4M15 15h2M7 11h2M13 11h4"></path>
    </svg>
  );
}
function ContrastV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10"></circle><path d="M12 18a6 6 0 0 0 0-12v12z"></path>
    </svg>
  );
}
function DatabaseV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <ellipse cx="12" cy="5" rx="9" ry="3"></ellipse><path d="M3 5V19A9 3 0 0 0 21 19V5"></path><path d="M3 12A9 3 0 0 0 21 12"></path>
    </svg>
  );
}
function DropletV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"></path>
    </svg>
  );
}
function DropletsV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05z"></path><path d="M12.56 6.6A10.97 10.97 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97"></path>
    </svg>
  );
}
function EyeOffV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"></path><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"></path><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"></path><path d="m2 2 20 20"></path>
    </svg>
  );
}
function ImageOffV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <line x1="2" x2="22" y1="2" y2="22"></line><path d="M10.41 10.41a2 2 0 1 1-2.83-2.83"></path><line x1="13.5" x2="6" y1="13.5" y2="21"></line><line x1="18" x2="21" y1="12" y2="15"></line><path d="M3.59 3.59A1.99 1.99 0 0 0 3 5v14a2 2 0 0 0 2 2h14c.55 0 1.052-.22 1.41-.59"></path><path d="M21 15V5a2 2 0 0 0-2-2H9"></path>
    </svg>
  );
}
function MountainV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m8 3 4 8 5-5 5 15H2L8 3z"></path>
    </svg>
  );
}
function SmartphoneV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect width="14" height="20" x="5" y="2" rx="2" ry="2"></rect><path d="M12 18h.01"></path>
    </svg>
  );
}
function FileOutputV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4.226 20.925A2 2 0 0 0 6 22h12a2 2 0 0 0 2-2V8a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 14 2H6a2 2 0 0 0-2 2v3.127"></path><path d="M14 2v5a1 1 0 0 0 1 1h5"></path><path d="m5 11-3 3"></path><path d="m5 17-3-3h10"></path>
    </svg>
  );
}
function ShieldOffV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="m2 2 20 20"></path><path d="M5 5a1 1 0 0 0-1 1v7c0 5 3.5 7.5 7.67 8.94a1 1 0 0 0 .67.01c2.35-.82 4.48-1.97 5.9-3.71"></path><path d="M9.309 3.652A12.252 12.252 0 0 0 11.24 2.28a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1v7a9.784 9.784 0 0 1-.08 1.264"></path>
    </svg>
  );
}
function SquareSplitHorizontalV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 2v20"></path><path d="M16 3h3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-3"></path><path d="M8 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3"></path>
    </svg>
  );
}
function CalendarClockV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M16 14v2.2l1.6 1"></path><path d="M16 2v3"></path><path d="M21 7.338V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h2.338"></path><path d="M3 9h5.859"></path><path d="M8 2v3"></path><circle cx="16" cy="16" r="6"></circle>
    </svg>
  );
}
function LinkV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
    </svg>
  );
}
function MonitorSmartphoneV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M18 8V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h8"></path><path d="M10 19v-3.96 3.15"></path><path d="M7 19h5"></path><rect width="6" height="10" x="16" y="12" rx="2"></rect>
    </svg>
  );
}
function RegexV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M17 3v10"></path><path d="m12.67 5.5 8.66 5"></path><path d="m12.67 10.5 8.66-5"></path><path d="M9 17a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2v-2z"></path>
    </svg>
  );
}
function SendV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"></path><path d="m21.854 2.147-10.94 10.939"></path>
    </svg>
  );
}
function PackageOpenV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M12 22v-9"></path><path d="M15.17 2.21a1.67 1.67 0 0 1 1.63 0L21 4.57a1.93 1.93 0 0 1 0 3.36L8.82 14.79a1.655 1.655 0 0 1-1.64 0L3 12.43a1.93 1.93 0 0 1 0-3.36z"></path><path d="M20 13v3.87a2.06 2.06 0 0 1-1.11 1.83l-6 3.08a1.93 1.93 0 0 1-1.78 0l-6-3.08A2.06 2.06 0 0 1 4 16.87V13"></path><path d="M21 12.43a1.93 1.93 0 0 0 0-3.36L8.83 2.2a1.64 1.64 0 0 0-1.63 0L3 4.57a1.93 1.93 0 0 0 0 3.36l12.18 6.86a1.636 1.636 0 0 0 1.63 0z"></path>
    </svg>
  );
}
function BadgePercentV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"></path><path d="m15 9-6 6"></path><path d="M9 9h.01"></path><path d="M15 15h.01"></path>
    </svg>
  );
}
function EarthV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21.54 15H17a2 2 0 0 0-2 2v4.54"></path><path d="M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17"></path><path d="M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05"></path><circle cx="12" cy="12" r="10"></circle>
    </svg>
  );
}
function FootprintsV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"></path><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"></path><path d="M16 17h4"></path><path d="M4 13h4"></path>
    </svg>
  );
}
function ThermometerV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0Z"></path>
    </svg>
  );
}
function BadgeDollarSignV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"></path><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"></path><path d="M12 18V6"></path>
    </svg>
  );
}
function MusicV2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9 18V5l12-2v13"></path><circle cx="6" cy="18" r="3"></circle><circle cx="18" cy="16" r="3"></circle>
    </svg>
  );
}
function Music2V2({ className, strokeWidth = 2.25 }: { className?: string; strokeWidth?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="8" cy="18" r="4"></circle><path d="M12 18V2l7 4"></path>
    </svg>
  );
}

const liveIcons: Record<string, React.ComponentType<{ className?: string; strokeWidth?: number }>> = {
  'activity': Activity,   'alarm-clock': AlarmClock,   'aperture': Aperture,   'app-window': AppWindowV2,   'arrow-down-a-z': ArrowDownAZ,
  'arrow-down-up': ArrowDownUp,   'arrow-left-right': ArrowLeftRight,   'arrow-right-left': ArrowRightLeft,   'asterisk': Asterisk,   'at-sign': AtSign,
  'audio-lines': AudioLines,   'audio-waveform': AudioWaveform,   'badge-dollar-sign': BadgeDollarSignV2,   'badge-percent': BadgePercentV2,   'banknote': Banknote,
  'baseline': Baseline,   'between-vertical-start': BetweenVerticalStart,   'binary': Binary,   'blend': Blend,   'bold': Bold,
  'book-open': BookOpen,   'book-open-text': BookOpenText,   'box': Box,   'braces': Braces,   'briefcase': Briefcase,
  'cake': Cake,   'calculator': Calculator,   'calendar-clock': CalendarClockV2,   'calendar-days': CalendarDays,   'calendar-plus': CalendarPlus,
  'calendar-range': CalendarRange,   'camera': Camera,   'captions': CaptionsV2,   'case-lower': CaseLower,   'case-sensitive': CaseSensitive,
  'case-upper': CaseUpper,   'chart-column': ChartColumn,   'check': Check,   'chevron-down': ChevronDown,   'circle': Circle,   'circle-dollar-sign': CircleDollarSign,   'circle-dot': CircleDot,
  'circle-slash': CircleSlash,   'clapperboard': Clapperboard,   'clipboard-list': ClipboardList,   'clock': ClockV2,   'clock-4': Clock4,
  'code': Code,   'code-xml': CodeXml,   'coffee': Coffee,   'coins': Coins,   'columns-2': Columns2,   'columns-3': Columns3,
  'contact': Contact,   'contrast': ContrastV2,   'copy': Copy,   'copy-check': CopyCheck,   'copy-plus': CopyPlus,
  'cpu': Cpu,   'crop': Crop,   'database': DatabaseV2,   'dices': Dices,   'divide': Divide,
  'droplet': DropletV2,   'droplets': DropletsV2,   'earth': EarthV2,   'equal': Equal,   'eraser': EraserV2,
  'eye': Eye,   'eye-off': EyeOffV2,   'file-archive': FileArchive,   'file-badge': FileBadge,   'file-check': FileCheck,
  'file-code': FileCode,   'file-diff': FileDiff,   'file-digit': FileDigit,   'file-image': FileImage,   'file-key': FileKey,
  'file-lock': FileLock,   'file-minus': FileMinus,   'file-output': FileOutputV2,   'file-pen-line': FilePenLine,   'file-search': FileSearch,   'file-signature': FileSignature,
  'file-spreadsheet': FileSpreadsheet,   'file-stack': FileStack,   'file-text': FileTextV2,   'file-type': FileType,   'files': Files,
  'film': Film,   'flame': Flame,   'focus': Focus,   'folder-archive': FolderArchive,   'folder-open': FolderOpen,   'folder-search': FolderSearch,
  'footprints': FootprintsV2,   'frame': Frame,   'fuel': Fuel,   'gauge': Gauge,   'git-branch': GitBranch,
  'git-commit-horizontal': GitCommitHorizontal,   'git-compare': GitCompare,   'git-compare-arrows': GitCompareArrows,   'globe': Globe,   'grid-2x2': Grid2x2,
  'grid-3x3': Grid3x3,   'hand-coins': HandCoins,   'hard-drive': HardDrive,   'hash': Hash,   'headphones': Headphones,
  'highlighter': Highlighter,   'home': HouseV2,   'hourglass': Hourglass,   'house': HouseV2,   'image': Image,   'image-down': ImageDown,   'image-minus': ImageMinus,
  'image-off': ImageOffV2,   'image-play': ImagePlay,   'image-plus': ImagePlus,   'images': Images,   'infinity': Infinity,
  'info': Info,   'italic': Italic,   'key-round': KeyRoundV2,   'key-square': KeySquare,   'keyboard': Keyboard,
  'landmark': Landmark,   'languages': Languages,   'layers': Layers,   'layout-grid': LayoutGrid,   'layout-panel-top': LayoutPanelTop,
  'link': LinkV2,   'link-2': Link2,   'list-filter': ListFilter,   'list-music': ListMusic,   'list-ordered': ListOrdered,
  'list-plus': ListPlus,   'list-tree': ListTree,   'lock': Lock,   'lock-open': LockOpen,   'mail': MailV2,
  'maximize': Maximize,   'megaphone': MegaphoneV2,   'merge': Merge,   'message-square-text': MessageSquareTextV2,   'mic': Mic,
  'minimize': Minimize,   'minimize-2': Minimize2,   'monitor-smartphone': MonitorSmartphoneV2,   'monitor-up': MonitorUp,   'mountain': MountainV2,
  'mouse-pointer-click': MousePointerClick,   'music': MusicV2,   'music-2': Music2V2,   'network': Network,   'package': Package,
  'package-open': PackageOpenV2,   'package-plus': PackagePlus,   'paint-bucket': PaintBucket,   'paintbrush': Paintbrush,   'palette': PaletteV2,
  'panel-top': PanelTop,   'paperclip': Paperclip,   'pen-line': PenLine,   'percent': Percent,   'phone': Phone,
  'piggy-bank': PiggyBank,   'pilcrow': Pilcrow,   'pipette': Pipette,   'play': Play,   'presentation': Presentation,
  'printer': Printer,   'qr-code': QrCode,   'quote': Quote,   'radio': Radio,   'receipt': Receipt,
  'receipt-text': ReceiptText,   'refresh-cw': RefreshCw,   'regex': RegexV2,   'remove-formatting': RemoveFormatting,   'repeat': Repeat,
  'replace': Replace,   'rewind': Rewind,   'rotate-cw': RotateCw,   'rows-3': Rows3,   'ruler': Ruler,
  'scale': Scale,   'scaling': Scaling,   'scan-barcode': ScanBarcode,   'scan-eye': ScanEye,   'scan-line': ScanLine,
  'scan-search': ScanSearch,   'scan-text': ScanText,   'scissors': ScissorsV2,   'scroll-text': ScrollText,   'search': SearchV2,
  'send': SendV2,   'server-cog': ServerCog,   'settings': SettingsV2,   'shapes': Shapes,   'sheet': Sheet,   'shield-ban': ShieldBan,
  'shield-check': ShieldCheck,   'shield-off': ShieldOffV2,   'shopping-cart': ShoppingCart,   'shrink': Shrink,   'shuffle': Shuffle,
  'sigma': SigmaV2,   'signature': Signature,   'smartphone': SmartphoneV2,   'space': Space,   'sparkles': Sparkles,
  'split': Split,   'square': Square,   'square-dashed': SquareDashed,   'square-function': SquareFunction,   'square-radical': SquareRadical,
  'square-split-horizontal': SquareSplitHorizontalV2,   'square-terminal': SquareTerminal,   'stamp': Stamp,   'strikethrough': Strikethrough,   'sun': Sun,
  'sun-medium': SunMedium,   'superscript': Superscript,   'table': Table,   'table-2': Table2,   'tag': Tag,
  'tags': Tags,   'target': Target,   'terminal': Terminal,   'text-cursor': TextCursor,   'text-cursor-input': TextCursorInput,
  'text-quote': TextQuote,   'thermometer': ThermometerV2,   'timer': Timer,   'trending-up': TrendingUp,   'type': TypeV2,
  'user-round': UserRound,   'volume-2': Volume2,   'volume-x': VolumeX,   'wallet': Wallet,   'wand-sparkles': WandSparkles,
  'webcam': Webcam,   'weight': Weight,   'whole-word': WholeWord,   'wifi': Wifi,   'x': X,   'zap': Zap,
  'book-bookmark': BookBookmark,   'face-grinning': FaceGrinning,   'file-braces': FileBraces,   'file-check-corner': FileCheckCorner,   'file-code-corner': FileCodeCorner,
  'file-headphone': FileHeadphone,   'file-minus-corner': FileMinusCorner,   'file-play': FilePlay,   'file-type-corner': FileTypeCorner,   'file-x-corner': FileXCorner,
  'fingerprint-pattern': FingerprintPattern,   'square-dashed-text': SquareDashedText,   'square-round-corner': SquareRoundCorner,   'text-align-start': TextAlignStart,   'text-wrap': TextWrap,
  'triangles-centerline-dashed-horizontal': TrianglesCenterlineDashedHorizontal,   'triangles-centerline-dashed-vertical': TrianglesCenterlineDashedVertical,   'waves-horizontal': WavesHorizontal,
  'align-left': AlignLeft,
  'arrow-down-az': ArrowDownAZ,
  'book-marked': BookMarked,
  'code2': Code2,
  'columns2': Columns2,
  'columns3': Columns3,
  'file-audio': FileAudio,
  'file-code2': FileCode2,
  'file-json': FileJson,
  'file-lock2': FileLock2,
  'fingerprint': Fingerprint,
  'flip-horizontal2': FlipHorizontal2,
  'flip-vertical2': FlipVertical2,
  'grid2x2': Grid2x2,
  'grid3x3': Grid3x3,
  'laugh': Laugh,
  'link2': Link2,
  'minimize2': Minimize2,
  'rows3': Rows3,
  'text-select': TextSelect,
  'wand2': Wand2,
};

export function LiveIcon({
  name,
  className = 'size-5',
  strokeWidth = 2.25,
}: {
  name: string;
  className?: string;
  strokeWidth?: number;
}) {
  const Icon = liveIcons[name] || Braces;
  return <Icon className={className} aria-hidden="true" strokeWidth={strokeWidth} />;
}

export function LogoMark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="shrink-0">
      <rect x="1" y="1" width="22" height="22" rx="3" fill="#111" />
      <rect x="3" y="3" width="8" height="8" rx="1" fill="#ffd84d" />
      <rect x="13" y="3" width="8" height="8" rx="1" fill="#4d6fff" />
      <rect x="3" y="13" width="8" height="8" rx="1" fill="#ff6b5e" />
      <rect x="13" y="13" width="8" height="8" rx="1" fill="#b8f34a" />
    </svg>
  );
}

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2.5">
      <LogoMark size={size} />
      <span className="text-[17px] leading-none font-black tracking-[-0.04em] text-primary uppercase">Jellykit</span>
    </span>
  );
}
