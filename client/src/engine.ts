import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { redFlashLimiter } from '../../shared/calm';
import { isCalm } from './calm';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

/** Tone-mapping A/B (VS-04, dev only): `?tm=aces|agx|neutral` or `engine.setToneMapping()`. Default = NEUTRAL (Khronos PBR Neutral), see docs/ops/DECISIONS.md. */
export const TONE_MAPS = { aces: THREE.ACESFilmicToneMapping, agx: THREE.AgXToneMapping, neutral: THREE.NeutralToneMapping } as const;
export type ToneMapName = keyof typeof TONE_MAPS;
export const DEFAULT_TONE_MAP: ToneMapName = 'neutral';

export type Preset = 'low' | 'medium' | 'high';
// treeLod: model trees farther than this (m) use their simplified copy. grassR: grass tufts farther than this from the
// camera are not drawn (they shrink to nothing over the last quarter, so nothing pops). Budgets: docs/art/STYLE_LOCK.md §Budgets.
export const PRESETS: Record<Preset, { pr: number; shadows: number; bloom: boolean; grass: number; grassR: number; treeLod: number; far: number; rain: number; label: string }> = {
  low:    { pr: 1,   shadows: 0,    bloom: false, grass: 0,     grassR: 0,   treeLod: 0,   far: 190, rain: 600,  label: 'Low — older laptops' },
  medium: { pr: 1.5, shadows: 2048, bloom: true,  grass: 9000,  grassR: 90,  treeLod: 80,  far: 280, rain: 1500, label: 'Medium — MacBook Air' },
  high:   { pr: 2,   shadows: 4096, bloom: true,  grass: 20000, grassR: 140, treeLod: 120, far: 360, rain: 3000, label: 'High — MacBook Pro / gaming PC' },
};

/** Final colour grade: a touch of contrast and saturation, cool shadows, warm highlights, vignette. */
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, vignette: { value: 0.32 }, sat: { value: 1.12 }, contrast: { value: 1.06 }, flash: { value: 0 }, tint: { value: new THREE.Color(1, 1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float vignette; uniform float sat; uniform float contrast; uniform float flash; uniform vec3 tint; varying vec2 vUv;
    void main(){
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      c.rgb = mix(vec3(l), c.rgb, sat);
      c.rgb = (c.rgb - 0.5) * contrast + 0.5;
      c.rgb += vec3(-0.012, 0.0, 0.018) * (1.0 - l) + vec3(0.015, 0.006, -0.01) * l;
      c.rgb *= tint;
      vec2 d = vUv - 0.5; c.rgb *= 1.0 - dot(d, d) * vignette * 2.2;
      c.rgb = mix(c.rgb, vec3(1.0, 0.55, 0.57), flash * 0.3);
      gl_FragColor = c;
    }`,
};

export class Engine {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  composer: EffectComposer;
  private renderPass: RenderPass;
  /** VS-07: while set, this scene is rendered instead of the world (the Institute interior behind the hub). */
  interior: { scene: THREE.Scene; camera: THREE.Camera } | null = null;
  bloom: UnrealBloomPass;
  grade: ShaderPass;
  preset: Preset = 'medium';
  onPreset: ((p: Preset) => void)[] = [];
  /** Run right before every render, after the camera is final (per-copy culling of grass, trees, rocks). */
  preRender: (() => void)[] = [];
  shakeAmt = 0;
  baseFov = 62;
  private readonly redFlash = redFlashLimiter();
  /** U17: the red hit flash, at most once per 500 ms, softer red, never in Calm lights. */
  hitFlash(nowMs: number) { if (!isCalm() && this.redFlash.try(nowMs)) this.grade.uniforms.flash.value = 0.8; }

  constructor(container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    const q = new URLSearchParams(location.search).get('tm');
    this.setToneMapping(q && q in TONE_MAPS ? (q as ToneMapName) : DEFAULT_TONE_MAP);
    this.renderer.toneMappingExposure = 0.85;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(this.baseFov, window.innerWidth / window.innerHeight, 0.1, 4000);
    this.scene.fog = new THREE.Fog(0xbfd4ee, 120, 280);

    // the outdoor image-based light is built by Env (procedural sky, VS-04)
    this.scene.environmentIntensity = 0.3;

    this.hemi = new THREE.HemisphereLight(0xbcd8ff, 0x4a4038, 0.6);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff2df, 2.4);
    const sc = this.sun.shadow.camera;
    sc.left = -55; sc.right = 55; sc.top = 55; sc.bottom = -55; sc.near = 1; sc.far = 320;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05;
    this.scene.add(this.sun, this.sun.target);

    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(this.renderPass);
    // HDR bloom with a high threshold: only things brighter than the sky (neon, crystals, zaps, eyes) glow
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.4, 2.2);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    window.addEventListener('resize', () => this.resize());
  }

  toneMapName: ToneMapName = DEFAULT_TONE_MAP;
  setToneMapping(n: ToneMapName) {
    this.toneMapName = n; this.renderer.toneMapping = TONE_MAPS[n];
    this.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.needsUpdate = true); });
  }

  setPreset(p: Preset) {
    this.preset = p;
    const c = PRESETS[p];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, c.pr));
    // The Institute interior (instituteInterior.ts) has no shadow-casting lights and no receiveShadow meshes, so its programs never include
    // shadow code and need no needsUpdate when this flag flips.
    const shadowsOn = c.shadows > 0;
    if (this.renderer.shadowMap.enabled !== shadowsOn) {
      this.renderer.shadowMap.enabled = shadowsOn;
      this.scene.traverse(o => { const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined; if (m) (Array.isArray(m) ? m : [m]).forEach(x => x.needsUpdate = true); });
    }
    this.sun.castShadow = shadowsOn;
    if (shadowsOn && this.sun.shadow.mapSize.x !== c.shadows) {
      this.sun.shadow.mapSize.set(c.shadows, c.shadows);
      this.sun.shadow.map?.dispose(); (this.sun.shadow as any).map = null;
    }
    this.resize();
    this.onPreset.forEach(f => f(p));
  }

  resize() {
    const w = window.innerWidth, h = window.innerHeight;
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.composer.setSize(w, h);
    this.bloom.resolution.set(w / 2, h / 2);
  }

  /** Keep the shadow box centred on the player, light coming from `dir`. */
  followLight(x: number, y: number, z: number, dir: THREE.Vector3) {
    this.sun.position.set(x + dir.x * 150, y + dir.y * 150, z + dir.z * 150);
    this.sun.target.position.set(x, y, z);
  }

  /** U17: no camera shake in Calm lights. */
  shake(amount: number) { if (isCalm()) return; this.shakeAmt = Math.min(1.2, this.shakeAmt + amount); }

  render(dt: number) {
    const sc = this.interior?.scene ?? this.scene, cam = this.interior?.camera ?? this.camera;
    this.renderPass.scene = sc; this.renderPass.camera = cam;
    if (this.interior) { // no shake, no world culling: just the interior
      const g = this.grade.uniforms; g.flash.value = Math.max(0, g.flash.value - dt * 4);
      if (PRESETS[this.preset].bloom && !isCalm()) this.composer.render(dt); else this.renderer.render(sc, cam);
      return;
    }
    if (this.shakeAmt > 0.001) {
      const s = this.shakeAmt * this.shakeAmt * 0.35;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s;
      this.camera.rotation.z += (Math.random() - 0.5) * s * 0.05;
      this.shakeAmt *= Math.exp(-dt * 6);
    }
    for (const f of this.preRender) f();
    const g = this.grade.uniforms;
    g.flash.value = Math.max(0, g.flash.value - dt * 4);
    if (PRESETS[this.preset].bloom && !isCalm()) this.composer.render(dt);
    else this.renderer.render(this.scene, this.camera);
  }
}
