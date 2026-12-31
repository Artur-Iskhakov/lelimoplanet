// 🧸 Toy Moon: portal, play stations, stickers, hats, and batteries charged for the family team.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { RANGE, SHOP_POS } from '../../shared/config';
import { TOY, TOY_PORTAL, TOY_STATIONS, makeToyRound, onToy, TOY_GAMES } from '../../shared/toymoon';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

it('every game makes valid rounds; no building on Toy Moon', () => {
  for (const g of TOY_GAMES) for (let s = 1; s < 300; s++) for (const skill of [0, 20]) {
    const { round, answer } = makeToyRound(g.id, s, skill);
    expect(answer).toBeGreaterThanOrEqual(0); expect(answer).toBeLessThan(round.choices.length);
    expect(new Set(round.choices).size).toBe(round.choices.length);
    if (g.id === 'count') expect(round.choices[answer]).toBe(String(round.q.aliens));
  }
  expect(placementError('solar', TOY.x + 5, TOY.z + 5, [], camps)).toMatch(/playground/);
});

it('the portal takes a little one to Toy Moon; right answers give stickers, a hat and charge the team batteries', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.30.0.1' });
  await c.join('Tiny');
  await c.walkTo(TOY_PORTAL.x, TOY_PORTAL.z);
  const tp = await c.act(() => c.send({ t: 'toy', act: 'go' }), m => m.t === 'tp');
  expect(onToy(tp.x, tp.z)).toBe(true);
  c.pos.x = tp.x; c.pos.y = tp.y; c.pos.z = tp.z;
  const st = TOY_STATIONS.find(s => s.game === 'count')!;
  await c.walkTo(st.x, st.z - 3);
  const play = async (right: boolean) => {
    const r = await c.act(() => c.send({ t: 'toy', act: 'start', game: 'count' }), m => m.t === 'toyRound');
    const ok = r.round.choices.indexOf(String(r.round.q.aliens));
    await new Promise(res => setTimeout(res, 700));
    return c.act(() => c.send({ t: 'toy', act: 'answer', id: r.round.id, a: right ? ok : (ok + 1) % r.round.choices.length }), m => m.t === 'toyResult');
  };
  const wrong = await play(false);
  expect(wrong.ok).toBe(false);
  let last: any;
  for (let i = 0; i < 5; i++) last = await play(true);
  expect(last.ok).toBe(true);
  expect(last.hat).toBe(1); // 🎉 the party hat after 5 right answers
  expect(last.turbo).toBe(true);
  const you = await c.wait(m => m.t === 'you' && m.you.junior?.right === 5, 0, 3000);
  expect(you.you.junior.right).toBe(5);
  const hat = await c.act(() => c.send({ t: 'toy', act: 'hat', hat: 1 }), m => m.t === 'you' && m.you.junior?.hat === 1);
  expect(hat.you.junior.hat).toBe(1);
  const tooFancy = c.mark(); c.send({ t: 'toy', act: 'hat', hat: 4 }); await new Promise(res => setTimeout(res, 400));
  expect(c.msgs.slice(tooFancy).some(m => m.t === 'you' && m.you.junior?.hat === 4)).toBe(false);
  c.close();
}, 60_000);

it('a little astronaut starts on Toy Moon and plays from the tap menu (no walking); "big world" goes to the plaza', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.30.0.2' });
  const tpP = c.wait(m => m.t === 'tp', 0, 8000);
  await c.join('Mini', '1234', { little: true });
  const tp = await tpP;
  expect(onToy(tp.x, tp.z)).toBe(true);
  c.pos.x = tp.x; c.pos.y = tp.y; c.pos.z = tp.z;
  const r = await c.act(() => c.send({ t: 'toy', act: 'start', game: 'pattern' }), m => m.t === 'toyRound' || m.t === 'err');
  expect(r.t).toBe('toyRound');
  const home = await c.act(() => c.send({ t: 'toy', act: 'home' }), m => m.t === 'tp');
  expect(onToy(home.x, home.z)).toBe(false);
  // the way home lands next to the plaza portal (its E prompt: closer than 3 m), outside the Levi Shop's range
  expect(Math.hypot(home.x - TOY_PORTAL.x, home.z - TOY_PORTAL.z)).toBeLessThan(3);
  expect(Math.hypot(home.x - SHOP_POS.x, home.z - SHOP_POS.z)).toBeGreaterThan(RANGE.shop + 1);
  c.close();
}, 30_000);

it('Cadet Coach: a big player next to a little one gets a star when the little one is right', async () => {
  const kid = await Client.open(srv.port, { 'cf-connecting-ip': '10.30.0.3' });
  const tpP = kid.wait(m => m.t === 'tp', 0, 8000);
  await kid.join('Tot', '1234', { little: true });
  const tp = await tpP; kid.pos.x = tp.x; kid.pos.y = tp.y; kid.pos.z = tp.z;
  const bro = await Client.open(srv.port, { 'cf-connecting-ip': '10.30.0.4' });
  await bro.join('Bro');
  const t2 = await bro.act(() => srv.admin(`tp Bro ${(tp.x + 2).toFixed(1)} ${tp.z.toFixed(1)}`), m => m.t === 'tp');
  bro.pos.x = t2.x; bro.pos.y = t2.y; bro.pos.z = t2.z;
  const r = await kid.act(() => kid.send({ t: 'toy', act: 'start', game: 'count' }), m => m.t === 'toyRound');
  await new Promise(res => setTimeout(res, 700));
  const bonus = bro.wait(m => m.t === 'sys' && /Coach bonus/.test(m.text), bro.mark(), 5000);
  kid.send({ t: 'toy', act: 'answer', id: r.round.id, a: r.round.choices.indexOf(String(r.round.q.aliens)) });
  expect((await bonus).text).toMatch(/Tot/);
  kid.close(); bro.close();
}, 30_000);

it('privacy (VS-19): the coach metric stores no nickname in its info, so `forget` of the child leaves nothing of them behind', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../../server/world/toymoon.ts', import.meta.url), 'utf8');
  const call = src.split('\n').find(l => l.includes("'coach'") && l.includes('this.metric('))!;
  expect(call).toBeTruthy();
  expect(call).not.toMatch(/profile\.name|\.name\b/);
  expect(call.split('//')[0]).toMatch(/this\.metric\(o, 'coach', 1\);/);
});
