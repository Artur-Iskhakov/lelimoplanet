// Draw-call savers (VS-01 perf). Both keep every triangle, material and pose exactly as before: only the number of
// draw calls changes. Used for the hand-made avatars and the static plaza / camp props.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { quietRandom } from './quietRandom';

const KEEP = ['position', 'normal', 'uv'];

/** Same attribute set (position, normal, uv) and all non-indexed when any is, so mergeGeometries accepts the list. */
function harmonise(geos: THREE.BufferGeometry[]) {
  const flat = geos.some(g => !g.index);
  return geos.map(g => {
    let out = flat && g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(out.attributes)) if (!KEEP.includes(name)) { if (out === g) out = g.clone(); out.deleteAttribute(name); }
    if (!out.attributes.uv) { if (out === g) out = g.clone(); out.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2)); }
    out.morphAttributes = {};
    return out;
  });
}

/**
 * Fold every mesh under `root` into ONE rigid-skinned mesh per material. Each piece is skinned with weight 1 to the
 * group it hung from, so the groups (torso, upper arm, lower arm...) still animate it exactly as before.
 * `noShadow`: materials whose merged mesh casts no shadow (small parts that stay inside the body's silhouette).
 * `skip`: subtrees left as they are (pieces that spin, hide or change on their own).
 * `bounds`: a sphere in `root` space that holds every pose; without it, the rest pose's sphere grown by `pad` metres.
 */
function rigidMergeImpl(root: THREE.Object3D, opts: { bounds?: THREE.Sphere; pad?: number; noShadow?: Set<THREE.Material>; skip?: Set<THREE.Object3D> } = {}) {
  const noShadow = opts.noShadow ?? new Set<THREE.Material>(), skip = opts.skip ?? new Set<THREE.Object3D>();
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D) => {
    if (skip.has(o) || !o.visible) return; // a hidden subtree stays as it is (and hidden)
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material) && m.visible && !m.geometry.morphAttributes.position) meshes.push(m);
    for (const c of o.children) walk(c);
  };
  walk(root);
  if (meshes.length < 2) return null;
  let bounds = opts.bounds;
  if (!bounds) {
    const rootInv = root.matrixWorld.clone().invert(), box = new THREE.Box3(), b = new THREE.Box3(), t = new THREE.Matrix4();
    for (const m of meshes) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); box.union(b.copy(m.geometry.boundingBox!).applyMatrix4(t.multiplyMatrices(rootInv, m.matrixWorld))); }
    bounds = box.getBoundingSphere(new THREE.Sphere()); bounds.radius += opts.pad ?? 0.5;
  }
  const bones: THREE.Object3D[] = [], boneOf = new Map<THREE.Object3D, number>();
  const byMat = new Map<THREE.Material, { geos: THREE.BufferGeometry[]; bone: number[]; recv: boolean }>();
  const toBone = new THREE.Matrix4();
  for (const m of meshes) {
    const parent = m.parent!;
    let bi = boneOf.get(parent);
    if (bi === undefined) { bi = bones.length; bones.push(parent); boneOf.set(parent, bi); }
    // vertices in the space of the bone they follow
    toBone.copy(parent.matrixWorld).invert().multiply(m.matrixWorld);
    const g = m.geometry.clone().applyMatrix4(toBone);
    const e = byMat.get(m.material as THREE.Material) ?? { geos: [], bone: [], recv: false };
    e.geos.push(g); e.bone.push(bi); e.recv ||= m.receiveShadow;
    byMat.set(m.material as THREE.Material, e);
  }
  for (const m of meshes) { m.removeFromParent(); if (!m.geometry.userData.shared) m.geometry.dispose(); }
  // bones with identity inverses: a vertex is drawn at boneWorld * position (bindMatrix = identity)
  const skeleton = new THREE.Skeleton(bones as THREE.Bone[], bones.map(() => new THREE.Matrix4()));
  const out: THREE.SkinnedMesh[] = [];
  for (const [mat, e] of byMat) {
    const geos = harmonise(e.geos);
    geos.forEach((g, i) => {
      const n = g.attributes.position.count;
      const idx = new Uint16Array(n * 4), w = new Float32Array(n * 4);
      for (let k = 0; k < n; k++) { idx[k * 4] = e.bone[i]; w[k * 4] = 1; }
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
    });
    const geo = mergeGeometries(geos);
    if (!geo) continue;
    const sm = new THREE.SkinnedMesh(geo, mat);
    sm.bind(skeleton, new THREE.Matrix4());
    sm.boundingSphere = bounds.clone();
    sm.castShadow = !noShadow.has(mat); sm.receiveShadow = e.recv;
    root.add(sm);
    out.push(sm);
  }
  return { meshes: out, skeleton };
}

/**
 * Static props: meshes under `root` that share a material (and shadow flags) become one mesh, in `root` space.
 * `skip`: objects that move or are changed later (their whole subtree stays as it is).
 */
function mergeStaticImpl(root: THREE.Object3D, skip: Set<THREE.Object3D> = new Set(), lamps?: { has(m: THREE.Material): boolean; drop(m: THREE.Material): void }) {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { mat: THREE.Material; cast: boolean; recv: boolean; order: number; list: THREE.Mesh[] }>();
  const walk = (o: THREE.Object3D) => {
    if (skip.has(o) || !o.visible) return; // a hidden subtree stays as it is (and hidden)
    const m = o as THREE.Mesh;
    if (m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && !Array.isArray(m.material) && m.visible && !m.geometry.morphAttributes.position) {
      const mat = m.material as THREE.Material;
      // a night lamp merges only with other lamps (every lamp gets the same glow), never with a look-alike plain material
      const key = `${matKey(mat)}|${lamps?.has(mat) ? 'lamp' : ''}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}`;
      const e = groups.get(key) ?? { mat, cast: m.castShadow, recv: m.receiveShadow, order: m.renderOrder, list: [] };
      e.list.push(m); groups.set(key, e);
    }
    for (const c of o.children) walk(c);
  };
  walk(root);
  const toRoot = new THREE.Matrix4();
  const dropped = new Set<THREE.Material>();
  let saved = 0;
  for (const e of groups.values()) {
    if (e.list.length < 2) continue;
    const geos = harmonise(e.list.map(m => m.geometry.clone().applyMatrix4(toRoot.multiplyMatrices(rootInv, m.matrixWorld))));
    const geo = mergeGeometries(geos);
    if (!geo) continue;
    for (const m of e.list) { m.removeFromParent(); if (!m.geometry.userData.shared) m.geometry.dispose(); if (m.material !== e.mat) dropped.add(m.material as THREE.Material); }
    const mesh = new THREE.Mesh(geo, e.mat);
    mesh.castShadow = e.cast; mesh.receiveShadow = e.recv; mesh.renderOrder = e.order;
    root.add(mesh);
    saved += e.list.length - 1;
  }
  // free the duplicate materials nothing under `root` uses any more (and stop the lamp list from updating them)
  root.traverse(o => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) dropped.delete(x); });
  for (const m of dropped) { if (lamps?.has(m)) lamps.drop(m); if (!m.userData.shared) m.dispose(); }
  return saved;
}

/**
 * Static meshes with material arrays (coins: side + two faces) as ONE mesh whose groups are sorted by material,
 * so it costs one draw call per distinct material instead of one per group per mesh. Positions in `root` space.
 */
function mergeGroupedImpl(root: THREE.Object3D, meshes: THREE.Mesh[]) {
  root.updateMatrixWorld(true);
  const rootInv = root.matrixWorld.clone().invert(), t = new THREE.Matrix4();
  const byMat = new Map<THREE.Material, Record<string, number[]>>();
  for (const m of meshes) {
    let g = m.geometry.clone().applyMatrix4(t.multiplyMatrices(rootInv, m.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const groups = g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
    for (const gr of groups) {
      const mat = mats[gr.materialIndex ?? 0]; if (!mat) continue;
      const acc = byMat.get(mat) ?? { position: [], normal: [], uv: [] };
      for (const name of KEEP) {
        const a = g.attributes[name] as THREE.BufferAttribute | undefined, size = name === 'uv' ? 2 : 3;
        const end = Math.min(gr.start + gr.count, g.attributes.position.count);
        for (let i = gr.start; i < end; i++) for (let c = 0; c < size; c++) acc[name].push(a ? a.getComponent(i, c) : 0);
      }
      byMat.set(mat, acc);
    }
  }
  const geo = new THREE.BufferGeometry(), out: Record<string, number[]> = { position: [], normal: [], uv: [] }, mats: THREE.Material[] = [];
  for (const [mat, acc] of byMat) {
    geo.addGroup(out.position.length / 3, acc.position.length / 3, mats.length); mats.push(mat);
    for (const name of KEEP) for (const v of acc[name]) out[name].push(v);
  }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
  for (const m of meshes) { m.removeFromParent(); if (!m.geometry.userData.shared) m.geometry.dispose(); }
  const mesh = new THREE.Mesh(geo, mats);
  mesh.castShadow = meshes.some(m => m.castShadow); mesh.receiveShadow = meshes.some(m => m.receiveShadow);
  root.add(mesh);
  return mesh;
}

/** Materials made piece by piece with the same settings count as one (the first is kept, e.g. a registered lamp). */
function matKey(m: THREE.Material) {
  const a = m as THREE.MeshStandardMaterial & { clearcoat?: number };
  return [m.type, a.color?.getHex(), a.emissive?.getHex(), a.emissiveIntensity, a.roughness, a.metalness, a.clearcoat, a.flatShading, a.wireframe,
    m.transparent, m.opacity, m.alphaTest, m.side, m.blending, m.depthWrite, m.depthTest, m.toneMapped, (m as THREE.MeshBasicMaterial).fog, a.envMapIntensity, a.vertexColors,
    a.map?.uuid, a.emissiveMap?.uuid, a.normalMap?.uuid, a.roughnessMap?.uuid, a.metalnessMap?.uuid, a.alphaMap?.uuid, a.bumpMap?.uuid, a.aoMap?.uuid, a.lightMap?.uuid, a.envMap?.uuid,
    m.onBeforeCompile.toString() === THREE.Material.prototype.onBeforeCompile.toString() ? '' : m.uuid].join(',');
}

// every merge runs with quietRandom: the new geometries and meshes must not shift the page's random stream
export const rigidMerge = (...a: Parameters<typeof rigidMergeImpl>) => quietRandom(() => rigidMergeImpl(...a));
export const mergeStatic = (...a: Parameters<typeof mergeStaticImpl>) => quietRandom(() => mergeStaticImpl(...a));
export const mergeGrouped = (...a: Parameters<typeof mergeGroupedImpl>) => quietRandom(() => mergeGroupedImpl(...a));
