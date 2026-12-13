// 🏛️ Molly Institute exterior (VS-06): procedural "clean detail" building. STYLE_LOCK §Institute:
// central pointed glass arch in a white ceramic frame, two swept glass wings, airlock entrance with a gold arched
// frame, gold star above the door, pictogram sign (no letters). Built in building-local metres (+z = entrance side).
import * as THREE from 'three';

export interface InstituteParts { group: THREE.Group; glass: THREE.MeshStandardMaterial; gold: THREE.MeshStandardMaterial; starTopY: number }

const ARCH_W = 4.4, ARCH_H = 10.4, ARCH_D = 7.6;

/** pointed arch outline, `inset` metres inside the outer one */
function archShape(inset: number) {
  const w = ARCH_W - inset, h = ARCH_H - inset * 1.2, k = 4.4;
  const s = new THREE.Shape();
  s.moveTo(-w, 0); s.lineTo(-w, k);
  s.quadraticCurveTo(-w, k + (h - k) * 0.78, 0, h);
  s.quadraticCurveTo(w, k + (h - k) * 0.78, w, k);
  s.lineTo(w, 0); s.closePath();
  return s;
}
function ringShape(outer: THREE.Shape, inner: THREE.Shape) { outer.holes.push(new THREE.Path(inner.getPoints(12))); return outer; }
/** wing cross-section (x-y): tall at the arch, sloping down to the outside; mirrored by `side` */
function wingShape(side: number, inset: number) {
  const p: [number, number][] = [[4.1, inset], [4.1, 6.0 - inset], [8.6 - inset, 1.5], [8.6 - inset, inset]];
  const s = new THREE.Shape();
  p.forEach(([x, y], i) => (i ? s.lineTo(x * side, y) : s.moveTo(x * side, y)));
  s.closePath();
  return side < 0 ? new THREE.Shape(s.getPoints().reverse()) : s;
}
const extrude = (shape: THREE.Shape, depth: number, z: number, bevel = 0) => {
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, z); return g;
};

export function buildInstitute(): InstituteParts {
  const group = new THREE.Group();
  const shell = new THREE.MeshStandardMaterial({ color: 0xdcd9d6, roughness: 0.5, metalness: 0.05 });
  const shade = new THREE.MeshStandardMaterial({ color: 0xa9a7b2, roughness: 0.6, metalness: 0.15 });
  const gold = new THREE.MeshStandardMaterial({ color: 0xe7a935, roughness: 0.35, metalness: 0.5, emissive: 0x4a3000, emissiveIntensity: 0.5 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2b3140, roughness: 0.5, metalness: 0.3 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x86b0d6, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.62, depthWrite: false, emissive: 0xffd9a0, emissiveIntensity: 0, envMapIntensity: 1.6 });
  // the night-glow materials change at run time: a unique hook keeps mergeStatic from swapping them for a look-alike (merge.ts matKey)
  for (const m of [glass, gold]) m.onBeforeCompile = () => {};
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = true, recv = true) => {
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast && mat !== glass; m.receiveShadow = recv && mat !== glass; group.add(m); return m;
  };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material, ry = 0) => {
    const m = add(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.rotation.y = ry; return m;
  };

  // plinth
  box(17.6, 0.18, 9.2, 0, 0.09, 0.7, shade);
  // central arch: glass body, end arches (ceramic, rounded), ribs between
  add(extrude(archShape(0.25), ARCH_D - 0.6, -ARCH_D / 2 + 0.3, 0), glass);
  const front = ARCH_D / 2, back = -ARCH_D / 2;
  for (const z of [front - 0.45, back]) add(extrude(ringShape(archShape(0), archShape(0.55)), 0.45, z, 0.12), shell);
  for (let i = 1; i <= 5; i++) add(extrude(ringShape(archShape(0), archShape(0.3)), 0.16, back + (i * ARCH_D) / 6, 0), shell);
  // opaque back wall (sealed building) with a service door
  add(extrude(archShape(0.05), 0.4, back + 0.02, 0), shell);
  box(1.8, 2.8, 0.1, 0, 1.5, back - 0.03, dark); box(2.1, 0.12, 0.14, 0, 2.95, back - 0.03, gold);
  // ridge band along the roof
  box(0.5, 0.35, ARCH_D, 0, ARCH_H - 0.1, 0, shell);
  // front glass grid (mullions and transoms on the arch face)
  for (const x of [-3.2, -1.6, 0, 1.6, 3.2]) box(0.1, x === 0 ? 7.2 : 5.2, 0.14, x, x === 0 ? 4.1 : 3.4, front + 0.02, shell);
  for (const y of [2.6, 4.6, 6.4]) box(8.4 - y * 0.18, 0.1, 0.14, 0, y, front + 0.02, shell);
  // wings
  for (const side of [-1, 1]) {
    const z0 = -2.6, d = 5.8;
    add(extrude(wingShape(side, 0.12), d - 0.5, z0 + 0.25, 0), glass);
    for (const z of [z0, z0 + d - 0.45]) add(extrude(ringShape(wingShape(side, 0), wingShape(side, 0.45)), 0.45, z, 0.1), shell);
    for (let i = 1; i <= 3; i++) add(extrude(ringShape(wingShape(side, 0), wingShape(side, 0.25)), 0.14, z0 + (i * d) / 4, 0), shell);
    add(extrude(wingShape(side, 0.05), 0.4, z0 + 0.02, 0), shell); // opaque wing back
    // ceramic spine where wing meets arch, and a low outer foot
    box(0.7, 5.6, d, side * 4.15, 2.8, z0 + d / 2, shell);
    box(0.5, 0.7, d, side * 8.55, 0.35, z0 + d / 2, shade);
    // service door in the wing's outer end (dark arch hint)
    const dr = box(0.1, 1.1, 1.0, side * 8.7, 0.7, z0 + d / 2, dark);
    dr.visible = true;
  }
  // airlock: glass chamber, gold arched frame, two door leaves, stairs, rails
  const chamber = box(3.6, 3.4, 2.2, 0, 1.78, front + 1.1, glass);
  chamber.position.y = 1.78;
  const arch = new THREE.Shape();
  const aw = 1.95, ah = 3.8;
  arch.moveTo(-aw, 0); arch.lineTo(-aw, 2.4); arch.quadraticCurveTo(-aw, ah, 0, ah); arch.quadraticCurveTo(aw, ah, aw, 2.4); arch.lineTo(aw, 0); arch.closePath();
  const inner = new THREE.Shape();
  const iw = aw - 0.32, ih = ah - 0.32;
  inner.moveTo(-iw, 0); inner.lineTo(-iw, 2.4); inner.quadraticCurveTo(-iw, ih, 0, ih); inner.quadraticCurveTo(iw, ih, iw, 2.4); inner.lineTo(iw, 0); inner.closePath();
  add(extrude(ringShape(arch, inner), 0.34, front + 2.1, 0.07), gold);
  for (const x of [-1.5, 1.5]) box(0.16, 3.4, 0.16, x, 1.78, front + 0.1, gold);       // chamber posts
  box(3.6, 0.14, 2.2, 0, 3.52, front + 1.1, shell);                                    // chamber roof
  box(0.1, 3.0, 0.1, 0, 1.7, front + 2.0, gold);                                        // door seam
  for (const x of [-0.82, 0.82]) { box(1.5, 2.9, 0.06, x, 1.65, front + 2.05, glass); box(0.12, 2.9, 0.1, x * 1.9, 1.65, front + 2.05, gold); }
  box(3.2, 0.06, 2.0, 0, 0.21, front + 1.1, dark);                                      // airlock floor
  // steps (shallow, walkable) down to the plaza
  for (let i = 0; i < 3; i++) box(5.0 - i * 0.2, 0.36 - i * 0.1, 1.0, 0, (0.36 - i * 0.1) / 2 + 0.0, front + 3.0 + i * 0.95 - 0.5 + 0.0, shade);
  // rails (gold-grey tubes on posts) both sides, running from the chamber to the lowest step
  for (const side of [-1, 1]) {
    const x = side * 2.5;
    box(0.09, 0.09, 3.5, x, 1.0, front + 3.3, shade);
    for (const z of [front + 1.6, front + 3.0, front + 4.8]) box(0.08, 0.95, 0.08, x, 0.55, z, shade);
  }
  // gold star on the arch face above the door (3D, gold, slightly bevelled)
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.6 : 1.5; (i ? star.lineTo : star.moveTo).call(star, Math.cos(a) * r, Math.sin(a) * r); }
  star.closePath();
  const starGeo = new THREE.ExtrudeGeometry(star, { depth: 0.2, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.12, bevelSegments: 2 });
  const face = add(starGeo, gold); face.position.set(0, 6.4, front + 0.12);
  // pictogram sign on a post (star + microscope, no letters), left of the steps
  const sx = -3.9, sz = front + 2.6;
  box(0.16, 0.9, 0.16, sx, 0.5, sz, shade);
  box(1.9, 1.4, 0.14, sx, 1.55, sz, shade);
  box(1.74, 1.24, 0.16, sx, 1.55, sz, shell);
  const mini = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.14 : 0.34; (i ? mini.lineTo : mini.moveTo).call(mini, Math.cos(a) * r, Math.sin(a) * r); }
  mini.closePath();
  const ms = add(new THREE.ExtrudeGeometry(mini, { depth: 0.05, bevelEnabled: false }), gold); ms.position.set(sx - 0.45, 1.55, sz + 0.08);
  const mx = sx + 0.4, mz = sz + 0.09;
  box(0.46, 0.07, 0.05, mx, 1.22, mz, dark);
  const tube = box(0.12, 0.62, 0.05, mx + 0.02, 1.58, mz, dark); tube.rotation.z = -0.4;
  box(0.07, 0.3, 0.05, mx - 0.1, 1.45, mz, dark).rotation.z = 0.2;
  const arm = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 5, 12, Math.PI), dark); arm.position.set(mx + 0.05, 1.42, mz); arm.rotation.z = -Math.PI / 2; arm.castShadow = false; group.add(arm);

  return { group, glass, gold, starTopY: ARCH_H + 1.7 };
}
