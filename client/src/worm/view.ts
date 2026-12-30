// 🪱 Worm Lab 3D view: a see-through worm on a glowing agar dish with its 302 nerve cells inside.
// One instanced draw call for all nerve fibres, one for the cell bodies, one for the skin, two for the organs, two for the dish.
// The nerve cells are stored straight (t along the body, u belly→back, v right→left, µm) and are bent on the GPU by the
// pose texture. A crawling worm lies on its side, so the bend is in the belly-back plane: u lies in the dish, v points up.
import * as THREE from 'three';
import { POINTS, DISH_R, type WormBody } from './body';
import { classOf, TEAM_BACK, TEAM_FWD, type WormBrain, type WormData } from './brain';
import { CROWD_FIT, CrowdView } from './crowdView';
import type { End } from './game';
import type { SmellLesson } from './smell';

const L = 10;                 // world units per body length
const UM = L / 822;           // world units per µm (822 µm = nose to tail in the data)
export const FAT = 1.6;       // drawn thicker than real, so the cells can be seen (said on the page)
const COLORS = { feel: 0xffc23d, back: 0xff6fa8, fwd: 0x4dff8f, other: 0x5b8fd6 };
/** Colour family of a cell: the same four colours as the wiring card. */
export function family(name: string): keyof typeof COLORS {
  const c = classOf(name);
  if (c === 'ALM' || c === 'AVM' || c === 'PLM' || c === 'PVM') return 'feel';
  if ((TEAM_BACK as readonly string[]).includes(c)) return 'back';
  if ((TEAM_FWD as readonly string[]).includes(c)) return 'fwd';
  return 'other';
}
/** outline radius of the body at t, µm */
export const radius = (t: number) => 41 * Math.min(1, Math.pow(Math.max(0, t) / 0.13, 0.42)) * Math.min(1, Math.pow(Math.max(0, 1 - t) / 0.3, 0.85));

const POSE = /* glsl */`
uniform sampler2D pose; uniform float fat;
vec4 poseAt(float t) {
  float f = clamp(t, 0., 1.) * ${(POINTS - 1).toFixed(1)}; int i = int(min(f, ${(POINTS - 2).toFixed(1)}));
  return mix(texelFetch(pose, ivec2(i, 0), 0), texelFetch(pose, ivec2(i + 1, 0), 0), f - float(i));
}
vec3 bodyPos(vec3 p) { // t, u, v
  vec4 q = poseAt(p.x); vec2 n = normalize(q.zw); float k = ${UM.toFixed(6)} * fat;
  return vec3(q.x + n.x * p.y * k, ${(41 * UM).toFixed(5)} * fat + p.z * k, q.y + n.y * p.y * k);
}`;

export interface ViewPose { x: number; z: number; dist: number; tilt: number }

export class WormView {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200);
  private poseTex: THREE.DataTexture; private poseData = new Float32Array(POINTS * 4);
  private actTex: THREE.DataTexture; private act: Float32Array;
  private uni: Record<string, THREE.IUniform>;
  private trail: THREE.Mesh; private trailPts = new Float32Array(2 * 90);
  private hair: THREE.Group; private hairT = 1; private hairAt = 0.2;
  private beam: THREE.Mesh; private beamT = 1; private beamAt = new THREE.Vector3();
  private ring: THREE.Mesh;
  private look = new THREE.Vector3(); private dist = 13; private first = true;
  /** 0 = crawling worm, 1 = laid out straight (nerve map) */
  straight = 0; wantStraight = false;
  zoom: 'near' | 'dish' = 'near';
  /** nerve map: where along the body the camera looks (0 … 1) */
  mapT = 0.5; mapNear = false;
  /** the picked cell and its partners stay bright, the rest is dimmed */
  picked = -1; partners: readonly number[] = [];
  /** free screen space on the right (px) covered by the side panel, and at the bottom */
  inset = { right: 0, bottom: 0, top: 0 };
  calm = false;
  /** what lies on the dish: the big worm with its nerve cells, the 20 small worms, or nothing (fly or worm?) */
  stage: 'worm' | 'crowd' | 'empty' = 'worm';
  private readonly big = new THREE.Group(); private readonly crowd = new CrowdView(); private readonly smell: SmellLesson;
  private readonly data: WormData; private readonly brain: WormBrain; private readonly body: WormBody; private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, data: WormData, brain: WormBrain, body: WormBody, smell: SmellLesson, quality: 'high' | 'low') {
    this.smell = smell;
    this.canvas = canvas; this.data = data; this.brain = brain; this.body = body;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(quality === 'high' ? Math.min(2, devicePixelRatio || 1) : 1);
    this.scene.background = new THREE.Color(0x040913);
    const N = data.neurons.length;
    this.poseTex = new THREE.DataTexture(this.poseData, POINTS, 1, THREE.RGBAFormat, THREE.FloatType);
    this.act = new Float32Array(N * 4);
    this.actTex = new THREE.DataTexture(this.act, N, 1, THREE.RGBAFormat, THREE.FloatType);
    this.uni = { pose: { value: this.poseTex }, act: { value: this.actTex }, fat: { value: FAT }, res: { value: new THREE.Vector2(1, 1) }, px: { value: 1 } };
    this.scene.add(this.makeDish());
    this.trail = this.makeTrail(); this.big.add(this.trail); this.scene.add(this.big, this.crowd.group);
    // inside → outside: gut and throat, nerve cells, skin
    this.big.add(this.makeTube(0.145, 0.9, t => radius(t) * 0.5, 0xc98a4b, 0.34, 0.12, 2));
    this.big.add(this.makeTube(0.012, 0.145, t => { // throat (pharynx): two round bulbs
      const g = (c: number, w: number) => Math.exp(-(((t - c) / w) ** 2)); return 7 + 12 * g(0.083, 0.02) + 15 * g(0.127, 0.014);
    }, 0xe58a9c, 0.42, 0.18, 2));
    this.big.add(this.makeFibres(data), this.makeSomas(data));
    this.big.add(this.makeTube(0, 1, radius, 0x9fd8ff, 0.10, 0.62, 6));
    this.hair = this.makeHair(); this.scene.add(this.hair);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.12, 9, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dffb0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.beam.position.y = 4.5; this.beam.visible = false; this.beam.renderOrder = 8; this.scene.add(this.beam);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.86, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, depthTest: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.renderOrder = 9; this.scene.add(this.ring);
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // ------------------------------------------------------------------ parts
  private makeDish() {
    const g = new THREE.Group(), R = DISH_R * L;
    const agar = new THREE.Mesh(new THREE.CircleGeometry(R, 96), new THREE.ShaderMaterial({
      uniforms: { R: { value: R } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 p; uniform float R;
        float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 q){ vec2 i = floor(q), f = fract(q); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
        void main(){
          float r = length(p) / R, a = n(p*.35)*.6 + n(p*1.3)*.3 + n(p*5.)*.1;
          vec3 c = mix(vec3(.0035,.0095,.019), vec3(.007,.020,.034), a);
          c += vec3(.002,.009,.013) * smoothstep(1., .2, r);
          c += vec3(.03,.09,.12) * smoothstep(.955, 1., r);
          gl_FragColor = vec4(c, 1.);
          #include <colorspace_fragment>
        }`,
    }));
    agar.rotation.x = -Math.PI / 2; g.add(agar);
    const wall = new THREE.Mesh(new THREE.TorusGeometry(R, 0.22, 10, 128), new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0.45 }));
    wall.rotation.x = Math.PI / 2; wall.position.y = 0.2; g.add(wall);
    return g;
  }
  private makeTrail() {
    const n = this.trailPts.length / 2, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3).setUsage(THREE.DynamicDrawUsage));
    const f = new Float32Array(n * 2), idx: number[] = [];
    for (let i = 0; i < n; i++) { f[2 * i] = f[2 * i + 1] = 1 - i / n; if (i) { const a = 2 * i; idx.push(a - 2, a - 1, a, a - 1, a + 1, a); } }
    geo.setAttribute('fade', new THREE.BufferAttribute(f, 1)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute float fade; varying float f; void main(){ f = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying float f; void main(){ gl_FragColor = vec4(.55, .85, 1., .13 * f); }',
    }));
    m.frustumCulled = false; m.renderOrder = 1;
    return m;
  }
  /** a bent tube from t0 to t1; soft inside, bright rim */
  private makeTube(t0: number, t1: number, r: (t: number) => number, color: number, fill: number, rim: number, order: number) {
    const RINGS = 120, SEG = 20, pos: number[] = [], nor: number[] = [], idx: number[] = [];
    for (let i = 0; i <= RINGS; i++) {
      const s = i / RINGS, t = t0 + (t1 - t0) * (0.5 - 0.5 * Math.cos(Math.PI * s)); // more rings at the ends
      for (let j = 0; j < SEG; j++) { const a = (j / SEG) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), R = Math.max(0.01, r(t)); pos.push(t, c * R, q * R); nor.push(0, c, q); }
      if (i) for (let j = 0; j < SEG; j++) { const a = (i - 1) * SEG + j, b = (i - 1) * SEG + ((j + 1) % SEG); idx.push(a, a + SEG, b, b, a + SEG, b + SEG); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...this.uni, col: { value: new THREE.Color(color) }, fill: { value: fill }, rim: { value: rim } },
      vertexShader: `${POSE}
        varying vec3 vN, vV;
        void main(){
          vec3 w = bodyPos(position); vec2 n = normalize(poseAt(position.x).zw);
          vN = vec3(n.x * normal.y, normal.z, n.y * normal.y);
          vec4 mv = viewMatrix * vec4(w, 1.); vV = cameraPosition - w; gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */`
        uniform vec3 col; uniform float fill, rim; varying vec3 vN, vV;
        void main(){ float f = 1. - abs(dot(normalize(vN), normalize(vV))); gl_FragColor = vec4(col, .5 * (fill + rim * f * f * f));
          #include <colorspace_fragment>
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = order;
    return m;
  }
  private quad() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    return g;
  }
  private cellMaterial(vs: string, fs: string) {
    return new THREE.ShaderMaterial({ uniforms: this.uni, transparent: true, depthWrite: false, depthTest: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, vertexShader: vs, fragmentShader: fs });
  }
  private makeFibres(data: WormData) {
    const a: number[] = [], b: number[] = [], id: number[] = [], col: number[] = [], c = new THREE.Color();
    data.neurons.forEach((n, i) => {
      c.set(COLORS[family(n.n)]).convertLinearToSRGB();
      for (const l of n.l) for (let k = 0; k + 5 < l.length; k += 3) {
        const cut = Math.max(1, Math.ceil(Math.abs(l[k + 3] - l[k]) / 0.02)); // short pieces, so a fibre bends with the body
        const at = (f: number, o: number) => l[k + o] + (l[k + 3 + o] - l[k + o]) * f;
        for (let s = 0; s < cut; s++) { for (let o = 0; o < 3; o++) { a.push(at(s / cut, o)); b.push(at((s + 1) / cut, o)); } id.push(i); col.push(c.r, c.g, c.b); }
      }
    });
    const g = this.quad();
    g.setAttribute('a', new THREE.InstancedBufferAttribute(new Float32Array(a), 3)); g.setAttribute('b', new THREE.InstancedBufferAttribute(new Float32Array(b), 3));
    g.setAttribute('id', new THREE.InstancedBufferAttribute(new Float32Array(id), 1)); g.setAttribute('col', new THREE.InstancedBufferAttribute(new Float32Array(col), 3));
    g.instanceCount = id.length;
    const m = new THREE.Mesh(g, this.cellMaterial(`${POSE}
      attribute vec3 a, b, col; attribute float id; uniform sampler2D act; uniform vec2 res; uniform float px; varying vec3 vC; varying float vS, vA;
      void main(){
        vec4 q = texelFetch(act, ivec2(int(id + .5), 0), 0); // r = glow, g = base light
        vec4 A = projectionMatrix * viewMatrix * vec4(bodyPos(a), 1.), B = projectionMatrix * viewMatrix * vec4(bodyPos(b), 1.);
        vec2 d = (B.xy / B.w - A.xy / A.w) * res; d = length(d) > .001 ? normalize(d) : vec2(1., 0.);
        float w = px * (1.5 + 4. * q.r); vec4 P = position.x < 0. ? A : B;
        P.xy += (vec2(-d.y, d.x) * position.y * w) / res * 2. * P.w * .5;
        vC = mix(col, vec3(1.), q.r * .35); vA = q.g + q.r * .8; vS = position.y; gl_Position = P;
      }`, 'varying vec3 vC; varying float vS, vA; void main(){ float s = 1. - abs(vS), k = min(1., vA * smoothstep(0., .8, s)); gl_FragColor = vec4(vC * k, k * .55);\n}'));
    m.frustumCulled = false; m.renderOrder = 4;
    return m;
  }
  private makeSomas(data: WormData) {
    const g = this.quad(), n = data.neurons.length, p = new Float32Array(n * 3), id = new Float32Array(n), col = new Float32Array(n * 3), c = new THREE.Color();
    data.neurons.forEach((x, i) => { p.set(x.p, 3 * i); id[i] = i; c.set(COLORS[family(x.n)]).convertLinearToSRGB(); col.set([c.r, c.g, c.b], 3 * i); });
    g.setAttribute('a', new THREE.InstancedBufferAttribute(p, 3)); g.setAttribute('id', new THREE.InstancedBufferAttribute(id, 1)); g.setAttribute('col', new THREE.InstancedBufferAttribute(col, 3));
    g.instanceCount = n;
    const m = new THREE.Mesh(g, this.cellMaterial(`${POSE}
      attribute vec3 a, col; attribute float id; uniform sampler2D act; varying vec3 vC; varying vec2 vP; varying float vA, vG;
      void main(){
        vec4 q = texelFetch(act, ivec2(int(id + .5), 0), 0); vec4 P = viewMatrix * vec4(bodyPos(a), 1.);
        float s = .052 * (1. + .9 * q.r); P.xy += position.xy * s * 2.2;
        vP = position.xy * 2.2; vC = mix(col * (.45 + 1.2 * q.g), mix(col, vec3(1.), .4), q.r); vA = q.g; vG = q.r; gl_Position = projectionMatrix * P;
      }`, 'varying vec3 vC; varying vec2 vP; varying float vA, vG; void main(){ float d = length(vP), core = smoothstep(1., .85, d) * min(1., .25 + vA * 2.5 + vG), halo = max(0., exp(-d * d * .9) - .013) * vG * .75; vec3 c = vC * (1. - .55 * smoothstep(.55, .95, d)); gl_FragColor = vec4(c * core + vC * halo * (1. - core), core);\n}'));
    m.frustumCulled = false; m.renderOrder = 5;
    return m;
  }
  /** a fine hair on a stick, like the one scientists touch worms with */
  private makeHair() {
    const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffe9c2, transparent: true, opacity: 0.95 });
    const hair = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.012, 2.2, 8), mat); hair.position.y = 1.1;
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 5, 12), new THREE.MeshBasicMaterial({ color: 0xb98a5a, transparent: true, opacity: 0.95 })); stick.position.y = 4.6;
    g.add(hair, stick); g.rotation.z = -0.55; g.visible = false;
    return g;
  }

  // ------------------------------------------------------------------ actions
  touch(end: End, t = end === 'head' ? 0.2 : 0.78) { this.hairAt = t; this.hairT = 0; this.hair.visible = true; }
  /** the laser points at the middle of the given cells */
  zap(cells: readonly number[]) {
    this.beamAt.set(0, 0, 0);
    for (const i of cells) this.beamAt.add(this.at(this.data.neurons[i].p));
    this.beamAt.divideScalar(Math.max(1, cells.length)); this.beamT = 0; this.beam.visible = true;
  }

  /** world position of a point of the body (t, u, v) */
  private at(p: readonly number[], out = new THREE.Vector3()) {
    const f = Math.min(1, Math.max(0, p[0])) * (POINTS - 1), i = Math.min(POINTS - 2, Math.floor(f)), k = f - i, D = this.poseData;
    const m = (o: number) => D[4 * i + o] + (D[4 * i + 4 + o] - D[4 * i + o]) * k;
    return out.set(m(0) + m(2) * p[1] * UM * FAT, (41 + p[2]) * UM * FAT, m(1) + m(3) * p[1] * UM * FAT);
  }
  private screen(v: THREE.Vector3) { v.project(this.camera); const r = this.canvas.getBoundingClientRect(); return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height }; }
  /** where along the body the player tapped (0 nose … 1 tail), or null when the tap missed the worm */
  pickBody(cx: number, cy: number, slack = 46): number | null {
    let best = slack, at: number | null = null; const v = new THREE.Vector3();
    for (let i = 0; i <= 60; i++) { const s = this.screen(this.at([i / 60, 0, 0], v)), d = Math.hypot(s.x - cx, s.y - cy); if (d < best) { best = d; at = i / 60; } }
    return at;
  }
  /** the nearest cell body to a tap */
  pickCell(cx: number, cy: number, slack = 30): number {
    let best = slack, at = -1; const v = new THREE.Vector3();
    this.data.neurons.forEach((n, i) => { const s = this.screen(this.at(n.p, v)), d = Math.hypot(s.x - cx, s.y - cy); if (d < best) { best = d; at = i; } });
    return at;
  }
  /** screen position of a cell (tests) */
  cellOnScreen(i: number) { return this.screen(this.at(this.data.neurons[i].p)); }
  bodyOnScreen(t: number) { return this.screen(this.at([t, 0, 0])); }

  resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    const d = this.renderer.getPixelRatio(); (this.uni.res.value as THREE.Vector2).set(w * d, h * d); this.uni.px.value = d * Math.max(1, Math.min(1.6, w / 1100));
  }

  // ------------------------------------------------------------------ frame
  frame(dt: number) {
    this.big.visible = this.stage === 'worm'; this.crowd.group.visible = this.stage === 'crowd';
    if (this.stage !== 'worm') {
      this.hair.visible = this.beam.visible = false; (this.ring.material as THREE.MeshBasicMaterial).opacity = 0;
      if (this.stage === 'crowd') this.crowd.frame(this.smell.crowd, this.smell.step === 'eating' || this.smell.step === 'guess', dt);
      this.moveCamera(dt, 0, 0, 0, 0);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const B = this.body, D = this.poseData, n = POINTS - 1;
    this.straight += ((this.wantStraight ? 1 : 0) - this.straight) * Math.min(1, dt * 4);
    if (Math.abs((this.wantStraight ? 1 : 0) - this.straight) < 0.001) this.straight = this.wantStraight ? 1 : 0;
    const s = this.straight * this.straight * (3 - 2 * this.straight);
    let mx = 0, mz = 0, ex = 0, ez = 0;
    for (let i = 0; i < POINTS; i++) { mx += B.x[i]; mz += B.y[i]; }
    mx = mx * L / POINTS; mz = mz * L / POINTS;
    for (let i = 0; i < POINTS; i++) {
      const x = B.x[i] * L, z = B.y[i] * L;
      D[4 * i] = x + (mx + (i / n - 0.5) * L - x) * s; D[4 * i + 1] = z + (mz - z) * s;
      const nx = B.nx[i] * (1 - s), nz = B.ny[i] * (1 - s) - s, l = Math.hypot(nx, nz) || 1; // straight: back side up on the screen
      D[4 * i + 2] = nx / l; D[4 * i + 3] = nz / l;
      ex = Math.max(ex, Math.abs(D[4 * i] - mx)); ez = Math.max(ez, Math.abs(D[4 * i + 1] - mz));
    }
    this.poseTex.needsUpdate = true;
    // glow of every cell. Calm lights: the glow is capped and changes slowly
    const cap = this.calm ? 0.55 : 1, k = Math.min(1, dt * (this.calm ? 4 : 14)), focus = this.picked >= 0;
    for (let i = 0; i < this.brain.N; i++) {
      const dead = this.brain.dead[i], on = i === this.picked || this.partners.includes(i);
      const goal = focus ? (i === this.picked ? cap : on ? cap * 0.45 : 0) : dead ? 0 : Math.min(cap, Math.max(0, this.brain.v[i]) * 1.15);
      this.act[4 * i] += (goal - this.act[4 * i]) * k;
      this.act[4 * i + 1] = dead ? 0.04 : focus && !on ? 0.08 : 0.26;
          }
    this.actTex.needsUpdate = true;
    // track on the agar
    const c = B.track(this.trailPts), P = this.trail.geometry.getAttribute('position') as THREE.BufferAttribute, w = 0.16;
    for (let i = 0; i < c; i++) {
      const x = this.trailPts[2 * i], y = this.trailPts[2 * i + 1], j = Math.max(1, i) * 2, dx = this.trailPts[j] - this.trailPts[j - 2], dy = this.trailPts[j + 1] - this.trailPts[j - 1], l = Math.hypot(dx, dy) || 1;
      P.setXYZ(2 * i, x * L - (dy / l) * w, 0.02, y * L + (dx / l) * w); P.setXYZ(2 * i + 1, x * L + (dy / l) * w, 0.02, y * L - (dx / l) * w);
    }
    P.needsUpdate = true; this.trail.geometry.setDrawRange(0, Math.max(0, c - 1) * 6); this.trail.visible = s < 0.5;
    this.animateTools(dt);
    this.moveCamera(dt, mx, mz, ex, ez);
    this.renderer.render(this.scene, this.camera);
  }
  private animateTools(dt: number) {
    if (this.hair.visible) {
      this.hairT += dt / 0.9;
      const p = this.at([this.hairAt, 0, 0]), dip = Math.sin(Math.min(1, this.hairT) * Math.PI);
      this.hair.position.set(p.x, 0.55 + (1 - Math.min(1, dip * 1.6)) * 3, p.z);
      if (this.hairT >= 1) this.hair.visible = false;
      this.ring.position.set(p.x, 0.1, p.z); this.ring.scale.setScalar(0.7 + this.hairT * 1.2);
      (this.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.8 * (1 - this.hairT));
    }
    if (this.beam.visible) {
      this.beamT += dt / 1.1;
      this.beam.position.set(this.beamAt.x, 4.5, this.beamAt.z);
      (this.beam.material as THREE.MeshBasicMaterial).opacity = (this.calm ? 0.35 : 0.7) * Math.sin(Math.min(1, this.beamT) * Math.PI); // fades in and out, no flash
      if (this.beamT >= 1) this.beam.visible = false;
    }
  }
  private moveCamera(dt: number, mx: number, mz: number, ex: number, ez: number) {
    const W = this.canvas.clientWidth || 1, H = this.canvas.clientHeight || 1, tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const freeW = Math.max(200, W - this.inset.right), freeH = Math.max(this.stage === 'worm' ? 160 : 90, H - this.inset.bottom - this.inset.top);
    const distFor = (x: number, z: number) => Math.max(z / (tan * (freeH / H)), x / (tan * this.camera.aspect * (freeW / W)));
    let tx = mx, tz = mz, want: number;
    if (this.stage !== 'worm') { tx = 0; tz = 0; want = distFor(CROWD_FIT.x, CROWD_FIT.z); }
    else if (this.wantStraight) { const half = this.mapNear ? 1.35 : 5.4; tx = mx + (this.mapNear ? (this.mapT - 0.5) * L : 0); want = half / (tan * this.camera.aspect * (freeW / W)); }
    else if (this.zoom === 'dish') { tx = 0; tz = 0; want = distFor(DISH_R * L * 1.02, DISH_R * L * 1.02); }
    else want = distFor(Math.max(4, ex) + 1.1, Math.max(2.2, ez) + 1.1);
    const k = this.first ? 1 : Math.min(1, dt * (this.wantStraight ? 4 : 1.8)); this.first = false;
    this.look.x += (tx - this.look.x) * k; this.look.z += (tz - this.look.z) * k; this.dist += (want - this.dist) * k;
    // keep the worm in the middle of the free part of the screen
    const perPx = (2 * this.dist * tan) / H;
    const ox = (this.inset.right / 2) * perPx, oz = ((this.inset.bottom - this.inset.top) / 2) * perPx;
    const tilt = this.wantStraight ? 0.02 : this.stage === 'worm' ? 0.42 : 0.2;
    this.camera.position.set(this.look.x + ox, this.dist * Math.cos(tilt), this.look.z + oz + this.dist * Math.sin(tilt));
    this.camera.lookAt(this.look.x + ox, 0, this.look.z + oz);
    this.camera.updateMatrixWorld();
  }
}
