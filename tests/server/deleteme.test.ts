// VS-19: "Delete my player": PIN re-check, strict rate limit, the same `forget` path as the host console, tombstone, restore.
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Database } from '../../server/store';
import { readTombstones } from '../../server/retention';
import { ClientMsgSchema } from '../../shared/schema';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

const servers: TestServer[] = [];
afterAll(async () => { for (const s of servers) await s.stop(); });
const dump = (db: any) => {
  let s = '';
  for (const [t, cols] of [['players', 'key, data'], ['metrics', 'player, kind, info'], ['attempts', 'player, task, resp'], ['kv', 'key, value']] as const)
    for (const r of db.prepare(`SELECT ${cols} FROM ${t}`).all()) s += JSON.stringify(r) + '\n';
  return s.toLowerCase();
};

describe('deleteMe message shape', () => {
  it('needs exactly a 4-6 digit PIN', () => {
    expect(ClientMsgSchema.safeParse({ t: 'deleteMe', pin: '1234' }).success).toBe(true);
    for (const bad of [{ pin: 'abcd' }, { pin: '123' }, { pin: '1234567' }, { pin: '1234', name: 'x' }, {}]) expect(ClientMsgSchema.safeParse({ t: 'deleteMe', ...bad }).success).toBe(false);
  });
});

const del = (c: Client, pin: string) => c.act(() => c.send({ t: 'deleteMe', pin }), m => m.t === 'deleteResult' || m.t === 'kicked');
const logsOf = (s: TestServer) => fs.readdirSync(path.join(s.dir, 'logs')).map(f => fs.readFileSync(path.join(s.dir, 'logs', f), 'utf8')).join('\n');

/** join, make a clan and a solar panel (so there is a clan seat and a building to remove) */
async function setup(s: TestServer, name: string, ip: string, tag = 'ZQP') {
  const c = await Client.open(s.port, { 'cf-connecting-ip': ip });
  expect((await c.join(name, '2468')).t).toBe('welcome');
  await c.act(() => c.send({ t: 'clan', act: 'create', name: 'Gone Crew', tag, color: 2 }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === tag));
  let spot = { x: 0, z: 0 };
  find: for (let x = 30; x <= 80; x += 2) for (let z = 20; z <= 60; z += 2) if (placementError('solar', x, z, [], camps) === null) { spot = { x, z }; break find; }
  await c.act(() => s.admin(`give ${name} 300`), m => m.t === 'you' && m.you.vault >= 300);
  await c.walkTo(spot.x - 4, spot.z);
  const built = await c.act(() => c.send({ t: 'build', m: 'solar', x: spot.x, z: spot.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
  expect(built.t).toBe('mods');
  return c;
}

describe('server: delete my player', () => {
  it('wrong PIN is rejected and nothing is deleted; limits are per address AND name (3/h), plus 10/h per address', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.50.0.1' });
    expect((await a.join('Keepme', '2468')).t).toBe('welcome');
    const other = await Client.open(s.port, { 'cf-connecting-ip': '10.50.0.1' }); // same address, another player
    expect((await other.join('Keepsib', '2468')).t).toBe('welcome');
    for (let i = 0; i < 3; i++) {
      const r = await del(a, '1111');
      expect(r.ok).toBe(false); expect(r.msg).toMatch(/Wrong PIN/);
    }
    const r4 = await del(a, '2468'); // right PIN, but the 4th try for this name from this address
    expect(r4.ok).toBe(false); expect(r4.msg).toMatch(/wait an hour/i);
    expect(a.closed).toBe(false);
    expect((await del(other, '1111')).msg).toMatch(/Wrong PIN/); // another name on the same address: separate limit
    // the same name from another address: separate limit
    const b = await Client.open(s.port, { 'cf-connecting-ip': '10.50.0.2' });
    expect((await b.join('Keepme', '2468')).t).toBe('welcome');
    expect((await del(b, '1111')).msg).toMatch(/Wrong PIN/);
    b.close(); a.close(); other.close();
    // the address cap: 10 tries per hour in all (here 10 different names, one try each, then the 11th is refused)
    // (an address can register only 5 players an hour, so: 5 names x 2 tries = 10 tries, and the 11th is refused)
    const ip = '10.50.0.9'; const caps: Client[] = [];
    for (let i = 0; i < 5; i++) { const c = await Client.open(s.port, { 'cf-connecting-ip': ip }); expect((await c.join(`Capper${i}`, '2468')).t).toBe('welcome'); caps.push(c); }
    for (let round = 0; round < 2; round++) for (const c of caps) expect((await del(c, '1111')).msg).toMatch(/Wrong PIN/);
    expect((await del(caps[0], '1111')).msg).toMatch(/wait an hour/i);
    caps.forEach(c => c.close());
    const k = await Client.open(s.port, { 'cf-connecting-ip': '10.50.0.3' });
    expect((await k.join('Keepme', '2468')).t).toBe('welcome'); // still there
    k.close();
  }, 120_000);

  it('right PIN: kicked with deleted, rows gone, clan seat and building gone, tombstone (no name), no name in logs, a restored save does not bring the player back', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await setup(s, 'Quokkaq', '10.50.1.1');
    a.send({ t: 'feedback', face: 3, text: 'plantedtext' });
    await a.flush();
    expect(await s.admin('clans')).toMatch(/ZQP/);
    expect(await s.admin('buildings Quokkaq')).toMatch(/solar/);
    await s.admin('backup'); // a copy that still holds the player
    const backups = path.join(s.dir, 'backups');
    const copy = fs.readdirSync(backups).filter(f => f.endsWith('.db')).map(f => path.join(backups, f))[0];
    const keep = path.join(s.dir, 'copy-with-player.db'); fs.copyFileSync(copy, keep);
    const mark = s.out.join('').length;
    const r = await del(a, '2468');
    expect(r.t).toBe('kicked'); expect(r.deleted).toBe(true);
    await new Promise(res => setTimeout(res, 400));
    expect(s.out.join('').slice(mark)).not.toMatch(/quokkaq/i);
    expect(await s.admin('clans')).not.toMatch(/ZQP/);       // clan seat (the only member: the clan is gone)
    expect(await s.admin('buildings Quokkaq')).not.toMatch(/solar/); // building
    expect(readTombstones(s.dir)).toHaveLength(1);
    expect(fs.readFileSync(path.join(s.dir, 'tombstones.json'), 'utf8')).not.toMatch(/quokkaq/i);
    await s.stop();
    const live = dump((await Database.open(s.dir)).db);
    expect(live).not.toContain('plantedtext'); expect(live).not.toContain('quokkaq'); expect(live).not.toContain('zqp');
    // restore the old copy: the tombstone forgets the player again at start
    fs.copyFileSync(keep, path.join(s.dir, 'restore.db'));
    await s.restart();
    const b = await Client.open(s.port, { 'cf-connecting-ip': '10.50.1.2' });
    expect((await b.join('Quokkaq', '9999')).t).toBe('welcome'); // a NEW player: the old PIN is gone with the old profile
    b.close();
    await s.stop();
    expect(dump((await Database.open(s.dir)).db)).not.toContain('plantedtext');
  }, 120_000);

  it('two deleteMe at once run forget only once', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.50.2.1' });
    expect((await a.join('Twice', '2468')).t).toBe('welcome');
    a.send({ t: 'deleteMe', pin: '2468' }); a.send({ t: 'deleteMe', pin: '2468' });
    await a.wait(m => m.t === 'kicked', 0, 8000);
    await new Promise(r => setTimeout(r, 600));
    expect((logsOf(s).match(/\[forget\] done/g) ?? []).length).toBe(1);
    expect(readTombstones(s.dir)).toHaveLength(1);
  }, 60_000);

  it('the same nickname in a second tab: the old tab cannot delete; the new one can', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const t1 = await Client.open(s.port, { 'cf-connecting-ip': '10.50.3.1' });
    expect((await t1.join('Twotabs', '2468')).t).toBe('welcome');
    const t2 = await Client.open(s.port, { 'cf-connecting-ip': '10.50.3.1' });
    expect((await t2.join('Twotabs', '2468')).t).toBe('welcome'); // takes over; t1 is kicked
    await t1.wait(m => m.t === 'kicked', 0, 8000);
    t1.send({ t: 'deleteMe', pin: '2468' });
    await new Promise(r => setTimeout(r, 500));
    expect(readTombstones(s.dir)).toHaveLength(0); // nothing happened
    const r = await del(t2, '2468');
    expect(r.deleted).toBe(true);
    expect(readTombstones(s.dir)).toHaveLength(1);
  }, 60_000);

  it('console forget still works through forgetPlayer (clan seat and building too)', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await setup(s, 'Consolee', '10.50.4.1', 'ZQC');
    const out = await s.admin('forget Consolee');
    expect(out).toMatch(/Forgotten\. Rows removed: 1 profile.* 1 buildings, 1 clan seats/);
    await a.wait(m => m.t === 'kicked', 0, 8000);
    expect(readTombstones(s.dir)).toHaveLength(1);
    expect(await s.admin('clans')).not.toMatch(/ZQC/);
  }, 60_000);

  it('a reset PIN gets a clear message, not "Wrong PIN"', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.50.5.1' });
    expect((await a.join('Resetme', '2468')).t).toBe('welcome');
    await s.admin('resetpin Resetme');
    const r = await del(a, '2468');
    expect(r.ok).toBe(false); expect(r.msg).toMatch(/PIN was reset.*new PIN/);
    expect(readTombstones(s.dir)).toHaveLength(0);
  }, 60_000);

  it('deleteMe before join is ignored; a little astronaut is told to ask a grown-up', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.50.6.1' });
    a.send({ t: 'deleteMe', pin: '2468' });
    await new Promise(r => setTimeout(r, 400));
    expect(a.msgs.some(m => m.t === 'deleteResult')).toBe(false);
    expect(a.closed).toBe(false);
    const j = await a.join('Tinyone', '2468', { little: true });
    expect(j.t).toBe('welcome');
    const r = await del(a, '2468');
    expect(r.ok).toBe(false); expect(r.msg).toMatch(/Ask a grown-up/);
    expect(readTombstones(s.dir)).toHaveLength(0);
  }, 60_000);
});
