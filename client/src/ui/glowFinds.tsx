// 🌗 The card of a place on Glowside, the "Finds" button and the page of finds (docs/specs/glowside.md, slice 2b).
// Pictures first; every word is in PLACE_TEXT and FINDS_TEXT. The line of a place is about the real Earth and says so; what the player
// can DO there is made up and says so too. No timer, no streak, nothing to lose.
import './glowFinds.css';
import { useEffect, useRef } from 'preact/hooks';
import { GLOW_PLACES, PEARLS, foundAt, type GlowPlace } from '../../../shared/glowFinds';
import { GLOWSIDE, GLOW_NAME } from '../../../shared/glowside';
import { LABELS, WhyChip, closeWhy } from '../whySo';
import { ui, useUI } from './store';

export const FINDS_KEY = 'Digit7';
/** `line` = the claim `glow-<place>` of science/claims.json, word for word (REAL). `play` = what answers in the game (claim `glow-places-play`, FICTION). */
export const PLACE_TEXT: Record<GlowPlace, { name: string; line: string; play: string; act: string }> = {
  ripples: { name: 'Sand ripples', line: 'On Earth, waves rock the water to and fro. That pushes the sand into ripples.', play: 'Walk here!', act: '👣' },
  columns: { name: 'Stone columns', line: 'On Earth, thick lava can crack into columns as it cools and shrinks. Many have six sides.', play: 'Step on the low stones!', act: '👣' },
  salt: { name: 'Salt cubes', line: 'On Earth, when sea water dries up, salt is left. Its crystals are often cubes.', play: 'Stand still and watch!', act: '🧍' },
  vent: { name: 'Hot chimney', line: 'On Earth, very hot water comes out of the deep sea floor. Its minerals build a chimney. The dark cloud is not smoke!', play: 'Safe in this game: come close!', act: '👣' },
  pillows: { name: 'Pillow lava', line: 'On Earth, hot lava under water gets a skin very fast. Then it swells like a pillow.', play: 'Jump here!', act: '⬆️' },
  nodules: { name: 'Metal lumps', line: 'On Earth, lumps as big as a potato grow on the deep sea floor around a small thing, like a shark tooth. It can take millions of years.', play: 'Come to the big lump!', act: '👣' },
};
export const FINDS_TEXT = {
  title: `${GLOW_NAME} finds`, button: 'Finds', close: 'Close', pearl: 'Pearl', found: 'found', notYet: 'not found yet', tick: '✓', unknown: '?',
  real: 'Real on Earth', madeUp: 'Made up',
  playClaim: 'The glow, the pearls, the notes, the giant sizes, the lump that opens, and salt that grows while you watch.',
};
export const claimOf = (p: GlowPlace) => `glow-${p}`;

export function openFinds() { if (!GLOWSIDE || !ui.state.you || ui.state.intro >= 0) return; ui.set({ glowOpen: true }); if (document.pointerLockElement) document.exitPointerLock(); }
let focusBack = false;
export function closeFinds() { if (!ui.state.glowOpen) return; focusBack = ui.state.glow; closeWhy(); ui.set({ glowOpen: false }); ui.onClose(); }
export function toggleFinds() { if (ui.state.glowOpen) closeFinds(); else openFinds(); }
const gameKeys = (e: KeyboardEvent) => { if (document.pointerLockElement && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); };

/** Pictures of the places (48 px, drawn). */
function Icon({ k, size = 48 }: { k: GlowPlace | 'pearl'; size?: number }) {
  const body = (() => {
    switch (k) {
      case 'ripples': return <path d="M4 14 q10 -8 20 0 t20 0 M4 25 q10 -8 20 0 t20 0 M4 36 q10 -8 20 0 t20 0" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" />;
      case 'columns': return <path d="M5 44 V24 l5 -3 5 3 V44 Z M17 44 V11 l6 -4 6 4 V44 Z M31 44 V19 l6 -3 6 3 V44 Z" fill="currentColor" />;
      case 'salt': return <><path d="M24 5 L42 14 V34 L24 44 L6 34 V14 Z" fill="currentColor" /><path d="M6 14 L24 24 L42 14 M24 24 V44" fill="none" stroke="#141a30" stroke-width="3" /></>;
      case 'vent': return <><path d="M14 45 L19 22 H29 L34 45 Z" fill="currentColor" /><path d="M24 18 q-7 -4 0 -8 t0 -8 M31 17 q-5 -3 1 -7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" /></>;
      case 'pillows': return <><ellipse cx="14" cy="35" rx="12" ry="9" fill="currentColor" /><ellipse cx="35" cy="35" rx="11" ry="9" fill="currentColor" /><ellipse cx="24" cy="18" rx="13" ry="10" fill="currentColor" /></>;
      case 'nodules': return <><circle cx="24" cy="24" r="20" fill="currentColor" /><circle cx="24" cy="24" r="13.5" fill="none" stroke="#141a30" stroke-width="3" /><path d="M24 15 L30 30 H18 Z" fill="#141a30" /></>;
      default: return <><circle cx="24" cy="24" r="17" fill="currentColor" /><path d="M15 21 a10 10 0 0 1 8 -7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" /></>;
    }
  })();
  return <svg class={`findicon f-${k}`} viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false">{body}</svg>;
}
const Badge = ({ l, words }: { l: 'REAL' | 'FICTION'; words: string }) => <span class="findlabel" data-label={l}>{LABELS[l].icon} {words} {LABELS[l].shape}</span>;

/** The round trip of the HUD: "Finds 3/12" beside "Go home". */
export function FindsButton() {
  const s = useUI(), btn = useRef<HTMLButtonElement>(null), n = s.you?.glow?.pearls.length ?? 0;
  useEffect(() => { if (focusBack && !s.glowOpen) { focusBack = false; btn.current?.focus({ preventScroll: true }); } });
  return (
    <button type="button" id="h-finds" class="glowbtn small" ref={btn} onKeyDown={gameKeys} aria-haspopup="dialog" aria-keyshortcuts="7" onClick={openFinds}>
      <Icon k="pearl" size={32} /><b>{FINDS_TEXT.button}</b><small>{n}/{PEARLS.length}</small><span class="key" aria-hidden="true" data-key="7" />
    </button>
  );
}

/** What this place is, while I stand at it. */
export function PlaceCard() {
  const p = useUI().glowPlace;
  if (!p) return null;
  const x = PLACE_TEXT[p];
  return (
    <div class="placecard" data-testid="placecard" data-place={p}>
      <Icon k={p} size={56} />
      <div><b>{x.name}</b><p>{x.line}</p><Badge l="REAL" words={FINDS_TEXT.real} /><div class="play"><b><span aria-hidden="true">{x.act}</span> {x.play}</b><Badge l="FICTION" words={FINDS_TEXT.madeUp} /></div></div>
    </div>
  );
}

export function GlowPage() {
  const s = useUI(), closeBtn = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (s.glowOpen) closeBtn.current?.focus(); }, [s.glowOpen]);
  // Tab goes round inside the page, and through the "?" card when one is open (it lives outside the page)
  useEffect(() => {
    if (!s.glowOpen) return;
    const trap = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const all = [...document.querySelectorAll<HTMLElement>('#finds-page button, .why-card button, .why-card summary')], i = all.indexOf(document.activeElement as HTMLElement);
      e.preventDefault(); all[i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
    };
    addEventListener('keydown', trap); return () => removeEventListener('keydown', trap);
  }, [s.glowOpen]);
  if (!GLOWSIDE || !s.glowOpen) return null;
  const f = s.you?.glow, T = FINDS_TEXT;
  return (
    <div class="overlay dim findsov">
      <div id="finds-page" class="panel findspage" role="dialog" aria-modal="true" aria-labelledby="finds-title">
        <div class="findshead">
          <h2 id="finds-title"><Icon k="pearl" size={36} /> {T.title} <small>{f?.pearls.length ?? 0} / {PEARLS.length}</small></h2>
          <button type="button" class="findsclose" ref={closeBtn} aria-label={T.close} title={T.close} onClick={closeFinds}>✕</button>
        </div>
        <ul class="findsgrid">{GLOW_PLACES.map((p, pi) => {
          const n = foundAt(f, p), x = PLACE_TEXT[p];
          return (
            <li key={p} class={n ? 'on' : 'off'} data-place={p} data-found={n}>
              <Icon k={p} size={56} />
              <div>
                {n ? <b>{x.name}</b> : <b role="img" aria-label={T.notYet}>{T.unknown}</b>}
                <span class="findmarks">{[0, 1].map(j => { const on = !!f?.pearls.includes(pi * 2 + j); return <i key={j} role="img" aria-label={`${T.pearl} ${j + 1}: ${on ? T.found : T.notYet}`} data-mark={on ? 'tick' : 'q'}>{on ? T.tick : T.unknown}</i>; })}</span>
                {n > 0 && <><p>{x.line}</p><span class="findrow"><Badge l="REAL" words={T.real} /><WhyChip claims={[claimOf(p)]} line={x.line} label="REAL" lang="en" links={false} name={x.name} /></span></>}
              </div>
            </li>
          );
        })}</ul>
        <p class="findsmade"><Badge l="FICTION" words={T.madeUp} /> {T.playClaim}</p>
      </div>
    </div>
  );
}
