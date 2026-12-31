// Covers world systems: events (meteor, eruption, boss), building + power, combat and bots.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, sleep, startServer, type TestServer } from '../helpers';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';

/** A flat spot where a panel and 4 machines around it can be built (and far from other tests' buildings). */
function findGridSpot(avoid: { x: number; z: number }[]) {
  for (let x = 30; x <= 80; x += 2) for (let z = -40; z <= 40; z += 2) {
    if (avoid.some(a => Math.hypot(a.x - x, a.z - z) < 16)) continue;
    const spots = [[x, z], [x + 4, z], [x - 4, z], [x, z + 4], [x, z - 4]];
    if (spots.every(([sx, sz]) => placementError('greenhouse', sx, sz, [], camps) === null)) return { x, z };
  }
  throw new Error('no flat spot');
}

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FIRST_METEOR: '2', LEO_ERUPT_AT: '3', LEO_BOSS_AT: '4' }); });
afterAll(async () => { await srv.stop(); });

describe('world', () => {
  it('meteor, eruption and the boss arrive', async () => {
    const c = await Client.open(srv.port);
    await c.join('Watcher');
    await c.wait(m => m.t === 'meteor', 0, 8000);
    await c.wait(m => m.t === 'erupt', 0, 8000);
    await c.wait(m => m.t === 'boss' && m.state === 'incoming', 0, 8000);
    const arrived = await c.wait(m => m.t === 'boss' && m.state === 'arrived', 0, 20000);
    expect(arrived.hp).toBe(120); // one player: a smaller boss (first-hour spec A4)
    const snap = await c.next('snap');
    expect(snap.b.some((b: number[]) => b[1] === 6 && b[8] === 1)).toBe(true); // Overlord alive in snapshots
    c.close();
  }, 40_000);

  it('build a powered oxygen generator and fill readiness', async () => {
    const c = await Client.open(srv.port);
    await c.join('Builder');
    await c.act(() => srv.admin('give Builder 500'), m => m.t === 'you' && m.you.vault === 500);
    await c.act(() => srv.admin('teach Builder oxygen'), m => m.t === 'you' && m.you.learn.nodes.includes('oxygen'));
    // find flat buildable ground east of the plaza
    await c.walkTo(36, 4);
    const r1 = await c.act(() => c.send({ t: 'build', m: 'solar', x: 40, z: 4, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    if (r1.t === 'err') throw new Error('solar: ' + r1.msg);
    const r2 = await c.act(() => c.send({ t: 'build', m: 'oxygen', x: 44, z: 4, rot: 0 }), m => (m.t === 'mods' && m.add?.some((x: number[]) => x[1] === 1)) || m.t === 'err');
    if (r2.t === 'err') throw new Error('oxygen: ' + r2.msg);
    const ready = await c.wait(m => m.t === 'ready' && m.r.total >= 5, 0, 5000);
    expect(ready.r.parts[0]).toBe(5);
    expect(await srv.admin('buildings builder')).toMatch(/solar/);
    c.close();
  });

  it('mission "Smart Grid": 4 machines on ONE 900 W panel (state mission)', async () => {
    const c = await Client.open(srv.port);
    await c.join('Gridder');
    await c.act(() => srv.admin('give Gridder 600'), m => m.t === 'you' && m.you.vault === 600);
    await c.act(() => srv.admin('teach Gridder oxygen'), m => m.t === 'you' && m.you.learn.nodes.includes('oxygen'));
    expect(await srv.admin('mission Gridder m18a')).toMatch(/Smart Grid/);
    const { x, z } = findGridSpot([{ x: 42, z: 4 }]);
    await c.walkTo(x - 6, z);
    const build = async (m: string, bx: number, bz: number) => {
      const r = await c.act(() => c.send({ t: 'build', m, x: bx, z: bz, rot: 0 }), q => q.t === 'mods' || q.t === 'err');
      if (r.t === 'err') throw new Error(`${m} at ${bx},${bz}: ${r.msg}`);
    };
    await build('solar', x, z);
    for (const [bx, bz] of [[x + 4, z], [x - 4, z], [x, z + 4]]) await build('oxygen', bx, bz);
    await c.wait(m => m.t === 'you' && m.you.mission.prog === 3, 0, 5000); // measured: 3 machines on the best panel
    const done = await c.act(() => build('oxygen', x, z - 4), m => m.t === 'radio');
    expect(done.done).toMatch(/Smart Grid complete/);
    expect(done.title).toBe('Night Shift');
    c.close();
  }, 40_000);

  it('zapping hits bots and charges the super', async () => {
    const c = await Client.open(srv.port);
    await c.join('Zapper');
    const snap = await c.next('snap');
    // Far monsters send a position only in every second snapshot (`k` = "still there, no news"), so keep the last one we saw.
    const gloops = new Map<number, number[]>();
    const see = (m: { b: number[][]; k?: number[] }) => {
      const here = new Set([...m.b.map(b => b[0]), ...(m.k ?? [])]);
      for (const id of gloops.keys()) if (!here.has(id)) gloops.delete(id);
      for (const b of m.b) if (b[1] === 0) { if (b[8] === 1) gloops.set(b[0], b); else gloops.delete(b[0]); }
    };
    const dist = (b: number[]) => Math.hypot(b[2] - c.pos.x, b[4] - c.pos.z);
    see(snap);
    expect(gloops.size).toBeGreaterThan(0);
    let hit = false;
    for (let i = 0; i < 30 && !hit; i++) {
      see(await c.next('snap'));
      const b = [...gloops.values()].sort((p, q) => dist(p) - dist(q))[0]; if (!b) continue;
      const d = dist(b);
      if (d > 8) { await c.walkTo(b[2] - (b[2] - c.pos.x) / d * 6, b[4] - (b[4] - c.pos.z) / d * 6, 0.6, 50, 20); continue; }
      const z = await c.act(() => c.send({ t: 'zap', yaw: Math.atan2(b[2] - c.pos.x, b[4] - c.pos.z) }), m => m.t === 'zap' && m.id === c.welcome.id);
      hit = z.hit; await sleep(500);
    }
    expect(hit).toBe(true);
    await sleep(300);
    expect(c.you.superCharge).toBeGreaterThan(0);
    c.close();
  }, 40_000);
});
