// 🚪 Ways in that children missed (playtest 2026-12-31): the glass front beside the Institute door, and the Toy Moon ring you walk through.
import { describe, expect, it } from 'vitest';
import { labDist, labWorld, RANGE } from '../../shared/config';
import { ringStep, TOY_RING } from '../../shared/toymoon';
import { resolveCollision } from '../../shared/world';

describe('Molly Institute front', () => {
  it('walk at any part of the glass front and E works where you stop', () => {
    for (let lx = -4; lx <= 4; lx += 0.5) {
      let p = labWorld(lx, 10);
      const to = labWorld(lx, 0), d = Math.hypot(to.x - p.x, to.z - p.z), ux = (to.x - p.x) / d, uz = (to.z - p.z) / d;
      for (let i = 0; i < 60; i++) p = resolveCollision(p.x + ux * 0.1, p.z + uz * 0.1, 0.5);
      expect(labDist(p.x, p.z), `lx ${lx}`).toBeLessThan(RANGE.lab);
    }
  });
  it('not from the back or the far ends of the wings', () => {
    for (const [lx, lz] of [[0, -5], [9.5, 0], [-9.5, 0], [0, 13]]) { const p = labWorld(lx, lz); expect(labDist(p.x, p.z), `${lx},${lz}`).toBeGreaterThan(RANGE.lab + 1); }
  });
});

describe('Toy Moon ring', () => {
  it('walking in travels once; you must leave the ring before the next trip', () => {
    let armed = false; const go: number[] = [];
    for (const d of [0.5, 0.5, 3, 2, 1.1, 0.5, 1.1, 2, 0.4, 3, 1]) { const r = ringStep(armed, d); armed = r.armed; if (r.go) go.push(d); }
    expect(go).toEqual([1.1, 1]); // never when you appear inside it, never twice in one visit
    expect(TOY_RING.out).toBeGreaterThan(TOY_RING.in);
  });
});
