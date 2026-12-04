#!/usr/bin/env node
// Uploads a folder of photos into a vault in your PRIVATE R2 bucket.
//
//   node tools/vault-upload.mjs <vault-id> <photos-folder> [--vault-json file] [--local] [--dry-run]
//
// The folder holds one subfolder per gallery (e.g. day-one/, day-two/) with .jpg/.png/.webp files.
// This makes 600px thumbnails (needs macOS `sips` or ImageMagick), writes photos.json, and uploads
// everything to <bucket>/<vault-id>/ using Wrangler. Re-running is safe: files are overwritten.
// Run it from the folder that holds your wrangler.toml.
import { mkdtempSync, readdirSync, statSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { IMAGE_EXTS, bucketName, r2Put } from './lib/util.mjs';

const args = process.argv.slice(2);
const flag = n => args.includes('--' + n);
const val = n => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : null; };
const positional = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--vault-json');
const [vault, folder] = positional;
const local = flag('local'), dryRun = flag('dry-run');

if (!vault || !folder || !/^[a-z0-9][a-z0-9-]{0,39}$/.test(vault)) {
  console.error('usage: node tools/vault-upload.mjs <vault-id> <photos-folder> [--vault-json file] [--local] [--dry-run]\n(vault id: lowercase letters, digits and dashes)');
  process.exit(1);
}
const root = resolve(folder);
if (!existsSync(root)) { console.error(`folder not found: ${root}`); process.exit(1); }
const bucket = bucketName();
if (!bucket) { console.error('no [[r2_buckets]] bucket_name in ./wrangler.toml'); process.exit(1); }

const galleries = {};
for (const g of readdirSync(root).sort()) {
  const d = join(root, g);
  if (g === 'thumbnails' || g.startsWith('.') || !statSync(d).isDirectory()) continue;
  galleries[g] = readdirSync(d).filter(f => IMAGE_EXTS.includes(extname(f).toLowerCase()) && !f.startsWith('.')).sort();
}
const total = Object.values(galleries).reduce((n, l) => n + l.length, 0);
if (!total) { console.error('no photos found: expected <folder>/<gallery>/<photo>.jpg'); process.exit(1); }

const tool = ['sips', 'magick', 'convert'].find(t => spawnSync('which', [t]).status === 0);
if (!tool) { console.error('thumbnails need macOS `sips` or ImageMagick (`magick`) on your PATH'); process.exit(1); }
const resize = (src, dst) => tool === 'sips'
  ? spawnSync('sips', ['-Z', '600', src, '--out', dst])
  : spawnSync(tool, [src, '-resize', '600x600>', dst]);

const work = mkdtempSync(join(tmpdir(), 'vault-'));
let done = 0, failed = 0;
const put = (key, file) => {
  const r = r2Put(bucket, `${vault}/${key}`, file, { local, dryRun });
  if (!r.ok) { failed++; console.error(`\n  failed: ${key}\n${r.out.split('\n').slice(0, 3).join('\n')}`); }
};

console.log(`Uploading ${total} photo(s) in ${Object.keys(galleries).length} gallery/ies to ${bucket}/${vault}/ ${local ? '(local dev bucket)' : ''}${dryRun ? '(dry run)' : ''}`);
for (const [g, files] of Object.entries(galleries)) {
  mkdirSync(join(work, g), { recursive: true });
  for (const f of files) {
    const thumb = join(work, g, f);
    resize(join(root, g, f), thumb);
    if (!existsSync(thumb)) { failed++; console.error(`\n  could not make a thumbnail for ${g}/${f}`); continue; }
    put(`${g}/${f}`, join(root, g, f));
    put(`thumbnails/${g}/${f}`, thumb);
    process.stdout.write(`\r  ${++done}/${total} ${g}/${f}`.padEnd(70));
  }
}
const manifest = join(work, 'photos.json');
writeFileSync(manifest, JSON.stringify(galleries, null, 2));
put('photos.json', manifest);
const vaultJson = val('vault-json');
if (vaultJson) put('vault.json', resolve(vaultJson));
console.log(failed ? `\nFinished with ${failed} problem(s).` : `\nDone.${vaultJson ? '' : ' Remember to upload a vault.json too (see examples/vault.json): add --vault-json <file>.'}`);
process.exit(failed ? 1 : 0);
