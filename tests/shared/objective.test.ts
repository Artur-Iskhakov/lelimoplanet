import { STORY } from '../../shared/missions';
import { describe, expect, it } from 'vitest';
import { SIEGE_NEAR, arrowAngle, buildSpot, pickObjective, COLONY_EVENTS, missionTip, pillText } from '../../shared/objective';
import { LAB_DOOR, SHOP_POS, VOLCANO } from '../../shared/config';
import { placementError } from '../../shared/buildings';
import { BotKind } from '../../shared/protocol';
import { ICE } from '../../shared/config';

const me = { x: 0, z: 0 };

describe('🎯 objective marker', () => {
  it('danger beats the story mission', () => {
    const t = pickObjective({ me, planet: 0, ev: 'study', siege: { x: 50, z: 5 } });
    expect(t?.kind).toBe('siege');
    expect(pickObjective({ me, planet: 0, ev: 'study', alarm: { x: 1, z: 1 } })?.kind).toBe('alarm');
    expect(pickObjective({ me, planet: 0, ev: 'study', boss: { x: 9, z: 9 } })?.kind).toBe('boss');
  });
  it('🌿 Peaceful mode: no fight takes the marker; 🚀 a landing ship does', () => {
    expect(pickObjective({ me, planet: 0, ev: 'study', peace: true, siege: { x: 50, z: 5 }, boss: { x: 60, z: 0 }, alarm: { x: 1, z: 1 } })?.kind).toBe('lab');
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', peace: true, bots: [{ x: 20, z: 0, kind: 0 }] })).toBeNull();
    expect(pickObjective({ me, planet: 0, ev: 'study', ship: { x: 40, z: 0 } })?.kind).toBe('ship');
  });
  it('points at the place the mission needs', () => {
    expect(pickObjective({ me, planet: 0, ev: 'study' })).toMatchObject({ kind: 'lab', x: LAB_DOOR.x, z: LAB_DOOR.z });
    expect(pickObjective({ me, planet: 0, ev: 'deposit' })).toMatchObject({ kind: 'shop', x: SHOP_POS.x });
    expect(pickObjective({ me, planet: 0, ev: 'volcano_rim' })).toMatchObject({ kind: 'volcano', x: VOLCANO.x });
  });
  it('crystal missions point at a crystal in the zone, never at the lava; upgrade points at the Institute while research is missing', () => {
    const at = { x: VOLCANO.x + 40, z: VOLCANO.z }, rim = { x: VOLCANO.x + 14, z: VOLCANO.z };
    expect(pickObjective({ me: rim, planet: 0, ev: 'magma_crystal', crystals: [{ x: 5, z: 5 }, at] })).toMatchObject({ x: at.x, label: 'Magma crystal' });
    expect(pickObjective({ me: rim, planet: 0, ev: 'magma_crystal', crystals: [{ x: 5, z: 5 }] })).toBeNull();
    expect(pickObjective({ me, planet: 0, ev: 'magma_crystal', crystals: [] })).toMatchObject({ kind: 'volcano' });
    expect(pickObjective({ me, planet: 0, ev: 'upgrade', needLab: true })?.kind).toBe('lab');
    expect(pickObjective({ me, planet: 0, ev: 'upgrade' })?.kind).toBe('shop');
  });
  it('Yeti and Ember missions point at the monster, or at its zone while none is in sight', () => {
    const bots = [{ x: 20, z: 0, kind: BotKind.Rocko }, { x: ICE.x + 30, z: ICE.z, kind: BotKind.Yeti }], near = { x: ICE.x + 50, z: ICE.z };
    expect(pickObjective({ me, planet: 0, ev: 'kill_yeti', bots: [] })).toMatchObject({ kind: 'ice', x: ICE.x, z: ICE.z, label: 'Ice Caves' });
    expect(pickObjective({ me: near, planet: 0, ev: 'kill_yeti', bots })).toMatchObject({ x: ICE.x + 30, label: 'Yeti' });
    expect(pickObjective({ me: near, planet: 0, ev: 'kill_yeti', bots: [] })).toBeNull();
    expect(pickObjective({ me, planet: 0, ev: 'kill_ember' })).toMatchObject({ kind: 'volcano', x: VOLCANO.x, label: 'Volcano' });
  });
  it('picks the nearest chest / matching bot, ignores far ones', () => {
    expect(pickObjective({ me, planet: 0, ev: 'chest', chests: [{ x: 90, z: 0 }, { x: 20, z: 0 }] })).toMatchObject({ x: 20 });
    expect(pickObjective({ me, planet: 0, ev: 'chest', chests: [{ x: 500, z: 0 }] })).toBeNull();
    const bots = [{ x: 5, z: 0, kind: BotKind.Gloop }, { x: 40, z: 0, kind: BotKind.Zip }];
    expect(pickObjective({ me, planet: 0, ev: 'kill_zip', bots })).toMatchObject({ x: 40 });
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', bots })).toMatchObject({ x: 5 });
  });
  it('shows a new scout the nearest coin, and the place the tutorial asks for first', () => {
    const coins = [{ x: 30, z: 0 }, { x: 9, z: 0 }];
    expect(pickObjective({ me, planet: 0, ev: 'coin', coins, meteor: { x: 60, z: 0 } })).toMatchObject({ kind: 'coin', x: 9 });
    expect(pickObjective({ me, planet: 0, ev: 'coin' })).toBeNull(); // later coin missions: no marker
    expect(pickObjective({ me, planet: 0, ev: 'coin', coins, guide: 'shop' })).toMatchObject({ kind: 'shop' });
    expect(pickObjective({ me, planet: 0, ev: 'coin', coins, guide: 'lab' })).toMatchObject({ kind: 'lab' });
    expect(pickObjective({ me, planet: 0, ev: 'coin', coins, guide: 'lab', alarm: { x: 1, z: 1 } })?.kind).toBe('alarm');
  });
  it('visit-every-area skips the areas I have seen', () => {
    const biomes = [{ x: 10, z: 0, b: 0 }, { x: 30, z: 0, b: 1 }, { x: 60, z: 0, b: 2 }];
    expect(pickObjective({ me, planet: 0, ev: 'biome_new', seen: [0], biomes, biomeNames: ['A', 'B', 'C'] })).toMatchObject({ x: 30, label: 'B' });
    expect(pickObjective({ me, planet: 0, ev: 'biome_new', seen: [0, 1, 2], biomes })).toBeNull();
  });
  it('the meteor is the fallback; Toy Moon has no marker; other planets only show danger', () => {
    expect(pickObjective({ me, planet: 0, ev: 'super', meteor: { x: 3, z: 3 } })?.kind).toBe('meteor');
    expect(pickObjective({ me, planet: 0, ev: 'super' })).toBeNull();
    expect(pickObjective({ me, planet: 2, ev: 'study', siege: { x: 1, z: 1 } })).toBeNull();
    expect(pickObjective({ me, planet: 1, ev: 'study' })).toBeNull();
  });
  it('arrow: straight ahead is 0, a target on the left turns the arrow left', () => {
    expect(arrowAngle(me, { x: 0, z: 10 }, 0)).toBeCloseTo(0);
    expect(arrowAngle(me, { x: 10, z: 0 }, 0)).toBeCloseTo(-Math.PI / 2); // +x is to the left when looking +z
  });
});

import { earlyBonus, siegeStars } from '../../shared/siege';
describe('☠️ siege polish', () => {
  it('★ rating: survive, nothing broken, every monster zapped', () => {
    expect(siegeStars(false, 0, true)).toBe(0);
    expect(siegeStars(true, 3, false)).toBe(1);
    expect(siegeStars(true, 0, false)).toBe(2);
    expect(siegeStars(true, 0, true)).toBe(3);
  });
  it('calling a wave early pays per second skipped, capped', () => {
    expect(earlyBonus(30)).toBe(10);
    expect(earlyBonus(300)).toBe(20);
  });
});

import { exploreGoal } from '../../shared/learning/explore';
import { TOPICS } from '../../shared/learning/topics';
import { lessonSlider } from '../../client/src/ui/sims';
describe("🔭 Molly's challenge (explore goals)", () => {
  it('every lesson challenge can be solved with its slider, and the start value is not already a solution', () => {
    let n = 0;
    for (const t of TOPICS) for (const part of t.lesson) {
      const g = exploreGoal(part.sim, part.simParams); if (!g) continue;
      n++;
      const c = lessonSlider(part.sim, part.simParams);
      const vals: number[] = []; for (let v = c.min; v <= c.max + 1e-9; v += c.step) vals.push(Math.round(v * 1000) / 1000);
      expect(vals.some(v => g.ok(v)), `${t.id}: ${g.ask}`).toBe(true);
      expect(g.ok(c.start), `${t.id} starts solved: ${g.ask}`).toBe(false);
      expect(g.done(vals.find(v => g.ok(v))!)).toMatch(/\w/);
    }
    expect(n).toBeGreaterThanOrEqual(15);
  });
  // first hour, lane B (B2, B3)
  it('👜 my lost coin bag comes before the story mission and the boss, after a siege', () => {
    const bag = { x: 30, z: 4, value: 17 };
    expect(pickObjective({ me, planet: 0, ev: 'study', bag })).toMatchObject({ kind: 'bag', x: 30, z: 4, label: 'Your coins (17)', icon: '👜', color: 0xffd23a });
    expect(pickObjective({ me, planet: 0, ev: 'study', bag, boss: { x: 9, z: 9 } })?.kind).toBe('bag');
    expect(pickObjective({ me, planet: 1, bag })?.kind).toBe('bag');
    expect(pickObjective({ me, planet: 0, bag, siege: { x: 80, z: 0 } })?.kind).toBe('siege');
    expect(pickObjective({ me, planet: 0, ev: 'study', bag: null })?.kind).toBe('lab');
  });
  it('"Power Up" leads out of the plaza to a place where a Solar Panel can really stand', () => {
    const spot = buildSpot({ x: 0, z: 0 }, [], [])!;
    expect(placementError('solar', spot.x, spot.z, [], [])).toBeNull();
    expect(pickObjective({ me: { x: 0, z: 0 }, planet: 0, ev: 'build_solar', site: spot })).toMatchObject({ kind: 'site', x: spot.x, z: spot.z });
    expect(buildSpot(spot, [], [])).toBeNull(); // I stand on it: the card says "Press C"
    const taken = [{ id: 1, type: 'solar' as const, x: spot.x, z: spot.z, rot: 0, owner: 'a' }];
    expect(buildSpot({ x: 0, z: 0 }, taken, [])).not.toEqual(spot);
    expect(missionTip('build_solar', false)).toContain('Press C'); expect(missionTip('build_solar', true)).toContain('Press C');
  });
  it('👜 a bag far away gives the marker back to the mission after a while', () => {
    const far = { x: me.x + 90, z: me.z, value: 5 };
    expect(pickObjective({ me, planet: 0, ev: 'study', bag: { ...far, fresh: true } })?.kind).toBe('bag');
    expect(pickObjective({ me, planet: 0, ev: 'study', bag: far })?.kind).toBe('lab');
    expect(pickObjective({ me, planet: 0, ev: 'study', bag: { ...far, x: me.x + 20 } })?.kind).toBe('bag');
  });
  it('the first fight points a new scout to a Gloop, never to a nearer Rocko', () => {
    const bots = [{ x: me.x + 5, z: me.z, kind: BotKind.Rocko }, { x: me.x + 40, z: me.z, kind: BotKind.Gloop }];
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', newScout: true, bots })).toMatchObject({ x: me.x + 40, label: 'Gloop' });
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', newScout: true, bots: bots.slice(0, 1) })).toBeNull();
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', bots })).toMatchObject({ x: me.x + 5, label: 'Bot' });
  });
  it('the boss never takes the marker from a new scout, unless the mission is about the boss', () => {
    const boss = { x: 90, z: 9 };
    expect(pickObjective({ me, planet: 0, ev: 'coin', newScout: true, boss, coins: [{ x: 5, z: 5 }] })?.kind).toBe('coin');
    expect(pickObjective({ me, planet: 0, ev: 'study', newScout: true, boss })?.kind).toBe('lab');
    expect(pickObjective({ me, planet: 0, ev: 'boss', newScout: true, boss })?.kind).toBe('boss');
    expect(pickObjective({ me, planet: 0, ev: 'study', newScout: false, boss })?.kind).toBe('boss');
  });
  it('the shop and lab steps of the tutorial keep the marker from the boss for everybody', () => {
    const boss = { x: 90, z: 9 };
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', guide: 'shop', boss })?.kind).toBe('shop');
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', guide: 'lab', boss })?.kind).toBe('lab');
  });
  it('in a siege: near the base the marker is on the nearest siege monster, far away on the base', () => {
    const siege = { x: 100, z: 0 }, bots = [{ x: 110, z: 0, kind: BotKind.Mite }, { x: 95, z: 3, kind: BotKind.Brute }, { x: 99, z: 0, kind: BotKind.Gloop }];
    expect(pickObjective({ me: { x: 70, z: 0 }, planet: 0, siege, bots })).toMatchObject({ kind: 'siege', x: 95, z: 3, icon: '👾' });
    expect(pickObjective({ me: { x: 59, z: 0 }, planet: 0, siege, bots })).toMatchObject({ kind: 'siege', x: 100, z: 0, label: 'Defend the base!' });
    expect(pickObjective({ me: { x: 70, z: 0 }, planet: 0, siege, bots: [bots[2]] })).toMatchObject({ x: 100, z: 0 });
    expect(SIEGE_NEAR).toBe(40);
  });
});

describe('what to do next, in words', () => {
  it('the line on top is a sentence', () => {
    expect(pillText({ kind: 'shop', label: 'Levi Shop' })).toBe('Go to: Levi Shop');
    expect(pillText({ kind: 'bag', label: 'Your coins (17)' })).toBe('Get back: Your coins (17)');
    expect(pillText({ kind: 'siege', label: 'Defend the base!' })).toBe('Defend the base!');
  });
  it('a mission without a marker has a tip, and a door has its key', () => {
    for (const ev of ['chest', 'meteor', 'survive_night', 'super', 'build_solar', 'stage_done', 'kill_zip']) expect(missionTip(ev, false), ev).not.toBe('');
    expect(missionTip('buy', true)).toContain('Press E');
    expect(missionTip('chest', true)).toBe('');
  });
  it('every story mission that can be without a marker has a tip', () => {
    const always = new Set(['coin', 'summit', 'biome_new', 'gift', 'befriend', 'volcano_rim', 'buy', 'deposit', 'upgrade', 'study', 'research']); // a marker always points somewhere
    for (const m of STORY) for (const p of [m, ...(m.steps ?? []), ...(m.ways ?? [])]) if (!always.has(p.event)) expect(missionTip(p.event, false), `${m.id} ${p.event}`).not.toBe('');
    expect(COLONY_EVENTS.has('stage_done')).toBe(true);
  });
});
