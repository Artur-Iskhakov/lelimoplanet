import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, sleep, startServer, type TestServer } from '../helpers';
import { GAME_VERSION } from '../../shared/config';

let srv: TestServer;
beforeAll(async () => { srv = await startServer(); });
afterAll(async () => { await srv.stop(); });

describe('security', () => {
  it('ignores fake catalogue ids (prototype keys) and keeps money finite', async () => {
    const c = await Client.open(srv.port);
    expect((await c.join('Hacker')).t).toBe('welcome');
    for (const t of ['buy', 'upgrade', 'sellback']) for (const id of ['constructor', '__proto__', 'toString', 'hasOwnProperty', '']) c.send({ t, id });
    c.send({ t: 'build', m: 'constructor', x: 40, z: 40, rot: 0 });
    c.send({ t: 'offer', to: 1, id: 'constructor', price: 5 });
    c.send({ t: 'vault', op: 'dep', amount: Number.NaN });
    c.send('{"t":"in","x":1e309,"y":0,"z":0,"yaw":0,"anim":0}');
    c.send('not json'); c.send('{"t":"zap"}'); c.send('[]'); c.send('null');
    await sleep(400);
    c.send({ t: 'vault', op: 'dep', amount: 1 });
    await sleep(300);
    expect(Number.isFinite(c.you.coins)).toBe(true);
    expect(Number.isFinite(c.you.vault)).toBe(true);
    expect(c.you.arts).toEqual({});
    c.close();
    const d = await Client.open(srv.port);
    expect((await d.join('Second')).t).toBe('welcome'); // the world still works for others
    d.close();
  });

  it('answers a broken URL with 400 instead of crashing', async () => {
    const r = await fetch(`http://127.0.0.1:${srv.port}/%FF`);
    expect(r.status).toBe(400);
    expect((await fetch(`http://127.0.0.1:${srv.port}/`)).status).toBe(200);
  });

  it('blocks an address after 5 wrong room passwords', async () => {
    const hdr = { 'cf-connecting-ip': '203.0.113.7' };
    for (let i = 0; i < 5; i++) {
      const c = await Client.open(srv.port, hdr);
      c.send({ t: 'join', name: 'Guess', pin: '1234', pass: 'wrong' + i, ver: GAME_VERSION });
      expect((await c.wait(m => m.t === 'err')).msg).toMatch(/Wrong room password/);
    }
    const c = await Client.open(srv.port, hdr);
    c.send({ t: 'join', name: 'Guess', pin: '1234', pass: 'test', ver: GAME_VERSION });
    expect((await c.wait(m => m.t === 'err')).msg).toMatch(/Too many wrong passwords/);
    const other = await Client.open(srv.port, { 'cf-connecting-ip': '198.51.100.1' }); // a friend elsewhere is not blocked
    expect((await other.join('Friend')).t).toBe('welcome');
    other.close();
  });

  it('wrong PINs lock the name only for the guessing address', async () => {
    const owner = await Client.open(srv.port, { 'cf-connecting-ip': '192.0.2.10' });
    expect((await owner.join('Owner', '4321')).t).toBe('welcome');
    owner.close(); await sleep(200);
    for (let i = 0; i < 5; i++) {
      const c = await Client.open(srv.port, { 'cf-connecting-ip': '192.0.2.66' });
      expect((await c.join('Owner', String(1000 + i))).msg).toMatch(/Wrong PIN/);
    }
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '192.0.2.66' });
    expect((await c.join('Owner', '4321')).msg).toMatch(/Too many wrong PINs/);
    const back = await Client.open(srv.port, { 'cf-connecting-ip': '192.0.2.10' });
    expect((await back.join('Owner', '4321')).t).toBe('welcome');
    back.close();
  });

  it('admin console works only locally with the token', async () => {
    expect(await srv.admin('help')).toMatch(/Commands/);
    const r1 = await fetch(`http://127.0.0.1:${srv.port}/admin`, { method: 'POST', headers: { 'x-admin-token': 'nope' }, body: 'help' });
    expect(r1.status).toBe(403);
    const tok = JSON.parse(require('node:fs').readFileSync(require('node:path').join(srv.dir, 'config.json'), 'utf8')).adminToken;
    const r2 = await fetch(`http://127.0.0.1:${srv.port}/admin`, { method: 'POST', headers: { 'x-admin-token': tok, 'cf-connecting-ip': '1.2.3.4' }, body: 'help' });
    expect(r2.status).toBe(403); // through the tunnel: never
  });

  it('closes sockets that never join', async () => {
    const c = await Client.open(srv.port);
    await sleep(11_000);
    expect(c.closed).toBe(true);
  }, 20_000);
});

describe('Tailscale Funnel mode (permanent link)', () => {
  let ts: TestServer;
  beforeAll(async () => { ts = await startServer({ LEO_PROXY: 'tailscale' }); });
  afterAll(async () => { await ts.stop(); });
  it('uses the address tailscaled adds, ignores a faked CF header, and never opens the admin console', async () => {
    // the guesser changes CF-Connecting-IP every time, but the real (last X-Forwarded-For) address stays the same
    for (let i = 0; i < 5; i++) {
      const c = await Client.open(ts.port, { 'cf-connecting-ip': `10.9.9.${i}`, 'x-forwarded-for': `1.1.1.${i}, 203.0.113.50` });
      c.send({ t: 'join', name: 'Guess', pin: '1234', pass: 'wrong' + i, ver: GAME_VERSION });
      expect((await c.wait(m => m.t === 'err')).msg).toMatch(/Wrong room password/);
    }
    const c = await Client.open(ts.port, { 'cf-connecting-ip': '10.9.9.99', 'x-forwarded-for': '203.0.113.50' });
    c.send({ t: 'join', name: 'Guess', pin: '1234', pass: 'test', ver: GAME_VERSION });
    expect((await c.wait(m => m.t === 'err')).msg).toMatch(/Too many wrong passwords/);
    const tok = JSON.parse(require('node:fs').readFileSync(require('node:path').join(ts.dir, 'config.json'), 'utf8')).adminToken;
    for (const h of [{ 'x-forwarded-for': '203.0.113.50' }, { 'tailscale-funnel-request': '?1' }]) {
      const r = await fetch(`http://127.0.0.1:${ts.port}/admin`, { method: 'POST', headers: { 'x-admin-token': tok, ...h }, body: 'help' });
      expect(r.status).toBe(403);
    }
    expect(await ts.admin('help')).toMatch(/Commands/);
  });
});
