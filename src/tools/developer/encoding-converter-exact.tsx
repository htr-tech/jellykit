import { useMemo, useState, type ComponentType } from 'react';
import { Checkbox, Field, SegmentedControl, Select, TransformLayout, useTextHandoff, useToolStatus } from '../shared/kit';


const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
class CodecError extends Error {}

function decodeUtf8(bytes: Uint8Array): string {
  try { return decoder.decode(bytes); }
  catch { throw new CodecError('The bytes aren’t valid UTF-8 text.'); }
}

const splitBytes = (s: string, re: RegExp) => s.replace(/0x|\\x|%/gi, ' ').split(re).filter(Boolean);

const MORSE: Record<string, string> = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..',
  J: '.---', K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.',
  S: '...', T: '-', U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
  '0': '-----', '1': '.----', '2': '..---', '3': '...--', '4': '....-', '5': '.....',
  '6': '-....', '7': '--...', '8': '---..', '9': '----.', '.': '.-.-.-', ',': '--..--',
  '?': '..--..', "'": '.----.', '!': '-.-.--', '/': '-..-.', '(': '-.--.', ')': '-.--.-',
  '&': '.-...', ':': '---...', ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-',
  _: '..--.-', '"': '.-..-.', $: '...-..-', '@': '.--.-.',
};
const MORSE_REV = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));

type CodecOpts = { separator: string; uppercase: boolean };
type Codec = { id: string; label: string; encode: (s: string, o: CodecOpts) => string; decode: (s: string) => string };

const CODECS: Record<string, Codec> = {
  hex: {
    id: 'hex', label: 'Hex',
    encode: (s, o) => {
      const bytes = Array.from(encoder.encode(s), (b) => b.toString(16).padStart(2, '0'));
      return (o.uppercase ? bytes.map((b) => b.toUpperCase()) : bytes).join(o.separator);
    },
    decode: (s) => {
      const clean = s.replace(/0x/gi, '').replaceAll('\\x', '').replaceAll('\\X', '').replaceAll('%', '').replace(/[\s,:-]/g, '');
      if (!/^[0-9a-f]*$/i.test(clean) || clean.length % 2) throw new CodecError('Hex must be pairs of 0–9 / A–F digits.');
      return decodeUtf8(Uint8Array.from(clean.match(/../g) ?? [], (h) => parseInt(h, 16)));
    },
  },
  binary: {
    id: 'binary', label: 'Binary',
    encode: (s, o) => Array.from(encoder.encode(s), (b) => b.toString(2).padStart(8, '0')).join(o.separator || ' '),
    decode: (s) => {
      const groups = s.trim().includes(' ') || s.includes(',')
        ? splitBytes(s, /[\s,]+/)
        : (s.replace(/\s/g, '').match(/.{1,8}/g) ?? []);
      if (!groups.every((g) => /^[01]{1,8}$/.test(g))) throw new CodecError('Binary must be groups of up to eight 0s and 1s.');
      return decodeUtf8(Uint8Array.from(groups, (g) => parseInt(g, 2)));
    },
  },
  octal: {
    id: 'octal', label: 'Octal',
    encode: (s, o) => Array.from(encoder.encode(s), (b) => b.toString(8).padStart(3, '0')).join(o.separator || ' '),
    decode: (s) => {
      const groups = splitBytes(s, /[\s,]+/);
      if (!groups.every((g) => /^[0-7]{1,3}$/.test(g) && parseInt(g, 8) < 256)) throw new CodecError('Octal must be groups of 0–7 digits (000–377).');
      return decodeUtf8(Uint8Array.from(groups, (g) => parseInt(g, 8)));
    },
  },
  decimal: {
    id: 'decimal', label: 'Decimal bytes',
    encode: (s, o) => Array.from(encoder.encode(s)).join(o.separator || ' '),
    decode: (s) => {
      const groups = splitBytes(s, /[\s,]+/);
      if (!groups.every((g) => /^\d{1,3}$/.test(g) && Number(g) < 256)) throw new CodecError('Decimal bytes must be numbers from 0 to 255.');
      return decodeUtf8(Uint8Array.from(groups.map(Number)));
    },
  },
  codepoints: {
    id: 'codepoints', label: 'Unicode code points',
    encode: (s, o) => Array.from(s, (ch) => `U+${ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, '0')}`).join(o.separator || ' '),
    decode: (s) => {
      const pts = (s.match(/(?:U\+|0x)?[0-9a-f]{1,6}/gi) ?? []).map((h) => parseInt(h.replace(/^(U\+|0x)/i, ''), 16));
      if (!pts.length || pts.some((p) => p > 0x10ffff)) throw new CodecError('Code points look like U+1F600.');
      return String.fromCodePoint(...pts);
    },
  },
  'unicode-escape': {
    id: 'unicode-escape', label: 'Escaped (\\u)',
    encode: (s) => Array.from(s, (ch) => {
      const cp = ch.codePointAt(0)!;
      if (cp >= 32 && cp < 127) return ch === '\\' ? '\\\\' : ch;
      return cp > 0xffff ? `\\u{${cp.toString(16).toUpperCase()}}` : `\\u${cp.toString(16).toUpperCase().padStart(4, '0')}`;
    }).join(''),
    decode: (s) => s.replace(/\\u\{([0-9a-f]{1,6})\}|\\u([0-9a-f]{4})|\\x([0-9a-f]{2})|\\([nrt'"])/gi,
      (_m, a, b, c, esc) => esc ? ({ n: '\n', r: '\r', t: '\t' } as Record<string, string>)[esc] ?? esc : String.fromCodePoint(parseInt(a ?? b ?? c, 16))),
  },
  rot13: {
    id: 'rot13', label: 'ROT13',
    encode: (s) => s.replace(/[a-z]/gi, (ch) => String.fromCharCode(((ch.charCodeAt(0) - (ch <= 'Z' ? 65 : 97) + 13) % 26) + (ch <= 'Z' ? 65 : 97))),
    decode: (s) => CODECS.rot13.encode(s, { separator: '', uppercase: false }),
  },
  base32: {
    id: 'base32', label: 'Base32',
    encode: (s) => {
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      const bytes = encoder.encode(s);
      let bits = 0, value = 0, out = '';
      for (const b of bytes) {
        value = (value << 8) | b; bits += 8;
        while (bits >= 5) { out += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; }
      }
      if (bits > 0) out += alphabet[(value << (5 - bits)) & 31];
      while (out.length % 8) out += '=';
      return out;
    },
    decode: (s) => {
      const clean = s.toUpperCase().replace(/[\s=]/g, '');
      if (!/^[A-Z2-7]*$/.test(clean)) throw new CodecError('Base32 uses A–Z and 2–7.');
      const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
      let bits = 0, value = 0;
      const bytes: number[] = [];
      for (const ch of clean) {
        value = (value << 5) | alphabet.indexOf(ch); bits += 5;
        if (bits >= 8) { bytes.push((value >>> (bits - 8)) & 255); bits -= 8; }
      }
      return decodeUtf8(Uint8Array.from(bytes));
    },
  },
  morse: {
    id: 'morse', label: 'Morse code',
    encode: (s) => s.toUpperCase().split(/\s+/).map((w) => [...w].map((ch) => MORSE[ch] ?? '').filter(Boolean).join(' ')).filter(Boolean).join(' / '),
    decode: (s) => s.trim().split(/\s*\/\s*|\s{3,}/).map((w) => w.split(/\s+/).map((code) => MORSE_REV[code.replace(/[·•]/g, '.').replace(/[–—]/g, '-')] ?? '?').join('')).join(' '),
  },
};

const CODEC_ORDER = ['hex', 'binary', 'octal', 'decimal', 'codepoints', 'unicode-escape', 'base32', 'rot13', 'morse'];

type Preset = { codec?: string; dir?: 'encode' | 'decode'; mode?: string };

function EncodingConverter({ preset }: { preset: Preset }) {
  const p = preset.mode === 'inspect';
  const [codec, setCodec] = useState(preset.codec && CODEC_ORDER.includes(preset.codec) ? preset.codec : 'hex');
  const [dir, setDir] = useState<'encode' | 'decode'>(preset.dir ?? 'encode');
  const [sep, setSep] = useState(' ');
  const [uppercase, setUppercase] = useState(false);
  const [text, setText] = useState(
    p ? '' : (dir === 'decode' ? (codec === 'hex' ? '48 65 6c 6c 6f 20 e2 9c 93' : '') : 'Hello ✓ Jellykit'),
  );
  useTextHandoff(null, setText);

  const spec = CODECS[codec];
  const out = useMemo(() => {
    if (p) return { out: '', error: null as string | null };
    try {
      return {
        out: dir === 'encode' ? spec.encode(text, { separator: sep, uppercase }) : spec.decode(text),
        error: null,
      };
    } catch (e) {
      return { out: '', error: e instanceof CodecError ? e.message : 'This input can’t be decoded.' };
    }
  }, [text, codec, dir, sep, uppercase, p, spec]);

  useToolStatus(
    out.error ? { text: out.error, tone: 'error' }
      : p
        ? `${Array.from(text).length} characters · ${encoder.encode(text).length} UTF-8 bytes`
        : `${dir === 'encode' ? 'Encoded to' : 'Decoded from'} ${spec.label}`,
  );

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={out.out}
      inputLabel={dir === 'encode' ? 'Text' : spec.label}
      outputLabel={dir === 'encode' ? spec.label : 'Text'}
      outputMeta={out.error ? <span className="text-danger">{out.error}</span> : undefined}
      options={
        <>
          <Field label="Format">
            {(id) => (
              <Select id={id} value={codec} onChange={(e) => setCodec(e.target.value)}>
                {CODEC_ORDER.map((id) => <option key={id} value={id}>{CODECS[id].label}</option>)}
              </Select>
            )}
          </Field>
          <SegmentedControl
            label="Direction"
            value={dir}
            onChange={setDir}
            options={[{ value: 'encode', label: 'Text → ' + spec.label }, { value: 'decode', label: spec.label + ' → Text' }]}
          />
          {dir === 'encode' && ['hex', 'binary', 'octal', 'decimal', 'codepoints'].includes(codec) && (
            <Field label="Separator">
              {(id) => (
                <SegmentedControl
                  label="Separator"
                  size="xs"
                  value={sep}
                  onChange={setSep}
                  options={[{ value: ' ', label: 'Space' }, { value: '', label: 'None' }, { value: ',', label: 'Comma' }, { value: '\n', label: 'Line' }]}
                />
              )}
            </Field>
          )}
          {dir === 'encode' && codec === 'hex' && (
            <Checkbox label="Uppercase" checked={uppercase} onChange={setUppercase} />
          )}
        </>
      }
    />
  );
}

export const encodingConverterExactTools: Record<string, ComponentType> = {
  'hex-encoder': () => <EncodingConverter preset={{ codec: 'hex', dir: 'encode' }} />,
  'hex-decoder': () => <EncodingConverter preset={{ codec: 'hex', dir: 'decode' }} />,
  'binary-converter': () => <EncodingConverter preset={{ codec: 'binary', dir: 'encode' }} />,
  'ascii-converter': () => <EncodingConverter preset={{ codec: 'decimal', dir: 'encode' }} />,
  'octal-converter': () => <EncodingConverter preset={{ codec: 'octal', dir: 'encode' }} />,
  'unicode-converter': () => <EncodingConverter preset={{ codec: 'unicode-escape', dir: 'encode' }} />,
  'code-point-converter': () => <EncodingConverter preset={{ codec: 'codepoints', dir: 'encode' }} />,
  'base32-encoder': () => <EncodingConverter preset={{ codec: 'base32', dir: 'encode' }} />,
  'rot13': () => <EncodingConverter preset={{ codec: 'rot13', dir: 'encode' }} />,
  'morse-code': () => <EncodingConverter preset={{ codec: 'morse', dir: 'encode' }} />,
};
