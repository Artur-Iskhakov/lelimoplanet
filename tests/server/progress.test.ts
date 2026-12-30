// 📈 Progress: a child links a parent, the parent sets this week's goal, right Lab answers fill it and the Molly Week streak.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { LAB_DOOR } from '../../shared/config';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

it('parent goal → child solves 5 tasks → goal done, Molly Week kept; strangers cannot set goals', async () => {
  const dad = await Client.open(srv.port, { 'cf-connecting-ip': '10.35.0.1' }); await dad.join('Papa');
  const kid = await Client.open(srv.port, { 'cf-connecting-ip': '10.35.0.2' }); await kid.join('Kiddo');
  const other = await Client.open(srv.port, { 'cf-connecting-ip': '10.35.0.3' }); await other.join('Stranger');
  const linked = await kid.act(() => kid.send({ t: 'progress', act: 'parent', parent: 'papa' }), m => m.t === 'progress');
  expect(linked.me.parent).toBe('papa');
  // E9: a reward the child typed must not reach the player they named as a parent (that player never agreed)
  await kid.act(() => kid.send({ t: 'progress', act: 'goal', tasks: 9, reward: 'typed by kid' }), m => m.t === 'progress' && m.me.goal?.reward === 'typed by kid');
  const pv = await dad.act(() => dad.send({ t: 'progress', act: 'view' }), m => m.t === 'progress');
  expect(pv.kids.map((k: any) => k.name)).toEqual(['Kiddo']);
  expect(pv.kids[0].goal).toMatchObject({ tasks: 9, reward: '' });
  const no = await other.act(() => other.send({ t: 'progress', act: 'goal', who: 'kiddo', tasks: 3, reward: 'x' }), m => m.t === 'err');
  expect(no.msg).toMatch(/own child/);
  const set = await dad.act(() => dad.send({ t: 'progress', act: 'goal', who: 'kiddo', tasks: 5, reward: 'pizza night' }), m => m.t === 'progress');
  expect(set.kids[0].goal).toMatchObject({ tasks: 5, reward: 'pizza night' });
  await kid.walkTo(LAB_DOOR.x, LAB_DOOR.z);
  await kid.act(() => kid.send({ t: 'study', open: true }), m => m.t === 'you' && m.you.studying);
  await kid.act(() => kid.send({ t: 'learnLevel', level: 1 }), m => m.t === 'you' && m.you.learn.level === 1);
  const doneP = dad.wait(m => m.t === 'sys' && /reached this week's goal/.test(m.text), dad.mark(), 30_000);
  for (let i = 0; i < 5; i++) {
    const t = await kid.act(() => kid.send({ t: 'task', topic: 'power', mode: 'practice', diff: 1 }), m => m.t === 'task');
    await kid.act(() => kid.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result');
  }
  expect((await doneP).text).toMatch(/pizza night/);
  const me = await kid.act(() => kid.send({ t: 'progress', act: 'view' }), m => m.t === 'progress');
  expect(me.me.streak).toBe(1); expect(me.me.weekCount).toBe(5); expect(me.me.goal.done).toBe(true); expect(me.me.week.tasks).toBe(5);
  dad.close(); kid.close(); other.close();
}, 60_000);
