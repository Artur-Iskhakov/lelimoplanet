// 🔧 Tuning an Oxygen Generator asks about the Oxygen stage of the team's REAL rocket level (not always 25 points).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { rocketLevel } from '../../shared/levels';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_TEST_REVEAL_ANSWERS: '1', LEO_BUILD_RATE: '100' }); });
afterAll(async () => { await srv.stop(); });

it('the oxygen tuning task uses the Oxygen stage goal of the team\'s rocket level', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.32.0.1' });
  await c.join('Oxy');
  await srv.admin('teach Oxy all'); await srv.admin('give Oxy 500');
  c.send({ t: 'learnLevel', level: 1 });
  let s = { x: 0, z: 0 };
  find: for (let x = 40; x < 120; x += 2) for (let z = -40; z < 60; z += 2) if (placementError('solar', x, z, [], camps) === null && placementError('oxygen', x + 3, z, [], camps) === null && placementError('battery', x, z + 3, [], camps) === null) { s = { x, z }; break find; }
  await c.walkTo(s.x - 2, s.z - 2);
  const build = async (m: string, x: number, z: number) => (await c.act(() => c.send({ t: 'build', m, x, z, rot: 0 }), r => (r.t === 'mods' && r.add?.length === 1) || r.t === 'err')).add[0][0];
  await build('solar', s.x, s.z);
  const oxy = await build('oxygen', s.x + 3, s.z);
  const ask = async () => { const task = await c.act(() => c.send({ t: 'tune', id: oxy }), m => m.t === 'task' || m.t === 'err'); expect(task.t, task.msg).toBe('task'); return task.task; };
  await srv.admin('level free 1');
  let task = await ask();
  expect(task.prompt).toContain(`full at ${rocketLevel(1).oxygenPoints} points`);
  expect(task.answer).toBe((rocketLevel(1).oxygenPoints - 5) / 5); // one working generator = 5 points
  // 🌙 level 3: machines count only if they also run at night. A generator on a Solar Panel alone gives 0 points on the HUD,
  // so the task must say 0 too (it used to count it: "1 working (5 points)", one generator too few)
  await srv.admin('level free 3');
  const goal = rocketLevel(3).oxygenPoints;
  const ready = () => c.msgs.filter(m => m.t === 'ready').at(-1)?.r ?? c.welcome.ready;
  task = await ask();
  expect(task.prompt).toContain(`full at ${goal} points`);
  expect(task.prompt).toContain('0 working (day AND night) (0 points)');
  expect(task.answer).toBe(goal / 5);
  expect(ready().parts[0]).toBe(0); // the HUD agrees
  await c.act(() => c.send({ t: 'answer', tid: task.tid, resp: -1, hint: false }), m => m.t === 'result'); await c.act(() => c.send({ t: 'answer', tid: task.tid, resp: -1, hint: false }), m => m.t === 'result'); // close the task
  // with a Battery the generator runs at night too: now it counts
  await build('battery', s.x, s.z + 3);
  task = await ask();
  expect(task.prompt).toContain('1 working (day AND night) (5 points)');
  expect(task.answer).toBe((goal - 5) / 5);
  expect(rocketLevel(3).oxygenPoints).toBe(55);
  c.close();
}, 40_000);
