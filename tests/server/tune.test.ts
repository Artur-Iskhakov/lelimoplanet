// 🔧 Tuning: a task from the real numbers of your base; right → +25% for 30 minutes.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { SHOP_POS } from '../../shared/config';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_TEST_REVEAL_ANSWERS: '1', LEO_BUILD_RATE: '100' }); });
afterAll(async () => { await srv.stop(); });

it('tune a solar panel with the real watts of the base', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.31.0.1' });
  await c.join('Engineer');
  await srv.admin('teach Engineer all'); await srv.admin('give Engineer 500');
  c.send({ t: 'learnLevel', level: 1 });
  let s = { x: 0, z: 0 };
  find: for (let x = 40; x < 120; x += 2) for (let z = -40; z < 60; z += 2) if (placementError('solar', x, z, [], camps) === null && placementError('oxygen', x + 3, z, [], camps) === null && placementError('pump', x, z + 3, [], camps) === null) { s = { x, z }; break find; }
  await c.walkTo(s.x - 2, s.z - 2);
  const build = async (m: string, x: number, z: number) => (await c.act(() => c.send({ t: 'build', m, x, z, rot: 0 }), r => (r.t === 'mods' && r.add?.length === 1) || r.t === 'err')).add[0][0];
  const solar = await build('solar', s.x, s.z);
  await build('oxygen', s.x + 3, s.z);
  const task = await c.act(() => c.send({ t: 'tune', id: solar }), m => m.t === 'task' || m.t === 'err');
  expect(task.t, task.msg).toBe('task');
  expect(task.mode).toBe('tune');
  expect(task.task.prompt).toMatch(/200 W/);
  const tuned = await c.act(() => c.send({ t: 'answer', tid: task.task.tid, resp: task.task.answer, hint: false }), m => m.t === 'mods' && m.add?.some((a: number[]) => a[0] === solar && a[11] === 1));
  expect(tuned).toBeTruthy();
  const again = await c.act(() => c.send({ t: 'tune', id: solar }), m => m.t === 'err');
  expect(again.msg).toMatch(/Already tuned/);
  c.close();
}, 40_000);

it('tune your Speed Boots: a task from their real speed; right → tuned for 30 minutes', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.31.0.2' });
  await c.join('Runner');
  await srv.admin('give Runner 200');
  c.send({ t: 'learnLevel', level: 1 });
  await c.walkTo(SHOP_POS.x + 1, SHOP_POS.z + 2);
  await c.act(() => c.send({ t: 'buy', id: 'boots' }), m => m.t === 'you' && m.you.arts.boots === 1);
  const task = await c.act(() => c.send({ t: 'gearTune', id: 'boots' }), m => m.t === 'task' || m.t === 'err');
  expect(task.t, task.msg).toBe('task');
  expect(task.task.prompt).toMatch(/walk 8\.8 m every second/); // 7 m/s × 1.25 (boots level 1)
  expect(task.task.prompt).not.toMatch(/Your base/); // Runner has not built anything
  const y = await c.act(() => c.send({ t: 'answer', tid: task.task.tid, resp: task.task.answer, hint: false }), m => m.t === 'you' && (m.you.gearTuned?.boots ?? 0) > 0);
  expect(y.you.gearTuned.boots).toBeGreaterThan(1700);
  c.close();
}, 30_000);
