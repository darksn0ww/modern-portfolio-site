// Lock screen only. Everything about the gallery (names, films, photos) lives in
// /_v/gallery.html, /_v/gallery.js and the vault's R2 data, which the Worker serves only after login.
(function () {
  const $ = id => document.getElementById(id);

  async function openGallery() {
    const res = await fetch('/_v/gallery.html', { credentials: 'same-origin' });
    if (!res.ok) return;
    $('galleryRoot').innerHTML = await res.text();
    $('lockScreen').classList.add('hidden');
    const s = document.createElement('script');
    s.src = '/_v/gallery.js';
    document.body.appendChild(s);
  }

  function showLockError(msg) {
    const el = $('lockError');
    el.textContent = msg;
    el.classList.add('visible');
    const input = $('passwordInput');
    input.value = '';
    input.focus();
  }

  // Restore an existing session (HttpOnly cookie, verified by the Worker)
  (async function () {
    try {
      const res = await fetch('/api/session', { credentials: 'same-origin' });
      if (res.ok) openGallery();
    } catch { /* stay on the lock screen */ }
  })();

  $('lockForm').addEventListener('submit', async e => {
    e.preventDefault();
    const submit = e.target.querySelector('button[type="submit"]');
    $('lockError').classList.remove('visible');
    submit.disabled = true;
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password: $('passwordInput').value }),
      });
      if (res.ok) openGallery();
      else if (res.status === 429) showLockError('Too many attempts, please wait a minute and try again.');
      else if (res.status === 503) showLockError('The gallery is temporarily unavailable. Please try again later.');
      else showLockError('Incorrect password, try again.');
    } catch {
      showLockError('Could not reach the server, check your connection.');
    } finally {
      submit.disabled = false;
    }
  });

  // Request access: opens an email to the site owner
  if ($('requestToggle')) $('requestToggle').addEventListener('click', () => {
    $('requestForm').classList.toggle('hidden');
    $('requestSent').classList.add('hidden');
  });

  if ($('requestForm')) $('requestForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('requestName').value.trim();
    const email = $('requestEmail').value.trim();
    if (!name || !email) return;
    const subject = encodeURIComponent('Gallery access request');
    const body = encodeURIComponent(`Hi,\n\nCould you please send me the password for the gallery?\n\nName: ${name}\nEmail: ${email}\n\nThank you!`);
    window.location.href = `mailto:${$('requestForm').dataset.email}?subject=${subject}&body=${body}`;
    $('requestForm').classList.add('hidden');
    $('requestSent').classList.remove('hidden');
  });
})();
