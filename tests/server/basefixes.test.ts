// Base fixes on a real server: power news for machines built before their panel, 'Stage Complete' with a stage that is
// already full, a knock-out on Libi Planet, real names in clan messages.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placementError, type Placed } from '../../shared/buildings';
import { NOVA, onNova } from '../../shared/planets';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer, ip = 1;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_BUILD_RATE: '1000', LEO_SIEGE_FIRST: '99999', LEO_SHIELD_FIRST: '99999' }); });
afterAll(async () => { await srv.stop(); });

async function player(name: string) {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': `10.21.0.${ip++}` });
  expect((await c.join(name)).t).toBe('welcome');
  return c;
}
const tp = (c: Client, name: string, x: number, z: number) => c.act(() => srv.admin(`tp ${name} ${x} ${z}`), m => m.t === 'tp');
/** The newest state of building `id` this client was told about ([6] = powered). */
const mod = (c: Client, id: number) => c.msgs.filter(m => m.t === 'mods').flatMap(m => m.add ?? []).filter((a: number[]) => a[0] === id).pop();

describe('base fixes', () => {
  it('a machine built before its Solar Panel gets power on every screen, and "Stage Complete" counts a stage that is already full', async () => {
    const s = await player('Sam');
    await srv.admin('teach Sam all'); await srv.admin('give Sam 3000');
    // a free 12 × 6 m field: 2 panels and 5 Oxygen Generators (5 × 5 points = a full Oxygen stage)
    const types = ['oxygen', 'oxygen', 'oxygen', 'oxygen', 'oxygen', 'solar', 'solar'], spots: { x: number; z: number }[] = [];
    find: for (let x = 40; x <= 120; x += 2) next: for (let z = -60; z <= 60; z += 2) {
      const placed: Placed[] = []; spots.length = 0;
      for (let i = 0; i < types.length; i++) { const p = { x: x + (i % 4) * 4, z: z + Math.floor(i / 4) * 4 }; if (placementError(types[i] as any, p.x, p.z, placed, camps) !== null) continue next; placed.push({ id: i + 1, type: types[i] as any, ...p, rot: 0, owner: 'x' }); spots.push(p); }
      break find;
    }
    expect(spots.length).toBe(types.length);
    const ids: number[] = [];
    for (let i = 0; i < types.length; i++) {
      await tp(s, 'Sam', spots[i].x - 3, spots[i].z - 3);
      const r = await s.act(() => s.send({ t: 'build', m: types[i], x: spots[i].x, z: spots[i].z, rot: 0 }), m => (m.t === 'mods' && m.add?.some((a: number[]) => a[2] === spots[i].x && a[3] === spots[i].z)) || m.t === 'err');
      if (r.t === 'err') throw new Error(r.msg);
      ids.push(r.add[0][0]);
      if (i === 4) for (const id of ids) expect(mod(s, id)[6]).toBe(0); // no panel yet: no power
    }
    // the panels came last: the client was told about every generator they switched on
    await s.wait(() => ids.slice(0, 5).every(id => mod(s, id)[6] === 1));
    await s.wait(m => m.t === 'ready' && m.r.parts[0] >= 25);
    // the Oxygen stage is full BEFORE the mission starts: it is done at once (no stage "fills up" any more)
    const done = await s.act(() => srv.admin('mission Sam m20'), m => m.t === 'radio' && /Stage Complete complete/.test(m.done ?? ''));
    expect(done.done).toMatch(/\+60 Levi Coins/);
    // and for a scout who joins with 'Stage Complete' saved (the same team: Free Colonists)
    s.close();
    for (const end = Date.now() + 8000; /Sam/.test(await srv.admin('players')) && Date.now() < end;); // every answer is a round trip to the server
    await srv.admin('mission Sam m20'); // saved while Sam is away
    const s2 = await Client.open(srv.port, { 'cf-connecting-ip': '10.21.0.1' });
    await s2.join('Sam');
    await s2.wait(m => m.t === 'radio' && /Stage Complete complete/.test(m.done ?? ''));
    s2.close();
  }, 60_000);

  it('a knock-out on Libi Planet without a Habitat there: back at the Libi spaceport, on the planet of the coin bag', async () => {
    const a = await player('Aaa'), b = await player('Bbb');
    await a.act(() => srv.admin('tp Aaa libi'), m => m.t === 'tp'); await b.act(() => srv.admin('tp Bbb libi'), m => m.t === 'tp');
    await b.walkTo(NOVA.x + 6, 8); // 8 m apart, the spaceport is not a safe zone
    await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    await b.act(() => b.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    const before = b.tps, far = { ...b.pos }, end = Date.now() + 40_000;
    while (b.tps === before && Date.now() < end) { a.send({ t: 'zap', yaw: Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z) }); await a.ticks(10); }
    expect(b.tps).toBe(before + 1); // knocked out: the server moved Bbb
    expect(onNova(b.pos.x)).toBe(true);
    expect(Math.hypot(b.pos.x - NOVA.x, b.pos.z - NOVA.z)).toBeLessThanOrEqual(NOVA.portR);
    expect(b.msgs.slice(-40).some(m => m.t === 'travel')).toBe(false);
    expect(far.x).toBeGreaterThan(NOVA.x);
    a.close(); b.close();
  }, 60_000);

  it('clan messages show names as the players wrote them', async () => {
    const a = await player('Alpha'), b = await player('Bravo');
    const cl = await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Star Wolves', tag: 'WOLF', color: 2 }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === 'WOLF'));
    const wolf = cl.clans.find((x: any) => x.tag === 'WOLF');
    await b.act(() => a.send({ t: 'clan', act: 'invite', name: 'Bravo' }), m => m.t === 'clanOffer');
    await b.act(() => b.send({ t: 'clan', act: 'join', clan: wolf.id }), m => m.t === 'clans' && m.clans.find((y: any) => y.id === wolf.id)?.members.length === 2);
    const lead = await b.act(() => a.send({ t: 'clan', act: 'lead', name: 'Bravo' }), m => m.t === 'sys' && /new clan leader/.test(m.text));
    expect(lead.text).toBe('👑 Bravo is the new clan leader.');
    const role = await a.act(() => b.send({ t: 'clan', act: 'role', name: 'Alpha', role: 'engineer' }), m => m.t === 'sys' && /is now the clan's/.test(m.text));
    expect(role.text).toMatch(/^🎭 Alpha is now/);
    const kick = await b.act(() => b.send({ t: 'clan', act: 'kick', name: 'Alpha' }), m => m.t === 'sys' && /removed from the clan/.test(m.text));
    expect(kick.text).toBe('Alpha was removed from the clan.');
    // the leader leaves: the next member leads (told to the clan with the real name)
    await a.act(() => b.send({ t: 'clan', act: 'invite', name: 'Alpha' }), m => m.t === 'clanOffer');
    await a.act(() => a.send({ t: 'clan', act: 'join', clan: wolf.id }), m => m.t === 'clans' && m.clans.find((y: any) => y.id === wolf.id)?.members.length === 2);
    const left = await a.act(() => b.send({ t: 'clan', act: 'leave' }), m => m.t === 'sys' && /new clan leader/.test(m.text));
    expect(left.text).toBe('👑 Alpha is the new clan leader.');
    a.close(); b.close();
  }, 30_000);
});
