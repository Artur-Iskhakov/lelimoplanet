// 🌗 The flip, shared rules (docs/specs/glowside.md, slice 2a): criteria 2, 8 and the folding of positions.
import { afterEach, describe, expect, it, vi } from 'vitest';

async function load(on: boolean) {
  vi.resetModules();
  process.env.LEO_GLOWSIDE = on ? '1' : '0';
  const [glow, planets, terrain, schema, world, buildings] = await Promise.all([
    import('../../shared/glowside'), import('../../shared/planets'), import('../../shared/terrain'), import('../../shared/schema'), import('../../shared/world'), import('../../shared/buildings')]);
  return { glow, planets, terrain, schema, world, buildings };
}
const before = process.env.LEO_GLOWSIDE;
afterEach(() => { if (before === undefined) delete process.env.LEO_GLOWSIDE; else process.env.LEO_GLOWSIDE = before; });
const flip = (to: unknown) => JSON.stringify({ t: 'flip', to });
const stand = (x: number) => JSON.stringify({ t: 'in', x, y: 1, z: 0, yaw: 0, anim: 0 });

describe('switch off', () => {
  it('is on by default; switched off, nothing of the flip exists', async () => {
    vi.resetModules(); delete process.env.LEO_GLOWSIDE;
    expect((await import('../../shared/glowside')).GLOWSIDE).toBe(true);
    const { glow, schema, terrain } = await load(false);
    expect(glow.inGlow(-1200)).toBe(false); expect(glow.stoneAt(23, 8)).toBe(-1);
    expect(schema.parseClientMsg(flip(1))).toBeNull(); expect(schema.parseClientMsg(flip(0))).toBeNull();
    expect(schema.parseClientMsg('{"t":"pearl","i":1}')).toBeNull();
    expect(schema.parseClientMsg(stand(-1200))).toBeNull();
    expect(terrain.biomeAt(-1200, 0)).not.toBe(glow.GLOW_BIOME);
  });
});

describe('switch on', () => {
  it('both sides stand on the same ground, inside the same borders', async () => {
    const { glow, planets, terrain } = await load(true);
    for (let x = -300; x <= 300; x += 23) for (let z = -300; z <= 300; z += 19) {
      const g = glow.sideX(x, true);
      expect(glow.inGlow(g)).toBe(true); expect(glow.inGlow(x)).toBe(false); expect(glow.homeX(g)).toBeCloseTo(x, 9);
      expect(terrain.heightAt(g, z)).toBeCloseTo(terrain.heightAt(x, z), 6);
      expect(planets.inBounds(g, z)).toBe(planets.inBounds(x, z));
      expect(terrain.biomeAt(g, z)).toBe(glow.GLOW_BIOME);
    }
    expect(planets.clampBounds(glow.sideX(-309, true), 400)).toEqual([glow.sideX(-296, true), 296]);
    expect(glow.inGlow(planets.NOVA.x)).toBe(false);
  });
  it('messages: `flip` takes 0 or 1 and nothing else; a position may be on the other side but not in between or beyond', async () => {
    const { schema } = await load(true);
    expect(schema.parseClientMsg(flip(1))).toEqual({ t: 'flip', to: 1 }); expect(schema.parseClientMsg(flip(0))).toEqual({ t: 'flip', to: 0 });
    for (const bad of [2, -1, 0.5, '1', null, true]) expect(schema.parseClientMsg(flip(bad))).toBeNull();
    expect(schema.parseClientMsg(JSON.stringify({ t: 'flip', to: 1, x: 5 }))).toBeNull();
    expect(schema.parseClientMsg(stand(-1200))).not.toBeNull(); expect(schema.parseClientMsg(stand(-1600))).toBeNull();
  });
  it('criterion 8: every client message has a decision', async () => {
    const { glow, schema } = await load(true);
    const all = schema.ClientMsgSchema.options.map(o => [...(o.shape.t as any).values][0] as string).sort();
    expect(Object.keys(glow.GLOW_ALLOWED).sort()).toEqual(all);
    expect(glow.GLOW_ALLOWED.flip).toBe(true);
  });
  it('the stone answers only a calm player who stands at it', async () => {
    const { glow } = await load(true);
    const ok = { alive: true, frozen: false, riding: false, studying: false, battle: false, sinceHit: 5, sinceHome: 8, atStone: true };
    expect(glow.flipBlocker(ok)).toBeNull();
    for (const bad of [{ alive: false }, { frozen: true }, { riding: true }, { studying: true }, { battle: true }, { sinceHit: 4.9 }, { sinceHome: 7.9 }, { atStone: false }]) expect(glow.flipBlocker({ ...ok, ...bad })).toBeTruthy();
  });
});

for (const lands of ['0', '1']) it(`criterion 2: every stone is dry, flat, free and can be reached on foot (new lands ${lands})`, async () => {
  const keep = process.env.LEO_NEW_LANDS; process.env.LEO_NEW_LANDS = lands;
  try {
    const { glow, terrain, world, buildings } = await load(true);
    // walkable squares of 2 m, spreading from the plaza
    const S = 2, seen = new Set<string>(['0,0']), queue: [number, number][] = [[0, 0]];
    while (queue.length) {
      const [i, j] = queue.pop()!;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const a = i + di, b = j + dj, k = `${a},${b}`, x = a * S, z = b * S;
        if (seen.has(k) || Math.hypot(x, z) > 170 || terrain.heightAt(x, z) < 0.3 || Math.abs(terrain.heightAt(x, z) - terrain.heightAt(i * S, j * S)) > 1.8) continue;
        if (world.solids.some(s => Math.hypot(s.x - x, s.z - z) < s.r + 0.4)) continue;
        seen.add(k); queue.push([a, b]);
      }
    }
    for (const [n, s] of glow.FLIP_STONES.entries()) {
      expect(terrain.heightAt(s.x, s.z), s.name).toBeGreaterThanOrEqual(0.8);
      expect(terrain.slopeAt(s.x, s.z), s.name).toBeLessThan(0.3);
      expect(Math.min(...world.solids.map(q => Math.hypot(q.x - s.x, q.z - s.z) - q.r)), s.name).toBeGreaterThan(2);
      expect(seen.has(`${Math.round(s.x / S)},${Math.round(s.z / S)}`), s.name).toBe(true);
      expect(glow.stoneAt(s.x + 3.9, s.z)).toBe(n); expect(glow.stoneAt(s.x + 4.1, s.z)).toBe(-1);
      expect(buildings.placementError('lamp', s.x + 5, s.z, [], [])).toMatch(/flip stone|plaza/);
    }
  } finally { if (keep === undefined) delete process.env.LEO_NEW_LANDS; else process.env.LEO_NEW_LANDS = keep; }
});
