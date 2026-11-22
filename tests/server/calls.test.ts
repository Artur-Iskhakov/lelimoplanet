// 📻 Molly calls at the moment of need: a night blackout → a one-minute power task → help arrives.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.75', LEO_NO_BOTS: '1', LEO_TEST_REVEAL_ANSWERS: '1', LEO_CALL_CHECK: '1', LEO_BUILD_RATE: '100' }); });
afterAll(async () => { await srv.stop(); });

it('blackout at night → Molly calls → the right answer brings emergency power and coins for a Battery', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.34.0.1' });
  await c.join('Nightowl');
  await srv.admin('teach Nightowl all'); await srv.admin('give Nightowl 300');
  c.send({ t: 'learnLevel', level: 1 });
  let s = { x: 0, z: 0 };
  find: for (let x = 40; x < 120; x += 2) for (let z = -40; z < 60; z += 2) if (placementError('solar', x, z, [], camps) === null && placementError('oxygen', x + 3, z, [], camps) === null) { s = { x, z }; break find; }
  await c.walkTo(s.x - 2, s.z - 2);
  for (const [m, x] of [['solar', s.x], ['oxygen', s.x + 3]] as const) await c.act(() => c.send({ t: 'build', m, x, z: s.z, rot: 0 }), r => r.t === 'mods' && r.add?.length === 1);
  const call = await c.wait(m => m.t === 'call', 0, 15_000);
  expect(call.title).toMatch(/Blackout/);
  const task = await c.act(() => c.send({ t: 'callReply', id: call.id, accept: true }), m => m.t === 'task');
  expect(task.mode).toBe('call');
  expect(task.task.prompt).toMatch(/200 W/);
  const gain = await c.act(() => c.send({ t: 'answer', tid: task.task.tid, resp: task.task.answer, hint: false }), m => m.t === 'gain' && m.what === 'FOR A BATTERY');
  expect(gain.amount).toBe(35);
  c.close();
}, 40_000);

it('damage report: work out the repair bill → HQ pays half, once per damage', async () => {
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-calls-'));
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules: [
    { id: 1, type: 'wall', x: 60, z: 30, rot: 0, owner: 'fixer', hp: 60 }, { id: 2, type: 'habitat', x: 66, z: 30, rot: 0, owner: 'fixer', hp: 20 },
  ], nextId: 3, landed: false }));
  const s2 = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_TEST_REVEAL_ANSWERS: '1', LEO_CALL_CHECK: '1' }, dir);
  try {
    const c = await Client.open(s2.port, { 'cf-connecting-ip': '10.34.0.2' });
    await c.join('Fixer');
    c.send({ t: 'learnLevel', level: 1 });
    await c.walkTo(62, 26);
    const call = await c.wait(m => m.t === 'call', 0, 15_000);
    expect(call.title).toMatch(/Damage/);
    const task = await c.act(() => c.send({ t: 'callReply', id: call.id, accept: true }), m => m.t === 'task');
    expect(task.task.prompt).toMatch(/Wall \(price 5\) is 60% broken; Habitat Dome \(price 80\) is 75% broken/);
    const gain = await c.act(() => c.send({ t: 'answer', tid: task.task.tid, resp: task.task.answer, hint: false }), m => m.t === 'gain');
    expect(gain.amount).toBe(Math.floor(task.task.answer / 2));
    c.close();
  } finally { await s2.stop(); }
}, 40_000);
