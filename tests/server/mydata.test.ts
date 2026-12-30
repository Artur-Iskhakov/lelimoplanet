// 📦 GDPR tools: "Download my data", players who stopped playing, and nothing of a deleted parent left behind.
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterAll, describe, expect, it } from 'vitest';
import { ClientMsgSchema } from '../../shared/schema';
import { Client, startServer, type TestServer } from '../helpers';

const servers: TestServer[] = [];
afterAll(async () => { for (const s of servers) await s.stop(); });
const start = async (env: Record<string, string> = {}) => { const s = await startServer({ LEO_NO_BOTS: '1', ...env }); servers.push(s); return s; };
let ipN = 0;
const open = async (s: TestServer, name: string, extra = {}) => { const c = await Client.open(s.port, { 'cf-connecting-ip': `10.60.0.${++ipN}` }); expect((await c.join(name, '2468', extra)).t).toBe('welcome'); return c; };
const exp = (c: Client, pin: string) => c.act(() => c.send({ t: 'exportMe', pin }), m => m.t === 'exportResult');
/** change a saved profile while the server is stopped */
function edit(s: TestServer, key: string, fn: (p: any) => void) {
  const db = new DatabaseSync(path.join(s.dir, 'leo.db'));
  const p = JSON.parse((db.prepare('SELECT data FROM players WHERE key = ?').get(key) as any).data); fn(p);
  db.prepare('UPDATE players SET data = ? WHERE key = ?').run(JSON.stringify(p), key); db.close();
}
const keysOf = (s: TestServer) => { const db = new DatabaseSync(path.join(s.dir, 'leo.db')); const r = db.prepare('SELECT key FROM players ORDER BY key').all().map((x: any) => x.key); db.close(); return r; };
const daysAgo = (n: number) => new Date(Date.now() - n * 86400_000).toISOString();

describe('download my data', () => {
  it('message shape: exactly a 4-6 digit PIN', () => {
    expect(ClientMsgSchema.safeParse({ t: 'exportMe', pin: '1234' }).success).toBe(true);
    for (const bad of [{}, { pin: 'abcd' }, { pin: '1234', name: 'x' }]) expect(ClientMsgSchema.safeParse({ t: 'exportMe', ...bad }).success).toBe(false);
  });

  it('gives this player everything, no PIN hash, nobody else; wrong PIN and too many tries are refused; no name in the log', async () => {
    const s = await start();
    const other = await open(s, 'Wombatz'), a = await open(s, 'Quollq');
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Star Crew', tag: 'STC', color: 2 }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'STC'));
    a.send({ t: 'feedback', face: 3, text: 'my own words' }); other.send({ t: 'feedback', face: 1, text: 'other words' });
    await a.flush(); await other.flush();
    expect(await exp(a, '1111')).toMatchObject({ ok: false, msg: expect.stringMatching(/Wrong PIN/) });
    const r = await exp(a, '2468');
    expect(r.ok).toBe(true);
    expect(r.data).toMatchObject({ nickname: 'Quollq', clan: { tag: 'STC', leader: true }, buildings: [], answers: [] });
    expect(r.data.progress).toMatchObject({ name: 'Quollq', coins: expect.any(Number) });
    const text = JSON.stringify(r.data);
    expect(text).toContain('my own words'); expect(text).not.toContain('other words'); expect(text).not.toMatch(/wombatz/i);
    const saved = JSON.parse(fs.readFileSync(path.join(s.dir, 'config.json'), 'utf8')); expect(text).not.toContain(saved.adminToken);
    expect(r.data.progress.hash).toBeUndefined(); expect(r.data.progress.salt).toBeUndefined();
    expect((await exp(a, '2468')).ok).toBe(true);
    expect((await exp(a, '2468')).msg).toMatch(/wait an hour/i); // the 4th try
    expect(s.out.join('')).not.toMatch(/quollq/i);
    a.close(); other.close();
  });

  it('a little astronaut is told to ask a grown-up', async () => {
    const s = await start(); const a = await open(s, 'Tinyq', { little: true });
    expect(await exp(a, '2468')).toMatchObject({ ok: false, msg: 'Ask a grown-up to do this.' }); a.close();
  });
});

describe('forget a parent', () => {
  it('the goal they set (their name and words) leaves the child\'s profile too, live and saved', async () => {
    const s = await start();
    const dad = await open(s, 'Papaq'), kid = await open(s, 'Kidq');
    await kid.act(() => kid.send({ t: 'progress', act: 'parent', parent: 'papaq' }), m => m.t === 'progress');
    await dad.act(() => dad.send({ t: 'progress', act: 'goal', who: 'kidq', tasks: 5, reward: 'pancakes' }), m => m.t === 'progress');
    const mine = await exp(dad, '2468');
    expect(mine.data.goalsYouSet).toMatchObject([{ tasks: 5, reward: 'pancakes' }]); expect(JSON.stringify(mine.data)).not.toMatch(/kidq/i);
    await s.admin('forget Papaq');
    const v = await kid.act(() => kid.send({ t: 'progress', act: 'view' }), m => m.t === 'progress');
    expect(v.me.goal).toBeUndefined(); expect(v.me.parent).toBeUndefined();
    kid.close(); await s.stop();
    expect(fs.readFileSync(path.join(s.dir, 'leo.db')).toString('latin1')).not.toMatch(/papaq|pancakes/i);
  });
});

describe('players who stopped playing', () => {
  it('off by default; `inactive` only shows; with LEO_INACTIVE_MONTHS a player who stays keeps their parent', async () => {
    const s = await start();
    for (const n of ['Oldone', 'Oldparent', 'Oldgran', 'Freshkid', 'Banned1']) (await open(s, n)).close();
    await s.stop();
    for (const k of ['oldone', 'oldparent', 'oldgran', 'banned1']) edit(s, k, p => { p.lastSeen = daysAgo(400); });
    edit(s, 'freshkid', p => { p.parent = 'oldparent'; }); edit(s, 'oldparent', p => { p.parent = 'oldgran'; }); edit(s, 'banned1', p => { p.banned = true; });
    await s.restart();
    expect(await s.admin('inactive 1')).toMatch(/Usage/);
    const show = await s.admin('inactive 12');
    expect(show).toMatch(/^1 of 5 players/); expect(show).toMatch(/oldone/); expect(show).toMatch(/Nothing was deleted/);
    await s.stop(); expect(keysOf(s)).toEqual(['banned1', 'freshkid', 'oldgran', 'oldone', 'oldparent']);
    await s.restart({ LEO_INACTIVE_MONTHS: '12', LEO_INACTIVE_FIRST_MS: '50' });
    await expect.poll(() => s.out.join(''), { timeout: 8000 }).toMatch(/\[inactive\] players removed after 12 months: 1/);
    await s.stop(); expect(keysOf(s)).toEqual(['banned1', 'freshkid', 'oldgran', 'oldparent']);
  });
});
