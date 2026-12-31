// Game feel ("juice"): pure rules for hits and jumps, no DOM and no three.js (tests/shared/juice.test.ts).
// Everything about hits here is only a picture: the server alone decides who is hit, how hard, and where monsters stand.

/** Seconds a jump is forgiven: this long after leaving the ground, and this long before touching it. */
export const JUMP_GRACE = 0.1;
/** Holding Space makes a jump higher: for BOOST_SECS part of gravity is taken away. A short tap still gives the full normal jump. */
export const BOOST_SECS = 0.2;
export const BOOST_SHARE = 0.33;

/** Decides when a ground jump starts and how much gravity the rising player feels. */
export class JumpAssist {
  private sinceGround = Infinity;
  private pressed = 0;
  private boost = 0;
  /** Call once per frame, before the jump. Returns true if a ground jump starts now. */
  step(dt: number, onGround: boolean, press: boolean): boolean {
    this.sinceGround = onGround ? 0 : this.sinceGround + dt;
    this.pressed = press ? JUMP_GRACE : this.pressed - dt;
    if (this.pressed <= 0 || this.sinceGround > JUMP_GRACE) return false;
    this.pressed = 0; this.sinceGround = Infinity; this.boost = BOOST_SECS;
    return true;
  }
  /** Gravity multiplier for this frame. Letting go of Space ends the boost for good. */
  gravity(dt: number, holding: boolean): number {
    if (!holding) this.boost = 0;
    if (this.boost <= 0) return 1;
    const part = Math.min(1, this.boost / dt); // a slow computer must not jump higher
    this.boost -= dt;
    return 1 - BOOST_SHARE * part;
  }
  /** The press was used by something else (an air jump, a swim stroke). */
  used() { this.pressed = 0; }
  /** Knocked, frozen, down or teleported: no jump out of thin air. */
  cancel() { this.pressed = 0; this.sinceGround = Infinity; this.boost = 0; }
}

/** My own hit holds the monster and my hero still for this long. */
export const HOLD_SECS = 0.07;
export const DEFEAT_SECS = 0.24;
/** Calm lights: no hold, and squash and recoil this much smaller. */
export const CALM_SHARE = 0.35;

/** A soft body: squash, recoil, a short hold, and the last "pop" of a beaten monster. Multiply `sy` / `sxz` into a base scale. */
export class Squash {
  sy = 1; sxz = 1;
  /** recoil, metres */
  px = 0; pz = 0;
  hold = 0;
  private age = Infinity;
  private amount = 0;
  private push = 0; private nx = 0; private nz = 0;
  private dying = 0;
  /** where the body was shown when the hold began, relative to where it should be now */
  private off = { x: 0, y: 0, z: 0 };

  get isDying() { return this.dying > 0; }
  /** amount > 0 squashes (a hit, a landing), amount < 0 stretches (take-off). */
  bump(amount: number, calm: boolean) { this.age = 0; this.amount = amount * (calm ? CALM_SHARE : 1); this.push = 0; }
  /** A hit from direction (nx, nz). `mine`: my own hit, with the short hold. */
  hit(nx: number, nz: number, strength: number, mine: boolean, calm: boolean) {
    if (this.isDying) return;
    this.bump(0.34 * strength, calm);
    this.nx = nx; this.nz = nz; this.push = 0.4 * strength * (calm ? CALM_SHARE : 1);
    if (mine && !calm) this.hold = HOLD_SECS;
  }
  defeat() { if (!this.isDying) { this.dying = DEFEAT_SECS; this.hold = 0; } }

  step(dt: number) {
    if (this.hold > 0) this.hold = Math.max(0, this.hold - dt); else this.age += dt;
    const live = this.age < 0.7;
    const q = live ? this.amount * Math.exp(-9 * this.age) * Math.cos(this.age * 30) : 0;
    this.sy = 1 - q; this.sxz = 1 / Math.sqrt(this.sy); // the volume stays the same
    const back = live ? this.push * (this.age / 0.06) * Math.exp(1 - this.age / 0.06) : 0;
    this.px = this.nx * back; this.pz = this.nz * back;
    if (this.dying > 0) { // swell for a moment, then shrink to nothing
      this.dying = Math.max(0, this.dying - dt);
      const k = 1 - this.dying / DEFEAT_SECS;
      const s = k < 0.3 ? 1 + k * 0.8 : Math.max(0.01, 1.24 * (1 - (k - 0.3) / 0.7));
      this.sy = this.sxz = s;
    }
  }
  /** Where to draw the body: held during the hold, then it glides back to the true place. `shown` is changed in place. */
  place(shown: { x: number; y: number; z: number }, x: number, y: number, z: number, dt: number) {
    const o = this.off;
    if (this.hold > 0) { o.x = shown.x - x; o.y = shown.y - y; o.z = shown.z - z; return; }
    const k = Math.exp(-18 * dt);
    o.x *= k; o.y *= k; o.z *= k;
    if (Math.abs(o.x) + Math.abs(o.y) + Math.abs(o.z) < 0.01 || Math.hypot(o.x, o.z) > 3) o.x = o.y = o.z = 0;
    shown.x = x + o.x + this.px; shown.y = y + o.y; shown.z = z + o.z + this.pz;
  }
}

/** The target a hit point belongs to: the nearest one, measured in its own size. */
export function nearestTarget<T>(list: Iterable<T>, x: number, z: number, at: (t: T) => { x: number; z: number; reach: number } | null): T | null {
  let best: T | null = null, bd = 1;
  for (const t of list) {
    const p = at(t); if (!p) continue;
    const d = Math.hypot(p.x - x, p.z - z) / p.reach;
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

/** A random variant that is never the same as the last one (so repeated sounds do not become a machine gun). */
export function nextVariant(n: number, last: number, rnd = Math.random()): number {
  if (last < 0 || last >= n) return Math.floor(rnd * n);
  const k = Math.floor(rnd * (n - 1));
  return k >= last ? k + 1 : k;
}
