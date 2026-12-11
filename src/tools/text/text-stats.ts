
const STOP_WORDS = new Set(
  'a an and are as at be but by for from has have he her his i in is it its of on or our she that the their them they this to was we were will with you your not no so if do does did can could would should what which who whom how when where why all any been being into than then there these those up out over just about also only more most other some such very'.split(
    ' ',
  ),
);

function segmenter(granularity: 'grapheme' | 'word' | 'sentence'): Intl.Segmenter | null {
  if (typeof Intl === 'undefined' || !('Segmenter' in Intl)) return null;
  return new Intl.Segmenter(undefined, { granularity });
}

function graphemeCount(text: string): number {
  const seg = segmenter('grapheme');
  if (!seg) return [...text].length;
  let n = 0;
  for (const _ of seg.segment(text)) n++;
  return n;
}

function wordsOf(text: string): string[] {
  const seg = segmenter('word');
  if (seg) {
    const out: string[] = [];
    for (const part of seg.segment(text)) {
      if (part.isWordLike) out.push(part.segment);
    }
    return out;
  }
  return text.match(/[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu) ?? [];
}

function sentencesOf(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const seg = segmenter('sentence');
  if (seg) {
    let n = 0;
    for (const part of seg.segment(trimmed)) {
      if (/[\p{L}\p{N}]/u.test(part.segment)) n++;
    }
    return n;
  }
  return trimmed.split(/(?<=[.!?…])\s+/).filter((s) => /[\p{L}\p{N}]/u.test(s)).length;
}

export type TextStats = {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  uniqueWords: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  bytes: number;
  readingTimeMin: number;
  speakingTimeMin: number;
  avgSentenceWords: number;
  avgWordLength: number;
  longestWord: string;
  topWords: Array<[string, number]>;
};

export function analyzeText(text: string, { wpm = 238, speakWpm = 150 } = {}): TextStats {
  const words = wordsOf(text);
  const counts = new Map<string, number>();
  let longest = '';
  let totalChars = 0;
  for (const w of words) {
    const key = w.toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
    if (w.length > longest.length) longest = w;
    totalChars += w.length;
  }
  const sentences = sentencesOf(text);
  const topWords = [...counts.entries()]
    .filter(([w]) => !STOP_WORDS.has(w) && w.length > 1 && !/^\d+$/.test(w))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 12);

  return {
    characters: graphemeCount(text),
    charactersNoSpaces: graphemeCount(text.replace(/\s+/g, '')),
    words: words.length,
    uniqueWords: counts.size,
    sentences,
    paragraphs: text.trim() ? text.trim().split(/\n\s*\n/).filter((p) => p.trim()).length : 0,
    lines: text ? text.split(/\r?\n/).length : 0,
    bytes: new TextEncoder().encode(text).length,
    readingTimeMin: words.length / wpm,
    speakingTimeMin: words.length / speakWpm,
    avgSentenceWords: sentences ? words.length / sentences : 0,
    avgWordLength: words.length ? totalChars / words.length : 0,
    longestWord: longest,
    topWords,
  };
}

export function formatMinutes(minutes: number): string {
  if (minutes === 0) return '0 sec';
  if (minutes < 1) return `${Math.max(1, Math.round(minutes * 60))} sec`;
  const whole = Math.floor(minutes);
  const rest = Math.round((minutes - whole) * 60);
  return rest ? `${whole} min ${rest} sec` : `${whole} min`;
}

export function formatNumber(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}
