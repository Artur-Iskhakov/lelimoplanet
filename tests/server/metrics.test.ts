// 📊 Balance metrics: the host's `stats` shows play, Lab tasks and coins on gear per player.
import { afterAll, beforeAll, expect, it } from 'vitest';
import { SHOP_POS } from '../../shared/config';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

it('stats counts coins spent on gear', async () => {
  expect(await srv.admin('stats')).toMatch(/No play/);
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.33.0.1' });
  await c.join('Shopper');
  await srv.admin('give Shopper 100');
  await c.walkTo(SHOP_POS.x + 1, SHOP_POS.z + 2);
  await c.act(() => c.send({ t: 'buy', id: 'boots' }), m => m.t === 'you' && m.you.arts.boots === 1);
  const s = await srv.admin('stats 1');
  expect(s).toMatch(/shopper .*gear 30/);
  c.close();
}, 30_000);

it('feedback from the pause menu reaches the host', async () => {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.33.0.2' });
  await c.join('Critic');
  c.send({ t: 'feedback', face: 3, text: 'Toy Moon is fun!\nmore games' });
  await new Promise(r => setTimeout(r, 400));
  expect(await srv.admin('feedback')).toMatch(/critic: 😀 Toy Moon is fun! more games/);
  c.close();
}, 20_000);
