// B7 (first hour): my team finished a Planet Readiness stage. A big banner with stars for 4 seconds.
// It never covers an open panel: it waits until the panel is closed. Calm lights: the stars stand still.
import { STAGES } from '../../shared/buildings';
import { sfx } from './audio';

export const STAGE_SECS = 4;
const queue: { n: number; title: string }[] = [];
let busy = false, blocked: () => boolean = () => false, host: HTMLElement | null = null;

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** The banner's words for a stage (n is 0-based). */
export function stageText(n: number, title: string) {
  const next = STAGES[n + 1];
  return { head: `Stage ${n + 1} done!`, name: `${STAGES[n]?.icon ?? '⭐'} ${title}`, next: next ? `Next: ${next.icon} ${next.name}` : 'The planet is ready for the Colony Ship!' };
}
export function initStageParty(hud: HTMLElement, panelOpen: () => boolean) { host = hud; blocked = panelOpen; }
export function stageParty(n: number, title: string) { queue.push({ n, title }); pump(); }

function pump() {
  if (busy || !queue.length || !host) return;
  if (blocked()) { busy = true; setTimeout(() => { busy = false; pump(); }, 400); return; }
  const s = queue.shift()!, t = stageText(s.n, s.title);
  busy = true;
  const el = document.createElement('div'); el.className = 'stagebanner glass'; el.setAttribute('role', 'status');
  const bits = Array.from({ length: 14 }, (_, i) => `<i style="--x:${(i * 37 + 11) % 100}%;--d:${((i * 53) % 90) / 100}s;--c:${['#ffd23a', '#38e0ff', '#5cff9d', '#ff5fd8'][i % 4]}">${i % 3 ? '★' : '●'}</i>`).join('');
  el.innerHTML = `<div class="bits" aria-hidden="true">${bits}</div><div class="h">🎉 ${esc(t.head)}</div><div class="n">${esc(t.name)}</div><div class="x">${esc(t.next)}</div>`;
  host.append(el);
  sfx.mission();
  setTimeout(() => el.classList.add('out'), STAGE_SECS * 1000 - 400);
  setTimeout(() => { el.remove(); busy = false; pump(); }, STAGE_SECS * 1000);
}
