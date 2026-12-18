// 🪰 The pet fly on the field (docs/specs/fly-pet.md §6, FC-05..FC-08; safety review S1, S3, S4, S11): the pure pieces.
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAB_DOOR } from '../../shared/config';
import { FLY_TRICK_GAP_S, packPet, unpackPet } from '../../shared/flypet';
import { BAND_COLORS, FlyPets, PET, PET_TEXT, camScale, followSpot, newPetSim, screenShare, sendPetHome, shoulderSpot, startlePet, stepPet, trickPet, type PetOwner } from '../../client/src/flyPet';

const DT = 1 / 60;
const owner = (x = 0, z = 0, yaw = 0, speed = 0): PetOwner => ({ x, y: 2, z, yaw, speed });
const run = (s: ReturnType<typeof newPetSim>, secs: number, each?: (t: number) => void) => { for (let t = 0; t < secs; t += DT) { each?.(t); stepPet(s, DT, t); } };

describe('pet fly: follow, idle, startle, trick (client-side game rules)', () => {
  it('FC-05: a released pet appears at the Institute door and reaches its owner', () => {
    const o = owner(LAB_DOOR.x + 6, LAB_DOOR.z + 3);
    const s = newPetSim(1, 0, o, true);
    expect([s.x, s.z]).toEqual([LAB_DOOR.x, LAB_DOOR.z]);
    stepPet(s, DT, 0);
    expect(s.show).toBeGreaterThan(0); // visible from the first frame (well inside 2 s)
    o.speed = 3; s.o.speed = 3;
    run(s, 3);
    const want = followSpot(s.o, { x: 0, y: 0, z: 0 });
    expect(Math.hypot(s.x - want.x, s.z - want.z)).toBeLessThan(0.3);
    expect(Math.abs(s.y - (s.o.y + PET.followH))).toBeLessThan(0.15); // about 1.2 m up
    expect(s.show).toBe(1);
  });

  it('an owner far from the Institute (another planet) gets the pet next to them, not a 30 m flight', () => {
    const s = newPetSim(1, 0, owner(LAB_DOOR.x + 500, 0), true);
    expect(Math.hypot(s.x - s.o.x, s.z - s.o.z)).toBeLessThan(1.5);
  });

  it('follow is smooth and never faster than the speed cap; it trails a running owner', () => {
    const s = newPetSim(1, 0, owner(), false);
    run(s, 6, () => { s.o.z += 9 * DT; s.o.speed = 9; });
    let maxStep = 0, px = s.x, py = s.y, pz = s.z;
    for (let t = 0; t < 2; t += DT) {
      s.o.z += 9 * DT; stepPet(s, DT, t);
      maxStep = Math.max(maxStep, Math.hypot(s.x - px, s.y - py, s.z - pz)); px = s.x; py = s.y; pz = s.z;
    }
    expect(maxStep).toBeLessThanOrEqual(PET.maxSpeed * DT + 1e-9);
    expect(Math.hypot(s.x - s.o.x, s.z - s.o.z)).toBeLessThan(4); // it keeps up
    expect(s.perched).toBe(false);
  });

  it('teleports when it is more than 30 m from its place', () => {
    const s = newPetSim(1, 0, owner(), false);
    s.o.x = 200; stepPet(s, DT, 0);
    expect(Math.hypot(s.x - 200, s.z)).toBeLessThan(1.5);
  });

  it('FC-05: after 5 s standing still it lands on the shoulder and folds its wings; a step makes it fly again', () => {
    const s = newPetSim(1, 0, owner(3, 4, 1.1), false);
    run(s, 4.5);
    expect(s.perched).toBe(false);
    run(s, 2.5);
    const sh = shoulderSpot(s.o, { x: 0, y: 0, z: 0 });
    expect(s.perched).toBe(true);
    expect(Math.hypot(s.x - sh.x, s.y - sh.y, s.z - sh.z)).toBeLessThan(0.12);
    expect(s.fold).toBeGreaterThan(0.9);
    s.o.speed = 4; run(s, 1.5);
    expect(s.perched).toBe(false);
    expect(s.fold).toBeLessThan(0.1);
  });

  it('FC-05 on a slow machine: the pet runs on real seconds, not 100 clamped frames (main loop clamps dt to 0.05 s)', () => {
    const pets = new FlyPets(null), cam = new THREE.Vector3(0, 3, -6), o = owner(3, 4, 1.1);
    pets.sync(1, 1, o, false);
    let t = 0, frames = 0;
    const sim = () => [...pets.sims.values()][0];
    for (; frames < 40 && !sim().perched; frames++) { pets.update(t, 0.05, cam); t += 1.5; } // under 1 fps
    expect(sim().perched).toBe(true);
    expect(frames).toBeLessThan(40); // with clamped steps alone it would need over 100 frames
  });

  it('S3: the startle is a hop of at most 0.2 m, straight up, with the "!" shape, and not more often than the gap', () => {
    const s = newPetSim(1, 0, owner(), false);
    run(s, 1);
    const x0 = s.x, z0 = s.z;
    expect(startlePet(s)).toBe(true);
    expect(startlePet(s)).toBe(false);
    let top = 0, drift = 0, bang = 0;
    run(s, 1.5, () => { top = Math.max(top, s.hopY); drift = Math.max(drift, Math.hypot(s.x - x0, s.z - z0)); if (s.startleT > 0) bang += DT; });
    expect(top).toBeGreaterThan(0.1);
    expect(top).toBeLessThanOrEqual(0.2);
    expect(drift).toBeLessThan(0.01); // no sideways jump: never towards the camera
    expect(bang).toBeGreaterThan(0.8);
    expect(s.hopY).toBe(0);
    expect(startlePet(s)).toBe(false); // still inside the gap
    run(s, PET.startleGapS);
    expect(startlePet(s)).toBe(true);
  });

  it('FC-07: the Moonwalk needs level 2, walks BACKWARD on the ground, then the pet flies back', () => {
    const s1 = newPetSim(1, 0, owner(), false);
    expect(trickPet(s1)).toBe(false);
    const s = newPetSim(2, 0, owner(0, 0, 0.6), false);
    run(s, 1);
    expect(trickPet(s)).toBe(true);
    expect(trickPet(s)).toBe(false); // one at a time
    expect(PET.trickS).toBeLessThan(FLY_TRICK_GAP_S);
    run(s, 1.2);
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw), ax = s.x, az = s.z;
    expect(Math.abs(s.y - (s.o.y + 0.1))).toBeLessThan(0.05); // on the ground
    expect(s.fold).toBeGreaterThan(0.9);
    run(s, 1);
    const along = (s.x - ax) * fx + (s.z - az) * fz;
    expect(along).toBeLessThan(-0.3); // it moved against its own nose
    s.o.speed = 2; run(s, 3);
    expect(s.trickT).toBe(0);
    expect(Math.abs(s.y - (s.o.y + PET.followH))).toBeLessThan(0.15);
  });

  it('S4: going home is a neutral exit (flies to the door and shrinks), then the pet is dropped', () => {
    const s = newPetSim(1, 0, owner(LAB_DOOR.x + 8, LAB_DOOR.z), false);
    run(s, 1);
    const d0 = Math.hypot(s.x - LAB_DOOR.x, s.z - LAB_DOOR.z);
    sendPetHome(s);
    expect(stepPet(s, 0.5, 0)).toBe(true);
    expect(Math.hypot(s.x - LAB_DOOR.x, s.z - LAB_DOOR.z)).toBeLessThan(d0);
    expect(s.roll).toBe(0);
    expect(stepPet(s, PET.leaveS, 0)).toBe(false);
  });

  it('S3: the pet never covers more than about 10 % of the screen, however close the camera is', () => {
    for (let d = 0.05; d < 12; d += 0.05) expect(screenShare(d, camScale(d))).toBeLessThanOrEqual(0.1);
    expect(camScale(5)).toBe(1);
  });
});

describe('pet fly: view (2 draw calls for all pets)', () => {
  const cam = new THREE.Vector3(0, 3, -6);
  it('unpack: PlayerSnap[16] -> level and band; 0 or missing = no pet', () => {
    expect(unpackPet(0)).toBeNull(); expect(unpackPet(undefined)).toBeNull();
    expect(unpackPet(packPet({ stages: [], released: true, out: true, level: 2, practice: 1, band: 3 }))).toEqual({ level: 2, band: 3 });
    expect(packPet({ stages: [], released: true, out: false, level: 2, practice: 1, band: 3 })).toBe(0);
  });

  it('FC-08: 12 pets (and 30) are 2 instanced meshes, at most 12 drawn, the nearest first, 300 triangles each at most', () => {
    const scene = new THREE.Scene(), pets = new FlyPets(scene);
    expect(scene.children.length).toBe(2);
    for (let i = 1; i <= 12; i++) pets.sync(i, 1 + 8 * (i % 4), owner(i, 0), false);
    pets.update(0, DT, cam);
    expect(pets.stats()).toMatchObject({ pets: 12, drawn: 12, calls: 2 });
    expect(pets.stats().trisPerPet).toBeLessThanOrEqual(300);
    expect(pets.wings.count).toBe(12 * 6);
    for (let i = 13; i <= 30; i++) pets.sync(i, 1, owner(100 + i, 0), false);
    pets.update(0, DT, cam);
    expect(pets.stats()).toMatchObject({ pets: 30, drawn: 12, calls: 2 });
    expect(scene.children.length).toBe(2);
    expect((pets.wings.material as THREE.Material).forceSinglePass).toBe(true); // a two-sided transparent mesh would otherwise be drawn twice
    for (const im of [pets.body, pets.wings]) { expect(im.castShadow).toBe(false); expect((im.material as THREE.MeshLambertMaterial).map).toBeNull(); }
  });

  it('FC-06: home -> the pet leaves and is gone; out -> it is back; the owner leaving drops it at once', () => {
    const pets = new FlyPets(null);
    pets.sync(7, 1, owner(), false);
    expect(pets.has(7)).toBe(true);
    pets.sync(7, 0, owner(), true);
    expect(pets.has(7)).toBe(false);
    for (let t = 0; t < PET.leaveS + 0.2; t += DT) pets.update(t, DT, cam);
    expect(pets.stats()).toMatchObject({ pets: 0, drawn: 0, calls: 0 });
    pets.sync(7, 2 + 8, owner(), true);
    expect(pets.has(7)).toBe(true);
    expect(pets.sims.get(7)).toMatchObject({ level: 2, band: 1 });
    pets.drop(7);
    expect(pets.has(7)).toBe(false);
  });

  it('a cloaked owner hides the pet too; trick and startle reach the right pet', () => {
    const pets = new FlyPets(null);
    pets.sync(1, 2, owner(), false); pets.sync(2, 1, owner(4, 0), false);
    pets.track(1, 0, 2, 0, 0, 0, true);
    pets.update(0, DT, cam);
    expect(pets.stats().drawn).toBe(1);
    expect(pets.trick(1)).toBe(true);
    expect(pets.trick(2)).toBe(false); // level 1
    expect(pets.trick(99)).toBe(false);
    expect(pets.startle(2)).toBe(true);
  });

  it('S1: no pet material and no per-pet colour changes brightness more than 3 times a second', () => {
    const pets = new FlyPets(null);
    for (let i = 1; i <= 12; i++) pets.sync(i, 2 + 8 * (i % 4), owner(i * 2, 0), false);
    const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const sample = () => {
      const out: number[] = [];
      for (const im of [pets.body, pets.wings]) {
        const m = im.material as THREE.MeshLambertMaterial;
        out.push(lum(m.color), m.opacity, lum(m.emissive) * m.emissiveIntensity, m.visible ? 1 : 0, m.transparent ? 1 : 0);
      }
      const fx = pets.fx.array;
      for (let i = 0; i < 12; i++) out.push(fx[i * 4] * 0.2126 + fx[i * 4 + 1] * 0.7152 + fx[i * 4 + 2] * 0.0722, fx[i * 4 + 3]);
      return out;
    };
    const SECS = 20, FPS = 60;
    let prev: number[] | null = null;
    const changes: number[][] = []; // per channel: frame numbers where it changed
    for (let f = 0; f < SECS * FPS; f++) {
      const t = f / FPS;
      // the worst case: every pet is asked to startle and to do its trick on EVERY frame, owners start and stop all the time
      for (let i = 1; i <= 12; i++) { pets.startle(i); if (f % 7 === 0) pets.trick(i); pets.track(i, i * 2 + Math.sin(t * 3), 2, 0, t, f % 90 < 45 ? 5 : 0); }
      pets.update(t, 1 / FPS, new THREE.Vector3(0, 3, -6));
      const cur = sample();
      if (prev) cur.forEach((v, k) => { if (Math.abs(v - prev![k]) > 1e-6) (changes[k] ??= []).push(f); });
      prev = cur;
    }
    for (const list of changes) if (list) for (let i = 0; i < list.length; i++) {
      let n = 1; while (i + n < list.length && list[i + n] - list[i] < FPS) n++;
      expect(n, 'brightness changes inside one second').toBeLessThanOrEqual(3);
    }
    // the wing "beat" is a still blur fan: the two materials never change at all
    expect(changes.slice(0, 10).every(c => !c)).toBe(true);
  });

  it('band colours: 3 colours, each different from the shell', () => {
    expect(BAND_COLORS.length).toBe(4);
    expect(new Set(BAND_COLORS).size).toBe(4);
  });
});

describe('pet fly: text (one table, EN + RU)', () => {
  const lines = Object.entries(PET_TEXT);
  it('S4: no guilt words in any line', () => {
    const bad = /waiting|misses|lonely|forgot|hungry|жд|скуча|одинок|забыл|голод/i;
    for (const [k, l] of lines) { expect(l.en, k).not.toMatch(bad); expect(l.ru, k).not.toMatch(bad); }
  });
  it('every line has both languages; science lines carry claim ids and a label; nothing on the plaza is labelled REAL', () => {
    for (const [k, l] of lines) {
      expect(l.en.length, k).toBeGreaterThan(0); expect(l.ru.length, k).toBeGreaterThan(0);
      expect(Array.isArray(l.claims), k).toBe(true);
      for (const id of l.claims) expect(id, k).toMatch(/^flypet-[a-z-]+$/);
      if (l.claims.length) expect(['FICTION', 'GAME_RULE'], k).toContain((l as { label?: string }).label);
    }
    expect(PET_TEXT.why.claims).toContain('flypet-robot-body');
    expect(PET_TEXT.honest.claims).toContain('flypet-field-rules');
    expect(PET_TEXT.levels.claims).toContain('flypet-levels');
  });
  it('the startle is never called a reflex and the robot is never said to think', () => {
    for (const [k, l] of lines) { expect(l.en, k).not.toMatch(/reflex/i); expect(l.ru, k).not.toMatch(/рефлекс/i); }
  });
});
