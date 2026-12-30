// 🏙️ Plaza rebuild (VS-05): floor, beacon pylons, landing pod, Levi Shop exterior, safe-zone edge and clean-detail props.
// Procedural three.js like the Institute (institute.ts): "style A + clean detail" (STYLE_LOCK §Plaza): ceramic and plastic
// PBR, chamfered edges, no dirt, no letters on any sign (pictograms), nothing green in the open air, glow only on
// interactive things and the plaza / safe-zone edge. Positions come from shared/plaza.ts (the same list makes the solids).
// Everything is plain meshes: worldView.buildPlaza merges them by material (merge.ts, ADR 003), so the whole set costs a
// handful of draw calls. Silhouette hooks (64 px): pylon = umbrella cap on a slim mast, pod = finned rocket on a round
// pad, shop = striped awning over a hex kiosk with a spinning coin on top.
import * as THREE from 'three';
import { PLAZA_RADIUS, PLAZA_HEIGHT, SHOP_POS } from '../../shared/config';
import { heightAt } from '../../shared/terrain';
import { PYLONS, POD_POS, SAFE_BOLLARDS, CRATES, CHARGER, SOLAR } from '../../shared/plaza';
import { makeCoinMesh } from './models';
import type { Env } from './env';

export const PLAZA_TOP = PLAZA_HEIGHT + 0.03;
const FLOOR_R = PLAZA_RADIUS - 1.0; // textured disc; the kerb ring runs from here to the outer edge

/** Same settings as the Institute's shell / shade / dark, so mergeStatic folds them into the same meshes (fewer draw calls). */
export function makePlazaMats(env: Env) {
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
  const lamp = (m: THREE.MeshStandardMaterial) => { env.registerLamp(m); return m; };
  const mats = {
    shell: std({ color: 0xdcd9d6, roughness: 0.5, metalness: 0.05 }),
    shade: std({ color: 0xa9a7b2, roughness: 0.6, metalness: 0.15 }),
    dark: std({ color: 0x2b3140, roughness: 0.5, metalness: 0.3 }),
    gold: std({ color: 0xd9a63a, metalness: 1, roughness: 0.25 }),
    solar: std({ color: 0x3d5ba8, roughness: 0.3, metalness: 0.3 }),
    kerb: std({ color: 0xd9b79a, roughness: 0.7, metalness: 0 }),
    ring: lamp(std({ color: 0x0b2a3a, emissive: 0x1f7a96, emissiveIntensity: 1.6 })), // plaza edge ring: dimmer than the other cyan lights, it must not compete with the Institute
    cyan: lamp(std({ color: 0x0b2a3a, emissive: 0x38e0ff, emissiveIntensity: 1.6 })),
    amber: lamp(std({ color: 0x2a1608, emissive: 0xffa040, emissiveIntensity: 1.4 })),
    pillar: seeThrough(std({ color: 0xdcd9d6, roughness: 0.5, metalness: 0.05 })), // = shell
    pillarGlow: lamp(seeThrough(std({ color: 0x0b2a3a, emissive: 0x38e0ff, emissiveIntensity: 1.6 }))), // = cyan
    podShell: std({ color: 0xdcd9d6, roughness: 0.5, metalness: 0.05 }),
    podDark: std({ color: 0x2b3140, roughness: 0.5, metalness: 0.3 }),
    safe: lamp(std({ color: 0x0a2a1a, emissive: 0x2fb36b, emissiveIntensity: 1.4 })),
  };
  env.registerNightFill(mats.podShell); env.registerNightFill(mats.podDark); // night: a faint blue rim lift on the rocket (no light, no draw call)
  return mats;
}
/** Where the player's head is (world); y below -100 = nobody plays yet. main.ts sets it every frame. */
export const shopView = { value: new THREE.Vector3(0, -999, 0) };
/** A shop pillar between the camera and the player turns into a fine see-through screen, so it never hides the scout. */
function seeThrough<M extends THREE.MeshStandardMaterial>(m: M): M {
  m.onBeforeCompile = s => { // a hook of its own also keeps mergeStatic from folding it into the other shell / cyan meshes
    s.uniforms.uView = shopView;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeeW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSeeW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSeeW; uniform vec3 uView;').replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if (uView.y > -100.0) {
        vec2 ab = uView.xz - cameraPosition.xz, ap = vSeeW.xz - cameraPosition.xz;
        float t = dot(ap, ab) / max(dot(ab, ab), 0.01);
        float gone = t < 1.0 ? 1.0 - smoothstep(0.55, 1.0, length(ap - ab * max(t, 0.0))) : 0.0;
        if (gone * 0.95 > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
      }`);
  };
  m.customProgramCacheKey = () => 'shop-see-through';
  return m;
}
export type PlazaMats = ReturnType<typeof makePlazaMats>;

type Opt = { cast?: boolean; recv?: boolean };
/** A mesh with the shadow flags every material of the set uses: casters cast and receive, lamps and the floor only receive. */
function put(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, o: Opt = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = o.cast ?? true; m.receiveShadow = o.recv ?? true;
  m.position.set(x, y, z); parent.add(m);
  return m;
}
/** Cylinder; the caps nobody sees (bottom on the floor, ends hidden inside the next piece) are dropped: `caps` = 'top' | 'none' | 'both'. */
function cyl(rt: number, rb: number, h: number, seg: number, caps: 'top' | 'none' | 'both' = 'top') {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (caps !== 'both' && g.index) {
    const keep = g.groups[0].count + (caps === 'top' ? g.groups[1].count : 0);
    g.setIndex(Array.from(g.index.array).slice(0, keep)); g.clearGroups();
  }
  return g;
}
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const star = (r1: number, r0: number, depth: number) => {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? r0 : r1; (i ? s.lineTo : s.moveTo).call(s, Math.cos(a) * r, Math.sin(a) * r); }
  s.closePath();
  return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
};

// ---------------------------------------------------------------- floor
/** Paving texture: cream ceramic tiles in rings, a star inlay in the middle, a groove at 10.75 m, tyre tracks as faint relief. */
function pavingTextures() {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const x = c.getContext('2d')!;
  const px = (m: number) => (m / (FLOOR_R * 2) + 0.5) * S, sc = S / (FLOOR_R * 2);
  x.fillStyle = '#efcfb3'; x.fillRect(0, 0, S, S);
  const seam = '#cfae92';
  const edges = [3.4, 6.9, 10.4, 13.9, FLOOR_R];
  const tone = ['#efcfb3', '#ebcbae', '#f2d3b9'];
  for (let r = 1; r < edges.length; r++) {
    const r0 = edges[r - 1], r1 = edges[r], n = Math.round((2 * Math.PI * ((r0 + r1) / 2)) / 2.2), off = r * 0.37;
    for (let k = 0; k < n; k++) {
      const a0 = ((k + off) / n) * Math.PI * 2, a1 = ((k + 1 + off) / n) * Math.PI * 2;
      x.beginPath(); x.arc(S / 2, S / 2, r1 * sc, a0, a1); x.arc(S / 2, S / 2, r0 * sc, a1, a0, true); x.closePath();
      x.fillStyle = r === edges.length - 1 ? '#e2c1a4' : tone[(k * 7 + r * 3) % 3]; x.fill();
      x.strokeStyle = seam; x.lineWidth = 3; x.stroke();
    }
  }
  // middle medallion with a star inlay (the Molly star), no letters
  x.beginPath(); x.arc(S / 2, S / 2, 3.4 * sc, 0, Math.PI * 2); x.fillStyle = '#e8c9ac'; x.fill(); x.strokeStyle = seam; x.lineWidth = 4; x.stroke();
  x.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? 1.15 : 2.7) * sc; (i ? x.lineTo : x.moveTo).call(x, S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); }
  x.closePath(); x.fillStyle = '#d9b79a'; x.fill();
  // groove (was a glowing ring: only interactive things and the edge glow now)
  x.beginPath(); x.arc(S / 2, S / 2, 10.75 * sc, 0, Math.PI * 2); x.strokeStyle = '#c9a58a'; x.lineWidth = 7; x.stroke();
  // tyre tracks: relief only, a 7 % value shift (STYLE_LOCK: never dark stains), from the pod to the shop
  x.strokeStyle = 'rgba(110,70,40,0.07)'; x.lineWidth = 0.22 * sc; x.setLineDash([0.16 * sc, 0.1 * sc]);
  for (const off of [-0.55, 0.55]) {
    x.beginPath(); x.moveTo(px(9.6 + off), px(6.4 - off)); x.bezierCurveTo(px(6.5 + off), px(3), px(4.5 + off), px(-1.5), px(2.6 + off), px(-5.4 + off)); x.stroke();
  }
  x.setLineDash([]);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  // night mask: only the star inlay and the groove glow faintly (white on black), so the plaza still reads as a surface
  const m = document.createElement('canvas'); m.width = m.height = S;
  const y = m.getContext('2d')!; y.fillStyle = '#000'; y.fillRect(0, 0, S, S);
  y.fillStyle = '#fff'; y.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = (i % 2 ? 1.15 : 2.7) * sc; (i ? y.lineTo : y.moveTo).call(y, S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r); }
  y.closePath(); y.fill();
  y.beginPath(); y.arc(S / 2, S / 2, 10.75 * sc, 0, Math.PI * 2); y.strokeStyle = '#fff'; y.lineWidth = 5; y.stroke();
  const glow = new THREE.CanvasTexture(m); glow.colorSpace = THREE.SRGBColorSpace;
  return { map: t, glow };
}

export function buildFloor(mats: PlazaMats, env: Env) {
  const g = new THREE.Group();
  // colour 0xe3e1df = about 11 % darker and a little less warm than the texture alone: the Institute stays the brightest thing at noon
  // (the two canvas textures live for the whole session: the plaza is never torn down, so there is nothing to dispose)
  const tex = pavingTextures();
  const paving = new THREE.MeshStandardMaterial({ map: tex.map, emissiveMap: tex.glow, color: 0xe3e1df, roughness: 0.7, metalness: 0 });
  env.registerNightFill(paving);
  // top disc with planar uv (u = x, v = z over the diameter)
  const disc = new THREE.CircleGeometry(FLOOR_R, 40); disc.rotateX(-Math.PI / 2);
  const uv = disc.attributes.uv, pos = disc.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / (FLOOR_R * 2) + 0.5, pos.getZ(i) / (FLOOR_R * 2) + 0.5);
  put(g, disc, paving, 0, PLAZA_TOP, 0, { cast: false });
  // kerb: flat band, chamfer, then the side down to the terrain (same outline as the old plate: 16.5 m at the bottom)
  const R = PLAZA_RADIUS + 0.5, t = PLAZA_TOP;
  const kerb = new THREE.LatheGeometry([new THREE.Vector2(R, t - 0.8), new THREE.Vector2(R - 0.7, t - 0.12), new THREE.Vector2(FLOOR_R, t)], 40);
  put(g, kerb, mats.kerb, 0, 0, 0, { cast: false });
  // plaza edge ring (glows at night: STYLE_LOCK night rule)
  const ring = new THREE.RingGeometry(FLOOR_R - 0.5, FLOOR_R - 0.34, 40); ring.rotateX(-Math.PI / 2);
  put(g, ring, mats.ring, 0, t + 0.012, 0, { cast: false, recv: false });
  return g;
}

// ---------------------------------------------------------------- pylons, safe-zone edge
export function buildPylons(mats: PlazaMats) {
  const g = new THREE.Group();
  for (const p of PYLONS) {
    const y = PLAZA_TOP;
    put(g, cyl(0.2, 0.34, 0.22, 6), mats.shade, p.x, y + 0.11, p.z, { cast: false });        // chamfered foot
    put(g, cyl(0.12, 0.17, 2.7, 6, 'none'), mats.dark, p.x, y + 1.55, p.z);  // mast
    put(g, cyl(0.2, 0.2, 0.7, 6, 'none'), mats.cyan, p.x, y + 3.25, p.z, { cast: false, recv: false }); // light
    put(g, new THREE.CylinderGeometry(0.62, 0.16, 0.2, 6), mats.shell, p.x, y + 3.7, p.z, { cast: false }); // umbrella cap = the silhouette hook
  }
  return g;
}

/** Low glowing bollards on the SAFE_RADIUS circle: the edge of the no-PvP zone (night: they glow, green = safe). */
export function buildSafeEdge(mats: PlazaMats) {
  const g = new THREE.Group();
  for (const p of SAFE_BOLLARDS) {
    const y = Math.max(heightAt(p.x, p.z), 0);
    put(g, cyl(0.11, 0.15, 0.66, 5, 'none'), mats.shell, p.x, y + 0.33, p.z, { cast: false });                // pale post: not a crystal
    put(g, cyl(0.1, 0.1, 0.12, 5), mats.safe, p.x, y + 0.72, p.z, { cast: false, recv: false });              // softly glowing tip
  }
  return g;
}

// ---------------------------------------------------------------- landing pod
export function buildPod(mats: PlazaMats) {
  const g = new THREE.Group();
  g.position.set(POD_POS.x, PLAZA_TOP, POD_POS.z);
  g.rotation.y = Math.atan2(-POD_POS.x, -POD_POS.z); // the porthole looks at the plaza centre
  // round pad with 8 landing lights
  put(g, cyl(2.7, 2.9, 0.14, 20), mats.shade, 0, 0.07, 0, { cast: false });
  for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2 + 0.26; put(g, cyl(0.15, 0.15, 0.05, 5), mats.amber, Math.cos(a) * 2.4, 0.165, Math.sin(a) * 2.4, { cast: false, recv: false }); }
  // rocket: smooth ogive body, gold band, engine skirt, three fins
  const body = new THREE.LatheGeometry([[0, 0.45], [0.6, 0.45], [0.95, 0.9], [1.08, 2.0], [0.92, 3.1], [0.55, 3.8], [0, 4.4]].map(([r, y]) => new THREE.Vector2(r, y + 0.14)), 12);
  put(g, body, mats.podShell, 0, 0, 0);
  put(g, cyl(1.095, 1.095, 0.14, 14, 'none'), mats.gold, 0, 2.7, 0, { cast: false });
  const finShape = new THREE.Shape(); finShape.moveTo(0.9, 1.6); finShape.lineTo(1.75, 0.2); finShape.lineTo(1.75, 0.0); finShape.lineTo(0.85, 0.7); finShape.closePath();
  for (let k = 0; k < 3; k++) {
    const f = put(g, new THREE.ExtrudeGeometry(finShape, { depth: 0.1, bevelEnabled: false }), mats.podDark, 0, 0.14, 0, { cast: false });
    f.geometry.translate(0, 0, -0.05); f.rotation.y = (k / 3) * Math.PI * 2 + Math.PI / 6;
  }
  // porthole: gold rim and a warm window on the side that faces the plaza
  const rim = put(g, cyl(0.46, 0.46, 0.12, 8), mats.gold, 0, 2.05, 1.03, { cast: false }); rim.rotation.x = Math.PI / 2;
  const win = put(g, cyl(0.34, 0.34, 0.05, 8), mats.amber, 0, 2.05, 1.1, { cast: false, recv: false }); win.rotation.x = Math.PI / 2;
  return g;
}

// ---------------------------------------------------------------- Levi Shop
/** Roof of 12 gores (alternating cream / gold), a scalloped valance and a dark ceiling: the striped awning of the silhouette rule. */
function awning(mats: PlazaMats, g: THREE.Group) {
  const N = 12, ri = 1.2, rm = 3.4, ro = 5.3, yi = 6.25, ym = 5.75, yo = 4.75, yv = 4.3;
  const out: [number[], number[]] = [[], []];
  const tri = (k: number, ...p: number[]) => out[k].push(...p);
  const P = (r: number, a: number, y: number) => [Math.cos(a) * r, y, Math.sin(a) * r];
  for (let i = 0; i < N; i++) {
    const k = i % 2, a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
    const [i0, i1, m0, m1, o0, o1] = [P(ri, a0, yi), P(ri, a1, yi), P(rm, a0, ym), P(rm, a1, ym), P(ro, a0, yo), P(ro, a1, yo)];
    tri(k, ...i0, ...m0, ...m1, ...i0, ...m1, ...i1); // wound so the faces look outwards (counter-clockwise seen from above/outside)
    tri(k, ...m0, ...o0, ...o1, ...m0, ...o1, ...m1);
    // valance: a pointed pennant hanging from the rim
    const am = (a0 + a1) / 2, d0 = P(ro * 0.985, a0 + 0.04, yo), d1 = P(ro * 0.985, a1 - 0.04, yo);
    const bm = P(ro * 0.985, am, yv);
    tri(k, ...d0, ...bm, ...d1);
  }
  const flip = (a: number[]) => { const r = a.slice(); for (let i = 0; i < r.length; i += 9) for (let j = 0; j < 3; j++) { const t = r[i + 3 + j]; r[i + 3 + j] = r[i + 6 + j]; r[i + 6 + j] = t; } return r; };
  [mats.shell, mats.gold].forEach((mat, k) => {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(flip(out[k]), 3)); geo.computeVertexNormals();
    put(g, geo, mat);
  });
  // dark ceiling seen from below, a cyan light ring (the shop glows at night), a small finial under the spinning coin
  const ceil = new THREE.CylinderGeometry(ri, ro - 0.1, 1.45, 12, 1, true); // faces turned inwards: seen from below
  { const a = ceil.index!.array as Uint16Array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
    const n = ceil.attributes.normal; for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i)); }
  put(g, ceil, mats.dark, 0, 5.375, 0);
  const ring = new THREE.RingGeometry(4.5, 4.75, 12); ring.rotateX(Math.PI / 2);
  put(g, ring, mats.cyan, 0, 4.84, 0, { cast: false, recv: false });
  put(g, cyl(0.28, 0.45, 0.42, 6), mats.dark, 0, yi + 0.1, 0, { cast: false });
}

export function buildShop(mats: PlazaMats) {
  const g = new THREE.Group();
  g.position.set(SHOP_POS.x, PLAZA_TOP, SHOP_POS.z);
  put(g, cyl(4.4, 4.8, 0.45, 6), mats.dark, 0, 0.22, 0);
  put(g, cyl(1.3, 1.45, 1.1, 6), mats.dark, 0, 0.95, 0);
  put(g, cyl(1.5, 1.5, 0.1, 6), mats.gold, 0, 1.55, 0);
  put(g, cyl(0.9, 0.9, 0.04, 12), mats.cyan, 0, 1.62, 0, { cast: false, recv: false });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2, x = Math.cos(a) * 3.6, z = Math.sin(a) * 3.6;
    const pil = put(g, box(0.4, 4.4, 0.4), mats.pillar, x, 2.4, z); pil.rotation.y = -a;
    const strip = put(g, box(0.06, 3.6, 0.42), mats.pillarGlow, x, 2.4, z, { cast: false, recv: false }); strip.rotation.y = -a;
  }
  awning(mats, g);
  // coin pictogram plaques on the two long sides (no letters): gold coin with a dark star on a dark ring
  for (const s of [1, -1]) {
    const x = 0, y = 4.5, z = 5.3 * s;
    const ring = put(g, cyl(0.62, 0.62, 0.1, 8), mats.dark, x, y, z + 0.04 * s, { cast: false }); ring.rotation.x = (s * Math.PI) / 2;
    const coin = put(g, cyl(0.5, 0.5, 0.1, 8), mats.gold, x, y, z + 0.1 * s, { cast: false }); coin.rotation.x = (s * Math.PI) / 2;
    const st = put(g, star(0.34, 0.14, 0.04), mats.dark, x, y, z + 0.16 * s, { cast: false });
    st.geometry.translate(0, 0, -0.02); if (s < 0) st.rotation.y = Math.PI;
  }
  const coinMesh = makeCoinMesh(1.7);
  coinMesh.position.y = 8.6;
  g.add(coinMesh);
  return { group: g, coin: coinMesh as THREE.Object3D };
}

// ---------------------------------------------------------------- clean-detail props
/** Crates, a charger with its cable coil and two solar arrays: clean, sealed, no dirt (STYLE_LOCK §Plaza props). */
export function buildProps(mats: PlazaMats) {
  const sput = (p: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, o: Opt = {}) => put(p, geo, mat, x, y, z, { cast: false, ...o }); // small props: no shadow (triangle budget)
  const g = new THREE.Group();
  const y0 = PLAZA_TOP;
  for (const c of CRATES) {
    const k = new THREE.Group(); k.position.set(c.x, y0, c.z); k.rotation.y = c.rot; g.add(k);
    const s = 0.9 * c.s;
    sput(k, box(s, s, s), mats.shade, 0, s / 2, 0);
    sput(k, box(s + 0.05, 0.1, s + 0.05), mats.dark, 0, s * 0.72, 0);
    sput(k, box(s + 0.05, 0.1, s + 0.05), mats.dark, 0, s * 0.28, 0);
  }
  // a third crate on top of the first one
  sput(g, box(0.55, 0.55, 0.55), mats.shell, CRATES[0].x + 0.05, y0 + 0.9 + 0.275, CRATES[0].z - 0.03).rotation.y = CRATES[0].rot + 0.5;
  // charger: post on a plinth, lit head, cable coil lying beside it
  const ch = new THREE.Group(); ch.position.set(CHARGER.x, y0, CHARGER.z); ch.rotation.y = CHARGER.rot; g.add(ch);
  sput(ch, box(0.55, 0.12, 0.55), mats.dark, 0, 0.06, 0);
  sput(ch, box(0.3, 1.1, 0.3), mats.shell, 0, 0.67, 0);
  sput(ch, box(0.4, 0.3, 0.26), mats.dark, 0, 1.3, 0);
  sput(ch, box(0.22, 0.07, 0.28), mats.cyan, 0, 1.3, 0, { cast: false, recv: false });
  const coil = sput(ch, new THREE.TorusGeometry(0.26, 0.05, 4, 8), mats.dark, 0.75, 0.08, 0.1); coil.rotation.x = Math.PI / 2;
  const cable = sput(ch, cyl(0.03, 0.03, 0.75, 5), mats.dark, 0.38, 0.6, 0.1); cable.rotation.z = Math.PI / 2.6;
  // solar arrays: tilted cell field in a frame on a post, facing the plaza centre
  for (const s of SOLAR) {
    const a = new THREE.Group(); a.position.set(s.x, y0, s.z); a.rotation.y = Math.atan2(-s.x, -s.z); g.add(a);
    sput(a, cyl(0.06, 0.09, 0.95, 6), mats.dark, 0, 0.47, 0);
    const tilt = new THREE.Group(); tilt.position.y = 1.05; tilt.rotation.x = -0.6; a.add(tilt);
    sput(tilt, box(2.3, 0.06, 1.4), mats.shell, 0, 0, 0);
    sput(tilt, box(2.1, 0.02, 1.2), mats.solar, 0, 0.04, 0);
    sput(tilt, box(0.04, 0.025, 1.2), mats.shell, 0, 0.05, 0);
    sput(tilt, box(2.1, 0.025, 0.04), mats.shell, 0, 0.05, 0);
  }
  return g;
}
