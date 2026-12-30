// 🚀 Space Map panels (Preact): pictures first, few words, every button at least 48 px. The 3D map is space/view.ts.
// Two speeds: the panels are drawn when something changes (paint), the labels and the jump on every frame (paintLive).
import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { WhyChip } from '../whySo';
import { len, lightSeconds } from './ephem';
import { bestDay, missKm } from './flight';
import { FAR, JUMPS, MAX_DAY, MODES, STEPS, VISITS, type Far, type Mode, type SpaceGame } from './game';
import { ABOUT, FAR_NAME, HEIGHT_NAME, LAUNCHES, MODE_NAME, T, WORLD_NAME, type Lang, type Line, type LineId } from './text';
import type { SpaceView } from './view';
import { DATA, HEIGHTS, HEIGHT_M, JUMP_WORLDS, JUPITER_MOONS, WORLDS, airTime, bigger, biggerSun, feet, jumpHeight, round2, type Height, type WorldId } from './worlds';

export interface SpaceState {
  lang: Lang; muted: boolean; calm: boolean; calmLocked: boolean; game: SpaceGame; line: Line; say: 'plain' | 'good' | 'think'; world: WorldId | null; view: SpaceView;
  /** fast = time runs; live = the clock on the wall */
  fast: boolean; live: boolean;
  /** seconds since the jump began, -1 = not yet */
  jumpT: number;
  /** the flight to Mars, 0 … 1 */
  part: number;
  about: boolean; blocked: boolean; won: Mode | null; stars: string;
}
export interface SpaceApi {
  enter(m: Mode): void; world(w: WorldId): void; overview(): void; zoom(k: number): void; fast(): void; now(): void;
  guessFar(f: Far): void; closer(): void; sizeAgain(): void; pick(w: WorldId): void; guessJump(h: Height): void; jumpAgain(): void;
  day(d: number): void; launch(): void; marsRetry(): void;
  lang(): void; mute(): void; calm(): void; about(on: boolean): void; back(): void; hear(): void;
}
type P = { s: SpaceState; a: SpaceApi };
const tx = (s: SpaceState, id: LineId) => T[id][s.lang];
const loc = (s: SpaceState) => (s.lang === 'ru' ? 'ru-RU' : 'en-GB');
const num = (s: SpaceState, n: number, d = 0) => n.toLocaleString(loc(s), { maximumFractionDigits: d });
/** Russian plural: 1 день, 2 дня, 5 дней */
const ru3 = (n: number, one: string, few: string, many: string) => { const v = Math.abs(n) % 100, u = v % 10; return !Number.isInteger(n) ? few : v > 10 && v < 20 ? many : u === 1 ? one : u > 1 && u < 5 ? few : many; };
const unit = (s: SpaceState, n: number, k: 'h' | 'd' | 'y' | 'min' | 's') => {
  const [one, few, many] = { h: ['час', 'часа', 'часов'], d: ['день', 'дня', 'дней'], y: ['год', 'года', 'лет'], min: ['минута', 'минуты', 'минут'], s: ['секунда', 'секунды', 'секунд'] }[k];
  const en = { h: 'hour', d: 'day', y: 'year', min: 'minute', s: 'second' }[k];
  return s.lang === 'ru' ? ru3(n, one, few, many) : n === 1 ? en : `${en}s`;
};
const amount = (s: SpaceState, n: number, k: 'h' | 'd' | 'y' | 'min' | 's') => { const r = n < 100 ? Math.round(n * 10) / 10 : Math.round(n); const v = k === 'h' && r >= 24 ? Math.round(r) : r; return `${num(s, v, 1)} ${unit(s, v, k)}`; };
/** km as a child can read it */
const far = (s: SpaceState, km: number) => (km >= 1e6 ? `${num(s, km >= 1e8 ? Math.round(km / 1e6) : Math.round(km / 1e5) / 10, 1)} ${s.lang === 'ru' ? 'млн' : 'million'}` : num(s, Number(km.toPrecision(3)))) + (s.lang === 'ru' ? ' км' : ' km');
const dateText = (s: SpaceState, ms: number) => new Date(ms).toLocaleDateString(loc(s), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

// ------------------------------------------------------------------ pictures
export function WorldPic({ w, size = 34 }: { w: WorldId; size?: number }) {
  const c = DATA[w].color, r = { sun: 15, jupiter: 14, saturn: 9.5, uranus: 11, neptune: 11, earth: 9.5, venus: 9, mars: 7.5, mercury: 6.5, moon: 6.5, pluto: 5.5 }[w];
  return (
    <svg viewBox="0 0 40 40" width={size} height={size} aria-hidden="true" focusable="false">
      {w === 'sun' && <g stroke={c} stroke-width="2.5" stroke-linecap="round">{[0, 45, 90, 135, 180, 225, 270, 315].map(d => <path key={d} d="M20 2.2 V4" transform={`rotate(${d} 20 20)`} />)}</g>}
      <circle cx="20" cy="20" r={r} fill={c} />
      {w === 'earth' && <path d="M14 15 q4 -4 7 -1 q1 4 -3 5 q-4 1 -4 -4 M22 22 q5 -1 5 2 q-3 4 -5 2 z" fill="#5fbf5a" />}
      {w === 'jupiter' && <><path d="M7 16 H33 M6.5 22 H33.5 M9 28 H31" stroke="#a9764f" stroke-width="2" /><ellipse cx="26" cy="25" rx="3" ry="2" fill="#d2553a" /></>}
      {w === 'saturn' && <ellipse cx="20" cy="20" rx="18" ry="5" fill="none" stroke="#fff0c4" stroke-width="2.6" transform="rotate(-18 20 20)" />}
      {w === 'uranus' && <ellipse cx="20" cy="20" rx="4" ry="17" fill="none" stroke="#d8f4f6" stroke-width="1.4" transform="rotate(8 20 20)" />}
      {(w === 'moon' || w === 'mercury') && <g fill="#000" opacity=".25"><circle cx="18" cy="18" r="1.8" /><circle cx="22.5" cy="22" r="1.4" /></g>}
      {w === 'mars' && <ellipse cx="20" cy="13.6" rx="3" ry="1.2" fill="#fff" />}
    </svg>
  );
}
function ModePic({ m }: { m: Mode }) {
  return (
    <svg viewBox="0 0 48 48" width="38" height="38" aria-hidden="true" focusable="false">
      {m === 'visit' && <><ellipse cx="24" cy="26" rx="21" ry="9" fill="none" stroke="#5b8fd6" stroke-width="3" /><circle cx="24" cy="25" r="8" fill="#ffc23d" /><circle cx="42" cy="22" r="5" fill="#5aa0ff" /></>}
      {m === 'size' && <><circle cx="19" cy="24" r="17" fill="#ffc23d" /><circle cx="43" cy="24" r="2.4" fill="#5aa0ff" /></>}
      {m === 'jump' && <><path d="M4 43 H44" stroke="#c9c7c2" stroke-width="5" stroke-linecap="round" /><circle cx="24" cy="10" r="6.5" fill="#eef5ff" /><path d="M24 17 V27 M24 20 L14 14 M24 20 L34 14 M24 27 L17 34 M24 27 L31 34" stroke="#eef5ff" stroke-width="4" stroke-linecap="round" /></>}
      {m === 'mars' && <><circle cx="37" cy="12" r="8" fill="#ee7b4b" /><path d="M6 42 Q10 20 26 16" stroke="#ffd76a" stroke-width="3" fill="none" stroke-dasharray="4 5" stroke-linecap="round" /><path d="M15 27 L20 18 L25 27 L24 33 H16 Z" fill="#eef5ff" transform="rotate(38 20 26)" /></>}
    </svg>
  );
}
const Rocket = ({ size = 40 }: { size?: number }) => (
  <svg viewBox="0 0 48 24" width={size} height={size / 2} aria-hidden="true" focusable="false"><path d="M2 12 L12 7 V17 Z" fill="#ff9a3d" /><path d="M10 4 L17 7 V17 L10 20 Z" fill="#ff5d5d" /><path d="M12 6 H30 Q42 7 46 12 Q42 17 30 18 H12 Z" fill="#eef5ff" /><circle cx="31" cy="12" r="3.2" fill="#38a0e0" /></svg>
);
const Icon = ({ d, fill }: { d: string; fill?: boolean }) => <svg viewBox="0 0 48 48" width="28" height="28" aria-hidden="true"><path d={d} fill={fill ? 'currentColor' : 'none'} stroke="currentColor" stroke-width={fill ? 0 : 4.5} stroke-linecap="round" stroke-linejoin="round" /></svg>;
function FarPic({ f }: { f: Far }) {
  return (
    <svg viewBox="0 0 120 56" width="112" height="52" aria-hidden="true" focusable="false">
      {f === 'table' && <><path d="M12 34 H108 M22 34 V54 M98 34 V54" stroke="#c79a6b" stroke-width="5" stroke-linecap="round" /><circle cx="42" cy="21" r="10" fill="#ffc23d" /><circle cx="78" cy="29" r="2.5" fill="#5aa0ff" /></>}
      {f === 'room' && <><path d="M8 6 H112 V52 H8 Z" fill="none" stroke="#8fb3e6" stroke-width="4" /><rect x="52" y="14" width="20" height="16" fill="#8fd0ff" opacity=".5" /><circle cx="22" cy="42" r="7" fill="#ffc23d" /><circle cx="101" cy="47" r="2.3" fill="#5aa0ff" /></>}
      {f === 'street' && <><path d="M2 50 H118" stroke="#4f9a4a" stroke-width="6" /><path d="M10 47 L20 16 L30 47 M20 16 H50 M40 47 L50 16 L60 47 M35 16 V36 M30 37 H40" stroke="#8fb3e6" stroke-width="3" fill="none" stroke-linecap="round" /><path d="M76 47 V22 H84 L104 47" stroke="#ff8fbd" stroke-width="4" fill="none" stroke-linejoin="round" /><circle cx="6" cy="43" r="4.5" fill="#ffc23d" /><circle cx="113" cy="45.4" r="1.8" fill="#5aa0ff" /></>}
    </svg>
  );
}
/** the four things to compare a jump with, drawn to one scale (24 px = 1 m) with the ground at y = 0 */
function Thing({ h }: { h: Height }) {
  const k = 24, H = HEIGHT_M[h] * k;
  if (h === 'box') return <path d={`M-8 0 V${-H} H8 V0 Z M-8 ${-H * 0.55} H8`} fill="#c79a6b" stroke="#7a5836" stroke-width="1" />;
  if (h === 'table') return <path d={`M-15 ${-H + 1.5} H15 M-11 ${-H} V0 M11 ${-H} V0`} stroke="#c79a6b" stroke-width="3" fill="none" />;
  if (h === 'door') return <><rect x="-11" y={-H} width="22" height={H} fill="#5b8fd6" stroke="#bfe0ff" stroke-width="1.5" /><circle cx="6" cy={-H / 2} r="1.8" fill="#ffc23d" /></>;
  return <g stroke="#a9722d" stroke-linecap="round" stroke-linejoin="round"><path d="M-14 0 V-42 M-9 0 V-42 M8 0 V-42 M13 0 V-42" stroke="#e8b04a" stroke-width="4" fill="none" /><path d="M-16 -42 Q-17 -56 -6 -57 L8 -60 L18 -106 L26 -106 L18 -46 Q16 -40 8 -40 H-10 Z" fill="#e8b04a" stroke-width="1" /><path d="M17 -106 Q20 -115 27 -111 L37 -106 Q37 -101 29 -102 L24 -102 Z" fill="#e8b04a" stroke-width="1" /><path d="M20 -112 V-117 M24 -112 V-117" stroke-width="2" /><g fill="#a9722d" stroke="none"><circle cx="-6" cy="-49" r="3" /><circle cx="5" cy="-51" r="3" /><circle cx="16" cy="-72" r="2.2" /><circle cx="20" cy="-88" r="2" /></g></g>;
}
function HeightPic({ h }: { h: Height }) { return <svg viewBox="-40 -120 80 124" width="58" height="86" aria-hidden="true" focusable="false"><path d="M-38 1.5 H38" stroke="#8fb3e6" stroke-width="3" /><Thing h={h} /></svg>; }

// ------------------------------------------------------------------ labels on the map, every frame
function Marks({ s }: { s: SpaceState }) {
  const g = s.game, all = s.view.marks, taken: [number, number, number, number][] = [], out = [];
  if (g.mode === 'jump' && g.jump.world) return null;
  const rank = (id: string) => (id === 'earth' ? 0 : id === s.view.focus ? 0.5 : id === 'sun' ? 1 : g.mode === 'mars' && (id === 'earth' || id === 'mars') ? 0 : id === 'moon' ? 9 : id.startsWith('j') && id.length === 2 ? 8 : 2 + WORLDS.indexOf(id as WorldId) / 10);
  for (const m of [...all].sort((x, y) => rank(x.id) - rank(y.id))) {
    if (!m.on) continue;
    if (m.id === 'rocket') { out.push(<div key="rocket" class="sm-rocket" style={{ transform: `translate(${m.x}px, ${m.y}px) rotate(${m.angle ?? 0}rad)` }}><Rocket size={38} /></div>); continue; }
    if (m.id === 'end') { out.push(<div key="end" class="sm-end" style={{ transform: `translate(${m.x}px, ${m.y}px)` }} />); continue; }
    if (m.id === 'ghost') { out.push(<div key="ghost" class="sm-ghost" style={{ transform: `translate(${m.x}px, ${m.y}px)` }} />); continue; }
    const w = m.id as WorldId, moon = /^j\d$/.test(m.id) ? JUPITER_MOONS[Number(m.id[1])] : null, name = moon ? moon[s.lang] : WORLD_NAME[w][s.lang], color = moon ? moon.color : DATA[w].color;
    const big = m.r > 120, dot = m.r < 3.2, wide = name.length * 8 + 14, x = m.x, gap = Math.min(m.r, 400) + (s.view.trueSize && dot ? 16 : 7);
    // two names never lie on each other: the less important one waits
    const free = (y: number) => !taken.some(t => Math.abs(t[0] - x) < (t[2] + wide) / 2 && Math.abs(t[1] - y) < 19);
    const top = big ? null : free(m.y + gap) ? gap : free(m.y - gap - 18) ? -gap - 18 : null;
    if (top !== null) taken.push([x, m.y + top, wide, 18]);
    out.push(<div key={m.id} class="sm-mark" data-mark={m.id} style={{ transform: `translate(${x}px, ${m.y}px)` }}>
      {dot && <i class={s.view.trueSize ? 'ring' : ''} style={{ '--c': color }} />}
      {top !== null && <b style={{ top: `${top}px` }}>{name}</b>}
    </div>);
  }
  return <div class="sm-marks" aria-hidden="true">{out}</div>;
}

// ------------------------------------------------------------------ top bar, scale plate
function Top({ s, a }: P) {
  const g = s.game;
  return (
    <header class="sm-top">
      <button class="sm-ic" onClick={a.back} aria-label={tx(s, 'back')} title={tx(s, 'back')} data-testid="sm-back"><Icon fill d="M5 24 L24 7 L43 24 H37 V41 H28 V30 H20 V41 H11 V24 Z" /></button>
      <div class="sm-title"><h1>{tx(s, 'title')}</h1><p>{tx(s, 'sub')}</p></div>
      <nav class="sm-modes" aria-label={tx(s, 'title')}>
        {MODES.map(m => (
          <button key={m} class={`sm-mode ${g.mode === m ? 'on' : ''} ${g.medals.has(m) ? 'done' : ''} ${g.next === m && g.mode !== m ? 'next' : ''}`} data-mode={m} data-done={g.medals.has(m) ? '1' : '0'} aria-pressed={g.mode === m} onClick={() => a.enter(m)}>
            <ModePic m={m} /><span>{MODE_NAME[m][s.lang]}</span>
            {g.medals.has(m) && <svg class="sm-star" viewBox="0 0 24 24" width="22" height="22" role="img" aria-label="✓"><circle cx="12" cy="12" r="11" fill="#ffc23d" /><path d="M7 12.5 l3.4 3.4 L17 9" stroke="#23180a" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round" /></svg>}
          </button>
        ))}
      </nav>
      <div class="sm-tools">
        <button class="sm-ic" onClick={a.mute} aria-pressed={!s.muted} aria-label={tx(s, 'sound')} title={tx(s, 'sound')} data-testid="sm-sound"><Icon d={s.muted ? 'M8 18 H16 L26 9 V39 L16 30 H8 Z M34 18 L44 30 M44 18 L34 30' : 'M8 18 H16 L26 9 V39 L16 30 H8 Z M33 17 a10 10 0 0 1 0 14 M38 11 a18 18 0 0 1 0 26'} /></button>
        <button class="sm-ic" onClick={a.calm} aria-pressed={s.calm} disabled={s.calmLocked} aria-label={tx(s, 'calm')} title={tx(s, 'calm')} data-testid="sm-calm"><Icon d="M38 28 A17 17 0 1 1 20 9 A13 13 0 0 0 38 28 Z" fill={s.calm} /></button>
        <button class="sm-ic sm-lang" onClick={a.lang} aria-label={`${s.lang === 'en' ? 'RU' : 'EN'} ${tx(s, 'lang')}`} title={tx(s, 'lang')} data-testid="sm-lang">{s.lang === 'en' ? 'RU' : 'EN'}</button>
        <button class="sm-ic" onClick={() => a.about(true)} aria-label={tx(s, 'about')} title={tx(s, 'about')} data-testid="sm-about">i</button>
      </div>
    </header>
  );
}
/** always on the screen: how many times bigger the worlds are drawn, and the date */
function Plate({ s }: { s: SpaceState }) {
  if (s.game.mode === 'jump' && s.game.jump.world) return null;
  const v = s.view, n = v.trueSize ? 1 : round2(bigger(v.dist)), sun = v.trueSize ? 1 : round2(biggerSun(v.dist)), real = n === 1 && sun === 1;
  return (
    <div class="sm-plate" data-testid="sm-plate" data-bigger={n}>
      <span class="sm-date">{dateText(s, v.ms)}</span>
      <span class={real ? 'real' : 'big'}>{real ? tx(s, 'scaleReal') : <>{tx(s, 'scaleBig')} <b>×{num(s, n)}</b>{sun > 1 && sun !== n && <>, {WORLD_NAME.sun[s.lang]} <b>×{num(s, sun)}</b></>}</>}</span>
      {s.game.mode === 'mars' && <span class="big sm-rocketnote">{tx(s, 'marsScale')}</span>}
    </div>
  );
}

// ------------------------------------------------------------------ the card of a world
function Card({ s }: { s: SpaceState }) {
  const w = s.world!, d = DATA[w], E = DATA.earth, km = len(s.view.pos.get(w)!), sec = lightSeconds(km), k = 40 / Math.max(d.d, E.d), year = d.yearD;
  const ratio = d.d / E.d, times = ratio >= 1 ? num(s, ratio, ratio < 20 ? 1 : 0) : num(s, ratio, 2);
  return (
    <section class="sm-card" data-testid="sm-card" data-world={w}>
      <h2><WorldPic w={w} size={40} />{WORLD_NAME[w][s.lang]}<WhyChip claims={['space-facts', 'space-light']} line={WORLD_NAME[w][s.lang]} lang={s.lang} links={false} /></h2>
      <div class="sm-fact sm-sizes"><svg viewBox="0 0 170 84" width="150" height="74" aria-hidden="true"><circle cx="46" cy="42" r={d.d * k} fill={d.color} /><circle cx={w === 'earth' ? 46 : 128} cy="42" r={Math.max(0.8, E.d * k)} fill={E.color} /></svg>
        <p><small>{tx(s, 'wide')}</small><b>{w === 'earth' ? far(s, d.d) : `${times} × ${WORLD_NAME.earth[s.lang]}`}</b></p></div>
      {w !== 'sun' && <div class="sm-two">
        <p class="sm-fact"><small>{tx(s, 'day')}</small><b>{d.dayH < 48 ? amount(s, d.dayH, 'h') : amount(s, Math.round(d.dayH / 24), 'd')}</b></p>
        <p class="sm-fact"><small>{tx(s, w === 'moon' ? 'orbit' : 'year')}</small><b>{year < 1000 ? amount(s, Math.round(year), 'd') : amount(s, Math.round(year / 365.25), 'y')}</b></p>
      </div>}
      <p class="sm-fact"><small>{tx(s, w === 'sun' ? 'surface' : 'temp')}</small><b>{d.tempC < 0 ? '−' : ''}{num(s, Math.abs(d.tempC))} °C</b></p>
      {w !== 'sun' && <p class="sm-fact sm-light"><small>{tx(s, 'light')}</small><b>{sec < 3600 ? `${Math.floor(sec / 60)} ${unit(s, Math.floor(sec / 60), 'min')} ${Math.round(sec % 60)} ${unit(s, Math.round(sec % 60), 's')}` : amount(s, sec / 3600, 'h')}</b><small>{far(s, km)}</small></p>}
    </section>
  );
}

// ------------------------------------------------------------------ the jump, every frame
const Kid = ({ x, h, c }: { x: number; h: number; c: string }) => <g transform={`translate(${x} ${-h * 24})`}><path d={h > 0.02 ? 'M-3 -11 L-7 -4 M3 -11 L7 -4' : 'M-3 -11 V0 M3 -11 V0'} stroke={c} stroke-width="4" stroke-linecap="round" /><path d={h > 0.02 ? 'M-4 -18 L-11 -24 M4 -18 L11 -24' : 'M-4 -18 L-9 -11 M4 -18 L9 -11'} stroke={c} stroke-width="3.4" stroke-linecap="round" /><rect x="-5.5" y="-21" width="11" height="12" rx="4" fill={c} /><circle cx="0" cy="-26" r="7" fill="#eaf4ff" /><circle cx="1.4" cy="-26" r="4.6" fill="#234a7c" /></g>;
function JumpScene({ s }: { s: SpaceState }) {
  const J = s.game.jump, w = J.world; if (s.game.mode !== 'jump' || !w) return null;
  const k = 24, t = Math.max(0, s.jumpT), here = feet(DATA[w].g, t), home = feet(DATA.earth.g, t), top = jumpHeight(DATA[w].g), up = s.jumpT >= 0;
  return (
    <div class="sm-jump" data-testid="sm-jump" data-landed={J.landed ? '1' : '0'}>
      <svg viewBox="-20 -146 340 166" role="img" aria-label={WORLD_NAME[w][s.lang]} preserveAspectRatio="xMidYMax meet">
        <rect x="-20" y="0" width="98" height="20" fill="#3f7d3b" /><rect x="82" y="0" width="238" height="20" fill={DATA[w].color} />
        <g opacity={up ? 1 : 0.55}>{HEIGHTS.map((h, i) => <g key={h} transform={`translate(${156 + [0, 38, 80, 122][i]} 0)`}><Thing h={h} /></g>)}</g>
        {up && <path d={`M106 ${-top * k} H300`} stroke="#ffd76a" stroke-width="1.5" stroke-dasharray="4 4" opacity={J.landed || t > airTime(DATA[w].g) / 2 ? 1 : 0} />}
        <Kid x={28} h={up ? home : 0} c="#7fd07a" /><Kid x={110} h={up ? here : 0} c="#ffb35c" />
        <text x="28" y="14" text-anchor="middle">{tx(s, 'jumpEarth')}</text><text x="200" y="14" text-anchor="middle" class="dark">{WORLD_NAME[w][s.lang]}</text>
      </svg>
      <p class="sm-air" data-testid="sm-air">{J.landed ? <><b>{num(s, jumpHeight(DATA[w].g), 1)} {s.lang === 'ru' ? 'м' : 'm'}</b> · <b>{num(s, airTime(DATA[w].g), 1)} {tx(s, 'sec')}</b> {tx(s, 'inAir')} · {tx(s, 'jumpEarth')}: 0{s.lang === 'ru' ? ',' : '.'}3 {s.lang === 'ru' ? 'м' : 'm'}, {num(s, airTime(DATA.earth.g), 1)} {tx(s, 'sec')}</> : up ? <b>{num(s, t, 1)} {tx(s, 'sec')}</b> : ' '}</p>
    </div>
  );
}

// ------------------------------------------------------------------ bottom: Molly's line and the buttons of the activity
const Tries = ({ n, of, hits }: { n: number; of: number; hits?: boolean[] }) => <div class="sm-tries" role="img" aria-label={`${Math.min(n, of)} / ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} class={i < n ? (hits && !hits[i] ? 'did' : 'hit') : ''} />)}</div>;
function Actions({ s, a }: P) {
  const g = s.game;
  if (g.mode === 'visit') return (
    <div class="sm-row" data-testid="sm-actions" data-visited={g.visited.size}>
      <Tries n={g.visited.size} of={VISITS} />
      <div class="sm-worlds">{WORLDS.map(w => <button key={w} class={`sm-world ${s.world === w ? 'picked' : ''} ${g.visited.has(w) ? 'seen' : ''}`} data-world={w} aria-pressed={s.world === w} onClick={() => a.world(w)}><WorldPic w={w} /><span>{WORLD_NAME[w][s.lang]}</span></button>)}</div>
    </div>
  );
  if (g.mode === 'size') {
    const Z = g.size, last = Z.step >= STEPS.length - 1;
    if (!s.view.trueSize) return <div class="sm-row" data-testid="sm-actions">{FAR.map(f => <button key={f} class={`sm-btn sm-far ${Z.guess === f ? 'picked' : Z.guess ? 'faded' : 'glow'} ${Z.guess && f === 'street' ? 'right' : ''}`} data-far={f} disabled={Z.guess !== null} onClick={() => a.guessFar(f)}><FarPic f={f} /><span>{FAR_NAME[f][s.lang]}</span></button>)}</div>;
    return (
      <div class="sm-row" data-testid="sm-actions" data-step={Z.step}>
        <Tries n={Z.step} of={STEPS.length - 1} />
        <div class="sm-ruler"><b>{far(s, STEPS[Z.step])}</b><span>{tx(s, 'away')}</span></div>
        {last ? <button class="sm-btn" data-testid="sm-again" onClick={a.sizeAgain}><ModePic m="size" /><span>{tx(s, 'again')}</span></button>
          : <button class="sm-btn glow" data-testid="sm-closer" onClick={a.closer}><Rocket size={64} /><span>{tx(s, 'closer10')}</span></button>}
      </div>
    );
  }
  if (g.mode === 'jump') {
    const J = g.jump, all = J.done.length >= JUMPS;
    return (
      <div class="sm-row" data-testid="sm-actions" data-jumps={J.done.length}>
        <Tries n={J.done.length} of={JUMPS} hits={J.hits} />
        {J.world && !J.landed ? HEIGHTS.map(h => <button key={h} class={`sm-btn sm-high ${J.guess === h ? 'picked' : J.guess ? 'faded' : 'glow'}`} data-height={h} disabled={J.guess !== null} onClick={() => a.guessJump(h)}><HeightPic h={h} /><span>{HEIGHT_NAME[h][s.lang]}</span></button>)
          : all ? <button class="sm-btn" data-testid="sm-again" onClick={a.jumpAgain}><ModePic m="jump" /><span>{tx(s, 'again')}</span></button>
            : JUMP_WORLDS.map(w => <button key={w} class={`sm-btn sm-place ${J.done.includes(w) ? '' : 'glow'}`} data-place={w} disabled={J.done.includes(w)} onClick={() => a.pick(w)}><WorldPic w={w} size={52} /><span>{WORLD_NAME[w][s.lang]}</span></button>)}
      </div>
    );
  }
  const M = g.mars, f = M.flight, fly = f !== null && !M.landed;
  return (
    <div class="sm-row sm-marsrow" data-testid="sm-actions" data-tries={M.tries} data-landed={M.landed ? (f?.hit ? 'hit' : 'miss') : ''}>
      {f ? <div class="sm-ruler" data-testid="sm-flight"><b>{Math.round(f.days * s.part)} {unit(s, Math.round(f.days * s.part), 'd')}</b><span>{M.landed && !f.hit ? `${far(s, missKm(f))} ${tx(s, 'marsFar')}` : tx(s, 'marsTook')}</span></div>
        : <div class="sm-days">
          <label for="sm-day"><small>{tx(s, 'marsDay')}</small><b>{dateText(s, g.launchMs)}</b></label>
          <div class="sm-slide">
            <button class="sm-ic" onClick={() => a.day(M.day - 10)} disabled={M.day <= 0} aria-label={tx(s, 'marsEarth')} data-testid="sm-early"><Icon d="M30 10 L16 24 L30 38" /></button>
            <input id="sm-day" type="range" min={0} max={MAX_DAY} step={1} value={M.day} aria-valuetext={dateText(s, g.launchMs)} onInput={e => a.day(Number((e.target as HTMLInputElement).value))} />
            <button class="sm-ic" onClick={() => a.day(M.day + 10)} disabled={M.day >= MAX_DAY} aria-label={tx(s, 'marsLate')} data-testid="sm-late"><Icon d="M18 10 L32 24 L18 38" /></button>
          </div>
        </div>}
      {M.landed ? <button class={`sm-btn ${f?.hit ? '' : 'glow'}`} data-testid="sm-retry" onClick={a.marsRetry}><ModePic m="mars" /><span>{tx(s, 'marsRetry')}</span></button>
        : <button class={`sm-btn sm-go ${fly ? '' : 'glow'}`} data-testid="sm-launch" disabled={fly} onClick={a.launch}><Rocket size={70} /><span>{tx(s, 'marsLaunch')}</span></button>}
    </div>
  );
}
function Says({ s, a }: P) {
  const l = s.line;
  return (
    <div class={`sm-says ${s.say}`} data-testid="sm-says">
      <img src="/assets/molly/molly-avatar-256.png" alt="" width="54" height="54" />
      <p role="status" aria-live="polite">{l[s.lang]}</p>
      {l.claims.length > 0 && <WhyChip claims={l.claims} line={l[s.lang]} lang={s.lang} links={false} />}
      <button class="sm-ic sm-hear" onClick={a.hear} aria-label={tx(s, 'sound')} title={tx(s, 'sound')} data-testid="sm-hear"><Icon d="M8 18 H16 L26 9 V39 L16 30 H8 Z M33 17 a10 10 0 0 1 0 14" /></button>
    </div>
  );
}
function Side({ s, a }: P) {
  if (s.game.mode !== 'visit') return null;
  return (
    <div class="sm-view">
      <button class="sm-ic" onClick={() => a.zoom(0.6)} aria-label={tx(s, 'zoomIn')} title={tx(s, 'zoomIn')} data-testid="sm-in"><Icon d="M24 10 V38 M10 24 H38" /></button>
      <button class="sm-ic" onClick={() => a.zoom(1.67)} aria-label={tx(s, 'zoomOut')} title={tx(s, 'zoomOut')} data-testid="sm-out"><Icon d="M10 24 H38" /></button>
      <button class="sm-ic" onClick={a.overview} aria-label={tx(s, 'all')} title={tx(s, 'all')} data-testid="sm-all"><Icon d="M4 24 a20 9 0 1 0 40 0 a20 9 0 1 0 -40 0 M22 24 h4" /></button>
      <button class="sm-ic" onClick={a.fast} aria-pressed={s.fast} aria-label={tx(s, 'fast')} title={tx(s, 'fast')} data-testid="sm-fast"><Icon d="M8 12 L22 24 L8 36 Z M26 12 L40 24 L26 36 Z" fill={s.fast} /></button>
      {!s.live && <button class="sm-ic" onClick={a.now} aria-label={tx(s, 'now')} title={tx(s, 'now')} data-testid="sm-now"><Icon d="M24 6 a18 18 0 1 0 .1 0 M24 14 V25 L32 30" /></button>}
    </div>
  );
}
/** the little path shows sources as plain text (docs/specs: U19) */
const LITTLE = new URLSearchParams(location.search).get('path') === 'little';
let rows: { name: string; day: string; best: number }[] | null = null;
/** worked out once, when a grown-up opens the page: 11 x 361 flights */
const checked = () => rows ??= LAUNCHES.map(r => ({ ...r, best: bestDay(Date.parse(r.day)) }));
function About({ s, a }: P) {
  const box = useRef<HTMLDivElement>(null), ru = s.lang === 'ru', links = !LITTLE;
  useEffect(() => { box.current?.focus(); const k = (e: KeyboardEvent) => { if (e.key === 'Escape') a.about(false); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return (
    <div class="sm-about" role="dialog" aria-modal="true" aria-label={tx(s, 'about')} tabIndex={-1} ref={box} data-testid="sm-aboutbox">
      <div class="sm-aboutin">
        <button class="sm-ic sm-x" onClick={() => a.about(false)} aria-label={tx(s, 'close')}>✕</button>
        <h2>{tx(s, 'about')}</h2>
        {ABOUT.map(l => <p key={l.en}>{l[s.lang]} <WhyChip claims={l.claims} line={l[s.lang]} lang={s.lang} links={links} /></p>)}
        <h3>{ru ? 'Проверка: настоящие старты к Марсу и лучший день по нашей модели' : 'The check: real launches to Mars next to the best day of our model'}</h3>
        <table>
          <thead><tr><th>{ru ? 'Аппарат' : 'Spacecraft'}</th><th>{ru ? 'Настоящий старт' : 'Real launch'}</th><th>{ru ? 'Лучший день модели' : 'Best day of the model'}</th></tr></thead>
          <tbody>{checked().map(r => { const ms = Date.parse(r.day), d = r.best; return <tr key={r.name}><td>{r.name}</td><td>{dateText(s, ms)}</td><td>{d === 0 ? (ru ? 'тот же день' : 'the same day') : ru ? `на ${Math.abs(d)} ${ru3(d, 'день', 'дня', 'дней')} ${d > 0 ? 'позже' : 'раньше'}` : `${Math.abs(d)} days ${d > 0 ? 'later' : 'earlier'}`}</td></tr>; })}</tbody>
        </table>
        <p>{ru ? 'Настоящие аппараты летят быстрее или медленнее половины эллипса, поэтому дни не совпадают точно. Но все старты попадают в те же сезоны, примерно раз в 26 месяцев.' : 'Real spacecraft fly a little faster or slower than half an ellipse, so the days do not match exactly. But every launch falls into the same season, about once in 26 months.'} <WhyChip claims={['space-window']} line={ru ? 'Проверка по настоящим стартам' : 'Checked with real launches'} lang={s.lang} links={links} /></p>
        <p><small>{ru ? 'Программы и данные' : 'Software and data'}: Astronomy Engine (Don Cross, MIT), d3-celestial (Olaf Frohn, BSD-3), Natural Earth (public domain), NASA Planetary Fact Sheets, JPL DE421. {ru ? 'NASA не участвует в этой игре и не одобряет её.' : 'NASA does not take part in this game and does not endorse it.'}</small></p>
      </div>
    </div>
  );
}

function Live({ s }: { s: SpaceState }) {
  const [, tick] = useState(0);
  useEffect(() => { live = () => tick(n => n + 1); return () => { live = () => {}; }; }, []);
  return <><Marks s={s} /><JumpScene s={s} /></>;
}
function App({ s, a }: P) {
  const [, tick] = useState(0);
  useEffect(() => { redraw = () => tick(n => n + 1); redraw(); return () => { redraw = () => {}; }; }, []);
  return (
    <div class={`sm ${s.calm ? 'calm' : ''}`} data-mode={s.game.mode} data-moving={s.view.moving ? '1' : '0'}>
      <Live s={s} />
      <Top s={s} a={a} />
      <Plate s={s} />
      <Side s={s} a={a} />
      {s.game.mode === 'visit' && s.world && <aside class="sm-side"><Card s={s} /></aside>}
      <footer class="sm-bottom"><Says s={s} a={a} /><Actions s={s} a={a} /></footer>
      {s.stars && <div class="sm-toast" role="status" data-testid="sm-toast">{s.stars}</div>}
      {s.won && <div class="sm-won" aria-hidden="true" data-testid="sm-won"><ModePic m={s.won} /></div>}
      {s.blocked && <div class="sm-toast" role="status">{tx(s, 'blocked')}</div>}
      {s.about && <About s={s} a={a} />}
    </div>
  );
}
let redraw = () => {}, live = () => {};
/** the panels */
export const paint = () => redraw();
/** labels, rocket and the jump: every frame */
export const paintLive = () => live();
export const mount = (s: SpaceState, a: SpaceApi, el: HTMLElement) => render(<App s={s} a={a} />, el);
