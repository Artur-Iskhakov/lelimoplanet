// Clan rockets: every clan has its own power grid, readiness and rocket level; allies can merge into one clan.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_REL_COOLDOWN: '1', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

let ip = 1;
async function player(name: string) {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': `10.9.1.${ip++}` });
  await c.join(name);
  await srv.admin(`teach ${name} all`); await srv.admin(`give ${name} 500`);
  return c;
}
function spot() {
  for (let x = 30; x <= 80; x += 2) for (let z = -30; z <= 60; z += 2) if (placementError('solar', x, z, [], camps) === null && placementError('oxygen', x + 4, z, [], camps) === null && placementError('oxygen', x + 4, z + 4, [], camps) === null) return { x, z };
  throw new Error('no spot');
}
const clanOf = (c: Client, tag: string) => [...c.msgs].reverse().find(m => m.t === 'clans').clans.find((x: any) => x.tag === tag);
const powered = (c: Client, id: number) => [...c.msgs].reverse().find(m => m.t === 'mods' && m.add?.some((a: number[]) => a[0] === id))?.add.find((a: number[]) => a[0] === id)[6];

async function build(c: Client, m: string, x: number, z: number) {
  await c.walkTo(x - 2.5, z - 2.5);
  const r = await c.act(() => c.send({ t: 'build', m, x, z, rot: 0 }), x2 => (x2.t === 'mods' && x2.add?.length === 1) || x2.t === 'err');
  if (r.t === 'err') throw new Error(r.msg);
  return r.add[0][0] as number;
}

describe('clan rockets', () => {
  it('each clan has its own grid and race row; allies can merge into one clan with one rocket', async () => {
    const a = await player('Ares'), b = await player('Bolt');
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Red Rockets', tag: 'RED' }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === 'RED'));
    await b.act(() => b.send({ t: 'clan', act: 'create', name: 'Blue Moons', tag: 'BLUE' }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === 'BLUE'));
    const s = spot();
    const sol = await build(a, 'solar', s.x, s.z);
    const oxA = await build(a, 'oxygen', s.x + 4, s.z);
    expect(powered(a, oxA)).toBe(1);
    // Bolt's machine next to Ares' panel gets no power: grids work only inside a team
    const oxB = await build(b, 'oxygen', s.x + 4, s.z + 4);
    expect(powered(b, oxB)).toBe(0);
    expect(sol).toBeGreaterThan(0);
    // the race shows both teams, each with its own readiness
    const race = await a.wait(m => m.t === 'race' && m.rows.some((r: any[]) => r[2] === 'RED') && m.rows.some((r: any[]) => r[2] === 'BLUE'));
    expect(race.rows.find((r: any[]) => r[2] === 'RED')[5]).toBeGreaterThan(0);
    expect(race.rows.find((r: any[]) => r[2] === 'BLUE')[5]).toBe(0);
    // merging needs an alliance
    const blue = clanOf(a, 'BLUE'), red = clanOf(a, 'RED');
    expect((await a.act(() => a.send({ t: 'clan', act: 'merge', clan: blue.id }), m => m.t === 'err')).msg).toMatch(/allies/);
    await b.act(() => a.send({ t: 'clan', act: 'rel', clan: blue.id, rel: 'ally' }), m => m.t === 'clanOffer' && m.kind === 'ally');
    await a.act(() => b.send({ t: 'clan', act: 'answer', clan: red.id, yes: true }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'ally'));
    await srv.admin('level BLUE 3');
    const offer = await b.act(() => a.send({ t: 'clan', act: 'merge', clan: blue.id }), m => m.t === 'clanOffer' && m.kind === 'merge');
    expect(offer.clan).toBe(red.id);
    await a.act(() => b.send({ t: 'clan', act: 'answer', clan: red.id, yes: true }), m => m.t === 'clans' && m.clans.find((x: any) => x.tag === 'RED')?.members.length === 2 && !m.clans.some((x: any) => x.tag === 'BLUE'));
    // one team now: Ares' panel powers Bolt's machine, and the clan keeps the higher rocket level
    await b.wait(m => m.t === 'mods' && m.add?.some((x: number[]) => x[0] === oxB && x[6] === 1));
    expect(await srv.admin('level')).toMatch(/\[RED\] Red Rockets: rocket level 3/);
    a.close(); b.close();
  }, 90_000);
});

describe("Lev's levels", () => {
  let s2: TestServer;
  beforeAll(async () => { s2 = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_DEADLINE: '3', LEO_GYM_SECONDS: '1' }); });
  afterAll(async () => { await s2.stop(); });
  it('level 5 has a deadline (back to level 3), and a Gym makes you faster', async () => {
    const c = await Client.open(s2.port, { 'cf-connecting-ip': '10.9.2.1' });
    await c.join('Runner');
    const r5 = await c.act(() => s2.admin('level free 5'), m => m.t === 'ready' && m.r.level === 5);
    expect(r5.r.deadline).toBeGreaterThan(0);
    await c.wait(m => m.t === 'ready' && m.r.level === 3, 0, 8000);
    expect(await s2.admin('level')).toMatch(/rocket level 3/);
    expect(await s2.admin('times')).toMatch(/\[FREE\] L5 out of time: \d+ min play/); // ⏱️ level times are logged for tuning
    // Gym: build it next to a panel, train, get faster
    await s2.admin('teach Runner all'); await s2.admin('give Runner 300');
    const s = spot();
    await build(c, 'solar', s.x, s.z);
    const gym = await build(c, 'gym', s.x + 4, s.z);
    await c.walkTo(s.x + 4, s.z - 2.5);
    const y = await c.act(() => c.send({ t: 'gym', id: gym }), m => m.t === 'you' && m.you.training > 0);
    expect(y.you.training).toBeGreaterThan(0);
    const fit = await c.wait(m => m.t === 'you' && m.you.fitLeft > 500, 0, 6000);
    expect(fit.you.fitLeft).toBeLessThanOrEqual(600);
    c.close();
  }, 60_000);
});
