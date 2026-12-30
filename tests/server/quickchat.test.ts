// 💬 Quick chat (BACKLOG E9): only phrase ids travel; typed text can never reach another player. Gifts go by player id.
import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { SAY, SAY_KEYS, sayForKey } from '../../shared/chat';
import { SHOP_POS } from '../../shared/config';
import { ClientMsgSchema } from '../../shared/schema';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
afterAll(async () => { await srv.stop(); });
const ok = (m: unknown) => ClientMsgSchema.safeParse(m).success;

describe('phrases', () => {
  it('every phrase has its own id, icon and key', () => {
    expect(new Set(SAY.map(s => s.id)).size).toBe(SAY.length);
    expect(new Set(SAY.map(s => s.icon)).size).toBe(SAY.length);
    expect(SAY_KEYS).toHaveLength(SAY.length);
    expect(sayForKey('Digit1')).toBe('hi'); expect(sayForKey('Equal')).toBe('bye'); expect(sayForKey('KeyW')).toBeUndefined();
  });
  it('the schema takes a phrase id and nothing else', () => {
    expect(ok({ t: 'say', k: 'hi' })).toBe(true);
    for (const bad of [{ t: 'chat', text: 'hello' }, { t: 'say', k: 'call me' }, { t: 'say', k: 'hi', text: 'call me' }, { t: 'say' }, { t: 'say', k: 'constructor' }]) expect(ok(bad)).toBe(false);
    expect(ok({ t: 'give', to: 1, amount: 5 })).toBe(true);
    for (const bad of [{ to: 1, amount: 0 }, { to: 1, amount: -5 }, { to: 1, amount: 1.5 }, { to: 'Bob', amount: 5 }, { to: 1, amount: 5, note: 'x' }]) expect(ok({ t: 'give', ...bad })).toBe(false);
  });
});

describe('server', () => {
  it('a phrase reaches the others; typed text reaches nobody; gifts move carried coins', async () => {
    const a = await Client.open(srv.port), b = await Client.open(srv.port);
    await a.join('Ada'); await b.join('Ben');
    const since = b.mark();
    a.send({ t: 'chat', text: 'my secret words' });
    a.send({ t: 'chat', text: '/give Ben 1' });
    a.send({ t: 'say', k: 'hi', text: 'my secret words' });
    const said = await b.act(() => a.send({ t: 'say', k: 'follow' }), m => m.t === 'say');
    expect(said).toMatchObject({ t: 'say', from: 'Ada', k: 'follow' });
    expect(JSON.stringify(b.msgs.slice(since))).not.toMatch(/secret/);
    expect(b.msgs.slice(since).filter(m => m.t === 'say')).toHaveLength(1);

    // carried coins: the host fills the Vault, the player takes 50 out at the shop
    await a.act(() => srv.admin('give Ada 50'), m => m.t === 'you' && m.you.vault >= 50);
    await a.walkTo(SHOP_POS.x + 1, SHOP_POS.z + 2);
    await a.act(() => a.send({ t: 'vault', op: 'wd', amount: 50 }), m => m.t === 'you' && m.you.vault === 0);
    const had = a.you.coins, benHad = b.you.coins;
    expect(had).toBeGreaterThanOrEqual(50);
    expect((await a.act(() => a.send({ t: 'give', to: b.welcome.id, amount: had + 1 }), m => m.t === 'err')).msg).toMatch(/Not enough/);
    expect((await a.act(() => a.send({ t: 'give', to: a.welcome.id, amount: 1 }), m => m.t === 'err')).msg).toMatch(/not online/);
    await b.act(() => a.send({ t: 'give', to: b.welcome.id, amount: 20 }), m => m.t === 'you' && m.you.coins === benHad + 20);
    await a.wait(m => m.t === 'you' && m.you.coins === had - 20);
    expect((await a.act(() => a.send({ t: 'give', to: b.welcome.id, amount: 1 }), m => m.t === 'err')).msg).toMatch(/Wait a moment/); // no gift floods
    a.close(); b.close();
  });

  it('at most 6 phrases in 10 seconds', async () => {
    const a = await Client.open(srv.port); await a.join('Speedy');
    const since = a.mark();
    for (let i = 0; i < 7; i++) a.send({ t: 'say', k: 'hi' });
    await a.wait(m => m.t === 'err' && /Slow down/.test(m.msg), since);
    expect(a.msgs.slice(since).filter(m => m.t === 'say')).toHaveLength(6);
    a.close();
  });

  it('`newplayers off` survives a restart; the environment password is not written to disk', async () => {
    const s = await startServer({ LEO_NO_BOTS: '1' });
    try {
      const old = await Client.open(s.port); expect((await old.join('Family')).t).toBe('welcome'); old.close();
      expect(await s.admin('newplayers off')).toMatch(/paused/);
      expect(JSON.parse(fs.readFileSync(path.join(s.dir, 'config.json'), 'utf8')).password).not.toBe('test');
      await s.restart();
      expect(await s.admin('newplayers')).toMatch(/paused/);
      const n = await Client.open(s.port); expect(await n.join('Stranger')).toMatchObject({ t: 'err' });
      const f = await Client.open(s.port); expect((await f.join('Family')).t).toBe('welcome'); f.close();
      expect(await s.admin('newplayers maybe')).toMatch(/Usage/);
      expect(await s.admin('newplayers on')).toMatch(/allowed/);
      const m = await Client.open(s.port); expect((await m.join('Stranger')).t).toBe('welcome'); m.close();
    } finally { await s.stop(); }
  });
});
