// ⬆️ What Molly Stars and knowledge are for: Mk II / Mk III building upgrades and gear that needs the matching topic.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { computePower, maxHpOf, type Placed } from '../../shared/buildings';
import { gearBlocker, mkBlocker } from '../../shared/upgrades';
import { SHOP_POS } from '../../shared/config';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_BUILD_RATE: '100' }); });
afterAll(async () => { await srv.stop(); });

it('rules: gear level 2 needs the research, level 3 needs 50% mastery; Mk needs research, mastery and stars; Mk II panels give 1100 W', () => {
  const title = (t: string) => t;
  expect(gearBlocker('jetpack', 2, [], {}, title as any)).toMatch(/research "motion"/);
  expect(gearBlocker('jetpack', 2, ['motion'], {}, title as any)).toBeNull();
  expect(gearBlocker('jetpack', 3, ['motion'], { motion: 40 }, title as any)).toMatch(/50%/);
  expect(gearBlocker('jetpack', 3, ['motion'], { motion: 55 }, title as any)).toBeNull();
  expect(mkBlocker('power', 1, 99, [], 90)).toMatch(/Research/);
  expect(mkBlocker('power', 1, 99, ['power'], 30)).toMatch(/mastery/);
  expect(mkBlocker('power', 1, 5, ['power'], 60)).toMatch(/12 ⭐/);
  expect(mkBlocker('power', 1, 12, ['power'], 60)).toBeNull();
  expect(mkBlocker('power', 3, 99, ['power'], 99)).toMatch(/Mk III/);
  const mk = (id: number, type: string, x: number, extra: Partial<Placed> = {}): Placed => ({ id, type: type as any, x, z: 0, rot: 0, owner: 'a', ...extra });
  const g = computePower([mk(1, 'solar', 0, { mk: 2 }), mk(2, 'oxygen', 2, { mk: 3 })]);
  expect([...g.values()][0].supply).toBe(1100);
  expect([...g.values()][0].used).toBe(110);
  expect(maxHpOf({ type: 'wall', mk: 3 })).toBe(225);
});

it('buy Mk II with stars + mastery: your buildings get it, new ones too; gear upgrade blocked without the topic', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.32.0.1' });
  await c.join('Builder');
  await srv.admin('teach Builder power'); await srv.admin('give Builder 900');
  let s = { x: 0, z: 0 };
  find: for (let x = 40; x < 120; x += 2) for (let z = -40; z < 60; z += 2) if (placementError('solar', x, z, [], camps) === null && placementError('solar', x + 4, z, [], camps) === null) { s = { x, z }; break find; }
  await c.walkTo(s.x - 2, s.z - 2);
  const b1 = await c.act(() => c.send({ t: 'build', m: 'solar', x: s.x, z: s.z, rot: 0 }), m => m.t === 'mods' && m.add?.length === 1);
  const id1 = b1.add[0][0];
  const no = await c.act(() => c.send({ t: 'mk', topic: 'power' }), m => m.t === 'err');
  expect(no.msg).toMatch(/mastery/);
  await srv.admin('mastery Builder power 60'); await srv.admin('stars Builder 20');
  const up = await c.act(() => c.send({ t: 'mk', topic: 'power' }), m => m.t === 'mods' && m.add?.some((a: number[]) => a[0] === id1 && a[12] === 2));
  expect(up).toBeTruthy();
  const you = await c.wait(m => m.t === 'you' && m.you.learn.mk?.power === 2, 0, 3000);
  expect(you.you.learn.stars).toBe(8);
  const b2 = await c.act(() => c.send({ t: 'build', m: 'solar', x: s.x + 4, z: s.z, rot: 0 }), m => m.t === 'mods' && m.add?.length === 1 && m.add[0][0] !== id1);
  expect(b2.add[0][12]).toBe(2);
  // gear: buy a jet pack, level 2 needs Aim & Motion
  await srv.admin('give Builder 2000');
  await c.walkTo(SHOP_POS.x + 3, SHOP_POS.z + 3);
  await c.act(() => c.send({ t: 'buy', id: 'jetpack' }), m => m.t === 'you' && m.you.arts.jetpack === 1);
  const blocked = await c.act(() => c.send({ t: 'upgrade', id: 'jetpack' }), m => m.t === 'err');
  expect(blocked.msg).toMatch(/Aim & Motion/);
  c.close();
}, 60_000);
