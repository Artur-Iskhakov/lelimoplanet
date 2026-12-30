// 🪱 Worm Terrarium: the building, the tap answer (habituation and rest) and its science claims.
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MODULES, MODULE_BY_ID, readiness, type Placed } from '../../shared/buildings';
import { canBuild } from '../../shared/learning/tech';
import { Habit, TAP_CLAIMS, TAP_GAP_S, TAP_TEXT, TerrariumView, trackAt } from '../../client/src/terrarium';

describe('🪱 the building', () => {
  it('is last in the list (saved worlds and the protocol use the index), opens with "How a Fly Learns", and gives no readiness', () => {
    expect(MODULES.at(-1)!.id).toBe('terrarium');
    expect(canBuild('terrarium', [])).toBe(false);
    expect(canBuild('terrarium', ['neuro'])).toBe(true);
    const d = MODULE_BY_ID.terrarium;
    expect(d.points).toBeUndefined(); expect(d.needsPower).toBeUndefined();
    const mods: Placed[] = [{ id: 1, type: 'terrarium', x: 20, z: 20, rot: 0, owner: 'lev' }];
    expect(readiness(mods).total).toBe(0);
  });
});

describe('🪱 tapping the glass', () => {
  it('many taps make a smaller and smaller answer, then the worms got used to it', () => {
    const h = new Habit(), a: number[] = [], w: string[] = [];
    for (let i = 0; i < 10; i++) { const r = h.tap(i * 1.5)!; a.push(r.answer); w.push(r.words); }
    expect(a[0]).toBe(1);
    for (let i = 1; i < 6; i++) expect(a[i]).toBeLessThan(a[i - 1]);
    expect(w[0]).toBe('first'); expect(w).toContain('less'); expect(w.at(-1)).toBe('used');
  });
  it('after a minute of rest they answer again', () => {
    const h = new Habit();
    for (let i = 0; i < 10; i++) h.tap(i * 1.5);
    expect(h.strength(20)).toBeLessThan(0.6);
    const r = h.tap(13.5 + 60)!;
    expect(r.words).toBe('rested'); expect(r.answer).toBeGreaterThan(0.9);
    expect(h.tap(13.5 + 62)!.words).toBe('again');
  });
  it('slow taps never say "used to it", and two taps at once count as one', () => {
    const h = new Habit();
    for (let i = 0; i < 12; i++) expect(h.tap(i * 90)!.answer).toBeGreaterThan(0.95);
    expect(h.tap(11 * 90 + TAP_GAP_S / 2)).toBeNull();
  });
  it('the worms back up on their own track and then crawl on; the worms stay inside the dish', () => {
    const v = new TerrariumView(new THREE.Scene()), spots = [{ id: 7, x: 10, y: 0, z: 0 }];
    v.update(0.016, 10, 2, spots);
    expect(v.mesh.count).toBeGreaterThan(0);
    v.tap(7, 100); const b = v.backing(7); expect(b).toBeGreaterThan(0.2);
    for (let i = 0; i < 200; i++) v.update(0.016, 10, 2, spots);
    expect(v.backing(7)).toBe(0);
    v.update(0.016, 200, 200, spots); expect(v.mesh.visible).toBe(false); // far away: nothing is drawn
    for (let w = 0; w < 5; w++) for (let s = -4; s < 8; s += 0.02) { const o = trackAt(w, s, { x: 0, z: 0 }); expect(Math.hypot(o.x, o.z)).toBeLessThan(0.85); }
  });
});

it('every line stands on a claim in science/claims.json', () => {
  const claims = JSON.parse(readFileSync('science/claims.json', 'utf8')) as { id: string; where: string[] }[];
  for (const k of Object.keys(TAP_TEXT) as (keyof typeof TAP_TEXT)[]) for (const id of TAP_CLAIMS[k]) {
    const c = claims.find(x => x.id === id); expect(c, id).toBeTruthy();
    expect(c!.where).toContain(`client/src/terrarium.ts#TAP_TEXT.${k}`);
  }
});
