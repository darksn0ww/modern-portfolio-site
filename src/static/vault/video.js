// One template for every film: the URL (<vault path>/watch/<slug>) decides which one is shown.
// Served only with a valid session; titles and YouTube ids come from the vault's private vault.json.
(async function () {
  var player = document.getElementById('player');
  var parts = location.pathname.replace(/\/+$/, '').split('/');
  var slug = parts.pop();
  parts.pop(); // 'watch'
  var base = parts.join('/') || '/';
  document.getElementById('backLink').href = base;

  function notFound() {
    document.getElementById('videoTitle').textContent = 'Video not found';
    var p = document.createElement('p'), a = document.createElement('a');
    p.className = 'fallback';
    a.href = base;
    a.textContent = 'gallery';
    p.append('Choose a film from the ', a, '.');
    player.replaceChildren(p);
  }

  var vault;
  try {
    var res = await fetch('/api/vault', { credentials: 'same-origin' });
    if (res.status === 401) { location.href = base; return; }
    vault = await res.json();
  } catch (e) { notFound(); return; }

  var films = vault.films || {};
  var video = Object.prototype.hasOwnProperty.call(films, slug) ? films[slug] : null;
  document.getElementById('vaultTitle').textContent = vault.title;
  document.getElementById('vaultSubtitle').textContent = vault.subtitle || '';
  if (!video) { notFound(); return; }

  document.title = video.title + ' · ' + vault.title;
  document.getElementById('videoTitle').textContent = video.title;
  var f = document.createElement('iframe');
  f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(video.id);
  f.title = video.title + ' — ' + vault.title;
  f.allow = 'fullscreen; autoplay; clipboard-write; encrypted-media; picture-in-picture';
  f.allowFullscreen = true;
  player.appendChild(f);
})();

// Theme / contrast / text-size toggles live in /a11y.js (shared by every page).
