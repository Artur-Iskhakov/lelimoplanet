import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { Client, startServer } from '../helpers';

it('imports old JSON saves into the database and repairs damage', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-mig-'));
  const salt = 'abc', hash = crypto.scryptSync('1234', salt, 32).toString('hex');
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify({
    oldie: { name: 'Oldie', salt, hash, coins: null, vault: 120, arts: { boots: 2, constructor: 'junk' }, mission: { i: 3, p: 0 } },
    // story v1 save on 'Super Scout' (index 18 then): v2 adds 2 Lab missions, v3 adds Smart Grid + Night Shift → index 22; v5 moves 'Upgrade!' behind it
    scout: { name: 'Scout', salt, hash, vault: 0, mission: { i: 18, p: 0 } },
    // story v2 save on 'First Breath' (index 19): nothing was inserted before it
    breath: { name: 'Breath', salt, hash, vault: 0, mission: { i: 19, p: 0 }, storyVer: 2 },
    // story v3 save on a bonus mission: v4 (mission engine v2) added bonus missions, so its progress starts again
    bonus: { name: 'Bonus', salt, hash, vault: 0, mission: { i: 40, p: 7 }, storyVer: 3 },
    // story v4 saves: past, on and right before the two missions that moved in v5
    hands: { name: 'Hands', salt, hash, vault: 0, mission: { i: 13, p: 0 }, storyVer: 4 },
    solo: { name: 'Solo', salt, hash, vault: 0, mission: { i: 23, p: 0 }, storyVer: 4 },
  }));
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules: [{ id: 1, type: 'solar', x: 40, z: 40, rot: 0, owner: 'oldie' }, { id: 2, type: 'constructor', x: 50, z: 50, rot: 0, owner: 'x' }], nextId: 3, landed: true }));
  const srv = await startServer({}, dir);
  const c = await Client.open(srv.port);
  const w = await c.join('Oldie', '1234');
  expect(w.t).toBe('welcome');
  expect(w.you.vault).toBe(120);
  expect(w.you.coins).toBe(0);
  expect(w.you.arts).toEqual({ boots: 2 });
  expect(w.mods.length).toBe(1);
  expect(fs.existsSync(path.join(dir, 'players.json.migrated'))).toBe(true);
  expect(fs.readdirSync(path.join(dir, 'backups')).length).toBeGreaterThan(0);
  expect((await srv.admin('backup'))).toMatch(/Backup saved/);
  // the Colony Ship had landed before rocket levels existed → the world goes on with level 2
  expect(await srv.admin('level')).toMatch(/rocket level 2/);
  expect(await srv.admin('level 1')).toMatch(/set to 1/);
  const s1 = await Client.open(srv.port, { 'cf-connecting-ip': '10.1.1.1' });
  expect((await s1.join('Scout', '1234')).you.mission.title).toBe('Super Scout');
  const s2 = await Client.open(srv.port, { 'cf-connecting-ip': '10.1.1.2' });
  expect((await s2.join('Breath', '1234')).you.mission.title).toBe('First Breath');
  const s3 = await Client.open(srv.port, { 'cf-connecting-ip': '10.1.1.3' });
  const b = (await s3.join('Bonus', '1234')).you.mission;
  expect(b.n).toBe(41);
  expect(b.prog).toBe(0);
  for (const [k, [name, title]] of [['Hands', 'First Contact'], ['Solo', 'Stage Complete']].entries()) {
    const s = await Client.open(srv.port, { 'cf-connecting-ip': `10.1.2.${k}` });
    expect((await s.join(name, '1234')).you.mission.title).toBe(title); s.close();
  }
  s1.close(); s2.close(); s3.close();
  c.close(); await srv.stop();
});
