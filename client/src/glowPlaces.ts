// 🌗 What the six places of Glowside look like (docs/specs/glowside.md, slice 2b). Everything is built once, in the first second of the
// game, and drawn once invisibly, so nothing compiles at the flip. No lights: what glows is an unlit colour. Shapes follow real sea floors
// (NOAA, USGS, NPS: sources in science/claims.json `glow-*`); the glow, the notes and the speed are made up.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PEARLS, PLACES } from '../../shared/glowFinds';
import { mulberry32 } from '../../shared/rng';
import { heightAt } from '../../shared/terrain';
import { sfx } from './audio';
import { isCalm } from './calm';
import { LENS_AT } from './peekLens';
import { PlaceBrain, RIPPLES, STEPS, STEP_R, type Hero } from './placeBrain';

export const paint = (g: THREE.BufferGeometry, c: number, jitter = 0, rnd = Math.random) => {
  const out = g.index ? g.toNonIndexed() : g, k = 1 + (rnd() - 0.5) * jitter, col = new THREE.Color(c).multiplyScalar(k), n = out.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3);
  out.setAttribute('color', new THREE.BufferAttribute(a, 3)); out.deleteAttribute('uv');
  return out;
};
const PUFFS = 16;

/** x, z, radius, strength of the circle in which the places are drawn (radius 1e5 = everywhere: I am on Glowside). */
const uClip = { value: new THREE.Vector4(0, 0, 1e5, 1) };
/** `outside` = the other way round, for things of the normal side: gone inside the lens.
 *  👁 Seen from home, only the part inside the peek lens is there; in Calm it fades in as a fine grain that stands still. */
export function inLens<T extends THREE.Material>(mat: T, outside = false): T {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uClip = uClip;
    sh.vertexShader = 'varying vec3 vLw;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 lw = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        lw = instanceMatrix * lw;
      #endif
      vLw = (modelMatrix * lw).xyz;`);
    sh.fragmentShader = 'uniform vec4 uClip;\nvarying vec3 vLw;\n' + LENS_AT + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      bool there = distance(lensAt(vLw, uClip.z < 1e4 ? 1.0 : 0.0), uClip.xy) <= uClip.z && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) <= uClip.w;
      if (${outside ? '' : '!'}there) discard;`);
  };
  mat.customProgramCacheKey = () => (outside ? 'lens-out' : 'lens-in');
  return mat;
}

export class GlowPlaces {
  readonly brain = new PlaceBrain();
  private root = new THREE.Group();
  private ripples: THREE.InstancedMesh; private tops: THREE.InstancedMesh; private cracks: THREE.InstancedMesh; private salt: THREE.InstancedMesh; private puffs: THREE.InstancedMesh; private pearls: THREE.InstancedMesh;
  private half: THREE.Mesh; private land: THREE.Mesh; private saltAt: { p: THREE.Vector3; q: THREE.Quaternion; s: number; late: number }[] = []; private puffAt: THREE.Vector3;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private pos = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color(); private e = new THREE.Euler();
  private frames = 0;

  constructor(scene: THREE.Scene) {
    const rnd = mulberry32(6021), solid: THREE.BufferGeometry[] = [];
    const y = (x: number, z: number) => heightAt(x, z);
    const put = (g: THREE.BufferGeometry, color: number, x: number, h: number, z: number, jitter = 0.25) => solid.push(paint(g, color, jitter, rnd).translate(x, y(x, z) + h, z));
    const glow = () => inLens(new THREE.MeshBasicMaterial({ color: 0xffffff })), inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; for (let i = 0; i < n; i++) o.setColorAt(i, this.c.set(0xffffff)); this.root.add(o); return o; };
    const lit = glow();

    // 1 · sand ripples: long low ridges; their tops light up behind my feet
    const R = PLACES.ripples;
    this.ripples = inst(new THREE.CapsuleGeometry(0.13, 1.3, 3, 8).rotateZ(Math.PI / 2).scale(1, 0.75, 1.5), lit, RIPPLES.length);
    RIPPLES.forEach((r, i) => { const x = R.x + r.x, z = R.z + r.z; this.ripples.setMatrixAt(i, this.m4.compose(this.pos.set(x, y(x, z) + 0.14, z), this.q.setFromEuler(this.e.set(0, r.a, 0)), this.s.set(1, 1, 1)));
      put(new THREE.CapsuleGeometry(0.42, 1.5, 3, 8).rotateZ(Math.PI / 2).scale(1, 0.4, 1.15).rotateY(r.a), 0x86aede, x, 0, z, 0.1); });

    // 2 · columns: six-sided pillars that fit together like the cracks in one rock, and a honeycomb of low tops in front
    const C = PLACES.columns, hex = (h: number, r = STEP_R * 0.98) => new THREE.CylinderGeometry(r, r, h, 6);
    for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
      const dx = 4.5 + (a + (Math.abs(b) % 2) * 0.5) * STEP_R * Math.sqrt(3), dz = b * STEP_R * 1.5, d = Math.hypot(dx - 4.5, dz); if (d > 3.7) continue;
      const h = 9.5 - d * 1.3 + rnd() * 1.6; put(hex(h), 0x9a8fc4, C.x + dx, h / 2 - 0.3, C.z + dz, 0.8);
    }
    this.tops = inst(new THREE.CylinderGeometry(STEP_R * 0.8, STEP_R * 0.8, 0.05, 6), lit, STEPS.length);
    STEPS.forEach((t, i) => { const x = C.x + t.x, z = C.z + t.z; put(hex(0.5), 0x9a8fc4, x, -0.17, z, 0.3); this.tops.setMatrixAt(i, this.m4.makeTranslation(x, y(x, z) + 0.1, z)); });

    // 3 · salt: little cubes grown into each other
    const S = PLACES.salt;
    put(new THREE.CylinderGeometry(2.4, 3.4, 0.5, 14), 0xb9c0d8, S.x, 0.1, S.z, 0);
    this.salt = inst(new THREE.BoxGeometry(1, 1, 1), inLens(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, emissive: 0x8fa0d8, emissiveIntensity: 0.28 })), 26);
    for (let i = 0; i < 26; i++) { const a = rnd() * 7, d = 0.5 + Math.sqrt(rnd()) * 2.1, s = i === 0 ? 1.9 : 0.5 + rnd() * 1.3 * (1 - d / 4); this.saltAt.push({ p: new THREE.Vector3(S.x + (i ? Math.cos(a) * d : 0), y(S.x, S.z) + 0.3 + (i ? s * 0.3 + Math.max(0, 2.4 - d) * rnd() * 1.5 : 0.8), S.z + (i ? Math.sin(a) * d : 0)), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 1.5, 0)), s, late: rnd() * 0.5 }); this.salt.setColorAt(i, this.c.setHSL(i % 5 ? 0.62 : 0.95, 0.4, 0.6 + (i % 4) * 0.1)); }

    // 4 · the chimney: crooked rings piled up, dark, with rusty and yellow crusts; the "smoke" is water full of tiny minerals
    const V = PLACES.vent; let cx = 0, cz = 0;
    for (let i = 0; i < 11; i++) { const r = 2.1 - i * 0.14 + (rnd() - 0.5) * 0.35; cx += (rnd() - 0.5) * 0.35; cz += (rnd() - 0.5) * 0.35; put(new THREE.CylinderGeometry(r * 0.86, r, 1.15, 11).rotateY(rnd() * 3), [0x776a80, 0x8a7070, 0x9c8468][i % 3], V.x + cx, i * 1.0 + 0.3, V.z + cz); }
    for (const [dx, dz, h] of [[1.9, 0.9, 5], [-1.6, 1.5, 3.4]]) for (let i = 0; i < h; i++) put(new THREE.CylinderGeometry(0.62 - i * 0.07, 0.75 - i * 0.07, 1.1, 9), i % 2 ? 0x8a7070 : 0x776a80, V.x + dx, i + 0.3, V.z + dz);
    this.puffAt = new THREE.Vector3(V.x + cx, y(V.x, V.z) + 11, V.z + cz);
    this.puffs = inst(new THREE.IcosahedronGeometry(1, 2), inLens(new THREE.MeshLambertMaterial({ color: 0x2a2838, transparent: true, opacity: 0.6, depthWrite: false })), PUFFS);

    // 5 · pillow lava: round lumps on each other; the cracks between them glow
    const P = PLACES.pillows, lumps: [number, number, number, number][] = [];
    for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; lumps.push([Math.cos(a) * 2.1, 0.55, Math.sin(a) * 2.1, 1.25 + rnd() * 0.3]); }
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + 0.4; lumps.push([Math.cos(a) * 1.2, 1.9, Math.sin(a) * 1.2, 1.2 + rnd() * 0.2]); }
    lumps.push([0.1, 3.1, 0, 1.3]);
    for (let i = 0; i < 14; i++) { const a = rnd() * 7, d = 4.6 + rnd() * 5; if (PEARLS.some(p => Math.hypot(P.x + Math.cos(a) * d - p.x, P.z + Math.sin(a) * d - p.z) < 2)) continue; lumps.push([Math.cos(a) * d, 0.02, Math.sin(a) * d, 0.7 + rnd() * 0.3]); } // low ones, to walk over
    this.cracks = inst(new THREE.TorusGeometry(1, 0.055, 6, 26).rotateX(Math.PI / 2), lit, lumps.length);
    lumps.forEach(([dx, h, dz, r], i) => {
      const sy = h < 0.1 ? 0.28 : 0.72; put(new THREE.SphereGeometry(r, 16, 11).scale(1.25, sy, 1).rotateY(i * 1.3), 0x7d6e98, P.x + dx, h, P.z + dz);
      this.cracks.setMatrixAt(i, this.m4.compose(this.pos.set(P.x + dx, y(P.x + dx, P.z + dz) + h + r * sy * 0.45, P.z + dz), this.q.setFromEuler(this.e.set(0.25 * Math.sin(i * 2), i * 1.3, 0.25 * Math.cos(i * 3))), this.s.set(r * 1.14, 1, r * 0.92)));
    });

    // 6 · nodules: potatoes of metal all over the sand; the big one opens and shows its rings around a small shark tooth
    const N = PLACES.nodules, lump = 0x94786a;
    for (let i = 0; i < 80; i++) { const a = rnd() * 7, d = 2.6 + Math.sqrt(rnd()) * 11, r = 0.14 + rnd() * 0.3; put(new THREE.IcosahedronGeometry(r, 1).scale(1.2, 0.75, 1), lump, N.x + Math.cos(a) * d, r * 0.4, N.z + Math.sin(a) * d, 0.5); }
    const cut = (side: number) => {
      const parts = [paint(new THREE.SphereGeometry(1.5, 20, 12, 0, Math.PI).rotateY(side > 0 ? 0 : Math.PI), lump)];
      for (let k = 0; k < 7; k++) parts.push(paint(new THREE.CircleGeometry(1.5 - k * 0.19, 26).rotateY(side > 0 ? Math.PI : 0).translate(0, 0, side * (-0.004 - k * 0.006)), k % 2 ? 0xe0b48a : 0x7a5f58));
      parts.push(paint(new THREE.ConeGeometry(0.2, 0.42, 3).scale(1, 1, 0.3).translate(0, 0, side * -0.07), 0xf4f0e2));
      return parts;
    };
    const ny = y(N.x, N.z) + 1.15;
    solid.push(...cut(1).map(g => g.rotateY(-0.5).translate(N.x, ny, N.z + 0.1)));
    const mat = inLens(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, flatShading: true, emissive: 0x20263c, emissiveIntensity: 0.55 }));
    const other = cut(-1); this.half = new THREE.Mesh(mergeGeometries(other)!, mat); for (const g of other) g.dispose();
    this.half.position.set(N.x, ny, N.z); this.half.frustumCulled = false; this.half.castShadow = true; this.root.add(this.half);

    // 🟡 the pearls
    this.pearls = inst(new THREE.SphereGeometry(0.38, 18, 12), lit, PEARLS.length);

    const land = this.land = new THREE.Mesh(mergeGeometries(solid)!, mat); for (const g of solid) g.dispose();
    land.frustumCulled = false; land.castShadow = land.receiveShadow = true; this.root.add(land);
    this.root.visible = true; scene.add(this.root);
    this.draw(0, []);
  }

  private tint(o: THREE.InstancedMesh, i: number, dark: number, bright: number, k: number) { o.setColorAt(i, this.c.set(dark).lerp(this.c2.set(bright), k)); }
  private c2 = new THREE.Color();

  /** 👁 where the places are drawn (see uClip) */
  clip(x: number, z: number, r: number, k: number) { uClip.value.set(x, z, r, k); }

  /** Every frame. `shown` = I am on Glowside, `peek` = the peek lens is open at home beside a place (only looking: nothing answers there).
   *  `me` = my hero when he is on the other side and playing. Returns the pearl he touches, or -1. */
  update(t: number, dt: number, shown: boolean, peek: boolean, me: Hero | null, found: readonly number[]): number {
    this.root.visible = shown || peek || ++this.frames < 4;
    this.land.castShadow = this.half.castShadow = shown; // the shadow of a whole chimney must not lie on the sea at home
    if (!shown) { if (peek) this.draw(t, found); return -1; }
    const hit = me ? this.brain.step(dt, me, found) : -1;
    if (me) for (const s of this.brain.sounds) { if (s.k === 'note') sfx.glowNote(s.i); else if (s.k === 'puff') sfx.glowPuff(); else if (s.k === 'lava') sfx.glowLava(); else sfx.glowOpen(); }
    this.draw(t, found);
    return hit;
  }

  private draw(t: number, found: readonly number[]) {
    const b = this.brain, calm = isCalm();
    for (let i = 0; i < RIPPLES.length; i++) this.tint(this.ripples, i, 0x3f86b4, 0xb8fff4, b.ripple[i]);
    for (let i = 0; i < STEPS.length; i++) this.tint(this.tops, i, 0x8a7cc0, 0xffe9a8, b.step_[i]);
    for (let i = 0; i < this.cracks.count; i++) this.tint(this.cracks, i, 0x7a3426, 0xffb057, b.crack);
    this.saltAt.forEach((c, i) => { const g = i === 0 ? 0.7 + 0.3 * b.grow : 0.12 + 0.88 * THREE.MathUtils.smoothstep(b.grow, c.late, c.late + 0.5); this.salt.setMatrixAt(i, this.m4.compose(c.p, c.q, this.s.setScalar(c.s * g))); });
    for (let i = 0; i < PUFFS; i++) { // in Calm the plume stands still
      const k = ((calm ? 0 : t * 0.09) + i / PUFFS) % 1, w = (0.5 + k * 2.2) * (0.75 + 0.6 * b.puff) * Math.min(1, (1 - k) * 4);
      this.puffs.setMatrixAt(i, this.m4.compose(this.pos.set(this.puffAt.x + Math.sin(i * 2.4) * k * 1.6 + k * 2, this.puffAt.y + k * (8 + 6 * b.puff), this.puffAt.z + Math.cos(i * 1.7) * k * 1.6), this.q.identity(), this.s.setScalar(Math.max(w, 1e-3))));
    }
    this.half.position.z = PLACES.nodules.z + 0.1 - b.open * 1.5; this.half.position.x = PLACES.nodules.x + b.open * 2.4; this.half.rotation.y = -0.5 - b.open * 1.9;
    PEARLS.forEach((p, i) => { const got = found.includes(i); this.pearls.setMatrixAt(i, this.m4.compose(this.pos.set(p.x, heightAt(p.x, p.z) + 1 + (calm ? 0 : Math.sin(t * 1.6 + i) * 0.12), p.z), this.q.identity(), this.s.setScalar(got ? 1e-4 : 1))); this.pearls.setColorAt(i, this.c.set(0xfff2b0)); });
    for (const o of [this.ripples, this.tops, this.cracks, this.pearls]) o.instanceColor!.needsUpdate = true;
    for (const o of [this.salt, this.puffs, this.pearls]) o.instanceMatrix.needsUpdate = true;
  }
}
