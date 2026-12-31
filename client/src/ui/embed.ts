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

/** Tell the game, at once. Not postMessage: that waits in the browser's queue behind the lab's own frames, and on a slow
 *  computer that draws all the time the house button did nothing for seconds. Same origin, so the event can be sent directly. */
const tellGame = (t: string) => { window.parent.dispatchEvent(new MessageEvent('message', { data: { t }, origin: location.origin, source: window })); };

/** Leave the lab. In a tab of its own `blocked` runs when the browser refuses to close it. */
export function leaveLab(blocked: () => void) {
  if (embedded) { tellGame(LAB_CLOSE); return; }
  try { window.close(); } catch { /* blocked */ }
  setTimeout(() => { if (!window.closed) blocked(); }, 350); // a tab that really closed never runs this
}

/** the message that says: my own way out is on the screen now, the game can take its button away */
export const LAB_READY = 'leo.labReady';
let busy = () => false;
/** The lab has started and shows its own house button. `isBusy` = Esc must not leave now (it closes something inside the lab, or work would be lost). */
export function labReady(isBusy: () => boolean) {
  busy = isBusy;
  if (embedded) tellGame(LAB_READY);
}
// Esc leaves an embedded lab like every other panel of the game, also while it still loads or did not load.
// capture: `busy` is asked before the lab's own Esc handler closes its dialog
if (embedded) addEventListener('keydown', e => { if (e.key === 'Escape' && !e.repeat && !busy()) leaveLab(() => {}); }, true);
