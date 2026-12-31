// 🌗 The six places of Glowside, the part without pictures (docs/specs/glowside.md, slice 2b): what my hero does there and what answers.
// It looks at MY hero only, never at a clock: nothing here is paid, counted or timed.
import { PEARLS, PEARL_TAKE, PLACES, type GlowPlace } from '../../shared/glowFinds';

export interface Hero { x: number; z: number; ground: boolean; speed: number }
export type PlaceSound = { k: 'note'; i: number } | { k: 'puff' } | { k: 'lava' } | { k: 'open' };

/** ripple lines: 11 lines of 14 pieces, 1.5 m apart (from the middle of the place) */
export const RIPPLES = Array.from({ length: 11 * 14 }, (_, n) => { const row = Math.floor(n / 14), c = n % 14, x = (c - 6.5) * 1.5; return { x, z: (row - 5) * 1.7 + Math.sin(c * 0.55 + row * 0.35) * 0.45, a: -Math.cos(c * 0.55 + row * 0.35) * 0.16 }; });
/** flat column tops to step on: a honeycomb in front of the tall columns; `note` counts up from the left */
const HEX = 1.05;
export const STEPS = [0, 1, 2].flatMap(col => [-2, -1, 0, 1, 2].map(r => ({ x: -1.4 - (col + (Math.abs(r) % 2) * 0.5) * HEX * Math.sqrt(3), z: r * HEX * 1.5, note: (r + 2) + col * 5 })));
export const STEP_R = HEX;

const fade = (v: number, dt: number, secs: number) => Math.max(0, v - dt / secs);

export class PlaceBrain {
  /** 0..1 light of every ripple piece / every column top; the pillows' cracks; how far the crystals grew; the chimney's puff; how open the lump is */
  readonly ripple = new Float32Array(RIPPLES.length);
  readonly step_ = new Float32Array(STEPS.length);
  crack = 0; grow = 0; puff = 0; open = 0;
  readonly sounds: PlaceSound[] = [];
  private under = -1; private wasGround = true; private atVent = false; private atLump = false;

  /** One frame. Returns the pearl my hero touches (not found yet), or -1. */
  step(dt: number, me: Hero, found: readonly number[]): number {
    this.sounds.length = 0;
    const at = (k: GlowPlace) => ({ x: me.x - PLACES[k].x, z: me.z - PLACES[k].z });
    const r = at('ripples'), walking = me.ground && me.speed > 0.5 && Math.hypot(r.x, r.z) < 20;
    for (let i = 0; i < RIPPLES.length; i++) {
      const d = walking ? Math.hypot(RIPPLES[i].x - r.x, RIPPLES[i].z - r.z) : 99;
      this.ripple[i] = Math.max(fade(this.ripple[i], dt, 2.5), d < 3 ? 1 - d / 6 : 0);
    }
    const c = at('columns'); let on = -1, best = STEP_R;
    if (me.ground) for (let i = 0; i < STEPS.length; i++) { const d = Math.hypot(STEPS[i].x - c.x, STEPS[i].z - c.z); if (d < best) { best = d; on = i; } }
    if (on >= 0 && on !== this.under) this.sounds.push({ k: 'note', i: STEPS[on].note });
    this.under = on;
    for (let i = 0; i < STEPS.length; i++) this.step_[i] = i === on ? 1 : fade(this.step_[i], dt, 1.2);
    // the crystals grow while somebody stands still beside them, and slowly wait small again when nobody is there
    const s = at('salt'), sd = Math.hypot(s.x, s.z);
    if (sd < 14 && me.speed < 0.5) this.grow = Math.min(1, this.grow + dt / 4); else if (sd > 25) this.grow = fade(this.grow, dt, 10);
    const v = at('vent'), vNear = Math.hypot(v.x, v.z) < 8;
    if (vNear && !this.atVent) this.sounds.push({ k: 'puff' });
    this.atVent = vNear; this.puff = vNear ? Math.min(1, this.puff + dt) : fade(this.puff, dt, 4);
    const p = at('pillows');
    if (me.ground && !this.wasGround && Math.hypot(p.x, p.z) < 14) { this.crack = 1; this.sounds.push({ k: 'lava' }); }
    else this.crack = fade(this.crack, dt, 4);
    this.wasGround = me.ground;
    const n = at('nodules'), nNear = Math.hypot(n.x, n.z) < 5.5;
    if (nNear && !this.atLump) this.sounds.push({ k: 'open' });
    this.atLump = nNear; this.open = nNear ? Math.min(1, this.open + dt * 1.2) : fade(this.open, dt, 2);
    for (let i = 0; i < PEARLS.length; i++) if (!found.includes(i) && Math.hypot(PEARLS[i].x - me.x, PEARLS[i].z - me.z) < PEARL_TAKE) return i;
    return -1;
  }
}

/** Sends `pearl` at most once a second for the same pearl, until `you.glow` has it. */
export class PearlSender {
  private last = -1; private at = -1e9;
  offer(i: number, now: number): boolean {
    if (i < 0 || (i === this.last && now - this.at < 1000) || now - this.at < 250) return false;
    this.last = i; this.at = now; return true;
  }
}
