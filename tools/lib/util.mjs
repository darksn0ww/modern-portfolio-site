// Small helpers shared by the setup, upload and demo tools. No dependencies.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const IMAGE_EXTS = ['.jpg', '.jpeg', '.png', '.webp'];
export const TYPES = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.json': 'application/json' };

// The project being deployed is the current directory (the template itself, or a private repo using it).
export const project = () => process.cwd();

export function readToml(dir = project()) {
  const p = join(dir, 'wrangler.toml');
  return existsSync(p) ? readFileSync(p, 'utf8') : '';
}

export function bucketName(dir = project()) {
  const m = readToml(dir).match(/^\[\[r2_buckets\]\][^\[]*?bucket_name\s*=\s*"([^"]+)"/m);
  return m ? m[1] : null;
}

// Runs wrangler through npx. With dryRun, only prints what would happen.
export function wrangler(args, { input, dryRun = false, quiet = false, inherit = false, cwd = project() } = {}) {
  if (inherit) return { ok: spawnSync('npx', ['wrangler', ...args], { cwd, stdio: 'inherit' }).status === 0, out: '' };
  if (dryRun) { console.log(`  [dry run] wrangler ${args.join(' ')}`); return { ok: true, out: '' }; }
  const r = spawnSync('npx', ['wrangler', ...args], { cwd, input, encoding: 'utf8', stdio: [input ? 'pipe' : 'inherit', 'pipe', 'pipe'] });
  const out = (r.stdout || '') + (r.stderr || '');
  if (!quiet) process.stdout.write(out);
  return { ok: r.status === 0, out };
}

export function r2Put(bucket, key, file, { local = false, dryRun = false } = {}) {
  const ext = file.slice(file.lastIndexOf('.')).toLowerCase();
  const args = ['r2', 'object', 'put', `${bucket}/${key}`, '--file', file, '--content-type', TYPES[ext] || 'application/octet-stream', local ? '--local' : '--remote'];
  return wrangler(args, { dryRun, quiet: true });
}
