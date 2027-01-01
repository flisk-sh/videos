// Shows the "Install" buttons on /app when this browser can install the site itself (flisk-sh/.github ADR 0026).
let offer = null;
const buttons = () => document.querySelectorAll('[data-install]');
const show = () => { for (const b of buttons()) b.hidden = !offer; };

addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); offer = e; show(); });
addEventListener('appinstalled', () => { offer = null; show(); });
addEventListener('click', (e) => {
  if (!offer || !e.target.closest?.('[data-install]')) return;
  offer.prompt(); // a browser lets one offer be used once
  offer = null;
  show();
});
