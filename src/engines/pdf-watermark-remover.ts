import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFRawStream,
  PDFStream,
  PDFString,
  decodePDFRawStream
} from 'pdf-lib';

export interface WatermarkFind {
  id: string;
  label: string;
  pages: number[];
  likely: boolean;
  kind: 'text' | 'annotation';
}

export interface WatermarkPlanPage {
  index: number;
  content: string;
  rangesByFind: Record<string, Array<{ start: number; end: number }>>;
  annotsByFind: Record<string, number[]>;
}

export interface WatermarkAnalysis {
  id: number;
  pageCount: number;
  finds: WatermarkFind[];
  pages: WatermarkPlanPage[];
}

type Mat = [number, number, number, number, number, number];

interface Token {
  kind: 'operand' | 'op';
  start: number;
  end: number;
  raw: string;
  name?: string;
  num?: number;
  stringValue?: string;
  arrayStrings?: string[];
}

interface GState {
  ctm: Mat;
  tm: Mat;
  fontSize: number;
  alpha: number;
  fill: [number, number, number];
}

interface ShowRecord {
  start: number;
  end: number;
  text: string;
  effectiveSize: number;
  rotated: boolean;
  alpha: number;
  light: boolean;
  known: boolean;
}

const IDENTITY: Mat = [1, 0, 0, 1, 0, 0];
const WATERMARK_WORDS =
  /\b(DRAFT|CONFIDENTIAL|SAMPLE|SPECIMEN|WATERMARK|DO\s+NOT\s+COPY|VOID|COPY|PREVIEW|UNCLASSIFIED|FOR\s+REVIEW|TRIAL|EVALUATION|PROOF|INTERNAL\s+USE\s+ONLY)\b/i;

function cloneState(state: GState): GState {
  return {
    ctm: [...state.ctm] as Mat,
    tm: [...state.tm] as Mat,
    fontSize: state.fontSize,
    alpha: state.alpha,
    fill: [...state.fill] as [number, number, number]
  };
}

function multiply(m1: Mat, m2: Mat): Mat {
  return [
    m1[0] * m2[0] + m1[1] * m2[2],
    m1[0] * m2[1] + m1[1] * m2[3],
    m1[2] * m2[0] + m1[3] * m2[2],
    m1[2] * m2[1] + m1[3] * m2[3],
    m1[4] * m2[0] + m1[5] * m2[2] + m2[4],
    m1[4] * m2[1] + m1[5] * m2[3] + m2[5]
  ];
}

function isWhitespace(c: string): boolean {
  return c === ' ' || c === '\n' || c === '\r' || c === '\t' || c === '\f' || c === '\0';
}

function isDelimiter(c: string): boolean {
  return c === '(' || c === ')' || c === '<' || c === '>' || c === '[' || c === ']' || c === '{' || c === '}' || c === '/' || c === '%';
}

function readLiteralString(source: string, start: number): { end: number; value: string } {
  let i = start + 1;
  let depth = 1;
  let out = '';
  while (i < source.length) {
    const c = source[i];
    if (c === '\\') {
      i += 1;
      if (i >= source.length) break;
      const esc = source[i];
      if (esc === 'n') {
        out += '\n';
        i += 1;
      } else if (esc === 'r') {
        out += '\r';
        i += 1;
      } else if (esc === 't') {
        out += '\t';
        i += 1;
      } else if (esc === 'b') {
        out += '\b';
        i += 1;
      } else if (esc === 'f') {
        out += '\f';
        i += 1;
      } else if (esc === '\r') {
        i += 1;
        if (source[i] === '\n') i += 1;
      } else if (esc === '\n') {
        i += 1;
      } else if (esc >= '0' && esc <= '7') {
        let oct = '';
        let count = 0;
        while (count < 3 && i < source.length && source[i] >= '0' && source[i] <= '7') {
          oct += source[i];
          i += 1;
          count += 1;
        }
        out += String.fromCharCode(Number.parseInt(oct, 8) & 0xff);
      } else {
        out += esc;
        i += 1;
      }
    } else if (c === '(') {
      depth += 1;
      out += c;
      i += 1;
    } else if (c === ')') {
      depth -= 1;
      i += 1;
      if (depth === 0) break;
      out += c;
    } else {
      out += c;
      i += 1;
    }
  }
  return { end: i, value: out };
}

function readHexString(source: string, start: number): { end: number; value: string } {
  let i = start + 1;
  let hex = '';
  while (i < source.length && source[i] !== '>') {
    const c = source[i];
    if (/[0-9a-fA-F]/.test(c)) hex += c;
    i += 1;
  }
  if (i < source.length) i += 1;
  if (hex.length % 2 === 1) hex += '0';
  let out = '';
  for (let j = 0; j < hex.length; j += 2) {
    out += String.fromCharCode(Number.parseInt(hex.slice(j, j + 2), 16));
  }
  return { end: i, value: out };
}

function decodePdfString(binary: string): string {
  if (binary.length >= 2 && binary.charCodeAt(0) === 0xfe && binary.charCodeAt(1) === 0xff) {
    let out = '';
    for (let i = 2; i + 1 < binary.length; i += 2) {
      out += String.fromCharCode((binary.charCodeAt(i) << 8) | binary.charCodeAt(i + 1));
    }
    return out;
  }
  return binary;
}

function readArray(source: string, start: number): { end: number; raw: string; strings: string[] } {
  let i = start + 1;
  let depth = 1;
  const strings: string[] = [];
  while (i < source.length) {
    const c = source[i];
    if (c === '(') {
      const res = readLiteralString(source, i);
      strings.push(decodePdfString(res.value));
      i = res.end;
      continue;
    }
    if (c === '<') {
      if (source[i + 1] === '<') {
        const res = readDict(source, i);
        i = res.end;
        continue;
      }
      const res = readHexString(source, i);
      strings.push(decodePdfString(res.value));
      i = res.end;
      continue;
    }
    if (c === '[') {
      depth += 1;
      i += 1;
      continue;
    }
    if (c === ']') {
      depth -= 1;
      i += 1;
      if (depth === 0) break;
      continue;
    }
    if (c === '%') {
      while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i += 1;
      continue;
    }
    i += 1;
  }
  return { end: i, raw: source.slice(start, i), strings };
}

function readDict(source: string, start: number): { end: number } {
  let i = start + 2;
  let depth = 1;
  while (i < source.length && depth > 0) {
    const c = source[i];
    if (c === '(') {
      i = readLiteralString(source, i).end;
      continue;
    }
    if (c === '<') {
      if (source[i + 1] === '<') {
        depth += 1;
        i += 2;
      } else {
        i = readHexString(source, i).end;
      }
      continue;
    }
    if (c === '>') {
      if (source[i + 1] === '>') {
        depth -= 1;
        i += 2;
      } else {
        i += 1;
      }
      continue;
    }
    if (c === '%') {
      while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i += 1;
      continue;
    }
    i += 1;
  }
  return { end: i };
}

function tokenizeContent(source: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < source.length) {
    const c = source[i];
    if (isWhitespace(c)) {
      i += 1;
      continue;
    }
    if (c === '%') {
      while (i < source.length && source[i] !== '\n' && source[i] !== '\r') i += 1;
      continue;
    }
    if (c === '(') {
      const res = readLiteralString(source, i);
      tokens.push({
        kind: 'operand',
        start: i,
        end: res.end,
        raw: source.slice(i, res.end),
        stringValue: decodePdfString(res.value)
      });
      i = res.end;
      continue;
    }
    if (c === '<') {
      if (source[i + 1] === '<') {
        const res = readDict(source, i);
        tokens.push({ kind: 'operand', start: i, end: res.end, raw: source.slice(i, res.end) });
        i = res.end;
        continue;
      }
      const res = readHexString(source, i);
      tokens.push({
        kind: 'operand',
        start: i,
        end: res.end,
        raw: source.slice(i, res.end),
        stringValue: decodePdfString(res.value)
      });
      i = res.end;
      continue;
    }
    if (c === '[') {
      const res = readArray(source, i);
      tokens.push({ kind: 'operand', start: i, end: res.end, raw: res.raw, arrayStrings: res.strings });
      i = res.end;
      continue;
    }
    if (c === '/') {
      let j = i + 1;
      while (j < source.length && !isWhitespace(source[j]) && !isDelimiter(source[j])) j += 1;
      tokens.push({
        kind: 'operand',
        start: i,
        end: j,
        raw: source.slice(i, j),
        name: source.slice(i + 1, j)
      });
      i = j;
      continue;
    }
    if (c === ']' || c === '>' || c === ')' || c === '{' || c === '}') {
      i += 1;
      continue;
    }

    let j = i;
    while (j < source.length && !isWhitespace(source[j]) && !isDelimiter(source[j])) j += 1;
    const word = source.slice(i, j);
    if (word.length === 0) {
      i += 1;
      continue;
    }
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) {
      tokens.push({ kind: 'operand', start: i, end: j, raw: word, num: Number(word) });
      i = j;
      continue;
    }
    if (word === 'BI') {
      const rest = source.slice(j);
      const match = /(?:^|[\s])EI(?=[\s]|$)/.exec(rest);
      const end = match ? j + match.index + match[0].length : source.length;
      tokens.push({ kind: 'op', start: i, end, raw: source.slice(i, end), name: 'BI' });
      i = end;
      continue;
    }
    if (word === 'true' || word === 'false' || word === 'null') {
      tokens.push({ kind: 'operand', start: i, end: j, raw: word });
    } else {
      tokens.push({ kind: 'op', start: i, end: j, raw: word, name: word });
    }
    i = j;
  }
  return tokens;
}

function bytesToBinaryString(bytes: Uint8Array): string {
  let out = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return out;
}

function binaryStringToBytes(value: string): Uint8Array {
  const out = new Uint8Array(value.length);
  for (let i = 0; i < value.length; i += 1) {
    out[i] = value.charCodeAt(i) & 0xff;
  }
  return out;
}

function decodePageStreams(doc: PDFDocument, page: ReturnType<PDFDocument['getPages']>[number]): string {
  const contents = page.node.Contents();
  if (!contents) return '';
  const streams: PDFStream[] = [];
  if (contents instanceof PDFArray) {
    for (let i = 0; i < contents.size(); i += 1) {
      const resolved = doc.context.lookup(contents.get(i));
      if (resolved instanceof PDFRawStream || resolved instanceof PDFStream) streams.push(resolved as PDFStream);
    }
  } else {
    streams.push(contents);
  }
  const parts: string[] = [];
  for (const stream of streams) {
    try {
      let bytes: Uint8Array;
      if (stream instanceof PDFRawStream) {
        bytes = decodePDFRawStream(stream).decode();
      } else {
        const candidate = stream as unknown as { getUnencodedContents?: () => Uint8Array };
        bytes = candidate.getUnencodedContents ? candidate.getUnencodedContents() : new Uint8Array();
      }
      parts.push(bytesToBinaryString(bytes));
    } catch {
      parts.push('');
    }
  }
  return parts.join('\n');
}

function readExtGStateAlpha(doc: PDFDocument, page: ReturnType<PDFDocument['getPages']>[number], name: string): number | undefined {
  const resources = page.node.Resources();
  if (!resources) return undefined;
  const extObj = doc.context.lookup(resources.get(PDFName.of('ExtGState')));
  if (!(extObj instanceof PDFDict)) return undefined;
  const gsObj = doc.context.lookup(extObj.get(PDFName.of(name)));
  if (!(gsObj instanceof PDFDict)) return undefined;
  const caObj = doc.context.lookup(gsObj.get(PDFName.of('ca')));
  if (caObj instanceof PDFNumber) return caObj.asNumber();
  const CAObj = doc.context.lookup(gsObj.get(PDFName.of('CA')));
  if (CAObj instanceof PDFNumber) return CAObj.asNumber();
  return undefined;
}

function lastNumbers(operands: Token[], count: number): number[] | null {
  if (operands.length < count) return null;
  const out: number[] = [];
  for (let i = operands.length - count; i < operands.length; i += 1) {
    const n = operands[i].num;
    if (typeof n !== 'number') return null;
    out.push(n);
  }
  return out;
}

function lastNumber(operands: Token[]): number | null {
  const nums = lastNumbers(operands, 1);
  return nums ? nums[0] : null;
}

function cmykToRgb(c: number, m: number, y: number, k: number): [number, number, number] {
  return [(1 - c) * (1 - k), (1 - m) * (1 - k), (1 - y) * (1 - k)];
}

function scanTextOperators(
  doc: PDFDocument,
  page: ReturnType<PDFDocument['getPages']>[number],
  content: string
): ShowRecord[] {
  const tokens = tokenizeContent(content);
  const shows: ShowRecord[] = [];
  let state: GState = {
    ctm: [...IDENTITY] as Mat,
    tm: [...IDENTITY] as Mat,
    fontSize: 12,
    alpha: 1,
    fill: [0, 0, 0]
  };
  const stack: GState[] = [];
  let operands: Token[] = [];

  for (const token of tokens) {
    if (token.kind === 'operand') {
      operands.push(token);
      continue;
    }
    const op = token.name ?? '';
    switch (op) {
      case 'q':
        stack.push(cloneState(state));
        break;
      case 'Q':
        if (stack.length) state = stack.pop() as GState;
        break;
      case 'cm': {
        const nums = lastNumbers(operands, 6);
        if (nums) state.ctm = multiply(nums as Mat, state.ctm);
        break;
      }
      case 'BT':
        state.tm = [...IDENTITY] as Mat;
        break;
      case 'Tm': {
        const nums = lastNumbers(operands, 6);
        if (nums) state.tm = nums as Mat;
        break;
      }
      case 'Tf': {
        const size = lastNumber(operands);
        if (size !== null) state.fontSize = Math.abs(size);
        break;
      }
      case 'gs': {
        const nameToken = operands.length ? operands[operands.length - 1] : undefined;
        if (nameToken?.name) {
          const alpha = readExtGStateAlpha(doc, page, nameToken.name);
          if (alpha !== undefined) state.alpha = alpha;
        }
        break;
      }
      case 'g': {
        const gray = lastNumber(operands);
        if (gray !== null) state.fill = [gray, gray, gray];
        break;
      }
      case 'rg': {
        const nums = lastNumbers(operands, 3);
        if (nums) state.fill = [nums[0], nums[1], nums[2]];
        break;
      }
      case 'k': {
        const nums = lastNumbers(operands, 4);
        if (nums) state.fill = cmykToRgb(nums[0], nums[1], nums[2], nums[3]);
        break;
      }
      case 'Tj':
      case "'":
      case '"':
      case 'TJ': {
        const needed = op === '"' ? 3 : 1;
        if (operands.length >= needed) {
          const first = operands[operands.length - needed];
          const last = operands[operands.length - 1];
          const text = op === 'TJ' ? (last.arrayStrings ?? []).join('') : last.stringValue ?? '';
          if (text.trim()) {
            const combined = multiply(state.tm, state.ctm);
            const scale = Math.hypot(combined[0], combined[1]) || 1;
            const effectiveSize = state.fontSize * scale;
            const angle = (Math.atan2(combined[1], combined[0]) * 180) / Math.PI;
            const rotated = Math.abs(angle) > 3;
            const light = state.fill.every((channel) => channel > 0.82);
            shows.push({
              start: first.start,
              end: token.end,
              text,
              effectiveSize,
              rotated,
              alpha: state.alpha,
              light,
              known: WATERMARK_WORDS.test(text)
            });
          }
        }
        break;
      }
      default:
        break;
    }
    operands = [];
  }
  return shows;
}

function truncate(value: string, max: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function describeTextWatermark(record: ShowRecord): string {
  const parts: string[] = [];
  if (record.effectiveSize >= 28) parts.push(`${Math.round(record.effectiveSize)}pt`);
  if (record.rotated) parts.push('rotated');
  if (record.alpha < 0.95) parts.push('semi-transparent');
  if (record.light) parts.push('light color');
  return parts.join(', ');
}

function isLikelyWatermark(record: ShowRecord, queryMatch: boolean): boolean {
  if (queryMatch) return true;
  const large = record.effectiveSize >= 28;
  if (record.known && (large || record.rotated || record.alpha < 0.98 || record.light)) return true;
  if (record.rotated && (large || record.alpha < 0.95 || record.light || record.known)) return true;
  if (record.effectiveSize >= 40) return true;
  if (large && (record.alpha < 0.95 || record.light)) return true;
  if (record.alpha < 0.5 && record.effectiveSize >= 16) return true;
  return false;
}

export async function analyzeWatermarks(
  pdfBytes: Uint8Array,
  queryText: string,
  id: number
): Promise<WatermarkAnalysis> {
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const query = queryText.trim().toLowerCase();

  const findMap = new Map<string, WatermarkFind>();
  const planPages: WatermarkPlanPage[] = [];

  const ensureFind = (
    key: string,
    factory: () => { label: string; likely: boolean; kind: 'text' | 'annotation' }
  ): WatermarkFind => {
    let existing = findMap.get(key);
    if (!existing) {
      const meta = factory();
      existing = {
        id: key,
        label: meta.label,
        pages: [],
        likely: meta.likely,
        kind: meta.kind
      };
      findMap.set(key, existing);
    }
    return existing;
  };

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex += 1) {
    const page = pages[pageIndex];
    const content = decodePageStreams(doc, page);
    const plan: WatermarkPlanPage = {
      index: pageIndex,
      content,
      rangesByFind: {},
      annotsByFind: {}
    };

    const shows = scanTextOperators(doc, page, content);
    for (const record of shows) {
      const clean = record.text.replace(/\s+/g, ' ').trim();
      if (!clean) continue;
      const lower = clean.toLowerCase();
      const queryMatch = Boolean(query) && lower.includes(query);
      const strong =
        record.effectiveSize >= 24 ||
        record.rotated ||
        record.alpha < 0.95 ||
        record.light ||
        record.known ||
        queryMatch;
      if (!strong) continue;

      const likely = isLikelyWatermark(record, queryMatch);
      const sizeBucket = Math.max(1, Math.round(record.effectiveSize / 4));
      const display = truncate(clean, 40);
      const normalized = clean.toUpperCase();
      const key = `text:${normalized}:${sizeBucket}:${record.rotated ? 'r' : 'n'}:${record.alpha < 0.95 ? 'a' : 'o'}:${record.light ? 'l' : 'd'}`;
      const descriptors = describeTextWatermark(record);
      const find = ensureFind(key, () => ({
        label: `Text “${display}”${descriptors ? ` · ${descriptors}` : ''}`,
        likely,
        kind: 'text'
      }));
      if (likely) find.likely = true;
      if (!find.pages.includes(pageIndex + 1)) {
        find.pages.push(pageIndex + 1);
      }
      const list = plan.rangesByFind[key] ?? [];
      list.push({ start: record.start, end: record.end });
      plan.rangesByFind[key] = list;
    }

    const annots = page.node.Annots();
    if (annots) {
      for (let annotIndex = 0; annotIndex < annots.size(); annotIndex += 1) {
        const obj = doc.context.lookup(annots.get(annotIndex));
        if (!(obj instanceof PDFDict)) continue;
        const subtypeObj = doc.context.lookup(obj.get(PDFName.of('Subtype')));
        const subtype = subtypeObj instanceof PDFName ? subtypeObj.decodeText() : '';
        if (subtype !== 'Stamp' && subtype !== 'FreeText' && subtype !== 'Watermark') continue;

        const contentsObj = doc.context.lookup(obj.get(PDFName.of('Contents')));
        const titleObj = doc.context.lookup(obj.get(PDFName.of('T')));
        const contents =
          contentsObj instanceof PDFString || contentsObj instanceof PDFHexString
            ? contentsObj.decodeText()
            : '';
        const title =
          titleObj instanceof PDFString || titleObj instanceof PDFHexString
            ? titleObj.decodeText()
            : '';
        const clean = contents.replace(/\s+/g, ' ').trim();
        const queryMatch = Boolean(query) && clean.toLowerCase().includes(query);
        const known = WATERMARK_WORDS.test(clean) || WATERMARK_WORDS.test(title);
        const likely =
          subtype === 'Watermark' ||
          subtype === 'Stamp' ||
          queryMatch ||
          known;

        const key = `annot:${subtype}:${clean.toUpperCase() || title.toUpperCase()}`;
        const find = ensureFind(key, () => ({
          label: `${subtype} annotation${clean ? ` “${truncate(clean, 40)}”` : ''}`,
          likely,
          kind: 'annotation'
        }));
        if (likely) find.likely = true;
        if (!find.pages.includes(pageIndex + 1)) find.pages.push(pageIndex + 1);
        const list = plan.annotsByFind[key] ?? [];
        list.push(annotIndex);
        plan.annotsByFind[key] = list;
      }
    }

    planPages.push(plan);
  }

  const finds = [...findMap.values()].sort((a, b) => {
    if (a.likely !== b.likely) return a.likely ? -1 : 1;
    if (a.kind !== b.kind) return a.kind === 'annotation' ? -1 : 1;
    return a.label.localeCompare(b.label);
  });
  for (const find of finds) find.pages.sort((a, b) => a - b);

  return { id, pageCount: pages.length, finds, pages: planPages };
}

export async function removeWatermarks(
  pdfBytes: Uint8Array,
  analysis: WatermarkAnalysis,
  selectedIds: Iterable<string>
): Promise<Uint8Array> {
  const selected = new Set(selectedIds);
  if (selected.size === 0) return pdfBytes;
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const pages = doc.getPages();

  for (const plan of analysis.pages) {
    const page = pages[plan.index];
    if (!page) continue;

    const ranges: Array<{ start: number; end: number }> = [];
    const annotIndices = new Set<number>();
    for (const id of selected) {
      const textRanges = plan.rangesByFind[id];
      if (textRanges) ranges.push(...textRanges);
      const annots = plan.annotsByFind[id];
      if (annots) for (const idx of annots) annotIndices.add(idx);
    }

    if (ranges.length) {
      ranges.sort((a, b) => a.start - b.start || a.end - b.end);
      const merged: Array<{ start: number; end: number }> = [];
      for (const range of ranges) {
        const last = merged[merged.length - 1];
        if (last && range.start <= last.end) {
          last.end = Math.max(last.end, range.end);
        } else {
          merged.push({ ...range });
        }
      }
      let rewritten = '';
      let cursor = 0;
      for (const range of merged) {
        const safeStart = Math.max(cursor, Math.min(plan.content.length, range.start));
        const safeEnd = Math.max(safeStart, Math.min(plan.content.length, range.end));
        rewritten += plan.content.slice(cursor, safeStart);
        rewritten += ' ';
        cursor = safeEnd;
      }
      rewritten += plan.content.slice(cursor);
      const streamRef = doc.context.register(doc.context.flateStream(binaryStringToBytes(rewritten)));
      page.node.set(PDFName.of('Contents'), streamRef);
    }

    if (annotIndices.size) {
      const annots = page.node.Annots();
      if (annots) {
        [...annotIndices]
          .sort((a, b) => b - a)
          .forEach((idx) => {
            if (idx >= 0 && idx < annots.size()) annots.remove(idx);
          });
      }
    }
  }

  return await doc.save();
}
