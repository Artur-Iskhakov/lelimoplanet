// B5 / B6 (first hour): 🌿 Peaceful mode (monsters leave you alone) and the question before Battle Mode goes on.
import { LifeState, type ClientMsg, type YouState } from '../../shared/protocol';
import { ask, askOpen } from './ask';

export const PEACE_LABEL = '🌿 Peaceful mode: monsters leave you alone';
export const PEACE_ASK = 'Too many monsters? Turn on Peaceful mode';
export const BATTLE_ASK = 'Other players can zap you. Turn on Battle Mode?';
/** The card comes after this knock-out of one visit (the first one: new players do not wait for a second). */
export const PEACE_AFTER_KO = 1;

/** Counts my knock-outs in this visit and says when the respawn should offer Peaceful mode (once per visit, never while it is on). */
export class PeaceOffer {
  kos = 0; offered = false; private waiting = false; private life: number = LifeState.Alive;
  /** Every `you` state. True = show the card now (I just got up after a knock-out). */
  step(y: { life: number; peace?: boolean }): boolean {
    const was = this.life; this.life = y.life;
    if (was === LifeState.Alive && y.life !== LifeState.Alive) { this.kos++; if (this.kos >= PEACE_AFTER_KO && !this.offered && !y.peace) this.waiting = true; }
    if (y.peace) this.waiting = false;
    if (this.waiting && y.life === LifeState.Alive) { this.waiting = false; this.offered = true; return true; }
    return false;
  }
}

type Send = (m: ClientMsg) => void;
let send: Send = () => {}, you: YouState | null = null, say: (text: string) => void = () => {};
const offer = new PeaceOffer();

function paint() {
  const b = document.getElementById('m-peace'); if (!b) return;
  const on = !!you?.peace;
  b.setAttribute('aria-checked', String(on));
  (b.querySelector('.state') as HTMLElement).textContent = on ? 'ON' : 'OFF';
}
export function initPeace(sendMsg: Send, toast: (text: string) => void) {
  send = sendMsg; say = toast;
  const b = document.getElementById('m-peace');
  if (b) b.onclick = () => send({ t: 'peace', on: !you?.peace });
}
/** Every `you` state from the server. */
export function peaceYou(y: YouState) {
  you = y; paint();
  if (offer.step(y)) ask({ id: 'peace', icon: '🌿', text: PEACE_ASK, yes: 'YES', no: 'NO', secs: 40, onYes: () => send({ t: 'peace', on: true }) });
}
/** The B key. Off needs no question. */
export function battleKey() {
  if (!you || askOpen()) return;
  if (you.battle) { send({ t: 'battle', on: false }); return; }
  if (you.peace) { say('🌿 Peaceful mode is on. To fight, turn it off in the menu (Esc).'); return; }
  ask({ id: 'battle', icon: '⚔️', text: BATTLE_ASK, yes: 'YES', no: 'NO', secs: 15, careful: true, onYes: () => send({ t: 'battle', on: true }) });
}
