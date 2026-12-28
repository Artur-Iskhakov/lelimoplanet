// 🪱 Worm Lab: how the body moves (MODEL). A crawling worm slides along its own S-shaped track, so the body is simply a
// piece of one long path: the head draws new path when it goes forward, the tail when it backs up. Pure, no three.js.
// Units: 1 = one body length. x, y = the dish seen from above.

export const POINTS = 129;               // body points from nose (0) to tail (POINTS - 1)
export const DISH_R = 3.1;               // dish radius in body lengths (GAME_RULE: a real 6 cm dish is about 60 worms wide)
const DS = 0.01, WAVE = 0.62, AMP = 0.78; // path step, wave length, how far the path swings (rad)
/** crawling speed in body lengths per second for net drive 1 */
export const SPEED = 0.85;

export class WormBody {
  /** the track, oldest point first */
  private px: number[] = []; private py: number[] = [];
  private headBase: number; private tailBase: number; private headS = 0; private tailS = 0;
  private bend = 0; private tailBend = 0;
  /** nose position on the track, in steps from its first point */
  private at = 0;
  private wasBack = false;
  private wiggle = 0; private quiet = 0;
  /** nose → tail, x and y; and the unit vector towards the worm's back (dorsal) side */
  readonly x = new Float32Array(POINTS); readonly y = new Float32Array(POINTS);
  readonly nx = new Float32Array(POINTS); readonly ny = new Float32Array(POINTS);
  private rnd: () => number;

  constructor(rnd: () => number = Math.random, heading = 0) {
    this.rnd = rnd;
    this.headBase = this.tailBase = heading;
    this.px.push(-0.5 * Math.cos(heading)); this.py.push(-0.5 * Math.sin(heading));
    for (let i = 0; i < 1 / DS; i++) this.grow(false);
    this.at = this.px.length - 1;
    this.pose(0);
  }
  /** keep the track inside the dish: turn towards the middle near the edge */
  private steer(base: number, x: number, y: number): number {
    const r = Math.hypot(x, y);
    if (r < DISH_R * 0.62) return 0;
    let d = Math.atan2(-y, -x) - base;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    return Math.sign(d) * Math.min(Math.abs(d), 1) * 0.055 * Math.min(1, (r / DISH_R - 0.62) / 0.2);
  }
  /** one more step of track in front of the nose */
  private grow(wander = true) {
    const n = this.px.length - 1, x = this.px[n], y = this.py[n];
    if (wander) { this.bend = this.bend * 0.985 + (this.rnd() - 0.5) * 0.0035; this.headBase += this.bend + this.steer(this.headBase, x, y); }
    this.headS += DS;
    const a = this.headBase + AMP * Math.sin((2 * Math.PI * this.headS) / WAVE);
    this.px.push(x + DS * Math.cos(a)); this.py.push(y + DS * Math.sin(a));
  }
  /** one more step of track behind the tail (backing up past the known track) */
  private growTail() {
    const x = this.px[0], y = this.py[0];
    this.tailBend = this.tailBend * 0.985 + (this.rnd() - 0.5) * 0.0035;
    // walking backwards along heading h means the next point lies towards h + π: steer that direction to the middle
    this.tailBase += this.tailBend + this.steer(this.tailBase + Math.PI, x, y);
    const a = this.tailBase + AMP * Math.sin((2 * Math.PI * this.tailS) / WAVE);
    this.tailS -= DS;
    this.px.unshift(x - DS * Math.cos(a)); this.py.unshift(y - DS * Math.sin(a));
    this.at++;
  }
  /** after backing up a worm usually sets off in a new direction: forget the old track in front of the nose and turn */
  private turn() {
    const keep = Math.ceil(this.at) + 1, cut = this.px.length - keep;
    if (cut <= 0) return;
    this.px.length = keep; this.py.length = keep; this.headS -= cut * DS;
    this.bend = 0;
    const n = keep - 1, k = Math.min(n, Math.round(WAVE / DS));
    this.headBase = Math.atan2(this.py[n] - this.py[n - k], this.px[n] - this.px[n - k]) + (this.rnd() < 0.5 ? -1 : 1) * (0.5 + this.rnd() * 0.7);
  }
  /** advance by dt seconds with the net drive of the nerve cells (> 0 forward, < 0 back) */
  step(dt: number, net: number) {
    const move = Math.max(-1, Math.min(1, net)) * SPEED * dt / DS;
    if (move < 0) this.wasBack = true;
    else if (move > 0 && this.wasBack) { this.turn(); this.wasBack = false; }
    this.at += move;
    while (this.at > this.px.length - 2) this.grow();
    while (this.at < 1 / DS + 1) this.growTail();
    const extra = Math.floor(this.at - 4.5 / DS);
    if (extra > 100) { // forget very old track
      this.px.splice(0, extra); this.py.splice(0, extra); this.at -= extra; this.tailS += extra * DS;
      this.tailBase = Math.atan2(this.py[Math.round(WAVE / DS)] - this.py[0], this.px[Math.round(WAVE / DS)] - this.px[0]);
    }
    // no wave runs along the body: only the head keeps swinging a little (Chalfie et al. 1985, AVB + PVC removed)
    this.quiet += ((move === 0 ? 1 : 0) - this.quiet) * Math.min(1, dt * 3);
    this.wiggle += dt;
    this.pose(this.quiet);
  }
  private sample(i: number, a: number[]) { const k = Math.max(0, Math.min(a.length - 2, Math.floor(i))); return a[k] + (a[k + 1] - a[k]) * (i - k); }
  private pose(quiet: number) {
    const n = POINTS - 1;
    for (let i = 0; i < POINTS; i++) { const s = this.at - i / n / DS; this.x[i] = this.sample(s, this.px); this.y[i] = this.sample(s, this.py); }
    this.normals();
    if (quiet > 0.01) {
      for (let i = 0; i < 28; i++) { const f = (1 - i / 28) ** 2 * 0.035 * quiet * Math.sin(this.wiggle * 2.4 - i * 0.09); this.x[i] += this.nx[i] * f; this.y[i] += this.ny[i] * f; }
      this.normals();
    }
  }
  private normals() {
    const n = POINTS - 1;
    for (let i = 0; i < POINTS; i++) {
      const a = Math.max(0, i - 2), b = Math.min(n, i + 2);
      const dx = this.x[a] - this.x[b], dy = this.y[a] - this.y[b], l = Math.hypot(dx, dy) || 1;
      this.nx[i] = -dy / l; this.ny[i] = dx / l;
    }
  }
  /** the slime track behind the tail, newest first (every 4th step), for drawing */
  track(out: Float32Array): number {
    let k = 0;
    for (let i = Math.floor(this.at - 1 / DS); i >= 0 && k < out.length / 2; i -= 4) { out[2 * k] = this.px[i]; out[2 * k + 1] = this.py[i]; k++; }
    return k;
  }
}
