// VS-19: "Delete my player": PIN re-check, strict rate limit, the same `forget` path as the host console, tombstone, restore.
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { Database } from '../../server/store';
import { readTombstones } from '../../server/retention';
import { ClientMsgSchema } from '../../shared/schema';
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

describe('server: delete my player', () => {
  it('wrong PIN is rejected and nothing is deleted; the 4th try from one address in an hour is refused even with the right PIN', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.50.0.1' });
    expect((await a.join('Keepme', '2468')).t).toBe('welcome');
    for (let i = 0; i < 3; i++) {
      const r = await a.act(() => a.send({ t: 'deleteMe', pin: '1111' }), m => m.t === 'deleteResult');
      expect(r.ok).toBe(false); expect(r.msg).toMatch(/Wrong PIN/);
    }
    const r4 = await a.act(() => a.send({ t: 'deleteMe', pin: '2468' }), m => m.t === 'deleteResult');
    expect(r4.ok).toBe(false); expect(r4.msg).toMatch(/wait an hour/i);
    expect(a.closed).toBe(false);
    a.close();
    const b = await Client.open(s.port, { 'cf-connecting-ip': '10.50.0.2' });
    expect((await b.join('Keepme', '2468')).t).toBe('welcome'); // still there
    b.close();
  }, 60_000);

  it('right PIN: kicked, rows gone, tombstone written (no name), no name in logs, a restored save does not bring the player back', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' }); servers.push(s);
    const a = await Client.open(s.port, { 'cf-connecting-ip': '10.50.1.1' });
    expect((await a.join('Quokkaq', '2468')).t).toBe('welcome');
    a.send({ t: 'feedback', face: 3, text: 'plantedtext' });
    await a.flush();
    await s.admin('backup'); // a copy that still holds the player
    const backups = path.join(s.dir, 'backups');
    const copy = fs.readdirSync(backups).filter(f => f.endsWith('.db')).map(f => path.join(backups, f))[0];
    const keep = path.join(s.dir, 'copy-with-player.db'); fs.copyFileSync(copy, keep);
    const mark = s.out.join('').length;
    const r = await a.act(() => a.send({ t: 'deleteMe', pin: '2468' }), m => m.t === 'deleteResult');
    expect(r.ok).toBe(true);
    await a.act(() => {}, m => m.t === 'kicked');
    await new Promise(res => setTimeout(res, 400));
    expect(s.out.join('').slice(mark)).not.toMatch(/quokkaq/i);
    expect(readTombstones(s.dir)).toHaveLength(1);
    expect(fs.readFileSync(path.join(s.dir, 'tombstones.json'), 'utf8')).not.toMatch(/quokkaq/i);
    // restore the old copy: the tombstone forgets the player again at start
    await s.stop();
    fs.copyFileSync(keep, path.join(s.dir, 'restore.db'));
    await s.restart();
    const b = await Client.open(s.port, { 'cf-connecting-ip': '10.50.1.2' });
    expect((await b.join('Quokkaq', '9999')).t).toBe('welcome'); // a NEW player: the old PIN is gone with the old profile
    b.close();
    await s.stop();
    const db = (await Database.open(s.dir)).db;
    expect(dump(db)).not.toContain('plantedtext');
  }, 90_000);
});
