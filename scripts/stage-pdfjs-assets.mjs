import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcBase = path.join(rootDir, 'node_modules', 'pdfjs-dist');
const destBase = path.join(rootDir, 'public', 'pdfjs');

if (!fs.existsSync(srcBase)) {
  console.error('[stage-pdfjs] Missing node_modules/pdfjs-dist. Run npm install first.');
  process.exit(1);
}
fs.mkdirSync(destBase, { recursive: true });

const workerSrc = path.join(srcBase, 'build', 'pdf.worker.min.mjs');
if (!fs.existsSync(workerSrc)) {
  console.error('[stage-pdfjs] Missing pdf.worker.min.mjs in pdfjs-dist/build.');
  process.exit(1);
}
fs.copyFileSync(workerSrc, path.join(destBase, 'pdf.worker.min.mjs'));

for (const dirName of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  const from = path.join(srcBase, dirName);
  const to = path.join(destBase, dirName);
  fs.rmSync(to, { recursive: true, force: true });
  if (fs.existsSync(from)) fs.cpSync(from, to, { recursive: true });
}

console.log('[stage-pdfjs] Staged pdfjs-dist worker, cmaps/, standard_fonts/, wasm/, iccs/ into public/pdfjs/.');
