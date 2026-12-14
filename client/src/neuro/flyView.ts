// 🪰 Neuro Lab: the 3D arena and the procedural fly (three.js). Pure rendering + pointer input; all behaviour comes
// from World (world.ts), i.e. from the brain's motor neurons.
// The articulated fly and the arena are ported and extended from FLY67 arena3d.js (© 2026 Ruben Gexhaw, MIT):
// studio lighting, odour plumes as particle clouds, T-maze geometry, scale bar, chase/orbit camera, tool placement.
//
// World mapping: world (x, y) in mm → three (x, 0, y), Y is up. Fly local frame: +X forward, +Y up, +Z right.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { odorById } from './odors';
import type { Drop, FlyBody, World } from './world';

const TAU = Math.PI * 2;
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => { const d = ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI; return a + d * t; };

export const DROP_COLORS: Record<string, number> = { sugar: 0xffc94d, bitter: 0xb46cff, water: 0x3fc2ee };
export type Tool = 'look' | 'sugar' | 'bitter' | 'water' | 'threat' | 'puff' | 'erase' | string;

// ------------------------------------------------------------------ procedural textures
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
/** floor: 1 mm minor grid, 5 mm major grid, vignette. The texture spans 2R mm. */
const floorTex = (R: number) => canvasTex(2048, 2048, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
  g.addColorStop(0, '#1d2536'); g.addColorStop(0.75, '#141a28'); g.addColorStop(1, '#0d111c');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  const px = w / (2 * R); // pixels per mm
  const line = (mm: number, a: number, lw: number) => {
    x.strokeStyle = `rgba(150,190,255,${a})`; x.lineWidth = lw;
    for (let v = -R; v <= R + 0.01; v += mm) {
      const p = w / 2 + v * px;
      x.beginPath(); x.moveTo(p, 0); x.lineTo(p, h); x.stroke();
      x.beginPath(); x.moveTo(0, p); x.lineTo(w, p); x.stroke();
    }
  };
  line(1, 0.045, 1); line(5, 0.11, 2);
  // concentric rings every 10 mm
  x.strokeStyle = 'rgba(150,190,255,0.06)'; x.lineWidth = 2;
  for (let r = 10; r < R; r += 10) { x.beginPath(); x.arc(w / 2, h / 2, r * px, 0, TAU); x.stroke(); }
});
/** abdomen: 6 tergites along the body axis (u grows towards the head); a thin dark band (3.5 % of the length) on the REAR edge of each (S8). */
const BAND = 0.035;
const stripeTex = () => canvasTex(512, 64, (x, w, h) => {
  x.fillStyle = '#b8874f'; x.fillRect(0, 0, w, h);
  x.fillStyle = 'rgba(46,28,16,0.92)';
  for (let i = 0; i < 6; i++) x.fillRect(w * (0.06 + i * 0.15), 0, w * BAND, h);
});
const eyeTex = () => canvasTex(256, 256, (x, w, h) => {
  x.fillStyle = '#a3171b'; x.fillRect(0, 0, w, h);
  const r = 5.2;
  for (let j = 0; j < h / (r * 1.6) + 1; j++) for (let i = 0; i < w / (r * 1.85) + 1; i++) {
    const cx = i * r * 1.85 + (j % 2) * r * 0.92, cy = j * r * 1.6;
    const g = x.createRadialGradient(cx - 1, cy - 1, 0.5, cx, cy, r);
    g.addColorStop(0, '#ff5a5a'); g.addColorStop(0.7, '#c9242a'); g.addColorStop(1, '#6a0c0f');
    x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r * 0.95, 0, TAU); x.fill();
  }
});
const wingTex = () => canvasTex(512, 192, (x, w, h) => {
  x.clearRect(0, 0, w, h);
  x.fillStyle = 'rgba(215,228,255,0.30)'; x.fillRect(0, 0, w, h);
  x.strokeStyle = 'rgba(70,60,50,0.75)'; x.lineWidth = 3; x.lineCap = 'round';
  const veins = [[0.02, 0.5, 0.98, 0.42], [0.02, 0.5, 0.9, 0.75], [0.02, 0.5, 0.95, 0.2], [0.05, 0.5, 0.7, 0.9], [0.35, 0.45, 0.4, 0.78], [0.6, 0.3, 0.62, 0.62]];
  for (const [a, b, c, d] of veins) { x.beginPath(); x.moveTo(a * w, b * h); x.quadraticCurveTo(((a + c) / 2) * w, ((b + d) / 2) * h - 8, c * w, d * h); x.stroke(); }
});
const radialTex = (inner: string, outer: string) => canvasTex(256, 256, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
});
const softDot = () => canvasTex(128, 128, (x, w, h) => {
  const g = x.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, w, h);
}, false);
function labelTex(text: string, color = '#e9f1ff', px = 64) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d')!;
  x.font = `700 ${px}px Rajdhani, system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  const w = Math.ceil(x.measureText(text).width) + 24;
  c.width = w; c.height = Math.round(px * 1.4);
  x.font = `700 ${px}px Rajdhani, system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif`;
  x.textBaseline = 'middle'; x.textAlign = 'center';
  x.shadowColor = 'rgba(0,0,0,0.8)'; x.shadowBlur = 8;
  x.fillStyle = color; x.fillText(text, w / 2, c.height / 2);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { tex: t, aspect: w / c.height };
}

// ------------------------------------------------------------------ fly model (FLY67, MIT)
const LEG_ATTACH = [[0.55, 0.62, 0.22], [0.28, 0.6, 0.28], [0.0, 0.62, 0.24]];
const LEG_YAW = [0.55, -0.05, -0.65];
const LEN = { femur: 0.78, tibia: 0.84, tarsus: 0.6 };

function limb(len: number, radius: number, mat: THREE.Material) {
  const g = new THREE.CylinderGeometry(radius * 0.8, radius, len, 10, 1);
  g.rotateZ(-Math.PI / 2); g.translate(len / 2, 0, 0);
  const m = new THREE.Mesh(g, mat); m.castShadow = true;
  return m;
}
interface Leg { j: number; s: number; yaw: THREE.Group; femur: THREE.Group; tibia: THREE.Group; tarsus: THREE.Group }

// shared fly geometries (built once, shared by all instances: no extra draw calls per part)
const unitCyl = (r0: number, r1: number, len: number, seg: number, x0 = 0) => {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1); g.rotateZ(-Math.PI / 2); g.translate(x0 + len / 2, 0, 0); return g;
};
/** arista: a feathery shaft, ~8 dorsal + 2 ventral side branches and a forked tip (REAL: Drosophila arista), along +X, length ~0.5 */
function aristaGeo() {
  const parts: THREE.BufferGeometry[] = [unitCyl(0.013, 0.004, 0.5, 4)];
  const br = (x: number, ang: number, len: number) => {
    const g = unitCyl(0.006, 0.002, len, 3); g.rotateZ(ang); g.translate(x, 0, 0); parts.push(g);
  };
  for (let i = 0; i < 8; i++) br(0.04 + i * 0.05, 0.9 - i * 0.05, 0.17 - i * 0.008);
  br(0.1, -0.9, 0.12); br(0.2, -0.9, 0.1);
  br(0.5, 0.45, 0.1); br(0.5, -0.45, 0.1); // terminal fork
  return mergeGeometries(parts)!;
}
/** tarsus: 5 segments (long first one) + 2 curved claws at the tip, along +X, length 0.6 (REAL: 5 tarsomeres, 2 claws) */
function tarsusGeo() {
  const parts: THREE.BufferGeometry[] = [];
  const segs = [0.24, 0.1, 0.08, 0.07, 0.09]; let x = 0;
  segs.forEach((l, i) => { parts.push(unitCyl(0.036 - i * 0.003, 0.033 - i * 0.003, l * 0.94, 6, x)); x += l; });
  for (const s of [-1, 1]) {
    const c = new THREE.ConeGeometry(0.02, 0.1, 5, 1); c.rotateZ(-Math.PI / 2 - 0.5); c.translate(0.05, -0.02, 0); c.rotateY(s * 0.45); c.translate(x - 0.02, 0, 0); parts.push(c);
  }
  return mergeGeometries(parts)!;
}
const ARISTA_GEO = aristaGeo(), TARSUS_GEO = tarsusGeo();
const HALT_GEO = (() => { const k = new THREE.SphereGeometry(0.075, 10, 8); k.scale(1, 0.9, 0.9); k.translate(0.38, 0, 0); return mergeGeometries([unitCyl(0.022, 0.016, 0.36, 5), k])!; })();

class FlyModel {
  root = new THREE.Group();
  body = new THREE.Group();
  head = new THREE.Group();
  prob = new THREE.Group();
  probMesh: THREE.Mesh;
  probTip: THREE.Mesh;
  wings: { base: THREE.Group; flap: THREE.Group; s: number }[] = [];
  legs: Leg[] = [];
  halteres: THREE.Group[] = [];
  constructor() {
    const chitin = new THREE.MeshStandardMaterial({ color: 0x9a7646, roughness: 0.5, metalness: 0.05 });
    const abdomenMat = new THREE.MeshStandardMaterial({ map: stripeTex(), roughness: 0.45 });
    const eyeMat = new THREE.MeshStandardMaterial({ map: eyeTex(), roughness: 0.25, metalness: 0.05, emissive: 0x2a0303 });
    const wingMat = new THREE.MeshPhysicalMaterial({
      map: wingTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false,
      roughness: 0.2, metalness: 0, iridescence: 1, iridescenceIOR: 1.3, iridescenceThicknessRange: [200, 600],
    });
    const sphere = (r: number, mat: THREE.Material, s: [number, number, number] = [1, 1, 1], p: [number, number, number] = [0, 0, 0]) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), mat);
      m.scale.set(...s); m.position.set(...p); m.castShadow = true; return m;
    };
    this.root.add(this.body);
    this.body.add(sphere(0.55, chitin, [1.12, 0.92, 0.9], [0.3, 0.98, 0]));
    const abd = sphere(0.62, abdomenMat, [1.45, 0.82, 0.95], [-0.88, 0.92, 0]); abd.rotation.z = 0.08;
    { // bands run across the body axis: u = position along x (the sphere's own u wraps around Y)
      const g = abd.geometry, p = g.attributes.position, uv = g.attributes.uv;
      for (let i = 0; i < p.count; i++) uv.setX(i, p.getX(i) / 0.62 * 0.5 + 0.5);
    }
    this.body.add(abd);
    this.head.position.set(0.98, 1.08, 0); this.body.add(this.head);
    this.head.add(sphere(0.4, chitin, [0.75, 0.95, 1.1], [0.05, 0, 0]));
    for (const s of [-1, 1]) {
      const e = sphere(0.3, eyeMat, [0.85, 1.15, 0.78], [0.1, 0.02, s * 0.3]); e.rotation.y = s * 0.3; this.head.add(e);
      const ant = limb(0.22, 0.045, chitin); ant.position.set(0.28, 0.18, s * 0.09); ant.rotation.set(0, s * -0.45, 0.25); this.head.add(ant);
      const ar = new THREE.Mesh(ARISTA_GEO, chitin); ar.position.set(0.22, 0, 0); ar.rotation.set(0, s * -0.3, 0.55); ant.add(ar);
    }
    this.prob.position.set(0.2, -0.28, 0); this.head.add(this.prob);
    const pm = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.6 });
    this.probMesh = limb(1, 0.06, pm); this.prob.add(this.probMesh);
    this.probTip = sphere(0.08, pm, [0.8, 0.5, 1.5]); this.prob.add(this.probTip);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0); shape.bezierCurveTo(0.5, 0.42, 1.9, 0.48, 2.3, 0.12);
    shape.bezierCurveTo(2.45, -0.1, 1.8, -0.4, 0.9, -0.3); shape.bezierCurveTo(0.4, -0.22, 0.1, -0.1, 0, 0);
    const wg = new THREE.ShapeGeometry(shape, 24);
    const pos = wg.attributes.position, uv = wg.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / 2.45, (pos.getY(i) + 0.45) / 0.95);
    wg.rotateX(-Math.PI / 2);
    for (const s of [-1, 1]) {
      const base = new THREE.Group(); base.position.set(0.22, 1.36, s * 0.12);
      const flap = new THREE.Group(); base.add(flap);
      const m = new THREE.Mesh(wg, wingMat); m.scale.z = s; m.renderOrder = 2; flap.add(m);
      this.body.add(base); this.wings.push({ base, flap, s });
    }
    // halteres: one pair behind the wings on the metathorax, thin stalk + small knob (knob dia. <= 1/4 eye height)
    for (const s of [-1, 1]) {
      const h = new THREE.Group(); h.position.set(-0.1, 1.15, s * 0.3); h.rotation.set(0, -s * 1.9, -0.15);
      h.add(new THREE.Mesh(HALT_GEO, chitin)); this.body.add(h); this.halteres.push(h);
    }
    for (let j = 0; j < 3; j++) for (const s of [-1, 1]) {
      const [ax, ay, az] = LEG_ATTACH[j];
      const yaw = new THREE.Group(); yaw.position.set(ax, ay, s * az); this.body.add(yaw);
      const femur = new THREE.Group(); yaw.add(femur); femur.add(limb(LEN.femur, 0.075, chitin));
      const tibia = new THREE.Group(); tibia.position.x = LEN.femur; femur.add(tibia); tibia.add(limb(LEN.tibia, 0.055, chitin));
      const tarsus = new THREE.Group(); tarsus.position.x = LEN.tibia; tibia.add(tarsus); { const tm = new THREE.Mesh(TARSUS_GEO, chitin); tm.castShadow = true; tarsus.add(tm); };
      this.legs.push({ j, s, yaw, femur, tibia, tarsus });
    }
    // the modelled body is ~3.2 units long; scaled to ~2.5 so 1 unit = 1 mm (neuro-arena-scale)
    this.body.scale.setScalar(0.8);
  }

  pose(f: FlyBody, t: number) {
    const lift = f.fly > 0 ? Math.sin((1 - f.fly) * Math.PI) : 0;
    this.root.position.set(f.x, lift * 7, f.y);
    this.root.rotation.y = -f.th;
    const walk = Math.min(1, Math.abs(f.speed || 0) / 3);
    const ph = f.gait * 3;
    this.body.rotation.z = 0.08 * f.feed - 0.1 * lift;
    this.body.position.y = Math.sin(ph * 2) * 0.025 * walk;
    this.head.rotation.z = -0.25 * f.feed;
    const pl = 0.18 + 0.7 * f.feed + (f.feed > 0.3 ? Math.sin(t * 0.02) * 0.05 : 0);
    this.probMesh.scale.set(pl, 1, 1); this.probTip.position.x = pl;
    this.prob.rotation.z = -1.25 - 0.25 * f.feed;
    for (const w of this.wings) {
      const spread = 0.16 + f.wings * 1.15;
      w.base.rotation.y = w.s > 0 ? Math.PI + spread : Math.PI - spread;
      w.base.rotation.x = w.s * 0.12;
      w.flap.rotation.z = f.fly > 0 ? Math.sin(t * 0.45) * 0.9 : 0.06 + f.wings * 0.2;
    }
    for (const h of this.halteres) h.rotation.z = -0.15 + (f.fly > 0 ? Math.sin(t * 0.45 + 1.6) * 0.5 : 0);
    for (const L of this.legs) {
      const { j, s } = L;
      let yaw = LEG_YAW[j], fem = 0.6, knee = 1.65, ank = 0.62;
      const tripod = (j % 2 === 0) === (s < 0) ? 0 : Math.PI;
      const sw = Math.sin(ph + tripod), up = Math.max(0, Math.cos(ph + tripod));
      yaw += 0.32 * sw * walk; fem += 0.28 * up * walk;
      if (j === 0 && f.groom > 0.02) {
        const g = f.groom, r = Math.sin(t * 0.03 + (s > 0 ? 0 : 1.4));
        yaw = lerp(yaw, 1.25 + 0.15 * r, g); fem = lerp(fem, 1.05 + 0.12 * r, g); knee = lerp(knee, 2.2, g); ank = lerp(ank, 0.9, g);
      }
      if (f.fly > 0) { fem = lerp(fem, 0.1, lift); knee = lerp(knee, 2.3, lift); ank = lerp(ank, 0.4, lift); }
      L.yaw.rotation.y = s > 0 ? -Math.PI / 2 + yaw : Math.PI / 2 - yaw;
      L.femur.rotation.z = fem; L.tibia.rotation.z = -knee; L.tarsus.rotation.z = ank;
    }
  }
}

// ------------------------------------------------------------------ odour plumes: soft particle clouds
const PLUME_N = 160;         // particles per source
const MAX_SOURCES = 12;
const AMBIENT_N = 700;

class Plumes {
  readonly points: THREE.Points;
  private pos: Float32Array;
  private col: Float32Array;
  private seed: Float32Array; // per particle: angle, radius, height, speed
  private stains = new Map<number, THREE.Mesh>();
  private stainTex: THREE.Texture;
  private c = new THREE.Color();
  constructor(readonly scene: THREE.Scene, dot: THREE.Texture) {
    const n = PLUME_N * MAX_SOURCES + AMBIENT_N;
    this.pos = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3);
    this.seed = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      // Gaussian radius (Box-Muller), so the cloud looks like the plume formula c = s·exp(−d²/2σ²)
      const u = Math.max(1e-6, Math.random()), v = Math.random();
      this.seed[i * 4] = v * TAU;
      this.seed[i * 4 + 1] = Math.sqrt(-2 * Math.log(u));
      this.seed[i * 4 + 2] = Math.random();
      this.seed[i * 4 + 3] = 0.4 + Math.random() * 0.8;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    const m = new THREE.PointsMaterial({ size: 1.3, map: dot, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
    this.points = new THREE.Points(g, m);
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.stainTex = radialTex('rgba(255,255,255,0.75)', 'rgba(255,255,255,0)');
  }
  update(w: World, t: number) {
    const P = this.pos, C = this.col, S = this.seed;
    let i = 0;
    const seen = new Set<number>();
    for (const o of w.odors.slice(-MAX_SOURCES)) {
      seen.add(o.id);
      const od = odorById(o.odor);
      this.c.set(od?.color ?? '#ffffff');
      const sig = o.sigma * 0.75, st = clamp(o.strength, 0, 2);
      for (let k = 0; k < PLUME_N; k++, i++) {
        const a = S[i * 4] + t * 0.00012 * S[i * 4 + 3], r = S[i * 4 + 1] * sig * (0.9 + 0.1 * Math.sin(t * 0.0007 + k));
        const life = (S[i * 4 + 2] + t * 0.00008 * S[i * 4 + 3]) % 1;
        P[i * 3] = o.x + w.wind.x + Math.cos(a) * r;
        P[i * 3 + 1] = 0.3 + life * 3.2;
        P[i * 3 + 2] = o.y + w.wind.y + Math.sin(a) * r;
        const fade = Math.sin(life * Math.PI) * Math.exp(-S[i * 4 + 1] * S[i * 4 + 1] * 0.35) * 0.55 * st;
        C[i * 3] = this.c.r * fade; C[i * 3 + 1] = this.c.g * fade; C[i * 3 + 2] = this.c.b * fade;
      }
      let s = this.stains.get(o.id);
      if (!s) {
        s = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ map: this.stainTex, color: this.c.clone(), transparent: true, opacity: 0.32, depthWrite: false, blending: THREE.AdditiveBlending }));
        s.rotation.x = -Math.PI / 2; this.scene.add(s); this.stains.set(o.id, s);
      }
      s.position.set(o.x + w.wind.x, 0.015, o.y + w.wind.y); s.scale.setScalar(o.sigma * 1.6);
    }
    for (; i < PLUME_N * MAX_SOURCES; i++) { C[i * 3] = C[i * 3 + 1] = C[i * 3 + 2] = 0; }
    // ambient: the whole tube smells (training phases)
    let amb = 0; let ambCol = '#ffffff';
    for (const k in w.ambient) { const v = w.ambient[k as keyof typeof w.ambient] ?? 0; if (v > amb) { amb = v; ambCol = odorById(k)?.color ?? '#fff'; } }
    this.c.set(ambCol);
    const ext = w.layout === 'tmaze' ? 18 : w.R * 0.85;
    for (let k = 0; k < AMBIENT_N; k++, i++) {
      const life = (S[i * 4 + 2] + t * 0.00006 * S[i * 4 + 3]) % 1;
      const a = S[i * 4], r = Math.sqrt(S[i * 4 + 2]) * ext;
      let x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (w.layout === 'tmaze') { // keep the haze inside the corridors
        const h = 2.4;
        if (k % 2) { x = (S[i * 4 + 2] - 0.5) * 32; z = -2 + (Math.cos(a) * h); } else { x = Math.cos(a) * h; z = -2 + S[i * 4 + 2] * 16; }
      }
      P[i * 3] = x; P[i * 3 + 1] = 0.3 + life * 2.6; P[i * 3 + 2] = z;
      const fade = amb > 0 ? Math.sin(life * Math.PI) * 0.22 * amb : 0;
      C[i * 3] = this.c.r * fade; C[i * 3 + 1] = this.c.g * fade; C[i * 3 + 2] = this.c.b * fade;
    }
    for (const [id, s] of this.stains) if (!seen.has(id)) { this.scene.remove(s); s.geometry.dispose(); (s.material as THREE.Material).dispose(); this.stains.delete(id); }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
  dispose() {
    for (const s of this.stains.values()) { s.geometry.dispose(); (s.material as THREE.Material).dispose(); }
    this.points.geometry.dispose(); (this.points.material as THREE.Material).dispose(); this.stainTex.dispose();
  }
}

// ------------------------------------------------------------------ the view
export class FlyView {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(38, 1, 0.1, 400);
  tool: Tool = 'look';
  lang: 'en' | 'ru' = 'en';
  mode: 'chase' | 'orbit' = 'chase';
  /** called after the player placed something (for narration) */
  onPlace: ((tool: Tool, x: number, y: number) => void) | null = null;
  private fly = new FlyModel();
  private prevFly: FlyBody;
  private curFly: FlyBody;
  private lerpFly: FlyBody;
  private tPrev = 0; private tCur = 0;
  private sun: THREE.DirectionalLight;
  private fillL: THREE.DirectionalLight;
  private floor: THREE.Mesh;
  private wall: THREE.Mesh;
  private lip: THREE.Mesh;
  private maze = new THREE.Group();
  private mazeLayout = '';
  private dropMeshes = new Map<Drop, { mesh: THREE.Mesh; glow: THREE.Mesh; mat: THREE.MeshPhysicalMaterial; gmat: THREE.MeshBasicMaterial }>();
  private dropGeo = new THREE.SphereGeometry(1, 40, 20, 0, TAU, 0, Math.PI / 2);
  private glowTex = radialTex('rgba(255,255,255,0.9)', 'rgba(255,255,255,0)');
  private dot = softDot();
  private plumes: Plumes;
  private puffMeshes = new Map<object, THREE.Group>();
  private puffGeo = new THREE.TorusGeometry(1, 0.06, 8, 48);
  private trail: THREE.Line;
  private threat: THREE.Mesh;
  private threatShadow: THREE.Mesh;
  private threatRing: THREE.Mesh;
  private goalRing: THREE.Mesh;
  private scale = new THREE.Group();
  private orbit = { yaw: 2.3, pitch: 0.55, dist: 16 };
  private camYaw = 2.3; private camPitch = 0.55; private camDist = 16;
  private target = new THREE.Vector3();
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private ndc = new THREE.Vector2();
  private tmpV = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private w = 0; private h = 0; private pr = 1; private viewShift = 0; private shiftDirty = true; private card: Element | null = null; private ro: ResizeObserver | null = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => { this.shiftDirty = true; });
  private shadows = true;
  private armLabels: THREE.Sprite[] = [];
  private ac = new AbortController();
  private envTex: THREE.Texture;

  constructor(readonly canvas: HTMLCanvasElement, readonly world: World) {
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap;
    this.renderer = r;
    const scene = this.scene;
    scene.background = new THREE.Color(0x070b16);
    scene.fog = new THREE.Fog(0x070b16, 55, 130);

    // studio lighting: soft sky/ground fill, warm key with shadows, teal rim, a key that follows the camera
    // a soft studio environment for glossy reflections on drops, eyes and wings
    const pmrem = new THREE.PMREMGenerator(r);
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    scene.environment = this.envTex;
    scene.environmentIntensity = 0.32;
    scene.add(new THREE.HemisphereLight(0xa9c1ff, 0x22180f, 0.7));
    this.sun = new THREE.DirectionalLight(0xfff1dd, 2.3);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.02; this.sun.shadow.radius = 4;
    scene.add(this.sun, this.sun.target);
    const rim = new THREE.DirectionalLight(0x6fe8d0, 0.7); rim.position.set(-30, 18, -25); scene.add(rim);
    this.fillL = new THREE.DirectionalLight(0xffe6c8, 0.6); scene.add(this.fillL, this.fillL.target);

    const R = world.R;
    this.floor = new THREE.Mesh(new THREE.CircleGeometry(R, 128), new THREE.MeshStandardMaterial({ map: floorTex(R), roughness: 0.9, metalness: 0 }));
    this.floor.rotation.x = -Math.PI / 2; this.floor.receiveShadow = true; scene.add(this.floor);
    // the circle's UVs map [-R, R] → [0, 1] like the texture
    this.wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 1.6, 128, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x8fb4ff, transparent: true, opacity: 0.1, side: THREE.DoubleSide, depthWrite: false }));
    this.wall.position.y = 0.8; scene.add(this.wall);
    this.lip = new THREE.Mesh(new THREE.TorusGeometry(R, 0.08, 8, 160), new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.5 }));
    this.lip.rotation.x = Math.PI / 2; this.lip.position.y = 1.6; scene.add(this.lip);
    scene.add(this.maze);

    scene.add(this.fly.root);
    this.prevFly = { ...world.fly }; this.curFly = { ...world.fly }; this.lerpFly = { ...world.fly };
    this.plumes = new Plumes(scene, this.dot);

    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(400 * 3), 3));
    tg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(400 * 3), 3));
    this.trail = new THREE.Line(tg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.trail.frustumCulled = false;
    scene.add(this.trail);

    this.threat = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshStandardMaterial({ color: 0x14161c, roughness: 0.35, metalness: 0.3, emissive: 0x220406 }));
    this.threat.castShadow = true; this.threat.visible = false; scene.add(this.threat);
    this.threatShadow = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ map: radialTex('rgba(0,0,0,0.85)', 'rgba(0,0,0,0)'), transparent: true, depthWrite: false }));
    this.threatShadow.rotation.x = -Math.PI / 2; this.threatShadow.position.y = 0.03; this.threatShadow.visible = false; scene.add(this.threatShadow);
    this.threatRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 64), new THREE.MeshBasicMaterial({ color: 0xff5a5a, transparent: true }));
    this.threatRing.rotation.x = Math.PI / 2; this.threatRing.visible = false; scene.add(this.threatRing);
    this.goalRing = new THREE.Mesh(new THREE.RingGeometry(0.92, 1, 64), new THREE.MeshBasicMaterial({ color: 0x5cff9d, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
    this.goalRing.rotation.x = -Math.PI / 2; this.goalRing.visible = false; scene.add(this.goalRing);

    // 5 mm scale bar (follows the fly, faces the camera)
    const barMat = new THREE.MeshBasicMaterial({ color: 0xe9f1ff, transparent: true, opacity: 0.85, depthWrite: false });
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(5, 0.12), barMat); bar.rotation.x = -Math.PI / 2; bar.position.y = 0.02;
    const tick1 = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.5), barMat); tick1.rotation.x = -Math.PI / 2; tick1.position.set(-2.5, 0.02, 0);
    const tick2 = tick1.clone(); tick2.position.x = 2.5;
    this.scale.add(bar, tick1, tick2);
    this.setScaleLabel('5 mm');
    scene.add(this.scale);

    this.target.set(world.fly.x, 1, world.fly.y);
    this.bind();
  }

  setScaleLabel(text: string) {
    const old = this.scale.children.find(c => c instanceof THREE.Sprite) as THREE.Sprite | undefined;
    if (old) { this.scale.remove(old); old.material.map?.dispose(); old.material.dispose(); }
    const { tex, aspect } = labelTex(text, '#e9f1ff', 56);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(0.62 * aspect, 0.62, 1); s.position.set(0, 0.55, 0);
    this.scale.add(s);
  }

  setMode(m: 'chase' | 'orbit') {
    this.mode = m;
    this.orbit.dist = m === 'orbit' ? 58 : 16;
    this.orbit.pitch = m === 'orbit' ? 1.0 : 0.55;
  }
  setQuality(q: 'high' | 'low') {
    this.shadows = q === 'high';
    this.renderer.shadowMap.enabled = this.shadows;
    this.sun.castShadow = this.shadows;
    this.pr = q === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.w = 0;
    this.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
  }

  /** Call after every world.update(): the view interpolates the fly between the last two states. */
  worldStepped(now: number) {
    Object.assign(this.prevFly, this.lerpFly);
    Object.assign(this.curFly, this.world.fly);
    this.tPrev = this.tCur || now - 33; this.tCur = now;
  }

  private groundPoint(cx: number, cy: number): { x: number; y: number } | null {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera);
    return this.raycaster.ray.intersectPlane(this.ground, this.tmpV) ? { x: this.tmpV.x, y: this.tmpV.z } : null;
  }

  private bind() {
    const c = this.canvas, wd = this.world, sig = { signal: this.ac.signal };
    let st: { x: number; y: number; x0: number; y0: number; mode: 'pending' | 'orbit' | 'threat'; p: { x: number; y: number } | null } | null = null;
    c.addEventListener('contextmenu', e => e.preventDefault(), sig);
    c.addEventListener('pointerdown', e => {
      c.setPointerCapture(e.pointerId);
      const p = this.groundPoint(e.clientX, e.clientY);
      st = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, mode: 'pending', p };
      if (e.button === 2 || e.shiftKey || this.tool === 'look') st.mode = 'orbit';
      else if (this.tool === 'threat' && p && wd.placeAt('threat', p.x, p.y)) { st.mode = 'threat'; this.onPlace?.('threat', p.x, p.y); }
    }, sig);
    c.addEventListener('pointermove', e => {
      if (!st) return;
      const dx = e.clientX - st.x, dy = e.clientY - st.y; st.x = e.clientX; st.y = e.clientY;
      if (st.mode === 'pending' && Math.hypot(e.clientX - st.x0, e.clientY - st.y0) > 5) st.mode = 'orbit';
      if (st.mode === 'orbit') {
        this.orbit.yaw += dx * 0.008;
        this.orbit.pitch = clamp(this.orbit.pitch + dy * 0.006, 0.12, 1.45);
      } else if (st.mode === 'threat') { const p = this.groundPoint(e.clientX, e.clientY); if (p) wd.moveThreat(p.x, p.y); }
    }, sig);
    const up = () => {
      if (!st) return;
      if (st.mode === 'pending' && st.p && this.tool !== 'look') { if (wd.placeAt(this.tool, st.p.x, st.p.y)) this.onPlace?.(this.tool, st.p.x, st.p.y); }
      if (st.mode === 'threat') wd.releaseThreat();
      st = null;
    };
    c.addEventListener('pointerup', up, sig); c.addEventListener('pointercancel', up, sig);
    c.addEventListener('wheel', e => {
      e.preventDefault();
      this.orbit.dist = clamp(this.orbit.dist * Math.exp(e.deltaY * 0.001), 4, 95);
    }, { passive: false, signal: this.ac.signal });
  }

  // ------------------------------------------------------------------ sync scene objects with the world
  private syncMaze() {
    const w = this.world;
    const key = w.layout + JSON.stringify(w.arms) + this.lang;
    if (key === this.mazeLayout) return;
    this.mazeLayout = key;
    for (const ch of [...this.maze.children]) { this.maze.remove(ch); ch.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose(); }); }
    for (const s of this.armLabels) { s.material.map?.dispose(); s.material.dispose(); }
    this.armLabels = [];
    const maze = w.layout === 'tmaze';
    this.wall.visible = this.lip.visible = !maze;
    (this.floor.material as THREE.MeshStandardMaterial).opacity = maze ? 0.35 : 1;
    (this.floor.material as THREE.MeshStandardMaterial).transparent = maze;
    if (!maze) return;
    const { segs, halfWidth } = w.walls;
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x24304a, roughness: 0.85, emissive: 0x0a1222 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0x9fc4ff, transparent: true, opacity: 0.6 });
    for (const s of segs) {
      const len = Math.hypot(s.bx - s.ax, s.by - s.ay) + halfWidth * 2, ang = Math.atan2(s.by - s.ay, s.bx - s.ax);
      const cx = (s.ax + s.bx) / 2, cz = (s.ay + s.by) / 2;
      const f = new THREE.Mesh(new THREE.PlaneGeometry(len, halfWidth * 2), floorMat);
      f.rotation.x = -Math.PI / 2; f.rotation.z = -ang; f.position.set(cx, 0.01, cz); f.receiveShadow = true;
      this.maze.add(f);
      for (const side of [-1, 1]) {
        const ox = -Math.sin(ang) * halfWidth * side, oz = Math.cos(ang) * halfWidth * side;
        const wm = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.6), wallMat);
        wm.position.set(cx + ox, 0.8, cz + oz); wm.rotation.y = -ang;
        const em = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.08), edgeMat);
        em.position.set(cx + ox, 1.6, cz + oz); em.rotation.y = -ang;
        this.maze.add(wm, em);
      }
    }
    // arm labels: the odour at each end
    const y = -2;
    for (const [side, id] of [['L', w.arms.L], ['R', w.arms.R]] as const) {
      if (!id) continue;
      const od = odorById(id);
      const { tex, aspect } = labelTex(`${od?.emoji ?? ''} ${od?.name[this.lang] ?? id}`, od?.color ?? '#fff', 64);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
      sp.scale.set(2.2 * aspect, 2.2, 1); sp.position.set(side === 'L' ? -14 : 14, 4, y);
      this.maze.add(sp); this.armLabels.push(sp);
    }
  }

  private syncDrops() {
    const seen = new Set<Drop>();
    for (const d of this.world.drops) {
      seen.add(d);
      let m = this.dropMeshes.get(d);
      if (!m) {
        const col = DROP_COLORS[d.kind] ?? 0xffffff;
        const mat = new THREE.MeshPhysicalMaterial({ color: col, roughness: 0.05, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.88, emissive: col, emissiveIntensity: 0.12, envMapIntensity: 1.6 });
        const mesh = new THREE.Mesh(this.dropGeo, mat); mesh.castShadow = true; mesh.receiveShadow = true;
        const gmat = new THREE.MeshBasicMaterial({ map: this.glowTex, color: col, transparent: true, opacity: 0.45, depthWrite: false, blending: THREE.AdditiveBlending });
        const glow = new THREE.Mesh(new THREE.CircleGeometry(1, 48), gmat);
        glow.rotation.x = -Math.PI / 2; glow.position.y = 0.02;
        m = { mesh, glow, mat, gmat }; this.scene.add(mesh, glow); this.dropMeshes.set(d, m);
      }
      const r = d.r * Math.sqrt(Math.max(0.02, d.amount));
      m.mesh.position.set(d.x, 0, d.y); m.mesh.scale.set(r, r * 0.42, r);
      m.glow.position.set(d.x, 0.02, d.y); m.glow.scale.setScalar(r * 2);
    }
    for (const [d, m] of this.dropMeshes) if (!seen.has(d)) {
      this.scene.remove(m.mesh, m.glow); m.mat.dispose(); m.gmat.dispose(); m.glow.geometry.dispose(); this.dropMeshes.delete(d);
    }
  }

  private syncPuffs() {
    const w = this.world, seen = new Set<object>();
    for (const p of w.puffs) {
      seen.add(p);
      let g = this.puffMeshes.get(p);
      if (!g) {
        g = new THREE.Group();
        for (let k = 0; k < 3; k++) g.add(new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ color: 0xd6ecff, transparent: true, depthWrite: false })));
        this.scene.add(g); this.puffMeshes.set(p, g);
      }
      const u = clamp((w.simT - p.t0) / 700, 0, 1);
      g.position.set(p.x, 1.1, p.y);
      g.children.forEach((ch, k) => { const m = ch as THREE.Mesh; m.scale.setScalar(0.6 + u * 4 + k * 0.8); (m.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - u); m.rotation.x = Math.PI / 2; });
    }
    for (const [p, g] of this.puffMeshes) if (!seen.has(p)) { this.scene.remove(g); g.children.forEach(ch => ((ch as THREE.Mesh).material as THREE.Material).dispose()); this.puffMeshes.delete(p); }
  }

  private syncTrail() {
    const tr = this.world.trail, g = this.trail.geometry;
    const P = g.attributes.position.array as Float32Array, C = g.attributes.color.array as Float32Array;
    const n = Math.min(400, tr.length), off = tr.length - n;
    for (let i = 0; i < n; i++) {
      const q = tr[off + i];
      P[i * 3] = q.x; P[i * 3 + 1] = 0.05; P[i * 3 + 2] = q.y;
      const k = (i / Math.max(1, n)) * 0.6;
      C[i * 3] = 0.22 * k; C[i * 3 + 1] = 0.88 * k; C[i * 3 + 2] = 1.0 * k;
    }
    g.setDrawRange(0, n);
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }

  // ------------------------------------------------------------------ frame
  render(t: number) {
    const w = this.world;
    const cw = this.canvas.clientWidth, ch = this.canvas.clientHeight;
    if (!this.pr) this.pr = Math.min(window.devicePixelRatio || 1, 2);
    if (cw !== this.w || ch !== this.h) {
      this.w = cw; this.h = ch;
      this.renderer.setPixelRatio(this.pr); this.renderer.setSize(cw, ch, false);
      this.camera.aspect = cw / Math.max(1, ch); this.camera.updateProjectionMatrix();
      this.viewShift = -1; this.shiftDirty = true; // recompute the card shift for the new size
    }
    // keep the fly out from under the goal card: centre it in the free part of the canvas to the right of the card
    if (!this.card?.isConnected) { // the card is re-created by the UI: find it again and watch its size
      this.card = document.querySelector('.goalstatus');
      if (this.card) this.ro?.observe(this.card);
      if (!this.ro) this.shiftDirty = true;
    }
    if (this.shiftDirty) {
      this.shiftDirty = false;
      if (!this.ro) this.shiftDirty = true; // no ResizeObserver: recompute every frame (cheap enough, old browsers only)
      const cr = this.card ? this.card.getBoundingClientRect().right - this.canvas.getBoundingClientRect().left : 0;
      const want = cr > 0 && cr < cw * 0.8 ? Math.round((cr + 12 + cw) / 2 - cw / 2) : 0;
      if (want !== this.viewShift) { this.viewShift = want; if (want > 0) this.camera.setViewOffset(cw, ch, -want, 0, cw, ch); else this.camera.clearViewOffset(); this.camera.updateProjectionMatrix(); }
    }
    // interpolate the fly between the last two world steps (the world steps at ~30 Hz)
    const span = Math.max(16, this.tCur - this.tPrev);
    const u = clamp((t - this.tCur) / span, 0, 1);
    const a = this.prevFly, b = this.curFly, f = this.lerpFly;
    Object.assign(f, b);
    f.x = lerp(a.x, b.x, u); f.y = lerp(a.y, b.y, u); f.th = lerpAngle(a.th, b.th, u);
    f.gait = lerp(a.gait, b.gait, u); f.fly = b.fly > 0 || a.fly > 0 ? lerp(a.fly, b.fly, u) : 0;
    this.fly.pose(f, t);
    this.syncMaze(); this.syncDrops(); this.syncPuffs(); this.syncTrail();
    this.plumes.update(w, t);

    const th = w.threat;
    const on = !!(th && th.size > 0);
    this.threat.visible = this.threatShadow.visible = this.threatRing.visible = on;
    if (th && on) {
      const rr = 1 + th.size * 4.5;
      this.threat.position.set(th.x, 3 + (1 - th.size) * 26 + rr * 0.3, th.y); this.threat.scale.setScalar(rr);
      this.threatShadow.position.set(th.x, 0.03, th.y); this.threatShadow.scale.setScalar(rr * (1.4 + th.size));
      this.threatRing.position.set(th.x, 0.06, th.y); this.threatRing.scale.setScalar(rr * 1.1); (this.threatRing.material as THREE.MeshBasicMaterial).opacity = 0.6 * th.size;
    }
    const goal = w.goal;
    this.goalRing.visible = !!goal;
    if (goal) { this.goalRing.position.set(goal.x, 0.03, goal.y); this.goalRing.scale.setScalar(goal.r * (1 + 0.04 * Math.sin(t * 0.004))); }

    // camera: chase (behind the fly, orbit by drag) or the whole arena
    const lift = f.fly > 0 ? Math.sin((1 - f.fly) * Math.PI) * 7 : 0;
    const overview = this.mode === 'orbit';
    const tgt = overview ? this.tmpV2.set(w.layout === 'tmaze' ? 0 : 0, 0, w.layout === 'tmaze' ? 4 : 0) : this.tmpV2.set(f.x, 1 + lift * 0.8, f.y);
    this.target.lerp(tgt, 0.1);
    this.camYaw = lerpAngle(this.camYaw, this.orbit.yaw, 0.12); this.camPitch = lerp(this.camPitch, this.orbit.pitch, 0.12); this.camDist = lerp(this.camDist, this.orbit.dist, 0.12);
    const cp = Math.cos(this.camPitch);
    this.camera.position.set(this.target.x + this.camDist * cp * Math.cos(this.camYaw), this.target.y + this.camDist * Math.sin(this.camPitch), this.target.z + this.camDist * cp * Math.sin(this.camYaw));
    const cr = Math.hypot(this.camera.position.x, this.camera.position.z), lim = w.R - 1.2;
    if (!overview && w.layout === 'arena' && cr > lim && this.camera.position.y < 12) { const k2 = lim / cr; this.camera.position.x *= k2; this.camera.position.z *= k2; }
    this.camera.lookAt(this.target);
    this.fillL.position.copy(this.camera.position).add(this.tmpV.set(0, 4, 0)); this.fillL.target.position.copy(this.target);

    // scale bar: on the floor in front of the fly (towards the camera), oriented along the screen
    const yaw = this.camYaw;
    // 3 mm to the screen-right of the fly and 1.5 mm towards the camera
    this.scale.position.set(f.x + Math.sin(yaw) * 3.2 + Math.cos(yaw) * 1.6, 0, f.y - Math.cos(yaw) * 3.2 + Math.sin(yaw) * 1.6);
    this.scale.rotation.y = -yaw + Math.PI / 2;
    this.scale.visible = !overview;

    const big = overview || this.camDist > 30;
    const sc = this.sun.shadow.camera, ext = big ? w.R + 2 : 9;
    if (sc.right !== ext) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 1; sc.far = 80; sc.updateProjectionMatrix(); }
    const c = big ? this.tmpV.set(0, 0, 0) : this.tmpV.set(f.x, 0, f.y);
    this.sun.position.set(c.x + 10, 30, c.z + 6); this.sun.target.position.copy(c);

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.ac.abort(); this.ro?.disconnect();
    this.plumes.dispose();
    this.scene.traverse(o => {
      const m = o as THREE.Mesh;
      m.geometry?.dispose();
      const mats = Array.isArray(m.material) ? m.material : m.material ? [m.material] : [];
      for (const mt of mats) { for (const v of Object.values(mt)) if (v instanceof THREE.Texture) v.dispose(); mt.dispose(); }
    });
    this.envTex.dispose();
    this.renderer.dispose();
  }
}
