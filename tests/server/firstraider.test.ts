// 🏴 Void Raiders at night: gentle with a new scout (before "Night Watch"), as hard as before for everyone else.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.75', LEO_NPC_RAID_CHANCE: '0', LEO_FIRST_METEOR: '99999', LEO_SIEGE_FIRST: '99999' }); });
afterAll(async () => { await srv.stop(); });

/** Stays `dist` metres from a raider for `secs`; returns the times (s) of the raiders' zaps, hits and misses. */
async function nearRaider(name: string, ip: string, dist: number, secs: number, mission?: string) {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': ip }); await c.join(name);
  if (mission) await srv.admin(`mission ${name} ${mission}`);
  const zaps: number[] = [], t0 = Date.now(); let seen = c.msgs.length;
  while (Date.now() - t0 < secs * 1000) {
    const s = await c.next('snap'), me = s.p.find((q: any[]) => q[1] === name);
    for (const m of c.msgs.slice(seen)) if (m.t === 'zap' && m.kind === 'npc') zaps.push(Date.now() / 1000);
    seen = c.msgs.length;
    if (me[9] !== 0) break; // knocked down
    const r = s.n.filter((n: any[]) => n[1] === 2 && n[10])[0];
    if (r && Math.abs(Math.hypot(r[3] - me[3], r[5] - me[5]) - dist) > 2) { await srv.admin(`tp ${name} ${(r[3] + dist).toFixed(1)} ${r[5].toFixed(1)}`); await sleep(100); }
  }
  c.ws.close();
  return zaps.slice(1).map((t, i) => t - zaps[i]);
}

it('raiders zap a new scout less than half as often as a scout who passed Night Watch', async () => {
  const kid = await nearRaider('RaidKid', '10.61.0.1', 6, 14), pro = await nearRaider('RaidPro', '10.61.0.2', 6, 14, 'm10');
  expect(kid.length).toBeGreaterThan(0); // gentle, not harmless
  expect(Math.min(...kid)).toBeGreaterThan(3);
  expect(Math.min(...pro)).toBeLessThan(2);
}, 60_000);
