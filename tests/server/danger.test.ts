// 🌋❄️ Danger zones: packs in the Volcano and the Ice Caves; hit one → the whole pack comes;
// a zone monster drops richer coins; wiping a pack drops a bag and the pack comes back later. Bandwidth: only nearby monsters are sent.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { PLAYER } from '../../shared/config';
import { DANGER } from '../../shared/danger';
import { LifeState } from '../../shared/protocol';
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
  const tp = (x: number, z: number) => srv.admin(`tp Hunter ${x.toFixed(1)} ${z.toFixed(1)}`);
  await tp(p.x + 14, p.z);
  // Hunt like a player: zap the nearest Ice Caves monster, and go up to it (here: tp) when it is out of reach.
  // (Waiting on one spot is not enough: a pack member can stand still out of zap range, e.g. at the water's edge.)
  // Aim from the server's own positions of the hunter and the monster, taken from ONE fresh snapshot.
  // Keep hunting until a pack is wiped AND a ×3 coin dropped (members now always stand on dry ground, so every kill drops coins).
  let bag: any = null, rich = false, hunted = false, wiped: Awaited<ReturnType<typeof packsOf>>[number] | undefined;
  const deadline = Date.now() + 100_000;
  while (!(wiped && rich) && Date.now() < deadline) {
    const s = await c.next('snap');
    const me = s.p.find((q: any[]) => q[1] === 'Hunter');
    if (!me || me[9] !== LifeState.Alive) { await sleep(300); continue; } // downed: wait for the med-kit (knocked out → back at the base)
    const [mx, mz] = [me[3], me[5]];
    const ice = s.b.filter((b: number[]) => (b[11] ?? 0) & 1).sort((a: number[], b: number[]) => Math.hypot(a[2] - mx, a[4] - mz) - Math.hypot(b[2] - mx, b[4] - mz));
    const t = ice[0], d = t ? Math.hypot(t[2] - mx, t[4] - mz) : Infinity;
    if (d > 9) { // out of reach (or back at the base): go to 4 m from the nearest monster, or back to the pack
      if (t) { const k = 4 / d; await tp(t[2] + (mx - t[2]) * k, t[4] + (mz - t[4]) * k); } else await tp(p.x + 14, p.z);
      await sleep(150);
      continue;
    }
    c.send({ t: 'zap', yaw: Math.atan2(t[2] - mx, t[4] - mz) });
    const packs = await packsOf('ice');
    if (packs.some(q => q.rest.includes('HUNTING'))) hunted = true;
    const items = c.msgs.filter(m => m.t === 'items').flatMap(m => m.add ?? []);
    rich ||= items.some((it: number[]) => it[1] === 0 && it[5] >= 3);
    bag ??= items.find((it: number[]) => it[1] === 4 && it[5] === DANGER.ice.bag) ?? null;
    // the pack we (or a neighbour pack we met) wiped out — noted now, before it comes back
    if (bag && !wiped && c.msgs.some(m => m.t === 'sys' && /wiped out a whole Ice Caves pack/.test(m.text))) wiped = packs.find(q => q.alive === 0) ?? (await packsOf('ice')).find(q => q.alive === 0);
    await sleep(PLAYER.zapCooldown * 1000 + 30);
  }
  expect(hunted).toBe(true);
  expect(rich).toBe(true);
  expect(bag).toBeTruthy();
  expect(c.msgs.some(m => m.t === 'sys' && /wiped out a whole Ice Caves pack/.test(m.text))).toBe(true);
  expect(wiped).toBeTruthy();
  expect(wiped!.rest).toMatch(/back in \d+ s/);
  // it comes back whole (LEO_PACK_RESPAWN = 6 s of game time; a slow machine runs the game clock a bit behind the wall clock)
  const back = Date.now() + 30_000;
  let alive = 0;
  while ((alive = (await packsOf('ice')).find(q => q.id === wiped!.id)!.alive) !== 5 && Date.now() < back) await sleep(500);
  expect(alive).toBe(5);
  c.close();
}, 150_000);
