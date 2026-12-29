import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const base = (process.env.SMOKE_URL || 'http://127.0.0.1:4173').replace(/\/$/, '');
const prefix = new URL(base).pathname.replace(/\/$/, '');
const catalog = JSON.parse(fs.readFileSync(path.resolve('src/data/catalog.json'), 'utf8'));
const candidates = [
  process.env.EDGE_PATH,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/microsoft-edge',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = candidates.find((p) => fs.existsSync(p));
if (!executablePath) {
  console.error('No browser found. Set EDGE_PATH to a Chromium/Edge executable.');
  process.exit(1);
}

const browser = await chromium.launch({ executablePath, headless: true });
const pageErrors = new WeakMap();
const navFallback = new WeakMap();
function trackErrors(p) {
  const errors = [];
  pageErrors.set(p, errors);
  navFallback.set(p, { status404: false });
  p.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  p.on('response', (r) => {
    if (r.status() !== 404) return;
    if (r.frame() === p.mainFrame() && r.request().resourceType() === 'document') {
      navFallback.get(p).status404 = true;
    } else {
      errors.push('404: ' + r.url());
    }
  });
  p.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (navFallback.get(p).status404 && /status of 404/.test(m.text())) return;
    errors.push('console: ' + m.text());
  });
}

let passed = 0;
const failed = [];
async function check(name, fn, p = page) {
  const errors = pageErrors.get(p);
  errors.length = 0;
  navFallback.get(p).status404 = false;
  try {
    await fn();
    if (errors.length) throw new Error(errors.slice(0, 2).join(' | '));
    passed++;
    console.log('ok  ', name);
  } catch (e) {
    failed.push(name);
    console.log('FAIL', name, '-', String(e.message).slice(0, 220));
  }
}

const mainText = async (target = page) => (await target.locator('main').innerText()).replace(/\s+/g, ' ');

async function waitForContent(target = page) {
  await target.waitForFunction(() => {
    const text = document.querySelector('main')?.textContent?.trim() ?? '';
    return text.length > 0 && !/^Loading(?:…|\.\.\.)?$/.test(text);
  }, undefined, { timeout: 20000 });
}

const mainPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
trackErrors(mainPage);
const page = mainPage;

await check('home page loads', async () => {
  await page.goto(base + '/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('main', { timeout: 20000 });
  await waitForContent();
  if (!(await mainText()).includes('Jellykit')) throw new Error('home text missing');
});

await check('tools directory loads', async () => {
  await page.goto(base + '/tools/', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('main', { timeout: 20000 });
  await waitForContent();
  const links = await page.locator(`main a[href^="${prefix}/tools/"]`).count();
  if (links < 100) throw new Error('too few tool links: ' + links);
});

const toolKeywords = new Map([
  ['word-counter', 'Word'],
  ['hash-generator', 'SHA-256'],
  ['password-generator', 'Generate'],
  ['json-formatter', 'Format'],
  ['qr-generator', 'QR'],
  ['scientific-calculator', 'sin'],
  ['barcode-generator', 'Barcode'],
  ['folder-inspector', 'Folder'],
  ['svg-to-png', 'SVG'],
  ['subnet-calculator', 'Subnet'],
  ['image-viewer', 'Image'],
  ['audio-waveform', 'Waveform'],
  ['pdf-merge', 'Merge'],
  ['expense-report', 'Expense'],
  ['html-playground', 'Preview'],
  ['javascript-playground', 'Preview'],
  ['heic-to-jpg', 'HEIC'],
  ['image-watermark-remover', 'Watermark'],
]);

async function checkTool(p, tool) {
  const name = `tool /tools/${tool.slug}/ (${tool.name})`;
  await check(name, async () => {
    await p.goto(`${base}/tools/${tool.slug}/`, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await p.waitForSelector('main .anim-workspace', { timeout: 20000 });
    await waitForContent(p);
    const keyword = toolKeywords.get(tool.slug);
    if (keyword) {
      await p.waitForFunction(
        (k) => (document.querySelector('main')?.innerText ?? '').toLowerCase().includes(k.toLowerCase()),
        keyword,
        { timeout: 20000 },
      );
    }
    const info = await p.evaluate(() => {
      const main = document.querySelector('main');
      const ws = main?.querySelector('.anim-workspace');
      return {
        text: (main?.innerText ?? '').replace(/\s+/g, ' '),
        h1: main?.querySelector('h1')?.textContent?.trim() ?? '',
        dataTool: ws?.getAttribute('data-tool') ?? null,
      };
    });
    if (/not rebuilt in this clone/i.test(info.text)) throw new Error('not implemented');
    if (/Local execution error/i.test(info.text)) throw new Error('error boundary');
    if (info.h1 !== tool.name) throw new Error(`h1 "${info.h1}" != "${tool.name}"`);
    if (info.dataTool && info.dataTool !== tool.slug) throw new Error(`data-tool="${info.dataTool}"`);
    if (keyword && !info.text.toLowerCase().includes(keyword.toLowerCase())) {
      throw new Error(`text "${keyword}" missing`);
    }
  }, p);
}

const WORKERS = 4;
let cursor = 0;
await Promise.all(Array.from({ length: WORKERS }, async () => {
  const workerPage = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  trackErrors(workerPage);
  try {
    while (cursor < catalog.length) {
      await checkTool(workerPage, catalog[cursor++]);
    }
  } finally {
    await workerPage.close();
  }
}));

await check('deep link 404 fallback works on static hosting', async () => {
  const res = await page.request.get(base + '/tools/word-counter/');
  const html = await res.text();
  if (!/<div id="root"/.test(html)) throw new Error('no app shell in deep link response');
});

await check('mobile width 375px has no horizontal overflow', async () => {
  const mob = await browser.newPage({ viewport: { width: 375, height: 800 } });
  trackErrors(mob);
  try {
    for (const url of ['/', '/tools/', '/tools/word-counter/', '/tools/qr-generator/', '/utilities/']) {
      await mob.goto(base + url, { waitUntil: 'domcontentloaded' });
      await mob.waitForSelector('main', { timeout: 20000 });
      await waitForContent(mob);
      await mob.waitForTimeout(200);
      const overflow = await mob.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 2) throw new Error(`${url} overflows by ${overflow}px`);
    }
  } finally {
    await mob.close();
  }
});

await browser.close();
console.log(`\n${passed} passed, ${failed.length} failed (${catalog.length} catalogued tools)`);
if (failed.length) process.exit(1);
