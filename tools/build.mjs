#!/usr/bin/env node
// Builds the static site into ./dist (or --out).
//   node tools/build.mjs [--config site.config.json] [--assets <dir>] [--out dist]
// --assets is an overlay folder: its files are copied over the placeholders (headshot.jpg, logo.svg,
// logo.png, favicon.ico, apple-touch-icon.png, or anything else you want served at the site root).
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import home from '../src/pages/home.mjs';
import cv from '../src/pages/cv.mjs';
import projects, { projectPage, slugOf } from '../src/pages/projects.mjs';
import lock from '../src/pages/lock.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const opt = (name, fallback) => { const i = args.indexOf('--' + name); return i >= 0 ? resolve(args[i + 1]) : fallback; };
const configPath = opt('config', join(root, 'site.config.json'));
const assets = opt('assets', null);
const out = opt('out', join(root, 'dist'));

const c = JSON.parse(readFileSync(configPath, 'utf8'));
const need = (cond, msg) => { if (!cond) { console.error(`site config: ${msg}`); process.exit(1); } };
need(c.site && c.site.name && /^https?:\/\//.test(c.site.url || ''), 'site.name and site.url (https://…) are required');
need(c.hero && Array.isArray(c.hero.nameLines), 'hero.nameLines must be a list');
need(Array.isArray(c.links), 'links must be a list');
need(!c.projects || (Array.isArray(c.projects.items) && c.projects.items.every(i => i.name && i.url)), 'projects needs an items list where every item has a name and a url');
const webOrMail = u => typeof u === 'string' && /^(https?:\/\/|mailto:)/i.test(u);
need(c.links.every(l => l.icon === 'email' || webOrMail(l.url)), 'every link needs an http(s) or mailto url (an "email" link may be a bare address)');
need(!c.projects || c.projects.items.every(i => /^https?:\/\//i.test(i.url) && (!i.site || /^https?:\/\//i.test(i.site))), 'every project url (and optional site) must start with http:// or https://');
const paged = c.projects ? c.projects.items.filter(i => Array.isArray(i.details) && i.details.length) : [];
need(paged.every(i => /^[a-z0-9-]+$/.test(slugOf(i))), 'a project with details needs a slug of lowercase letters, digits and dashes (set "slug", or use a simpler name)');
need(new Set(paged.map(slugOf)).size === paged.length, 'two projects with details have the same slug');
need(c.cv && Array.isArray(c.cv.skills) && Array.isArray(c.cv.groups) && Array.isArray(c.cv.links), 'cv needs skills, groups and links lists');
c.site.url = c.site.url.replace(/\/+$/, '');
const vaultOn = !!(c.vault && c.vault.enabled);
if (vaultOn) need(c.vault.lock && c.vault.lock.title, 'vault.lock.title is required when the vault is enabled');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

const staticDir = join(root, 'src', 'static');
for (const f of readdirSync(staticDir, { withFileTypes: true })) {
  if (f.isFile()) cpSync(join(staticDir, f.name), join(out, f.name));
}
// Fonts: "system" (default) uses the visitor's own fonts; "modern" self-hosts Inter + Fraunces (OFL).
const modern = (c.theme && c.theme.fonts) === 'modern';
if (modern) cpSync(join(staticDir, 'fonts'), join(out, 'fonts'), { recursive: true });
writeFileSync(join(out, 'fonts.css'), modern ? `@font-face { font-family: "Inter Variable"; font-style: normal; font-display: swap; font-weight: 100 900; src: url(/fonts/inter-latin-wght-normal.woff2) format("woff2-variations"); }
@font-face { font-family: "Fraunces Variable"; font-style: normal; font-display: swap; font-weight: 100 900; src: url(/fonts/fraunces-latin-wght-normal.woff2) format("woff2-variations"); }
body, button, input { font-family: "Inter Variable", -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif; }
h1, .big, .name { font-family: "Fraunces Variable", Georgia, "Times New Roman", serif; }
` : '/* theme.fonts is "system": the visitor\'s own fonts are used. */\n');
if (vaultOn) {
  cpSync(join(staticDir, 'vault'), join(out, '_v'), { recursive: true });
  writeFileSync(join(out, '_v', 'index.html'), lock(c));
}
if (assets) {
  need(existsSync(assets), `assets folder not found: ${assets}`);
  cpSync(assets, out, { recursive: true });
}

// A share image (og.png, from `npm run og` or your own) is used for link previews when present.
if (existsSync(join(out, 'og.png'))) c.site.ogImage = '/og.png';
// A cv.pdf (from `npm run pdf`) is opened by the CV page's download link; without one the button prints the page.
if (existsSync(join(out, 'cv.pdf'))) c.cv.pdf = '/cv.pdf';
writeFileSync(join(out, 'index.html'), home(c));
writeFileSync(join(out, 'cv.html'), cv(c));
if (c.projects) writeFileSync(join(out, 'projects.html'), projects(c));
if (paged.length) {
  mkdirSync(join(out, 'projects'), { recursive: true });
  for (const i of paged) writeFileSync(join(out, 'projects', slugOf(i) + '.html'), projectPage(c, i));
}
const m = c.manifest || {};
writeFileSync(join(out, 'site.webmanifest'), JSON.stringify({
  name: c.site.name,
  short_name: m.shortName || c.site.name,
  description: c.site.tagline,
  start_url: '/',
  display: 'standalone',
  background_color: m.backgroundColor || '#f8f8f6',
  theme_color: m.themeColor || '#1a1a1a',
  icons: [
    { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    { src: '/logo.png', sizes: '512x512', type: 'image/png' },
    { src: '/logo.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any maskable' },
  ],
}, null, 2) + '\n');

console.log(`built ${out}${vaultOn ? ' (vault enabled)' : ''}`);
