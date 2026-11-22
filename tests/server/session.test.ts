import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.stop(); });

describe('sessions', () => {
  it('re-joins with the session token instead of the PIN', async () => {
    const a = await Client.open(srv.port);
    const w = await a.join('Traveler', '2468');
    a.close(); await sleep(200);
    const b = await Client.open(srv.port);
    expect((await b.join('Traveler', '', { token: w.session })).t).toBe('welcome');
    b.close();
  });

  it('a new login takes over a stuck old connection', async () => {
    const a = await Client.open(srv.port);
    await a.join('Twin', '1111');
    const b = await Client.open(srv.port);
    expect((await b.join('Twin', '1111')).t).toBe('welcome');
    expect((await a.wait(m => m.t === 'kicked')).msg).toMatch(/another window/);
    b.close();
  });

  it('a wrong token falls back to asking for the PIN', async () => {
    const c = await Client.open(srv.port);
    expect((await c.join('Nobody', '', { token: 'x'.repeat(32) })).msg).toMatch(/log in again/);
  });

  it('cooldowns are kept when you rejoin', async () => {
    const a = await Client.open(srv.port);
    await a.join('Cool', '1357');
    await a.act(() => srv.admin('give Cool 200'), m => m.t === 'you' && m.you.vault === 200);
    // teleport stone: walk to the shop and buy
    await a.walkTo(1, -7);
    await a.act(() => a.send({ t: 'buy', id: 'teleport' }), m => m.t === 'you' && m.you.arts.teleport === 1);
    await a.act(() => a.send({ t: 'ability', a: 'teleport' }), m => m.t === 'you' && m.you.cd.teleport > 50);
    a.close(); await sleep(300);
    const b = await Client.open(srv.port);
    const w = await b.join('Cool', '1357');
    expect(w.you.cd.teleport).toBeGreaterThan(50);
    b.close();
  });
});
