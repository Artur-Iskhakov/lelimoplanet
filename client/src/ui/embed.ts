// 🚪 A lab page (Neuro Lab, Worm Lab, Space Map) that runs INSIDE the game: ui/labFrame.tsx shows it in a full-screen
// iframe over the Molly Institute. The same page still opens on its own address (a shared link), then it is a normal tab.

/** the message a lab page sends to the game that hosts it */
export const LAB_CLOSE = 'leo.labClose';

/** true = this page is shown inside the game (same origin only: another site can never be the host) */
export const embedded = (() => {
  try { return window.parent !== window && window.parent.location.origin === location.origin; } catch { return false; }
})();

/** where the way out leads: the game shows the Institute again; a tab of its own goes back to the game tab */
export const BACK = embedded ? { en: 'Back to the Institute', ru: 'Назад в Институт' } : { en: 'Back to the plaza', ru: 'Назад на площадь' };

/** Leave the lab. In a tab of its own `blocked` runs when the browser refuses to close it. */
export function leaveLab(blocked: () => void) {
  if (embedded) { window.parent.postMessage({ t: LAB_CLOSE }, location.origin); return; }
  try { window.close(); } catch { /* blocked */ }
  setTimeout(() => { if (!window.closed) blocked(); }, 350); // a tab that really closed never runs this
}

/** Esc leaves an embedded lab, like every other panel of the game, unless `busy` says that Esc closes something inside the lab first. */
export function escLeavesLab(busy: () => boolean) {
  if (!embedded) return;
  // capture: `busy` is asked before the lab's own Esc handler closes its dialog
  addEventListener('keydown', e => { if (e.key === 'Escape' && !e.repeat && !busy()) leaveLab(() => {}); }, true);
}
