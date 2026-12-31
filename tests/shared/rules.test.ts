import { describe, expect, it } from 'vitest';
import { ARTIFACT_BY_ID, isArtifactId, levelCost, paidTotal, sellBackValue } from '../../shared/artifacts';
import { computePower, greenhouseGrowth, isModuleId, moduleSolids, powerAt, readiness, repairCost, type Placed } from '../../shared/buildings';
import { parseClientMsg } from '../../shared/schema';
import { rocketLevel } from '../../shared/levels';

describe('artifacts', () => {
  it('only real ids are accepted', () => {
    expect(isArtifactId('boots')).toBe(true);
    for (const bad of ['constructor', '__proto__', 'toString', '', 42, null]) expect(isArtifactId(bad)).toBe(false);
  });
  it('prices double per level and sell back is half of what was paid', () => {
    const a = ARTIFACT_BY_ID.boots;
    expect([1, 2, 3].map(l => levelCost(a, l))).toEqual([30, 60, 120]);
    expect(paidTotal(a, 3)).toBe(210);
    expect(sellBackValue(a, 3)).toBe(105);
  });
});

describe('buildings', () => {
  const mod = (id: number, type: Placed['type'], x: number, z: number): Placed => ({ id, type, x, z, rot: 0, owner: 'a' });
  it('a 900 W solar panel powers its nearest machines while the watts last', () => {
    // 4 oxygen generators × 200 W = 800 W ≤ 900 W; the 5th (far away) gets nothing
    const mods = [mod(1, 'solar', 40, 40), mod(2, 'oxygen', 44, 40), mod(3, 'oxygen', 40, 44), mod(4, 'oxygen', 36, 40), mod(5, 'oxygen', 40, 36), mod(6, 'oxygen', 90, 90)];
    const rep = computePower(mods);
    expect(mods.filter(m => m.type === 'oxygen' && m.powered).length).toBe(4);
    expect(rep.get(1)).toEqual({ supply: 900, used: 800, count: 4, sources: 1 });
    // 3 pumps × 300 W = 900 W fit exactly; a 4th pump does not
    const pumps = [mod(1, 'solar', 0, 0), ...[1, 2, 3, 4].map(i => mod(i + 1, 'pump', i * 2, 0))];
    computePower(pumps);
    expect(pumps.filter(m => m.type === 'pump' && m.powered).length).toBe(3);
    expect(isModuleId('constructor')).toBe(false);
  });
  it('at night only charged batteries give power (600 W)', () => {
    const mods = [mod(1, 'solar', 0, 0), mod(2, 'battery', 4, 0), mod(3, 'pump', 2, 2), mod(4, 'pump', 2, -2), mod(5, 'pump', -2, 2), mod(6, 'battery', 60, 60), mod(7, 'oxygen', 62, 60)];
    computePower(mods, true);
    expect(mods.filter(m => m.type === 'pump' && m.powered).length).toBe(2); // 2 × 300 = 600 W
    expect(mods.find(m => m.id === 7)!.powered).toBe(false); // that battery has no panel to charge it
  });
  it('panels that reach the same machines share watts (a grid): need ÷ 900, rounded up', () => {
    // 7 greenhouses × 250 W = 1750 W → 1750 ÷ 900 = 1.9 → 2 panels run all 7
    const gh = [1, 2, 3, 4, 5, 6, 7].map(i => mod(10 + i, 'greenhouse', i * 2, 4));
    const mods = [mod(1, 'solar', 4, 0), mod(2, 'solar', 12, 0), ...gh];
    const rep = computePower(mods);
    expect(gh.every(m => m.powered)).toBe(true);
    expect(rep.get(1)).toEqual({ supply: 1800, used: 1750, count: 7, sources: 2 });
    expect(rep.get(2)).toBe(rep.get(1));
  });
  it('a greenhouse grows as fast as its limiting factor (light, water, CO₂)', () => {
    const gh = { ...mod(1, 'greenhouse', 0, 0), powered: true };
    expect(greenhouseGrowth(gh, [gh]).coins).toBe(1); // light only: water and CO₂ are low
    const pump = { ...mod(2, 'pump', 6, 0), powered: true };
    expect(greenhouseGrowth(gh, [gh, pump]).coins).toBe(1); // more water alone does not help: CO₂ still limits
    const home = { ...mod(3, 'habitat', 0, 8), powered: true };
    expect(greenhouseGrowth(gh, [gh, pump, home]).coins).toBe(2);
    expect(greenhouseGrowth({ ...gh, powered: false }, [gh, pump, home]).coins).toBe(0);
  });
  it('a broken panel gives no power, a broken wall opens, repairs cost half the price × damage', () => {
    const mods = [{ ...mod(1, 'solar', 0, 0), hp: 0 }, mod(2, 'oxygen', 4, 0), { ...mod(3, 'habitat', 8, 0), hp: 0 }];
    computePower(mods);
    expect(mods[1].powered).toBe(false);
    expect(mods[2].powered).toBe(false); // broken habitats don't count for readiness either
    expect(moduleSolids({ ...mod(4, 'wall', 0, 0), hp: 0 })).toEqual([]);
    expect(moduleSolids(mod(5, 'wall', 0, 0)).length).toBe(3);
    expect(repairCost(mods[0])).toBe(10);
    expect(repairCost({ ...mod(6, 'solar', 0, 0), hp: 15 })).toBe(5);
    expect(repairCost(mod(7, 'solar', 0, 0))).toBe(0);
  });
  it('the planner reports spare watts at a spot', () => {
    const mods = [mod(1, 'solar', 0, 0), mod(2, 'greenhouse', 4, 0)];
    const p = powerAt(mods, 2, 2);
    expect(p.day).toEqual({ n: 1, supply: 900, spare: 650, unpowered: 0 });
    expect(p.night.n).toBe(0);
  });
  it('readiness stages unlock in order', () => {
    const mods = [1, 2, 3, 4, 5].map(i => ({ ...mod(i, 'oxygen', i * 5, 0), powered: true }));
    expect(readiness(mods).parts).toEqual([25, 0, 0, 0]);
  });
  it('rocket levels need more buildings, night power and a guarded pad', () => {
    const lv2 = rocketLevel(2), lv3 = rocketLevel(3);
    expect([1, 2, 3, 4].map(n => rocketLevel(n).points)).toEqual([25, 40, 55, 70]);
    expect([rocketLevel(1).night, lv2.night, lv2.guard, lv3.guard]).toEqual([false, true, false, true]);
    // 5 oxygen generators fill stage 1 on level 1, but only 5/8 of it on level 2
    const ox = (n: number) => Array.from({ length: n }, (_, i) => ({ ...mod(i + 1, 'oxygen', i * 5, 0), powered: true }));
    const night = (ms: Placed[], on: boolean) => ms.map(m => ({ ...m, powered: on }));
    expect(readiness(ox(5), lv2, night(ox(5), true)).parts[0]).toBe(15);
    // night shift: machines that stop at night don't count
    expect(readiness(ox(8), lv2, night(ox(8), false)).parts[0]).toBe(0);
    expect(readiness(ox(8), lv2, night(ox(8), true)).parts[0]).toBe(25);
    // guarded pad: without a working turret near the pad the last 5% stays locked
    const full = (lv: ReturnType<typeof rocketLevel>, turret: boolean) => {
      const n = Math.ceil(lv.points / 5); let id = 1;
      const ms: Placed[] = [];
      for (const t of ['oxygen', 'pump', 'greenhouse'] as const) for (let i = 0; i < n; i++) ms.push({ ...mod(id++, t, id * 3, 0), powered: true });
      for (let i = 0; i < n - 2; i++) ms.push({ ...mod(id++, 'habitat', id * 3, 10), powered: true });
      ms.push({ ...mod(id++, 'pad', 0, 50), powered: true });
      if (turret) ms.push({ ...mod(id++, 'turret', 5, 50), powered: true });
      return readiness(ms, lv, ms);
    };
    expect(full(lv3, false)).toMatchObject({ total: 95, miss: 'turret' }); // the HUD names the missing thing
    expect(full(lv3, true).total).toBe(100);
    // Lev's level 4 needs a School; level 5 needs 30 Oxygen Generators
    const lv4 = rocketLevel(4), lv5 = rocketLevel(5);
    expect([lv4.school, lv4.meteors, lv5.deadline > 0, rocketLevel(6).deadline]).toEqual([true, true, true, 0]);
    expect(full(lv4, true).total).toBe(95);
    expect(lv5.oxygenPoints).toBe(150);
    expect(readiness(ox(17), lv5, ox(17)).parts[0]).toBe(14);
    expect(readiness(ox(30), lv5, ox(30)).parts[0]).toBe(25);
  });
});

describe('message schema', () => {
  it('rejects junk', () => {
    expect(parseClientMsg('{"t":"buy","id":"constructor"}')).toBeNull();
    expect(parseClientMsg('{"t":"in","x":1e999,"y":0,"z":0,"yaw":0,"anim":0}')).toBeNull();
    expect(parseClientMsg('{"t":"vault","op":"dep","amount":-5}')).toBeNull();
    expect(parseClientMsg('nope')).toBeNull();
  });
  it('accepts valid messages', () => {
    expect(parseClientMsg('{"t":"buy","id":"boots"}')).toEqual({ t: 'buy', id: 'boots' });
    expect(parseClientMsg('{"t":"build","m":"solar","x":40,"z":40,"rot":1}')?.t).toBe('build');
  });
});

describe('Libi colony stages', () => {
  it('Outpost → Town → City', async () => {
    const { libiStage } = await import('../../shared/planets');
    expect(libiStage([])).toBe(0);
    expect(libiStage(['solar'])).toBe(0);
    expect(libiStage(['habitat'])).toBe(1);
    const town = ['habitat', 'habitat', 'refinery', 'solar', 'solar', 'mine', 'wall', 'wall'];
    expect(libiStage(town)).toBe(2);
    expect(libiStage(town.filter(t => t !== 'refinery').concat('wall'))).toBe(1);
    const city = [...town, 'habitat', 'cargo', ...Array(10).fill('wall')];
    expect(city.length).toBe(20);
    expect(libiStage(city)).toBe(3);
  });
});

describe('growing building price', () => {
  it('the first 60 buildings cost the normal price; then +2% per building', async () => {
    const { buildPrice } = await import('../../shared/buildings');
    expect(buildPrice('solar', 0)).toBe(20);
    expect(buildPrice('solar', 59)).toBe(20);
    expect(buildPrice('solar', 60)).toBe(Math.ceil(20 * 1.02));
    expect(buildPrice('habitat', 109)).toBe(160); // 110th building: double
    expect(buildPrice('habitat', 0, true)).toBe(72); // engineers: -10%
  });
});

describe('tuning with real numbers', () => {
  it('every tunable building makes a valid task from the base; tuned panels give +25%', async () => {
    const { tuneTask, TUNABLE } = await import('../../shared/learning/tune');
    const { checkAnswer, toView } = await import('../../shared/learning/tasks');
    const mk = (id: number, type: string, x: number, z: number, extra: Partial<Placed> = {}): Placed => ({ id, type: type as any, x, z, rot: 0, owner: 'a', powered: true, ...extra });
    const mods = [mk(1, 'solar', 0, 0), mk(2, 'oxygen', 3, 0), mk(3, 'oxygen', 0, 3), mk(4, 'pump', -3, 0), mk(5, 'greenhouse', 0, -4), mk(6, 'turret', 6, 6), mk(7, 'habitat', 9, 9), mk(8, 'battery', 2, 2), mk(9, 'mine', 40, 40), mk(10, 'fuelplant', -5, -5)];
    for (const type of Object.keys(TUNABLE)) for (const level of [0, 1, 2] as const) {
      const m = mods.find(x => x.type === type)!;
      const t = tuneTask(m, mods, level, { ice: 7 }, false);
      expect(t, type).not.toBeNull();
      expect(checkAnswer(t!, t!.answer).ok, type).toBe(true);
      expect((toView(t!, 1) as any).answer).toBeUndefined();
      expect(t!.prompt).not.toMatch(/undefined|NaN/);
    }
    const solar = tuneTask(mods[0], mods, 1, { ice: 0 })!;
    expect(solar.answer).toBe(Math.ceil((200 + 200 + 300 + 250 + 150 + 400) / 900)); // the real machines within 14 m: 2 oxygen, pump, greenhouse, turret, fuel plant
    const day = computePower([mk(1, 'solar', 0, 0, { tunedUntil: Date.now() + 60_000 }), mk(2, 'oxygen', 1, 0)]);
    expect([...day.values()][0].supply).toBe(1125);
  });
});

describe('siege balance', () => {
  it('a lone defender meets small waves; the first siege is a practice one; more defenders = bigger waves', async () => {
    const { waveSize } = await import('../../shared/siege');
    const total = (lv: number, d: number, pr = false) => [1, 2, 3].reduce((s, w) => { const x = waveSize(w, lv, d, pr); return s + x.mites + x.brutes * 3 + x.queen * 8; }, 0);
    expect(total(2, 1)).toBeLessThan(28);      // was 6+7+8 mites, 3 brutes and a queen (= 38)
    expect(total(2, 1, true)).toBeLessThan(total(2, 1));
    expect(waveSize(3, 2, 1, true).queen).toBe(0);
    expect(total(2, 3)).toBeGreaterThan(total(2, 1));
    expect(total(5, 1)).toBeGreaterThan(total(2, 1));
  });
});

describe('kind number input', () => {
  it('reads what children type', async () => {
    const { parseNumberInput: p } = await import('../../shared/learning/parse');
    expect(p('1,5')).toBe(1.5); expect(p('1.5')).toBe(1.5); expect(p(' 18 000 ')).toBe(18000); expect(p('18000 J')).toBe(18000);
    expect(p('3 panels')).toBe(3); expect(p('25 %')).toBe(25); expect(p('½')).toBe(0.5); expect(p('1½')).toBe(1.5); expect(p('3/4')).toBe(0.75);
    expect(p('−2')).toBe(-2); expect(p('-0,25')).toBe(-0.25); expect(p('1,234.5')).toBe(1234.5); expect(p('1.234,5')).toBe(1234.5);
    expect(p('abc')).toBeNull(); expect(p('')).toBeNull();
  });
});

describe('gear tuning tasks', () => {
  it('are valid for every gadget and level; tuning boosts the gadget', async () => {
    const { gearTuneTask, GEAR_TUNABLE } = await import('../../shared/learning/tune');
    const { checkAnswer } = await import('../../shared/learning/tasks');
    const { stats } = await import('../../shared/artifacts');
    const st = { walk: 7, ...stats({ boots: 2, jetpack: 3, hoverboard: 1, rover: 2 } as any) };
    let seed = 1; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const id of GEAR_TUNABLE) for (const l of [0, 1, 2] as const) for (let k = 0; k < 20; k++) {
      const t = gearTuneTask(id, l, st, 37, r);
      expect(checkAnswer(t, t.answer as number).ok, t.prompt).toBe(true);
      expect(t.prompt).not.toMatch(/NaN|undefined/);
    }
    // Speed Boots: walking speed, and "your base" only when there is one, at its real distance
    for (let k = 0; k < 20; k++) {
      const far = gearTuneTask('boots', 1, st, 63, r), none = gearTuneTask('boots', 1, st, null, r), next = gearTuneTask('boots', 1, st, 8, r);
      expect(far.prompt).toMatch(/you walk .* Your base is about 65 m away/); expect(far.answer).toBeCloseTo(65 / Number(/walk ([\d.]+) m/.exec(far.prompt)![1]), 1);
      for (const t of [none, next]) { expect(t.prompt).not.toMatch(/base/); expect(t.prompt).toMatch(/Imagine/); }
    }
    expect(stats({ jetpack: 1 } as any, { jetpack: true }).jetFuel).toBe(3.75);
    expect(stats({ boots: 1 } as any, { boots: true }).speedMul).toBeCloseTo(1.3125);
  });
});

describe('weekly streak dates', () => {
  it('week keys', async () => {
    const { weekKey, prevWeek } = await import('../../shared/progress');
    expect(weekKey(new Date(2026, 10, 2))).toBe('2026-W45'); // Monday 2 Nov 2026
    expect(weekKey(new Date(2026, 10, 8))).toBe('2026-W45'); // Sunday
    expect(weekKey(new Date(2026, 10, 9))).toBe('2026-W46');
    expect(prevWeek('2026-W45')).toBe('2026-W44');
    expect(prevWeek('2026-W01')).toBe('2025-W52');
    expect(prevWeek('2027-W01')).toBe('2026-W53');
  });
});

describe('review fixes', () => {
  it('18,000 is eighteen thousand; the streak survives one missed week with a freeze', async () => {
    const { parseNumberInput: p } = await import('../../shared/learning/parse');
    expect(p('18,000')).toBe(18000); expect(p('1,5')).toBe(1.5); expect(p('0,500')).toBe(0.5);
    const { effectiveStreak, prevWeek } = await import('../../shared/progress');
    const wk = '2026-W45';
    expect(effectiveStreak({ last: wk, streak: 3, freezes: 0 }, wk)).toBe(3);
    expect(effectiveStreak({ last: prevWeek(wk), streak: 3, freezes: 0 }, wk)).toBe(3);
    expect(effectiveStreak({ last: prevWeek(prevWeek(wk)), streak: 3, freezes: 1 }, wk)).toBe(3);
    expect(effectiveStreak({ last: prevWeek(prevWeek(wk)), streak: 3, freezes: 0 }, wk)).toBe(0);
  });
});
