// ☠️ Monster Siege (tower defense) on a real server, sped up: warning, waves, monsters hit buildings, the result.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_SIEGE_FAST: '1', LEO_SIEGE_FIRST: '99999', LEO_SHIELD_FIRST: '99999' }); });
afterAll(async () => { await srv.stop(); });

describe('monster siege', () => {
  it('warns, sends waves that attack the base, and ends with a result', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.11.0.1' });
    await c.join('Keeper');
    await srv.admin('give Keeper 500');
    expect(await srv.admin('siege')).toMatch(/No team/);
    let x0 = 0, z0 = 0;
    find: for (let x = 30; x <= 80; x += 2) for (let z = -30; z <= 60; z += 2) {
      if ([0, 1, 2, 3, 4, 5].every(i => placementError('wall', x + i * 2.5, z, [], camps) === null)) { x0 = x; z0 = z; break find; }
    }
    const ids: number[] = [];
    for (let i = 0; i < 6; i++) {
      await c.walkTo(x0 + i * 2.5, z0 - 3);
      const r = await c.act(() => c.send({ t: 'build', m: 'wall', x: x0 + i * 2.5, z: z0, rot: 0 }), m => (m.t === 'mods' && m.add?.length === 1) || m.t === 'err');
      if (r.t === 'err') throw new Error(r.msg);
      ids.push(r.add[0][0]);
    }
    await c.walkTo(x0 + 6, z0 - 8);
    const warn = await c.act(() => srv.admin('siege'), m => m.t === 'siege' && m.state === 'warn');
    expect(warn.tag).toBe('FREE');
    expect(warn.next).toMatchObject({ mites: expect.any(Number), brutes: expect.any(Number) }); // 🔭 wave preview
    expect(warn.next.early).toBe(0);
    const on = await c.wait(m => m.t === 'siege' && m.state === 'on' && m.left > 0, 0, 8000);
    expect(on.wave).toBeGreaterThanOrEqual(1);
    // ⏩ can't call the next wave while monsters of this one are alive
    const e = await c.act(() => c.send({ t: 'siegeEarly' }), m => m.t === 'err');
    expect(e.msg).toMatch(/Zap the monsters|almost here/);
    // monsters reach the base and hit a wall
    await c.wait(m => m.t === 'mods' && m.add?.some((a: number[]) => ids.includes(a[0]) && a[7] < 100), 0, 15_000);
    const end = await c.wait(m => m.t === 'siege' && (m.state === 'won' || m.state === 'lost'), 0, 25_000);
    expect(end.text).toMatch(/siege|monsters/i);
    if (end.state === 'won') expect(end.stars).toBeGreaterThanOrEqual(1); else expect(end.stars).toBe(0);
    if (end.state === 'won') expect(c.msgs.some(m => m.t === 'gain' && m.what === 'SIEGE SURVIVED')).toBe(true);
    c.close();
  }, 90_000);
});
