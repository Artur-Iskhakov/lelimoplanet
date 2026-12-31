// 🌗 The card of a place on Glowside, the "Finds" button and the page of finds (docs/specs/glowside.md, slice 2b).
// Pictures first; every word is in PLACE_TEXT and FINDS_TEXT. The line of a place is about the real Earth and says so; what the player
// can DO there is made up and says so too. No timer, no streak, nothing to lose.
import './glowFinds.css';
import { useEffect, useRef } from 'preact/hooks';
import { GLOW_PLACES, PEARLS, foundAt, type GlowPlace } from '../../../shared/glowFinds';
import { BURROWS, CALL_FLOWERS, CREATURES, FLOWERS, isBurrower } from '../../../shared/glowLife';
import { GLOWSIDE, GLOW_NAME } from '../../../shared/glowside';
import { LABELS, WhyChip, closeWhy } from '../whySo';
import type { LightKind } from '../lifeBrain';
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
/** Slice 3b: every sentence is a claim of science/claims.json, word for word. */
export const LIFE_TEXT = {
  flowers: 'Striped flowers', burrowers: 'Sleepy burrowers', flutterers: 'Flutterers',
  howFlowers: 'Touch the middle!', howBurrowers: 'Stand still beside a mound!', howFlutterers: 'They follow flower light!',
  bee: { claim: 'glow-bee-uv', line: 'Bees see a kind of light that we can not see: ultraviolet.' },
  guides: { claim: 'glow-flower-guides', line: 'Some flowers have hidden patterns in that light. They can help bees find the food.' },
  flies: { claim: 'glow-flies-uv', line: 'Many flying insects go to ultraviolet light more than to the light we see.' },
  snake: { claim: 'glow-snake-warm', line: 'Some snakes can feel the warmth of an animal from a little way off.' },
  flowerLight: { claim: 'glow-flower-light', line: 'We paint the hidden pattern in colours you can see. A bee does not see it like this.' },
  warmLight: { claim: 'glow-warm-light', line: 'We paint warmth in colours you can see. A snake does not see these colours.' },
  madeUp: 'These flowers, flutterers and sleepy burrowers live only here. Your colour-changing light is made up too.',
  onEarth: 'On Earth:', model: 'Painted', call: "Dr. Molly's call", leave: 'Stop helping today',
} as const;
type Fact = { claim: string; line: string };
export const claimOf = (p: GlowPlace) => `glow-${p}`;

export function openFinds() { if (!GLOWSIDE || !ui.state.you || ui.state.intro >= 0) return; ui.set({ glowOpen: true }); if (document.pointerLockElement) document.exitPointerLock(); }
let focusBack = false;
export function closeFinds() { if (!ui.state.glowOpen) return; focusBack = ui.state.glow; closeWhy(); ui.set({ glowOpen: false }); ui.onClose(); }
export function toggleFinds() { if (ui.state.glowOpen) closeFinds(); else openFinds(); }
const gameKeys = (e: KeyboardEvent) => { if (document.pointerLockElement && (e.key === 'Enter' || e.key === ' ')) e.preventDefault(); };

/** Pictures of the places (48 px, drawn). */
function Icon({ k, size = 48 }: { k: GlowPlace | 'pearl' | 'flame' | 'flower' | 'burrower' | 'flutterer'; size?: number }) {
  const body = (() => {
    switch (k) {
      case 'ripples': return <path d="M4 14 q10 -8 20 0 t20 0 M4 25 q10 -8 20 0 t20 0 M4 36 q10 -8 20 0 t20 0" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" />;
      case 'columns': return <path d="M5 44 V24 l5 -3 5 3 V44 Z M17 44 V11 l6 -4 6 4 V44 Z M31 44 V19 l6 -3 6 3 V44 Z" fill="currentColor" />;
      case 'salt': return <><path d="M24 5 L42 14 V34 L24 44 L6 34 V14 Z" fill="currentColor" /><path d="M6 14 L24 24 L42 14 M24 24 V44" fill="none" stroke="#141a30" stroke-width="3" /></>;
      case 'vent': return <><path d="M14 45 L19 22 H29 L34 45 Z" fill="currentColor" /><path d="M24 18 q-7 -4 0 -8 t0 -8 M31 17 q-5 -3 1 -7" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" /></>;
      case 'pillows': return <><ellipse cx="14" cy="35" rx="12" ry="9" fill="currentColor" /><ellipse cx="35" cy="35" rx="11" ry="9" fill="currentColor" /><ellipse cx="24" cy="18" rx="13" ry="10" fill="currentColor" /></>;
      case 'nodules': return <><circle cx="24" cy="24" r="20" fill="currentColor" /><circle cx="24" cy="24" r="13.5" fill="none" stroke="#141a30" stroke-width="3" /><path d="M24 15 L30 30 H18 Z" fill="#141a30" /></>;
      case 'flower': return <>{[0, 60, 120, 180, 240, 300].map(a => <ellipse key={a} cx="24" cy="12" rx="7" ry="10" fill="currentColor" stroke="#141a30" stroke-width="2" transform={`rotate(${a} 24 24)`} />)}<circle cx="24" cy="24" r="6" fill="#141a30" /></>;
      case 'flame': return <><path d="M24 3 C28 14 40 18 38 32 A14 14 0 0 1 10 32 C9 24 15 21 16 13 C20 15 22 18 22 21 C25 16 25 10 24 3 Z" fill="currentColor" /><path d="M24 24 C27 29 31 31 30 37 A6.5 6.5 0 0 1 17.5 37 C17.5 32 23 30 24 24 Z" fill="#ffe08a" /></>;
      case 'burrower': return <><circle cx="13" cy="13" r="6" fill="currentColor" /><circle cx="35" cy="13" r="6" fill="currentColor" /><circle cx="24" cy="22" r="15" fill="currentColor" /><path d="M2 44 q22 -20 44 0 Z" fill="currentColor" stroke="#141a30" stroke-width="3" /><circle cx="18" cy="20" r="3" fill="#141a30" /><circle cx="30" cy="20" r="3" fill="#141a30" /></>;
      case 'flutterer': return <><ellipse cx="12" cy="20" rx="11" ry="14" fill="currentColor" transform="rotate(-20 12 20)" /><ellipse cx="36" cy="20" rx="11" ry="14" fill="currentColor" transform="rotate(20 36 20)" /><path d="M24 12 V40" stroke="#141a30" stroke-width="8" stroke-linecap="round" /><path d="M24 13 V39" stroke="currentColor" stroke-width="4" stroke-linecap="round" /></>;
      default: return <><circle cx="24" cy="24" r="17" fill="currentColor" /><path d="M15 21 a10 10 0 0 1 8 -7" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" /></>;
    }
  })();
  return <svg class={`findicon f-${k}`} viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false">{body}</svg>;
}
const Badge = ({ l, words }: { l: 'REAL' | 'MODEL' | 'FICTION'; words: string }) => <span class="findlabel" data-label={l}>{LABELS[l].icon} {words} {LABELS[l].shape}</span>;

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

/** The first time a light is used: what is painted there (MODEL). */
export const lightSeenKey = (k: LightKind) => `leo.glowSaw.${k}`;
export function LightCard({ k }: { k: LightKind }) {
  useEffect(() => { try { if (k !== 'plain') localStorage.setItem(lightSeenKey(k), '1'); } catch { /* private mode */ } }, [k]); // seen = it really was on the screen
  if (k === 'plain') return null;
  const f = k === 'flower' ? LIFE_TEXT.flowerLight : LIFE_TEXT.warmLight;
  return <div class="placecard" data-testid="lightcard" data-kind={k}><Icon k={k === 'flower' ? 'flower' : 'flame'} size={56} /><div><p>{f.line}</p><Badge l="MODEL" words={LIFE_TEXT.model} /></div></div>;
}

const Facts = ({ l, f, name }: { l: 'REAL' | 'MODEL'; f: Fact; name: string }) => <><p>{l === 'REAL' && <b class="earth">{LIFE_TEXT.onEarth} </b>}{f.line}</p><span class="findrow"><Badge l={l} words={l === 'REAL' ? FINDS_TEXT.real : LIFE_TEXT.model} /><WhyChip claims={[f.claim]} line={f.line} label={l} lang="en" links={false} name={name} /></span></>;

/** One group of living things: "?" and how to meet it until the first find. */
function LifeItem({ icon, name, how, n, of, real, model }: { icon: 'flower' | 'burrower' | 'flutterer'; name: string; how: string; n: number; of: number; real: readonly Fact[]; model?: Fact }) {
  return (
    <li class={n ? 'on' : 'off'} data-life={icon} data-found={n}>
      <Icon k={icon} size={56} />
      <div>
        {n ? <b>{name}</b> : <b role="img" aria-label={FINDS_TEXT.notYet}>{FINDS_TEXT.unknown}</b>} <span class="findcount">{n}/{of}</span>
        <p><Badge l="FICTION" words={FINDS_TEXT.madeUp} /> {how}</p>
        {n > 0 && <>{real.map(f => <Facts key={f.claim} l="REAL" f={f} name={name} />)}{model && <Facts l="MODEL" f={model} name={name} />}</>}
      </div>
    </li>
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
  const f = s.you?.glow, T = FINDS_TEXT, L = LIFE_TEXT;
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
        })}
          <LifeItem icon="flower" name={L.flowers} how={L.howFlowers} n={f?.flowers.length ?? 0} of={FLOWERS.length} real={[L.bee, L.guides]} model={L.flowerLight} />
          <LifeItem icon="burrower" name={L.burrowers} how={L.howBurrowers} n={f?.seen.filter(isBurrower).length ?? 0} of={BURROWS.length} real={[L.snake]} model={L.warmLight} />
          <LifeItem icon="flutterer" name={L.flutterers} how={L.howFlutterers} n={f?.seen.filter(i => !isBurrower(i)).length ?? 0} of={CREATURES - BURROWS.length} real={[L.flies]} />
          {f?.call?.s === 'on' && <li class="on" data-testid="findscall"><Icon k="flutterer" size={56} /><div><b>{L.call}</b> <span class="findcount">{f.call.led.length}/{CALL_FLOWERS}</span><p><button type="button" class="findsleave" onClick={() => ui.send({ t: 'glowCall', act: 'no' })}>{L.leave}</button></p></div></li>}
        </ul>
        <p class="findsmade"><Badge l="FICTION" words={T.madeUp} /> {T.playClaim} {L.madeUp}</p>
      </div>
    </div>
  );
}
