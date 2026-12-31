// A server restart (deploy, crash, watchdog) must not log the children out: sessions are saved as SHA-256 hashes only.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.stop(); });

let ipN = 1;
const open = () => Client.open(srv.port, { 'cf-connecting-ip': `10.44.0.${ipN++}` });
async function login(name: string) { const c = await open(); const w = await c.join(name, '2468'); expect(w.t).toBe('welcome'); c.close(); return w.session as string; }
async function rejoin(name: string, token: string, pass = 'test') { const c = await open(); const r = await c.join(name, '', { token, pass }); c.close(); return r; }
/** every file of the save folder (database, WAL, backups, logs) as one text */
function saved(dir: string): string { return fs.readdirSync(dir, { withFileTypes: true }).map(e => (e.isDirectory() ? saved(path.join(dir, e.name)) : fs.readFileSync(path.join(dir, e.name), 'latin1'))).join('\n'); }

it('a rejoin by session token works after a restart; resetpin, forget, ban and a wrong room password still close it', async () => {
  const t = { stay: await login('Stay'), reset: await login('Reset'), gone: await login('Gone'), late: await login('LateReset'), lateGone: await login('LateGone'), bad: await login('Banned') };
  expect(await srv.admin('resetpin Reset')).toMatch(/next login/);
  expect(await srv.admin('forget Gone')).toMatch(/Forgotten/);
  await srv.restart();
  expect((await rejoin('Stay', t.stay)).t).toBe('welcome');
  // a rejoin gives a new token; the old one is dead (one session per name), also after another restart
  const again = await open(); const w2 = await again.join('Stay', '', { token: t.stay }); again.close();
  expect(w2.t).toBe('err'); expect(w2.msg).toMatch(/log in again/);
  // resetpin / forget BEFORE the restart: the token stays dead after it
  for (const [name, tok] of [['Reset', t.reset], ['Gone', t.gone]] as const) { const r = await rejoin(name, tok); expect(r.t, name).toBe('err'); expect(r.msg).toMatch(/log in again/); }
  // the token of one name never opens another
  expect((await rejoin('LateGone', t.late)).t).toBe('err');
  // the room password is still checked
  expect((await rejoin('LateReset', t.late, 'wrong')).msg).toMatch(/Wrong room password/);
  // resetpin / forget / ban AFTER the restart, on sessions that came from the database
  await srv.admin('resetpin LateReset'); await srv.admin('forget LateGone'); await srv.admin('ban Banned');
  for (const [name, tok] of [['LateReset', t.late], ['LateGone', t.lateGone], ['Banned', t.bad]] as const) expect((await rejoin(name, tok)).t, name).toBe('err');
  await srv.restart(); // ...and they do not come back with the next start
  for (const [name, tok] of [['LateReset', t.late], ['LateGone', t.lateGone], ['Banned', t.bad], ['Reset', t.reset], ['Gone', t.gone]] as const) expect((await rejoin(name, tok)).t, name).toBe('err');
  // no token on disk, anywhere (database, backups, logs): only its SHA-256
  const disk = saved(srv.dir);
  const live = await login('Stay');
  await srv.stop();
  const all = disk + saved(srv.dir);
  for (const tok of [...Object.values(t), live]) expect(all.includes(tok)).toBe(false);
  expect(all.includes(crypto.createHash('sha256').update(live).digest('hex'))).toBe(true);
}, 90_000);

it('an expired saved session is not accepted after a restart', async () => {
  const s2 = await startServer();
  try {
    const c = await Client.open(s2.port); const w = await c.join('Old', '2468'); c.close();
    await s2.stop();
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(path.join(s2.dir, 'leo.db'));
    expect((db.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number }).n).toBe(1);
    db.prepare('UPDATE sessions SET exp = ?').run(Date.now() - 1000); db.close();
    await s2.restart();
    const d = await Client.open(s2.port); const r = await d.join('Old', '', { token: w.session }); d.close();
    expect(r.t).toBe('err'); expect(r.msg).toMatch(/log in again/);
  } finally { await s2.stop(); }
}, 60_000);
