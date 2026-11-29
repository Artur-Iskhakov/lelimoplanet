// ⚡ Molly Arcade: a race only in the Lab, answers checked on the server, spam ignored, a win pays stars (3 times a day).
// Timing: the server measures the 0.25 s gap between answers in GAME time (World.time, +0.05 s per tick), not wall-clock
// time. On a busy computer the ticks run late, so a fixed client sleep can be less than 0.25 s of game time and a real answer
// is dropped as spam (flaky in a full local run, 2026-11-28). So this test never sleeps: it waits for server ticks before an
// answer, flush()es before checking that something did NOT happen, and moves with the host's tp (a long walk sends ~20
// messages a second and, after a stall, can trip the 60-messages-a-second flood guard).
import { afterAll, beforeAll, expect, it } from 'vitest';
import { ARCADE_QUESTIONS } from '../../shared/arcade';
import { LAB_POS, TICK_HZ } from '../../shared/config';
import { Client, startServer, type TestServer } from '../helpers';

const MIN_GAP = 0.25; // server/world/arcade.ts
const GAP_TICKS = Math.ceil(MIN_GAP * TICK_HZ) + 1; // 6 ticks = 0.30 s of game time: safely past the gap

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

it('race: only in the Molly Institute; right answers count, spam is ignored; winning pays stars and sets a best', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.42.0.1' }); await c.join('Racer');
  const isArcade = (m: { t: string }) => m.t === 'arcade';
  const no = await c.act(() => c.send({ t: 'arcade', act: 'start' }), m => m.t === 'err');
  expect(no.msg).toMatch(/Math & Engineering Lab of the Molly Institute/);
  const x = LAB_POS.x + 2, z = LAB_POS.z + 2;
  await c.act(() => srv.admin(`tp Racer ${x} ${z}`), m => m.t === 'tp' && Math.hypot(m.x - x, m.z - z) < 0.5);
  await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'you' && m.you.studying);
  await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
  const stars0 = c.you.learn.stars;
  let q = await c.act(() => c.send({ t: 'arcade', act: 'start' }), m => isArcade(m) && m.state === 'q');
  expect(q.secsLeft).toBe(60); expect(q.molly).toBe(8); // first race: Molly gets 8 (7 + 1)
  // a wrong answer, then a burst of spam (ignored: too fast). A new race counts the gap from game time 0 (server start),
  // and this test gets here < 0.5 s after the server started, so wait for the gap like before every other answer.
  await c.ticks(GAP_TICKS, c.msgs.lastIndexOf(q) + 1);
  q = await c.act(() => c.send({ t: 'arcade', act: 'answer', a: q.ans + 1 }), m => isArcade(m) && m.i === 1);
  expect(q.last).toEqual({ ok: false, answer: expect.any(Number) });
  const spamFrom = c.mark();
  for (let k = 0; k < 5; k++) c.send({ t: 'arcade', act: 'answer', a: 0 });
  await c.flush();
  // all 5 arrive within one tick or two; at most one can be accepted, and only if the server happened to run 5 ticks first
  const spam = c.msgs.slice(spamFrom).filter(isArcade);
  expect(spam.length).toBeLessThanOrEqual(1);
  // early "end" is ignored
  c.send({ t: 'arcade', act: 'end' }); await c.flush();
  expect(c.msgs.some(m => isArcade(m) && m.state === 'done')).toBe(false);
  // answer right until all 40 questions are used up → the race ends at once
  let last: any = c.msgs.filter(isArcade).at(-1);
  while (last.state === 'q') {
    await c.ticks(GAP_TICKS, c.msgs.lastIndexOf(last) + 1); // ≥ 0.30 s of game time since the last accepted answer
    last = await c.act(() => c.send({ t: 'arcade', act: 'answer', a: last.ans }), m => isArcade(m) && (m.state === 'done' || m.i === last.i + 1));
  }
  expect(last.win).toBe(true); expect(last.stars).toBe(2); expect(last.newBest).toBe(true);
  expect(last.right).toBe(ARCADE_QUESTIONS - 1 - spam.length); // every answer counted: all right but the wrong one (and a spam 0)
  expect(last.top[0]).toMatchObject({ name: 'Racer' });
  await c.wait(m => m.t === 'you' && m.you.learn.stars === stars0 + 2);
  // next race: Molly is one better than my best
  const q2 = await c.act(() => c.send({ t: 'arcade', act: 'start' }), m => isArcade(m) && m.state === 'q' && m.i === 0 && m.molly !== 8);
  expect(q2.molly).toBe(30); // capped
  // leaving the Lab cancels the race (the answer comes after the gap, so only the cancel can drop it)
  await c.ticks(GAP_TICKS, c.msgs.lastIndexOf(q2) + 1);
  const left = c.mark();
  c.send({ t: 'study', open: false });
  c.send({ t: 'arcade', act: 'answer', a: q2.ans });
  await c.flush();
  expect(c.msgs.slice(left).some(m => m.t === 'you' && !m.you.studying)).toBe(true);
  expect(c.msgs.slice(left).some(isArcade)).toBe(false);
  c.close();
}, 60_000);
