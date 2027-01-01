// 🐚 Tide Shore (docs/specs/glowside.md, slice 1): the place, the switch, the spots and the pure animal behaviour.
// Acceptance criteria 1-5. The world is loaded twice in this file: with NEW_LANDS off and on (the switch is read once per module load).
// Fixture `world-before-shore.json`: heights, biomes, spawn rule at 2,000 fixed points and every decoration, taken from
// main at 54e3753 BEFORE the island existed.
import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it, vi } from 'vitest';

const fx: {
  kinds: string[]; points: [number, number, number, number, number][]; decorations: number[][];
  groves: number[][]; camps: number[][]; deposits: number[][]; solids: number;
} = JSON.parse(readFileSync(new URL('./fixtures/world-before-shore.json', import.meta.url), 'utf8'));

async function load(on: boolean) {
  vi.resetModules();
  process.env.LEO_NEW_LANDS = on ? '1' : '0';
  const shore = await import('../../shared/shore');
  const terrain = await import('../../shared/terrain');
  const world = await import('../../shared/world');
  const resources = await import('../../shared/resources');
  const schema = await import('../../shared/schema');
  const objective = await import('../../shared/objective');
  const buildings = await import('../../shared/buildings');
  const telemetry = await import('../../shared/telemetry');
  const config = await import('../../shared/config');
  return { shore, terrain, world, resources, schema, objective, buildings, telemetry, config };
}
type W = Awaited<ReturnType<typeof load>>;
let off: W, on: W;
beforeAll(async () => { off = await load(false); on = await load(true); delete process.env.LEO_NEW_LANDS; }, 60_000);

const decoRow = (w: W, d: W['world']['decorations'][number]) => [fx.kinds.indexOf(d.kind), d.x, d.z, d.y, d.r, d.s, d.rot, d.biome];
/** the part of the map the island and its bridge may change (the terrain grid is 2 m, a slope looks 1 m further) */
const changed = (w: W, x: number, z: number) => Math.hypot(x - w.shore.TIDE.x, z - w.shore.TIDE.z) < w.shore.TIDE.r + 10 || w.shore.bridgeDist(x, z) < 17;

describe('the switch', () => {
  it('is on unless LEO_NEW_LANDS=0 (or the page / the client build says off)', async () => {
    expect(off.shore.NEW_LANDS).toBe(false);
    expect(on.shore.NEW_LANDS).toBe(true);
    vi.resetModules(); delete process.env.LEO_NEW_LANDS;
    expect((await import('../../shared/shore')).NEW_LANDS).toBe(true); // the default on main
  });
  it('one rule for both sides: the build constant, else LEO_NEW_LANDS, else the default', () => {
    const { resolveNewLands: r } = off.shore;
    // nothing set (the normal build and the normal server): both sides follow the default, whatever it is
    expect(r(undefined, undefined, false)).toBe(false);
    expect(r(undefined, undefined, true)).toBe(true);
    // the variable (server, tests): only '1' and '0' count
    expect(r(undefined, '1', false)).toBe(true);
    expect(r(undefined, '0', true)).toBe(false);
    for (const junk of ['', 'true', 'yes', '2']) { expect(r(undefined, junk, false)).toBe(false); expect(r(undefined, junk, true)).toBe(true); }
    // a client built with the variable: the constant wins over everything
    expect(r(true, '0', false)).toBe(true);
    expect(r(false, '1', true)).toBe(false);
  });
  it('the client build defines __LEO_NEW_LANDS__ only when LEO_NEW_LANDS is set (else the client would ignore a new default)', async () => {
    const define = async (v: string | undefined) => {
      vi.resetModules();
      if (v === undefined) delete process.env.LEO_NEW_LANDS; else process.env.LEO_NEW_LANDS = v;
      try { return ((await import('../../vite.config')).default as { define?: Record<string, string> }).define?.__LEO_NEW_LANDS__; } finally { delete process.env.LEO_NEW_LANDS; }
    };
    expect(await define(undefined)).toBeUndefined(); // (the flip has its own constant: tests/shared/glowside.test.ts)
    expect(await define('1')).toBe('true');
    expect(await define('0')).toBe('false');
    // so with nothing set a page and its server always agree, also on the day the default becomes true
    const { resolveNewLands: r, landsMismatch } = off.shore;
    for (const dflt of [false, true]) expect(landsMismatch(r(undefined, undefined, dflt) || undefined, r(undefined, undefined, dflt))).toBe(false);
  });
  it('a page and a server with different lands: a mismatch; the page reloads once, then only says so', () => {
    const { landsMismatch, mismatchStep } = off.shore;
    expect(landsMismatch(undefined, false)).toBe(false); // `welcome.newLands` is missing when the server has them off
    expect(landsMismatch(true, true)).toBe(false);
    expect(landsMismatch(true, false)).toBe(true);
    expect(landsMismatch(undefined, true)).toBe(true);
    expect(landsMismatch(false, true)).toBe(true);
    expect(mismatchStep(false)).toBe('reload');
    expect(mismatchStep(true)).toBe('tell'); // never a second reload: no loop
  });
  it('the island is where the spec puts it and the seeded places do not depend on the switch', () => {
    expect(on.shore.TIDE).toEqual({ x: -192, z: -192, r: 85 });
    expect(on.terrain.BIOME_NAMES[6]).toBe('Tide Shore');
    expect(on.shore.SHORE_POOLS).toEqual(off.shore.SHORE_POOLS);
    expect(on.shore.SHORE_SHELLS).toEqual(off.shore.SHORE_SHELLS);
    expect(on.shore.SHORE_CREATURES).toEqual(off.shore.SHORE_CREATURES);
  });
});

describe('criterion 1: heights', () => {
  it('switch off: all 2,000 heights, biomes and spawn answers are bit-identical to main', () => {
    expect(fx.points.length).toBe(2000);
    for (const [x, z, h, b, s] of fx.points) {
      expect(off.terrain.heightAt(x, z), `height at ${x}, ${z}`).toBe(h);
      expect(off.terrain.biomeAt(x, z)).toBe(b);
      expect(off.world.isSpawnable(x, z) ? 1 : 0).toBe(s);
    }
  });
  it('switch on: every point outside the island and its bridge is bit-identical (main island, Volcano, Ice Caves, Toy Moon, Libi)', () => {
    let same = 0, skipped = 0;
    for (const [x, z, h, b, s] of fx.points) {
      // the spawn rule asks the OLD ground, so it must not change anywhere, except that it is always "no" on the island
      if (!on.shore.onTide(x, z)) expect(on.world.isSpawnable(x, z) ? 1 : 0, `spawn at ${x}, ${z}`).toBe(s);
      if (changed(on, x, z)) { skipped++; continue; }
      expect(on.terrain.heightAt(x, z), `height at ${x}, ${z}`).toBe(h);
      expect(on.terrain.biomeAt(x, z)).toBe(b);
      same++;
    }
    expect(same).toBeGreaterThan(1900);
    expect(skipped).toBeGreaterThan(5); // the fixture does have points where the island now is
  });
  it('switch on: at least 60% of a 4 m grid within 70 m of the centre is above water; mostly low, a headland up to 12 m', () => {
    const { TIDE } = on.shore;
    let n = 0, land = 0, low = 0, max = -99;
    for (let x = TIDE.x - 70; x <= TIDE.x + 70; x += 4) for (let z = TIDE.z - 70; z <= TIDE.z + 70; z += 4) {
      if (Math.hypot(x - TIDE.x, z - TIDE.z) > 70) continue;
      const h = on.terrain.heightAt(x, z);
      n++; if (h > 0) land++; if (h >= 0.5 && h <= 4) low++; max = Math.max(max, h);
    }
    expect(land / n).toBeGreaterThanOrEqual(0.6);
    expect(low / n).toBeGreaterThan(0.5);
    expect(max).toBeGreaterThan(10); expect(max).toBeLessThanOrEqual(12.5);
  });
  it('switch on: the bridge is above water along its whole line; switch off: there is sea', () => {
    const B = on.shore.TIDE_BRIDGE;
    let sea = 0;
    for (let t = 0; t <= 1; t += 0.001) {
      const x = B.ax + (B.bx - B.ax) * t, z = B.az + (B.bz - B.az) * t;
      expect(on.terrain.heightAt(x, z), `bridge at t=${t}`).toBeGreaterThan(0.5);
      if (off.terrain.heightAt(x, z) < 0) sea++;
    }
    expect(sea).toBeGreaterThan(300);
    expect(off.terrain.heightAt(on.shore.TIDE.x, on.shore.TIDE.z)).toBeLessThan(-5);
  });
  it('biome 6 never covers a point within ISLAND_RADIUS of the origin, and does not exist with the switch off', () => {
    const R = on.config.ISLAND_RADIUS;
    for (let x = -R; x <= R; x += 4) for (let z = -R; z <= R; z += 4) if (Math.hypot(x, z) <= R) expect(on.terrain.biomeAt(x, z)).not.toBe(6);
    expect(on.terrain.biomeAt(on.shore.TIDE.x, on.shore.TIDE.z)).toBe(6);
    for (let x = -308; x <= 308; x += 7) for (let z = -308; z <= 308; z += 7) expect(off.terrain.biomeAt(x, z)).not.toBe(6);
    expect(off.shore.onTide(off.shore.TIDE.x, off.shore.TIDE.z)).toBe(false);
  });
});

describe('criterion 2 (rules part): a dry way from the plaza to the island centre', () => {
  it('plaza → bridge → centre never goes under water', () => {
    const { TIDE } = on.shore;
    for (let t = 0; t <= 1; t += 0.0005) expect(on.terrain.heightAt(TIDE.x * t, TIDE.z * t), `t=${t}`).toBeGreaterThan(0.3);
  });
});

describe('criterion 3: decorations and everything placed from a seed', () => {
  it('switch off: decorations, groves, camps, deposits and solids are exactly as on main', () => {
    expect(off.world.decorations.map(d => decoRow(off, d))).toEqual(fx.decorations);
    expect(off.world.groves.map(g => [g.x, g.z])).toEqual(fx.groves);
    expect(off.world.camps.map(c => [c.x, c.z])).toEqual(fx.camps);
    expect(off.resources.DEPOSITS.map(d => [d.id, d.kind === 'ore' ? 0 : 1, d.x, d.z, d.rich ? 1 : 0])).toEqual(fx.deposits);
    expect(off.world.solids.length).toBe(fx.solids);
  });
  it('switch on: the same number and positions outside Tide Shore; the island adds only its rocks and the two arch legs', () => {
    const old = on.world.decorations.filter(d => d.biome !== 6), mine = on.world.decorations.filter(d => d.biome === 6);
    expect(old.length).toBe(fx.decorations.length);
    old.forEach((d, i) => {
      const row = decoRow(on, d), want = [...fx.decorations[i]];
      if (changed(on, d.x, d.z)) { row[3] = 0; want[3] = 0; } // on the new bridge only the ground height under an old tree may differ
      expect(row).toEqual(want);
    });
    expect(mine.length).toBe(on.shore.SHORE_ROCKS.length);
    for (const d of mine) expect(on.shore.onTide(d.x, d.z)).toBe(true);
    expect(on.world.groves.map(g => [g.x, g.z])).toEqual(fx.groves);
    expect(on.world.camps.map(c => [c.x, c.z])).toEqual(fx.camps);
    expect(on.resources.DEPOSITS.map(d => [d.id, d.kind === 'ore' ? 0 : 1, d.x, d.z, d.rich ? 1 : 0])).toEqual(fx.deposits);
    expect(on.world.solids.length).toBe(fx.solids + on.shore.SHORE_ROCKS.length + 2);
    expect(on.shore.SHORE_SOLIDS.length).toBe(on.shore.SHORE_ROCKS.length + 2);
  });
});

describe('criterion 4: every spot can be reached', () => {
  const gap = (w: W, p: { x: number; z: number }) => Math.min(...w.world.solids.map(s => Math.hypot(s.x - p.x, s.z - p.z) - s.r));
  it('8 pools: flat shallow basins (-0.3 to -0.1 m), no steep rim, 2 m clear of solids', () => {
    const { SHORE_POOLS, POOL_COUNT, shoreSpot } = on.shore;
    expect(SHORE_POOLS.length).toBe(POOL_COUNT); expect(POOL_COUNT).toBe(8);
    SHORE_POOLS.forEach((p, i) => {
      expect(shoreSpot('pool', i)).toBe(p);
      for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [1.4, 1.4]]) {
        const h = on.terrain.heightAt(p.x + dx, p.z + dz);
        expect(h, `pool ${i}`).toBeGreaterThanOrEqual(-0.3); expect(h).toBeLessThanOrEqual(-0.1);
        expect(h).toBeCloseTo(p.bottom, 5); // flat: the same height everywhere in the middle
      }
      for (let a = 0; a < 16; a++) for (const r of [0, 4, 6, 8, 10, 12]) expect(on.terrain.slopeAt(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r), `rim of pool ${i}`).toBeLessThan(0.9);
      expect(gap(on, p)).toBeGreaterThanOrEqual(2);
      expect(on.shore.poolAt(p.x, p.z)).toBe(i);
    });
  });
  it('12 shells, the chest and the arch: on land, slope below 0.9, at least 2 m from any solid', () => {
    const { SHORE_SHELLS, SHELL_COUNT, SHORE_CHEST, SEA_ARCH, shoreSpot, TIDE } = on.shore;
    expect(SHORE_SHELLS.length).toBe(SHELL_COUNT); expect(SHELL_COUNT).toBe(12);
    const spots = [...SHORE_SHELLS.map((_, i) => shoreSpot('shell', i)!), shoreSpot('chest', 0)!, shoreSpot('arch', 0)!];
    expect(spots[12]).toBe(SHORE_CHEST); expect(spots[13]).toBe(SEA_ARCH);
    spots.forEach((p, i) => {
      expect(on.terrain.heightAt(p.x, p.z), `spot ${i}`).toBeGreaterThan(0.5);
      expect(on.terrain.slopeAt(p.x, p.z), `spot ${i}`).toBeLessThan(0.9);
      expect(gap(on, p), `spot ${i}`).toBeGreaterThanOrEqual(2);
      expect(Math.hypot(p.x - TIDE.x, p.z - TIDE.z)).toBeLessThan(TIDE.r - 14);
      expect(on.world.resolveCollision(p.x, p.z, 0.5)).toEqual({ x: p.x, z: p.z }); // a player can stand right on it
    });
    // every shell is behind its own rock when you come from the bridge
    SHORE_SHELLS.forEach(s => {
      const rock = on.shore.SHORE_ROCKS[s.rock], B = on.shore.TIDE_BRIDGE;
      expect(Math.hypot(s.x - B.bx, s.z - B.bz)).toBeGreaterThan(Math.hypot(rock.x - B.bx, rock.z - B.bz));
      expect(on.shore.segDist(rock.x, rock.z, B.bx, B.bz, s.x, s.z)).toBeLessThan(0.01);
    });
  });
  it('the Sea Arch stands on the headland, is solid only at its two legs, and the chest is behind it', () => {
    const { SEA_ARCH, ARCH_LEGS, SHORE_CHEST, TIDE } = on.shore;
    expect(on.terrain.heightAt(SEA_ARCH.x, SEA_ARCH.z)).toBeGreaterThan(10);
    expect(SEA_ARCH.height).toBe(14);
    expect(ARCH_LEGS.length).toBe(2);
    for (const l of ARCH_LEGS) { const p = on.world.resolveCollision(l.x + 0.1, l.z, 0.5); expect(Math.hypot(p.x - l.x, p.z - l.z)).toBeCloseTo(l.r + 0.5, 5); }
    expect(off.world.resolveCollision(ARCH_LEGS[0].x + 0.1, ARCH_LEGS[0].z, 0.5)).toEqual({ x: ARCH_LEGS[0].x + 0.1, z: ARCH_LEGS[0].z }); // nothing there with the switch off
    // the way under the arch (plaza side → chest side) is free
    for (let t = -8; t <= 8; t += 0.5) { const x = SEA_ARCH.x + Math.sin(SEA_ARCH.yaw) * t, z = SEA_ARCH.z + Math.cos(SEA_ARCH.yaw) * t; expect(on.world.resolveCollision(x, z, 0.5)).toEqual({ x, z }); }
    expect(Math.hypot(SHORE_CHEST.x, SHORE_CHEST.z)).toBeGreaterThan(Math.hypot(SEA_ARCH.x, SEA_ARCH.z)); // behind = further from the plaza
    expect(Math.hypot(SEA_ARCH.x - TIDE.x, SEA_ARCH.z - TIDE.z)).toBeLessThan(TIDE.r - 30);
  });
  it('animals: 4 kinds from the shared stream, each at a place that fits it', () => {
    const { SHORE_CREATURES, SHORE_ANIMALS, SHORE_POOLS, SHORE_ROCKS, SHELL_WALKERS, POOL_WATER } = on.shore;
    expect(SHORE_ANIMALS).toEqual(['sidewalker', 'poolflower', 'rockhat', 'shellwalker']);
    const of = (k: string) => SHORE_CREATURES.filter(c => c.kind === k);
    expect(of('poolflower').length).toBe(24); expect(of('rockhat').length).toBe(16); expect(of('sidewalker').length).toBe(16); expect(of('shellwalker').length).toBe(2);
    for (const c of of('poolflower')) { expect(Math.hypot(c.x - SHORE_POOLS[c.pool].x, c.z - SHORE_POOLS[c.pool].z)).toBeLessThan(POOL_WATER - 1); expect(on.terrain.heightAt(c.x, c.z)).toBeLessThan(0); }
    for (const c of of('rockhat')) expect(Math.hypot(c.x - SHORE_ROCKS[c.rock].x, c.z - SHORE_ROCKS[c.rock].z)).toBeLessThan(SHORE_ROCKS[c.rock].r);
    for (const c of of('sidewalker')) { expect(on.terrain.heightAt(c.x, c.z)).toBeGreaterThan(0.5); expect(SHORE_ROCKS[c.rock]).toBeDefined(); expect(on.world.resolveCollision(c.x, c.z, 0.3)).toEqual({ x: c.x, z: c.z }); }
    expect(of('shellwalker').map(c => c.shell)).toEqual(SHELL_WALKERS);
    SHORE_ANIMALS.forEach((_, i) => expect(on.shore.shoreSpot('seen', i, { x: 0, z: 0 })).not.toBeNull());
    // `seen` picks the animal of that kind nearest to the player
    const far = of('rockhat')[5];
    expect(on.shore.shoreSpot('seen', 2, { x: far.x + 0.2, z: far.z })).toBe(far);
  });
  it('shoreSpot refuses an index that is out of range or not a whole number', () => {
    const { shoreSpot } = on.shore;
    for (const [k, i] of [['pool', 8], ['shell', 12], ['seen', 4], ['arch', 1], ['chest', 1], ['pool', -1], ['pool', 1.5], ['shell', Number.NaN]] as const) expect(shoreSpot(k, i), `${k} ${i}`).toBeNull();
  });
});

describe('criterion 5: the animals answer the LOCAL player only (pure functions)', () => {
  const dt = 0.05;
  it('side-walker: hides in under 1.5 s from a player moving within 5 m; peeks 1.5 s and is out 4 s after the player stops', () => {
    const { stepSideWalker, walkerStart, walkerShowing, WALKER_FEAR } = on.shore;
    expect(WALKER_FEAR).toBe(5);
    let s = walkerStart(), t = 0;
    expect(walkerShowing(s)).toBe(true);
    while (s.mode !== 'hidden' && t < 5) { s = stepSideWalker(s, dt, 4.9, 7); t += dt; }
    expect(s.mode).toBe('hidden'); expect(t).toBeLessThan(1.5);
    const at = (secs: number) => { let q = s; for (let k = 0; k < Math.round(secs / dt); k++) q = stepSideWalker(q, dt, 3, 0); return q; };
    expect(at(1.4).mode).toBe('hidden');
    expect(at(1.5).mode).toBe('peek');
    expect(at(3.9).mode).toBe('peek'); expect(walkerShowing(at(3.9))).toBe(false);
    expect(at(4).mode).toBe('out'); expect(at(4).hide).toBe(0); expect(walkerShowing(at(4))).toBe(true);
  });
  it('side-walker: moving again before it is out starts the wait again; a still player or a far runner never scares it', () => {
    const { stepSideWalker, walkerStart } = on.shore;
    let s = walkerStart();
    for (let k = 0; k < 30; k++) s = stepSideWalker(s, dt, 2, 7);   // scared
    for (let k = 0; k < 60; k++) s = stepSideWalker(s, dt, 2, 0);   // 3 s still: peeking
    expect(s.mode).toBe('peek');
    s = stepSideWalker(s, dt, 2, 3);                                // one step
    expect(s.calm).toBe(0); expect(s.mode).not.toBe('out'); expect(s.mode).not.toBe('peek');
    let calm = walkerStart();
    for (let k = 0; k < 200; k++) calm = stepSideWalker(calm, dt, 1, 0.2);  // standing right next to it
    for (let k = 0; k < 200; k++) calm = stepSideWalker(calm, dt, 5.01, 11); // sprinting just outside 5 m
    expect(calm).toEqual(walkerStart());
  });
  it('side-walker: only the local player goes in, so a second running player cannot reset it', () => {
    const { stepSideWalker, walkerStart } = on.shore;
    // the function has no input for other players: (state, dt, distance of the LOCAL player, speed of the LOCAL player)
    expect(stepSideWalker.length).toBe(4);
    let s = walkerStart();
    for (let k = 0; k < 30; k++) s = stepSideWalker(s, dt, 3, 7);
    // I stand still for 4 s while a friend sprints past the same animal: my client steps it with MY numbers only
    for (let k = 0; k < 80; k++) s = stepSideWalker(s, dt, 3, 0);
    expect(s.mode).toBe('out');
  });
  it('side-walker position: paces at home when out, sits at its rock when hidden', () => {
    const { SHORE_CREATURES, SHORE_ROCKS, walkerPos, walkerStart } = on.shore;
    const c = SHORE_CREATURES.find(q => q.kind === 'sidewalker')!, rock = SHORE_ROCKS[c.rock];
    for (const time of [0, 1.3, 7]) expect(Math.hypot(walkerPos(c, walkerStart(), time).x - c.x, walkerPos(c, walkerStart(), time).z - c.z)).toBeLessThanOrEqual(1.21);
    const hid = walkerPos(c, { mode: 'hidden', hide: 1, calm: 0 }, 3);
    expect(Math.hypot(hid.x - rock.x, hid.z - rock.z)).toBeCloseTo(rock.r + 0.2, 5);
  });
  it('pool flower: closes while the player stands in the pool, opens 6 s after they step out', () => {
    const { stepPoolFlower, flowerStart, flowerShowing, FLOWER_WAIT } = on.shore;
    expect(FLOWER_WAIT).toBe(6);
    let s = flowerStart();
    expect(flowerShowing(s)).toBe(true);
    for (let k = 0; k < 20; k++) s = stepPoolFlower(s, dt, true); // 1 s in the water
    expect(s.open).toBe(0); expect(flowerShowing(s)).toBe(false);
    for (let k = 0; k < 119; k++) s = stepPoolFlower(s, dt, false); // 5.95 s out
    expect(s.open).toBe(0);
    s = stepPoolFlower(s, dt, true); // a toe back in: the wait starts again
    for (let k = 0; k < 119; k++) s = stepPoolFlower(s, dt, false);
    expect(s.open).toBe(0);
    for (let k = 0; k < 40; k++) s = stepPoolFlower(s, dt, false); // 6 s passed, then it opens
    expect(s.open).toBe(1); expect(flowerShowing(s)).toBe(true);
  });
  it('shell-walker: walks 3 m away from a player who reaches for it, and comes back when they stand still', () => {
    const { stepShellWalker, shellWalkStart, shellWalkPos, shellWalkShowing, SHELLWALK_FAR } = on.shore;
    expect(SHELLWALK_FAR).toBe(3);
    const home = { x: 10, z: 10 };
    let s = shellWalkStart();
    s = stepShellWalker(s, dt, home, 14, 10, 7); // moving, but 4 m away: nothing
    expect(s.off).toBe(0); expect(shellWalkShowing(s)).toBe(true);
    for (let k = 0; k < 100; k++) s = stepShellWalker(s, dt, home, 12, 10, 3); // reaching from x = 12
    expect(s.off).toBeCloseTo(0.5, 5); // it keeps just out of reach (2.5 m) of a hand that stays where it is
    expect(shellWalkPos(home, s).x).toBeLessThan(10); expect(shellWalkPos(home, s).z).toBeCloseTo(10, 6); // straight away from the player
    expect(shellWalkShowing(s)).toBe(false);
    // chasing it never pushes it further than 3 m from its place
    for (let k = 0; k < 400; k++) { const at = shellWalkPos(home, s); s = stepShellWalker(s, dt, home, at.x + 1, at.z, 5); }
    expect(s.off).toBe(3);
    // standing still: it waits a moment, then walks home
    const p = shellWalkPos(home, s);
    for (let k = 0; k < 10; k++) s = stepShellWalker(s, dt, home, p.x + 1, p.z, 0);
    expect(s.off).toBe(3);
    for (let k = 0; k < 100; k++) s = stepShellWalker(s, dt, home, p.x + 1, p.z, 0);
    expect(s.off).toBe(0); expect(shellWalkShowing(s)).toBe(true); expect(shellWalkPos(home, s)).toEqual(home);
  });
  it('"seen": 2 s standing still within 3 m of an animal that shows itself', () => {
    const { stepSeen, SEEN_SECS, SEEN_DIST } = on.shore;
    expect([SEEN_DIST, SEEN_SECS]).toEqual([3, 2]);
    let a = 0;
    for (let k = 0; k < 39; k++) a = stepSeen(a, dt, 2.9, 0, true);
    expect(a).toBeLessThan(SEEN_SECS);
    a = stepSeen(a, dt, 2.9, 0, true);
    expect(a).toBeGreaterThanOrEqual(SEEN_SECS - 1e-9);
    expect(stepSeen(1.5, dt, 2.9, 4, true)).toBe(0);  // moved
    expect(stepSeen(1.5, dt, 3.1, 0, true)).toBe(0);  // too far
    expect(stepSeen(1.5, dt, 1, 0, false)).toBe(0);   // it hid
  });
});

describe('contract: message, objective, rules', () => {
  const msg = (kind: string, i: number, extra = {}) => JSON.stringify({ t: 'shore', kind, i, ...extra });
  it('criterion 6 (shape): `shore` is refused with the switch off; with it on only a kind and an index in range pass', () => {
    expect(off.schema.parseClientMsg(msg('pool', 0))).toBeNull();
    expect(off.schema.parseClientMsg(JSON.stringify({ t: 'emote' }))).toEqual({ t: 'emote' });
    const ok = on.schema.parseClientMsg;
    expect(ok(msg('pool', 7))).toEqual({ t: 'shore', kind: 'pool', i: 7 });
    for (const [k, i] of [['pool', 0], ['shell', 11], ['seen', 3], ['arch', 0], ['chest', 0]] as const) expect(ok(msg(k, i)), `${k} ${i}`).not.toBeNull();
    for (const [k, i] of [['pool', 8], ['shell', 12], ['seen', 4], ['arch', 1], ['chest', 1], ['pool', -1], ['pool', 0.5], ['pool', 1e9], ['coin', 0], ['', 0]] as const) expect(ok(msg(k, i)), `${k} ${i}`).toBeNull();
    expect(ok(msg('pool', 0, { name: 'x' }))).toBeNull(); // strict: no extra keys (no free text can ride along)
    expect(ok(JSON.stringify({ t: 'shore', kind: 'pool', i: '0' }))).toBeNull();
    expect(ok(JSON.stringify({ t: 'shore', kind: 'pool' }))).toBeNull();
  });
  it('objective kind `shore`: the bridge head, only when nothing else is pointed at', () => {
    const { pickObjective } = on.objective, { SHORE_BRIDGE_HEAD, shoreInvite } = on.shore;
    const me = { x: 0, z: 0 };
    expect(shoreInvite(false)).toBe(SHORE_BRIDGE_HEAD); expect(shoreInvite(true)).toBeNull();
    expect(off.shore.shoreInvite(false)).toBeNull();
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', shore: shoreInvite(false) })).toMatchObject({ kind: 'shore', x: SHORE_BRIDGE_HEAD.x, z: SHORE_BRIDGE_HEAD.z, label: 'Tide Shore' });
    expect(pickObjective({ me, planet: 0, ev: 'kill_any', shore: shoreInvite(true) })).toBeNull();
    // the card already says what to do here: the invitation waits, or it would hide that line (the first Solar Panel, CI of 2027-01-01)
    for (const ev of ['build_solar', 'build_any', 'tune', 'chest', 'survive_night']) expect(pickObjective({ me, planet: 0, ev, site: null, shore: SHORE_BRIDGE_HEAD }), ev).toBeNull();
    expect(pickObjective({ me, planet: 0, ev: 'study', shore: SHORE_BRIDGE_HEAD })?.kind).toBe('lab');      // a mission target wins
    expect(pickObjective({ me, planet: 0, guide: 'shop', shore: SHORE_BRIDGE_HEAD })?.kind).toBe('shop');   // the tutorial wins
    expect(pickObjective({ me, planet: 0, meteor: { x: 5, z: 5 }, shore: SHORE_BRIDGE_HEAD })?.kind).toBe('meteor');
    expect(pickObjective({ me, planet: 0, siege: { x: 5, z: 5 }, shore: SHORE_BRIDGE_HEAD })?.kind).toBe('siege');
    expect(pickObjective({ me, planet: 1, shore: SHORE_BRIDGE_HEAD })).toBeNull();
    expect(pickObjective({ me, planet: 2, shore: SHORE_BRIDGE_HEAD })).toBeNull();
    // the bridge head is dry land on the main island
    expect(on.terrain.heightAt(SHORE_BRIDGE_HEAD.x, SHORE_BRIDGE_HEAD.z)).toBeGreaterThan(1);
    expect(Math.hypot(SHORE_BRIDGE_HEAD.x, SHORE_BRIDGE_HEAD.z)).toBeLessThan(on.config.ISLAND_RADIUS);
  });
  it('criterion 8 (rules part): nothing spawns on the island or its bridge, and nobody builds on the island', () => {
    const { TIDE, TIDE_BRIDGE: B } = on.shore;
    for (let x = TIDE.x - 90; x <= TIDE.x + 90; x += 3) for (let z = TIDE.z - 90; z <= TIDE.z + 90; z += 3) if (on.shore.onTide(x, z)) expect(on.world.isSpawnable(x, z)).toBe(false);
    for (let t = 0.2; t <= 1; t += 0.01) expect(on.world.isSpawnable(B.ax + (B.bx - B.ax) * t, B.az + (B.bz - B.az) * t)).toBe(false);
    const shell = on.shore.SHORE_SHELLS[0];
    expect(on.buildings.placementError('solar', 2 * Math.round(shell.x / 2), 2 * Math.round(shell.z / 2), [], [])).toMatch(/Tide Shore/);
    expect(off.buildings.placementError('solar', 2 * Math.round(shell.x / 2), 2 * Math.round(shell.z / 2), [], [])).toMatch(/water/); // as on main: it is sea
  });
  it('telemetry: four server-written counters that a client cannot send', () => {
    expect(on.telemetry.TM_SHORE).toEqual(['shore_enter', 'shore_seen', 'shore_shell', 'shore_all_pools']);
    for (const k of on.telemetry.TM_SHORE) {
      expect((on.telemetry.TM_KINDS as readonly string[]).includes(k)).toBe(false);
      expect(on.schema.parseClientMsg(JSON.stringify({ t: 'tm', k, v: 0 }))).toBeNull();
    }
  });
  it('per-player state starts empty; the stamp needs all 8 pools', () => {
    const { emptyShore, shoreExplorer } = on.shore;
    expect(emptyShore()).toEqual({ pools: [], shells: [], seen: [], arch: false, chest: false, gift: false });
    expect(shoreExplorer(undefined)).toBe(false);
    expect(shoreExplorer({ ...emptyShore(), pools: [0, 1, 2, 3, 4, 5, 6] })).toBe(false);
    expect(shoreExplorer({ ...emptyShore(), pools: [0, 1, 2, 3, 4, 5, 6, 7] })).toBe(true);
  });
});

describe('science claims of this slice (science/claims.json, written by the producer)', () => {
  const registry: Record<string, any>[] = JSON.parse(readFileSync('science/claims.json', 'utf8'));
  const spec = readFileSync('docs/specs/glowside.md', 'utf8');
  for (const id of ['shore-animals-local', 'shore-tides-here']) {
    it(`${id}: in the registry, FICTION with a stated change, waiting for a human review; its kid line is the spec's, word for word`, () => {
      const c = registry.find(x => x.id === id)!;
      expect(c, `${id} is missing in science/claims.json`).toBeTruthy();
      expect(c.label).toBe('FICTION');
      expect(c.needs_human_review).toBe(true);
      expect(typeof c.fiction_justification).toBe('string');
      expect(c.fiction_justification.trim().length).toBeGreaterThan(0);
      expect(c.claim.trim().length).toBeGreaterThan(0);
      expect(spec.includes(`"${c.claim}"`), `the kid line of ${id} is not in docs/specs/glowside.md`).toBe(true);
    });
  }
});
