// B8 / B5 (first hour): the heart row. A heart that comes back gets a green pulse; a small 🌿 shows Peaceful mode.
import { LifeState } from '../../shared/protocol';

/** How long a healed heart stays green, ms. */
export const HEAL_MS = 1400;
/** The hearts (0-based) that came back between two states. A revive fills the row again: that is not healing. */
export function healedHearts(prev: { hearts: number; life: number } | null, next: { hearts: number; life: number }): number[] {
  if (!prev || prev.life !== LifeState.Alive || next.life !== LifeState.Alive || next.hearts <= prev.hearts) return [];
  return Array.from({ length: next.hearts - prev.hearts }, (_, i) => prev.hearts + i);
}

let last: { hearts: number; life: number } | null = null;
export function paintHearts(el: HTMLElement, y: { hearts: number; maxHearts: number; life: number; peace?: boolean }) {
  const hearts = el.querySelectorAll<HTMLElement>('i');
  if (hearts.length !== y.maxHearts) { el.innerHTML = '<i></i>'.repeat(y.maxHearts) + '<span class="leaf hidden" role="img" aria-label="Peaceful mode is on" title="Peaceful mode is on">🌿</span>'; return paintHearts(el, y); }
  hearts.forEach((h, i) => h.classList.toggle('on', i < y.hearts));
  for (const i of healedHearts(last, y)) { const h = hearts[i]; h.classList.remove('heal'); void h.offsetWidth; h.classList.add('heal'); setTimeout(() => h.classList.remove('heal'), HEAL_MS); }
  el.querySelector('.leaf')!.classList.toggle('hidden', !y.peace);
  last = { hearts: y.hearts, life: y.life };
}
