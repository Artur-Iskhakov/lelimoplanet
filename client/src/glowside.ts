// 🌗 What the other side of the planet looks like (docs/specs/glowside.md, slice 2a), and the flip itself.
// The ground is the SAME mesh with a second set of colours in the same shader; the sea sinks away; one more sky dome, other fog
// and light COLOURS. No light is ever added, removed or hidden and nothing is built at the moment of the flip, so nothing compiles.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLOW_PLACES, PLACES } from '../../shared/glowFinds';
import { FLIP_STONES } from '../../shared/glowside';
import { heightAt } from '../../shared/terrain';
import { isCalm } from './calm';
import type { Engine } from './engine';
import { FlipWave } from './flipWave';
import { GlowLife } from './glowLife';
import { GlowPlaces } from './glowPlaces';
import type { LightKind } from './lifeBrain';
import { makeLabel } from './models';
import { LENS_AT, LENS_R, PeekLens } from './peekLens';

export { FLIP_REACH, FLIP_STONES, GLOWSIDE, GLOW_NAME, stoneAt } from '../../shared/glowside';

/** softness of the edge of the wave and of the peek lens (m) */
const EDGE = 16, LENS_EDGE = 1.2;

/** x, z of the middle of the wave · radius · 1 = Glowside grows inside it, 0 = the normal side does. And how strong the whole recolour is. */
const uWave = { value: new THREE.Vector4(0, 0, 1e5, 1) }, uAmount = { value: 0 };
/** softness of the edge (m) · how strong the inside of the circle is (1, less while the lens fades in Calm) · the same for the hole in the sea (0 = no hole) */
const uLens = { value: new THREE.Vector3(EDGE, 1, 0) };

/** 👁 The sea gets a hole where the peek lens is, so the dry seabed shows through (worldView.ts, only when the switch is on). */
export function lensSea(mat: THREE.Material) {
  mat.onBeforeCompile = sh => {
    sh.uniforms.uWave = uWave; sh.uniforms.uLens = uLens;
    sh.vertexShader = 'varying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = 'uniform vec4 uWave;\nuniform vec3 uLens;\nvarying vec3 vWp;\n' + sh.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\n diffuseColor.a *= 1.0 - uLens.z * (1.0 - smoothstep(uWave.z - uLens.x, uWave.z, distance(vWp.xz, uWave.xy)));');
  };
}

/** The second set of colours of the ground: worldView.ts puts this into its terrain shader (only when the switch is on).
 *  Look: dark violet land and a blue seabed, with the lines that a tide leaves in the sand, shining. */
export const GLOW_GROUND = {
  uniforms(sh: { uniforms: Record<string, THREE.IUniform> }) { sh.uniforms.uWave = uWave; sh.uniforms.uAmount = uAmount; sh.uniforms.uLens = uLens; },
  head: 'uniform vec4 uWave;\nuniform float uAmount;\nuniform vec3 uLens;\n' + LENS_AT,
  body: `
  if (uAmount > 0.001) {
    float gd = uLens.y * (1.0 - smoothstep(uWave.z - uLens.x, uWave.z, distance(lensAt(vWp, uLens.z), uWave.xy)));
    float gk = mix(1.0 - gd, gd, uWave.w) * uAmount;
    if (gk > 0.001) {
      float h = vWp.y, n = ln(vWp.xz * 0.07) * 0.6 + ln(vWp.xz * 0.23) * 0.4;
      vec3 gb = mix(vec3(0.07, 0.10, 0.34), vec3(0.08, 0.36, 0.42), smoothstep(-7.0, -0.5, h + n));
      gb = mix(gb, vec3(0.30, 0.18, 0.46), smoothstep(0.0, 2.4, h));
      gb = mix(gb, vec3(0.62, 0.56, 0.86), smoothstep(13.0, 26.0, h));
      gb *= 0.7 + 0.6 * ln(vWp.xz * 0.9);
      float far = 1.0 - smoothstep(30.0, 150.0, distance(vWp.xz, cameraPosition.xz));
      float line = abs(fract(h * 0.45 + n * 2.6) - 0.5) * 2.0;
      float w = fwidth(h * 0.45 + n * 2.6) * 2.0;
      float tide = smoothstep(0.90 - w, 0.97, line) * (0.35 + 0.65 * ln(vWp.xz * 0.11 + 9.0)) * mix(0.35, 1.0, far);
      float slow = 0.82 + 0.18 * sin(uTime * 0.8 - dot(vWp.xz, vec2(0.05, 0.035)));
      vec3 ge = tide * slow * mix(vec3(0.05, 0.85, 0.80), vec3(0.55, 0.32, 1.0), smoothstep(1.0, 9.0, h));
      diffuseColor.rgb = mix(diffuseColor.rgb, gb, gk);
      totalEmissiveRadiance = mix(totalEmissiveRadiance, ge + gb * 0.10, gk);
    }
  }`,
};

const FOG = [new THREE.Color(0x2a2a63), new THREE.Color(0x4f5fa8)], SKYL = new THREE.Color(0x9c9cff), GNDL = new THREE.Color(0x2f6f86), SUNL = new THREE.Color(0xb9c2ff);
/** flower light = pink, warm light = amber: colours painted for the game (claims glow-flower-light, glow-warm-light: MODEL) */
const FLOWER_SKY = new THREE.Color(0xff9be6), FLOWER_FOG = new THREE.Color(0x9a4f9c), WARM_SKY = new THREE.Color(0xffb27a), WARM_FOG = new THREE.Color(0x9c5a48);
const TEAL = 0x4ff0dc, GOLD = 0xffd98a, PLACE = 0xd9b8ff;

/** One simple figure for every friend on the other side: helmet, body, arms, legs (about 1.8 m). */
function figure() {
  const parts = [
    new THREE.SphereGeometry(0.36, 14, 10).translate(0, 1.5, 0), new THREE.CapsuleGeometry(0.3, 0.42, 4, 12).translate(0, 0.86, 0),
    ...[-1, 1].flatMap(s => [new THREE.CapsuleGeometry(0.1, 0.4, 3, 8).rotateZ(s * 0.28).translate(s * 0.42, 0.9, 0), new THREE.CapsuleGeometry(0.13, 0.32, 3, 8).translate(s * 0.16, 0.3, 0)]),
  ];
  const g = mergeGeometries(parts)!; for (const p of parts) p.dispose();
  return g;
}

interface Friend { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; label: THREE.Sprite; key: string }

export class GlowView {
  readonly wave = new FlipWave();
  /** 👁 the peek lens: the same wave standing still at 7 m around my hero */
  readonly lens = new PeekLens();
  private lensDrawn = false;
  /** the six places on the dry seabed (slice 2b) */
  readonly places: GlowPlaces;
  /** flowers, burrowers, flutterers (slice 3b) */
  readonly life: GlowLife;
  /** which of the three lights is on; `flower` and `warm` follow it in half a second, so tapping it fast never flickers */
  kind: LightKind = 'plain';
  flower = 0; warmth = 0;
  /** the "Lighter" button; `light` follows it in half a second, so tapping it fast never flickers */
  lighter = false;
  private light = 0;
  private dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private gems: THREE.InstancedMesh; private beams: THREE.InstancedMesh;
  private friends = new Map<number, Friend>();
  private geo = figure();
  private frames = 0;
  private warm: Friend;
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private pos = new THREE.Vector3(); private s = new THREE.Vector3();

  constructor(private engine: Engine) {
    const scene = engine.scene;
    this.places = new GlowPlaces(scene); this.life = new GlowLife(scene);
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1480, 32, 16), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, transparent: true, fog: false, uniforms: { k: { value: 0 }, day: { value: 1 }, time: { value: 0 } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `uniform float k; uniform float day; uniform float time; varying vec3 vP;
        void main(){ float h = max(vP.y, 0.0);
          vec3 c = mix(vec3(0.16, 0.46, 0.58), vec3(0.24, 0.15, 0.50), smoothstep(0.0, 0.28, h)); c = mix(c, vec3(0.06, 0.045, 0.22), smoothstep(0.25, 0.95, h));
          float a = atan(vP.x, vP.z), w = h * 7.0 + sin(a * 3.0 + time * 0.05) * 0.5 + sin(a * 5.0 - time * 0.03) * 0.3;
          float band = pow(0.5 + 0.5 * sin(w * 2.2), 6.0) * smoothstep(0.06, 0.2, h) * (1.0 - smoothstep(0.4, 0.85, h));
          c += band * mix(vec3(0.05, 0.30, 0.30), vec3(0.24, 0.12, 0.42), 0.5 + 0.5 * sin(a * 2.0));
          gl_FragColor = vec4(c * mix(0.78, 1.0, day), k * 0.94); }`,
    }));
    this.dome.renderOrder = -7; scene.add(this.dome);

    // ◎ the flip stones: a flat disc with a bright rim (walk on it), a turning gem above it, a soft pillar of light to find it from far away
    const paint = (g: THREE.BufferGeometry, c: number) => { const col = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([col.r, col.g, col.b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    const disc = paint(new THREE.CylinderGeometry(2.1, 2.4, 0.5, 32), 0x3b3f5c);
    const rimA = paint(new THREE.TorusGeometry(1.75, 0.09, 8, 40, Math.PI).rotateX(Math.PI / 2), TEAL).translate(0, 0.26, 0), rimB = paint(new THREE.TorusGeometry(1.75, 0.09, 8, 40, Math.PI).rotateX(-Math.PI / 2), 0xb79bff).translate(0, 0.26, 0);
    const base = mergeGeometries([disc, rimA, rimB])!; for (const g of [disc, rimA, rimB]) g.dispose();
    const n = FLIP_STONES.length;
    const stones = new THREE.InstancedMesh(base, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: 0x22304a, emissiveIntensity: 0.8 }), n);
    this.gems = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.55), new THREE.MeshStandardMaterial({ color: TEAL, emissive: TEAL, emissiveIntensity: 0.9, roughness: 0.25 }), n);
    const beam = new THREE.CylinderGeometry(0.5, 0.9, 1, 40, 1, true).translate(0, 0.5, 0);
    this.beams = new THREE.InstancedMesh(beam, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false,
      vertexShader: 'varying float vH; varying vec3 vC; void main(){ vH = position.y; vC = instanceColor; vec3 p = position; if (length(instanceMatrix[0].xyz) > 4.0) p.xz *= 0.9 / mix(0.9, 0.5, p.y); /* the edge of the lens stands straight */ gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0); }',
      fragmentShader: 'varying float vH; varying vec3 vC; void main(){ gl_FragColor = vec4(vC, 0.30 * pow(1.0 - vH, 1.6)); }',
    }), n + 2 + GLOW_PLACES.length); // the last one is the low curtain of light at the edge of the peek lens
    FLIP_STONES.forEach((s, i) => {
      const y = heightAt(s.x, s.z);
      stones.setMatrixAt(i, this.m4.makeTranslation(s.x, y + 0.02, s.z));
      this.beams.setMatrixAt(i, this.m4.compose(this.pos.set(s.x, y, s.z), this.q.identity(), this.s.set(1, 26, 1))); this.beams.setColorAt(i, new THREE.Color(TEAL));
    });
    this.beams.setColorAt(n, new THREE.Color(GOLD)); GLOW_PLACES.forEach((_, i) => { this.beams.setColorAt(n + 1 + i, new THREE.Color(PLACE)); }); this.rim(0, 0, 0, 0); this.home(0);
    stones.castShadow = this.gems.castShadow = stones.receiveShadow = true;
    for (const m of [stones, this.gems, this.beams]) { m.frustumCulled = false; scene.add(m); }
    this.warm = this.friend(0x38e0ff, 'x'); // one hidden friend is drawn in the first frames, so the first real one compiles nothing
    this.warm.label.visible = false; this.warm.mesh.scale.setScalar(0.0001);
  }

  /** 🏠 The gold pillar over the plaza (the way home is seen from everywhere on the other side) and a lilac one high over each place, out of the way of whoever stands there (0 = gone). */
  private home(k: number) {
    GLOW_PLACES.forEach((p, i) => { this.beams.setMatrixAt(FLIP_STONES.length + 1 + i, this.m4.compose(this.pos.set(PLACES[p].x, heightAt(PLACES[p].x, PLACES[p].z) + 14, PLACES[p].z), this.q.identity(), this.s.set(1.6 * k + 1e-4, 45 * k + 1e-4, 1.6 * k + 1e-4))); });
    this.beams.setMatrixAt(FLIP_STONES.length, this.m4.compose(this.pos.set(0, 2, 0), this.q.identity(), this.s.set(3.2 * k + 1e-4, 90 * k + 1e-4, 3.2 * k + 1e-4))); this.beams.instanceMatrix.needsUpdate = true;
  }

  /** 👁 The edge of the lens: a knee-high curtain of light (seen on the plaza floor too, which looks the same on both sides). */
  private rim(x: number, z: number, r: number, k: number) {
    const i = FLIP_STONES.length + 1 + GLOW_PLACES.length, s = Math.max(1e-4, r / 0.9);
    this.beams.setMatrixAt(i, this.m4.compose(this.pos.set(x, Math.max(heightAt(x, z), this.wave.on ? -99 : 0) - 0.4, z), this.q.identity(), this.s.set(s, r > 0 ? 1.3 : 1e-4, s)));
    this.beams.setColorAt(i, this.rimC.set(this.wave.on ? GOLD : TEAL).multiplyScalar(k));
    this.beams.instanceMatrix.needsUpdate = this.beams.instanceColor!.needsUpdate = true;
  }
  private rimC = new THREE.Color();

  /** The player is on the other side now (the server said so); the wave starts at their feet. */
  flip(on: boolean, x: number, z: number, instant = false) {
    this.lens.cut();
    this.wave.start(on, instant);
    uWave.value.set(x, z, 0, on ? 1 : 0);
  }

  /** Every frame, before Env.update (which asks `mood`). `me` = my hero, `peek` = the lens may be open here. */
  update(t: number, dt: number, cam: THREE.Camera, sea: THREE.Object3D, day: number, me: { x: number; z: number }, peek: boolean) {
    const w = this.wave, before = w.k;
    w.step(dt);
    this.light += Math.max(-dt * 2, Math.min(dt * 2, (this.lighter ? 1 : 0) - this.light));
    const ease = (v: number, on: boolean) => v + Math.max(-dt * 2, Math.min(dt * 2, (on ? 1 : 0) - v));
    this.flower = ease(this.flower, this.kind === 'flower'); this.warmth = ease(this.warmth, this.kind === 'warm');
    // Calm: one even cross-fade instead of the wave
    if (w.moving && !isCalm()) { uAmount.value = 1; uWave.value.z = w.radius; uWave.value.w = w.on ? 1 : 0; }
    else { uAmount.value = w.k; uWave.value.z = 1e5; uWave.value.w = 1; }
    // 👁 the lens: the circle grows in 0.3 s; in Calm it has its full size at once and fades in evenly
    const l = this.lens; l.step(dt, performance.now() / 1000, peek && !w.moving);
    const e = l.a * l.a * (3 - 2 * l.a), r = isCalm() ? LENS_R : LENS_R * e, s = isCalm() ? e : 1;
    if (l.a > 0) { uAmount.value = 1; uWave.value.set(me.x, me.z, r, w.on ? 0 : 1); uLens.value.set(LENS_EDGE, s, w.on ? 0 : s); this.rim(me.x, me.z, r, s); }
    else { uLens.value.set(EDGE, 1, 0); if (this.lensDrawn) this.rim(0, 0, 0, 0); }
    this.lensDrawn = l.a > 0;
    this.places.clip(me.x, me.z, w.k > 0 ? 1e5 : r, w.k > 0 ? 1 : s);
    sea.position.y = -8.5 * w.k; sea.visible = w.k < 0.999;
    if (before !== w.k || this.frames < 2) this.home(w.k);
    const first = ++this.frames < 4; // the first frames draw everything once (invisible): the shaders are ready before the first flip
    this.dome.visible = w.k > 0 || first; this.warm.mesh.visible = first;
    const u = this.dome.material.uniforms; u.k.value = w.k; u.day.value = day; u.time.value = isCalm() ? 0 : t;
    this.dome.position.copy(cam.position);
    FLIP_STONES.forEach((s, i) => { this.gems.setMatrixAt(i, this.m4.compose(this.pos.set(s.x, heightAt(s.x, s.z) + 2.3 + (isCalm() ? 0 : Math.sin(t * 1.2 + i) * 0.12), s.z), this.q.setFromEuler(this.e.set(0, isCalm() ? 0 : t * 0.7, 0)), this.s.set(1, 1.5, 1))); });
    this.gems.instanceMatrix.needsUpdate = true;
  }

  /** Fog and light colours, after everything else in Env.update. Night here is a little darker, never dark (a floor, criterion 12). */
  mood(day: number, fog: THREE.Fog) {
    const k = this.wave.k; if (k <= 0) return;
    const { hemi, sun, scene, renderer } = this.engine, l = this.light, mix = THREE.MathUtils.lerp;
    fog.color.lerp(this.fogC.copy(FOG[0]).lerp(FOG[1], 0.35 + 0.35 * day + 0.3 * l), k);
    hemi.color.lerp(SKYL, k); hemi.groundColor.lerp(GNDL, k);
    // the other lights change colours only, never the brightness (night keeps its floor)
    const f = this.flower * k, h = this.warmth * k;
    fog.color.lerp(FLOWER_FOG, f * 0.55).lerp(WARM_FOG, h * 0.55); hemi.color.lerp(FLOWER_SKY, f * 0.75).lerp(WARM_SKY, h * 0.8);
    hemi.intensity = mix(hemi.intensity, 2.1 + 0.4 * day + 1.1 * l, k);
    sun.color.lerp(SUNL, k).lerp(FLOWER_SKY, f * 0.5).lerp(WARM_SKY, h * 0.6); sun.intensity = mix(sun.intensity, 0.9 + 0.5 * day, k);
    scene.environmentIntensity = mix(scene.environmentIntensity, 0.45, k);
    renderer.toneMappingExposure = mix(renderer.toneMappingExposure, 0.95 + 0.3 * l, k);
  }
  private fogC = new THREE.Color();

  private friend(color: number, name: string): Friend {
    const mesh = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, fog: false, uniforms: { color: { value: new THREE.Color(color) } },
      vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 color; varying vec3 vN; varying vec3 vV; void main(){ float r = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.5); gl_FragColor = vec4(mix(color, vec3(1.0), 0.15 + 0.45 * r), 0.42 + 0.55 * r); }',
    }));
    const label = makeLabel(name, color, false, undefined);
    mesh.renderOrder = 20; mesh.frustumCulled = false; label.position.y = 2.6; label.scale.multiplyScalar(1.5); label.renderOrder = 21; mesh.add(label);
    this.engine.scene.add(mesh);
    return { mesh, label, key: `${name}|${color}` };
  }
  private free(f: Friend) { f.mesh.removeFromParent(); f.mesh.material.dispose(); f.label.material.map?.dispose(); f.label.material.dispose(); }

  /** 👤 A friend on the other side: a shape of light at the same spot, seen through the ground. */
  show(id: number, name: string, color: number, x: number, y: number, z: number, yaw: number) {
    let f = this.friends.get(id);
    if (f && f.key !== `${name}|${color}`) { this.free(f); f = undefined; }
    if (!f) { f = this.friend(color, name); this.friends.set(id, f); }
    f.mesh.position.set(x, y, z); f.mesh.rotation.y = yaw;
  }
  hide(id: number) { const f = this.friends.get(id); if (f) { this.free(f); this.friends.delete(id); } }
  shown(id: number) { return this.friends.has(id); }
}
/** Colours of the other side on the minimap. */
export const glowMapColor = (h: number): [number, number, number] => (h < -0.3 ? [30 + Math.max(-20, h * 3), 78 + h * 6, 128 + h * 6] : h > 20 ? [190, 176, 232] : [104 + Math.min(50, h * 4), 76 + Math.min(40, h * 3), 158 + Math.min(40, h * 3)]);
