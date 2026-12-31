// 🌗 The timing of the flip (docs/specs/glowside.md, slice 2a). Pure: no three.js, so the tests can read it.
/** The flip takes this long to reach the horizon (s); the ground around the player changes in the first tenth of it. */
export const FLIP_SECS = 0.6;
const WAVE_END = 460;

/** How far the flip has come: a wave that starts under the player's feet. Pure, so the tests can check that it never goes back (no flicker). */
export class FlipWave {
  /** the side the player is on (the target of the wave) */
  on = false;
  /** 0 = all normal, 1 = all Glowside (sky, fog, light, sea) */
  k = 0;
  private p = 1;
  start(on: boolean, instant = false) { this.on = on; this.p = instant ? 1 : 0; if (instant) this.k = on ? 1 : 0; }
  step(dt: number) {
    if (this.p >= 1) { this.k = this.on ? 1 : 0; return; }
    this.p = Math.min(1, this.p + dt / FLIP_SECS);
    const e = this.p * this.p * (3 - 2 * this.p);
    this.k = this.on ? Math.max(this.k, e) : Math.min(this.k, 1 - e);
  }
  get moving() { return this.p < 1; }
  /** radius of the wave on the ground (m) */
  get radius() { return this.moving ? 6 + WAVE_END * this.p * this.p : 1e5; }
}
