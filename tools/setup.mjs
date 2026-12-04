#!/usr/bin/env node
// Guided setup: your details -> config, R2 bucket, secrets, build and deploy. No dependencies.
//
//   npm run setup                 full guided setup (asks before anything that changes your Cloudflare account)
//   npm run setup -- --dry-run    show every step without changing anything
//   npm run setup -- --secrets    only (re)set the secrets: AUTH_SECRET and the vault passwords
//
// Run it from the folder that holds site.config.json and wrangler.toml. Safe to re-run.
import { createInterface } from 'node:readline/promises';
import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { bucketName, project, wrangler } from './lib/util.mjs';

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const secretsOnly = args.includes('--secrets');
const rl = createInterface({ input: process.stdin, output: process.stdout });
const ask = async (q, def = '') => ((await rl.question(`${q}${def ? ` [${def}]` : ''}: `)).trim() || def);
const yes = async (q, def = true) => { const a = (await ask(`${q} (${def ? 'Y/n' : 'y/N'})`)).toLowerCase(); return a ? a.startsWith('y') : def; };
const say = (m = '') => console.log(m);
const step = m => say(`\n\x1b[1m${m}\x1b[0m`);
const secret = n => randomBytes(n).toString('base64url');
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'my-site';

const dir = project();
const configPath = join(dir, 'site.config.json');
const tomlPath = join(dir, 'wrangler.toml');
if (!existsSync(configPath) || !existsSync(tomlPath)) { console.error('Run this from the folder with site.config.json and wrangler.toml.'); process.exit(1); }
const cfg = JSON.parse(readFileSync(configPath, 'utf8'));
let toml = readFileSync(tomlPath, 'utf8');
const save = () => { if (!dryRun) { writeFileSync(configPath, JSON.stringify(cfg, null, 2) + '\n'); writeFileSync(tomlPath, toml); } };
const setVar = (k, v) => { const re = new RegExp(`^${k}\\s*=.*$`, 'm'); toml = re.test(toml) ? toml.replace(re, `${k} = "${v}"`) : toml.replace(/\[vars\]\n/, `[vars]\n${k} = "${v}"\n`); };

say(dryRun ? 'Dry run: nothing will be changed.\n' : '');
if (Number(process.versions.node.split('.')[0]) < 20) { console.error('Node 20 or newer is needed.'); process.exit(1); }
if (!existsSync(join(dir, 'node_modules', '.bin', 'wrangler')) && spawnSync('npx', ['--no-install', 'wrangler', '--version']).status !== 0) {
  say('Wrangler (the Cloudflare tool) is not installed yet.');
  if (!(await yes('Run `npm install` now?'))) process.exit(1);
  if (!dryRun && spawnSync('npm', ['install'], { cwd: dir, stdio: 'inherit' }).status) process.exit(1);
}

// ── Secrets ────────────────────────────────────────────────────────────────
async function secrets() {
  step('Secrets (stored in Cloudflare, never in git)');
  say('AUTH_SECRET signs the login cookie. VAULT_PASSWORDS maps each vault to its password(s).');
  say('Changing AUTH_SECRET signs everyone out. Passwords you type are not shown again: save them somewhere safe.\n');
  const vaults = {};
  // Suggested ids come from "vault.ids" in site.config.json (optional); otherwise you type them.
  const suggested = (cfg.vault && Array.isArray(cfg.vault.ids)) ? cfg.vault.ids : [];
  while (true) {
    const next = suggested[Object.keys(vaults).length] || '';
    const id = (await ask('Vault id: the folder name its photos live under in the bucket (lowercase letters, digits, dashes; blank to finish)', next)).toLowerCase();
    if (!id) break;
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(id)) { say('  Use lowercase letters, digits and dashes only.'); continue; }
    let pw = await ask(`  Password for "${id}" (blank = generate a strong one)`);
    if (!pw) { pw = secret(15); say(`  Generated password for "${id}":  ${pw}   <- save this now`); }
    else if (pw.length < 12 && !(await yes('  That password is short and easy to guess. Use it anyway?', false))) continue;
    vaults[id] = pw;
  }
  if (!Object.keys(vaults).length) { say('No vaults given: skipping VAULT_PASSWORDS.'); return; }
  if (new Set(Object.values(vaults)).size !== Object.keys(vaults).length) { say('Each vault needs a different password. Run again.'); return; }
  if (!(await yes('Send these secrets to Cloudflare now?'))) return;
  const name = (toml.match(/^name\s*=\s*"([^"]+)"/m) || [])[1];
  if (await yes('Generate a new random AUTH_SECRET?', true)) wrangler(['secret', 'put', 'AUTH_SECRET', '--name', name], { input: secret(32) + '\n', dryRun });
  wrangler(['secret', 'put', 'VAULT_PASSWORDS', '--name', name], { input: JSON.stringify(vaults) + '\n', dryRun });
}

if (secretsOnly) { await secrets(); rl.close(); process.exit(0); }

say('Welcome! This sets up your site step by step. Press Enter to accept the suggestion in [brackets].');

// ── 1. Cloudflare login ────────────────────────────────────────────────────
step('1/6  Cloudflare account');
const who = wrangler(['whoami'], { quiet: true, dryRun });
if (!dryRun && /not authenticated|not logged in|You are not/i.test(who.out)) {
  say('You are not logged in to Cloudflare. A browser window will open.');
  if (await yes('Log in now?')) wrangler(['login'], { inherit: true });
} else say(dryRun ? '  (would check your Cloudflare login)' : '  Logged in.');

// ── 2. About you ───────────────────────────────────────────────────────────
step('2/6  About you (more is in site.config.json: links, CV, wording)');
const name = await ask('Your name', cfg.site.name);
const url = (await ask('Your site address, e.g. https://example.com (a custom domain, or the workers.dev address once known)', cfg.site.url)).replace(/\/+$/, '');
const tagline = await ask('Tagline under your name', cfg.site.tagline);
const location = await ask('Where you are based', cfg.site.location);
const email = await ask('Contact email (shown on the site; blank to keep the demo one)', '');
const parts = name.split(/\s+/);
Object.assign(cfg.site, { name, url, tagline, location, description: `${name}: ${tagline}` });
cfg.hero.nameLines = parts.length > 1 ? [parts[0], parts.slice(1).join(' ')] : [name];
cfg.hero.portraitAlt = `Portrait of ${name}`;
cfg.manifest = { ...(cfg.manifest || {}), shortName: parts[0] };
cfg.cv.description = `CV of ${name}.`;
if (email) {
  for (const l of cfg.links) if (l.icon === 'email') l.url = email;
  if (cfg.vault && cfg.vault.lock) cfg.vault.lock.requestEmail = email;
}
if (cfg.vault && cfg.vault.lock) cfg.vault.lock.backLabel = `Back to ${url.replace(/^https?:\/\//, '')}`;
say('\nNext: replace the placeholder photo and logo in src/static/ (headshot.jpg 900x1350, logo.svg, logo.png, favicon.ico, apple-touch-icon.png), or keep your own in a folder and build with --assets <folder>.');

// ── 3. Worker name ─────────────────────────────────────────────────────────
step('3/6  Worker name');
const worker = slug(await ask('Name for your Worker (becomes <name>.<your-subdomain>.workers.dev)', slug(`${parts[0]}-site`)));
toml = toml.replace(/^name\s*=\s*".*"$/m, `name = "${worker}"`);

// ── 4. Vault ───────────────────────────────────────────────────────────────
step('4/6  Private galleries (optional)');
say('Password-protected photo galleries, for example for a photographer sharing client galleries. Most portfolios do not need them.');
let vaultOn = await yes('Add private galleries?', !!(cfg.vault && cfg.vault.enabled));
cfg.vault = { ...(cfg.vault || {}), enabled: vaultOn };
let bucket = bucketName(dir);
if (vaultOn) {
  toml = toml.replace(/^# (\[\[r2_buckets\]\]|binding = "PHOTOS"|bucket_name = )/gm, '$1');
  bucket = slug(await ask('Name for the private R2 bucket', bucket && bucket !== 'portfolio-vaults' ? bucket : `${worker}-vaults`));
  toml = toml.replace(/(\[\[r2_buckets\]\][^\[]*?bucket_name\s*=\s*)"[^"]*"/, `$1"${bucket}"`);
  setVar('VAULT_PATH', '/' + slug(await ask('Where should the lock screen live? Pick something of your own (not guessable is a bonus)', (toml.match(/VAULT_PATH\s*=\s*"\/([^"]+)"/) || [])[1] || 'vault')));
} else {
  toml = toml.replace(/# PRIVATE bucket[\s\S]*?(?=\n# Optional: per-IP|\n\[observability\])/, '');
  toml = toml.replace(/\[\[r2_buckets\]\][\s\S]*?bucket_name\s*=\s*"[^"]*"\n/, '');
}
save();
say('\nSaved your answers to site.config.json and wrangler.toml.');

// ── 5. Bucket ──────────────────────────────────────────────────────────────
if (vaultOn) {
  step('5/6  Create the private R2 bucket');
  say(`  Bucket "${bucket}" is created private. Never turn on public access or a custom domain for it.`);
  if (await yes('Create it now?')) {
    const r = wrangler(['r2', 'bucket', 'create', bucket], { dryRun, quiet: true });
    say(r.ok ? '  Created.' : /already exists/i.test(r.out) ? '  It already exists: fine.' : `  ${r.out.trim()}\n  (R2 must be enabled in your Cloudflare dashboard first.)`);
  }
} else step('5/6  Bucket: skipped (no vaults)');

// ── 6. Build, deploy, secrets ──────────────────────────────────────────────
step('6/6  Build and deploy');
const buildArgs = [join(import.meta.dirname, 'build.mjs'), '--config', configPath, '--out', join(dir, 'dist')];
if (existsSync(join(dir, 'assets'))) buildArgs.push('--assets', join(dir, 'assets'));
if (dryRun) say(`  [dry run] node ${buildArgs.join(' ')}`);
else if (spawnSync('node', buildArgs, { stdio: 'inherit' }).status) process.exit(1);
if (await yes('Deploy to Cloudflare now? (this publishes your site)')) {
  const d = wrangler(['deploy'], { dryRun });
  const live = (d.out.match(/https:\/\/[^\s]+\.workers\.dev/) || [])[0];
  if (live) say(`\n  Your site is live at ${live}`);
}
if (vaultOn) await secrets();

step('All done. Next steps');
say(`  • Add photos to a vault:   node tools/vault-upload.mjs <vault-id> <photos folder> --vault-json vault.json
    (copy examples/vault.json for the title and galleries)
  • Use your own domain:     Cloudflare dashboard, Workers & Pages, ${worker}, Settings, Domains & Routes
  • Try it locally first:    npm run demo
  • Add a rate-limit rule:   Cloudflare dashboard, Security, WAF, Rate limiting rules:
    POST /api/auth, 5 requests per 10 seconds per IP, action Block
  • Use long passphrases for vaults, and don't weaken the Content-Security-Policy when customising
  • Check the security headers: curl -sI ${url}/ | grep -iE 'content-security|strict-transport|x-content-type|referrer|permissions|cross-origin'
  • Details: README, "Security notes"`);
rl.close();
