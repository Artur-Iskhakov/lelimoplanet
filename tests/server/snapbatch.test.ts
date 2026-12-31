// 📡 Far monsters get a position in every other snapshot. The server used to pick the half by TICK parity; when it was
// behind it ran two ticks per snapshot (a catch-up batch), the parity stopped changing, and half the far monsters (and the
// far crew astronauts) never got a new position. Now it alternates per snapshot sent to each player.
// The World runs in this process with fake timers and a seeded Math.random (deterministic; this was a 1-in-5 flake of snapshots.test.ts).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { mulberry32 } from '../../shared/rng';

type W = import('../../server/room').World;
type Snap = { t: string; b: number[][]; k?: number[]; n: unknown[][] };
let w: W, db: import('../../server/store').Database, dir: string, newPlayer: typeof import('../../server/room').newPlayer;

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] }); // the real tick loop never runs
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(11));
  const { Database, Store, WorldSave } = await import('../../server/store');
  const room = await import('../../server/room');
  newPlayer = room.newPlayer;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-snap-'));
  db = await Database.open(dir);
  w = new room.World(new Store(db), () => undefined, new WorldSave(db));
  w.database = db;
});
afterAll(() => { try { db.close(); } catch { /* closed */ } vi.useRealTimers(); vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

let nextId = 20_000;
function join(name: string) {
  const got: any[] = [], sock = { readyState: 1, bufferedAmount: 0, send(s: string) { got.push(JSON.parse(s)); }, close() {} };
  const profile = { name, salt: '', hash: '', coins: 0, vault: 0, arts: {}, mission: { i: 0, p: 0 }, biomes: [], friends: [0, 0, 0],
    look: { suit: 0, visor: 0 }, superCharge: 0, cd: { freeze: 0, cloak: 0, teleport: 0 }, stats: { coins: 0, zaps: 0, kos: 0, revives: 0, bots: 0 },
    learn: { level: -1, stars: 0, starsTotal: 0, nodes: [], know: {}, research: null }, createdAt: new Date().toISOString(), lastSeen: '' };
  const p = newPlayer(nextId++, sock as any, profile as any, '10.0.0.1');
  w.add(p);
  return { p, sock, got, snaps: () => got.filter(m => m.t === 'snap') as Snap[] };
}
/** One timer call of a server that is behind: `n` ticks, one snapshot (the last tick), as in World.start(). */
const batch = (n: number) => { for (let i = 1; i <= n; i++) { w.skipSnap = i < n; w.tick(); } w.skipSnap = false; };
/** Far monsters listed without a position although the snapshot before had none for them either. */
function starved(snaps: Snap[]) {
  let kept = 0;
  const bad = new Set<number>();
  for (let i = 1; i < snaps.length; i++) {
    const a = snaps[i - 1], b = snaps[i];
    for (const id of b.k ?? []) { kept++; if (a.k?.includes(id)) bad.add(id); }
  }
  return { kept, bad: [...bad] };
}

describe('snapshots when the server or a connection is behind', () => {
  it('catch-up batches of 2 ticks: every far monster still gets a position every other snapshot, far crew once a second', () => {
    const c = join('Batcha');
    w.nextBossAt = Infinity; w.nextMeteorAt = Infinity;
    for (let i = 0; i < 60; i++) batch(2); // 6 game seconds, 60 snapshots, all on ticks of the same parity
    const snaps = c.snaps();
    expect(snaps.length).toBe(60);
    const r = starved(snaps);
    expect(r.kept).toBeGreaterThan(50);
    expect(r.bad).toEqual([]);
    // every crew astronaut (also the far ones) at least once in any 1.5 s (15 snapshots here)
    for (let i = 0; i + 15 <= snaps.length; i += 15) expect(new Set(snaps.slice(i, i + 15).flatMap(s => s.n.map(n => n[0]))).size).toBe(w.npcs.length);
    w.remove(c.p);
  });

  it('a busy connection that gets every other snapshot is not starved either', () => {
    const c = join('Slowpoke');
    for (let i = 0; i < 80; i++) { c.sock.bufferedAmount = i & 1 ? 1e9 : 0; batch(1); }
    const snaps = c.snaps();
    expect(snaps.length).toBe(40);
    const r = starved(snaps);
    expect(r.kept).toBeGreaterThan(30);
    expect(r.bad).toEqual([]);
    w.remove(c.p);
  });

  it('a player who joins during the boss warning is told about the meteor', () => {
    const a = join('Earlybird');
    a.p.profile.mission = { i: 12, p: 0 }; // not a new scout: the boss does not come while only new scouts are online
    w.nextBossAt = 0;
    batch(1);
    const first = a.got.find(m => m.t === 'boss');
    expect(first).toMatchObject({ state: 'incoming', eta: 12 });
    for (let i = 0; i < 100; i++) batch(1); // 5 s of the 12 s warning
    const b = join('Latecomer');
    const told = b.got.find(m => m.t === 'boss');
    expect(told).toMatchObject({ state: 'incoming', x: first.x, z: first.z });
    expect(told.eta).toBeGreaterThan(6.5); expect(told.eta).toBeLessThan(7.5);
    for (let i = 0; i < 160; i++) batch(1); // the Overlord has landed: a new player sees it in the snapshots, no second meteor
    const d = join('Toolate');
    expect(d.got.some(m => m.t === 'boss')).toBe(false);
    for (const x of [a, b, d]) w.remove(x.p);
  });
});
