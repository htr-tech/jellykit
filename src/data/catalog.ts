import raw from './catalog.json';

export type Tool = {
  slug: string;
  name: string;
  desc: string;
  cat: string;
  catName: string;
};

export type Category = {
  id: string;
  name: string;
  title: string;
  desc: string;
  color: string;
  icon: string;
};

export const tools: Tool[] = raw as Tool[];

export const categories: Category[] = [
  { id: 'images', name: 'Images', title: 'Image tools', desc: 'Edit, convert, optimize and transform images locally.', color: 'var(--blue)', icon: 'image' },
  { id: 'pdf', name: 'PDF', title: 'PDF tools', desc: 'Work with PDFs privately. Merge, split, organize, sign and convert.', color: 'var(--coral)', icon: 'file-text' },
  { id: 'data', name: 'Data', title: 'Data tools', desc: 'Explore, clean, chart and convert CSV and JSON.', color: 'var(--acid)', icon: 'database' },
  { id: 'developer', name: 'Developer', title: 'Developer tools', desc: 'Formatters, encoders, decoders, generators and references.', color: 'var(--lavender)', icon: 'braces' },
  { id: 'text', name: 'Text', title: 'Text tools', desc: 'Write, clean, count and transform text.', color: 'var(--yellow)', icon: 'type' },
  { id: 'design', name: 'Design', title: 'Design tools', desc: 'Color, gradients, CSS, SVG and typography.', color: 'var(--pink)', icon: 'palette' },
  { id: 'files', name: 'Files', title: 'File tools', desc: 'Inspect, archive, rename, compare and analyze files.', color: 'var(--mint)', icon: 'folder-open' },
  { id: 'utilities', name: 'Utilities', title: 'Utilities', desc: 'Unit converters and everyday calculators.', color: 'var(--orange)', icon: 'calculator' },
  { id: 'business', name: 'Business', title: 'Business tools', desc: 'Invoices, receipts, quotes and the numbers behind a business.', color: 'var(--tan)', icon: 'briefcase' },
  { id: 'social', name: 'Social', title: 'Social media tools', desc: 'Post images, captions, hashtags and character limits for every platform.', color: 'var(--rose)', icon: 'megaphone' },
  { id: 'security', name: 'Security', title: 'Privacy & security', desc: 'Passwords, encryption, keys and redaction.', color: 'var(--cyan)', icon: 'shield-check' },
  { id: 'media', name: 'Media', title: 'Media tools', desc: 'Inspect and trim audio, extract video frames, make GIFs.', color: 'var(--magenta)', icon: 'film' },
];

export const categoryById = Object.fromEntries(categories.map((c) => [c.id, c]));

export const toolBySlug = Object.fromEntries(tools.map((t) => [t.slug, t]));

export function toolsInCategory(cat: string): Tool[] {
  return tools.filter((t) => t.cat === cat);
}

export function categoryCount(cat: string): number {
  return toolsInCategory(cat).length;
}

export const quickActions = [
  'photo-editor', 'image-compress', 'image-convert', 'pdf-merge', 'pdf-split', 'pdf-compress',
  'csv-studio', 'json-formatter', 'password-generator', 'unit-converter', 'zip-create', 'word-counter',
];

export const commonTasks = [
  'jpg-to-png', 'png-to-jpg', 'webp-to-jpg', 'webp-to-png', 'remove-background', 'pdf-to-jpg',
  'pdf-sign', 'pdf-protect', 'pdf-watermark', 'pdf-to-text', 'svg-to-png',
];

export const featuredByCategory: Record<string, string[]> = {
  images: ['photo-editor', 'screenshot-studio', 'image-compress', 'image-convert', 'image-resize', 'image-crop'],
  pdf: ['pdf-editor', 'pdf-studio', 'pdf-compress'],
  data: ['csv-studio', 'json-studio'],
  developer: ['regex-tester', 'diff-checker', 'jwt-decoder', 'regex-library', 'base64', 'base64-decode'],
  text: ['markdown-editor', 'text-cleaner'],
  design: ['color-tools', 'gradient-generator'],
  files: ['file-inspector', 'zip-tool', 'batch-images', 'zip-create', 'file-type-detector'],
  utilities: ['scientific-calculator-pro', 'unit-converter', 'compound-interest', 'qr-generator', 'unix-timestamp', 'aspect-ratio'],
  business: ['invoice-generator', 'receipt-generator'],
  social: ['social-image-maker', 'social-character-counter', 'caption-formatter'],
  security: ['password-generator', 'passphrase-generator', 'random-string', 'secret-generator', 'exif-viewer'],
  media: ['audio-inspector', 'audio-trimmer', 'video-frames'],
};

export const mostUsed = [
  'word-counter', 'image-compress', 'pdf-merge', 'photo-editor', 'image-convert', 'json-formatter',
  'pdf-editor', 'base64', 'password-generator', 'unit-converter', 'csv-studio', 'image-resize',
  'pdf-split', 'character-counter', 'case-converter', 'qr-generator', 'color-tools', 'markdown-editor',
  'hash-generator', 'uuid-generator',
];
