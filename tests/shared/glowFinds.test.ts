// 🌗 The six places and twelve pearls of Glowside (docs/specs/glowside.md, slice 2b): criteria 19-22, the data side.
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { process.env.LEO_GLOWSIDE = '1'; });

import { GLOW_PLACES, PEARLS, PEARL_REACH, PEARL_TAKE, PLACES, PLACE_NEAR, foundAt, outOfPlaces, placeAt } from '../../shared/glowFinds';
import { FLIP_STONES } from '../../shared/glowside';
import { inBounds } from '../../shared/planets';
import { parseClientMsg } from '../../shared/schema';
import { heightAt } from '../../shared/terrain';
import { resolveCollision } from '../../shared/world';

describe('the places', () => {
  it('six, on flat seabed inside the world, far from each other; two within 60 m of a stone', () => {
    expect(GLOW_PLACES.length).toBe(6);
    for (const k of GLOW_PLACES) {
      const p = PLACES[k];
      for (let a = 0; a < 6.3; a += 0.4) for (const r of [0, 5, 9]) { const h = heightAt(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); expect(h, k).toBeLessThan(-6); }
      expect(inBounds(p.x, p.z, 12), k).toBe(true);
      for (const o of GLOW_PLACES) if (o !== k) expect(Math.hypot(PLACES[o].x - p.x, PLACES[o].z - p.z)).toBeGreaterThan(70);
    }
    const near = GLOW_PLACES.filter(k => FLIP_STONES.some(s => Math.hypot(s.x - PLACES[k].x, s.z - PLACES[k].z) <= 60));
    expect(near.length).toBeGreaterThanOrEqual(2);
  });
  it('every pearl can be reached: nothing solid around it, and it belongs to its place', () => {
    expect(PEARLS.length).toBe(12);
    for (const [i, p] of PEARLS.entries()) {
      expect(p.place).toBe(GLOW_PLACES[Math.floor(i / 2)]); expect(placeAt(p.x, p.z)).toBe(p.place);
      expect(outOfPlaces(p.x, p.z, 0.5)).toEqual({ x: p.x, z: p.z });
      const c = resolveCollision(p.x, p.z, 0.6); expect(Math.hypot(c.x - p.x, c.z - p.z)).toBeLessThan(0.01);
    }
    expect(PEARL_REACH).toBeGreaterThan(PEARL_TAKE);
    expect(placeAt(PLACES.salt.x + PLACE_NEAR + 1, PLACES.salt.z)).toBeNull();
  });
  it('a walker is pushed out of the solid things, never moved elsewhere', () => {
    for (const k of GLOW_PLACES) for (const [dx, dz, r] of PLACES[k].solid) { const o = outOfPlaces(PLACES[k].x + dx, PLACES[k].z + dz, 0.5); expect(Math.hypot(o.x - PLACES[k].x - dx, o.z - PLACES[k].z - dz)).toBeCloseTo(r + 0.5); }
    expect(outOfPlaces(PLACES.salt.x, PLACES.salt.z, 0.5, 5)).toEqual({ x: PLACES.salt.x, z: PLACES.salt.z }); // flying over it
    expect(outOfPlaces(0, 0, 0.5)).toEqual({ x: 0, z: 0 });
  });
  it('counts per place', () => { expect(foundAt(undefined, 'ripples')).toBe(0); expect(foundAt({ pearls: [0, 1, 4] }, 'ripples')).toBe(2); expect(foundAt({ pearls: [0, 1, 4] }, 'salt')).toBe(1); });
});

it('the message: a number 0-11 and nothing else', () => {
  expect(parseClientMsg('{"t":"pearl","i":11}')).toEqual({ t: 'pearl', i: 11 });
  for (const bad of ['{"t":"pearl"}', '{"t":"pearl","i":12}', '{"t":"pearl","i":-1}', '{"t":"pearl","i":1.5}', '{"t":"pearl","i":"1"}', '{"t":"pearl","i":1,"x":5}']) expect(parseClientMsg(bad), bad).toBeNull();
});

describe('science claims of this slice', () => {
  const reg: Record<string, any>[] = JSON.parse(readFileSync('science/claims.json', 'utf8'));
  const ui = readFileSync('client/src/ui/glowFinds.tsx', 'utf8'), spec = readFileSync('docs/specs/glowside.md', 'utf8');
  it('each place: REAL, with an outside source, the same sentence in the game, the spec and the registry', () => {
    for (const k of GLOW_PLACES) {
      const c = reg.find(x => x.id === `glow-${k}`)!; expect(c, k).toBeTruthy();
      expect(c.label).toBe('REAL'); expect(c.source_url).toMatch(/^https:\/\/([a-z.]+\.)?(noaa\.gov|usgs\.gov|nps\.gov|umn\.edu)\//);
      expect(ui.includes(`line: '${c.claim}'`), k).toBe(true); expect(spec.includes(`"${c.claim}"`), k).toBe(true);
    }
  });
  it('what answers there is FICTION and says so', () => { const c = reg.find(x => x.id === 'glow-places-play')!; expect(c.label).toBe('FICTION'); expect(ui.includes(c.claim.replace('Made up: t', 'T'))).toBe(true); });
});
