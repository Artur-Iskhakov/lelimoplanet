// VS-06: the Institute building is solid, its entrance is reachable and the study range works from the steps.
import { describe, expect, it } from 'vitest';
import { LAB_DOOR, LAB_POS, LAB_SCALE, PLAZA_RADIUS, RANGE, labDist, labWorld } from '../../shared/config';
import { INSTITUTE_SOLIDS, resolveCollision } from '../../shared/world';

const R = 0.5;
describe('Molly Institute building', () => {
  it('the entrance faces the plaza centre and stays on the plaza', () => {
    expect(Math.hypot(LAB_DOOR.x, LAB_DOOR.z)).toBeLessThan(Math.hypot(LAB_POS.x, LAB_POS.z));
    expect(Math.hypot(LAB_DOOR.x, LAB_DOOR.z)).toBeLessThan(PLAZA_RADIUS - 8);
  });
  it('a player cannot stand inside any circle of the building', () => {
    for (const c of INSTITUTE_SOLIDS) {
      const w = labWorld(c.lx, c.lz), r = c.r * LAB_SCALE;
      const centre = resolveCollision(w.x + 0.05, w.z + 0.05, R); // the exact centre has no push direction
      expect(Math.hypot(centre.x - w.x, centre.z - w.z)).toBeGreaterThan(0.2); // pushed out (or by a neighbour), never left at the centre
      // a point just inside the circle's edge, on the side facing away from the building
      const out = labWorld(c.lx + 0.01, c.lz + 0.01), dx = (out.x - LAB_POS.x), dz = (out.z - LAB_POS.z), d = Math.hypot(dx, dz) || 1;
      let inside = resolveCollision(w.x + (dx / d) * (r - 0.1), w.z + (dz / d) * (r - 0.1), R);
      for (let i = 0; i < 4; i++) inside = resolveCollision(inside.x, inside.z, R); // overlapping circles settle over a few ticks
      for (const k of INSTITUTE_SOLIDS) {
        const kw = labWorld(k.lx, k.lz);
        expect(Math.hypot(inside.x - kw.x, inside.z - kw.z)).toBeGreaterThanOrEqual(k.r * LAB_SCALE + R - 0.02);
      }
    }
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

// RANGE.lab only measures the plaza door; Habitat Dome study range (server 5 m) is a separate literal and stays as it was
import { learningMethods } from '../../server/world/learning';
describe('study range of Habitat Domes is unchanged', () => {
  const w: any = { save: { data: { modules: [{ type: 'habitat', owner: 'lev', x: 100, z: 100 }] } } };
  const at = (x: number, z: number) => learningMethods.atLab.call(w, { x, z, profile: { name: 'Lev' } } as any);
  it('4.9 m from your own dome: yes; 5.1 m: no; far from door and dome: no', () => {
    expect(at(104.9, 100)).toBe(true);
    expect(at(105.1, 100)).toBe(false);
    expect(at(60, 60)).toBe(false);
  });
});
