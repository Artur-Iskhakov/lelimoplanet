// 🪰 The pet fly on the field (spec: docs/specs/fly-pet.md §6-§7, safety review S1 / S3 / S4 / S11).
// Lore (Artur, 2026-12-18, after science-gate): a ROBOT fly. A living fly could not breathe on the plaza, so a machine
// with a fly's body plan (red eyes, two wings, two halteres, six legs, antennae) comes instead, drawn about 0.3 m long.
// It is NOT the lab fly: no brain model runs here, the robot follows the simple game rules below (GAME_RULE). Everything
// is computed on each client from the owner's avatar; the server only sends PlayerSnap[16] (level + 8 x band) and
// `flytrick {id}`. The startle is a game animation (never called a reflex); the Moonwalk is a backward WALK (game rule).
//
// Cost: ALL pets together are 2 draw calls (one InstancedMesh for the bodies, one for the wings), no textures, no shadows,
// no allocation per frame, at most PET.max pets drawn (the nearest ones).
//
// S1 (photosensitivity): nothing here changes brightness over time. The wing "beat" is a still, translucent fan of three
// ghost blades per side (a blur), never a light/dark swap. tests/client/flypet.test.ts checks every material and every
// per-pet colour for changes per second.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LAB_DOOR } from '../../shared/config';
import { unpackPet } from '../../shared/flypet';

// ---------------------------------------------------------------------------------------------------------------- text
export type PetLang = 'en' | 'ru';
export type PetLabel = 'REAL' | 'MODEL' | 'FICTION' | 'GAME_RULE';
/** One line of pet text. `claims` = ids in science/claims.json (empty = not a science line); `label` = what the "?" card shows. */
export interface PetLine { en: string; ru: string; claims: string[]; label?: PetLabel }

/** EVERY pet string of the game tab lives here (EN + RU). No guilt words (S4): tests/client/flypet.test.ts checks the list. */
export const PET_TEXT = {
  call: { en: 'Call my fly', ru: 'Позвать муху', claims: [] },
  home: { en: 'Send my fly home', ru: 'Отправить муху домой', claims: [] },
  trick: { en: 'Moonwalk', ru: 'Лунная походка', claims: [] },
  band: { en: 'Band colour', ru: 'Цвет ленточки', claims: [] },
  band0: { en: 'No band', ru: 'Без ленточки', claims: [] },
  band1: { en: 'Teal band', ru: 'Бирюзовая ленточка', claims: [] },
  band2: { en: 'Orange band', ru: 'Оранжевая ленточка', claims: [] },
  band3: { en: 'Violet band', ru: 'Фиолетовая ленточка', claims: [] },
  // spoken once, when the robot first comes out (two short sentences each)
  first1: { en: 'A real fruit fly is tiny: 2 to 3 mm. And it needs oxygen.', ru: 'Настоящая плодовая мушка крошечная: 2–3 мм. И ей нужен кислород.', claims: ['flypet-robot-body'], label: 'FICTION' },
  first2: { en: 'Out here there is none. So a robot fly comes instead.', ru: 'Здесь его нет. Поэтому вместо неё летает муха-робот.', claims: ['flypet-robot-body'], label: 'FICTION' },
  // the "?" chip on the pet button
  why: {
    en: 'The robot is made big so you can see it. It is a machine: no brain inside. It copies the tricks you taught.',
    ru: 'Робота сделали большим, чтобы его было видно. Это машина: мозга внутри нет. Он повторяет трюки из твоих уроков.',
    claims: ['flypet-robot-body', 'flypet-field-rules'], label: 'FICTION',
  },
  honest: {
    en: 'The thinking fly lives in the lab. Out here the robot plays its tricks.',
    ru: 'Думающая муха живёт в лаборатории. А здесь робот показывает её трюки.',
    claims: ['flypet-field-rules'], label: 'GAME_RULE',
  },
  grown: {
    en: 'The brain model (about 33 MB) runs only in the Neuro Lab tab. On the plaza the pet follows simple game rules, so your laptop stays fast. Nothing about the pet comes from the brain model while you play.',
    ru: 'Модель мозга (около 33 МБ) работает только во вкладке Neuro Lab. На площади питомец следует простым правилам игры, поэтому ноутбук не тормозит. Пока ты играешь, питомец ничего не получает от модели мозга.',
    claims: ['flypet-field-rules'], label: 'GAME_RULE',
  },
  levels: { en: 'Level, tricks and colours are game rules.', ru: 'Уровень, трюки и цвета — правила игры.', claims: ['flypet-levels'], label: 'GAME_RULE' },
} as const satisfies Record<string, PetLine>;
export type PetTextKey = keyof typeof PET_TEXT;
export const petText = (k: PetTextKey, lang: PetLang = 'en'): string => PET_TEXT[k][lang];

/** Band colours (index = band; 0 = no band). 1-3 unlock at level 2 (shared/flypet bandAllowed). */
export const BAND_COLORS: readonly number[] = [0x000000, 0x2fc4b2, 0xff9f43, 0x9b7bff];
/** Keys (KeyboardEvent.code). Every letter is taken in the game tab, so the pet sits next to "1 = Super". */
export const PET_KEY = 'Digit2';
export const PET_TRICK_KEY = 'Digit3';
export const PET_BAND_KEY = 'Digit4'; // next band colour (level 2)

// ------------------------------------------------------------------------------------------------------------- motion
/** GAME_RULE numbers of the field pet (metres, seconds). */
export const PET = {
  max: 12,            // pets drawn at once (the nearest to the camera)
  size: 0.34,         // body length
  followH: 1.2,       // hover height over the owner's feet
  side: 0.75, back: 0.3, // hover place: to the owner's side and a little behind
  rate: 4.5,          // easing rate towards the hover place (1/s)
  maxSpeed: 14,       // m/s
  teleport: 30,       // further than this from its place: it is simply there
  idleS: 5,           // owner still for this long -> lands on the shoulder
  stillSpeed: 0.35,   // owner slower than this = standing still
  shoulder: { x: 0.33, y: 1.72, z: 0.02 }, // owner-local landing spot
  hop: 0.2,           // S3: startle hop height (never more)
  hopS: 0.45,         // hop duration
  bangS: 1.0,         // the "!" shape stays this long
  startleGapS: 6,     // at most one startle per this many seconds
  trickS: 2.8,        // Moonwalk duration (< FLY_TRICK_GAP_S, so two tricks never overlap)
  trickWalk: 0.45,    // backward walking speed (m/s)
  appearS: 0.4, leaveS: 1.2, // grow in / fly home and shrink out
  doorH: 1.4,         // appears this high at the Institute door
  minCamDist: 1.0,    // S3: closer than this to the camera the pet shrinks (never more than ~10 % of the screen)
} as const;

export interface PetOwner { x: number; y: number; z: number; yaw: number; speed: number }
export interface PetSim {
  x: number; y: number; z: number; yaw: number;
  /** extra height of the startle hop right now (0..PET.hop) and body roll of the Moonwalk (rad) */
  hopY: number; roll: number;
  level: number; band: number;
  still: number; startleT: number; startleCd: number;
  trickT: number; tx: number; ty: number; tz: number; tyaw: number;
  /** 0 = wings out (a blur fan), 1 = folded over the back */
  fold: number;
  /** 0..1 size while it appears / goes home */
  show: number;
  leaving: boolean; perched: boolean; hidden: boolean;
  ph: number;
  o: PetOwner;
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const ease = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

/** The hover place next to an owner (out: reused object). */
export function followSpot(o: PetOwner, out: { x: number; y: number; z: number }) {
  const s = Math.sin(o.yaw), c = Math.cos(o.yaw);
  out.x = o.x + c * PET.side - s * PET.back; out.z = o.z - s * PET.side - c * PET.back; out.y = o.y + PET.followH;
  return out;
}
/** The landing spot on the owner's shoulder. */
export function shoulderSpot(o: PetOwner, out: { x: number; y: number; z: number }) {
  const s = Math.sin(o.yaw), c = Math.cos(o.yaw), L = PET.shoulder;
  out.x = o.x + c * L.x + s * L.z; out.z = o.z - s * L.x + c * L.z; out.y = o.y + L.y;
  return out;
}

export function newPetSim(level: number, band: number, o: PetOwner, atDoor: boolean, ph = 0): PetSim {
  const s: PetSim = {
    x: 0, y: 0, z: 0, yaw: o.yaw, hopY: 0, roll: 0, level, band, still: 0, startleT: 0, startleCd: 0,
    trickT: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, fold: 0, show: 0, leaving: false, perched: false, hidden: false, ph,
    o: { x: o.x, y: o.y, z: o.z, yaw: o.yaw, speed: o.speed },
  };
  placePet(s, atDoor);
  return s;
}
const spot = { x: 0, y: 0, z: 0 };
/** Put the pet at the Institute door (FC-05; only when the owner is near enough to fly to) or right at its hover place. */
export function placePet(s: PetSim, atDoor: boolean) {
  const o = s.o;
  if (atDoor && Math.hypot(o.x - LAB_DOOR.x, o.z - LAB_DOOR.z) < PET.teleport) { s.x = LAB_DOOR.x; s.z = LAB_DOOR.z; s.y = o.y + PET.doorH; }
  else { followSpot(o, spot); s.x = spot.x; s.y = spot.y; s.z = spot.z; }
  s.show = 0; s.leaving = false; s.perched = false; s.fold = 0; s.still = 0; s.trickT = 0; s.hopY = 0; s.roll = 0;
}

/** S3: a small hop with a "!" shape (a game animation). No sound; the hop is straight up (never towards the camera). At most one per PET.startleGapS. */
export function startlePet(s: PetSim): boolean {
  if (s.leaving || s.trickT > 0 || s.startleCd > 0) return false;
  s.startleT = PET.bangS; s.startleCd = PET.startleGapS;
  return true;
}
/** Level 2 trick "Moonwalk": lands on the ground in front of the owner and walks backward. */
export function trickPet(s: PetSim): boolean {
  if (s.leaving || s.level < 2 || s.trickT > 0) return false;
  const o = s.o, sn = Math.sin(o.yaw), c = Math.cos(o.yaw);
  s.trickT = PET.trickS; s.startleT = 0;
  s.tx = o.x + sn * 1.3 + c * 0.6; s.tz = o.z + c * 1.3 - sn * 0.6; s.ty = o.y + 0.1; s.tyaw = o.yaw;
  return true;
}
/** Send it home: it flies towards the Institute door and shrinks away (a neutral exit, S4). */
export function sendPetHome(s: PetSim) { s.leaving = true; s.trickT = 0; s.startleT = 0; s.perched = false; }

/**
 * One step of the field pet. Pure: reads s.o (the owner right now), `t` = clock for the gentle bob, `calm` = Calm lights
 * (no bob, no rocking). Returns false when a pet that went home has faded out (the caller drops it).
 */
export function stepPet(s: PetSim, dt: number, t: number, calm = false): boolean {
  const o = s.o;
  s.startleCd = Math.max(0, s.startleCd - dt);
  if (s.leaving) {
    const dx = LAB_DOOR.x - s.x, dz = LAB_DOOR.z - s.z, d = Math.hypot(dx, dz);
    if (d > 0.05) { const v = Math.min(d, 6 * dt); s.x += dx / d * v; s.z += dz / d * v; s.yaw += wrap(Math.atan2(dx, dz) - s.yaw) * ease(dt, 8); }
    s.y += 0.8 * dt; s.fold += (0 - s.fold) * ease(dt, 10); s.hopY = 0; s.roll = 0;
    s.show = Math.max(0, s.show - dt / PET.leaveS);
    return s.show > 0;
  }
  s.show = Math.min(1, s.show + dt / PET.appearS);
  s.still = o.speed < PET.stillSpeed ? s.still + dt : 0;

  let tx: number, ty: number, tz: number, rate: number = PET.rate, wantYaw = o.yaw, wantFold = 0;
  s.roll = 0;
  if (s.trickT > 0) {
    // Moonwalk: stand on the ground, facing the way the owner faced, and walk BACKWARD
    const el = PET.trickS - s.trickT, walk = Math.max(0, el - 0.5) * PET.trickWalk;
    tx = s.tx - Math.sin(s.tyaw) * walk; tz = s.tz - Math.cos(s.tyaw) * walk; ty = s.ty;
    rate = 9; wantYaw = s.tyaw; wantFold = 1;
    if (!calm && el > 0.5) s.roll = Math.sin((el - 0.5) * Math.PI * 2 * 1.2) * 0.14; // 1.2 Hz waddle (a shape change, not a brightness change)
    s.trickT = Math.max(0, s.trickT - dt);
    s.perched = false;
  } else if (s.still >= PET.idleS) {
    shoulderSpot(o, spot); tx = spot.x; ty = spot.y; tz = spot.z; rate = 6;
    const near = Math.hypot(tx - s.x, ty - s.y, tz - s.z) < 0.12;
    s.perched = near; wantFold = near ? 1 : 0;
  } else {
    followSpot(o, spot); tx = spot.x; tz = spot.z;
    ty = spot.y + (calm ? 0 : Math.sin(t * Math.PI * 2 * 0.5 + s.ph) * 0.05); // 0.5 Hz bob
    s.perched = false;
  }
  let dx = tx - s.x, dy = ty - s.y, dz = tz - s.z;
  const d = Math.hypot(dx, dy, dz);
  if (d > PET.teleport) { s.x = tx; s.y = ty; s.z = tz; }
  else if (d > 1e-5) {
    const k = Math.min(ease(dt, rate), (PET.maxSpeed * dt) / d);
    dx *= k; dy *= k; dz *= k;
    s.x += dx; s.y += dy; s.z += dz;
    const hv = Math.hypot(dx, dz) / Math.max(dt, 1e-4);
    if (hv > 1.2 && s.trickT <= 0) wantYaw = Math.atan2(dx, dz); // flying somewhere: nose first
  }
  s.yaw += wrap(wantYaw - s.yaw) * ease(dt, 7);
  s.fold += (wantFold - s.fold) * ease(dt, 9);

  if (s.startleT > 0) {
    const u = (PET.bangS - s.startleT) / PET.hopS;
    s.hopY = u < 1 ? PET.hop * Math.sin(Math.PI * u) : 0;
    s.startleT = Math.max(0, s.startleT - dt);
  } else s.hopY = 0;
  return true;
}

/** S3: closer than PET.minCamDist to the camera the pet shrinks in step, so it never covers more than ~10 % of the screen. */
export const camScale = (dist: number): number => (dist >= PET.minCamDist ? 1 : dist <= 0.25 ? 0 : dist / PET.minCamDist);
/** Share of the screen AREA the pet's box (wing span x body length, at `scale`) covers, seen from `dist` (for the S3 test). */
export function screenShare(dist: number, scale: number, fovDeg = 60, aspect = 16 / 9): number {
  const h = 2 * Math.tan((fovDeg * Math.PI) / 360) * dist, w = h * aspect;
  return (PET.size * 1.7 * scale * PET.size * scale) / (w * h);
}

// ------------------------------------------------------------------------------------------------------------- model
const PART_BODY = 0, PART_BAND = 1, PART_BANG = 2;
const WINGS_PER_PET = 6; // three ghost blades per side = the blur fan (S1: never a flicker)
const BLADE = [-0.5, 0, 0.5]; // stroke angles of the three blades (rad) around the wing's rest angle

function piece(g: THREE.BufferGeometry, color: number | ((x: number, y: number, z: number) => number), part: number, m?: THREE.Matrix4) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  geo.deleteAttribute('uv');
  if (m) geo.applyMatrix4(m);
  const pos = geo.getAttribute('position'), n = pos.count;
  const col = new Float32Array(n * 3), prt = new Float32Array(n).fill(part), c = new THREE.Color();
  for (let i = 0; i < n; i++) { c.setHex(typeof color === 'number' ? color : color(pos.getX(i), pos.getY(i), pos.getZ(i))); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  const out = new THREE.BufferGeometry(); // a plain geometry: only the attributes the pet needs
  out.setAttribute('position', pos); out.setAttribute('normal', geo.getAttribute('normal'));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aPart', new THREE.BufferAttribute(prt, 1));
  return out;
}
const TRS = (x: number, y: number, z: number, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));

/**
 * The robot fly body: a real fly's body plan (red eyes, two halteres, six legs, two antennae) as a rounded, matte toy
 * shell, no bristles (S3). Forward = +Z, up = +Y, about PET.size long.
 */
export function makePetBodyGeometry(): THREE.BufferGeometry {
  const SHELL = 0xece8e2, PANEL = 0xd9a45b, THORAX = 0xc9c4bc, EYE = 0xc8503c, LEG = 0x8c918d, BANG = 0xffd23f;
  const parts: THREE.BufferGeometry[] = [];
  // abdomen: ceramic shell with two amber panels (vertex colours, no texture)
  parts.push(piece(new THREE.SphereGeometry(1, 8, 5), (_x, _y, z) => (z < -0.17 || (z > -0.125 && z < -0.085) ? PANEL : SHELL), PART_BODY, TRS(0, 0, -0.11, 0.075, 0.12, 0.068, Math.PI / 2)));
  parts.push(piece(new THREE.SphereGeometry(1, 7, 4), THORAX, PART_BODY, TRS(0, 0.015, 0.02, 0.07, 0.07, 0.08)));
  parts.push(piece(new THREE.SphereGeometry(1, 6, 4), SHELL, PART_BODY, TRS(0, 0.02, 0.115, 0.06)));
  for (const sx of [-1, 1]) {
    parts.push(piece(new THREE.SphereGeometry(1, 5, 3), EYE, PART_BODY, TRS(sx * 0.04, 0.036, 0.135, 0.036))); // red eyes, matte
    parts.push(piece(new THREE.ConeGeometry(0.01, 0.03, 3, 1, true), LEG, PART_BODY, TRS(sx * 0.016, 0.03, 0.178, 1, 1, 1, 1.25, 0, sx * -0.35))); // antenna (a short stub)
    parts.push(piece(new THREE.TetrahedronGeometry(0.018), PANEL, PART_BODY, TRS(sx * 0.072, 0.03, -0.03))); // haltere knob (behind the wing)
    // six short legs: the wide end is the foot (a rounded toy peg, not a spike)
    for (const lz of [0.06, 0.01, -0.04]) parts.push(piece(new THREE.CylinderGeometry(0.011, 0.02, 0.085, 3, 1, true), LEG, PART_BODY, TRS(sx * 0.07, -0.05, lz, 1, 1, 1, 0, 0, sx * 0.55)));
  }
  // the band (a ring between thorax and abdomen): hidden per pet unless a band colour is chosen
  parts.push(piece(new THREE.CylinderGeometry(1, 1, 1, 6, 1, true), 0xffffff, PART_BAND, TRS(0, 0.006, -0.035, 0.074, 0.03, 0.072, Math.PI / 2)));
  // the "!" shape of the startle (bar + dot): hidden per pet unless it is startled
  parts.push(piece(new THREE.CylinderGeometry(0.024, 0.013, 0.11, 5, 1, true), BANG, PART_BANG, TRS(0, 0.33, 0)));
  parts.push(piece(new THREE.TetrahedronGeometry(0.024), BANG, PART_BANG, TRS(0, 0.235, 0)));
  const geo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return geo;
}
/** One wing blade: a flat ellipse from the hinge (origin) along +X. Six instances per pet. */
export function makePetWingGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(1, 6);
  g.applyMatrix4(TRS(0.14, 0, 0, 0.14, 0.06, 1, -Math.PI / 2));
  g.deleteAttribute('uv');
  return g;
}

/** All pet flies of the scene: 2 draw calls in total. */
export class FlyPets {
  readonly body: THREE.InstancedMesh;
  readonly wings: THREE.InstancedMesh;
  readonly sims = new Map<number, PetSim>();
  /** per-pet colour + flags, read by the body shader: rgb = band colour, w = (band on ? 1 : 0) + (startled ? 2 : 0) */
  readonly fx: THREE.InstancedBufferAttribute;
  private order: PetSim[] = [];
  private gone: number[] = [];
  private m = new THREE.Matrix4(); private mw = new THREE.Matrix4(); private ml = new THREE.Matrix4();
  private q = new THREE.Quaternion(); private e = new THREE.Euler(0, 0, 0, 'YXZ'); private p = new THREE.Vector3(); private sc = new THREE.Vector3();
  private bandCol = BAND_COLORS.map(h => new THREE.Color(h));
  private cam = new THREE.Vector3();
  private lastT = -1;
  private byDist = (a: PetSim, b: PetSim) => this.d2(a) - this.d2(b);
  private d2(s: PetSim) { return (s.x - this.cam.x) ** 2 + (s.y - this.cam.y) ** 2 + (s.z - this.cam.z) ** 2; }

  constructor(scene: THREE.Object3D | null, readonly max: number = PET.max) {
    const bodyGeo = makePetBodyGeometry();
    this.fx = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.fx.setUsage(THREE.DynamicDrawUsage);
    bodyGeo.setAttribute('aFx', this.fx);
    const bodyMat = new THREE.MeshLambertMaterial({ vertexColors: true }); // matte: no glossy eyes (S3)
    bodyMat.onBeforeCompile = sh => {
      sh.vertexShader = 'attribute float aPart;\nattribute vec4 aFx;\n' + sh.vertexShader
        .replace('#include <color_vertex>', '#include <color_vertex>\n if (aPart > 0.5 && aPart < 1.5) vColor.rgb = aFx.rgb;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          bool petBand = mod(aFx.w, 2.0) > 0.5; bool petBang = aFx.w > 1.5;
          if ((aPart > 0.5 && aPart < 1.5 && !petBand) || (aPart > 1.5 && !petBang)) transformed = vec3(0.0);`);
    };
    bodyMat.customProgramCacheKey = () => 'fly-pet-body';
    this.body = new THREE.InstancedMesh(bodyGeo, bodyMat, max);
    const wingMat = new THREE.MeshLambertMaterial({ color: 0xf4f6f8, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }); // single pass: three would draw a two-sided transparent mesh twice (3 calls)
    this.wings = new THREE.InstancedMesh(makePetWingGeometry(), wingMat, max * WINGS_PER_PET);
    for (const im of [this.body, this.wings]) {
      im.name = im === this.body ? 'fly-pet-bodies' : 'fly-pet-wings';
      im.count = 0; im.visible = false; im.frustumCulled = false; im.castShadow = false; im.receiveShadow = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene?.add(im);
    }
    this.wings.renderOrder = 2;
  }

  /**
   * What the server says about a player's pet. `packed` = PlayerSnap[16] / packPet(you.pet): 0 = no pet out.
   * `live` = I saw the change happen (release, call): the pet appears at the Institute door and flies over (FC-05);
   * otherwise (first snapshot of a player, a reconnect) it is simply next to its owner.
   */
  sync(id: number, packed: number | undefined, owner: PetOwner, live: boolean) {
    const v = unpackPet(packed), s = this.sims.get(id);
    if (!v) { if (s && !s.leaving) sendPetHome(s); return; }
    if (!s) { this.sims.set(id, newPetSim(v.level, v.band, owner, live, (id * 2.399) % 6.283)); return; }
    s.level = v.level; s.band = v.band;
    if (s.leaving) { const o = s.o; o.x = owner.x; o.y = owner.y; o.z = owner.z; o.yaw = owner.yaw; o.speed = owner.speed; placePet(s, live); }
  }
  /** Each frame, for every owner whose pet is out: where the owner is now. */
  track(id: number, x: number, y: number, z: number, yaw: number, speed: number, hidden = false) {
    const s = this.sims.get(id); if (!s) return;
    const o = s.o; o.x = x; o.y = y; o.z = z; o.yaw = yaw; o.speed = speed; s.hidden = hidden;
  }
  /** The owner left the game: the pet is gone at once. */
  drop(id: number) { this.sims.delete(id); }
  clear() { this.sims.clear(); this.body.count = this.wings.count = 0; this.body.visible = this.wings.visible = false; }
  has(id: number) { const s = this.sims.get(id); return !!s && !s.leaving; }
  trick(id: number) { const s = this.sims.get(id); return !!s && trickPet(s); }
  startle(id: number) { const s = this.sims.get(id); return !!s && startlePet(s); }

  /** Step every pet and write the instances of the nearest `max`. */
  update(t: number, dt: number, camera: THREE.Vector3, calm = false) {
    // The pet runs on real seconds, not the frame loop's clamped dt (0.05 s): on a slow machine (1 fps) "5 s still",
    // the appear/leave fades and the trick would otherwise take 20x longer. Never less than dt, at most 2 s (a tab that slept).
    const real = t - this.lastT; this.lastT = t;
    const step = real > dt ? Math.min(real, 2) : dt;
    const order = this.order; order.length = 0;
    for (const [id, s] of this.sims) {
      if (!stepPet(s, step, t, calm)) { this.gone.push(id); continue; }
      if (!s.hidden) order.push(s);
    }
    if (this.gone.length) { for (const id of this.gone) this.sims.delete(id); this.gone.length = 0; }
    this.cam.copy(camera);
    if (order.length > this.max) { order.sort(this.byDist); order.length = this.max; }
    const n = order.length, fx = this.fx.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const s = order[i];
      const k = s.show * camScale(Math.sqrt(this.d2(s)));
      this.e.set(s.perched ? 0 : -0.12 * (1 - s.fold), s.yaw, s.roll);
      this.m.compose(this.p.set(s.x, s.y + s.hopY, s.z), this.q.setFromEuler(this.e), this.sc.setScalar(k));
      this.body.setMatrixAt(i, this.m);
      const on = s.band > 0 && s.band < this.bandCol.length, bc = this.bandCol[on ? s.band : 0];
      fx[i * 4] = bc.r; fx[i * 4 + 1] = bc.g; fx[i * 4 + 2] = bc.b; fx[i * 4 + 3] = (on ? 1 : 0) + (s.startleT > 0 ? 2 : 0);
      // wings: out = three still ghost blades per side (the blur of a beating wing); folded = all blades together over the back
      const sweep = 0.25 + (1.3 - 0.25) * s.fold;
      for (let w = 0; w < WINGS_PER_PET; w++) {
        const side = w < 3 ? 1 : -1, blade = BLADE[w % 3];
        const lift = (0.3 + blade) * (1 - s.fold) + 0.05 * s.fold;
        this.e.set(0, sweep, lift);
        this.ml.compose(this.p.set(0.03, 0.075, 0.02), this.q.setFromEuler(this.e), this.sc.set(1, 1, 1));
        if (side < 0) this.ml.premultiply(this.mw.makeScale(-1, 1, 1));
        this.wings.setMatrixAt(i * WINGS_PER_PET + w, this.mw.multiplyMatrices(this.m, this.ml));
      }
    }
    this.body.count = n; this.wings.count = n * WINGS_PER_PET;
    this.body.visible = this.wings.visible = n > 0;
    if (n) { this.body.instanceMatrix.needsUpdate = true; this.wings.instanceMatrix.needsUpdate = true; this.fx.needsUpdate = true; }
  }
  /** For tests and the perf check. */
  stats() { return { pets: this.sims.size, drawn: this.body.count, calls: this.body.visible ? 2 : 0, trisPerPet: this.body.geometry.getAttribute('position').count / 3 + WINGS_PER_PET * (this.wings.geometry.index!.count / 3) }; }
  dispose() { for (const im of [this.body, this.wings]) { im.removeFromParent(); im.geometry.dispose(); (im.material as THREE.Material).dispose(); } }
}
