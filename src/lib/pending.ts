type PendingState = { file: File | null; listeners: Set<() => void> };

function getState(): PendingState {
  if (typeof window === 'undefined') {
    const g = globalThis as { __jellykit_pending__?: PendingState };
    if (!g.__jellykit_pending__) g.__jellykit_pending__ = { file: null, listeners: new Set() };
    return g.__jellykit_pending__;
  }
  const w = window as unknown as { __jellykit_pending__?: PendingState };
  if (!w.__jellykit_pending__) w.__jellykit_pending__ = { file: null, listeners: new Set() };
  return w.__jellykit_pending__;
}

export function setPendingFile(file: File | null) {
  const s = getState();
  s.file = file;
  for (const l of s.listeners) l();
}

export function takePendingFile(): File | null {
  const s = getState();
  const f = s.file;
  s.file = null;
  return f;
}

export function subscribePending(cb: () => void) {
  const s = getState();
  s.listeners.add(cb);
  return () => { s.listeners.delete(cb); };
}

export function routeForFile(file: File): string {
  const type = (file.type || '').toLowerCase();
  const name = file.name.toLowerCase();
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
  if (type === 'application/pdf' || ext === 'pdf') return '/tools/pdf-rotate/';
  if (type.startsWith('image/') || ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'avif', 'svg', 'ico'].includes(ext)) return '/tools/image-convert/';
  if (type === 'application/zip' || ext === 'zip') return '/tools/zip-tool/';
  if (type === 'text/csv' || ext === 'csv' || ext === 'tsv') return '/tools/csv-studio/';
  if (type === 'application/json' || ext === 'json') return '/tools/json-formatter/';
  if (type.startsWith('audio/')) return '/tools/audio-inspector/';
  if (type.startsWith('video/')) return '/tools/video-inspector/';
  if (ext === 'md' || ext === 'markdown') return '/tools/markdown-preview/';
  return '/tools/text-analyzer/';
}