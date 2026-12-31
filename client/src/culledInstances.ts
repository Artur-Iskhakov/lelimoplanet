// Static instanced scenery (model trees, rocks) culled copy by copy, with an optional far LOD (VS-01 perf).
// Before: one InstancedMesh per 100 m chunk (trees) or per island (rocks): whatever touched the view or the sun's
// shadow box was drawn in full, in both passes. Now each copy is tested on its own every frame:
//   in view                                -> drawn (LOD kinds: the original model nearer than `lodDist`, else the simplified one)
//   out of view, but its shadow reaches it -> drawn into the shadow map only (well, drawn but off screen)
//   anything else, or beyond `far`         -> not drawn
// Lists (LOD kinds): 0 = near, original, casts; 1 = simplified, casts (in the shadow box); 2 = simplified, no shadow.
// Non-LOD kinds use list 0 only, with the original shadow flag. Same models, same places, same shadows on screen.
import * as THREE from 'three';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { fitModel } from './modelLib';
import { quietRandom } from './quietRandom';

/** Share of triangles the far copy aims to keep (leaf cards cannot get that low and keep their original). */
const LOD1_KEEP = 0.5;

interface Part { mats: Float32Array; meshes: THREE.InstancedMesh[] }
interface Kind { n: number; lod: boolean; sph: Float32Array; cols: Float32Array | null; parts: Part[]; prev: Int32Array[]; prevN: number[]; cur: Int32Array[]; /** where each copy stands, and its size 0..1 (0 = hidden) */ at: Float32Array; scale: Float32Array; dirty: boolean }

export type CulledKind = Kind;
export class CulledInstances {
  readonly group = new THREE.Group();
  private kinds: Kind[] = [];
  private fr = new THREE.Frustum();
  private sfr = new THREE.Frustum();
  private m4 = new THREE.Matrix4();
  private s = new THREE.Sphere();
  private sunDir = new THREE.Vector3();

  /** All copies of one model, with a simplified far copy. `mats` = where each copy stands. */
  addModel(src: THREE.Object3D, mats: THREE.Matrix4[], size: { width?: number; height?: number }) {
    if (!mats.length) return;
    const root = fitModel(src.clone(true), size);
    const wrap = new THREE.Group(); wrap.add(root); wrap.updateMatrixWorld(true);
    const bs = new THREE.Box3().setFromObject(wrap).getBoundingSphere(new THREE.Sphere());
    const parts: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; local: THREE.Matrix4; cast: boolean }[] = [];
    wrap.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) parts.push({ geo: m.geometry, mat: m.material, local: m.matrixWorld, cast: true }); });
    return this.addKind(parts, mats, bs, null, true);
  }

  /** All copies of one mesh (no LOD). `colors`: per-copy colours (rgb floats), as InstancedMesh.instanceColor. */
  addMesh(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], colors: Float32Array | null, cast: boolean, receive: boolean) {
    if (!mats.length) return;
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    const k = quietRandom(() => this.addKind([{ geo, mat, local: new THREE.Matrix4(), cast }], mats, geo.boundingSphere!, colors, false));
    for (const im of k.parts[0].meshes) im.receiveShadow = receive;
    return k;
  }

  /** Shrink one copy towards the point where it stands (0 = not drawn, 1 = full size). */
  setScale(k: CulledKind, i: number, v: number) { if (k.scale[i] !== v) { k.scale[i] = v; k.dirty = true; } }

  private addKind(parts: { geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; local: THREE.Matrix4; cast: boolean }[], mats: THREE.Matrix4[], bs: THREE.Sphere, cols: Float32Array | null, lod: boolean) {
    const n = mats.length, lists = lod ? 3 : 1;
    const sph = new Float32Array(n * 4), v = new THREE.Vector3(), sc = new THREE.Vector3();
    mats.forEach((m, i) => { v.copy(bs.center).applyMatrix4(m); sc.setFromMatrixScale(m); sph.set([v.x, v.y, v.z, bs.radius * Math.max(sc.x, sc.y, sc.z)], i * 4); });
    const at = new Float32Array(n * 3); mats.forEach((m, i) => { at.set([m.elements[12], m.elements[13], m.elements[14]], i * 3); });
    const kind: Kind = { n, lod, sph, cols, parts: [], prev: [], prevN: [], cur: [], at, scale: new Float32Array(n).fill(1), dirty: false };
    for (let l = 0; l < lists; l++) { kind.prev.push(new Int32Array(n)); kind.cur.push(new Int32Array(n)); kind.prevN.push(-1); }
    const tmp = new THREE.Matrix4();
    for (const p of parts) {
      const pm = new Float32Array(n * 16);
      mats.forEach((m, i) => tmp.multiplyMatrices(m, p.local).toArray(pm, i * 16));
      const meshes: THREE.InstancedMesh[] = [];
      for (let l = 0; l < lists; l++) {
        const im = new THREE.InstancedMesh(p.geo, p.mat, n);
        if (cols) im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
        im.count = 0; im.visible = false;
        im.frustumCulled = false; // culled copy by copy in update()
        im.castShadow = lod ? l < 2 : p.cast; im.receiveShadow = true;
        im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(im); meshes.push(im);
      }
      kind.parts.push({ mats: pm, meshes });
      if (lod) void simplify(p.geo).then(g => { if (g) meshes[1].geometry = meshes[2].geometry = g; });
    }
    this.kinds.push(kind);
    return kind;
  }

  /**
   * Sort every copy into its list. `sun`: the light whose shadow camera has up-to-date matrices (null = no shadows).
   * Copies farther than `far` from the camera are hidden (they are inside the fog).
   */
  update(camera: THREE.Camera, sun: THREE.DirectionalLight | null, far: number, lodDist: number) {
    if (!this.kinds.length) return;
    this.fr.setFromProjectionMatrix(this.m4.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    // shadow direction: one metre down along the sun's rays moves this far sideways (capped for a low sun)
    let sx = 0, sz = 0, slen = 0;
    if (sun) {
      const sc = sun.shadow.camera;
      this.sfr.setFromProjectionMatrix(this.m4.multiplyMatrices(sc.projectionMatrix, sc.matrixWorldInverse));
      const L = this.sunDir.subVectors(sun.position, sun.target.position).normalize();
      const k = 1 / Math.max(0.08, L.y);
      sx = -L.x * k; sz = -L.z * k; slen = Math.hypot(sx, sz, 1);
    }
    const cp = (camera as THREE.PerspectiveCamera).position, s = this.s;
    const c = [0, 0, 0];
    for (const k of this.kinds) {
      c[0] = c[1] = c[2] = 0;
      for (let i = 0; i < k.n; i++) {
        if (k.scale[i] <= 0.01) continue;
        const o = i * 4, x = k.sph[o], y = k.sph[o + 1], z = k.sph[o + 2], r = k.sph[o + 3];
        const d = Math.hypot(x - cp.x, y - cp.y, z - cp.z);
        if (d - r > far) continue;
        s.center.set(x, y, z); s.radius = r + 1.5; // margin: the camera moves a little before the next update
        const inView = this.fr.intersectsSphere(s);
        let shade = false;
        if (sun && this.sfr.intersectsSphere(s)) {
          if (inView) shade = true;
          else { // the copy plus its shadow on the ground (2 r long, along the rays) in one sphere: does that reach the view?
            s.center.set(x + sx * r, y - r, z + sz * r); s.radius = r * (1 + slen) + 1.5;
            shade = this.fr.intersectsSphere(s);
          }
        }
        let l = -1;
        if (k.lod) l = inView && d < lodDist ? 0 : shade ? 1 : inView ? 2 : -1;
        else if (inView || shade) l = 0;
        if (l >= 0) k.cur[l][c[l]++] = i;
      }
      for (let l = 0; l < k.cur.length; l++) {
        const cur = k.cur[l], prev = k.prev[l], n = c[l];
        let same = n === k.prevN[l] && !k.dirty;
        for (let j = 0; same && j < n; j++) if (cur[j] !== prev[j]) same = false;
        if (same) continue;
        prev.set(cur.subarray(0, n)); k.prevN[l] = n;
        for (const p of k.parts) {
          const im = p.meshes[l], arr = im.instanceMatrix.array as Float32Array;
          for (let j = 0; j < n; j++) {
            const i = cur[j], v = k.scale[i], o = j * 16;
            arr.set(p.mats.subarray(i * 16, i * 16 + 16), o);
            if (v < 1) { for (let e = 0; e < 11; e++) arr[o + e] *= v; for (let e = 0; e < 3; e++) arr[o + 12 + e] = k.at[i * 3 + e] + (arr[o + 12 + e] - k.at[i * 3 + e]) * v; }
          }
          im.count = n; im.visible = n > 0;
          if (!n) continue;
          im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, n * 16); im.instanceMatrix.needsUpdate = true;
          if (k.cols && im.instanceColor) {
            const ca = im.instanceColor.array as Float32Array;
            for (let j = 0; j < n; j++) ca.set(k.cols.subarray(cur[j] * 3, cur[j] * 3 + 3), j * 3);
            im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, n * 3); im.instanceColor.needsUpdate = true;
          }
        }
      }
      k.dirty = false;
    }
  }
}

async function simplify(geo: THREE.BufferGeometry): Promise<THREE.BufferGeometry | null> {
  try {
    const count = geo.attributes.position.count;
    const g = await new SimplifyModifier().modify(geo, Math.floor(count * (1 - LOD1_KEEP)));
    const before = geo.index ? geo.index.count : count;
    if (!g.index || g.index.count > before * 0.8) { g.dispose(); return null; } // leaf cards barely simplify: keep the original
    g.computeBoundingSphere();
    return g;
  } catch (e) { console.warn('far LOD failed', e); return null; }
}
