// 🌗 Turning Glowside and Tide Shore off in a hurry (docs/DEPLOY.md): the same build, another value, and nothing of a player is lost.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Client, startServer, type TestServer } from '../helpers';
import { PEARLS } from '../../shared/glowFinds';
import { sideX } from '../../shared/glowside';
import { SHORE_SHELLS } from '../../shared/shore';
import { switchIn, withSwitches } from '../../shared/switches';

const meta = async (s: TestServer, page = '/') => /name="leo-switches" content="([^"]*)"/.exec(await (await fetch(`http://127.0.0.1:${s.port}${page}`)).text())?.[1];
const health = async (s: TestServer) => (await (await fetch(`http://127.0.0.1:${s.port}/health`)).json()).switches;

it('the page text: both values are read, junk is ignored', () => {
  for (const glowside of [true, false]) for (const lands of [true, false]) {
    const text = /content="([^"]*)"/.exec(withSwitches('<html><head></head></html>', { glowside, lands }))![1];
    expect([switchIn(text, 'glowside'), switchIn(text, 'lands')]).toEqual([glowside, lands]);
  }
  for (const junk of [null, undefined, '', 'glowside=2', 'xglowside=1', 'glowside=10']) expect(switchIn(junk, 'glowside')).toBeUndefined();
});

describe('one save through on, off and on again', () => {
  let srv: TestServer;
  beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1', LEO_GLOWSIDE: '', LEO_NEW_LANDS: '' }); }, 40_000); // '' = not set: the default of `main`
  afterAll(async () => { await srv?.stop(); });
  const enter = async () => { const c = await Client.open(srv.port); await c.join('Keeper'); return c; };
  const at = async (c: Client, x: number, z: number) => { await c.act(() => srv.admin(`tp Keeper ${x} ${z}`), m => m.t === 'tp'); c.send({ t: 'in', ...c.pos, yaw: 0, anim: 0 }); await c.flush(); };

  it('finds and coins stay; the page and /health always say what the server has', async () => {
    expect(await health(srv)).toEqual({ glowside: true, lands: true }); expect(await meta(srv)).toBe('glowside=1 lands=1'); expect(await meta(srv, '/spacemap.html')).toBe('glowside=1 lands=1');
    let c = await enter();
    await at(c, SHORE_SHELLS[0].x, SHORE_SHELLS[0].z);
    await c.act(() => c.send({ t: 'shore', kind: 'shell', i: 0 }), m => m.t === 'you' && m.you.shore.shells.length === 1);
    await at(c, sideX(PEARLS[0].x, true), PEARLS[0].z);
    await c.act(() => c.send({ t: 'pearl', i: 0 }), m => m.t === 'you' && m.you.glow.pearls.length === 1);
    await c.flush(); const coins = c.you.coins, name = c.you.name; expect(coins).toBeGreaterThan(0); c.close();

    // each one alone
    await srv.restart({ LEO_GLOWSIDE: '0' });
    expect(await health(srv)).toEqual({ glowside: false, lands: true }); expect(await meta(srv)).toBe('glowside=0 lands=1');
    c = await enter(); expect('glowside' in c.welcome).toBe(false); expect(c.welcome.newLands).toBe(true); expect(c.you.glow).toBeUndefined(); expect(c.you.shore.shells).toEqual([0]); expect(c.you.coins).toBe(coins); c.close();
    await srv.restart({ LEO_NEW_LANDS: '0' });
    c = await enter(); expect(c.welcome.glowside).toBe(true); expect('newLands' in c.welcome).toBe(false); expect(c.you.shore).toBeUndefined(); expect(c.you.glow.pearls).toEqual([0]); c.close();

    // both off: the player lands on the plaza, can play and save
    await srv.restart({ LEO_GLOWSIDE: '0', LEO_NEW_LANDS: '0' });
    expect(await meta(srv)).toBe('glowside=0 lands=0');
    c = await enter(); expect(Math.hypot(c.pos.x, c.pos.z)).toBeLessThan(20); expect(c.you.name).toBe(name); expect(c.you.coins).toBe(coins);
    await c.act(() => srv.admin('give Keeper 7'), m => m.t === 'you' && m.you.vault === 7); c.close();

    await srv.restart({});
    c = await enter(); expect(c.you).toMatchObject({ coins, vault: 7, shore: { shells: [0] }, glow: { pearls: [0] } }); c.close();
  }, 90_000);
});
