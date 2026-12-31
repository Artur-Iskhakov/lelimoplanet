// VS-00c: Calm lights + mute, kept per device in localStorage (try/catch: private mode must not break the game).
import { calmOn } from '../../shared/calm';

const get = (k: string) => { try { return localStorage.getItem('leo.' + k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem('leo.' + k, v); } catch { /* private mode */ } };

const mq = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;
const little = typeof location !== 'undefined' && new URLSearchParams(location.search).get('path') === 'little';
let calm = calmOn(get('calm'), !!mq?.matches, little);
let muted = get('muted') === '1';
const subs: (() => void)[] = [];
const fire = () => { for (let i = 0; i < subs.length; i++) subs[i](); };
mq?.addEventListener?.('change', () => { const c = calmOn(get('calm'), mq.matches, little); if (c !== calm) { calm = c; fire(); } });

// a lab page inside the game (or another tab) changed the setting: follow it at once
if (typeof addEventListener === 'function') addEventListener('storage', e => {
  if (e.key !== 'leo.muted' && e.key !== 'leo.calm') return;
  muted = get('muted') === '1'; calm = calmOn(get('calm'), !!mq?.matches, little); fire();
});

export const isCalm = () => calm;
export const isMuted = () => muted;
/** True when the device asks for less motion: Calm lights stays on and cannot be switched off. */
export const isCalmLocked = () => !!mq?.matches;
export const CALM_LOCK_HINT = 'On (your device asks for less motion)';
export function setCalm(on: boolean) { if (mq?.matches) { calm = true; fire(); return; } calm = on; set('calm', on ? '1' : '0'); fire(); }
export function setMuted(on: boolean) { muted = on; set('muted', on ? '1' : '0'); fire(); }
export function onCalmChange(fn: () => void) { subs.push(fn); }
