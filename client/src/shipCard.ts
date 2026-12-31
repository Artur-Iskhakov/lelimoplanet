// B9 (first hour): E next to the rocket on the plaza shows what the big goal is: the Colony Ship, how ready the planet is, what to build next.
import { STAGES } from '../../shared/buildings';
import { POD_POS } from '../../shared/plaza';
import type { ReadyView } from '../../shared/protocol';

export const SHIP_NEAR = 4;
export const SHIP_PROMPT = 'E — COLONY SHIP';
export const BIG_GOAL = 'Build a base and fly the Colony Ship!';
export const shipNear = (me: { x: number; z: number }) => Math.hypot(me.x - POD_POS.x, me.z - POD_POS.z) < SHIP_NEAR;

/** The card's words. */
export function shipText(r: Pick<ReadyView, 'total' | 'stage' | 'landed'>) {
  const st = STAGES[r.stage];
  return {
    what: 'This little rocket brought you here. The big Colony Ship waits in space with many people. It lands when the planet is ready.',
    pct: Math.max(0, Math.min(100, Math.round(r.total))),
    next: r.landed ? 'The Colony Ship has landed! Go to your Landing Pad and press E to fly.' : st ? `Next: ${st.icon} ${st.goal}. Press C to build.` : 'All is ready. The Colony Ship is coming!',
  };
}

let el: HTMLDivElement | null = null, timer = 0;
export const shipCardOpen = () => !!el && !el.classList.contains('hidden');
export function closeShipCard() { el?.classList.add('hidden'); clearTimeout(timer); }
/** E at the rocket: open the card, or close it when it is open. */
export function toggleShipCard(r: ReadyView) {
  if (shipCardOpen()) return closeShipCard();
  if (!el) { el = document.createElement('div'); el.id = 'shipcard'; el.className = 'shipcard glass hidden'; el.setAttribute('role', 'status'); document.body.append(el); }
  const t = shipText(r);
  el.innerHTML = `<div class="h"><span aria-hidden="true">🚀</span> COLONY SHIP</div><p>${t.what}</p>`
    + `<div class="bar" role="img" aria-label="Planet ready: ${t.pct} percent"><div style="width:${t.pct}%"></div><span>Planet ready: ${t.pct}%</span></div><p class="next">${t.next}</p><small>E to close</small>`;
  el.classList.remove('hidden');
  clearTimeout(timer); timer = window.setTimeout(closeShipCard, 20_000);
}
/** Every frame: walking away closes the card. */
export function shipCardTick(me: { x: number; z: number }, hidden: boolean) { if (shipCardOpen() && (hidden || Math.hypot(me.x - POD_POS.x, me.z - POD_POS.z) > SHIP_NEAR + 2)) closeShipCard(); }
