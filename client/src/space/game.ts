// 🚀 Space Map: the rules of the four activities (GAME_RULE). Pure: no DOM, no three.js, tested in tests/space/game.test.ts.
//   visit : fly to 5 different worlds
//   size  : guess how far Earth is from a football Sun, then see the real sizes and find Earth
//   jump  : say how high you will jump, then jump; 3 different worlds
//   mars  : choose a launch day so that the rocket and Mars arrive at the same place
// Nothing is locked, nothing can be failed; a wrong guess counts the same as a right one.
import { SPACE_KEY } from '../../../shared/neuro';
import { DAY } from './ephem';
import { plan, type Flight } from './flight';
import { DATA, jumpHeight, nearest, type Height, type JumpWorld, type WorldId } from './worlds';

export const MODES = ['visit', 'size', 'jump', 'mars'] as const;
export type Mode = (typeof MODES)[number];
export const VISITS = 5, JUMPS = 3, MAX_DAY = 850;
export const FAR = ['table', 'room', 'street'] as const;
export type Far = (typeof FAR)[number];
/** camera distance from Earth in the size activity, km: each step is 10 times closer */
export const STEPS = [4.5e8, 4.5e7, 4.5e6, 4.5e5, 4.5e4] as const;

export class SpaceGame {
  mode: Mode = 'visit';
  readonly medals = new Set<Mode>();
  visited = new Set<WorldId>();
  size: { guess: Far | null; step: number } = { guess: null, step: 0 };
  jump: { world: JumpWorld | null; guess: Height | null; landed: boolean; done: JumpWorld[]; hits: boolean[] } = { world: null, guess: null, landed: false, done: [], hits: [] };
  /** day = how many days after today the rocket starts */
  mars: { day: number; flight: Flight | null; landed: boolean; tries: number; hint: boolean } = { day: 0, flight: null, landed: false, tries: 0, hint: false };
  readonly today: number;
  constructor(today: number, medals: readonly Mode[] = []) { this.today = Math.floor(today / DAY) * DAY; for (const m of medals) this.medals.add(m); }
  get next(): Mode | null { return MODES.find(m => !this.medals.has(m)) ?? null; }
  enter(m: Mode) {
    this.mode = m;
    if (m === 'visit') this.visited.clear();
    if (m === 'size') this.size = { guess: null, step: 0 };
    if (m === 'jump') this.jump = { world: null, guess: null, landed: false, done: [], hits: [] };
    if (m === 'mars') this.mars = { day: 0, flight: null, landed: false, tries: 0, hint: false };
  }
  /** true when a medal was just won for the first time */
  private win(m: Mode) { const first = !this.medals.has(m); this.medals.add(m); return first; }

  visit(w: WorldId): boolean { this.visited.add(w); return this.visited.size >= VISITS && this.win('visit'); }

  guessFar(f: Far): boolean { if (this.size.guess) return false; this.size.guess = f; return true; }
  /** ten times closer; true when Earth is reached */
  closer(): boolean { if (!this.size.guess || this.size.step >= STEPS.length - 1) return false; this.size.step++; return this.size.step === STEPS.length - 1; }
  sizeDone(): boolean { return this.win('size'); }

  pick(w: JumpWorld): boolean { const J = this.jump; if ((J.world && !J.landed) || J.done.includes(w)) return false; J.world = w; J.guess = null; J.landed = false; return true; }
  guessJump(h: Height): boolean { const J = this.jump; if (!J.world || J.guess) return false; J.guess = h; return true; }
  land(): { hit: boolean; medal: boolean; all: boolean } | null {
    const J = this.jump; if (!J.world || !J.guess || J.landed) return null;
    const hit = nearest(jumpHeight(DATA[J.world].g)) === J.guess;
    J.landed = true; J.done.push(J.world); J.hits.push(hit);
    const all = J.done.length === JUMPS;
    return { hit, all, medal: all && this.win('jump') };
  }

  get launchMs() { return this.today + this.mars.day * DAY; }
  setDay(d: number) { const M = this.mars; if (M.flight && !M.landed) return; M.flight = null; M.landed = false; M.day = Math.min(MAX_DAY, Math.max(0, Math.round(d))); }
  launch(): Flight | null { const M = this.mars; if (M.flight) return null; M.flight = plan(this.launchMs); M.landed = false; M.tries++; return M.flight; }
  arrive(): { hit: boolean; medal: boolean } | null {
    const M = this.mars; if (!M.flight || M.landed) return null;
    M.landed = true; if (!M.flight.hit) M.hint = true; // from now on the page shows where Mars will be
    return { hit: M.flight.hit, medal: M.flight.hit && this.win('mars') };
  }
}

// ---------------------------------------------------------------- medals are kept in this browser only
export function loadMedals(): Mode[] {
  try { const a = JSON.parse(localStorage.getItem(SPACE_KEY) ?? '[]') as unknown; return Array.isArray(a) ? MODES.filter(m => a.includes(m)) : []; } catch { return []; }
}
export function saveMedals(m: Iterable<Mode>) { try { localStorage.setItem(SPACE_KEY, JSON.stringify([...m])); } catch { /* private mode */ } }
