// VS-07: the scale card in the Institute interior says what the registry says (science/claims.json neuro-arena-scale),
// and the three model claims behind the room are registered.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MOLLY_SPOT, SCALE_CARD_TEXT, SHOTS } from '../../client/src/instituteInterior';

const claims: { id: string; claim: string; label: string }[] = JSON.parse(readFileSync('science/claims.json', 'utf8'));
const byId = (id: string) => claims.find(c => c.id === id);

describe('Institute interior', () => {
  it('scale card text matches the registry claim', () => {
    const c = byId('neuro-arena-scale')!;
    expect(c.label).toBe('REAL');
    expect(c.claim).toContain(`"${SCALE_CARD_TEXT}"`);
    expect(SCALE_CARD_TEXT).toMatch(/2 to 3 mm/); // a range, never one exact value
  });
  it('model claims are registered', () => {
    for (const id of ['molly-lab-exhibit-fly-scale', 'molly-lab-brain-scan-screen', 'molly-lab-orrery-model']) expect(byId(id)?.label, id).toBe('MODEL');
  });
  it('the entry view stands inside the wing, past the glass wall and its post at x = 4 (idle drift 0.45 m included)', () => {
    expect(SHOTS.wing.pos[0] - 0.45).toBeGreaterThan(4.2);
    expect(SHOTS.wing.pos[2] + 0.3).toBeLessThan(5.9); // the wall of the wing is at z = 5.95
  });
  it('has the three shots and an empty spot for Molly', () => {
    expect(Object.keys(SHOTS).sort()).toEqual(['atrium', 'exhibit', 'wing']);
    expect(MOLLY_SPOT.y).toBe(0);
  });
});
