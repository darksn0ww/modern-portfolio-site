<p align="center">
  <img src="docs/logo.svg" alt="Nameplate" width="420">
</p>

<p align="center">
  <b>Nameplate is a fast, accessible, no-framework portfolio template for Cloudflare Workers.<br>One config file, a glass look in light and dark, and nothing to keep patched.</b>
</p>

<p align="center">
  <img src="docs/screenshots/home-light.webp" alt="Home page, light" width="49%">
  <img src="docs/screenshots/home-dark.webp" alt="Home page, dark" width="49%">
</p>

- **One config file.** Your name, links, CV and wording live in `site.config.json`. The pages are generated from it.
- **Looks good by default.** Self-hosted Inter and Fraunces fonts, light and dark themes, a floating glass nav, and high-contrast and larger-text buttons for accessibility.
- **Hard to break.** Strict Content-Security-Policy with no inline scripts, a full set of security headers, and tests.
- **No runtime dependencies.** The only dev dependency is Wrangler.

<p align="center">
  <img src="docs/screenshots/cv-light.webp" alt="CV page" width="68%">
  <img src="docs/screenshots/home-phone.webp" alt="Home page on a phone" width="29%">
</p>

The demo content is a fictional person ("Alex Example"). Everything is yours to replace.

## Quick start

You need [Node.js](https://nodejs.org) 20+ and a free [Cloudflare account](https://dash.cloudflare.com/sign-up).

```bash
git clone https://github.com/<you>/nameplate   # or use this repo as a template
cd nameplate
npm install
npm run demo        # see it locally first: open the URL it prints
npm run setup       # guided setup: your details, then deploy
npm run check       # before you go live: leftover demo text, alt text, big images
```

Prefer to start in the browser? [![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/darksn0ww/nameplate) copies the repo to your GitHub and deploys it to your Cloudflare account. Then edit `site.config.json` and push.

`npm run setup` asks for your details, saves them and deploys the Worker, asking before each step that touches your Cloudflare account. Add `-- --dry-run` to see every step without changing anything.

## Make it yours

| What | Where |
| --- | --- |
| Name, tagline, links, CV | `site.config.json` |
| Projects tab (cards with name, description, tech tags, link and optional `site` for a "Visit site" button and `image`/`imageAlt`; delete the `projects` section to hide the tab) | `projects` in `site.config.json` |
| Fonts: `"modern"` (Inter + Fraunces) or `"system"` | `theme.fonts` in `site.config.json` |
| Photo and logo | `src/static/headshot.jpg` (900x1350), `logo.svg`, `logo.png`, `favicon.ico`, `apple-touch-icon.png` |
| A "Get in touch" button on the home page (a `mailto:` link with a prefilled subject, using your email link; delete the section to hide it) | `contact` in `site.config.json` |
| A page for a project (give it `details`, a list of paragraphs, and optional `images` with `src` and `alt`; it appears at `/projects/<name>`) | `projects.items[]` in `site.config.json` |
| Link-preview image for social posts (1200x630, made from your name and tagline; needs Chrome, Chromium or Edge installed) | `npm run og`, then rebuild |
| Visitor stats without cookies: paste your [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) token | `ANALYTICS_TOKEN` in `[vars]` in `wrangler.toml` |
| Worker name | `wrangler.toml` |
| A small "Made with Nameplate" link in the footer of each page (on by default; set `"badge": false` to remove it) | `badge` in `site.config.json` |
| Check before you deploy: leftover demo text, missing alt text or images, heavy images | `npm run check` |
| Colours and layout | `src/static/theme.css`, `home.css`, `cv.css` |

The CV page prints cleanly (always in the light version, whatever the screen theme). The "Download CV (PDF)" button opens `cv.pdf` in a new tab: make it with `npm run pdf` (needs Chrome or Chromium) and commit it next to your other assets, and rerun it after editing your CV. Without a `cv.pdf` the button opens the print dialog instead. After editing, `npm run build` regenerates `dist/` and `npm run deploy` publishes it. Links can use any of the built-in icons (email, instagram, x, facebook, steam, spotify, discord, linkedin); other links get a generic icon.

## Settings (`[vars]` in `wrangler.toml`, all optional)

The ones marked "Galleries" only matter if you turn on private galleries.

| Name | Purpose |
| --- | --- |
| `ANALYTICS_TOKEN` | Cloudflare Web Analytics token. Adds its cookie-free script and allows only its two hosts in the CSP. |
| `SESSION_EPOCH` | Galleries: change it to sign everyone out. |
| `VAULT_PATH` | Galleries: URL of the lock screen. Default `/vault`: pick something of your own. |
| `CANONICAL`, `SHORT_HOSTS` | Extra hostnames (comma separated) that redirect to your main site. |
| `REDIRECTS` | JSON map of short links, e.g. `{"/hello":"https://example.com/cv"}`. |

## Optional: private galleries

Nameplate is a portfolio first. If you also want password-protected photo galleries, for example a photographer sharing client galleries, the template includes them, switched off by default. Skip this section otherwise.

To turn them on, set `vault.enabled` to `true` in `site.config.json` and run `npm run setup`: it adds the private R2 bucket, asks for the passwords and deploys. Each vault has its own password, and the password someone types decides which vault opens, so the lock screen reveals nothing. A vault is an id (like `family`) plus a folder in your **private** R2 bucket. You decide the wording, so nothing about it needs to appear in the public code.

1. **Put photos in folders**, one folder per gallery: `photos/day-one/*.jpg`, `photos/day-two/*.jpg`.
2. **Write the vault's `vault.json`** (copy `examples/vault.json`): title, galleries, optional film and link panels. This file lives in R2, not in git.
3. **Upload:**

   ```bash
   npm run vault:upload -- family ./photos --vault-json ./vault.json
   ```

   This makes thumbnails (macOS `sips` or ImageMagick), writes the manifest and uploads everything to `family/` in the bucket. Re-run any time.
4. **Set the passwords** (also done by `npm run setup`, which suggests the ids listed in `vault.ids` in `site.config.json`; use `npm run setup -- --secrets` to change them later). Each vault needs a different password. Use a long passphrase: that plus the rate limit is what protects the vault.

Bucket layout, for reference: `<vault-id>/vault.json`, `<vault-id>/photos.json`, `<vault-id>/<gallery>/<file>`, `<vault-id>/thumbnails/<gallery>/<file>`.

### Secrets for galleries (set with `npm run setup`, or `wrangler secret put`)

- `AUTH_SECRET`: a long random string that signs the session cookie.
- `VAULT_PASSWORDS`: JSON such as `{"family":"a long passphrase","friends":["pass one","pass two"]}`.

**Deploying through Cloudflare's Git integration (Workers Builds)?** The Worker's name in `wrangler.toml` must match the Worker the build is attached to, and the secrets must be set on that same Worker. Check with `npx wrangler secret list --name <worker>` and the Worker list in the Cloudflare dashboard.

## Security notes

The first two points and the rate limit apply only if you enable private galleries.

- Photos and `vault.json` are only served by the Worker, after the cookie is checked for that vault. Anyone with a vault's password sees that whole vault.
- The session cookie is `__Host-`, HttpOnly, Secure, SameSite=Lax, HMAC-signed, lasts 14 days, and lists which vaults it unlocks. Set `SESSION_EPOCH` in `[vars]` to any new text (or rotate `AUTH_SECRET`) and redeploy to sign everyone out, for instance after removing a vault password. Going back to the main site from a vault ends the visitor's own session.
- **Use long passphrases** for vaults (the setup script warns about passwords under 12 characters). A passphrase plus the rate limits below is what protects a vault.
- Login attempts are limited per IP by the `AUTH_LIMITER` binding in `wrangler.toml`. That limit is per Cloudflare location, so also add a WAF rule: in the Cloudflare dashboard go to Security, WAF, Rate limiting rules, and match `POST` to path `/api/auth`, **5 requests per 10 seconds per IP**, action **Block**.
- Never enable public access, or attach a custom domain, to the R2 bucket.

### Security headers

The Worker adds these to every response it serves (see `finalize()` and `CSP` in `worker.js`), so you get them without any setup:

| Header | Why |
| --- | --- |
| `Content-Security-Policy` | Only same-origin scripts and styles run, so injected script can't execute. YouTube thumbnails and the privacy-friendly YouTube embed are the only outside sources, plus Cloudflare Web Analytics' two hosts if you set `ANALYTICS_TOKEN`. |
| `Strict-Transport-Security` (with `includeSubDomains`) | Browsers only use HTTPS for your domain. |
| `X-Content-Type-Options: nosniff` | Files are never treated as a different type from the one served. |
| `Referrer-Policy: strict-origin-when-cross-origin` | Other sites only see your origin, not the page. |
| `Permissions-Policy` | Camera, microphone, location and payment are off. |
| `Cross-Origin-Opener-Policy: same-origin` | Pages opened from other sites can't reach your window. |
| `X-Robots-Tag: noindex` | Added on the lock screen, vault pages and API, so they stay out of search. |

What you need to do yourself:

- **Don't weaken the CSP** when customising. Add inline scripts or styles as files in `src/static/` instead of adding `'unsafe-inline'`, and add an outside host only if you really need it.
- **Anything served outside the Worker** (a second static site, a marketing page, GitHub Pages) needs its own headers. On Cloudflare static assets, put them in a `_headers` file, as in `website/public/_headers` on the `website` branch.
- **Check the result** after deploying: `curl -sI https://your-site.example/ | grep -iE 'content-security|strict-transport|x-content-type|referrer|permissions|cross-origin'` should list all of them.

## Keeping your content private while the template stays public

If you want a public template repo plus a private repo with your real content, add this repo as a git submodule in the private one and build with:

```bash
node template/tools/build.mjs --config site.config.json --assets assets --out dist
```

with `main = "template/worker.js"` in your `wrangler.toml`. The tools (`setup`, `vault:upload`) also work from there: `node template/tools/setup.mjs --secrets`. Dependabot's `gitsubmodule` updater can open a pull request when the template changes, so updates are always reviewed first.

## Development

```bash
npm test        # worker tests (Node's built-in runner)
npm run build   # site.config.json -> dist/
npm run demo    # local demo of the site (with a demo vault if galleries are enabled)
```

```
site.config.json    your content
src/pages/          page templates (home, CV, lock screen)
src/static/         CSS, JS, fonts, placeholder images
src/static/vault/   the vault UI (served from /_v/)
worker.js           routing, auth, private photos
tools/              setup, demo, build, vault upload
docs/               logo and screenshots
```

## Credits and licence

MIT, see [LICENSE](LICENSE). Fonts: [Inter](https://github.com/rsms/inter) and [Fraunces](https://github.com/undercasetype/Fraunces), both under the SIL Open Font License (licence files in `src/static/fonts/`).
