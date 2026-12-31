// First hour, lane B (docs/specs/first-hour.md): the choices behind the new HUD parts, without a browser.
import { describe, expect, it } from 'vitest';
import { HIT_SECS, THREAT_MAX, onOval, pickThreats, type Threat } from '../../client/src/hitArrow';
import { healedHearts } from '../../client/src/hearts';
import { BATTLE_ASK, PEACE_ASK, PEACE_LABEL, PeaceOffer } from '../../client/src/peace';
import { CHAT_SECS, bossBarShown, foldColumn, stackTops } from '../../client/src/hudLayout';
import { STAGE_SECS, stageText } from '../../client/src/stageParty';
import { BIG_GOAL, SHIP_NEAR, SHIP_PROMPT, shipNear, shipText } from '../../client/src/shipCard';
import { arrowAngle } from '../../shared/objective';
import { phaseAfter, isNight, DAY_SECONDS, NIGHT_SECONDS } from '../../shared/config';
import { POD_POS } from '../../shared/plaza';
import { TOY } from '../../shared/toymoon';
import { BotKind, LifeState } from '../../shared/protocol';

const me = { x: 0, z: 0 };
const bot = (o: Partial<Threat>): Threat => ({ x: 0, z: -5, vx: 0, vz: 0, kind: BotKind.Gloop, wind: false, inView: false, ...o });

describe('B1 hit arrow and the warning chevron', () => {
  it('the arc points at the attacker relative to the camera and stays 1.5 s', () => {
    expect(HIT_SECS).toBe(1.5);
    expect(arrowAngle(me, { x: 0, z: 10 }, 0)).toBeCloseTo(0); // in front: up
    expect(Math.abs(arrowAngle(me, { x: 0, z: -10 }, 0))).toBeCloseTo(Math.PI); // behind: down
    expect(arrowAngle(me, { x: 0, z: -10 }, Math.PI)).toBeCloseTo(0); // I turned round: in front again
    const side = arrowAngle(me, { x: 10, z: 0 }, 0), at = onOval(side, 1280, 720);
    expect(Math.abs(at.x - 640)).toBeGreaterThan(100); expect(at.y).toBeCloseTo(360);
  });
  it('warns only about a hostile monster within 10 m, outside the view, that comes or winds up', () => {
    const coming = bot({ vz: 3 }), still = bot({ x: 4 }), wind = bot({ x: -6, z: 0, wind: true });
    expect(pickThreats(me, [coming, still, wind])).toEqual([coming, wind]);
    expect(pickThreats(me, [bot({ vz: 3, inView: true })])).toEqual([]);
    expect(pickThreats(me, [bot({ z: -10.5, vz: 3 })])).toEqual([]);
    expect(pickThreats(me, [bot({ vz: -3 })])).toEqual([]); // walking away
    expect(pickThreats(me, [bot({ vz: 3, kind: BotKind.Zip })])).toEqual([]);
  });
  it('shows at most two, the nearest first', () => {
    const far = bot({ z: -9, wind: true }), near = bot({ z: -2, wind: true }), mid = bot({ z: -5, wind: true });
    expect(THREAT_MAX).toBe(2);
    expect(pickThreats(me, [far, near, mid])).toEqual([near, mid]);
  });
});

describe('B8 healing and the clock', () => {
  it('a heart that comes back pulses; a revive or a hit does not', () => {
    const A = LifeState.Alive;
    expect(healedHearts({ hearts: 2, life: A }, { hearts: 3, life: A })).toEqual([2]);
    expect(healedHearts({ hearts: 1, life: A }, { hearts: 3, life: A })).toEqual([1, 2]);
    expect(healedHearts({ hearts: 3, life: A }, { hearts: 2, life: A })).toEqual([]);
    expect(healedHearts({ hearts: 0, life: LifeState.Downed }, { hearts: 5, life: A })).toEqual([]);
    expect(healedHearts(null, { hearts: 5, life: A })).toEqual([]);
  });
  it('the client clock uses the shared rule: a short night, one day in DAY_SECONDS', () => {
    expect(phaseAfter(0.2, DAY_SECONDS)).toBeCloseTo(0.2);
    let night = 0; for (let s = 0; s < DAY_SECONDS; s++) if (isNight(phaseAfter(0, s + 0.5))) night++;
    expect(Math.abs(night - NIGHT_SECONDS)).toBeLessThanOrEqual(2);
  });
});

describe('B5 / B6 Peaceful mode and Battle Mode', () => {
  const A = LifeState.Alive, D = LifeState.Downed;
  it('offers Peaceful mode when I get up after the second knock-out, once per visit', () => {
    const o = new PeaceOffer();
    expect([A, D, A].map(life => o.step({ life }))).toEqual([false, false, false]); // first knock-out: nothing
    expect(o.step({ life: D })).toBe(false); // the card waits for the respawn
    expect(o.step({ life: A })).toBe(true);
    expect([D, A, D, A].map(life => o.step({ life }))).toEqual([false, false, false, false]);
  });
  it('never offers it while it is on', () => {
    const o = new PeaceOffer();
    expect([A, D, A, D, A].map(life => o.step({ life, peace: true }))).toEqual([false, false, false, false, false]);
    expect(o.offered).toBe(false);
  });
  it('the words are the ones of the spec', () => {
    expect(PEACE_LABEL).toBe('🌿 Peaceful mode: monsters leave you alone');
    expect(PEACE_ASK).toBe('Too many monsters? Turn on Peaceful mode');
    expect(BATTLE_ASK).toBe('Other players can zap you. Turn on Battle Mode?');
  });
});

describe('B4 fewer boxes', () => {
  it('the boss bar hides in the Institute, on Toy Moon and when the boss is over 90 m away', () => {
    expect(bossBarShown(me, { x: 60, z: 0 }, false)).toBe(true);
    expect(bossBarShown(me, { x: 91, z: 0 }, false)).toBe(false);
    expect(bossBarShown(me, { x: 60, z: 0 }, true)).toBe(false);
    expect(bossBarShown({ x: TOY.x, z: TOY.z }, { x: TOY.x + 5, z: TOY.z }, false)).toBe(false);
    expect(bossBarShown(me, null, false)).toBe(false);
  });
  it('middle boxes stand one under the other; hidden ones take no room', () => {
    expect(stackTops([100, 0, 40, 30], 50, 8)).toEqual([50, 158, 158, 206]);
  });
  it('a too long right column lets the team quest wait first, then the colony plan, the mission, the shield', () => {
    const h = [210, 150, 80, 110, 120, 90]; // map, siege, shield, plan, mission, team
    expect(foldColumn(h, [5, 3, 4, 2], 2000, 10)).toEqual([false, false, false, false, false, false]);
    expect(foldColumn(h, [5, 3, 4, 2], 720, 10)).toEqual([false, false, false, false, false, true]);
    expect(foldColumn(h, [5, 3, 4, 2], 600, 10)).toEqual([false, false, false, true, false, true]);
    expect(foldColumn(h, [5, 3, 4, 2], 480, 10)).toEqual([false, false, false, true, true, true]);
    expect(foldColumn([210, 0, 0, 110, 120, 0], [5, 3, 4, 2], 400, 10)).toEqual([false, false, false, true, false, false]);
  });
  it('chat lines go after 8 s', () => { expect(CHAT_SECS).toBe(8); });
});

describe('B7 / B9 the big goal', () => {
  it('the stage banner names the stage and what comes next, for 4 s', () => {
    expect(STAGE_SECS).toBe(4);
    expect(stageText(0, 'Oxygen')).toEqual({ head: 'Stage 1 done!', name: '🫧 Oxygen', next: 'Next: 💧 Water' });
    expect(stageText(3, 'Colony').next).toMatch(/Colony Ship/);
  });
  it('E works within 4 m of the plaza rocket', () => {
    expect(SHIP_NEAR).toBe(4); expect(SHIP_PROMPT).toBe('E — COLONY SHIP');
    expect(shipNear({ x: POD_POS.x + 3.9, z: POD_POS.z })).toBe(true);
    expect(shipNear({ x: POD_POS.x + 4.1, z: POD_POS.z })).toBe(false);
  });
  it('the card says how ready the planet is and the next thing to build, in short sentences', () => {
    const t = shipText({ total: 37.4, stage: 1, landed: false });
    expect(t.pct).toBe(37); expect(t.next).toMatch(/Water Pumps/);
    expect(shipText({ total: 100, stage: 4, landed: false }).next).toMatch(/coming/);
    expect(shipText({ total: 100, stage: 4, landed: true }).next).toMatch(/Landing Pad/);
    for (const s of [t.what, t.next, BIG_GOAL]) for (const part of s.split(/[.!?]\s/)) expect(part.split(' ').length).toBeLessThanOrEqual(14);
    expect(BIG_GOAL).toBe('Build a base and fly the Colony Ship!');
  });
});
