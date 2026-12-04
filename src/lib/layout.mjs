// Shared bits of markup used by every page.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>';
const SUN = '<path d="M12 18a6 6 0 1 1 0-12 6 6 0 0 1 0 12zm0-2a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 1h2v3h-2V1zm0 19h2v3h-2v-3zM3.515 4.929l1.414-1.414L7.05 5.636 5.636 7.05 3.515 4.93zM16.95 18.364l1.414-1.414 2.121 2.121-1.414 1.414-2.121-2.121zm2.121-14.85l1.414 1.415-2.121 2.121-1.414-1.414 2.121-2.121zM5.636 16.95l1.414 1.414-2.121 2.121-1.414-1.414 2.121-2.121zM23 11v2h-3v-2h3zM4 11v2H1v-2h3z"/>';

// og:image / twitter:image. build.mjs sets site.ogImage ("/og.png") when a share image exists; otherwise the headshot is used.
export const share = s => `
  <meta property="og:image" content="${esc(s.url + (s.ogImage || '/headshot.jpg'))}">
  <meta name="twitter:card" content="${s.ogImage ? 'summary_large_image' : 'summary'}">
  <meta name="twitter:image" content="${esc(s.url + (s.ogImage || '/headshot.jpg'))}">`;

// Dark mode, high contrast and larger-text buttons (behaviour lives in a11y.js).
export const toggles = () => `
  <button class="theme-toggle" id="themeToggle" aria-label="Toggle dark mode">
    <svg class="icon-moon" viewBox="0 0 24 24" aria-hidden="true">${MOON}</svg>
    <svg class="icon-sun" viewBox="0 0 24 24" aria-hidden="true">${SUN}</svg>
  </button>

  <button class="contrast-toggle" id="contrastToggle" aria-label="Toggle high contrast">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20A10 10 0 0 0 12 2zm0 18V4a8 8 0 0 1 0 16z"/></svg>
  </button>

  <button class="size-toggle" id="sizeToggle" aria-label="Toggle larger text">
    <span class="size-icon" aria-hidden="true"><span class="si-sm">a</span><span class="si-lg">A</span></span>
  </button>`;

export const icons = () => `
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/logo.svg" type="image/svg+xml">
  <link rel="apple-touch-icon" href="/apple-touch-icon.png">`;

// Tab bar. The Projects tab only appears when the config has a "projects" section.
export const nav = (current, c) => {
  const tab = (id, href, label) => `
    <a href="${href}"${current === id ? ' aria-current="page"' : ''}>${current === id ? '<span class="nav-pill" aria-hidden="true"></span>' : ''}${esc(label)}</a>`;
  return `
  <nav class="top-nav" aria-label="Site">${tab('home', '/', 'Home')}${tab('cv', '/cv', (c.cv && c.cv.navLabel) || 'CV')}${c.projects ? tab('projects', '/projects', c.projects.navLabel || 'Projects') : ''}
  </nav>`;
};

// Small "Made with Nameplate" footer link, on by default; set "badge": false in site.config.json to remove it.
// The mark is one colour (currentColor), so it follows light, dark and high-contrast themes.
export const badge = c => c.badge === false ? '' : `
  <footer class="made"><a href="https://nameplate.brwn.is" rel="noopener">
    <svg viewBox="0 0 160 160" width="18" height="18" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M44 8h72a36 36 0 0 1 36 36v72a36 36 0 0 1-36 36H44a36 36 0 0 1-36-36V44A36 36 0 0 1 44 8zM54 52h52a28 28 0 0 1 0 56H54a28 28 0 0 1 0-56z"/><rect x="48" y="68" width="64" height="10" rx="5" fill="currentColor"/><rect x="48" y="86" width="38" height="6" rx="3" fill="currentColor" fill-opacity=".5"/></svg>
    Made with Nameplate
  </a></footer>`;

// Social/contact pills: "email" is turned into a mailto: link.
export const pill = (link, ICONS, LINK_ICON, withIcon = true) => {
  const href = link.icon === 'email' && !/^mailto:/.test(link.url) ? 'mailto:' + link.url : link.url;
  const ext = href.startsWith('mailto:') ? '' : ' target="_blank" rel="noopener"';
  const icon = withIcon ? `\n        <svg viewBox="0 0 24 24"><path d="${ICONS[link.icon] || LINK_ICON}"/></svg>` : '';
  return `<a class="pill" href="${esc(href)}"${ext}>${icon}\n        ${esc(link.label)}\n      </a>`;
};
