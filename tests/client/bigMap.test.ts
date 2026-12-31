import { expect, it } from 'vitest';
import { baseCentre } from '../../client/src/bigMap';

it('🏠 "my base" is the middle of my biggest group of buildings, not of everything I ever built', () => {
  expect(baseCentre([])).toBeNull();
  expect(baseCentre([{ x: 10, z: 0 }, { x: 14, z: 0 }, { x: 12, z: 6 }, { x: 200, z: 200 }])).toEqual({ x: 12, z: 2 });
});
