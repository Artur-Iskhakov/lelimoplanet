// All buildings of one kind are drawn together (GPU instancing): one draw call per part kind instead of one per mesh.
// Each building keeps a light Group (position, rotation, sprites, beacon flag) and invisible pivots for its moving
// parts (fan, pump arm, turret head, dish); the instanced parts follow them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeModule } from './models';
import { fitModel, models, type ModelName } from './modelLib';
import { MODULE_BY_ID, type ModuleId } from '../../shared/buildings';

/** Medium/High graphics: a professional model + a status light + a ring in the owner's colour (low: the hand-made model). */
function modelModule(type: string): THREE.Group | null {
  const name = type as ModelName;
  const src = models.enabled ? models.scene(name) : null;
  if (!src || !(type in MODULE_BY_ID)) return null;
  const def = MODULE_BY_ID[type as ModuleId];
  const g = new THREE.Group();
  const m = fitModel(src.clone(true), { width: def.radius * (type === 'pad' ? 2.05 : type === 'greenhouse' ? 2.1 : 2.3) });
  g.add(m);
  const box = new THREE.Box3().setFromObject(m);
  const status = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x38e0ff, emissiveIntensity: 2 });
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), status); light.position.set(0, box.max.y + 0.25, 0); g.add(light);
  const accent = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(def.radius * 0.95, 0.06, 6, 32), accent); ring.rotation.x = Math.PI / 2; ring.position.y = 0.08; g.add(ring);
  g.userData = { status, accent, spin: [] };
  return g;
}

type Axis = 'x' | 'y' | 'z';
interface ProtoPart { geo: THREE.BufferGeometry; mat: THREE.Material; cast: boolean; recv: boolean; pivot: number; tint: 'none' | 'owner' | 'status' }
interface Proto {
  parts: ProtoPart[];
  pivots: { pos: THREE.Vector3; quat: THREE.Quaternion; axis: Axis; speed: number }[];
  head: number; // index of the turret head pivot, -1 if none
  flag?: { geo: THREE.BufferGeometry; pos: THREE.Vector3; quat: THREE.Quaternion; side: THREE.Side };
  lampMat?: THREE.Material;
}
interface Batch { mesh: THREE.InstancedMesh; part: ProtoPart; ids: number[] }
interface Inst { id: number; type: string; obj: THREE.Group; pivots: THREE.Object3D[]; owner: THREE.Color; status: THREE.Color; idx: number[] }

/** Status lights: the instance colour tints the GLOW (three only tints the diffuse colour by default). */
function statusMaterial() {
  const m = new THREE.MeshStandardMaterial({ color: 0x000000, emissive: 0xffffff, emissiveIntensity: 2 });
  m.onBeforeCompile = s => {
    s.fragmentShader = s.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive;\n#ifdef USE_INSTANCING_COLOR\n totalEmissiveRadiance *= vColor;\n#endif');
  };
  m.customProgramCacheKey = () => 'leo-status';
  return m;
}

function buildProto(type: string): Proto {
  const g = modelModule(type) ?? makeModule(type, 0xffffff);
  g.updateMatrixWorld(true);
  const spin = g.userData.spin as { obj: THREE.Object3D; axis: Axis; speed: number }[];
  const pivots = spin.map(s => ({ pos: s.obj.position.clone(), quat: s.obj.quaternion.clone(), axis: s.axis, speed: s.speed }));
  const head = spin.findIndex(s => s.obj === g.userData.head);
  const status = g.userData.status as THREE.Material, accent = g.userData.accent as THREE.Material;
  const flagMesh = g.userData.flag as THREE.Mesh | undefined;
  const statusMat = statusMaterial();
  const groups = new Map<string, { mat: THREE.Material; pivot: number; geos: THREE.BufferGeometry[]; cast: boolean; recv: boolean }>();
  const inv = new THREE.Matrix4();
  g.traverse(o => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m === flagMesh) return;
    let a: THREE.Object3D | null = m.parent, pivot = -1;
    while (a && a !== g) { const i = spin.findIndex(s => s.obj === a); if (i >= 0) { pivot = i; break; } a = a.parent; }
    const local = pivot >= 0 ? inv.copy(spin[pivot].obj.matrixWorld).invert().multiply(m.matrixWorld) : m.matrixWorld.clone();
    const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    const geo = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'uv'] as const) { const at = src.getAttribute(n); if (at) geo.setAttribute(n, at); }
    geo.applyMatrix4(local);
    const mat = m.material as THREE.Material;
    const key = `${pivot}|${mat.uuid}`;
    const e = groups.get(key) ?? { mat, pivot, geos: [], cast: false, recv: false };
    e.geos.push(geo); e.cast ||= m.castShadow; e.recv ||= m.receiveShadow;
    groups.set(key, e);
  });
  const parts: ProtoPart[] = [];
  for (const e of groups.values()) {
    if (!e.geos.every(x => x.getAttribute('uv'))) for (const x of e.geos) x.deleteAttribute('uv');
    const geo = e.geos.length > 1 ? mergeGeometries(e.geos)! : e.geos[0];
    const tint = e.mat === status ? 'status' : e.mat === accent ? 'owner' : 'none';
    parts.push({ geo, mat: tint === 'status' ? statusMat : e.mat, cast: e.cast, recv: e.recv, pivot: e.pivot, tint });
  }
  let flag: Proto['flag'];
  if (flagMesh) flag = { geo: flagMesh.geometry, pos: flagMesh.position.clone(), quat: flagMesh.quaternion.clone(), side: (flagMesh.material as THREE.Material).side };
  return { parts, pivots, head, flag, lampMat: g.userData.lampMat as THREE.Material | undefined };
}

const m4 = new THREE.Matrix4();

export class ModuleBatch {
  private protos = new Map<string, Proto>();
  private batches = new Map<string, Batch[]>();
  private insts = new Map<number, Inst>();
  private dirtyBounds = new Set<THREE.InstancedMesh>();

  constructor(private scene: THREE.Scene) {}

  private proto(type: string) {
    let p = this.protos.get(type);
    if (!p) {
      p = buildProto(type); this.protos.set(type, p);
      this.batches.set(type, p.parts.map(part => ({ mesh: this.newMesh(part, 16), part, ids: [] })));
    }
    return p;
  }

  private newMesh(part: ProtoPart, cap: number) {
    const mesh = new THREE.InstancedMesh(part.geo, part.mat, cap);
    mesh.count = 0; mesh.castShadow = part.cast; mesh.receiveShadow = part.recv;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (part.tint !== 'none') mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    this.scene.add(mesh);
    return mesh;
  }

  private grow(b: Batch) {
    const old = b.mesh, cap = old.instanceMatrix.count * 2;
    const mesh = this.newMesh(b.part, cap);
    (mesh.instanceMatrix.array as Float32Array).set(old.instanceMatrix.array as Float32Array);
    if (old.instanceColor && mesh.instanceColor) (mesh.instanceColor.array as Float32Array).set(old.instanceColor.array as Float32Array);
    mesh.count = old.count;
    this.scene.remove(old); old.dispose();
    this.dirtyBounds.delete(old);
    b.mesh = mesh;
  }

  /** Add a building: its Group must already be placed in the scene. Returns the pivots of its moving parts. */
  add(id: number, type: string, obj: THREE.Group, ownerColor: number) {
    const p = this.proto(type);
    const pivots = p.pivots.map(pv => { const o = new THREE.Object3D(); o.position.copy(pv.pos); o.quaternion.copy(pv.quat); obj.add(o); return o; });
    const inst: Inst = { id, type, obj, pivots, owner: new THREE.Color(ownerColor), status: new THREE.Color(0x38e0ff), idx: [] };
    for (const b of this.batches.get(type)!) {
      if (b.mesh.count >= b.mesh.instanceMatrix.count) this.grow(b);
      inst.idx.push(b.mesh.count); b.ids.push(id); b.mesh.count++;
    }
    this.insts.set(id, inst);
    if (p.flag) {
      const flag = new THREE.Mesh(p.flag.geo, new THREE.MeshStandardMaterial({ color: ownerColor, side: p.flag.side, emissive: ownerColor, emissiveIntensity: 0.3 }));
      flag.position.copy(p.flag.pos); flag.quaternion.copy(p.flag.quat); obj.add(flag); obj.userData.flag = flag;
      flag.geometry.userData.shared = true;
    }
    if (p.lampMat) obj.userData.lampMat = p.lampMat;
    obj.userData.spin = p.pivots.map((pv, i) => ({ obj: pivots[i], axis: pv.axis, speed: pv.speed }));
    if (p.head >= 0) obj.userData.head = pivots[p.head];
    this.refresh(id, true);
    return inst;
  }

  /** Write the matrices (and colours) of a building's parts. all = static parts too. */
  refresh(id: number, all = true) {
    const inst = this.insts.get(id); if (!inst) return;
    inst.obj.updateMatrixWorld(true);
    this.batches.get(inst.type)!.forEach((b, k) => {
      const i = inst.idx[k];
      if (b.part.pivot < 0 && !all) return;
      const base = b.part.pivot < 0 ? inst.obj.matrixWorld : inst.pivots[b.part.pivot].matrixWorld;
      b.mesh.setMatrixAt(i, base);
      b.mesh.instanceMatrix.needsUpdate = true;
      if (all && b.mesh.instanceColor) { b.mesh.setColorAt(i, b.part.tint === 'owner' ? inst.owner : inst.status); b.mesh.instanceColor.needsUpdate = true; }
      if (all) this.dirtyBounds.add(b.mesh);
    });
  }

  setStatus(id: number, hex: number) {
    const inst = this.insts.get(id); if (!inst || inst.status.getHex() === hex) return;
    inst.status.setHex(hex);
    this.batches.get(inst.type)!.forEach((b, k) => { if (b.part.tint === 'status') { b.mesh.setColorAt(inst.idx[k], inst.status); b.mesh.instanceColor!.needsUpdate = true; } });
  }

  remove(id: number) {
    const inst = this.insts.get(id); if (!inst) return;
    this.batches.get(inst.type)!.forEach((b, k) => {
      const i = inst.idx[k], last = b.mesh.count - 1, lastId = b.ids[last];
      if (i !== last) {
        b.mesh.getMatrixAt(last, m4); b.mesh.setMatrixAt(i, m4);
        if (b.mesh.instanceColor) { const c = new THREE.Color(); b.mesh.getColorAt(last, c); b.mesh.setColorAt(i, c); b.mesh.instanceColor.needsUpdate = true; }
        b.ids[i] = lastId; this.insts.get(lastId)!.idx[k] = i;
      }
      b.ids.pop(); b.mesh.count--; b.mesh.instanceMatrix.needsUpdate = true;
      this.dirtyBounds.add(b.mesh);
    });
    this.insts.delete(id);
  }

  /** Every frame: moving parts follow their pivots; bounds are recomputed after changes. */
  update(moving: Iterable<number>) {
    for (const id of moving) this.refresh(id, false);
    for (const m of this.dirtyBounds) m.computeBoundingSphere();
    this.dirtyBounds.clear();
  }

  /** The models arrived (Medium/High graphics): rebuild every building with them. */
  rebuildAll() {
    const all = [...this.insts.values()].map(i => ({ id: i.id, type: i.type, obj: i.obj, owner: i.owner.getHex(), status: i.status.getHex(), pivots: i.pivots }));
    for (const bs of this.batches.values()) for (const b of bs) { this.scene.remove(b.mesh); b.mesh.dispose(); }
    this.batches.clear(); this.protos.clear(); this.insts.clear(); this.dirtyBounds.clear();
    for (const a of all) {
      for (const pv of a.pivots) a.obj.remove(pv);
      const oldFlag = a.obj.userData.flag as THREE.Object3D | undefined; if (oldFlag) a.obj.remove(oldFlag);
      a.obj.userData.head = undefined;
      this.add(a.id, a.type, a.obj, a.owner);
      this.setStatus(a.id, a.status);
    }
  }

  /** Draw calls used by buildings (for tests). */
  get drawCalls() { let n = 0; for (const bs of this.batches.values()) for (const b of bs) if (b.mesh.count) n++; return n; }
}
