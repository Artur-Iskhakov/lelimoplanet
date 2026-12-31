// 🌗 The flip on the server (docs/specs/glowside.md, slice 2a): criteria 1, 3-8, 17.
// Part 1 runs the World in this process (a clock we move by hand); part 2 talks to real servers over WebSocket.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { process.env.LEO_GLOWSIDE = '1'; });

import { LAVA_Y, VOLCANO } from '../../shared/config';
import { mulberry32 } from '../../shared/rng';
import { BotKind, LifeState } from '../../shared/protocol';
import { biomeAt, heightAt, slopeAt } from '../../shared/terrain';
import { resolveCollision, setDynamicSolids } from '../../shared/world';
import { moduleSolids } from '../../shared/buildings';
import { STORY } from '../../shared/missions';
import { PEARLS, PEARL_COINS } from '../../shared/glowFinds';
import { BURROWS, CALL_COINS, CREATURE_COINS, FLOWERS, FLOWER_COINS } from '../../shared/glowLife';
import { FLIP_PAUSE, FLIP_REACH, FLIP_STONES, GLOW_ALLOWED, GLOW_BIOME, GLOW_DX, inGlow, sideX } from '../../shared/glowside';
import { Client, startServer, type TestServer } from '../helpers';

type W = import('../../server/room').World;
type P = import('../../server/room').Player;
const STONE = FLIP_STONES[1];

describe('World (in this process, the flip is on)', () => {
  let w: W, db: import('../../server/store').Database, dir: string, now = 1_800_000_000_000, nextId = 1;
  let newPlayer: typeof import('../../server/room').newPlayer, migrateProfile: typeof import('../../server/store').migrateProfile;
  let metrics: string[] = [];
  const out = new Map<number, any[]>();
  const run = (secs: number) => { for (let i = 0; i < Math.round(secs * 20); i++) w.tick(); };
  const place = (p: P, x: number, z: number) => { p.x = x; p.z = z; p.y = heightAt(x, z); p.prevX = x; p.prevZ = z; p.tpPending = null; };
  function join(name: string, x: number, z: number, profile: Record<string, unknown> = {}) {
    const id = nextId++, sent: any[] = []; out.set(id, sent);
    const ws = { readyState: 1, bufferedAmount: 0, send(s: string) { sent.push(JSON.parse(s)); }, close() {} } as unknown as import('ws').WebSocket;
    const p = newPlayer(id, ws, migrateProfile({ name, salt: '', hash: '', createdAt: new Date().toISOString(), mission: { i: STORY.length, p: 0 }, ...profile }), '10.9.1.' + id);
    w.add(p); place(p, x, z);
    return p;
  }
  const msgs = (p: P, t: string) => out.get(p.id)!.filter(m => m.t === t);
  const calm = () => { w.bots = []; w.npcs = []; w.items.clear(); };

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] });
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(5));
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { Database, Store, WorldSave, migrateProfile: mig } = await import('../../server/store');
    const room = await import('../../server/room');
    newPlayer = room.newPlayer; migrateProfile = mig;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-glow-'));
    db = await Database.open(dir);
    w = new room.World(new Store(db), () => undefined, new WorldSave(db));
    w.metric = (_p, kind) => { metrics.push(kind); };
  });
  afterAll(() => { try { db.close(); } catch { /* closed */ } vi.useRealTimers(); vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });


  it('slice 2b, criterion 20: a pearl is paid once, only near it and only on the other side; the profile remembers it', () => {
    calm(); metrics = [];
    const at = PEARLS[2], p = join('Pearl', at.x, at.z), c0 = p.profile.coins, pick = (i: number) => { p.pearlGuard = undefined; w.onPearl(p, i); };
    pick(2); expect(p.profile.glow).toBeUndefined(); // the same spot on the normal side
    place(p, sideX(at.x + 9, true), at.z); pick(2); expect(p.profile.glow).toBeUndefined(); // too far
    place(p, sideX(at.x + 3, true), at.z); pick(2); pick(2); pick(3); pick(99);
    expect(p.profile.glow).toEqual({ pearls: [2] }); expect(p.profile.coins).toBe(c0 + PEARL_COINS); expect(w.you(p).glow).toEqual({ pearls: [2], flowers: [], seen: [], call: null });
    expect(msgs(p, 'gain').length).toBe(1);
    for (const [i, q] of PEARLS.entries()) { place(p, sideX(q.x, true), q.z); pick(i); }
    expect([...p.profile.glow!.pearls].sort((a, b) => a - b)).toEqual(PEARLS.map((_, i) => i)); expect(p.profile.coins).toBe(c0 + 12 * PEARL_COINS);
    w.onPearl(p, 0); w.onPearl(p, 0); w.onPearl(p, 0); expect(p.pearlGuard!.times.length).toBe(2); // two a second are looked at, the rest is dropped
  });
  it('slice 3b, criteria 11 and 12: a flower and a creature are paid once, near and on the other side; the call is offered, left, taken and paid once', () => {
    calm(); metrics = [];
    const f = FLOWERS[0], p = join('Gardener', f.x, f.z), c0 = p.profile.coins;
    const find = (k: 'flower' | 'life', i: number) => { p.pearlGuard = undefined; w.onGlowFind(p, k, i); }, call = (a: 'yes' | 'no' | 'led', i = -1) => { p.pearlGuard = undefined; w.onGlowCall(p, a, i); }, at = (q: { x: number; z: number }) => place(p, sideX(q.x, true), q.z);
    find('flower', 0); call('yes'); expect(p.profile.glow).toBeUndefined(); // at home
    at(f); call('yes'); expect(w.you(p).glow!.call).toBeNull(); find('flower', 1); expect(p.profile.glow?.flowers).toBeUndefined(); // nothing offered yet; too far from flower 1
    find('flower', 0); find('flower', 0); expect(p.profile.coins).toBe(c0 + FLOWER_COINS); expect(w.you(p).glow!.call).toEqual({ s: 'offer', led: [] });
    at(BURROWS[0]); find('life', 0); find('life', 0); find('life', 1); expect(p.profile.glow!.seen).toEqual([0]); const c1 = c0 + FLOWER_COINS + CREATURE_COINS; expect(p.profile.coins).toBe(c1);
    call('no'); expect(w.you(p).glow!.call).toBeNull(); call('yes'); expect(w.you(p).glow!.call).toBeNull();
    now += 86_400_000; expect(w.you(p).glow!.call!.s).toBe('offer'); call('yes'); call('led', 3); expect(w.you(p).glow!.call).toEqual({ s: 'on', led: [] });
    for (const i of [0, 0, 1, 2, 3]) { at(FLOWERS[i]); call('led', i); }
    expect(w.you(p).glow!.call).toEqual({ s: 'done', led: [0, 1, 2] }); expect(p.profile.coins).toBe(c1 + CALL_COINS);
    call('no'); call('yes'); now += 86_400_000; expect(w.you(p).glow!.call!.s).toBe('done');
    expect(metrics.filter(k => k.startsWith('glow'))).toEqual(['glow_flower', 'glow_creature']); w.remove(p);
  });
  it('criteria 3, 4, 17: in only at a stone, home from anywhere at once, one counter for each flip', () => {
    calm(); metrics = [];
    const p = join('Flipper', STONE.x + FLIP_REACH + 0.1, STONE.z); run(FLIP_PAUSE);
    w.onFlip(p, 1); expect(inGlow(p.x)).toBe(false); expect(msgs(p, 'err').at(-1).msg).toMatch(/flip stone/);
    place(p, STONE.x + 3, STONE.z); p.hover = true;
    w.onFlip(p, 1);
    expect(p.x).toBeCloseTo(STONE.x + 3 + GLOW_DX, 6); expect(p.hover).toBe(false);
    expect(msgs(p, 'tp').at(-1).x).toBeCloseTo(p.x, 6);
    w.onFlip(p, 1); expect(p.x).toBeCloseTo(STONE.x + 3 + GLOW_DX, 6); // said twice: nothing more happens
    w.onFlip(p, 0);                                                      // no pause for going home
    expect(p.x).toBeCloseTo(STONE.x + 3, 6); expect(p.z).toBeCloseTo(STONE.z, 6);
    w.onFlip(p, 0); expect(p.x).toBeCloseTo(STONE.x + 3, 6);
    w.onFlip(p, 1); expect(inGlow(p.x)).toBe(false); expect(msgs(p, 'err').at(-1).msg).toMatch(/resting/);
    run(FLIP_PAUSE + 0.1); w.onFlip(p, 1); expect(inGlow(p.x)).toBe(true);
    expect(metrics.filter(k => k.startsWith('glow'))).toEqual(['glow_enter', 'glow_home', 'glow_enter']);
    w.remove(p);
  });

  it('criterion 3: refused while down, frozen, driving, riding, studying, in Battle Mode or just hit', () => {
    calm();
    const p = join('Blocked', STONE.x, STONE.z); run(FLIP_PAUSE);
    const cases: [string, () => void, () => void][] = [
      ['down', () => { p.life = LifeState.Downed; p.lifeUntil = w.time + 99; }, () => { p.life = LifeState.Alive; }],
      ['frozen', () => { p.frozenUntil = w.time + 5; }, () => { p.frozenUntil = 0; }],
      ['driving', () => { p.rover = true; }, () => { p.rover = false; }],
      ['riding', () => { p.ride = 999; }, () => { p.ride = 0; }],
      ['studying', () => { p.studying = true; }, () => { p.studying = false; }],
      ['battle', () => { p.battle = true; }, () => { p.battle = false; }],
      ['just hit', () => { p.lastHitAt = w.time - 4.9; }, () => { p.lastHitAt = w.time - 5.1; }],
    ];
    for (const [what, set, unset] of cases) { set(); w.onFlip(p, 1); expect(inGlow(p.x), what).toBe(false); unset(); }
    w.onFlip(p, 1); expect(inGlow(p.x)).toBe(true);
    // …and none of them stops the way home
    for (const [what, set, unset] of cases) { set(); w.onFlip(p, 0); expect(inGlow(p.x), what).toBe(false); unset(); place(p, STONE.x + GLOW_DX, STONE.z); }
    w.remove(p);
  });

  it('criterion 5: from 2,000 places home is always dry, flat, free, outside other bases, away from monsters, and found fast', () => {
    const rnd = mulberry32(77), p = join('Diver', 0, 0);
    w.addBot(BotKind.Rocko, 60, 60);
    const foe = { id: 9001, type: 'habitat', owner: 'somebody', x: 70, z: -20, rot: 0, hp: 100 } as any;
    const team = w.teamOf; w.teamOf = ((n: string) => (n === 'somebody' ? 'c9' : 'free')) as any;
    const teamFn = w.teamFn; w.teamFn = (() => (n: string) => (n === 'somebody' ? 'c9' : 'free')) as any;
    w.save.data.modules.push(foe); setDynamicSolids(foe.id, moduleSolids(foe));
    let worst = 0;
    const from: [number, number][] = [[VOLCANO.x, VOLCANO.z], [70, -20], [-290, 290], [290, -290], [0, 200], [60, 60], [0, 0]];
    while (from.length < 2000) from.push([rnd() * 592 - 296, rnd() * 592 - 296]);
    for (const [x, z] of from) {
      place(p, x + GLOW_DX, z);
      const t0 = performance.now(); w.onFlip(p, 0); worst = Math.max(worst, performance.now() - t0);
      const at = `${x.toFixed(0)},${z.toFixed(0)} -> ${p.x.toFixed(1)},${p.z.toFixed(1)}`;
      expect(inGlow(p.x), at).toBe(false);
      expect(heightAt(p.x, p.z), at).toBeGreaterThan(0.29); expect(slopeAt(p.x, p.z), at).toBeLessThanOrEqual(0.9);
      const c = resolveCollision(p.x, p.z, 0.6); expect(Math.hypot(c.x - p.x, c.z - p.z), at).toBeLessThan(0.011);
      expect(Math.hypot(p.x - VOLCANO.x, p.z - VOLCANO.z) < 13 && p.y < LAVA_Y + 1, at).toBe(false);
      expect(Math.hypot(p.x - foe.x, p.z - foe.z), at).toBeGreaterThan(15.9);
      for (const b of w.bots) if (b.alive && b.kind !== BotKind.Zip) expect(Math.hypot(p.x - b.x, p.z - b.z), at).toBeGreaterThan(11.9);
    }
    expect(worst).toBeLessThan(25); // 5 ms on a normal computer; a busy CI machine gets room
    w.save.data.modules.length = 0; setDynamicSolids(foe.id, null); w.teamOf = team; w.teamFn = teamFn; w.remove(p); calm();
  });

  it('criterion 6: a monster on the same spot, a zap, lava, a hit and coins do not reach the other side', () => {
    calm();
    const p = join('Calm', STONE.x + GLOW_DX, STONE.z, { mission: { i: STORY.findIndex(s => s.id === 'm11'), p: 0 } }), q = join('Fighter', STONE.x, STONE.z - 6);
    w.addBot(BotKind.Gloop, STONE.x + 1, STONE.z);
    for (let k = 0; k < 5; k++) w.spawnItem(0 as any, { x: STONE.x, z: STONE.z });
    const coins = p.profile.coins, hearts = p.hearts, biomes = [...p.profile.biomes], mission = JSON.stringify(p.profile.mission);
    q.battle = p.battle = true; q.lastZap = -9; w.onZap(q, 0); w.hurt(p, 3, 1, 1, q); w.hurt(p, 3, 1, 1);
    run(6);
    expect(p.hearts).toBe(hearts); expect(p.life).toBe(LifeState.Alive); expect(p.profile.coins).toBe(coins);
    expect(p.profile.biomes).toEqual(biomes); expect(JSON.stringify(p.profile.mission)).toBe(mission);
    expect(biomeAt(p.x, p.z)).toBe(GLOW_BIOME); expect(msgs(q, 'board').at(-1).rows.find((r: any) => r[0] === 'Calm')[5]).toBe(GLOW_BIOME);
    const snap = msgs(p, 'snap').at(-1); expect(snap.b).toEqual([]); // the monster is 1,200 m away
    w.remove(p); w.remove(q); calm();
  });

  it('criterion 7: nobody walks between the sides, an old position after a flip is ignored, the seabed is ground', () => {
    calm();
    const p = join('Walker', STONE.x, STONE.z); run(FLIP_PAUSE);
    w.onInput(p, STONE.x + GLOW_DX, p.y, STONE.z, 0, 1); expect(inGlow(p.x)).toBe(false);
    w.onFlip(p, 1); const x = p.x;
    w.tick(); w.onInput(p, STONE.x, p.y, STONE.z, 0, 1); expect(p.x).toBe(x);           // sent before the flip arrived
    w.tick(); w.onInput(p, x + 0.2, heightAt(x + 0.2, p.z), p.z, 0, 1); expect(p.x).toBeCloseTo(x + 0.2, 6);
    w.onInput(p, STONE.x, p.y, STONE.z, 0, 1); expect(inGlow(p.x)).toBe(true);          // …and no way back without `flip`
    // into the deep: straight out to sea, on the bottom
    const n = msgs(p, 'tp').length; place(p, GLOW_DX, 150); p.moveAllowance = 5;
    for (let z = 150; z < 230; z += 0.4) { w.tick(); w.onInput(p, GLOW_DX, heightAt(GLOW_DX, z), z, 0, 1); }
    expect(msgs(p, 'tp').length).toBe(n); expect(p.z).toBeGreaterThan(229); expect(p.y).toBeLessThan(-5);
    w.remove(p);
  });

  it('pings use normal coordinates on both sides', () => {
    const p = join('Pinger', STONE.x + GLOW_DX, STONE.z), q = join('Friend', 0, 0);
    w.onPing(p, STONE.x + 10, STONE.z);
    expect(msgs(q, 'ping').at(-1)).toMatchObject({ x: STONE.x + 10, z: STONE.z });
    w.remove(p); w.remove(q);
  });
});

describe('over the network', () => {
  let on: TestServer, off: TestServer;
  beforeAll(async () => { [on, off] = await Promise.all([startServer({ LEO_GLOWSIDE: '1', LEO_NO_BOTS: '1' }), startServer({ LEO_GLOWSIDE: '0', LEO_NO_BOTS: '1' })]); }, 40_000);
  afterAll(async () => { await Promise.all([on?.stop(), off?.stop()]); });

  const enter = async (srv: TestServer, name: string) => { const c = await Client.open(srv.port); await c.join(name); return c; };

  it('criterion 1: with the switch off the welcome has no new field and `flip` does nothing', async () => {
    const c = await enter(off, 'Off'); expect('glowside' in c.welcome).toBe(false);
    await c.act(() => off.admin(`tp Off ${STONE.x} ${STONE.z}`), m => m.t === 'tp');
    const n = c.mark(); c.send({ t: 'flip', to: 1 }); await c.flush();
    expect(c.msgs.slice(n).some(m => m.t === 'tp')).toBe(false); expect(c.pos.x).toBeCloseTo(STONE.x, 0); c.close();
  });

  it('criterion 8: on the other side the blocked messages change nothing, and a rejoin starts at the plaza', async () => {
    const c = await enter(on, 'Netty'); expect(c.welcome.glowside).toBe(true);
    await c.act(() => on.admin(`tp Netty ${STONE.x} ${STONE.z}`), m => m.t === 'tp');
    c.send({ t: 'in', ...c.pos, yaw: 0, anim: 0 }); await c.flush();
    const tp = await c.act(() => c.send({ t: 'flip', to: 1 }), m => m.t === 'tp'); expect(tp.x).toBeCloseTo(STONE.x + GLOW_DX, 0);
    c.send({ t: 'in', ...c.pos, yaw: 0, anim: 0 }); await c.flush();
    const you = { coins: c.you.coins, battle: c.you.battle, arts: c.you.arts, cd: c.you.cd };
    const n = c.mark();
    const blocked: any[] = [{ t: 'battle', on: true }, { t: 'ability', a: 'teleport' }, { t: 'build', m: 'lamp', x: STONE.x, z: STONE.z + 12, rot: 0 }, { t: 'super' }, { t: 'fly' }, { t: 'toy', act: 'go' }, { t: 'buy', id: 'boots' }, { t: 'zap', yaw: 0 }];
    for (const m of blocked) { expect(GLOW_ALLOWED[m.t as 'zap']).toBe(false); c.send(m); }
    await c.flush();
    expect({ coins: c.you.coins, battle: c.you.battle, arts: c.you.arts, cd: c.you.cd }).toEqual(you);
    expect(c.msgs.slice(n).some(m => ['tp', 'mods', 'zap', 'super', 'travel'].includes(m.t))).toBe(false);
    expect(c.msgs.slice(n).filter(m => m.t === 'err').length).toBe(blocked.length - 1); // one short sentence each; a zap says nothing
    c.close();
    const again = await enter(on, 'Netty'); expect(Math.hypot(again.pos.x, again.pos.z)).toBeLessThan(20); again.close();
  });

  it('criterion 20: a pearl stays after a server restart, and "Delete my player" takes it away', async () => {
    const srv = await startServer({ LEO_GLOWSIDE: '1', LEO_NO_BOTS: '1' });
    try {
      const at = PEARLS[0], c = await enter(srv, 'Keeper');
      await c.act(() => srv.admin(`tp Keeper ${sideX(at.x, true)} ${at.z}`), m => m.t === 'tp');
      c.send({ t: 'in', ...c.pos, yaw: 0, anim: 0 }); await c.flush();
      await c.act(() => c.send({ t: 'pearl', i: 0 }), m => m.t === 'you' && m.you.glow.pearls.length === 1);
      c.close(); await srv.restart();
      const again = await enter(srv, 'Keeper'); expect(again.you.glow).toMatchObject({ pearls: [0], flowers: [] });
      const gone = await again.act(() => again.send({ t: 'deleteMe', pin: '1234' }), m => m.t === 'kicked' || m.t === 'deleteResult');
      expect(gone.t === 'kicked' ? gone.deleted : gone.ok).toBe(true);
      const fresh = await enter(srv, 'Keeper'); expect(fresh.you.glow).toEqual({ pearls: [], flowers: [], seen: [], call: null }); fresh.close();
      await srv.stop();
      const { Database } = await import('../../server/store'), db = await Database.open(srv.dir);
      expect(db.db.prepare("SELECT kind FROM metrics WHERE kind = 'glow_pearl'").all()).toEqual([]); db.db.close?.();
    } finally { await srv.stop(); }
  });
});
