#!/usr/bin/env node
// Makes the 1200x630 share image (og.png) shown when your links are posted, from your name and tagline.
//   npm run og            writes assets/og.png if you have an assets folder, otherwise src/static/og.png
// Needs Chrome, Chromium or Edge installed (it only takes a screenshot; nothing is uploaded).
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { esc } from '../src/lib/layout.mjs';
import { project } from './lib/util.mjs';

const dir = project();
const c = JSON.parse(readFileSync(join(dir, 'site.config.json'), 'utf8'));
const out = join(dir, existsSync(join(dir, 'assets')) ? 'assets' : 'src/static', 'og.png');
const candidates = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const browser = candidates.find(b => (b.includes('/') || b.includes('\\') ? existsSync(b) : spawnSync(b, ['--version']).status === 0));
if (!browser) { console.error('Install Chrome, Chromium or Edge to make the share image, or put your own 1200x630 og.png in your assets folder.'); process.exit(1); }

const accent = '#b04a2f'; // the template's terracotta
const html = `<!doctype html><meta charset="utf-8"><style>
*{margin:0;box-sizing:border-box}
body{width:1200px;height:630px;display:flex;flex-direction:column;justify-content:center;padding:0 96px;background:#f8f8f6 radial-gradient(900px 500px at 100% 0,${esc(accent)}22,transparent);color:#1a1a1a;font-family:Georgia,'Times New Roman',serif}
.hi{font:italic 34px Georgia,serif;color:#6b6b6b}
h1{font-size:128px;line-height:1.02;font-weight:800;letter-spacing:-0.03em;margin:12px 0 24px}
p{font:34px -apple-system,'Segoe UI',Helvetica,Arial,sans-serif;color:#6b6b6b}
i{position:absolute;left:96px;bottom:64px;width:96px;height:8px;border-radius:4px;background:${esc(accent)}}
</style><p class="hi">${esc(c.hero.greeting || '')}</p><h1>${c.hero.nameLines.map(esc).join('<br>')}</h1><p>${esc(c.site.tagline || '')}</p><i></i>`;
const tmp = join(mkdtempSync(join(tmpdir(), 'og-')), 'og.html');
writeFileSync(tmp, html);
const r = spawnSync(browser, ['--headless', '--no-sandbox', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1200,630', `--screenshot=${out}`, 'file://' + tmp], { stdio: 'ignore' });
if (r.status !== 0 || !existsSync(out)) { console.error('The browser could not take the screenshot.'); process.exit(1); }
console.log(`wrote ${out}\nRun \`npm run build\` and redeploy: pages now use it for link previews.`);
