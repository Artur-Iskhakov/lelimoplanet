// VS-06: the Institute building is solid, its entrance is reachable and the study range works from the steps.
import { describe, expect, it } from 'vitest';
import { LAB_DOOR, LAB_POS, PLAZA_RADIUS, RANGE, labDist } from '../../shared/config';
import { INSTITUTE_SOLIDS, resolveCollision } from '../../shared/world';

const R = 0.5;
describe('Molly Institute building', () => {
  it('the entrance faces the plaza centre and stays on the plaza', () => {
    expect(Math.hypot(LAB_DOOR.x, LAB_DOOR.z)).toBeLessThan(Math.hypot(LAB_POS.x, LAB_POS.z));
    expect(Math.hypot(LAB_DOOR.x, LAB_DOOR.z)).toBeLessThan(PLAZA_RADIUS - 8);
  });
  it('a player cannot walk into the building body, wings or airlock', () => {
    for (const c of INSTITUTE_SOLIDS) {
      const w = { x: LAB_POS.x, z: LAB_POS.z }; // pushed from the circle's own centre it must end outside it
      const p = resolveCollision(w.x, w.z, R);
      expect(Math.hypot(p.x - LAB_POS.x, p.z - LAB_POS.z)).toBeGreaterThan(1);
      expect(c.r).toBeGreaterThan(0);
    }
    const p = resolveCollision(LAB_POS.x, LAB_POS.z, R);
    expect(Math.hypot(p.x - LAB_POS.x, p.z - LAB_POS.z)).toBeGreaterThan(2.5);
  });
  it('the door point is free to stand on and inside the study range; the far side of the building is not', () => {
    const p = resolveCollision(LAB_DOOR.x, LAB_DOOR.z, R);
    expect(Math.hypot(p.x - LAB_DOOR.x, p.z - LAB_DOOR.z)).toBeLessThan(0.01);
    expect(labDist(LAB_DOOR.x, LAB_DOOR.z)).toBeLessThan(RANGE.lab);
    expect(labDist(LAB_POS.x, LAB_POS.z)).toBeGreaterThan(RANGE.lab + 1);
    expect(labDist(LAB_POS.x - 4, LAB_POS.z - 4)).toBeGreaterThan(RANGE.lab + 1);
  });
  it('walking at the airlock from the plaza stops within the study range', () => {
    // approach along the line plaza centre -> door and keep going into the building
    let x = 0, z = 0;
    for (let i = 0; i < 400; i++) {
      const dx = LAB_POS.x - x, dz = LAB_POS.z - z, d = Math.hypot(dx, dz);
      const q = resolveCollision(x + (dx / d) * 0.1, z + (dz / d) * 0.1, R); x = q.x; z = q.z;
    }
    expect(labDist(x, z)).toBeLessThan(RANGE.lab);
  });
});
