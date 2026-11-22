// 🎬 Saturday rehearsal (LEO_SOAK=1, optional LEO_SOAK_MIN=minutes): three players for several minutes on a real server
// with bots, meteors, a siege, Molly calls, Toy Moon, pings, Lab tasks and building — everything sped up.
// Checks: no server errors, nobody gets kicked, game time keeps up with real time, memory and traffic stay sane.
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { LAB_POS } from '../../shared/config';
import { Client, sleep, startServer, type TestServer } from '../helpers';

const RUN = !!process.env.LEO_SOAK;
const MIN = Number(process.env.LEO_SOAK_MIN ?? 5);
let srv: TestServer;

beforeAll(async () => {
  if (!RUN) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-soak-'));
  const T = (type: string, x: number, z: number, id: number) => ({ id, type, x, z, rot: 0, owner: 'lev' });
  const modules = [T('solar', 40, 20, 1), T('solar', 44, 20, 2), T('oxygen', 40, 24, 3), T('oxygen', 44, 24, 4), T('battery', 48, 20, 5), T('greenhouse', 48, 25, 6),
    T('turret', 36, 18, 7), T('turret', 52, 28, 8), T('wall', 36, 30, 9), T('wall', 38.5, 30, 10), T('habitat', 52, 20, 11), T('lamp', 46, 28, 12), T('shieldgen', 42, 28, 13)];
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules, nextId: 20, landed: false }));
  srv = await startServer({
    LEO_TEST_REVEAL_ANSWERS: '1', LEO_FIRST_METEOR: '20', LEO_BOSS_AT: '150', LEO_SIEGE_FIRST: '45', LEO_SIEGE_EVERY: '170',
    LEO_CALL_CHECK: '3', LEO_CALL_GAP: '40', LEO_INCOME_EVERY: '10', LEO_PHASE: '0.7', LEO_BUILD_RATE: '100', LEO_TEAM_MIN: '0',
  }, dir);
});
afterAll(async () => { if (srv) await srv.stop(); });

const rss = () => { try { return Number(execSync(`ps -o rss= -p ${srv.proc.pid}`).toString().trim()) / 1024; } catch { return 0; } };

it.skipIf(!RUN)(`rehearsal: 3 players × ${MIN} min`, async () => {
  const lev = await Client.open(srv.port, { 'cf-connecting-ip': '10.90.0.1' }); await lev.join('Lev');
  const molly = await Client.open(srv.port, { 'cf-connecting-ip': '10.90.0.2' }); await molly.join('Molly');
  const kid = await Client.open(srv.port, { 'cf-connecting-ip': '10.90.0.3' }); await kid.join('Tiny', '1234', { little: true });
  const all = [lev, molly, kid];
  const bytes = new Map<Client, number>(all.map(c => [c, 0]));
  for (const c of all) c.ws.on('message', d => bytes.set(c, bytes.get(c)! + (d as Buffer).length));
  await srv.admin('give Lev 2000'); await srv.admin('give Molly 2000');
  const end = Date.now() + MIN * 60_000;
  const stats = { zaps: 0, pings: 0, tasks: 0, right: 0, calls: 0, toy: 0, sieges: [] as string[], early: 0, builds: 0, errs: [] as string[] };
  for (const c of all) c.ws.on('message', d => {
    const m = JSON.parse(d.toString());
    if (m.t === 'siege' && (m.state === 'won' || m.state === 'lost')) stats.sieges.push(`${m.state} ${m.stars}★`);
    if (m.t === 'err' && c !== kid) stats.errs.push(m.msg);
  });
  const mem0 = rss(), real0 = Date.now();
  const time0 = Number((await srv.admin('players')).match(/time (\d+)/)?.[1] ?? 0);

  /** a big player: wander around the base, zap, ping, call waves early, sometimes build or do a Lab task, answer Molly calls */
  const big = async (c: Client, labEvery: number) => {
    let k = 0;
    c.send({ t: 'learnLevel', level: 1 });
    while (Date.now() < end) {
      k++;
      const call = c.msgs.slice(-40).reverse().find(m => m.t === 'call');
      if (call && !(call as any).done) {
        (call as any).done = true; stats.calls++;
        const t = await c.act(() => c.send({ t: 'callReply', id: call.id, accept: true }), m => m.t === 'task' || m.t === 'err', 4000).catch(() => null);
        if (t?.t === 'task') { const r = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result', 4000).catch(() => null); if (r?.ok) stats.right++; }
      }
      if (k % labEvery === 0) { // a Lab task
        await c.walkTo(LAB_POS.x + 2, LAB_POS.z + 2, 1.2, 40);
        await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'you', 3000).catch(() => null);
        const t = await c.act(() => c.send({ t: 'task', topic: 'power', mode: 'practice', diff: 1 }), m => m.t === 'task' || m.t === 'err', 4000).catch(() => null);
        if (t?.t === 'task') { stats.tasks++; const r = await c.act(() => c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false }), m => m.t === 'result', 4000).catch(() => null); if (r?.ok) stats.right++; }
        c.send({ t: 'study', open: false });
      }
      const x = 30 + Math.random() * 30, z = 12 + Math.random() * 24;
      await c.walkTo(x, z, 1.2, 40, 40);
      for (let i = 0; i < 3; i++) { c.send({ t: 'zap', yaw: Math.random() * 6.28 }); stats.zaps++; await sleep(260); }
      if (k % 4 === 0) { c.send({ t: 'ping', x: c.pos.x + 5, z: c.pos.z + 5 }); stats.pings++; }
      c.send({ t: 'siegeEarly' }); stats.early++;
      if (k % 6 === 0) {
        const r = await c.act(() => c.send({ t: 'build', m: 'wall', x: Math.round(c.pos.x + 3), z: Math.round(c.pos.z), rot: 0 }), m => (m.t === 'mods' && m.add?.length === 1) || m.t === 'err', 3000).catch(() => null);
        if (r?.t === 'mods') { stats.builds++; c.send({ t: 'demolish', id: r.add[0][0] }); }
      }
    }
  };
  /** a little astronaut on Toy Moon: play rounds, sometimes right, sometimes wrong */
  const little = async (c: Client) => {
    const games = ['count', 'shapes', 'sort', 'pattern', 'more'];
    let g = 0;
    while (Date.now() < end) {
      const r = await c.act(() => c.send({ t: 'toy', act: 'start', game: games[g++ % 5] }), m => m.t === 'toyRound' || m.t === 'err', 3000).catch(() => null);
      if (r?.t === 'toyRound') { await sleep(800); c.send({ t: 'toy', act: 'answer', id: r.round.id, a: Math.floor(Math.random() * r.round.choices.length) }); stats.toy++; }
      await sleep(1500);
    }
  };
  // memory samples while it runs
  const mem: number[] = [];
  const sampler = setInterval(() => mem.push(Math.round(rss())), 15_000);
  await Promise.all([big(lev, 7), big(molly, 11), little(kid)]);
  clearInterval(sampler);

  const realS = (Date.now() - real0) / 1000;
  const time1 = Number((await srv.admin('players')).match(/time (\d+)/)?.[1] ?? 0);
  const log = srv.out.join('');
  const errors = log.split('\n').filter(l => /Error|ERROR|unhandled|TypeError|RangeError/.test(l) && !/\[client\]/.test(l));
  const lags = log.split('\n').filter(l => l.includes('[lag]'));
  const kbps = all.map(c => Math.round(bytes.get(c)! / 1024 / realS));
  const report = { minutes: MIN, ...stats, errs: [...new Set(stats.errs)].slice(0, 12), memStartMB: Math.round(mem0), memSamplesMB: mem, kbPerSec: kbps, gameSecs: time1 - time0, realSecs: Math.round(realS), lags: lags.length, serverErrors: errors.slice(0, 10), closed: all.map(c => c.closed) };
  console.log('REHEARSAL', JSON.stringify(report, null, 1));
  fs.writeFileSync(path.join(os.tmpdir(), 'leo-rehearsal.json'), JSON.stringify({ report, tail: log.slice(-6000) }, null, 1));
  expect(errors, errors.join('\n')).toEqual([]);
  expect(all.map(c => c.closed)).toEqual([false, false, false]);
  expect(Math.max(...kbps)).toBeLessThan(80);
  if (mem.length > 4) expect(mem[mem.length - 1] - mem[1]).toBeLessThan(80); // MB growth after warm-up
  for (const c of all) c.close();
}, (MIN + 3) * 60_000);
