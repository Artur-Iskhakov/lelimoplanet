// New players per address: a Saturday playtest brings six children from one home address (the old limit of 5 stopped the sixth).
import { expect, it } from 'vitest';
import { Guard } from '../../server/guard';

it('10 new players per address per hour, the 11th waits; 20 in total', () => {
  const g = new Guard();
  for (let i = 0; i < 10; i++) { expect(g.canRegister('1.1.1.1'), `player ${i + 1}`).toBeNull(); g.registered('1.1.1.1'); }
  expect(g.canRegister('1.1.1.1')).toMatch(/Too many new players from your network/);
  expect(g.canRegister('2.2.2.2')).toBeNull();
  for (let i = 0; i < 10; i++) g.registered('2.2.2.2');
  expect(g.canRegister('3.3.3.3')).toMatch(/Too many new players right now/);
});
