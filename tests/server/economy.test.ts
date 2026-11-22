import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SHOP_POS } from '../../shared/config';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.stop(); });

describe('economy', () => {
  it('buy, upgrade and sell back with correct prices', async () => {
    const c = await Client.open(srv.port);
    await c.join('Buyer');
    await c.act(() => srv.admin('give Buyer 500'), m => m.t === 'you' && m.you.vault === 500);
    expect(c.you.vault).toBe(500);
    await c.walkTo(SHOP_POS.x + 1, SHOP_POS.z + 2);
    await c.act(() => c.send({ t: 'buy', id: 'boots' }), m => m.t === 'you' && m.you.arts.boots === 1);
    expect(c.you.vault).toBe(470);
    await srv.admin('teach Buyer motion'); // ⬆️ level 2 of Speed Boots needs the Aim & Motion research
    await c.act(() => c.send({ t: 'upgrade', id: 'boots' }), m => m.t === 'you' && m.you.arts.boots === 2);
    expect(c.you.vault).toBe(410); // level 2 costs 2 × 30
    await c.act(() => c.send({ t: 'sellback', id: 'boots' }), m => m.t === 'you' && !m.you.arts.boots);
    expect(c.you.coins + c.you.vault).toBe(410 + 45); // 50% of 90 paid
    c.close();
  });

  it('trade needs the exact offer id and price (no bait and switch)', async () => {
    const s = await Client.open(srv.port), b = await Client.open(srv.port);
    await s.join('Seller'); await b.join('Shopper');
    await s.act(() => srv.admin('give Seller 100'), m => m.t === 'you' && m.you.vault === 100);
    await b.act(() => srv.admin('give Shopper 300'), m => m.t === 'you' && m.you.vault === 300);
    await s.walkTo(SHOP_POS.x + 1, SHOP_POS.z + 2);
    await s.act(() => s.send({ t: 'buy', id: 'magnet' }), m => m.t === 'you' && m.you.arts.magnet === 1);
    const off = await b.act(() => s.send({ t: 'offer', to: b.welcome.id, id: 'magnet', price: 50 }), m => m.t === 'offer');
    await b.act(() => b.send({ t: 'offerReply', accept: true, offer: off.oid, price: 999 }), m => m.t === 'err' && /changed/.test(m.msg)); // wrong price → refused
    const si = s.mark();
    await b.act(() => b.send({ t: 'offerReply', accept: true, offer: off.oid, price: 50 }), m => m.t === 'you' && m.you.arts.magnet === 1);
    await s.wait(m => m.t === 'you' && !m.you.arts.magnet, si);
    await sleep(200);
    expect(b.you.vault).toBe(250);
    expect(s.you.vault).toBe(20 + 45); // 100 − 80 + (50 − 5 tax)
    s.close(); b.close();
  });

  it('progress survives a server restart', async () => {
    const c = await Client.open(srv.port);
    await c.join('Keeper', '5555');
    await c.act(() => srv.admin('give Keeper 77'), m => m.t === 'you' && m.you.vault === 77);
    c.close(); await sleep(300);
    await srv.restart();
    const d = await Client.open(srv.port);
    const w = await d.join('Keeper', '5555');
    expect(w.t).toBe('welcome');
    expect(w.you.vault).toBe(77);
    d.close();
  });
});
