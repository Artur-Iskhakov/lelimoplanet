// A small yes / no card for the game screen. The mouse is locked while playing, so Y and N answer it (the buttons work too).
export interface Ask { id: string; icon: string; text: string; yes: string; no: string; onYes: () => void; onNo?: () => void; /** answers "no" by itself after this many seconds */ secs?: number; /** a question that is better answered "no": YES does not shine */ careful?: boolean }

let el: HTMLDivElement | null = null, cur: Ask | null = null, timer = 0, left = 0;
/** Another question on the screen owns Y and N now (Molly's call, a trade offer, the next siege wave): my card waits. */
let busy: () => boolean = () => false;
export function askWaitsFor(f: () => boolean) { busy = f; }
const TICK = 200;
function tick() {
  if (!cur) return;
  const wait = busy();
  el?.classList.toggle('hidden', wait);
  if (!wait && (left -= TICK) <= 0) answer(false);
}
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export const askOpen = () => cur?.id ?? null;
export function ask(a: Ask) {
  if (!el) { el = document.createElement('div'); el.id = 'askcard'; el.className = 'askcard glass hidden'; el.setAttribute('role', 'alertdialog'); document.body.append(el); }
  cur = a;
  el.dataset.ask = a.id; el.setAttribute('aria-label', a.text);
  el.innerHTML = `<div class="q"><span class="ic" aria-hidden="true">${a.icon}</span><span>${esc(a.text)}</span></div>`
    + `<div class="btns"><button type="button" class="${a.careful ? 'ghost' : 'big'} yes"><kbd>Y</kbd> ${esc(a.yes)}</button><button type="button" class="ghost no"><kbd>N</kbd> ${esc(a.no)}</button></div>`;
  (el.querySelector('.yes') as HTMLButtonElement).onclick = () => answer(true);
  (el.querySelector('.no') as HTMLButtonElement).onclick = () => answer(false);
  left = (a.secs ?? 20) * 1000;
  clearInterval(timer); timer = window.setInterval(tick, TICK); el.classList.toggle('hidden', busy());
}
export function answer(yes: boolean) {
  const a = cur; if (!a) return;
  cur = null; clearInterval(timer); el?.classList.add('hidden');
  if (yes) a.onYes(); else a.onNo?.();
}
/** A key went down: true when the card took it (Y, N or Esc). */
export function askKey(code: string): boolean {
  if (!cur || busy()) return false;
  if (code === 'KeyY') { answer(true); return true; }
  if (code === 'KeyN' || code === 'Escape') { answer(false); return true; }
  return false;
}
