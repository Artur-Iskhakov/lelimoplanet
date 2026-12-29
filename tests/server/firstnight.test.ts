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
  const hits: number[] = [], t0 = Date.now(); const at: [number, number][] = []; let hearts = 5, near = 0;
  while (Date.now() - t0 < 60_000) {
    const s = await c.next('snap'), me = s.p.find((q: any[]) => q[1] === name);
    at.push([me[3], me[5]]);
    if (me[9] !== LifeState.Alive) { hits.push(Date.now()); break; }
    const you = c.msgs.filter(m => m.t === 'you').at(-1)?.you;
    if (you && you.hearts < hearts) { hearts = you.hearts; hits.push(Date.now()); }
    const ds = s.b.filter((b: number[]) => b[1] === BotKind.Shadow).map((b: number[]) => [Math.hypot(b[2] - me[3], b[4] - me[5]), b[2], b[4]]).sort((a: number[], b: number[]) => a[0] - b[0]);
    near = Math.max(near, ds.filter((d: number[]) => d[0] < 3).length);
    if (ds[0] && ds[0][0] > 12) { // to the nearest shadow that has no Void Raider (crew 2) close by, else to the one farthest from them
      const calm = (d: number[]) => Math.min(60, ...s.n.filter((n: any[]) => n[1] === 2 && n[10]).map((n: any[]) => Math.hypot(n[3] - d[1], n[5] - d[2])));
      const to = ds.reduce((a: number[], d: number[]) => (calm(d) > calm(a) ? d : a));
      await srv.admin(`tp ${name} ${(to[1] + 4).toFixed(1)} ${to[2].toFixed(1)}`); await sleep(100);
    }
  }
  // 🏴 a Void Raider walking by zaps scouts at night too, about every 1.4 s: then this was not a measurement of the monsters
  const zapped = c.msgs.some(m => m.t === 'zap' && m.kind === 'npc' && m.hit && at.some(([x, z]) => Math.hypot(m.to[0] - x, m.to[2] - z) < 0.5));
  c.ws.close();
  return { hits: hits.length, secs: (hits.at(-1)! - hits[0]) / 1000, near, zapped };
}
/** the same with a new scout, until no raider joined in */
async function onlyMonsters(name: string, net: string, mission?: string) {
  for (let k = 1; k <= 5; k++) { const r = await standInTheDark(`${name}${k}`, `${net}.${k}`, mission); if (!r.zapped) return r; }
  throw new Error('a raider was there every time');
}

it('a new scout has far more time at night than a scout who passed Night Watch', async () => {
  const [fresh, old] = [await onlyMonsters('NightKid', '10.60.1'), await onlyMonsters('NightPro', '10.60.2', 'm10')];
  expect(fresh.secs).toBeGreaterThan(9.5);
  expect(old.secs).toBeLessThan(fresh.secs);
}, 150_000);
