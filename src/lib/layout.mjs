// Shared bits of markup used by every page.
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const MOON = '<path d="M21 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.79 9.79z"/>';
const SUN = '<path d="M12 18a6 6 0 1 1 0-12 6 6 0 0 1 0 12zm0-2a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM11 1h2v3h-2V1zm0 19h2v3h-2v-3zM3.515 4.929l1.414-1.414L7.05 5.636 5.636 7.05 3.515 4.93zM16.95 18.364l1.414-1.414 2.121 2.121-1.414 1.414-2.121-2.121zm2.121-14.85l1.414 1.415-2.121 2.121-1.414-1.414 2.121-2.121zM5.636 16.95l1.414 1.414-2.121 2.121-1.414-1.414 2.121-2.121zM23 11v2h-3v-2h3zM4 11v2H1v-2h3z"/>';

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

export const nav = (current, label) => `
  <nav class="top-nav" aria-label="Site">
    <a href="/"${current === 'home' ? ' aria-current="page"' : ''}>${current === 'home' ? '<span class="nav-pill" aria-hidden="true"></span>' : ''}Home</a>
    <a href="/cv"${current === 'cv' ? ' aria-current="page"' : ''}>${current === 'cv' ? '<span class="nav-pill" aria-hidden="true"></span>' : ''}${esc(label || 'CV')}</a>
  </nav>`;

// Social/contact pills: "email" is turned into a mailto: link.
export const pill = (link, ICONS, LINK_ICON, withIcon = true) => {
  const href = link.icon === 'email' && !/^mailto:/.test(link.url) ? 'mailto:' + link.url : link.url;
  const ext = href.startsWith('mailto:') ? '' : ' target="_blank" rel="noopener"';
  const icon = withIcon ? `\n        <svg viewBox="0 0 24 24"><path d="${ICONS[link.icon] || LINK_ICON}"/></svg>` : '';
  return `<a class="pill" href="${esc(href)}"${ext}>${icon}\n        ${esc(link.label)}\n      </a>`;
};
