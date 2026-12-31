import { generalFlashLimiter } from '../../shared/calm';
import { isCalm } from './calm';
import { applyShoreMood, shoreMood } from './shore';
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { DAY_SECONDS, sunElevation, VOLCANO, ICE } from '../../shared/config';
import { Weather } from '../../shared/protocol';
import { onNova } from '../../shared/planets';
import { PRESETS, type Engine, type Preset } from './engine';
import { sfx } from './audio';
import { GIANT_POS, GIANT_RADIUS, giantDir, giantLitFraction, ringNormal, sunDirection } from '../../shared/sky';

const C = (h: number) => new THREE.Color(h);
const FOG_DAY = C(0xdcd8d0), FOG_SET = C(0xf0b982), FOG_NIGHT = C(0x0a0f22), FOG_RAIN = C(0x7d8899);
const HEMI_SKY_DAY = C(0xbcd8ff), HEMI_SKY_NIGHT = C(0x4a62a8), HEMI_GND_DAY = C(0x4a4038), HEMI_GND_NIGHT = C(0x242a46);
const FOG_SMOKE = C(0x5a4642), FOG_FROST = C(0x9db8d8), FOG_NOVA = C(0xc48aa8), HEMI_NOVA = C(0xffb0d0);
/** 🌱 dust over sleeping land (registry land-dust-sky): butterscotch, like the day sky of Mars */
const FOG_DUST = C(0xd9a878), DUST_ZEN = new THREE.Color().setRGB(1.02, 0.7, 0.36), DUST_HOR = new THREE.Color().setRGB(1.26, 1.01, 0.63); // after tone mapping: about #D2B08C and #E8D2B0
const SUN_DAY = C(0xfff2df), SUN_SET = C(0xffa060), MOON = C(0x9fb6ff);

/**
 * Rain sky. `mix` = how much of the painted gradient covers the physical sky, `cap` = the brightest the physical sky may be (HDR).
 * The hazy physical sky of a rainy day is so bright that the bloom of Medium and High turned the whole picture white. Clear sky (r = 0): as before, no cap.
 */
export const rainSky = (r: number, clearMix: number) => ({ mix: clearMix + (0.85 - clearMix) * r, cap: 0.9 / Math.max(r * r, 1e-5) });

/**
 * Procedural outdoor environment (VS-04): a gradient sky dome run through PMREM, rebuilt about every 4 s of game time as
 * the colours move (64 px faces, a few ms). Stands in for a CC0 HDRI: none could be fetched and verified (see PROVENANCE).
 */
class SkyEnv {
  private pmrem: THREE.PMREMGenerator;
  private scene = new THREE.Scene();
  private mat: THREE.ShaderMaterial;
  private target: THREE.WebGLRenderTarget | null = null;
  private key = -1;
  private zen = new THREE.Color(); private hor = new THREE.Color(); private gnd = new THREE.Color();
  constructor(private engine: Engine) {
    this.pmrem = new THREE.PMREMGenerator(engine.renderer);
    this.mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: { zen: { value: this.zen }, hor: { value: this.hor }, gnd: { value: this.gnd }, sun: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(1, 0.9, 0.7) } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 zen; uniform vec3 hor; uniform vec3 gnd; uniform vec3 sun; uniform vec3 sunCol; varying vec3 vP;
        void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(hor, zen, pow(h, 0.55)) : mix(hor, gnd, smoothstep(0.0, 0.35, -h));
          c += sunCol * pow(max(dot(vP, sun), 0.0), 24.0) * 0.6; gl_FragColor = vec4(c, 1.0); }`,
    });
    this.scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 24, 16), this.mat));
  }
  update(phase: number, e: number) {
    const key = Math.round(phase * 120);
    if (key === this.key) return;
    this.key = key;
    const t = (a: number, b: number, x: number) => THREE.MathUtils.smoothstep(x, a, b);
    // night -> sunset around the horizon, sunset -> noon as the sun climbs
    const toSet = t(-0.2, 0.0, e), toNoon = t(0.05, 0.5, e);
    this.zen.copy(ENV_NIGHT[0]).lerp(ENV_SET[0], toSet).lerp(ENV_NOON[0], toNoon);
    this.hor.copy(ENV_NIGHT[1]).lerp(ENV_SET[1], toSet).lerp(ENV_NOON[1], toNoon);
    this.gnd.copy(GND_NIGHT).lerp(GND_DAY, t(-0.2, 0.3, e));
    const s = sunDirection(phase);
    (this.mat.uniforms.sun.value as THREE.Vector3).set(s[0], Math.max(s[1], 0.02), s[2]).normalize();
    (this.mat.uniforms.sunCol.value as THREE.Color).set(0xfff0d0).multiplyScalar(t(-0.05, 0.1, e));
    const prev = this.target;
    this.target = this.pmrem.fromScene(this.scene, 0, 0.1, 100, { size: 64 });
    this.engine.scene.environment = this.target.texture;
    prev?.dispose();
  }
}

/** Sky colours for the image-based light: [zenith, horizon] per time of day (STYLE_LOCK palette) and the ground bounce. */
const ENV_NOON = [C(0x8db9de), C(0xe8d9cc)], ENV_SET = [C(0x3c5a97), C(0xf7c27a)], ENV_NIGHT = [C(0x0a1230), C(0x2a2e55)];
const GND_DAY = C(0x8a5a46), GND_NIGHT = C(0x14121c);

/** Day/night cycle, sky, weather, rain and lightning. */
export class Env {
  phase = 0.05;
  weather = Weather.Clear;
  private phaseAt = 0;           // performance.now() when phase was set
  sky: Sky;
  private stars: THREE.Points;
  private nightDome: THREE.Mesh;
  /** 🪐 Nova's pink-amber sky tint (a dome over the normal sky) */
  private novaDome: THREE.Mesh;
  private planets = new THREE.Group();
  /** the giant and its ring (fixed in the sky) and the sun vector their shader reads */
  giant!: THREE.Mesh;
  ring!: THREE.Mesh;
  private bodySun!: THREE.Vector3;
  private skyEnv: SkyEnv;
  /** lit fraction of the giant's disc, 0..1 (S13) */
  giantLit = 0;
  private rain: THREE.LineSegments;
  private rainAmount = 0;
  private lockZen = new THREE.Color(); private lockHor = new THREE.Color();
  private rainZen = new THREE.Color(); private rainHor = new THREE.Color();
  lightDir = new THREE.Vector3(0, 1, 0);
  /** dust in the air over sleeping land, 0..1 (set by livingLand.ts) */
  dust = 0;
  /** 🌗 the look of the other side (null while the switch is off) */
  glow: import('./glowside').GlowView | null = null;
  dayFactor = 1;                 // 1 = full day, 0 = night
  private lightning = 0;
  private readonly boltFlash = generalFlashLimiter();
  private nextBolt = 0;
  lamp = new THREE.PointLight(0xffe8c8, 0, 22, 1.6);
  private lampMats: THREE.MeshStandardMaterial[] = [];

  constructor(private engine: Engine) {
    const scene = engine.scene;
    this.skyEnv = new SkyEnv(engine);
    this.sky = new Sky();
    this.sky.scale.setScalar(3000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.0004; u.mieDirectionalG.value = 0.6; // the noon sun now stands over the giant: keep its forward glare small
    u.cloudCoverage.value = 0.45; u.cloudDensity.value = 0.5; u.cloudScale.value = 0.00025;
    // keep the sky out of the bloom: scale its brightness down a little
    (u as any).skyScale = { value: 0.27 };
    // STYLE_LOCK noon gradient (zenith #8DB9DE, warm horizon #E8D9CC) is blended in by day, so the horizon is not a white wall; sunset and night keep the physical sky
    (u as any).lockMix = { value: 0 };
    (u as any).lockZen = { value: this.lockZen }; (u as any).lockHor = { value: this.lockHor };
    (u as any).skyCap = { value: 1e5 }; // rainSky()
    this.sky.material.fragmentShader = 'uniform float skyScale; uniform float skyCap; uniform float lockMix; uniform vec3 lockZen; uniform vec3 lockHor;\n' + this.sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'vec3 lockC = mix(lockHor, lockZen, pow(clamp(normalize(vWorldPosition - cameraPosition).y, 0.0, 1.0), 0.5)); gl_FragColor = vec4( mix(min(texColor * skyScale, vec3(skyCap)), lockC * 0.8, lockMix), 1.0 );');
    scene.add(this.sky);
    // night sky glow: deep blue gradient added on top of the (black) night sky
    this.nightDome = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, transparent: true, fog: false, blending: THREE.AdditiveBlending,
      uniforms: { k: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform float k; varying vec3 vP; void main(){ float h = max(vP.y, 0.0);
        vec3 c = mix(vec3(0.07, 0.10, 0.24), vec3(0.01, 0.015, 0.06), pow(h, 0.5)); gl_FragColor = vec4(c * k, 1.0); }`,
    }));
    this.nightDome.renderOrder = -9;
    scene.add(this.nightDome);
    this.novaDome = new THREE.Mesh(new THREE.SphereGeometry(1490, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, transparent: true, fog: false,
      uniforms: { k: { value: 0 } },
      vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
      fragmentShader: `uniform float k; varying vec3 vP; void main(){ float h = max(vP.y, 0.0);
        vec3 c = mix(vec3(0.95, 0.62, 0.55), vec3(0.55, 0.30, 0.62), pow(h, 0.6)); gl_FragColor = vec4(c, k * mix(0.75, 0.55, h)); }`,
    }));
    this.novaDome.renderOrder = -8; this.novaDome.visible = false;
    scene.add(this.novaDome);

    // stars
    const n = 2500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection(); v.y = Math.abs(v.y) * 0.9 + 0.05; v.normalize().multiplyScalar(1800);
      pos.set([v.x, v.y, v.z], i * 3);
      const c = new THREE.Color().setHSL(0.55 + Math.random() * 0.15, 0.4, 0.75 + Math.random() * 0.25);
      col.set([c.r, c.g, c.b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.renderOrder = -5;
    scene.add(this.stars);

    // the giant (ringed), fixed in the sky (S13). Sky bodies are lit by the scene sun, never painted: one shader, one sun vector.
    const sunU = { value: new THREE.Vector3(0, 1, 0) };
    this.bodySun = sunU.value;
    const body = (r: number, color: number, earth: number) => new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.ShaderMaterial({
      fog: false, uniforms: { sunDir: sunU, tint: { value: new THREE.Color(color) }, earth: { value: earth } },
      vertexShader: `varying vec3 vN; void main(){ vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform vec3 sunDir; uniform vec3 tint; uniform float earth; varying vec3 vN;
        void main(){ float d = dot(normalize(vN), sunDir); float l = smoothstep(-0.02, 0.1, d) * (0.5 + 0.5 * clamp(d, 0.0, 1.0)); gl_FragColor = vec4(tint * (earth + (1.0 - earth) * l) * 1.6, 1.0); }`,
    }));
    const planet = body(GIANT_RADIUS, 0xd9b4cc, 0.12);
    planet.position.set(...GIANT_POS);
    this.giant = planet;
    const ringGeo = new THREE.RingGeometry(150, 250, 128, 1);
    const p = ringGeo.attributes.position, uv = ringGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 150) / 100, 0.5);
    const rc = document.createElement('canvas'); rc.width = 512; rc.height = 4;
    const rx = rc.getContext('2d')!; const gr = rx.createLinearGradient(0, 0, 512, 0);
    [[0, 'rgba(255,255,255,0)'], [0.15, 'rgba(230,200,230,0.55)'], [0.3, 'rgba(160,140,200,0.15)'], [0.45, 'rgba(240,220,200,0.7)'], [0.62, 'rgba(180,150,200,0.25)'], [0.8, 'rgba(230,210,230,0.5)'], [1, 'rgba(255,255,255,0)']]
      .forEach(([o, c]) => gr.addColorStop(o as number, c as string));
    rx.fillStyle = gr; rx.fillRect(0, 0, 512, 4);
    const ringTex = new THREE.CanvasTexture(rc); ringTex.colorSpace = THREE.SRGBColorSpace;
    const ring = new THREE.Mesh(ringGeo, new THREE.ShaderMaterial({
      transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false,
      uniforms: { map: { value: ringTex }, sunDir: sunU },
      vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0)); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 sunDir; varying vec2 vUv; varying vec3 vN;
        void main(){ vec4 c = texture2D(map, vUv); float l = 0.12 + 0.88 * smoothstep(0.0, 0.35, abs(dot(vN, sunDir))); gl_FragColor = vec4(c.rgb * l * 1.6, min(1.0, c.a * 1.5)); }`,
    }));
    ring.position.copy(planet.position);
    // ring plane seen 20 degrees open, fixed (simplification: really it rocks, S13)
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...ringNormal()));
    this.ring = ring;
    const moon1 = body(28, 0xdfe8f0, 0.05); moon1.position.set(700, 420, -600);
    const moon2 = body(16, 0xe8c9a0, 0.05); moon2.position.set(820, 300, -380);
    this.planets.add(planet, ring, moon1, moon2);
    scene.add(this.planets);

    // rain streaks (moved with the camera)
    const rn = 3000, rp = new Float32Array(rn * 6);
    for (let i = 0; i < rn; i++) {
      const x = (Math.random() - 0.5) * 70, y = Math.random() * 40, z = (Math.random() - 0.5) * 70;
      rp.set([x, y, z, x + 0.08, y - 0.9, z + 0.04], i * 6);
    }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
    this.rain = new THREE.LineSegments(rg, new THREE.LineBasicMaterial({ color: 0xaac4e8, transparent: true, opacity: 0.45, depthWrite: false }));
    this.rain.frustumCulled = false; this.rain.visible = false;
    scene.add(this.rain);
    engine.onPreset.push((pr: Preset) => this.rain.geometry.setDrawRange(0, PRESETS[pr].rain * 2));

    scene.add(this.lamp);
  }

  /** Lamps on the plaza etc. that glow brighter at night. */
  registerLamp(m: THREE.MeshStandardMaterial) { this.lampMats.push(m); }
  private nightFill: THREE.MeshStandardMaterial[] = [];
  /** A cheap night rim for a dark metal prop (no light, no draw call): a soft blue emissive that fades out by day. */
  registerNightFill(m: THREE.MeshStandardMaterial) { m.emissive.set(0x5a78b8); m.emissiveIntensity = 0; this.nightFill.push(m); }
  /** For mergeStatic: lamp materials merge only with lamps, and a dropped duplicate leaves the list. */
  readonly lamps = {
    has: (m: THREE.Material) => this.lampMats.includes(m as THREE.MeshStandardMaterial) || this.nightFill.includes(m as THREE.MeshStandardMaterial),
    drop: (m: THREE.Material) => { this.lampMats = this.lampMats.filter(x => x !== m); this.nightFill = this.nightFill.filter(x => x !== m); },
  };

  set(phase: number, weather: Weather) {
    this.phase = phase; this.phaseAt = performance.now();
    if (weather !== this.weather && weather !== Weather.Clear) sfx.thunder(0.4);
    this.weather = weather;
  }

  /** For tests and the credits: where the giant is, how it is lit, how its ring leans, which environment feeds the light. */
  skyState() {
    const q = this.ring.quaternion;
    return { giant: this.giant.position.toArray(), ringQuat: [q.x, q.y, q.z, q.w], ringNormal: new THREE.Vector3(0, 0, 1).applyQuaternion(q).toArray(), lit: this.giantLit, envSource: 'procedural-pmrem', tone: "x" };
  }

  get isNight() { return this.dayFactor < 0.25; }
  frozen = false;
  get current() { return this.frozen ? this.phase : (this.phase + (performance.now() - this.phaseAt) / 1000 / DAY_SECONDS) % 1; }

  update(dt: number, cam: THREE.Camera, focus: THREE.Vector3) {
    const phase = this.current;
    const e = sunElevation(phase);
    const sunDir = new THREE.Vector3(...sunDirection(phase));
    this.bodySun.copy(sunDir);
    this.giantLit = giantLitFraction(phase);
    this.sky.material.uniforms.sunPosition.value.copy(sunDir);
    const day = THREE.MathUtils.smoothstep(e, -0.18, 0.22);
    const set = 1 - Math.min(1, Math.abs(e) / 0.3); // 1 near sunrise/sunset
    this.dayFactor = day;
    const wet = this.weather === Weather.Clear ? 0 : 1;
    this.rainAmount += ((wet ? 1 : 0) - this.rainAmount) * Math.min(1, dt * 0.4);
    const r = this.rainAmount * (1 - (this.glow?.wave.k ?? 0)); // 🌗 no rain on the other side

    // light: sun by day, moon by night
    const sun = this.engine.sun;
    if (e > -0.05) { this.lightDir.copy(sunDir); sun.color.copy(SUN_DAY).lerp(SUN_SET, set * 0.85); sun.intensity = 2.5 * THREE.MathUtils.smoothstep(e, -0.05, 0.15) * (1 - r * 0.6); }
    else { // night key = giant-shine: from the giant's direction, scaled by how much of it is lit (STYLE_LOCK sky bodies)
      this.lightDir.set(...giantDir()); sun.color.copy(MOON); sun.intensity = 0.95 * this.giantLit * (1 - day) * (1 - r * 0.5); }
    const hemi = this.engine.hemi;
    hemi.color.copy(HEMI_SKY_NIGHT).lerp(HEMI_SKY_DAY, day);
    hemi.groundColor.copy(HEMI_GND_NIGHT).lerp(HEMI_GND_DAY, day);
    hemi.intensity = (1.6 - 1.15 * day) * (1 - r * 0.2);
    this.skyEnv.update(phase, e);
    this.engine.scene.environmentIntensity = 0.5 + 0.3 * day;

    // fog & sky
    const fog = this.engine.scene.fog as THREE.Fog;
    fog.color.copy(FOG_NIGHT).lerp(FOG_DAY, day).lerp(FOG_SET, set * 0.55 * day + set * 0.3 * (1 - day)).lerp(FOG_RAIN, r * 0.65 * Math.max(0.3, day));
    // zone moods: smoky near the volcano, crisp blue-grey in the Ice Caves
    const kV = 1 - THREE.MathUtils.smoothstep(Math.hypot(focus.x - VOLCANO.x, focus.z - VOLCANO.z), VOLCANO.r * 0.6, VOLCANO.r * 1.25);
    const kI = 1 - THREE.MathUtils.smoothstep(Math.hypot(focus.x - ICE.x, focus.z - ICE.z), ICE.r * 0.6, ICE.r * 1.25);
    fog.color.lerp(FOG_SMOKE, kV * 0.55 * Math.max(0.35, day)).lerp(FOG_FROST, kI * 0.6 * day);
    const dst = this.dust * (1 - r * 0.7) * (1 - kV) * (1 - kI); // rain washes most of it out
    fog.color.lerp(FOG_DUST, dst * 0.6 * Math.max(0.12, day));
    // 🪐 Nova: a pink-amber alien sky
    const kN = onNova(focus.x) ? 1 : 0;
    fog.color.lerp(FOG_NOVA, kN * 0.6 * Math.max(0.35, day)); hemi.color.lerp(HEMI_NOVA, kN * 0.45 * day);
    const far = PRESETS[this.engine.preset].far;
    fog.far = far * (1 - r * 0.35) * (1 - kV * 0.15) * (1 - dst * 0.12); fog.near = fog.far * (0.66 - r * 0.4 + kI * 0.15);
    this.engine.renderer.toneMappingExposure = 0.55 + 0.3 * day;
    const sw = 1 - THREE.MathUtils.smoothstep(e, 0.1, 0.5); // 1 when the sun is low: gold horizon
    const rs = rainSky(r, (0.8 + 0.15 * dst) * day), su = this.sky.material.uniforms as any;
    su.lockMix.value = kN ? 0 : rs.mix; su.skyCap.value = rs.cap;
    this.lockZen.copy(ENV_NOON[0]).lerp(ENV_SET[0], sw); this.lockHor.copy(ENV_NOON[1]).lerp(ENV_SET[1], sw);
    this.lockZen.lerp(DUST_ZEN, dst * 0.95 * (1 - sw * 0.6)); this.lockHor.lerp(DUST_HOR, dst * 0.95 * (1 - sw * 0.6));
    this.lockZen.lerp(this.rainZen.copy(FOG_RAIN).multiplyScalar(day), r); this.lockHor.lerp(this.rainHor.copy(fog.color).multiplyScalar(day), r); // grey rain clouds down to the fog colour, dark at night
    this.sky.material.uniforms.rayleigh.value = kN ? 0.45 : 1.6 + r * 2;
    this.sky.material.uniforms.time.value = performance.now() / 1000;
    this.sky.material.uniforms.cloudCoverage.value = 0.45 + r * 0.45;
    this.sky.material.uniforms.cloudDensity.value = 0.5 + r * 0.4;
    this.sky.material.uniforms.turbidity.value = kN ? 16 : 6 + r * 10;
    (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - day * 1.6) * (1 - r * 0.85);
    this.stars.position.copy(cam.position);
    this.sky.position.copy(cam.position);
    this.nightDome.position.copy(cam.position);
    this.novaDome.position.copy(cam.position); this.novaDome.visible = kN > 0;
    (this.novaDome.material as THREE.ShaderMaterial).uniforms.k.value = kN * (0.35 + 0.65 * day);
    (this.nightDome.material as THREE.ShaderMaterial).uniforms.k.value = 1 - day;

    applyShoreMood(shoreMood(focus.x, focus.z), day, fog, hemi); // 🐚 Tide Shore: bright air, pale sea haze (nothing with the switch off)

    this.glow?.mood(day, fog); // 🌗 the other side: its own fog and light colours

    // rain follows the camera
    this.rain.visible = r > 0.03;
    if (this.rain.visible) {
      this.rain.position.set(focus.x, focus.y - 8, focus.z);
      const pos = this.rain.geometry.attributes.position as THREE.BufferAttribute;
      const arr = pos.array as Float32Array; const fall = dt * 32;
      for (let i = 0; i < arr.length; i += 6) {
        arr[i + 1] -= fall; arr[i + 4] -= fall;
        if (arr[i + 4] < 0) { arr[i + 1] += 40; arr[i + 4] += 40; }
      }
      pos.needsUpdate = true;
      (this.rain.material as THREE.LineBasicMaterial).opacity = 0.35 * r * (0.5 + day * 0.5);
    }
    // lightning in storms
    if (this.weather === Weather.Storm && !this.glow?.wave.k && performance.now() > this.nextBolt) {
      this.nextBolt = performance.now() + 5000 + Math.random() * 12000;
      this.lightning = !isCalm() && this.boltFlash.try(performance.now()) ? 1 : 0; // U17: flash cap, none in Calm lights
      setTimeout(() => sfx.thunder(1), 300 + Math.random() * 1200);
    }
    if (this.lightning > 0) { hemi.intensity += this.lightning * 2.5; this.lightning = Math.max(0, this.lightning - dt * 5 * (Math.random() + 0.5)); }

    // helmet lamp & glowing things at night
    this.lamp.intensity = (1 - day) * 26;
    this.lamp.position.set(focus.x, focus.y + 2.2, focus.z);
    for (const m of this.nightFill) m.emissiveIntensity = 0.3 * (1 - day);
    for (const m of this.lampMats) m.emissiveIntensity = 1.8 + (1 - day) * 3;
  }
}
