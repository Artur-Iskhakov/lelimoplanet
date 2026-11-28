// 🩺 Incident 28.11.2026: after ~4 days without a restart the live server ran 90% of its ticks late and the health check failed.
// Cause: loot dropped on the ground was never cleaned up. A turret next to a monster spawn kills the monster every time it
// respawns (also with nobody online), each kill drops coins, nobody picks them up, and every tick loops over all items
// (Zips and crews look for coins, refill counts them). ~2 000 items an hour → each tick slower until it no longer fit in 50 ms.
// These tests run the World in this process with fake timers and a seeded Math.random, so they are deterministic and fast.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../../shared/rng';
import { ItemKind } from '../../shared/protocol';

process.env.LEO_LOOT_TTL = '180'; // 3 minutes instead of 15, so 20 game minutes are enough to see the steady state

type W = import('../../server/room').World;
const LOOT_MAX = 600; // the default in server/world/common.ts
/** refill targets (150 coins, 10 crystals, 10 chests, 1 diamond, 2 zones × 26) + a few minutes of turret-farm loot */
const BOUND_ITEMS = 520;
let w: W, db: import('../../server/store').Database, dir: string;
let grove: { x: number; z: number };
/** Run the world for `secs` game seconds, the way server timers do: 20 ticks a second, refill every 2.5 s. */
let ticks = 0;
const run = (secs: number) => { for (let i = 1; i <= secs * 20; i++) { w.tick(); if (++ticks % 50 === 0) w.refill(); } };

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] }); // the real tick loop never runs
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(7));
  const { groves } = await import('../../shared/world');
  const { Database, Store, WorldSave } = await import('../../server/store');
  const { World } = await import('../../server/room');
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-uptime-'));
  grove = groves[0];
  // a small powered base with a laser turret 6 m from a Rocko grove (Rockos respawn there every 20 s)
  const T = (type: string, dx: number, dz: number, id: number) => ({ id, type, x: grove.x + dx, z: grove.z + dz, rot: 0, owner: 'lev' });
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules: [T('solar', 10, 0, 1), T('battery', 10, 4, 2), T('turret', 6, 0, 3), T('solar', 14, 0, 4)], nextId: 10, landed: false }));
  db = await Database.open(dir);
  w = new World(new Store(db), () => undefined, new WorldSave(db));
  w.database = db;
});
afterAll(() => { try { db.db.close(); } catch { /* closed */ } vi.useRealTimers(); vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

describe('a long uptime stays fast', () => {
  it('dropped loot does not pile up over game hours with nobody online (turret farm)', () => {
    expect(w.save.data.modules.find(m => m.type === 'turret')?.powered).toBe(true);
    run(600);
    const at10 = w.items.size;
    run(600);
    const at20 = w.items.size;
    // before the fix: 470 → 774 items and climbing ~2 000 an hour; after: flat (old coins vanish)
    expect(at20).toBeLessThan(at10 * 1.15);
    expect(at20).toBeLessThan(BOUND_ITEMS);
    expect(w.counts().lootCapped).toBeLessThanOrEqual(LOOT_MAX);
  }, 120_000);

  it("a knocked-out player's Bag and a Diamond survive the TTL and the cap of a full turret farm", () => {
    const bag = w.dropItem(ItemKind.Bag, { x: grove.x + 3, z: grove.z + 3 }, 42);
    const gem = w.dropItem(ItemKind.Diamond, { x: grove.x - 3, z: grove.z + 3 });
    const boss = w.dropItem(ItemKind.Coin, { x: grove.x + 4, z: grove.z - 3 }, 1, false, true); // boss loot
    run(300); // past LOOT_TTL (180 s in this test) while the turret keeps dropping coins
    expect(w.items.has(bag.id)).toBe(true);
    expect(w.items.has(gem.id)).toBe(true);
    expect(w.items.has(boss.id)).toBe(false); // boss coins still expire with the TTL, only the cap spares them
    const boss2 = w.dropItem(ItemKind.Coin, { x: grove.x + 4, z: grove.z - 3 }, 1, false, true);
    w.scatterCoins(grove.x, grove.z, 3000); // the cap is full
    w.refill();
    expect(w.items.has(bag.id)).toBe(true);
    expect(w.items.has(gem.id)).toBe(true);
    expect(w.items.has(boss2.id)).toBe(true);
    expect(w.counts().lootCapped).toBe(LOOT_MAX);
  }, 120_000);

  it('caps dropped coins and crystals when a lot falls at once (oldest first)', () => {
    const old = w.dropItem(ItemKind.Crystal, { x: grove.x, z: grove.z });
    w.scatterCoins(grove.x, grove.z, 3000);
    const newest = Math.max(...w.items.keys());
    w.refill();
    const c = w.counts();
    expect(c.lootCapped).toBe(LOOT_MAX);
    expect(w.items.has(old.id)).toBe(false); // the oldest goes first
    expect(w.items.has(newest)).toBe(true); // the newest drop survives
    expect(c.items).toBeLessThan(BOUND_ITEMS + LOOT_MAX);
  });

  it('many connect/disconnect cycles leave nothing behind', async () => {
    const { newPlayer } = await import('../../server/room');
    const ws = { readyState: 1, send() {}, close() {} } as unknown as import('ws').WebSocket;
    const prof = (n: number) => ({ name: `p${n}`, salt: '', hash: '', coins: 0, vault: 0, arts: {}, mission: { i: 0, p: 0 }, biomes: [], friends: [0, 0, 0],
      look: { suit: 0, visor: 0 }, superCharge: 0, cd: { freeze: 0, cloak: 0, teleport: 0 }, stats: { coins: 0, zaps: 0, kos: 0, revives: 0, bots: 0 },
      learn: { level: -1, stars: 0, starsTotal: 0, nodes: [], know: {}, research: null }, createdAt: new Date().toISOString(), lastSeen: '' });
    for (let i = 0; i < 500; i++) {
      const p = newPlayer(10_000 + i, ws, prof(i) as any, '10.0.0.1');
      w.add(p); run(0.5); w.remove(p);
    }
    const after = w.counts();
    expect(after.players).toBe(0);
    expect(after.lootCapped).toBeLessThanOrEqual(LOOT_MAX);
    expect(after.turretTimers).toBeLessThanOrEqual(1);
  }, 120_000);
});
