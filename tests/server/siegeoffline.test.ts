// ☠️ Monster Siege and reloads: helpers are remembered by name (a reload keeps the prize), and a siege never wrecks a base
// whose defenders are all offline — it waits a little, then the monsters leave.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { BotKind } from '../../shared/protocol';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer, keeper: Client, helper: Client, x0 = 0, z0 = 0;
const walls: number[] = [];
const open = async (name: string, ip: string) => { const c = await Client.open(srv.port, { 'cf-connecting-ip': ip }); expect((await c.join(name)).t).toBe('welcome'); return c; };
const tp = (c: Client, name: string, x: number, z: number) => c.act(() => srv.admin(`tp ${name} ${x} ${z}`), m => m.t === 'tp');
const SIEGE = [BotKind.Mite, BotKind.Brute, BotKind.Queen] as number[];
/** Lowest health (%) this client was told about, for the base's walls, since message `since`. */
const lowest = (c: Client, since = 0) => Math.min(100, ...c.msgs.slice(since).filter(m => m.t === 'mods').flatMap(m => m.add ?? []).filter((a: number[]) => walls.includes(a[0])).map((a: number[]) => a[7]));

beforeAll(async () => {
  srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_SIEGE_FAST: '1', LEO_SIEGE_FIRST: '99999', LEO_SHIELD_FIRST: '99999', LEO_BUILD_RATE: '1000' });
  // Keeper's clan [KEEP] owns the base; Helper has no clan (not a defender of that base until they zap a monster)
  keeper = await open('Keeper', '10.12.0.1'); helper = await open('Helper', '10.12.0.2');
  await srv.admin('give Keeper 500');
  await keeper.act(() => keeper.send({ t: 'clan', act: 'create', name: 'Keepers', tag: 'KEEP', color: 2 }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === 'KEEP'));
  find: for (let x = 30; x <= 80; x += 2) for (let z = -30; z <= 60; z += 2) {
    if ([0, 1, 2, 3, 4, 5].every(i => placementError('wall', x + i * 2.5, z, [], camps) === null)) { x0 = x; z0 = z; break find; }
  }
  for (let i = 0; i < 6; i++) {
    await tp(keeper, 'Keeper', x0 + i * 2.5, z0 - 3);
    const r = await keeper.act(() => keeper.send({ t: 'build', m: 'wall', x: x0 + i * 2.5, z: z0, rot: 0 }), m => (m.t === 'mods' && m.add?.length === 1) || m.t === 'err');
    if (r.t === 'err') throw new Error(r.msg);
    walls.push(r.add[0][0]);
  }
}, 60_000);
afterAll(async () => { await srv.stop(); });

describe('monster siege and reloads', () => {
  it('a helper who zapped a siege monster and then reloaded still gets the prize', async () => {
    await tp(helper, 'Helper', x0 + 6, z0 - 6);
    await helper.act(() => srv.admin('siege KEEP'), m => m.t === 'siege' && m.state === 'on' && m.left > 0, 15_000);
    // zap the nearest siege monster until one of them is hurt
    let hit = false;
    for (const end = Date.now() + 20_000; !hit && Date.now() < end;) {
      const snap = await helper.next('snap'), bots = (snap.b as number[][]).filter(b => SIEGE.includes(b[1]));
      hit = bots.some(b => b[6] < b[7]);
      const b = bots.sort((p, q) => Math.hypot(p[2] - helper.pos.x, p[4] - helper.pos.z) - Math.hypot(q[2] - helper.pos.x, q[4] - helper.pos.z))[0];
      if (!hit && b) { helper.send({ t: 'zap', yaw: Math.atan2(b[2] - helper.pos.x, b[4] - helper.pos.z) }); await helper.ticks(10); }
    }
    expect(hit).toBe(true);
    helper.close(); // "reload": a new connection, the same name
    helper = await open('Helper', '10.12.0.2');
    const end = await helper.wait(m => m.t === 'siege' && (m.state === 'won' || m.state === 'lost'), 0, 30_000);
    await helper.wait(m => m.t === 'gain' && (end.state === 'won' ? m.what === 'SIEGE SURVIVED' : m.what === 'BRAVE DEFENDER'));
    if (end.state === 'won') expect(end.text).toMatch(/2 defenders get \+/);
  }, 90_000);

  it('the last defender goes offline: no hits on the base, the monsters leave after a short wait', async () => {
    const i0 = helper.mark(), hp = lowest(helper);
    await helper.act(() => srv.admin('siege KEEP'), m => m.t === 'siege' && m.state === 'warn');
    keeper.close(); // in the warning time, before the first wave
    const end = await helper.wait(m => m.t === 'siege' && ['over', 'won', 'lost'].includes(m.state), i0, 30_000);
    expect(end.state).toBe('over');
    expect(end.text).toMatch(/nobody was home/);
    expect(helper.msgs.slice(i0).some(m => m.t === 'gain')).toBe(false);
    expect(lowest(helper, i0)).toBeGreaterThanOrEqual(hp); // no building was hit
  }, 60_000);

  it('the defender comes back in time: the siege goes on and ends with a result', async () => {
    keeper = await open('Keeper', '10.12.0.1');
    await tp(keeper, 'Keeper', x0 + 6, z0 - 8);
    await keeper.act(() => srv.admin('siege KEEP'), m => m.t === 'siege' && m.state === 'warn');
    keeper.close();
    keeper = await open('Keeper', '10.12.0.1'); // a reload
    const end = await keeper.wait(m => m.t === 'siege' && ['over', 'won', 'lost'].includes(m.state), 0, 40_000);
    expect(end.state).not.toBe('over');
    if (end.state === 'won') { expect(end.text).toMatch(/1 defender gets \+/); expect(keeper.msgs.some(m => m.t === 'gain' && m.what === 'SIEGE SURVIVED')).toBe(true); }
  }, 90_000);

  it('the defender leaves but a friend is fighting at the base: the siege is not called off', async () => {
    for (let i = 0; i < walls.length; i++) { // the sieges above broke walls: a siege needs a standing base
      await tp(keeper, 'Keeper', x0 + i * 2.5, z0 - 3);
      for (let k = 0; k < 8; k++) { keeper.send({ t: 'repair', id: walls[i] }); await keeper.ticks(8); }
    }
    await tp(helper, 'Helper', x0 + 6, z0 - 6);
    const i0 = helper.mark();
    await helper.act(() => srv.admin('siege KEEP'), m => m.t === 'siege' && m.state === 'on' && m.left > 0, 15_000);
    let hit = false;
    for (const end = Date.now() + 20_000; !hit && Date.now() < end;) {
      const snap = await helper.next('snap'), bots = (snap.b as number[][]).filter(b => SIEGE.includes(b[1]));
      hit = bots.some(b => b[6] < b[7]);
      const b = bots.sort((p, q) => Math.hypot(p[2] - helper.pos.x, p[4] - helper.pos.z) - Math.hypot(q[2] - helper.pos.x, q[4] - helper.pos.z))[0];
      if (!hit && b) { helper.send({ t: 'zap', yaw: Math.atan2(b[2] - helper.pos.x, b[4] - helper.pos.z) }); await helper.ticks(10); }
    }
    expect(hit).toBe(true);
    keeper.close();
    const end = await helper.wait(m => m.t === 'siege' && ['over', 'won', 'lost'].includes(m.state), i0, 40_000);
    expect(end.state).not.toBe('over');
  }, 90_000);
});
