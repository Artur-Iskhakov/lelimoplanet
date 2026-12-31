// 🌗 What the life of Glowside looks like (docs/specs/glowside.md, slice 3b): striped flowers, burrowers in their mounds, flutterers, and the
// stone signs of the normal side. Built once, drawn once invisibly in the first frames, so nothing compiles later. Six draw calls there, one at
// home. No lights: the stripes and the warm shapes are the emissive colour of materials that are always there.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BURROWS, FLOCKS, FLOWERS, PAIRS, pairAt } from '../../shared/glowLife';
import { FLIP_STONES } from '../../shared/glowside';
import { heightAt } from '../../shared/terrain';
import { isCalm } from './calm';
import { inLens, paint } from './glowPlaces';
import { LifeBrain, ROAM } from './lifeBrain';

const PETALS = 6, GROUP = 5, FLOWER_H = 1.15;

/** Three light lines on a petal that come together at the middle of the flower (black = they do not shine). */
function stripes() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 128;
  const x = c.getContext('2d')!; x.fillStyle = '#000'; x.fillRect(0, 0, 64, 128); x.lineCap = 'round';
  for (const [to, w] of [[8, 5], [32, 7], [56, 5]]) { x.strokeStyle = '#fff'; x.lineWidth = w; x.beginPath(); x.moveTo(32, 124); x.quadraticCurveTo(to, 70, to, 22); x.stroke(); }
  x.fillStyle = '#fff'; x.fillRect(12, 112, 40, 16);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** One petal: 0.95 m long along +z from the middle of the flower, a little hollow, with uv for the stripes. */
function petal() {
  const g = new THREE.PlaneGeometry(1, 1, 6, 8), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, t = p.getY(i) + 0.5, w = 0.12 + 0.27 * Math.sin(Math.min(1, t * 1.12) * Math.PI * 0.86);
    p.setXYZ(i, u * w, 0.07 * u * u + 0.1 * Math.sin(t * Math.PI), t * 0.95 * (1 - 0.1 * u * u)); uv.setXY(i, (u + 1) / 2, t);
  }
  g.computeVertexNormals(); return g;
}
const merged = (parts: THREE.BufferGeometry[]) => { const g = mergeGeometries(parts)!; for (const p of parts) p.dispose(); return g; };

export class GlowLife {
  readonly brain = new LifeBrain();
  private there = new THREE.Group(); private signs: THREE.Mesh;
  private petals: THREE.InstancedMesh; private bodies: THREE.InstancedMesh; private wings: THREE.InstancedMesh; private sleepers: THREE.InstancedMesh;
  private petalMat: THREE.MeshStandardMaterial; private warmMat: THREE.MeshStandardMaterial;
  private drawnOpen = new Float32Array(FLOWERS.length).fill(-1);
  private frames = 0;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private pos = new THREE.Vector3(); private s = new THREE.Vector3(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private c = new THREE.Color();

  constructor(scene: THREE.Scene) {
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; this.there.add(o); return o; };
    const solid = () => inLens(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, emissive: 0x2a2444, emissiveIntensity: 0.6 }));

    // 🌼 flowers: stem, two leaves and the round middle in one piece, petals on their own (they open)
    const stems = inst(merged([
      paint(new THREE.CylinderGeometry(0.045, 0.07, FLOWER_H, 7).translate(0, FLOWER_H / 2, 0), 0x4fa08e), paint(new THREE.SphereGeometry(0.19, 12, 8).scale(1, 0.7, 1).translate(0, FLOWER_H + 0.03, 0), 0xffe08a),
      ...[-1, 1].map(k => paint(new THREE.SphereGeometry(0.22, 8, 6).scale(1.5, 0.18, 0.6).rotateZ(k * 0.5).translate(k * 0.28, 0.32, 0), 0x3f8a7c)),
    ]), solid(), FLOWERS.length);
    this.petalMat = inLens(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, side: THREE.DoubleSide, emissive: 0xfff2a0, emissiveMap: stripes(), emissiveIntensity: 0 }));
    this.petals = inst(petal(), this.petalMat, FLOWERS.length * PETALS);
    FLOWERS.forEach((f, i) => {
      stems.setMatrixAt(i, this.m4.makeTranslation(f.x, heightAt(f.x, f.z), f.z));
      for (let k = 0; k < PETALS; k++) this.petals.setColorAt(i * PETALS + k, this.c.set([0xe9dcff, 0xd6ecff, 0xffe0f4][i % 3]));
    });

    // 🐾 burrows: a round mound with a hole on top; the sleepy one comes up out of the hole
    const mounds = inst(merged([
      paint(new THREE.LatheGeometry([[1.75, -0.15], [1.45, 0.25], [1.05, 0.62], [0.78, 0.74], [0.62, 0.68], [0.55, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 22), 0x6b5aa0),
      paint(new THREE.CircleGeometry(0.6, 20).rotateX(-Math.PI / 2).translate(0, 0.32, 0), 0x0c0a1c),
    ]), solid(), BURROWS.length);
    BURROWS.forEach((b, i) => { mounds.setMatrixAt(i, this.m4.makeTranslation(b.x, heightAt(b.x, b.z), b.z)); });
    const eye = (s: number) => [paint(new THREE.SphereGeometry(0.1, 10, 8).translate(s * 0.17, 0.12, 0.4), 0xffffff), paint(new THREE.SphereGeometry(0.055, 8, 6).translate(s * 0.17, 0.11, 0.48), 0x1a1630)];
    this.warmMat = inLens(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, emissive: 0xff7a1e, emissiveIntensity: 0 }));
    this.sleepers = inst(merged([
      paint(new THREE.SphereGeometry(0.48, 18, 14).scale(1, 1.05, 0.95), 0xc9a58c), paint(new THREE.SphereGeometry(0.09, 8, 6).scale(1.3, 0.8, 1).translate(0, -0.02, 0.47), 0x7a4a52),
      ...[-1, 1].flatMap(s => [...eye(s), paint(new THREE.SphereGeometry(0.15, 10, 8).scale(1, 1, 0.5).translate(s * 0.34, 0.4, 0), 0xb08a78)]),
    ]), this.warmMat, BURROWS.length);

    // 🦋 flutterers: a small long body, two round wings that beat slowly
    const n = FLOCKS.length * GROUP;
    this.bodies = inst(paint(new THREE.CapsuleGeometry(0.055, 0.22, 3, 8).rotateX(Math.PI / 2), 0x5b4a8c), solid(), n);
    this.wings = inst(new THREE.CircleGeometry(0.2, 14).scale(1, 1.25, 1).rotateX(-Math.PI / 2).translate(0.2, 0, 0), inLens(new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide })), n * 2);
    for (let i = 0; i < n * 2; i++) this.wings.setColorAt(i, this.c.set([0x8ff5e4, 0xffd0f0, 0xcfe08a][Math.floor(i / 2 / GROUP)]));

    // 🪨 the signs of the normal side: a flat stone with the shape of what lives at this spot on the other side, on both faces
    const parts: THREE.BufferGeometry[] = [];
    for (const p of PAIRS) {
      const at = pairAt(p), st = FLIP_STONES.reduce((a, b) => (Math.hypot(b.x - at.x, b.z - at.z) < Math.hypot(a.x - at.x, a.z - at.z) ? b : a)), yaw = Math.atan2(st.x - at.x, st.z - at.z);
      const g = [paint(new THREE.CylinderGeometry(0.62, 0.72, 0.24, 9).rotateX(Math.PI / 2).scale(1, 1.15, 1).translate(0, 0.72, 0), 0x6e6873)];
      for (const f of [0, Math.PI]) {
        const put = (h: THREE.BufferGeometry, c: number, x: number, y: number, z = 0.13) => g.push(paint(h.translate(x, y + 0.72, z), c).rotateY(f));
        if (p.kind === 'flower') { for (let k = 0; k < PETALS; k++) { const a = k / PETALS * Math.PI * 2; put(new THREE.CircleGeometry(0.15, 14).scale(0.75, 1.25, 1).translate(0, 0.27, 0).rotateZ(a), 0xb9f3ea, 0, 0.04); } put(new THREE.CircleGeometry(0.1, 14), 0xffe08a, 0, 0.04, 0.14); }
        else { put(new THREE.CircleGeometry(0.28, 20), 0xb9f3ea, 0, 0.08); for (const s of [-1, 1]) { put(new THREE.CircleGeometry(0.09, 12), 0xb9f3ea, s * 0.2, 0.32); put(new THREE.CircleGeometry(0.045, 10), 0x2a2438, s * 0.1, 0.14, 0.14); } put(new THREE.RingGeometry(0.42, 0.5, 20, 1, Math.PI, Math.PI), 0xb9f3ea, 0, 0.12); }
      }
      for (const h of g) parts.push(h.rotateY(yaw).translate(at.x, heightAt(at.x, at.z), at.z));
    }
    this.signs = new THREE.Mesh(merged(parts), inLens(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), true)); this.signs.castShadow = this.signs.receiveShadow = true;
    scene.add(this.there, this.signs);
    this.draw(0);
  }

  /** Every frame. `shown` = I am on Glowside, `peek` = seen through the lens from home. `flower`, `warm` = how strong these lights are, 0..1. */
  update(t: number, shown: boolean, peek: boolean, flower: number, warm: number) {
    this.there.visible = shown || peek || ++this.frames < 4;
    this.signs.visible = !shown;
    if (!shown && !peek) return;
    this.petalMat.emissiveIntensity = flower * 1.25; this.warmMat.emissiveIntensity = warm * 1.1; this.warm = warm;
    this.draw(t);
  }
  private warm = 0;

  private draw(t: number) {
    const b = this.brain, calm = isCalm(), tt = calm ? t * 0.35 : t;
    FLOWERS.forEach((f, i) => { // petals stand up when shut and make a wide bowl when open (the stripes are seen from the side); only a flower that moves is written again
      if (Math.abs(this.drawnOpen[i] - b.open[i]) < 1e-3) return;
      this.drawnOpen[i] = b.open[i];
      const tilt = -1.25 + 0.72 * THREE.MathUtils.smootherstep(b.open[i], 0, 1), y = heightAt(f.x, f.z) + FLOWER_H;
      for (let k = 0; k < PETALS; k++) this.petals.setMatrixAt(i * PETALS + k, this.m4.compose(this.pos.set(f.x, y, f.z), this.q.setFromEuler(this.e.set(tilt, k / PETALS * Math.PI * 2 + i, 0)), this.s.setScalar(1)));
      this.petals.instanceMatrix.needsUpdate = true;
    });
    BURROWS.forEach((p, i) => { // asleep = far down in the hole; in warm light its warm back shows in the opening
      const up = Math.max(b.out[i], 0.42 * this.warm), breath = calm ? 0 : Math.sin(t * 1.3 + i) * 0.015;
      this.sleepers.setMatrixAt(i, this.m4.compose(this.pos.set(p.x, heightAt(p.x, p.z) - 0.42 + up * 1.32 + breath, p.z), this.q.setFromEuler(this.e.set(0, this.look[i], 0)), this.s.setScalar(up > 0.01 ? 1 : 1e-4)));
    });
    this.sleepers.instanceMatrix.needsUpdate = true;
    b.flocks.forEach((f, g) => {
      for (let k = 0; k < GROUP; k++) {
        const n = g * GROUP + k, a = tt * (0.5 + 0.12 * k) + k * 1.257 + g, r = ROAM * (0.45 + 0.5 * Math.abs(Math.sin(k * 2.1 + 1))), x = f.x + Math.cos(a) * r, z = f.z + Math.sin(a) * r;
        this.pos.set(x, Math.max(heightAt(x, z), heightAt(f.x, f.z)) + 1.75 + k * 0.14 + Math.sin(tt * 1.7 + k * 2) * 0.16 + f.up * 2.2, z);
        this.s.setScalar(1); this.bodies.setMatrixAt(n, this.m4.compose(this.pos, this.q.setFromEuler(this.e.set(0, -a, 0)), this.s));
        const beat = 0.35 + 0.6 * Math.sin(tt * (5 + k * 0.4) + k * 1.9);
        for (const w of [0, 1]) this.wings.setMatrixAt(n * 2 + w, this.m4.compose(this.pos, this.q.setFromEuler(this.e.set(0, -a + (w ? Math.PI : 0), beat)), this.s));
      }
    });
    this.bodies.instanceMatrix.needsUpdate = this.wings.instanceMatrix.needsUpdate = true;
  }
  /** which way each burrower looks: to my hero */
  private look = new Float32Array(BURROWS.length);
  face(x: number, z: number) { BURROWS.forEach((b, i) => { this.look[i] = Math.atan2(x - b.x, z - b.z); }); }
}
