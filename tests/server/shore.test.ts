// 🐚 Tide Shore on the server (docs/specs/glowside.md, slice 1): acceptance criteria 2 and 6-11.
// Part 1 runs the World in this process (fake timers, seeded Math.random, a clock we move by hand): exact and fast.
// Part 2 talks to a real server over WebSocket: zod, the welcome field, saving, reconnect, restart, "Delete my player".
// The switch is on for this whole file (it is read once when shared/shore.ts loads); one real server runs with it off.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { process.env.LEO_NEW_LANDS = '1'; });

import { DAY_SECONDS, phaseAfter } from '../../shared/config';
import { mulberry32 } from '../../shared/rng';
import { BotKind, ItemKind, LifeState } from '../../shared/protocol';
import { biomeAt, heightAt } from '../../shared/terrain';
import { isSpawnable } from '../../shared/world';
import { STORY } from '../../shared/missions';
import {
  NEW_LANDS, POOL_COUNT, SEA_ARCH, SHORE_CHEST, SHORE_CHEST_COINS, SHORE_COINS_MAX, SHORE_CREATURES, SHORE_GIFT, SHORE_POOLS, SHORE_REACH, SHORE_SHELLS,
  TIDE, emptyShore, onTide,
} from '../../shared/shore';
import { Client, startServer, type TestServer } from '../helpers';

type W = import('../../server/room').World;
type P = import('../../server/room').Player;
const U = { x: TIDE.x / Math.hypot(TIDE.x, TIDE.z), z: TIDE.z / Math.hypot(TIDE.x, TIDE.z) };
/** a point on the line plaza → island, `d` metres from the island centre (positive = towards the plaza) */
const onLine = (d: number) => ({ x: TIDE.x - U.x * d, z: TIDE.z - U.z * d });
const EDGE = TIDE.r + 6; // where `onTide` ends
/** between the Sea Arch and the chest behind it: both are within reach from here */
const AT_ARCH = { x: (SEA_ARCH.x + SHORE_CHEST.x) / 2, z: (SEA_ARCH.z + SHORE_CHEST.z) / 2 };

describe('World (in this process, NEW_LANDS on)', () => {
  let w: W, db: import('../../server/store').Database, dir: string, now = 1_800_000_000_000, nextId = 1;
  let newPlayer: typeof import('../../server/room').newPlayer, migrateProfile: typeof import('../../server/store').migrateProfile;
  let metrics: [string, string, number][] = [];
  const out = new Map<number, any[]>();
  /** one game second = 20 ticks; a refill every 2.5 s, like the server's timers */
  let ticks = 0;
  const run = (secs: number, each?: () => void) => { for (let i = 0; i < Math.round(secs * 20); i++) { w.tick(); if (++ticks % 50 === 0) w.refill(); each?.(); } };
  const place = (p: P, at: { x: number; z: number }) => { p.x = at.x; p.z = at.z; p.y = Math.max(heightAt(at.x, at.z), 0); p.prevX = at.x; p.prevZ = at.z; };
  /** a player past the "new scout" missions, standing at `at` */
  function join(name: string, at: { x: number; z: number }, profile: Record<string, unknown> = {}) {
    const id = nextId++, sent: any[] = []; out.set(id, sent);
    const ws = { readyState: 1, bufferedAmount: 0, send(s: string) { sent.push(JSON.parse(s)); }, close() {} } as unknown as import('ws').WebSocket;
    const prof = migrateProfile({ name, salt: '', hash: '', createdAt: new Date().toISOString(), mission: { i: STORY.length, p: 0 }, ...profile });
    const p = newPlayer(id, ws, prof, '10.9.0.' + id);
    w.add(p); place(p, at);
    return p;
  }
  const msgs = (p: P, t: string) => out.get(p.id)!.filter(m => m.t === t);
  const tick1s = () => { now += 1001; }; // past the 2-a-second window

  beforeAll(async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] }); // the real tick loop never runs
    vi.spyOn(Math, 'random').mockImplementation(mulberry32(11));
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { Database, Store, WorldSave, migrateProfile: mig } = await import('../../server/store');
    const room = await import('../../server/room');
    newPlayer = room.newPlayer; migrateProfile = mig;
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-shore-'));
    db = await Database.open(dir);
    w = new room.World(new Store(db), () => undefined, new WorldSave(db));
    w.database = db;
    const real = w.metric.bind(w);
    w.metric = (p, kind, value = 1, info) => { metrics.push([typeof p === 'string' ? p : p.profile.name, kind, value]); real(p, kind, value, info); };
  });
  afterAll(() => { try { db.close(); } catch { /* closed */ } vi.useRealTimers(); vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

  it('the switch is on here', () => { expect(NEW_LANDS).toBe(true); expect(onTide(TIDE.x, TIDE.z)).toBe(true); });

  it('criterion 2: a player walks from the plaza over the bridge to the island centre, never in water, never pulled back', () => {
    const bots = w.bots; w.bots = []; // this test is about the ground, not about monsters on the way
    const p = join('Walker', { x: 0, z: 0 });
    Object.assign(p, w.spawnPoint()); // start where a real player starts
    const from = { x: p.x, z: p.z }, len = Math.hypot(TIDE.x - from.x, TIDE.z - from.z), steps = Math.ceil(len / 0.45); // 9 m/s: a normal run
    let lowest = Infinity;
    for (let k = 1; k <= steps; k++) {
      const x = from.x + (TIDE.x - from.x) * (k / steps), z = from.z + (TIDE.z - from.z) * (k / steps), y = heightAt(x, z);
      lowest = Math.min(lowest, y);
      w.tick();
      w.onInput(p, x, y, z, 0, 1);
    }
    expect(msgs(p, 'tp')).toEqual([]);                      // the server accepted every step
    expect(Math.hypot(p.x - TIDE.x, p.z - TIDE.z)).toBeLessThan(0.01);
    expect(lowest).toBeGreaterThan(0.3);                    // dry all the way: no swimming
    expect(p.life).toBe(LifeState.Alive);
    w.remove(p); w.bots = bots;
  });

  it('criterion 11 + telemetry: stepping on the island is remembered, but it is not an area of mission m11 (biome_new)', () => {
    const m11 = STORY.findIndex(s => s.id === 'm11');
    expect(STORY[m11].event).toBe('biome_new');
    metrics = [];
    const p = join('Scout', onLine(120), { mission: { i: m11, p: 0 } });
    run(1.5);
    expect(w.you(p).shore).toEqual({ ...emptyShore(), visited: false }); // on the bridge: not there yet
    const before = [...p.profile.biomes], base = p.profile.mission.p;      // the bridge itself lies in an old area: that one counts, as on main
    expect(before).not.toContain(6); expect(base).toBeLessThan(2);
    place(p, onLine(40)); run(1.5);
    expect(p.profile.mission).toEqual({ i: m11, p: base });
    expect(w.you(p).mission.prog).toBe(base);
    expect(p.profile.biomes).toEqual([...before, 6]);
    expect(w.you(p).shore?.visited).toBe(true);
    expect(msgs(p, 'you').at(-1).you.shore.visited).toBe(true); // the client was told
    // leave and come back in the same session: `shore_enter` is counted once
    place(p, onLine(120)); run(1.5); place(p, onLine(30)); run(1.5);
    expect(metrics.filter(m => m[1] === 'shore_enter')).toEqual([['Scout', 'shore_enter', 1]]);
    // control: the mission is alive, a real new area does count
    expect(p.profile.mission.p).toBe(base);
    let spot = { x: 0, z: 0 };
    find: for (let x = 40; x < 120; x += 3) for (let z = -100; z < 100; z += 3) if (heightAt(x, z) > 2 && !p.profile.biomes.includes(biomeAt(x, z))) { spot = { x, z }; break find; }
    expect(spot.x).toBeGreaterThan(0);
    place(p, spot); run(1.5);
    expect(p.profile.mission.p).toBe(base + 1);
    w.remove(p);
  });

  it('criterion 6: refused when farther than 6 m, when the index is out of range, and above 2 a second', () => {
    const pool = SHORE_POOLS[0];
    const p = join('Careful', { x: pool.x + SHORE_REACH + 0.05, z: pool.z });
    w.onShore(p, 'pool', 0); tick1s();
    expect(p.profile.shore ?? emptyShore()).toEqual(emptyShore()); // 6.05 m: too far
    expect(p.profile.coins).toBe(0);
    for (const [k, i] of [['pool', 8], ['pool', -1], ['pool', 0.5], ['shell', 12], ['seen', 4], ['arch', 1], ['chest', 1], ['pool', Number.NaN]] as const) { place(p, pool); w.onShore(p, k, i); tick1s(); }
    w.onShore(p, 'nope' as any, 0); tick1s();
    expect(p.profile.shore ?? emptyShore()).toEqual(emptyShore());
    // just inside the island's edge, 20 m from the nearest spot: every kind is refused
    place(p, onLine(EDGE - 2));
    for (const [k, i] of [['pool', 0], ['shell', 0], ['seen', 0], ['seen', 1], ['seen', 2], ['seen', 3], ['arch', 0], ['chest', 0]] as const) { w.onShore(p, k, i); tick1s(); }
    expect(p.profile.shore ?? emptyShore()).toEqual(emptyShore());
    // 5.95 m: accepted
    place(p, { x: pool.x + SHORE_REACH - 0.05, z: pool.z });
    w.onShore(p, 'pool', 0); tick1s();
    expect(p.profile.shore?.pools).toEqual([0]);
    // three different finds in the same second: two are handled, the third is dropped; a second later it goes through
    const flower = SHORE_CREATURES.find(c => c.kind === 'poolflower' && c.pool === 1)!, hat = SHORE_CREATURES.find(c => c.kind === 'rockhat' && c.pool === 1)!;
    place(p, { x: (flower.x + hat.x) / 2, z: (flower.z + hat.z) / 2 });
    w.onShore(p, 'pool', 1); w.onShore(p, 'seen', 1); w.onShore(p, 'seen', 2);
    expect(p.profile.shore).toMatchObject({ pools: [0, 1], seen: ['poolflower'] });
    now += 500; w.onShore(p, 'seen', 2);
    expect(p.profile.shore?.seen).toEqual(['poolflower']); // still inside the same second
    now += 501; w.onShore(p, 'seen', 2);
    expect(p.profile.shore?.seen).toEqual(['poolflower', 'rockhat']);
    w.remove(p);
  });

  it('criterion 10: the 20-coin gift and the chest are paid once per player, whatever is sent again (also after a reload of the save)', () => {
    metrics = [];
    const p = join('Lucky', SHORE_POOLS[2]);
    w.onShore(p, 'pool', 2); tick1s();
    expect(p.profile.coins).toBe(SHORE_GIFT); expect(SHORE_GIFT).toBe(20);
    expect(p.profile.shore).toMatchObject({ pools: [2], gift: true });
    for (let k = 0; k < 5; k++) { w.onShore(p, 'pool', 2); tick1s(); }          // resend
    place(p, SHORE_POOLS[3]); w.onShore(p, 'pool', 3); tick1s();                  // another pool: no second gift
    expect(p.profile.coins).toBe(SHORE_GIFT);
    expect(msgs(p, 'gain').length).toBe(1);
    // the chest behind the arch: once
    place(p, AT_ARCH);
    w.onShore(p, 'arch', 0); w.onShore(p, 'chest', 0); tick1s();
    expect(p.profile.shore).toMatchObject({ arch: true, chest: true });
    expect(p.profile.coins).toBe(SHORE_GIFT + SHORE_CHEST_COINS);
    expect(SHORE_CHEST_COINS).toBeGreaterThanOrEqual(20); expect(SHORE_CHEST_COINS).toBeLessThanOrEqual(45); // the range of a normal chest
    for (let k = 0; k < 5; k++) { w.onShore(p, 'chest', 0); w.onShore(p, 'arch', 0); tick1s(); }
    expect(p.profile.coins).toBe(SHORE_GIFT + SHORE_CHEST_COINS);
    expect(msgs(p, 'gain').length).toBe(2);
    // the flags are in the profile, so a new session (the save loaded again) cannot be paid twice
    const saved = JSON.parse(JSON.stringify(p.profile));
    w.remove(p);
    const again = join('Lucky', SHORE_POOLS[2], saved);
    expect(w.you(again).shore).toEqual({ pools: [2, 3], shells: [], seen: [], arch: true, chest: true, gift: true, visited: false });
    w.onShore(again, 'pool', 2); w.onShore(again, 'pool', 4); tick1s();
    place(again, AT_ARCH); w.onShore(again, 'chest', 0); tick1s();
    expect(again.profile.coins).toBe(SHORE_GIFT + SHORE_CHEST_COINS);
    // a save from before the island (no `shore` field) loads and gets the gift once
    const old = join('Oldsave', SHORE_POOLS[5]);
    expect(old.profile.shore).toBeUndefined();
    expect(w.you(old).shore).toEqual({ ...emptyShore(), visited: false });
    w.onShore(old, 'pool', 5); w.onShore(old, 'pool', 5);
    expect(old.profile.coins).toBe(SHORE_GIFT);
    w.remove(again); w.remove(old);
  });

  it('discoveries are per player; shells, animals and the 8 pools are counted (telemetry: counters only)', () => {
    metrics = [];
    const a = join('Ann', SHORE_SHELLS[4]), b = join('Ben', SHORE_SHELLS[4]);
    w.onShore(a, 'shell', 4); w.onShore(b, 'shell', 4); tick1s();
    expect(a.profile.shore?.shells).toEqual([4]); expect(b.profile.shore?.shells).toEqual([4]); // the same shell, for both
    w.onShore(a, 'shell', 4); tick1s();
    expect(metrics.filter(m => m[1] === 'shore_shell').map(m => m[0])).toEqual(['Ann', 'Ben']);
    const crab = SHORE_CREATURES.find(c => c.kind === 'sidewalker')!;
    place(a, crab); w.onShore(a, 'seen', 0); w.onShore(a, 'seen', 0); tick1s();
    expect(a.profile.shore?.seen).toEqual(['sidewalker']); expect(b.profile.shore?.seen).toEqual([]);
    expect(metrics.filter(m => m[1] === 'shore_seen')).toEqual([['Ann', 'shore_seen', 0]]);
    // a shell-walker's shell is accepted where the shell lies (it walks at most 3 m away, inside the 6 m reach)
    place(a, { x: SHORE_SHELLS[11].x + 3, z: SHORE_SHELLS[11].z }); w.onShore(a, 'shell', 11); w.onShore(a, 'seen', 3); tick1s();
    expect(a.profile.shore).toMatchObject({ shells: [4, 11], seen: ['sidewalker', 'shellwalker'] });
    for (let i = 0; i < POOL_COUNT; i++) { place(a, SHORE_POOLS[i]); w.onShore(a, 'pool', i); tick1s(); expect(metrics.some(m => m[1] === 'shore_all_pools')).toBe(i === POOL_COUNT - 1); }
    w.onShore(a, 'pool', 7); tick1s();
    expect(metrics.filter(m => m[1] === 'shore_all_pools')).toEqual([['Ann', 'shore_all_pools', 1]]);
    expect([...a.profile.shore!.pools].sort()).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    for (const m of metrics) expect(typeof m[2]).toBe('number');
    w.remove(a); w.remove(b);
  });

  it('criterion 9: coins on the island are worth 1, never more than 20 items lie there, and they come only while someone is there', () => {
    const onIsland = () => [...w.items.values()].filter(it => onTide(it.x, it.z));
    for (const it of onIsland()) w.removeItem(it, 0);       // what earlier tests left
    for (let k = 0; k < 30; k++) w.refill();
    expect(onIsland()).toEqual([]);                         // nobody there: nothing is put there
    const p = join('Collector', SHORE_POOLS[6]);            // stands in a pool: coins never lie in water, so none is picked up by standing here
    let most = 0;
    for (let k = 0; k < 60; k++) { w.refill(); most = Math.max(most, onIsland().length); }
    expect(most).toBe(SHORE_COINS_MAX); expect(SHORE_COINS_MAX).toBe(20);
    expect(onIsland().length).toBe(SHORE_COINS_MAX);
    for (const it of onIsland()) {
      expect(it.kind).toBe(ItemKind.Coin); expect(it.value).toBe(1);
      expect(heightAt(it.x, it.z)).toBeGreaterThan(0.5);    // dry
      expect(Math.hypot(it.x - TIDE.x, it.z - TIDE.z)).toBeLessThan(TIDE.r - 20);
    }
    // loot that lands there counts too: the island never refills above its bound
    const some = onIsland().slice(0, 5); for (const it of some) w.removeItem(it, 0);
    w.dropItem(ItemKind.Coin, { x: TIDE.x + 2, z: TIDE.z + 2 }, 1);
    for (let k = 0; k < 10; k++) w.refill();
    expect(onIsland().length).toBe(SHORE_COINS_MAX);
    // the main island's own coin target is not eaten by the island's coins
    expect([...w.items.values()].filter(it => it.kind === ItemKind.Coin && !onTide(it.x, it.z) && Math.hypot(it.x, it.z) < 170).length).toBeGreaterThanOrEqual(150);
    // walking over a coin picks it up: +1
    const coin = onIsland()[0], had = p.profile.coins, left0 = onIsland().length;
    place(p, coin); w.tick();
    expect(w.items.has(coin.id)).toBe(false);
    expect(p.profile.coins - had).toBe(left0 - onIsland().length); // +1 for every coin picked up
    place(p, { x: 0, z: 0 });
    const left = onIsland().length;
    for (let k = 0; k < 10; k++) w.refill();
    expect(onIsland().length).toBe(left);                   // nobody there again: no refill
    w.remove(p);
  });

  it('criterion 8: nothing spawns on the island, also through a whole night with a player there; nothing hurts them (meteors: see the next test, they cannot reach it at all)', () => {
    expect(w.bots.filter(b => onTide(b.x, b.z) || onTide(b.homeX, b.homeZ))).toEqual([]);
    const p = join('Sleeper', onLine(20));
    const start = msgs(p, 'meteor').length;
    w.startPhase = phaseAfter(0.51, DAY_SECONDS - (w.time % DAY_SECONDS)); // now it is sunset: in a few seconds the night starts (shadows, night raids, night meteors)
    w.nextMeteorAt = w.time + 5; w.nextEruptAt = w.time + 5; w.nextBossAt = w.time + 5;
    let intruders = 0, nights = 0;
    run(120, () => { if (w.night) nights++; for (const b of w.bots) if (b.alive && onTide(b.x, b.z)) intruders++; });
    expect(nights).toBeGreaterThan(100);
    expect(intruders).toBe(0);
    expect(w.bots.some(b => b.kind === BotKind.Shadow)).toBe(true); // the night did bring monsters, elsewhere
    expect(p.hearts).toBe(w.maxHearts(p)); expect(p.life).toBe(LifeState.Alive);
    for (const m of msgs(p, 'boss')) expect(onTide(m.x, m.z), `boss at ${m.x}, ${m.z}`).toBe(false);
    expect(msgs(p, 'meteor').length).toBeGreaterThan(start);         // meteors did fall (the night was a real one)
    for (const m of msgs(p, 'erupt')) for (const b of m.bombs) expect(onTide(b[0], b[2])).toBe(false);
    for (const it of w.items.values()) if (onTide(it.x, it.z)) expect([it.kind, it.value]).toEqual([ItemKind.Coin, 1]);
    // nothing can be built there, so no raid and no siege has a base to go for
    const mods = w.save.data.modules.length;
    w.onBuild(p, 'solar', 2 * Math.round(p.x / 2) + 4, 2 * Math.round(p.z / 2), 0);
    expect(msgs(p, 'err').at(-1).msg).toMatch(/Tide Shore/);
    expect(w.save.data.modules.length).toBe(mods);
    // even a direct hit (a bomb, a monster's swing) does nothing on the island
    w.hurt(p, 2, 5, 5);
    expect(p.hearts).toBe(w.maxHearts(p));
    w.remove(p);
  }, 60_000);

  it('criterion 8: the spot picker (meteors, monsters, loot) never gives a place on the island, also when asked for the island\'s distance', () => {
    // A meteor is aimed with randomSpot(30, 120), and the island starts 180 m from the plaza: by range alone it can never be hit,
    // so "no meteor fell on the island" would prove nothing. This is the guard that holds if that range ever grows.
    const near = Math.hypot(TIDE.x, TIDE.z) - EDGE;
    expect(near).toBeGreaterThan(120);
    // the guard itself: no place on the island is spawnable (the picker asks this for every candidate)
    let asked = 0;
    for (let a = 0; a < 64; a++) for (const d of [0, 20, 40, 60, 80, EDGE - 1]) {
      const x = TIDE.x + Math.cos(a) * d, z = TIDE.z + Math.sin(a) * d; asked++;
      expect(isSpawnable(x, z), `${x}, ${z}`).toBe(false);
    }
    expect(asked).toBe(384);
    // the picker, forced to the ring where the island lies: it still answers, never with a place on the island
    for (let k = 0; k < 400; k++) { const s = w.randomSpot(near, near + 2 * EDGE); expect(onTide(s.x, s.z), `${s.x}, ${s.z}`).toBe(false); }
  });

  it('criterion 8: a chasing monster stops at the edge of the island', () => {
    w.bots = []; w.boss = null; w.nextBossAt = Infinity; // only the one monster of this test
    const p = join('Runner', onLine(EDGE + 6));
    const bot = w.addBot(BotKind.Shadow, onLine(EDGE + 18).x, onLine(EDGE + 18).z, true); // on the bridge, behind the player
    bot.alive = true; bot.respawnAt = 0; bot.retargetAt = Infinity;
    const dist = () => Math.hypot(bot.x - TIDE.x, bot.z - TIDE.z);
    run(1.5);
    expect(dist()).toBeLessThan(EDGE + 14);                 // it does chase out here
    let inside = 0, d = EDGE + 6;
    // the player runs onto the island; the monster follows up to the edge and no further
    run(12, () => { d = Math.max(30, d - 0.35); place(p, onLine(d)); if (onTide(bot.x, bot.z)) inside++; p.hearts = w.maxHearts(p); p.life = LifeState.Alive; });
    expect(inside).toBe(0);
    expect(dist()).toBeGreaterThanOrEqual(EDGE);
    // even when it wants to walk to the middle of the island it is stopped at the edge
    bot.tx = TIDE.x; bot.tz = TIDE.z; bot.homeX = TIDE.x; bot.homeZ = TIDE.z;
    run(15, () => { if (onTide(bot.x, bot.z)) inside++; });
    expect(inside).toBe(0);
    expect(dist()).toBeGreaterThanOrEqual(EDGE); expect(dist()).toBeLessThan(EDGE + 3); // it stands right at the edge
    w.bots = w.bots.filter(b => b !== bot);
    w.remove(p);
  });

  it('criterion 8: no PvP hit lands on the island (zap, Super, direct), in either direction; the same shot on the bridge does hit', () => {
    w.bots = []; w.boss = null; w.nextBossAt = Infinity; // nobody else may hurt the two players
    const a = join('Zapper', onLine(40)), b = join('Target', onLine(34));
    a.battle = true; b.battle = true;
    const yawTo = (f: P, t: P) => Math.atan2(t.x - f.x, t.z - f.z);
    const shoot = (f: P, t: P) => { run(1.2); f.invulnUntil = t.invulnUntil = 0; const h = t.hearts; w.onZap(f, yawTo(f, t)); return h - t.hearts; };
    expect(shoot(a, b)).toBe(0);                            // both on the island
    place(a, onLine(EDGE + 3)); place(b, onLine(EDGE - 3));
    expect(shoot(a, b)).toBe(0);                            // from the bridge at someone on the island
    expect(shoot(b, a)).toBe(0);                            // from the island at someone on the bridge
    w.hurt(b, 1, 0, 0, a);
    expect(b.hearts).toBe(w.maxHearts(b));
    a.profile.superCharge = 100; place(a, onLine(36)); place(b, onLine(34)); w.onSuper(a);
    expect(b.hearts).toBe(w.maxHearts(b));
    // control: two metres outside the edge the same zap hits
    place(a, onLine(EDGE + 9)); place(b, onLine(EDGE + 3));
    expect(shoot(a, b)).toBeGreaterThan(0);
    w.remove(a); w.remove(b);
  });
});

// ---------------------------------------------------------------- a real server
describe('server over WebSocket', () => {
  let srv: TestServer, offSrv: TestServer;
  beforeAll(async () => { [srv, offSrv] = await Promise.all([startServer({ LEO_NEW_LANDS: '1', LEO_NO_BOTS: '1' }), startServer({ LEO_NEW_LANDS: '0', LEO_NO_BOTS: '1' })]); });
  afterAll(async () => { await srv.stop(); await offSrv.stop(); });

  const tp = async (s: TestServer, c: Client, name: string, at: { x: number; z: number }) => {
    await c.act(() => s.admin(`tp ${name} ${at.x.toFixed(2)} ${at.z.toFixed(2)}`), m => m.t === 'tp');
    c.send({ t: 'in', x: c.pos.x, y: c.pos.y, z: c.pos.z, yaw: 0, anim: 0 });
  };
  /** Send a discovery until the server has taken it (the 2-a-second limit drops extra ones without an answer). */
  async function find(c: Client, kind: string, i: number, done: (s: any) => boolean) {
    const until = Date.now() + 8000;
    for (;;) {
      c.send({ t: 'shore', kind, i });
      await c.flush();
      if (done(c.you.shore)) return;
      if (Date.now() > until) throw new Error(`shore ${kind} ${i} was not accepted: ${JSON.stringify(c.you.shore)}`);
      await c.ticks(4);
    }
  }

  it('welcome says the switch value; with it off there is no island, no `you.shore`, and `shore` is refused', async () => {
    const c = await Client.open(srv.port), o = await Client.open(offSrv.port);
    expect((await c.join('Onny')).t).toBe('welcome'); expect((await o.join('Offy')).t).toBe('welcome');
    expect(c.welcome.newLands).toBe(true);
    expect(c.you.shore).toEqual({ ...emptyShore(), visited: false });
    expect('newLands' in o.welcome).toBe(false);           // the welcome of main, byte for byte
    expect('shore' in o.you).toBe(false);
    await tp(offSrv, o, 'Offy', SHORE_POOLS[0]);
    for (const m of [{ t: 'shore', kind: 'pool', i: 0 }, { t: 'shore', kind: 'chest', i: 0 }, { t: 'shore', kind: 'arch', i: 0 }]) o.send(m);
    await o.flush(); await o.ticks(25);                     // more than a second of game time: no visit is recorded either
    expect(o.you.coins).toBe(0);
    expect(o.msgs.filter(m => m.t === 'you').every(m => !('shore' in m.you))).toBe(true);
    expect(o.msgs.filter(m => m.t === 'gain')).toEqual([]);
    expect(await offSrv.admin('players')).toMatch(/Offy/); // still connected: the message was just dropped
    c.close(); o.close();
  });

  it('criterion 6 over the wire: near the spot it is saved; far away, out of range or malformed it is not (zod + distance + fuzz)', async () => {
    const c = await Client.open(srv.port);
    await c.join('Finder');
    for (const m of [{ kind: 'pool', i: 0 }, { kind: 'chest', i: 0 }]) c.send({ t: 'shore', ...m }); // from the plaza, 270 m away
    await c.flush();
    expect(c.you.shore).toEqual({ ...emptyShore(), visited: false });
    await tp(srv, c, 'Finder', SHORE_POOLS[0]);
    await c.wait(m => m.t === 'you' && m.you.shore?.visited === true);
    const gain = c.mark();
    await find(c, 'pool', 0, s => s.pools.includes(0));
    expect(c.you.coins).toBe(SHORE_GIFT);
    expect((await c.wait(m => m.t === 'gain', gain)).amount).toBe(SHORE_GIFT);
    // property: whatever `shore`-shaped thing arrives, the server stays up and the state stays a sane set
    const weird = fc.oneof(fc.constantFrom('pool', 'shell', 'seen', 'arch', 'chest', 'constructor', '__proto__', ''), fc.integer({ min: -3, max: 14 }), fc.double(), fc.string(), fc.constant(null), fc.constant([]), fc.constant({}), fc.constant(1e308));
    const junk = fc.sample(fc.record({ t: fc.constant('shore'), kind: weird, i: weird, x: weird, name: weird }, { requiredKeys: ['t'] }), 400);
    for (let k = 0; k < junk.length; k++) { c.send(junk[k]); if (k % 40 === 39) await c.flush(); }
    await c.flush();
    const s = c.you.shore;
    expect(s.pools.every((i: number) => Number.isInteger(i) && i >= 0 && i < 8) && new Set(s.pools).size === s.pools.length).toBe(true);
    expect(s.shells).toEqual([]); expect(s.chest).toBe(false); expect(s.arch).toBe(false); // none of those is within 6 m of pool 0
    expect(s.seen.every((k: string) => ['poolflower', 'rockhat', 'sidewalker'].includes(k))).toBe(true);
    expect(c.you.coins).toBe(SHORE_GIFT);
    const d = await Client.open(srv.port);
    expect((await d.join('Checker')).t).toBe('welcome');
    c.close(); d.close();
  }, 40_000);

  it('criterion 7: discoveries survive a reconnect and a server restart, and "Delete my player" removes them', async () => {
    const c = await Client.open(srv.port);
    await c.join('Keeper', '2468');
    await tp(srv, c, 'Keeper', SHORE_SHELLS[3]);
    await find(c, 'shell', 3, s => s.shells.includes(3));
    await tp(srv, c, 'Keeper', AT_ARCH);
    await find(c, 'chest', 0, s => s.chest);
    await find(c, 'arch', 0, s => s.arch);
    await c.wait(m => m.t === 'you' && m.you.shore?.visited === true);
    const want = { pools: [], shells: [3], seen: [], arch: true, chest: true, gift: false, visited: true };
    expect(c.you.shore).toEqual(want);
    const chestGain = (x: Client) => x.msgs.filter(m => m.t === 'gain' && /chest behind the arch/.test(m.what));
    expect(chestGain(c).map(m => m.amount)).toEqual([SHORE_CHEST_COINS]);
    await c.flush();
    const coins = c.you.coins; // the chest, plus any 1-coin that happened to lie where the player stood
    expect(coins).toBeGreaterThanOrEqual(SHORE_CHEST_COINS);
    c.close();
    const again = await Client.open(srv.port);
    expect((await again.join('Keeper', '2468')).t).toBe('welcome');
    expect(again.you.shore).toEqual(want);                  // reconnect
    again.close();
    await srv.restart();
    const after = await Client.open(srv.port);
    expect((await after.join('Keeper', '2468')).t).toBe('welcome');
    expect(after.you.shore).toEqual(want);                  // it was written to disk
    expect(after.you.coins).toBeGreaterThanOrEqual(coins);
    // the chest cannot be opened a second time in the new session
    await tp(srv, after, 'Keeper', AT_ARCH);
    after.send({ t: 'shore', kind: 'chest', i: 0 }); await after.flush();
    expect(chestGain(after)).toEqual([]);
    // "Delete my player"
    const gone = await after.act(() => after.send({ t: 'deleteMe', pin: '2468' }), m => m.t === 'kicked' || m.t === 'deleteResult');
    expect(gone.t === 'kicked' ? gone.deleted : gone.ok).toBe(true);
    const fresh = await Client.open(srv.port);
    expect((await fresh.join('Keeper', '1357')).t).toBe('welcome'); // a NEW player with this name: nothing of the old one is left
    expect(fresh.you.shore).toEqual({ ...emptyShore(), visited: false });
    expect(fresh.you.coins).toBe(0);
    fresh.close();
    await srv.stop();
    const { Database } = await import('../../server/store');
    const db = await Database.open(srv.dir);
    const metricRows = db.db.prepare("SELECT player, kind FROM metrics WHERE kind LIKE 'shore_%'").all<{ player: string; kind: string }>();
    expect(metricRows.filter(r => r.player === 'keeper' && r.kind === 'shore_shell')).toEqual([]); // the old player's counters went with them
    db.close();
  }, 90_000);
});
