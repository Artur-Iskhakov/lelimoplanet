// 🌗 What the places of Glowside answer to MY hero (docs/specs/glowside.md, slice 2b, criterion 19), without a browser.
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { process.env.LEO_GLOWSIDE = '1'; });

import { PlaceBrain, PearlSender, RIPPLES, STEPS } from '../../client/src/placeBrain';
import { PEARLS, PLACES, type GlowPlace } from '../../shared/glowFinds';

const at = (k: GlowPlace, dx: number, dz: number, speed = 0, ground = true) => ({ x: PLACES[k].x + dx, z: PLACES[k].z + dz, speed, ground });
const run = (b: PlaceBrain, secs: number, me: ReturnType<typeof at>) => { const s: string[] = []; for (let i = 0; i < secs * 20; i++) { b.step(0.05, me, []); s.push(...b.sounds.map(x => x.k)); } return s; };

describe('one thing to do at each place', () => {
  it('ripples light up where I walk, not where I stand, and go out again', () => {
    const b = new PlaceBrain(), r = RIPPLES[77];
    run(b, 0.5, at('ripples', r.x, r.z)); expect(Math.max(...b.ripple)).toBe(0);
    run(b, 0.1, at('ripples', r.x, r.z, 5)); expect(b.ripple[77]).toBe(1); expect(b.ripple[0]).toBe(0);
    run(b, 3, at('ripples', r.x, r.z)); expect(Math.max(...b.ripple)).toBe(0);
  });
  it('each low column plays one note per step, all different', () => {
    expect(new Set(STEPS.map(s => s.note)).size).toBe(STEPS.length);
    const b = new PlaceBrain(); let n = 0;
    for (const s of STEPS) n += run(b, 0.5, at('columns', s.x, s.z)).length;
    expect(n).toBe(STEPS.length); expect(run(b, 0.2, at('columns', STEPS[0].x, STEPS[0].z, 0, false))).toEqual([]);
  });
  it('salt grows only while I stand still', () => {
    const b = new PlaceBrain(); run(b, 2, at('salt', 5, 0, 4)); expect(b.grow).toBe(0);
    run(b, 5, at('salt', 5, 0)); expect(b.grow).toBe(1);
    run(b, 11, at('salt', 60, 0)); expect(b.grow).toBe(0);
  });
  it('the chimney puffs and the lump opens when I come close, one sound each', () => {
    const b = new PlaceBrain();
    expect(run(b, 2, at('vent', 5, 0))).toEqual(['puff']); expect(b.puff).toBe(1);
    expect(run(b, 2, at('nodules', 4, 0))).toEqual(['open']); expect(b.open).toBe(1);
  });
  it('lava cracks glow when I land from a jump', () => {
    const b = new PlaceBrain(); run(b, 1, at('pillows', 6, 0)); expect(b.crack).toBe(0);
    b.step(0.05, at('pillows', 6, 0, 0, false), []); b.step(0.05, at('pillows', 6, 0), []);
    expect(b.crack).toBe(1); expect(b.sounds).toEqual([{ k: 'lava' }]);
  });
});

it('a pearl is offered until it is found, and sent at most once a second', () => {
  const b = new PlaceBrain(), me = { x: PEARLS[3].x + 1, z: PEARLS[3].z, speed: 3, ground: true };
  expect(b.step(0.05, me, [])).toBe(3); expect(b.step(0.05, me, [3])).toBe(-1);
  const s = new PearlSender(); let n = 0;
  for (let t = 0; t < 3000; t += 16) if (s.offer(3, t)) n++;
  expect(n).toBe(3); expect(s.offer(-1, 9999)).toBe(false);
});
