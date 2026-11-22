// The whole game path for one player, end to end on a real server:
// Lab level → research every node (paying Molly Stars earned by solving tasks) → build an oxygen base, water pumps,
// greenhouses, habitats and the Landing Pad with real watts → Planet Readiness 100 % → the Colony Ship lands.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LAB_POS } from '../../shared/config';
import { MODULE_BY_ID, nearWater, placementError, type ModuleId, type Placed } from '../../shared/buildings';
import { TECH } from '../../shared/learning/tech';
import { camps } from '../../shared/world';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1', LEO_TEAM_MIN: '0', LEO_BUILD_RATE: '1000' }); });
afterAll(async () => { if (process.env.LEO_DEBUG) console.log(srv.out.join('').slice(-3000)); await srv.stop(); });

const built: Placed[] = [];
let nextId = 1;
const fits = (type: ModuleId, x: number, z: number) =>
  placementError(type, x, z, built, camps) === null && (type !== 'pump' || nearWater(x, z));

/** Find a centre with `n` free spots for `type` (within 10 m) and room for `solars` panels next to the centre. */
function plan(type: ModuleId, n: number, solars: number) {
  const ring: [number, number][] = [];
  for (let dx = -10; dx <= 10; dx += 2) for (let dz = -10; dz <= 10; dz += 2) if (Math.hypot(dx, dz) >= 4 && Math.hypot(dx, dz) <= 10) ring.push([dx, dz]);
  ring.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  for (let cx = -240; cx <= 240; cx += 8) for (let cz = -240; cz <= 240; cz += 8) {
    if (Math.hypot(cx, cz) < 40) continue;
    const local: Placed[] = [];
    const ok = (t: ModuleId, x: number, z: number) => placementError(t, x, z, [...built, ...local], camps) === null && (t !== 'pump' || nearWater(x, z));
    const sol: [number, number][] = [[cx, cz], [cx + 4, cz], [cx - 4, cz]].slice(0, solars) as [number, number][];
    if (!sol.every(([x, z]) => { const good = ok('solar', x, z); if (good) local.push({ id: -1, type: 'solar', x, z, rot: 0, owner: 't' }); return good; })) continue;
    const spots: [number, number][] = [];
    for (const [dx, dz] of ring) {
      if (spots.length === n) break;
      if (ok(type, cx + dx, cz + dz)) { spots.push([cx + dx, cz + dz]); local.push({ id: -1, type, x: cx + dx, z: cz + dz, rot: 0, owner: 't' }); }
    }
    if (spots.length === n) return { sol, spots };
  }
  throw new Error(`no place for ${n} × ${type}`);
}

describe('full playthrough', () => {
  it('from the first lesson to the Colony Ship', async () => {
    const c = await Client.open(srv.port);
    await c.join('Pioneer');
    // ---------- learning ----------
    await c.walkTo(LAB_POS.x + 2, LAB_POS.z + 2);
    await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'you' && m.you.studying);
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    const solve = async (req: object) => {
      await sleep(40); // stay under the server's flood guard (60 messages a second)
      const t = await c.act(() => c.send(req as any), m => m.t === 'task' || m.t === 'err');
      if (t.t === 'err') throw new Error(t.msg);
      const before = c.you.learn.stars, i = c.mark();
      c.send({ t: 'answer', tid: t.task.tid, resp: t.task.answer, hint: false });
      const r = await c.wait(m => m.t === 'result', i).catch(e => { throw new Error(`no result (studying=${c.you.studying}, life=${c.you.life}, hearts=${c.you.hearts}) for ${JSON.stringify(t.task)}: ${e.message}`); });
      expect(r.ok, `${t.task.kind}: ${t.task.prompt}`).toBe(true);
      await c.wait(m => m.t === 'you' && m.you.learn.stars === before + r.stars, i).catch(e => { throw new Error(`stars ${before}+${r.stars}, you=${c.you.learn.stars}: ${e.message}`); }); // c.you is up to date
      return r;
    };
    let practiced = 0;
    for (const node of TECH) {
      if (process.env.LEO_DEBUG) console.log('research', node.id, c.you.learn.stars);
      while (c.you.learn.stars < node.cost) { await solve({ t: 'task', topic: 'power', mode: 'practice', diff: 1 }); practiced++; }
      await c.act(() => c.send({ t: 'research', node: node.id }), m => m.t === 'you' && m.you.learn.research?.node === node.id);
      for (let i = 0; i < 3; i++) await solve({ t: 'task', mode: 'research', diff: 1 });
      expect(c.you.learn.nodes).toContain(node.id);
    }
    expect(c.you.learn.nodes.sort()).toEqual(TECH.map(n => n.id).sort());
    expect(practiced).toBeLessThan(15); // the tree can be finished without endless grinding
    // daily review is open now
    const rv = await solve({ t: 'task', mode: 'review', diff: 1 });
    expect(rv.stars).toBe(4);
    await c.act(() => c.send({ t: 'study', open: false }), m => m.t === 'you' && !m.you.studying);

    // ---------- building ----------
    await c.act(() => srv.admin('give Pioneer 3000'), m => m.t === 'you' && m.you.vault >= 3000);
    const build = async (type: ModuleId, x: number, z: number) => {
      await sleep(40);
      await srv.admin(`tp Pioneer ${x + 3} ${z + 3}`);
      const r = await c.act(() => c.send({ t: 'build', m: type, x, z, rot: 0 }), m => (m.t === 'mods' && m.add?.some((a: number[]) => a[2] === x && a[3] === z)) || m.t === 'err');
      if (r.t === 'err') throw new Error(`${type} at ${x},${z}: ${r.msg}`);
      built.push({ id: nextId++, type, x, z, rot: 0, owner: 'pioneer' });
    };
    const readyAt = (total: number) => c.wait(m => m.t === 'ready' && m.r.total >= total, 0, 5000);
    const stages: [ModuleId, number, number][] = [['oxygen', 5, 2], ['pump', 5, 2], ['greenhouse', 5, 2]];
    let total = 0;
    for (const [type, n, solars] of stages) {
      const p = plan(type, n, solars);
      for (const [x, z] of p.sol) await build('solar', x, z);
      for (const [x, z] of p.spots) await build(type, x, z);
      total += 25;
      const r = await readyAt(total);
      expect(r.r.parts[MODULE_BY_ID[type].stage!], `${type}: watts must power all ${n}`).toBe(25);
    }
    // colony: 3 habitats + the Landing Pad
    const home = plan('habitat', 3, 0);
    for (const [x, z] of home.spots) await build('habitat', x, z);
    await readyAt(90);
    const pad = plan('pad', 1, 0);
    const landing = c.wait(m => m.t === 'colony', 0, 8000);
    await build('pad', pad.spots[0][0], pad.spots[0][1]);
    const r = await readyAt(100);
    expect(r.r.total).toBe(100);
    const next = c.wait(m => m.t === 'ready' && m.r.level === 2, 0, 8000);
    expect((await landing).lv).toBe(1);
    // level 2 (Big Ship): more of everything, and machines must also run at night — no batteries yet, so the bar drops
    const r2 = await next;
    expect(r2.r.total).toBeLessThan(100);
    expect(r2.r.landed).toBe(true);
    // an over-built base can't land again right away (one ship per team per 10 minutes — no coin farming)
    const i2 = c.mark();
    await srv.admin('level free 1');
    await new Promise(res => setTimeout(res, 2500));
    expect(c.msgs.slice(i2).some(m => m.t === 'colony')).toBe(false);
    expect(fits('solar', 0, 0)).toBe(false); // the plaza stays free
    c.close();
  }, 180_000);
});
