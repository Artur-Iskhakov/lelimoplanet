// Property test: whatever a client sends, the server stays up and money stays a sane number.
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { GLOWSIDE, GLOW_DX } from '../../shared/glowside';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.stop(); });

const types = ['in', 'zap', 'buy', 'upgrade', 'sellback', 'vault', 'battle', 'ability', 'ride', 'offer', 'offerReply', 'emote', 'revive', 'build', 'demolish', 'super', 'crew', 'say', 'give', 'chat', 'join', 'shore', 'flip', 'pearl', 'nope'];
const weird = fc.oneof(fc.constant('constructor'), fc.constant('__proto__'), fc.constant('toString'), fc.string(), fc.double(), fc.integer(), fc.constant(null), fc.constant(true), fc.constant(1e308), fc.constant(-1e308), fc.constant([]), fc.constant({}));
const msg = fc.record({ t: fc.constantFrom(...types), id: weird, m: weird, x: weird, y: weird, z: weird, amount: weird, op: fc.oneof(fc.constant('dep'), fc.constant('wd'), weird), a: weird, to: weird, price: weird, text: weird, yaw: weird, rot: weird, on: weird, k: weird, accept: weird, npc: weird, act: weird, kind: fc.oneof(fc.constantFrom('pool', 'shell', 'seen', 'arch', 'chest'), weird), i: weird }, { requiredKeys: ['t'] });

for (const glow of [false, ...(GLOWSIDE ? [true] : [])]) it(`survives random messages${glow ? ' from a player on the other side' : ''}`, async () => {
  const c = await Client.open(srv.port);
  const name = glow ? 'Fuzzglow' : 'Fuzzer';
  await c.join(name);
  await srv.admin(`give ${name} 1000`);
  if (glow) await srv.admin(`tp ${name} ${GLOW_DX + 30} 30`);
  const samples = (await fc.sample(fc.array(msg, { minLength: 20, maxLength: 20 }), 40)).flat();
  for (let i = 0; i < samples.length; i++) { c.send(samples[i]); if (i % 50 === 0) await sleep(60); }
  await sleep(500);
  c.send({ t: 'vault', op: 'dep', amount: 1 }); await sleep(300);
  expect(Number.isFinite(c.you.coins) && c.you.coins >= 0).toBe(true);
  expect(Number.isFinite(c.you.vault) && c.you.vault >= 0).toBe(true);
  const d = await Client.open(srv.port);
  expect((await d.join(glow ? 'Checkglow' : 'Checker')).t).toBe('welcome');
  expect(await srv.admin('players')).toMatch(glow ? /Checkglow/ : /Checker/);
}, 60_000);
