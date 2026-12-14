import { describe, expect, it } from 'vitest';
import { giantDir, giantLitFraction, giantPhaseName, GIANT_POS, RING_TILT_DEG, ringOpenDeg, sunDirection } from '../../shared/sky';

const NOON = 0.25, SUNSET = 0.5, NIGHT = 0.75, SUNRISE = 0;
const az = (v: number[]) => (Math.atan2(v[0], v[2]) * 180) / Math.PI;
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

describe('giant planet phase (S13)', () => {
  it('is a crescent near noon, never full', () => {
    const f = giantLitFraction(NOON);
    expect(f).toBeLessThan(0.4);
    expect(f).toBeGreaterThan(0.05);
    expect(giantPhaseName(f)).toBe('crescent');
  });
  it('is nearly full at night', () => {
    const f = giantLitFraction(NIGHT);
    expect(f).toBeGreaterThanOrEqual(0.75);
    expect(giantPhaseName(f)).toBe('nearly full');
  });
  it('is gibbous at sunrise and sunset', () => {
    for (const p of [SUNRISE, SUNSET]) { const f = giantLitFraction(p); expect(f).toBeGreaterThan(0.5); expect(f).toBeLessThan(0.75); }
  });
  it('grows from noon to night and stays in 0..1 all day', () => {
    expect(giantLitFraction(NOON)).toBeLessThan(giantLitFraction(SUNSET));
    expect(giantLitFraction(SUNSET)).toBeLessThan(giantLitFraction(NIGHT));
    for (let i = 0; i < 100; i++) { const f = giantLitFraction(i / 100); expect(f).toBeGreaterThanOrEqual(0); expect(f).toBeLessThanOrEqual(1); }
  });
});

describe('sun path', () => {
  it('has unit length', () => { for (let i = 0; i < 20; i++) { const s = sunDirection(i / 20); expect(Math.hypot(...s)).toBeCloseTo(1, 6); } });
  it('puts the noon sun within 30 degrees of the giant azimuth and above the giant top edge by a giant diameter', () => {
    const s = sunDirection(NOON), g = giantDir();
    expect(angDiff(az(s), az(g))).toBeLessThan(30);
    const elev = (v: number[]) => (Math.asin(v[1]) * 180) / Math.PI;
    const giantTop = elev(g) + (Math.atan(110 / Math.hypot(...GIANT_POS)) * 180) / Math.PI;
    const diameter = 2 * (Math.atan(110 / Math.hypot(...GIANT_POS)) * 180) / Math.PI;
    expect(elev(s)).toBeGreaterThan(giantTop + diameter);
  });
  it('sunrise and sunset are on the sides away from the giant', () => {
    const g = giantDir();
    for (const p of [SUNRISE, SUNSET]) expect(angDiff(az(sunDirection(p)), az(g))).toBeGreaterThan(80);
  });
  it('midnight sun is below the ground', () => { expect(sunDirection(NIGHT)[1]).toBeLessThan(-0.5); });
});

describe('ring planet', () => {
  it('is seen with rings open 20 degrees', () => { expect(ringOpenDeg()).toBeCloseTo(RING_TILT_DEG, 6); });
  it('sits at a fixed place', () => { expect(GIANT_POS).toEqual([-620, 330, -980]); });
});
