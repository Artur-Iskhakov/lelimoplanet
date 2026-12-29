import * as THREE from 'three';

/** Mark geometries / materials / textures that many objects share, so disposeTree never frees them. */
export function shared<T extends { userData: Record<string, unknown> }>(r: T): T { r.userData.shared = true; return r; }

const isShared = (r: { userData?: Record<string, unknown> } | null | undefined) => !!r?.userData?.shared;

function disposeMaterial(m: THREE.Material) {
  if (isShared(m)) return;
  for (const v of Object.values(m)) {
    if (v instanceof THREE.Texture && !isShared(v)) v.dispose();
  }
  m.dispose();
}

/** Remove an object from the scene and free its GPU memory (except shared resources). */
export function disposeTree(root: THREE.Object3D | null | undefined) {
  if (!root) return;
  root.removeFromParent();
  root.traverse(o => {
    const m = o as THREE.Mesh;
    if ((m as unknown as THREE.SkinnedMesh).isSkinnedMesh) (m as unknown as THREE.SkinnedMesh).skeleton?.dispose(); // bone texture
    if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose(); // instance matrices
    if (m.geometry && !isShared(m.geometry)) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(mat)) mat.forEach(disposeMaterial); else if (mat) disposeMaterial(mat);
  });
}
