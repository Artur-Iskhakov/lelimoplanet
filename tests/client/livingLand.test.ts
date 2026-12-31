import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LivingLand } from '../../client/src/livingLand';
import { CulledInstances } from '../../client/src/culledInstances';
import { placementError, type ModuleId, type Placed } from '../../shared/buildings';
import { GRID_N, biomeAt, heightAt } from '../../shared/terrain';

let id = 1;
const mod = (type: ModuleId, x: number, z: number, owner = 'lev'): Placed => ({ id: id++, type, x, z, rot: 0, owner, hp: 100 });
const find = (ok: (x: number, z: number) => boolean) => { for (let x = 60; x < 150; x += 2) for (let z = -90; z < 90; z += 2) if (ok(x, z)) return { x, z }; throw new Error('no spot'); };
const free = (t: ModuleId, x: number, z: number) => !placementError(t, x, z, [], []);
const meadow = find((x, z) => biomeAt(x, z) === 0 && free('pump', x, z) && free('greenhouse', x - 8, z) && free('solar', x - 4, z - 4));
const violet = (() => { const ok = (x: number, z: number) => { for (let a = 0; a < 6.3; a += 0.4) for (const d of [0, 4, 8]) { const px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (biomeAt(px, pz) !== 1 || heightAt(px, pz) < 1) return false; } return true; }; for (let x = -150; x <= 150; x += 3) for (let z = -150; z <= 150; z += 3) if (ok(x, z)) return { x, z }; throw new Error('no violet spot'); })();

/** the land with a pretend world: `run` lets seconds go by */
function setup(list: Placed[]) {
  const s = { mods: list, team: (o: string) => (o === 'lev' ? 'me' : o), said: [] as string[], rects: [] as number[][] };
  const life = new Float32Array(GRID_N * GRID_N), damp = new Float32Array(GRID_N * GRID_N);
  const world = { life, damp, landVersion: 0, pondMaterial: () => new THREE.MeshBasicMaterial(), paintLand: (...r: number[]) => { s.rects.push(r); } };
  const land = new LivingLand(new THREE.Scene(), world as any, { dust: 0 } as any, () => s.mods, o => s.team(o), o => s.team(o) === 'me');
  land.onFirst = k => s.said.push(k);
  const run = (sec: number) => { for (let t = 0; t < sec; t += 0.125) land.update(0.125, meadow); };
  const login = () => { land.snap(); run(0.25); land.teams(); run(0.5); };
  const set = (m: Placed[]) => { s.mods = m; land.changed(); run(25); };
  return { s, land, run, login, set };
}
const solar = () => mod('solar', meadow.x - 4, meadow.z - 4), house = () => mod('greenhouse', meadow.x - 8, meadow.z), pump = () => mod('pump', meadow.x, meadow.z);

describe('living land in the client', () => {
  it('login: everything is awake at once, also when a clan mate has the power and the clans arrive later', () => {
    const t = setup([{ ...solar(), owner: 'mia' }, house(), pump()]);
    t.land.snap(); t.run(6); // a slow start: no time limit
    expect(t.land.state().patches).toEqual([]);
    t.s.team = () => 'me'; t.land.teams(); t.run(0.25);
    expect(t.land.state().patches.map(p => [p.kind, p.k])).toEqual([['life', 1], ['water', 1]]);
    expect(t.land.state().ponds.map(p => p.k)).toEqual([1]);
    expect(t.s.said).toEqual([]);
  });
  it('one message per kind and visit: not after a repair, not for what stood there at login', () => {
    const sun = solar(), gh = house(), t = setup([sun]);
    t.login(); t.set([sun, gh]);
    expect(t.s.said).toEqual(['life']);
    t.set([sun, { ...gh, hp: 0 }]);
    expect(t.land.state().patches).toEqual([]);
    t.set([sun, gh]);
    expect(t.s.said).toEqual(['life']);
    const old = setup([sun, gh]);
    old.login(); old.set([sun, { ...gh, hp: 0 }]); old.set([sun, gh]);
    expect(old.s.said).toEqual([]);
  });
  it('no message when nothing visible happens: a pump with no room for a pond, a greenhouse in the Violet Woods', () => {
    const p = pump(), sun = solar(), wall: Placed[] = [];
    for (let dx = -14; dx <= 14; dx += 2) for (let dz = -14; dz <= 14; dz += 2) if (Math.hypot(dx, dz) > 2.5) wall.push(mod('wall', p.x + dx, p.z + dz));
    const t = setup([sun, ...wall]);
    t.login(); t.set([sun, ...wall, p]);
    expect(t.land.state().patches.map(l => l.kind)).toEqual(['water']);
    expect(t.land.state().ponds).toEqual([]);
    expect(t.s.said).toEqual([]);
    const v = setup([]);
    v.login(); v.set([mod('solar', violet.x - 4, violet.z), mod('greenhouse', violet.x, violet.z)]);
    expect(v.land.state().patches.map(l => l.kind)).toEqual(['life']);
    expect(v.s.said).toEqual([]);
  });
  it('a reconnect shows the buildings of now, without animation', () => {
    const sun = solar(), gh = house(), t = setup([sun, gh]);
    t.login();
    t.s.mods = [sun, pump()]; t.login();
    expect(t.land.state().patches.map(p => [p.kind, p.k])).toEqual([['water', 1]]);
    t.s.mods = []; t.login();
    expect(t.land.state()).toMatchObject({ patches: [], ponds: [] });
    expect(t.s.said).toEqual([]);
  });
  it('leaving a clan that shared its power: the land falls asleep step by step', () => {
    const t = setup([{ ...solar(), owner: 'mia' }, house()]);
    t.s.team = () => 'me'; t.login();
    expect(t.land.state().patches.length).toBe(1);
    t.s.team = o => (o === 'lev' ? 'me' : o); t.land.teams(); t.run(3);
    const k = t.land.state().patches[0].k;
    expect(k).toBeGreaterThan(0); expect(k).toBeLessThan(1);
    t.run(25); expect(t.land.state().patches).toEqual([]);
  });
  it('two distant colonies are painted in two small pieces, not in one big one', () => {
    const t = setup([]); t.login(); t.s.rects.length = 0;
    t.set([solar(), house(), mod('solar', -meadow.x, 4), mod('greenhouse', -meadow.x, 0)]);
    expect(t.s.rects.length).toBeGreaterThan(20);
    for (const [i0, , i1] of t.s.rects) expect(i1 - i0).toBeLessThan(40);
  });
});

it('culled scenery: a copy with scale 0 is not drawn, half a scale keeps its foot in place', () => {
  const c = new CulledInstances(), cam = new THREE.PerspectiveCamera(60, 1, 0.1, 100);
  cam.position.set(0, 0, 10); cam.updateMatrixWorld();
  const mats = [new THREE.Matrix4().makeTranslation(-1, 0, 0), new THREE.Matrix4().makeTranslation(1, 0, 0)];
  const k = c.addMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), mats, null, false, false)!, im = k.parts[0].meshes[0], m = new THREE.Matrix4();
  c.update(cam, null, 100, 10); expect(im.count).toBe(2);
  c.setScale(k, 0, 0); c.setScale(k, 1, 0.5); c.update(cam, null, 100, 10);
  expect(im.count).toBe(1);
  im.getMatrixAt(0, m);
  expect([m.elements[0], m.elements[12]]).toEqual([0.5, 1]);
});
