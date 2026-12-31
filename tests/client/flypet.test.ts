// 🪰 The pet fly on the field (docs/specs/fly-pet.md §6, FC-05..FC-08; safety review S1, S3, S4, S11): the pure pieces.
// Slice 2 (§15.4, §15.7 FS-08..FS-10, gate fixes S14, S15, S17, S19): Careful, Sniff, Tidy, the star, wing tint, the coat.
// Every clock here is fake: the tests step the sim themselves.
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { LAB_DOOR } from '../../shared/config';
import { FLY_CORE, FLY_STAGES, FLY_TRICK_GAP_S, packPet, unpackPet, type FlyPetView, type FlyStage } from '../../shared/flypet';
import { BAND_COLORS, COAT_COLOR, COAT_TRIM, FlyPets, PET, PET_TEXT, TINT_COLORS, camScale, dancePet, followSpot, newPetSim, newPetWorld, screenShare, sendPetHome, shoulderSpot, startlePet, stepPet, trickPet, tuckSpot, type PetOwner, type PetSim, type PetWorld } from '../../client/src/flyPet';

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

  it('FD-01: the Blue dance circles its OWN owner under the blue hoop, never more than about 1 m away, then flies on', () => {
    for (const calm of [false, true]) {
      const s1 = newPetSim(1, 0, owner(), false);
      expect(dancePet(s1)).toBe(false); // level 2 like the Moonwalk
      const s = newPetSim(2, 0, owner(3, -2, 0.6), false);
      run(s, 1);
      expect(dancePet(s)).toBe(true);
      expect(dancePet(s)).toBe(false); expect(trickPet(s)).toBe(false); // one at a time
      let turn = 0, a0 = Math.atan2(s.x - s.o.x, s.z - s.o.z), far = 0, maxStep = 0, x = s.x, z = s.z;
      for (let t = 0; t < PET.trickS; t += DT) {
        stepPet(s, DT, t, calm);
        const a = Math.atan2(s.x - s.o.x, s.z - s.o.z); turn += Math.atan2(Math.sin(a - a0), Math.cos(a - a0)); a0 = a;
        far = Math.max(far, Math.hypot(s.x - s.o.x, s.z - s.o.z)); maxStep = Math.max(maxStep, Math.hypot(s.x - x, s.z - z)); x = s.x; z = s.z;
      }
      expect(far).toBeLessThan(1.1);
      expect(maxStep / DT).toBeLessThan(calm ? 5 : 8); // a glide, no jumps
      expect(Math.abs(turn) / (Math.PI * 2)).toBeGreaterThan(calm ? 0.85 : 1.7);
      run(s, 1);
      expect(s.trickT).toBe(0);
      expect(dist(s, followSpot(s.o, P3()))).toBeLessThan(0.15);
      expect(trickPet(s)).toBe(true); expect(s.dance).toBe(false); // the next trick is the Moonwalk again
    }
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

/** a pet out with these later lessons done (and any look) as PlayerSnap[16] */
const packed = (extra: FlyStage[], look: Partial<FlyPetView> = {}) => packPet({ stages: [...FLY_CORE, ...extra], released: true, out: true, level: 2, practice: 0, band: 0, tint: 0, shell: 0, ...look });
/** the world a sim may read: monsters at these [x, z] places, the 🎯 marker (or none), the camera behind the owner */
function world(monsters: [number, number][] = [], obj?: [number, number]): PetWorld {
  const w = newPetWorld(8);
  monsters.forEach(([x, z], i) => { w.mx[i] = x; w.mz[i] = z; });
  w.mn = monsters.length; w.obj = !!obj; w.ox = obj?.[0] ?? 0; w.oz = obj?.[1] ?? 0; w.camX = 0; w.camZ = -6;
  return w;
}
/** step with a world; `each` runs before every step and gets the time and the step number */
function runW(s: PetSim, w: PetWorld, secs: number, each?: (t: number, i: number) => void, t0 = 0) {
  const n = Math.round(secs / DT);
  for (let i = 0; i < n; i++) { each?.(t0 + i * DT, i); stepPet(s, DT, t0 + i * DT, false, w); }
}
const dist = (s: PetSim, p: { x: number; y: number; z: number }) => Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z);
const P3 = () => ({ x: 0, y: 0, z: 0 });

describe('FS-08 field skills: Careful, Sniff, Tidy (fake clock)', () => {
  const careful = (o = owner(0, 0, 0, 3)) => { const s = newPetSim(3, 0, o, false); s.danger = true; return s; };

  it('Careful: a monster 11 m from the OWNER tucks the pet in beside the helmet within 0.5 s, eased over at least 0.3 s (S15)', () => {
    const s = careful(), w = world();
    runW(s, w, 2);
    expect(s.tucked).toBe(false); expect(s.tuck).toBe(0);
    const from = { x: s.x, y: s.y, z: s.z }, to = tuckSpot(s.o, 1, P3()), far = dist(s, to);
    expect(far).toBeGreaterThan(0.3);
    w.mx[0] = 11; w.mz[0] = 0; w.mn = 1;
    let maxStep = 0, px = s.x, py = s.y, pz = s.z;
    runW(s, w, 0.3 - DT, () => { maxStep = Math.max(maxStep, Math.hypot(s.x - px, s.y - py, s.z - pz)); px = s.x; py = s.y; pz = s.z; });
    expect(s.tucked).toBe(true);
    expect(s.tuck).toBeLessThan(1); // just under 0.3 s: still on its way (the ease is never shorter than 0.3 s)
    expect(dist(s, to)).toBeGreaterThan(0.05);
    expect(dist(s, from)).toBeGreaterThan(0.05); // and it did start moving
    runW(s, w, 0.2 + DT, () => { maxStep = Math.max(maxStep, Math.hypot(s.x - px, s.y - py, s.z - pz)); px = s.x; py = s.y; pz = s.z; });
    expect(s.tuck).toBe(1);
    expect(dist(s, to)).toBeLessThan(0.12); // 0.5 s after the monster came: it is there
    expect(maxStep / DT).toBeLessThan(4); // a glide, not a jump (m/s)
    expect(PET.tuckS).toBeGreaterThanOrEqual(0.3); expect(PET.tuckS).toBeLessThanOrEqual(0.5);
    expect(s.fold).toBeGreaterThan(0.5); // wings folded while tucked
    // a monster 12.5 m away never starts a tuck
    const s2 = careful(), w2 = world([[12.5, 0]]);
    runW(s2, w2, 5);
    expect(s2.tucked).toBe(false); expect(s2.tuck).toBe(0);
    // the distance is measured from the owner, not from the pet; no lesson -> no skill
    const s3 = newPetSim(3, 0, owner(0, 0, 0, 3), false), w3 = world([[5, 0]]);
    runW(s3, w3, 3);
    expect(s3.tucked).toBe(false);
  });

  it('S15: the tuck place is beside the helmet and down, never behind the owner (where the camera is), on the side away from the camera', () => {
    for (const yaw of [0, 1.1, -2.4, Math.PI]) {
      const o = owner(3, -4, yaw), fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (const side of [1, -1]) {
        const p = tuckSpot(o, side, P3());
        const along = (p.x - o.x) * fx + (p.z - o.z) * fz, across = (p.x - o.x) * fz - (p.z - o.z) * fx;
        expect(along).toBeGreaterThanOrEqual(0); // never behind the player = never between the player and a camera behind them
        expect(across * side).toBeGreaterThan(0.3); expect(Math.abs(across)).toBeLessThan(0.7); // beside the helmet
        expect(p.y - o.y).toBeLessThan(PET.shoulder.y); // lower than the shoulder perch
        expect(p.y - o.y).toBeGreaterThan(1);
      }
    }
    // a camera on the owner's right -> the pet tucks in on the left; behind or on the left -> on the right
    for (const [camX, camZ, side] of [[6, 0, -1], [-6, 0, 1], [0, -6, 1], [4, -4, -1]] as const) {
      const s = careful(), w = world([[8, 0]]);
      w.camX = camX; w.camZ = camZ;
      runW(s, w, 1);
      expect(s.tucked).toBe(true); expect(s.tuckSide).toBe(side);
      const cam = Math.hypot(s.x - camX, s.z - camZ), own = Math.hypot(camX, camZ);
      if (side === -1) expect(cam).toBeGreaterThan(own); // further from the camera than the owner is
      // S3 still holds here: whatever the camera does, the pet is at most ~10 % of the screen
      for (let d = 0.05; d < 3; d += 0.05) expect(screenShare(d, camScale(d))).toBeLessThanOrEqual(0.1);
    }
  });

  it('Careful: it stays until 3 s after no monster is within 14 m, then glides back', () => {
    const s = careful(), w = world([[11, 0]]);
    runW(s, w, 1);
    expect(s.tucked).toBe(true);
    w.mx[0] = 13; // left 12 m but still inside 14 m: stays, however long
    runW(s, w, 6);
    expect(s.tucked).toBe(true); expect(s.tuck).toBe(1);
    w.mx[0] = 14.5; // gone
    runW(s, w, 2.9);
    expect(s.tucked).toBe(true);
    w.mx[0] = 13.5; runW(s, w, 0.1); w.mx[0] = 14.5; // came back for a moment: the 3 s start again
    runW(s, w, 2.9);
    expect(s.tucked).toBe(true);
    runW(s, w, 0.2);
    expect(s.tucked).toBe(false);
    expect(s.tuck).toBeGreaterThan(0); // the way back is eased too
    runW(s, w, 1.5);
    expect(s.tuck).toBe(0);
    expect(dist(s, followSpot(s.o, P3()))).toBeLessThan(0.15);
    // no monsters at all (the list is empty) -> also back after 3 s
    const s2 = careful(), w2 = world([[3, 3]]);
    runW(s2, w2, 1); w2.mn = 0; runW(s2, w2, 3.1);
    expect(s2.tucked).toBe(false);
  });

  it('S15: at most one tuck per 3 s, whatever the monsters do (no flip-flop)', () => {
    const s = careful(), w = world([[11, 0]]);
    const starts: number[] = [];
    let was = false;
    // the worst case: a monster that jumps between 11 m and 40 m on every frame, then every 0.5 s, then every 3.1 s
    const SECS = 120;
    runW(s, w, SECS, (t, i) => {
      const flip = t < 40 ? i % 2 === 0 : t < 80 ? Math.floor(t / 0.5) % 2 === 0 : Math.floor(t / 3.1) % 2 === 0;
      w.mx[0] = flip ? 11 : 40;
      if (s.tucked && !was) starts.push(t);
      was = s.tucked;
    });
    expect(starts.length).toBeGreaterThan(1);
    for (let i = 1; i < starts.length; i++) expect(starts[i] - starts[i - 1]).toBeGreaterThanOrEqual(3 - 1e-6);
    expect(PET.tuckGapS).toBeGreaterThanOrEqual(3);
    expect(PET.carefulOut).toBeGreaterThan(PET.carefulIn);
    // right after it came back out, a monster cannot pull it in again before the gap is over
    const q = careful(), wq = world([[11, 0]]);
    stepPet(q, DT, 0, false, wq);
    expect(q.tucked).toBe(true);
    q.tucked = false; // (as if it had just come back)
    stepPet(q, DT, 0, false, wq);
    expect(q.tucked).toBe(false);
  });

  it('Careful replaces Startle while tucked: no hop, no "!" shape; a pet without the lesson still hops', () => {
    const s = careful(), w = world([[11, 0]]);
    runW(s, w, 1);
    expect(startlePet(s)).toBe(false);
    let hop = 0;
    runW(s, w, 2, () => { startlePet(s); hop = Math.max(hop, s.hopY, s.startleT); });
    expect(hop).toBe(0);
    // a hop that had already begun ends when the tuck begins
    const h = careful(), wh = world();
    runW(h, wh, 1);
    expect(startlePet(h)).toBe(true);
    wh.mx[0] = 5; wh.mn = 1; runW(h, wh, 0.1);
    expect(h.tucked).toBe(true); expect(h.startleT).toBe(0); expect(h.hopY).toBe(0);
    const plain = newPetSim(1, 0, owner(), false), wp = world([[11, 0]]);
    runW(plain, wp, 1);
    expect(startlePet(plain)).toBe(true);
    // a tucked pet does not land on the shoulder; when the monsters are gone it does again
    const idle = careful(owner()), wi = world([[6, 0]]);
    runW(idle, wi, 8);
    expect(idle.perched).toBe(false);
    wi.mn = 0; runW(idle, wi, 6);
    expect(idle.perched).toBe(true);
  });

  const noseOff = (s: PetSim, x: number, z: number) => Math.abs(Math.atan2(Math.sin(Math.atan2(x - s.x, z - s.z) - s.yaw), Math.cos(Math.atan2(x - s.x, z - s.z) - s.yaw)));
  const sniffer = (local = true) => { const s = newPetSim(2, 0, owner(0, 0, 0, 0), false); s.sugar = true; s.local = local; return s; };

  it('Sniff (S17): every 20 s MY pet turns its nose to the 🎯 marker for 1.5 s, then back', () => {
    const s = sniffer(), w = world([], [-50, -50]); // the marker is behind and to the left: the owner faces +Z
    let on = 0, starts = 0, was = false;
    runW(s, w, 19.9, () => { if (s.sniffT > 0) on++; });
    expect(on).toBe(0);
    expect(noseOff(s, -50, -50)).toBeGreaterThan(1.5); // it looks where its owner looks
    runW(s, w, 0.9, undefined, 19.9);
    expect(s.sniffT).toBeGreaterThan(0);
    expect(noseOff(s, -50, -50)).toBeLessThan(0.15); // nose on the marker
    runW(s, w, 1.5, undefined, 20.8);
    expect(s.sniffT).toBe(0);
    expect(noseOff(s, -50, -50)).toBeGreaterThan(1.5); // and back
    // over 100 s: one sniff per 20 s, each 1.5 s long
    const q = sniffer();
    runW(q, w, 102, () => { const a = q.sniffT > 0; if (a) on++; if (a && !was) starts++; was = a; });
    expect(starts).toBe(5);
    expect(Math.abs(on * DT - 5 * PET.sniffS)).toBeLessThan(0.2);
  });

  it('Sniff (S17): never for another player\'s pet, never without the lesson, never while the marker is hidden (key O) or not drawn', () => {
    const w = world([], [-50, -50]);
    const other = sniffer(false), noLesson = newPetSim(4, 0, owner(), false);
    noLesson.local = true;
    let on = 0;
    for (const s of [other, noLesson]) runW(s, w, 65, () => { if (s.sniffT > 0) on++; });
    expect(on).toBe(0);
    // hidden marker: nothing, however long; and the pet does not "save up" a sniff for the moment it comes back
    const s = sniffer(), hid = world();
    hid.ox = -50; hid.oz = -50; // (a target exists, but it is not drawn)
    runW(s, hid, 70, () => { if (s.sniffT > 0) on++; });
    expect(on).toBe(0);
    hid.obj = true;
    stepPet(s, DT, 70, false, hid);
    expect(s.sniffT).toBe(0);
    // hidden in the middle of a sniff: it stops at once
    const m = sniffer();
    runW(m, w, 20.5);
    expect(m.sniffT).toBeGreaterThan(0);
    w.obj = false; stepPet(m, DT, 20.5, false, w);
    expect(m.sniffT).toBe(0);
    // no world at all (an old caller): the skill rests
    const n = sniffer();
    for (let t = 0; t < 45; t += DT) { stepPet(n, DT, t); expect(n.sniffT).toBe(0); }
    // through FlyPets: only the pet of `localId` may sniff
    const pets = new FlyPets(null), cam = new THREE.Vector3(0, 3, -6);
    pets.localId = 1;
    pets.sync(1, packed(['sugar']), owner(), false); pets.sync(2, packed(['sugar']), owner(5, 0), false);
    pets.world.obj = true; pets.world.ox = -50; pets.world.oz = -50;
    let mine = 0, theirs = 0;
    for (let t = 0; t < 22; t += DT) { pets.update(t, DT, cam); if (pets.sims.get(1)!.sniffT > 0) mine++; if (pets.sims.get(2)!.sniffT > 0) theirs++; }
    expect(mine).toBeGreaterThan(0); expect(theirs).toBe(0);
    expect(pets.sims.get(1)!.local).toBe(true); expect(pets.sims.get(2)!.local).toBe(false);
  });

  it('Tidy: only while perched on the shoulder, every 8 s the front legs wipe the antennae for 1.2 s (a pose)', () => {
    const s = newPetSim(3, 0, owner(), false), w = world();
    s.groom = true;
    let wiped = 0;
    runW(s, w, 4.5, () => { if (s.wipe > 0 || s.tidyT > 0) wiped++; }); // flying, then landing: nothing
    expect(wiped).toBe(0);
    runW(s, w, 2);
    expect(s.perched).toBe(true);
    let on = 0, starts = 0, was = false, top = 0, lo = 0;
    runW(s, w, 40, () => { const a = s.tidyT > 0; if (a) { on++; expect(s.perched).toBe(true); } if (a && !was) starts++; was = a; top = Math.max(top, s.wipe); lo = Math.min(lo, s.wipe); });
    expect(starts).toBeGreaterThanOrEqual(4); expect(starts).toBeLessThanOrEqual(5); // one per 8 s
    expect(Math.abs(on * DT - starts * PET.tidyS)).toBeLessThan(1.3);
    expect(top).toBeGreaterThan(0.6); expect(top).toBeLessThanOrEqual(1); expect(lo).toBe(0);
    // the owner walks off in the middle of a wipe: the pose ends with the perch
    s.tidyCd = 0; runW(s, w, 0.3);
    expect(s.tidyT).toBeGreaterThan(0);
    s.o.speed = 4; runW(s, w, 1);
    expect(s.perched).toBe(false); expect(s.tidyT).toBe(0); expect(s.wipe).toBe(0);
    // no lesson -> never
    const plain = newPetSim(4, 0, owner(), false);
    runW(plain, w, 30, () => expect(plain.wipe).toBe(0));
    expect(plain.perched).toBe(true);
    // a monster comes: Careful takes the pet off the shoulder, so no wipe while tucked
    const both = newPetSim(3, 0, owner(), false), wb = world();
    both.groom = true; both.danger = true;
    runW(both, wb, 7);
    expect(both.perched).toBe(true);
    wb.mx[0] = 6; wb.mn = 1;
    runW(both, wb, 20, (_t, i) => { if (i > 5) expect(both.wipe).toBe(0); });
  });

  it('going home or being placed anew puts every skill back to rest', () => {
    const s = newPetSim(4, 0, owner(LAB_DOOR.x + 8, LAB_DOOR.z), false), w = world([[LAB_DOOR.x + 10, LAB_DOOR.z]], [0, 0]);
    s.danger = true; s.sugar = true; s.groom = true; s.local = true;
    runW(s, w, 21);
    expect(s.tucked).toBe(true);
    sendPetHome(s);
    expect(s).toMatchObject({ tucked: false, tuck: 0, sniffT: 0, tidyT: 0, wipe: 0 });
    expect(stepPet(s, 0.5, 0, false, w)).toBe(true);
    expect(s.tucked).toBe(false);
  });

  it('no allocation per frame: the step and the draw reuse their objects (and the instance buffers never change)', () => {
    const pets = new FlyPets(null), cam = new THREE.Vector3(0, 3, -6);
    pets.localId = 1;
    for (let i = 1; i <= 12; i++) pets.sync(i, packed(['sugar', 'danger', 'groom', 'brake'], { level: 4, tint: 1 + (i % 3), shell: i % 2, band: i % 4 }), owner(i * 2, 0), false);
    const W = pets.world;
    W.mx[0] = 5; W.mz[0] = 3; W.mn = 1; W.obj = true; W.ox = 80; W.oz = -40;
    const bufs = () => [pets.fx.array, pets.look.array, pets.wings.instanceColor!.array, pets.body.instanceMatrix.array, pets.wings.instanceMatrix.array, W.mx, W.mz, pets.world];
    const sims = [...pets.sims.values()], owners = sims.map(s => s.o), keys = sims.map(s => Object.keys(s).join());
    for (let t = 0; t < 1; t += DT) pets.update(t, DT, cam); // warm up
    const before = bufs();
    const gc = (globalThis as { gc?: () => void }).gc;
    gc?.();
    const heap0 = process.memoryUsage().heapUsed;
    for (let f = 0; f < 6000; f++) {
      const t = 1 + f * DT;
      W.mx[0] = f % 400 < 200 ? 5 : 60;
      for (let i = 1; i <= 12; i++) pets.track(i, i * 2, 2, 0, 0, f % 900 < 600 ? 0 : 4);
      pets.update(t, DT, cam);
    }
    const grown = process.memoryUsage().heapUsed - heap0;
    bufs().forEach((b, i) => expect(b, `buffer ${i}`).toBe(before[i])); // the same objects, never re-made
    [...pets.sims.values()].forEach((s, i) => { expect(s).toBe(sims[i]); expect(s.o).toBe(owners[i]); expect(Object.keys(s).join()).toBe(keys[i]); }); // no field added later
    // 6000 frames x 12 pets: an object per pet per frame would be megabytes; only checked when the heap can be measured cleanly
    if (gc) { gc(); expect(grown).toBeLessThan(2_000_000); }
    // and the code itself: the step function makes no object, array or closure
    const src = fs.readFileSync(path.join(__dirname, '../../client/src/flyPet.ts'), 'utf8');
    const step = src.slice(src.indexOf('export function stepPet('), src.indexOf('/** S3: closer than PET.minCamDist'));
    expect(step.length).toBeGreaterThan(500);
    expect(step).not.toMatch(/\bnew\b|=>|\[\s*\]|\{\s*x:|\.map\(|\.filter\(|\.slice\(|\.\.\./);
    const upd = src.slice(src.indexOf('  update(t: number, dt: number, camera: THREE.Vector3'), src.indexOf('  /** For tests and the perf check. */'));
    expect(upd.length).toBeGreaterThan(500);
    expect(upd).not.toMatch(/\bnew\b|=>|\.map\(|\.filter\(|\.slice\(|\.\.\.|\.clone\(/);
  });
});

describe('pet fly: view (2 draw calls for all pets)', () => {
  const cam = new THREE.Vector3(0, 3, -6);
  it('unpack: PlayerSnap[16] -> the look and the lessons; 0 or missing = no pet; sync puts them on the sim', () => {
    expect(unpackPet(0)).toBeNull(); expect(unpackPet(undefined)).toBeNull();
    expect(unpackPet(packPet({ stages: [], released: true, out: true, level: 2, practice: 1, band: 3, tint: 0, shell: 0 }))).toEqual({ level: 2, band: 3, tint: 0, shell: 0, sugar: false, danger: false, groom: false, brake: false });
    expect(packPet({ stages: [], released: true, out: false, level: 2, practice: 1, band: 3, tint: 0, shell: 0 })).toBe(0);
    const pets = new FlyPets(null);
    pets.sync(5, packed(['danger', 'brake'], { level: 3, band: 1, tint: 2 }), owner(), false);
    expect(pets.sims.get(5)).toMatchObject({ level: 3, band: 1, tint: 2, shell: 0, sugar: false, danger: true, groom: false, brake: true });
    pets.sync(5, packed([...FLY_STAGES.slice(3)], { level: 4, band: 0, tint: 0, shell: 1 }), owner(), false); // the look changed while it is out
    expect(pets.sims.get(5)).toMatchObject({ level: 4, band: 0, tint: 0, shell: 1, sugar: true, danger: true, groom: true, brake: true });
  });

  it('FS-10 / FC-08 re-run: 12 pets at level 4 with every look and skill on are still 2 draw calls, 300 triangles each at most, no texture', () => {
    const scene = new THREE.Scene(), pets = new FlyPets(scene);
    for (let i = 1; i <= 12; i++) pets.sync(i, packed(['sugar', 'danger', 'groom', 'brake'], { level: 4, band: 1 + (i % 3), tint: 1 + (i % 3), shell: 1 }), owner(i, 0), false);
    pets.world.mx[0] = 3; pets.world.mz[0] = 3; pets.world.mn = 1;
    for (let t = 0; t < 1; t += DT) pets.update(t, DT, cam);
    expect(scene.children.length).toBe(2);
    expect(pets.stats()).toMatchObject({ pets: 12, drawn: 12, calls: 2 });
    expect(pets.stats().trisPerPet).toBeLessThanOrEqual(300);
    for (const im of [pets.body, pets.wings]) { const m = im.material as THREE.MeshLambertMaterial; expect(m.map).toBeNull(); expect(m.emissiveMap).toBeNull(); expect(m.alphaMap).toBeNull(); }
    expect((pets.wings.material as THREE.Material).opacity).toBe(0.3); // the tint never touches the wing's alpha
    // the looks really are per-pet instance data: shell + star flags, wing colour = the tint
    const look = pets.look.array, wc = pets.wings.instanceColor!.array;
    for (let i = 0; i < 12; i++) { expect(look[i * 4]).toBe(1); expect(look[i * 4 + 1]).toBe(1); }
    const drawn = new Set<string>();
    for (let i = 0; i < 12; i++) {
      const c = new THREE.Color(wc[i * 18], wc[i * 18 + 1], wc[i * 18 + 2]);
      for (let b = 1; b < 6; b++) expect([wc[(i * 6 + b) * 3], wc[(i * 6 + b) * 3 + 1], wc[(i * 6 + b) * 3 + 2]]).toEqual([c.r, c.g, c.b]); // all six blades alike
      drawn.add(c.getHexString());
    }
    expect([...drawn].sort()).toEqual(TINT_COLORS.slice(1).map(h => new THREE.Color(h).getHexString()).sort());
    // a plain pet: clear (white) wings, no coat, no star
    const plain = new FlyPets(null);
    plain.sync(1, 1, owner(), false); plain.update(0, DT, cam);
    expect([...plain.wings.instanceColor!.array.slice(0, 3)]).toEqual([1, 1, 1]);
    expect([plain.look.array[0], plain.look.array[1], plain.look.array[2]]).toEqual([0, 0, 0]);
    // S19: nothing but the two meshes: no text, sprite or label that could carry a level number next to a player
    const src = fs.readFileSync(path.join(__dirname, '../../client/src/flyPet.ts'), 'utf8');
    expect(src).not.toMatch(/Sprite|CanvasTexture|CSS2D|TextGeometry|createElement/);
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

  it('FD-01 / FD-02: the hoop is only on while dancing (at most one change each way); "other flies: hidden" draws only my own', () => {
    const pets = new FlyPets(null);
    pets.localId = 1;
    pets.sync(1, 2, owner(), false); pets.sync(2, 2, owner(4, 0), false); pets.sync(3, 2, owner(8, 0), false);
    let t = 0; const step = (secs: number, each?: () => void) => { for (const end = t + secs; t < end; t += DT) { pets.update(t, DT, cam); each?.(); } };
    step(1);
    expect(pets.look.array[3]).toBe(0);
    expect(pets.dance(1)).toBe(true); expect(pets.dance(99)).toBe(false);
    let changes = 0, was = 0;
    step(PET.trickS + 1, () => { if (pets.look.array[3] !== was) { changes++; was = pets.look.array[3]; } });
    expect(changes).toBe(2); expect(was).toBe(0);
    pets.hideOthers = true; step(0.1);
    expect(pets.stats()).toMatchObject({ pets: 3, drawn: 1 }); // the others still exist, so showing them again needs no message
    pets.hideOthers = false; step(0.1);
    expect(pets.stats().drawn).toBe(3);
  });

  it('S1 / FS-09: no pet material and no per-pet colour changes brightness more than 3 times a second, with tint, coat, star and every skill on', () => {
    const pets = new FlyPets(null);
    pets.localId = 1;
    // 12 pets, all seven lessons, every tint / coat / band mix
    for (let i = 1; i <= 12; i++) pets.sync(i, packed(['sugar', 'danger', 'groom', 'brake'], { level: 4, band: i % 4, tint: i % 4, shell: i % 2 }), owner(i * 2, 0), false);
    const W = pets.world;
    W.obj = true; W.ox = 60; W.oz = 60;
    const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    const sample = () => {
      const out: number[] = [];
      for (const im of [pets.body, pets.wings]) {
        const m = im.material as THREE.MeshLambertMaterial;
        out.push(lum(m.color), m.opacity, lum(m.emissive) * m.emissiveIntensity, m.visible ? 1 : 0, m.transparent ? 1 : 0);
      }
      const fx = pets.fx.array, look = pets.look.array, wc = pets.wings.instanceColor!.array;
      for (let i = 0; i < 12; i++) out.push(fx[i * 4] * 0.2126 + fx[i * 4 + 1] * 0.7152 + fx[i * 4 + 2] * 0.0722, fx[i * 4 + 3]);
      // slice 2: the coat flag, the star flag (look.z is the Tidy POSE: geometry, not light) and every wing blade's colour
      for (let i = 0; i < 12; i++) out.push(look[i * 4], look[i * 4 + 1]);
      for (let i = 0; i < 12 * 6; i++) out.push(wc[i * 3] * 0.2126 + wc[i * 3 + 1] * 0.7152 + wc[i * 3 + 2] * 0.0722);
      return out;
    };
    const SECS = 45, FPS = 60; // long enough for Sniff (20 s) and Tidy (8 s) to run more than once
    let prev: number[] | null = null;
    const changes: number[][] = []; // per channel: frame numbers where it changed
    for (let f = 0; f < SECS * FPS; f++) {
      const t = f / FPS;
      // the worst case: every pet is asked to startle and to do its trick on EVERY frame, owners start and stop all the time
      // ... and a monster jumps in and out of reach of everybody twice a second (Careful), then leaves them alone to perch and tidy
      const calmPart = t > 20 && t < 40;
      W.mx[0] = 12 + Math.sin(t * 3); W.mz[0] = 0; W.mn = !calmPart && f % 30 < 15 ? 1 : 0;
      for (let i = 1; i <= 12; i++) {
        if (!calmPart) { pets.startle(i); if (f % 7 === 0) pets.trick(i); }
        pets.track(i, i * 2 + (calmPart ? 0 : Math.sin(t * 3)), 2, 0, calmPart ? 0 : t, calmPart ? 0 : f % 90 < 45 ? 5 : 0);
      }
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
    // the coat, the star and the wing tint are STILL: they never change at all while the look stays the same (the star never blinks)
    expect(changes.slice(10 + 24).every(c => !c)).toBe(true);
    // the skills did run in this test (else it proves nothing)
    const sims = [...pets.sims.values()];
    expect(sims.every(s => s.brake && s.danger && s.groom && s.sugar)).toBe(true);
    expect(sims.some(s => s.tuckCd > 0 || s.tucked)).toBe(true);
  });

  it('FS-09: the star is a still shape of the body mesh (no light, no glow), the coat and the tints are plain colours', () => {
    const pets = new FlyPets(null), g = pets.body.geometry, part = g.getAttribute('aPart'), pos = g.getAttribute('position');
    let star = 0, front = 0, shell = 0;
    for (let i = 0; i < part.count; i++) { const p = part.getX(i); if (p === 4) { star++; expect(pos.getY(i)).toBeGreaterThan(0.04); expect(pos.getZ(i)).toBeGreaterThan(0.1); } if (p === 5) front++; if (p === 3) shell++; }
    expect(star / 3).toBe(4); // two triangles, both faces: a six-point star
    expect(front).toBeGreaterThan(0); expect(shell).toBeGreaterThan(0);
    const m = pets.body.material as THREE.MeshLambertMaterial;
    expect(m.emissive.getHex()).toBe(0); expect(m.emissiveIntensity * 0).toBe(0); expect(m.transparent).toBe(false);
    expect(TINT_COLORS.length).toBe(4); expect(new Set(TINT_COLORS).size).toBe(4); expect(TINT_COLORS[0]).toBe(0xffffff);
    expect(COAT_COLOR).toBe(0xffffff);
    // the plain shell is nearly white: the coat shows by its trim (collar and hem), dark against the white, on whole triangles
    let trim = 0;
    for (let i = 0; i < part.count; i += 3) { const n = [0, 1, 2].filter(k => part.getX(i + k) === 3.25).length; expect(n % 3).toBe(0); trim += n / 3; }
    expect(trim).toBeGreaterThan(20); expect(shell / 3).toBeGreaterThan(trim); // still mostly a white coat
    const lum = (h: number) => { const c = new THREE.Color(h); return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
    expect((lum(COAT_COLOR) + 0.05) / (lum(COAT_TRIM) + 0.05)).toBeGreaterThan(4.5);
  });

  it('band colours: 3 colours + 3 practice colours, all different, each with a name', () => {
    expect(BAND_COLORS.length).toBe(7);
    expect(new Set(BAND_COLORS).size).toBe(7);
    BAND_COLORS.forEach((_, b) => expect(PET_TEXT).toHaveProperty(`band${b}`));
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
      // the one science id on the plaza: Sniff's second sentence (spec §15.5 `sniffWhy`); the card itself stays GAME_RULE
      for (const id of l.claims) expect(id, k).toMatch(k === 'sniffWhy' ? /^(flypet-[a-z-]+|neuro-vinegar-attraction-dm5)$/ : /^flypet-[a-z-]+$/);
      if (l.claims.length) expect(['FICTION', 'GAME_RULE'], k).toContain((l as { label?: string }).label);
    }
    expect(PET_TEXT.why.claims).toContain('flypet-robot-body');
    expect(PET_TEXT.honest.claims).toContain('flypet-field-rules');
    expect(PET_TEXT.levels.claims).toContain('flypet-levels');
  });
  it('slice 2 strings: tint names, the coat, and the two skill lines word for word as in spec §15.5', () => {
    for (const k of ['tint', 'tint0', 'tint1', 'tint2', 'tint3', 'shell'] as const) { expect(PET_TEXT[k].en.length).toBeGreaterThan(0); expect(PET_TEXT[k].ru.length).toBeGreaterThan(0); expect(PET_TEXT[k].claims).toEqual([]); }
    expect(new Set(['tint0', 'tint1', 'tint2', 'tint3'].map(k => PET_TEXT[k as 'tint0'].en)).size).toBe(4);
    expect(PET_TEXT.sniffWhy).toEqual({
      en: 'Your robot points to your goal. That is a game rule. Real flies follow smells to food.',
      ru: 'Робот показывает на твою цель. Это правило игры. Настоящие мухи идут на запах к еде.',
      claims: ['flypet-field-rules', 'neuro-vinegar-attraction-dm5'], label: 'GAME_RULE',
    });
    expect(PET_TEXT.carefulWhy).toEqual({
      en: 'Monster near: your robot stays close to your helmet. A game rule.',
      ru: 'Рядом монстр: робот держится поближе к шлему. Это правило игры.',
      claims: ['flypet-field-rules'], label: 'GAME_RULE',
    });
  });
  it('S14 / S19: the dock has no "new" dot, badge, pulse or countdown, and shows no level number, rank or list of other players', () => {
    const tsx = fs.readFileSync(path.join(__dirname, '../../client/src/ui/flypet.tsx'), 'utf8'), css = fs.readFileSync(path.join(__dirname, '../../client/src/ui/flypet.css'), 'utf8');
    const code = tsx.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), style = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(code).not.toMatch(/badge|"dot|'dot|new!|unlocked|countdown|setInterval|setTimeout/i);
    expect(style).not.toMatch(/animation|@keyframes|transition|::after|::before|blink|pulse/i);
    // only MY pet is read (`you.pet`); no board, no other players, and the level is never printed as text
    expect(code).not.toMatch(/board|remotes|players|rank|>\s*\{p\.level\}|\{`[^`]*\$\{p\.level\}/);
    // the new rows: tint needs level 3, the coat level 4, both only while the pet is out; pictures + spoken names, no words on the buttons
    expect(code).toMatch(/lvl3 = p\.out && p\.level >= 3, lvl4 = p\.out && p\.level >= 4/);
    expect(code).toMatch(/tintAllowed\(tint, p\.level\)/); expect(code).toMatch(/shellAllowed\(shell, p\.level\)/);
    expect(code).not.toMatch(/<input|<textarea/);
    for (const l of Object.values(PET_TEXT)) expect(`${l.en} ${l.ru}`).not.toMatch(/level \d|уровень \d|new!|нов(ый|ое|ая)!/i);
  });
  it('the startle is never called a reflex and the robot is never said to think', () => {
    for (const [k, l] of lines) { expect(l.en, k).not.toMatch(/reflex/i); expect(l.ru, k).not.toMatch(/рефлекс/i); }
  });
});
