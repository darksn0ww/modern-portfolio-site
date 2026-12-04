import { esc, toggles, icons, nav, share, badge } from '../lib/layout.mjs';
import { ICONS } from '../lib/icons.mjs';

// Optional Projects tab: hand-written cards from the "projects" section of site.config.json.
// A project with "details" (a list of paragraphs, plus optional "images") also gets its own page at /projects/<slug>.
export const slugOf = i => i.slug || String(i.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const hasPage = i => Array.isArray(i.details) && i.details.length > 0;

const page = (c, { path, title, description, ogTitle, main }) => {
  const s = c.site;
  return `<!DOCTYPE html>
<html lang="${esc(s.lang || 'en')}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(title)} — ${esc(s.name)}</title>
  <meta name="description" content="${esc(description)}">
  <meta property="og:title" content="${esc(s.name)} — ${esc(ogTitle || title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${esc(s.url)}${path}">${share(s)}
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

${main}
${badge(c)}

  <script src="/a11y.js"></script>
</body>
</html>
`;
};

export function projectPage(c, i) {
  const imgs = (i.images || []).map(m => `
      <img class="shot" src="${esc(m.src)}" alt="${esc(m.alt || '')}" width="1000" height="625" loading="lazy" decoding="async">`).join('');
  return page(c, {
    path: `/projects/${slugOf(i)}`, title: i.name, description: i.description,
    main: `  <main class="cv projects detail">
    <p class="crumb"><a href="/projects">&larr; ${esc(c.projects.title || 'Projects')}</a></p>
    <header class="phead">
      <h1 class="name">${esc(i.name)}</h1>
      <p class="about">${esc(i.description)}</p>${i.tech && i.tech.length ? `
      <ul class="tech" aria-label="Built with">${i.tech.map(t => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
    </header>
    <div class="prose">${i.details.map(d => `
      <p>${esc(d)}</p>`).join('')}${imgs}
    </div>
    <div class="actions">${i.site ? `
      <a class="pill go primary" href="${esc(i.site)}" target="_blank" rel="noopener">${esc(i.siteLabel || 'Visit site')}<span aria-hidden="true">&nbsp;↗</span></a>` : ''}
      <a class="pill go" href="${esc(i.url)}" target="_blank" rel="noopener">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.github}"/></svg>
        ${esc(i.linkLabel || 'View on GitHub')}
      </a>
    </div>
  </main>`,
  });
}

export default function projects(c) {
  const p = c.projects;
  const card = i => `
      <article class="project">${i.image ? `
        <img class="shot" src="${esc(i.image)}" alt="${esc(i.imageAlt || '')}" width="1000" height="625" loading="lazy" decoding="async">` : ''}
        <div class="pbody">
        <h2>${hasPage(i) ? `<a href="/projects/${esc(slugOf(i))}">${esc(i.name)}</a>` : `<a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.name)}</a>`}</h2>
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
  return page(c, {
    path: '/projects', title: p.title || 'Projects', description: p.description || p.intro || '', ogTitle: p.title || 'Projects',
    main: `  <main class="cv projects">
    <header class="phead">
      <h1 class="name">${esc(p.title || 'Projects')}</h1>${p.intro ? `
      <p class="about">${esc(p.intro)}</p>` : ''}
    </header>
    <div class="grid">${p.items.map(card).join('\n')}
    </div>
  </main>`,
  });
}
