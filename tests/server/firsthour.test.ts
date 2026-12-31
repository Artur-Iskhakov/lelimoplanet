// 🐣 First hour (docs/specs/first-hour.md, lane A): fair knock-outs, healing, a gentle first siege, a far-away boss,
// 🌿 Peaceful mode, coin and vault missions, the hit direction, short nights, stage celebrations, patient crew astronauts.
// The World runs in this process with fake timers (game time moves only when the test ticks it).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { hpOf, isBroken, maxHpOf, type Placed } from '../../shared/buildings';
import { DAY_SECONDS, NIGHT_SECONDS, isNight, phaseAfter } from '../../shared/config';
import { rocketLevel } from '../../shared/levels';
import { STORY } from '../../shared/missions';
import { Anim, BotKind, ItemKind, LifeState } from '../../shared/protocol';
import { mulberry32 } from '../../shared/rng';
import { BOSS, PRACTICE_HP_FLOOR, SIEGE_MIN_BUILDINGS } from '../../shared/siege';
import { heightAt } from '../../shared/terrain';

Object.assign(process.env, { LEO_NO_BOTS: '1', LEO_SIEGE_FAST: '1', LEO_SIEGE_FIRST: '99999', LEO_SHIELD_FIRST: '99999', LEO_SIEGE_GRACE: '30',
  LEO_FIRST_METEOR: '99999', LEO_ERUPT_AT: '99999', LEO_SHIELD_DAYS: '0', LEO_NPC_RAID_CHANCE: '0' });
delete process.env.LEO_BOSS_AT; delete process.env.LEO_FREEZE_PHASE; delete process.env.LEO_PHASE;

type W = import('../../server/room').World;
type P = import('../../server/room').Player;
let w: W, db: import('../../server/store').Database, dir: string, newPlayer: typeof import('../../server/room').newPlayer;
let bossHp: typeof import('../../server/world/bots').bossHp, CREW_TALK_SECS: number;
const online = new Map<string, P>();
const VETERAN = STORY.findIndex(m => m.id === 'm12'); // past "Night Watch": not a new scout
const run = (secs: number) => { for (let i = 0; i < Math.round(secs * 20); i++) w.tick(); };

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] });
  vi.spyOn(Math, 'random').mockImplementation(mulberry32(7));
  const { Database, Store, WorldSave } = await import('../../server/store');
  const room = await import('../../server/room');
  ({ bossHp } = await import('../../server/world/bots'));
  ({ CREW_TALK_SECS } = await import('../../server/world/crews'));
  newPlayer = room.newPlayer;
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-firsthour-'));
  db = await Database.open(dir);
  w = new room.World(new Store(db), n => online.get(n.toLowerCase()), new WorldSave(db));
  w.database = db;
});
afterAll(() => { try { db.close(); } catch { /* closed */ } vi.useRealTimers(); vi.restoreAllMocks(); fs.rmSync(dir, { recursive: true, force: true }); });

let nextId = 40_000;
function join(name: string, over: Record<string, unknown> = {}) {
  const got: any[] = [], sock = { readyState: 1, bufferedAmount: 0, send(s: string) { const m = JSON.parse(s); if (m.t !== 'snap') got.push(m); }, close() {} };
  const profile = { name, salt: '', hash: '', coins: 0, vault: 0, arts: {}, mission: { i: 0, p: 0 }, biomes: [], friends: [0, 0, 0],
    look: { suit: 0, visor: 0 }, superCharge: 0, cd: { freeze: 0, cloak: 0, teleport: 0 }, stats: { coins: 0, zaps: 0, kos: 0, revives: 0, bots: 0 },
    learn: { level: -1, stars: 0, starsTotal: 0, nodes: [], know: {}, research: null }, createdAt: new Date().toISOString(), lastSeen: '', ...over };
  const p = newPlayer(nextId++, sock as any, profile as any, '10.0.0.1');
  w.add(p); online.set(name.toLowerCase(), p);
  const last = (t: string) => got.filter(m => m.t === t).at(-1);
  return { p, got, last, you: () => { w.sendYou(p); return last('you').you; }, errs: () => got.filter(m => m.t === 'err').map(m => m.msg as string) };
}
const put = (p: P, x: number, z: number) => { p.x = p.prevX = x; p.z = p.prevZ = z; p.y = Math.max(heightAt(x, z), 0) + 0.5; };
/** A dry place away from the plaza, the danger zones and the crew camps. */
const wild = () => w.randomSpot(42, 60);
const mod = (id: number, type: string, x: number, z: number, owner: string): Placed => ({ id, type, x, z, rot: 0, owner } as Placed);
/** A living monster next to a place (LEO_NO_BOTS keeps the ordinary ones asleep). */
function monster(kind: BotKind, x: number, z: number) { const b = w.addBot(kind, x, z, true); b.alive = true; return b; }

beforeEach(() => {
  for (const p of [...w.players.values()]) { p.life = LifeState.Alive; w.remove(p); }
  online.clear();
  for (const m of w.save.data.modules.splice(0)) void m;
  w.save.data.teams = {};
  w.bots = w.bots.filter(b => !b.temp); w.boss = null; w.siege = null; w.meteor = null; w.nextBossAt = 1e9; w.nextSiegeAt = 1e9;
  for (const it of [...w.items.values()]) if (it.kind === ItemKind.Bag) w.items.delete(it.id);
  w.recompute(false);
});

describe('A1 knock-out', () => {
  it('a new scout drops half of the coins (rounded down); an older bag stays; the newest bag is in YouState', () => {
    const a = join('Newbie', { coins: 11 }), at = wild();
    put(a.p, at.x, at.z);
    w.knockOut(a.p);
    expect(a.p.profile.coins).toBe(6);
    expect(a.you().bag).toMatchObject({ value: 5 });
    expect(a.you().bag.x).toBeCloseTo(at.x, 1);
    expect(a.got.filter(m => m.t === 'sys').at(-1).text).toMatch(/kept 6 coins.*bag with 5 coins.*marker/);
    const at2 = wild();
    put(a.p, at2.x, at2.z);
    w.knockOut(a.p);
    expect(a.p.profile.coins).toBe(3);
    const bags = [...w.items.values()].filter(i => i.kind === ItemKind.Bag && i.owner === 'newbie');
    expect(bags.map(b => b.value)).toEqual([5, 3]); // the first bag was not deleted
    expect(a.you().bag).toMatchObject({ value: 3 });
    // somebody else takes the newest bag: the owner's marker goes back to the older one, then to nothing
    const b = join('Finder', { mission: { i: VETERAN, p: 0 } });
    put(b.p, at2.x, at2.z); run(0.1);
    expect(b.p.profile.coins).toBeGreaterThanOrEqual(3);
    expect([...w.items.values()].filter(i => i.owner === 'newbie').map(i => i.value)).toEqual([5]);
    expect(a.last('you').you.bag).toMatchObject({ value: 5 });
    put(a.p, at.x, at.z); run(0.1);
    expect(a.p.profile.coins).toBeGreaterThanOrEqual(8);
    expect(a.last('you').you.bag).toBeNull();
  });
  it('alone in the world: the med-kit comes in 4 s; with a friend online there are 12 s to revive', () => {
    const a = join('Solo'), at = wild();
    put(a.p, at.x, at.z); a.p.invulnUntil = 0; w.hurt(a.p, 99, 0, 0);
    expect(a.you().lifeUntil).toBeCloseTo(4);
    run(4.2); expect(a.p.life).toBe(LifeState.Alive);
    join('Pal'); put(a.p, at.x, at.z); a.p.invulnUntil = 0; w.hurt(a.p, 99, 0, 0);
    expect(a.you().lifeUntil).toBeCloseTo(12);
  });
  it('everybody else drops all carried coins, as before; leaving while downed follows the same rule', () => {
    const v = join('Oldhand', { coins: 11, mission: { i: VETERAN, p: 0 } }), at = wild();
    put(v.p, at.x, at.z);
    w.knockOut(v.p);
    expect(v.p.profile.coins).toBe(0);
    expect(v.you().bag).toMatchObject({ value: 11 });
    const n = join('Quitter', { coins: 9 });
    put(n.p, at.x + 8, at.z);
    n.p.life = LifeState.Downed; n.p.lifeUntil = w.time + 5;
    w.remove(n.p);
    expect(n.p.profile.coins).toBe(5); // dropped 4, kept 5
  });
});

describe('A2 healing', () => {
  it('on the plaza: not hit for 5 s, then +1 heart every 2 s, never above the maximum', () => {
    const a = join('Healer');
    a.p.hearts = 2; a.p.lastHitAt = w.time;
    run(4.8); expect(a.p.hearts).toBe(2);
    run(0.4); expect(a.p.hearts).toBe(3);
    run(2); expect(a.p.hearts).toBe(4);
    run(20); expect(a.p.hearts).toBe(w.maxHearts(a.p));
    expect(a.last('you').you.hearts).toBe(w.maxHearts(a.p));
  });
  it('in the wild: not hit for 12 s, then +1 heart every 8 s; never while downed', () => {
    const a = join('Wanderer', { mission: { i: VETERAN, p: 0 } }), at = wild();
    put(a.p, at.x, at.z);
    a.p.hearts = 1; a.p.lastHitAt = w.time;
    run(11.8); expect(a.p.hearts).toBe(1);
    run(0.4); expect(a.p.hearts).toBe(2);
    run(7.5); expect(a.p.hearts).toBe(2);
    run(0.7); expect(a.p.hearts).toBe(3);
    a.p.hearts = 0; a.p.life = LifeState.Downed; a.p.lifeUntil = w.time + 100;
    run(30); expect(a.p.hearts).toBe(0);
  });
  it('near a working building of the team it is fast — but not while a siege attacks that base', () => {
    const a = join('Homebody', { mission: { i: VETERAN, p: 0 } }), at = wild();
    w.save.data.modules.push(mod(1, 'solar', at.x + 6, at.z, 'homebody'));
    put(a.p, at.x, at.z);
    a.p.hearts = 2; a.p.lastHitAt = w.time;
    run(5.2); expect(a.p.hearts).toBe(3);
    w.save.data.modules[0].hp = 0; // a broken building is no shelter
    a.p.hearts = 2; a.p.lastHitAt = w.time;
    run(7); expect(a.p.hearts).toBe(2);
    delete w.save.data.modules[0].hp;
    w.siege = { team: 'free', startAt: w.time - 1, endAt: w.time + 1e6, wave: 3, bots: [], mods: new Set([1]), members: new Set(), brokenBefore: new Set(), hurt: new Set(), nextSend: 1e9, lastLeft: 0 } as any;
    w.siege!.bots.push(monster(BotKind.Mite, at.x + 200, at.z)); // one monster far away keeps the siege going
    a.p.hearts = 2; a.p.lastHitAt = w.time;
    run(7); expect(a.p.hearts).toBe(2);
    run(5.5); expect(a.p.hearts).toBe(3); // the slow rule still works
  });
});

describe('A3 first siege', () => {
  const base = (owner: string) => { const at = wild(); for (let i = 0; i < SIEGE_MIN_BUILDINGS; i++) w.save.data.modules.push(mod(10 + i, 'solar', at.x + (i % 3) * 5, at.z + Math.floor(i / 3) * 5, owner)); w.recompute(false); return at; };
  it('no siege for a new base before its 10 minutes of play (30 s in this test); old teams are not affected', () => {
    join('Builder', { mission: { i: VETERAN, p: 0 } });
    base('builder');
    run(2);
    expect(w.pickSiegeTeam()).toBeNull();
    expect(w.teamState('free').siegeWait).toBeGreaterThan(20);
    expect(w.pickSiegeTeam(true)).toBe('free'); // the host's command does not wait
    run(27); expect(w.pickSiegeTeam()).toBeNull();
    run(3); expect(w.pickSiegeTeam()).toBe('free');
    w.save.data.teams = { free: { level: 1, landed: false, sieges: 2 } }; // an old save: had sieges, no clock
    expect(w.pickSiegeTeam()).toBe('free');
  });
  it('the clock runs only while somebody of the team plays', () => {
    const a = join('Sleeper', { mission: { i: VETERAN, p: 0 } });
    base('sleeper');
    run(2);
    const left = w.teamState('free').siegeWait!;
    w.remove(a.p); online.clear();
    run(40);
    expect(w.teamState('free').siegeWait).toBe(left);
  });
  it('no siege for a team whose online players are all peaceful', () => {
    const a = join('Calm', { mission: { i: VETERAN, p: 0 }, peace: true }), b = join('Calmer', { mission: { i: VETERAN, p: 0 }, peace: true });
    base('calm');
    w.teamState('free').sieges = 1;
    expect(w.pickSiegeTeam()).toBeNull();
    expect(w.adminSiege()).toMatch(/No team/);
    b.p.profile.peace = false;
    expect(w.pickSiegeTeam()).toBe('free');
    void a;
  });
  it('a siege goes home when everybody of the team turns Peaceful mode on; a practice one comes again later', () => {
    const a = join('Tired', { mission: { i: VETERAN, p: 0 } });
    base('tired');
    expect(w.adminSiege()).toMatch(/starts in/);
    for (let i = 0; i < 600 && !w.siege!.bots.length; i++) w.tick();
    expect(w.siege!.bots.length).toBeGreaterThan(0);
    const vault = a.p.profile.vault;
    w.onPeace(a.p, true); run(1.2);
    expect(w.siege).toBeNull();
    expect(w.bots.some(b => b.alive && b.siege)).toBe(false);
    expect(a.last('siege')).toMatchObject({ state: 'over' });
    expect(a.p.profile.vault).toBe(vault); // no prize for it
    expect(w.teamState('free').sieges).toBe(0);
  });
  it('a practice siege never breaks a building and HQ repairs the damage for free', () => {
    const a = join('Rookie', { mission: { i: VETERAN, p: 0 } });
    base('rookie');
    const mods = w.save.data.modules;
    const floor = (m: Placed) => Math.ceil(maxHpOf(m) * PRACTICE_HP_FLOOR);
    for (const m of mods) m.hp = floor(m) + 2; // nearly at the floor already: a few bites would break them
    expect(w.adminSiege()).toMatch(/starts in/);
    expect(w.siege!.practice).toBe(true);
    let low = Infinity, bitten = 0;
    for (let i = 0; i < 40 * 20 && w.siege; i++) { w.tick(); for (const m of mods) { low = Math.min(low, hpOf(m) - floor(m)); if (hpOf(m) === floor(m)) bitten++; } }
    expect(w.siege).toBeNull();
    expect(bitten).toBeGreaterThan(0); // the monsters did reach the base
    expect(low).toBe(0);               // …and stopped at 20 %
    expect(mods.some(isBroken)).toBe(false);
    expect(mods.filter(m => hpOf(m) === maxHpOf(m)).length).toBeGreaterThan(0); // the bitten ones are whole again
    expect(mods.every(m => hpOf(m) === maxHpOf(m) || hpOf(m) === floor(m) + 2)).toBe(true); // nothing else was touched
    const end = a.got.filter(m => m.t === 'siege' && m.state === 'won').at(-1);
    expect(end.text).toMatch(/WELL DONE/);
    expect(end.text).toMatch(/repaired \d+ damaged buildings? for free/);
    expect(end.text).toMatch(/Laser Turrets and walls/);
    expect(a.p.profile.vault).toBeGreaterThan(0);
  });
});

describe('A4 Meteor Overlord', () => {
  it('does not come while every online player is a new scout or peaceful (it checks again a minute later)', () => {
    join('Fresh');
    join('Gentle', { mission: { i: VETERAN, p: 0 }, peace: true });
    w.nextBossAt = 0;
    run(1);
    expect(w.boss).toBeNull();
    expect(w.nextBossAt - w.time).toBeGreaterThan(BOSS.recheck - 2);
    expect(w.nextBossAt - w.time).toBeLessThanOrEqual(BOSS.recheck);
  });
  it('lands far from the plaza, stays near its landing place, and is smaller for one player', () => {
    const a = join('Hunter', { mission: { i: VETERAN, p: 0 } });
    join('Watcher', { mission: { i: VETERAN, p: 0 }, peace: true }); // peaceful players do not make it bigger
    for (let k = 0; k < 6; k++) {
      w.boss = null; w.nextBossAt = 0; run(0.05);
      expect(Math.hypot(w.boss!.x, w.boss!.z)).toBeGreaterThanOrEqual(BOSS.landMin);
    }
    const B = w.boss!;
    a.p.invulnUntil = 1e9; // stands there and is chased, never knocked out
    put(a.p, B.x * 0.3, B.z * 0.3); // between the boss and the plaza, within its sight
    run(12.2);
    const bot = B.bot!;
    expect(bot.maxHp).toBe(120);
    let far = 0, near = Infinity;
    for (let i = 0; i < 60 * 20; i++) { w.tick(); far = Math.max(far, Math.hypot(bot.x - B.x, bot.z - B.z)); near = Math.min(near, Math.hypot(bot.x, bot.z)); }
    expect(far).toBeGreaterThan(5); // it did chase
    expect(far).toBeLessThanOrEqual(BOSS.leash + 0.5);
    expect(near).toBeGreaterThanOrEqual(BOSS.plazaMin - 0.01);
    expect([bossHp(0), bossHp(1), bossHp(2), bossHp(3)]).toEqual([120, 120, 390, 510]);
  });
});

describe('A5 Peaceful mode, A7 where the hit came from', () => {
  it('is saved, shows in YouState, and switches Battle Mode off (10 s after a fight)', () => {
    const a = join('Pacifist', { mission: { i: VETERAN, p: 0 } });
    expect(a.you().peace).toBe(false);
    w.onBattle(a.p, true); expect(a.p.battle).toBe(true);
    a.p.lastHitAt = w.time;
    w.onPeace(a.p, true);
    expect(a.p.profile.peace).toBeFalsy();
    expect(a.errs().at(-1)).toMatch(/just in a fight/);
    run(10.1);
    w.onPeace(a.p, true);
    expect(a.p.profile.peace).toBe(true);
    expect(a.p.battle).toBe(false);
    expect(a.last('you').you).toMatchObject({ peace: true, battle: false });
    run(3.1);
    w.onBattle(a.p, true);
    expect(a.p.battle).toBe(false);
    expect(a.errs().at(-1)).toMatch(/Peaceful mode is on/);
  });
  it('stays on for at least 30 s: not a shield for one hit', () => {
    const a = join('Quick', { mission: { i: VETERAN, p: 0 } });
    w.onPeace(a.p, true); run(5); w.onPeace(a.p, false);
    expect(a.p.profile.peace).toBe(true);
    expect(a.errs().at(-1)).toMatch(/switch Peaceful mode off in 2\d s/);
    run(26); w.onPeace(a.p, false);
    expect(a.p.profile.peace).toBe(false);
  });
  it('nobody is hurt while they answer the call of Molly (90 s at most); a new scout gets more time after a hit', () => {
    const a = join('Caller'), at = wild(), from = { x: at.x + 1, z: at.z };
    put(a.p, at.x, at.z); a.p.invulnUntil = 0;
    const h = a.p.hearts;
    a.p.task = { mode: 'call' } as any; a.p.callUntil = w.time + 90;
    w.hurt(a.p, 1, 1, 1, undefined, from);
    expect(a.p.hearts).toBe(h);
    a.p.task = null; expect(w.answeringCall(a.p)).toBe(true); expect(a.p.callUntil - w.time).toBeCloseTo(8); // a moment to read the answer
    a.p.callUntil = w.time;
    w.hurt(a.p, 1, 1, 1, undefined, from);
    expect(a.p.hearts).toBe(h - 1);
    expect(a.p.invulnUntil - w.time).toBeCloseTo(2.5);
    a.p.task = null;
  });
  it('monsters hit a normal player (with the attacker\'s place in kb.from) and leave a peaceful one alone', () => {
    const a = join('Target', { mission: { i: VETERAN, p: 0 } }), b = join('Friend', { mission: { i: VETERAN, p: 0 }, peace: true }), at = wild();
    put(a.p, at.x, at.z); put(b.p, at.x + 30, at.z);
    const g1 = monster(BotKind.Gloop, at.x + 1.2, at.z), g2 = monster(BotKind.Gloop, at.x + 31.2, at.z);
    const h = a.p.hearts;
    for (let i = 0; i < 100 && a.p.hearts === h; i++) w.tick();
    expect(a.p.hearts).toBe(h - 1);
    const kb = a.last('kb');
    expect(kb.from[0]).toBeCloseTo(g1.x, 0); expect(kb.from[1]).toBeCloseTo(g1.z, 0);
    run(6);
    expect(b.p.hearts).toBe(w.maxHearts(b.p));
    expect(b.last('kb')).toBeUndefined();
    expect(Math.hypot(g2.x - b.p.x, g2.z - b.p.z)).toBeLessThan(25); // it was there all the time
  });
  it('a Yeti freezes only with a hit that lands, and leaves time to run before the next freeze', () => {
    const a = join('Chilly', { mission: { i: VETERAN, p: 0 } }), at = wild();
    put(a.p, at.x, at.z);
    const y = monster(BotKind.Yeti, at.x + 1.5, at.z), froze: number[] = [];
    for (let i = 0; i < 20 * 20; i++) {
      a.p.hearts = 5; y.x = at.x + 1.5; y.z = at.z; put(a.p, at.x, at.z);
      const n = a.got.filter(m => m.t === 'freeze').length; w.tick();
      if (a.got.filter(m => m.t === 'freeze').length > n) froze.push(w.time);
    }
    expect(froze.length).toBeGreaterThan(1);
    for (let i = 1; i < froze.length; i++) expect(froze[i] - froze[i - 1]).toBeGreaterThan(6);
  });
  it('meteors and Void Raiders do not hurt a peaceful player; lava has no kb.from', () => {
    const a = join('Stargazer', { mission: { i: VETERAN, p: 0 }, peace: true }), b = join('Unlucky', { mission: { i: VETERAN, p: 0 } }), at = wild();
    put(a.p, at.x, at.z); put(b.p, at.x + 2, at.z);
    w.meteor = { x: at.x + 1, z: at.z, at: w.time };
    run(0.1);
    expect(a.p.hearts).toBe(w.maxHearts(a.p));
    expect(b.p.hearts).toBe(w.maxHearts(b.p) - 1);
    expect(b.last('kb').from).toEqual([Math.round((at.x + 1) * 100) / 100, Math.round(at.z * 100) / 100]);
    w.hurt(b.p, 0, 1, 1); // a push without an attacker (lava)
    b.p.invulnUntil = 0; w.hurt(b.p, 0, 1, 1);
    expect(b.last('kb').from).toBeUndefined();
    // an enemy crew: its astronaut next to a peaceful player never zaps
    a.p.profile.friends[0] = -80;
    const n = w.npcs.find(x => x.crew === 0)!;
    n.x = at.x + 4; n.z = at.z; n.nextZap = 0;
    const m0 = a.got.length;
    run(6);
    expect(a.p.hearts).toBe(w.maxHearts(a.p));
    expect(a.got.slice(m0).some(m => m.t === 'kb')).toBe(false);
  });
  it('a peaceful player cannot zap, freeze or super monsters: one kind message in 5 s', () => {
    const a = join('Dove', { mission: { i: VETERAN, p: 0 }, peace: true, superCharge: 100, arts: { freeze: 1 } }), at = wild();
    w.refreshStats(a.p);
    put(a.p, at.x, at.z);
    const g = monster(BotKind.Rocko, at.x + 4, at.z), hp = g.hp, yaw = Math.PI / 2; // +x
    const zap = () => { g.x = at.x + 4; g.z = at.z; w.onZap(a.p, yaw); }; // (the golem wanders: it is put back in front of the player)
    for (let k = 0; k < 4; k++) { zap(); run(0.6); }
    g.x = at.x + 4; g.z = at.z; w.onSuper(a.p); w.onAbility(a.p, 'freeze', yaw);
    expect(g.hp).toBe(hp);
    expect(g.frozenUntil).toBeLessThanOrEqual(w.time);
    expect(a.p.profile.superCharge).toBe(100); // not spent
    expect(a.errs().filter(e => /Peaceful mode is on/.test(e)).length).toBe(1);
    run(5); zap();
    expect(a.errs().filter(e => /Peaceful mode is on/.test(e)).length).toBe(2);
    // switched off: the same zap hits
    w.onPeace(a.p, false); run(0.6); zap();
    expect(g.hp).toBeLessThan(hp);
  });
  it('"Power Up": a scout who already has a Solar Panel does not have to build another one', () => {
    const i = STORY.findIndex(m => m.id === 'm17') - 1, part = STORY[i];
    const a = join('EarlyBird', { mission: { i, p: 0 } });
    w.save.data.modules.push({ id: 99001, type: 'solar', x: 300, z: 300, rot: 0, owner: 'earlybird' });
    w.event(a.p, part.event, part.count);
    expect(a.p.profile.mission.i).toBe(i + 2);
    w.save.data.modules = w.save.data.modules.filter((m: { id: number }) => m.id !== 99001);
  });
  it('the story is never blocked silently: a fight mission has a peaceful way, a night still counts', () => {
    const calm = 'Peaceful way: collect';
    const a = join('Reader', { mission: { i: STORY.findIndex(m => m.id === 'm2'), p: 0 } });
    expect(a.last('radio').goal).not.toContain(calm);
    w.onPeace(a.p, true);
    expect(a.last('radio').goal).toBe('Peaceful way: collect 15 Levi Coins');
    expect(a.last('you').you.mission).toMatchObject({ title: 'First Fight', goal: 'Peaceful way: collect 15 Levi Coins', prog: 0, count: 15, ev: 'coin' });
    w.event(a.p, 'coin', 10);
    expect(a.p.profile.mission).toMatchObject({ i: 1, p: 0, q: 10 });
    w.event(a.p, 'coin', 10);
    expect(a.p.profile.mission).toEqual({ i: 2, p: 0 }); // First Fight is done without a fight, the next one starts clean
    const z = join('Fighter', { mission: { i: STORY.findIndex(m => m.id === 'm2'), p: 0 } });
    w.event(z.p, 'coin', 50); // not peaceful: coins do not count
    expect(z.p.profile.mission).toEqual({ i: 1, p: 0 });
    const b = join('Rejoiner', { mission: { i: STORY.findIndex(m => m.id === 'm12'), p: 0 }, peace: true });
    expect(b.last('radio').goal).toContain(calm);
    // Night Watch (m8) for a peaceful player: the night passes, the mission is done
    const c = join('Sleepy', { mission: { i: STORY.findIndex(m => m.id === 'm8'), p: 0 }, peace: true });
    expect(c.last('radio').goal).not.toContain(calm);
    const nights = w.nightNo;
    w.startPhase = 0.6 - w.time / DAY_SECONDS; w.time = Math.round(w.time); // (the fake clock: any phase will do)
    const toNight = () => { for (let i = 0; i < DAY_SECONDS * 20 && !w.night; i++) w.tick(); };
    const toDay = () => { for (let i = 0; i < DAY_SECONDS * 20 && w.night; i++) w.tick(); };
    toDay(); toNight();
    expect(w.nightNo).toBeGreaterThan(nights);
    const n1 = w.nightNo;
    toDay();
    expect(w.nightNo).toBe(n1); // one number for the whole night
    expect(c.p.profile.mission.i).toBe(STORY.findIndex(m => m.id === 'm8') + 1);
  });
  it('Void Raiders raid a base only if somebody of the team is not peaceful', () => {
    const a = join('Gardener', { mission: { i: VETERAN, p: 0 }, peace: true }), at = wild();
    w.save.data.modules.push(mod(30, 'solar', at.x, at.z, 'gardener'));
    w.startNpcRaids('gardener');
    expect(w.npcs.some(n => n.raid)).toBe(false);
    a.p.profile.peace = false;
    w.startNpcRaids('gardener');
    expect(w.npcs.filter(n => n.raid?.owner === 'gardener').length).toBeGreaterThan(0);
    for (const n of w.npcs) n.raid = undefined;
  });
  it('little astronauts get Peaceful mode the first time only', () => {
    const a = join('Tiny');
    w.littleStart(a.p);
    expect(a.p.profile.peace).toBe(true);
    expect(a.last('you').you.peace).toBe(true);
    a.p.profile.peace = false;
    w.littleStart(a.p);
    expect(a.p.profile.peace).toBe(false);
  });
});

describe('A6 missions', () => {
  it('"coin" counts the coins of chests, crystals and raider bags, never of a bag that a player dropped', () => {
    const a = join('Collector'); // m1: collect 10 coins
    const drop = (kind: ItemKind, value: number, owner?: string) => { const it = w.dropItem(kind, { x: a.p.x, z: a.p.z }, value); it.y = a.p.y - 1; it.owner = owner; run(0.1); };
    drop(ItemKind.Bag, 50, 'collector');
    expect(a.p.profile.coins).toBe(50);
    expect(a.p.profile.mission).toMatchObject({ i: 0, p: 0 });
    drop(ItemKind.Crystal, 4);
    expect(a.p.profile.mission).toMatchObject({ i: 0, p: 4 });
    drop(ItemKind.Bag, 9, 'somebody'); // two friends could pass one bag to and fro
    expect(a.p.profile.mission).toMatchObject({ i: 0, p: 4 });
    drop(ItemKind.Bag, 3); // a Void Raider lost it
    expect(a.p.profile.mission).toMatchObject({ i: 0, p: 7 });
    drop(ItemKind.Chest, 25);
    expect(a.p.profile.mission.i).toBe(1);
  });
  it('a find that finishes its own mission is not counted again for the next coin mission', () => {
    const i = STORY.findIndex(m => m.id === 'm23'); // ice crystal, then m24: 200 coins
    const a = join('Miner', { mission: { i, p: 0 } });
    w.event(a.p, 'ice_crystal');
    expect(a.p.profile.mission).toMatchObject({ i: i + 1, p: 0 });
  });
  it('"Safe Keeping" (m4) counts what is already in the Vault when it starts', () => {
    const m3 = STORY.findIndex(m => m.id === 'm3');
    const a = join('Saver', { mission: { i: m3, p: 0 }, vault: 30 });
    w.event(a.p, 'buy');
    expect(a.p.profile.mission.i).toBe(m3 + 2); // m4 was done at once
    const b = join('Halfway', { mission: { i: m3 + 1, p: 0 }, vault: 12 }); // an old save, already on m4
    expect(b.p.profile.mission).toMatchObject({ i: m3 + 1, p: 12 });
    const c = join('Later', { mission: { i: STORY.length + 2, p: 0, pick: 5 }, vault: 500 }); // the repeatable "Saver": only new deposits
    expect(c.p.profile.mission.p).toBe(0);
  });
});

describe('A8 day and night', () => {
  it('the server clock follows phaseAfter: the night takes NIGHT_SECONDS of a DAY_SECONDS day, and never runs back', () => {
    w.startPhase = 0.04;
    let night = 0, last = -1, wraps = 0;
    for (let s = 0; s < DAY_SECONDS; s++) {
      w.time = s;
      expect(w.phase).toBeCloseTo(phaseAfter(0.04, s), 10);
      if (isNight(w.phase)) night++;
      if (w.phase < last) wraps++;
      last = w.phase;
    }
    expect(Math.abs(night - NIGHT_SECONDS)).toBeLessThanOrEqual(1);
    expect(wraps).toBe(1); // once a day, from 1 back to 0
    w.time = DAY_SECONDS; expect(w.phase).toBeCloseTo(0.04, 6);
  });
});

describe('A9 stage celebration', () => {
  it('tells the team once when a stage is finished for the first time', () => {
    const a = join('Mayor', { mission: { i: VETERAN, p: 0 } }), at = wild();
    w.startPhase = 0.25 - w.time / DAY_SECONDS; run(0.1); // noon: the panels work
    const need = Math.ceil(rocketLevel(1).oxygenPoints / 5);
    let id = 50;
    for (let k = 0; k < need; k++) {
      if (k % 4 === 0) w.save.data.modules.push(mod(id++, 'solar', at.x + k * 3, at.z + 6, 'mayor'));
      w.save.data.modules.push(mod(id++, 'oxygen', at.x + k * 3, at.z, 'mayor'));
    }
    w.recompute();
    expect(w.readyFor(a.p).parts[0]).toBe(25);
    expect(a.got.filter(m => m.t === 'stage')).toEqual([{ t: 'stage', n: 0, title: 'Oxygen' }]);
    const ox = w.save.data.modules.find(m => m.type === 'oxygen')!;
    ox.hp = 0; w.recompute();
    expect(w.readyFor(a.p).parts[0]).toBeLessThan(25);
    delete ox.hp; w.recompute();
    expect(w.readyFor(a.p).parts[0]).toBe(25);
    expect(a.got.filter(m => m.t === 'stage').length).toBe(1); // repaired: no second party
  });
});

describe('A10 crew astronauts', () => {
  it('every refused gift, protection or help gets a clear message', () => {
    const a = join('Visitor', { mission: { i: VETERAN, p: 0 }, coins: 3 });
    const n = w.npcs.find(x => x.crew === 0)!;
    put(a.p, n.x + 2, n.z);
    const said = () => a.errs().at(-1);
    const before = a.errs().length;
    w.onCrew(a.p, n.id, 'gift'); expect(said()).toMatch(/10 carried coins \(you carry 3\)/);
    w.onCrew(a.p, n.id, 'protect'); expect(said()).toMatch(/Only the Void Raiders/);
    w.onCrew(a.p, n.id, 'help'); expect(said()).toMatch(/like you more/);
    n.alive = false; n.respawnAt = w.time + 1e6;
    w.onCrew(a.p, n.id, 'gift'); expect(said()).toMatch(/knocked out right now/);
    n.alive = true;
    w.onCrew(a.p, 1, 'gift'); expect(said()).toMatch(/not here/);
    put(a.p, n.x + 30, n.z);
    w.onCrew(a.p, n.id, 'gift'); expect(said()).toMatch(/Walk closer/);
    expect(a.errs().length).toBe(before + 6);
  });
  it('the astronaut stands still while a scout stands next to it — for up to a minute', () => {
    const a = join('Talker', { mission: { i: VETERAN, p: 0 }, coins: 30 });
    const n = w.npcs.find(x => x.crew === 1)!;
    run(3); // it walks around its camp
    put(a.p, n.x + 3, n.z); a.p.anim = Anim.Idle;
    run(0.1);
    const x0 = n.x, z0 = n.z;
    let moved = 0;
    for (let i = 0; i < (CREW_TALK_SECS - 2) * 20; i++) { put(a.p, x0 + 3, z0); w.tick(); moved = Math.max(moved, Math.hypot(n.x - x0, n.z - z0)); }
    expect(moved).toBeLessThan(0.5);
    w.onCrew(a.p, n.id, 'gift');
    expect(a.p.profile.coins).toBe(20); // still in reach after a long look at the panel
    for (let i = 0; i < 30 * 20; i++) { put(a.p, x0 + 3, z0); w.tick(); moved = Math.max(moved, Math.hypot(n.x - x0, n.z - z0)); }
    expect(moved).toBeGreaterThan(1); // after a minute it goes back to work
  });
});

describe('A11 the Arcade race ends by itself', () => {
  it('sends the result when the time is over, without waiting for an answer', () => {
    const a = join('Racer');
    a.p.studying = true;
    w.onArcade(a.p, 'start');
    expect(a.last('arcade')).toMatchObject({ state: 'q', i: 0 });
    run(59.5);
    expect(a.last('arcade').state).toBe('q');
    run(1);
    expect(a.last('arcade')).toMatchObject({ state: 'done', right: 0, secsLeft: 0 });
    expect(a.p.arcade).toBeUndefined();
  });
});
