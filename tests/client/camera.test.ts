// The chase camera keeps the hero in view (client/src/camera.ts, first-hour C1), without a browser.
import { describe, expect, it } from 'vitest';
import { CAM_MIN, CamEase, camBlocks, clearDistance, leafShown, type CamMods } from '../../client/src/camera';
import { CAM_DEFAULT } from '../../shared/config';
import { decorations } from '../../shared/world';
import { heightAt } from '../../shared/terrain';
import type { Placed } from '../../shared/buildings';

const { dist: DIST, pitch: PITCH } = CAM_DEFAULT;
const EYE = 1.65;
/** a lonely thing of this kind: nothing else solid within 12 m, on the main island, on fairly flat ground */
const lonely = (kind: string, ok: (s: number) => boolean) => decorations.find(d => d.kind === kind && ok(d.s) && Math.hypot(d.x, d.z) < 200 && Math.hypot(d.x, d.z) > 40
  && Math.abs(heightAt(d.x, d.z + d.r + 2) - d.y) < 0.4
  && !camBlocks.some(b => (b.x !== d.x || b.z !== d.z) && Math.hypot(b.x - d.x, b.z - d.z) < 12))!;
/** the hero stands `gap` m from the thing's edge, on its +z side; yaw 0 puts the camera straight behind, over the thing */
const beside = (d: { x: number; z: number; r: number }, gap: number) => ({ x: d.x, z: d.z + d.r + gap, eye: heightAt(d.x, d.z + d.r + gap) + EYE });

describe('camera: what is in the way', () => {
  it('open ground: the camera stays where the player put it', () => {
    const free = (x: number, z: number) => !camBlocks.some(b => Math.hypot(b.x - x, b.z - z) < 14);
    let seen = 0;
    for (let x = -150; x <= 150 && seen < 5; x += 13) for (let z = 30; z <= 150 && seen < 5; z += 13) {
      if (!free(x, z) || heightAt(x, z) < 1) continue;
      seen++;
      for (let deg = 0; deg < 360; deg += 30) expect(clearDistance(x, heightAt(x, z) + EYE, z, (deg * Math.PI) / 180, PITCH, DIST)).toBe(DIST);
    }
    expect(seen).toBe(5);
  });
  it('a big rock behind the hero: the camera comes in front of the rock, never nearer than 2.2 m', () => {
    const rock = lonely('rock', s => s > 2.4);
    const h = beside(rock, 3), d = clearDistance(h.x, h.eye, h.z, 0, PITCH, DIST);
    expect(d).toBeLessThan(3.2); expect(d).toBeGreaterThanOrEqual(CAM_MIN);
    // with the back to the open side nothing changes
    expect(clearDistance(h.x, h.eye, h.z, Math.PI, PITCH, DIST)).toBe(DIST);
    // right against the rock the camera keeps its 2.2 m
    const t = beside(rock, 0.5);
    expect(clearDistance(t.x, t.eye, t.z, 0, PITCH, DIST)).toBe(CAM_MIN);
  });
  it('a low rock does not move the camera: the view line passes over it', () => {
    const rock = lonely('rock', s => s < 0.9);
    const h = beside(rock, 3);
    expect(clearDistance(h.x, h.eye, h.z, 0, PITCH, DIST)).toBe(DIST);
    // looking flat along the ground the same rock is in the way
    expect(clearDistance(h.x, heightAt(h.x, h.z) + 0.5, h.z, 0, 0, DIST)).toBeLessThan(DIST);
  });
  it('trees never pull the camera in (their crowns turn see-through instead)', () => {
    const tree = lonely('tree', () => true);
    const h = beside(tree, 2);
    for (let deg = -40; deg <= 40; deg += 5) expect(clearDistance(h.x, h.eye, h.z, (deg * Math.PI) / 180, PITCH, DIST)).toBe(DIST);
    expect(leafShown(0)).toBe(0); expect(leafShown(0.9)).toBe(0); expect(leafShown(2)).toBe(1);
  });
  it('turning next to a big rock never makes the camera jump', () => {
    const rock = lonely('rock', s => s > 2.4);
    for (const gap of [0.6, 2, 4]) {
      const h = beside(rock, gap);
      let last = clearDistance(h.x, h.eye, h.z, 0, PITCH, DIST), min = last;
      for (let deg = 1; deg <= 360; deg++) {
        const d = clearDistance(h.x, h.eye, h.z, (deg * Math.PI) / 180, PITCH, DIST);
        expect(Math.abs(d - last), `gap ${gap} deg ${deg}`).toBeLessThan(0.6); last = d; min = Math.min(min, d);
      }
      expect(min).toBeLessThan(DIST);
    }
  });
  it('looking up and down next to a big rock never makes the camera jump either', () => {
    const rock = lonely('rock', s => s > 2.4), h = beside(rock, 2);
    let last = clearDistance(h.x, h.eye, h.z, 0, -0.3, DIST);
    for (let p = -0.3; p <= 1.2; p += 0.01) { const d = clearDistance(h.x, h.eye, h.z, 0, p, DIST); expect(Math.abs(d - last), `pitch ${p}`).toBeLessThan(0.6); last = d; }
    expect(last).toBe(DIST); // from high above the rock is not in the way
  });
  it('a player who zoomed in closer than 2.2 m keeps that distance', () => {
    const rock = lonely('rock', s => s > 2.4), h = beside(rock, 0.5);
    expect(clearDistance(h.x, h.eye, h.z, 0, PITCH, 1.5)).toBe(1.5);
  });
  it('buildings: a machine behind the hero brings the camera in; a landing pad and a light post do not', () => {
    let x = 0, z = 0; // open ground
    for (let c = 30; c < 150 && !z; c += 7) if (heightAt(c, c) > 1 && !camBlocks.some(k => Math.hypot(k.x - c, k.z - c) < 14)) x = z = c;
    expect(z).toBeGreaterThan(0);
    expect(clearDistance(x, heightAt(x, z) + EYE, z, 0, PITCH, DIST)).toBe(DIST);
    const mods = (type: string): CamMods => new Map([[1, { p: { id: 1, type, x, z: z - 3, rot: 0, owner: 'a' } as Placed }]]);
    const eye = heightAt(x, z) + EYE;
    expect(clearDistance(x, eye, z, 0, PITCH, DIST, mods('oxygen'))).toBeLessThan(3);
    expect(clearDistance(x, eye, z, Math.PI, PITCH, DIST, mods('oxygen'))).toBe(DIST);
    expect(clearDistance(x, eye, z, 0, PITCH, DIST, mods('pad'))).toBe(DIST);
    expect(clearDistance(x, eye, z, 0, PITCH, DIST, mods('lamp'))).toBe(DIST);
  });
  it('is cheap: 20 000 checks in a forest take well under a frame each', () => {
    const t0 = performance.now(); let sum = 0;
    for (let i = 0; i < 20_000; i++) sum += clearDistance(-60 + (i % 100), 8, 40 + (i % 77), i * 0.01, PITCH, DIST);
    expect(sum).toBeGreaterThan(0);
    expect((performance.now() - t0) / 20_000).toBeLessThan(0.05); // ms per call (a frame has 16)
  });
});

describe('camera: easing', () => {
  it('comes in fast and goes back out slowly, without overshoot', () => {
    const e = new CamEase(); let d = DIST;
    for (let i = 0; i < 12; i++) d = e.step(3, DIST, 1 / 60); // 0.2 s blocked at 3 m
    expect(d).toBeLessThan(3.4); expect(d).toBeGreaterThanOrEqual(3);
    for (let i = 0; i < 12; i++) d = e.step(DIST, DIST, 1 / 60); // 0.2 s free again
    expect(d).toBeLessThan(5.2);
    for (let i = 0; i < 180; i++) d = e.step(DIST, DIST, 1 / 60);
    expect(d).toBeGreaterThan(DIST - 0.01); expect(d).toBeLessThanOrEqual(DIST);
  });
  it('one frame never moves the camera more than a small step', () => {
    const e = new CamEase(); let last = DIST;
    for (let i = 0; i < 60; i++) { const d = e.step(i < 30 ? CAM_MIN : DIST, DIST, 1 / 60); expect(Math.abs(d - last)).toBeLessThan(1.1); last = d; }
  });
  it('the mouse wheel is not slowed down', () => {
    const e = new CamEase();
    expect(e.step(12, 12, 1 / 60)).toBe(12); expect(e.step(4, 4, 1 / 60)).toBe(4);
  });
});
