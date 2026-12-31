// 👁 The timing of the peek lens (docs/specs/glowside.md, slice 3a): a circle at my feet that shows the other side. Pure: no three.js, no DOM.
/** radius of the circle (m) · seconds to open or close */
export const LENS_R = 7, LENS_SECS = 0.3;
/** A press shorter than this is a tap: the circle stays by itself for LENS_STAY seconds (for whoever can not hold a key). */
export const LENS_TAP = 0.3, LENS_STAY = 5;
/** At least this long between two openings (s): fast pressing never makes more than three light changes in a second. */
export const LENS_REST = 1;

/** Where a point is, for the circle of the lens: its own x, z; under water (only when the sea has a hole) the spot of the surface through which it is seen,
 *  so the whole hole shows the seabed of the other side and never the wet one behind it. */
export const LENS_AT = `vec2 lensAt(vec3 p, float sea) {
  if (sea <= 0.0 || p.y >= 0.0 || cameraPosition.y <= 0.0) return p.xz;
  return mix(cameraPosition.xz, p.xz, cameraPosition.y / (cameraPosition.y - p.y));
}
`;

export class PeekLens {
  /** 0 = shut, 1 = open */
  a = 0;
  open = false;
  private held = false; private downAt = 0; private stayTill = -1; private latched = false; private openedAt = -1e9;
  /** `now` in seconds of the real clock (on a slow computer the game's own time runs behind the fingers). */
  press(now: number) { if (this.held) return; this.held = true; this.downAt = now; this.latched = now < this.stayTill; }
  release(now: number) {
    if (!this.held) return;
    this.held = false;
    this.stayTill = now - this.downAt < LENS_TAP && !this.latched ? now + LENS_STAY : -1; // a second tap shuts it
  }
  /** Shut at once: the flip takes the picture over. */
  cut() { this.a = 0; this.open = this.held = false; this.stayTill = -1; }
  step(dt: number, now: number, allowed: boolean) {
    if (!allowed) { this.held = false; this.stayTill = -1; }
    if (!this.held && now >= this.stayTill) this.open = false;
    else if (!this.open && now - this.openedAt >= LENS_REST) { this.open = true; this.openedAt = now; }
    this.a = Math.max(0, Math.min(1, this.a + (this.open ? dt : -dt) / LENS_SECS));
  }
}
