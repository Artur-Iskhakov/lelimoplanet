// Property test: whatever a client sends, the server stays up and money stays a sane number.
import * as fc from 'fast-check';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.stop(); });

const types = ['in', 'zap', 'buy', 'upgrade', 'sellback', 'vault', 'battle', 'ability', 'ride', 'offer', 'offerReply', 'emote', 'revive', 'build', 'demolish', 'super', 'crew', 'say', 'give', 'chat', 'join', 'shore', 'nope'];
const weird = fc.oneof(fc.constant('constructor'), fc.constant('__proto__'), fc.constant('toString'), fc.string(), fc.double(), fc.integer(), fc.constant(null), fc.constant(true), fc.constant(1e308), fc.constant(-1e308), fc.constant([]), fc.constant({}));
const msg = fc.record({ t: fc.constantFrom(...types), id: weird, m: weird, x: weird, y: weird, z: weird, amount: weird, op: fc.oneof(fc.constant('dep'), fc.constant('wd'), weird), a: weird, to: weird, price: weird, text: weird, yaw: weird, rot: weird, on: weird, k: weird, accept: weird, npc: weird, act: weird, kind: fc.oneof(fc.constantFrom('pool', 'shell', 'seen', 'arch', 'chest'), weird), i: weird }, { requiredKeys: ['t'] });

it('survives random messages', async () => {
  const c = await Client.open(srv.port);
  await c.join('Fuzzer');
  await srv.admin('give Fuzzer 1000');
  const samples = (await fc.sample(fc.array(msg, { minLength: 20, maxLength: 20 }), 40)).flat();
  for (let i = 0; i < samples.length; i++) { c.send(samples[i]); if (i % 50 === 0) await sleep(60); }
  await sleep(500);
  c.send({ t: 'vault', op: 'dep', amount: 1 }); await sleep(300);
  expect(Number.isFinite(c.you.coins) && c.you.coins >= 0).toBe(true);
  expect(Number.isFinite(c.you.vault) && c.you.vault >= 0).toBe(true);
  const d = await Client.open(srv.port);
  expect((await d.join('Checker')).t).toBe('welcome');
  expect(await srv.admin('players')).toMatch(/Checker/);
}, 60_000);
