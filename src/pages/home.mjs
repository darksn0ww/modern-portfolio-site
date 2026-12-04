import { esc, toggles, icons, nav, pill, share, badge } from '../lib/layout.mjs';
import { ICONS, LINK_ICON } from '../lib/icons.mjs';

export default function home(c) {
  const s = c.site;
  const title = esc(s.name);
  // Optional "Get in touch" button: a mailto: link with a prefilled subject, using your email link.
  const mail = c.contact && (c.links.find(l => l.icon === 'email') || {}).url;
  const contact = mail ? `
        <a class="pill hl" href="mailto:${esc(mail.replace(/^mailto:/, ''))}?subject=${encodeURIComponent(c.contact.subject || '')}">${esc(c.contact.label || 'Get in touch')}</a>` : '';
  return `<!DOCTYPE html>
<html lang="${esc(s.lang || 'en')}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  <meta name="description" content="${esc(s.description)}">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${esc(s.tagline)}">
  <meta property="og:url" content="${esc(s.url)}">
  <meta property="og:type" content="profile">${share(s)}
  <link rel="manifest" href="/site.webmanifest">${icons()}
  <script src="/theme-init.js"></script>
  <link rel="stylesheet" href="/theme.css">
  <link rel="stylesheet" href="/home.css">
  <link rel="stylesheet" href="/fonts.css">
</head>
<body>
${toggles()}
${nav('home', c)}

  <main class="hero">
    <div class="copy">
      <p class="hello">${esc(c.hero.greeting)}</p>
      <h1 class="big">${c.hero.nameLines.map(esc).join('<br>')}</h1>
      <p class="lede">${esc(s.tagline)}</p>
      <nav class="links" aria-label="Find me online">${contact}
        ${c.links.map(l => pill(l, ICONS, LINK_ICON)).join('\n        ')}
      </nav>
    </div>
    <div class="portrait">
      <img src="/headshot.jpg" alt="${esc(c.hero.portraitAlt || s.name)}" width="900" height="1350" fetchpriority="high" decoding="async" draggable="false">
    </div>
  </main>
${badge(c)}

  <script src="/a11y.js"></script>
  <script src="/home.js"></script>
</body>
</html>
`;
}
