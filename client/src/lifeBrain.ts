// 🌗 How the flutterers, the burrowers and the flowers of Glowside behave (docs/specs/glowside.md, slice 3b). Pure: no three.js, no DOM.
// They look at MY hero only (the same pattern as ShoreBrain). Nothing hunts, nothing is hurt, nothing can be caught, and nobody ever comes
// to a player: a burrower stays in its burrow, a group keeps KEEP metres from the hero.
import { BURROWS, FLOCKS, FLOWERS, LIT_R, TOUCH } from '../../shared/glowLife';

/** the three lights of Glowside; `plain` is always the first one after a flip */
export const LIGHTS = ['plain', 'flower', 'warm'] as const;
export type LightKind = (typeof LIGHTS)[number];
export const nextLight = (l: LightKind): LightKind => LIGHTS[(LIGHTS.indexOf(l) + 1) % LIGHTS.length];

export interface LifeHero { x: number; z: number; /** standing still · running (Shift) */ still: boolean; run: boolean }

/** middle of a group to the hero at least (m), and how far a flutterer flies from the middle: together never nearer than 1.8 m */
export const KEEP = 3.2, ROAM = 1.4;
/** speed of a group (m/s), and when a hero walks into it (faster than anybody walks or runs), how far it sees a flower in flower light (m), when it has arrived (m) */
const FLY = 4.5, DODGE = 20, SEES = 40, ARRIVED = 4.5;
/** stand still this long (s), this near (m), and the burrower looks out; a runner within SCARE m sends everybody away */
export const WAIT = 3; const LOOK_FROM = 9, SHY = 2.2, SCARE = 10;

export interface Flock { x: number; z: number; /** 0 calm … 1 scattered (they fly higher) */ up: number; /** the flower it visits now, -1 = none */ at: number }
export type LifeEvent = { k: 'flower'; i: number } | { k: 'life'; i: number } | { k: 'led'; i: number };

const to = (v: number, goal: number, d: number) => (v < goal ? Math.min(goal, v + d) : Math.max(goal, v - d));

export class LifeBrain {
  readonly flocks: Flock[] = FLOCKS.map(f => ({ x: f.x, z: f.z, up: 0, at: -1 }));
  /** how far each burrower looks out, 0..1 */
  readonly out = new Float32Array(BURROWS.length);
  /** how far each flower is open, 0..1 */
  readonly open = new Float32Array(FLOWERS.length);
  readonly events: LifeEvent[] = [];
  private wait = 0; private peeps = BURROWS.map(() => false);

  /** A new visit: everybody is at home again. */
  reset() { this.flocks.forEach((f, i) => { f.x = FLOCKS[i].x; f.z = FLOCKS[i].z; f.up = 0; f.at = -1; }); this.out.fill(0); this.wait = 0; this.peeps.fill(false); }

  step(dt: number, me: LifeHero, light: LightKind, opened: readonly number[]) {
    this.events.length = 0;
    const far = (p: { x: number; z: number }) => Math.hypot(p.x - me.x, p.z - me.z);
    FLOWERS.forEach((f, i) => {
      const touched = far(f) < TOUCH; if (touched) this.events.push({ k: 'flower', i });
      this.open[i] = to(this.open[i], touched || opened.includes(i) ? 1 : 0, dt / 0.8);
    });
    this.wait = me.still ? this.wait + dt : 0;
    BURROWS.forEach((b, i) => {
      const d = far(b);
      if (d < SHY || d > LOOK_FROM + 5 || (me.run && d < SCARE)) this.peeps[i] = false;
      else if (d < LOOK_FROM && this.wait >= WAIT) this.peeps[i] = true;
      this.out[i] = to(this.out[i], this.peeps[i] ? 1 : 0, this.peeps[i] ? dt / 1.2 : dt / 0.5);
      if (this.out[i] === 1) this.events.push({ k: 'life', i });
    });
    this.flocks.forEach((f, n) => {
      const d = far(f), scared = me.run && d < SCARE;
      f.up = to(f.up, scared ? 1 : 0, scared ? dt * 1.5 : dt / 3);
      // the nearest flower that stands in my flower light; without one the group stays where it is
      let goal = -1, best = SEES;
      if (light === 'flower') FLOWERS.forEach((q, i) => { const s = Math.hypot(q.x - f.x, q.z - f.z); if (far(q) <= LIT_R && s < best) { best = s; goal = i; } });
      if (scared) this.away(f, me, FLY * 1.3 * dt);
      else {
        if (goal >= 0) {
          const g = this.beside(FLOWERS[goal], me), s = Math.hypot(g.x - f.x, g.z - f.z), k = Math.min(1, FLY * dt / Math.max(s, 1e-6));
          f.x += (g.x - f.x) * k; f.z += (g.z - f.z) * k;
        }
      }
      const e = far(f); if (e < KEEP) this.away(f, me, Math.min(DODGE * dt, KEEP - e)); // I walked into them, or stand between them and the flower
      const at = goal >= 0 && Math.hypot(FLOWERS[goal].x - f.x, FLOWERS[goal].z - f.z) < ARRIVED ? goal : -1;
      if (at >= 0) this.events.push({ k: 'life', i: BURROWS.length + n }, { k: 'led', i: at });
      f.at = at;
    });
  }
  /** the flower itself, or the nearest spot to it that is KEEP m from the hero */
  private beside(q: { x: number; z: number }, me: LifeHero) {
    const dx = q.x - me.x, dz = q.z - me.z, d = Math.hypot(dx, dz);
    if (d >= KEEP + 0.1) return q;
    const ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0; return { x: me.x + ux * (KEEP + 0.1), z: me.z + uz * (KEEP + 0.1) };
  }
  private away(f: Flock, me: LifeHero, step: number) {
    const dx = f.x - me.x, dz = f.z - me.z, d = Math.hypot(dx, dz), ux = d > 0.01 ? dx / d : 1, uz = d > 0.01 ? dz / d : 0;
    f.x += ux * step; f.z += uz * step;
  }
}

/** Sends each find at most once in two seconds, until the server's answer has it. */
export class OnceSender {
  private at = new Map<string, number>(); private last = -1e9;
  offer(key: string, now: number): boolean {
    if (now - this.last < 550 || now - (this.at.get(key) ?? -1e9) < 2000) return false;
    this.at.set(key, now); this.last = now; return true;
  }
}
