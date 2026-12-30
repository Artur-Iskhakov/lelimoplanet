// 🚀 Space Map 3D view. All positions stay Float64 km on the CPU; every frame each object is placed relative to the camera
// and divided by the camera distance, so the GPU only sees small numbers (float32 would be 16 km off at 1 AU).
// Logarithmic depth is on for this page only: Earth (12,756 km) and Pluto (6 billion km) are in the same picture.
import * as THREE from 'three';
import { DAY, axis, galilean, len, position, sub, type V3 } from './ephem';
import { rocketAt, type Flight } from './flight';
import { DATA, JUPITER_MOONS, RINGS, WORLDS, bigger, biggerSun, type WorldId } from './worlds';

const FOV = 32, SEG = 256;
const PLANETS = WORLDS.filter(w => w !== 'sun' && w !== 'moon') as Exclude<WorldId, 'sun' | 'moon'>[];
/** years of the orbits in days (one loop of the drawn line) */
const PERIOD = (w: WorldId) => DATA[w].yearD;

export interface Mark { id: string; x: number; y: number; r: number; on: boolean; angle?: number }
const SURFACE = {
  vertexShader: /* glsl */`varying vec3 vN; varying vec2 vUv; varying vec3 vP;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { vUv = uv; vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
#include <logdepthbuf_vertex>
}`,
  fragmentShader: /* glsl */`uniform sampler2D map; uniform vec3 sun; uniform float glow; uniform vec3 air; uniform float airK; varying vec3 vN; varying vec2 vUv; varying vec3 vP;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
#include <logdepthbuf_fragment>
  vec3 n = normalize(vN), c = texture2D(map, vUv).rgb, v = normalize(-vP); float d = dot(n, sun), rim = 1. - max(0., dot(n, v));
  float lit = mix(smoothstep(-.06, .5, d) * 1.05 + .07, 1., glow);
  c *= lit; c += air * airK * pow(rim, 3.) * smoothstep(-.2, .4, d); c += glow * vec3(1., .75, .35) * pow(rim, 2.5) * .5;
  gl_FragColor = vec4(c, 1.);
}`,
};

export class SpaceView {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1e-4, 1e9);
  private ball = new Map<WorldId, THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>>();
  private moons: THREE.Mesh[] = [];
  private ring: THREE.Mesh; private halo: THREE.Sprite; private stars: THREE.Points | null = null;
  private lines: THREE.LineSegments; private linePos: Float32Array; private lineCol: Float32Array;
  private path: THREE.Line; private pathPos = new Float32Array(97 * 3);
  private orbits = new Map<WorldId, V3[]>(); private moonOrbit: V3[] = []; private moonAt = NaN;
  /** the date on the screen */
  ms: number;
  pos = new Map<WorldId, V3>(); private jup: V3[] = [];
  focus: WorldId = 'sun'; dist = 1e9; az = -1.2; el = 0.62;
  /** all worlds real size (the size activity) */
  trueSize = false;
  /** while time runs fast the worlds do not spin (they would flicker) */
  spin = true;
  /** the flight to Mars: what to draw and how far the rocket is (0 … 1); ghost = show where Mars will be */
  flight: Flight | null = null; part = 0; ghost = false;
  inset = { left: 0, right: 0, top: 0, bottom: 0 };
  calm = false;
  marks: Mark[] = [];
  private move: { t: number; dur: number; from: V3; d0: number; d1: number; az0: number; az1: number; el0: number; el1: number; hop: number } | null = null;
  private centre: V3 = [0, 0, 0];
  private readonly canvas: HTMLCanvasElement;
  private w = 0; private h = 0; private insetNow = { left: 0, right: 0, top: 0, bottom: 0 };

  constructor(canvas: HTMLCanvasElement, ms: number, quality: 'high' | 'low') {
    this.canvas = canvas; this.ms = ms;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', logarithmicDepthBuffer: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(quality === 'high' ? Math.min(2, devicePixelRatio || 1) : 1);
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // our maps go to the screen as they are
    this.scene.background = new THREE.Color(0x03060f);
    this.camera.up.set(0, 0, 1);
    const geo = new THREE.SphereGeometry(1, quality === 'high' ? 96 : 48, quality === 'high' ? 64 : 32), load = new THREE.TextureLoader();
    const air: Partial<Record<WorldId, [number, number]>> = { earth: [0x6fb4ff, 0.9], venus: [0xffe9b0, 0.5], mars: [0xffb48a, 0.3], uranus: [0xc8ffff, 0.4], neptune: [0x9fd0ff, 0.5], jupiter: [0xffe0b8, 0.25], saturn: [0xfff0c0, 0.25] };
    for (const id of WORLDS) {
      const map = load.load(`/space/${id}.jpg`); map.colorSpace = THREE.NoColorSpace; map.anisotropy = 4; map.wrapS = THREE.RepeatWrapping;
      const [c, k] = air[id] ?? [0, 0];
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...SURFACE, uniforms: { map: { value: map }, sun: { value: new THREE.Vector3(1, 0, 0) }, glow: { value: id === 'sun' ? 1 : 0 }, air: { value: new THREE.Color().setHex(c, THREE.NoColorSpace) }, airK: { value: k } } }));
      m.matrixAutoUpdate = false; m.frustumCulled = false; this.ball.set(id, m); this.scene.add(m);
    }
    const tiny = new THREE.SphereGeometry(1, 24, 16);
    for (const j of JUPITER_MOONS) { const m = new THREE.Mesh(tiny, new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(j.color, THREE.NoColorSpace) })); m.frustumCulled = false; this.moons.push(m); this.scene.add(m); }
    this.ring = this.makeRing(); this.scene.add(this.ring);
    this.halo = this.makeHalo(); this.scene.add(this.halo);
    const n = (PLANETS.length + 1) * SEG * 2;
    this.linePos = new Float32Array(n * 3); this.lineCol = new Float32Array(n * 3);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3).setUsage(THREE.DynamicDrawUsage)); lg.setAttribute('color', new THREE.BufferAttribute(this.lineCol, 3).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false })); this.lines.frustumCulled = false; this.scene.add(this.lines);
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(this.pathPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.path = new THREE.Line(pg, new THREE.LineBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.95 })); this.path.frustumCulled = false; this.path.visible = false; this.scene.add(this.path);
    for (const id of PLANETS) this.orbits.set(id, Array.from({ length: SEG }, (_, i) => position(id, ms + (i / SEG) * PERIOD(id) * DAY)));
    this.place();
  }
  /** the baked star list: directions, magnitudes and colours of 5,044 real stars */
  addStars(buf: ArrayBuffer) {
    const a = new Int16Array(buf), n = a.length / 4, p = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n);
    const pr = this.renderer.getPixelRatio();
    for (let i = 0; i < n; i++) {
      const lo = (a[i * 4] / 100) * (Math.PI / 180), la = (a[i * 4 + 1] / 100) * (Math.PI / 180), mag = a[i * 4 + 2] / 100, bv = a[i * 4 + 3] / 100;
      p.set([Math.cos(la) * Math.cos(lo) * 1e7, Math.cos(la) * Math.sin(lo) * 1e7, Math.sin(la) * 1e7], i * 3);
      const k = Math.min(1, 0.38 + 0.62 * 10 ** (-0.2 * (mag - 1))), t = Math.min(1, Math.max(0, (bv + 0.2) / 1.8));
      c.set([k * (0.68 + 0.32 * Math.min(1, t * 2.2)), k * (0.8 + 0.12 * Math.sin(t * Math.PI)), k * (1 - 0.45 * t)], i * 3); // blue-white → yellow → orange
      s[i] = Math.max(1.9, 5.4 - 0.7 * mag) * pr;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('size', new THREE.BufferAttribute(s, 1));
    const m = new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, transparent: true, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; void main() { vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = size; }',
      fragmentShader: 'varying vec3 vC; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vC * smoothstep(1., .2, d), 1.); }' });
    this.stars = new THREE.Points(g, m); this.stars.frustumCulled = false; this.stars.renderOrder = -10; this.scene.add(this.stars);
  }
  private makeRing() {
    const N = 96, inner = RINGS[0], outer = RINGS[4], pos: number[] = [], rad: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2; for (const r of [inner, outer]) { pos.push(Math.cos(a) * r, Math.sin(a) * r, 0); rad.push(r); } if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('rad', new THREE.Float32BufferAttribute(rad, 1)); g.setIndex(idx);
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false,
      vertexShader: `attribute float rad; varying float r;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() { r = rad; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
#include <logdepthbuf_vertex>
}`,
      fragmentShader: `varying float r;
#include <common>
#include <logdepthbuf_pars_fragment>
void main() {
#include <logdepthbuf_fragment>
  float a = r < ${RINGS[1].toFixed(1)} ? .22 : r < ${RINGS[2].toFixed(1)} ? .92 : r < ${RINGS[3].toFixed(1)} ? .08 : .68;
  a *= .86 + .14 * sin(r * .0021) * sin(r * .00073 + 1.);
  gl_FragColor = vec4(vec3(.93, .85, .69), a);
}` });
    const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.frustumCulled = false; return mesh;
  }
  private makeHalo() {
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,225,150,1)'); g.addColorStop(0.2, 'rgba(255,190,90,.55)'); g.addColorStop(0.5, 'rgba(255,150,60,.14)'); g.addColorStop(1, 'rgba(255,140,50,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace;
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: t, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  }

  private turns = new Map<WorldId, { at: number; north: V3; spin: number }>();
  /** where the north pole points and how far the world has turned; worked out only when the date changed */
  private turnOf(id: WorldId) {
    const at = this.spin ? this.ms : Math.floor(this.ms / (30 * DAY)) * 30 * DAY, old = this.turns.get(id);
    if (old?.at === at) return old;
    const n = { at, ...axis(id, at) }; this.turns.set(id, n); return n;
  }
  private place() { for (const id of WORLDS) this.pos.set(id, position(id, this.ms)); this.jup = galilean(this.ms); }
  setTime(ms: number) { this.ms = ms; this.place(); }

  /** how many times bigger a world is drawn */
  scaleOf(id: WorldId): number { return this.trueSize ? 1 : id === 'sun' ? biggerSun(this.dist) : bigger(this.dist); }
  /** how close the camera may come */
  private near(id: WorldId) { return DATA[id].d * 1.3; }
  /** a good place to look at a world from: in front of its sunny side */
  visitPose(id: WorldId): { dist: number; az: number; el: number } {
    const p = this.pos.get(id)!, az = id === 'sun' ? this.az : Math.atan2(-p[1], -p[0]) + 0.75;
    return { dist: DATA[id].d * (id === 'saturn' ? 6.4 : 3.6), az, el: id === 'saturn' ? 0.5 : 0.2 };
  }
  go(id: WorldId, to: { dist: number; az?: number; el?: number }, fast = false) {
    const from = [...this.centre] as V3, dst = this.pos.get(id)!, sep = len(sub(dst, from));
    const az1 = to.az === undefined ? this.az : this.az + Math.atan2(Math.sin(to.az - this.az), Math.cos(to.az - this.az));
    this.focus = id;
    const hop = Math.max(0, Math.log(Math.max(1, (sep * 1.6) / Math.max(this.dist, to.dist))));
    if (fast || this.calm) { this.move = null; this.dist = to.dist; this.az = az1; this.el = to.el ?? this.el; this.centre = [...dst] as V3; return; }
    this.move = { t: 0, dur: 1.4 + Math.min(1.8, hop * 0.16 + Math.abs(Math.log(to.dist / this.dist)) * 0.1), from, d0: this.dist, d1: to.dist, az0: this.az, az1, el0: this.el, el1: to.el ?? this.el, hop };
  }
  get moving() { return this.move !== null; }
  zoom(k: number) { this.move = null; this.centre = [...this.pos.get(this.focus)!] as V3; this.dist = Math.min(1.7e10, Math.max(this.near(this.focus), this.dist * k)); }
  turn(dx: number, dy: number) { this.move = null; this.az -= dx * 0.006; this.el = Math.min(1.55, Math.max(-1.2, this.el + dy * 0.005)); }

  /** the world under the finger (its picture or its dot), null = empty space */
  pick(x: number, y: number): WorldId | null {
    let best: WorldId | null = null, bd = 1e9;
    for (const m of this.marks) { if (!m.on || !(WORLDS as readonly string[]).includes(m.id)) continue; const d = Math.max(0, Math.hypot(m.x - x, m.y - y) - m.r); if (d < 34 && d < bd) { bd = d; best = m.id as WorldId; } }
    return best;
  }

  private basis = new THREE.Matrix4(); private vx = new THREE.Vector3(); private vy = new THREE.Vector3(); private vz = new THREE.Vector3();
  frame(dt: number) {
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight, I = this.inset, N = this.insetNow;
    if (!W || !H) return;
    if (W !== this.w || H !== this.h) { this.w = W; this.h = H; this.renderer.setSize(W, H, false); Object.assign(N, I); }
    const ease = this.calm ? 1 : Math.min(1, dt * 6); for (const k of ['left', 'right', 'top', 'bottom'] as const) N[k] += (I[k] - N[k]) * ease;
    // the free part of the screen sets the zoom, so a world fits between the panels
    const fw = Math.max(80, W - N.left - N.right), fh = Math.max(80, H - N.top - N.bottom), fit = Math.min(fh, fw * 1.05) / H;
    this.camera.aspect = W / H; this.camera.fov = (2 * Math.atan(Math.tan((FOV * Math.PI) / 360) / fit) * 180) / Math.PI;
    this.camera.setViewOffset(W, H, (N.right - N.left) / 2, (N.bottom - N.top) / 2, W, H);

    const target = this.pos.get(this.focus)!;
    if (this.move) {
      const m = this.move; m.t = Math.min(1, m.t + dt / m.dur); const e = m.t * m.t * (3 - 2 * m.t), bump = Math.sin(Math.PI * e) * m.hop;
      this.dist = Math.exp(Math.log(m.d0) + (Math.log(m.d1) - Math.log(m.d0)) * e + bump); this.az = m.az0 + (m.az1 - m.az0) * e; this.el = m.el0 + (m.el1 - m.el0) * e;
      // travel mostly while the camera is far out
      const s = Math.min(1, Math.max(0, (e - 0.2) / 0.55)), k = s * s * (3 - 2 * s);
      this.centre = [m.from[0] + (target[0] - m.from[0]) * k, m.from[1] + (target[1] - m.from[1]) * k, m.from[2] + (target[2] - m.from[2]) * k];
      if (m.t >= 1) this.move = null;
    } else this.centre = [...target] as V3;

    const D = this.dist, ce = Math.cos(this.el), dir: V3 = [Math.cos(this.az) * ce, Math.sin(this.az) * ce, Math.sin(this.el)];
    const eye: V3 = [this.centre[0] + dir[0] * D, this.centre[1] + dir[1] * D, this.centre[2] + dir[2] * D];
    const rel = (p: V3, out: THREE.Vector3) => out.set((p[0] - eye[0]) / D, (p[1] - eye[1]) / D, (p[2] - eye[2]) / D);
    this.camera.position.set(0, 0, 0); this.camera.lookAt(-dir[0], -dir[1], -dir[2]); this.camera.updateProjectionMatrix(); this.camera.updateMatrixWorld();
    if (this.stars) this.stars.position.set(0, 0, 0);

    const marks: Mark[] = [], px = H / 2 / Math.tan((this.camera.fov * Math.PI) / 360), v = this.vx.clone();
    const mark = (id: string, at: THREE.Vector3, radius: number, on = true) => {
      const depth = -v.copy(at).applyMatrix4(this.camera.matrixWorldInverse).z, q = v.copy(at).project(this.camera);
      const m: Mark = { id, x: ((q.x + 1) / 2) * W, y: ((1 - q.y) / 2) * H, r: (radius / Math.max(1e-9, depth)) * px, on: on && depth > 0 && Math.abs(q.x) < 1.05 && Math.abs(q.y) < 1.05 };
      marks.push(m); return m;
    };
    const at = new THREE.Vector3();
    const moonHidden = !this.trueSize && bigger(D) > 25; // drawn bigger, Earth would swallow the Moon
    for (const id of WORLDS) {
      const mesh = this.ball.get(id)!, p = this.pos.get(id)!, r = ((DATA[id].d / 2) * this.scaleOf(id)) / D;
      rel(p, at);
      const { north, spin } = this.turnOf(id), W0 = (spin * Math.PI) / 180;
      // prime meridian from the node of the equator on the J2000 equator (IAU convention)
      const zq: V3 = [0, 0.3977771559, 0.9174820621];
      this.vy.set(...north).normalize(); this.vx.set(...zq).cross(this.vy).normalize(); this.vz.crossVectors(this.vy, this.vx);
      const mx = this.vx.clone().multiplyScalar(Math.cos(W0)).addScaledVector(this.vz, Math.sin(W0)), mz = new THREE.Vector3().crossVectors(mx, this.vy);
      this.basis.makeBasis(mx, this.vy, mz); mesh.matrix.copy(this.basis).scale(new THREE.Vector3(r, r, r)).setPosition(at); mesh.matrixWorldNeedsUpdate = true;
      const l = len(p) || 1; (mesh.material.uniforms.sun.value as THREE.Vector3).set(-p[0] / l, -p[1] / l, -p[2] / l);
      mesh.visible = !(id === 'moon' && moonHidden);
      const m = mark(id, at, r, mesh.visible);
      if (id === 'saturn') { const e2 = this.scaleOf(id) / D, up = this.vy.clone(), x = new THREE.Vector3(1, 0, 0).cross(up).normalize(), y = new THREE.Vector3().crossVectors(up, x); this.ring.matrix.makeBasis(x, y, up).scale(new THREE.Vector3(e2, e2, e2)).setPosition(at); this.ring.matrixWorldNeedsUpdate = true; }
      if (id === 'sun') { this.halo.position.copy(at); const depth = at.length(), s = Math.max(r * 5, (56 / px) * depth); this.halo.scale.set(s, s, s); this.halo.visible = m.r < H; }
    }
    // Jupiter's big moons: only when the camera is close enough to see them apart
    const jp = this.pos.get('jupiter')!, showJ = this.focus === 'jupiter' && D < 4e7;
    this.moons.forEach((m, i) => { m.visible = showJ; if (!showJ) return; const j = this.jup[i]; rel([jp[0] + j[0], jp[1] + j[1], jp[2] + j[2]], at); m.position.copy(at); m.scale.setScalar(((JUPITER_MOONS[i].d / 2) * bigger(D)) / D); mark(`j${i}`, at, m.scale.x); });

    this.drawOrbits(eye, D, moonHidden);
    this.drawFlight(rel, mark, at);
    this.marks = marks;
    this.renderer.render(this.scene, this.camera);
  }
  private drawOrbits(eye: V3, D: number, moonHidden: boolean) {
    const P = this.linePos, C = this.lineCol; let k = 0;
    const loop = (pts: V3[], c0: V3, now: V3, color: THREE.Color, alpha: number) => {
      // the point of the loop nearest to the world now: the line is brightest there and fades along the way behind it
      let i0 = 0, bd = Infinity; for (let i = 0; i < pts.length; i++) { const q = pts[i], d = (q[0] - now[0]) ** 2 + (q[1] - now[1]) ** 2 + (q[2] - now[2]) ** 2; if (d < bd) { bd = d; i0 = i; } }
      const n = pts.length;
      for (let j = 0; j < n; j++) {
        const f = j / n, b = alpha * (0.16 + 0.75 * f * f);
        for (const jj of [j, j + 1]) {
          // j = 0 starts at the world and runs forward through the whole loop back to it
          const q = jj === 0 || jj === n ? now : pts[(i0 + jj) % n];
          P[k * 3] = (q[0] + c0[0] - eye[0]) / D; P[k * 3 + 1] = (q[1] + c0[1] - eye[1]) / D; P[k * 3 + 2] = (q[2] + c0[2] - eye[2]) / D;
          C[k * 3] = color.r * b; C[k * 3 + 1] = color.g * b; C[k * 3 + 2] = color.b * b; k++;
        }
      }
    };
    const col = new THREE.Color(), zero: V3 = [0, 0, 0];
    for (const id of PLANETS) { const near = id === this.focus ? Math.min(1, Math.max(0, (D / DATA[id].d - 30) / 200)) : 1; if (near > 0) loop(this.orbits.get(id)!, zero, this.pos.get(id)!, col.setStyle(DATA[id].color, THREE.NoColorSpace), near); }
    if (!moonHidden && D < 6e7) {
      if (!(Math.abs(this.ms - this.moonAt) < 6 * DAY)) { this.moonAt = this.ms; this.moonOrbit = Array.from({ length: 128 }, (_, i) => { const t = this.ms + (i / 128) * DATA.moon.yearD * DAY; return sub(position('moon', t), position('earth', t)); }); }
      const e = this.pos.get('earth')!; loop(this.moonOrbit, e, sub(this.pos.get('moon')!, e), col.setStyle(DATA.moon.color, THREE.NoColorSpace), 0.9);
    }
    const g = this.lines.geometry; g.setDrawRange(0, k); g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
  private drawFlight(rel: (p: V3, o: THREE.Vector3) => THREE.Vector3, mark: (id: string, at: THREE.Vector3, r: number, on?: boolean) => Mark, at: THREE.Vector3) {
    const f = this.flight; this.path.visible = f !== null; if (!f) return;
    const n = 97, all = this.ghost || this.part >= 1, end = all ? 1 : this.part;
    for (let i = 0; i < n; i++) { rel(rocketAt(f, (i / (n - 1)) * end), at); this.pathPos.set([at.x, at.y, at.z], i * 3); }
    this.path.geometry.attributes.position.needsUpdate = true;
    rel(rocketAt(f, this.part), at); const a = mark('rocket', at, 0);
    rel(rocketAt(f, Math.min(1, this.part + 0.004) === 1 ? this.part - 0.004 : this.part + 0.004), at); const b = mark('nose', at, 0, false), s = this.part + 0.004 >= 1 ? -1 : 1;
    a.angle = Math.atan2((b.y - a.y) * s, (b.x - a.x) * s);
    rel(f.end, at); mark('end', at, 0, all);
    rel(f.mars, at); mark('ghost', at, 0, this.ghost);
  }
}
