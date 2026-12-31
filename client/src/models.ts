import * as THREE from 'three';
import { Squash } from '../../shared/juice';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Anim, BotKind } from '../../shared/protocol';
import { shared } from './dispose';
import { fitModel, models, type ModelName } from './modelLib';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { SPECIES } from '../../shared/species';
import { EMOTE_SECS, EMOTION_MORPH, emotionCell, emotionForEvent, type Emotion, type GameEvent } from '../../shared/emotes';
import { EmoteBubble } from './emote';
import { mergeGrouped, rigidMerge } from './merge';

/** Accepted hero models (VS-09/VS-10), measured in model units. Finn is 2.6 tall; Barbara is authored at 0.8 x Finn, so the SAME scale factor is used for both (no bbox fit: her wings and antennae would shrink her). */
const HERO_H = 2.6, HERO_SCALE = 2.2 / HERO_H;
const HEROES: Record<string, { name: string; helmetTop: number; hatTop: number; hatScale: number }> = {
  'hero/finn_v2.glb': { name: 'Finn', helmetTop: 2.6, hatTop: 2.6, hatScale: 1.7 },
  // Barbara: the hat rests on her antenna tips (2.46), not inside them
  'hero/barbara_v2.glb': { name: 'Barbara', helmetTop: 2.08, hatTop: 2.46, hatScale: 2.0 },
};

/** Suit colour on the animal heroes (first-hour C2). Their suits are painted from a palette picture: every part takes its colour from one square of it.
 *  The squares listed here are suit trim (bands, belt, shoulder pads, boot and helmet caps): they are drawn in the player's suit colour.
 *  Fur, face, skin, gloves and the suit's own white or grey use other squares and never change. `grid` = squares per side, cell = [column, row, brightness]. */
export const SUIT_TRIM: Record<string, { grid: number; cells: [number, number, number][] }> = {
  'hero/finn_v2.glb': { grid: 8, cells: [[3, 0, 1]] },
  'hero/barbara_v2.glb': { grid: 8, cells: [[3, 0, 1], [4, 0, 0.8]] },
  'astro_flamingo.glb': { grid: 32, cells: [[2, 4, 1], [4, 4, 0.8]] },
  'astro_panda.glb': { grid: 32, cells: [[2, 4, 1], [4, 4, 0.8]] },
};
const TRIM_MAX = 4;
/** Paint the trim squares of `mat` (a hero's body material) with the colour in `suit`. One program for all heroes: squares and colour are uniforms. */
export function suitTrim(mat: THREE.Material, trim: { grid: number; cells: [number, number, number][] }, suit: { value: THREE.Color }) {
  const cells = Array.from({ length: TRIM_MAX }, (_, i) => { const c = trim.cells[i]; return c ? new THREE.Vector3(c[0], c[1], c[2]) : new THREE.Vector3(-1, -1, 0); });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uSuit = suit; sh.uniforms.uTrim = { value: cells }; sh.uniforms.uTrimGrid = { value: trim.grid };
    sh.fragmentShader = `uniform vec3 uSuit;\nuniform vec3 uTrim[${TRIM_MAX}];\nuniform float uTrimGrid;\n` + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      #ifdef USE_MAP
        vec2 trimCell = floor(vMapUv * uTrimGrid);
        for (int i = 0; i < ${TRIM_MAX}; i++) if (all(equal(trimCell, uTrim[i].xy))) diffuseColor.rgb = uSuit * uTrim[i].z;
      #endif`);
  };
  mat.customProgramCacheKey = () => 'suit-trim';
}

const loader = new THREE.TextureLoader();
const coinTex = loader.load('/assets/levi-coin-face.jpg');
coinTex.colorSpace = THREE.SRGBColorSpace;
coinTex.anisotropy = 4;
// the cylinder's cap maps the picture sideways once the coin stands up — turn it upright
coinTex.center.set(0.5, 0.5); coinTex.rotation = Math.PI / 2;
shared(coinTex);

const coinFaceMat = new THREE.MeshStandardMaterial({ map: coinTex, metalness: 0.55, roughness: 0.3, emissive: 0xffc860, emissiveMap: coinTex, emissiveIntensity: 0.12 });
const coinSideMat = new THREE.MeshStandardMaterial({ color: 0xe0ac3c, metalness: 1, roughness: 0.22 });
const diamondFaceMat = new THREE.MeshStandardMaterial({ map: coinTex, color: 0xaef4ff, metalness: 0.3, roughness: 0.08, emissive: 0x5fe8ff, emissiveMap: coinTex, emissiveIntensity: 0.9 });
const diamondSideMat = new THREE.MeshStandardMaterial({ color: 0xdffcff, metalness: 0.4, roughness: 0.05, emissive: 0x7ff0ff, emissiveIntensity: 1.2 });
[coinFaceMat, coinSideMat, diamondFaceMat, diamondSideMat].forEach(shared);
const coinGeoCache = new Map<number, THREE.CylinderGeometry>();
function coinGeo(radius: number) {
  let geo = coinGeoCache.get(radius);
  if (!geo) { geo = new THREE.CylinderGeometry(radius, radius, radius * 0.16, 40); geo.rotateX(Math.PI / 2); shared(geo); coinGeoCache.set(radius, geo); }
  return geo;
}

/** Levi Coin: a gold disc standing upright, face texture on both sides. */
export function makeCoinMesh(radius = 0.5) {
  const m = new THREE.Mesh(coinGeo(radius), [coinSideMat, coinFaceMat, coinFaceMat]);
  m.castShadow = true;
  return m;
}
export function makeDiamondCoin() {
  const g = new THREE.Group();
  const m = new THREE.Mesh(coinGeo(0.75), [diamondSideMat, diamondFaceMat, diamondFaceMat]); m.castShadow = true;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#7ff0ff'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  glow.scale.setScalar(4);
  g.add(m, glow);
  return g;
}

const crystalGeo = shared(new THREE.OctahedronGeometry(0.42, 0).scale(1, 1.8, 1));
const crystalMats = new Map<number, THREE.MeshPhysicalMaterial>();
/** Star crystal (pink), magma crystal (orange) or ice crystal (blue). */
export function makeCrystal(color = 0xff5fd8) {
  let mat = crystalMats.get(color);
  if (!mat) { mat = new THREE.MeshPhysicalMaterial({ color, emissive: color, emissiveIntensity: 1.8, roughness: 0.05, clearcoat: 1, flatShading: true }); shared(mat); crystalMats.set(color, mat); }
  const g = new THREE.Group();
  const m = new THREE.Mesh(crystalGeo, mat); m.castShadow = true;
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#' + color.toString(16).padStart(6, '0')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
  glow.scale.setScalar(2.4);
  g.add(m, glow);
  return g;
}

const woodMat = shared(new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.85 }));
const metalMat = shared(new THREE.MeshStandardMaterial({ color: 0xc89a3a, metalness: 1, roughness: 0.3 }));
export function makeChest() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(1.3, 0.72, 0.85, 2, 0.05), woodMat); base.position.y = 0.36;
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.43, 0.43, 1.3, 16, 1, false, 0, Math.PI), woodMat);
  lid.rotation.set(0, 0, Math.PI / 2); lid.position.y = 0.72;
  const band1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.9), metalMat); band1.position.set(-0.42, 0.38, 0);
  const band2 = band1.clone(); band2.position.x = 0.42;
  const lock = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.08), new THREE.MeshStandardMaterial({ color: 0x1a1a1a, emissive: 0xffb040, emissiveIntensity: 1.6 }));
  lock.position.set(0, 0.6, 0.45);
  [base, lid, band1, band2, lock].forEach(m => { m.castShadow = true; g.add(m); });
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#ffc860'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }));
  glow.scale.setScalar(3); glow.position.y = 0.7;
  g.add(glow);
  return g;
}

export function makeBag() {
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x4a2a6a, roughness: 0.9 });
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), cloth); sack.scale.set(1, 0.85, 1); sack.position.y = 0.42;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.22, 0.25, 12), cloth); neck.position.y = 0.88;
  const tie = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 16), metalMat); tie.rotation.x = Math.PI / 2; tie.position.y = 0.84;
  const badge = makeCoinMesh(0.18); badge.position.set(0, 0.45, 0.48);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#c48cff'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.7 }));
  glow.scale.setScalar(3); glow.position.y = 0.6;
  [sack, neck, tie].forEach(m => { m.castShadow = true; g.add(m); });
  g.add(badge, glow);
  return g;
}

const glowCache = new Map<string, THREE.Texture>();
export function glowTexture(color: string) {
  let t = glowCache.get(color);
  if (t) return t;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, color); g.addColorStop(0.3, color + '77'); g.addColorStop(1, color + '00');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  t = shared(new THREE.CanvasTexture(c));
  glowCache.set(color, t);
  return t;
}

/** Name tag over a head. `clan` adds a coloured [TAG] before the name. */
export function makeLabel(text: string, color: number, battle = false, clan?: { tag: string; color: number }) {
  const c = document.createElement('canvas'); c.width = 320; c.height = 64;
  const x = c.getContext('2d')!;
  x.font = '700 30px Rajdhani, system-ui, sans-serif'; x.textAlign = 'left'; x.textBaseline = 'middle';
  const label = (battle ? '⚔ ' : '') + text.toUpperCase();
  const tag = clan ? `[${clan.tag}] ` : '';
  const tw = x.measureText(tag).width, lw = x.measureText(label).width;
  const w = Math.min(310, tw + lw + 30);
  x.fillStyle = battle ? 'rgba(70,10,20,0.72)' : 'rgba(8,12,24,0.62)';
  x.beginPath(); x.roundRect(160 - w / 2, 12, w, 40, 6); x.fill();
  x.fillStyle = '#' + color.toString(16).padStart(6, '0');
  x.fillRect(160 - w / 2, 12, 4, 40);
  const x0 = 160 - (tw + lw) / 2 + 2;
  if (clan) { x.fillStyle = '#' + clan.color.toString(16).padStart(6, '0'); x.fillText(tag, x0, 33); }
  x.fillStyle = battle ? '#ffb0b8' : '#ffffff';
  x.fillText(label, x0 + tw, 33);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(2.6, 0.52, 1);
  s.renderOrder = 10;
  return s;
}

// ---------------- Avatar (astronaut) ----------------
interface Limb { upper: THREE.Group; lower: THREE.Group; }
function limb(r: number, len: number, mat: THREE.Material, endMat: THREE.Material, end: 'hand' | 'boot'): Limb {
  const upper = new THREE.Group(), lower = new THREE.Group();
  const u = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 10), mat); u.position.y = -len / 2;
  const l = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.9, len * 0.95, 4, 10), mat); l.position.y = -len / 2;
  lower.position.y = -len;
  const e = end === 'hand' ? new THREE.Mesh(new THREE.SphereGeometry(r * 1.15, 10, 8), endMat) : new THREE.Mesh(new RoundedBoxGeometry(r * 2.6, r * 1.6, r * 3.6, 2, r * 0.5), endMat);
  e.position.set(0, -len - (end === 'boot' ? r * 0.3 : r * 0.4), end === 'boot' ? r * 0.6 : 0);
  lower.add(l, e); upper.add(u, lower);
  [u, l, e].forEach(m => m.castShadow = true);
  return { upper, lower };
}

export class Avatar {
  root = new THREE.Group();
  private body = new THREE.Group();
  private torso = new THREE.Group();
  private armL: Limb; private armR: Limb; private legL: Limb; private legR: Limb;
  private helmetMat: THREE.MeshStandardMaterial;
  private stars: THREE.Group;
  private board: THREE.Group;
  private pet: THREE.Group;
  private ice: THREE.Mesh;
  private rover: THREE.Group;
  private wheels: THREE.Object3D[] = [];
  private mats: THREE.Material[] = [];
  private goldLevel = 0;
  private ghost = false;
  private lean = 0;
  label?: THREE.Sprite;
  private labelKey = '';

  private accentMats: THREE.MeshStandardMaterial[] = [];
  /** the suit colour as the animal heroes' trim shader reads it (shared by this avatar's skin materials) */
  private suitColor = { value: new THREE.Color() };
  private visorMat!: THREE.MeshStandardMaterial;
  constructor(public color: number, public name?: string, visorColor = 0xe0a848) {
    const suit = new THREE.MeshStandardMaterial({ color: 0xd7dae2, roughness: 0.78 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b2f3a, roughness: 0.55, metalness: 0.3 });
    const accent = new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.2 });
    const glow = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 2.2 });
    this.helmetMat = new THREE.MeshStandardMaterial({ color: 0xf2f3f6, roughness: 0.22, metalness: 0.15 });
    const visor = new THREE.MeshStandardMaterial({ color: visorColor, roughness: 0.04, metalness: 1, envMapIntensity: 1.8 });
    this.visorMat = visor;
    this.mats = [suit, dark, accent, glow, this.helmetMat, visor];
    this.accentMats = [accent, glow];
    this.suitColor.value.setHex(color);

    this.body.position.y = 0.95;
    const torsoMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.38, 6, 14), suit); torsoMesh.position.y = 0.38; torsoMesh.scale.set(1.05, 1, 0.82);
    const chest = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.3, 0.12, 2, 0.04), dark); chest.position.set(0, 0.52, 0.22);
    const chestLight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.02), glow); chestLight.position.set(0, 0.55, 0.285);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.045, 8, 24), dark); belt.rotation.x = Math.PI / 2; belt.position.y = 0.12; belt.scale.set(1.05, 0.82, 1);
    const shoulderL = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), accent); shoulderL.position.set(0.33, 0.66, 0);
    const shoulderR = shoulderL.clone(); shoulderR.position.x = -0.33;
    const pack = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.62, 0.26, 2, 0.06), dark); pack.position.set(0, 0.48, -0.3);
    const tankL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.5, 12), this.helmetMat); tankL.position.set(0.15, 0.5, -0.46);
    const tankR = tankL.clone(); tankR.position.x = -0.15;
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.06, 0.02), glow); vent.position.set(0, 0.25, -0.44);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.33, 28, 20), this.helmetMat); helmet.position.y = 1.0;
    const vis = new THREE.Mesh(new THREE.SphereGeometry(0.29, 28, 18, -Math.PI * 0.4, Math.PI * 0.8, Math.PI * 0.3, Math.PI * 0.38), visor);
    vis.position.set(0, 1.0, 0.07);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 20), dark); collar.rotation.x = Math.PI / 2; collar.position.y = 0.76;
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.3), dark); antenna.position.set(0.17, 1.33, -0.08);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), glow); tip.position.set(0.17, 1.49, -0.08);
    this.torso.add(torsoMesh, chest, chestLight, belt, shoulderL, shoulderR, pack, tankL, tankR, vent, helmet, vis, collar, antenna, tip);
    this.torso.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });

    this.armL = limb(0.085, 0.28, suit, dark, 'hand'); this.armL.upper.position.set(0.36, 0.62, 0);
    this.armR = limb(0.085, 0.28, suit, dark, 'hand'); this.armR.upper.position.set(-0.36, 0.62, 0);
    this.legL = limb(0.11, 0.4, suit, dark, 'boot'); this.legL.upper.position.set(0.14, 0.02, 0);
    this.legR = limb(0.11, 0.4, suit, dark, 'boot'); this.legR.upper.position.set(-0.14, 0.02, 0);
    this.torso.add(this.armL.upper, this.armR.upper);
    this.body.add(this.torso, this.legL.upper, this.legR.upper);
    this.root.add(this.body);
    // perf (VS-01): one rigid-skinned mesh per material, so 6 draw calls (3 in the shadow pass) instead of 27 + 27.
    // Same triangles and poses; the accent, glow and visor pieces sit inside the body's shadow, so they cast none.
    rigidMerge(this.body, { bounds: new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 1.7), noShadow: new Set<THREE.Material>([accent, glow, visor]) });

    // KO stars
    this.stars = new THREE.Group();
    const starMat = new THREE.MeshStandardMaterial({ color: 0xffe14f, emissive: 0xffc800, emissiveIntensity: 1.5 });
    for (let k = 0; k < 3; k++) { const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), starMat); s.position.set(Math.cos(k * 2.1) * 0.45, 0, Math.sin(k * 2.1) * 0.45); this.stars.add(s); }
    this.stars.visible = false;
    this.root.add(this.stars);

    // hoverboard
    this.board = new THREE.Group();
    const deck = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.08, 1.5, 2, 0.04), dark); deck.castShadow = true;
    const edge = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.03, 1.53, 2, 0.015), glow); edge.position.y = -0.04;
    const under = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#' + color.toString(16).padStart(6, '0')), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    under.scale.set(1.6, 1.6, 1); under.position.y = -0.2;
    this.board.add(deck, edge, under); this.board.position.y = 0.05; this.board.visible = false;
    this.root.add(this.board);

    // pet drone
    this.pet = new THREE.Group();
    const pball = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), this.helmetMat);
    const pring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.025, 6, 20), dark); pring.rotation.x = Math.PI / 2;
    const peye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), glow); peye.position.z = 0.15;
    this.pet.add(pball, pring, peye); this.pet.visible = false;
    this.root.add(this.pet);

    // ice block (frozen)
    this.ice = new THREE.Mesh(new RoundedBoxGeometry(1.1, 2.1, 1.1, 2, 0.12), new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.45, roughness: 0.05, clearcoat: 1, emissive: 0x2a6a9a, emissiveIntensity: 0.3 }));
    this.ice.position.y = 1.0; this.ice.visible = false;
    this.root.add(this.ice);

    // moon rover (hidden until driving)
    this.rover = new THREE.Group();
    const chassisMat = new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 0.6, roughness: 0.35 });
    const chassis = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.45, 3.0, 2, 0.1), chassisMat); chassis.position.y = 0.75;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 3.02), accent); stripe.position.y = 0.85;
    const seat = new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.3, 0.6, 2, 0.06), dark); seat.position.set(0, 1.1, -0.2);
    const seat2 = seat.clone(); seat2.position.z = -1.0;
    const wheelGeo = new THREE.CylinderGeometry(0.48, 0.48, 0.36, 16).rotateZ(Math.PI / 2);
    const tire = new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.9 });
    for (const [x, z] of [[-1.05, 1.05], [1.05, 1.05], [-1.05, -1.05], [1.05, -1.05]]) { const w = new THREE.Mesh(wheelGeo, tire); w.position.set(x, 0.48, z); this.wheels.push(w); this.rover.add(w); }
    const cage = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 6, 16, Math.PI), dark); cage.position.set(0, 1.0, -0.6);
    const lightMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2c0, emissiveIntensity: 3 });
    for (const x of [-0.6, 0.6]) { const l = new THREE.Mesh(new THREE.CircleGeometry(0.13, 12), lightMat); l.position.set(x, 0.8, 1.51); this.rover.add(l); }
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.4), dark); ant.position.set(0.8, 1.6, -1.3);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.25), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.4, side: THREE.DoubleSide })); flag.position.set(1.0, 2.2, -1.3);
    this.rover.add(chassis, stripe, seat, seat2, cage, ant, flag);
    this.rover.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.rover.visible = false;
    this.root.add(this.rover);

    if (name) this.setLabel(false);
  }

  setRover(on: boolean) { this.rover.visible = on; }

  // 🎩 Toy Moon hats (0 = none): on the helmet, or on an animal astronaut's head bone
  private hatId = 0;
  private hat?: THREE.Group;
  private hatSpin?: THREE.Object3D;
  private headBone?: THREE.Object3D;
  private toyHat = 0;
  setHat(n: number) { this.toyHat = n; this.wearHat(n || (this.goldLevel ? 4 : 0)); } // 👑 the Golden Helmet shows as a crown (on an animal hero the helmet itself cannot turn gold)
  private wearHat(n: number) {
    if (n === this.hatId) return;
    this.hatId = n;
    if (this.hat) { this.hat.removeFromParent(); this.hat.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.hat = undefined; this.hatSpin = undefined; }
    if (this.label) this.label.position.y = 2.45;
    if (!n) return;
    const h = new THREE.Group();
    const m = (c: number, e = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45, emissive: c, emissiveIntensity: e });
    if (n === 1) { // 🎉 party hat
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 16), m(0xff6fae)); cone.position.y = 0.21;
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 16), m(0xffe14f)); band.rotation.x = Math.PI / 2; band.position.y = 0.12;
      const pom = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m(0xffffff)); pom.position.y = 0.44;
      h.add(cone, band, pom);
    } else if (n === 2) { // 🌼 flower
      const mid = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), m(0xffc800, 0.3)); mid.position.y = 0.1;
      for (let i = 0; i < 6; i++) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), m(0xffffff)); p.scale.set(1.3, 0.5, 0.8); const a = i / 6 * Math.PI * 2; p.position.set(Math.cos(a) * 0.12, 0.1, Math.sin(a) * 0.12); h.add(p); }
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.1, 6), m(0x3fbf5f)); stem.position.y = 0.04;
      h.add(mid, stem);
    } else if (n === 3) { // 🧢 propeller cap
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), m(0x4fb8ff)); cap.scale.y = 0.6;
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.14, 6), m(0xffe14f)); stick.position.y = 0.17;
      const prop = new THREE.Group(); prop.position.y = 0.25;
      for (const s of [1, -1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.06), m(s > 0 ? 0xff4f6a : 0x5cff9d)); b.position.x = s * 0.12; prop.add(b); }
      h.add(cap, stick, prop); this.hatSpin = prop;
    } else { // 👑 crown
      const gold = new THREE.MeshStandardMaterial({ color: 0xffd25a, metalness: 1, roughness: 0.2, emissive: 0x6a4a00, emissiveIntensity: 0.4 });
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 16, 1, true), gold); ring.position.y = 0.05;
      h.add(ring);
      for (let i = 0; i < 5; i++) { const sp = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 6), gold); const a = i / 5 * Math.PI * 2; sp.position.set(Math.cos(a) * 0.16, 0.15, Math.sin(a) * 0.16); h.add(sp); }
      const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.04), m(0xff3fc0, 0.8)); gem.position.set(0, 0.07, 0.17); h.add(gem);
    }
    h.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    this.hat = h;
    this.placeHat();
    if (this.label) this.label.position.y = 2.95; // the name tag goes up above the hat
  }
  private placeHat() {
    if (!this.hat) return;
    if (this.skin) { this.hat.removeFromParent(); this.root.add(this.hat); }
    else { this.hat.removeFromParent(); this.hat.position.set(0, 1.3, 0); this.hat.rotation.set(0, 0, 0); this.hat.scale.setScalar(1.4); this.torso.add(this.hat); }
  }
  private hatV = new THREE.Vector3();
  private wingQ = new THREE.Quaternion(); private wingAxis = new THREE.Vector3(0, 0, 1);

  // 🐸 animal astronauts (Medium/High graphics): an animated model replaces the hand-made body
  private species = 0;
  private skin?: THREE.Group;
  private skinMix?: THREE.AnimationMixer;
  private skinMats: THREE.Material[] = [];
  private skinActs = new Map<string, THREE.AnimationAction>();
  private skinCur?: THREE.AnimationAction;
  setSpecies(s: number) {
    if (s === this.species) return;
    this.species = s;
    this.dropSkin();
    const file = SPECIES[s]?.file;
    if (!file || !models.enabled) return;
    models.loadFile(file).then(g => {
      if (!g || this.species !== s || this.skin) return;
      const obj = SkeletonUtils.clone(g.scene) as THREE.Group;
      const hero = HEROES[file];
      if (hero) this.heroPrepare(obj, hero); else fitModel(obj, { height: 2.2 });
      obj.traverse(o => {
        const m = o as THREE.Mesh; if (!m.isMesh) return;
        m.castShadow = true; m.frustumCulled = false; // skinned meshes: the bounding box does not follow the animation
        const mats = (Array.isArray(m.material) ? m.material : [m.material]).map(x => {
          const c = x.clone(); this.skinMats.push(c);
          if (SUIT_TRIM[file] && !/_(Visor|Emote)$/.test(c.name)) suitTrim(c, SUIT_TRIM[file], this.suitColor); // C2: the chosen suit colour on the trim
          return c;
        });
        m.material = Array.isArray(m.material) ? mats : mats[0];
      });
      this.skin = new THREE.Group(); this.skin.add(obj); this.root.add(this.skin);
      this.body.visible = false;
      this.skinMix = new THREE.AnimationMixer(obj);
      for (const c of g.animations) {
        const a = this.skinMix.clipAction(c);
        if (c.name === 'Death') { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
        this.skinActs.set(c.name, a);
      }
      this.skinCur = this.skinActs.get('Idle'); this.skinCur?.play();
      if (this.ghost) this.applyGhost(this.skinMats, true);
      this.headBone = obj.getObjectByName('Head') ?? undefined;
      if (hero) this.heroFinish(obj, hero);
      this.placeHat();
    });
  }
  // ---- hero models (Finn v2, Barbara v2): one LOD at a time, face morphs, rim glyph, wings ----
  private heroLod0?: THREE.Object3D; private heroLod1?: THREE.Object3D; // a node (a group when the mesh has several primitives)
  private heroFaces: THREE.Mesh[] = []; // every LOD0 primitive that carries the face morphs
  private heroMorph = new Map<string, number>();
  private heroGlyph?: THREE.Material; private heroGlyphTex?: THREE.Texture;
  private wings: THREE.Object3D[] = [];
  private heroHat = { lift: 0, scale: 1.7 };
  private heroFar = false;
  private heroTop = 0; // top of the model incl. antennae, in root space
  private hitT = 0;
  /** Scale (never a bbox fit) and stand the model on the ground, before the materials are cloned. */
  private heroPrepare(obj: THREE.Group, hero: { helmetTop: number }) {
    obj.scale.setScalar(HERO_SCALE);
    this.heroLod0 = undefined; this.heroLod1 = undefined;
    obj.traverse(o => { if (o.name.endsWith('_LOD0')) this.heroLod0 = o; else if (o.name.endsWith('_LOD1')) this.heroLod1 = o; });
    obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.heroLod0 ?? obj);
    obj.position.y -= box.min.y; // feet on the ground; x and z stay at the model origin (wings are symmetric)
    void hero;
  }
  private heroFinish(obj: THREE.Group, hero: { helmetTop: number; hatTop: number; hatScale: number }) {
    this.heroMorph.clear();
    this.heroFaces = [];
    this.heroLod0?.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh && m.morphTargetInfluences?.length) this.heroFaces.push(m); });
    if (this.heroLod0) {
      let gm: THREE.MeshStandardMaterial | undefined;
      for (const m of this.heroFaces) {
        m.morphTargetInfluences!.fill(0); // the file ships every morph at weight 1
        for (const [name, i] of Object.entries(m.morphTargetDictionary ?? {})) this.heroMorph.set(name, i);
      }
      this.heroLod0.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (x.name.endsWith('_Emote')) gm = x as THREE.MeshStandardMaterial; });
      if (gm?.map) { // own view of the 3 x 2 glyph atlas (shares the image), so one hero's glyph never changes another's
        const t = gm.map.clone(); t.needsUpdate = true; t.repeat.set(1 / 3, 1 / 2);
        gm.map = t; gm.emissiveMap = t; gm.visible = false; this.heroGlyph = gm; this.heroGlyphTex = t;
      }
    }
    this.heroLod1?.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; for (const x of Array.isArray(m.material) ? m.material : [m.material]) if (x.name.endsWith('_Emote')) x.visible = false; }); // far LOD: no rim glyph
    this.setLod(this.heroFar);
    this.wings = ['Wing.L', 'Wing.R'].map(n => obj.getObjectByName(n)).filter((x): x is THREE.Object3D => !!x);
    // the hat sits above the head bone by a fixed lift measured in the bind pose
    this.root.updateMatrixWorld(true);
    const head = this.headBone?.getWorldPosition(new THREE.Vector3());
    if (head) { this.root.worldToLocal(head); this.heroHat.lift = hero.hatTop * HERO_SCALE + obj.position.y - head.y; }
    this.heroHat.scale = hero.hatScale;
    obj.updateMatrixWorld(true);
    this.heroTop = this.root.worldToLocal(new THREE.Vector3(0, new THREE.Box3().setFromObject(this.heroLod0 ?? obj).max.y, 0)).y;
    this.wingRim(obj);
  }
  /** Barbara's wings share the tinted (blend) visor material: make only the wing vertices more opaque and a little darker so they read against a bright sky. */
  private wingRim(obj: THREE.Object3D) {
    const idx: number[] = [];
    obj.traverse(o => {
      const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh || idx.length) return;
      m.skeleton.bones.forEach((b, i) => { if (b.name === 'Wing.L' || b.name === 'Wing.R') idx.push(i); });
    });
    if (idx.length !== 2) return;
    obj.traverse(o => {
      const m = o as THREE.SkinnedMesh; if (!m.isSkinnedMesh) return;
      for (const x of Array.isArray(m.material) ? m.material : [m.material]) {
        if (!x.name.endsWith('_Visor')) continue;
        x.customProgramCacheKey = () => 'wing-rim';
        x.onBeforeCompile = sh => {
          sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying float vWing;\nvoid main() {').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_SKINNING\nvWing = (skinWeight.x > 0.5 && (skinIndex.x == ${idx[0]}.0 || skinIndex.x == ${idx[1]}.0)) ? 1.0 : 0.0;\n#else\nvWing = 0.0;\n#endif`);
          sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying float vWing;\nvoid main() {').replace('#include <dithering_fragment>', 'if (vWing > 0.5) { gl_FragColor.a = max(gl_FragColor.a, 0.7); gl_FragColor.rgb *= vec3(0.72, 0.8, 0.95); }\n#include <dithering_fragment>');
        };
        x.needsUpdate = true;
      }
    });
  }
  /** Far away: the 4k-triangle LOD1, no morphs. Near: LOD0. Never both. */
  setLod(far: boolean) {
    this.heroFar = far;
    if (!this.heroLod0 || !this.heroLod1) return;
    this.heroLod0.visible = !far; this.heroLod1.visible = far;
  }
  /** Test hook: what the hero model is doing. */
  heroState() {
    const inf = this.heroFaces[0]?.morphTargetInfluences ?? [];
    let morph: string | null = null, best = 0.2;
    for (const [n, i] of this.heroMorph) if ((inf[i] ?? 0) > best) { best = inf[i]; morph = n; }
    return { loaded: !!this.heroLod0, lod0: !!this.heroLod0?.visible, lod1: !!this.heroLod1?.visible, morph, wings: this.wings.length };
  }
  /** A short hit reaction (Finn and Barbara play HitReact; Barbara's wings flap). */
  flinch() { this.hitT = 0.6; }

  // ---- emotions (VS-11): face + glyph on a hero model, and a shape icon in a bubble above any head ----
  private bubble?: EmoteBubble;
  private emoAge = 0; private emoEmotion: Emotion | null = null;
  emote(e: Emotion) {
    this.emoEmotion = e; this.emoAge = 0;
    if (!this.bubble) { this.bubble = new EmoteBubble(); this.root.add(this.bubble.sprite); }
    this.bubble.show(e);
    // hero: half a head above the model's top (antennae included) plus the bubble's own half height; with a hat, above the hat
    const heroY = this.heroLod0 ? this.heroTop + (this.hatId ? 0.55 : 0) + 0.72 : 0;
    this.bubble.sprite.position.y = this.heroLod0 ? Math.max(heroY, this.label ? 2.45 + 0.75 : 0) : (this.hatId ? 3.45 : 2.95) + (this.label ? 0.5 : 0);
    this.bubble.update(0, EMOTE_SECS);
  }
  emoteEvent(ev: GameEvent) { this.emote(emotionForEvent(ev)); }
  emoteState() { return { emotion: this.emoEmotion, bubble: !!this.bubble?.sprite.visible, drawCalls: this.bubble?.sprite.visible ? 1 : 0 }; }
  private updateEmote(dt: number) {
    if (!this.emoEmotion) return;
    this.emoAge += dt;
    const e = this.emoEmotion, total = EMOTE_SECS, done = this.emoAge >= total;
    const w = done ? 0 : Math.min(1, this.emoAge / 0.15, (total - this.emoAge) / 0.3);
    const mi = this.heroMorph.get(EMOTION_MORPH[e]);
    for (const m of this.heroFaces) { const inf = m.morphTargetInfluences!; inf.fill(0); if (mi !== undefined) inf[mi] = w; }
    if (this.heroGlyph && this.heroGlyphTex) {
      const c = emotionCell(e); this.heroGlyphTex.offset.set((c % 3) / 3, Math.floor(c / 3) / 2); this.heroGlyph.visible = !done && w > 0.2;
    }
    if (this.bubble) { if (done) this.bubble.hide(); else this.bubble.update(this.emoAge, total); }
    if (done) this.emoEmotion = null;
  }
  private dropSkin() {
    if (!this.skin) return;
    this.skinMix?.stopAllAction();
    this.root.remove(this.skin);
    for (const m of this.skinMats) m.dispose();
    this.skin = undefined; this.skinMix = undefined; this.skinMats = []; this.skinActs.clear(); this.skinCur = undefined; this.headBone = undefined;
    this.heroGlyphTex?.dispose(); this.heroGlyphTex = undefined; this.heroGlyph = undefined; this.heroLod0 = this.heroLod1 = undefined; this.heroFaces = []; this.wings = []; this.heroMorph.clear();
    this.body.visible = true;
    this.placeHat();
  }
  private skinPlay(name: string) {
    const a = this.skinActs.get(name) ?? this.skinActs.get('Idle');
    if (!a || a === this.skinCur) return;
    a.reset().fadeIn(0.18).play(); this.skinCur?.fadeOut(0.18); this.skinCur = a;
  }
  private animateSkin(anim: number, dt: number, speed: number, zapT: number, emoteT: number, turn: number) {
    const sk = this.skin!; sk.position.set(0, 0, 0); sk.rotation.set(0, 0, 0);
    let act = 'Idle', rate = 1;
    if (anim === Anim.Walk) { act = 'Walk'; rate = Math.max(0.7, Math.min(1.6, speed / 4)); }
    else if (anim === Anim.Run) { act = 'Run'; rate = Math.max(0.8, Math.min(1.5, speed / 9)); }
    else if (anim === Anim.Air) act = 'Jump_Idle';
    else if (anim === Anim.Down) act = 'Death';
    else if (anim === Anim.Swim) { act = 'Run'; sk.rotation.x = 1.2; sk.position.y = 0.2; }
    else if (anim === Anim.Hover) { sk.rotation.y = 0.9; sk.position.y = 0.12; }
    else if (anim === Anim.Drive) sk.position.set(0, 0.45, -0.2);
    else if (anim === Anim.Ride) sk.position.y = -0.3;
    this.hitT = Math.max(0, this.hitT - dt);
    if (anim !== Anim.Down) { if (this.hitT > 0 && this.skinActs.has('HitReact')) act = 'HitReact'; else if (zapT > 0) act = 'Punch'; else if (emoteT > 0) act = 'Wave'; }
    sk.rotation.z = -turn * 0.25 * Math.min(1, speed / 8);
    this.skinPlay(act);
    this.skinMix!.update(dt * rate);
    // Barbara's clips keep her wings still in Punch / Death / HitReact: flap them here (rigid swing around the body's front axis)
    if (this.wings.length && (act === 'Punch' || act === 'Death' || act === 'HitReact')) {
      const fade = act === 'Death' ? Math.max(0, 1 - (this.skinCur?.time ?? 0) / 0.77) : 1;
      const a = Math.sin(performance.now() / 1000 * 38) * 0.55 * fade;
      this.wings.forEach((w, i) => w.quaternion.premultiply(this.wingQ.setFromAxisAngle(this.wingAxis, i === 0 ? a : -a)));
    }
    if (this.hat && this.headBone) { // the hat follows the head bone
      this.root.updateMatrixWorld(true);
      this.headBone.getWorldPosition(this.hatV); this.root.worldToLocal(this.hatV);
      if (this.heroLod0) { this.hat.position.copy(this.hatV); this.hat.position.y += this.heroHat.lift; this.hat.scale.setScalar(this.heroHat.scale); }
      else { this.hat.position.copy(this.hatV); this.hat.position.y += 0.5; this.hat.scale.setScalar(1.7); }
    }
  }
  private applyGhost(mats: THREE.Material[], on: boolean) {
    for (const m of mats) { m.transparent = on; (m as THREE.MeshStandardMaterial).opacity = on ? 0.25 : 1; m.needsUpdate = true; }
  }

  /** Change suit accent and visor colours (hero look). */
  setLook(color: number, visor: number) {
    if (color !== this.color) { this.color = color; this.accentMats[0].color.setHex(color); this.accentMats[1].color.setHex(color); this.accentMats[1].emissive.setHex(color); this.suitColor.value.setHex(color); this.labelKey = ''; }
    if (this.visorMat.color.getHex() !== visor) this.visorMat.color.setHex(visor);
  }

  setLabel(battle: boolean, clan?: { tag: string; color: number }) {
    if (!this.name) return;
    const key = (battle ? 'b' : 'n') + (clan ? clan.tag + clan.color : '');
    if (key === this.labelKey) return;
    this.labelKey = key;
    if (this.label) { this.root.remove(this.label); this.label.material.map?.dispose(); this.label.material.dispose(); }
    this.label = makeLabel(this.name, this.color, battle, clan); this.label.position.y = this.hatId ? 2.95 : 2.45; this.root.add(this.label);
  }

  setGold(level: number) {
    if (level === this.goldLevel) return;
    this.goldLevel = level; this.setHat(this.toyHat);
    this.helmetMat.color.setHex(level ? (level >= 2 ? 0xffd25a : 0xe8b850) : 0xf2f3f6);
    this.helmetMat.metalness = level ? 1 : 0.15;
    this.helmetMat.roughness = level ? (level >= 2 ? 0.1 : 0.2) : 0.22;
  }

  setGear(hover: boolean, pet: boolean, frozen: boolean) { this.board.visible = hover; this.pet.visible = pet; this.ice.visible = frozen; }

  setGhost(on: boolean) {
    if (on === this.ghost) return;
    this.ghost = on;
    this.applyGhost(this.mats, on); this.applyGhost(this.skinMats, on);
  }

  animate(anim: number, t: number, dt: number, speed: number, zapT: number, emoteT: number, turn = 0) {
    const b = this.body;
    let thigh = 0, knee = 0, arm = 0, elbow = 0.25, bob = 0, lean = 0;
    b.rotation.set(0, 0, 0); b.position.set(0, 0.95, 0); this.torso.rotation.set(0, 0, 0);
    this.stars.visible = false;
    if (anim === Anim.Walk || anim === Anim.Run) {
      const run = anim === Anim.Run;
      const ph = t * (run ? 11 : 8.5);
      const a = run ? 0.85 : 0.55;
      thigh = Math.sin(ph) * a; arm = Math.sin(ph) * a * 0.9;
      knee = (run ? 1.2 : 0.8);
      bob = Math.abs(Math.cos(ph)) * (run ? 0.09 : 0.05);
      elbow = run ? 1.3 : 0.45;
      lean = run ? 0.28 : 0.08;
      this.legL.lower.rotation.x = Math.max(0, Math.sin(ph + 1.6)) * knee;
      this.legR.lower.rotation.x = Math.max(0, Math.sin(ph + 1.6 + Math.PI)) * knee;
    } else {
      this.legL.lower.rotation.x = this.legR.lower.rotation.x = 0;
    }
    if (anim === Anim.Idle) { bob = Math.sin(t * 1.8) * 0.012; this.torso.rotation.x = Math.sin(t * 1.8) * 0.02; }
    this.lean += (lean - this.lean) * Math.min(1, dt * 8);
    b.position.y += bob;
    b.rotation.x = this.lean;
    b.rotation.z = -turn * 0.25 * Math.min(1, speed / 8);
    this.legL.upper.rotation.set(thigh, 0, 0); this.legR.upper.rotation.set(-thigh, 0, 0);
    this.armL.upper.rotation.set(-arm, 0, 0.1); this.armR.upper.rotation.set(arm, 0, -0.1);
    this.armL.lower.rotation.x = -elbow; this.armR.lower.rotation.x = -elbow;
    if (anim === Anim.Air) {
      this.armL.upper.rotation.set(-0.4, 0, 0.9); this.armR.upper.rotation.set(-0.4, 0, -0.9);
      this.legL.upper.rotation.x = -0.5; this.legL.lower.rotation.x = 0.9; this.legR.upper.rotation.x = 0.2; this.legR.lower.rotation.x = 0.4;
    }
    if (anim === Anim.Hover) {
      b.position.y = 0.95 + 0.18 - 0.12; b.rotation.y = 0.9; b.rotation.x = 0.1;
      this.legL.upper.rotation.set(-0.35, 0, 0.15); this.legL.lower.rotation.x = 0.6; this.legR.upper.rotation.set(-0.35, 0, -0.15); this.legR.lower.rotation.x = 0.6;
      this.armL.upper.rotation.set(0, 0, 0.8); this.armR.upper.rotation.set(0, 0, -0.8);
      this.board.position.y = 0.12 + Math.sin(t * 3) * 0.04; this.board.rotation.z = Math.sin(t * 2) * 0.05;
    }
    if (anim === Anim.Swim) { b.rotation.x = 1.2; b.position.y = 0.6; this.armL.upper.rotation.x = Math.sin(t * 5) * 2; this.armR.upper.rotation.x = -Math.sin(t * 5) * 2; this.legL.upper.rotation.x = Math.sin(t * 7) * 0.4; this.legR.upper.rotation.x = -Math.sin(t * 7) * 0.4; }
    if (anim === Anim.Down) {
      b.rotation.x = -Math.PI / 2; b.position.set(0, 0.32, -0.6);
      this.stars.visible = true; this.stars.position.set(0, 0.7, 0.4); this.stars.rotation.y = t * 4;
    }
    if (zapT > 0) { this.armR.upper.rotation.set(-Math.PI / 2 + 0.1, 0, 0); this.armR.lower.rotation.x = 0; this.torso.rotation.y = -0.15; }
    if (emoteT > 0) { this.armR.upper.rotation.set(-Math.PI + 0.3, 0, -0.2); this.armR.lower.rotation.x = -0.2; }
    if (anim === Anim.Drive || anim === Anim.Ride) {
      b.rotation.set(0, 0, 0); b.position.set(0, anim === Anim.Drive ? 1.2 : 0.4, anim === Anim.Drive ? -0.2 : 0);
      this.legL.upper.rotation.set(-1.45, 0, 0.08); this.legR.upper.rotation.set(-1.45, 0, -0.08);
      this.legL.lower.rotation.x = 1.4; this.legR.lower.rotation.x = 1.4;
      if (anim === Anim.Drive) { this.armL.upper.rotation.set(-1.1, 0, 0.15); this.armR.upper.rotation.set(-1.1, 0, -0.15); this.armL.lower.rotation.x = -0.4; this.armR.lower.rotation.x = -0.4; }
      else { this.armL.upper.rotation.set(-0.2, 0, 0.5); this.armR.upper.rotation.set(-0.2, 0, -0.5); }
      for (const w of this.wheels) w.rotation.x += speed * dt * 2.1;
      this.rover.rotation.z = Math.sin(t * 9) * 0.01 * Math.min(1, speed / 10);
    }
    if (this.hatSpin) this.hatSpin.rotation.y = t * 12;
    if (this.pet.visible) { this.pet.position.set(0.9, 2.1 + Math.sin(t * 2.5) * 0.15, -0.5); this.pet.rotation.y = t * 1.5; }
    if (this.skin) this.animateSkin(anim, dt, speed, zapT, emoteT, turn);
    this.updateEmote(dt);
    if (this.goldLevel >= 3) this.helmetMat.color.setHSL((t * 0.1) % 1, 0.7, 0.6);
  }
}

// ---------------- Bots ----------------
/** Monster models for Medium/High graphics (height in metres; tint for night/siege variants). */
const BOT_MODELS: Partial<Record<BotKind, { name: ModelName; height: number; tint?: number }>> = {
  [BotKind.Gloop]: { name: 'slime', height: 1.3 },
  [BotKind.Shadow]: { name: 'spiky', height: 1.5, tint: 0x6a2aa8 },
  [BotKind.Ember]: { name: 'spiky', height: 1.5, tint: 0xff5a14 },
  [BotKind.Mite]: { name: 'crab', height: 1.1 },
  [BotKind.Brute]: { name: 'alien', height: 3.4 },
  [BotKind.Queen]: { name: 'mushroom', height: 4.6, tint: 0x5cff9d },
  [BotKind.Yeti]: { name: 'yeti', height: 3.6 },
};

export class BotView {
  root = new THREE.Group();
  private body = new THREE.Group();
  private hpBg: THREE.Mesh; private hpFg: THREE.Mesh;
  private rotors: THREE.Object3D[] = [];
  private loot?: THREE.Object3D;
  private arms: THREE.Object3D[] = [];
  private flashMats: THREE.MeshStandardMaterial[] = [];
  private ice: THREE.Mesh;
  private phase = Math.random() * 10;
  private lastHp = -1;
  private flash = 0;
  private windup = 0;
  /** squash, recoil and the last pop (only a picture; main.ts places the body) */
  juice = new Squash();
  private baseScale = 1;
  private hitShown = 0; // the flash already started with the zap: the later HP snapshot must not flash again
  get heavy() { return this.kind === BotKind.Rocko || this.kind === BotKind.Yeti || this.kind === BotKind.Brute || this.kind === BotKind.Queen || this.kind === BotKind.Overlord; }
  /** Hit right now, from direction (nx, nz): do not wait for the next snapshot. */
  punch(nx: number, nz: number, strength: number, mine: boolean, calm: boolean) {
    this.juice.hit(nx, nz, strength * (this.heavy ? 0.6 : 1), mine, calm);
    if (this.hitShown <= 0) { this.flash = 1; this.hitShown = 0.4; } // U17: at most 3 flashes a second, also under many turrets
  }

  constructor(public kind: BotKind) {
    this.root.add(this.body);
    const eyeW = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
    const eyeB = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.1 });
    const mk = models.enabled ? BOT_MODELS[kind] : undefined;
    const cl = mk ? models.clone(mk.name) : null;
    if (cl && mk) this.useModel(cl.obj, cl.clips, mk);
    else if (kind === BotKind.Mite) {
      // ☠️ siege Mite: a small armoured beetle with glowing mandibles
      const shell = new THREE.MeshStandardMaterial({ color: 0x2a3a10, roughness: 0.35, metalness: 0.4, emissive: 0x4a6a00, emissiveIntensity: 0.5 });
      const glow = new THREE.MeshStandardMaterial({ color: 0x223300, emissive: 0xc8ff3a, emissiveIntensity: 3 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 12), shell); body.scale.set(1, 0.6, 1.3); body.position.y = 0.45;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), shell); head.position.set(0, 0.45, 0.62);
      this.body.add(body, head);
      for (const sx of [-0.14, 0.14]) {
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), glow); e.position.set(sx, 0.56, 0.84); this.body.add(e);
        const jaw = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6), glow); jaw.position.set(sx * 1.2, 0.36, 0.92); jaw.rotation.x = Math.PI / 2; jaw.rotation.z = -sx * 2; this.body.add(jaw);
      }
      for (let k = 0; k < 3; k++) for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 5), shell);
        leg.position.set(sx * 0.48, 0.25, -0.3 + k * 0.3); leg.rotation.z = sx * 0.9; this.body.add(leg);
      }
      this.flashMats.push(shell);
    } else if (kind === BotKind.Gloop || kind === BotKind.Shadow || kind === BotKind.Ember) {
      const ember = kind === BotKind.Ember;
      const shadow = kind === BotKind.Shadow || ember;
      const skin = new THREE.MeshPhysicalMaterial({ color: ember ? 0x3a1206 : shadow ? 0x1c0f30 : 0x3fd27a, roughness: ember ? 0.5 : 0.12, clearcoat: ember ? 0 : 1, transparent: true, opacity: ember ? 0.97 : shadow ? 0.92 : 0.82,
        emissive: ember ? 0xff4a08 : shadow ? 0x4a1478 : 0x0f5a32, emissiveIntensity: ember ? 1.1 : shadow ? 0.9 : 0.35 });
      const slime = new THREE.Mesh(new THREE.SphereGeometry(0.85, 28, 20), skin);
      slime.scale.set(1, 0.72, 1); slime.position.y = 0.6;
      const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.32, 1), new THREE.MeshStandardMaterial({ color: ember ? 0xffd040 : shadow ? 0xff3fd0 : 0x167a40, emissive: ember ? 0xffb020 : shadow ? 0xff2fc0 : 0x0a3a20, emissiveIntensity: shadow ? 2.5 : 0.4 }));
      core.position.y = 0.55;
      this.body.add(slime, core);
      this.flashMats.push(skin);
      for (const sx of [-0.28, 0.28]) {
        if (shadow) {
          const e = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), new THREE.MeshStandardMaterial({ color: ember ? 0xfff070 : 0xff6af0, emissive: ember ? 0xffe040 : 0xff40e0, emissiveIntensity: 4 }));
          e.position.set(sx, 0.85, 0.68); e.scale.set(1.4, 0.6, 1); this.body.add(e);
        } else {
          const e = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), eyeW); e.position.set(sx, 0.9, 0.6);
          const p = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), eyeB); p.position.set(sx, 0.9, 0.76);
          this.body.add(e, p);
        }
      }
    } else if (kind === BotKind.Zip) {
      const metal = new THREE.MeshStandardMaterial({ color: 0x5d6678, metalness: 0.9, roughness: 0.3 });
      const hull = new THREE.Mesh(new THREE.SphereGeometry(0.38, 24, 16), metal); hull.scale.set(1, 0.7, 1.15);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0xff1010, emissiveIntensity: 4 }));
      eye.position.z = 0.4;
      this.body.add(hull, eye);
      this.flashMats.push(metal);
      const rotorMat = new THREE.MeshBasicMaterial({ color: 0x99aacc, transparent: true, opacity: 0.35 });
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
        const armM = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.06), metal); armM.position.set(Math.cos(a) * 0.4, 0.05, Math.sin(a) * 0.4); armM.rotation.y = -a;
        // the rotor spins on its own pivot (a bone for rigidMerge below), so all four merge into one draw call
        const rotor = new THREE.Group(); rotor.position.set(Math.cos(a) * 0.62, 0.1, Math.sin(a) * 0.62);
        rotor.add(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.01, 16), rotorMat));
        this.rotors.push(rotor);
        this.body.add(armM, rotor);
      }
      const loot = new THREE.Group();
      const coins: THREE.Mesh[] = [];
      for (let k = 0; k < 3; k++) { const c = makeCoinMesh(0.2); c.rotation.x = Math.PI / 2; c.position.y = -0.3 - k * 0.05; loot.add(c); coins.push(c); }
      mergeGrouped(loot, coins); // 2 draw calls (gold side, coin face) instead of 9
      this.loot = loot;
      this.body.add(loot);
    } else {
      const yeti = kind === BotKind.Yeti, boss = kind === BotKind.Overlord, brute = kind === BotKind.Brute, queen = kind === BotKind.Queen;
      const siege = brute || queen; // ☠️ siege monsters: purple Brute, green Hive Queen
      const rockMat = new THREE.MeshStandardMaterial({ color: yeti ? 0xeef3f8 : boss ? 0x1c1614 : brute ? 0x2c1f4a : queen ? 0x123a22 : 0x5f554e, flatShading: true, roughness: yeti ? 1 : 0.95,
        emissive: boss ? 0xff3a00 : brute ? 0x5a2aff : queen ? 0x1aff6a : 0xff4a00, emissiveIntensity: boss ? 0.25 : siege ? 0.2 : 0 });
      const lava = new THREE.MeshStandardMaterial({ color: 0x220800, emissive: yeti ? 0x5fc8ff : brute ? 0xa070ff : queen ? 0xc8ff3a : 0xff5a10, emissiveIntensity: boss ? 3.5 : 2 });
      this.flashMats.push(rockMat);
      // a lumpy rock: every CORNER is moved once (the geometry repeats a corner for each face around it; moving the copies apart tore the rock into loose shards)
      const rock = (r: number) => {
        const g = new THREE.DodecahedronGeometry(r, 1), pa = g.attributes.position as THREE.BufferAttribute, moved = new Map<string, number[]>();
        for (let i = 0; i < pa.count; i++) {
          const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), key = `${Math.round(x * 1e3 / r)},${Math.round(y * 1e3 / r)},${Math.round(z * 1e3 / r)}`;
          let m = moved.get(key);
          if (!m) moved.set(key, m = [x * (0.85 + Math.random() * 0.3), y * (0.85 + Math.random() * 0.3), z * (0.85 + Math.random() * 0.3)]);
          pa.setXYZ(i, m[0], m[1], m[2]);
        }
        g.computeVertexNormals(); return new THREE.Mesh(g, rockMat); // not indexed: one normal per face (flat), as before
      };
      const torso = rock(1.15); torso.position.y = 1.75; torso.scale.set(1.15, 1, 0.9);
      const crack = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 20), lava); crack.position.set(0, 1.8, 0.35); crack.rotation.set(0.2, 0, 0);
      const head = rock(0.55); head.position.y = 3.0;
      const armL = new THREE.Group(); const fistL = rock(0.6); fistL.position.y = -0.8; armL.add(fistL); armL.position.set(1.5, 2.1, 0.1);
      const armR = new THREE.Group(); const fistR = rock(0.6); fistR.position.y = -0.8; armR.add(fistR); armR.position.set(-1.5, 2.1, 0.1);
      this.arms = [armL, armR];
      const legL = rock(0.45); legL.position.set(0.5, 0.45, 0);
      const legR = rock(0.45); legR.position.set(-0.5, 0.45, 0);
      const eyeMat = new THREE.MeshStandardMaterial({ color: yeti ? 0x9ff0ff : 0xffa040, emissive: yeti ? 0x4fd8ff : boss ? 0xff2a10 : 0xff8020, emissiveIntensity: 4 });
      for (const sx of [-0.2, 0.2]) { const e = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), eyeMat); e.position.set(sx, 3.05, 0.48); e.scale.set(1.5, 0.7, 1); this.body.add(e); }
      const cMat = new THREE.MeshPhysicalMaterial({ color: boss ? 0xff5fd8 : queen ? 0xc8ff3a : brute ? 0xb48cff : 0x4fe8ff, emissive: boss ? 0xff3fc8 : queen ? 0x9aff20 : brute ? 0x8a5cff : 0x2fd8ff, emissiveIntensity: 1.8, flatShading: true, clearcoat: 1, roughness: 0.05 });
      for (let k = 0; k < 4; k++) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.28).scale(1, 2.2, 1), cMat); c.position.set((k - 1.5) * 0.45, 2.45, -0.85); c.rotation.x = -0.5; this.body.add(c); }
      if (boss || queen) { // crystal crown
        for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.16).scale(1, 2.6, 1), cMat); c.position.set(Math.cos(a) * 0.45, 3.55, Math.sin(a) * 0.45); c.rotation.z = Math.cos(a) * 0.3; c.rotation.x = -Math.sin(a) * 0.3; this.body.add(c); }
        const crack2 = crack.clone(); crack2.position.set(0, 2.2, -0.2); crack2.rotation.set(1.2, 0.4, 0); this.body.add(crack2);
      }
      if (yeti) for (const sx of [-0.4, 0.4]) { const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.6, 6), cMat); horn.position.set(sx, 3.45, 0); horn.rotation.z = -sx; this.body.add(horn); }
      this.body.add(torso, crack, head, armL, armR, legL, legR);
      if (boss) this.body.scale.setScalar(2.6);
      if (brute) this.body.scale.setScalar(1.15);
      if (queen) this.body.scale.setScalar(1.6);
    }
    this.body.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
    // perf (VS-01): a hand-made monster body is drawn as one rigid-skinned mesh per material (spinning rotors and the loot stay apart)
    if (!cl) rigidMerge(this.body, { pad: 0.6, skip: new Set<THREE.Object3D>(this.loot ? [this.loot] : []) });
    const h = kind === BotKind.Overlord ? 10.5 : kind === BotKind.Queen ? 6.2 : kind === BotKind.Brute ? 4.5 : kind === BotKind.Rocko || kind === BotKind.Yeti ? 3.9 : kind === BotKind.Zip ? 0.9 : kind === BotKind.Mite ? 1.1 : 1.7;
    this.hpBg = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.12), new THREE.MeshBasicMaterial({ color: 0x0a0a12, depthTest: false, transparent: true, opacity: 0.75 }));
    this.hpFg = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.08).translate(0.58, 0, 0), new THREE.MeshBasicMaterial({ color: kind === BotKind.Shadow ? 0xc04fff : 0xff4f5a, depthTest: false }));
    this.hpBg.position.y = h; this.hpFg.position.y = h;
    this.hpBg.renderOrder = this.hpFg.renderOrder = 11;
    this.root.add(this.hpBg, this.hpFg);
    const iceSize = kind === BotKind.Overlord ? [8.5, 9.5, 6.5] : kind === BotKind.Queen ? [5.5, 6, 4.2] : kind === BotKind.Rocko || kind === BotKind.Yeti || kind === BotKind.Brute ? [3.4, 3.8, 2.6] : [1.9, 1.5, 1.9];
    this.ice = new THREE.Mesh(new RoundedBoxGeometry(iceSize[0], iceSize[1], iceSize[2], 2, 0.15), new THREE.MeshPhysicalMaterial({ color: 0xbfeaff, transparent: true, opacity: 0.5, roughness: 0.05, clearcoat: 1, emissive: 0x2a6a9a, emissiveIntensity: 0.4 }));
    this.ice.position.y = iceSize[1] / 2 - (kind === BotKind.Zip ? 0.6 : 0); this.ice.visible = false;
    this.root.add(this.ice);
  }

  /** 🌋❄️ danger-zone look: 1 frost (icy blue), 2 magma (glowing red); +4 = pack leader (bigger). */
  setVariant(v: number) {
    if (!v) return;
    const tint = (v & 3) === 1 ? 0x9fe8ff : 0xff4a10, glow = (v & 3) === 1 ? 0x3aa8ff : 0xff3a00;
    for (const m of this.flashMats) {
      m.color?.lerp(new THREE.Color(tint), 0.6);
      (m as any)._base = { e: glow, i: (v & 3) === 1 ? 0.45 : 0.8 };
    }
    if (v & 4) this.baseScale = 1.3;
    this.root.scale.setScalar(this.baseScale);
  }

  /** 🎨 Medium/High graphics: an animated model instead of the hand-made body. */
  private mixer?: THREE.AnimationMixer;
  private acts: { idle?: THREE.AnimationAction; walk?: THREE.AnimationAction; attack?: THREE.AnimationAction } = {};
  private cur?: THREE.AnimationAction;
  private useModel(obj: THREE.Group, clips: THREE.AnimationClip[], mk: { height: number; tint?: number }) {
    fitModel(obj, { height: mk.height });
    obj.traverse(o => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = true;
      // own materials: hit flashes must not light up every monster
      const mats = (Array.isArray(m.material) ? m.material : [m.material]).map(x => {
        const c = (x as THREE.MeshStandardMaterial).clone();
        if (mk.tint !== undefined && c.color) { c.color.lerp(new THREE.Color(mk.tint), 0.55); c.emissive?.setHex(mk.tint); c.emissiveIntensity = 0.35; }
        this.flashMats.push(c); return c;
      });
      m.material = Array.isArray(m.material) ? mats : mats[0];
    });
    this.body.add(obj);
    this.mixer = new THREE.AnimationMixer(obj);
    const find = (...names: string[]) => { const c = clips.find(cl => names.some(n => cl.name.split('|').pop() === n)); return c ? this.mixer!.clipAction(c) : undefined; };
    this.acts = { idle: find('Idle', 'Flying_Idle', 'Flying'), walk: find('Walk', 'Run', 'Fast_Flying', 'Flying'), attack: find('Bite_Front', 'Punch', 'Headbutt', 'Attack') };
    if (this.acts.attack) { this.acts.attack.setLoop(THREE.LoopOnce, 1); this.acts.attack.clampWhenFinished = true; }
    this.cur = this.acts.idle; this.cur?.play();
  }
  private play(a?: THREE.AnimationAction) {
    if (!a || a === this.cur) return;
    a.reset().fadeIn(0.15).play(); this.cur?.fadeOut(0.15); this.cur = a;
  }

  /** Returns the damage the bot just took (for hit effects), 0 if none. */
  update(t: number, dt: number, moving: boolean, hp: number, maxHp: number, carrying: number, state: number, camera: THREE.Camera) {
    const tt = t + this.phase;
    let hit = 0;
    if (this.lastHp >= 0 && hp < this.lastHp) { if (this.hitShown <= 0) this.flash = 1; hit = this.lastHp - hp; }
    this.lastHp = hp; this.hitShown -= dt;
    const j = this.juice, bs = this.baseScale;
    this.root.scale.set(bs * j.sxz, bs * j.sy, bs * j.sxz);
    if (j.hold > 0) dt = 0; // the short hold: the monster's own animation stops too
    const frozen = state === 2;
    this.ice.visible = frozen;
    const wTarget = state === 1 ? 1 : 0;
    this.windup += (wTarget - this.windup) * Math.min(1, dt * 14);
    const anim = frozen ? 0 : 1;
    if (this.mixer) {
      this.play(state === 1 ? this.acts.attack ?? this.acts.idle : moving ? this.acts.walk ?? this.acts.idle : this.acts.idle);
      this.mixer.update(frozen ? 0 : dt);
    } else if (this.kind === BotKind.Gloop || this.kind === BotKind.Shadow || this.kind === BotKind.Ember) {
      const sq = Math.sin(tt * (moving ? 10 : 3)) * (moving ? 0.12 : 0.05) * anim;
      const w = this.windup;
      this.body.scale.set(1 + sq * 0.5 + w * 0.25, 1 - sq - w * 0.3, 1 + sq * 0.5 + w * 0.25);
      this.body.position.y = moving && anim ? Math.abs(Math.sin(tt * 10)) * 0.25 : 0;
    } else if (this.kind === BotKind.Zip) {
      this.body.position.y = Math.sin(tt * 3) * 0.15 * anim;
      this.body.rotation.z = moving ? Math.sin(tt * 2) * 0.15 : 0;
      if (anim) this.rotors.forEach(r => r.rotation.y = tt * 40);
      this.loot!.visible = carrying > 0;
    } else {
      this.body.rotation.z = moving && anim ? Math.sin(tt * 4) * 0.06 : 0;
      this.body.position.y = moving && anim ? Math.abs(Math.sin(tt * 4)) * 0.12 : 0;
      const raise = this.windup * 2.4;
      this.arms.forEach((a, i) => { a.rotation.x = -raise + (moving && anim ? Math.sin(tt * 4 + i * Math.PI) * 0.4 : 0); });
    }
    this.flash = Math.max(0, this.flash - dt * 7);
    for (const m of this.flashMats) {
      if (!(m as any)._base) (m as any)._base = { e: m.emissive.getHex(), i: m.emissiveIntensity };
      const base = (m as any)._base;
      if (this.flash > 0.01) { m.emissive.setHex(0xffffff); m.emissiveIntensity = this.flash * 2.5; }
      else if (this.windup > 0.05) { m.emissive.setHex(0xff2a1a); m.emissiveIntensity = base.i + this.windup * 1.5; }
      else { m.emissive.setHex(base.e); m.emissiveIntensity = base.i; }
    }
    const show = hp < maxHp;
    this.hpBg.visible = this.hpFg.visible = show;
    if (show) {
      this.hpFg.scale.x = Math.max(0.001, hp / maxHp);
      const q = camera.quaternion.clone().premultiply(this.root.quaternion.clone().invert());
      this.hpBg.quaternion.copy(q); this.hpFg.quaternion.copy(q);
      const off = new THREE.Vector3(-0.58, 0, 0.001).applyQuaternion(q);
      this.hpFg.position.set(off.x, this.hpBg.position.y + off.y, off.z);
    }
    return hit;
  }
}

/** All Levi Coins on the ground in one instanced mesh (3 draw calls instead of hundreds). */
export class CoinField {
  mesh: THREE.InstancedMesh;
  private ids: number[] = [];                       // slot -> item id
  private data: { x: number; y: number; z: number; ph: number }[] = [];
  private slotOf = new Map<number, number>();
  private m4 = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(1, 1, 1);
  constructor(scene: THREE.Scene, max = 600) {
    this.mesh = new THREE.InstancedMesh(coinGeo(0.5), [coinSideMat, coinFaceMat, coinFaceMat], max);
    this.mesh.count = 0; this.mesh.castShadow = true; this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  add(id: number, x: number, y: number, z: number) {
    if (this.slotOf.has(id) || this.ids.length >= this.mesh.instanceMatrix.count) return;
    this.slotOf.set(id, this.ids.length); this.ids.push(id); this.data.push({ x, y, z, ph: Math.random() * 6 });
    this.mesh.count = this.ids.length;
  }
  remove(id: number) {
    const slot = this.slotOf.get(id); if (slot === undefined) return;
    const last = this.ids.length - 1;
    if (slot !== last) { this.ids[slot] = this.ids[last]; this.data[slot] = this.data[last]; this.slotOf.set(this.ids[slot], slot); }
    this.ids.pop(); this.data.pop(); this.slotOf.delete(id);
    this.mesh.count = this.ids.length;
  }
  update(t: number) {
    for (let i = 0; i < this.data.length; i++) {
      const d = this.data[i];
      this.m4.compose(this.p.set(d.x, d.y + Math.sin(t * 2 + d.ph) * 0.12, d.z), this.q.setFromEuler(this.e.set(0, t * 2.2 + d.ph, 0)), this.s);
      this.mesh.setMatrixAt(i, this.m4);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------- Base modules ----------------
const metal = shared(new THREE.MeshStandardMaterial({ color: 0xc9ced8, roughness: 0.4, metalness: 0.6 }));
const darkMetal = shared(new THREE.MeshStandardMaterial({ color: 0x2f3440, roughness: 0.45, metalness: 0.6 }));
const glass = shared(new THREE.MeshPhysicalMaterial({ color: 0xbfe8ff, roughness: 0.05, transparent: true, opacity: 0.35, clearcoat: 1, metalness: 0 }));
const solarMat = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!;
  x.fillStyle = '#0d1a3a'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#3a5a9a'; x.lineWidth = 2;
  for (let i = 0; i <= 128; i += 21) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 128); x.stroke(); x.beginPath(); x.moveTo(0, i); x.lineTo(128, i); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return shared(new THREE.MeshStandardMaterial({ map: shared(t), roughness: 0.15, metalness: 0.8 }));
})();

/** A 3D model for a base module. userData.status = the status light material, userData.spin = parts that animate. */
export function makeModule(type: string, ownerColor: number): THREE.Group {
  const g = new THREE.Group();
  const status = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x38e0ff, emissiveIntensity: 2 });
  const accent = new THREE.MeshStandardMaterial({ color: ownerColor, roughness: 0.5 });
  const spin: { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[] = [];
  const add = (m: THREE.Mesh, x = 0, y = 0, z = 0) => { m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; g.add(m); return m; };
  const light = (x: number, y: number, z: number, r = 0.08) => add(new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), status), x, y, z);
  switch (type) {
    case 'solar': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.4, 8), darkMetal), 0, 0.7, 0);
      const panel = add(new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.08, 1.4, 2, 0.03), solarMat), 0, 1.5, 0); panel.rotation.x = -0.5;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.3, 0.5), accent), 0, 0.15, 0);
      light(0.3, 0.35, 0.26);
      break;
    }
    case 'oxygen': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.9, 1.6, 20), metal), 0, 0.8, 0);
      add(new THREE.Mesh(new THREE.SphereGeometry(0.8, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), metal), 0, 1.6, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.82, 0.06, 6, 24), accent), 0, 1.0, 0).rotation.x = Math.PI / 2;
      const fan = new THREE.Group(); fan.position.y = 2.45;
      for (let k = 0; k < 3; k++) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.16), darkMetal); b.rotation.y = (k / 3) * Math.PI; fan.add(b); }
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5), darkMetal), 0, 2.2, 0);
      g.add(fan); spin.push({ obj: fan, axis: 'y', speed: 6 });
      const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.05, 6, 24), status), 0, 1.75, 0); ring.rotation.x = Math.PI / 2;
      break;
    }
    case 'pump': {
      add(new THREE.Mesh(new RoundedBoxGeometry(1.6, 0.6, 1.2, 2, 0.08), darkMetal), 0, 0.3, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 2.2, 12), metal), 0.4, 1.4, 0);
      const arm = new THREE.Group(); arm.position.set(-0.2, 1.7, 0);
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.14, 0.18), accent); beam.castShadow = true; arm.add(beam);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.5, 0.3), metal); head.position.x = -0.9; arm.add(head);
      g.add(arm); spin.push({ obj: arm, axis: 'z', speed: -1 }); // rocking (handled specially)
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.6, 8), new THREE.MeshStandardMaterial({ color: 0x1d6f8a, emissive: 0x1d8fbf, emissiveIntensity: 0.6 })), 0.4, 2.6, 0);
      light(-0.6, 0.65, 0.5);
      break;
    }
    case 'greenhouse': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.0, 0.3, 24), darkMetal), 0, 0.15, 0);
      add(new THREE.Mesh(new THREE.SphereGeometry(1.8, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), glass), 0, 0.3, 0);
      const frame = add(new THREE.Mesh(new THREE.SphereGeometry(1.82, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xdfe4ee, wireframe: true })), 0, 0.3, 0); frame.castShadow = false;
      const leaf = new THREE.MeshStandardMaterial({ color: 0x4fbf5a, roughness: 0.8, emissive: 0x0a3a10, emissiveIntensity: 0.3 });
      for (let k = 0; k < 7; k++) { const a = k * 0.9, r = 0.4 + (k % 3) * 0.35; add(new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.6 + (k % 2) * 0.4, 6), leaf), Math.cos(a) * r, 0.65, Math.sin(a) * r); }
      add(new THREE.Mesh(new THREE.TorusGeometry(1.95, 0.05, 6, 32), accent), 0, 0.3, 0).rotation.x = Math.PI / 2;
      light(0, 0.4, 1.95);
      break;
    }
    case 'habitat': {
      add(new THREE.Mesh(new THREE.SphereGeometry(2.0, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), metal), 0, 0, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(2.0, 0.08, 6, 32), accent), 0, 0.25, 0).rotation.x = Math.PI / 2;
      add(new THREE.Mesh(new RoundedBoxGeometry(1.0, 1.5, 0.6, 2, 0.08), darkMetal), 0, 0.75, 1.75);
      const win = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffc070, emissiveIntensity: 1.6 });
      for (const a of [0.9, 2.2, 3.6, 5.0]) add(new THREE.Mesh(new THREE.CircleGeometry(0.22, 12), win), Math.sin(a) * 1.6, 1.05, Math.cos(a) * 1.6).lookAt(Math.sin(a) * 5, 1.05, Math.cos(a) * 5);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.2), darkMetal), 0.9, 2.2, 0);
      light(0.9, 2.85, 0, 0.1);
      break;
    }
    case 'pad': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.3, 0.2, 8), darkMetal), 0, 0.1, 0);
      const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d')!;
      x.fillStyle = '#2f3440'; x.fillRect(0, 0, 256, 256); x.strokeStyle = '#ffc94a'; x.lineWidth = 10; x.beginPath(); x.arc(128, 128, 100, 0, 7); x.stroke();
      x.fillStyle = '#ffc94a'; x.font = '800 130px "Exo 2", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('H', 128, 136);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const top = add(new THREE.Mesh(new THREE.CircleGeometry(3.0, 8), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 })), 0, 0.21, 0); top.rotation.x = -Math.PI / 2;
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + Math.PI / 8; light(Math.cos(a) * 3.05, 0.25, Math.sin(a) * 3.05, 0.1); }
      break;
    }
    case 'turret': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.8, 12), darkMetal), 0, 0.4, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 1.0, 8), metal), 0, 1.2, 0);
      const head = new THREE.Group(); head.position.y = 1.9;
      const box = new THREE.Mesh(new RoundedBoxGeometry(0.8, 0.5, 0.8, 2, 0.08), accent); box.castShadow = true; head.add(box);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 8), darkMetal); barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.6; head.add(barrel);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ color: 0x220000, emissive: 0xff2a2a, emissiveIntensity: 3 })); eye.position.set(0, 0.1, 0.41); head.add(eye);
      g.add(head); g.userData.head = head; spin.push({ obj: head, axis: 'y', speed: 0.6 });
      light(0, 0.85, 0.62);
      break;
    }
    case 'wall': case 'wall2': case 'wall3': {
      const lv = type === 'wall3' ? 3 : type === 'wall2' ? 2 : 1;
      add(new THREE.Mesh(new RoundedBoxGeometry(2.0, 1.7 + (lv - 1) * 0.25, 0.4 + (lv - 1) * 0.12, 2, 0.05), lv > 1 ? darkMetal : metal), 0, 0.85 + (lv - 1) * 0.12, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.12, 0.44 + (lv - 1) * 0.12), accent), 0, 1.5 + (lv - 1) * 0.25, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.08, 0.42 + (lv - 1) * 0.12), darkMetal), 0, 0.3, 0);
      // 🧱 reinforced: armour plates (level 2) and spikes on top (level 3)
      if (lv >= 2) for (const sz of [-1, 1]) for (const sx of [-0.55, 0.55]) add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.9, 0.06), metal), sx, 0.9, sz * (0.26 + (lv - 1) * 0.06));
      if (lv >= 3) for (const sx of [-0.7, -0.23, 0.23, 0.7]) add(new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.45, 5), darkMetal), sx, 2.35, 0);
      break;
    }
    case 'gate': case 'gate2': case 'gate3': {
      const lv = type === 'gate3' ? 3 : type === 'gate2' ? 2 : 1;
      // two posts, a beam and a glowing door field in the team colour (your team walks through it)
      for (const sx of [-0.85, 0.85]) add(new THREE.Mesh(new RoundedBoxGeometry(0.3, 2.2 + (lv - 1) * 0.2, 0.5 + (lv - 1) * 0.1, 2, 0.05), lv > 1 ? darkMetal : metal), sx, 1.1, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.25, 0.5 + (lv - 1) * 0.1), accent), 0, 2.2 + (lv - 1) * 0.2, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.9, 0.05), new THREE.MeshStandardMaterial({ color: 0x38e0ff, emissive: 0x38e0ff, emissiveIntensity: 0.8, transparent: true, opacity: 0.35, depthWrite: false })), 0, 1.05, 0);
      if (lv >= 3) for (const sx of [-0.85, 0.85]) add(new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.5, 5), darkMetal), sx, 2.75, 0);
      light(0, 2.45 + (lv - 1) * 0.2, 0.3);
      break;
    }
    case 'shieldgen': {
      // a pylon with a glowing core and the force-field dome (12 m)
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.2, 0.5, 8), darkMetal), 0, 0.25, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 2.6, 8), metal), 0, 1.8, 0);
      add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.45, 1), new THREE.MeshStandardMaterial({ color: 0x0a2a3a, emissive: 0x38e0ff, emissiveIntensity: 2.2 })), 0, 3.3, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.06, 6, 24), accent), 0, 2.6, 0).rotation.x = Math.PI / 2;
      const dome = new THREE.Mesh(new THREE.SphereGeometry(12, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x38e0ff, emissive: 0x2fa8ff, emissiveIntensity: 0.4, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide }));
      dome.castShadow = false; dome.receiveShadow = false; g.add(dome);
      light(0, 0.6, 1.0);
      break;
    }
    case 'refinery': {
      // ⚗️ Libi Crystal Refinery: a furnace with a big pink crystal melting into two fuel vats
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.5, 0.3, 8), darkMetal), 0, 0.15, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.9, 1.3, 8), metal), 0, 0.95, 0);
      const crystal = new THREE.Group();
      const pink = new THREE.MeshStandardMaterial({ color: 0xff5fd8, emissive: 0xff3fc0, emissiveIntensity: 1.4, roughness: 0.2, metalness: 0.1 });
      const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), pink); c1.scale.set(0.8, 1.5, 0.8); crystal.add(c1);
      const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), pink); c2.position.set(0.35, -0.2, 0.1); c2.scale.set(0.7, 1.4, 0.7); crystal.add(c2);
      crystal.position.y = 2.3; g.add(crystal); spin.push({ obj: crystal, axis: 'y', speed: 0.8 });
      const vat = new THREE.MeshStandardMaterial({ color: 0xffd25a, roughness: 0.3, metalness: 0.5 });
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.7, 6, 12), vat), 1.0, 0.85, 0.5);
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.7, 6, 12), vat), 1.0, 0.85, -0.5);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.06, 6, 24), accent), 0, 1.6, 0).rotation.x = Math.PI / 2;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.0, 6), metal), 0.6, 1.3, 0).rotation.z = Math.PI / 2;
      light(-0.9, 0.5, 0.6);
      break;
    }
    case 'cargo': {
      // 📦 Cargo Launcher: a small launch rail with a cargo rocket and crates
      add(new THREE.Mesh(new RoundedBoxGeometry(3.6, 0.3, 3.6, 2, 0.08), darkMetal), 0, 0.15, 0);
      const crate = new THREE.MeshStandardMaterial({ color: 0xe0503a, roughness: 0.6 });
      add(new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.6, 0.7, 2, 0.05), crate), -1.1, 0.6, 1.1);
      add(new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.6, 0.7, 2, 0.05), crate), -1.1, 0.6, 0.3);
      add(new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.6, 0.7, 2, 0.05), crate), -1.1, 1.2, 0.7);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 3.2, 0.15), metal), 0.9, 1.9, -0.6);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.6, 12), new THREE.MeshStandardMaterial({ color: 0xf2f3f6, roughness: 0.35 })), 0.5, 1.4, -0.6);
      add(new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 12), accent), 0.5, 2.5, -0.6);
      light(1.4, 0.5, 1.4);
      break;
    }
    case 'battery': {
      add(new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 0.8), darkMetal), 0, 0.5, 0);
      const cell = new THREE.MeshStandardMaterial({ color: 0x0b2a14, emissive: 0x5cff9d, emissiveIntensity: 1.2 });
      for (let i = 0; i < 4; i++) add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.6, 0.06), cell), -0.36 + i * 0.24, 0.55, 0.42);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10), metal), -0.3, 1.09, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.18, 10), accent), 0.3, 1.09, 0);
      g.userData.cellMat = cell;
      break;
    }
    case 'beacon': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 8), darkMetal), 0, 0.25, 0);
      add(new THREE.Mesh(new RoundedBoxGeometry(1.2, 1.4, 1.2, 2, 0.1), metal), 0, 1.2, 0);
      add(new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.16, 1.22), accent), 0, 1.75, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 2.6, 8), darkMetal), 0, 3.2, 0);
      const dish = new THREE.Group(); dish.position.y = 3.4;
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8, 0, Math.PI * 2, 0, Math.PI / 3), metal);
      bowl.rotation.x = -Math.PI / 2.4; bowl.position.z = 0.15; bowl.castShadow = true; dish.add(bowl);
      g.add(dish); spin.push({ obj: dish, axis: 'y', speed: 0.8 });
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.55), new THREE.MeshStandardMaterial({ color: ownerColor, side: THREE.DoubleSide, emissive: ownerColor, emissiveIntensity: 0.3 }));
      flag.position.set(0.48, 4.15, 0); g.add(flag); g.userData.flag = flag;
      light(0, 4.55, 0, 0.14);
      // coin slot
      add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.04), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffc94a, emissiveIntensity: 1.5 })), 0, 1.3, 0.62);
      break;
    }
    case 'school': {
      // a little school: walls, a pointed roof, bright windows, a door and a flag pole with a book sign
      add(new THREE.Mesh(new RoundedBoxGeometry(3.4, 1.8, 2.6, 2, 0.08), metal), 0, 0.9, 0);
      const roof = add(new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.2, 4), accent), 0, 2.4, 0); roof.rotation.y = Math.PI / 4; roof.scale.set(1, 1, 0.75);
      const win = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0xffd890, emissiveIntensity: 1.4 });
      for (const sx of [-1.1, 1.1]) add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.55, 0.05), win), sx, 1.1, 1.31);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.06), darkMetal), 0, 0.55, 1.31);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.6), darkMetal), 1.5, 3.0, -1.0);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.04), new THREE.MeshStandardMaterial({ color: 0x2f6bff, emissive: 0x2f6bff, emissiveIntensity: 0.5 })), 1.82, 3.5, -1.0);
      light(0, 1.95, 1.32, 0.1);
      break;
    }
    case 'gym': {
      // two running machines on a platform under a roof
      add(new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.15, 2.2), darkMetal), 0, 0.08, 0);
      const belt = new THREE.MeshStandardMaterial({ color: 0x1c1f26, roughness: 0.9 });
      for (const sx of [-0.75, 0.75]) {
        add(new THREE.Mesh(new RoundedBoxGeometry(0.7, 0.18, 1.5, 2, 0.05), belt), sx, 0.3, 0);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), metal), sx - 0.3, 0.8, -0.65);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.0, 0.06), metal), sx + 0.3, 0.8, -0.65);
        add(new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.25, 0.1), accent), sx, 1.3, -0.65);
      }
      for (const [x, z] of [[-1.4, -1], [1.4, -1], [-1.4, 1], [1.4, 1]] as const) add(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2), metal), x, 1.2, z);
      add(new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 2.3), accent), 0, 2.3, 0);
      light(0, 1.45, -0.6);
      break;
    }
    case 'terrarium': {
      // 🪱 a sealed dish of clear jelly under a glass dome on a lab stand (terrarium.ts draws the worms inside, at DISH_Y)
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.2, 20), darkMetal), 0, 0.1, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.6, 0.55, 14), metal), 0, 0.47, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.8, 0.12, 28), metal), 0, 0.8, 0);
      const jelly = add(new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.08, 28), new THREE.MeshStandardMaterial({ color: 0x3c5a4a, roughness: 0.35 })), 0, 0.9, 0); jelly.castShadow = false;
      const dome = add(new THREE.Mesh(new THREE.SphereGeometry(0.96, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2), glass), 0, 0.88, 0); dome.scale.y = 0.6; dome.castShadow = false;
      add(new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.05, 8, 36), accent), 0, 0.88, 0).rotation.x = Math.PI / 2;
      light(0, 0.72, 0.95, 0.06);
      break;
    }
    case 'mine': {
      // a drilling rig: a frame tower with a spinning drill and an ore cart
      add(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.4, 0.3, 10), darkMetal), 0, 0.15, 0);
      for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]] as const) { const leg = add(new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.0, 0.12), metal), x * 0.8, 1.6, z * 0.8); leg.rotation.set(-z * 0.12, 0, x * 0.12); }
      add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.25, 1.0), accent), 0, 3.1, 0);
      const drill = new THREE.Group(); drill.position.y = 1.6;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 8), metal); drill.add(shaft);
      const bit = new THREE.Mesh(new THREE.ConeGeometry(0.35, 0.8, 8), darkMetal); bit.position.y = -1.4; bit.rotation.x = Math.PI; drill.add(bit);
      const screw = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.05, 6, 16), accent); screw.rotation.x = Math.PI / 2; screw.position.y = -0.6; drill.add(screw);
      g.add(drill); spin.push({ obj: drill, axis: 'y', speed: 5 });
      add(new THREE.Mesh(new RoundedBoxGeometry(0.9, 0.5, 0.6, 2, 0.06), darkMetal), 1.0, 0.55, 0.9);
      light(0, 3.3, 0.5);
      break;
    }
    case 'fuelplant': {
      // electrolysis plant: a water tank, two gas tanks (hydrogen and oxygen) and pipes
      add(new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.25, 2.2), darkMetal), 0, 0.12, 0);
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.6, 16), new THREE.MeshStandardMaterial({ color: 0x2f8fbf, roughness: 0.3, metalness: 0.4 })), -0.9, 1.05, 0);
      const h2 = new THREE.MeshStandardMaterial({ color: 0xe8f6ff, roughness: 0.25, metalness: 0.5 });
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.45, 1.4, 6, 14), h2), 0.55, 1.25, -0.5);
      add(new THREE.Mesh(new THREE.CapsuleGeometry(0.35, 1.0, 6, 14), h2), 0.95, 1.0, 0.55);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.05, 6, 20), accent), 0.55, 1.5, -0.5).rotation.x = Math.PI / 2;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.5, 6), metal), -0.2, 1.75, -0.25).rotation.z = Math.PI / 2;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.05), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x5cff9d, emissiveIntensity: 1.2 })), -0.9, 1.3, 0.62);
      light(1.3, 0.4, 0.9);
      break;
    }
    case 'lamp': {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.6, 8), darkMetal), 0, 1.3, 0);
      const orbMat = new THREE.MeshStandardMaterial({ color: 0xfff2d0, emissive: 0xffd890, emissiveIntensity: 2.5 });
      add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), orbMat), 0, 2.7, 0);
      add(new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.03, 6, 16), accent), 0, 2.7, 0).rotation.x = Math.PI / 2;
      g.userData.lampMat = orbMat;
      break;
    }
  }
  g.userData.status = status;
  g.userData.accent = accent;
  g.userData.spin = spin;
  // fewer draw calls: the parts of one building that share a material become one mesh
  // (moving parts stay separate groups — their own parts are merged inside them)
  const keep = new Set<THREE.Object3D>([g.userData.flag].filter(Boolean));
  mergeByMaterial(g, keep);
  for (const s of spin) mergeByMaterial(s.obj, keep);
  return g;
}

/** Merge the direct mesh children of `parent` that share a material into one mesh per material. */
export function mergeByMaterial(parent: THREE.Object3D, keep: Set<THREE.Object3D> = new Set()) {
  const byMat = new Map<THREE.Material, THREE.Mesh[]>();
  for (const c of parent.children) {
    const m = c as THREE.Mesh;
    if (!m.isMesh || keep.has(m) || Array.isArray(m.material) || m.children.length) continue;
    const list = byMat.get(m.material as THREE.Material) ?? [];
    list.push(m); byMat.set(m.material as THREE.Material, list);
  }
  for (const [mat, list] of byMat) {
    if (list.length < 2) continue;
    const geos = list.map(m => {
      m.updateMatrix();
      const src = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
      const g = new THREE.BufferGeometry();
      for (const a of ['position', 'normal', 'uv'] as const) { const at = src.getAttribute(a); if (at) g.setAttribute(a, at); }
      g.applyMatrix4(m.matrix);
      return g;
    });
    if (!geos.every(g => g.getAttribute('uv'))) for (const g of geos) g.deleteAttribute('uv');
    const merged = mergeGeometries(geos);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list.some(m => m.castShadow); mesh.receiveShadow = list.some(m => m.receiveShadow);
    for (const m of list) { parent.remove(m); m.geometry.dispose(); }
    parent.add(mesh);
  }
}

/** Turn a module model into a see-through placement preview. */
export function ghostify(g: THREE.Group) {
  const mat = new THREE.MeshBasicMaterial({ color: 0x5cff9d, transparent: true, opacity: 0.38, depthWrite: false });
  g.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.material = mat; m.castShadow = false; m.receiveShadow = false; } });
  g.userData.ghostMat = mat;
  return g;
}

/** The Colony Ship (lands on the Landing Pad at 100% readiness). */
export function makeColonyShip(): THREE.Group {
  const g = new THREE.Group();
  const hull = new THREE.MeshStandardMaterial({ color: 0xe6e9f0, metalness: 0.7, roughness: 0.3 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x2f3440, metalness: 0.7, roughness: 0.4 });
  const glow = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: 0x38e0ff, emissiveIntensity: 3 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.4, 5.5, 24), hull); body.position.y = 3.6;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3, 24), hull); nose.position.y = 7.85;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.1, 0.4, 24), trim); band.position.y = 2.6;
  const win = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 6, 24), glow); win.rotation.x = Math.PI / 2; win.position.y = 5.4;
  g.add(body, nose, band, win);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.25, 2.2, 0.25), trim); leg.position.set(Math.cos(a) * 2.5, 1.1, Math.sin(a) * 2.5); leg.rotation.z = Math.cos(a) * 0.35; leg.rotation.x = -Math.sin(a) * 0.35;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 2.2, 1.2), hull); fin.position.set(Math.cos(a) * 2.3, 2.5, Math.sin(a) * 2.3); fin.rotation.y = -a;
    g.add(leg, fin);
  }
  const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#ff9a3a'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  flame.scale.set(4, 7, 1); flame.position.y = -0.5; g.add(flame); g.userData.flame = flame;
  g.traverse(o => { if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  return g;
}
