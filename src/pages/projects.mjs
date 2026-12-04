import { esc, toggles, icons, nav } from '../lib/layout.mjs';
import { ICONS } from '../lib/icons.mjs';

// Optional Projects tab: hand-written cards from the "projects" section of site.config.json.
export default function projects(c) {
  const s = c.site, p = c.projects;
  const card = i => `
      <article class="project">${i.image ? `
        <img class="shot" src="${esc(i.image)}" alt="${esc(i.imageAlt || '')}" width="1000" height="625" loading="lazy" decoding="async">` : ''}
        <div class="pbody">
        <h2><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.name)}</a></h2>
        <p class="blurb">${esc(i.description)}</p>${i.tech && i.tech.length ? `
        <ul class="tech" aria-label="Built with">${i.tech.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
        <div class="actions">${i.site ? `
          <a class="pill go primary" href="${esc(i.site)}" target="_blank" rel="noopener">${esc(i.siteLabel || 'Visit site')}<span aria-hidden="true">&nbsp;↗</span></a>` : ''}
          <a class="pill go" href="${esc(i.url)}" target="_blank" rel="noopener">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.github}"/></svg>
            ${esc(i.linkLabel || 'View on GitHub')}
          </a>
        </div>
        </div>
      </article>`;
  return `<!DOCTYPE html>
<html lang="${esc(s.lang || 'en')}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(p.title || 'Projects')} — ${esc(s.name)}</title>
  <meta name="description" content="${esc(p.description || p.intro || '')}">
  <meta property="og:title" content="${esc(s.name)} — ${esc(p.title || 'Projects')}">
  <meta property="og:description" content="${esc(p.intro || s.tagline)}">
  <meta property="og:url" content="${esc(s.url)}/projects">
  <link rel="manifest" href="/site.webmanifest">${icons()}
  <script src="/theme-init.js"></script>
  <link rel="stylesheet" href="/theme.css">
  <link rel="stylesheet" href="/cv.css">
  <link rel="stylesheet" href="/projects.css">
  <link rel="stylesheet" href="/fonts.css">
</head>
<body>
${toggles()}
${nav('projects', c)}

  <main class="cv projects">
    <header class="phead">
      <h1 class="name">${esc(p.title || 'Projects')}</h1>${p.intro ? `
      <p class="about">${esc(p.intro)}</p>` : ''}
    </header>
    <div class="grid">${p.items.map(card).join('\n')}
    </div>
  </main>

  <script src="/a11y.js"></script>
</body>
</html>
`;
}
