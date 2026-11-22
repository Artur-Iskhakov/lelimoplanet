// 🌋❄️ Danger zones: packs in the Volcano and the Ice Caves; hit one → the whole pack comes;
// a zone monster drops richer coins; wiping a pack drops a bag and the pack comes back later. Bandwidth: only nearby monsters are sent.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { DANGER } from '../../shared/danger';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_ZONE_HP_MUL: '0.2', LEO_PACK_RESPAWN: '6', LEO_SIEGE_FIRST: '99999' }); });
afterAll(async () => { await srv.stop(); });

const packsOf = async (zone: string) => (await srv.admin('packs')).split('\n').filter(l => l.startsWith(zone)).map(l => {
  const m = l.match(/#(\d+) at \((-?\d+), (-?\d+)\): (\d+)\/(\d+) alive(.*)$/)!;
  return { id: +m[1], x: +m[2], z: +m[3], alive: +m[4], of: +m[5], rest: m[6] };
});

it('6 packs of 5 in each zone; the plaza sees none of them; near a pack the snapshot has frost/magma monsters', async () => {
  for (const z of ['volcano', 'ice'] as const) {
    const ps = await packsOf(z);
    expect(ps.length).toBe(DANGER[z].packs);
    for (const p of ps) { expect(p.of).toBe(5); expect(Math.hypot(p.x - DANGER[z].at.x, p.z - DANGER[z].at.z)).toBeLessThan(DANGER[z].maxR + 8); }
  }
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.50.0.1' }); await c.join('Scout');
  const snap0 = await c.next('snap');
  expect(snap0.b.filter((b: number[]) => (b[11] ?? 0) !== 0).length).toBeLessThan(15); // far from the zones: most pack monsters are not sent
  const [p] = await packsOf('volcano');
  await srv.admin(`tp Scout ${p.x - 30} ${p.z}`);
  await sleep(400);
  const snap = await c.next('snap');
  const magma = snap.b.filter((b: number[]) => (b[11] ?? 0) & 2);
  expect(magma.length).toBeGreaterThanOrEqual(5);
  expect(magma.some((b: number[]) => (b[11] ?? 0) & 4)).toBe(true); // a leader
  c.close();
}, 30_000);

it('hit one → the pack hunts you; wipe it → ×3 coins and a bag; it comes back', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.50.0.2' }); await c.join('Hunter');
  const [p] = await packsOf('ice');
  await srv.admin(`tp Hunter ${p.x + 14} ${p.z}`);
  c.pos.x = p.x + 14; c.pos.z = p.z;
  await sleep(500);
  // zap toward the pack until it is gone (they are weak in this test); keep sending the position
  let bag: any = null, rich = false, hunted = false;
  for (let k = 0; k < 220 && !bag; k++) {
    if (Math.hypot(c.pos.x - p.x, c.pos.z - p.z) > 30) { await srv.admin(`tp Hunter ${p.x + 14} ${p.z}`); await sleep(300); } // knocked out → back to the fight
    const s = c.msgs.filter(m => m.t === 'snap').at(-1)!;
    const mine = s.b.filter((b: number[]) => (b[11] ?? 0) & 1).sort((a: number[], b: number[]) => Math.hypot(a[2] - c.pos.x, a[4] - c.pos.z) - Math.hypot(b[2] - c.pos.x, b[4] - c.pos.z));
    if (mine[0]) c.send({ t: 'zap', yaw: Math.atan2(mine[0][2] - c.pos.x, mine[0][4] - c.pos.z) });
    if ((await packsOf('ice')).some(q => q.rest.includes('HUNTING'))) hunted = true;
    const items = c.msgs.filter(m => m.t === 'items').flatMap(m => m.add ?? []);
    rich ||= items.some((it: number[]) => it[1] === 0 && it[5] >= 3);
    bag = items.find((it: number[]) => it[1] === 4 && it[5] === DANGER.ice.bag) ?? null;
    await sleep(480);
  }
  expect(hunted).toBe(true);
  expect(rich).toBe(true);
  expect(bag).toBeTruthy();
  expect(c.msgs.some(m => m.t === 'sys' && /wiped out a whole Ice Caves pack/.test(m.text))).toBe(true);
  const wiped = (await packsOf('ice')).find(q => q.alive === 0)!; // the pack we (or a neighbour pack we met) wiped out
  expect(wiped).toBeTruthy();
  await sleep(7500);
  expect((await packsOf('ice')).find(q => q.id === wiped.id)!.alive).toBe(5);
  c.close();
}, 150_000);
