// Theme / contrast / text-size toggles live in /a11y.js (shared by every page).
// Served only with a valid session (see PRIVATE in worker.js). /_v/lock.js loads it after login.
// Everything specific to a vault (title, galleries, films) comes from <vault>/vault.json in R2
// via /api/vault; photos come through the Worker (/photo/<vault>/...) with the same cookie.

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Only web links are followed from vault data (anything else, such as javascript:, becomes #).
const safeUrl = u => /^https?:\/\//i.test(u) ? u : '#';

let VAULT = null; // { id, base, title, subtitle, film, galleries[] }

const photoUrl = (key, file, thumb) =>
  `/photo/${VAULT.id}/${thumb ? 'thumbnails/' : ''}${key}/${encodeURIComponent(file)}`;

let lbPhotos = [];
let lbIndex = 0;
let slideshowTimer = null;
let slideshowPaused = false;
let allGalleries = [];
let lastFocus = null;

const lbEl = $('lightbox');

// ── Slideshow ───────────────────────────────────────────────
function startSlideshowTimer() {
  clearInterval(slideshowTimer);
  slideshowTimer = setInterval(() => {
    if (lbIndex < lbPhotos.length - 1) {
      lbIndex++;
      updateLightbox();
    } else {
      closeLightbox();
    }
  }, 5000);
}

function setPauseLabel() {
  const b = $('lbPause');
  if (!b) return;
  b.textContent = slideshowPaused ? '▶ Resume' : '⏸ Pause';
  b.setAttribute('aria-label', slideshowPaused ? 'Resume slideshow' : 'Pause slideshow');
}

function stopSlideshow() {
  clearInterval(slideshowTimer);
  slideshowTimer = null;
  slideshowPaused = false;
  const btn = $('slideshowBtn');
  btn.textContent = '▶ Start Slideshow';
  btn.classList.remove('active');
  $('lbPause').classList.remove('visible');
}

function pauseSlideshow() {
  clearInterval(slideshowTimer);
  slideshowTimer = null;
  slideshowPaused = true;
  setPauseLabel();
}

function resumeSlideshow() {
  slideshowPaused = false;
  startSlideshowTimer();
  setPauseLabel();
}

function toggleSlideshowPause() {
  if (slideshowPaused) resumeSlideshow(); else pauseSlideshow();
}

function slideshowActive() { return !!slideshowTimer || slideshowPaused; }

function startSlideshow() {
  if (slideshowActive()) { closeLightbox(); return; }

  const photos = [];
  for (const g of allGalleries) {
    if (g.slideshow === false || g.link) continue;
    g.photos.forEach((f, i) => photos.push(makePhoto(g, f, i)));
  }
  if (!photos.length) return;

  const btn = $('slideshowBtn');
  btn.textContent = '■ Stop Slideshow';
  btn.classList.add('active');
  $('lbPause').classList.add('visible');
  slideshowPaused = false;
  setPauseLabel();
  openLightbox(photos, 0);
  startSlideshowTimer();
}

function nudge(delta) {
  const next = lbIndex + delta;
  if (next < 0 || next >= lbPhotos.length) return;
  lbIndex = next;
  updateLightbox();
  if (slideshowTimer) startSlideshowTimer(); // restart the 5s window, stay paused if paused
}

// ── Load manifest (via the Worker)
async function loadManifest() {
  let manifest = {};
  try {
    const vr = await fetch('/api/vault', { credentials: 'same-origin' });
    if (vr.status === 401) { location.reload(); return; }
    if (!vr.ok) throw new Error('vault');
    VAULT = await vr.json();
    applyVaultHeader();

    const res = await fetch('/api/manifest', { credentials: 'same-origin' });
    if (res.status === 401) { location.reload(); return; } // session expired: back to the lock screen
    if (res.ok) manifest = await res.json();
  } catch { /* leave the page empty rather than half-rendered */ }
  if (!VAULT) return;

  allGalleries = VAULT.galleries.map(({ label, key, link, columns, slideshow, film }) => ({
    label, key, slideshow, film,
    photos: (manifest[key] || []).slice().sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })),
    link: link || null,
    columns: columns || null,
  }));

  buildTabs(allGalleries);
}

function makePhoto(gallery, file, i) {
  return {
    src: photoUrl(gallery.key, file, false),
    thumb: photoUrl(gallery.key, file, true),
    filename: file,
    alt: `${gallery.label} photo ${i + 1}`,
  };
}

// ── Tabs ────────────────────────────────────────────────────
function buildTabs(GALLERIES) {
  const tabBar = $('tabBar');
  const panels = $('tabPanels');
  tabBar.innerHTML = '';
  const pill = document.createElement('span');
  pill.className = 'tab-pill no-anim';
  pill.setAttribute('aria-hidden', 'true');
  tabBar.appendChild(pill);
  panels.innerHTML = '';
  tabBar.setAttribute('role', 'tablist');
  tabBar.setAttribute('aria-label', 'Photo galleries');

  GALLERIES.forEach((gallery, i) => {
    const btn = document.createElement('button');
    btn.className = 'tab-btn' + (i === 0 ? ' active' : '');
    btn.textContent = gallery.label;
    btn.dataset.key = gallery.key;
    btn.id = `tab-${i}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-controls', `panel-${i}`);
    btn.setAttribute('aria-selected', i === 0 ? 'true' : 'false');
    btn.tabIndex = i === 0 ? 0 : -1;
    btn.addEventListener('click', () => switchTab(i));
    btn.addEventListener('keydown', e => {
      const n = GALLERIES.length;
      let to = -1;
      if (e.key === 'ArrowRight') to = (i + 1) % n;
      else if (e.key === 'ArrowLeft') to = (i - 1 + n) % n;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = n - 1;
      if (to >= 0) { e.preventDefault(); switchTab(to); $(`tab-${to}`).focus(); }
    });
    tabBar.appendChild(btn);

    const panel = document.createElement('div');
    panel.className = 'tab-panel' + (i === 0 ? ' active' : '');
    panel.id = `panel-${i}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${i}`);
    panel.innerHTML = gallery.link ? renderLinkPanel(gallery) : renderGrid(gallery, i);
    panels.appendChild(panel);
  });

  // Restore tab from URL hash
  const initHash = location.hash.slice(1);
  if (initHash) {
    const initIdx = GALLERIES.findIndex(g => g.key === initHash);
    if (initIdx >= 0) switchTab(initIdx);
  }

  // Selection oval: place it without animating, then let it slide on later switches
  movePill();
  requestAnimationFrame(() => pill.classList.remove('no-anim'));
  tabBar.addEventListener('scroll', updateFades, { passive: true });
  new ResizeObserver(movePill).observe(tabBar); // keep the oval aligned if the text size or window changes

  // Photo tiles: click, Enter and Space all open the lightbox
  document.querySelectorAll('.photo-item').forEach(item => {
    const open = () => {
      const g = GALLERIES[parseInt(item.dataset.tab)];
      openLightbox(g.photos.map((f, i) => makePhoto(g, f, i)), parseInt(item.dataset.index));
    };
    item.addEventListener('click', open);
    item.addEventListener('keydown', e => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
    });
  });
}

function switchTab(i) {
  document.querySelectorAll('.tab-btn').forEach((b, j) => {
    b.classList.toggle('active', j === i);
    b.setAttribute('aria-selected', j === i ? 'true' : 'false');
    b.tabIndex = j === i ? 0 : -1;
  });
  document.querySelectorAll('.tab-panel').forEach((p, j) => p.classList.toggle('active', j === i));
  const key = document.querySelectorAll('.tab-btn')[i]?.dataset.key;
  if (key) history.replaceState(null, '', '#' + key);
  movePill();
  document.querySelectorAll('.tab-btn')[i]?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
}

// Slide the glass oval under the active tab
function movePill() {
  const pill = document.querySelector('.tab-pill');
  const active = document.querySelector('.tab-btn.active');
  if (!pill || !active) return;
  pill.style.width = active.offsetWidth + 'px';
  pill.style.transform = `translateX(${active.offsetLeft}px)`;
  updateFades();
}

// Fade the end of the tab bar that has more tabs beyond it
function updateFades() {
  const bar = document.querySelector('.tab-bar');
  if (!bar) return;
  bar.classList.toggle('can-left', bar.scrollLeft > 2);
  bar.classList.toggle('can-right', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 2);
}

function renderLinkPanel(gallery) {
  return `
    <div class="link-panel">
      <div class="link-panel-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 14H9V8h2v8zm4 0h-2V8h2v8z"/><path d="M9.5 6.5c0 .83.67 1.5 1.5 1.5s1.5-.67 1.5-1.5S11.83 5 11 5s-1.5.67-1.5 1.5z"/><path d="M17 10.5C15.9 10.5 15 9.6 15 8.5S15.9 6.5 17 6.5s2 .9 2 2-.9 2-2 2zM7 10.5C5.9 10.5 5 9.6 5 8.5S5.9 6.5 7 6.5s2 .9 2 2-.9 2-2 2z"/><circle cx="12" cy="12" r="3.5"/></svg>
      </div>
      <h2>${esc(gallery.link.title || gallery.label)}</h2>
      <p>${esc(gallery.link.text || '')}</p>
      <a href="${esc(safeUrl(gallery.link.url))}" target="_blank" rel="noopener noreferrer">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 14.5v-9l6 4.5-6 4.5z"/></svg>
        ${esc(gallery.link.button || 'Open')}
      </a>
    </div>`;
}

function renderGrid(gallery, tabIndex) {
  if (gallery.photos.length === 0) {
    return `
      <div class="photo-grid">
        <div class="empty-state">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/></svg>
          <h2>Photos coming soon</h2>
          <p>Check back later.</p>
        </div>
      </div>`;
  }

  const count = gallery.photos.length;
  const gridClass = gallery.columns === 4 ? 'photo-grid photo-grid--4col' : 'photo-grid';
  const fl = gallery.film;
  const videoLink = fl ? ` · <a class="meta-link" href="${esc(VAULT.base)}/watch/${esc(fl.slug)}">${esc(fl.label)} ↗</a>` : '';
  return `
    <p class="tab-meta">${count} photo${count !== 1 ? 's' : ''}${videoLink}</p>
    <div class="${gridClass}">
      ${gallery.photos.map((filename, i) => `
        <div class="photo-item" data-tab="${tabIndex}" data-index="${i}" tabindex="0" role="button" aria-label="View ${esc(gallery.label)} photo ${i + 1} of ${count}">
          <img src="${photoUrl(gallery.key, filename, true)}" alt="" loading="lazy" decoding="async" />
          <div class="overlay"></div>
        </div>
      `).join('')}
    </div>`;
}

// ── Lightbox ────────────────────────────────────────────────
function focusables() {
  return [...lbEl.querySelectorAll('button, a[href]')].filter(el => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden');
}

function openLightbox(photos, index) {
  lastFocus = document.activeElement;
  lbPhotos = photos;
  lbIndex = index;
  updateLightbox();
  lbEl.classList.remove('hidden');
  document.addEventListener('keydown', lbKeyHandler);
  $('lbClose').focus();
}

function closeLightbox() {
  stopSlideshow();
  exitPresentation();
  lbEl.classList.add('hidden');
  document.removeEventListener('keydown', lbKeyHandler);
  if (lastFocus && document.contains(lastFocus)) lastFocus.focus();
  lastFocus = null;
}

function updateLightbox() {
  const item = lbPhotos[lbIndex];
  const img = $('lbImg');

  // Show the thumbnail immediately (blurred), then swap to the full-size image
  img.src = item.thumb;
  img.alt = item.alt;
  img.classList.add('lb-loading');

  const full = new Image();
  full.onload = () => {
    if (lbPhotos[lbIndex] && lbPhotos[lbIndex].src === item.src) {
      img.src = item.src;
      img.classList.remove('lb-loading');
    }
    const next = lbPhotos[lbIndex + 1];
    if (next) new Image().src = next.src; // warm the cache for the next photo
  };
  full.onerror = () => {
    if (lbPhotos[lbIndex] && lbPhotos[lbIndex].src === item.src) img.classList.remove('lb-loading');
  };
  full.src = item.src;

  $('lbCounter').textContent = `${lbIndex + 1} / ${lbPhotos.length}`;
  $('lbPrev').style.visibility = lbIndex > 0 ? 'visible' : 'hidden';
  $('lbNext').style.visibility = lbIndex < lbPhotos.length - 1 ? 'visible' : 'hidden';

  const dl = $('lbDownload');
  dl.href = item.src + '?download=1';
  dl.setAttribute('download', item.filename);
}

function lbKeyHandler(e) {
  if (e.key === 'Escape') { closeLightbox(); return; }

  // Keep keyboard focus inside the dialog
  if (e.key === 'Tab') {
    const items = focusables();
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (!lbEl.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    return;
  }

  // Space toggles pause — unless a button/link has focus (then Space activates that control)
  if (e.key === ' ' && slideshowActive() && !(e.target.closest && e.target.closest('button, a'))) {
    e.preventDefault();
    toggleSlideshowPause();
    return;
  }
  if (e.key === 'ArrowLeft') nudge(-1);
  if (e.key === 'ArrowRight') nudge(1);
}

$('lbClose').addEventListener('click', closeLightbox);
$('lbPrev').addEventListener('click', () => nudge(-1));
$('lbNext').addEventListener('click', () => nudge(1));
$('slideshowBtn').addEventListener('click', startSlideshow);
// Leaving for the main site ends this visitor's session, so the next person on a shared device starts locked.
$('siteLink').addEventListener('click', () => {
  fetch('/api/logout', { method: 'POST', credentials: 'same-origin', keepalive: true }).catch(() => {});
});
$('lbPause').addEventListener('click', toggleSlideshowPause);
lbEl.addEventListener('click', e => { if (e.target === lbEl) closeLightbox(); });

// ── Fullscreen / presentation mode ──────────────────────────
function enterPresentation() {
  lbEl.classList.add('lb-presentation');
  // iPhone Safari has no element fullscreen; the CSS presentation mode still works there.
  try {
    const p = lbEl.requestFullscreen && lbEl.requestFullscreen();
    if (p && p.catch) p.catch(() => {});
  } catch { /* ignore */ }
}

function exitPresentation() {
  lbEl.classList.remove('lb-presentation');
  if (document.fullscreenElement) {
    try {
      const p = document.exitFullscreen();
      if (p && p.catch) p.catch(() => {});
    } catch { /* ignore */ }
  }
}

$('lbFullscreen').addEventListener('click', enterPresentation);

// Leave presentation mode if the browser dismisses fullscreen (e.g. Escape)
document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement) lbEl.classList.remove('lb-presentation');
});

// ── Header: title, subtitle and the film card all come from vault.json ─────
function applyVaultHeader() {
  document.title = [VAULT.title, VAULT.subtitle].filter(Boolean).join(' · ');
  $('vaultTitle').textContent = VAULT.title;
  $('vaultSubtitle').textContent = VAULT.subtitle || '';
  $('siteName').textContent = location.hostname;
  const card = $('videoCard');
  if (!VAULT.film) return;
  const id = VAULT.film.id;
  const img = card.querySelector('img');
  img.src = `https://img.youtube.com/vi/${encodeURIComponent(id)}/maxresdefault.jpg`;
  // maxres is missing for some videos
  img.addEventListener('error', () => { img.src = `https://img.youtube.com/vi/${encodeURIComponent(id)}/hqdefault.jpg`; }, { once: true });
  $('videoLabel').textContent = VAULT.film.label || 'Watch the film';
  card.setAttribute('aria-label', VAULT.film.label || 'Play the film');
  card.classList.remove('hidden');

  // Click, Enter or Space loads the player.
  const play = () => {
    card.removeAttribute('role');
    card.removeAttribute('tabindex');
    card.removeAttribute('aria-label');
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?autoplay=1`;
    f.title = VAULT.title;
    f.allow = 'autoplay; fullscreen; picture-in-picture';
    f.allowFullscreen = true;
    card.replaceChildren(f);
    card.removeEventListener('click', play);
    card.removeEventListener('keydown', onKey);
    f.focus();
  };
  const onKey = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(); } };
  card.addEventListener('click', play);
  card.addEventListener('keydown', onKey);
}

loadManifest();
