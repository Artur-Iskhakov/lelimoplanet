// Game feel: jumps that forgive, hits you can see. Pure rules + the real LocalPlayer (no browser).
import { describe, expect, it } from 'vitest';
import { CALM_SHARE, DEFEAT_SECS, HOLD_SECS, JumpAssist, Squash, nearestTarget, nextVariant } from '../../shared/juice';
import { heightAt } from '../../shared/terrain';
import { LocalPlayer } from '../../client/src/player';

const NONE = new Set<string>(), SPACE = new Set(['Space']);
/** Stands on the ground, presses Space for `held` seconds, returns the height of the jump. */
function jump(held: number, hz = 60, x = 0, z = 0) {
  const p = new LocalPlayer(); p.x = x; p.z = z; p.y = heightAt(x, z); p.onGround = true;
  const y0 = p.y; let top = 0;
  for (let i = 0; i < hz * 1.5; i++) { p.update(1 / hz, i / hz < held ? SPACE : NONE, i === 0); top = Math.max(top, p.y - y0); if (p.onGround) break; }
  return top;
}
/** The jump before this change: 10.5 m/s against gravity 28, stepped the same way. */
function oldJump(hz: number) { let v = 10.5, y = 0, top = 0; while (v > -20) { v -= 28 / hz; y += v / hz; top = Math.max(top, y); } return top; }

describe('jump', () => {
  it('a tap is never lower than before; holding Space jumps higher', () => {
    for (const hz of [30, 60, 120]) {
      const tap = jump(0.001, hz), held = jump(1, hz);
      expect(tap).toBeGreaterThanOrEqual(oldJump(hz) - 1e-6);
      expect(held).toBeGreaterThan(tap * 1.15);
      expect(held).toBeLessThan(2.6); // inside the server's rise budget (server/world/movement.ts) without its 3 m margin
    }
  });
  it('forgives a late press (0.1 s after the edge), but not a later one', () => {
    const late = (wait: number) => { const a = new JumpAssist(); a.step(0.01, true, false); for (let t = 0.01; t < wait; t += 0.01) a.step(0.01, false, false); return a.step(0.01, false, true); };
    expect(late(0.08)).toBe(true);
    expect(late(0.2)).toBe(false);
  });
  it('forgives an early press (0.1 s before landing), but not an earlier one, and jumps once', () => {
    const early = (wait: number) => { const a = new JumpAssist(); a.step(0.01, false, true); for (let t = 0.01; t < wait; t += 0.01) a.step(0.01, false, false); return [a.step(0.01, true, false), a.step(0.01, false, false), a.step(0.01, false, true)]; };
    expect(early(0.08)).toEqual([true, false, false]);
    expect(early(0.2)[0]).toBe(false);
  });
  it('a knock takes the forgiven jump away', () => {
    const p = new LocalPlayer(); p.y = heightAt(0, 0); p.onGround = true; p.update(1 / 60, NONE, false);
    p.knock(5, 6, 0); p.update(1 / 60, SPACE, true);
    expect(p.vy).toBeLessThan(6);
  });
  it('a press just before splashing into water does not come back as a jump on the shore', () => {
    let x = 0, z = 0; for (let i = 0; i < 40000 && heightAt(x, z) > -1.5; i++) { x = (i % 200) * 2 - 200; z = Math.floor(i / 200) * 2 - 200; }
    expect(heightAt(x, z)).toBeLessThan(-0.4);
    const p = new LocalPlayer(); p.x = x; p.z = z; p.y = 0.5; p.vy = -10; p.update(1 / 60, SPACE, true); expect(p.vy).toBeLessThan(0);
    for (let i = 0; i < 60; i++) p.update(1 / 60, NONE, false);
    p.x = 0; p.z = 0; p.y = heightAt(0, 0); p.vy = 0; p.onGround = true; p.update(1 / 60, NONE, false);
    expect(p.vy).toBeLessThanOrEqual(0);
  });
  it('the air jump of the Spring Shoes is used at once and only once per press', () => {
    const p = new LocalPlayer(); p.setArts({ spring: 1 }); p.y = heightAt(0, 0) + 5; p.airJumps = 1;
    p.update(1 / 60, SPACE, true);
    expect(p.airJumps).toBe(0); expect(p.vy).toBeGreaterThan(8);
  });
});

describe('hits', () => {
  it('squash returns to exactly the normal shape and place', () => {
    const s = new Squash(); s.hit(1, 0, 1, true, false);
    let low = 1, back = 0; for (let i = 0; i < 90; i++) { s.step(1 / 60); low = Math.min(low, s.sy); back = Math.max(back, s.px); }
    expect(low).toBeLessThan(0.75); expect(back).toBeGreaterThan(0.25);
    expect([s.sy, s.sxz, s.px, s.pz]).toEqual([1, 1, 0, 0]);
  });
  it('my hit holds the monster still, then it glides to where the server says', () => {
    const s = new Squash(), shown = { x: 0, y: 0, z: 0 }; s.hit(0, 1, 1, true, false);
    let x = 0, t = 0; while (s.hold > 0) { s.step(1 / 60); if (s.hold > 0) { x += 0.1; s.place(shown, x, 0, 0, 1 / 60); expect(shown.x).toBe(0); } t += 1 / 60; }
    expect(t).toBeLessThan(HOLD_SECS + 0.02);
    for (let i = 0; i < 60; i++) { s.step(1 / 60); s.place(shown, x, 0, 0, 1 / 60); }
    expect(shown).toEqual({ x, y: 0, z: 0 });
  });
  it('Calm lights: no hold, a much smaller squash', () => {
    const low = (calm: boolean) => { const s = new Squash(); s.hit(1, 0, 1, true, calm); const h = s.hold; s.step(0.001); return [h, 1 - s.sy]; };
    expect(low(true)[0]).toBe(0); expect(low(false)[0]).toBe(HOLD_SECS);
    expect(low(true)[1]).toBeLessThan(low(false)[1] * (CALM_SHARE + 0.02));
  });
  it('a beaten monster shrinks to nothing, and the same body comes back normal', () => {
    const s = new Squash(); s.defeat(); expect(s.isDying).toBe(true);
    for (let t = 0; t < DEFEAT_SECS + 0.05; t += 1 / 60) { s.step(1 / 60); if (!s.isDying) break; }
    expect(s.sy).toBeLessThan(0.1); s.step(1 / 60); expect(s.sy).toBe(1);
  });
  it('finds the target next to the hit point, or nobody', () => {
    const at = (t: { x: number; z: number }) => ({ ...t, reach: 2 }), a = { x: 0, z: 0 }, b = { x: 3, z: 0 };
    expect(nearestTarget([a, b], 2, 0, at)).toBe(b); expect(nearestTarget([a, b], 9, 0, at)).toBeNull();
  });
  it('a sound variant never repeats and every variant is used', () => {
    let last = -1; const seen = new Set<number>();
    for (let i = 0; i < 300; i++) { const v = nextVariant(4, last); expect(v).not.toBe(last); expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThan(4); seen.add(v); last = v; }
    expect(seen.size).toBe(4);
  });
});
