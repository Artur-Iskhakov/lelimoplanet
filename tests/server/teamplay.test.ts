// The ☄️ Meteor Shield fund (a threshold public good) on a real server.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_SHIELD_FIRST: '1', LEO_SHIELD_SECONDS: '4', LEO_SHIELD_EVERY: '3', LEO_SHIELD_MIN: '2', LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });

describe('meteor shield (public good)', () => {
  it('funded → everyone online gets the multiplied share, free riders too; not funded → refund + storm', async () => {
    const a = await Client.open(srv.port, { 'cf-connecting-ip': '10.6.0.1' });
    await a.join('Giver');
    const b = await Client.open(srv.port, { 'cf-connecting-ip': '10.6.0.2' });
    await b.join('Rider');
    await a.act(() => srv.admin('give Giver 100'), m => m.t === 'you' && m.you.vault >= 100);
    const open = await a.wait(m => m.t === 'shield' && m.state === 'open', 0, 8000);
    expect(open.target).toBe(30);
    const noMoney = await b.act(() => b.send({ t: 'fund', amount: 50 }), m => m.t === 'err');
    expect(noMoney.msg).toMatch(/Not enough/);
    for (let i = 0; i < 6; i++) a.send({ t: 'fund', amount: 5 });
    const full = await a.act(() => a.send({ t: 'fund', amount: 5 }), m => m.t === 'err');
    expect(full.msg).toMatch(/fully funded/);
    const done = await b.wait(m => m.t === 'shield' && m.state === 'done', b.mark(), 8000);
    expect(done.fund).toBe(30);
    expect(done.text).toMatch(/free rider/);
    // 30 × 1.6 ÷ 2 = 24 each — the rider gave nothing and still got 24
    const rider = await b.wait(m => m.t === 'you' && m.you.vault === 24, 0, 3000);
    expect(rider.you.vault).toBe(24);
    const giver = await a.wait(m => m.t === 'you' && m.you.vault === 100 - 30 + 24, 0, 3000);
    expect(giver.you.vault).toBe(94);
    // next storm: nobody gives → coins back (none), storm message
    const failed = await a.wait(m => m.t === 'shield' && m.state === 'failed', a.mark(), 15000);
    expect(failed.text).toMatch(/shield failed/);
    a.close(); b.close();
  }, 40_000);
});
