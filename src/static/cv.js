document.addEventListener('contextmenu', e => { if (e.target.tagName === 'IMG') e.preventDefault(); });

// Without a cv.pdf (npm run pdf) the "Download CV (PDF)" button opens the print dialog (Save as PDF). Closed <details> hide their
// content when printed, so open them for the print and put them back after.
const closed = [];
window.addEventListener('beforeprint', () => {
  document.querySelectorAll('details:not([open])').forEach(d => { d.open = true; closed.push(d); });
});
window.addEventListener('afterprint', () => { closed.splice(0).forEach(d => { d.open = false; }); });
const btn = document.getElementById('pdfBtn');
if (btn.tagName === 'BUTTON') btn.addEventListener('click', () => window.print());
