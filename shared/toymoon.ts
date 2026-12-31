// 🧸 Toy Moon: a safe playground island for the youngest players (5–7 years).
// No reading needed: pictures, big buttons and one short line. No monsters, no raids, no damage, no Molly Stars —
// little ones collect 🌟 stickers instead, unlock hats for their astronaut, and help their family's team
// (every 5 right answers charge the team's batteries: +25% at night for 10 minutes).
import { mulberry32 } from './rng';

export const TOY = { x: 30, z: 248, r: 30, h: 2.6 };
/** Portals: on the plaza (to Toy Moon) and on Toy Moon (home). */
export const TOY_PORTAL = { x: 7.5, z: -11 };
export const TOY_HOME_PORTAL = { x: TOY.x, z: TOY.z - 20 };
/** Walking into the ring travels, like E does. `armed` = you were outside the ring since the last trip, so standing in it never sends you twice. */
export const TOY_RING = { in: 1.2, out: 2.4 };
export function ringStep(armed: boolean, dist: number): { armed: boolean; go: boolean } {
  if (dist > TOY_RING.out) return { armed: true, go: false };
  return armed && dist < TOY_RING.in ? { armed: false, go: true } : { armed, go: false };
}
export const onToy = (x: number, z: number) => Math.hypot(x - TOY.x, z - TOY.z) < TOY.r + 6;

export type ToyGame = 'count' | 'shapes' | 'sort' | 'pattern' | 'more';
export const TOY_GAMES: { id: ToyGame; icon: string; name: string; say: string }[] = [
  { id: 'count', icon: '👽', name: 'Feed the Aliens', say: 'Count the hungry aliens!' },
  { id: 'shapes', icon: '🚀', name: 'Build the Rocket', say: 'Find the shape that fits!' },
  { id: 'sort', icon: '🧺', name: 'Sort the Carts', say: 'Put it in the right cart!' },
  { id: 'pattern', icon: '💡', name: 'Rocket Lights', say: 'What comes next?' },
  { id: 'more', icon: '⚖️', name: 'Which Has More?', say: 'Which pile has more?' },
];
export const isToyGame = (g: unknown): g is ToyGame => TOY_GAMES.some(x => x.id === g);
/** Where each game's play station stands on Toy Moon (a circle around the middle). */
export const TOY_STATIONS = TOY_GAMES.map((g, i) => {
  const a = (i / TOY_GAMES.length) * Math.PI * 2 + Math.PI / 2;
  return { game: g.id, x: TOY.x + Math.cos(a) * 15, z: TOY.z + Math.sin(a) * 15 };
});

/** One round: what the child sees (no answer inside) — `q` is drawn by the client from these numbers/pictures. */
export interface ToyRound { id: number; game: ToyGame; say: string; q: Record<string, unknown>; choices: string[] }

const SHAPES = [{ e: '🟡', n: 'circle' }, { e: '🔺', n: 'triangle' }, { e: '🟦', n: 'square' }, { e: '⭐', n: 'star' }, { e: '❤️', n: 'heart' }];
const SORT_ITEMS = [{ e: '🪨', n: 'rock', cart: 0 }, { e: '⛏️', n: 'ore', cart: 0 }, { e: '🧊', n: 'ice', cart: 1 }, { e: '❄️', n: 'snowflake', cart: 1 }, { e: '💎', n: 'crystal', cart: 2 }, { e: '🔮', n: 'crystal ball', cart: 2 }];
const SORT_CARTS = ['🪨', '🧊', '💎'];
const LIGHTS = ['🔴', '🔵', '🟢', '🟡', '🟣'];
const FOOD = ['🍎', '🍩', '🥕', '🍪', '🍌'];

/** Make a round (server only — the answer stays on the server). Numbers grow a little with practice (`skill` = right answers so far). */
export function makeToyRound(game: ToyGame, seed: number, skill: number): { round: Omit<ToyRound, 'id'>; answer: number } {
  const r = mulberry32(seed);
  const int = (a: number, b: number) => a + Math.floor(r() * (b - a + 1));
  const shuffle = <T>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const top = skill < 10 ? 5 : 10; // first up to 5, then up to 10
  switch (game) {
    case 'count': {
      const n = int(1, top), food = FOOD[int(0, FOOD.length - 1)];
      const wrong = shuffle([n - 2, n - 1, n + 1, n + 2].filter(v => v >= 1 && v <= top + 2)).slice(0, 2);
      const choices = shuffle([n, ...wrong]);
      return { round: { game, say: `How many aliens? Give each one ${food === '🍎' ? 'an apple' : 'a snack'}! Tap the number.`, q: { aliens: n, food }, choices: choices.map(String) }, answer: choices.indexOf(n) };
    }
    case 'shapes': {
      const want = SHAPES[int(0, SHAPES.length - 1)];
      const others = shuffle(SHAPES.filter(s => s !== want)).slice(0, skill < 10 ? 2 : 3);
      const all = shuffle([want, ...others]);
      return { round: { game, say: `The rocket needs a ${want.n}. Find the ${want.n}!`, q: { hole: want.e, name: want.n }, choices: all.map(s => s.e) }, answer: all.indexOf(want) };
    }
    case 'sort': {
      const it = SORT_ITEMS[int(0, SORT_ITEMS.length - 1)];
      return { round: { game, say: `Where does the ${it.n} go? Tap the right cart!`, q: { item: it.e, name: it.n }, choices: SORT_CARTS }, answer: it.cart };
    }
    case 'pattern': {
      const k = skill < 10 ? 2 : int(2, 3);
      const unit = shuffle(LIGHTS).slice(0, k);
      const len = k * 2 + int(0, k - 1) + 1;
      const seq = Array.from({ length: len }, (_, i) => unit[i % k]);
      const next = unit[len % k];
      const choices = shuffle([...new Set([next, ...shuffle(LIGHTS)])].slice(0, 3));
      return { round: { game, say: 'Look at the rocket lights. What comes next?', q: { seq }, choices }, answer: choices.indexOf(next) };
    }
    case 'more': {
      const a = int(1, top), b0 = int(1, top), b = b0 === a ? (a === top ? a - 1 : a + 1) : b0;
      const fewer = skill >= 10 && r() < 0.4;
      const pick = fewer ? (a < b ? 0 : 1) : (a > b ? 0 : 1);
      return { round: { game, say: fewer ? 'Which pile has FEWER stars?' : 'Which pile has MORE stars?', q: { piles: [a, b], fewer }, choices: ['⬅️', '➡️'] }, answer: pick };
    }
  }
}

/** 🌟 Sticker album: a new sticker every 3 right answers. */
export const STICKERS = ['🚀', '🪐', '👽', '🐸', '🦩', '🐝', '🦊', '🌈', '⭐', '🌙', '☄️', '🛸', '🤖', '🦖', '🐳', '🍩', '🎈', '🎠', '🧸', '🍭', '🦄', '🐙', '🌻', '🏆'];
export const STICKER_EVERY = 3;
export const stickersOf = (right: number) => Math.min(STICKERS.length, Math.floor(right / STICKER_EVERY));
/** 🎩 Hats for the astronaut, unlocked by right answers (0 = no hat). */
export const HATS = [
  { name: 'No hat', icon: '🚫', need: 0 },
  { name: 'Party Hat', icon: '🎉', need: 5 },
  { name: 'Flower', icon: '🌼', need: 15 },
  { name: 'Propeller Cap', icon: '🧢', need: 30 },
  { name: 'Crown', icon: '👑', need: 50 },
];
/** Every 5 right answers: the team's batteries give +25% at night for 10 minutes. */
export const TOY_TURBO_EVERY = 5, TOY_TURBO_MS = 10 * 60_000, TOY_TURBO_MUL = 1.25;
