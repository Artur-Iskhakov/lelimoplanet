import { generalFlashLimiter } from '../../shared/calm';
import { isCalm } from './calm';
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { DAY_SECONDS, sunElevation, VOLCANO, ICE } from '../../shared/config';
import { Weather } from '../../shared/protocol';
import { onNova } from '../../shared/planets';
import { PRESETS, type Engine, type Preset } from './engine';
import { sfx } from './audio';

const C = (h: number) => new THREE.Color(h);
const FOG_DAY = C(0xb9cfe8), FOG_SET = C(0xe3a684), FOG_NIGHT = C(0x0a0f22), FOG_RAIN = C(0x7d8899);
const HEMI_SKY_DAY = C(0xbcd8ff), HEMI_SKY_NIGHT = C(0x2a3a6e), HEMI_GND_DAY = C(0x4a4038), HEMI_GND_NIGHT = C(0x0c0c18);
const FOG_SMOKE = C(0x5a4642), FOG_FROST = C(0x9db8d8), FOG_NOVA = C(0xc48aa8), HEMI_NOVA = C(0xffb0d0);
const SUN_DAY = C(0xfff2df), SUN_SET = C(0xffa060), MOON = C(0x9fb6ff);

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
  private rain: THREE.LineSegments;
  private rainAmount = 0;
  lightDir = new THREE.Vector3(0, 1, 0);
  dayFactor = 1;                 // 1 = full day, 0 = night
  private lightning = 0;
  private readonly boltFlash = generalFlashLimiter();
  private nextBolt = 0;
  lamp = new THREE.PointLight(0xffe8c8, 0, 22, 1.6);
  private lampMats: THREE.MeshStandardMaterial[] = [];

  constructor(private engine: Engine) {
    const scene = engine.scene;
    this.sky = new Sky();
    this.sky.scale.setScalar(3000);
    const u = this.sky.material.uniforms;
    u.turbidity.value = 4; u.rayleigh.value = 1.6; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.82;
    u.cloudCoverage.value = 0.45; u.cloudDensity.value = 0.5; u.cloudScale.value = 0.00025;
    // keep the sky out of the bloom: scale its brightness down a little
    (u as any).skyScale = { value: 0.42 };
    this.sky.material.fragmentShader = 'uniform float skyScale;\n' + this.sky.material.fragmentShader.replace('gl_FragColor = vec4( texColor, 1.0 );', 'gl_FragColor = vec4( texColor * skyScale, 1.0 );');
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

    // ringed planet and moons — always visible, brighter at night
    const planet = new THREE.Mesh(new THREE.SphereGeometry(110, 48, 32), new THREE.MeshStandardMaterial({ color: 0xc98fb8, emissive: 0x3a1840, roughness: 0.9, fog: false }));
    planet.position.set(-620, 330, -980);
    const ringGeo = new THREE.RingGeometry(150, 250, 128, 1);
    const p = ringGeo.attributes.position, uv = ringGeo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (Math.hypot(p.getX(i), p.getY(i)) - 150) / 100, 0.5);
    const rc = document.createElement('canvas'); rc.width = 512; rc.height = 4;
    const rx = rc.getContext('2d')!; const gr = rx.createLinearGradient(0, 0, 512, 0);
    [[0, 'rgba(255,255,255,0)'], [0.15, 'rgba(230,200,230,0.55)'], [0.3, 'rgba(160,140,200,0.15)'], [0.45, 'rgba(240,220,200,0.7)'], [0.62, 'rgba(180,150,200,0.25)'], [0.8, 'rgba(230,210,230,0.5)'], [1, 'rgba(255,255,255,0)']]
      .forEach(([o, c]) => gr.addColorStop(o as number, c as string));
    rx.fillStyle = gr; rx.fillRect(0, 0, 512, 4);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(rc), transparent: true, side: THREE.DoubleSide, fog: false, depthWrite: false }));
    ring.position.copy(planet.position); ring.rotation.set(-1.2, 0.3, 0.4);
    const moon1 = new THREE.Mesh(new THREE.SphereGeometry(28, 32, 16), new THREE.MeshStandardMaterial({ color: 0xdfe8f0, emissive: 0x24304a, roughness: 1, fog: false }));
    moon1.position.set(700, 420, -600);
    const moon2 = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), new THREE.MeshStandardMaterial({ color: 0xe8c9a0, emissive: 0x3a2410, roughness: 1, fog: false }));
    moon2.position.set(820, 300, -380);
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
  /** For mergeStatic: lamp materials merge only with lamps, and a dropped duplicate leaves the list. */
  readonly lamps = {
    has: (m: THREE.Material) => this.lampMats.includes(m as THREE.MeshStandardMaterial),
    drop: (m: THREE.Material) => { this.lampMats = this.lampMats.filter(x => x !== m); },
  };

  set(phase: number, weather: Weather) {
    this.phase = phase; this.phaseAt = performance.now();
    if (weather !== this.weather && weather !== Weather.Clear) sfx.thunder(0.4);
    this.weather = weather;
  }

  get isNight() { return this.dayFactor < 0.25; }
  frozen = false;
  get current() { return this.frozen ? this.phase : (this.phase + (performance.now() - this.phaseAt) / 1000 / DAY_SECONDS) % 1; }

  update(dt: number, cam: THREE.Camera, focus: THREE.Vector3) {
    const phase = this.current;
    const e = sunElevation(phase);
    const a = phase * Math.PI * 2;
    const sunDir = new THREE.Vector3(Math.cos(a) * 0.85, e, 0.45).normalize();
    this.sky.material.uniforms.sunPosition.value.copy(sunDir);
    const day = THREE.MathUtils.smoothstep(e, -0.18, 0.22);
    const set = 1 - Math.min(1, Math.abs(e) / 0.3); // 1 near sunrise/sunset
    this.dayFactor = day;
    const wet = this.weather === Weather.Clear ? 0 : 1;
    this.rainAmount += ((wet ? 1 : 0) - this.rainAmount) * Math.min(1, dt * 0.4);
    const r = this.rainAmount;

    // light: sun by day, moon by night
    const sun = this.engine.sun;
    if (e > -0.05) { this.lightDir.copy(sunDir); sun.color.copy(SUN_DAY).lerp(SUN_SET, set * 0.85); sun.intensity = 2.5 * THREE.MathUtils.smoothstep(e, -0.05, 0.15) * (1 - r * 0.6); }
    else { this.lightDir.set(-sunDir.x, -sunDir.y, -sunDir.z * 0.5 + 0.3).normalize(); sun.color.copy(MOON); sun.intensity = 0.45 * (1 - day) * (1 - r * 0.5); }
    const hemi = this.engine.hemi;
    hemi.color.copy(HEMI_SKY_NIGHT).lerp(HEMI_SKY_DAY, day);
    hemi.groundColor.copy(HEMI_GND_NIGHT).lerp(HEMI_GND_DAY, day);
    hemi.intensity = (0.32 + 0.38 * day) * (1 - r * 0.2);
    this.engine.scene.environmentIntensity = 0.1 + 0.22 * day;

    // fog & sky
    const fog = this.engine.scene.fog as THREE.Fog;
    fog.color.copy(FOG_NIGHT).lerp(FOG_DAY, day).lerp(FOG_SET, set * 0.55 * day + set * 0.3 * (1 - day)).lerp(FOG_RAIN, r * 0.65 * Math.max(0.3, day));
    // zone moods: smoky near the volcano, crisp blue-grey in the Ice Caves
    const kV = 1 - THREE.MathUtils.smoothstep(Math.hypot(focus.x - VOLCANO.x, focus.z - VOLCANO.z), VOLCANO.r * 0.6, VOLCANO.r * 1.25);
    const kI = 1 - THREE.MathUtils.smoothstep(Math.hypot(focus.x - ICE.x, focus.z - ICE.z), ICE.r * 0.6, ICE.r * 1.25);
    fog.color.lerp(FOG_SMOKE, kV * 0.55 * Math.max(0.35, day)).lerp(FOG_FROST, kI * 0.6 * day);
    // 🪐 Nova: a pink-amber alien sky
    const kN = onNova(focus.x) ? 1 : 0;
    fog.color.lerp(FOG_NOVA, kN * 0.6 * Math.max(0.35, day)); hemi.color.lerp(HEMI_NOVA, kN * 0.45 * day);
    const far = PRESETS[this.engine.preset].far;
    fog.far = far * (1 - r * 0.35) * (1 - kV * 0.15); fog.near = fog.far * (0.5 - r * 0.3 + kI * 0.15);
    this.engine.renderer.toneMappingExposure = 0.55 + 0.3 * day;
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
    if (this.weather === Weather.Storm && performance.now() > this.nextBolt) {
      this.nextBolt = performance.now() + 5000 + Math.random() * 12000;
      this.lightning = !isCalm() && this.boltFlash.try(performance.now()) ? 1 : 0; // U17: flash cap, none in Calm lights
      setTimeout(() => sfx.thunder(1), 300 + Math.random() * 1200);
    }
    if (this.lightning > 0) { hemi.intensity += this.lightning * 2.5; this.lightning = Math.max(0, this.lightning - dt * 5 * (Math.random() + 0.5)); }

    // helmet lamp & glowing things at night
    this.lamp.intensity = (1 - day) * 26;
    this.lamp.position.set(focus.x, focus.y + 2.2, focus.z);
    for (const m of this.lampMats) m.emissiveIntensity = 1.8 + (1 - day) * 3;
  }
}
