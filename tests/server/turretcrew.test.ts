// 🔫 A Laser Turret zaps Void Raiders that come near it at night. Each hit used to cost the turret's OWNER friendship with the
// crew (−12 a hit, −10 a knock-out), so a child who built a turret became the raiders' enemy forever without zapping anyone.
// Also here: the raid alarm's grammar and the "no power" hint of a Mk III machine. The World runs in this process (fake timers).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { placementError, snap } from '../../shared/buildings';
import { nodeForModule } from '../../shared/learning/tech';
import { mulberry32 } from '../../shared/rng';
import { camps, groves } from '../../shared/world';

process.env.LEO_NO_BOTS = '1'; process.env.LEO_FREEZE_PHASE = '0.75'; // a quiet night

type W = import('../../server/room').World;
let w: W, db: import('../../server/store').Database, dir: string;
const got: any[] = [];
let p: import('../../server/room').Player;
const bx = groves[0].x, bz = groves[0].z;
const run = (secs: number) => { for (let i = 0; i < secs * 20; i++) w.tick(); };

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] });
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(5));
  const { Database, Store, WorldSave } = await import('../../server/store');
  const { World, newPlayer } = await import('../../server/room');
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-turret-'));
  const T = (type: string, dx: number, dz: number, id: number) => ({ id, type, x: bx + dx, z: bz + dz, rot: 0, owner: 'gunner' });
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules: [T('solar', 10, 0, 1), T('battery', 10, 4, 2), T('turret', 6, 0, 3), T('solar', 14, 0, 4)], nextId: 10, landed: false }));
  db = await Database.open(dir);
  w = new World(new Store(db), n => (p && n.toLowerCase() === 'gunner' ? p : undefined), new WorldSave(db));
  w.database = db;
  const sock = { readyState: 1, bufferedAmount: 0, send(s: string) { const m = JSON.parse(s); if (m.t !== 'snap') got.push(m); }, close() {} };
  const profile = { name: 'Gunner', salt: '', hash: '', coins: 500, vault: 0, arts: {}, mission: { i: 0, p: 0 }, biomes: [], friends: [0, 0, 0],
    look: { suit: 0, visor: 0 }, superCharge: 0, cd: { freeze: 0, cloak: 0, teleport: 0 }, stats: { coins: 0, zaps: 0, kos: 0, revives: 0, bots: 0 },
    learn: { level: -1, stars: 0, starsTotal: 0, nodes: [], know: {}, research: null }, createdAt: new Date().toISOString(), lastSeen: '' };
  p = newPlayer(30_000, sock as any, profile as any, '10.0.0.1');
  w.add(p); // on the plaza (safe: the raiders leave the player alone)
  run(1);
});
afterAll(() => { try { db.close(); } catch { /* closed */ } vi.useRealTimers(); vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

describe('a Laser Turret and the Void Raiders', () => {
  it('turret hits and knock-outs never cost the owner friendship; the owner\'s own zap still does', () => {
    const turret = w.save.data.modules.find(m => m.type === 'turret')!;
    expect(w.night).toBe(true);
    expect(turret.powered).toBe(true);
    const n = w.npcs.find(x => x.crew === 2)!;
    const hp0 = n.hp, m0 = got.length;
    for (let i = 0; i < 400 && n.alive; i++) { n.x = turret.x + 5; n.z = turret.z; w.tick(); } // held next to the turret
    expect(n.alive).toBe(false);
    expect(hp0).toBeGreaterThan(1);
    expect(p.profile.friends[2]).toBe(0); // was −12 × hits − 10
    const said = got.slice(m0).filter(m => m.t === 'sys').map(m => m.text).join('\n');
    expect(said).toMatch(/Gunner's Laser Turret knocked out/);
    expect(said).not.toMatch(/now your enemies/);
    // the owner zapping a raider is the owner's choice: that still costs friendship
    const o = w.npcs.find(x => x.crew === 2 && x.alive)!;
    w.hitNpc(o, p, 1, 0, 0);
    expect(p.profile.friends[2]).toBe(-12);
  });

  it('the raid alarm: "Void Raiders are attacking", "A monster is attacking"', () => {
    const solar = w.save.data.modules.find(m => m.type === 'solar')!, n = w.npcs.find(x => x.crew === 2)!;
    let m0 = got.length;
    w.damageModule(solar, 1, 'Void Raiders', undefined, n);
    expect(got.slice(m0).find(m => m.t === 'alarm').text).toBe('🚨 Void Raiders are attacking your Solar Panel!');
    run(9); m0 = got.length; // one alarm per 8 s
    w.damageModule(solar, 1, '☠️ A monster');
    expect(got.slice(m0).find(m => m.t === 'alarm').text).toBe('🚨 ☠️ A monster is attacking your Solar Panel!');
  });

  it('a Mk III Oxygen Generator far from any panel: the hint says 110 W, not 200 W', () => {
    p.profile.learn.mk = { oxygen: 3 } as any; p.profile.learn.nodes.push(nodeForModule('oxygen')!.id);
    const mods = w.save.data.modules;
    let spot: { x: number; z: number } | undefined;
    for (let r = 20; r < 70 && !spot; r += 2) for (let a = 0; a < 6.28 && !spot; a += 0.3) {
      const x = snap(bx + Math.cos(a) * r), z = snap(bz + Math.sin(a) * r);
      if (placementError('oxygen', x, z, mods, camps) === null && mods.every(m => Math.hypot(m.x - x, m.z - z) > 16)) spot = { x, z };
    }
    const { x, z } = spot!;
    p.x = x + 3; p.z = z; p.prevX = p.x; p.prevZ = p.z;
    const m0 = got.length;
    w.onBuild(p, 'oxygen', x, z, 0);
    const said = got.slice(m0).filter(m => m.t === 'sys' || m.t === 'err').map(m => m.text ?? m.msg).join('\n');
    expect(said).toMatch(/Oxygen Generator has no power: it needs 110 W, and no Solar Panel within 14 m has 110 W to spare/);
  });
});
