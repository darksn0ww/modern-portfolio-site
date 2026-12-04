// Nameplate: a Cloudflare Worker that serves the static site from ./dist and adds
// password-protected "vaults" (private photo galleries stored in a PRIVATE R2 bucket).
//
// Secrets (set with `wrangler secret put`, never commit them):
//   AUTH_SECRET       long random string used to sign session cookies (16+ chars)
//   VAULT_PASSWORDS   JSON object: { "<vault-id>": "<password>" }  (a value may also be an array
//                     of passwords). The password typed on the lock screen picks the vault.
//
// Variables (wrangler.toml [vars]; all optional):
//   SESSION_EPOCH     any text; change it to sign everyone out (old cookies stop working) without changing AUTH_SECRET
//   VAULT_PATH        URL path of the lock screen, default "/vault"
//   CANONICAL         site URL used for short-host redirects, e.g. "https://example.com"
//   SHORT_HOSTS       comma-separated extra hostnames that redirect to CANONICAL
//   ANALYTICS_TOKEN   optional: Cloudflare Web Analytics token (32 hex characters). Adds the cookie-free beacon to pages
//                     and allows only its two hosts in the Content-Security-Policy.
//   REDIRECTS         JSON object of short links, e.g. {"/gc":"https://example.com/somewhere"}
//
// Photos live in R2 under <vault-id>/..., and are only served through /photo/<vault-id>/... after
// the signed session cookie has been checked for that vault.

const COOKIE_NAME = '__Host-vs';
const SESSION_SECONDS = 60 * 60 * 24 * 14; // 14 days

const ID_RE = /^[a-z0-9][a-z0-9-]{0,39}$/;

function jsonVar(value, fallback) {
  try { const v = JSON.parse(value); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
}

// Where the lock screen lives. Configurable so the public code never has to name it.
function vaultPath(env) {
  const p = String(env.VAULT_PATH || '/vault').replace(/\/+$/, '');
  return /^\/[A-Za-z0-9][A-Za-z0-9_-]*$/.test(p) ? p : '/vault';
}

// Vault pages and scripts that reveal what is inside: only served with a session.
// The video page redirects visitors to the lock screen; the rest are fetched by script.
const PRIVATE = new Set(['/_v/gallery.html', '/_v/gallery.js', '/_v/video.html', '/_v/video.js']);

// html_handling is "none" in wrangler.toml, so map clean URLs to files explicitly.
const PAGE_MAP = {
  '/':   '/index.html',
  '/cv': '/cv.html',
  '/projects': '/projects.html',
};

// No inline scripts or styles anywhere: everything is a same-origin file.
// The two Cloudflare Web Analytics hosts are only allowed when ANALYTICS_TOKEN is set.
const analyticsToken = env => (/^[a-f0-9]{32}$/i.test(env.ANALYTICS_TOKEN || '') ? env.ANALYTICS_TOKEN : null);
const csp = env => [
  "default-src 'self'",
  analyticsToken(env) ? "script-src 'self' https://static.cloudflareinsights.com" : "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: https://img.youtube.com https://i.ytimg.com",
  "frame-src https://www.youtube-nocookie.com",
  analyticsToken(env) ? "connect-src 'self' https://cloudflareinsights.com" : "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const enc = new TextEncoder();

// ── small helpers ───────────────────────────────────────────────────────────
function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function unb64url(str) {
  const pad = '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + pad);
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

// Constant-time comparison of two equal-length byte arrays.
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// Reads the body as text, or returns null once it goes over `max` bytes (stops reading early).
async function readCapped(request, max) {
  let n = 0;
  const chunks = [];
  for await (const c of request.body ?? []) {
    n += c.length;
    if (n > max) return null;
    chunks.push(c);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
}

function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra },
  });
}

// VAULT_PASSWORDS secret: { "<vault-id>": "<password>" | ["<password>", ...] }
function vaultPasswords(env) {
  const raw = jsonVar(env.VAULT_PASSWORDS, null);
  if (!raw) return null;
  const out = {};
  for (const [id, v] of Object.entries(raw)) {
    const list = (Array.isArray(v) ? v : [v]).filter(p => typeof p === 'string' && p.length > 0);
    if (ID_RE.test(id) && list.length) out[id] = list;
  }
  return Object.keys(out).length ? out : null;
}

// Why the Worker isn't ready to log anyone in, or null when it is. Never includes secret values.
function configProblem(env) {
  if (typeof env.AUTH_SECRET !== 'string') return 'AUTH_SECRET is missing';
  if (env.AUTH_SECRET.length < 16) return 'AUTH_SECRET is shorter than 16 characters';
  if (typeof env.VAULT_PASSWORDS !== 'string') return 'VAULT_PASSWORDS is missing';
  if (!jsonVar(env.VAULT_PASSWORDS, null)) return 'VAULT_PASSWORDS is not a JSON object like {"vault-id":"password"}';
  if (!vaultPasswords(env)) return 'VAULT_PASSWORDS has no valid vault (ids: lowercase letters, digits, dashes; non-empty passwords)';
  return null;
}

const configured = env => configProblem(env) === null;

// ── sessions (HMAC-signed cookie listing the vaults it unlocks) ─────────────
async function makeSession(env, vaults) {
  const payload = b64url(enc.encode(JSON.stringify({ e: Date.now() + SESSION_SECONDS * 1000, v: vaults, s: String(env.SESSION_EPOCH || '') })));
  const sig = b64url(await hmac(env.AUTH_SECRET, payload));
  return `${payload}.${sig}`;
}

// Returns { v: [vault ids] } for a valid session, otherwise null.
async function getSession(request, env) {
  if (!configured(env)) return null;
  const cookies = request.headers.get('Cookie') || '';
  const match = cookies.split(/;\s*/).find(c => c.startsWith(COOKIE_NAME + '='));
  if (!match) return null;
  const token = match.slice(COOKIE_NAME.length + 1);
  const dot = token.indexOf('.');
  if (dot < 1) return null;
  try {
    const payload = token.slice(0, dot);
    const expected = await hmac(env.AUTH_SECRET, payload);
    if (!safeEqual(expected, unb64url(token.slice(dot + 1)))) return null;
    const data = JSON.parse(new TextDecoder().decode(unb64url(payload)));
    if (typeof data.e !== 'number' || data.e < Date.now()) return null;
    if (data.s !== String(env.SESSION_EPOCH || '')) return null;
    if (!Array.isArray(data.v) || !data.v.every(id => typeof id === 'string' && ID_RE.test(id))) return null;
    return { v: data.v };
  } catch {
    return null;
  }
}

// The vault a request is about: ?id= if the session unlocks it, otherwise the most recently unlocked.
function activeVault(session, url) {
  const wanted = url.searchParams.get('id');
  if (wanted) return session.v.includes(wanted) ? wanted : null;
  return session.v[session.v.length - 1] || null;
}

function sessionCookie(value, maxAge) {
  return `${COOKIE_NAME}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}

// ── /api/auth ───────────────────────────────────────────────────────────────
async function handleAuth(request, env) {
  const problem = configProblem(env);
  if (problem) {
    console.error('not configured:', problem); // visible in the Worker's logs, never sent to visitors
    return json({ error: 'not_configured' }, 503);
  }

  // Optional per-IP limit via a Workers Rate Limiting binding (see wrangler.toml). The same limit
  // can also be set as a WAF rate-limiting rule on POST /api/auth.
  if (env.AUTH_LIMITER) {
    const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
    const { success } = await env.AUTH_LIMITER.limit({ key: ip });
    if (!success) return json({ error: 'rate_limited' }, 429);
  }

  const raw = await readCapped(request, 1024); // a password is tiny
  if (raw === null) return json({ error: 'too_large' }, 413);
  let body = null;
  try { body = JSON.parse(raw); } catch { /* handled below */ }
  const pw = body && body.password;
  if (typeof pw !== 'string' || pw.length === 0 || pw.length > 200) {
    return json({ error: 'unauthorized' }, 401);
  }

  // Compare HMAC digests (fixed length) in constant time, against every vault, without stopping early.
  const given = await hmac(env.AUTH_SECRET, pw);
  let matched = null;
  for (const [id, list] of Object.entries(vaultPasswords(env))) {
    for (const candidate of list) {
      if (safeEqual(given, await hmac(env.AUTH_SECRET, candidate)) && matched === null) matched = id;
    }
  }
  if (matched === null) return json({ error: 'unauthorized' }, 401);

  const previous = (await getSession(request, env))?.v || [];
  const vaults = [...previous.filter(id => id !== matched), matched].slice(-10);
  const token = await makeSession(env, vaults);
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(token, SESSION_SECONDS) });
}

// ── /api/vault and /api/manifest ────────────────────────────────────────────
async function handleVault(request, env, url) {
  const session = await getSession(request, env);
  if (!session) return json({ error: 'unauthorized' }, 401);
  const id = activeVault(session, url);
  if (!id) return json({ error: 'unauthorized' }, 401);
  const object = await env.PHOTOS.get(`${id}/vault.json`);
  if (!object) return json({ error: 'vault_missing' }, 404);
  let data;
  try { data = JSON.parse(await object.text()); } catch { return json({ error: 'vault_invalid' }, 500); }
  return json({ ...data, id, base: vaultPath(env) });
}

async function handleManifest(request, env, url) {
  const session = await getSession(request, env);
  if (!session) return json({ error: 'unauthorized' }, 401);
  const id = activeVault(session, url);
  if (!id) return json({ error: 'unauthorized' }, 401);
  const object = await env.PHOTOS.get(`${id}/photos.json`);
  if (!object) return json({ error: 'manifest_missing' }, 404);
  return new Response(object.body, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

// ── /photo/<vault>/<gallery>/<file>, /photo/<vault>/thumbnails/<gallery>/<file> ──
async function handlePhoto(request, env, key, download) {
  const session = await getSession(request, env);
  if (!session) return new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } });

  const parts = key.split('/');
  if (parts.some(p => p === '' || p === '.' || p === '..' || p.includes('\\'))) {
    return new Response('Bad request', { status: 400 });
  }
  const [vault, ...rest] = parts;
  if (!ID_RE.test(vault) || !session.v.includes(vault)) {
    return new Response('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const depth = rest[0] === 'thumbnails' ? 3 : 2; // <gallery>/<file> or thumbnails/<gallery>/<file>
  if (rest.length !== depth) {
    return new Response('Forbidden', { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const wantsRange = /^bytes=\d*-\d*$/.test(request.headers.get('Range') || ''); // ignore malformed ranges
  const object = await env.PHOTOS.get(key, {
    onlyIf: request.headers,
    ...(wantsRange ? { range: request.headers } : {}),
  });
  if (!object) return new Response('Not found', { status: 404 });

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Cache-Control', 'private, max-age=86400');
  if (!headers.get('Content-Type')) headers.set('Content-Type', 'image/jpeg');
  if (download) {
    const filename = parts[parts.length - 1].replace(/[^\w.\- ]/g, '_');
    headers.set('Content-Disposition', `attachment; filename="${filename}"`);
  }

  if (!('body' in object)) return new Response(null, { status: 304, headers });

  let status = 200;
  if (wantsRange && object.range) {
    const r = object.range;
    const offset = r.offset ?? (object.size - r.suffix);
    const length = r.length ?? (object.size - offset);
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set('Content-Length', String(length));
    status = 206;
  } else {
    headers.set('Content-Length', String(object.size));
  }
  return new Response(request.method === 'HEAD' ? null : object.body, { status, headers });
}

// ── response hardening ──────────────────────────────────────────────────────
async function harden(response, url, base, env) {
  let body = response.body;
  const token = analyticsToken(env);
  if (token && (response.headers.get('Content-Type') || '').startsWith('text/html')) {
    const beacon = `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token":"${token}"}'></script></body>`;
    body = (await response.text()).replace('</body>', beacon);
  }
  const res = new Response(body, response);
  res.headers.delete('Content-Length');
  res.headers.set('X-Content-Type-Options', 'nosniff');
  res.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  res.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=()');
  res.headers.set('Content-Security-Policy', csp(env));
  res.headers.set('Cross-Origin-Opener-Policy', 'same-origin');
  const p = url.pathname;
  if (p === base || p.startsWith(base + '/') || p.startsWith('/_v/') || p.startsWith('/api/') || p.startsWith('/photo/')) {
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  return res;
}

// ── entry point ─────────────────────────────────────────────────────────────
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;
    const base = vaultPath(env);
    const finalize = (response, u, b) => harden(response, u, b, env);
    const redirects = jsonVar(env.REDIRECTS, {});
    const shortHosts = new Set(String(env.SHORT_HOSTS || '').split(',').map(h => h.trim()).filter(Boolean));

    try {
      // Short hosts: short links, everything else goes to the main site
      if (shortHosts.has(url.hostname) && env.CANONICAL) {
        if (Object.hasOwn(redirects, path)) {
          return finalize(new Response(null, { status: 302, headers: { Location: new URL(redirects[path], env.CANONICAL).toString() } }), url, base);
        }
        return finalize(new Response(null, { status: 301, headers: { Location: env.CANONICAL + path + url.search } }), url, base);
      }

      // Short links
      if (Object.hasOwn(redirects, path)) {
        const target = new URL(redirects[path], url.origin).toString();
        return finalize(new Response(null, { status: 302, headers: { Location: target } }), url, base);
      }

      // API
      if (path === '/api/auth') {
        if (method !== 'POST') return finalize(json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' }), url, base);
        return finalize(await handleAuth(request, env), url, base);
      }
      if (path === '/api/logout') {
        if (method !== 'POST') return finalize(json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' }), url, base);
        return finalize(json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', 0) }), url, base);
      }
      if (path === '/api/session') {
        return finalize((await getSession(request, env)) ? json({ ok: true }) : json({ error: 'unauthorized' }, 401), url, base);
      }
      if (path === '/api/vault') return finalize(await handleVault(request, env, url), url, base);
      if (path === '/api/manifest') return finalize(await handleManifest(request, env, url), url, base);

      // Photos (private R2)
      if (path.startsWith('/photo/') && (method === 'GET' || method === 'HEAD')) {
        let key;
        try { key = decodeURIComponent(path.slice('/photo/'.length)); } catch { key = ''; }
        return finalize(await handlePhoto(request, env, key, url.searchParams.has('download')), url, base);
      }

      // Pages and static assets
      if (method !== 'GET' && method !== 'HEAD') {
        return finalize(new Response('Method not allowed', { status: 405 }), url, base);
      }
      const clean = path.length > 1 ? path.replace(/\/$/, '') : path;
      let page = PAGE_MAP[clean];
      if (/^\/projects\/[a-z0-9-]+$/.test(clean)) page = clean + '.html'; // project pages, see projects.mjs
      if (clean === base) page = '/_v/index.html';
      else if (clean.startsWith(base + '/watch/') && clean.split('/').length === base.split('/').length + 2) page = '/_v/video.html';
      // Match private files on a normalised path (decoded, no doubled slashes, lower case), so a
      // differently spelled URL can never slip past the check even if the asset layer accepts it.
      let plain = path;
      try { plain = decodeURIComponent(path); } catch { /* keep the raw path */ }
      plain = plain.replace(/\/{2,}/g, '/').toLowerCase();
      const isPrivate = PRIVATE.has(page || plain);
      if (isPrivate && !(await getSession(request, env))) {
        if ((page || plain) === '/_v/video.html') {
          return finalize(new Response(null, { status: 302, headers: { Location: base, 'Cache-Control': 'no-store' } }), url, base);
        }
        return finalize(new Response('Unauthorized', { status: 401, headers: { 'Cache-Control': 'no-store' } }), url, base);
      }
      const target = page ? new Request(url.origin + page, request) : request;
      const asset = await env.ASSETS.fetch(target);
      if (asset.status === 404) {
        return finalize(new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } }), url, base);
      }
      if (isPrivate) {
        const res = new Response(asset.body, asset);
        res.headers.set('Cache-Control', 'private, no-store');
        return finalize(res, url, base);
      }
      return finalize(asset, url, base);
    } catch (err) {
      console.error('worker error', err && err.stack || err);
      return finalize(new Response('Internal error', { status: 500 }), url, base);
    }
  },
};
