import { esc, toggles, icons, nav, pill, share, badge } from '../lib/layout.mjs';
import { ICONS, LINK_ICON } from '../lib/icons.mjs';

export default function cv(c) {
  const s = c.site, v = c.cv;
  const links = c.links.filter(l => v.links.includes(l.icon));
  const group = g => `
      <details${g.open ? ' open' : ''}>
        <summary>${esc(g.summary)}</summary>
        <div class="in">
          ${g.items.map(i => `<div class="job"><h3>${esc(i.title)}</h3>${i.when ? `<div class="d">${esc(i.when)}</div>` : ''}${i.text ? `<p>${esc(i.text)}</p>` : ''}</div>`).join('\n          ')}
        </div>
      </details>`;
  return `<!DOCTYPE html>
<html lang="${esc(s.lang || 'en')}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(v.navLabel)} — ${esc(s.name)}</title>
  <meta name="description" content="${esc(v.description)}">
  <meta property="og:title" content="${esc(s.name)} — ${esc(v.navLabel)}">
  <meta property="og:description" content="${esc(s.tagline)}">
  <meta property="og:url" content="${esc(s.url)}/cv">
  <meta property="og:type" content="profile">${share(s)}
  <link rel="manifest" href="/site.webmanifest">${icons()}
  <script src="/theme-init.js"></script>
  <link rel="stylesheet" href="/theme.css">
  <link rel="stylesheet" href="/cv.css">
  <link rel="stylesheet" href="/fonts.css">
</head>
<body>
${toggles()}
${nav('cv', c)}

  <main class="cv">
    <header class="chead">
      <div class="avatar"><img src="/headshot.jpg" alt="" width="900" height="1350" decoding="async" draggable="false"></div>
      <div>
        <h1 class="name">${esc(s.name)}</h1>
        <p class="meta">${esc(s.location)}</p>
        <div class="links">
          ${links.map(l => pill(l, ICONS, LINK_ICON, false)).join('\n          ')}
          ${v.pdf ? `<a class="pill hl" id="pdfBtn" href="${esc(v.pdf)}" target="_blank" rel="noopener">` : '<button class="pill hl" id="pdfBtn" type="button">'}${esc(v.pdfLabel || 'Download CV (PDF)')}${v.pdf ? '</a>' : '</button>'}
        </div>
      </div>
    </header>

    <section>
      <h2>${esc(v.introTitle || 'Introduction')}</h2>
      <div class="about"><p>${esc(v.intro)}</p></div>
    </section>

    <section>
      <h2>${esc(v.skillsTitle || 'Good at')}</h2>
      <div class="chips">
        ${v.skills.map(x => `<span>${esc(x)}</span>`).join('')}
      </div>
    </section>

    <section>
      <h2>${esc(v.groupsTitle || 'Work and training')}</h2>${v.groups.map(group).join('\n')}
    </section>${v.footer ? `\n    <footer>${v.footer}</footer>` : ''}
  </main>
${badge(c)}

  <script src="/a11y.js"></script>
  <script src="/cv.js"></script>
</body>
</html>
`;
}
