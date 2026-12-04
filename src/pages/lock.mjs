import { esc, toggles } from '../lib/layout.mjs';

// Public lock screen for the password-protected vaults. It says nothing about what is behind it.
export default function lock(c) {
  const l = c.vault.lock;
  return `<!DOCTYPE html>
<html lang="${esc(c.site.lang || 'en')}" data-theme="light">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${esc(l.title)}</title>
  <meta name="robots" content="noindex, nofollow">
  <link rel="icon" href="/favicon.ico" sizes="any">
  <link rel="icon" href="/logo.svg" type="image/svg+xml">
  <script src="/theme-init.js"></script>
  <link rel="stylesheet" href="/theme.css">
  <link rel="stylesheet" href="/_v/gallery.css">
  <link rel="stylesheet" href="/fonts.css">
</head>
<body>
${toggles()}

  <main class="lock-screen" id="lockScreen">
    <div class="lock-card">
      <div class="lock-icon">
        <svg viewBox="0 0 24 24"><path d="M12 1C9.24 1 7 3.24 7 6v2H5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V10a2 2 0 0 0-2-2h-2V6c0-2.76-2.24-5-5-5zm0 2c1.66 0 3 1.34 3 3v2H9V6c0-1.66 1.34-3 3-3zm0 9a2 2 0 1 1 0 4 2 2 0 0 1 0-4z"/></svg>
      </div>
      <h1>${esc(l.title)}</h1>
      <p>${esc(l.prompt)}</p>
      <form class="lock-form" id="lockForm">
        <input type="password" id="passwordInput" placeholder="Password" aria-label="Password" autocomplete="current-password" />
        <button type="submit">${esc(l.button)}</button>
      </form>
      <p class="lock-error" id="lockError" role="alert">Incorrect password, try again.</p>
${l.requestEmail ? `
      <hr class="lock-divider">

      <p class="request-toggle-wrap">Don't have the password? <button class="request-toggle" id="requestToggle">Request access</button></p>

      <form class="request-form hidden" id="requestForm" data-email="${esc(l.requestEmail)}">
        <input type="text" id="requestName" placeholder="Your name" autocomplete="name" required />
        <input type="email" id="requestEmail" placeholder="Your email address" autocomplete="email" required />
        <button type="submit">Send Request</button>
      </form>

      <p class="request-sent hidden" id="requestSent">Request sent — you'll hear back shortly.</p>
` : ''}
      <a class="back-link" href="/">
        <svg viewBox="0 0 24 24"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>
        ${esc(l.backLabel)}
      </a>
    </div>
  </main>

  <div id="galleryRoot"></div>

  <script src="/a11y.js"></script>
  <script src="/_v/lock.js"></script>

</body>
</html>
`;
}
