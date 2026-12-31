// 🔬 Which lab door E opens (client/src/labHere.ts): the Institute, my own dome, or nothing because something else is nearer.
import { describe, expect, it } from 'vitest';
import { edgeDist, labHere } from '../../client/src/labHere';
import { LAB_DOOR, RANGE, SHOP_POS, labDist } from '../../shared/config';

const dome = { type: 'habitat' as const, x: 60, z: 60 }, none = () => [];
describe('labHere', () => {
  it('the Institute door and my own dome are two different doors', () => {
    expect(labHere(LAB_DOOR.x, LAB_DOOR.z, [], false, none)).toBe('institute');
    expect(labHere(63, 60, [dome], false, none)).toBe('dome');
    expect(labHere(65, 60, [dome], false, none)).toBe(null);
  });
  it('at a dome the nearest thing wins; the damaged dome itself is repaired first', () => {
    const turret = (x: number) => () => [{ d: edgeDist({ type: 'turret', x, z: 60 }, 63, 60) }];
    expect(labHere(63, 60, [dome], false, turret(64.2))).toBe(null);
    expect(labHere(63, 60, [dome], false, turret(67))).toBe('dome');
    expect(labHere(63, 60, [dome], false, () => [{ d: edgeDist(dome, 63, 60) }])).toBe(null);
  });
  it('a friend who is down comes before studying at the dome', () => expect(labHere(63, 60, [dome], true, none)).toBe(null));
  it('where the shop prompt shows, E is never the Institute', () => {
    let overlap = 0;
    for (let x = -12; x < 4; x += 0.2) for (let z = -8; z < 8; z += 0.2) if (labDist(x, z) < RANGE.lab && Math.hypot(x - SHOP_POS.x, z - SHOP_POS.z) < RANGE.shop) { overlap++; expect(labHere(x, z, [], false, none)).toBe(null); }
    expect(overlap).toBeGreaterThan(0);
  });
  it('the Institute never reaches a place where one can build (24 m from the middle of the plaza)', () => {
    for (let a = 0; a < 6.3; a += 0.02) expect(labHere(Math.cos(a) * 20, Math.sin(a) * 20, [], false, none)).toBe(null);
  });
});
