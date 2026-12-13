import { disposeTree } from './dispose';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GRID_N, heightGrid, heightAt, biomeAt, slopeAt, NOVA_N, novaGrid, NOVA_CRATERS } from '../../shared/terrain';
import { NOVA } from '../../shared/planets';
import { TOY, TOY_GAMES, TOY_HOME_PORTAL, TOY_PORTAL, TOY_STATIONS, onToy } from '../../shared/toymoon';
import { makeColonyShip } from './models';
import { models, type ModelName } from './modelLib';
import { CulledInstances } from './culledInstances';
import { mergeStatic } from './merge';
import { VOLCANO, LAVA_Y, LAB_POS } from '../../shared/config';
import { decorations, camps } from '../../shared/world';
import { CREWS } from '../../shared/crews';
import { GRID_STEP, WORLD_HALF, PLAZA_RADIUS, PLAZA_HEIGHT, SHOP_POS, ISLAND_RADIUS } from '../../shared/config';
import { fbm, mulberry32 } from '../../shared/rng';
import { PRESETS, type Engine, type Preset } from './engine';
import type { Env } from './env';
import { makeCoinMesh } from './models';

const C = (hex: number) => new THREE.Color(hex);
const PAL3 = { basalt: C(0x2a2624), ash: C(0x4a4440), scorch: C(0x3a2219), snow: C(0xd9e3ef), snow2: C(0xb9c9de), ice: C(0x6fb4e0), iceRock: C(0x5f7088), iceBlue: C(0x9cc0e4) };
const PAL = {
  sandWet: C(0x8f7a55), sand: C(0xd6bf8a), rock: C(0x6e6873), rockDark: C(0x4f4a55), snow: C(0xeef2f8),
  grass: [C(0x4e8a37), C(0x5b9a40), C(0x467d32)],
  violet: [C(0x6a4c9c), C(0x7a58ad), C(0x5d4290)],
  dune: [C(0xd7b072), C(0xcfa565), C(0xdcb97f)],
};

/** Shared wind uniform for grass and leaves. */
export const wind = { value: 0 };
function addWind(mat: THREE.Material, strength: number) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind;
    sh.vertexShader = 'uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      #ifdef USE_INSTANCING
        vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      #else
        vec3 ip = vec3(0.0);
      #endif
      float sway = sin(uWind * 1.7 + ip.x * 0.23 + ip.z * 0.31) + 0.5 * sin(uWind * 3.1 + ip.x * 0.7);
      transformed.x += sway * ${strength.toFixed(3)} * max(0.0, position.y);
      transformed.z += sway * ${(strength * 0.6).toFixed(3)} * max(0.0, position.y);`);
  };
}
/** Grass draw radius (m) for the shader fade; set from the preset. */
const grassFade = { value: 90 };
/** Wind plus a distance fade: a tuft shrinks into the ground over the last quarter of the grass radius, so the CPU cut at the radius never pops. */
function addWindFade(mat: THREE.Material, strength: number) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = wind; sh.uniforms.uFadeR = grassFade;
    sh.vertexShader = 'uniform float uWind;\nuniform float uFadeR;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
      float sway = sin(uWind * 1.7 + ip.x * 0.23 + ip.z * 0.31) + 0.5 * sin(uWind * 3.1 + ip.x * 0.7);
      transformed.x += sway * ${strength.toFixed(3)} * max(0.0, position.y);
      transformed.z += sway * ${(strength * 0.6).toFixed(3)} * max(0.0, position.y);
      transformed *= 1.0 - smoothstep(uFadeR * 0.75, uFadeR, distance(ip, cameraPosition));`);
  };
  mat.customProgramCacheKey = () => 'wind-fade'; // grass and flowers shared one program before too (same callback source)
}

function noiseTexture(size: number, seed: number, lo: number, hi: number) {
  // tileable value noise: integer lattice wrapped every `cells`
  const rnd = mulberry32(seed);
  const octaves = [[8, 0.5], [16, 0.25], [32, 0.15], [64, 0.1]] as const;
  const lattices = octaves.map(([cells]) => Float32Array.from({ length: cells * cells }, () => rnd()));
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d')!; const img = x.createImageData(size, size);
  const sm = (t: number) => t * t * (3 - 2 * t);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    let n = 0;
    octaves.forEach(([cells, amp], o) => {
      const L = lattices[o], fx = (i / size) * cells, fz = (j / size) * cells;
      const ix = Math.floor(fx), iz = Math.floor(fz), tx = sm(fx - ix), tz = sm(fz - iz);
      const g = (a: number, b: number) => L[((b % cells) * cells) + (a % cells)];
      const a0 = g(ix, iz) + (g(ix + 1, iz) - g(ix, iz)) * tx, a1 = g(ix, iz + 1) + (g(ix + 1, iz + 1) - g(ix, iz + 1)) * tx;
      n += (a0 + (a1 - a0) * tz) * amp;
    });
    const v = Math.round((lo + (hi - lo) * Math.min(1, n)) * 255);
    const k = (j * size + i) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class WorldView {
  water!: THREE.Mesh;
  shopCoin!: THREE.Object3D;
  grass!: THREE.InstancedMesh;
  flowers!: THREE.InstancedMesh;
  private waterNormal!: THREE.Texture;
  private craters = new THREE.Group();

  constructor(private engine: Engine, private env: Env) {
    const scene = engine.scene;
    scene.add(this.buildTerrain());
    scene.add(this.buildNova());
    scene.add(this.buildToyMoon());
    scene.add(this.buildWater());
    scene.add(this.buildDecorations());
    if (!PRESETS[engine.preset].shadows) scene.add(this.buildBlobShadows()); // Low graphics: soft round shadows instead of real ones
    scene.add(this.buildPlaza());
    scene.add(this.buildGrass());
    scene.add(this.craters);
    scene.add(this.buildCamps());
    engine.preRender.push(() => this.cull(engine.camera));
    engine.onPreset.push((p: Preset) => {
      const n = PRESETS[p].grass;
      this.grassN = Math.min(n, (this.grass as any).maxCount); this.flowersN = Math.min(Math.round(n / 6), (this.flowers as any).maxCount);
      grassFade.value = PRESETS[p].grassR;
      this.grassAt.set(1e9, 0, 0); // re-pick the tufts on the next frame
    });
  }

  private buildTerrain() {
    const N = GRID_N;
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2), glow = new Float32Array(N * N);
    const tmp = new THREE.Color();
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, x = -WORLD_HALF + i * GRID_STEP, z = -WORLD_HALF + j * GRID_STEP, y = heightGrid[k];
      pos.set([x, y, z], k * 3);
      uv.set([x / 6, z / 6], k * 2);
      this.colorFor(x, y, z, tmp);
      col.set([tmp.r, tmp.g, tmp.b], k * 3);
      glow[k] = this.lavaGlow(x, y, z);
    }
    const idx: number[] = [];
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) {
      const a = j * N + i, b = a + 1, c = a + N, d = c + 1;
      idx.push(a, c, b, d, b, c); // matches heightAt() triangle split
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aGlow', new THREE.BufferAttribute(glow, 1));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const detail = noiseTexture(256, 77, 0.78, 1.0);
    detail.colorSpace = THREE.SRGBColorSpace;
    const rough = noiseTexture(128, 91, 0.75, 1.0);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughnessMap: rough, roughness: 1, metalness: 0 });
    // lava rivers: an extra glow attribute added to the emissive light
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.lavaTime;
      sh.vertexShader = 'attribute float aGlow;\nvarying float vGlow;\nvarying vec3 vWp;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGlow = aGlow; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = 'uniform float uTime;\nvarying float vGlow;\nvarying vec3 vWp;\n' +
        'float lh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\n' +
        'float ln(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }\n' +
        sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\n if (vGlow > 0.001) {\n' +
        '  vec2 q = vWp.xz * 0.55 + vec2(uTime * 0.05, -uTime * 0.03);\n' +
        '  float veins = ln(q) * 0.6 + ln(q * 2.7) * 0.4;\n' +
        '  float crust = smoothstep(0.32, 0.62, veins + vGlow * 0.25);\n' +
        '  float flick = 0.8 + 0.2 * sin(uTime * 2.0 + vWp.x * 0.3 + vWp.z * 0.2);\n' +
        '  float g = vGlow * crust * flick;\n' +
        '  diffuseColor.rgb *= 1.0 - min(1.0, vGlow) * 0.6;\n' +
        '  totalEmissiveRadiance += g * mix(vec3(1.6, 0.35, 0.06), vec3(2.8, 1.1, 0.25), crust * crust);\n }');
    };
    // perf (VS-01): 6 x 6 tiles that share the vertex buffers (same triangles, same normals at the seams);
    // each tile has its own index and bounding sphere, so the tiles outside the view are skipped
    const T = 6, cells = N - 1, g = new THREE.Group(), box = new THREE.Box3(), v = new THREE.Vector3();
    for (let tj = 0; tj < T; tj++) for (let ti = 0; ti < T; ti++) {
      const j0 = Math.floor(cells * tj / T), j1 = Math.floor(cells * (tj + 1) / T), i0 = Math.floor(cells * ti / T), i1 = Math.floor(cells * (ti + 1) / T);
      const sub: number[] = [];
      box.makeEmpty();
      for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
        const k = (j * cells + i) * 6;
        for (let q = 0; q < 6; q++) sub.push(idx[k + q]);
      }
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) box.expandByPoint(v.fromArray(pos, (j * N + i) * 3));
      const tile = new THREE.BufferGeometry();
      for (const [name, a] of Object.entries(geo.attributes)) tile.setAttribute(name, a);
      tile.setIndex(sub);
      tile.boundingBox = box.clone(); tile.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const mesh = new THREE.Mesh(tile, mat);
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    return g;
  }
  lavaTime = { value: 0 };
  /** the hand-made trees (hidden when the professional models arrive) */
  private procTrees: THREE.Object3D[] = [];
  /** model trees and rocks: culled (and trees LOD-switched) one by one every frame (culledInstances.ts) */
  private culled = new CulledInstances();

  /** 🎨 Medium/High graphics: stylized model trees instead of the hand-made ones (alien trees in the Violet Woods). */
  useModels() {
    const pick = (d: { kind: string; biome: number }, i: number): ModelName =>
      d.biome === 1 ? (['alien1', 'alien2', 'alien3', 'alien4'] as const)[i % 4] : d.kind === 'pine' ? (i % 2 ? 'pine1' : 'pine2') : (['tree1', 'tree2', 'tree3'] as const)[i % 3];
    const H: Partial<Record<ModelName, number>> = { tree1: 5.6, tree2: 5.2, tree3: 5.8, pine1: 6.5, pine2: 6.0, alien1: 4.4, alien2: 4.4, alien3: 4.8, alien4: 4.6 };
    const groups = new Map<ModelName, THREE.Matrix4[]>();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3();
    decorations.filter(d => d.kind === 'tree' || d.kind === 'pine').forEach((d, i) => {
      const name = pick(d, i);
      if (!models.has(name)) return;
      const list = groups.get(name) ?? [];
      list.push(m4.clone().compose(p.set(d.x, d.y - 0.15, d.z), q.setFromEuler(e.set(0, d.rot, 0)), s.setScalar(d.s)));
      groups.set(name, list);
    });
    if (!groups.size) return;
    for (const [name, mats] of groups) this.culled.addModel(models.scene(name)!, mats, { height: H[name] ?? 5 });
    for (const o of this.procTrees) o.visible = false;
  }

  private grassAll = { m: new Float32Array(0), c: new Float32Array(0), n: 0 };
  private flowersAll = { m: new Float32Array(0), c: new Float32Array(0), n: 0 };
  private grassN = 0; private flowersN = 0;
  private grassAt = new THREE.Vector3(1e9, 0, 0);
  /** Only the tufts within the preset's grass radius of the camera are drawn (re-picked after the camera moves 3 m). */
  private cullGrass(cp: THREE.Vector3) {
    const R = PRESETS[this.engine.preset].grassR;
    if (!R || !this.grassN) { this.grass.visible = this.flowers.visible = false; return; }
    if (cp.distanceToSquared(this.grassAt) < 9) return;
    this.grassAt.copy(cp);
    const r2 = (R + 3) ** 2; // + the 3 m the camera may move before the next pick; the shader has shrunk them to 0 at R
    const pack = (im: THREE.InstancedMesh, all: { m: Float32Array; c: Float32Array; n: number }, limit: number) => {
      const m = im.instanceMatrix.array as Float32Array, c = im.instanceColor!.array as Float32Array;
      let k = 0;
      for (let i = 0, n = Math.min(limit, all.n); i < n; i++) {
        const o = i * 16, dx = all.m[o + 12] - cp.x, dy = all.m[o + 13] - cp.y, dz = all.m[o + 14] - cp.z;
        if (dx * dx + dy * dy + dz * dz > r2) continue;
        m.set(all.m.subarray(o, o + 16), k * 16); c.set(all.c.subarray(i * 3, i * 3 + 3), k * 3); k++;
      }
      im.count = k; im.visible = k > 0;
      if (k) {
        im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, k * 16); im.instanceMatrix.needsUpdate = true;
        im.instanceColor!.clearUpdateRanges(); im.instanceColor!.addUpdateRange(0, k * 3); im.instanceColor!.needsUpdate = true;
      }
    };
    pack(this.grass, this.grassAll, this.grassN); pack(this.flowers, this.flowersAll, this.flowersN);
  }

  /** Right before every render: which grass, model trees and rocks are drawn, in which detail, and which cast shadows. */
  private cull(camera: THREE.Camera) {
    this.cullGrass((camera as THREE.PerspectiveCamera).position);
    const pr = PRESETS[this.engine.preset], sun = this.engine.sun;
    const shadows = sun.castShadow && this.engine.renderer.shadowMap.enabled;
    if (shadows) { sun.updateMatrixWorld(); sun.target.updateMatrixWorld(); sun.shadow.updateMatrices(sun); }
    camera.updateMatrixWorld();
    this.culled.update(camera, shadows ? sun : null, pr.far + 40, pr.treeLod);
  }

  /** Low graphics: one soft dark disc under every tree, rock and crystal (a single draw call) — the world looks grounded. */
  private buildBlobShadows() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!; const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.55)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.25)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const list = decorations.filter(d => d.kind !== 'arch');
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), list.length);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    list.forEach((d, i) => {
      const r = (d.kind === 'tree' ? 2.6 : d.kind === 'pine' ? 2.2 : d.kind === 'rock' ? 1.9 : 1.2) * d.s;
      mesh.setMatrixAt(i, m4.compose(p.set(d.x, heightAt(d.x, d.z) + 0.04, d.z), q.identity(), s.set(r * 2, 1, r * 2)));
    });
    mesh.renderOrder = 1;
    return mesh;
  }

  /** 🪐 Nova: rust-red crystal desert, pink mesas, violet craters, and the spaceport in the middle. */
  private buildNova() {
    const g = new THREE.Group();
    const N = NOVA_N;
    const pos = new Float32Array(N * N * 3), col = new Float32Array(N * N * 3), uv = new Float32Array(N * N * 2);
    const c = new THREE.Color(), sandA = new THREE.Color(0xb4573a), sandB = new THREE.Color(0xd27a4a), mesa = new THREE.Color(0xe0a0b8), rock = new THREE.Color(0x6a3a5e), crater = new THREE.Color(0x4a2a52), shore = new THREE.Color(0x5a2a2a), port = new THREE.Color(0x5b5f6e);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const k = j * N + i, lx = -NOVA.half + i * GRID_STEP, lz = -NOVA.half + j * GRID_STEP, y = novaGrid[k];
      const x = NOVA.x + lx, z = NOVA.z + lz;
      pos.set([x, y, z], k * 3); uv.set([x / 6, z / 6], k * 2);
      const n = fbm(x * 0.05, z * 0.05, 909, 3), d = Math.hypot(lx, lz);
      c.copy(sandA).lerp(sandB, n);
      if (y > 9) c.lerp(mesa, THREE.MathUtils.smoothstep(y, 9, 11.5));
      c.lerp(rock, THREE.MathUtils.smoothstep(slopeAt(x, z), 0.55, 1.05));
      for (const cr of NOVA_CRATERS) if (Math.hypot(lx - cr.x, lz - cr.z) < cr.r * 0.85) c.lerp(crater, 0.6);
      if (y < 0.6) c.lerp(shore, 0.7);
      if (d < NOVA.portR + 2) c.copy(port);
      col.set([c.r, c.g, c.b], k * 3);
    }
    const idx: number[] = [];
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const a = j * N + i, b = a + 1, cc = a + N, dd = cc + 1; idx.push(a, cc, b, dd, b, cc); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(idx); geo.computeVertexNormals();
    const detail = noiseTexture(256, 79, 0.78, 1.0); detail.colorSpace = THREE.SRGBColorSpace;
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map: detail, roughness: 1, metalness: 0 }));
    ground.receiveShadow = true; g.add(ground);
    // the spaceport: a glowing landing ring, a sign and a rocket waiting to fly home
    const top = 3.03;
    const ring = new THREE.Mesh(new THREE.RingGeometry(NOVA.portR - 1.2, NOVA.portR - 0.6, 64), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x38e0ff, emissiveIntensity: 1.6 }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(NOVA.x, top, NOVA.z); g.add(ring);
    this.env.registerLamp(ring.material as THREE.MeshStandardMaterial);
    const ship = makeColonyShip(); ship.position.set(NOVA.x, top, NOVA.z - 6); (ship.userData.flame as THREE.Sprite).visible = false; g.add(ship);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
    const x = cv.getContext('2d')!; x.fillStyle = 'rgba(8,12,24,0.75)'; x.beginPath(); x.roundRect(4, 4, 504, 88, 16); x.fill();
    x.font = '800 44px "Exo 2", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#ffb0d0'; x.fillText('🪐 LIBI SPACEPORT', 256, 50);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); sign.scale.set(9, 1.7, 1); sign.position.set(NOVA.x, top + 12, NOVA.z - 6); g.add(sign);
    return g;
  }

  /** A text sign (emoji + words) as a sprite that always faces the camera. */
  private sign(text: string, color: string, w = 7) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 96;
    const x = cv.getContext('2d')!; x.fillStyle = 'rgba(255,255,255,0.88)'; x.beginPath(); x.roundRect(4, 4, 504, 88, 40); x.fill();
    x.font = '800 46px "Exo 2", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = color; x.fillText(text, 256, 52);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false })); s.scale.set(w, w * 96 / 512, 1);
    return s;
  }
  /** A round portal (a rainbow ring with a swirling disc). */
  private portal(x: number, z: number, label: string, rot = 0) {
    const g = new THREE.Group(), y = heightAt(x, z);
    const cols = [0xff5f7a, 0xffb84a, 0xffe14f, 0x5cff9d, 0x4fb8ff, 0xb48cff];
    cols.forEach((c, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(1.9 - i * 0.12, 0.07, 8, 40), this.portalMat(c)); g.add(r); });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.25, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
    g.add(disc); this.toySpin.push(disc);
    g.position.set(x, y + 2.1, z); g.rotation.y = rot;
    const s = this.sign(label, '#7a3cff', 6); s.position.set(x, y + 4.6, z);
    const out = new THREE.Group(); out.add(g, s);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.6, 0.25, 24), this.portalMat(-1));
    base.position.set(x, y + 0.12, z); out.add(base);
    return out;
  }
  private portalMats = new Map<number, THREE.MeshStandardMaterial>();
  /** Ring colour (or -1 for the white base): the same material for both portals. */
  private portalMat(c: number) {
    let m = this.portalMats.get(c);
    if (!m) { m = c < 0 ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }) : new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.9 }); this.portalMats.set(c, m); }
    return m;
  }
  private toySpin: THREE.Object3D[] = [];
  private toyBob: THREE.Object3D[] = [];
  /** 🧸 Toy Moon: play stations, a rainbow, toy blocks, balloons and the portals. */
  private buildToyMoon() {
    const g = new THREE.Group();
    const at = (o: THREE.Object3D, x: number, z: number, dy = 0) => { o.position.set(x, heightAt(x, z) + dy, z); g.add(o); return o; };
    const pastel = [0xff8fab, 0xffc36b, 0xfff07a, 0x8af5b8, 0x8fd3ff, 0xc8a8ff];
    const mats = new Map<number, THREE.MeshStandardMaterial>(); // one material per colour, so equal pieces merge
    const mat = (c: number) => { let m = mats.get(c); if (!m) { m = new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }); mats.set(c, m); } return m; };
    const ballMat = new THREE.MeshStandardMaterial({ color: 0xffe14f, emissive: 0xffc800, emissiveIntensity: 0.8 });
    // play stations: a little round house in a bright colour with a big sign
    TOY_STATIONS.forEach((s, i) => {
      const game = TOY_GAMES.find(x => x.id === s.game)!, c = pastel[i % pastel.length];
      const h = new THREE.Group();
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.8, 1.9, 1.8, 24), mat(0xffffff)); wall.position.y = 0.9;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.8, 24), mat(c)); roof.position.y = 2.7;
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.3, 0.2), mat(c)); door.position.set(0, 0.65, 1.85);
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), ballMat); ball.position.y = 3.75;
      h.add(wall, roof, door, ball);
      h.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
      at(h, s.x, s.z); h.rotation.y = Math.atan2(TOY.x - s.x, TOY.z - s.z);
      const sg = this.sign(`${game.icon} ${game.name}`, '#2a2a5a', 6.5); at(sg, s.x, s.z, 5.2); this.toyBob.push(sg);
    });
    // a rainbow in the middle
    const rb = [0xff5f7a, 0xffa04a, 0xffe14f, 0x5cff9d, 0x4fb8ff, 0x8f6bff];
    rb.forEach((c, i) => { const a = new THREE.Mesh(new THREE.TorusGeometry(6 - i * 0.45, 0.22, 8, 48, Math.PI), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.25 })); at(a, TOY.x, TOY.z + 2, 0); });
    // toy blocks and balloons around
    const r = mulberry32(4242);
    for (let k = 0; k < 14; k++) {
      const a = r() * Math.PI * 2, d = 7 + r() * 17, x = TOY.x + Math.cos(a) * d, z = TOY.z + Math.sin(a) * d;
      if (TOY_STATIONS.some(s => Math.hypot(s.x - x, s.z - z) < 4) || Math.hypot(x - TOY_HOME_PORTAL.x, z - TOY_HOME_PORTAL.z) < 4) continue;
      if (k % 2) { const b = new THREE.Mesh(new RoundedBoxGeometry(1, 1, 1, 2, 0.12), mat(pastel[k % pastel.length])); b.rotation.y = r() * 3; b.castShadow = true; at(b, x, z, 0.5); }
      else {
        const bl = new THREE.Group();
        const s = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mat(pastel[(k + 2) % pastel.length])); s.scale.y = 1.2; s.position.y = 3.2;
        const st = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 2.6, 4), mat(0xffffff)); st.position.y = 1.4;
        bl.add(s, st); at(bl, x, z); this.toyBob.push(s);
      }
    }
    g.add(this.portal(TOY_HOME_PORTAL.x, TOY_HOME_PORTAL.z, '🏠 Back to the plaza'));
    g.add(this.portal(TOY_PORTAL.x, TOY_PORTAL.z, '🧸 TOY MOON', Math.PI / 4));
    const title = this.sign('🧸 TOY MOON', '#ff4f8a', 12); at(title, TOY.x, TOY.z + 2, 9);
    mergeStatic(g, new Set<THREE.Object3D>([...this.toySpin, ...this.toyBob])); // perf (VS-01)
    return g;
  }

  private lavaGlow(x: number, y: number, z: number) {
    const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
    if (dv > VOLCANO.r) return 0;
    if (dv < 9 && y < LAVA_Y + 1) return 1.4;
    if (dv < 14 || dv > 52) return 0;
    const a = Math.atan2(z - VOLCANO.z, x - VOLCANO.x);
    const ch = Math.abs(Math.sin(a * 4 + fbm(x * 0.04, z * 0.04, 707, 2) * 5));
    return ch < 0.11 ? (1 - ch / 0.11) * (1 - (dv - 14) / 38) * 1.2 : 0;
  }

  private colorFor(x: number, y: number, z: number, out: THREE.Color) {
    const slope = slopeAt(x, z);
    const n = fbm(x * 0.05, z * 0.05, 404, 3);       // patchy variation
    const n2 = fbm(x * 0.2, z * 0.2, 505, 2);
    const b = biomeAt(x, z);
    if (onToy(x, z) && y > 0.4) { // 🧸 Toy Moon: candy-coloured rings
      const d = Math.hypot(x - TOY.x, z - TOY.z);
      out.setHSL((Math.floor(d / 4.5) * 0.17 + 0.05) % 1, 0.62, 0.68 + (n - 0.5) * 0.05);
      return out;
    }
    if (b === 3 && y > -0.3) {
      const dv = Math.hypot(x - VOLCANO.x, z - VOLCANO.z);
      out.copy(PAL3.basalt).lerp(PAL3.ash, n * 0.8).lerp(PAL3.scorch, Math.max(0, 1 - dv / 20) * 0.8);
      return;
    }
    if (b === 4 && y > -0.3) {
      if (y < 0.4) out.copy(PAL3.ice).offsetHSL(0, 0, (n2 - 0.5) * 0.08);
      else out.copy(PAL3.snow).lerp(PAL3.snow2, n).lerp(PAL3.iceBlue, n2 * 0.35).lerp(PAL3.iceRock, THREE.MathUtils.smoothstep(slope, 0.45, 1.0));
      return;
    }
    if (y < -0.3) out.copy(PAL.sandWet).multiplyScalar(0.6 + Math.max(-0.35, y * 0.05));
    else if (y < 1.2 && Math.hypot(x, z) > PLAZA_RADIUS + 4) out.copy(PAL.sand).lerp(PAL.sandWet, Math.max(0, 0.6 - y * 0.5));
    else {
      const set = b === 1 ? PAL.violet : b === 2 ? PAL.dune : PAL.grass;
      out.copy(set[0]).lerp(set[1], n).lerp(set[2], n2 * 0.6);
      const rockT = THREE.MathUtils.smoothstep(slope, 0.55, 1.05);
      out.lerp(n > 0.5 ? PAL.rock : PAL.rockDark, rockT);
      const snowT = THREE.MathUtils.smoothstep(y + n * 4, 19, 23) * (1 - rockT * 0.6);
      out.lerp(PAL.snow, snowT);
    }
  }

  private buildWater() {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const x = c.getContext('2d')!;
    const img = x.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const u = (i / 256) * Math.PI * 2, v = (j / 256) * Math.PI * 2;
      const dx = Math.cos(u * 3 + v * 2) * 0.5 + Math.cos(u * 7 - v * 5) * 0.25 + Math.cos(u * 13 + v * 11) * 0.12;
      const dy = Math.cos(v * 4 - u) * 0.5 + Math.cos(v * 9 + u * 6) * 0.25 + Math.cos(v * 15 - u * 7) * 0.12;
      const k = (j * 256 + i) * 4;
      img.data[k] = 128 + dx * 55; img.data[k + 1] = 128 + dy * 55; img.data[k + 2] = 255; img.data[k + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    this.waterNormal = new THREE.CanvasTexture(c);
    this.waterNormal.wrapS = this.waterNormal.wrapT = THREE.RepeatWrapping;
    this.waterNormal.repeat.set(160, 160);
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshPhysicalMaterial({
      color: 0x1d6f8a, transparent: true, opacity: 0.84, roughness: 0.04, metalness: 0.0,
      normalMap: this.waterNormal, normalScale: new THREE.Vector2(0.28, 0.28), envMapIntensity: 1.4, specularIntensity: 1, ior: 1.33,
    }));
    this.water.rotation.x = -Math.PI / 2;
    this.water.receiveShadow = true;
    return this.water;
  }

  private buildDecorations() {
    const g = new THREE.Group();
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    const rnd = mulberry32(99);
    const trees = decorations.filter(d => d.kind === 'tree'), pines = decorations.filter(d => d.kind === 'pine');
    const rocks = decorations.filter(d => d.kind === 'rock'), crystals = decorations.filter(d => d.kind === 'crystal');
    const jitter = (geo: THREE.BufferGeometry, amt: number, seed: number) => {
      const r = mulberry32(seed); const pa = geo.attributes.position as THREE.BufferAttribute;
      const map = new Map<string, [number, number, number]>();
      for (let i = 0; i < pa.count; i++) {
        const key = `${pa.getX(i).toFixed(3)},${pa.getY(i).toFixed(3)},${pa.getZ(i).toFixed(3)}`;
        if (!map.has(key)) map.set(key, [(r() - 0.5) * amt, (r() - 0.5) * amt, (r() - 0.5) * amt]);
        const o = map.get(key)!; pa.setXYZ(i, pa.getX(i) + o[0], pa.getY(i) + o[1], pa.getZ(i) + o[2]);
      }
      geo.computeVertexNormals(); return geo;
    };

    const bark = new THREE.MeshStandardMaterial({ color: 0x5a3d2b, roughness: 0.95 });
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 2.2, 7).translate(0, 1.1, 0);
    const allTrunks = [...trees, ...pines];
    const trunks = new THREE.InstancedMesh(trunkGeo, bark, allTrunks.length);
    allTrunks.forEach((d, i) => trunks.setMatrixAt(i, m4.compose(p.set(d.x, d.y - 0.2, d.z), q.setFromEuler(e.set(0, d.rot, (rnd() - 0.5) * 0.08)), s.setScalar(d.s))));
    trunks.castShadow = true;

    const canopyGeo = mergeGeometries([
      jitter(new THREE.IcosahedronGeometry(1.35, 1).translate(0, 2.9, 0), 0.35, 1),
      jitter(new THREE.IcosahedronGeometry(0.95, 1).translate(0.75, 2.4, 0.3), 0.3, 2),
      jitter(new THREE.IcosahedronGeometry(0.9, 1).translate(-0.65, 2.5, -0.4), 0.3, 3),
    ]);
    const leafMat = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
    addWind(leafMat, 0.035);
    const canopies = new THREE.InstancedMesh(canopyGeo, leafMat, trees.length);
    const treeCols: Record<number, number[]> = { 0: [0x3f7a2e, 0x4c8a35, 0x356a28, 0x5a8f30], 1: [0xa8457f, 0x7f3fa8, 0xc0608a, 0x5b3d9a], 2: [0x7c8f3a, 0x8f9a45] };
    const col = new THREE.Color();
    trees.forEach((d, i) => {
      canopies.setMatrixAt(i, m4.compose(p.set(d.x, d.y - 0.2, d.z), q.setFromEuler(e.set(0, d.rot, 0)), s.set(d.s, d.s * (0.9 + rnd() * 0.3), d.s)));
      const set = treeCols[d.biome]; canopies.setColorAt(i, col.setHex(set[Math.floor(rnd() * set.length)]).offsetHSL(0, 0, (rnd() - 0.5) * 0.06));
    });
    canopies.castShadow = true; canopies.receiveShadow = true;

    const pineGeo = mergeGeometries([
      new THREE.ConeGeometry(1.35, 2.6, 9).translate(0, 2.3, 0),
      new THREE.ConeGeometry(1.05, 2.2, 9).translate(0, 3.5, 0),
      new THREE.ConeGeometry(0.7, 1.7, 9).translate(0, 4.6, 0),
    ]);
    const pineMat = new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true });
    addWind(pineMat, 0.02);
    const pinesMesh = new THREE.InstancedMesh(pineGeo, pineMat, pines.length);
    pines.forEach((d, i) => {
      pinesMesh.setMatrixAt(i, m4.compose(p.set(d.x, d.y - 0.2, d.z), q.setFromEuler(e.set(0, d.rot, 0)), s.set(d.s, d.s * (1 + rnd() * 0.35), d.s)));
      pinesMesh.setColorAt(i, col.setHex(d.biome === 4 ? 0x7f9ea6 : d.biome === 1 ? 0x3d3a7a : d.y > 14 ? 0x24523f : 0x2c5e33).offsetHSL(0, 0, (rnd() - 0.5) * 0.05));
    });
    pinesMesh.castShadow = true; pinesMesh.receiveShadow = true;

    const rockGeo = jitter(new THREE.DodecahedronGeometry(1, 1), 0.28, 9);
    const rockMesh = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.92, map: noiseTexture(64, 3, 0.7, 1) }), rocks.length);
    rocks.forEach((d, i) => {
      rockMesh.setMatrixAt(i, m4.compose(p.set(d.x, d.y + 0.05 * d.s, d.z), q.setFromEuler(e.set(rnd(), d.rot, rnd() * 0.5)), s.set(d.s, d.s * (0.55 + rnd() * 0.3), d.s * 0.9)));
      rockMesh.setColorAt(i, col.setHex(d.biome === 5 ? [0x8a3f2e, 0x6e2f2a, 0x9a5a3a][i % 3] : d.biome === 3 ? [0x26211f, 0x332b27, 0x1f1a18][i % 3] : d.biome === 4 ? [0x9fb0c4, 0xb8c6d6, 0x8a9bb0][i % 3] : [0x7a7480, 0x6a6470, 0x857d78][i % 3]));
    });
    rockMesh.castShadow = true; rockMesh.receiveShadow = true;
    // perf (VS-01): the rocks are drawn copy by copy (only those in view or shading the view), not all 330 in both passes
    const rockMats = rocks.map((_, i) => { const m = new THREE.Matrix4(); rockMesh.getMatrixAt(i, m); return m; });
    this.culled.addMesh(rockGeo, rockMesh.material as THREE.Material, rockMats, (rockMesh.instanceColor!.array as Float32Array).slice(0, rocks.length * 3), true, true);
    g.add(this.culled.group);

    const crystalGeo = new THREE.OctahedronGeometry(0.6, 0).scale(1, 2.6, 1).translate(0, 1.0, 0);
    const mkCrystal = (color: number, list: typeof crystals) => {
      const mat = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 1.3, roughness: 0.08, metalness: 0, transmission: 0.0, clearcoat: 1, flatShading: true });
      this.env.registerLamp(mat);
      const m = new THREE.InstancedMesh(crystalGeo, mat, list.length);
      list.forEach((d, i) => m.setMatrixAt(i, m4.compose(p.set(d.x, d.y - 0.3, d.z), q.setFromEuler(e.set((rnd() - 0.5) * 0.6, d.rot, (rnd() - 0.5) * 0.6)), s.setScalar(d.s))));
      m.castShadow = true;
      return m;
    };
    // volcano: obsidian spikes with glowing cracks
    const obs = decorations.filter(d => d.kind === 'obsidian');
    const obsMat = new THREE.MeshStandardMaterial({ color: 0x17120f, roughness: 0.18, metalness: 0.35, emissive: 0xff5a14, emissiveIntensity: 1, flatShading: true });
    obsMat.onBeforeCompile = (sh) => { // molten glow only near the base of each shard
      sh.vertexShader = 'varying float vLy;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vLy = position.y;');
      sh.fragmentShader = 'varying float vLy;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance *= (1.0 - smoothstep(0.0, 0.7, vLy)) * 1.3;');
    };
    const shard = (r: number, h: number, tx: number, tz: number, rx: number, rz: number) =>
      new THREE.ConeGeometry(r, h, 5).translate(0, h / 2 - 0.25, 0).rotateX(rx).rotateZ(rz).translate(tx, 0, tz);
    const obsGeo = mergeGeometries([shard(0.5, 2.8, 0, 0, 0.05, -0.08), shard(0.35, 1.7, 0.55, 0.2, 0.25, -0.35), shard(0.3, 1.3, -0.45, -0.3, -0.3, 0.4)])!;
    const obsMesh = new THREE.InstancedMesh(obsGeo, obsMat, obs.length);
    obs.forEach((d, i) => obsMesh.setMatrixAt(i, m4.compose(p.set(d.x, d.y - 0.2, d.z), q.setFromEuler(e.set((rnd() - 0.5) * 0.5, d.rot, (rnd() - 0.5) * 0.5)), s.setScalar(d.s))));
    obsMesh.castShadow = true;
    // ice: tall ice spikes and frozen arches
    const spikes = decorations.filter(d => d.kind === 'icespike');
    const iceMat = new THREE.MeshPhysicalMaterial({ color: 0x8fd0f5, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.88, emissive: 0x2a88d0, emissiveIntensity: 0.35, flatShading: true });
    const spikeMesh = new THREE.InstancedMesh(new THREE.ConeGeometry(0.75, 4.6, 6).translate(0, 1.9, 0), iceMat, spikes.length);
    spikes.forEach((d, i) => spikeMesh.setMatrixAt(i, m4.compose(p.set(d.x, d.y - 0.4, d.z), q.setFromEuler(e.set((rnd() - 0.5) * 0.5, d.rot, (rnd() - 0.5) * 0.5)), s.setScalar(d.s))));
    spikeMesh.castShadow = true;
    for (const d of decorations.filter(d => d.kind === 'arch')) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(6 * d.s, 1.1 * d.s, 8, 20, Math.PI), iceMat);
      arch.position.set(d.x, d.y - 1, d.z); arch.rotation.y = d.rot; arch.castShadow = true;
      g.add(arch);
    }
    g.add(obsMesh, spikeMesh, this.buildLava());
    this.procTrees = [trunks, canopies, pinesMesh];
    g.add(trunks, canopies, pinesMesh,
      mkCrystal(0x2fc8ff, crystals.filter((_, i) => i % 2 === 0)), mkCrystal(0xd23fd8, crystals.filter((_, i) => i % 2 === 1)));
    return g;
  }

  smoke: THREE.Vector3 = new THREE.Vector3(VOLCANO.x, 0, VOLCANO.z);
  private buildLava() {
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
    const img = x.createImageData(256, 256);
    for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) {
      const n = fbm(i / 32, j / 32, 99, 4); const v = Math.pow(n, 1.6);
      const o = (j * 256 + i) * 4; img.data[o] = 255; img.data[o + 1] = 60 + v * 190; img.data[o + 2] = v * 60; img.data[o + 3] = 255;
    }
    x.putImageData(img, 0, 0);
    const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
    this.lavaTex = tex;
    const lava = new THREE.Mesh(new THREE.CircleGeometry(11, 40), new THREE.MeshStandardMaterial({ color: 0x220800, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 2.6, roughness: 0.6 }));
    lava.rotation.x = -Math.PI / 2; lava.position.set(VOLCANO.x, LAVA_Y, VOLCANO.z);
    this.smoke.y = LAVA_Y + 2;
    return lava;
  }
  lavaTex?: THREE.Texture;

  private buildGrass() {
    const g = new THREE.Group();
    // open-ended: the base caps faced the ground and were never seen (half the grass triangles)
    const blade = new THREE.ConeGeometry(0.06, 0.6, 3, 1, true).translate(0, 0.3, 0);
    const tuft = mergeGeometries([0, 1, 2, 3, 4, 5].map(k => blade.clone().rotateZ((k - 2.5) * 0.16).rotateY(k * 1.1).translate((k - 2.5) * 0.07, 0, (k % 2) * 0.08 - 0.04)));
    const max = 20000;
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
    addWindFade(mat, 0.18);
    this.grass = new THREE.InstancedMesh(tuft, mat, max);
    (this.grass as any).maxCount = max;
    const fmat = new THREE.MeshStandardMaterial({ roughness: 0.6, emissive: 0x111111 });
    addWindFade(fmat, 0.12);
    this.flowers = new THREE.InstancedMesh(mergeGeometries([new THREE.CylinderGeometry(0.012, 0.012, 0.45, 3, 1, true).translate(0, 0.22, 0).toNonIndexed(), new THREE.IcosahedronGeometry(0.08, 0).translate(0, 0.47, 0)]), fmat, 3500);
    (this.flowers as any).maxCount = 3500;
    const rnd = mulberry32(5);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    // denser near the centre so the start area looks lush
    let n = 0, f = 0;
    for (let k = 0; k < 120000 && (n < max || f < 3500); k++) {
      const r = Math.sqrt(rnd()) * ISLAND_RADIUS * (rnd() < 0.55 ? 0.45 : 1), a = rnd() * Math.PI * 2;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      const h = heightAt(x, z);
      if (h < 1.3 || h > 18 || slopeAt(x, z) > 0.6 || Math.hypot(x, z) < PLAZA_RADIUS + 1) continue;
      const b = biomeAt(x, z);
      if (b === 2) continue;
      q.setFromAxisAngle(up, rnd() * 6.28);
      if (n < max) {
        this.grass.setMatrixAt(n, m4.compose(p.set(x, h - 0.05, z), q, s.setScalar(0.8 + rnd() * 1.0)));
        this.grass.setColorAt(n, col.setHex(b === 1 ? (rnd() < 0.5 ? 0x7c5cc4 : 0x9a6ad0) : (rnd() < 0.5 ? 0x5f9e3f : 0x4d8a34)).offsetHSL(0, 0, (rnd() - 0.5) * 0.08));
        n++;
      } else if (f < 3500) {
        this.flowers.setMatrixAt(f, m4.compose(p.set(x, h - 0.05, z), q, s.setScalar(0.8 + rnd() * 0.6)));
        this.flowers.setColorAt(f, col.setHex([0xf2f2f2, 0xf5c542, 0xe86a9a, 0x6ac8f0, 0xff7a4a][Math.floor(rnd() * 5)]));
        f++;
      }
    }
    this.grass.receiveShadow = true;
    // keep every placed tuft; cullGrass() copies only the ones near the camera to the front of the instance buffers
    this.grassAll = { m: (this.grass.instanceMatrix.array as Float32Array).slice(0, n * 16), c: (this.grass.instanceColor!.array as Float32Array).slice(0, n * 3), n };
    this.flowersAll = { m: (this.flowers.instanceMatrix.array as Float32Array).slice(0, f * 16), c: (this.flowers.instanceColor!.array as Float32Array).slice(0, f * 3), n: f };
    for (const im of [this.grass, this.flowers]) { im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.count = 0; }
    g.add(this.grass, this.flowers);
    return g;
  }

  private buildPlaza() {
    const g = new THREE.Group();
    const top = PLAZA_HEIGHT + 0.03;
    const tc = document.createElement('canvas'); tc.width = tc.height = 1024;
    const tx = tc.getContext('2d')!;
    tx.fillStyle = '#5b5f6e'; tx.fillRect(0, 0, 1024, 1024);
    const rings = 10;
    for (let r = rings; r >= 1; r--) {
      const rad = (r / rings) * 512, segs = 8 + r * 7;
      for (let k = 0; k < segs; k++) {
        tx.beginPath(); tx.moveTo(512, 512);
        tx.arc(512, 512, rad, (k / segs) * Math.PI * 2, ((k + 1) / segs) * Math.PI * 2); tx.closePath();
        const v = 0x6a + ((k * 37 + r * 11) % 7) * 3;
        tx.fillStyle = `rgb(${v},${v + 3},${v + 10})`; tx.fill();
        tx.strokeStyle = 'rgba(25,25,35,0.85)'; tx.lineWidth = 4; tx.stroke();
      }
    }
    const plazaTex = new THREE.CanvasTexture(tc); plazaTex.colorSpace = THREE.SRGBColorSpace; plazaTex.anisotropy = 8;
    const side = new THREE.MeshStandardMaterial({ color: 0x4a4d58, roughness: 0.8 });
    const topMat = new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.75, metalness: 0.1 });
    const floor = new THREE.Mesh(new THREE.CylinderGeometry(PLAZA_RADIUS - 0.5, PLAZA_RADIUS + 0.5, 0.8, 64), [side, topMat, side]);
    floor.position.y = top - 0.4; floor.receiveShadow = true;
    const glowMat = new THREE.MeshStandardMaterial({ color: 0x0b2a3a, emissive: 0x2fd8ff, emissiveIntensity: 1.2 });
    this.env.registerLamp(glowMat);
    const ring1 = new THREE.Mesh(new THREE.RingGeometry(10.6, 10.9, 96), glowMat); ring1.rotation.x = -Math.PI / 2; ring1.position.y = top + 0.012;
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(PLAZA_RADIUS - 1.2, PLAZA_RADIUS - 1.0, 96), glowMat); ring2.rotation.x = -Math.PI / 2; ring2.position.y = top + 0.012;
    g.add(floor, ring1, ring2);
    // landing pod (where scouts arrive)
    const podMat = new THREE.MeshStandardMaterial({ color: 0xd9dde6, metalness: 0.6, roughness: 0.35 });
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.6, 2.6, 16), podMat); pod.position.set(11, top + 1.3, 9); pod.rotation.z = 0.12; pod.castShadow = true;
    const podTop = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.4, 16), podMat); podTop.position.set(11.16, top + 3.3, 9); podTop.rotation.z = 0.12;
    const podWin = new THREE.Mesh(new THREE.CircleGeometry(0.45, 16), new THREE.MeshStandardMaterial({ color: 0x0a1a2a, emissive: 0xffa040, emissiveIntensity: 1.4 }));
    podWin.position.set(11.1, top + 1.7, 10.2);
    g.add(pod, podTop, podWin);
    // light pylons (one post and one lamp material for all, so the pylons merge into 2 draw calls)
    const postMat = new THREE.MeshStandardMaterial({ color: 0x2b2e38, metalness: 0.7, roughness: 0.35 });
    const lm = new THREE.MeshStandardMaterial({ color: 0xbff4ff, emissive: 0x7fe6ff, emissiveIntensity: 1.5 });
    this.env.registerLamp(lm);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      const lx = Math.cos(a) * (PLAZA_RADIUS - 1.6), lz = Math.sin(a) * (PLAZA_RADIUS - 1.6);
      if (Math.hypot(lx - SHOP_POS.x, lz - SHOP_POS.z) < 6 || Math.hypot(lx - 11, lz - 9) < 3 || Math.hypot(lx - TOY_PORTAL.x, lz - TOY_PORTAL.z) < 3) continue;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.22), postMat);
      post.position.set(lx, top + 1.6, lz); post.castShadow = true;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.2, 0.12), lm); bar.position.set(lx, top + 2.6, lz);
      g.add(post, bar);
    }
    g.add(this.buildShop(top));
    g.add(this.buildLab(top));
    // perf (VS-01): static pieces that share a material become one mesh (moving ones stay as they are)
    mergeStatic(g, new Set<THREE.Object3D>([this.shopCoin, this.labStar, this.labHolo]));
    return g;
  }

  labStar!: THREE.Object3D;
  labHolo!: THREE.Sprite;
  /** The Molly Institute (Professor Dr. Molly's): a holo-desk with her hologram and a spinning Molly Star. */
  private buildLab(top: number) {
    const g = new THREE.Group();
    g.position.set(LAB_POS.x, top, LAB_POS.z);
    g.scale.setScalar(1.2);
    const hull = new THREE.MeshStandardMaterial({ color: 0x2a2f3c, roughness: 0.4, metalness: 0.7 });
    const white = new THREE.MeshStandardMaterial({ color: 0xe8edf5, roughness: 0.35, metalness: 0.2 });
    const neon = new THREE.MeshStandardMaterial({ color: 0x2a1a00, emissive: 0xffc94a, emissiveIntensity: 1.5 });
    const holoMat = new THREE.MeshBasicMaterial({ color: 0x38e0ff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.env.registerLamp(neon);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.9, 0.35, 8), hull); base.position.y = 0.17;
    const desk = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 1.0, 8), white); desk.position.y = 0.85;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.2, 0.06, 8, 40), neon); ring.rotation.x = Math.PI / 2; ring.position.y = 1.38;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.1, 3.2, 24, 1, true), holoMat); beam.position.y = 3.0;
    desk.castShadow = base.receiveShadow = true;
    g.add(base, desk, ring, beam);
    // hologram of Dr. Molly
    const tex = new THREE.TextureLoader().load('/assets/molly/molly-avatar-256.png'); tex.colorSpace = THREE.SRGBColorSpace;
    this.labHolo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: 0.92, depthWrite: false }));
    this.labHolo.scale.setScalar(2.2); this.labHolo.position.y = 3.0;
    g.add(this.labHolo);
    // spinning Molly Star on top
    const starTex = new THREE.TextureLoader().load('/assets/molly/molly-star-512.png'); starTex.colorSpace = THREE.SRGBColorSpace;
    const star = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({ map: starTex, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    star.position.y = 5.0; this.labStar = star; g.add(star);
    // sign
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#0a0f1c'; x.fillRect(0, 0, 512, 128);
    x.font = '800 50px "Exo 2", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = '#ffc94a'; x.shadowBlur = 18; x.fillStyle = '#fff3d0'; x.fillText('MOLLY INSTITUTE', 256, 50, 480);
    x.font = '600 21px "Exo 2", system-ui, sans-serif'; x.shadowBlur = 6; x.fillStyle = '#ffc94a'; x.fillText('Prof. Molly Institute of Science & Discovery', 256, 102, 480);
    const signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace;
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(3, 0.75), new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.55 }));
    sign.position.set(0, 1.0, 1.42); g.add(sign);
    const sign2 = sign.clone(); sign2.position.set(0, 1.0, -1.42); sign2.rotation.y = Math.PI; g.add(sign2);
    const light = new THREE.PointLight(0xffd890, 6, 10, 1.6); light.position.y = 2.5; g.add(light);
    return g;
  }

  private buildShop(top: number) {
    const g = new THREE.Group();
    g.position.set(SHOP_POS.x, top, SHOP_POS.z);
    const hull = new THREE.MeshStandardMaterial({ color: 0x353a48, roughness: 0.45, metalness: 0.6 });
    const panel = new THREE.MeshStandardMaterial({ color: 0xc9ced8, roughness: 0.4, metalness: 0.5 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9a63a, metalness: 1, roughness: 0.25 });
    const neon = new THREE.MeshStandardMaterial({ color: 0x0b2a3a, emissive: 0x38e0ff, emissiveIntensity: 1.6 });
    this.env.registerLamp(neon);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.45, 6), hull); base.position.y = 0.22;
    const counter = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.45, 1.1, 6), hull); counter.position.y = 0.95;
    const counterTop = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.1, 6), gold); counterTop.position.y = 1.55;
    const holo = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 0.9, 0.04, 32), neon); holo.position.y = 1.62;
    g.add(base, counter, counterTop, holo);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const pil = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, 0.4), panel);
      pil.position.set(Math.cos(a) * 3.6, 2.4, Math.sin(a) * 3.6); pil.rotation.y = -a; pil.castShadow = true;
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 3.6, 0.42), neon); strip.position.copy(pil.position); strip.rotation.y = -a;
      g.add(pil, strip);
    }
    const roof = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.3, 1.6, 6), hull); roof.position.y = 5.3; roof.castShadow = true;
    const trim = new THREE.Mesh(new THREE.CylinderGeometry(5.35, 5.35, 0.18, 6), neon); trim.position.y = 4.55;
    g.add(roof, trim);
    const c = document.createElement('canvas'); c.width = 512; c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#0a0f1c'; x.fillRect(0, 0, 512, 128);
    x.font = '800 70px "Exo 2", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.shadowColor = '#38e0ff'; x.shadowBlur = 20; x.fillStyle = '#c8f6ff'; x.fillText('LEVI SHOP', 256, 66);
    const signTex = new THREE.CanvasTexture(c); signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, emissive: 0xffffff, emissiveMap: signTex, emissiveIntensity: 0.55 });
    for (const a of [0, Math.PI]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), signMat);
      sign.position.set(Math.sin(a) * 4.55, 3.9, Math.cos(a) * 4.55); sign.rotation.y = a;
      g.add(sign);
    }
    this.shopCoin = makeCoinMesh(1.7);
    this.shopCoin.position.y = 8.4;
    g.add(this.shopCoin);
    return g;
  }
  clouds!: THREE.Group;

  private buildCamps() {
    const g = new THREE.Group();
    const shell = new THREE.MeshStandardMaterial({ color: 0xd9dde6, metalness: 0.5, roughness: 0.4 });
    const crateMat = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 0.6, metalness: 0.4 });
    const flags = new Set<THREE.Object3D>();
    camps.forEach((c, i) => {
      const crew = CREWS[i];
      const y = heightAt(c.x, c.z);
      const accent = new THREE.MeshStandardMaterial({ color: crew.color, roughness: 0.5 });
      const glow = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: crew.color, emissiveIntensity: 2 });
      this.env.registerLamp(glow);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.2, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), shell); dome.position.set(c.x, y - 0.1, c.z); dome.castShadow = true;
      const band = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.08, 6, 32), glow); band.rotation.x = Math.PI / 2; band.position.set(c.x, y + 0.15, c.z);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.3, 0.3), accent); door.position.set(c.x, y + 0.6, c.z + 2.05);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 5), shell); pole.position.set(c.x + 3, y + 2.5, c.z);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1), new THREE.MeshStandardMaterial({ color: crew.color, side: THREE.DoubleSide, emissive: crew.color, emissiveIntensity: 0.25 }));
      flag.position.set(c.x + 3.8, y + 4.4, c.z); (flag as any).isFlag = true; flags.add(flag);
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), glow); beacon.position.set(c.x + 3, y + 5.05, c.z);
      g.add(dome, band, door, pole, flag, beacon);
      for (let k = 0; k < 4; k++) {
        const crate = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.8, 0.8, 2, 0.06), crateMat);
        crate.position.set(c.x - 3 + (k % 2) * 0.85, y + 0.4 + Math.floor(k / 2) * 0.8, c.z + 1 - (k % 2) * 0.3); crate.rotation.y = k * 0.3; crate.castShadow = true;
        g.add(crate);
      }
    });
    mergeStatic(g, flags); // perf (VS-01): flags wave, the rest is merged per material
    this.campGroup = g;
    return g;
  }
  campGroup!: THREE.Group;

  /** Scorched crater where a meteor hit. Fades after a few minutes. */
  addCrater(x: number, y: number, z: number) {
    const tex = (() => {
      const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!;
      const gr = g.createRadialGradient(64, 64, 4, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,120,40,0.95)'); gr.addColorStop(0.18, 'rgba(60,20,10,0.95)'); gr.addColorStop(0.6, 'rgba(20,15,12,0.8)'); gr.addColorStop(1, 'rgba(20,15,12,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
    })();
    const m = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, emissive: 0xff5a10, emissiveMap: tex, emissiveIntensity: 1.5, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, Math.max(y, 0) + 0.06, z);
    const rocks = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3 + Math.random() * 0.5, 0), new THREE.MeshStandardMaterial({ color: 0x2a221e, emissive: 0xff4a00, emissiveIntensity: 0.8, flatShading: true }));
      const a = Math.random() * 6.28, d = 1 + Math.random() * 3; r.position.set(x + Math.cos(a) * d, Math.max(heightAt(x + Math.cos(a) * d, z + Math.sin(a) * d), 0) + 0.15, z + Math.sin(a) * d);
      r.rotation.set(Math.random() * 3, Math.random() * 3, 0); r.castShadow = true; rocks.add(r);
    }
    const grp = new THREE.Group(); grp.add(m, rocks); (grp as any).born = performance.now();
    this.craters.add(grp);
  }

  update(t: number, dt: number) {
    this.waterNormal.offset.set(t * 0.01, t * 0.007);
    this.shopCoin.rotation.y = t * 1.2;
    if (this.labStar) { this.labStar.rotation.y = t * 1.5; this.labStar.position.y = 5.0 + Math.sin(t * 2) * 0.15; }
    if (this.labHolo) { this.labHolo.material.opacity = 0.82 + Math.sin(t * 7) * 0.06 + (Math.random() < 0.02 ? -0.3 : 0); this.labHolo.position.y = 3.0 + Math.sin(t * 1.3) * 0.08; }
    wind.value = t;
    for (const o of this.toySpin) o.rotation.z = t * 2;
    this.toyBob.forEach((o, i) => { o.userData.y0 ??= o.position.y; o.position.y = o.userData.y0 + Math.sin(t * 1.6 + i) * 0.15; });
    this.lavaTime.value = t;
    if (this.lavaTex) this.lavaTex.offset.set(t * 0.01, t * 0.006);
    this.campGroup?.children.forEach(o => { if ((o as any).isFlag) o.rotation.y = Math.sin(t * 2 + o.position.x) * 0.3; });
    for (const c of [...this.craters.children]) {
      const age = (performance.now() - (c as any).born) / 1000;
      c.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.emissiveIntensity !== undefined) m.emissiveIntensity = Math.max(0, 1.5 - age / 40); });
      if (age > 240) disposeTree(c);
    }
    void dt;
  }
}
