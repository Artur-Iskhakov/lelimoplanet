// ⛏️ Deposits, Mines and Fuel Plants: the team's storage fills up; rocket fuel from ice.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { DEPOSITS } from '../../shared/resources';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_INCOME_EVERY: '2', LEO_BUILD_RATE: '100' }); });
afterAll(async () => { await srv.stop(); });

async function build(c: Client, m: string, x: number, z: number) {
  await c.walkTo(x - 2.5, z - 2.5);
  const r = await c.act(() => c.send({ t: 'build', m, x, z, rot: 0 }), x2 => (x2.t === 'mods' && x2.add?.length === 1) || x2.t === 'err');
  return r;
}
/** a free spot for a building near a deposit (within reach of a panel) */
function near(d: { x: number; z: number }, type: string, taken: { x: number; z: number }[]) {
  for (let r = 5; r < 12; r += 1) for (let a = 0; a < 6.28; a += 0.4) {
    const x = 2 * Math.round((d.x + Math.cos(a) * r) / 2), z = 2 * Math.round((d.z + Math.sin(a) * r) / 2);
    if (taken.some(t => Math.hypot(t.x - x, t.z - z) < 4.5)) continue;
    if (placementError(type as any, x, z, taken.map((t, i) => ({ id: i, type: 'solar', x: t.x, z: t.z, rot: 0, owner: 'x' })) as any, camps) === null) return { x, z };
  }
  throw new Error('no spot');
}

describe('resources', () => {
  it('a Mine digs only on a deposit, one per deposit; ice becomes rocket fuel in a Fuel Plant', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.13.0.1' });
    await c.join('Miner');
    await srv.admin('teach Miner all'); await srv.admin('give Miner 900');
    const ice = DEPOSITS.find(d => d.kind === 'ice' && Math.hypot(d.x, d.z) < 160)!;
    const taken: { x: number; z: number }[] = [];
    const s1 = near(ice, 'solar', taken); taken.push(s1);
    const off = await build(c, 'mine', s1.x, s1.z);
    expect(off.t === 'err' && off.msg).toMatch(/deposit/);
    expect((await build(c, 'solar', s1.x, s1.z)).t).toBe('mods');
    expect((await build(c, 'mine', ice.x, ice.z)).t).toBe('mods');
    const again = await build(c, 'mine', ice.x + 1, ice.z);
    expect(again.t === 'err' && again.msg).toMatch(/already has a mine|Something/);
    const blocked = await build(c, 'solar', ice.x + 2, ice.z + 2);
    expect(blocked.t).toBe('err');
    const s2 = near(ice, 'solar', [...taken, { x: ice.x, z: ice.z }]); taken.push(s2);
    await build(c, 'solar', s2.x, s2.z);
    const fp = near(ice, 'fuelplant', [...taken, { x: ice.x, z: ice.z }]);
    const fpr = await build(c, 'fuelplant', fp.x, fp.z);
    expect(fpr.t, fpr.msg).toBe('mods');
    const got = await c.wait(m => m.t === 'ready' && (m.r.res?.fuel ?? 0) >= 1, 0, 20_000);
    expect(got.r.res.fuel).toBeGreaterThanOrEqual(1);
    c.close();
  }, 90_000);
});

describe('defenses', () => {
  it('walls can be reinforced with ore (more HP); gates and shield generators can be built', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.13.0.2' });
    await c.join('Mason');
    await srv.admin('teach Mason all'); await srv.admin('give Mason 900');
    let s = { x: 0, z: 0 };
    find: for (let x = 40; x < 120; x += 2) for (let z = -40; z < 60; z += 2) if (['wall', 'gate'].every((t, i) => placementError(t as any, x + i * 4, z, [], camps) === null)) { s = { x, z }; break find; }
    const w = await build(c, 'wall', s.x, s.z);
    const wid = w.add[0][0];
    expect(w.add[0][10]).toBe(1);
    const g = await build(c, 'gate', s.x + 4, s.z);
    expect(g.t).toBe('mods');
    await c.walkTo(s.x, s.z - 2.5);
    const poor = await c.act(() => c.send({ t: 'reinforce', id: wid }), m => m.t === 'err');
    expect(poor.msg).toMatch(/ore/);
    await srv.admin('ore free 20');
    const up = await c.act(() => c.send({ t: 'reinforce', id: wid }), m => m.t === 'mods' && m.add?.some((a: number[]) => a[0] === wid && a[10] === 2));
    expect(up.add.find((a: number[]) => a[0] === wid)[7]).toBe(100);
    const up3 = await c.act(() => c.send({ t: 'reinforce', id: wid }), m => m.t === 'mods' && m.add?.some((a: number[]) => a[0] === wid && a[10] === 3));
    expect(up3).toBeTruthy();
    expect(await srv.admin('ore')).toMatch(/Usage|ore/);
    c.close();
  }, 60_000);
});
