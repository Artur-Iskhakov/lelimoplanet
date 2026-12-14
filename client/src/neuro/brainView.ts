// 🪰 Neuro Lab: the 3D brain. All 138,639 FlyWire neurons as ONE THREE.Points draw call.
// Idea and the CPU-decay + one-draw-call approach after FLY67 brain-view.js (© 2026 Ruben Gexhaw, MIT),
// rewritten for three.js with a custom ShaderMaterial, HDR bloom, MB overlay, group highlight and CPU picking.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { CALM_HEAT_CAP } from '../../../shared/calm';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import type { NeuronTable } from './neurons';
import type { MBData, MBFrame } from './types';

/** Brain regions used for colour. Order = index of the palette uniform. */
export const REGIONS = [
  { id: 'other', color: '#56607a' },
  { id: 'optic', color: '#3f7bff' },      // optic lobes: cool blue
  { id: 'visproj', color: '#62b7ff' },    // visual projection neurons: the bridge from the eyes to the centre
  { id: 'central', color: '#9467ff' },    // central brain: violet
  { id: 'sez', color: '#1fd6b4' },        // suboesophageal zone (taste, feeding, descending): teal
  { id: 'sensory', color: '#ff6f9c' },    // sensory neurons (smell, touch…): rose
  { id: 'mb', color: '#ffc23d' },         // mushroom body (learning centre): gold
  { id: 'endo', color: '#ff9be0' },       // hormone-releasing neurons
] as const;
export type RegionId = (typeof REGIONS)[number]['id'];

const S = 1 / 4200; // 0.1 µm → scene units (brain ≈ 2 units wide)
const HAZE = 2600;  // extra faint, large sprites in the same buffer → a soft volumetric "brain hull"

const VS = /* glsl */ `
attribute float aRegion;
attribute float aHeat;
attribute float aMB;
attribute float aFlag;
uniform vec3 uPal[8];
uniform float uSize;
uniform float uScale;
uniform float uFocus;
uniform float uRest;
varying vec3 vCol;
varying float vSoft;
const vec3 GOLD = vec3(1.0, 0.72, 0.18);
const vec3 GREEN = vec3(0.30, 1.0, 0.55);
const vec3 RED = vec3(1.0, 0.25, 0.32);
const vec3 VIOLET = vec3(0.78, 0.38, 1.0);
const vec3 GREY = vec3(0.62, 0.68, 0.8);
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vec3 base = uPal[int(aRegion + 0.5)];
  float flag = aFlag;
  vSoft = 0.0;
  if (flag > 8.5) { // haze sprite
    vCol = base * 0.022 * (1.0 - uFocus * 0.7);
    vSoft = 1.0;
    gl_PointSize = uSize * 9.0 * uScale / -mv.z;
    return;
  }
  float h = clamp(aHeat, 0.0, 1.0);
  float size = uSize;
  vec3 col = base * mix(uRest, uRest * 0.22, uFocus);
  float kind = floor(aMB + 0.0001);
  float amt = aMB - kind;
  if (kind > 0.5) {
    vec3 mc = kind < 1.5 ? GOLD : kind < 2.5 ? GREEN : kind < 3.5 ? RED : kind < 4.5 ? GOLD : kind < 5.5 ? VIOLET : GREY;
    col = mix(col, mc * (0.6 + 1.6 * amt), clamp(0.35 + amt, 0.0, 1.0));
    size *= 1.0 + amt * 1.6;
  }
  if (flag > 0.5 && flag < 1.5) { col = max(col, base * 0.75 + 0.06); size *= 1.7; }               // legend highlight
  else if (flag > 1.5 && flag < 2.5) { col = vec3(1.4, 1.15, 0.5); size *= 5.0; }                  // selected
  else if (flag > 2.5 && flag < 3.5) { col = mix(col, vec3(0.35, 1.0, 0.55), 0.7); size *= 1.9; }   // opto: activated
  else if (flag > 3.5 && flag < 4.5) { col = vec3(0.55, 0.08, 0.12); size *= 1.5; }                // opto: silenced
  // a spike: white-hot, HDR (> 1) so only spikes feed the bloom
  vec3 hot = mix(base * 1.8 + 0.35, vec3(2.3, 2.15, 1.9), smoothstep(0.3, 1.0, h));
  col = mix(col, hot, h);
  size *= 1.0 + h * 2.4;
  vCol = col;
  gl_PointSize = max(1.0, size * uScale / -mv.z);
}`;

const FS = /* glsl */ `
varying vec3 vCol;
varying float vSoft;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r2 = dot(d, d) * 4.0;
  if (r2 > 1.0) discard;
  float a = vSoft > 0.5 ? (1.0 - r2) * (1.0 - r2) : exp(-r2 * 3.2);
  gl_FragColor = vec4(vCol * a, 1.0);
}`;

export interface BrainStats { uploadMs: number; decayMs: number; active: number }

export class BrainView {
  readonly N: number;
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.05, 50);
  readonly controls: OrbitControls;
  private composer: EffectComposer;
  private bloom: UnrealBloomPass;
  private geo = new THREE.BufferGeometry();
  private mat: THREE.ShaderMaterial;
  private points: THREE.Points;
  readonly pos: Float32Array;
  readonly region: Uint8Array;
  private heat: Float32Array;
  private mbA: Float32Array;
  private flag: Float32Array;
  private heatAttr: THREE.BufferAttribute;
  private mbAttr: THREE.BufferAttribute;
  private flagAttr: THREE.BufferAttribute;
  /** neurons with heat > 0: decay only those (O(active) instead of O(N)) */
  private act: Int32Array;
  private actN = 0;
  private inAct: Uint8Array;
  private mbDirty = false;
  private heatDirty = true;
  private mbTouched: Int32Array;
  private mbTouchedN = 0;
  /** DAN → MBON targets (local indices), for lighting dopamine cells from the per-compartment DA level */
  private danTargets: Int32Array[];
  private highlight: number[] | null = null;
  private opto: { on: number[]; off: number[] } = { on: [], off: [] };
  selected = -1;
  private lastInteract = -1e9;
  private useBloom = true;
  private heatMax = 1; // Calm lights caps spike heat so nothing goes white-hot
  private calm = false;
  /** U17 Calm lights: bloom off, spike heat capped, no auto-rotate drift. */
  setCalm(on: boolean) { this.calm = on; this.heatMax = on ? CALM_HEAT_CAP : 1; this.controls.autoRotate = !on; this.applyRest(); this.w = 0; }
  // without bloom (low quality or Calm lights) the cloud needs a little more resting light to read as a brain
  private applyRest() { this.mat.uniforms.uRest.value = this.useBloom && !this.calm ? 0.2 : 0.3; }
  private w = 0;
  private h = 0;
  private pr = 1;
  private inset = 0;
  /** centre and half extents of the point cloud (scene units) */
  private ctr = new THREE.Vector3();
  private half = new THREE.Vector3();
  stats: BrainStats = { uploadMs: 0, decayMs: 0, active: 0 };
  onPick: ((i: number) => void) | null = null;
  private disposed = false;
  private readonly onDown: (e: PointerEvent) => void;
  private readonly onUp: (e: PointerEvent) => void;

  constructor(readonly canvas: HTMLCanvasElement, readonly neurons: NeuronTable, readonly mb: MBData) {
    const N = (this.N = neurons.N);
    const M = N + HAZE;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    this.renderer.setClearColor(0x03050c, 1);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    // ---- per-neuron attributes
    const pos = (this.pos = new Float32Array(M * 3));
    for (let i = 0; i < N; i++) {
      pos[i * 3] = neurons.pos[i * 3] * S;
      pos[i * 3 + 1] = -neurons.pos[i * 3 + 1] * S;
      pos[i * 3 + 2] = -neurons.pos[i * 3 + 2] * S;
    }
    {
      let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
      for (let i = 0; i < N; i++) {
        const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      this.ctr.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
      this.half.set((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2);
    }
    const region = (this.region = classifyRegions(neurons, mb));
    const regF = new Float32Array(M);
    for (let i = 0; i < N; i++) regF[i] = region[i];
    // haze: random neurons, jittered, drawn huge and faint (same draw call, flag 9)
    this.heat = new Float32Array(M);
    this.mbA = new Float32Array(M);
    this.flag = new Float32Array(M);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let k = 0; k < HAZE; k++) {
      const i = Math.floor(rnd() * N), j = N + k;
      pos[j * 3] = pos[i * 3] + (rnd() - 0.5) * 0.04;
      pos[j * 3 + 1] = pos[i * 3 + 1] + (rnd() - 0.5) * 0.04;
      pos[j * 3 + 2] = pos[i * 3 + 2] + (rnd() - 0.5) * 0.04;
      regF[j] = region[i];
      this.flag[j] = 9;
    }
    this.act = new Int32Array(N);
    this.inAct = new Uint8Array(N);
    this.mbTouched = new Int32Array(mb.kc.length + mb.mbon.length + mb.dan.length);
    const tl: number[][] = mb.dan.map(() => []);
    for (let i = 0; i < mb.dm.length; i += 3) tl[mb.dm[i]].push(mb.dm[i + 1]);
    this.danTargets = tl.map(l => Int32Array.from(l));

    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.geo.setAttribute('aRegion', new THREE.BufferAttribute(regF, 1));
    this.heatAttr = new THREE.BufferAttribute(this.heat, 1).setUsage(THREE.DynamicDrawUsage);
    this.mbAttr = new THREE.BufferAttribute(this.mbA, 1).setUsage(THREE.DynamicDrawUsage);
    this.flagAttr = new THREE.BufferAttribute(this.flag, 1).setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('aHeat', this.heatAttr);
    this.geo.setAttribute('aMB', this.mbAttr);
    this.geo.setAttribute('aFlag', this.flagAttr);
    this.geo.computeBoundingSphere();

    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS,
      uniforms: {
        uPal: { value: REGIONS.map(r => new THREE.Color(r.color)) },
        uSize: { value: 0.0042 }, uScale: { value: 400 }, uFocus: { value: 0 }, uRest: { value: 0.2 },
      },
      transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geo, this.mat);
    this.points.frustumCulled = false;
    this.scene.add(this.points);

    // ---- camera + controls: a 3/4 front view, slow auto-rotate
    this.camera.position.set(1.3, 0.6, 3.6);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.autoRotate = true;
    this.controls.autoRotateSpeed = 0.55;
    this.controls.minDistance = 0.7;
    this.controls.maxDistance = 7;
    this.controls.rotateSpeed = 0.7;
    this.controls.target.copy(this.ctr);
    this.camera.position.add(this.ctr);
    this.controls.addEventListener('start', () => { this.lastInteract = performance.now(); this.controls.autoRotate = false; });

    // ---- bloom
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.95, 0.55, 0.62);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());

    // ---- click to inspect (GPU-free picking: project on the CPU only when clicked)
    let down: { x: number; y: number } | null = null;
    this.onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    this.onUp = (e: PointerEvent) => {
      if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 5 && e.button === 0) {
        const i = this.pick(e.clientX, e.clientY);
        this.onPick?.(i);
      }
      down = null;
    };
    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
  }

  // ------------------------------------------------------------------ input from the brain
  /** Global neuron indices that spiked since the last frame. */
  spikes(list: Uint32Array) {
    const h = this.heat, inA = this.inAct, act = this.act, N = this.N;
    for (let s = 0; s < list.length; s++) {
      const i = list[s];
      if (i >= N) continue;
      h[i] = this.heatMax;
      this.heatDirty = true;
      if (!inA[i]) { inA[i] = 1; act[this.actN++] = i; }
    }
  }

  /** Overlay the learning centre on the same points: active KCs (gold), MBON output (green = approach, red = avoid), DAN (gold PAM / violet PPL1). */
  setMB(f: MBFrame, valence: Float32Array, reinforce: { pam: number; ppl1: number }) {
    const a = this.mbA, mb = this.mb, t = this.mbTouched;
    for (let k = 0; k < this.mbTouchedN; k++) a[t[k]] = 0;
    let n = 0;
    for (let k = 0; k < f.kcActive.length; k++) {
      const g = mb.kc[f.kcActive[k]];
      if (g === undefined) continue;
      a[g] = 1.75; t[n++] = g;
    }
    for (let m = 0; m < mb.mbon.length && m < f.mbon.length; m++) {
      const g = mb.mbon[m], y = Math.min(0.99, f.mbon[m] * 0.8);
      if (y < 0.02) continue;
      a[g] = (valence[m] < 0 ? 3 : valence[m] > 0 ? 2 : 6) + y; t[n++] = g; // unclassified MBONs: neutral grey
    }
    // dopamine cells glow with the DA level of the compartments they feed (from the learning model). PPL1 is NOT driven
    // in the spiking model (it destabilises it), so this is the only way punishment shows in the brain; PAM also spikes.
    for (let d = 0; d < mb.dan.length; d++) {
      const c = mb.danCluster[d];
      let r = 0;
      const tg = this.danTargets[d];
      for (let q = 0; q < tg.length; q++) r = Math.max(r, f.da[tg[q]] ?? 0);
      if (!tg.length) r = c === 0 ? reinforce.pam : reinforce.ppl1;
      if (r < 0.02) continue;
      const g = mb.dan[d];
      a[g] = (c === 0 ? 4 : 5) + Math.min(0.99, r); t[n++] = g;
    }
    this.mbTouchedN = n;
    this.mbDirty = true;
  }

  /** Highlight a group (legend hover); everything else dims. null = off. */
  setHighlight(idx: number[] | null) {
    this.highlight = idx;
    this.mat.uniforms.uFocus.value = idx ? 1 : 0;
    this.rebuildFlags();
  }
  setOpto(on: number[], off: number[]) { this.opto = { on, off }; this.rebuildFlags(); }
  select(i: number) { this.selected = i; this.rebuildFlags(); }

  private rebuildFlags() {
    const f = this.flag, N = this.N;
    f.fill(0, 0, N);
    if (this.highlight) for (const i of this.highlight) f[i] = 1;
    for (const i of this.opto.on) f[i] = 3;
    for (const i of this.opto.off) f[i] = 4;
    if (this.selected >= 0 && this.selected < N) f[this.selected] = 2;
    this.flagAttr.needsUpdate = true;
  }

  clearHeat() {
    for (let k = 0; k < this.actN; k++) { this.heat[this.act[k]] = 0; this.inAct[this.act[k]] = 0; }
    this.actN = 0;
    this.heatAttr.needsUpdate = true;
  }

  /** Focus the camera on a neuron (used by the inspector). */
  focusOn(i: number) {
    if (i < 0) return;
    this.controls.target.set(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
  }
  resetCamera() { this.controls.target.copy(this.ctr); this.camera.position.set(1.3, 0.6, 3.6).add(this.ctr); this.controls.autoRotate = !this.calm; this.w = 0; }

  /** Distance at which the whole cloud fits the free part of the panel (right of the legend), keeping the view direction. */
  private fit(w: number, h: number) {
    const freeAspect = Math.max(0.3, (w - this.inset) / Math.max(1, h));
    const t = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const hx = Math.hypot(this.half.x, this.half.z * 0.35); // a little room for the auto-rotation
    // the cloud is rounded, not a box: half the depth is enough for the near side
    const dv = this.half.y / t + this.half.z * 0.5;
    const dh = hx / (t * freeAspect) + this.half.z * 0.5;
    const d = Math.max(dv, dh) * 1.04;
    const dir = this.camera.position.clone().sub(this.controls.target);
    if (dir.lengthSq() < 1e-6) dir.set(0.33, 0.15, 0.93);
    this.camera.position.copy(this.controls.target).addScaledVector(dir.normalize(), d);
    this.controls.maxDistance = Math.max(7, d * 2);
  }

  // ------------------------------------------------------------------ picking
  pick(clientX: number, clientY: number): number {
    const r = this.canvas.getBoundingClientRect();
    const mx = ((clientX - r.left) / r.width) * 2 - 1, my = -(((clientY - r.top) / r.height) * 2 - 1);
    this.camera.updateMatrixWorld();
    const M = new THREE.Matrix4().multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(this.points.matrixWorld).elements;
    const p = this.pos, h = this.heat, N = this.N;
    const tol = (12 / r.width) * 2;
    let best = -1, bestScore = Infinity;
    for (let i = 0; i < N; i++) {
      const x = p[i * 3], y = p[i * 3 + 1], z = p[i * 3 + 2];
      const cw = M[3] * x + M[7] * y + M[11] * z + M[15];
      if (cw <= 0) continue;
      const dx = (M[0] * x + M[4] * y + M[8] * z + M[12]) / cw - mx;
      if (dx > tol || dx < -tol) continue;
      const dy = (M[1] * x + M[5] * y + M[9] * z + M[13]) / cw - my;
      if (dy > tol || dy < -tol) continue;
      const d = Math.hypot(dx, dy * (r.height / r.width));
      // prefer active, highlighted and close-to-camera neurons
      const score = d - h[i] * tol * 0.8 - (this.flag[i] === 1 ? tol * 0.5 : 0) + cw * 0.002;
      if (score < bestScore) { bestScore = score; best = i; }
    }
    return best;
  }

  // ------------------------------------------------------------------ quality
  setQuality(q: 'high' | 'low') {
    this.useBloom = q === 'high';
    // without bloom the cloud needs a little more resting light to read as a brain
    this.applyRest();
    this.pr = q === 'high' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    this.w = 0; // force resize
  }

  /** Keep the brain centred in the part of the panel that is not covered by the legend (px from the left). */
  setInset(px: number) { if (px !== this.inset) { this.inset = px; this.w = 0; } }

  private resize() {
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (!this.pr) this.pr = Math.min(window.devicePixelRatio || 1, 2);
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h;
    if (this.inset > 0 && w > this.inset + 120) this.camera.setViewOffset(w, h, -this.inset / 2, 0, w, h);
    else this.camera.clearViewOffset();
    this.fit(w, h);
    this.renderer.setPixelRatio(this.pr);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(this.pr);
    this.composer.setSize(w, h);
    this.bloom.resolution.set(Math.max(64, w / 2), Math.max(64, h / 2));
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    // three's size attenuation: scale = drawing-buffer height / 2, normalised to a 900 px-high window
    const dbh = h * this.pr;
    this.mat.uniforms.uScale.value = dbh / 2;
    this.mat.uniforms.uSize.value = 0.0042 * (0.65 + 0.35 * Math.min(1.6, 700 / Math.max(300, h)));
  }

  // ------------------------------------------------------------------ frame
  render(dtMs: number) {
    if (this.disposed) return;
    this.resize();
    if (!this.calm && !this.controls.autoRotate && performance.now() - this.lastInteract > 6000) this.controls.autoRotate = true;
    this.controls.update(dtMs / 1000);

    // spike heat decays white-hot → base colour in ~250 ms (τ = 110 ms → 10 % left at 250 ms)
    const t0 = performance.now();
    const k = Math.exp(-dtMs / 110), h = this.heat, act = this.act, inA = this.inAct;
    let n = this.actN;
    for (let q = 0; q < n; ) {
      const i = act[q], v = h[i] * k;
      if (v < 0.01) { h[i] = 0; inA[i] = 0; act[q] = act[--n]; } else { h[i] = v; q++; }
    }
    // upload the 555 KB heat buffer only when something is lit or just went dark (nothing to send when the brain is quiet)
    if (this.actN > 0) this.heatDirty = true;
    this.actN = n;
    const t1 = performance.now();
    if (this.heatDirty) { this.heatAttr.needsUpdate = true; this.heatDirty = false; }
    if (this.mbDirty) { this.mbAttr.needsUpdate = true; this.mbDirty = false; }
    if (this.useBloom && !this.calm) this.composer.render(dtMs / 1000);
    else this.renderer.render(this.scene, this.camera);
    const t2 = performance.now();
    this.stats.decayMs = this.stats.decayMs * 0.9 + (t1 - t0) * 0.1;
    this.stats.uploadMs = this.stats.uploadMs * 0.9 + (t2 - t1) * 0.1;
    this.stats.active = n;
  }

  dispose() {
    this.disposed = true;
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    this.controls.dispose();
    this.geo.dispose();
    this.mat.dispose();
    this.composer.dispose();
    this.bloom.dispose();
    this.renderer.dispose();
  }
}

/** Region per neuron from the FlyWire annotations (+ the mushroom-body sets from mb.json, + position for the SEZ). */
export function classifyRegions(n: NeuronTable, mb: MBData): Uint8Array {
  const sc = n.meta.superClasses, cc = n.meta.cellClasses;
  const R = (id: RegionId) => REGIONS.findIndex(r => r.id === id);
  const bySuper = new Uint8Array(sc.length);
  sc.forEach((name, i) => {
    bySuper[i] = name === 'optic' || name === 'visual_centrifugal' ? R('optic')
      : name === 'visual_projection' ? R('visproj')
      : name === 'central' ? R('central')
      : name === 'sensory' ? R('sensory')
      : name === 'ascending' || name === 'descending' || name === 'motor' || name === 'sensory_ascending' ? R('sez')
      : name === 'endocrine' ? R('endo') : R('other');
  });
  const isMBClass = new Uint8Array(cc.length);
  cc.forEach((name, i) => { if (name === 'Kenyon_Cell' || name === 'MBON' || name === 'MBIN') isMBClass[i] = 1; });
  const gust = cc.indexOf('gustatory');
  const out = new Uint8Array(n.N);
  const central = R('central'), sez = R('sez'), sensory = R('sensory'), mbR = R('mb');
  for (let i = 0; i < n.N; i++) {
    let r = bySuper[n.superClass[i]];
    // SEZ: the ventral, medial part of the central brain (y is ventral in FlyWire, 0.1 µm, centred)
    const y = n.pos[i * 3 + 1], x = n.pos[i * 3];
    if ((r === central || r === sensory) && y > 380 && Math.abs(x) < 1250) r = sez;
    if (n.cellClass[i] === gust) r = sez;
    if (isMBClass[n.cellClass[i]]) r = mbR;
    out[i] = r;
  }
  for (const list of [mb.kc, mb.mbon, mb.dan, mb.apl]) for (const g of list) out[g] = mbR;
  return out;
}
