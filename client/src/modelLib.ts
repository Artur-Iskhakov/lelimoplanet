// 🎨 Professional CC0 3D models (KayKit, Kenney, Quaternius) for Medium and High graphics.
// Low graphics keeps the light hand-made models. Models load in the background; the world switches to them when ready.
import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

/** model name → file in /models */
export const MODEL_FILES = {
  // buildings
  solar: 'roofmodule_solarpanels.gltf', oxygen: 'windturbine_low.gltf', pump: 'machine_barrelLarge.glb', greenhouse: 'GeodesicDome.gltf',
  habitat: 'basemodule_A.gltf', pad: 'landingpad_large.gltf', turret: 'turret_double.glb', battery: 'containers_A.gltf',
  beacon: 'Roof_Radar.gltf', school: 'basemodule_E.gltf', gym: 'basemodule_garage.gltf', mine: 'drill_structure.gltf', fuelplant: 'lander_A.gltf', cargo: 'cargodepot_A.gltf',
  // nature
  tree1: 'CommonTree_1.gltf', tree2: 'CommonTree_2.gltf', tree3: 'CommonTree_3.gltf', pine1: 'Pine_1.gltf', pine2: 'Pine_2.gltf',
  alien1: 'Tree_Blob_1.gltf', alien2: 'Tree_Blob_2.gltf', alien3: 'Tree_Spiral_1.gltf', alien4: 'Tree_Light_1.gltf',
  lava1: 'Tree_Lava_1.gltf', lava2: 'Tree_Lava_2.gltf', float1: 'Tree_Floating_1.gltf',
  // monsters (animated)
  slime: 'slime_green.glb', spiky: 'slime_spiky.glb', crab: 'crab.glb', alien: 'alien_big.glb', mushroom: 'mushroom_king.glb', yeti: 'yeti.glb',
} as const;
export type ModelName = keyof typeof MODEL_FILES;

class ModelLib {
  private gltf = new Map<ModelName, GLTF>();
  enabled = false;
  ready: Promise<void> = Promise.resolve();
  private listeners: (() => void)[] = [];
  /** Start loading (Medium / High graphics only). */
  load(enabled: boolean) {
    this.enabled = enabled;
    if (!enabled) return;
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    this.ready = Promise.all((Object.entries(MODEL_FILES) as [ModelName, string][]).map(async ([name, file]) => {
      try {
        const g = await loader.loadAsync(`/models/${file}`);
        g.scene.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        this.gltf.set(name, g);
      } catch (e) { console.warn('model failed', file, e); }
    })).then(() => { for (const f of this.listeners) f(); });
  }
  /** One more model loaded only when needed (e.g. an animal astronaut someone picked). Geometry and textures are shared. */
  private extra = new Map<string, Promise<GLTF | null>>();
  loadFile(file: string): Promise<GLTF | null> {
    let p = this.extra.get(file);
    if (!p) {
      p = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(`/models/${file}`).then(g => {
        g.scene.traverse(o => {
          const m = o as THREE.Mesh; if (!m.isMesh) return;
          m.geometry.userData.shared = true;
          for (const mat of (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshStandardMaterial[]) if (mat.map) mat.map.userData.shared = true;
        });
        return g;
      }).catch(e => { console.warn('model failed', file, e); return null; });
      this.extra.set(file, p);
    }
    return p;
  }
  /** Call when the models are ready (right away if they already are). */
  onReady(f: () => void) { if (this.gltf.size) f(); else this.listeners.push(f); }
  has(name: ModelName) { return this.gltf.has(name); }
  /** The original scene (do not change it — for building instanced copies). */
  scene(name: ModelName) { return this.gltf.get(name)?.scene ?? null; }
  /** A copy with its own skeleton (for animated monsters), plus its animations. */
  clone(name: ModelName) {
    const g = this.gltf.get(name); if (!g) return null;
    return { obj: SkeletonUtils.clone(g.scene) as THREE.Group, clips: g.animations };
  }
}
export const models = new ModelLib();

/** Scale and move a model so it stands on y = 0, centred, `width` metres wide (or `height` metres tall). */
export function fitModel(obj: THREE.Object3D, size: { width?: number; height?: number }) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj), s = box.getSize(new THREE.Vector3());
  const k = size.height ? size.height / (s.y || 1) : (size.width ?? 1) / (Math.max(s.x, s.z) || 1);
  obj.scale.multiplyScalar(k);
  obj.updateMatrixWorld(true);
  const b2 = new THREE.Box3().setFromObject(obj), c = b2.getCenter(new THREE.Vector3());
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= b2.min.y;
  return obj;
}

/** Instanced copies of a (static) model: one InstancedMesh per mesh of the model. `mats` = where each copy stands. */
export function instanceModel(src: THREE.Object3D, mats: THREE.Matrix4[], size: { width?: number; height?: number }) {
  const g = new THREE.Group();
  if (!mats.length) return g;
  const root = fitModel(src.clone(true), size);
  const wrap = new THREE.Group(); wrap.add(root); wrap.updateMatrixWorld(true);
  const m4 = new THREE.Matrix4();
  wrap.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const im = new THREE.InstancedMesh(mesh.geometry, mesh.material, mats.length);
    mats.forEach((m, i) => im.setMatrixAt(i, m4.multiplyMatrices(m, mesh.matrixWorld)));
    im.castShadow = true; im.receiveShadow = true;
    im.computeBoundingSphere();
    g.add(im);
  });
  return g;
}
