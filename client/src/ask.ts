// A small yes / no card for the game screen. The mouse is locked while playing, so Y and N answer it (the buttons work too).
export interface Ask { id: string; icon: string; text: string; yes: string; no: string; onYes: () => void; onNo?: () => void; /** answers "no" by itself after this many seconds */ secs?: number }

let el: HTMLDivElement | null = null, cur: Ask | null = null, timer = 0;
const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export const askOpen = () => cur?.id ?? null;
export function ask(a: Ask) {
  if (!el) { el = document.createElement('div'); el.id = 'askcard'; el.className = 'askcard glass hidden'; el.setAttribute('role', 'alertdialog'); document.body.append(el); }
  cur = a;
  el.dataset.ask = a.id; el.setAttribute('aria-label', a.text);
  el.innerHTML = `<div class="q"><span class="ic" aria-hidden="true">${a.icon}</span><span>${esc(a.text)}</span></div>`
    + `<div class="btns"><button type="button" class="big yes"><kbd>Y</kbd> ${esc(a.yes)}</button><button type="button" class="ghost no"><kbd>N</kbd> ${esc(a.no)}</button></div>`;
  (el.querySelector('.yes') as HTMLButtonElement).onclick = () => answer(true);
  (el.querySelector('.no') as HTMLButtonElement).onclick = () => answer(false);
  el.classList.remove('hidden');
  clearTimeout(timer); timer = window.setTimeout(() => { if (cur === a) answer(false); }, (a.secs ?? 20) * 1000);
}
export function answer(yes: boolean) {
  const a = cur; if (!a) return;
  cur = null; clearTimeout(timer); el?.classList.add('hidden');
  if (yes) a.onYes(); else a.onNo?.();
}
/** A key went down: true when the card took it (Y, N or Esc). */
export function askKey(code: string): boolean {
  if (!cur) return false;
  if (code === 'KeyY') { answer(true); return true; }
  if (code === 'KeyN' || code === 'Escape') { answer(false); return true; }
  return false;
}
