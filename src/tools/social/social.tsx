import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { Download, ImagePlus, X } from 'lucide-react';
import {
  Button,
  Checkbox,
  ColorInput,
  CopyButton,
  Field,
  Input,
  NumberInput,
  PanelSection,
  SegmentedControl,
  Select,
  Slider,
  Textarea,
  ToolActions,
  ToolLayout,
  ToolPage,
  TransformLayout,
  cn,
  downloadBlob,
  useDropTarget,
  useFilePicker,
  usePasteFiles,
  useTextHandoff,
  useToolStatus,
} from '../shared/kit';


type TextInitial = { text?: string; files?: File[] } | null | undefined;

type SegmenterCtor = new (
  locales?: string | string[],
  options?: { granularity: 'grapheme' },
) => { segment(input: string): Iterable<{ segment: string }> };

const Segmenter = (Intl as unknown as { Segmenter?: SegmenterCtor }).Segmenter;

function graphemes(text: string): string[] {
  if (Segmenter) {
    return Array.from(new Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (entry) => entry.segment);
  }
  return Array.from(text);
}

const URL_PATTERN = /https?:\/\/[^\s]+|(?:www\.)[^\s]+/gi;

type PlatformLimit = {
  id: string;
  label: string;
  limit: number;
  weighted?: boolean;
  note?: string;
};

const PLATFORM_LIMITS: PlatformLimit[] = [
  { id: 'x', label: 'X / Twitter post', limit: 280, weighted: true, note: 'Links count as 23; most emoji and CJK count as 2' },
  { id: 'threads', label: 'Threads post', limit: 500 },
  { id: 'bluesky', label: 'Bluesky post', limit: 300 },
  { id: 'mastodon', label: 'Mastodon (default)', limit: 500 },
  { id: 'instagram', label: 'Instagram caption', limit: 2200, note: 'Only ~125 characters show before “more”' },
  { id: 'instagram-bio', label: 'Instagram bio', limit: 150 },
  { id: 'linkedin', label: 'LinkedIn post', limit: 3000, note: '~210 characters show before “see more”' },
  { id: 'linkedin-headline', label: 'LinkedIn headline', limit: 220 },
  { id: 'facebook', label: 'Facebook post', limit: 63206 },
  { id: 'tiktok', label: 'TikTok caption', limit: 4000 },
  { id: 'youtube-title', label: 'YouTube title', limit: 100 },
  { id: 'youtube-description', label: 'YouTube description', limit: 5000 },
  { id: 'pinterest', label: 'Pinterest description', limit: 500 },
  { id: 'meta-title', label: 'SEO title tag', limit: 60, note: 'Google truncates around 50–60 characters' },
  { id: 'meta-description', label: 'SEO meta description', limit: 160 },
  { id: 'sms', label: 'SMS (one segment)', limit: 160, note: '70 if the message contains non-GSM characters' },
];

function lengthFor(platform: PlatformLimit, text: string): number {
  if (platform.weighted) {
    let total = 0;
    const rest = text.replace(URL_PATTERN, () => {
      total += 23;
      return '';
    });
    for (const g of graphemes(rest)) {
      const cp = g.codePointAt(0) ?? 0;
      total +=
        (cp <= 4351 || (cp >= 8192 && cp <= 8205) || (cp >= 8208 && cp <= 8223) || (cp >= 8242 && cp <= 8247)) && g.length <= 2
          ? 1
          : 2;
    }
    return total;
  }
  if (platform.id === 'sms') {
    return /^[\n\r -~£¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ¡ÄÖÑÜ§¿äöñüà€]*$/.test(text) ? text.length : Math.ceil((160 * Array.from(text).length) / 70);
  }
  return graphemes(text).length;
}

type CaptionOptions = {
  keepBlankLines: boolean;
  trimLines: boolean;
  collapseSpaces: boolean;
  hashtagsAtEnd: boolean;
  separator: 'dots' | 'none';
};

function formatCaption(text: string, options: CaptionOptions): string {
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  if (options.trimLines) lines = lines.map((line) => line.trim());
  if (options.collapseSpaces) lines = lines.map((line) => line.replace(/[ \t]{2,}/g, ' '));
  const tags: string[] = [];
  if (options.hashtagsAtEnd) {
    lines = lines.map((line) =>
      line.replace(/(^|\s)(#[\p{L}\p{N}_]+)/gu, (_match, lead: string, tag: string) => {
        tags.push(tag);
        return lead;
      }).trimEnd(),
    );
  }
  const uniqueTags = [...new Set(tags)];
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  lines = lines.filter((line, i) => line.trim() || (i > 0 && Boolean(lines[i - 1].trim())));
  if (options.keepBlankLines) lines = lines.map((line) => (line.trim() ? line : '⠀'));
  let out = lines.join('\n');
  if (uniqueTags.length) {
    out += (options.separator === 'dots' ? '\n\u2800\n.\n.\n.\n' : '\n\n') + uniqueTags.join(' ');
  }
  return out;
}

type HashtagOptions = { style: 'camel' | 'lower' | 'keep'; max: number; sort: boolean };

function formatHashtags(text: string, options: HashtagOptions): { tags: string[]; dropped: number } {
  const raw = text
    .split(/[\n,]+|(?=#)/)
    .map((part) => part.replace(/^#+/, '').trim())
    .filter(Boolean);
  const seen = new Set<string>();
  let tags: string[] = [];
  for (const item of raw) {
    const words = item.split(/[^\p{L}\p{N}_]+/u).filter(Boolean);
    if (!words.length) continue;
    const tag =
      options.style === 'camel'
        ? words.map((word, i) => (i === 0 && words.length === 1 ? word : word[0].toUpperCase() + word.slice(1))).join('')
        : options.style === 'lower'
          ? words.join('').toLowerCase()
          : words.join('');
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      tags.push(`#${tag}`);
    }
  }
  if (options.sort) tags = tags.sort((a, b) => a.localeCompare(b));
  const dropped = Math.max(0, tags.length - options.max);
  return { tags: tags.slice(0, options.max), dropped };
}


function SocialCounter({ initial }: { initial?: TextInitial }) {
  const [text, setText] = useState(
    'Everything you need, right in your browser. Your files never leave your device ✨ https://example.com/jellykit',
  );
  useTextHandoff(initial, setText);
  const rows = useMemo(() => PLATFORM_LIMITS.map((p) => ({ p, n: lengthFor(p, text) })), [text]);
  const overCount = rows.filter((row) => row.n > row.p.limit).length;
  useToolStatus(
    overCount
      ? { text: `Too long for ${overCount} platform${overCount === 1 ? '' : 's'}`, tone: 'error' }
      : 'Fits every platform listed',
  );

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section className="card flex flex-col gap-2 p-4">
          <Field label="Your post">
            {(id) => <Textarea id={id} rows={12} value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
          <div className="flex items-center gap-2">
            <CopyButton text={text} />
            <span className="ml-auto font-mono text-xs">
              {Array.from(text).length} characters · {text.trim() ? text.trim().split(/\s+/).length : 0} words
            </span>
          </div>
        </section>
        <ul className="card flex flex-col divide-y-2 divide-[var(--line-soft)] p-2" aria-label="Platform limits">
          {rows.map(({ p, n }) => {
            const ratio = Math.min(1, n / p.limit);
            const over = n > p.limit;
            return (
              <li key={p.id} className="flex flex-col gap-1 px-2 py-2">
                <div className="flex items-baseline gap-2">
                  <span className="text-[13.5px] font-bold">{p.label}</span>
                  <span className={cn('ml-auto font-mono text-xs font-black', over && 'text-danger')}>
                    {n.toLocaleString()} / {p.limit.toLocaleString()}
                  </span>
                </div>
                <div
                  className="h-2.5 overflow-hidden rounded-[3px] border border-[var(--edge)] bg-[var(--surface-2)]"
                  role="meter"
                  aria-valuemin={0}
                  aria-valuemax={p.limit}
                  aria-valuenow={n}
                  aria-label={`${p.label} usage`}
                >
                  <div
                    className={cn('h-full', over ? 'bg-[var(--coral)]' : 'bg-[var(--cat)]')}
                    style={{ width: `${100 * ratio}%` }}
                  />
                </div>
                {(over || p.note) && (
                  <span className={cn('text-[11px]', over ? 'font-bold text-danger' : 'text-secondary')}>
                    {over ? `${(n - p.limit).toLocaleString()} over the limit` : p.note}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </ToolPage>
  );
}

function CaptionFormatter({ initial }: { initial?: TextInitial }) {
  const [text, setText] = useState(
    'Golden hour at the pier 🌅 #sunset\n\n\nShot on my phone, edited in Jellykit.\n\n#photography #sunset #travel',
  );
  const [options, setOptions] = useState<CaptionOptions>({
    keepBlankLines: true,
    trimLines: true,
    collapseSpaces: true,
    hashtagsAtEnd: true,
    separator: 'dots',
  });
  useTextHandoff(initial, setText);
  const output = formatCaption(text, options);
  useToolStatus(`${Array.from(output).length} / 2,200 characters (Instagram)`);

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={output}
      inputLabel="Caption"
      outputLabel="Formatted"
      options={
        <>
          <Checkbox
            label="Keep blank lines (Instagram-safe)"
            checked={options.keepBlankLines}
            onChange={(v) => setOptions({ ...options, keepBlankLines: v })}
          />
          <Checkbox label="Trim lines" checked={options.trimLines} onChange={(v) => setOptions({ ...options, trimLines: v })} />
          <Checkbox
            label="Collapse extra spaces"
            checked={options.collapseSpaces}
            onChange={(v) => setOptions({ ...options, collapseSpaces: v })}
          />
          <Checkbox
            label="Move hashtags to the end"
            checked={options.hashtagsAtEnd}
            onChange={(v) => setOptions({ ...options, hashtagsAtEnd: v })}
          />
          {options.hashtagsAtEnd && (
            <SegmentedControl
              label="Separator"
              size="xs"
              value={options.separator}
              onChange={(v) => setOptions({ ...options, separator: v })}
              options={[
                { value: 'dots', label: 'Dots' },
                { value: 'none', label: 'Blank line' },
              ]}
            />
          )}
        </>
      }
    />
  );
}

function HashtagFormatter({ initial }: { initial?: TextInitial }) {
  const [text, setText] = useState('summer vibes\ntravel photography\n#Travel\nnew york city, street food');
  const [style, setStyle] = useState<'camel' | 'lower' | 'keep'>('camel');
  const [max, setMax] = useState(30);
  const [sort, setSort] = useState(false);
  useTextHandoff(initial, setText);
  const result = formatHashtags(text, { style, max, sort });
  useToolStatus(
    result.dropped
      ? { text: `${result.tags.length} hashtags · ${result.dropped} over the limit dropped`, tone: 'error' }
      : `${result.tags.length} hashtags`,
  );

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={result.tags.join(' ')}
      inputLabel="Words or phrases"
      outputLabel="Hashtags"
      options={
        <>
          <SegmentedControl
            label="Style"
            value={style}
            onChange={setStyle}
            options={[
              { value: 'camel', label: '#CamelCase' },
              { value: 'lower', label: '#lowercase' },
              { value: 'keep', label: '#AsTyped' },
            ]}
          />
          <Field label="Max" className="min-w-[95px]">
            {(id) => <NumberInput id={id} value={max} min={1} max={100} onChange={setMax} />}
          </Field>
          <Checkbox label="Sort A–Z" checked={sort} onChange={setSort} />
        </>
      }
    />
  );
}


type NumberingMode = 'slash' | 'paren' | 'none';

const numbering = (index: number, total: number, mode: NumberingMode): string =>
  mode === 'slash' ? ` ${index}/${total}` : mode === 'paren' ? ` (${index}/${total})` : '';

function chunkParagraphs(text: string, limit: number, measure: (s: string) => number): string[] {
  const pieces: string[] = [];
  for (const paragraph of text.split(/\n{2,}/)) {
    for (const sentence of paragraph.match(/[^.!?…]+(?:[.!?…]+["'”’)\]]*|$)\s*/g) ?? [paragraph]) {
      if (measure(sentence.trim()) <= limit) {
        pieces.push(sentence);
      } else {
        for (const word of sentence.split(/(?<=\s)/)) {
          if (measure(word) <= limit) {
            pieces.push(word);
          } else {
            let chunk = '';
            for (const ch of word) {
              if (chunk && measure(chunk + ch) > limit) {
                pieces.push(chunk);
                chunk = '';
              }
              chunk += ch;
            }
            if (chunk) pieces.push(chunk);
          }
        }
      }
    }
    pieces.push('\n\n');
  }
  pieces.pop();
  return pieces;
}

function packPieces(
  pieces: string[],
  limitAt: (index: number) => number,
  measure: (s: string) => number,
): string[] {
  const posts: string[] = [];
  let current = '';
  for (const piece of pieces) {
    if (piece === '\n\n') {
      if (current.trim()) current = `${current.trimEnd()}\n\n`;
      continue;
    }
    const next = current + piece;
    if (measure(next.trim()) <= limitAt(posts.length + 1) || !current.trim()) {
      current = next;
    } else {
      posts.push(current.trim());
      current = piece.trimStart();
    }
  }
  if (current.trim()) posts.push(current.trim());
  return posts;
}

const THREAD_SAMPLE = `Here’s how I process files without uploading them anywhere. Everything happens in the browser: images are decoded with createImageBitmap, edited on a canvas and encoded again.

PDFs are parsed with pdf-lib and rendered with pdf.js. Heavy work runs in Web Workers so the page never freezes, and the app works offline once it’s loaded.

The result: no accounts, no servers, no waiting for uploads, and nothing about your files leaves your device.`;

const THREAD_PLATFORMS = PLATFORM_LIMITS.filter((p) => ['x', 'threads', 'bluesky', 'mastodon', 'sms'].includes(p.id));

function ThreadSplitter({ initial }: { initial?: TextInitial }) {
  const [text, setText] = useState(THREAD_SAMPLE);
  const [platformId, setPlatformId] = useState('x');
  const [mode, setMode] = useState<NumberingMode>('slash');
  useTextHandoff(initial, setText);
  const platform = THREAD_PLATFORMS.find((p) => p.id === platformId) ?? THREAD_PLATFORMS[0];
  const posts = useMemo(() => {
    const measure = (s: string) => lengthFor(platform, s);
    const clean = text.replace(/\r\n/g, '\n').trim();
    if (!clean) return [];
    let candidate = 1;
    for (let i = 0; i < 4; i++) {
      const limitAt = (n: number) => platform.limit - measure(numbering(n, candidate, mode));
      const packed = packPieces(chunkParagraphs(clean, limitAt(candidate), measure), limitAt, measure);
      if (packed.length === 1 && mode !== 'none' && measure(clean) <= platform.limit) return [clean];
      if (String(packed.length).length === String(candidate).length && packed.length <= candidate) {
        return packed.map((post, idx) => post + (packed.length > 1 ? numbering(idx + 1, packed.length, mode) : ''));
      }
      candidate = packed.length;
    }
    const lim = platform.limit - measure(numbering(candidate, candidate, mode));
    const packed = packPieces(chunkParagraphs(clean, lim, measure), () => lim, measure);
    return packed.map((post, idx) => post + (packed.length > 1 ? numbering(idx + 1, packed.length, mode) : ''));
  }, [text, platform, mode]);
  useToolStatus(
    posts.length ? `${posts.length} post${posts.length === 1 ? '' : 's'} · ${platform.label} limit ${platform.limit}` : 'Paste your text',
  );

  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Platform" className="min-w-[200px]">
              {(id) => (
                <Select id={id} value={platformId} onChange={(e) => setPlatformId(e.target.value)}>
                  {THREAD_PLATFORMS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.limit})
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <SegmentedControl
              label="Numbering"
              size="xs"
              value={mode}
              onChange={setMode}
              options={[
                { value: 'slash', label: '1/5' },
                { value: 'paren', label: '(1/5)' },
                { value: 'none', label: 'None' },
              ]}
            />
          </div>
          <Field label="Long text">
            {(id) => <Textarea id={id} rows={18} value={text} onChange={(e) => setText(e.target.value)} />}
          </Field>
        </section>
        <section className="flex flex-col gap-3" aria-label="Thread">
          <div className="flex items-center justify-between">
            <span className="label">{posts.length} posts</span>
            <CopyButton text={posts.join('\n\n---\n\n')} label="Copy all" />
          </div>
          <ol className="flex flex-col gap-2">
            {posts.map((post, i) => (
              <li key={i} className="card flex gap-3 p-3">
                <span className="font-mono text-xs font-bold">{i + 1}</span>
                <p className="min-w-0 flex-1 text-sm whitespace-pre-wrap">{post}</p>
                <div className="flex flex-col items-end gap-1">
                  <CopyButton text={post} iconOnly size="xs" label={`Copy post ${i + 1}`} />
                  <span className="font-mono text-2xs">
                    {lengthFor(platform, post)}/{platform.limit}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </ToolPage>
  );
}


const BACKGROUND_KINDS = [
  { value: 'solid', label: 'Solid' },
  { value: 'linear', label: 'Linear gradient' },
  { value: 'radial', label: 'Radial gradient' },
  { value: 'mesh', label: 'Mesh gradient' },
  { value: 'noise', label: 'Noise / grain' },
  { value: 'dots', label: 'Dots' },
  { value: 'grid', label: 'Grid' },
  { value: 'stripes', label: 'Stripes' },
  { value: 'diagonal', label: 'Diagonal lines' },
  { value: 'checker', label: 'Checkerboard' },
  { value: 'waves', label: 'Waves' },
  { value: 'zigzag', label: 'Zigzag' },
  { value: 'triangles', label: 'Triangles' },
  { value: 'circles', label: 'Circles' },
] as const;

type BackgroundKind = (typeof BACKGROUND_KINDS)[number]['value'];

type PaintOptions = {
  kind: BackgroundKind;
  colors: string[];
  scale: number;
  angle: number;
  seed: number;
  weight: number;
};

function paintBackground(ctx: CanvasRenderingContext2D, width: number, height: number, options: PaintOptions) {
  const [bg = '#4D6FFF', fg = '#FFD84D', tri = '#FF6B5E', ink = '#111111'] = options.colors;
  let seed = options.seed >>> 0;
  const rand = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const w = width;
  const h = height;
  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  const d = Math.max(4, options.scale);
  const lineW = Math.max(1, d * options.weight * 0.5);
  switch (options.kind) {
    case 'linear': {
      const rad = (options.angle * Math.PI) / 180;
      const reach = (Math.abs(w * Math.sin(rad)) / 2) + (Math.abs(h * Math.cos(rad)) / 2);
      const grad = ctx.createLinearGradient(
        w / 2 - Math.sin(rad) * reach,
        h / 2 + Math.cos(rad) * reach,
        w / 2 + Math.sin(rad) * reach,
        h / 2 - Math.cos(rad) * reach,
      );
      options.colors.forEach((color, i) => grad.addColorStop(i / Math.max(1, options.colors.length - 1), color));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'radial': {
      const grad = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) / 2);
      options.colors.forEach((color, i) => grad.addColorStop(i / Math.max(1, options.colors.length - 1), color));
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      break;
    }
    case 'mesh':
      ctx.filter = `blur(${Math.round(Math.min(w, h) / 7)}px)`;
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = options.colors[(i % (options.colors.length - 1)) + 1] ?? fg;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.ellipse(
          rand() * w,
          rand() * h,
          (0.25 + 0.35 * rand()) * w,
          (0.25 + 0.35 * rand()) * h,
          rand() * Math.PI,
          0,
          2 * Math.PI,
        );
        ctx.fill();
      }
      ctx.filter = 'none';
      ctx.globalAlpha = 1;
      break;
    case 'noise': {
      const image = ctx.getImageData(0, 0, w, h);
      const amp = 40 + 120 * options.weight;
      for (let i = 0; i < image.data.length; i += 4) {
        const n = (rand() - 0.5) * amp;
        image.data[i] += n;
        image.data[i + 1] += n;
        image.data[i + 2] += n;
      }
      ctx.putImageData(image, 0, 0);
      break;
    }
    case 'dots':
      ctx.fillStyle = fg;
      for (let y = d / 2; y < h + d; y += d) {
        for (let x = d / 2; x < w + d; x += d) {
          ctx.beginPath();
          ctx.arc(x, y, Math.max(1, (d * options.weight) / 2), 0, 2 * Math.PI);
          ctx.fill();
        }
      }
      break;
    case 'grid':
      ctx.strokeStyle = fg;
      ctx.lineWidth = lineW;
      ctx.beginPath();
      for (let x = 0; x <= w; x += d) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = 0; y <= h; y += d) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      break;
    case 'stripes':
    case 'diagonal': {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(((options.kind === 'diagonal' ? 45 : options.angle) * Math.PI) / 180);
      ctx.fillStyle = fg;
      const radius = Math.hypot(w, h);
      for (let x = -radius; x < radius; x += d) {
        ctx.fillRect(x, -radius, Math.max(1, d * options.weight), 2 * radius);
      }
      break;
    }
    case 'checker':
      ctx.fillStyle = fg;
      for (let y = 0, row = 0; y < h; y += d, row++) {
        for (let x = row % 2 ? d : 0; x < w; x += 2 * d) {
          ctx.fillRect(x, y, d, d);
        }
      }
      break;
    case 'waves':
    case 'zigzag':
      ctx.strokeStyle = fg;
      ctx.lineWidth = lineW;
      for (let y = 0; y < h + d; y += d) {
        ctx.beginPath();
        const step = options.kind === 'zigzag' ? d / 2 : 4;
        for (let x = 0; x <= w; x += step) {
          const yy =
            options.kind === 'zigzag'
              ? y + (Math.round(x / (d / 2)) % 2) * (d / 3)
              : y + Math.sin((x / d) * Math.PI) * d * 0.25;
          if (x === 0) ctx.moveTo(x, yy);
          else ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      break;
    case 'triangles': {
      let row = 0;
      for (let y = 0; y < h + d; y += d, row++) {
        let col = 0;
        for (let x = -d; x < w + d; x += d / 2, col++) {
          ctx.fillStyle = [bg, fg, tri, ink][Math.floor(rand() * Math.min(4, options.colors.length))];
          ctx.beginPath();
          const up = (col + row) % 2 === 0;
          ctx.moveTo(x, up ? y + d : y);
          ctx.lineTo(x + d / 2, up ? y : y + d);
          ctx.lineTo(x + d, up ? y + d : y);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    case 'circles':
      ctx.strokeStyle = fg;
      ctx.lineWidth = lineW;
      for (let y = 0; y < h + d; y += d) {
        for (let x = 0; x < w + d; x += d) {
          ctx.beginPath();
          ctx.arc(x, y, d / 2, 0, 2 * Math.PI);
          ctx.stroke();
        }
      }
      break;
    default:
      break;
  }
  ctx.restore();
}

type SafeArea = { top: number; bottom: number; side: number; avatar?: boolean };

type SocialSize = { label: string; w: number; h: number; safe?: SafeArea };

const SOCIAL_SIZES: Record<string, SocialSize> = {
  'instagram-post': { label: 'Instagram post', w: 1080, h: 1080 },
  'instagram-portrait': { label: 'Instagram portrait', w: 1080, h: 1350 },
  'instagram-story': { label: 'Instagram story / Reel', w: 1080, h: 1920, safe: { top: 250, bottom: 340, side: 64 } },
  'x-post': { label: 'X / Twitter post', w: 1600, h: 900 },
  'x-header': { label: 'X / Twitter header', w: 1500, h: 500, safe: { top: 0, bottom: 0, side: 0, avatar: true } },
  'linkedin-post': { label: 'LinkedIn post', w: 1200, h: 627 },
  'linkedin-banner': { label: 'LinkedIn banner', w: 1584, h: 396 },
  'youtube-thumbnail': { label: 'YouTube thumbnail', w: 1280, h: 720 },
  'youtube-banner': { label: 'YouTube channel banner', w: 2560, h: 1440, safe: { top: 508, bottom: 508, side: 507 } },
  'facebook-cover': { label: 'Facebook cover', w: 1640, h: 624 },
  'og-image': { label: 'Open Graph / link preview', w: 1200, h: 630 },
  pinterest: { label: 'Pinterest pin', w: 1000, h: 1500 },
  profile: { label: 'Profile picture', w: 800, h: 800 },
};

type ImagePreset = { size?: string; resize?: boolean };
type ImageInitial = { files?: File[] } | null | undefined;

function SocialImageTool({ preset, initial }: { preset?: ImagePreset; initial?: ImageInitial }) {
  const initialSize = preset?.size && SOCIAL_SIZES[preset.size] ? preset.size : 'instagram-post';
  const resize = preset?.resize === true;
  const [sizeKey, setSizeKey] = useState(initialSize);
  const [photo, setPhoto] = useState<ImageBitmap | null>(null);
  const [fit, setFit] = useState<'cover' | 'contain'>('cover');
  const [horizontal, setHorizontal] = useState(50);
  const [vertical, setVertical] = useState(50);
  const [zoom, setZoom] = useState(100);
  const [darken, setDarken] = useState(resize ? 0 : 25);
  const [bgKind, setBgKind] = useState<BackgroundKind>('mesh');
  const [colors, setColors] = useState(['#4D6FFF', '#FFD84D', '#FF6B5E', '#111111']);
  const [headline, setHeadline] = useState(resize || initialSize === 'profile' ? '' : 'Everything you need.\nRight in your browser.');
  const [subtitle, setSubtitle] = useState(resize || initialSize === 'profile' ? '' : 'jellykit');
  const [align, setAlign] = useState<'left' | 'center'>('left');
  const [textColor, setTextColor] = useState('#111111');
  const [panel, setPanel] = useState<'brutal' | 'shadow' | 'none'>('brutal');
  const [textSize, setTextSize] = useState(100);
  const [showSafe, setShowSafe] = useState(true);
  const [round, setRound] = useState(initialSize === 'profile');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = SOCIAL_SIZES[sizeKey];
  const safe = size.safe ?? null;

  const loadPhoto = async (files: File[]) => {
    const file = files.find((f) => f.type.startsWith('image/'));
    if (file) {
      try {
        setPhoto(await createImageBitmap(file));
      } catch {
      }
    }
  };
  const { open, input } = useFilePicker({ accept: 'image/*', onFiles: loadPhoto });
  const { over, handlers } = useDropTarget(loadPhoto);
  usePasteFiles(loadPhoto);
  const initialUsed = useRef(false);
  useEffect(() => {
    if (!initialUsed.current && initial?.files?.length) {
      initialUsed.current = true;
      void loadPhoto(initial.files);
    }
  }, [initial]);

  const draw = (canvas: HTMLCanvasElement, preview: boolean) => {
    const { w, h } = size;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    paintBackground(ctx, w, h, {
      kind: bgKind,
      colors,
      scale: Math.round(w / 24),
      angle: 135,
      seed: 11,
      weight: 0.3,
    });
    if (photo) {
      const factor =
        (fit === 'cover' ? Math.max(w / photo.width, h / photo.height) : Math.min(w / photo.width, h / photo.height)) *
        (zoom / 100);
      const dw = photo.width * factor;
      const dh = photo.height * factor;
      ctx.drawImage(photo, (horizontal / 100) * (w - dw), (vertical / 100) * (h - dh), dw, dh);
      if (darken) {
        ctx.fillStyle = `rgba(0,0,0,${darken / 100})`;
        ctx.fillRect(0, 0, w, h);
      }
    }
    const lines = headline.split('\n').filter(Boolean);
    if (lines.length || subtitle) {
      const base = Math.round(0.08 * Math.min(w, h)) + (safe?.side ?? 0) * 0.4;
      const top = safe?.top ?? 0;
      const bottom = safe?.bottom ?? 0;
      const fontSize = Math.round((textSize / 100) * Math.min(0.075 * w, (h - top - bottom) * 0.14));
      ctx.font = `900 ${fontSize}px "Inter Variable", Inter, "Helvetica Neue", Arial, sans-serif`;
      const textW = Math.max(...lines.map((line) => ctx.measureText(line).width), 0);
      const subSize = Math.round(0.36 * fontSize);
      const blockH = lines.length * fontSize * 1.02 + (subtitle ? 1.8 * subSize : 0);
      const pad = Math.round(0.45 * fontSize);
      const x = align === 'center' ? (w - textW) / 2 : base;
      const y = top + (h - top - bottom - blockH) / 2;
      if (panel !== 'none') {
        ctx.font = `700 ${subSize}px "Inter Variable", Inter, Arial, sans-serif`;
        const boxW = Math.max(textW, subtitle ? ctx.measureText(subtitle).width : 0) + 2 * pad;
        const boxX = align === 'center' ? (w - boxW) / 2 : x - pad;
        const boxY = y - pad;
        const offset = Math.round(0.12 * fontSize);
        if (panel === 'brutal') {
          ctx.fillStyle = '#111';
          ctx.fillRect(boxX + offset, boxY + offset, boxW, blockH + 2 * pad);
          ctx.fillStyle = '#fffdf8';
          ctx.fillRect(boxX, boxY, boxW, blockH + 2 * pad);
          ctx.lineWidth = Math.max(3, Math.round(0.06 * fontSize));
          ctx.strokeStyle = '#111';
          ctx.strokeRect(boxX, boxY, boxW, blockH + 2 * pad);
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.45)';
          ctx.fillRect(boxX, boxY, boxW, blockH + 2 * pad);
        }
      }
      ctx.textBaseline = 'top';
      ctx.textAlign = align;
      ctx.fillStyle = panel === 'shadow' ? '#ffffff' : textColor;
      ctx.font = `900 ${fontSize}px "Inter Variable", Inter, "Helvetica Neue", Arial, sans-serif`;
      const tx = align === 'center' ? w / 2 : x;
      lines.forEach((line, i) => ctx.fillText(line, tx, y + i * fontSize * 1.02));
      if (subtitle) {
        ctx.font = `700 ${subSize}px "Inter Variable", Inter, Arial, sans-serif`;
        ctx.fillText(subtitle, tx, y + lines.length * fontSize * 1.02 + 0.6 * subSize);
      }
    }
    if (preview && safe && showSafe) {
      ctx.save();
      ctx.setLineDash([16, 12]);
      ctx.lineWidth = Math.max(3, w / 400);
      ctx.strokeStyle = '#ff2d55';
      if (safe.avatar) {
        ctx.beginPath();
        ctx.arc(0.135 * w, 0.95 * h, 0.4 * h, 0, 2 * Math.PI);
        ctx.stroke();
      } else {
        ctx.strokeRect(safe.side, safe.top, w - 2 * safe.side, h - safe.top - safe.bottom);
      }
      ctx.restore();
    }
    if (round) {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, 2 * Math.PI);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    void preview;
  };

  useEffect(() => {
    if (canvasRef.current) draw(canvasRef.current, true);
  });

  const drawRef = useRef(draw);
  drawRef.current = draw;
  useEffect(() => {
    let alive = true;
    void document.fonts?.ready.then(() => {
      if (alive && canvasRef.current) drawRef.current(canvasRef.current, true);
    });
    return () => {
      alive = false;
    };
  }, []);

  useToolStatus(`${size.label} · ${size.w} × ${size.h}${safe ? ' · dashed line = safe area (not exported)' : ''}`);

  const downloadImage = (mime: 'image/jpeg' | 'image/png') => {
    const canvas = document.createElement('canvas');
    draw(canvas, false);
    canvas.toBlob(
      (blob) => blob && downloadBlob(blob, `${sizeKey}-${size.w}x${size.h}.${mime === 'image/png' ? 'png' : 'jpg'}`),
      mime,
      0.92,
    );
  };

  const panelNode = (
    <>
      <PanelSection title="Format">
        <Select aria-label="Platform size" value={sizeKey} onChange={(e) => setSizeKey(e.target.value)}>
          {Object.entries(SOCIAL_SIZES).map(([key, value]) => (
            <option key={key} value={key}>
              {value.label}: {value.w}×{value.h}
            </option>
          ))}
        </Select>
        {safe && <Checkbox label="Show safe area" checked={showSafe} onChange={setShowSafe} />}
        <Checkbox label="Round (circle crop, transparent PNG)" checked={round} onChange={setRound} />
      </PanelSection>
      <PanelSection title="Photo">
        <div className="flex gap-2">
          <Button variant="secondary" icon={ImagePlus} onClick={open}>
            {photo ? 'Replace' : 'Add photo'}
          </Button>
          {photo && (
            <Button variant="ghost" icon={X} onClick={() => setPhoto(null)}>
              Remove
            </Button>
          )}
        </div>
        {photo && (
          <>
            <SegmentedControl
              label="Fit"
              size="xs"
              value={fit}
              onChange={setFit}
              options={[
                { value: 'cover', label: 'Fill' },
                { value: 'contain', label: 'Fit' },
              ]}
            />
            <Slider label="Zoom" min={50} max={300} value={zoom} onChange={setZoom} format={(v) => `${v}%`} />
            <Slider label="Horizontal" min={0} max={100} value={horizontal} onChange={setHorizontal} format={(v) => `${v}%`} />
            <Slider label="Vertical" min={0} max={100} value={vertical} onChange={setVertical} format={(v) => `${v}%`} />
            <Slider label="Darken" min={0} max={80} value={darken} onChange={setDarken} format={(v) => `${v}%`} />
          </>
        )}
      </PanelSection>
      <PanelSection title="Background">
        <Select aria-label="Background style" value={bgKind} onChange={(e) => setBgKind(e.target.value as BackgroundKind)}>
          {BACKGROUND_KINDS.map((kind) => (
            <option key={kind.value} value={kind.value}>
              {kind.label}
            </option>
          ))}
        </Select>
        <div className="grid grid-cols-2 gap-2">
          {colors.slice(0, 4).map((color, i) => (
            <ColorInput
              key={i}
              label={`Color ${i + 1}`}
              value={color}
              onChange={(value) => setColors(colors.map((c, idx) => (idx === i ? value : c)))}
            />
          ))}
        </div>
      </PanelSection>
      <PanelSection title="Text">
        <Field label="Headline">{(id) => <Textarea id={id} rows={3} value={headline} onChange={(e) => setHeadline(e.target.value)} />}</Field>
        <Field label="Subtitle">{(id) => <Input id={id} value={subtitle} onChange={(e) => setSubtitle(e.target.value)} />}</Field>
        <SegmentedControl
          label="Align"
          size="xs"
          value={align}
          onChange={setAlign}
          options={[
            { value: 'left', label: 'Left' },
            { value: 'center', label: 'Center' },
          ]}
        />
        <SegmentedControl
          label="Panel"
          size="xs"
          value={panel}
          onChange={setPanel}
          options={[
            { value: 'brutal', label: 'Card' },
            { value: 'shadow', label: 'Dark' },
            { value: 'none', label: 'None' },
          ]}
        />
        <Slider label="Text size" min={40} max={180} value={textSize} onChange={setTextSize} format={(v) => `${v}%`} />
        {panel !== 'shadow' && <ColorInput label="Text color" value={textColor} onChange={setTextColor} />}
      </PanelSection>
    </>
  );

  return (
    <ToolLayout panel={panelNode} panelTitle="Social image" panelWidth={320}>
      {input}
      <ToolActions>
        <Button icon={Download} onClick={() => downloadImage('image/jpeg')} disabled={round}>
          JPG
        </Button>
        <Button variant="primary" icon={Download} onClick={() => downloadImage('image/png')}>
          PNG
        </Button>
      </ToolActions>
      <div
        {...handlers}
        data-over={over || undefined}
        className="checker flex h-full min-h-0 items-center justify-center p-6 data-[over]:outline-4 data-[over]:outline-[var(--cat)]"
      >
        <canvas
          ref={canvasRef}
          aria-label={`${size.label} preview`}
          className="max-h-full max-w-full border border-[var(--edge)] shadow-[var(--sh)]"
          style={{ aspectRatio: `${size.w} / ${size.h}`, borderRadius: round ? '50%' : undefined }}
        />
      </div>
    </ToolLayout>
  );
}


function makeCaption(preset?: { mode?: string }) {
  const mode = preset?.mode;
  return function SocialTextTool() {
    if (mode === 'caption') return <CaptionFormatter />;
    if (mode === 'hashtags') return <HashtagFormatter />;
    return <SocialCounter />;
  };
}

function makeImage(preset?: ImagePreset) {
  return function SocialImagePage() {
    return <SocialImageTool preset={preset} />;
  };
}

export const socialLiveTools: Record<string, ComponentType> = {
  'social-character-counter': makeCaption({ mode: 'counter' }),
  'caption-formatter': makeCaption({ mode: 'caption' }),
  'line-break-formatter': makeCaption({ mode: 'caption' }),
  'hashtag-formatter': makeCaption({ mode: 'hashtags' }),
  'thread-splitter': () => <ThreadSplitter />,
  'social-image-maker': makeImage(undefined),
  'social-image-resizer': makeImage({ size: 'instagram-post', resize: true }),
  'instagram-post-image': makeImage({ size: 'instagram-post' }),
  'instagram-story-image': makeImage({ size: 'instagram-story' }),
  'x-post-image': makeImage({ size: 'x-post' }),
  'x-header-image': makeImage({ size: 'x-header' }),
  'linkedin-post-image': makeImage({ size: 'linkedin-post' }),
  'linkedin-banner-image': makeImage({ size: 'linkedin-banner' }),
  'youtube-thumbnail-image': makeImage({ size: 'youtube-thumbnail' }),
  'youtube-banner-image': makeImage({ size: 'youtube-banner' }),
  'og-image-maker': makeImage({ size: 'og-image' }),
  'profile-picture-maker': makeImage({ size: 'profile' }),
};
