// 🎥 The chase camera keeps the hero in view (first-hour C1).
// Three parts, none of them looks at the 3D scene (no raycast): everything comes from the collision data the game already has.
//  1. clearDistance(): how far behind the hero the camera may be. Rocks, crystals, buildings and the Institute are upright
//     cylinders (shared/world.ts decorations, shared/buildings.ts moduleSolids); the view line from the hero's head to the camera
//     is tested against the few of them near that line (an 8 m grid). The Levi Shop's roof keeps its own rule (camClearOfShop).
//  2. cameraDistance(): the same, eased over time: in fast, out slowly. This is the one call main.ts makes.
//  3. seeThrough(): trees are not solid for the camera. Their leaves (and thin trunks) get a round hole around the line
//     camera -> hero, so a crown never hides the hero and never fills the screen. Drawn as dots (no blending, no sorting).
import * as THREE from 'three';
import { PLAZA_HEIGHT, LAB_SCALE, labWorld } from '../../shared/config';
import { MODULE_BY_ID, moduleSolids, type Placed } from '../../shared/buildings';
import { NOVA } from '../../shared/planets';
import { CRATES, CHARGER, POD_POS, SOLAR, camClearOfShop } from '../../shared/plaza';
import { INSTITUTE_SOLIDS, camps, decorations, type DecoKind } from '../../shared/world';
import { heightAt } from '../../shared/terrain';

/** The camera never comes nearer than this (m). */
export const CAM_MIN = 2.2;
/** The camera stops this far in front of the thing in the way (m). */
const GAP = 0.35;
/** A view line that passes this far beside a solid (m) is free; nearer, the camera starts to come in (so turning never makes it jump). */
const SIDE = 0.9;
/** A view line this high above a solid's top (m) is free; lower, the camera starts to come in. */
const OVER = 0.5;

/** An upright cylinder that hides the hero: centre, radius, world height of its top. */
export interface CamBlock { x: number; z: number; r: number; top: number }

/** How tall each kind of scenery is, as [radius, height] in units of its scale. Trees are missing on purpose: they turn see-through. */
const DECO: Partial<Record<DecoKind, [number, number]>> = { rock: [0.95, 0.9], crystal: [0.55, 2.3], obsidian: [0.6, 2.4], icespike: [0.6, 3.6] };
/** Height (m) of what players build; anything not listed is 2.2 m. Domes count lower than their top: a view line passes over their round sides. The pad and the light post never hide anybody. */
const MODULE_TOP: Record<string, number> = { solar: 1.9, oxygen: 2.5, pump: 2.6, greenhouse: 1.5, habitat: 1.5, wall: 2.0, gate: 2.4, school: 3.0, turret: 2.0, beacon: 3.0, cargo: 2.0 };

const CELL = 8;
const key = (cx: number, cz: number) => (cx + 1000) * 4096 + (cz + 1000);
const grid = new Map<number, CamBlock[]>();
/** The solid scenery: every block is listed in each grid cell it can matter in. */
export const camBlocks: CamBlock[] = [];
function addBlock(b: CamBlock) {
  camBlocks.push(b);
  const reach = b.r + SIDE;
  for (let cx = Math.floor((b.x - reach) / CELL); cx <= Math.floor((b.x + reach) / CELL); cx++) for (let cz = Math.floor((b.z - reach) / CELL); cz <= Math.floor((b.z + reach) / CELL); cz++) {
    const k = key(cx, cz); let list = grid.get(k);
    if (!list) grid.set(k, list = []);
    list.push(b);
  }
}
for (const d of decorations) { const k = DECO[d.kind]; if (k) addBlock({ x: d.x, z: d.z, r: k[0] * d.s, top: d.y + k[1] * d.s }); }
for (const c of INSTITUTE_SOLIDS) addBlock({ ...labWorld(c.lx, c.lz), r: c.r * LAB_SCALE, top: PLAZA_HEIGHT + 9 });
for (const c of camps) addBlock({ x: c.x, z: c.z, r: 2.2, top: heightAt(c.x, c.z) + 1.6 });
addBlock({ x: POD_POS.x, z: POD_POS.z, r: 1.6, top: PLAZA_HEIGHT + 2.6 });
addBlock({ x: NOVA.x, z: NOVA.z - 6, r: 2.4, top: 3 + 9 });
for (const c of CRATES) addBlock({ x: c.x, z: c.z, r: 0.55 * c.s, top: PLAZA_HEIGHT + 1.0 * c.s });
addBlock({ x: CHARGER.x, z: CHARGER.z, r: 0.4, top: PLAZA_HEIGHT + 1.7 });
for (const s of SOLAR) addBlock({ x: s.x, z: s.z, r: 0.9, top: PLAZA_HEIGHT + 2.0 });

const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far the camera may be when only `b` is in the way (the answer is `dist` when it is not). All inputs as in clearDistance(). */
function clearOf(b: CamBlock, x: number, eye: number, z: number, sx: number, sz: number, cos: number, sin: number, dist: number) {
  // along the ground: the camera goes from the hero in the direction (-sx, -sz); `along` = how far that way the block's centre is
  const ox = b.x - x, oz = b.z - z, along = -(ox * sx + oz * sz);
  if (along <= 0) return dist; // the block is in front of the hero
  const side2 = ox * ox + oz * oz - along * along, reach = b.r + SIDE;
  if (side2 >= reach * reach) return dist;
  const side = Math.sqrt(Math.max(0, side2)), beside = ease(b.r + 0.1, reach, side); // 0 = the line goes through the block, 1 = it passes free
  const inner = b.r + GAP + (SIDE - GAP) * beside; // grows to `reach` as the line leaves the block, so `enter` has no kink where it lets go
  const half = Math.sqrt(Math.max(0, inner * inner - side2));
  const enter = Math.max(0, along - half) / cos; // distance along the view line where it reaches the block
  if (enter >= dist) return dist;
  const leave = Math.min(dist, (along + half) / cos);
  const over = eye + Math.min(enter * sin, leave * sin) - b.top; // how high above the block the view line passes
  // `along` near 0: the hero stands beside the block and it is about to pass in front: let go of the camera little by little
  const blocked = (1 - beside) * (1 - ease(0, OVER, over)) * ease(0, 1.5, along);
  if (blocked <= 0) return dist;
  const stop = Math.max(Math.min(CAM_MIN, dist), enter - GAP);
  return dist + (stop - dist) * blocked;
}

/** What players built, as the camera needs it (BaseView.mods fits). */
export type CamMods = Map<number, { p: Placed }>;

/**
 * How far behind the hero the camera may be so that nothing solid stands between them.
 * (x, z) = the hero, `eye` = world height of the point the camera turns around (the head), yaw/pitch/dist = the camera the player asked for.
 * Never less than CAM_MIN (or `dist`, when the player zoomed in closer than that), never more than `dist`.
 */
export function clearDistance(x: number, eye: number, z: number, yaw: number, pitch: number, dist: number, mods?: CamMods): number {
  let d = camClearOfShop(x, z, eye - PLAZA_HEIGHT, yaw, pitch, dist);
  const sx = Math.sin(yaw), sz = Math.cos(yaw), cos = Math.max(0.2, Math.cos(pitch)), sin = Math.sin(pitch);
  const ex = x - sx * cos * dist, ez = z - sz * cos * dist; // where the camera wants to be, on the ground plan
  const cx0 = Math.floor(Math.min(x, ex) / CELL), cx1 = Math.floor(Math.max(x, ex) / CELL), cz0 = Math.floor(Math.min(z, ez) / CELL), cz1 = Math.floor(Math.max(z, ez) / CELL);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) {
    const list = grid.get(key(cx, cz));
    if (list) for (const b of list) d = Math.min(d, clearOf(b, x, eye, z, sx, sz, cos, sin, dist));
  }
  if (mods?.size) {
    const far = dist + 5, far2 = far * far;
    for (const m of mods.values()) {
      const p = m.p, dx = p.x - x, dz = p.z - z;
      if (dx * dx + dz * dz > far2 || p.type === 'pad' || p.type === 'lamp') continue;
      if (-(dx * sx + dz * sz) < -3) continue; // in front of the hero
      const top = heightAt(p.x, p.z) + (MODULE_TOP[p.type] ?? 2.2);
      for (const c of moduleSolids(p)) { tmp.x = c.x; tmp.z = c.z; tmp.r = Math.max(c.r, MODULE_BY_ID[p.type].radius * 0.7); tmp.top = top; d = Math.min(d, clearOf(tmp, x, eye, z, sx, sz, cos, sin, dist)); }
    }
  }
  return d;
}
const tmp: CamBlock = { x: 0, z: 0, r: 0, top: 0 };

/** Where the hero is, for the see-through leaves (world position of the chest). */
export const heroPoint = { value: new THREE.Vector3(0, -1000, 0) };

/** Eases the camera towards the clear distance: in quickly (the hero must not vanish), out slowly (no pumping while walking past trees and rocks). */
export class CamEase {
  /** share of the asked distance the camera has now (1 = nothing in the way) */
  k = 1;
  step(clear: number, dist: number, dt: number) {
    const want = dist > 0 ? Math.min(1, clear / dist) : 1;
    this.k += (want - this.k) * (1 - Math.exp(-dt * (want < this.k ? 14 : 3)));
    return Math.max(Math.min(CAM_MIN, dist), dist * this.k);
  }
}
const easeMain = new CamEase();

/**
 * THE camera call of the game (main.ts, once per frame): the distance behind the hero to put the camera at.
 * Same arguments as clearDistance() plus the frame time; the result moves smoothly. Also tells the leaves where the hero is.
 */
export function cameraDistance(x: number, eye: number, z: number, yaw: number, pitch: number, dist: number, dt: number, mods?: CamMods): number {
  heroPoint.value.set(x, eye - 0.55, z);
  return easeMain.step(clearDistance(x, eye, z, yaw, pitch, dist, mods), dist, dt);
}

/** Radius (m) of the hole around the line camera -> hero: fully open inside HOLE[0], solid again at HOLE[1]. */
export const HOLE = [1.0, 1.9];
/** Leaves this near the camera (m) are not drawn at all (fully at NEAR[0], solid again at NEAR[1]). */
export const NEAR = [1.0, 2.4];
/** How much of a leaf at distance `line` from the line camera -> hero is drawn (0..1). The shader below does the same. */
export const leafShown = (line: number) => ease(HOLE[0], HOLE[1], line);

/**
 * Make a material see-through where it covers the hero: used for tree crowns and their trunks (instanced or not).
 * Keeps what the material's own onBeforeCompile did (wind). The shadow pass is untouched: the tree keeps its shadow.
 */
export function seeThrough<T extends THREE.Material>(mat: T): T {
  if (mat.userData.seeThrough) return mat;
  mat.userData.seeThrough = true;
  const before = mat.onBeforeCompile, keyBefore = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, renderer) => {
    before.call(mat, sh, renderer);
    sh.uniforms.uHero = heroPoint;
    sh.vertexShader = 'varying vec3 vSeeWp;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 seeWp = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        seeWp = instanceMatrix * seeWp;
      #endif
      vSeeWp = (modelMatrix * seeWp).xyz;`);
    sh.fragmentShader = 'uniform vec3 uHero;\nvarying vec3 vSeeWp;\n' + sh.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      {
        vec3 toHero = uHero - cameraPosition, toFrag = vSeeWp - cameraPosition;
        float len2 = max(dot(toHero, toHero), 0.01), along = dot(toFrag, toHero) / len2; // 0 = at the camera, 1 = at the hero
        float shown = smoothstep(${NEAR[0].toFixed(2)}, ${NEAR[1].toFixed(2)}, length(toFrag));
        if (along < 1.0 - 0.6 * inversesqrt(len2)) shown = min(shown, smoothstep(${HOLE[0].toFixed(2)}, ${HOLE[1].toFixed(2)}, length(toFrag - toHero * clamp(along, 0.0, 1.0))));
        if (shown < 0.999 && shown <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
      }`);
  };
  mat.customProgramCacheKey = () => `see-through|${keyBefore()}`;
  return mat;
}

/** Signs that always face the camera fade out when the camera comes right up to them, so a sign never fills the screen. */
export function fadeNear<T extends THREE.SpriteMaterial>(mat: T, from = 2.5, to = 6): T {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vSeeDist;\n' + sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n vSeeDist = -mvPosition.z;');
    sh.fragmentShader = 'varying float vSeeDist;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `#include <opaque_fragment>\n gl_FragColor.a *= smoothstep(${from.toFixed(2)}, ${to.toFixed(2)}, vSeeDist);`);
  };
  mat.customProgramCacheKey = () => `fade-near|${from}|${to}`;
  return mat;
}
