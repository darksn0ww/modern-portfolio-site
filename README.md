<p align="center">
  <img src="docs/logo.svg" alt="Nameplate" width="420">
</p>

<p align="center">
  <b>Nameplate is a fast, accessible, no-framework portfolio for Cloudflare Workers,<br>with private photo vaults that unlock with a password.</b>
</p>

<p align="center">
  <img src="docs/screenshots/home-light.webp" alt="Home page, light" width="49%">
  <img src="docs/screenshots/home-dark.webp" alt="Home page, dark" width="49%">
</p>

- **One config file.** Your name, links, CV and wording live in `site.config.json`. The pages are generated from it.
- **Looks good by default.** Self-hosted Inter and Fraunces fonts, light and dark themes, a floating glass nav, and high-contrast and larger-text buttons for accessibility.
- **Private vaults.** Password-protected galleries (and films) kept in a private R2 bucket. Each vault has its own password, and the password someone types decides which vault opens, so the lock screen reveals nothing.
- **Hard to break.** Strict Content-Security-Policy with no inline scripts, signed session cookies, login rate limiting, and tests.
- **No runtime dependencies.** The only dev dependency is Wrangler.

<p align="center">
  <img src="docs/screenshots/vault-lock.webp" alt="Vault lock screen" width="49%">
  <img src="docs/screenshots/vault-gallery.webp" alt="Vault gallery" width="49%">
</p>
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
npm run demo        # see it locally first: open the URL it prints, vault password is demo-password
npm run setup       # guided setup: your details, bucket, secrets, deploy
```

`npm run setup` asks for your details, saves them, creates the private bucket, deploys the Worker, and sets your secrets, asking before each step that touches your Cloudflare account. Add `-- --dry-run` to see every step without changing anything.

## Make it yours

| What | Where |
| --- | --- |
| Name, tagline, links, CV, lock-screen wording | `site.config.json` |
| Projects tab (cards with name, description, tech tags, link and optional `site` for a "Visit site" button and `image`/`imageAlt`; delete the `projects` section to hide the tab) | `projects` in `site.config.json` |
| Fonts: `"modern"` (Inter + Fraunces) or `"system"` | `theme.fonts` in `site.config.json` |
| Photo and logo | `src/static/headshot.jpg` (900x1350), `logo.svg`, `logo.png`, `favicon.ico`, `apple-touch-icon.png` |
| Worker name, bucket name, lock-screen path | `wrangler.toml` |
| Colours and layout | `src/static/theme.css`, `home.css`, `cv.css` |

After editing, `npm run build` regenerates `dist/` and `npm run deploy` publishes it. Links can use any of the built-in icons (email, instagram, x, facebook, steam, spotify, discord, linkedin); other links get a generic icon.

## Vaults: private galleries

A vault is an id (like `family`) plus a folder in your **private** R2 bucket. You decide the wording, so nothing about it needs to appear in the public code.

1. **Put photos in folders**, one folder per gallery: `photos/day-one/*.jpg`, `photos/day-two/*.jpg`.
2. **Write the vault's `vault.json`** (copy `examples/vault.json`): title, galleries, optional film and link panels. This file lives in R2, not in git.
3. **Upload:**

   ```bash
   npm run vault:upload -- family ./photos --vault-json ./vault.json
   ```

   This makes thumbnails (macOS `sips` or ImageMagick), writes the manifest and uploads everything to `family/` in the bucket. Re-run any time.
4. **Set the passwords** (also done by `npm run setup`, which suggests the ids listed in `vault.ids` in `site.config.json`; use `npm run setup -- --secrets` to change them later). Each vault needs a different password. Use a long passphrase: that plus the rate limit is what protects the vault.

Bucket layout, for reference: `<vault-id>/vault.json`, `<vault-id>/photos.json`, `<vault-id>/<gallery>/<file>`, `<vault-id>/thumbnails/<gallery>/<file>`.

### Settings (`[vars]` in `wrangler.toml`)

| Name | Purpose |
| --- | --- |
| `SESSION_EPOCH` | Optional. Change it to sign everyone out. |
| `VAULT_PATH` | URL of the lock screen. Default `/vault`: pick something of your own. |
| `CANONICAL`, `SHORT_HOSTS` | Extra hostnames (comma separated) that redirect to your main site. |
| `REDIRECTS` | JSON map of short links, e.g. `{"/hello":"https://example.com/cv"}`. |

### Secrets (set with `npm run setup`, or `wrangler secret put`)

- `AUTH_SECRET`: a long random string that signs the session cookie.
- `VAULT_PASSWORDS`: JSON such as `{"family":"a long passphrase","friends":["pass one","pass two"]}`.

**Deploying through Cloudflare's Git integration (Workers Builds)?** The Worker's name in `wrangler.toml` must match the Worker the build is attached to, and the secrets must be set on that same Worker. Check with `npx wrangler secret list --name <worker>` and the Worker list in the Cloudflare dashboard.

## Security notes

- Photos and `vault.json` are only served by the Worker, after the cookie is checked for that vault. Anyone with a vault's password sees that whole vault.
- The session cookie is `__Host-`, HttpOnly, Secure, SameSite=Lax, HMAC-signed, lasts 14 days, and lists which vaults it unlocks. Set `SESSION_EPOCH` in `[vars]` to any new text (or rotate `AUTH_SECRET`) and redeploy to sign everyone out, for instance after removing a vault password. Going back to the main site from a vault ends the visitor's own session.
- Login attempts are limited per IP by the `AUTH_LIMITER` binding in `wrangler.toml`. You can also add a Cloudflare WAF rate-limiting rule on `POST /api/auth`.
- Never enable public access, or attach a custom domain, to the R2 bucket.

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
npm run demo    # local demo with a generated vault (first run takes about a minute)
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
