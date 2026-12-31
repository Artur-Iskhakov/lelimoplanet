// B4 (first hour): fewer boxes, and no box on top of another.
// The middle of the screen stays free for the game: whoever talks (radio, tutorial, Molly's hint) stands on the left, under the
// coins and the hearts, one at a time (style.css). The other boxes are stacked: down from the top (boss, banners, toasts)
// and up from the hotbar (E prompt, Molly's call, trade offer, yes / no card). When the right column gets too long its
// least urgent boxes wait (first the team quest, then the colony plan, the mission, the shield fund). Chat lines fade away by themselves.
import { RANGE, labDist } from '../../shared/config';
import { onToy } from '../../shared/toymoon';

export const CHAT_SECS = 8;
/** The boss bar shows only when the boss matters to me here. */
export const BOSS_BAR_M = 90;
export function bossBarShown(me: { x: number; z: number }, boss: { x: number; z: number } | null, inInstitute: boolean): boolean {
  if (!boss || inInstitute || onToy(me.x, me.z)) return false;
  return Math.hypot(boss.x - me.x, boss.z - me.z) <= BOSS_BAR_M;
}
/** In the Institute: its panel is open at the door on the plaza (not in a Habitat Dome). */
export const inInstitute = (me: { x: number; z: number }, labOpen: boolean) => labOpen && labDist(me.x, me.z) < RANGE.lab;

/** A new chat line goes away after 8 s (calm: it just goes, no slide). */
export function fadeChat(line: HTMLElement) {
  setTimeout(() => line.classList.add('out'), CHAT_SECS * 1000);
  setTimeout(() => line.remove(), CHAT_SECS * 1000 + 600);
}

/** Pure part of the stack: tops for boxes of these heights, one under the other. */
export function stackTops(heights: number[], from: number, gap: number): number[] {
  let y = from; return heights.map(h => { const t = y; if (h > 0) y += h + gap; return t; });
}
/** Pure part of the right column: which boxes wait (true) so that the rest fits. `order` = who waits first. */
export function foldColumn(heights: number[], order: number[], room: number, gap: number): boolean[] {
  const fold = heights.map(() => false);
  const total = () => heights.reduce((s, h, i) => s + (fold[i] || h <= 0 ? 0 : h + gap), 0);
  for (const i of order) { if (total() <= room) break; if (heights[i] > 0) fold[i] = true; }
  return fold;
}

/** Height for the chat lines when this much room is free: at most 108 px, and none at all under one line. */
export const chatRoom = (free: number) => free < 24 ? 0 : Math.min(108, Math.round(free));

const GAP = 8, TOP = 50;
const TALK = ['#radio', '#tutorial', '#hintcard'];
const TOP_STACK = ['#bossbar', '#toasts', '.stagebanner', '.siegeres'];
const BOTTOM_STACK = ['#prompt', '.callcard', '#offer', '#askcard', '#shipcard'];
/** right column, top to bottom; the numbers say who waits first when it is too long */
const COLUMN = ['.mapwrap', '#h-siege', '#h-shield', '#h-ready', '#h-mission', '#h-team'], WAIT_ORDER = [5, 3, 4, 2];
const seen = new Map<string, number>();
const shown = (el: Element | null): el is HTMLElement => !!el && el.getBoundingClientRect().height > 0;

export function layoutHud() {
  const hud = document.getElementById('hud');
  if (!shown(hud)) return;
  const H = window.innerHeight;
  const put = (sels: string[], from: number, side: 'top' | 'bottom') => {
    const els = sels.map(q => document.querySelector<HTMLElement>(q)).filter(shown);
    stackTops(els.map(el => el.offsetHeight), from, GAP).forEach((at, i) => { const v = `${Math.round(at)}px`; if (els[i].style[side] !== v) els[i].style[side] = v; });
  };
  put(TOP_STACK, TOP, 'top');
  const under = (document.querySelector('.tl')?.getBoundingClientRect().bottom ?? 170) + GAP;
  put(TALK, under, 'top');
  // chat lines take the room that is left under the talking box (none = they wait)
  const chat = document.getElementById('chatlog'), talk = TALK.map(q => document.querySelector(q)).filter(shown);
  if (chat) {
    const card = document.getElementById('bcard'), end = talk.length ? Math.max(...talk.map(t => t.getBoundingClientRect().bottom)) : under;
    const free = chatRoom((chat.parentElement?.getBoundingClientRect().bottom ?? H) - (shown(card) ? card.offsetHeight + GAP : 0) - end - GAP);
    if (chat.style.maxHeight !== `${free}px`) { chat.style.maxHeight = `${free}px`; chat.style.visibility = free ? '' : 'hidden'; }
  }
  const bar = ['#palette', '.glowdock', '#abilities'] /* 🌗 the buttons of the flip stand over or instead of the hotbar */.map(q => document.querySelector<HTMLElement>(q)).find(shown);
  const say = document.querySelector<HTMLElement>('#say'), floor = shown(say) ? say : bar; // the phrase grid (Enter) lies over the hotbar
  put(BOTTOM_STACK, (floor ? H - floor.getBoundingClientRect().top : 22) + GAP, 'bottom');
  // the right column: a box that is not drawn now keeps the height it had
  const els = COLUMN.map(s => document.querySelector<HTMLElement>(s));
  const hs = els.map((el, i) => {
    if (!el || el.classList.contains('hidden')) return 0;
    if (shown(el)) seen.set(COLUMN[i], el.offsetHeight + (i === 0 ? 10 : 0)); // the clock hangs under the map
    return el.classList.contains('fold') ? seen.get(COLUMN[i]) ?? 0 : shown(el) ? seen.get(COLUMN[i])! : 0;
  });
  const dock = document.querySelector<HTMLElement>('.petdock');
  // the column ends above the pet buttons, and above the hotbar when the hotbar is wide enough to reach under it
  const left = els[0]?.parentElement?.getBoundingClientRect().left ?? window.innerWidth, barBox = bar?.getBoundingClientRect();
  const room = Math.min(shown(dock) ? dock.getBoundingClientRect().top : H - 8, barBox && barBox.right > left ? barBox.top : H) - 16 - GAP;
  const fold = foldColumn(hs, WAIT_ORDER, room, 10);
  els.forEach((el, i) => el?.classList.toggle('fold', fold[i]));
}
export function startHudLayout() {
  setInterval(layoutHud, 150); window.addEventListener('resize', layoutHud);
  // a box that opens or closes is put in its place before it is painted (our own writes are `style`, so they do not call us again)
  let queued = false;
  // the frame loop writes the same class again and again: only a real change counts
  const changed = (r: MutationRecord) => r.type !== 'attributes' || r.oldValue !== (r.target as Element).getAttribute('class');
  new MutationObserver(rs => { if (queued || !rs.some(changed)) return; queued = true; queueMicrotask(() => { queued = false; layoutHud(); }); })
    .observe(document.body, { subtree: true, childList: true, attributes: true, attributeOldValue: true, attributeFilter: ['class'] });
}
