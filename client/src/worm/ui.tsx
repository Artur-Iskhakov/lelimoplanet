// 🪱 Worm Lab panels (Preact): pictures first, few words, every button at least 48 px. The 3D worm is worm/view.ts.
import { render, type ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { WhyChip } from '../whySo';
import { GROUPS, GUESSES, LASER_TRIES, MEET, MODES, MYSTERIES, type End, type Group, type Guess, type Mode, type What, type WormGame } from './game';
import type { LessonResult, Who } from './duel';
import { DuelActions, DuelStage } from './duelUi';
import type { Most, SmellPart } from './smell';
import { FoodPic, SmellActions, SmellCard } from './smellUi';
import { ABOUT, CHALFIE, GROUP_NAME, GUESS_NAME, MODE_NAME, T, WHAT_NAME, type Lang, type Line, type LineId } from './text';

/** activity of the parts on the wiring card, 0 … 1 */
export interface Glow { front: number; rear: number; backward: number; forward: number; mBack: number; mFwd: number; net: number }
export interface CellInfo { name: string; kind: string; partners: { name: string; n: number }[] }
export interface WormState {
  lang: Lang; muted: boolean; calm: boolean; calmLocked: boolean; game: WormGame; line: Line; say: 'plain' | 'good' | 'think';
  busy: boolean; glow: Glow; zoom: 'near' | 'dish'; cell: CellInfo | null; mapPart: 'head' | 'mid' | 'tail'; about: boolean; blocked: boolean;
  won: Mode | null; stars: string;
  /** "Fly or worm?": what the two live models did in the smell round (null = not loaded) */
  lesson: LessonResult | null;
}
export interface WormApi {
  enter(m: Mode): void; touch(e: End): void; zap(g: Group): void; guess(g: Guess): void; fresh(): void; accuse(g: Group): void; nextCase(): void;
  part(p: WormState['mapPart']): void; zoom(): void; lang(): void; mute(): void; calm(): void; about(on: boolean): void; back(): void; hear(): void;
  choose(): void; teach(): void; most(m: Most): void; again(): void; cut(p: SmellPart): void;
  who(w: Who): void; duelNext(): void; duelAgain(): void;
}
export type P = { s: WormState; a: WormApi };
const tx = (s: WormState, id: LineId) => T[id][s.lang];

// ------------------------------------------------------------------ pictures
const WORM = 'M10 34 C22 12 36 12 46 28 S70 46 82 26 S104 16 110 24';
/** a small worm with an arrow: ← backs up, → hurries, ✋ stops, … no answer. The head (dot) is on the right. */
export function WhatPic({ what, size = 72 }: { what: What | Guess | 'ask' | 'crawl'; size?: number }) {
  const w = what === 'stay' ? 'none' : what;
  return (
    <svg viewBox="0 0 120 76" width={size} height={(size * 76) / 120} aria-hidden="true" focusable="false" data-what={what}>
      <path d={WORM} fill="none" stroke="#bfe6ff" stroke-width="10" stroke-linecap="round" /><circle cx="109" cy="23" r="2.6" fill="#06101f" />
      {w === 'back' && <path d="M74 62 H30 M42 52 L30 62 L42 72" stroke="#ff8fbd" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" />}
      {w === 'faster' && <path d="M30 62 H88 M58 52 L70 62 L58 72 M78 52 L90 62 L78 72" stroke="#4dff8f" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" />}
      {w === 'crawl' && <path d="M34 62 H82 M72 52 L84 62 L72 72" stroke="#4dff8f" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" />}
      {w === 'stop' && <rect x="50" y="52" width="20" height="20" rx="4" fill="#ffc23d" />}
      {w === 'none' && <g fill="#9fb4d6"><circle cx="44" cy="62" r="5" /><circle cx="60" cy="62" r="5" /><circle cx="76" cy="62" r="5" /></g>}
      {w === 'ask' && <text x="60" y="73" text-anchor="middle" font-size="26" font-weight="800" fill="#9fb4d6">?</text>}
    </svg>
  );
}
function EndPic({ end }: { end: End }) {
  const x = end === 'head' ? 98 : 20, y = end === 'head' ? 17 : 21;
  return (
    <svg viewBox="0 0 120 56" width="96" height="45" aria-hidden="true" focusable="false">
      <path d={WORM} fill="none" stroke="#bfe6ff" stroke-width="10" stroke-linecap="round" /><circle cx="109" cy="23" r="2.6" fill="#06101f" />
      <circle cx={x} cy={y} r="12" fill="none" stroke="#ffc23d" stroke-width="4" /><path d={`M${x} ${y} L${x + (end === 'head' ? -20 : 20)} ${y - 26}`} stroke="#ffe9c2" stroke-width="4" stroke-linecap="round" />
    </svg>
  );
}
const COLOR: Record<Group, string> = { front: '#ffc23d', rear: '#ffc23d', backward: '#ff6fa8', forward: '#4dff8f' };
/** group picture: a hair touching the front or the back, or a switch with an arrow */
export function GroupPic({ g, off = false, size = 44 }: { g: Group; off?: boolean; size?: number }) {
  const c = off ? '#6f7f9c' : COLOR[g];
  return (
    <svg viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false">
      {(g === 'front' || g === 'rear') && <g transform={g === 'rear' ? 'matrix(-1 0 0 1 48 0)' : undefined}>
        <path d="M4 34 C12 22 20 22 28 30 S42 34 44 28" fill="none" stroke="#bfe6ff" stroke-width="7" stroke-linecap="round" opacity=".55" />
        <circle cx="36" cy="31" r="7" fill={c} /><path d="M26 5 Q35 12 36 23" fill="none" stroke={off ? c : '#ffe9c2'} stroke-width="3.5" stroke-linecap="round" />
      </g>}
      {(g === 'backward' || g === 'forward') && <>
        <rect x="4" y="12" width="40" height="24" rx="12" fill="none" stroke={c} stroke-width="3.5" />
        <path d={g === 'backward' ? 'M34 24 H15 M22 17 L15 24 L22 31' : 'M14 24 H33 M26 17 L33 24 L26 31'} stroke={c} stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      </>}
      {off && <path d="M8 40 L40 8" stroke="#ff4d6a" stroke-width="5" stroke-linecap="round" />}
    </svg>
  );
}
function ModePic({ m }: { m: Mode }) {
  return (
    <svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true" focusable="false">
      {m === 'touch' && <><path d="M4 36 C12 26 20 26 26 32 S40 38 44 32" fill="none" stroke="#bfe6ff" stroke-width="7" stroke-linecap="round" /><path d="M36 6 L24 24" stroke="#ffe9c2" stroke-width="4" stroke-linecap="round" /><circle cx="23" cy="26" r="4" fill="#ffc23d" /></>}
      {m === 'laser' && <><rect x="17" y="4" width="14" height="14" rx="3" fill="#8fb3e6" /><path d="M24 18 V34" stroke="#7dffb0" stroke-width="4" stroke-linecap="round" /><circle cx="24" cy="38" r="6" fill="#ff6fa8" /><path d="M12 32 l4 3 M36 32 l-4 3" stroke="#7dffb0" stroke-width="3" stroke-linecap="round" /></>}
      {m === 'detective' && <><circle cx="21" cy="21" r="13" fill="#12304f" stroke="#fff" stroke-width="4" /><path d="M31 31 L43 43" stroke="#fff" stroke-width="6" stroke-linecap="round" /><text x="21" y="28" text-anchor="middle" font-size="19" font-weight="800" fill="#ffc23d">?</text></>}
      {m === 'smell' && <><FoodPic f="purple" x={13} y={15} r={10} /><FoodPic f="green" x={36} y={15} r={10} /><path d="M6 40 C13 30 20 32 25 37 S38 43 43 35" fill="none" stroke="#bfe6ff" stroke-width="6" stroke-linecap="round" /></>}
      {m === 'duel' && <><path d="M24 5 V43" stroke="#5b8fd6" stroke-width="2.5" stroke-dasharray="4 4" /><ellipse cx="9" cy="27" rx="6" ry="9" fill="#c98b4a" /><circle cx="9" cy="15" r="6" fill="#c2342e" /><path d="M12 22 C20 22 22 32 18 38 M6 22 C-1 24 -1 34 3 38" fill="#cfe8ff" opacity=".75" /><path d="M31 38 C28 30 42 28 40 20 C39 14 33 14 33 9" fill="none" stroke="#bfe6ff" stroke-width="6" stroke-linecap="round" /></>}
      {m === 'map' && <><path d="M10 34 L22 14 L36 22 L40 38 M22 14 L18 38 L36 22" stroke="#5b8fd6" stroke-width="3" fill="none" /><circle cx="22" cy="14" r="5" fill="#ffc23d" /><circle cx="10" cy="34" r="4" fill="#5b8fd6" /><circle cx="36" cy="22" r="5" fill="#4dff8f" /><circle cx="40" cy="38" r="4" fill="#5b8fd6" /><circle cx="18" cy="38" r="4" fill="#ff6fa8" /></>}
    </svg>
  );
}
const Icon = ({ d, fill }: { d: string; fill?: boolean }) => <svg viewBox="0 0 48 48" width="28" height="28" aria-hidden="true"><path d={d} fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={fill ? 0 : 4.5} stroke-linecap="round" stroke-linejoin="round" /></svg>;

// ------------------------------------------------------------------ top bar
function Top({ s, a }: P) {
  const g = s.game;
  return (
    <header class="wl-top">
      <button class="wl-ic" onClick={a.back} aria-label={tx(s, 'back')} title={tx(s, 'back')} data-testid="wl-back"><Icon fill d="M5 24 L24 7 L43 24 H37 V41 H28 V30 H20 V41 H11 V24 Z" /></button>
      <div class="wl-title"><h1>{tx(s, 'title')}</h1><p>{tx(s, 'sub')}</p></div>
      <nav class="wl-modes" aria-label={tx(s, 'title')}>
        {MODES.map(m => (
          <button key={m} class={`wl-mode ${g.mode === m ? 'on' : ''} ${g.medals.has(m) ? 'done' : ''} ${g.next === m && g.mode !== m ? 'next' : ''}`} data-mode={m} data-done={g.medals.has(m) ? '1' : '0'} aria-pressed={g.mode === m} onClick={() => a.enter(m)}>
            <ModePic m={m} /><span>{MODE_NAME[m][s.lang]}</span>
            {g.medals.has(m) && <svg class="wl-star" viewBox="0 0 24 24" width="22" height="22" role="img" aria-label="✓"><circle cx="12" cy="12" r="11" fill="#ffc23d" /><path d="M7 12.5 l3.4 3.4 L17 9" stroke="#23180a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" /></svg>}
          </button>
        ))}
      </nav>
      <div class="wl-tools">
        <button class="wl-ic" onClick={a.mute} aria-pressed={!s.muted} aria-label={tx(s, 'sound')} title={tx(s, 'sound')} data-testid="wl-sound"><Icon d={s.muted ? 'M8 18 H16 L26 9 V39 L16 30 H8 Z M34 18 L44 30 M44 18 L34 30' : 'M8 18 H16 L26 9 V39 L16 30 H8 Z M33 17 a10 10 0 0 1 0 14 M38 11 a18 18 0 0 1 0 26'} /></button>
        <button class="wl-ic" onClick={a.calm} aria-pressed={s.calm} disabled={s.calmLocked} aria-label={tx(s, 'calm')} title={tx(s, 'calm')} data-testid="wl-calm"><Icon d="M38 28 A17 17 0 1 1 20 9 A13 13 0 0 0 38 28 Z" fill={s.calm} /></button>
        <button class="wl-ic wl-lang" onClick={a.lang} aria-label={`${s.lang === 'en' ? 'RU' : 'EN'} ${tx(s, 'lang')}`} title={tx(s, 'lang')} data-testid="wl-lang">{s.lang === 'en' ? 'RU' : 'EN'}</button>
        <button class="wl-ic" onClick={() => a.about(true)} aria-label={tx(s, 'about')} title={tx(s, 'about')} data-testid="wl-about">i</button>
      </div>
    </header>
  );
}

// ------------------------------------------------------------------ the wiring card
const NODE: Record<Group, [number, number]> = { front: [54, 62], rear: [54, 218], backward: [182, 62], forward: [182, 218] };
function Wire({ d, on, stop, color }: { d: string; on: number; stop?: boolean; color: string }) {
  return <path d={d} fill="none" stroke={color} stroke-width={3 + 4 * on} opacity={0.28 + 0.72 * on} stroke-dasharray={stop ? '2 9' : undefined} stroke-linecap="round" marker-end={stop ? 'url(#wl-bar)' : 'url(#wl-arrow)'} />;
}
function Card({ s, a }: P) {
  const g = s.game, G = s.glow, secret = g.mode === 'detective' && !g.mystery.done;
  const off = (x: Group) => (g.mode === 'laser' && g.laser.group === x) || (g.mode === 'detective' && g.mystery.done && g.mystery.group === x);
  const lit = (x: number) => (secret ? 0 : x);
  const choose = g.mode === 'laser' && g.laser.group === null, suspect = g.canAccuse && !s.busy;
  return (
    <section class="wl-card" aria-label={tx(s, 'signal')} data-testid="wl-card">
      <svg class="wl-wires" viewBox="0 0 300 280" aria-hidden="true" focusable="false">
        <defs>
          <marker id="wl-arrow" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M1 1 L8 5 L1 9" fill="none" stroke="#dfeaff" stroke-width="2" stroke-linecap="round" /></marker>
          <marker id="wl-bar" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M5 0 V10" stroke="#ff8a9c" stroke-width="3" /></marker>
        </defs>
        <Wire d="M92 62 H140" on={lit(G.front)} color="#ffc23d" /><Wire d="M92 218 H140" on={lit(G.rear)} color="#ffc23d" />
        <Wire d="M84 92 L148 186" on={lit(G.front)} stop color="#ffc23d" /><Wire d="M84 188 L148 94" on={lit(G.rear)} stop color="#ffc23d" />
        <Wire d="M172 102 V172" on={lit(G.backward)} stop color="#ff6fa8" /><Wire d="M192 178 V108" on={lit(G.forward)} stop color="#4dff8f" />
        <Wire d="M222 62 H246" on={lit(G.mBack)} color="#ff6fa8" /><Wire d="M222 218 H246" on={lit(G.mFwd)} color="#4dff8f" />
        <path d="M284 62 H258 M268 52 L257 62 L268 72" stroke="#ff6fa8" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity={0.3 + 0.7 * (G.net < -0.06 ? 1 : 0)} />
        <path d="M258 218 H284 M274 208 L285 218 L274 228" stroke="#4dff8f" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round" opacity={0.3 + 0.7 * (G.net > 0.06 ? 1 : 0)} />
      </svg>
      {GROUPS.map(x => {
        const [cx, cy] = NODE[x], tried = g.mode === 'laser' && g.laser.tried.includes(x), wrong = g.mode === 'detective' && g.mystery.wrong.includes(x);
        const can = (choose && !tried && !s.busy) || (suspect && !wrong);
        return (
          <button key={x} class={`wl-node ${can ? 'can' : ''} ${off(x) ? 'off' : ''} ${tried || wrong ? 'used' : ''}`} data-group={x} data-off={off(x) ? '1' : '0'} disabled={!can}
            style={{ left: `${(cx / 300) * 100}%`, top: `${(cy / 280) * 100}%`, '--c': COLOR[x], '--g': lit(G[x]) }}
            onClick={() => (g.mode === 'laser' ? a.zap(x) : a.accuse(x))}>
            <GroupPic g={x} off={off(x) || wrong} /><b>{GROUP_NAME[x][s.lang]}</b><small>{GROUP_NAME[x].cells}</small>
          </button>
        );
      })}
    </section>
  );
}

// ------------------------------------------------------------------ bottom: Molly's line and the buttons of the activity
function TouchButton({ s, a, end, glow }: P & { end: End; glow?: boolean }) {
  const can = s.game.canTouch(end) && !s.busy;
  return <button class={`wl-btn wl-touch ${glow && can ? 'glow' : ''}`} data-touch={end} disabled={!can} onClick={() => a.touch(end)}><EndPic end={end} /><span>{tx(s, end === 'head' ? 'touchHead' : 'touchTail')}</span></button>;
}
/** the four cell groups as big picture buttons, the same pictures as on the wiring card */
function Picks({ s, a }: P) {
  const g = s.game, laser = g.mode === 'laser';
  return <div class="wl-picks" data-testid="wl-picks">{GROUPS.map(x => {
    const used = laser ? g.laser.tried.includes(x) : g.mystery.wrong.includes(x);
    return <button key={x} class={`wl-btn wl-pick ${used ? '' : 'glow'}`} data-pick={x} disabled={used || s.busy} onClick={() => (laser ? a.zap(x) : a.accuse(x))}><GroupPic g={x} off={used} /><span>{GROUP_NAME[x][s.lang]}</span></button>;
  })}</div>;
}
const Seen = ({ s, name, what }: { s: WormState; name: string; what: What | null }) => (
  <div class={`wl-seen ${what ? 'got' : ''}`}><b>{name}</b><WhatPic what={what ?? 'ask'} /><span>{what ? WHAT_NAME[what][s.lang] : '…'}</span></div>
);
function Actions({ s, a }: P) {
  const g = s.game;
  if (g.mode === 'smell') return <SmellActions s={s} a={a} />;
  if (g.mode === 'duel') return <DuelActions s={s} a={a} />;
  if (g.mode === 'touch') return (
    <div class="wl-row" data-testid="wl-actions">
      <TouchButton s={s} a={a} end="tail" glow={!g.touched.tail} /><TouchButton s={s} a={a} end="head" glow={!g.touched.head} />
      <div class="wl-seens"><Seen s={s} name={tx(s, 'clueTail')} what={g.touched.tail} /><Seen s={s} name={tx(s, 'clueHead')} what={g.touched.head} /></div>
    </div>
  );
  if (g.mode === 'laser') {
    const L = g.laser;
    return (
      <div class="wl-row" data-testid="wl-actions" data-tries={L.hits.length}>
        <div class="wl-tries" role="img" aria-label={`${L.hits.length} / ${LASER_TRIES}`}>{Array.from({ length: LASER_TRIES }, (_, i) => <i key={i} class={i < L.hits.length ? (L.hits[i] ? 'hit' : 'did') : ''} />)}</div>
        {!L.group && <Picks s={s} a={a} />}
        {L.group && !L.saw && !s.busy && GUESSES.map(x => (
          <button key={x} class={`wl-btn wl-guess ${L.guess === x ? 'picked' : ''} ${L.guess && L.guess !== x ? 'faded' : ''}`} data-guess={x} disabled={L.guess !== null} onClick={() => a.guess(x)}><WhatPic what={x} /><span>{GUESS_NAME[x][s.lang]}</span></button>
        ))}
        {L.guess && !L.saw && <TouchButton s={s} a={a} end={L.ask} glow />}
        {L.saw && <><Seen s={s} name={tx(s, L.ask === 'head' ? 'clueHead' : 'clueTail')} what={L.saw} /><button class="wl-btn wl-next" data-testid="wl-fresh" onClick={a.fresh}><WhatPic what="crawl" /><span>{tx(s, 'fresh')}</span></button></>}
      </div>
    );
  }
  if (g.mode === 'detective') {
    const M = g.mystery, ask = g.canAccuse && !s.busy;
    return (
      <div class={`wl-row ${ask ? 'ask' : ''}`} data-testid="wl-actions" data-solved={M.solved}>
        <div class="wl-tries" role="img" aria-label={`${M.solved} / ${MYSTERIES}`}>{Array.from({ length: MYSTERIES }, (_, i) => <i key={i} class={i < M.solved ? 'hit' : ''} />)}</div>
        {M.done
          ? <button class="wl-btn wl-next" data-testid="wl-nextcase" onClick={a.nextCase}><ModePic m="detective" /><span>{tx(s, 'caseNext')}</span></button>
          : <><TouchButton s={s} a={a} end="tail" glow={!M.clues.tail} /><TouchButton s={s} a={a} end="head" glow={!M.clues.head} /></>}
        {ask && <Picks s={s} a={a} />}
        <div class="wl-seens">
          <Seen s={s} name={tx(s, 'clueTail')} what={M.clues.tail} /><Seen s={s} name={tx(s, 'clueHead')} what={M.clues.head} />
          <div class={`wl-seen ${M.clues.crawls !== null ? 'got' : ''}`} data-crawls={String(M.clues.crawls)}><b>{tx(s, 'clueCrawl')}</b><WhatPic what={M.clues.crawls === null ? 'ask' : M.clues.crawls ? 'crawl' : 'stop'} /><span>{M.clues.crawls === null ? '…' : tx(s, M.clues.crawls ? 'crawlsYes' : 'crawlsNo')}</span></div>
        </div>
      </div>
    );
  }
  return (
    <div class="wl-row" data-testid="wl-actions" data-met={g.met.size}>
      <div class="wl-tries" role="img" aria-label={`${Math.min(MEET, g.met.size)} / ${MEET}`}>{Array.from({ length: MEET }, (_, i) => <i key={i} class={i < g.met.size ? 'hit' : ''} />)}</div>
      {/* the worm lies with its head on the left here */}
      {(['head', 'mid', 'tail'] as const).map(p => <button key={p} class={`wl-btn wl-part ${s.mapPart === p ? 'picked' : ''}`} data-part={p} aria-pressed={s.mapPart === p} onClick={() => a.part(p)}>
        <svg viewBox="0 0 96 30" width="92" height="29" aria-hidden="true"><path d="M8 15 H88" stroke="#bfe6ff" stroke-width="11" stroke-linecap="round" opacity=".5" /><circle cx={p === 'head' ? 14 : p === 'mid' ? 48 : 82} cy="15" r="12" fill="none" stroke="#ffc23d" stroke-width="4" /></svg>
        <span>{tx(s, p === 'head' ? 'partHead' : p === 'mid' ? 'partMid' : 'partTail')}</span></button>)}
    </div>
  );
}
function CellCard({ s }: { s: WormState }) {
  const c = s.cell;
  return (
    <section class="wl-card wl-cell" data-testid="wl-cell" data-cell={c?.name ?? ''} aria-live="polite">
      {!c ? <p class="wl-hint"><ModePic m="map" />{tx(s, 'pickCell')}</p> : <>
        <h2>{c.name}</h2>
        <p class="wl-kinds">{[...c.kind].map(k => <span key={k} class={`k-${k}`}>{tx(s, k === 's' ? 'kindS' : k === 'm' ? 'kindM' : 'kindI')}</span>)}</p>
        {c.partners.length ? <><p class="wl-links">{tx(s, 'mapLinks')}</p><ul>{c.partners.map(p => <li key={p.name}><b>{p.name}</b><i style={{ width: `${Math.min(100, 12 + p.n * 3)}%` }} /><small>{p.n}</small></li>)}</ul></> : <p class="wl-links">{tx(s, 'mapNone')}</p>}
      </>}
    </section>
  );
}
function Says({ s, a }: P) {
  const l = s.line;
  return (
    <div class={`wl-says ${s.say}`} data-testid="wl-says">
      <img src="/assets/molly/molly-avatar-256.png" alt="" width="54" height="54" />
      <p role="status" aria-live="polite">{l[s.lang]}</p>
      {l.claims.length > 0 && <WhyChip claims={l.claims} line={l[s.lang]} lang={s.lang} links={false} />}
      <button class="wl-ic wl-hear" onClick={a.hear} aria-label={tx(s, 'sound')} title={tx(s, 'sound')} data-testid="wl-hear"><Icon d="M8 18 H16 L26 9 V39 L16 30 H8 Z M33 17 a10 10 0 0 1 0 14" /></button>
    </div>
  );
}
function About({ s, a }: P) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') a.about(false); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  const ru = s.lang === 'ru';
  return (
    <div class="wl-about" role="dialog" aria-modal="true" aria-label={tx(s, 'about')} tabIndex={-1} ref={box} data-testid="wl-aboutbox">
      <div class="wl-aboutin">
        <button class="wl-ic wl-x" onClick={() => a.about(false)} aria-label={tx(s, 'close')}>✕</button>
        <h2>{tx(s, 'about')}</h2>
        {ABOUT.map(l => <p key={l.en}>{l[s.lang]} <WhyChip claims={l.claims} line={l[s.lang]} lang={s.lang} /></p>)}
        <h3>{ru ? 'Проверка: наша модель и опыты с живыми червями (Chalfie и др. 1985)' : 'The check: our model next to laser experiments on real worms (Chalfie et al. 1985)'}</h3>
        <table>
          <thead><tr><th>{ru ? 'Убрали' : 'Removed'}</th><th>{ru ? 'Живой червь' : 'Real worm'}</th><th>{ru ? 'Модель: ответ на касание' : 'Model: answer to the touch'}</th></tr></thead>
          <tbody>{CHALFIE.map(r => <tr key={r.kill.join()} class={r.misses ? 'miss' : ''}><td>{r.kill.join(' + ') || (ru ? 'ничего' : 'nothing')}</td><td>{r.real[s.lang]}</td><td>{r.misses ? (ru ? '✗ ответ не совпал' : '✗ answer differs') : (ru ? '✓ ответ совпал' : '✓ answer matches')}</td></tr>)}</tbody>
        </table>
        <p>{ru ? 'Строки с ✗ мы оставили специально: карта и простая модель объясняют не всё.' : 'We keep the ✗ rows on purpose: a map and a simple model do not explain everything.'}</p>
      </div>
    </div>
  );
}

function App({ s, a }: P) {
  const [, tick] = useState(0);
  useEffect(() => { redraw = () => tick(n => n + 1); redraw(); return () => { redraw = () => {}; }; }, []);
  const wrap = (c: ComponentChildren) => <div class={`wl ${s.calm ? 'calm' : ''}`} data-mode={s.game.mode} data-busy={s.busy ? '1' : '0'}>{c}</div>;
  return wrap(<>
    <Top s={s} a={a} />
    {s.game.mode === 'duel' ? <DuelStage s={s} a={a} /> : <aside class="wl-side">{s.game.mode === 'map' ? <CellCard s={s} /> : s.game.mode === 'smell' ? <SmellCard s={s} a={a} /> : <Card s={s} a={a} />}</aside>}
    {['touch', 'laser', 'detective'].includes(s.game.mode) && <button class="wl-ic wl-zoom" onClick={a.zoom} aria-label={tx(s, s.zoom === 'near' ? 'zoomOut' : 'zoomIn')} title={tx(s, s.zoom === 'near' ? 'zoomOut' : 'zoomIn')} data-testid="wl-zoom"><Icon d={s.zoom === 'near' ? 'M20 6 a14 14 0 1 0 .1 0 M30 30 L42 42 M14 20 H26' : 'M20 6 a14 14 0 1 0 .1 0 M30 30 L42 42 M14 20 H26 M20 14 V26'} /></button>}
    <footer class="wl-bottom"><Says s={s} a={a} /><Actions s={s} a={a} /></footer>
    {s.stars && <div class="wl-toast" role="status" data-testid="wl-toast">{s.stars}</div>}
    {s.won && <div class="wl-won" aria-hidden="true" data-testid="wl-won"><ModePic m={s.won} /></div>}
    {s.blocked && <div class="wl-toast" role="status">{tx(s, 'blocked')}</div>}
    {s.about && <About s={s} a={a} />}
  </>);
}
let redraw = () => {};
export const paint = () => redraw();
export const mount = (s: WormState, a: WormApi, el: HTMLElement) => render(<App s={s} a={a} />, el);
