// Apply saved theme / contrast / text size before first paint (no flash)
(function(){
  var d = document.documentElement, s = function(k){ try { return localStorage.getItem(k); } catch(e) { return null; } };
  d.setAttribute('data-theme', s('theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
  if (s('contrast') === 'high') d.setAttribute('data-contrast', 'high');
  if (s('fontsize') === 'large') d.setAttribute('data-fontsize', 'large');
})();

