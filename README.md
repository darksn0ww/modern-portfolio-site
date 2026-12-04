# Modern portfolio site

A fast, accessible, no-framework portfolio site for [Cloudflare Workers](https://developers.cloudflare.com/workers/), with optional **password-protected vaults**: private photo galleries (and films) kept in a private R2 bucket.

- Home page and CV generated from one file, `site.config.json`.
- Dark mode, high-contrast and larger-text toggles, strict Content-Security-Policy (no inline scripts or styles).
- **Vaults:** several private galleries, each with its own password. The password someone types decides which vault opens, so the lock screen reveals nothing about what is behind it, and the URL is configurable.
- No runtime dependencies. The only dev dependency is Wrangler.

The demo content is a fictional person ("Alex Example"). Replace it with your own.

## Make it yours

1. **Fork or use this template**, then `npm install`.
2. Edit **`site.config.json`**: name, tagline, links, CV, lock-screen wording. Put your photo and logo in place of the placeholders (`src/static/headshot.jpg`, `logo.svg`, `logo.png`, `favicon.ico`, `apple-touch-icon.png`), or keep them in a separate folder and pass `--assets <folder>` to the build (see below).
3. `npm run build` writes the site to `dist/`. `npm run dev` previews it locally.
4. Edit `wrangler.toml` (worker name, bucket name) and deploy with `npm run deploy`.

If you don't want vaults, set `"vault": { "enabled": false }` in the config and delete the `[[r2_buckets]]` block.

### Keeping your content out of the template

If you want to keep the template public and your own content private, make a second (private) repo with your `site.config.json`, your images and your `wrangler.toml`, add this repo as a git submodule, and build with:

```
node template/tools/build.mjs --config site.config.json --assets assets --out dist
```

Your wrangler config then points at `main = "template/worker.js"` and `directory = "./dist"`. Updating the template is a submodule bump, which you review before it reaches your site.

## Vaults

A vault is an id (lowercase letters, digits, dashes) plus a folder in a **private** R2 bucket:

```
<bucket>/<vault-id>/vault.json          title, galleries, films (see examples/vault.json)
<bucket>/<vault-id>/photos.json         generated: gallery -> file list
<bucket>/<vault-id>/<gallery>/<file>    full-size photos
<bucket>/<vault-id>/thumbnails/<gallery>/<file>
```

1. Put photos in `photos/<gallery>/`, then `bash tools/generate-manifest.sh <vault-id> photos` (makes `photos.json` and thumbnails; needs macOS `sips` or ImageMagick).
2. Write a `vault.json` (copy `examples/vault.json`) and upload everything under `<vault-id>/` with `rclone` or `wrangler r2 object put`.
3. Create the bucket **without** public access or a custom domain.
4. Set the secrets:

```
wrangler secret put AUTH_SECRET        # a long random string (16+ characters)
wrangler secret put VAULT_PASSWORDS    # {"summer-trip":"a long passphrase","other-vault":["pass one","pass two"]}
```

Passwords must be unique across vaults. Use long passphrases (4+ random words): that, plus the rate limit, is what protects the vault.

### Settings (`[vars]` in `wrangler.toml`)

| Name | Purpose |
| --- | --- |
| `VAULT_PATH` | URL of the lock screen. Default `/vault`. Pick something of your own. |
| `CANONICAL`, `SHORT_HOSTS` | Extra hostnames (comma separated) that redirect to your main site. |
| `REDIRECTS` | JSON map of short links, e.g. `{"/hello":"https://example.com/cv"}`. |

### Security notes

- Login attempts are limited per IP by the `AUTH_LIMITER` binding in `wrangler.toml`. You can also add a Cloudflare WAF rate-limiting rule on `POST /api/auth`.
- The session cookie is `__Host-`, HttpOnly, Secure, SameSite=Lax, HMAC-signed, valid for 14 days, and lists which vaults it unlocks. It can't be revoked individually: rotate `AUTH_SECRET` to sign everyone out.
- Photos and `vault.json` are only served by the Worker after the cookie is checked for that vault. Anyone with a vault's password sees the whole vault.
- Page text, film ids and the vault's title are in R2, not in this repo, so they only load after login.

## Development

```
npm test        # worker tests (Node's built-in test runner)
npm run build   # site.config.json -> dist/
```

Copy `.dev.vars.example` to `.dev.vars` for local secrets. Never commit `.dev.vars`.

## Layout

```
site.config.json        your content
src/pages/              page templates (home, CV, lock screen)
src/static/             CSS, JS, placeholder images
src/static/vault/       the vault UI (served from /_v/)
worker.js               the Worker: routing, auth, private photos
tools/                  build script, manifest generator
```

## License

MIT, see [LICENSE](LICENSE).
