// Pre-deploy checks for a Nameplate config. Returns { errors, warnings } (lists of strings). No dependencies.
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_IMAGE_BYTES = 400 * 1024;
const PLACEHOLDER = /example\.(com|org)|Alex Example|\bExample (App|Library|Tool)\b/i;

export function check(c, dir) {
  const errors = [], warnings = [];
  const folders = [join(dir, 'assets'), join(dir, 'src', 'static')];
  const exists = rel => folders.some(f => existsSync(join(f, rel.replace(/^\//, ''))));

  // Left-over demo text
  const left = [];
  const walk = (v, path) => {
    if (typeof v === 'string') { if (PLACEHOLDER.test(v) && !path.startsWith('vault')) left.push(path); }
    else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  walk(c, '');
  if (left.length) warnings.push(`Still has demo text (Alex Example, example.com or Example App…) in: ${left.slice(0, 6).join(', ')}${left.length > 6 ? ` and ${left.length - 6} more` : ''}`);

  // Alt text and image files
  if (!c.hero || !c.hero.portraitAlt) errors.push('hero.portraitAlt is empty: describe your photo for screen readers.');
  for (const i of (c.projects && c.projects.items) || []) {
    if (i.image && !i.imageAlt) errors.push(`Project "${i.name}" has an image but no imageAlt.`);
    if (i.image && !exists(i.image)) errors.push(`Project "${i.name}": image ${i.image} was not found in assets/ or src/static/.`);
    for (const m of i.images || []) {
      if (!m.alt) errors.push(`Project "${i.name}": a details image (${m.src}) has no alt.`);
      if (!exists(m.src)) errors.push(`Project "${i.name}": image ${m.src} was not found in assets/ or src/static/.`);
    }
  }

  // Search and sharing basics
  const d = (c.site && c.site.description) || '';
  if (!d) warnings.push('site.description is empty: search results and link previews use it.');
  else if (d.length > 160) warnings.push(`site.description is ${d.length} characters; search engines cut it near 160.`);
  if (!exists('og.png')) warnings.push('No og.png share image: link previews will use your headshot. Run `npm run og` to make one.');

  // Heavy images
  for (const f of folders) {
    if (!existsSync(f)) continue;
    for (const e of readdirSync(f, { withFileTypes: true, recursive: true })) {
      if (!e.isFile() || !/\.(jpe?g|png|webp)$/i.test(e.name)) continue;
      const p = join(e.parentPath || e.path, e.name);
      if (statSync(p).size > MAX_IMAGE_BYTES) warnings.push(`${p.replace(dir + '/', '')} is ${Math.round(statSync(p).size / 1024)} KB: resize or compress it (aim under ${MAX_IMAGE_BYTES / 1024} KB).`);
    }
  }
  return { errors, warnings };
}
