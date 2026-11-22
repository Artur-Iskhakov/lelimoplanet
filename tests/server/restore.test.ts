import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';

const servers: TestServer[] = [];
afterAll(async () => { for (const s of servers) await s.stop(); });

describe('restore.db (moving saves to a new server)', () => {
  it('replaces the live save on the next start and keeps the old one in backups/', async () => {
    const mac = await startServer(); servers.push(mac);
    const a = await Client.open(mac.port);
    expect((await a.join('Keeper', '2468')).t).toBe('welcome');
    a.close(); await mac.stop();

    const cloud = await startServer(); servers.push(cloud);
    const b = await Client.open(cloud.port);
    expect((await b.join('Other', '1357')).t).toBe('welcome');
    b.close(); await cloud.stop();

    fs.copyFileSync(path.join(mac.dir, 'leo.db'), path.join(cloud.dir, 'restore.db'));
    await cloud.restart();
    expect(fs.existsSync(path.join(cloud.dir, 'restore.db'))).toBe(false);
    expect(fs.readdirSync(path.join(cloud.dir, 'backups')).some(f => f.startsWith('before-restore-'))).toBe(true);
    const c = await Client.open(cloud.port);
    expect((await c.join('Keeper', '9999')).t).toBe('err'); // Keeper exists now: wrong PIN is refused
    c.close();
    const d = await Client.open(cloud.port);
    expect((await d.join('Keeper', '2468')).t).toBe('welcome');
    d.close();
  }, 60_000);

  it('refuses a file that is not SQLite and keeps the current save', async () => {
    const s = await startServer(); servers.push(s);
    const a = await Client.open(s.port);
    expect((await a.join('Stays', '1111')).t).toBe('welcome');
    a.close(); await s.stop();
    fs.writeFileSync(path.join(s.dir, 'restore.db'), 'not a database');
    await s.restart();
    expect(fs.existsSync(path.join(s.dir, 'restore.db.rejected'))).toBe(true);
    const b = await Client.open(s.port);
    expect((await b.join('Stays', '1111')).t).toBe('welcome');
    b.close();
  }, 60_000);
});
