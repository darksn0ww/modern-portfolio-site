import { esc, toggles, icons, nav, pill } from '../lib/layout.mjs';
import { ICONS, LINK_ICON } from '../lib/icons.mjs';

export default function home(c) {
  const s = c.site;
  const title = esc(s.name);
  return `<!DOCTYPE html>
<html lang="${esc(s.lang || 'en')}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${esc(s.description)}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${esc(s.tagline)}">
  <meta property="og:image" content="${esc(s.url)}/headshot.jpg">
  <meta property="og:url" content="${esc(s.url)}">
  <meta property="og:type" content="profile">
  <meta name="twitter:card" content="summary">
  <meta name="twitter:image" content="${esc(s.url)}/headshot.jpg">
  <link rel="manifest" href="/site.webmanifest">${icons()}
  <script src="/theme-init.js"></script>
  <link rel="stylesheet" href="/theme.css">
  <link rel="stylesheet" href="/home.css">
  <link rel="stylesheet" href="/fonts.css">
</head>
<body>
${toggles()}
${nav('home', c.cv && c.cv.navLabel)}

  <main class="hero">
    <div class="copy">
      <p class="hello">${esc(c.hero.greeting)}</p>
      <h1 class="big">${c.hero.nameLines.map(esc).join('<br>')}</h1>
      <p class="lede">${esc(s.tagline)}</p>
      <nav class="links" aria-label="Find me online">
        ${c.links.map(l => pill(l, ICONS, LINK_ICON)).join('\n        ')}
      </nav>
    </div>
    <div class="portrait">
      <img src="/headshot.jpg" alt="${esc(c.hero.portraitAlt || s.name)}" width="900" height="1350" fetchpriority="high" decoding="async" draggable="false">
    </div>
  </main>

  <script src="/a11y.js"></script>
  <script src="/home.js"></script>
</body>
</html>
`;
}
