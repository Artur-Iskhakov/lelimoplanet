// 🏛️ Molly Institute interior (VS-07): the 3D entry view behind the hub. STYLE_LOCK §Molly Lab: atrium (glass dome, sealed planters,
// orrery mobile) + Neuroscience wing (benches, stereo microscope with CO2 pad, screens, incubator, vial racks) + the giant fly exhibit
// with its real-size scale card. No player avatar inside (Q1 = b) and NO Molly: the spot at her microscope is left empty (MOLLY_SPOT).
// No letters on signs; the only words are the scale card (claim neuro-arena-scale). Everything static is merged per material.
// Procedural, no files. Own scene: rendered only while the hub is open at the Institute (main.ts / engine.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeTree } from './dispose';

/** Registry `neuro-arena-scale` (REAL, Pratt et al. 2024): the Molly Lab exhibit card says exactly this (a test compares it to the registry claim). */
export const SCALE_CARD_TEXT = 'Real fruit fly: about 2 to 3 mm long.';
/** Empty floor spot in front of Molly's microscope (her model is undecided, VS-08). */
export const MOLLY_SPOT = new THREE.Vector3(10.2, 0, -4.15);

export type ShotName = 'wing' | 'atrium' | 'exhibit';
export const SHOTS: Record<ShotName, { pos: [number, number, number]; target: [number, number, number]; fov: number }> = {
  wing: { pos: [2.2, 1.75, 5.4], target: [7.6, 1.35, -0.8], fov: 60 },
  atrium: { pos: [-5.6, 1.8, 8.6], target: [-2.2, 4.2, -4], fov: 66 },
  exhibit: { pos: [4.7, 1.75, 3.0], target: [7.2, 1.6, 0.3], fov: 38 },
};

export interface InstituteInterior {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  shot: ShotName;
  setShot(s: ShotName): void;
  /** t seconds; calm = Calm lights (no drift, no motion) */
  update(t: number, calm: boolean, freeW?: number): void;
  dispose(): void;
}

const rng = (a: number) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function canvasTex(w: number, h: number, paint: (g: CanvasRenderingContext2D) => void, repeat?: [number, number]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}

/** Collects geometry per material key, merges it at the end: one draw call per material. */
class Builder {
  mats: Record<string, THREE.Material>;
  parts = new Map<string, THREE.BufferGeometry[]>();
  private stack = [new THREE.Matrix4()];
  constructor(mats: Record<string, THREE.Material>) { this.mats = mats; }
  get m() { return this.stack[this.stack.length - 1]; }
  push(m: THREE.Matrix4) { this.stack.push(this.m.clone().multiply(m)); }
  pop() { this.stack.pop(); }
  add(key: string, geo: THREE.BufferGeometry, local?: THREE.Matrix4) {
    if (!this.mats[key]) throw new Error('material ' + key);
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (g !== geo) geo.dispose();
    g.deleteAttribute('uv');
    g.applyMatrix4(local ? this.m.clone().multiply(local) : this.m);
    (this.parts.get(key) ?? this.parts.set(key, []).get(key)!).push(g);
  }
  box(key: string, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0) {
    this.add(key, new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), V(1, 1, 1)));
  }
  cyl(key: string, r: number, h: number, x: number, y: number, z: number, seg = 12, r2 = r) {
    this.add(key, new THREE.CylinderGeometry(r2, r, h, seg), new THREE.Matrix4().makeTranslation(x, y, z));
  }
  sph(key: string, rx: number, ry: number, rz: number, x: number, y: number, z: number, w = 12, h = 8) {
    this.add(key, new THREE.SphereGeometry(1, w, h), new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion(), V(rx, ry, rz)));
  }
  /** a tapered tube between two points */
  limb(key: string, a: THREE.Vector3, b: THREE.Vector3, ra: number, rb: number, seg = 6) {
    const dir = b.clone().sub(a), len = dir.length();
    this.add(key, new THREE.CylinderGeometry(rb, ra, len, seg, 1), new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), dir.normalize()), V(1, 1, 1)));
  }
  build(root: THREE.Object3D) {
    for (const [key, list] of this.parts) {
      const g = mergeGeometries(list, false)!; list.forEach(l => l.dispose());
      const mesh = new THREE.Mesh(g, this.mats[key]);
      const mat = this.mats[key] as THREE.Material;
      mesh.renderOrder = mat.transparent ? 2 : 0;
      root.add(mesh);
    }
    this.parts.clear();
  }
}

function makeMats() {
  const std = (color: number, roughness = 0.6, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const glass = (color: number, opacity: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.08, metalness: 0.1, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4 });
  return {
    wall: std(0xe6d6c2, 0.9), floorWing: std(0xb9b6b0, 0.5), ceil: std(0xf0ece4, 0.9), bench: std(0x3a3d42, 0.45), cab: std(0xd9dcdf, 0.55), white: std(0xf3f4f6, 0.4),
    dark: std(0x23262c, 0.5, 0.3), metal: std(0x9aa3ad, 0.35, 0.8), gold: std(0xe7a935, 0.35, 0.5, { emissive: 0x4a3000, emissiveIntensity: 0.4 }),
    food: std(0xc99a3a, 0.8), cotton: std(0xf4f1ea, 0.95), blue: std(0x4a63a8, 0.5), rackA: std(0x2f6fb0, 0.6), rackB: std(0xe08a2f, 0.6), rackC: std(0x7a3fa0, 0.6), rackD: std(0x3f9a5a, 0.6),
    leaf: std(0x3f8f4a, 0.8), leaf2: std(0x5fae52, 0.8), trunk: std(0x6b4a32, 0.9), planter: std(0xb8b2a8, 0.6), soil: std(0x3a2c22, 1), seal: std(0x2b3140, 0.5, 0.3),
    seat: std(0xc98a54, 0.7), rib: std(0xe4e2de, 0.5, 0.1),
    glass: glass(0xbfe6ee, 0.16), glassDome: glass(0x9fc8e6, 0.14), liquid: glass(0xaed8e8, 0.4), wingGlass: glass(0xdfeaf2, 0.55),
    tan: std(0xd7a85a, 0.65), tanDark: std(0xc4923f, 0.65), red: std(0xb83a2e, 0.35), band: std(0x3a2a1e, 0.8), bristle: std(0x1a1410, 0.8), pale: std(0xf0e6b0, 0.7), vein: std(0x9a7a4a, 0.7),
    mercury: std(0x9a9a9e, 0.6), venus: std(0xf0e2b8, 0.6), earth: std(0x3f7fd6, 0.5), mars: std(0xc4492f, 0.7), jupiter: std(0xd9a05b, 0.6), rug: std(0x56627a, 0.9), cart: std(0xc9ced6, 0.5),
    cyan: new THREE.MeshBasicMaterial({ color: 0x4de8ff }), led: new THREE.MeshBasicMaterial({ color: 0x6dffa1 }), ledR: new THREE.MeshBasicMaterial({ color: 0xff6a5a }),
    lamp: new THREE.MeshBasicMaterial({ color: 0xfff6e6 }), sun: new THREE.MeshBasicMaterial({ color: 0xffb53d }),
  } satisfies Record<string, THREE.Material>;
}

// ---------------- the giant fly exhibit (adult female D. melanogaster, STYLE_LOCK §Molly Lab exhibit anatomy) ----------------
/** Body length 1 along x, head at -x, side towards +z, body centre at the origin, feet at y = -0.3. */
function buildFly(B: Builder) {
  const R = rng(7);
  // head, brick-red compound eyes covering most of the head side, 3 ocelli, SHORT antennae with a feathery arista, proboscis
  B.sph('tan', 0.125, 0.115, 0.125, -0.43, 0.0, 0, 16, 12);
  for (const s of [-1, 1]) {
    B.sph('red', 0.082, 0.092, 0.062, -0.43, 0.025, s * 0.09, 18, 14);
    B.sph('tanDark', 0.026, 0.024, 0.024, -0.545, 0.0, s * 0.032, 8, 6); // antenna (third segment), short
    B.limb('bristle', V(-0.563, 0.006, s * 0.032), V(-0.615, 0.03, s * 0.034), 0.0035, 0.0018, 4); // arista stalk
    for (const [t, len] of [[0.25, 0.022], [0.5, 0.026], [0.75, 0.02]]) for (const q of [-1, 1]) { // a few fine branches, both sides
      const bx = -0.563 - 0.052 * t, by = 0.006 + 0.024 * t;
      B.limb('bristle', V(bx, by, s * 0.033), V(bx - 0.006, by + q * len, s * (0.033 + 0.004)), 0.0013, 0.0007, 3);
    }
  }
  for (const [dz, dx] of [[0, 0], [-0.022, 0.01], [0.022, 0.01]]) B.sph('bristle', 0.008, 0.008, 0.008, -0.4 + dx, 0.115, dz, 6, 4); // ocelli
  B.limb('pale', V(-0.48, -0.06, 0), V(-0.53, -0.14, 0), 0.025, 0.018, 6); // proboscis
  // thorax (a shade darker), abdomen, thin tergite bands at each rear edge
  B.sph('tanDark', 0.23, 0.18, 0.17, -0.2, 0.07, 0, 18, 12);
  B.sph('tan', 0.36, 0.165, 0.155, 0.19, 0.02, 0, 20, 14);
  for (let i = 0; i < 6; i++) {
    const u = -0.2 + i * 0.1, f = Math.sqrt(Math.max(0.02, 1 - (u / 0.36) ** 2)); // rear edge of segment i
    const g = new THREE.TorusGeometry(1, 0.007, 4, 20).rotateY(Math.PI / 2);
    B.add('band', g, new THREE.Matrix4().compose(V(0.19 + u, 0.02, 0), new THREE.Quaternion(), V(1, 0.168 * f, 0.158 * f)));
  }
  // a few large bristles on thorax and scutellum (not fur)
  for (const [x, z, s] of [[-0.28, 0.05, 1], [-0.22, 0.1, 1], [-0.12, 0.06, 1], [-0.1, 0.0, 1], [-0.05, 0.08, 1], [-0.3, -0.06, -1], [-0.18, -0.1, -1], [-0.09, -0.05, -1]] as [number, number, number][]) {
    const y = 0.07 + 0.18 * Math.sqrt(Math.max(0.05, 1 - ((x + 0.2) / 0.23) ** 2 - (z / 0.17) ** 2));
    B.limb('bristle', V(x, y - 0.01, z), V(x + 0.07, y + 0.07 + R() * 0.02, z + s * 0.01), 0.005, 0.0012, 4);
  }
  // wings: two, clear, folded flat over the abdomen, reaching past its tip; veins L1-L5 + 2 cross-veins
  for (const s of [-1, 1]) {
    B.push(new THREE.Matrix4().compose(V(-0.17, 0.2, s * 0.06), new THREE.Quaternion().setFromEuler(new THREE.Euler(s * 0.3, s * -0.07, 0.02)), V(1, 1, s)));
    const sh = new THREE.Shape(); sh.moveTo(0, 0);
    sh.bezierCurveTo(0.1, 0.075, 0.5, 0.1, 0.78, 0.04); sh.bezierCurveTo(0.84, -0.02, 0.6, -0.1, 0.3, -0.09); sh.bezierCurveTo(0.14, -0.08, 0.05, -0.04, 0, 0);
    B.add('wingGlass', new THREE.ShapeGeometry(sh, 16).rotateX(-Math.PI / 2)); // shape y -> world -z... mirrored by s below
    const vein = (pts: [number, number][]) => { for (let i = 1; i < pts.length; i++) B.limb('vein', V(pts[i - 1][0], 0.001, -pts[i - 1][1]), V(pts[i][0], 0.001, -pts[i][1]), 0.0035, 0.0035, 3); };
    vein([[0, 0], [0.2, 0.062], [0.5, 0.075], [0.76, 0.045]]);        // L1 / costa
    vein([[0.1, 0.02], [0.35, 0.045], [0.62, 0.05], [0.8, 0.035]]);   // L2
    vein([[0.1, 0.0], [0.4, 0.01], [0.82, 0.005]]);                   // L3
    vein([[0.1, -0.015], [0.4, -0.03], [0.8, -0.03]]);                // L4
    vein([[0.08, -0.03], [0.3, -0.07], [0.62, -0.08], [0.76, -0.05]]); // L5
    vein([[0.34, 0.044], [0.36, -0.03]]); vein([[0.5, 0.01], [0.52, -0.035]]); // two cross-veins
    B.pop();
    // haltere: pale stalk + small knob, just behind and below the wing base; length about 1/5 of the wing, knob under 1/4 of eye height
    const hb = V(-0.12, 0.1, s * 0.12), he = V(-0.07, 0.07, s * 0.27);
    B.limb('pale', hb, he, 0.007, 0.005, 5); B.sph('pale', 0.017, 0.017, 0.017, he.x, he.y, he.z, 8, 6);
  }
  // six legs, same tan, 5 tarsal segments, 2 claws each
  const legs: [number, number][] = [[-0.3, 0.1], [-0.2, 0.12], [-0.08, 0.11]]; // [x, z root]
  for (const [li, [lx, lz]] of legs.entries()) for (const s of [-1, 1]) {
    const dx = li === 0 ? -0.1 : li === 1 ? 0.0 : 0.12; // front leg reaches forward, hind backward
    const root = V(lx, -0.06, s * lz), knee = V(lx + dx * 0.4, 0.06 - li * 0.01, s * (lz + 0.17)), ankle = V(lx + dx, -0.24, s * (lz + 0.27));
    B.sph('tan', 0.03, 0.03, 0.03, root.x, root.y, root.z, 8, 6);
    B.limb('tan', root, knee, 0.026, 0.02); B.sph('tan', 0.021, 0.021, 0.021, knee.x, knee.y, knee.z, 8, 6);
    B.limb('tan', knee, ankle, 0.017, 0.011);
    let p = ankle.clone();
    for (let k = 0; k < 5; k++) { // tarsus: 5 short segments along the ground
      const n = p.clone().add(V(dx * 0.1 * (k < 4 ? 1 : 0.6) * (li === 0 ? 1 : 1), -0.012 * (k < 2 ? 1 : 0.3), s * 0.012)); n.y = Math.max(-0.3, n.y);
      B.limb('tan', p, n, 0.0085 - k * 0.0006, 0.0075 - k * 0.0006, 5); p = n;
    }
    for (const q of [-1, 1]) B.limb('bristle', p, p.clone().add(V(dx * 0.06, -0.02, q * 0.016 + s * 0.01)), 0.003, 0.0008, 3); // two claws
  }
}

// ---------------- texture painters (no letters except the scale card) ----------------
function paintBrain(g: CanvasRenderingContext2D) {
  const R = rng(11); g.fillStyle = '#0B1424'; g.fillRect(0, 0, 512, 288);
  const cols = ['#36e0ff', '#6dffa1', '#ff6aa8', '#ffd24a', '#9a7bff', '#4aa8ff'];
  const blob = (cx: number, cy: number, rx: number, ry: number, n: number) => { for (let i = 0; i < n; i++) { const a = R() * 6.283, r = Math.sqrt(R()); g.fillStyle = cols[(R() * cols.length) | 0]; g.globalAlpha = 0.5 + R() * 0.5; g.beginPath(); g.arc(cx + Math.cos(a) * rx * r, cy + Math.sin(a) * ry * r, 1.5 + R() * 1.6, 0, 6.283); g.fill(); } };
  blob(135, 150, 62, 76, 900); blob(377, 150, 62, 76, 900);       // two optic lobes
  blob(256, 125, 82, 62, 1000); blob(256, 190, 36, 34, 300);      // central brain, lower part
  // "model" tag, no letters: a dashed outline with a pencil (a drawing, not a scan)
  g.globalAlpha = 1; g.strokeStyle = '#ffd24a'; g.fillStyle = 'rgba(11,20,36,0.9)'; g.lineWidth = 3; g.setLineDash([6, 4]); g.beginPath(); g.roundRect(424, 204, 80, 72, 10); g.fill(); g.stroke(); g.setLineDash([]);
  g.fillStyle = '#ffd24a'; g.beginPath(); g.moveTo(436, 266); g.lineTo(442, 248); g.lineTo(482, 218); g.lineTo(492, 230); g.lineTo(452, 262); g.closePath(); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(436, 266); g.lineTo(442, 248); g.lineTo(452, 262); g.closePath(); g.fill();
  g.globalAlpha = 0.5; g.strokeStyle = '#fff'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(190, 120); g.quadraticCurveTo(256, 80, 322, 120); g.stroke(); g.globalAlpha = 1;
}
function paintTrace(g: CanvasRenderingContext2D) {
  const R = rng(5); g.fillStyle = '#0B1424'; g.fillRect(0, 0, 256, 160);
  ['#ff6a5a', '#ffd24a', '#6dffa1', '#4de8ff'].forEach((c, k) => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); for (let x = 0; x <= 256; x += 3) { const spike = R() < 0.1 ? 26 : 5; const y = 30 + k * 32 + (R() - 0.5) * spike * 2; x ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
}
function paintTrack(g: CanvasRenderingContext2D) {
  const R = rng(3); g.fillStyle = '#0B1424'; g.fillRect(0, 0, 256, 160); g.fillStyle = '#3a3d42'; g.beginPath(); g.arc(80, 82, 62, 0, 6.283); g.fill();
  ['#ff6a5a', '#4de8ff', '#ffd24a'].forEach(c => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); let x = 80, y = 82, a = R() * 6; for (let i = 0; i < 40; i++) { a += (R() - 0.5) * 1.6; x = Math.max(30, Math.min(130, x + Math.cos(a) * 10)); y = Math.max(32, Math.min(132, y + Math.sin(a) * 10)); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); });
  g.fillStyle = '#233'; for (let i = 0; i < 6; i++) g.fillRect(178, 30 + i * 18, 60, 8); g.fillStyle = '#6dffa1'; g.fillRect(178, 30, 36, 8);
}
function paintBoard(g: CanvasRenderingContext2D) {
  g.fillStyle = '#fbfbf8'; g.fillRect(0, 0, 512, 320); g.lineWidth = 3;
  g.strokeStyle = '#2b3140'; g.beginPath(); g.ellipse(256, 150, 80, 56, 0, 0, 6.283); g.moveTo(256, 94); g.lineTo(256, 206); g.stroke();
  g.beginPath(); g.ellipse(160, 150, 30, 48, 0, 0, 6.283); g.ellipse(352, 150, 30, 48, 0, 0, 6.283); g.stroke();
  const arrow = (x1: number, y1: number, x2: number, y2: number, c: string) => { g.strokeStyle = c; g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo((x1 + x2) / 2 + 12, (y1 + y2) / 2 - 12, x2, y2); g.stroke(); g.beginPath(); g.arc(x2, y2, 4, 0, 6.283); g.stroke(); };
  arrow(60, 60, 200, 120, '#ef5b5b'); arrow(450, 60, 320, 120, '#e0a020'); arrow(90, 270, 220, 190, '#3f9a5a'); arrow(430, 270, 300, 190, '#4a63a8');
  g.strokeStyle = '#4a63a8'; g.strokeRect(40, 36, 30, 30); g.strokeStyle = '#7a3fa0'; g.beginPath(); g.moveTo(420, 36); g.lineTo(440, 70); g.lineTo(400, 70); g.closePath(); g.stroke();
  g.strokeStyle = '#3f9a5a'; g.beginPath(); g.arc(70, 290, 10, 0, 6.283); g.moveTo(80, 290); g.lineTo(120, 290); g.arc(130, 290, 10, 0, 6.283); g.stroke();
}
function paintInfo(g: CanvasRenderingContext2D) { // atrium board: pictograms only
  g.fillStyle = '#10264a'; g.fillRect(0, 0, 384, 192); g.strokeStyle = '#7fd3ff'; g.lineWidth = 3;
  [0, 1, 2, 3].forEach(i => { const x = 24 + i * 90; g.strokeRect(x, 28, 70, 70); g.beginPath(); if (i === 0) g.arc(x + 35, 63, 20, 0, 6.283); if (i === 1) { g.moveTo(x + 35, 40); g.lineTo(x + 56, 84); g.lineTo(x + 14, 84); g.closePath(); } if (i === 2) { g.moveTo(x + 14, 63); g.lineTo(x + 56, 63); g.moveTo(x + 35, 42); g.lineTo(x + 35, 84); } if (i === 3) { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 9 : 22; g.lineTo(x + 35 + Math.cos(a) * r, 63 + Math.sin(a) * r); } g.closePath(); } g.stroke(); });
  g.fillStyle = '#4de8ff'; for (let i = 0; i < 4; i++) g.fillRect(24, 124 + i * 14, 150 + i * 40, 6);
}
function paintFloor(g: CanvasRenderingContext2D) {
  g.fillStyle = '#d9cfbf'; g.fillRect(0, 0, 256, 256); g.strokeStyle = '#d0c7b8'; g.lineWidth = 2; g.strokeRect(0, 0, 256, 256); g.strokeRect(0, 0, 128, 128); g.strokeRect(128, 128, 128, 128);
  g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(128, 0, 128, 128); g.fillRect(0, 128, 128, 128);
}
function paintCard(g: CanvasRenderingContext2D) {
  g.fillStyle = '#f7f8fa'; g.fillRect(0, 0, 1024, 512); g.strokeStyle = '#9aa3ad'; g.lineWidth = 6; g.strokeRect(6, 6, 1012, 500);
  g.fillStyle = '#1a2233'; g.font = '700 54px "Exo 2", system-ui, sans-serif'; g.textAlign = 'center'; g.fillText(SCALE_CARD_TEXT, 512, 100);
  // life-size: 1 mm = 80 px; ruler 0..10 mm; the 2.5 mm silhouette (200 px) sits on it
  const x0 = 112, mm = 80, y0 = 420;
  g.strokeStyle = '#1a2233'; g.fillStyle = '#1a2233'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 10 * mm, y0); g.stroke();
  g.font = '600 34px system-ui, sans-serif';
  for (let i = 0; i <= 20; i++) { const x = x0 + i * mm / 2, major = i % 2 === 0; g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y0 + (major ? 40 : 24)); g.stroke(); if (major && i % 4 === 0) g.fillText(String(i / 2), x, y0 + 80); }
  g.fillText('mm', x0 + 10 * mm + 40, y0 + 80);
  const fx = x0, fy = 300, L = 2.5 * mm; // silhouette, head left, 2.5 mm long
  g.fillStyle = '#d7a85a'; g.beginPath(); g.ellipse(fx + L * 0.7, fy, L * 0.3, 26, 0, 0, 6.283); g.fill(); g.beginPath(); g.ellipse(fx + L * 0.28, fy - 3, L * 0.2, 28, 0, 0, 6.283); g.fill();
  g.fillStyle = '#b83a2e'; g.beginPath(); g.arc(fx + L * 0.1, fy - 4, 20, 0, 6.283); g.fill(); g.fillStyle = '#d7a85a'; g.beginPath(); g.arc(fx + L * 0.08, fy - 2, 26, 0, 6.283); g.globalCompositeOperation = 'destination-over'; g.fill(); g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(160,190,210,0.5)'; g.beginPath(); g.ellipse(fx + L * 0.75, fy - 22, L * 0.4, 12, -0.05, 0, 6.283); g.fill();
  g.strokeStyle = '#3a2a1e'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(fx, fy + 36); g.lineTo(fx + L, fy + 36); g.stroke();
}

// ---------------- the room ----------------
export function buildInstituteInterior(env: THREE.Texture | null): InstituteInterior {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9d6ee);
  if (env) { scene.environment = env; scene.environmentIntensity = 0.3; }
  const camera = new THREE.PerspectiveCamera(56, window.innerWidth / window.innerHeight, 0.1, 120);
  const mats = makeMats();
  const B = new Builder(mats);
  const R = rng(21);

  // ---- atrium: x -12..4, z -10..9; barrel dome (ribs + glass) 8 m wide, springing at y 3.5
  const AX = -4, AR = 8, SY = 3.5, KY = 0.62;
  B.box('wall', 16, SY, 0.3, AX, SY / 2, -10);                              // end wall
  B.box('wall', 0.3, SY, 19, -12, SY / 2, -0.5);                            // left wall
  B.box('wall', 16, 0.2, 0.2, AX, 0.1, -9.85);
  { const s = new THREE.Shape(); s.absellipse(0, 0, AR, AR * KY, 0, Math.PI, false); s.closePath(); B.add('wall', new THREE.ShapeGeometry(s, 24), new THREE.Matrix4().makeTranslation(AX, SY, -10)); }
  for (let i = 0; i <= 7; i++) { // ribs
    const g = new THREE.TorusGeometry(AR, 0.07, 5, 28, Math.PI);
    B.add('rib', g, new THREE.Matrix4().compose(V(AX, SY, -9.9 + i * 2.7), new THREE.Quaternion(), V(1, KY, 1)));
  }
  for (const a of [0.35, 0.7, 1.05, 1.4, 1.75, 2.1, 2.45, 2.8]) { // long purlins along the dome
    const x = AX + Math.cos(a) * AR, y = SY + Math.sin(a) * AR * KY;
    B.box('rib', 0.08, 0.08, 19, x, y, -0.5);
  }
  { const g = new THREE.CylinderGeometry(AR, AR, 19, 28, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2); B.add('glassDome', g, new THREE.Matrix4().compose(V(AX, SY, -0.5), new THREE.Quaternion(), V(1, KY, 1))); }
  // partition atrium | wing at x = 4: glass with a wide opening, gold lintel
  B.box('glass', 0.06, SY, 5, 4, SY / 2, -7.5); B.box('glass', 0.06, SY, 4.5, 4, SY / 2, 6.75);
  B.box('rib', 0.18, SY, 0.18, 4, SY / 2, -5); B.box('rib', 0.18, SY, 0.18, 4, SY / 2, 4.5); B.box('rib', 0.2, 0.2, 19, 4, SY, -0.5);
  B.box('rib', 0.14, 0.08, 9.7, 4, SY - 0.4, -0.25); B.box('gold', 0.16, 0.025, 9.7, 4, SY - 0.46, -0.25);
  // orrery pictogram-free mobile is separate (animated); planters with trees in sealed glass
  const planter = (x: number, z: number, s = 1) => {
    B.box('planter', 1.3 * s, 0.35, 1.3 * s, x, 0.175, z);
    B.box('glass', 1.2 * s, 0.7, 1.2 * s, x, 0.7, z);
    B.box('soil', 1.16 * s, 0.4, 1.16 * s, x, 0.55, z);
    B.box('seal', 1.3 * s, 0.07, 0.07, x, 1.05, z + 0.62 * s); B.box('seal', 1.3 * s, 0.07, 0.07, x, 1.05, z - 0.62 * s); B.box('seal', 0.07, 0.07, 1.3 * s, x + 0.62 * s, 1.05, z); B.box('seal', 0.07, 0.07, 1.3 * s, x - 0.62 * s, 1.05, z);
    B.cyl('metal', 0.04, 0.5, x + 0.68 * s, 0.55, z, 8); B.cyl('metal', 0.04, 0.2, x + 0.58 * s, 0.82, z, 8); // pipe and valve
    B.add('red', new THREE.TorusGeometry(0.07, 0.015, 5, 10), new THREE.Matrix4().compose(V(x + 0.68 * s, 0.84, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2, 0, 0)), V(1, 1, 1)));
    B.limb('trunk', V(x, 0.7, z), V(x + 0.05, 2.6 * s, z - 0.03), 0.09, 0.05, 7);
    for (let i = 0; i < 5; i++) B.sph(i % 2 ? 'leaf' : 'leaf2', 0.55 * s, 0.45 * s, 0.55 * s, x + (R() - 0.5) * 0.7 * s, (2.2 + i * 0.28) * s, z + (R() - 0.5) * 0.7 * s, 16, 11);
  };
  planter(-9.2, 5.6, 1.1); planter(-9.5, -2, 1.1); planter(0.3, -8.6); planter(-0.6, -5.2, 1.1); planter(-5.8, -8.2);
  for (const [x, z, ry] of [[-8, 1.8, 0], [-2, 6.6, 0]] as [number, number, number][]) { B.box('seat', 2.2, 0.12, 0.6, x, 0.46, z, ry); B.box('dark', 0.1, 0.44, 0.5, x - 0.9, 0.22, z, ry); B.box('dark', 0.1, 0.44, 0.5, x + 0.9, 0.22, z, ry); }
  B.cyl('white', 1.5, 0.95, -4.4, 0.475, -5.4, 28); B.cyl('gold', 1.55, 0.06, -4.4, 0.96, -5.4, 28); B.cyl('dark', 1.52, 0.1, -4.4, 0.05, -5.4, 28); // round info desk
  B.box('dark', 0.1, 1.85, 3.45, -11.85, 2.1, -4.5); // info board bezel (screen mesh below)

  // ---- Neuroscience wing: x 4..18, z -10..6, ceiling 3.6
  B.box('wall', 14, 3.6, 0.3, 11, 1.8, 6.1); B.box('wall', 14, 3.6, 0.3, 11, 1.8, -10.1); B.box('wall', 0.3, 3.6, 16, 18.1, 1.8, -2);
  B.box('ceil', 14, 0.2, 16, 11, 3.7, -2);
  for (const x of [7, 11, 15]) B.box('lamp', 2.6, 0.04, 0.5, x, 3.58, -4.4), B.box('lamp', 2.6, 0.04, 0.5, x, 3.58, -8);
  B.box('dark', 14, 0.12, 0.05, 11, 0.06, -9.93); // skirting
  // set pieces: a door with a gold frame in the right wall, wall cabinets, a trolley, a round rug under the exhibit
  B.box('blue', 0.1, 2.3, 1.2, 17.9, 1.15, -1.5); B.box('gold', 0.14, 0.08, 1.35, 17.88, 2.34, -1.5); B.box('gold', 0.14, 2.34, 0.08, 17.88, 1.17, -0.84); B.box('gold', 0.14, 2.34, 0.08, 17.88, 1.17, -2.16); B.box('metal', 0.06, 0.08, 0.3, 17.8, 1.1, -0.95);
  for (const z of [2.0, 3.2, 4.4]) { B.box('cab', 0.45, 0.9, 1.1, 17.8, 2.5, z); B.box('metal', 0.03, 0.3, 0.03, 17.55, 2.3, z + 0.35); }
  B.box('cart', 0.9, 0.04, 0.55, 15.2, 0.78, 3.0); B.box('cart', 0.9, 0.04, 0.55, 15.2, 0.3, 3.0); for (const [dx, dz] of [[-0.42, -0.25], [0.42, -0.25], [-0.42, 0.25], [0.42, 0.25]]) B.cyl('metal', 0.02, 0.8, 15.2 + dx, 0.4, 3.0 + dz, 6);
  B.cyl('glass', 0.16, 0.02, 14.95, 0.81, 3.0, 16); B.cyl('glass', 0.16, 0.02, 15.45, 0.81, 3.0, 16);
  B.cyl('rug', 1.9, 0.01, 7.2, 0.012, 1.0, 36);
  // fume hood (back-left): clear glass sash, plain liquid in a flask, hose
  B.box('white', 2.5, 2.9, 1.3, 6.2, 1.45, -9.3); B.box('glass', 2.1, 1.1, 0.04, 6.2, 1.55, -8.64); B.box('dark', 2.1, 0.06, 0.06, 6.2, 2.1, -8.64);
  B.box('bench', 2.2, 0.06, 1.0, 6.2, 0.92, -9.35); B.box('cab', 2.4, 0.9, 1.2, 6.2, 0.45, -9.25);
  B.cyl('glass', 0.13, 0.32, 6.0, 1.12, -9.2, 14); B.cyl('liquid', 0.12, 0.14, 6.0, 1.05, -9.2, 14); B.cyl('glass', 0.04, 0.2, 6.0, 1.34, -9.2, 8);
  B.cyl('blue', 0.2, 0.08, 6.6, 0.99, -9.2, 14); B.add('dark', new THREE.TorusGeometry(0.35, 0.035, 6, 14, Math.PI), new THREE.Matrix4().compose(V(5.4, 3.1, -9.6), new THREE.Quaternion(), V(1, 1, 1)));
  B.cyl('dark', 0.1, 0.9, 5.05, 3.3, -9.6, 8); B.sph('led', 0.03, 0.03, 0.03, 7.5, 1.7, -8.62, 6, 4); B.sph('ledR', 0.03, 0.03, 0.03, 7.5, 1.55, -8.62, 6, 4);
  // back counter with cabinets (x 7.6..17.5)
  B.box('cab', 9.9, 0.9, 0.9, 12.55, 0.45, -9.5); B.box('bench', 10, 0.06, 1.0, 12.55, 0.93, -9.5);
  for (let i = 0; i < 10; i++) { B.box('dark', 0.015, 0.8, 0.02, 7.7 + i, 0.45, -9.04); B.box('metal', 0.3, 0.025, 0.03, 8.0 + i - 0.3, 0.78, -9.03); }
  // whiteboard frame, monitor bezel with cyan edge (screens are textured planes), shelves with vial rows
  B.box('metal', 2.0, 1.3, 0.05, 9.0, 2.25, -9.93); B.box('dark', 3.3, 1.9, 0.08, 12.6, 2.7, -9.93); B.box('cyan', 3.4, 2.0, 0.04, 12.6, 2.7, -9.96);
  // incubator + fridge + shelf unit
  B.box('metal', 1.4, 1.2, 0.8, 14.6, 1.56, -9.45); B.box('glass', 1.2, 1.0, 0.04, 14.6, 1.56, -9.03); for (const y of [1.3, 1.6, 1.9]) B.box('blue', 1.1, 0.04, 0.5, 14.6, y, -9.35);
  B.box('metal', 1.1, 2.1, 0.9, 16.4, 1.05, -9.4); B.box('glass', 0.9, 1.7, 0.04, 16.4, 1.1, -8.93); for (const y of [0.5, 0.95, 1.4]) B.box('rackA', 0.8, 0.05, 0.5, 16.4, y, -9.25);
  B.box('dark', 0.05, 1.8, 0.7, 17.95, 1.6, -5.6); for (const y of [1.0, 1.7, 2.4]) B.box('metal', 0.5, 0.05, 3.2, 17.8, y, -5.6);
  const rack = (key: string, x: number, y: number, z: number, n = 8, ry = 0, toward = 1) => { // vial rack: tubes with food at the bottom and a cotton plug
    B.box(key, 0.12 * 3, 0.03, 0.045 * n + 0.04, x, y + 0.015, z);
    for (let i = 0; i < n; i++) for (const row of [-0.035, 0.035]) {
      const zz = z + (i - (n - 1) / 2) * 0.045, xx = x + row;
      B.cyl('glass', 0.018, 0.13, xx, y + 0.095, zz, 6); B.cyl('food', 0.0165, 0.04, xx, y + 0.05, zz, 6); B.cyl('cotton', 0.017, 0.035, xx, y + 0.17, zz, 6);
    }
    void ry; void toward;
  };
  for (const [y, z0] of [[1.0, -7.2], [1.7, -6.0], [2.4, -4.4]] as [number, number][]) for (let k = 0; k < 3; k++) rack(['rackA', 'rackB', 'rackC'][k % 3], 17.8, y + 0.025, z0 - k * 0.3 + 0.0, 5);
  // island bench (the microscope bench), cabinets below
  B.box('cab', 5.4, 0.9, 1.4, 10.5, 0.45, -5.6); B.box('bench', 5.5, 0.06, 1.5, 10.5, 0.93, -5.6);
  for (let i = 0; i < 5; i++) B.box('metal', 0.3, 0.025, 0.03, 8.4 + i * 1.0, 0.78, -4.89);
  // stereo microscope with CO2 pad on the stage, sleeping flies, hose to the CO2 line
  const mx = 10.2, my = 0.96, mz = -5.1;
  B.box('white', 0.6, 0.07, 0.5, mx, my + 0.035, mz); B.cyl('metal', 0.03, 0.55, mx, my + 0.33, mz - 0.18, 8); B.box('white', 0.3, 0.12, 0.34, mx, my + 0.58, mz - 0.04);
  B.limb('white', V(mx - 0.08, my + 0.6, mz + 0.05), V(mx - 0.13, my + 0.82, mz + 0.24), 0.045, 0.04, 8); B.limb('white', V(mx + 0.08, my + 0.6, mz + 0.05), V(mx + 0.13, my + 0.82, mz + 0.24), 0.045, 0.04, 8);
  B.cyl('dark', 0.05, 0.1, mx, my + 0.46, mz + 0.06, 10); B.cyl('dark', 0.03, 0.04, mx - 0.13, my + 0.84, mz + 0.26, 8); B.cyl('dark', 0.03, 0.04, mx + 0.13, my + 0.84, mz + 0.26, 8);
  B.cyl('white', 0.16, 0.025, mx, my + 0.19, mz + 0.06, 20); B.cyl('metal', 0.115, 0.012, mx, my + 0.205, mz + 0.06, 18); // stage and CO2 pad
  for (let i = 0; i < 5; i++) { // anaesthetised flies lie still on their sides or backs, wings flat
    const fx = mx + (R() - 0.5) * 0.14, fz = mz + 0.06 + (R() - 0.5) * 0.14, roll = (i % 2 ? 1 : -1) * (1.2 + R() * 0.4), yaw = R() * 3;
    B.add('tan', new THREE.SphereGeometry(1, 7, 5), new THREE.Matrix4().compose(V(fx, my + 0.216, fz), new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, yaw, 0)), V(0.012, 0.0055, 0.006)));
    B.add('wingGlass', new THREE.SphereGeometry(1, 6, 4), new THREE.Matrix4().compose(V(fx + Math.cos(yaw) * 0.002, my + 0.2215, fz), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)), V(0.011, 0.0008, 0.0035)));
  }
  B.cyl('white', 0.03, 0.03, mx, my + 0.06, mz - 0.3, 8);
  B.add('dark', new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(mx + 0.1, my + 0.2, mz + 0.06), V(mx + 0.5, my + 0.08, mz + 0.3), V(mx + 1.8, my + 0.03, mz + 0.45), V(mx + 3.0, my + 0.02, mz + 0.4), V(13.5, 1.0, mz + 0.35)]), 24, 0.012, 5));
  B.cyl('metal', 0.1, 0.9, 13.55, 0.45, mz + 0.3, 14); B.sph('metal', 0.1, 0.07, 0.1, 13.55, 0.92, mz + 0.3, 12, 6); B.box('dark', 0.1, 0.1, 0.1, 13.55, 1.0, mz + 0.3); B.cyl('blue', 0.102, 0.12, 13.55, 0.7, mz + 0.3, 14); // gas cylinder with a regulator (no gas is shown)
  // Molly's place: a neutral floor mark in front of the microscope (no Molly, her model is undecided)
  B.cyl('seal', 0.5, 0.012, MOLLY_SPOT.x, 0.012, MOLLY_SPOT.z, 28); B.cyl('rib', 0.44, 0.016, MOLLY_SPOT.x, 0.014, MOLLY_SPOT.z, 28); B.cyl('gold', 0.52, 0.008, MOLLY_SPOT.x, 0.009, MOLLY_SPOT.z, 28);
  // laptop, vial racks, petri dishes, pipettes on the island; arena stage + camera + monitor on the back counter
  B.box('dark', 0.55, 0.025, 0.38, 12.4, 0.975, -5.6); B.add('dark', new THREE.BoxGeometry(0.55, 0.36, 0.02), new THREE.Matrix4().compose(V(12.4, 1.17, -5.82), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, 0, 0)), V(1, 1, 1)));
  rack('rackA', 8.9, 0.96, -5.5, 8); rack('rackB', 11.5, 0.96, -5.9, 8); rack('rackD', 9.2, 0.96, -6.1, 6); rack('rackC', 8.9, 0.96, -6.0, 6);
  for (const [x, z] of [[10.9, -5.0], [11.2, -5.15], [8.5, -4.95]] as [number, number][]) { B.cyl('glass', 0.07, 0.015, x, 0.97, z, 16); B.cyl('food', 0.06, 0.008, x, 0.965, z, 16); }
  B.limb('white', V(12.0, 0.98, -5.0), V(12.5, 0.98, -4.95), 0.012, 0.01, 6); B.limb('blue', V(11.7, 0.98, -4.9), V(12.0, 0.98, -4.92), 0.016, 0.014, 6);
  B.box('bench', 0.9, 0.12, 0.7, 8.4, 1.0, -9.3); B.cyl('glass', 0.18, 0.02, 8.4, 1.07, -9.3, 20); B.box('white', 0.9, 0.7, 0.04, 8.4, 1.44, -9.68); // arena stage with a petri dish and a white screen
  B.limb('metal', V(9.3, 0.95, -9.2), V(9.0, 1.4, -9.1), 0.012, 0.012); B.limb('metal', V(9.3, 0.95, -9.2), V(9.55, 1.4, -9.15), 0.012, 0.012); B.limb('metal', V(9.3, 0.95, -9.2), V(9.3, 1.4, -9.45), 0.012, 0.012); B.box('dark', 0.22, 0.14, 0.14, 9.3, 1.5, -9.15); B.cyl('dark', 0.05, 0.1, 9.3, 1.5, -9.05, 10);
  B.box('dark', 1.0, 0.7, 0.05, 10.8, 1.38, -9.6); B.box('dark', 0.1, 0.2, 0.1, 10.8, 1.03, -9.6); B.box('dark', 0.5, 0.025, 0.2, 10.8, 0.97, -9.4);
  // ---- exhibit: pedestal, glass case, giant fly
  const ex = 7.2, ez = 0.5, FS = 1.25;
  B.box('cab', 2.1, 1.0, 1.1, ex, 0.5, ez); B.box('bench', 2.2, 0.06, 1.2, ex, 1.03, ez); B.box('white', 1.9, 0.04, 0.9, ex, 1.08, ez - 0.05);
  B.box('glass', 1.8, 1.1, 0.8, ex, 1.65, ez - 0.05); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('rib', 0.04, 1.1, 0.04, ex + sx * 0.9, 1.65, ez - 0.05 + sz * 0.4); B.box('rib', 1.84, 0.04, 0.84, ex, 2.2, ez - 0.05);
  B.limb('trunk', V(ex - 0.7, 1.12, ez - 0.2), V(ex + 0.75, 1.2, ez - 0.25), 0.07, 0.06, 8); // a plain branch to stand on
  B.push(new THREE.Matrix4().compose(V(ex + 0.04, 1.2 + 0.07 + 0.3 * FS, ez - 0.08), new THREE.Quaternion(), V(FS, FS, FS)));
  buildFly(B);
  B.pop();
  B.add('white', new THREE.BoxGeometry(0.56, 0.3, 0.03), new THREE.Matrix4().compose(V(ex + 0.55, 1.2, ez + 0.52), new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.28, 0, 0)), V(1, 1, 1))); // card plate
  B.build(scene);

  // ---- textured, unlit planes
  const plane = (map: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = 0, rx = 0, lit = false) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lit ? new THREE.MeshStandardMaterial({ map, roughness: 0.6 }) : new THREE.MeshBasicMaterial({ map, toneMapped: false }));
    m.position.set(x, y, z); m.rotation.set(rx, ry, 0); scene.add(m); return m;
  };
  plane(canvasTex(512, 288, paintBrain), 3.1, 1.74, 12.6, 2.7, -9.88);
  plane(canvasTex(512, 320, paintBoard), 1.9, 1.2, 9.0, 2.25, -9.9, 0, 0, true);
  plane(canvasTex(256, 160, paintTrace), 0.5, 0.31, 12.4, 1.17, -5.805, 0, -0.2);
  plane(canvasTex(256, 160, paintTrack), 0.95, 0.6, 10.8, 1.42, -9.57);
  plane(canvasTex(384, 192, paintInfo), 3.3, 1.65, -11.7, 2.1, -4.5, Math.PI / 2);
  plane(canvasTex(1024, 512, paintCard), 0.52, 0.26, ex + 0.55, 1.2, ez + 0.54, 0, -0.28, true);
  const fl = plane(canvasTex(256, 256, paintFloor, [8, 10]), 16, 19, AX, 0.005, -0.5, 0, -Math.PI / 2, true); (fl.material as THREE.MeshStandardMaterial).roughness = 0.45;
  const wf = new THREE.Mesh(new THREE.PlaneGeometry(14, 16), mats.floorWing); wf.rotation.x = -Math.PI / 2; wf.position.set(11, 0.004, -2); scene.add(wf);

  // ---- orrery mobile (sun, rings, planets), slowly turning unless Calm lights
  const orrery = new THREE.Group(); orrery.position.set(AX, 6.1, -2.5); scene.add(orrery);
  const sun = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), mats.sun); orrery.add(sun);
  // order from the Sun is right (Mercury, Venus, Earth, Mars, Jupiter); sizes and spacing are NOT to scale (registry molly-lab-orrery-model)
  const ringB = new Builder(mats); const planets: [number, string, number][] = [[1.1, 'mercury', 0.1], [1.7, 'venus', 0.17], [2.4, 'earth', 0.18], [3.1, 'mars', 0.13], [4.1, 'jupiter', 0.36]];
  planets.forEach(([r, key, sz], i) => { ringB.add('metal', new THREE.TorusGeometry(r, 0.012, 4, 40).rotateX(Math.PI / 2)); const a = i * 1.9 + 0.4; ringB.sph(key, sz, sz, sz, Math.cos(a) * r, 0, Math.sin(a) * r, 14, 10); });
  ringB.build(orrery);
  for (const [x, z] of [[-1, -1], [1, 1], [-1, 1]] as [number, number][]) { // hanging wires to the dome
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 4, 4), mats.metal); w.position.set(x * 2, 2, z * 2); orrery.add(w);
  }

  // ---- light: hemisphere + a sun beam through the dome + warm wing lamps (no shadows: nothing here casts any)
  scene.add(new THREE.HemisphereLight(0xdfeaff, 0x8a7a68, 0.8));
  const beam = new THREE.DirectionalLight(0xfff2df, 1.2); beam.position.set(-2, 14, 6); beam.target.position.set(4, 0, -2); scene.add(beam, beam.target);
  for (const [x, z] of [[8, -4], [14, -5], [10, 1]] as [number, number][]) { const p = new THREE.PointLight(0xffe6c4, 7, 11, 2); p.position.set(x, 3.2, z); scene.add(p); }
  const glow = new THREE.PointLight(0x7fe3ff, 3.5, 7, 2); glow.position.set(12.6, 2.4, -8.6); scene.add(glow);

  // ---- camera: fixed shot + a gentle idle drift (none in Calm lights)
  let shift = 0;
  const it: InstituteInterior = {
    scene, camera, shot: 'wing',
    setShot(s) { it.shot = s; },
    update(t, calm, freeW) {
      const vw = window.innerWidth, vh = window.innerHeight, s = SHOTS[it.shot], a = vw / vh;
      // hub docked on the right: shift the picture so the shot's centre sits in the free strip on the left
      const sh = freeW && freeW < vw * 0.8 ? Math.round(vw / 2 - freeW / 2) : 0;
      if (sh !== shift) { shift = sh; if (sh) camera.setViewOffset(vw, vh, sh, 0, vw, vh); else camera.clearViewOffset(); }
      const d = calm ? 0 : 1, k = it.shot === 'exhibit' ? 0.5 : 1;
      camera.position.set(s.pos[0] + Math.sin(t * 0.17) * 0.45 * d * k, s.pos[1] + Math.sin(t * 0.23) * 0.07 * d, s.pos[2] + Math.cos(t * 0.13) * 0.3 * d * k);
      if (camera.aspect !== a || camera.fov !== s.fov) { camera.aspect = a; camera.fov = s.fov; camera.updateProjectionMatrix(); }
      camera.lookAt(s.target[0] + Math.sin(t * 0.11) * 0.25 * d * k, s.target[1], s.target[2]);
      if (!calm) orrery.rotation.y = t * 0.12;
    },
    /** Not called by the game: the interior stays resident once built (about 1 MB of GPU memory) so re-opening the hub never hitches. Used by tests. */
    dispose() { disposeTree(scene); },
  };
  it.update(0, true);
  return it;
}
