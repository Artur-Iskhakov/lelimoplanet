// 🧭 The story can be finished alone: areas seen before 'Scout Report' count, and a crew astronaut gives the 'Team Spirit' high-five.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { STORY } from '../../shared/missions';
import { biomeAt, heightAt } from '../../shared/terrain';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

/** A dry place in the middle of area b, away from the plaza. */
function areaSpot(b: number) {
  for (let x = -150; x <= 150; x += 6) for (let z = -150; z <= 150; z += 6) if (Math.hypot(x, z) > 45 && heightAt(x, z) > 1.6 && heightAt(x, z) < 15 && biomeAt(x, z) === b) return [x, z];
  throw new Error(`no spot in area ${b}`);
}

it('"Scout Report" counts the areas a scout saw before it', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.9.0.1' });
  await c.join('Mapper');
  for (const b of [0, 1]) { const [x, z] = areaSpot(b); await srv.admin(`tp Mapper ${x} ${z}`); await c.ticks(30); }
  const y = await c.act(() => srv.admin('mission Mapper m11'), m => m.t === 'you' && m.you.mission.title === 'Scout Report' && m.you.mission.prog === 2);
  expect(y.you.mission.count).toBe(3);
  const [x, z] = areaSpot(2);
  await c.act(() => srv.admin(`tp Mapper ${x} ${z}`), m => m.t === 'you' && m.you.mission.title === 'Golem Breaker');
  c.close();
});

it('"Team Spirit" works alone: V next to a friendly crew astronaut', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.9.0.2' });
  await c.join('Solo');
  await srv.admin('mission Solo m14');
  await c.act(() => c.send({ t: 'emote' }), m => m.t === 'emote');
  await c.flush(); expect(c.you.mission.title).toBe('Team Spirit'); // nobody near
  const next = STORY[STORY.findIndex(m => m.id === 'm14') + 1].title;
  await c.ticks(35); // one emote lasts 1.4 s
  const n = (await c.next('snap')).n.find((n: any[]) => n[1] === 0 && n[10]); // Terra Builders: friendly from the start
  await c.act(() => srv.admin(`tp Solo ${n[3]} ${n[5]}`), m => m.t === 'tp');
  await c.act(() => c.send({ t: 'emote' }), m => m.t === 'you' && m.you.mission.title === next);
  c.close();
});

it('"Upgrade!" comes after the Institute is open and its first research is done', () => {
  const at = (id: string) => STORY.findIndex(m => m.id === id);
  expect(at('m13')).toBeGreaterThan(at('m16b'));
  expect(at('m14')).toBeGreaterThan(at('m15')); // crews are introduced first
});

it('"Upgrade!" is done at once for a scout who already has a level 2 gadget (old saves meet it again after it moved)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-story-')), salt = 'abc', hash = crypto.scryptSync('1234', salt, 32).toString('hex');
  const i = STORY.findIndex(m => m.id === 'm13') - 1; // 'Super Scout'
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify({ upper: { name: 'Upper', salt, hash, vault: 0, arts: { boots: 2 }, superCharge: 100, mission: { i, p: 0 }, storyVer: 5 } }));
  const s = await startServer({ LEO_NO_BOTS: '1' }, dir);
  const c = await Client.open(s.port);
  expect((await c.join('Upper')).you.mission.title).toBe(STORY[i].title);
  await c.act(() => c.send({ t: 'super' }), m => m.t === 'you' && m.you.mission.title === STORY[i + 2].title);
  c.close(); await s.stop();
});
