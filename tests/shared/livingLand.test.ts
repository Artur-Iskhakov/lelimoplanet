import { describe, expect, it } from 'vitest';
import { MODULE_BY_ID, placementError, type ModuleId, type Placed } from '../../shared/buildings';
import { asleepAt, BARE_RING, cleanAirAt, landPatches, landPonds, lifeAt } from '../../shared/livingLand';
import { biomeAt, heightAt } from '../../shared/terrain';

const team = () => 'free';
let id = 1;
const mod = (type: ModuleId, x: number, z: number, more: Partial<Placed> = {}): Placed => ({ id: id++, type, x, z, rot: 0, owner: 'lev', ...more });
/** a flat meadow spot next to the east coast where a pump may stand */
const spot = (() => { for (let x = 80; x < 150; x += 2) for (let z = -60; z < 60; z += 2) if (biomeAt(x, z) === 0 && !placementError('pump', x, z, [], []) && !placementError('greenhouse', x - 8, z, [], []) && !placementError('habitat', x - 8, z + 6, [], [])) return { x, z }; throw new Error('no spot'); })();
const base = () => [mod('solar', spot.x - 4, spot.z - 4), mod('pump', spot.x, spot.z), mod('greenhouse', spot.x - 8, spot.z), mod('habitat', spot.x - 8, spot.z + 6)];

describe('living land', () => {
  it('starts asleep in the meadows and dunes; the Violet Woods and other lands are awake', () => {
    const seen = new Set<number>();
    for (let x = -300; x <= 300; x += 9) for (let z = -300; z <= 300; z += 9) {
      if (heightAt(x, z) < 0.6) continue;
      const b = biomeAt(x, z);
      if (Math.hypot(x, z) < 160 && b < 3) { seen.add(b); expect(lifeAt([], x, z)).toBe(b === 1 ? 1 : 0); }
      if (b >= 3) expect(lifeAt([], x, z)).toBe(1);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]);
    expect(asleepAt(1200, 20)).toBe(false);
  });
  it('a working greenhouse wakes the land around it, further with a pump and a dome', () => {
    const [sun, pump, gh, dome] = base();
    const alone = landPatches([sun, gh], team).find(p => p.kind === 'life')!, all = landPatches([sun, pump, gh, dome], team).find(p => p.kind === 'life')!;
    expect(all.r).toBeGreaterThan(alone.r);
    expect(lifeAt([alone], gh.x, gh.z)).toBe(1);
    expect(lifeAt([alone], gh.x - alone.r - 0.1, gh.z)).toBe(0);
  });
  it('no power or broken = nothing wakes', () => {
    const [sun, , gh] = base();
    expect(landPatches([gh], team)).toEqual([]);
    expect(landPatches([sun, { ...gh, hp: 0 }], team)).toEqual([]);
    expect(landPatches([{ ...sun, hp: 0 }, gh], team)).toEqual([]);
    expect(landPatches([{ ...sun, owner: 'x' }, gh], o => o)).toEqual([]); // another team's panel
  });
  it('does not fall asleep at night (the server sends powered = false then) and does not touch the buildings', () => {
    const mods = base(), night = mods.map(m => ({ ...m, powered: false }));
    expect(landPatches(night, team)).toEqual(landPatches(mods, team));
    expect(night.every(m => m.powered === false)).toBe(true);
  });
  it('the order of the buildings does not matter', () => {
    const mods = base(), back = [...mods].reverse();
    expect(landPatches(back, team)).toEqual(landPatches(mods, team));
    expect(landPonds(landPatches(back, team), back)).toEqual(landPonds(landPatches(mods, team), mods));
  });
  it('a pond stands on land, off every building; pumps close together share one', () => {
    const mods = [...base(), mod('pump', spot.x, spot.z + 6), mod('solar', spot.x - 4, spot.z + 10)];
    const ponds = landPonds(landPatches(mods, team), mods);
    expect(ponds.length).toBe(1);
    for (const p of ponds) {
      expect(p.low).toBeGreaterThan(0.4);
      expect(Math.hypot(p.x, p.z)).toBeGreaterThan(BARE_RING);
      for (const m of mods) expect(Math.hypot(m.x - p.x, m.z - p.z)).toBeGreaterThan(p.r + MODULE_BY_ID[m.type].radius);
    }
  });
  it('one Oxygen Generator clears a lot of the dust, five clear it all, far away nothing', () => {
    const g = Array.from({ length: 5 }, () => ({ x: 60, z: 0, k: 1 }));
    expect(cleanAirAt([], 60, 0)).toBe(0);
    expect(cleanAirAt(g.slice(0, 1), 60, 0)).toBeGreaterThan(0.45);
    expect(cleanAirAt(g, 60, 0)).toBeGreaterThan(0.98);
    expect(cleanAirAt(g, 60, 60)).toBe(0);
  });
  it('the plaza ring stays bare', () => {
    const p = [{ id: 1, kind: 'life' as const, x: 26, z: 0, r: 26, owner: 'lev' }];
    for (let a = 0; a < 6.3; a += 0.3) expect(lifeAt(p, Math.cos(a) * 21, Math.sin(a) * 21)).toBe(0);
  });
});
