import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../worker.js';
import { check } from '../tools/lib/check.mjs';

const TOKEN = 'a'.repeat(32);
const html = '<html><body>hi</body></html>';
const env = extra => ({
  AUTH_SECRET: 'x'.repeat(32),
  ASSETS: { fetch: async req => new Response(html + new URL(req.url).pathname, { headers: { 'Content-Type': 'text/html' } }) },
  ...extra,
});
const get = (path, e) => worker.fetch(new Request('https://x.test' + path), e);

test('analytics: off by default, on with a valid ANALYTICS_TOKEN', async () => {
  const off = await get('/', env());
  assert.doesNotMatch(await off.text(), /cloudflareinsights/);
  assert.doesNotMatch(off.headers.get('Content-Security-Policy'), /cloudflareinsights/);

  const on = await get('/', env({ ANALYTICS_TOKEN: TOKEN }));
  assert.match(await on.text(), new RegExp(`beacon.min.js" data-cf-beacon='\\{"token":"${TOKEN}"\\}'`));
  assert.match(on.headers.get('Content-Security-Policy'), /script-src 'self' https:\/\/static\.cloudflareinsights\.com/);
  assert.match(on.headers.get('Content-Security-Policy'), /connect-src 'self' https:\/\/cloudflareinsights\.com/);

  const bad = await get('/', env({ ANALYTICS_TOKEN: '"><script>' }));
  assert.doesNotMatch(await bad.text(), /beacon/);
});

test('project pages are served from /projects/<slug>.html', async () => {
  assert.match(await (await get('/projects/example-app', env())).text(), /\/projects\/example-app\.html$/);
  assert.match(await (await get('/projects', env())).text(), /\/projects\.html$/);
  // not a project page: passed through as asked
  assert.match(await (await get('/projects/Bad_Slug', env())).text(), /\/projects\/Bad_Slug$/);
});

test('build makes project pages, a contact button and share meta', () => {
  const out = mkdtempSync(join(tmpdir(), 'np-'));
  const r = spawnSync('node', ['tools/build.mjs', '--out', out], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(out, 'projects', 'example-app.html')));
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /mailto:hello@example\.com\?subject=Hello%20from%20your%20website/);
  assert.match(readFileSync(join(out, 'projects.html'), 'utf8'), /href="\/projects\/example-app"/);
  assert.match(readFileSync(join(out, 'index.html'), 'utf8'), /twitter:card" content="summary"/); // no og.png in the template
});

test('check finds demo text, missing alt text and missing images', () => {
  const c = JSON.parse(readFileSync(new URL('../site.config.json', import.meta.url), 'utf8'));
  const dir = new URL('..', import.meta.url).pathname;
  const base = check(c, dir);
  assert.equal(base.errors.length, 0);
  assert.ok(base.warnings.some(w => /demo text/.test(w)));
  c.hero.portraitAlt = '';
  c.projects.items[1].image = '/missing.png';
  const bad = check(c, dir);
  assert.ok(bad.errors.some(e => /portraitAlt/.test(e)));
  assert.ok(bad.errors.some(e => /imageAlt/.test(e)) && bad.errors.some(e => /not found/.test(e)));
});

test('the Made with Nameplate badge is on by default and can be switched off', () => {
  const build = badge => {
    const dir = mkdtempSync(join(tmpdir(), 'np-'));
    const cfg = JSON.parse(readFileSync(new URL('../site.config.json', import.meta.url), 'utf8'));
    if (badge === false) cfg.badge = false;
    writeFileSync(join(dir, 'c.json'), JSON.stringify(cfg));
    assert.equal(spawnSync('node', ['tools/build.mjs', '--config', join(dir, 'c.json'), '--out', join(dir, 'dist')], { encoding: 'utf8' }).status, 0);
    return ['index.html', 'cv.html', 'projects.html', 'projects/example-app.html'].map(f => readFileSync(join(dir, 'dist', f), 'utf8'));
  };
  for (const page of build()) assert.match(page, /<footer class="made"><a href="https:\/\/nameplate\.brwn\.is"/);
  for (const page of build(false)) assert.doesNotMatch(page, /class="made"/);
});
