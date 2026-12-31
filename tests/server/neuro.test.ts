// 🪰 Neuro Lab experiments pay Molly Stars: firsts 3 ⭐ (once ever), repeats 1 ⭐ after the 🧠 research,
// at most 5 ⭐ a day from repeats; duplicates and spam are ignored; firsts survive a server restart.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { NEURO_DAILY_CAP, NEURO_FIRST_STARS } from '../../shared/neuro';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
// spam gaps × 0.02: 60 ms between any two messages, 0.9 s between two of the same kind
beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1', LEO_TEST_NEURO_GAP_SCALE: '0.02' }); });
afterAll(async () => { await srv.stop(); });

const SAME = 950, ANY = 100;
async function neuro(c: Client, kind: string, ts: number) {
  return c.act(() => c.send({ t: 'neuro', kind, ts }), m => m.t === 'neuro' && m.kind === kind, 3000);
}
async function silent(c: Client, msg: unknown) {
  const i = c.mark(); c.send(msg); await sleep(400);
  return c.msgs.slice(i).filter(m => m.t === 'neuro').length === 0;
}

it('firsts, research, caps, spam, and firsts persisted across a restart', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.42.0.7' });
  expect((await c.join('Flyer', '4321')).t).toBe('welcome');
  const s0 = c.you.learn.stars;
  // ⚡ first reflex: 3 ⭐, the HUD gets the new stars
  let r = await neuro(c, 'reflex', 1);
  expect(r).toMatchObject({ stars: NEURO_FIRST_STARS, first: true });
  expect(r.text).toMatch(/first time/);
  await c.wait(m => m.t === 'you' && m.you.learn.stars === s0 + 3, 0, 3000);
  // the same achievement forwarded twice (two game tabs) is ignored
  await sleep(SAME);
  expect(await silent(c, { t: 'neuro', kind: 'reflex', ts: 1 })).toBe(true);
  // spam: two messages back to back → only the first counts
  await sleep(ANY);
  const i = c.mark();
  c.send({ t: 'neuro', kind: 'memory', ts: 2 }); c.send({ t: 'neuro', kind: 'tmaze', ts: 3 });
  await sleep(500);
  expect(c.msgs.slice(i).filter(m => m.t === 'neuro').map(m => m.kind)).toEqual(['memory']);
  // junk is rejected by the schema (no answer, no crash)
  expect(await silent(c, { t: 'neuro', kind: 'stars', ts: 9 })).toBe(true);
  // a repeat before the 🧠 research pays nothing but says how to earn it
  await sleep(SAME);
  r = await neuro(c, 'reflex', 4);
  expect(r).toMatchObject({ stars: 0, first: false });
  expect(r.text).toMatch(/Research 🧠 How a Fly Learns/);
  // the other firsts still pay
  for (const [k, ts] of [['tmaze', 5], ['apl', 6], ['opto', 7]] as const) { await sleep(ANY); expect(await neuro(c, k, ts)).toMatchObject({ stars: 3, first: true }); }
  await c.wait(m => m.t === 'you' && m.you.learn.stars === s0 + 5 * 3, 0, 3000);
  // after the research, repeats pay 1 ⭐ — up to 5 a day
  await c.act(() => srv.admin('teach Flyer neuro'), m => m.t === 'you' && m.you.learn.nodes.includes('neuro'));
  const kinds = ['reflex', 'memory', 'tmaze', 'apl', 'opto'];
  let paid = 0, ts = 10;
  await sleep(SAME);
  for (let k = 0; k < 7; k++) {
    if (k === 5) await sleep(SAME);
    const a = await neuro(c, kinds[k % 5], ts++);
    paid += a.stars;
    expect(a.first).toBe(false);
    if (k >= NEURO_DAILY_CAP) expect(a.text).toMatch(/Stars are full for now/);
    await sleep(ANY);
  }
  expect(paid).toBe(NEURO_DAILY_CAP);
  await c.wait(m => m.t === 'you' && m.you.learn.stars === s0 + 15 + NEURO_DAILY_CAP, 0, 3000);
  // 📈 the Progress panel counts the experiments of this week
  const pv = await c.act(() => c.send({ t: 'progress', act: 'view' }), m => m.t === 'progress');
  expect(pv.me.week.neuro).toBeGreaterThanOrEqual(12);
  c.close(); await sleep(300);

  // restart: firsts are remembered (no second 3 ⭐), the daily cap too
  await srv.restart({ LEO_NO_BOTS: '1', LEO_TEST_NEURO_GAP_SCALE: '0.02' });
  const d = await Client.open(srv.port, { 'cf-connecting-ip': '10.42.0.7' });
  expect((await d.join('Flyer', '4321')).t).toBe('welcome');
  expect(d.you.learn.stars).toBe(s0 + 15 + NEURO_DAILY_CAP);
  const again = await neuro(d, 'opto', 99);
  expect(again).toMatchObject({ stars: 0, first: false });
  d.close();
}, 60_000);

it('several rewards at once are all paid when the lab page sends the unanswered ones again; a too-quick repeat gets an answer, no stars', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.42.0.8' });
  expect((await c.join('Burst', '4321')).t).toBe('welcome');
  const s0 = c.you.learn.stars;
  // three medals in the same moment (Worm Lab): the spam guard answers only the first …
  const todo = [['wormlaser', 21], ['wormcase', 22], ['wormsmell', 23]] as const;
  const i = c.mark();
  for (const [kind, ts] of todo) c.send({ t: 'neuro', kind, ts });
  await c.wait(m => m.t === 'neuro' && m.kind === 'wormlaser', i, 3000);
  // … and the dropped ones were not remembered as "seen": the same message again after the gap is paid (NeuroLink does this)
  for (const [kind, ts] of todo.slice(1)) { await sleep(ANY); expect(await neuro(c, kind, ts)).toMatchObject({ stars: NEURO_FIRST_STARS, first: true }); }
  await c.wait(m => m.t === 'you' && m.you.learn.stars === s0 + 9, 0, 3000);
  expect(c.msgs.slice(i).filter(m => m.t === 'neuro').map(m => m.kind)).toEqual(['wormlaser', 'wormcase', 'wormsmell']); // each exactly once
  // the same kind again inside its 45 s (here 0.9 s) gap: an answer with no stars, so the lab page never waits forever
  await sleep(ANY);
  const r = await neuro(c, 'wormsmell', 24);
  expect(r).toMatchObject({ stars: 0, first: false });
  expect(r.text).toMatch(/You just did this one/);
  expect(await silent(c, { t: 'neuro', kind: 'wormsmell', ts: 24 })).toBe(true); // forwarded by a second game tab: one answer is enough
  expect(c.you.learn.stars).toBe(s0 + 9);
  c.close();
});
