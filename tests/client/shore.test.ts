// 🐚 Tide Shore on the client (docs/specs/glowside.md, slice 1), without a browser: the animals of ONE client are driven by its
// own player only (criterion 5), what counts as found, and how `shore` messages are sent (at most 2 a second, again until
// `you.shore` confirms). The switch is on for this whole file (it is read once when shared/shore.ts loads).
import { describe, expect, it, vi } from 'vitest';

vi.hoisted(() => { process.env.LEO_NEW_LANDS = '1'; });

import * as THREE from 'three';
import {
  SEND_GAP, RESEND_AFTER, SEND_TRIES, FOOT_SECS, FOOT_STEP, POOL_NEAR, ShoreBrain, ShoreOutbox, applyShoreMood, shoreGround, shoreHas, shoreMapColor, shoreMood, type ShoreMe,
} from '../../client/src/shore';
import {
  NEW_LANDS, POOL_WATER, SEA_ARCH, SHORE_ANIMALS, SHORE_CHEST, SHORE_CREATURES, SHORE_PER_SEC, SHORE_POOLS, SHORE_REACH, SHORE_SHELLS, SHELL_WALKERS, TIDE,
  WALKER_FEAR, WALKER_OUT, WALKER_PEEK, emptyShore, shoreSpot, type ShoreView,
} from '../../shared/shore';
import { heightAt } from '../../shared/terrain';

const DT = 0.05;
const view = (p: Partial<ShoreView> = {}): ShoreView => ({ ...emptyShore(), visited: true, ...p });
const at = (x: number, z: number, speed = 0): ShoreMe => ({ x, z, speed, grounded: true });
/** run the brain for `secs` with the player at one place */
function run(b: ShoreBrain, secs: number, me: ShoreMe, v: ShoreView | null = view()) {
  const found: string[] = [];
  for (let k = 0; k < Math.round(secs / DT); k++) { b.step(DT, me, v); for (const e of b.events) found.push(`${e.kind}:${e.i}`); }
  return found;
}
const first = (kind: string) => SHORE_CREATURES.findIndex(c => c.kind === kind);

describe('criterion 5: the side-walker answers the LOCAL player only', () => {
  const ci = first('sidewalker'), c = SHORE_CREATURES[ci];
  const near = { x: c.x + 2.5, z: c.z }; // inside its 5 m

  it('the switch is on here, and every animal has a state on this client', () => {
    expect(NEW_LANDS).toBe(true);
    const b = new ShoreBrain();
    expect(b.walkers.size).toBe(SHORE_CREATURES.filter(x => x.kind === 'sidewalker').length);
    expect(b.flowers.size).toBe(SHORE_CREATURES.filter(x => x.kind === 'poolflower').length);
    expect(b.shellWalkers.size).toBe(SHELL_WALKERS.length);
  });

  it('hides in under 1.5 s from the local player moving within 5 m', () => {
    const b = new ShoreBrain();
    expect(Math.hypot(near.x - c.x, near.z - c.z)).toBeLessThan(WALKER_FEAR);
    run(b, 1.45, at(near.x, near.z, 4));
    expect(b.walkers.get(ci)!.mode).toBe('hidden');
  });

  it('peeks 1.5 s and is fully out 4 s after that player stops', () => {
    const b = new ShoreBrain();
    run(b, 2, at(near.x, near.z, 4));
    run(b, WALKER_PEEK - 0.1, at(near.x, near.z));
    expect(b.walkers.get(ci)!.mode).toBe('hidden');
    run(b, 0.1, at(near.x, near.z));
    expect(b.walkers.get(ci)!.mode).toBe('peek');
    run(b, WALKER_OUT - WALKER_PEEK - 0.1, at(near.x, near.z));
    expect(b.walkers.get(ci)!.mode).toBe('peek');
    run(b, 0.1, at(near.x, near.z));
    expect(b.walkers.get(ci)!.mode).toBe('out');
  });

  it('a second, running player does not reset it: only the local player goes into the brain', () => {
    // two clients look at the same side-walker: on Anna's the local player stands still, on Ben's the local player runs past it
    const anna = new ShoreBrain(), ben = new ShoreBrain();
    run(anna, 2, at(near.x, near.z, 4)); run(ben, 2, at(near.x, near.z, 4)); // both scared it on their own screens
    const modes: string[] = [];
    for (let k = 0; k < Math.round(WALKER_OUT / DT); k++) {
      anna.step(DT, at(near.x, near.z), view());                                      // Anna waits
      ben.step(DT, at(c.x + Math.cos(k * 0.2) * 2, c.z + Math.sin(k * 0.2) * 2, 6), view()); // Ben runs circles around the same animal
      modes.push(anna.walkers.get(ci)!.mode);
    }
    expect(modes.at(-1)).toBe('out');           // out for Anna, on time
    expect(modes.indexOf('peek')).toBe(Math.round(WALKER_PEEK / DT) - 1);
    expect(ben.walkers.get(ci)!.mode).toBe('hidden'); // still hiding for Ben
    // the step takes ONE player: there is no way to hand it anybody else
    expect(ShoreBrain.prototype.step.length).toBe(3);
  });

  it('a local player who runs far away, or stands still close by, never scares it', () => {
    const b = new ShoreBrain();
    run(b, 3, at(c.x + WALKER_FEAR + 1.5, c.z, 8)); // the animal paces up to 1.2 m: still more than 5 m away
    expect(b.walkers.get(ci)!.mode).toBe('out');
    run(b, 3, at(near.x, near.z, 0));
    expect(b.walkers.get(ci)!.mode).toBe('out');
  });
});

describe('seen and found on this client', () => {
  it('standing still 2 s near a rock hat at the water: the animal and its pool are found, once', () => {
    const b = new ShoreBrain(), ci = first('rockhat'), c = SHORE_CREATURES[ci], p = SHORE_POOLS[c.pool];
    const d = Math.hypot(c.x - p.x, c.z - p.z), me = at(c.x + ((p.x - c.x) / d) * 1.5, c.z + ((p.z - c.z) / d) * 1.5); // 1.5 m from the hat, on the pool side
    expect(Math.hypot(me.x - p.x, me.z - p.z)).toBeLessThan(POOL_NEAR);
    expect(run(b, 1.9, me)).toEqual([]);
    expect(run(b, 0.2, me).sort()).toEqual([`pool:${c.pool}`, `seen:${SHORE_ANIMALS.indexOf('rockhat')}`].sort());
    expect(run(b, 3, me)).toEqual([]); // not again
    expect(b.has('pool', c.pool)).toBe(true); expect(b.has('seen', SHORE_ANIMALS.indexOf('rockhat'))).toBe(true);
    // the server would accept both from here
    expect(Math.hypot(me.x - shoreSpot('pool', c.pool)!.x, me.z - shoreSpot('pool', c.pool)!.z)).toBeLessThan(SHORE_REACH);
  });

  it('walking past does not count; an animal that hides cannot be seen', () => {
    const b = new ShoreBrain(), ci = first('rockhat'), c = SHORE_CREATURES[ci];
    expect(run(b, 4, at(c.x + 1, c.z, 3)).filter(e => e.startsWith('seen'))).toEqual([]);
    const wi = first('sidewalker'), w = SHORE_CREATURES[wi], b2 = new ShoreBrain();
    run(b2, 2, at(w.x + 2, w.z, 4)); // scared
    expect(run(b2, 3.5, at(w.x + 2, w.z)).filter(e => e.startsWith('seen'))).toEqual([]); // hidden, then peeking: not yet
    expect(run(b2, 3, at(w.x + 2, w.z))).toContain(`seen:${SHORE_ANIMALS.indexOf('sidewalker')}`); // out, then 2 s of looking
  });

  it('a pool whose side-walker was seen from the sand is credited when the player comes to the water', () => {
    const wi = first('sidewalker'), w = SHORE_CREATURES[wi], p = SHORE_POOLS[w.pool], b = new ShoreBrain();
    expect(Math.hypot(w.x - p.x, w.z - p.z)).toBeGreaterThan(SHORE_REACH + 3); // too far from the middle for the server
    const got = run(b, 2.5, at(w.x, w.z));
    expect(got).toContain(`seen:${SHORE_ANIMALS.indexOf('sidewalker')}`);
    expect(got).not.toContain(`pool:${w.pool}`);
    expect(run(b, 0.1, at(p.x + POOL_NEAR - 0.1, p.z, 3))).toContain(`pool:${w.pool}`);
  });

  it('pool flower: closes while the local player stands in its pool, so it is seen from the edge only', () => {
    const fi = SHORE_CREATURES.findIndex(c => c.kind === 'poolflower' && Math.hypot(c.x - SHORE_POOLS[c.pool].x, c.z - SHORE_POOLS[c.pool].z) > 3), f = SHORE_CREATURES[fi], p = SHORE_POOLS[f.pool];
    const d = Math.hypot(f.x - p.x, f.z - p.z), ux = (f.x - p.x) / d, uz = (f.z - p.z) / d, b = new ShoreBrain();
    run(b, 1, at(p.x + ux * 2, p.z + uz * 2)); // in the water
    expect(b.inPool).toBe(f.pool); expect(b.flowers.get(fi)!.open).toBe(0);
    const edge = at(p.x + ux * (POOL_WATER + 0.2), p.z + uz * (POOL_WATER + 0.2));
    expect(run(b, 5.9, edge).filter(e => e.startsWith('seen'))).toEqual([]); // 6 s closed (a game rule)
    expect(run(b, 4, edge)).toContain(`seen:${SHORE_ANIMALS.indexOf('poolflower')}`);
  });

  it('a shell is picked up by walking to it; a found shell is not found again', () => {
    const b = new ShoreBrain(), s = SHORE_SHELLS[0];
    expect(run(b, 0.1, at(s.x + 3, s.z, 4))).toEqual([]);
    expect(run(b, 0.1, at(s.x + 1, s.z, 4))).toEqual(['shell:0']);
    expect(run(new ShoreBrain(), 0.1, at(s.x + 1, s.z, 4), view({ shells: [0] }))).toEqual([]); // the server already has it
  });

  it('shell-walker: it walks off when the player runs up, and is found when the player stands still at its place', () => {
    const i = SHELL_WALKERS[0], s = SHORE_SHELLS[i], ci = SHORE_CREATURES.findIndex(c => c.shell === i), b = new ShoreBrain();
    expect(run(b, 1, at(s.x + 1.5, s.z, 4))).toEqual([]);
    expect(b.shellWalkers.get(ci)!.off).toBeGreaterThan(0.9);
    expect(Math.hypot(b.posOf(ci).x - s.x, b.posOf(ci).z - s.z)).toBeGreaterThan(0.9);
    const got = run(b, 6, at(s.x + 1.5, s.z));
    expect(got).toContain(`shell:${i}`); expect(got).toContain(`seen:${SHORE_ANIMALS.indexOf('shellwalker')}`);
    expect(b.shellWalkers.get(ci)!.off).toBe(0);
  });

  it('the arch echoes each time the player walks in under it and is found once; the chest opens from close by', () => {
    const b = new ShoreBrain();
    let echoes = 0;
    const walk = (x: number, z: number) => { b.step(DT, at(x, z, 3), view()); if (b.archEnter) echoes++; return b.events.map(e => e.kind); };
    expect(walk(SEA_ARCH.x + 8, SEA_ARCH.z)).toEqual([]);
    expect(walk(SEA_ARCH.x + 1, SEA_ARCH.z)).toEqual(['arch']);
    walk(SEA_ARCH.x, SEA_ARCH.z); expect(echoes).toBe(1);
    walk(SEA_ARCH.x + 8, SEA_ARCH.z); expect(walk(SEA_ARCH.x + 1, SEA_ARCH.z)).toEqual([]); expect(echoes).toBe(2);
    expect(walk(SHORE_CHEST.x + 1, SHORE_CHEST.z)).toContain('chest');
  });

  it('far from the island nothing runs and nothing is found', () => {
    const b = new ShoreBrain();
    expect(run(b, 3, at(0, 0, 5))).toEqual([]);
    expect(b.near).toBe(false); expect(b.footprints).toEqual([]);
  });
});

describe('`shore` messages: at most 2 a second, again until you.shore confirms', () => {
  it('one message per SEND_GAP, the oldest first, each again after RESEND_AFTER', () => {
    const o = new ShoreOutbox(), v = view();
    expect(SEND_GAP).toBeGreaterThan(1 / SHORE_PER_SEC);
    o.add('pool', 2); o.add('seen', 1); o.add('pool', 2);
    expect(o.size).toBe(2);
    expect(o.next(10, v)).toEqual({ t: 'shore', kind: 'pool', i: 2 });
    expect(o.next(10.3, v)).toBeNull(); // too soon after the last one
    expect(o.next(10 + SEND_GAP, v)).toEqual({ t: 'shore', kind: 'seen', i: 1 });
    expect(o.next(10 + SEND_GAP * 2, v)).toBeNull(); // both wait for an answer
    expect(o.next(10 + RESEND_AFTER, v)).toEqual({ t: 'shore', kind: 'pool', i: 2 }); // no answer: again
    // the server confirms the pool: it is dropped; the animal is sent again until it is confirmed too
    const v2 = view({ pools: [2] });
    expect(o.next(10 + SEND_GAP + RESEND_AFTER, v2)).toEqual({ t: 'shore', kind: 'seen', i: 1 });
    expect(o.size).toBe(1);
    expect(o.next(99, view({ pools: [2], seen: [SHORE_ANIMALS[1]] }))).toBeNull();
    expect(o.size).toBe(0);
  });

  it('never more than 2 a second, however many things wait', () => {
    const o = new ShoreOutbox(), v = view();
    for (let i = 0; i < 12; i++) o.add('shell', i);
    const sent: number[] = [];
    for (let k = 0; k < 600; k++) if (o.next(k / 60, v)) sent.push(k / 60); // 10 s at 60 frames a second, the server never answers
    for (let k = 0; k + 2 < sent.length; k++) expect(sent[k + 2] - sent[k]).toBeGreaterThan(1); // any 3 messages take more than a second
    expect(sent.length).toBeGreaterThan(12); // and they keep going
  });

  it('a find the server never takes is sent SEND_TRIES times, then given up', () => {
    const o = new ShoreOutbox(), v = view();
    o.add('shell', 3);
    const sent: number[] = [], dropped: unknown[] = [];
    for (let k = 0; k < 60 * 30; k++) { if (o.next(k / 60, v)) sent.push(k / 60); dropped.push(...o.dropped); } // 30 s, no answer
    expect(SEND_TRIES).toBe(4);
    expect(sent.length).toBe(SEND_TRIES);
    expect(dropped).toEqual([{ kind: 'shell', i: 3 }]);
    expect(o.size).toBe(0);
    // it was given up only after the last send had its RESEND_AFTER seconds to be answered
    const o2 = new ShoreOutbox(); o2.add('pool', 1);
    let t = 0;
    for (let n = 0; n < SEND_TRIES; n++) { expect(o2.next(t, v)).toEqual({ t: 'shore', kind: 'pool', i: 1 }); t += RESEND_AFTER; }
    expect(o2.next(t - 0.2, v)).toBeNull(); expect(o2.size).toBe(1);
    expect(o2.next(t - 0.1, view({ pools: [1] }))).toBeNull(); // the answer came in time: confirmed, not given up
    expect(o2.dropped).toEqual([]); expect(o2.size).toBe(0);
  });

  it('a shell picked up while running away: the server says nothing, so the shell (and its sparkle) comes back', () => {
    const b = new ShoreBrain(), s = SHORE_SHELLS[3], far = at(s.x + 30, s.z, 6);
    run(b, 0.1, at(s.x + 1, s.z, 6));
    expect(b.has('shell', 3)).toBe(true); // shown as found at once
    let sent = 0;
    for (let k = 0; k < Math.round((SEND_TRIES + 1) * RESEND_AFTER / DT) + 2; k++) { b.step(DT, far, view()); if (b.toSend()) sent++; }
    expect(sent).toBe(SEND_TRIES);
    expect(b.outbox.size).toBe(0);
    expect(b.has('shell', 3)).toBe(false); // back on the sand
    for (let k = 0; k < 200; k++) { b.step(DT, far, view()); expect(b.toSend()).toBeNull(); } // and nothing is sent any more
    // the child comes back: found again, sent again, and this time the server has it
    expect(run(b, 0.1, at(s.x + 1, s.z, 0))).toEqual(['shell:3']);
    expect(b.toSend()).toEqual({ t: 'shore', kind: 'shell', i: 3 });
    run(b, 0.1, at(s.x + 1, s.z, 0), view({ shells: [3] }));
    expect(b.toSend()).toBeNull(); expect(b.has('shell', 3)).toBe(true);
  });

  it('an animal the server did not take has to be looked at again', () => {
    const b = new ShoreBrain(), hi = first('rockhat'), h = SHORE_CREATURES[hi], ai = SHORE_ANIMALS.indexOf('rockhat');
    const found = run(b, 8, at(h.x + 1, h.z, 0));
    expect(found).toContain(`seen:${ai}`);
    const far = at(h.x + 60, h.z, 0);
    for (let k = 0; k < 400 && b.has('seen', ai); k++) { b.step(DT, far, view()); b.toSend(); }
    expect(b.has('seen', ai)).toBe(false);
    expect(b.looking[hi]).toBe(0);
    expect(run(b, 0.2, at(h.x + 1, h.z, 0))).not.toContain(`seen:${ai}`); // not at once: a real look again
  });

  it('the brain sends what it found and stops when the server has it', () => {
    const b = new ShoreBrain(), s = SHORE_SHELLS[3];
    run(b, 0.1, at(s.x + 1, s.z, 4));
    expect(b.toSend()).toEqual({ t: 'shore', kind: 'shell', i: 3 });
    expect(b.toSend()).toBeNull();
    run(b, RESEND_AFTER, at(s.x + 1, s.z, 4));
    expect(b.toSend()).toEqual({ t: 'shore', kind: 'shell', i: 3 });
    run(b, RESEND_AFTER + 0.1, at(s.x + 1, s.z, 4), view({ shells: [3] }));
    expect(b.toSend()).toBeNull(); expect(b.outbox.size).toBe(0);
  });

  it('shoreHas reads every kind from the server state', () => {
    const v = view({ pools: [1], shells: [11], seen: ['rockhat'], arch: true });
    expect([shoreHas(v, 'pool', 1), shoreHas(v, 'pool', 0), shoreHas(v, 'shell', 11), shoreHas(v, 'seen', SHORE_ANIMALS.indexOf('rockhat')), shoreHas(v, 'seen', 0), shoreHas(v, 'arch', 0), shoreHas(v, 'chest', 0), shoreHas(undefined, 'arch', 0)])
      .toEqual([true, false, true, true, false, true, false, false]);
  });
});

describe('the land answers', () => {
  /** walk in a straight line on dry sand near the middle of the island */
  const dry = (() => { for (let x = TIDE.x - 20; x < TIDE.x + 20; x += 0.5) if ([0, 2, 4, 6, 8].every(d => { const h = heightAt(x + d, TIDE.z); return h > 0.3 && h < 4; })) return { x, z: TIDE.z }; throw new Error('no dry line'); })();
  const walk = (b: ShoreBrain, metres: number, speed = 4) => { for (let d = 0; d <= metres; d += speed * DT) b.step(DT, at(dry.x + d, dry.z, speed), view()); };

  it('footprints: one about every 0.8 m, left and right, gone after 20 s', () => {
    const b = new ShoreBrain();
    walk(b, 8);
    expect(b.footprints.length).toBeGreaterThanOrEqual(Math.floor(8 / FOOT_STEP) - 1);
    expect(b.footprints.length).toBeLessThanOrEqual(Math.ceil(8 / FOOT_STEP) + 1);
    expect(new Set(b.footprints.map(f => Math.sign(f.z - dry.z))).size).toBe(2); // both feet
    run(b, FOOT_SECS - 1, at(dry.x + 8, dry.z));
    expect(b.footprints.length).toBeGreaterThan(0);
    run(b, 3, at(dry.x + 8, dry.z));
    expect(b.footprints).toEqual([]);
  });

  it('Low graphics: fewer footprints and no ripples (the view sets these two numbers from the preset)', () => {
    const b = new ShoreBrain(); b.maxPrints = 3; b.maxRipples = 0;
    walk(b, 8);
    expect(b.footprints.length).toBe(3);
    const p = SHORE_POOLS[0];
    for (let k = 0; k < 60; k++) b.step(DT, at(p.x + Math.cos(k * 0.1) * 2, p.z + Math.sin(k * 0.1) * 2, 4), view());
    expect(b.ripples).toEqual([]);
  });

  it('ripples while walking in a pool, none while standing still or in the air, and no footprints in the water', () => {
    const b = new ShoreBrain(), p = SHORE_POOLS[0];
    for (let k = 0; k < 60; k++) b.step(DT, at(p.x + Math.cos(k * 0.1) * 2, p.z + Math.sin(k * 0.1) * 2, 4), view());
    expect(b.ripples.length).toBeGreaterThanOrEqual(2);
    expect(b.footprints).toEqual([]);
    run(b, 3, at(p.x + 2, p.z));
    expect(b.ripples).toEqual([]);
    for (let k = 0; k < 60; k++) b.step(DT, { ...at(p.x + Math.cos(k * 0.1) * 2, p.z + Math.sin(k * 0.1) * 2, 4), grounded: false }, view());
    expect(b.ripples).toEqual([]);
  });
});

describe('look helpers', () => {
  it('ground of biome 6: wet sand low down, dark rock on the headland and on steep ground', () => {
    const c = new THREE.Color(), lum = (y: number, slope: number) => { shoreGround(y, slope, 0.5, 0.5, c); return c.r + c.g + c.b; };
    expect(lum(2.5, 0.1)).toBeGreaterThan(lum(0.2, 0.1)); // dry sand is paler than wet sand
    expect(lum(10, 0.1)).toBeLessThan(lum(2.5, 0.1) * 0.5); // the headland is dark rock
    expect(lum(2.5, 1)).toBeLessThan(lum(2.5, 0.1) * 0.5);  // so is a steep side
  });
  it('minimap: only biome 6 above the water gets the shore colours', () => {
    const c = [1, 2, 3];
    expect(shoreMapColor(0, 2, c)).toBe(c); expect(shoreMapColor(6, -1, c)).toBe(c);
    expect(shoreMapColor(6, 2, c)).not.toBe(c); expect(shoreMapColor(6, -0.2, c)).not.toEqual(shoreMapColor(6, 2, c));
  });
  it('mood: full on the island, nothing on the plaza; it brightens and never darkens', () => {
    expect(shoreMood(TIDE.x, TIDE.z)).toBe(1); expect(shoreMood(0, 0)).toBe(0);
    const fog = new THREE.Fog(0x808080, 1, 100), hemi = new THREE.HemisphereLight(0xffffff, 0x000000, 1);
    applyShoreMood(0, 1, fog, hemi);
    expect([fog.color.getHex(), hemi.intensity]).toEqual([0x808080, 1]); // off the island: untouched
    applyShoreMood(1, 1, fog, hemi);
    expect(hemi.intensity).toBeGreaterThan(1); expect(fog.color.b).toBeGreaterThan(new THREE.Color(0x808080).b);
  });
});
