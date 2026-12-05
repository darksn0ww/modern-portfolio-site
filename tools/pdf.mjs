#!/usr/bin/env node
// Makes cv.pdf, the file the CV page's "Download CV (PDF)" link opens, from your CV page.
//   npm run pdf            writes assets/cv.pdf if you have an assets folder, otherwise src/static/cv.pdf
// Always the light, print-friendly version. Needs Chrome, Chromium or Edge installed (nothing is uploaded).
// Commit the PDF and run it again whenever you change your CV. Without a cv.pdf the button prints the page instead.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { project, TYPES } from './lib/util.mjs';

const MIME = { ...TYPES, '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

const dir = project();
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? resolve(args[i + 1]) : fallback; };
const config = opt('config', join(dir, 'site.config.json'));
const assets = opt('assets', existsSync(join(dir, 'assets')) ? join(dir, 'assets') : null);
const out = join(assets || join(dir, 'src/static'), 'cv.pdf');
const build = join(fileURLToPath(new URL('.', import.meta.url)), 'build.mjs');

const candidates = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const browser = candidates.find(b => (b.includes('/') || b.includes('\\') ? existsSync(b) : spawnSync(b, ['--version']).status === 0));
if (!browser) { console.error('Install Chrome, Chromium or Edge to make the PDF.'); process.exit(1); }

const tmp = mkdtempSync(join(tmpdir(), 'cv-'));
const site = join(tmp, 'site');
const built = spawnSync(process.execPath, [build, '--config', config, ...(assets ? ['--assets', assets] : []), '--out', site], { stdio: 'inherit' });
if (built.status !== 0) { rmSync(tmp, { recursive: true, force: true }); process.exit(1); }

// The pages use root-relative links, so serve the build on a local port for the browser.
const server = createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/cv') p = '/cv.html';
  const f = join(site, p);
  if (!f.startsWith(site) || !existsSync(f)) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'content-type': MIME[extname(f)] || 'application/octet-stream' });
  res.end(readFileSync(f));
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/cv.html`;
// Async, so this process can keep answering the browser's requests while it prints.
const status = await new Promise(done => {
  const p = spawn(browser, ['--headless', '--no-sandbox', '--disable-gpu', '--no-pdf-header-footer', '--virtual-time-budget=3000', `--print-to-pdf=${out}`, url], { stdio: 'ignore' });
  p.on('close', done); p.on('error', () => done(1));
});
server.close();
rmSync(tmp, { recursive: true, force: true });
if (status !== 0 || !existsSync(out)) { console.error('The browser could not make the PDF.'); process.exit(1); }
console.log(`wrote ${out}\nCommit it, then rebuild and redeploy: the CV button opens it.`);
