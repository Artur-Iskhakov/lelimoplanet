// 🪱 The Worm Terrarium (docs/specs/worm-lab.md section 8): small worms crawl in a sealed dish; E = tap the glass and they back away.
// Many taps make a smaller answer (habituation) and a rest brings it back. Client only: nothing is saved, nothing is paid.
import * as THREE from 'three';

/** One tap keeps this share of the answer; a rest brings it back with this time constant. The SHAPE follows real worms, the numbers are ours. */
export const KEEP = 0.72, REST_S = 25, TAP_GAP_S = 0.8;
/** Below this the worms hardly move: "they got used to it". */
export const USED_TO = 0.35;

export type TapWords = 'first' | 'again' | 'less' | 'used' | 'rested';
export const TAP_TEXT: Record<TapWords, string> = {
  first: '👆 Tap! These computer worms crawl backwards. Tap again and again! With real pets: look, don\'t tap.',
  again: '👆 Tap! They crawl backwards.',
  less: '👆 Tap! They go back only a little now.',
  used: '👆 They hardly move. They got used to the tap! Now let them rest for a minute.',
  rested: '👆 They had a rest, and they crawl backwards again!',
};
/** Which science claims each line stands on (science/claims.json). */
export const TAP_CLAIMS: Record<TapWords, string[]> = {
  first: ['terrarium-tap'], again: ['terrarium-tap'], less: ['terrarium-habituation'], used: ['terrarium-habituation'], rested: ['terrarium-habituation'],
};

/** How strongly the worms of one dish answer a tap: 1 = fresh. */
export class Habit {
  private level = 1; private at = -Infinity; private taps = 0; private wasUsed = false;
  /** the answer a tap would get at time t (seconds) */
  strength(t: number) { return this.taps ? 1 - (1 - this.level) * Math.exp(-Math.max(0, t - this.at) / REST_S) : 1; }
  /** Tap the glass. null = too soon after the last tap. */
  tap(t: number): { answer: number; words: TapWords } | null {
    if (t - this.at < TAP_GAP_S) return null;
    const answer = this.strength(t);
    let words: TapWords = !this.taps ? 'first' : answer < USED_TO ? 'used' : answer < 0.65 ? 'less' : 'again';
    if (this.wasUsed && answer >= 0.7) { words = 'rested'; this.wasUsed = false; }
    if (words === 'used') this.wasUsed = true;
    this.level = answer * KEEP; this.at = t; this.taps++;
    return { answer, words };
  }
}

const WORMS = 5, SEGS = 18, MAX_DISHES = 4, SEE = 26, LEN = 0.52, SPEED = 0.09, BACK = 0.34;
/** height of the jelly the worms crawl on, above the ground (models.ts builds the dish) */
export const DISH_Y = 0.94;

/** A worm follows its own wavy track, so backing up is the same track the other way round. */
export function trackAt(worm: number, s: number, out: { x: number; z: number }) {
  const a0 = worm * 1.2566, r = 0.3 + (worm % 3) * 0.06, a = s / r;
  const w = r + Math.sin(s * 19) * 0.042;
  out.x = Math.cos(a0) * 0.36 + Math.cos(a) * w; out.z = Math.sin(a0) * 0.36 + Math.sin(a) * w;
  return out;
}

const UP = new THREE.Vector3(0, 1, 0);
interface Dish { habit: Habit; s: number[]; back: number[] }
export interface DishSpot { id: number; x: number; y: number; z: number }

/** Every worm of the nearest dishes in ONE draw call. */
export class TerrariumView {
  private dishes = new Map<number, Dish>();
  readonly mesh: THREE.InstancedMesh;
  private m4 = new THREE.Matrix4(); private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private o = { x: 0, z: 0 }; private o2 = { x: 0, z: 0 };

  constructor(scene: THREE.Scene) {
    this.mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardMaterial({ color: 0xf3e3c4, roughness: 0.45, emissive: 0x6b5632, emissiveIntensity: 0.45 }), MAX_DISHES * WORMS * SEGS);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.visible = false;
    scene.add(this.mesh);
  }
  private dish(id: number) {
    let d = this.dishes.get(id);
    if (!d) { d = { habit: new Habit(), s: Array.from({ length: WORMS }, (_, i) => i * 0.7 + (id % 7) * 0.3), back: new Array(WORMS).fill(0) }; this.dishes.set(id, d); }
    return d;
  }
  /** Tap the glass of a dish; null = too soon. */
  tap(id: number, t: number) {
    const d = this.dish(id), r = d.habit.tap(t);
    if (r) for (let i = 0; i < WORMS; i++) d.back[i] = BACK * r.answer * (0.8 + 0.1 * (i % 3));
    return r;
  }
  /** How far the worms of a dish still have to back up (for tests). */
  backing(id: number) { return Math.max(0, ...(this.dishes.get(id)?.back ?? [0])); }
  update(dt: number, px: number, pz: number, spots: DishSpot[]) {
    const d2 = (s: DishSpot) => (s.x - px) ** 2 + (s.z - pz) ** 2;
    const near = spots.filter(s => d2(s) < SEE * SEE).sort((a, b) => d2(a) - d2(b)).slice(0, MAX_DISHES);
    let n = 0;
    for (const spot of near) {
      const d = this.dish(spot.id);
      for (let w = 0; w < WORMS; w++) {
        if (d.back[w] > 0) { const step = Math.min(d.back[w], SPEED * 3.5 * dt); d.back[w] -= step; d.s[w] -= step; } else d.s[w] += SPEED * dt * (0.8 + 0.1 * w);
        for (let k = 0; k < SEGS; k++) {
          const u = k / (SEGS - 1), s = d.s[w] - u * LEN;
          trackAt(w, s, this.o); trackAt(w, s - LEN / (SEGS - 1), this.o2);
          const dx = this.o.x - this.o2.x, dz = this.o.z - this.o2.z; // each piece is stretched along the body, so the worm looks smooth
          this.q.setFromAxisAngle(UP, Math.atan2(dx, dz));
          const fat = 0.032 * Math.min(1, 0.55 + u * 3, 0.2 + (1 - u) * 2.6); // round head, thin tail
          this.mesh.setMatrixAt(n++, this.m4.compose(this.p.set(spot.x + this.o.x, spot.y + DISH_Y + 0.02, spot.z + this.o.z), this.q, this.v.set(fat, fat, Math.max(fat, Math.hypot(dx, dz) * 1.15))));
        }
      }
    }
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (n) this.mesh.instanceMatrix.needsUpdate = true;
    if (this.dishes.size > 200) for (const id of this.dishes.keys()) if (!spots.some(s => s.id === id)) this.dishes.delete(id);
  }
}
