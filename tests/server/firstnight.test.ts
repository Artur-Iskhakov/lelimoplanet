// 🌙 A new scout's first nights: one monster at a time and slower hits, until the "Night Watch" mission (m8). Then the night is as hard as for everyone.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { BotKind, LifeState } from '../../shared/protocol';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.75', LEO_NPC_RAID_CHANCE: '0', LEO_FIRST_METEOR: '99999', LEO_SIEGE_FIRST: '99999' }); });
afterAll(async () => { await srv.stop(); });

/** Stands still next to the shadows (goes back to the nearest one when it is far) until knocked down; returns the times of the hits, in seconds. */
async function standInTheDark(name: string, ip: string, mission?: string) {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': ip }); await c.join(name);
  if (mission) await srv.admin(`mission ${name} ${mission}`);
  const hits: number[] = [], t0 = Date.now(); let hearts = 5, near = 0;
  while (Date.now() - t0 < 60_000) {
    const s = await c.next('snap'), me = s.p.find((q: any[]) => q[1] === name);
    if (me[9] !== LifeState.Alive) { hits.push(Date.now()); break; }
    const you = c.msgs.filter(m => m.t === 'you').at(-1)?.you;
    if (you && you.hearts < hearts) { hearts = you.hearts; hits.push(Date.now()); }
    const ds = s.b.filter((b: number[]) => b[1] === BotKind.Shadow).map((b: number[]) => [Math.hypot(b[2] - me[3], b[4] - me[5]), b[2], b[4]]).sort((a: number[], b: number[]) => a[0] - b[0]);
    near = Math.max(near, ds.filter((d: number[]) => d[0] < 3).length);
    if (ds[0] && ds[0][0] > 12) { await srv.admin(`tp ${name} ${(ds[0][1] + 4).toFixed(1)} ${ds[0][2].toFixed(1)}`); await sleep(100); }
  }
  c.ws.close();
  return { hits: hits.length, secs: (hits.at(-1)! - hits[0]) / 1000, near };
}

it('a new scout has far more time at night than a scout who passed Night Watch', async () => {
  const [fresh, old] = [await standInTheDark('NightKid', '10.60.0.1'), await standInTheDark('NightPro', '10.60.0.2', 'm10')];
  expect(fresh.secs).toBeGreaterThan(9.5);
  expect(old.secs).toBeLessThan(fresh.secs);
}, 150_000);
