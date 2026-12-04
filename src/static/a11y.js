// Shared behaviour for the theme / contrast / text-size toggles.
// The initial attributes are applied by a tiny inline script in each page's <head>
// (to avoid a flash); this wires up the buttons and keeps aria-pressed in sync.
(function () {
  var html = document.documentElement;

  function store(key, value) {
    try {
      if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    } catch (e) { /* storage unavailable (private mode) — toggle still works for this page */ }
  }

  function bind(id, onClick, isOn) {
    var btn = document.getElementById(id);
    if (!btn) return;
    function sync() { btn.setAttribute('aria-pressed', isOn() ? 'true' : 'false'); }
    btn.addEventListener('click', function () { onClick(); sync(); });
    sync();
  }

  bind('themeToggle', function () {
    var next = html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    html.setAttribute('data-theme', next);
    store('theme', next);
  }, function () { return html.getAttribute('data-theme') === 'dark'; });

  bind('contrastToggle', function () {
    if (html.getAttribute('data-contrast') === 'high') { html.removeAttribute('data-contrast'); store('contrast', null); }
    else { html.setAttribute('data-contrast', 'high'); store('contrast', 'high'); }
  }, function () { return html.getAttribute('data-contrast') === 'high'; });

  bind('sizeToggle', function () {
    if (html.getAttribute('data-fontsize') === 'large') { html.removeAttribute('data-fontsize'); store('fontsize', null); }
    else { html.setAttribute('data-fontsize', 'large'); store('fontsize', 'large'); }
  }, function () { return html.getAttribute('data-fontsize') === 'large'; });
})();
