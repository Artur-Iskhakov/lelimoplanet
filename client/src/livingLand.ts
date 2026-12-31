// 🌱 Living land (docs/specs/living-land.md): eases the patches that buildings wake up (shared/livingLand.ts) and paints them:
// ground, grass and trees (worldView.ts), ponds (here) and the dust in the sky (env.ts). Looks only, no gameplay.
import * as THREE from 'three';
import type { Placed } from '../../shared/buildings';
import type { WorldView } from './worldView';
import type { Env } from './env';
import { asleepAt, BARE_RING, cleanAirAt, DAMP_LIFE, landPatches, landPonds, patchAt, type Patch, type PatchKind, type Pond } from '../../shared/livingLand';
import { GRID_STEP, WORLD_HALF } from '../../shared/config';
import { GRID_N, heightAt } from '../../shared/terrain';
import { smoothstep } from '../../shared/rng';
import { quietRandom } from './quietRandom';

/** seconds to wake up / to fall asleep again */
const WAKE = 9, SLEEP = 20, MAX_PONDS = 64, STONES = 12;
/** the air machines of the Molly Institute already filter most of the dust over the plaza */
const PLAZA_AIR = 0.75;
const N = GRID_N, cell = (v: number) => (v + WORLD_HALF) / GRID_STEP;
interface Live { p: Patch; k: number; on: boolean; r: number }
interface LivePond { p: Pond; k: number; on: boolean }
type Rect = [number, number, number, number];

export class LivingLand {
  private patches = new Map<string, Live>();
  private ponds = new Map<string, LivePond>();
  private seen = ''; private asked = true; private wait = 0; private acc = 0;
  /** 2 = logged in, the clans are still on their way; 1 = everything has arrived; 0 = from now on changes are animated */
  private snapping = 0;
  /** kinds that already did something visible for my team in this visit (no second message after a repair) */
  private known = new Set<PatchKind>();
  private pondMesh: { water: THREE.InstancedMesh; wall: THREE.InstancedMesh; stones: THREE.InstancedMesh };
  private dust = -1;
  /** a machine of this kind of my team woke the land for the first time in this visit */
  onFirst: (kind: PatchKind) => void = () => {};

  constructor(scene: THREE.Scene, private world: WorldView, private env: Env, private mods: () => Placed[], private teamOf: (owner: string) => string, private isMine: (owner: string) => boolean) {
    this.pondMesh = quietRandom(() => {
      const mk = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const im = new THREE.InstancedMesh(g, m, n); im.count = 0; im.visible = false; im.frustumCulled = false; im.receiveShadow = true; scene.add(im); return im; };
      const stone = new THREE.MeshStandardMaterial({ color: 0x8d8078, roughness: 0.95, flatShading: true });
      return {
        water: mk(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), world.pondMaterial(), MAX_PONDS),
        wall: mk(new THREE.CylinderGeometry(1.06, 1.16, 1, 20, 1, true).translate(0, -0.5, 0), stone, MAX_PONDS),
        stones: mk(new THREE.DodecahedronGeometry(1, 0), stone, MAX_PONDS * STONES),
      };
    });
  }

  /** Buildings arrived with the login (or a reconnect): show the land as it already is, with no animation and no message. */
  snap() { this.snapping = 2; this.asked = true; this.seen = '?'; this.wait = 0; }
  /** Buildings may have changed. */
  changed() { this.asked = true; }
  /** The clans arrived or changed. The server sends them right after the login: until then nobody knows whose power is shared. */
  teams() { this.asked = true; if (this.snapping === 2) { this.snapping = 1; this.wait = 0; } }

  private recompute() {
    const mods = this.mods();
    // power switches at dusk and dawn for every machine: that alone changes nothing here
    const key = mods.map(m => `${m.id}:${(m.hp ?? 1) > 0 ? 1 : 0}${m.mk ?? 1}${(m.tunedUntil ?? 0) > 0 ? 't' : ''}${this.teamOf(m.owner)}`).join();
    const snap = this.snapping > 0;
    if (this.snapping === 1) this.snapping = 0;
    if (key === this.seen) return;
    this.seen = key;
    const list = landPatches(mods, this.teamOf), keys = new Set<string>();
    const fresh = new Set<PatchKind>(), pumps = new Set<number>();
    for (const p of list) {
      const id = `${p.kind}${p.id}`, l = this.patches.get(id), mine = this.isMine(p.owner); keys.add(id);
      if (mine && p.kind === 'water') pumps.add(p.id);
      else if (mine && !this.known.has(p.kind) && this.visible(p)) { if (l || snap) this.known.add(p.kind); else fresh.add(p.kind); }
      if (l) { l.on = true; if (l.p.r !== p.r || snap) { l.p = p; if (snap) { l.r = p.r; l.k = 1; } } }
      else { this.patches.set(id, { p, k: snap ? 1 : 0, on: true, r: snap ? p.r : 0 }); }
    }
    for (const [id, l] of this.patches) if (!keys.has(id)) { l.on = false; if (snap) this.patches.delete(id); }
    const wet = new Set<string>();
    for (const p of landPonds(list, mods).slice(0, MAX_PONDS)) {
      const id = `${p.x.toFixed(1)},${p.z.toFixed(1)},${p.r.toFixed(1)}`; wet.add(id);
      const l = this.ponds.get(id);
      if (pumps.has(p.id) && !this.known.has('water')) { if (l || snap) this.known.add('water'); else fresh.add('water'); }
      if (l) l.on = true; else this.ponds.set(id, { p, k: snap ? 1 : 0, on: true });
    }
    for (const [id, l] of this.ponds) if (!wet.has(id)) { if (snap || !this.drains(l.p, mods)) this.ponds.delete(id); else l.on = false; }
    if (snap) { this.paint([0, 0, N - 1, N - 1]); this.dust = -1; }
    this.drawPonds();
    for (const k of fresh) if (!this.known.has(k)) { this.known.add(k); this.onFirst(k); }
  }
  /** Is there sleeping land in its reach, so that a player can see it work? */
  private visible(p: Patch) {
    for (const d of [0, 0.35, 0.6]) for (let a = 0; a < 8; a++) { const x = p.x + Math.cos(a * Math.PI / 4) * p.r * d, z = p.z + Math.sin(a * Math.PI / 4) * p.r * d; if (asleepAt(x, z) && Math.hypot(x, z) > BARE_RING + 2 && heightAt(x, z) > 0.6) return true; }
    return false;
  }
  /** An old pond may dry out in its place only while no building and no new pond stands there. */
  private drains(p: Pond, mods: Placed[]) {
    return !mods.some(m => Math.hypot(m.x - p.x, m.z - p.z) < p.r + 1) && ![...this.ponds.values()].some(o => o.on && o.p !== p && Math.hypot(o.p.x - p.x, o.p.z - p.z) < o.p.r + p.r);
  }

  /** Recalculate a rectangle of the ground grid from the patches that touch it and hand it to the world. */
  private paint([i0, j0, i1, j1]: Rect) {
    const { life, damp } = this.world;
    i0 = Math.max(0, i0); j0 = Math.max(0, j0); i1 = Math.min(N - 1, i1); j1 = Math.min(N - 1, j1);
    if (i1 < i0 || j1 < j0) return;
    for (let j = j0; j <= j1; j++) { life.fill(0, j * N + i0, j * N + i1 + 1); damp.fill(0, j * N + i0, j * N + i1 + 1); }
    for (const l of this.patches.values()) {
      if (l.p.kind === 'air' || l.r <= 0.05) continue;
      const a0 = Math.max(i0, Math.floor(cell(l.p.x - l.r))), a1 = Math.min(i1, Math.ceil(cell(l.p.x + l.r)));
      const b0 = Math.max(j0, Math.floor(cell(l.p.z - l.r))), b1 = Math.min(j1, Math.ceil(cell(l.p.z + l.r)));
      for (let j = b0; j <= b1; j++) for (let i = a0; i <= a1; i++) {
        const v = patchAt(l.p.kind, l.p.x, l.p.z, l.r, -WORLD_HALF + i * GRID_STEP, -WORLD_HALF + j * GRID_STEP), k = j * N + i;
        if (v > life[k]) life[k] = v;
        if (l.p.kind === 'water') damp[k] = Math.max(damp[k], v / DAMP_LIFE);
      }
    }
    this.world.paintLand(i0, j0, i1, j1);
  }

  private drawPonds() {
    const { water, wall, stones } = this.pondMesh, m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3();
    let n = 0, c = 0;
    for (const { p, k } of this.ponds.values()) {
      if (n >= MAX_PONDS) break;
      const up = Math.min(1, k * 4), fill = THREE.MathUtils.smoothstep(k, 0.15, 1), y = p.low + (p.y - p.low) * up; // the stones come first, then the water rises
      wall.setMatrixAt(n, m4.compose(v.set(p.x, y + 0.06, p.z), q.identity(), s.set(p.r, p.y - p.low + 0.5, p.r)));
      water.setMatrixAt(n, m4.compose(v.set(p.x, p.low - 0.1 + (p.y - p.low + 0.1) * fill, p.z), q, s.set(p.r * 1.05, 1, p.r * 1.05)));
      const cnt = Math.min(STONES, Math.round(6 + p.r * 2));
      for (let i = 0; i < cnt; i++) {
        const a = (i / cnt) * Math.PI * 2, sx = p.x + Math.cos(a) * p.r * 1.1, sz = p.z + Math.sin(a) * p.r * 1.1, w = p.r * 0.3 * (0.8 + ((i * 7) % 5) * 0.1);
        stones.setMatrixAt(c++, m4.compose(v.set(sx, Math.max(heightAt(sx, sz), y - 0.12), sz), q.setFromEuler(e.set(i, i * 2.1, 0)), s.set(w * up, w * 0.55 * up, w * up)));
      }
      n++;
    }
    for (const [im, count] of [[water, n], [wall, n], [stones, c]] as const) { im.count = count; im.visible = count > 0; im.instanceMatrix.needsUpdate = true; }
  }

  /** The dust over a spot, 0..1: sleeping land around it, less what the Oxygen Generators filter away. */
  private dustAt(x: number, z: number) {
    let n = asleepAt(x, z) || Math.hypot(x, z) < BARE_RING ? 2 : 0;
    for (let a = 0; a < 8; a++) if (asleepAt(x + Math.cos(a * Math.PI / 4) * 28, z + Math.sin(a * Math.PI / 4) * 28)) n++;
    if (!n) return 0;
    const gens = [...this.patches.values()].filter(l => l.p.kind === 'air').map(l => ({ x: l.p.x, z: l.p.z, k: l.k }));
    return (n / 10) * (1 - cleanAirAt(gens, x, z)) * (1 - PLAZA_AIR * (1 - smoothstep(18, 32, Math.hypot(x, z))));
  }

  update(dt: number, focus: { x: number; z: number }) {
    this.wait -= dt;
    if (this.asked && this.wait <= 0) { this.asked = false; this.wait = 0.4; this.recompute(); }
    this.acc += dt;
    if (this.acc >= 0.12) {
      const step = Math.min(this.acc, 0.5); this.acc = 0;
      const rects: Rect[] = []; let pond = false;
      for (const [id, l] of this.patches) {
        const k = l.on ? Math.min(1, l.k + step / WAKE) : Math.max(0, l.k - step / SLEEP);
        const want = l.on ? l.p.r * Math.sqrt(k) : l.p.r * k;
        // a changed reach (a pump was built next to it) grows at the same pace
        const r = l.on ? l.r + Math.max(-step * 1.5, Math.min(step * 6, want - l.r)) : Math.min(l.r, want);
        if (k !== l.k || Math.abs(r - l.r) > 1e-3) {
          if (l.p.kind !== 'air') {
            const m = Math.max(r, l.r) + GRID_STEP; let a: Rect = [Math.floor(cell(l.p.x - m)), Math.floor(cell(l.p.z - m)), Math.ceil(cell(l.p.x + m)), Math.ceil(cell(l.p.z + m))];
            // neighbours are painted together, distant colonies each on their own
            for (let i = 0; i < rects.length; i++) { const b = rects[i]; if (a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]) { a = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; rects.splice(i, 1); i = -1; } }
            rects.push(a);
          }
          l.k = k; l.r = r;
        }
        if (!l.on && k <= 0) this.patches.delete(id);
      }
      for (const [id, l] of this.ponds) {
        const k = l.on ? Math.min(1, l.k + step / WAKE) : Math.max(0, l.k - step / SLEEP);
        if (k !== l.k) { l.k = k; pond = true; }
        if (!l.on && k <= 0) this.ponds.delete(id);
      }
      for (const r of rects) this.paint(r);
      if (pond) this.drawPonds();
      const d = this.dustAt(focus.x, focus.z);
      this.dust = this.dust < 0 ? d : this.dust + (d - this.dust) * Math.min(1, step * 0.8);
      this.env.dust = this.dust;
    }
  }

  /** For tests: what is awake right now. */
  state() { return { patches: [...this.patches.values()].map(l => ({ kind: l.p.kind, id: l.p.id, k: l.k, r: l.r, on: l.on })), ponds: [...this.ponds.values()].map(l => ({ ...l.p, k: l.k })), dust: this.dust }; }

  private mapVer = -1; private mapCv: HTMLCanvasElement | null = null;
  /** The minimap picture with the woken land painted over the sleeping map (repainted only when the land changed). */
  mapLayer(size: number) {
    if (this.mapCv && this.mapVer === this.world.landVersion) return this.mapCv;
    this.mapVer = this.world.landVersion;
    const cv = this.mapCv ??= Object.assign(document.createElement('canvas'), { width: size, height: size });
    const x = cv.getContext('2d')!, img = x.createImageData(size, size);
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const wx = -WORLD_HALF + (i / size) * WORLD_HALF * 2, wz = -WORLD_HALF + (j / size) * WORLD_HALF * 2;
      const l = this.world.life[Math.round(cell(wz)) * N + Math.round(cell(wx))];
      if (l > 0.1 && asleepAt(wx, wz) && heightAt(wx, wz) > 1.2) img.data.set([86, 160, 66, Math.min(255, l * 300)], (j * size + i) * 4);
    }
    x.putImageData(img, 0, 0);
    return cv;
  }
}
