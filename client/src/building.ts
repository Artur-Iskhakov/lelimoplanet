import { disposeTree } from './dispose';
import * as THREE from 'three';
import { BEACON_CAP } from '../../shared/raids';
import { rocketLevel } from '../../shared/levels';
import { LIBI_STAGES } from '../../shared/planets';
import { isTunable } from '../../shared/learning/tune';
import { POWER_RANGE, SHIELD_RADIUS, turretRange, wattsOf, buildPrice, CHEAP_BUILDINGS, GROW_PER_BUILDING, MODULES, MODULE_BY_ID, maxHpOf, reinforceable, STAGES, STAGE_CAP, greenhouseGrowth, moduleSolids, placementError, powerAt, LACKS, snap, type ModuleId, type Placed } from '../../shared/buildings';
import { setDynamicSolids, camps } from '../../shared/world';
import { heightAt } from '../../shared/terrain';
import type { ModSnap, RaceRow, ReadyView } from '../../shared/protocol';
import { ghostify, makeColonyShip, makeModule } from './models';
import { ModuleBatch } from './moduleBatch';
import { canBuild, nodeForModule, TECH_BY_ID } from '../../shared/learning/tech';
import { nextToLearn } from '../../shared/learning/anywhere';
import { mkTopicOf } from '../../shared/upgrades';
import type { Fx } from './fx';
import type { Env } from './env';
import type { DishSpot } from './terrarium';

const OWNER_COLORS = [0x38e0ff, 0xff4f6a, 0xffc94a, 0x5cff9d, 0xb48cff, 0xff8a3a, 0xf2f2f2, 0x2f6bff];
/** A flat ribbon ring that follows the ground (range circles in build mode, tower-defense style). */
function terrainRing(x: number, z: number, r: number, color: number, opacity: number, w = 0.22) {
  const N = Math.max(48, Math.round(r * 5)), pos: number[] = [], idx: number[] = [];
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    for (const rr of [r - w, r + w]) { const px = x + c * rr, pz = z + s * rr; pos.push(px - x, heightAt(px, pz) + 0.18, pz - z); }
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.position.set(x, 0, z); m.renderOrder = 4;
  return m;
}
const RING_OF: Partial<Record<ModuleId, { r: (p: Pick<Placed, 'mk'>) => number; color: number }>> = {
  turret: { r: turretRange, color: 0xff5a4a },
  shieldgen: { r: () => SHIELD_RADIUS, color: 0x38e0ff },
  solar: { r: () => POWER_RANGE, color: 0xffd23a },
  battery: { r: () => POWER_RANGE, color: 0xffd23a },
};
const ownerColor = (name: string) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0; return OWNER_COLORS[h % OWNER_COLORS.length]; };

/** Everything players build: models, the build-mode ghost, planet readiness HUD and the Colony Ship. */
export class BaseView {
  mods = new Map<number, { obj: THREE.Group; p: Placed; hp: number; bar?: THREE.Sprite; tag?: THREE.Sprite; tagKey?: string; tuned?: boolean; gear?: THREE.Sprite }>();
  /** clan lookup (set by main.ts) for the occupation flag on beacons */
  clanTag: (id: number) => { tag: string; color: number } | undefined = () => undefined;
  active = false;
  sel = 0;
  /** my Molly Stars and running research (which topic E opens for a locked building) */
  learnOf: { stars: number; running: string | null } = { stars: 0, running: null };
  rot = 0;
  ready: ReadyView = { parts: [0, 0, 0, 0], total: 0, stage: 0, landed: false, level: 1 };
  private ghost: THREE.Group | null = null;
  /** 🎯 range circles: my team's turrets and shields while building; the ghost's own range */
  private rings = new THREE.Group(); private ringsKey = ''; private ringsVer = -1; private ghostRing: THREE.Mesh | null = null; private ghostRingKey = '';
  /** show turret ranges also outside build mode (during a siege on my base) */
  showRanges = false;
  /** my Mk research per topic (new turrets get my Mk → longer range) */
  mkOf: Record<string, number> = {};
  private ghostType: ModuleId | null = null;
  /** Landed ships, one per Landing Pad (each team lands on its own pad) */
  private ships = new Map<number, { obj: THREE.Group; t: number; to: THREE.Vector3 }>();
  /** 🏁 the rocket race (every team's level and readiness) */
  race: RaceRow[] = [];
  /** my team (power and the planner work only inside a team) */
  teamOf: (owner: string) => string = () => 'free';
  /** ⏳ when my team's level deadline runs out (performance.now ms), 0 = none */
  deadlineAt = 0;
  me = '';
  target = { x: 0, z: 0, err: null as string | null };
  /** power planner: watts around the build spot (recomputed when the spot or the buildings change) */
  power: ReturnType<typeof powerAt> | null = null;
  private powerKey = '';
  private modsVersion = 0;

  /** all buildings are drawn with GPU instancing (few draw calls even with hundreds of buildings) */
  readonly batch: ModuleBatch;

  /** Low graphics: soft round shadows under buildings (one instanced mesh, rebuilt when buildings change) */
  blobs: THREE.InstancedMesh | null = null;
  private blobVersion = -1;

  constructor(private scene: THREE.Scene, private fx: Fx, private env: Env) { this.batch = new ModuleBatch(scene); scene.add(this.rings); }

  private clearRings() { for (const c of [...this.rings.children]) { disposeTree(c); this.rings.remove(c); } this.ringsKey = ''; }
  private updateRings() {
    const on = this.active || this.showRanges;
    if (on && this.ringsVer === this.modsVersion && this.ringsKey) return;
    this.ringsVer = this.modsVersion;
    // rebuild only when a turret/shield appears, breaks, gets repaired or upgraded — not on every power or HP update
    const key = on ? `${this.active}|` + this.myTeamMods().filter(p => p.type === 'turret' || p.type === 'shieldgen').map(p => `${p.id}:${(p.hp ?? 1) > 0 ? 1 : 0}:${p.mk ?? 1}`).join(',') : '';
    if (key === this.ringsKey) return;
    this.clearRings(); this.ringsKey = key;
    if (!on) return;
    for (const p of this.myTeamMods()) {
      const rd = RING_OF[p.type]; if (!rd || (p.type !== 'turret' && p.type !== 'shieldgen') || (p.hp ?? 1) <= 0) continue;
      if (!this.active && p.type !== 'turret') continue;
      this.rings.add(terrainRing(p.x, p.z, rd.r(p), rd.color, this.active ? 0.45 : 0.3));
    }
  }

  /** Turn the building blob shadows on (Low graphics has no real shadows). */
  enableBlobs() {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const x = c.getContext('2d')!; const gr = x.createRadialGradient(32, 32, 2, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.7, 'rgba(0,0,0,0.2)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    this.blobs = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 2048);
    this.blobs.count = 0; this.blobs.frustumCulled = false; this.blobs.renderOrder = 1;
    this.scene.add(this.blobs);
  }
  private updateBlobs() {
    if (!this.blobs || this.blobVersion === this.modsVersion) return;
    this.blobVersion = this.modsVersion;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3();
    let i = 0;
    for (const e of this.mods.values()) {
      if (i >= 2048) break;
      const r = MODULE_BY_ID[e.p.type].radius * 2.6;
      this.blobs.setMatrixAt(i++, m4.compose(p.set(e.p.x, heightAt(e.p.x, e.p.z) + 0.05, e.p.z), q, s.set(r, 1, r)));
    }
    this.blobs.count = i; this.blobs.instanceMatrix.needsUpdate = true;
  }

  /** 🏗️ buildings rising right now (Warcraft-style construction): scaffold + growing model */
  private rising = new Map<number, { t: number; scaf: THREE.LineSegments }>();

  apply(list: ModSnap[], fresh = false) {
    for (const [id, typeIdx, x, z, rot, owner, powered, hp = 100, occ = 0, store = 0, lvl = 1, tuned = 0, mk = 1] of list) {
      const type = MODULES[typeIdx].id;
      let e = this.mods.get(id);
      // 🧱 a reinforced wall/gate is drawn as its own kind (thicker, with plates)
      const look = lvl > 1 && reinforceable(type) ? `${type}${lvl}` : type;
      if (e && e.p.lvl !== lvl) { this.batch.remove(id); this.batch.add(id, look, e.obj, ownerColor(owner)); e.p.lvl = lvl; e.hp = -1; }
      if (!e) {
        const obj = new THREE.Group();
        obj.position.set(x, heightAt(x, z), z); obj.rotation.y = (rot * Math.PI) / 2;
        this.scene.add(obj);
        this.batch.add(id, look, obj, ownerColor(owner));
        e = { obj, p: { id, type, x, z, rot, owner, lvl }, hp: 100 };
        this.mods.set(id, e);
        if (fresh) { // 🏗️ just built: it rises out of a scaffold
          const r = MODULE_BY_ID[type].radius * 2 + 0.4, h = type === 'wall' || type === 'gate' ? 2.6 : type === 'pad' ? 1.2 : 3.6;
          const scaf = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(r, h, r, 1, 3, 1)).translate(0, h / 2, 0), new THREE.LineBasicMaterial({ color: 0xffd23a, transparent: true, opacity: 0.9 }));
          scaf.position.set(x, heightAt(x, z), z); scaf.rotation.y = obj.rotation.y; this.scene.add(scaf);
          obj.scale.y = 0.02;
          this.rising.set(id, { t: 0, scaf });
        }
      }
      e.p.powered = powered === 1;
      e.p.mk = mk > 1 ? mk : undefined;
      if (!!tuned !== !!e.tuned) { // 🔧 a tuned building shows a golden gear
        e.tuned = !!tuned;
        if (e.tuned) { e.gear = new THREE.Sprite(new THREE.SpriteMaterial({ map: gearTexture(), transparent: true, depthWrite: false })); e.gear.scale.setScalar(1.1); e.gear.position.y = 4.2; e.obj.add(e.gear); }
        else if (e.gear) { e.obj.remove(e.gear); e.gear.material.dispose(); e.gear = undefined; }
      }
      if (type === 'beacon') { e.p.store = store; e.p.occupiedBy = occ || undefined; this.setBeaconTag(e); }
      if (hp !== e.hp || !e.obj.userData.solidsSet) {
        if (hp < e.hp) this.fx.burst(x, heightAt(x, z) + 1, z, 0xff8a3a, 10, 4, 0.25);
        e.hp = hp; e.p.hp = Math.round((hp / 100) * maxHpOf(e.p));
        setDynamicSolids(id, moduleSolids(e.p)); e.obj.userData.solidsSet = true;
        this.setHpBar(e);
        // a broken building leans and goes dark
        e.obj.rotation.z = hp <= 0 ? 0.18 : 0; // a broken building leans and sinks a little
        e.obj.position.y = heightAt(x, z) - (hp <= 0 ? 0.25 : 0);
        this.batch.refresh(id);
      }
      this.modsVersion++;
      this.batch.setStatus(id, MODULE_BY_ID[type].needsPower ? (e.p.powered ? 0x5cff9d : 0xff3a3a) : 0x38e0ff);
    }
  }
  /** Coins stored in a Command Beacon, and the flag of the clan occupying it. */
  private setBeaconTag(e: { obj: THREE.Group; p: Placed; tag?: THREE.Sprite; tagKey?: string }) {
    const occ = e.p.occupiedBy ? this.clanTag(e.p.occupiedBy) : undefined;
    const key = `${e.p.store}|${occ?.tag ?? ''}`;
    if (key === e.tagKey) return;
    e.tagKey = key;
    const c = document.createElement('canvas'); c.width = 256; c.height = 44;
    const x = c.getContext('2d')!;
    x.fillStyle = occ ? 'rgba(90,10,25,0.75)' : 'rgba(8,12,24,0.65)'; x.beginPath(); x.roundRect(4, 4, 248, 36, 8); x.fill();
    x.font = '700 22px Rajdhani, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = occ ? '#ffb0bc' : '#ffc94a';
    x.fillText(occ ? `🏴 occupied by [${occ.tag}] · ${e.p.store}` : `📡 ${e.p.store} / ${BEACON_CAP} coins`, 128, 23);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    if (e.tag) { e.tag.material.map?.dispose(); e.tag.material.map = tex; e.tag.material.needsUpdate = true; }
    else { e.tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true })); e.tag.scale.set(3.2, 0.55, 1); e.tag.position.y = 5.3; e.tag.renderOrder = 9; e.obj.add(e.tag); }
    const flag = e.obj.userData.flag as THREE.Mesh | undefined;
    if (flag && occ) (flag.material as THREE.MeshStandardMaterial).color.setHex(occ.color);
  }

  /** Redraw beacon tags (clan names arrived or changed). */
  refreshTags() { for (const e of this.mods.values()) if (e.p.type === 'beacon') { e.tagKey = ''; this.setBeaconTag(e); } }

  /** My Command Beacon next to me with coins to collect. */
  beaconNear(x: number, z: number, me: string) {
    for (const [id, e] of this.mods) if (e.p.type === 'beacon' && e.p.owner === me && (e.p.store ?? 0) > 0 && e.hp > 0 && Math.hypot(e.p.x - x, e.p.z - z) < 5) return { id, store: e.p.store ?? 0 };
    return null;
  }

  /** A small health bar over a damaged building (hidden at full health). */
  private setHpBar(e: { obj: THREE.Group; hp: number; bar?: THREE.Sprite; p: Placed }) {
    if (e.hp >= 100) { if (e.bar) { e.obj.remove(e.bar); e.bar.material.map?.dispose(); e.bar.material.dispose(); e.bar = undefined; } return; }
    const c = document.createElement('canvas'); c.width = 180; c.height = 20;
    const x = c.getContext('2d')!;
    x.fillStyle = 'rgba(0,0,0,0.6)'; x.fillRect(0, 0, 180, 20);
    x.fillStyle = e.hp > 50 ? '#5cff9d' : e.hp > 0 ? '#ffc94a' : '#ff4f6a'; x.fillRect(3, 3, 174 * Math.max(0.02, e.hp / 100), 14);
    x.fillStyle = '#fff'; x.font = '700 13px sans-serif'; x.textAlign = 'center';
    const max = maxHpOf(e.p);
    x.fillText(e.hp <= 0 ? 'BROKEN — E to repair' : `❤ ${Math.round((e.hp / 100) * max)} / ${max}`, 90, 15);
    const tex = new THREE.CanvasTexture(c);
    if (e.bar) { e.bar.material.map?.dispose(); e.bar.material.map = tex; e.bar.material.needsUpdate = true; return; }
    e.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
    e.bar.scale.set(3.4, 0.38, 1); e.bar.position.y = 3.6; e.bar.renderOrder = 9;
    e.obj.add(e.bar);
  }

  /** 🧱 A full-health wall or gate of my team next to me that can still be reinforced. */
  reinforceNear(x: number, z: number) {
    const t = this.teamOf(this.me);
    let best: { id: number; p: Placed } | null = null, bd = 4;
    for (const [id, e] of this.mods) {
      if (!reinforceable(e.p.type) || (e.p.lvl ?? 1) >= 3 || e.hp < 100 || this.teamOf(e.p.owner) !== t) continue;
      const d = Math.hypot(e.p.x - x, e.p.z - z); if (d < bd) { bd = d; best = { id, p: e.p }; }
    }
    return best;
  }

  /** 🔧 A building of my team that can be tuned, within 4.5 m (nearest). */
  tuneNear(x: number, z: number) {
    const t = this.teamOf(this.me);
    let best: { id: number; p: Placed; tuned: boolean } | null = null, bd = 4.5;
    for (const [id, e] of this.mods) {
      if (!isTunable(e.p.type) || e.hp <= 0 || this.teamOf(e.p.owner) !== t) continue;
      const d = Math.hypot(e.p.x - x, e.p.z - z) - MODULE_BY_ID[e.p.type].radius;
      if (d < bd) { bd = d; best = { id, p: e.p, tuned: !!e.tuned }; }
    }
    return best;
  }

  /** 🏗️ The building I am looking at (Warcraft-style selection): close and in front of the camera, or right next to me. */
  selectNear(x: number, z: number, camYaw: number) {
    let best: { id: number; p: Placed; tuned: boolean; hp: number } | null = null, bd = 7;
    const fx = Math.sin(camYaw), fz = Math.cos(camYaw);
    for (const [id, e] of this.mods) {
      const dx = e.p.x - x, dz = e.p.z - z, c = Math.hypot(dx, dz), d = c - MODULE_BY_ID[e.p.type].radius;
      if (d > 7) continue;
      const front = c < 0.01 ? 1 : (dx * fx + dz * fz) / c;
      if (d > 2.5 && front < 0.5) continue; // farther ones only when I look at them
      const score = d - front * 2;
      if (score < bd) { bd = score; best = { id, p: e.p, tuned: !!e.tuned, hp: e.hp }; }
    }
    return best;
  }
  /** Every building of every team, with its tuning (for the living land). */
  allMods(): Placed[] { return [...this.mods.values()].map(e => ({ ...e.p, tunedUntil: e.tuned ? Date.now() + 1e9 : 0 })); }
  /** All buildings of the team of `owner` (for power details). */
  teamMods(owner: string) { const t = this.teamOf(owner); return [...this.mods.values()].map(e => ({ ...e.p, tunedUntil: e.tuned ? Date.now() + 1e9 : 0 })).filter(p => this.teamOf(p.owner) === t); }

  /** 🏃 A working Gym of my team within 4 m. */
  gymNear(x: number, z: number) {
    const t = this.teamOf(this.me);
    for (const [id, e] of this.mods) if (e.p.type === 'gym' && e.p.powered && e.hp > 0 && this.teamOf(e.p.owner) === t && Math.hypot(e.p.x - x, e.p.z - z) < 4) return id;
    return null;
  }

  /** 🪱 The nearest whole Worm Terrarium next to me (anybody may tap the glass). */
  terrariumNear(x: number, z: number) {
    let best: number | null = null, bd = 3.2;
    for (const [id, e] of this.mods) { if (e.p.type !== 'terrarium' || e.hp <= 0) continue; const d = Math.hypot(e.p.x - x, e.p.z - z); if (d < bd) { bd = d; best = id; } }
    return best;
  }
  private dishSpots: DishSpot[] = []; private dishVersion = -1;
  /** Finished, unbroken terrariums (the list is rebuilt only when buildings change). */
  terrariums() {
    if (this.dishVersion !== this.modsVersion || this.rising.size) {
      this.dishVersion = this.rising.size ? -1 : this.modsVersion; this.dishSpots = [];
      for (const [id, e] of this.mods) if (e.p.type === 'terrarium' && e.hp > 0 && !this.rising.has(id)) this.dishSpots.push({ id, x: e.p.x, y: heightAt(e.p.x, e.p.z), z: e.p.z });
    }
    return this.dishSpots;
  }

  /** My (or my clan's) damaged building next to me, for E = repair. */
  repairNear(x: number, z: number, mine: (owner: string) => boolean) {
    let best: { id: number; p: Placed; hp: number } | null = null, bd = 5;
    for (const [id, e] of this.mods) {
      if (e.hp >= 100 || !mine(e.p.owner)) continue;
      const d = Math.hypot(e.p.x - x, e.p.z - z); if (d < bd) { bd = d; best = { id, p: e.p, hp: e.hp }; }
    }
    return best;
  }

  /** Forget every building (used when reconnecting: the server sends the full list again). */
  reset() { this.remove([...this.mods.keys()]); }
  remove(ids: number[]) {
    for (const id of ids) { const e = this.mods.get(id); if (!e) continue; this.batch.remove(id); disposeTree(e.obj); this.mods.delete(id); setDynamicSolids(id, null); this.modsVersion++; }
  }

  get selected() { return MODULES[this.sel]; }

  setActive(on: boolean) {
    this.active = on;
    if (!on && this.ghost) { disposeTree(this.ghost); this.ghost = null; this.ghostType = null; }
    if (!on && this.ghostRing) { disposeTree(this.ghostRing); this.scene.remove(this.ghostRing); this.ghostRing = null; this.ghostRingKey = ''; }
  }

  /** Nearest building of mine to the build target (for demolish). */
  mineNear(owner: string): number | null {
    let best: number | null = null, bd = 3.5;
    for (const [id, e] of this.mods) {
      if (e.p.owner !== owner) continue;
      const d = Math.hypot(e.p.x - this.target.x, e.p.z - this.target.z); if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  update(t: number, dt: number, px: number, pz: number, camYaw: number) {
    const night = 1 - this.env.dayFactor;
    const moving: number[] = [];
    for (const [id, e] of this.mods) {
      const on = !!e.p.powered;
      if ((on || e.p.type === 'turret') && (e.obj.userData.spin as unknown[]).length) moving.push(id);
      if (e.hp > 0 && e.hp < 50 && Math.random() < dt * 2) this.fx.burst(e.p.x + (Math.random() - 0.5), heightAt(e.p.x, e.p.z) + 0.8 + Math.random(), e.p.z + (Math.random() - 0.5), 0xffd25a, 3, 3, 0.2); // sparks
      if (e.hp <= 0 && Math.random() < dt * 3) this.fx.trail(e.p.x + (Math.random() - 0.5), heightAt(e.p.x, e.p.z) + 1.5, e.p.z + (Math.random() - 0.5), 0x555555, 0.5); // smoke
      for (const s of e.obj.userData.spin as { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }[]) {
        if (!on) continue;
        if (e.p.type === 'pump') s.obj.rotation.z = Math.sin(t * 2.2) * 0.35;
        else if (e.p.type === 'turret') { /* aimed by shots */ }
        else s.obj.rotation[s.axis] += s.speed * dt;
      }
      const lm = e.obj.userData.lampMat as THREE.MeshStandardMaterial | undefined;
      if (lm) lm.emissiveIntensity = 1.5 + night * 3;
      if (e.p.type === 'oxygen' && on && Math.random() < dt * 2) this.fx.trail(e.p.x + (Math.random() - 0.5), heightAt(e.p.x, e.p.z) + 2.6, e.p.z + (Math.random() - 0.5), 0xbff4ff, 0.3);
    }
    for (const [id, r] of this.rising) { // 🏗️ construction
      const e = this.mods.get(id);
      r.t += dt;
      const k = Math.min(1, r.t / 1.4), c = 1.70158, q = k - 1, s = 1 + (c + 1) * q * q * q + c * q * q; // ease-out-back
      if (e) { e.obj.scale.y = Math.max(0.02, s); this.batch.refresh(id); if (Math.random() < dt * 14) this.fx.dust(e.p.x + (Math.random() - 0.5) * 2, heightAt(e.p.x, e.p.z), e.p.z + (Math.random() - 0.5) * 2, 2, 0x8a7a6a); }
      (r.scaf.material as THREE.LineBasicMaterial).opacity = k < 0.7 ? 0.9 : 0.9 * (1 - (k - 0.7) / 0.3);
      if (k >= 1 || !e) {
        disposeTree(r.scaf); this.scene.remove(r.scaf); this.rising.delete(id);
        if (e) { e.obj.scale.y = 1; this.batch.refresh(id); this.fx.ring(e.p.x, heightAt(e.p.x, e.p.z) + 0.1, e.p.z, 0xffd23a, 3 + MODULE_BY_ID[e.p.type].radius, 0.35); this.fx.burst(e.p.x, heightAt(e.p.x, e.p.z) + 2, e.p.z, 0xffd23a, 14, 4, 0.3, 3); }
      }
    }
    this.batch.update(moving);
    this.updateBlobs();
    this.updateRings();
    // build ghost
    if (this.active) {
      const def = this.selected;
      if (this.ghostType !== def.id) {
        if (this.ghost) disposeTree(this.ghost);
        this.ghost = ghostify(makeModule(def.id, 0xffffff)); this.ghostType = def.id;
        this.scene.add(this.ghost);
      }
      const dist = 4 + def.radius * 1.5;
      const x = snap(px + Math.sin(camYaw) * dist), z = snap(pz + Math.cos(camYaw) * dist);
      const err = placementError(def.id, x, z, [...this.mods.values()].map(e => e.p), camps);
      this.target = { x, z, err };
      const key = `${x},${z},${this.modsVersion}`;
      if (key !== this.powerKey) { this.powerKey = key; this.power = powerAt(this.myTeamMods(), x, z); }
      this.ghost!.position.set(x, heightAt(x, z), z);
      this.ghost!.rotation.y = (this.rot * Math.PI) / 2;
      (this.ghost!.userData.ghostMat as THREE.MeshBasicMaterial).color.setHex(err ? 0xff4f6a : 0x5cff9d);
      const rd = RING_OF[def.id], gk = rd ? `${def.id},${x},${z},${!!err}` : '';
      if (gk !== this.ghostRingKey) {
        this.ghostRingKey = gk;
        if (this.ghostRing) { disposeTree(this.ghostRing); this.scene.remove(this.ghostRing); this.ghostRing = null; }
        if (rd) { this.ghostRing = terrainRing(x, z, rd.r({ mk: this.mkOf[mkTopicOf(def.id) ?? ''] ?? 1 }), err ? 0xff4f6a : rd.color, 0.75, 0.3); this.scene.add(this.ghostRing); }
      }
    }
    // Colony Ship landing
    for (const sh of this.ships.values()) {
      if (sh.t < 0) continue;
      sh.t += dt;
      const k = Math.min(1, sh.t / 12), e = 1 - Math.pow(1 - k, 3);
      sh.obj.position.set(sh.to.x, sh.to.y + 220 * (1 - e), sh.to.z);
      const flame = sh.obj.userData.flame as THREE.Sprite;
      flame.visible = k < 1; flame.scale.set(4 + Math.random(), 7 + Math.random() * 2, 1);
      if (k < 1) for (let i = 0; i < 3; i++) this.fx.trail(sh.obj.position.x + (Math.random() - 0.5) * 2, sh.obj.position.y - 0.5, sh.obj.position.z + (Math.random() - 0.5) * 2, i ? 0xff9a3a : 0xffe07a, 1.6);
      if (k >= 1) {
        sh.t = -1;
        const to = sh.to;
        this.fx.impact(to.x, to.y, to.z);
        for (let i = 0; i < 8; i++) setTimeout(() => this.fx.burst(to.x + (Math.random() - 0.5) * 30, to.y + 15 + Math.random() * 15, to.z + (Math.random() - 0.5) * 30, [0xff4f6a, 0x38e0ff, 0xffc94a, 0x5cff9d][i % 4], 120, 14, 0.5, 4), i * 350);
      }
    }
  }

  /** Show a landed ship on a team's Landing Pad. animate = fly in from the sky. */
  colony(pad: number, x: number, y: number, z: number, animate: boolean) {
    let sh = this.ships.get(pad);
    if (!sh) { sh = { obj: makeColonyShip(), t: -1, to: new THREE.Vector3() }; this.scene.add(sh.obj); this.ships.set(pad, sh); }
    sh.to.set(x, Math.max(y, 0) + 0.2, z);
    sh.obj.position.copy(sh.to);
    (sh.obj.userData.flame as THREE.Sprite).visible = false;
    sh.t = animate ? 0 : -1;
  }

  /** Ships stand on the pads of teams that have landed one (from the race list); removed pads lose their ship. */
  placeShips() {
    const want = new Set(this.race.map(r => r[6]).filter(id => id && this.mods.has(id)));
    for (const [pad, sh] of this.ships) if (!want.has(pad) && sh.t < 0) { disposeTree(sh.obj); this.ships.delete(pad); }
    for (const id of want) if (!this.ships.has(id)) { const e = this.mods.get(id)!; this.colony(id, e.p.x, heightAt(e.p.x, e.p.z), e.p.z, false); }
  }

  renderReady(el: HTMLElement) {
    const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
    const r = this.ready;
    const st = STAGES[Math.min(3, r.stage)];
    const segs = r.parts.map((p, i) => `<div class="seg"><div style="width:${(p / STAGE_CAP) * 100}%"></div><span>${STAGES[i].icon}</span></div>`).join('');
    const lv = rocketLevel(r.level ?? 1);
    const twist = [lv.night ? '🌙 must run at night' : '', lv.guard ? '🛡️ turret by the pad' : ''].filter(Boolean).join(' · ');
    const need = r.stage < 3 ? ` (${Math.ceil(lv.points / 5)} working)` : '';
    const mine = this.teamOf(this.me);
    const rivals = this.race.filter(x => x[0] !== mine).slice(0, 2).map(x => `[${x[2]}] L${x[4]}·${x[5]}%`).join('  ');
    // 🪐 Libi Planet: colony stage and the storage there
    const ls = r.libi ?? 0, nextS = LIBI_STAGES[ls];
    const lr = r.libiRes, lrAny = lr && (lr.ore || lr.ice || lr.fuel);
    const libi = ls || lrAny ? `<div class="g res">🪐 Libi: ${ls ? `${LIBI_STAGES[ls - 1].icon} ${LIBI_STAGES[ls - 1].name}` : 'no colony yet'}${nextS ? ` → ${nextS.icon} ${nextS.name}: ${nextS.need}` : ''}${lrAny ? ` · stored there: ⛏️ ${lr.ore} 🧊 ${lr.ice} ⛽ ${lr.fuel} (📦 Cargo Launcher ships it home)` : ''}</div>` : '';
    const html = `<div class="k">${lv.icon} Level ${lv.n} · ${lv.name} <b>${r.total}%</b></div><div class="segs">${segs}</div>
      ${r.broken ? `<div class="g bad">⚠️ ${r.broken} broken building${r.broken === 1 ? '' : 's'} — they don't work. Repair: E next to it</div>` : ''}<div class="g">${r.stage >= 4 ? 'Ready!' : r.miss ? `Almost there! Still needed: ${LACKS[r.miss]}` : `Stage ${r.stage + 1}: ${st.name} — ${st.goal}${need}`}</div>${twist ? `<div class="g twist">${twist}</div>` : ''}${rivals ? `<div class="g race">🏁 ${rivals}</div>` : ''}${r.res ? `<div class="g res">⛏️ ${r.res.ore} ore · 🧊 ${r.res.ice} ice · ⛽ ${r.res.fuel}${lv.fuel ? ` / ${lv.fuel}` : ''} fuel</div>` : ''}${libi}${this.deadlineAt ? `<div class="g bad">⏳ ${mmss(Math.max(0, (this.deadlineAt - performance.now()) / 1000))} of play left — or back to level ${lv.fallTo}!</div>` : ''}`;
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  /** `engineer`: my clan role is Engineer, so the server sells me buildings 10% cheaper (buildPrice). */
  renderPalette(el: HTMLElement, coins: number, nodes: string[] = [], engineer = false) {
    const me = this.me.toLowerCase();
    let owned = 0; for (const e of this.mods.values()) if (e.p.owner === me) owned++;
    const extra = Math.max(0, owned + 1 - CHEAP_BUILDINGS);
    const html = `<div class="bp-head">BUILD MODE · click = build · R = rotate · Backspace = remove yours · C = exit</div><div class="bp-row">` +
      MODULES.map((m, i) => { const ok = canBuild(m.id, nodes); return `<div class="bp ${i === this.sel ? 'on' : ''} ${coins >= buildPrice(m.id, owned, engineer) ? '' : 'poor'} ${ok ? '' : 'locked'}" data-i="${i}"><span class="key">${i < 10 ? (i + 1) % 10 : ['-', '=', '[', ']', '\\', ';', "'", ',', '.', '/'][i - 10] ?? ''}</span><span class="ic">${ok ? m.icon : '🔒'}</span><span class="pr">${buildPrice(m.id, owned, engineer)}</span></div>`; }).join('') +
      `</div><div class="bp-desc"><b>${this.selected.name}</b> <small>❤ ${this.selected.hp} HP</small> — ${canBuild(this.selected.id, nodes) ? this.selected.desc : this.lockedLine(nodes)}${this.target.err ? ` <span class="bad">· ${this.target.err}</span>` : ''}${extra ? ` <span class="bad">· 🧮 you own ${owned} buildings: +${Math.round(extra * GROW_PER_BUILDING * 100)}% price</span>` : ''}${engineer ? ' <span class="good">· 🔧 Engineer: 10% off</span>' : ''}</div>` +
      this.powerLine() + this.growthLine();
    if (el.innerHTML !== html) el.innerHTML = html;
  }

  /** 🔒 What to do about a locked building: E opens its topic right here (or the first topic that one needs). */
  private lockedLine(nodes: string[]) {
    const n = nodeForModule(this.selected.id); if (!n) return '🔒 Locked.';
    const first = TECH_BY_ID[nextToLearn(n.id, nodes, this.learnOf.stars, this.learnOf.running) ?? n.id];
    return first.id === n.id ? `<span class="bp-learn">🔒 Press <kbd>E</kbd> to learn "${n.title}" and unlock it.</span>`
      : `<span class="bp-learn">🔒 Press <kbd>E</kbd> to learn "${first.title}" first. Then "${n.title}" unlocks it.</span>`;
  }

  /** 🌱 Greenhouse planner: growth = the smallest of light, water and CO₂ at the spot you aim at. */
  /** Buildings of my team (a clan's panels never power another clan's machines). */
  private myTeamMods() { const t = this.teamOf(this.me); return [...this.mods.values()].map(e => e.p).filter(p => this.teamOf(p.owner) === t); }

  private growthLine() {
    if (this.selected.id !== 'greenhouse' || !this.power) return '';
    const mods = this.myTeamMods();
    const g = greenhouseGrowth({ x: this.target.x, z: this.target.z, powered: this.power.day.spare >= 250 }, mods);
    const f = (ok: number, label: string) => `<span class="${ok >= 1 ? 'good' : 'bad'}">${label} ${ok >= 1 ? '✔' : ok > 0 ? 'low' : '✘'}</span>`;
    return `<div class="bp-power">🌱 Growth = the smallest of ${f(g.light, '☀️ light (power)')} ${f(g.water, '💧 water (Pump within 14 m)')} ${f(g.co2, '🌫 CO₂ (Habitat within 14 m)')} → <b>${g.coins} coin${g.coins === 1 ? '' : 's'} / 30 s</b></div>`;
  }

  /** ⚡ Power planner under the palette: what the spot in front of you has, in real watts. */
  private powerLine() {
    const def = this.selected, p = this.power;
    const watts = wattsOf({ type: def.id, mk: this.mkOf[mkTopicOf(def.id) ?? ''] ?? 1 }); // a new building gets my Mk II / III, as on the server
    if (!p) return '';
    const W = (n: number) => `${n} W`;
    if (def.needsPower) {
      const need = watts;
      const dayOk = p.day.spare >= need, nightOk = p.night.spare >= need;
      if (!p.day.n) return `<div class="bp-power bad">⚡ Needs ${W(need)} — no Solar Panel within 14 m here. Build one first!</div>`;
      return `<div class="bp-power"><span class="${dayOk ? 'good' : 'bad'}">☀️ day: ${p.day.n} panel${p.day.n > 1 ? 's' : ''} in range, ${W(p.day.spare)} spare − ${W(need)} = ${W(p.day.spare - need)} ${dayOk ? '✔' : '✘ not enough'}</span>` +
        `<span class="${nightOk ? 'good' : 'dim'}">🌙 night: ${p.night.n ? `${W(p.night.spare)} spare from batteries ${nightOk ? '✔' : '✘ off at night'}` : 'no battery — off at night'}</span></div>`;
    }
    if (def.id === 'solar' || def.id === 'battery') {
      const ph = def.id === 'solar' ? p.day : p.night, per = watts, what = def.id === 'solar' ? 'panel' : 'battery';
      const n = Math.ceil(ph.unpowered / per), q = Math.round((ph.unpowered / per) * 100) / 100;
      return `<div class="bp-power">⚡ One ${what} gives ${W(per)}${def.id === 'battery' ? ' at night' : ''}. ` + (ph.unpowered
        ? `Machines here without ${def.id === 'battery' ? 'night ' : ''}power need ${W(ph.unpowered)}: ${ph.unpowered} ÷ ${per} = ${q} → round up → <b>${n} ${what}${n > 1 ? (what === 'battery' ? ' (batteries)' : 's') : ''}</b>.</div>`
        : ph.supply ? `Every machine here already has ${def.id === 'battery' ? 'night ' : ''}power ✔</div>` : `No machines here yet — build them within 14 m.</div>`);
    }
    return '';
  }
}

let gearTex: THREE.CanvasTexture | null = null;
/** 🔧 the golden gear over a tuned building */
function gearTexture() {
  if (gearTex) return gearTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = 'rgba(255,210,90,0.25)'; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
  x.font = '84px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('⚙️', 64, 70);
  gearTex = new THREE.CanvasTexture(c); gearTex.colorSpace = THREE.SRGBColorSpace; gearTex.userData.shared = true;
  return gearTex;
}
