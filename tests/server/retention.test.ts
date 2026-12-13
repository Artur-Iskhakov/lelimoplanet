// VS-00b: data retention (pruning windows, forget, tombstones, log rule). Deterministic: temp dirs, fake clock, fake mtimes.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Database } from '../../server/store';
import { addTombstone, applyTombstones, forgetInDb, keyHash, pruneData, readTombstones, scrubWorld, emptyForget, RETENTION } from '../../server/retention';
import { log } from '../../server/log';
import { LAB_POS, SHOP_POS } from '../../shared/config';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

const DAY = 86400_000;
const NOW = Date.parse('2027-01-31T12:00:00Z');
const iso = (daysAgo: number) => new Date(NOW - daysAgo * DAY).toISOString();
const dirs: string[] = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-ret-')); dirs.push(d); return d; };
afterAll(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

/** A real database in a temp dir (the start-time prune/backup run on an empty one). */
async function open() { const dir = tmp(); const d = await Database.open(dir); return { dir, d, db: d.db }; }
const age = (f: string, days: number) => { const t = new Date(NOW - days * DAY); fs.utimesSync(f, t, t); };
const touch = (f: string, days: number, body = 'x') => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, body); age(f, days); };
const insMetric = (db: any, daysAgo: number, player: string, kind = 'min', info: string | null = null) =>
  db.prepare('INSERT INTO metrics (ts, player, kind, value, info) VALUES (?, ?, ?, 1, ?)').run(iso(daysAgo), player, kind, info);
const count = (db: any, sql: string, ...p: unknown[]) => db.prepare(sql).get(...p).n as number;

describe('pruneData windows', () => {
  it('metrics: 90 days, boundary exact', async () => {
    const { dir, db } = await open();
    insMetric(db, 91, 'a'); insMetric(db, 90.5, 'a'); insMetric(db, 89, 'a'); insMetric(db, 1, 'a');
    const c = pruneData(db, dir, NOW);
    expect(c.metrics).toBe(2);
    expect(count(db, 'SELECT COUNT(*) AS n FROM metrics')).toBe(2);
  });

  it('feedback text: NULLed after 30 days, face value stays until 90; other metrics keep their info', async () => {
    const { dir, db } = await open();
    insMetric(db, 31, 'a', 'feedback', 'old words'); insMetric(db, 29, 'a', 'feedback', 'new words');
    insMetric(db, 31, 'a', 'neuro_goal', 'card'); insMetric(db, 95, 'a', 'feedback', 'ancient');
    const c = pruneData(db, dir, NOW);
    expect(c.feedbackText).toBe(2);
    const rows = db.prepare("SELECT ts, info FROM metrics WHERE kind = 'feedback' ORDER BY ts").all() as any[];
    expect(rows).toHaveLength(2); // 95-day row is gone entirely (90-day rule)
    expect(rows.find(r => r.ts === iso(31))!.info).toBeNull();
    expect(rows.find(r => r.ts === iso(29))!.info).toBe('new words');
    expect((db.prepare("SELECT info FROM metrics WHERE kind = 'neuro_goal'").get() as any).info).toBe('card');
  });

  it('backups/: EVERY file older than 30 days by mtime (before-restore-*, -wal/-shm, odd names), younger ones stay', async () => {
    const { dir, db } = await open();
    const b = path.join(dir, 'backups');
    for (const n of ['before-restore-2026-01-01.db', 'before-restore-2026-01-01.db-wal', 'before-restore-2026-01-01.db-shm', 'leo-2026-01-01-00.db', 'notes.txt']) touch(path.join(b, n), 31);
    for (const n of ['before-restore-new.db', 'leo-2027-01-30-10.db', 'leo-2027-01-01-00.db']) touch(path.join(b, n), 29);
    const old = fs.readdirSync(b).filter(f => fs.statSync(path.join(b, f)).mtimeMs < NOW - 30 * DAY).length;
    const c = pruneData(db, dir, NOW);
    expect(c.backups).toBe(old);
    expect(c.backups).toBeGreaterThanOrEqual(5);
    const left = fs.readdirSync(b).filter(f => ['before-restore-new.db', 'leo-2027-01-30-10.db', 'leo-2027-01-01-00.db'].includes(f));
    expect(left).toHaveLength(3);
    expect(fs.readdirSync(b).some(f => f.startsWith('before-restore-2026') || f === 'notes.txt')).toBe(false);
  });

  it('leftover *.migrated and restore.db: pruned at 30 days; a fresh restore.db waiting for a restart is kept', async () => {
    const { dir, db } = await open();
    touch(path.join(dir, 'players.json.migrated'), 40); touch(path.join(dir, 'world.json.migrated'), 5);
    touch(path.join(dir, 'restore.db'), 40); touch(path.join(dir, 'restore.db.rejected'), 40);
    const c = pruneData(db, dir, NOW);
    expect(c.leftovers).toBe(3);
    expect(fs.existsSync(path.join(dir, 'world.json.migrated'))).toBe(true);
    for (const f of ['players.json.migrated', 'restore.db', 'restore.db.rejected']) expect(fs.existsSync(path.join(dir, f))).toBe(false);
    touch(path.join(dir, 'restore.db'), 1);
    pruneData(db, dir, NOW);
    expect(fs.existsSync(path.join(dir, 'restore.db'))).toBe(true);
  });

  it('touches nothing outside scope: live db, config, logs, other files, subfolders, young data', async () => {
    const { dir, db } = await open();
    const keepers = ['leo.db', 'config.json', 'tombstones-not-ours.txt', 'logs/leo-2026-01-01.log', 'other/old.db', 'players.json', 'backups/sub/old.db'];
    for (const k of keepers) if (k !== 'leo.db') touch(path.join(dir, k), 400);
    age(path.join(dir, 'leo.db'), 400);
    db.prepare("INSERT INTO players (key, data, updated_at) VALUES ('p', '{}', ?)").run(iso(500));
    db.prepare("INSERT INTO attempts (player, ts, topic, level, mode, ok, task, resp) VALUES ('p', ?, 't', 1, 'm', 1, '{}', '{}')").run(iso(500));
    db.prepare("INSERT INTO kv (key, value) VALUES ('x', 'y')").run();
    insMetric(db, 10, 'p');
    pruneData(db, dir, NOW);
    for (const k of keepers) expect(fs.existsSync(path.join(dir, k)), k).toBe(true);
    expect(count(db, 'SELECT COUNT(*) AS n FROM players WHERE key = ?', 'p')).toBe(1);
    expect(count(db, 'SELECT COUNT(*) AS n FROM attempts')).toBe(1); // attempts stay with the profile
    expect(count(db, 'SELECT COUNT(*) AS n FROM kv WHERE key = ?', 'x')).toBe(1);
    expect(count(db, 'SELECT COUNT(*) AS n FROM metrics')).toBe(1);
  });

  it('is idempotent and tombstones age out after 32 days', async () => {
    const { dir, db } = await open();
    expect(RETENTION.tombstoneDays).toBe(32);
    addTombstone(dir, 'oldone', NOW - 33 * DAY); addTombstone(dir, 'newone', NOW - 2 * DAY);
    expect(pruneData(db, dir, NOW).tombstones).toBe(1);
    expect(readTombstones(dir).map(t => t.h)).toEqual([keyHash('newone')]);
    expect(pruneData(db, dir, NOW)).toEqual({ metrics: 0, feedbackText: 0, backups: 0, leftovers: 0, tombstones: 0 });
  });

  it('a failing prune never throws and the other steps still run; the log has counts only', async () => {
    const { dir, db } = await open();
    touch(path.join(dir, 'players.json.migrated'), 40);
    const broken = { ...db, prepare: () => { throw new Error('boom: secretname'); } } as any;
    const lines: string[] = [];
    const e = vi.spyOn(log, 'error').mockImplementation((...a) => { lines.push(a.join(' ')); });
    const i = vi.spyOn(log, 'info').mockImplementation((...a) => { lines.push(a.join(' ')); });
    expect(() => pruneData(broken, dir, NOW)).not.toThrow();
    expect(fs.existsSync(path.join(dir, 'players.json.migrated'))).toBe(false); // file steps ran
    expect(lines.join('\n')).not.toMatch(/secretname|boom/);
    // unreadable backups dir entry / missing dir
    expect(() => pruneData(db, path.join(dir, 'nope'), NOW)).not.toThrow();
    e.mockRestore(); i.mockRestore();
  });
});

/** Seed a small world: players, metrics, attempts, buildings, a clan, a parent link. */
function seed(db: any) {
  const prof = (name: string, extra: object = {}) => db.prepare('INSERT INTO players (key, data, updated_at) VALUES (?, ?, ?)').run(name.toLowerCase(), JSON.stringify({ name, createdAt: '2020-01-01T00:00:00.000Z', ...extra }), iso(0));
  prof('Zorbo'); prof('Mum', {}); prof('Kid', { parent: 'zorbo' }); prof('Other', { parent: 'mum' });
  for (const p of ['zorbo', 'other']) {
    insMetric(db, 1, p, 'min'); insMetric(db, 1, p, 'feedback', `hi from ${p}`);
    db.prepare("INSERT INTO attempts (player, ts, topic, level, mode, ok, task, resp) VALUES (?, ?, 't', 1, 'm', 1, '{}', '{}')").run(p, iso(1));
  }
  const world = {
    modules: [{ id: 1, type: 'habitat', x: 0, z: 0, rot: 0, owner: 'zorbo' }, { id: 2, type: 'habitat', x: 5, z: 5, rot: 0, owner: 'other', occupiers: ['zorbo', 'other'] }],
    nextId: 3, landed: false,
    clans: [
      { id: 1, name: 'Duo', tag: 'DU', color: 1, leader: 'zorbo', members: ['zorbo', 'other'], createdAt: iso(2), joined: { zorbo: 1, other: 2 }, roles: { zorbo: 'x' } },
      { id: 2, name: 'Solo', tag: 'SO', color: 1, leader: 'zorbo', members: ['zorbo'], createdAt: iso(2) },
    ],
    rels: { '1:2': { rel: 'ally', at: 1 } },
  };
  db.prepare("INSERT INTO kv (key, value) VALUES ('world', ?)").run(JSON.stringify(world));
}
/** Every text column of every table, as one string. */
function dump(db: any) {
  let s = '';
  for (const [t, cols] of [['players', 'key, data'], ['metrics', 'player, kind, info'], ['attempts', 'player, task, resp'], ['kv', 'key, value']] as const)
    for (const r of db.prepare(`SELECT ${cols} FROM ${t}`).all()) s += JSON.stringify(r) + '\n';
  return s.toLowerCase();
}

describe('forget (DB level)', () => {
  it('removes every row for the callsign and nothing else', async () => {
    const { db } = await open();
    seed(db);
    const before = { others: count(db, "SELECT COUNT(*) AS n FROM metrics WHERE player = 'other'"), att: count(db, "SELECT COUNT(*) AS n FROM attempts WHERE player = 'other'") };
    const c = forgetInDb(db, 'ZORBO');
    expect(c).toMatchObject({ profiles: 1, metrics: 2, attempts: 1, buildings: 1, parentLinks: 1 });
    expect(dump(db)).not.toContain('zorbo'); // R3: a search of the live DB for the key finds nothing
    expect(count(db, "SELECT COUNT(*) AS n FROM metrics WHERE player = 'other'")).toBe(before.others);
    expect(count(db, "SELECT COUNT(*) AS n FROM attempts WHERE player = 'other'")).toBe(before.att);
    expect(count(db, 'SELECT COUNT(*) AS n FROM players')).toBe(3);
    const w = JSON.parse((db.prepare("SELECT value FROM kv WHERE key = 'world'").get() as any).value);
    expect(w.modules.map((m: any) => m.id)).toEqual([2]);
    expect(w.modules[0].occupiers).toEqual(['other']);
    expect(w.clans).toHaveLength(1);                       // Solo is disbanded (nobody left) ...
    expect(w.clans[0]).toMatchObject({ id: 1, leader: 'other', members: ['other'] }); // ... Duo's leadership passes on
    expect(w.rels).toEqual({});                            // relation to the disbanded clan is gone
    const kid = JSON.parse((db.prepare("SELECT data FROM players WHERE key = 'kid'").get() as any).data);
    expect(kid.parent).toBeUndefined();
    expect(JSON.parse((db.prepare("SELECT data FROM players WHERE key = 'other'").get() as any).data).parent).toBe('mum');
    expect(forgetInDb(db, 'zorbo')).toEqual(emptyForget()); // idempotent
  });

  it('scrubWorld on unknown key changes nothing', () => {
    const w: any = { modules: [{ id: 1, owner: 'a' }], clans: [{ id: 1, leader: 'a', members: ['a'] }] };
    expect(scrubWorld(w, 'zz').changed).toBe(false);
  });
});

describe('tombstones (R4)', () => {
  it('store the SHA-256 of the lower-case key and the date, never the name', () => {
    const dir = tmp();
    addTombstone(dir, 'ZoRbO', NOW);
    const raw = fs.readFileSync(path.join(dir, 'tombstones.json'), 'utf8');
    expect(raw).not.toMatch(/zorbo/i);
    expect(readTombstones(dir)).toEqual([{ h: keyHash('zorbo'), at: new Date(NOW).toISOString() }]);
    expect(keyHash('ZORBO')).toBe(keyHash('zorbo'));
  });

  it('after a restore, tombstones are re-applied at start', async () => {
    const dir = tmp();
    const d1 = await Database.open(dir);
    seed(d1.db);
    d1.db.close();
    addTombstone(dir, 'zorbo', NOW + DAY); // forgotten earlier; the restored save (seeded above) still has him
    const d2 = await Database.open(dir); // "start after restore"
    expect(dump(d2.db)).not.toContain('zorbo');
    expect(count(d2.db, 'SELECT COUNT(*) AS n FROM players')).toBe(3);
    expect(applyTombstones(d2.db, dir)).toBe(0); // nothing left to do
    d2.close();
  });

  it('a name registered again after forget survives the next start (only older data goes)', async () => {
    const dir = tmp();
    const d1 = await Database.open(dir);
    seed(d1.db);
    addTombstone(dir, 'zorbo', NOW);
    // the same name registers after the tombstone: new profile, new metrics, a new building
    d1.db.prepare('DELETE FROM players WHERE key = ?').run('zorbo');
    d1.db.prepare('INSERT INTO players (key, data, updated_at) VALUES (?, ?, ?)').run('zorbo', JSON.stringify({ name: 'Zorbo', createdAt: new Date(NOW + DAY).toISOString() }), iso(0));
    d1.db.prepare('INSERT INTO metrics (ts, player, kind, value, info) VALUES (?, ?, ?, 1, NULL)').run(new Date(NOW + 2 * DAY).toISOString(), 'zorbo', 'min');
    d1.db.prepare('INSERT INTO attempts (player, ts, topic, level, mode, ok, task, resp) VALUES (?, ?, ?, 1, ?, 1, ?, ?)').run('zorbo', new Date(NOW + 2 * DAY).toISOString(), 't', 'm', '{}', '{}');
    d1.close();
    const d2 = await Database.open(dir);
    expect(count(d2.db, "SELECT COUNT(*) AS n FROM players WHERE key = 'zorbo'")).toBe(1);
    expect(count(d2.db, "SELECT COUNT(*) AS n FROM metrics WHERE player = 'zorbo'")).toBe(1);   // the old rows went, the new one stays
    expect(count(d2.db, "SELECT COUNT(*) AS n FROM attempts WHERE player = 'zorbo'")).toBe(1);
    d2.close();
  });

  it('server: forget X, register a new X, restart: the new X and its data survive', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' });
    try {
      const a = await Client.open(s.port, { 'cf-connecting-ip': '10.55.0.1' });
      expect((await a.join('Revive', '1111')).t).toBe('welcome'); a.close();
      await s.admin('forget Revive');
      await new Promise(r => setTimeout(r, 1100)); // the new profile is strictly later than the tombstone
      const b = await Client.open(s.port, { 'cf-connecting-ip': '10.55.0.2' });
      expect((await b.join('Revive', '2222')).t).toBe('welcome');
      await s.admin('give Revive 77');
      await b.flush(); b.close();
      await new Promise(r => setTimeout(r, 2500)); // flush interval
      await s.restart();
      const c = await Client.open(s.port, { 'cf-connecting-ip': '10.55.0.3' });
      const w = await c.join('Revive', '2222'); // the new PIN still works: not erased
      expect(w.t).toBe('welcome');
      expect(w.you?.vault ?? (c.you?.vault)).toBe(77);
      c.close();
    } finally { await s.stop(); }
  }, 60_000);
});

describe('server: forget end to end', () => {
  const servers: TestServer[] = [];
  afterAll(async () => { for (const s of servers) await s.stop(); });

  it('forgets a live player (kicked, rows gone, tombstone), logs no callsign, survives a restart', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.44.0.1' });
    expect((await a.join('Quokkaz', '2468')).t).toBe('welcome');
    a.send({ t: 'feedback', face: 3, text: 'hello there' });
    await a.flush();
    const mark = s.out.join('').length;
    const out = await s.admin('forget Quokkaz');
    expect(out).toMatch(/Forgotten\. Rows removed: 1 profile/);
    await new Promise(r => setTimeout(r, 400));
    const fresh = s.out.join('').slice(mark);
    expect(fresh).not.toMatch(/quokkaz/i);
    const logs = fs.readdirSync(path.join(s.dir, 'logs')).map(f => fs.readFileSync(path.join(s.dir, 'logs', f), 'utf8')).join('\n');
    const afterForget = logs.slice(logs.lastIndexOf('[admin] forget'));
    expect(afterForget).toContain('[forget] done: profiles 1');
    expect(afterForget).not.toMatch(/quokkaz/i);
    expect(await s.admin('feedback')).not.toMatch(/quokkaz/i);
    expect(fs.readFileSync(path.join(s.dir, 'tombstones.json'), 'utf8')).not.toMatch(/quokkaz/i);
    expect(readTombstones(s.dir)).toHaveLength(1);
    // the name is free again, and it is a NEW profile (any PIN works)
    a.close();
    const b = await Client.open(s.port, { 'cf-connecting-ip': '10.44.0.2' });
    expect((await b.join('Quokkaz', '9999')).t).toBe('welcome');
    b.close();
    await s.stop();
    const db = (await Database.open(s.dir)).db;
    expect(dump(db)).not.toContain('hello there');
  }, 60_000);

  it('join, new, leave and auth log lines contain neither the nickname nor the IP (§8 log rule)', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1', LEO_PROXY: 'fly' }); servers.push(s);
    const ip = '10.77.5.9';
    const a = await Client.open(s.port, { 'fly-client-ip': ip });
    expect((await a.join('Mangoo', '2468')).t).toBe('welcome');
    a.close();
    const b = await Client.open(s.port, { 'fly-client-ip': ip });
    expect((await b.join('Mangoo', '0000')).t).toBe('err'); // wrong PIN is logged as an event
    b.close();
    await new Promise(r => setTimeout(r, 500));
    const logs = fs.readdirSync(path.join(s.dir, 'logs')).map(f => fs.readFileSync(path.join(s.dir, 'logs', f), 'utf8')).join('\n') + s.out.join('');
    expect(logs).toMatch(/\[join\]/); expect(logs).toMatch(/\[new\]/); expect(logs).toMatch(/\[auth\] wrong PIN/);
    expect(logs).not.toMatch(/mangoo/i);
    expect(logs).not.toContain(ip);
  }, 30_000);

  it('a full game (join, buy, clan, build, raid, research) leaves no planted name or IP in any log', async () => {
    const s = await startServer({ LEO_FREEZE_PHASE: '0.75', LEO_SHIELD_DAYS: '0', LEO_NO_BOTS: '1', LEO_NPC_RAID_CHANCE: '0', LEO_PROXY: 'fly' }); servers.push(s);
    const NAME = 'Zq7Planted', ip = '10.88.4.7';
    const c = await Client.open(s.port, { 'fly-client-ip': ip });
    expect((await c.join(NAME, '2468')).t).toBe('welcome');
    await c.act(() => s.admin(`give ${NAME} 200`), m => m.t === 'you' && m.you.vault >= 200);
    await c.walkTo(SHOP_POS.x + 1, SHOP_POS.z + 2);
    await c.act(() => c.send({ t: 'buy', id: 'boots' }), m => m.t === 'you' && m.you.arts.boots === 1);
    await c.act(() => c.send({ t: 'clan', act: 'create', name: 'Planted Crew', tag: 'ZQP', color: 2 }), m => m.t === 'clans' && m.clans.some((x: any) => x.tag === 'ZQP'));
    let spot = { x: 0, z: 0 };
    find: for (let x = 30; x <= 80; x += 2) for (let z = 20; z <= 60; z += 2) if (placementError('solar', x, z, [], camps) === null) { spot = { x, z }; break find; }
    await c.walkTo(spot.x - 4, spot.z);
    const built = await c.act(() => c.send({ t: 'build', m: 'solar', x: spot.x, z: spot.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    expect(built.t).toBe('mods');
    await c.walkTo(0, 0);
    expect(await s.admin(`npcraid ${NAME}`)).toMatch(/on their way/);
    await c.walkTo(LAB_POS.x + 2, LAB_POS.z + 2);
    await c.act(() => c.send({ t: 'study', open: true }), m => m.t === 'you' && m.you.studying);
    await c.act(() => c.send({ t: 'learnLevel', level: 0 }), m => m.t === 'you' && m.you.learn.level === 0);
    await c.act(() => c.send({ t: 'research', node: 'oxygen' }), m => m.t === 'you' && m.you.learn.research?.node === 'oxygen');
    await s.admin(`forget ${NAME}`);
    c.close();
    await new Promise(r => setTimeout(r, 600));
    const logs = fs.readdirSync(path.join(s.dir, 'logs')).map(f => fs.readFileSync(path.join(s.dir, 'logs', f), 'utf8')).join('\n') + s.out.join('');
    for (const k of ['[buy]', '[clan]', '[raid] Void Raiders', '[research]', '[join]']) expect(logs, k).toContain(k);
    expect(logs).not.toMatch(/Zq7Planted/i);
    expect(logs).not.toMatch(/planted crew/i);
    expect(logs).not.toContain(ip);
  }, 90_000);

  it('is not reachable through the proxy (headers) or without the token', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const tok = JSON.parse(fs.readFileSync(path.join(s.dir, 'config.json'), 'utf8')).adminToken;
    for (const h of [{ 'fly-client-ip': '1.2.3.4' }, { 'x-forwarded-for': '1.2.3.4' }, { 'cf-connecting-ip': '1.2.3.4' }, {}] as Record<string, string>[]) {
      const r = await fetch(`http://127.0.0.1:${s.port}/admin`, { method: 'POST', headers: { ...h, ...(Object.keys(h).length ? { 'x-admin-token': tok } : {}) }, body: 'forget someone' });
      expect(r.status).toBe(403);
    }
  }, 30_000);

  it('little astronauts: feedback text is dropped on the server (faces only)', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.44.0.3' });
    expect((await a.join('Tiny', '1111', { little: true })).t).toBe('welcome');
    a.send({ t: 'feedback', face: 3, text: 'secret words' });
    await a.flush();
    await new Promise(r => setTimeout(r, 300));
    const fb = await s.admin('feedback');
    expect(fb).toMatch(/tiny: 😀/);
    expect(fb).not.toMatch(/secret words/);
    a.close();
  }, 30_000);
});
