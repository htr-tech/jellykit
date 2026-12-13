import { useMemo, useState, type ComponentType } from 'react';
import { MiniTable, TransformLayout, useToolStatus } from '../shared/kit';


interface CharRow {
  char: string;
  codePoint: string;
  decimal: number;
  utf8: string;
  utf16: string;
  html: string;
  category: string;
}

function inspectChars(text: string, limit = 500): CharRow[] {
  return Array.from(text).slice(0, limit).map((ch) => {
    const cp = ch.codePointAt(0)!;
    const utf8Bytes = new TextEncoder().encode(ch);
    return {
      char: ch,
      codePoint: `U+${cp.toString(16).toUpperCase().padStart(4, '0')}`,
      decimal: cp,
      utf8: Array.from(utf8Bytes, (b) => b.toString(16).toUpperCase().padStart(2, '0')).join(' '),
      utf16: Array.from({ length: ch.length }, (_, i) => ch.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')).join(' '),
      html: `&#${cp};`,
      category: /\p{L}/u.test(ch) ? 'Letter'
        : /\p{N}/u.test(ch) ? 'Number'
          : /\p{P}/u.test(ch) ? 'Punctuation'
            : /\p{S}/u.test(ch) ? 'Symbol'
              : /\s/.test(ch) ? 'Whitespace'
                : /\p{M}/u.test(ch) ? 'Mark' : 'Other',
    };
  });
}

function UnicodeInspectorExact() {
  const [text, setText] = useState('Hello ✓ Jellykit');
  const rows = useMemo(() => inspectChars(text), [text]);
  useToolStatus(`${Array.from(text).length} characters · ${new TextEncoder().encode(text).length} UTF-8 bytes`);

  return (
    <TransformLayout
      input={text}
      setInput={setText}
      output={rows.map((r) => `${r.char}\t${r.codePoint}\t${r.utf8}`).join('\n')}
      outputLabel="Characters"
      mono={false}
      outputNode={
        <div className="min-h-0 flex-1 overflow-auto p-2">
          <MiniTable
            caption="Characters"
            className="shadow-none"
            maxHeight={9999}
            columns={['Char', 'Code point', 'Decimal', 'UTF-8', 'UTF-16', 'HTML', 'Type']}
            numeric={[2]}
            rows={rows.map((r) => [
              <span key="c" className="font-mono text-[18px]">{r.char === ' ' ? '␠' : r.char}</span>,
              <code key="p" className="font-mono font-bold">{r.codePoint}</code>,
              String(r.decimal),
              <code key="u" className="font-mono text-xs">{r.utf8}</code>,
              <code key="w" className="font-mono text-xs">{r.utf16}</code>,
              <code key="h" className="font-mono text-xs">{r.html}</code>,
              r.category,
            ])}
          />
        </div>
      }
    />
  );
}

export const unicodeInspectorExactTools: Record<string, ComponentType> = {
  'unicode-inspector': () => <UnicodeInspectorExact />,
};
