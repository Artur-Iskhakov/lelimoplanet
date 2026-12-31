// 🌗 The buttons of the flip (docs/specs/glowside.md, slice 2a): the stone button, the way home, "Lighter", and the soft frame that says
// "you are on the other side". Pictures first; every word is in GLOW_TEXT. Only with the GLOWSIDE switch on.
import './glowside.css';
import { GLOWSIDE, GLOW_NAME } from '../../../shared/glowside';
import { CALL_FLOWERS } from '../../../shared/glowLife';
import { sfx } from '../audio';
import { nextLight, type LightKind } from '../lifeBrain';
import { FindsButton, LightCard, PlaceCard, lightSeenKey } from './glowFinds';
import { ui, useUI } from './store';

export const GLOW_TEXT = {
  flip: `Flip to ${GLOW_NAME}`, home: 'Go home', lighter: 'Lighter', peek: 'Look through', light: { plain: 'Plain light', flower: 'Flower light', warm: 'Warm light' } as Record<LightKind, string>,
  call: { who: 'DR. MOLLY IS CALLING', title: 'Can you help the flutterers?', text: 'Lead them to three striped flowers. They follow flower light (9). No hurry!', yes: 'Y: yes', no: 'N: not today', track: 'Lead the flutterers' },
  on: 'On', off: 'Off', name: GLOW_NAME,
  /** the science label (science/claims.json `glowside-flip` is FICTION) */
  madeUp: 'Made up: nobody can flip a planet',
};
/** the key of "Lighter" (the mouse is locked while you play) */
export const LIGHT_KEY = 'Digit6';
/** the key of the eye: hold it and a circle at your feet shows the other side; a short press keeps it for 5 s */
export const PEEK_KEY = 'Digit8';
/** the key of the three lights */
export const KIND_KEY = 'Digit9';
/** The next light. Its card shows the first time it is used on this device, for as long as that light is on. */
export function turnLight() {
  const glowKind = nextLight(ui.state.glowKind); let first = glowKind !== 'plain';
  try { if (localStorage.getItem(lightSeenKey(glowKind))) first = false; } catch { /* private mode */ }
  ui.set({ glowKind, glowKindCard: first }); sfx.glowLight();
}
/** 📻 The answer to Dr. Molly's one call here; "no" also leaves it. */
export const answerGlowCall = (yes: boolean) => ui.send({ t: 'glowCall', act: yes ? 'yes' : 'no' });
/** With the mouse locked Enter and Space belong to the game (talk, jump): they must not press a button that still has the focus. */
const gameKeys = (e: KeyboardEvent) => { if (document.pointerLockElement && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); };
export function setLighter(on: boolean) { ui.set({ glowLight: on }); try { localStorage.setItem('leo.glowLight', on ? '1' : '0'); } catch { /* private mode */ } }
export const savedLighter = () => { try { return localStorage.getItem('leo.glowLight') === '1'; } catch { return false; } };

/** 👁 The eye. A finger holds it or taps it; Enter and Space (and a screen reader) count as a tap. */
function EyeButton() {
  const on = useUI().glowPeek;
  if (on === null) return null;
  const up = () => { ui.peek(false); ui.onClose(); };
  return (
    <button type="button" id="h-peek" class="eyebtn" aria-label={GLOW_TEXT.peek} title={GLOW_TEXT.peek} aria-keyshortcuts="8" aria-pressed={on} onKeyDown={gameKeys} onContextMenu={e => e.preventDefault()}
      onPointerDown={e => { if (e.button) return; e.currentTarget.setPointerCapture(e.pointerId); ui.peek(true); }} onPointerUp={up} onPointerCancel={() => ui.peek(false)} onLostPointerCapture={() => ui.peek(false)}
      onClick={e => { if (e.detail === 0) { ui.peek(true); up(); } }}>
      <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><path d="M3 24 Q24 4 45 24 Q24 44 3 24 Z" fill="#fff" stroke="#1a2233" stroke-width="2" /><circle cx="24" cy="24" r="9.5" fill={on ? '#8f6bff' : '#2f9fb0'} /><circle cx="24" cy="24" r="4.5" fill="#141a30" />{!on && <path d="M3 24 Q24 4 45 24 Z" fill="#8fa0c8" stroke="#1a2233" stroke-width="2" />}</svg>
      <span class="key" aria-hidden="true" data-key="8" />
    </button>
  );
}

/** sun, flower, flame: each light has its own picture and shape */
export function LightIcon({ k, size = 32 }: { k: LightKind; size?: number }) {
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true">
      {k === 'plain' ? <><circle cx="24" cy="24" r="10" fill="#fff" /><path d="M24 3 v8 M24 37 v8 M3 24 h8 M37 24 h8 M9 9 l6 6 M33 33 l6 6 M39 9 l-6 6 M15 33 l-6 6" stroke="#fff" stroke-width="4" stroke-linecap="round" /></>
        : k === 'flower' ? <>{[0, 60, 120, 180, 240, 300].map(a => <g key={a} transform={`rotate(${a} 24 24)`}><ellipse cx="24" cy="11.5" rx="7" ry="10" fill="#ff9be6" stroke="#141a30" stroke-width="1.5" /><path d="M24 6 v10" stroke="#fff6b0" stroke-width="3" /></g>)}<circle cx="24" cy="24" r="6" fill="#ffe08a" /></>
          : <><path d="M24 3 C28 14 40 18 38 32 A14 14 0 0 1 10 32 C9 24 15 21 16 13 C20 15 22 18 22 21 C25 16 25 10 24 3 Z" fill="#ff9a4a" /><path d="M24 24 C27 29 31 31 30 37 A6.5 6.5 0 0 1 17.5 37 C17.5 32 23 30 24 24 Z" fill="#ffe08a" /></>}
    </svg>
  );
}

/** 📻 Dr. Molly's one call: no timer, no sound that repeats; "no" is as easy as "yes". */
function GlowCall() {
  const s = useUI(), c = s.you?.glow?.call, T = GLOW_TEXT.call;
  if (c?.s !== 'offer' || s.call) return null;
  return (
    <div class="callcard glass glowcall" data-testid="glowcall">
      <img class="molly" src="/assets/molly/molly-avatar-256.png" alt="" />
      <div><div class="k"><span aria-hidden="true">📻 </span>{T.who}</div><b>{T.title}</b><p>{T.text}</p>
        <div class="btns"><button type="button" class="pill go" onKeyDown={gameKeys} onClick={() => { answerGlowCall(true); ui.onClose(); }}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M4 13 l5 6 L20 5" fill="none" stroke="#7dff9a" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" /></svg>{T.yes}</button><button type="button" class="pill" onKeyDown={gameKeys} onClick={() => { answerGlowCall(false); ui.onClose(); }}><svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M5 5 L19 19 M19 5 L5 19" stroke="#ffb0a0" stroke-width="4" stroke-linecap="round" /></svg>{T.no}</button></div></div>
    </div>
  );
}

export function GlowHud() {
  const s = useUI();
  if (!GLOWSIDE || !s.you || s.intro >= 0 ) return null;
  const busy = s.glowOpen || s.shoreOpen || s.labOpen || s.libraryOpen || s.rulesOpen || s.journalOpen || s.clanOpen || s.toyGame || s.toyAlbum || s.toyMenu || s.progressOpen || s.newsOpen || s.grownupsOpen || s.deleteOpen;
  return (
    <>
      {s.glow && <div class="glowframe" aria-hidden="true" />}
      {!busy && <EyeButton />}
      {!busy && (s.glow || s.atStone) && <div class="glowdock" data-testid="glowdock" data-side={s.glow ? 'glow' : 'home'}>
        <button type="button" id="h-flip" class="glowbtn" onKeyDown={gameKeys} aria-keyshortcuts="E" onClick={() => { ui.flip(); ui.onClose(); }}>
          {s.glow
            ? <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><path d="M24 6 L43 23 H38 V41 H28 V30 H20 V41 H10 V23 H5 Z" fill="#ffd98a" stroke="#1a2233" stroke-width="2" stroke-linejoin="round" /></svg>
            : <svg viewBox="0 0 48 48" width="44" height="44" aria-hidden="true"><path d="M5 23 A19 19 0 0 1 43 23 Z" fill="#8fd3ff" /><path d="M5 25 A19 19 0 0 0 43 25 Z" fill="#8f6bff" /><path d="M24 11 v9 M20 16 l4 5 4 -5 M24 38 v-9 M20 33 l4 -5 4 5" fill="none" stroke="#fff" stroke-width="3" /></svg>}
          <b>{s.glow ? GLOW_TEXT.home : GLOW_TEXT.flip}</b><span class="key" aria-hidden="true" data-key="E" />
        </button>
        {s.glow && <button type="button" id="h-lighter" class="glowbtn small" onKeyDown={gameKeys} aria-keyshortcuts="6" aria-pressed={s.glowLight} onClick={() => { setLighter(!s.glowLight); ui.onClose(); }}>
          <svg viewBox="0 0 48 48" width="32" height="32" aria-hidden="true"><circle cx="24" cy="24" r="9" fill={s.glowLight ? '#ffe14f' : '#aab3c5'} /><path d="M24 4 v7 M24 37 v7 M4 24 h7 M37 24 h7 M10 10 l5 5 M33 33 l5 5 M38 10 l-5 5 M15 33 l-5 5" stroke={s.glowLight ? '#ffe14f' : '#aab3c5'} stroke-width="4" stroke-linecap="round" /></svg>
          <b>{GLOW_TEXT.lighter}</b><small aria-hidden="true">{s.glowLight ? GLOW_TEXT.on : GLOW_TEXT.off}</small><span class="key" aria-hidden="true" data-key="6" />
        </button>}
        {s.glow && <button type="button" id="h-kind" class="glowbtn small" data-kind={s.glowKind} onKeyDown={gameKeys} aria-keyshortcuts="9" onClick={() => { turnLight(); ui.onClose(); }}>
          <LightIcon k={s.glowKind} /><b>{GLOW_TEXT.light[s.glowKind]}</b><span class="key" aria-hidden="true" data-key="9" />
        </button>}
        {s.glow && <FindsButton />}
      </div>}
      {s.glow && !busy && (s.glowPlace ? <PlaceCard /> : s.glowKindCard && <LightCard k={s.glowKind} />)}
      {s.glow && !busy && <GlowCall />}
      {s.glow && !busy && <div class="glowname" data-testid="glowname"><b>{GLOW_TEXT.name}</b><small>{GLOW_TEXT.madeUp}</small>
        {s.you.glow?.call?.s === 'on' && <span class="glowtrack" data-testid="glowtrack"><LightIcon k="flower" size={22} /> {GLOW_TEXT.call.track} {s.you.glow.call.led.length}/{CALL_FLOWERS}</span>}</div>}
    </>
  );
}
