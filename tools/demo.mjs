#!/usr/bin/env node
// Try the template locally with demo data: builds the site, seeds a demo vault into the local R2
// dev bucket (generated abstract artwork), and starts `wrangler dev`.
//   npm run demo          then open the URL, and unlock the vault with:  demo-password
//   npm run demo -- --seed-only    (seed, but don't start the server)
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { bucketName, r2Put, wrangler, project } from './lib/util.mjs';

const PASSWORD = 'demo-password';
const bucket = bucketName();
if (!bucket) {
  // Galleries are off in this project: just build and run the site.
  const b = spawnSync('node', [join(import.meta.dirname, 'build.mjs')], { stdio: 'inherit' });
  if (b.status) process.exit(b.status);
  wrangler(['dev'], { inherit: true });
  process.exit(0);
}

// Local dev secrets (never overwrites an existing .dev.vars).
const vars = join(project(), '.dev.vars');
if (!existsSync(vars)) {
  writeFileSync(vars, `AUTH_SECRET=demo-secret-only-for-local-dev-0000\nVAULT_PASSWORDS={"demo":"${PASSWORD}"}\n`);
  console.log('wrote .dev.vars with demo secrets');
} else console.log('.dev.vars already exists: leaving it alone (make sure it has a "demo" vault password)');

const build = spawnSync('node', [join(import.meta.dirname, 'build.mjs')], { stdio: 'inherit' });
if (build.status) process.exit(build.status);

// Deterministic abstract artwork (SVG), so the demo needs no image files or image tools.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const palettes = [['#f6d365', '#fda085'], ['#a1c4fd', '#c2e9fb'], ['#d4fc79', '#96e6a1'], ['#fbc2eb', '#a6c1ee'], ['#ffecd2', '#fcb69f'], ['#84fab0', '#8fd3f4']];
const art = i => {
  const [a, b] = palettes[i % palettes.length];
  const shapes = Array.from({ length: 6 }, () => `<circle cx="${Math.round(rnd() * 1200)}" cy="${Math.round(rnd() * 800)}" r="${60 + Math.round(rnd() * 220)}" fill="#fff" fill-opacity="${(0.12 + rnd() * 0.25).toFixed(2)}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800" width="1200" height="800"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><rect width="1200" height="800" fill="url(#g)"/>${shapes}<path d="M0 ${560 + Math.round(rnd() * 100)} Q300 ${420 + Math.round(rnd() * 120)} 600 ${560 + Math.round(rnd() * 80)} T1200 ${520 + Math.round(rnd() * 100)} V800 H0Z" fill="#000" fill-opacity=".14"/></svg>`;
};

const galleries = { mountains: 6, coast: 6, 'contact-sheet': 8 };
const dir = mkdtempSync(join(tmpdir(), 'demo-vault-'));
const manifest = {};
let n = 0;
for (const [g, count] of Object.entries(galleries)) {
  manifest[g] = [];
  for (let i = 1; i <= count; i++) {
    const name = `photo-${String(i).padStart(2, '0')}.svg`;
    manifest[g].push(name);
    const f = join(dir, `${g}-${name}`);
    writeFileSync(f, art(n++));
    for (const key of [`${g}/${name}`, `thumbnails/${g}/${name}`]) r2Put(bucket, `demo/${key}`, f, { local: true });
    process.stdout.write(`\rseeding demo vault… ${n}/${Object.values(galleries).reduce((a, b) => a + b)}`);
  }
}
const files = {
  'photos.json': manifest,
  'vault.json': {
    title: 'Demo vault', subtitle: 'Generated artwork',
    galleries: [
      { label: 'Mountains', key: 'mountains' }, { label: 'Coast', key: 'coast' },
      { label: 'Contact sheet', key: 'contact-sheet', columns: 4, slideshow: false },
      { label: 'Share yours', key: 'share', slideshow: false, link: { url: 'https://example.com', title: 'Share your photos', text: 'A link panel can point anywhere, such as a photo-upload page.', button: 'Open the link' } },
    ],
  },
};
for (const [name, data] of Object.entries(files)) {
  const f = join(dir, name); writeFileSync(f, JSON.stringify(data, null, 2));
  r2Put(bucket, `demo/${name}`, f, { local: true });
}
console.log('\ndemo vault ready.');
if (process.argv.includes('--seed-only')) process.exit(0);
console.log(`\nStarting the dev server. Open the URL below; the vault is at /vault, password: ${PASSWORD}\n`);
wrangler(['dev'], { inherit: true });
