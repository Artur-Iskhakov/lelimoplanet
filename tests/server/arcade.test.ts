// ⚡ Molly Arcade: a race only in the Lab, answers checked on the server, spam ignored, a win pays stars (3 times a day).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { LAB_POS } from '../../shared/config';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

it('race: only in the Molly Institute; right answers count, spam is ignored; winning pays stars and sets a best', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.42.0.1' }); await c.join('Racer');
  const no = await c.act(() => c.send({ t: 'arcade', act: 'start' }), m => m.t === 'err');
  expect(no.msg).toMatch(/Math & Engineering Lab of the Molly Institute/);
  await c.walkTo(LAB_POS.x + 2, LAB_POS.z + 2);
  await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'you' && m.you.studying);
  await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
  const stars0 = c.you.learn.stars;
  let q = await c.act(() => c.send({ t: 'arcade', act: 'start' }), m => m.t === 'arcade' && m.state === 'q');
  expect(q.secsLeft).toBe(60); expect(q.molly).toBe(8); // first race: Molly gets 8 (7 + 1)
  // a wrong answer, then a burst of spam (ignored: too fast)
  q = await c.act(() => c.send({ t: 'arcade', act: 'answer', a: q.ans + 1 }), m => m.t === 'arcade' && m.i === 1);
  expect(q.last).toEqual({ ok: false, answer: expect.any(Number) });
  for (let k = 0; k < 5; k++) c.send({ t: 'arcade', act: 'answer', a: 0 });
  await sleep(300);
  expect(c.msgs.filter(m => m.t === 'arcade' && m.i === 2).length).toBeLessThanOrEqual(1);
  // early "end" is ignored
  c.send({ t: 'arcade', act: 'end' }); await sleep(200);
  expect(c.msgs.some(m => m.t === 'arcade' && m.state === 'done')).toBe(false);
  // answer right until all 40 questions are used up → the race ends at once
  let last: any = c.msgs.filter(m => m.t === 'arcade').at(-1);
  while (last.state === 'q') {
    await sleep(330);
    last = await c.act(() => c.send({ t: 'arcade', act: 'answer', a: last.ans }), m => m.t === 'arcade' && (m.state === 'done' || m.i === last.i + 1), 4000);
  }
  expect(last.win).toBe(true); expect(last.stars).toBe(2); expect(last.newBest).toBe(true);
  expect(last.right).toBeGreaterThanOrEqual(38);
  expect(last.top[0]).toMatchObject({ name: 'Racer' });
  await c.wait(m => m.t === 'you' && m.you.learn.stars === stars0 + 2, 0, 3000);
  // next race: Molly is one better than my best
  const q2 = await c.act(() => c.send({ t: 'arcade', act: 'start' }), m => m.t === 'arcade' && m.state === 'q' && m.i === 0 && m.molly !== 8);
  expect(q2.molly).toBe(30); // capped
  // leaving the Lab cancels the race
  c.send({ t: 'study', open: false }); await sleep(200);
  c.send({ t: 'arcade', act: 'answer', a: q2.ans }); await sleep(400);
  expect(c.msgs.some(m => m.t === 'arcade' && m.i === 1 && m.molly === 30)).toBe(false);
  c.close();
}, 60_000);
