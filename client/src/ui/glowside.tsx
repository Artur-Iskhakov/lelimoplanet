// 🌗 The buttons of the flip (docs/specs/glowside.md, slice 2a): the stone button, the way home, "Lighter", and the soft frame that says
// "you are on the other side". Pictures first; every word is in GLOW_TEXT. Only with the GLOWSIDE switch on.
import './glowside.css';
import { GLOWSIDE, GLOW_NAME } from '../../../shared/glowside';
import { FindsButton, PlaceCard } from './glowFinds';
import { ui, useUI } from './store';

export const GLOW_TEXT = {
  flip: `Flip to ${GLOW_NAME}`, home: 'Go home', lighter: 'Lighter', on: 'On', off: 'Off', name: GLOW_NAME,
  /** the science label (science/claims.json `glowside-flip` is FICTION) */
  madeUp: 'Made up: nobody can flip a planet',
};
/** the key of "Lighter" (the mouse is locked while you play) */
export const LIGHT_KEY = 'Digit6';
/** With the mouse locked Enter and Space belong to the game (talk, jump): they must not press a button that still has the focus. */
const gameKeys = (e: KeyboardEvent) => { if (document.pointerLockElement && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); };
export function setLighter(on: boolean) { ui.set({ glowLight: on }); try { localStorage.setItem('leo.glowLight', on ? '1' : '0'); } catch { /* private mode */ } }
export const savedLighter = () => { try { return localStorage.getItem('leo.glowLight') === '1'; } catch { return false; } };

export function GlowHud() {
  const s = useUI();
  if (!GLOWSIDE || !s.you || s.intro >= 0 || !(s.glow || s.atStone)) return null;
  const busy = s.glowOpen || s.shoreOpen || s.labOpen || s.libraryOpen || s.rulesOpen || s.journalOpen || s.clanOpen || s.toyGame || s.toyAlbum || s.toyMenu || s.progressOpen || s.newsOpen || s.grownupsOpen || s.deleteOpen;
  return (
    <>
      {s.glow && <div class="glowframe" aria-hidden="true" />}
      {!busy && <div class="glowdock" data-testid="glowdock" data-side={s.glow ? 'glow' : 'home'}>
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
        {s.glow && <FindsButton />}
      </div>}
      {s.glow && !busy && <PlaceCard />}
      {s.glow && !busy && <div class="glowname" data-testid="glowname"><b>{GLOW_TEXT.name}</b><small>{GLOW_TEXT.madeUp}</small></div>}
    </>
  );
}
