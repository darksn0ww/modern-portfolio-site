// Run: npm test   (node --test)
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker.js';

const store = {
  'alpha/photos.json': '{"ceremony":["a.jpg"]}',
  'alpha/vault.json': '{"title":"Alpha","galleries":[{"label":"Ceremony","key":"ceremony"}]}',
  'beta/vault.json': '{"title":"Beta","galleries":[]}',
};
const env = {
  AUTH_SECRET: 'x'.repeat(32),
  VAULT_PASSWORDS: JSON.stringify({ alpha: 'correct horse', beta: ['battery staple', 'second pass'] }),
  VAULT_PATH: '/private',
  CANONICAL: 'https://x.test',
  SHORT_HOSTS: 'sho.rt, www.sho.rt',
  REDIRECTS: JSON.stringify({ '/go': 'https://elsewhere.test/page', '/lock': '/private' }),
  ASSETS: { fetch: async () => new Response('page') },
  PHOTOS: {
    get: async key => key in store
      ? { body: store[key], text: async () => store[key] }
      : key.includes('/') ? { body: 'img', size: 3, httpEtag: '"e"', writeHttpMetadata() {} } : null,
  },
};
const call = (path, init = {}, e = env) => worker.fetch(new Request('https://x.test' + path, init), e);
const login = (pw, init = {}) => call('/api/auth', { method: 'POST', body: JSON.stringify({ password: pw }), ...init });
const cookieOf = async (pw = 'correct horse', prior) =>
  (await login(pw, prior ? { headers: { Cookie: prior } } : {})).headers.get('Set-Cookie').split(';')[0];

test('wrong password and oversized body are rejected', async () => {
  assert.equal((await login('nope')).status, 401);
  assert.equal((await login('a'.repeat(2000))).status, 413);
});

test('an unconfigured Worker refuses logins and sessions', async () => {
  const bare = { ...env, VAULT_PASSWORDS: undefined };
  assert.equal((await call('/api/auth', { method: 'POST', body: '{"password":"x"}' }, bare)).status, 503);
});

test('a malformed VAULT_PASSWORDS is reported in the logs, not to visitors', async () => {
  const logged = [];
  const realError = console.error;
  console.error = (...a) => logged.push(a.join(' '));
  try {
    const res = await call('/api/auth', { method: 'POST', body: '{"password":"x"}' }, { ...env, VAULT_PASSWORDS: 'just-a-password' });
    assert.equal(res.status, 503);
    assert.doesNotMatch(await res.text(), /VAULT_PASSWORDS/);
  } finally { console.error = realError; }
  assert.match(logged.join('\n'), /VAULT_PASSWORDS is not a JSON object/);
});

test('the password picks the vault; each vault gets its own data', async () => {
  const a = await cookieOf('correct horse');
  assert.equal((await (await call('/api/vault', { headers: { Cookie: a } })).json()).title, 'Alpha');
  const b = await cookieOf('second pass');
  const vb = await (await call('/api/vault', { headers: { Cookie: b } })).json();
  assert.equal(vb.title, 'Beta');
  assert.equal(vb.id, 'beta');
  assert.equal(vb.base, '/private');
});

test('a session only unlocks the vaults whose passwords were entered', async () => {
  const a = await cookieOf('correct horse');
  assert.equal((await call('/photo/alpha/ceremony/a.jpg', { headers: { Cookie: a } })).status, 200);
  assert.equal((await call('/photo/beta/ceremony/a.jpg', { headers: { Cookie: a } })).status, 403);
  assert.equal((await call('/api/vault?id=beta', { headers: { Cookie: a } })).status, 401);
  // entering a second password adds that vault to the same cookie
  const both = await cookieOf('battery staple', a);
  assert.equal((await call('/photo/alpha/ceremony/a.jpg', { headers: { Cookie: both } })).status, 200);
  assert.equal((await call('/photo/beta/ceremony/a.jpg', { headers: { Cookie: both } })).status, 200);
});

test('photos and manifest need a valid session', async () => {
  const cookie = await cookieOf();
  for (const path of ['/photo/alpha/ceremony/a.jpg', '/api/manifest', '/api/vault']) {
    assert.equal((await call(path)).status, 401, path);
    assert.equal((await call(path, { headers: { Cookie: cookie } })).status, 200, path);
  }
});

test('forged, tampered and expired cookies are rejected', async () => {
  const cookie = await cookieOf();
  const [name, token] = cookie.split('=');
  const [payload, sig] = token.split('.');
  const forged = btoa(JSON.stringify({ e: Date.now() + 1e9, v: ['alpha', 'beta'] })).replace(/=+$/, '');
  for (const bad of [`${forged}.${sig}`, `${payload}.AAAA`, 'junk']) {
    assert.equal((await call('/api/session', { headers: { Cookie: `${name}=${bad}` } })).status, 401);
  }
  const realNow = Date.now;
  Date.now = () => realNow() + 15 * 864e5; // past the 14-day lifetime
  try { assert.equal((await call('/api/session', { headers: { Cookie: cookie } })).status, 401); }
  finally { Date.now = realNow; }
});

test('photo path tricks never reach R2', async () => {
  const headers = { Cookie: await cookieOf() };
  for (const path of ['/photo/alpha/ceremony/..%2fphotos.json', '/photo/alpha/photos.json', '/photo/alpha/vault.json', '/photo/alpha/ceremony/a/b.jpg', '/photo/alpha/thumbnails/ceremony', '/photo/..%2fbeta/x/a.jpg']) {
    assert.ok([400, 403, 404].includes((await call(path, { headers })).status), path);
  }
});

test('a malformed Range header is ignored, not a 500', async () => {
  const headers = { Cookie: await cookieOf(), Range: 'bytes=nonsense' };
  assert.equal((await call('/photo/alpha/ceremony/a.jpg', { headers })).status, 200);
});

test('the auth rate limiter, when bound, returns 429', async () => {
  const limited = { ...env, AUTH_LIMITER: { limit: async () => ({ success: false }) } };
  assert.equal((await call('/api/auth', { method: 'POST', body: '{"password":"x"}' }, limited)).status, 429);
});

test('security headers are on every response, noindex on the vault', async () => {
  const res = await call('/');
  assert.match(res.headers.get('Content-Security-Policy'), /script-src 'self'/);
  assert.ok(res.headers.get('Strict-Transport-Security'));
  assert.equal((await call('/private')).headers.get('X-Robots-Tag'), 'noindex, nofollow');
});

test('vault files are served only with a session; the film page sends visitors to the lock screen', async () => {
  const cookie = await cookieOf();
  for (const path of ['/_v/gallery.html', '/_v/gallery.js', '/_v/video.js']) {
    assert.equal((await call(path)).status, 401, path);
    assert.equal((await call(path, { headers: { Cookie: cookie } })).status, 200, path);
  }
  for (const path of ['/private/watch/film', '/_v/video.html']) {
    const res = await call(path);
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.get('Location'), '/private');
    assert.equal((await call(path, { headers: { Cookie: cookie } })).status, 200, path);
  }
  assert.equal((await call('/private')).status, 200); // the lock screen stays public
});

test('short hosts forward to the main site; short links keep their targets', async () => {
  const short = (path, host = 'sho.rt') => worker.fetch(new Request(`https://${host}${path}`), env);
  const to = async (path, host) => { const r = await short(path, host); return [r.status, r.headers.get('Location')]; };
  assert.deepEqual(await to('/'), [301, 'https://x.test/']);
  assert.deepEqual(await to('/cv?x=1', 'www.sho.rt'), [301, 'https://x.test/cv?x=1']);
  assert.deepEqual(await to('/lock'), [302, 'https://x.test/private']);
  assert.equal((await to('/go'))[1], 'https://elsewhere.test/page');
  const own = await call('/go');
  assert.equal(own.headers.get('Location'), 'https://elsewhere.test/page');
});

test('oddly spelled URLs for private files still need a session', async () => {
  for (const p of ['//_v/gallery.js', '/_v//gallery.js', '/_V/Gallery.js', '/_v/gallery%2Ejs', '/%5Fv/gallery.js']) {
    assert.equal((await call(p)).status, 401, p);
  }
  assert.equal((await call('//_v/video.html')).status, 302);
});

test('changing SESSION_EPOCH signs everyone out, and logout clears the cookie', async () => {
  const cookie = await cookieOf();
  const status = async e => (await call('/api/session', { headers: { Cookie: cookie } }, e)).status;
  assert.equal(await status(env), 200);
  assert.equal(await status({ ...env, SESSION_EPOCH: 'two' }), 401);
  const out = await call('/api/logout', { method: 'POST', headers: { Cookie: cookie } });
  assert.match(out.headers.get('Set-Cookie'), /Max-Age=0/);
  assert.equal((await call('/api/logout')).status, 405);
});

test('responses carry HSTS with subdomains and a same-origin opener policy', async () => {
  const res = await call('/');
  assert.match(res.headers.get('Strict-Transport-Security'), /includeSubDomains/);
  assert.equal(res.headers.get('Cross-Origin-Opener-Policy'), 'same-origin');
});
