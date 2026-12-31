// 🔗 Two clans merge on a real server: nothing of the joining clan is lost (reward time, roles, storage, siege), and an old offer card
// can't agree to a merge. The clocks (10 minutes in a team) are set in the save file, not waited for.
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { TICK_HZ } from '../../shared/config';
import { DEPOSITS } from '../../shared/resources';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer, ip = 1;
beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.3', LEO_REL_COOLDOWN: '0', LEO_INCOME_EVERY: '1', LEO_SIEGE_FIRST: '99999', LEO_SHIELD_FIRST: '99999' }); });
afterAll(async () => { await srv.stop(); });
const player = async (name: string) => { const c = await Client.open(srv.port, { 'cf-connecting-ip': `10.71.0.${ip++}` }); expect((await c.join(name)).t).toBe('welcome'); return c; };
const clan = async (c: Client, m: object) => { const i = c.mark(); c.send({ t: 'clan', ...m }); await c.flush(); return c.msgs.slice(i); };
const clansOf = (c: Client) => [...c.msgs].reverse().find(m => m.t === 'clans')!.clans as any[];
const db = <T>(f: (d: DatabaseSync) => T) => { const d = new DatabaseSync(path.join(srv.dir, 'leo.db')); try { return f(d); } finally { d.close(); } };
const world = () => db(d => JSON.parse((d.prepare("SELECT value FROM kv WHERE key='world'").get() as any).value));
const prof = (k: string) => db(d => JSON.parse((d.prepare('SELECT data FROM players WHERE key=?').get(k) as any).data));
const H = 3600_000;

it('the joining clan keeps its reward time, roles, storage and siege', async () => {
  let a = await player('Ann'), b = await player('Ben'); const bea = await player('Bea');
  await clan(a, { act: 'create', name: 'Red Team', tag: 'RED' }); await clan(b, { act: 'create', name: 'Blue Team', tag: 'BLUE' });
  await clan(b, { act: 'invite', name: 'Bea' }); await clan(bea, { act: 'join', clan: 2 });
  await clan(b, { act: 'role', name: 'Bea', role: 'defender' });
  await clan(a, { act: 'rel', clan: 2, rel: 'ally' });
  await srv.stop();
  // the founder's time goes on, who joins starts to wait
  expect(prof('ben')).toMatchObject({ teamKey: 'c2', teamSince: Date.parse(prof('ben').createdAt) });
  expect(prof('bea').teamSince).toBeGreaterThan(Date.parse(prof('bea').createdAt));

  const w = world(), ore = DEPOSITS.find(d => d.kind === 'ore')!;
  const put = (type: string, x: number, z: number, owner: string, more = {}) => w.modules.push({ id: w.nextId++, type, x, z, rot: 0, owner, ...more });
  // RED has oxygen and water, BLUE has life and colony: together the level is ready
  const base = (owner: string, z0: number, types: string[]) => types.forEach((t, i) => { const x = 40 + (i % 5) * 18, z = z0 + Math.floor(i / 5) * 18; put('solar', x, z, owner); put(t, x + 5, z, owner); });
  base('ann', 40, [...Array(5).fill('oxygen'), ...Array(5).fill('pump')]); base('ben', 90, [...Array(5).fill('greenhouse'), ...Array(3).fill('habitat'), 'pad']);
  put('solar', ore.x + 5, ore.z, 'ann'); put('mine', ore.x, ore.z, 'ann'); put('beacon', 0, 60, 'ben', { occupiedBy: 1, occupiedUntil: Date.now() + H, occupiers: ['ann'] });
  w.teams = { c1: { level: 1, landed: false, res: { ore: 700, ice: 100, fuel: 5 }, libiRes: { ore: 11, ice: 12, fuel: 13 }, libi: 1 },
    c2: { level: 1, landed: false, res: { ore: 700, ice: 200, fuel: 5 }, libiRes: { ore: 50, ice: 60, fuel: 70 }, sieges: 3, turboUntil: 5e12, playSecs: 9 } };
  for (const c of w.clans) c.createdAt = new Date(Date.now() - 2 * H).toISOString();
  w.rels = { '1:2': { rel: 'ally', at: 0 } };
  db(d => {
    d.prepare("UPDATE kv SET value=? WHERE key='world'").run(JSON.stringify(w));
    for (const k of ['ann', 'ben', 'bea']) { const p = JSON.parse((d.prepare('SELECT data FROM players WHERE key=?').get(k) as any).data); p.teamSince = Date.now() - H; d.prepare('UPDATE players SET data=? WHERE key=?').run(JSON.stringify(p), k); }
  });
  await srv.restart(); a = await player('Ann'); b = await player('Ben'); // Bea stays offline
  expect(await srv.admin('siege BLUE')).not.toMatch(/No |no /);
  await clan(a, { act: 'merge', clan: 2 });
  const wrong = await clan(b, { act: 'answer', clan: 1, yes: true, kind: 'ally' }); // Yes on an old alliance card
  expect(wrong.find(m => m.t === 'err')?.msg).toMatch(/offer has changed/);
  expect(wrong.some(m => m.t === 'clanOffer' && m.kind === 'merge')).toBe(true);
  expect(clansOf(b).length).toBe(2);

  const i = b.mark(), landed = await b.act(() => b.send({ t: 'clan', act: 'answer', clan: 1, yes: true, kind: 'merge' }), m => m.t === 'gain');
  expect(landed.amount).toBeGreaterThan(0); // the ship lands at once, and Ben is paid
  expect(b.msgs.slice(i).some(m => m.t === 'sys' && /You joined this team just now/.test(m.text))).toBe(false);
  expect(clansOf(b)).toMatchObject([{ id: 1, members: ['ann', 'ben', 'bea'], roles: { bea: 'defender' } }]);
  expect(await b.wait(m => m.t === 'siege' && m.team === 'c1', i, 30_000)).toMatchObject({ tag: 'RED' });
  // the mine works on, and the stock above the cap stays
  await b.ticks(TICK_HZ * 2); // two rounds of the mine
  await srv.stop();
  const t = world().teams.c1;
  expect(t).toMatchObject({ level: 2, landed: true, libiRes: { ore: 61, ice: 72, fuel: 83 }, libi: 1, sieges: 4, turboUntil: 5e12 });
  expect(t.res.ore).toBeGreaterThanOrEqual(1400);
  expect(world().modules.find((m: any) => m.type === 'beacon').occupiedBy).toBeUndefined();
  const off = prof('bea'); expect(off.teamKey).toBe('c1'); expect(off.teamSince).toBeLessThan(Date.now() - H + 60_000);
}, 60_000);

it('a clan founded just now is no way round the 10-minute wait; a new leader gets the waiting offer', async () => {
  await srv.restart();
  const a = await player('Ann'), n = await player('Nina'), o = await player('Otto');
  await clan(n, { act: 'create', name: 'New Team', tag: 'NEW' });
  const id = clansOf(n).find(c => c.tag === 'NEW').id;
  await clan(n, { act: 'invite', name: 'Otto' }); await clan(o, { act: 'join', clan: id });
  await clan(a, { act: 'kick', name: 'bea' }); // room for two would be five
  await clan(a, { act: 'rel', clan: id, rel: 'ally' });
  const offer = await o.act(() => n.send({ t: 'clan', act: 'lead', name: 'Otto' }), m => m.t === 'clanOffer');
  expect(offer).toMatchObject({ kind: 'ally', clan: 1 });
  await clan(o, { act: 'answer', clan: 1, yes: true }); // no kind (an old client): as before
  await clan(a, { act: 'merge', clan: id });
  await clan(o, { act: 'answer', clan: 1, yes: true, kind: 'merge' });
  expect(clansOf(o)[0].members).toEqual(['ann', 'ben', 'nina', 'otto']);
  await srv.stop();
  expect(prof('nina')).toMatchObject({ teamKey: 'c1' });
  expect(prof('nina').teamSince).toBeGreaterThan(Date.parse(prof('nina').createdAt)); // counted from the founding
}, 40_000);
