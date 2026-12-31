// 🌋❄️ Pack rules, tick by tick on a small fake world (no server, no clock): the frozen lake, the Invisibility Cloak,
// the crater's edge, who the pack hunts, and how a partly killed pack fills up again.
import { describe, expect, it } from 'vitest';
import { ICE, TICK_HZ, VOLCANO } from '../../shared/config';
import { PACK_ALERT, type DangerZone } from '../../shared/danger';
import { BotKind, LifeState } from '../../shared/protocol';
import { heightAt, isIce } from '../../shared/terrain';
import { isSpawnable } from '../../shared/world';
import { aroundCrater, botsMethods, CRATER_R } from '../../server/world/bots';
import { dangerMethods } from '../../server/world/danger';

type P = { x: number; z: number };
function fake(zone: DangerZone, home: P, kinds: BotKind[]) {
  const w: any = { time: 100, night: false, players: new Map(), items: new Map(), bots: [], packs: [], nextBotId: 1, broadcast() {}, send() {}, hurt() {}, answeringCall: () => false, ...botsMethods, ...dangerMethods };
  const pack: any = { id: 1, zone, ...home, members: [], alertUntil: 0, target: 0, respawnAt: 0 };
  kinds.forEach((k, i) => { const b = w.addBot(k, home.x, home.z); Object.assign(b, { zone, pack: 1, leader: i === 0 }); pack.members.push(b); });
  w.packs.push(pack);
  const player = (id: number, at: P) => { const p = { id, ...at, life: LifeState.Alive, cloakUntil: 0, studying: false, profile: { name: `P${id}`, mission: { i: 40, p: 0 } } }; w.players.set(id, p); return p; };
  const run = (secs: number, each?: () => void) => { for (let i = 0; i < secs * TICK_HZ; i++) { w.time += 1 / TICK_HZ; each?.(); w.tickBots(); } };
  return { w, pack, player, run };
}
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.z - b.z);
/** Dry spots of a zone, and a place `r` m away that passes the test on the whole way there. */
function* spots(zone: P & { r: number }) { for (let x = zone.x - zone.r; x < zone.x + zone.r; x += 2) for (let z = zone.z - zone.r; z < zone.z + zone.r; z += 2) if (isSpawnable(x, z)) yield { x, z }; }
const around = (c: P, r: number) => Array.from({ length: 16 }, (_, i) => ({ x: c.x + Math.cos(i * 0.4) * r, z: c.z + Math.sin(i * 0.4) * r }));
const line = (a: P, b: P) => Array.from({ length: 41 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / 40, z: a.z + ((b.z - a.z) * i) / 40 }));

describe('danger-zone packs', () => {
  it('an ice pack walks onto the frozen lake, but never into the sea', () => {
    let found: [P, P] | undefined;
    for (const h of spots(ICE)) for (let a = 0; !found && a < 6.28; a += 0.4) {
      const t = { x: h.x + Math.cos(a) * 18, z: h.z + Math.sin(a) * 18 };
      if (around(t, 4).every(q => isIce(q.x, q.z) && heightAt(q.x, q.z) < 0.25) && line(h, t).every(q => heightAt(q.x, q.z) > 0.12 && (heightAt(q.x, q.z) > 0.35 || isIce(q.x, q.z)))) found = [h, t];
    }
    expect(found).toBeTruthy();
    const { w, player, run } = fake('ice', found![0], [BotKind.Gloop]);
    const p = player(1, found![1]);
    let low = 9; run(12, () => { low = Math.min(low, heightAt(w.bots[0].x, w.bots[0].z)); });
    expect(dist(w.bots[0], p)).toBeLessThan(3);
    expect(low).toBeGreaterThan(0.1);
  });

  it('the Invisibility Cloak ends the hunt; another player in sight may be hunted', () => {
    const home = [...spots(ICE)][0], { w, pack, player, run } = fake('ice', home, [BotKind.Yeti, BotKind.Gloop]);
    const p = player(1, { x: home.x + 5, z: home.z });
    run(0.2); expect(pack.alertUntil).toBeGreaterThan(w.time); expect(pack.target).toBe(1);
    p.cloakUntil = w.time + 5; run(0.1);
    expect(pack.alertUntil).toBe(0);
    player(2, { x: home.x - 6, z: home.z }); run(0.2);
    expect(pack.target).toBe(2); expect(pack.alertUntil).toBeGreaterThan(w.time);
  });

  it('a hunting pack turns to a player who is much nearer than its target, not to one a little nearer', () => {
    const home = [...spots(VOLCANO)][0], { w, pack, player } = fake('volcano', home, [BotKind.Ember]), b = w.bots[0];
    player(1, { x: b.x + 30, z: b.z }); const near = player(2, { x: b.x + 20, z: b.z });
    pack.target = 1; pack.alertUntil = w.time + PACK_ALERT;
    w.alertPack(b, near); expect(pack.target).toBe(1);
    near.x = b.x + 1; w.alertPack(b, near); expect(pack.target).toBe(2);
  });

  it('a monster at the crater walks round it to a player on the other side', () => {
    const { w, pack, player, run } = fake('volcano', { x: VOLCANO.x + 25, z: VOLCANO.z }, [BotKind.Ember]), b = w.bots[0];
    b.x = VOLCANO.x + CRATER_R + 0.5; b.z = VOLCANO.z;
    const p = player(1, { x: VOLCANO.x - 15, z: VOLCANO.z });
    pack.target = 1; let min = 99;
    run(10, () => { pack.alertUntil = w.time + PACK_ALERT; min = Math.min(min, dist(b, VOLCANO)); });
    expect(dist(b, p)).toBeLessThan(4);
    expect(min).toBeGreaterThanOrEqual(CRATER_R);
    const [x, z] = aroundCrater(VOLCANO.x + CRATER_R, VOLCANO.z, VOLCANO.x, VOLCANO.z + 40, 1); // the shorter way: towards +z
    expect(z).toBeGreaterThan(VOLCANO.z + 0.9); expect(Math.hypot(x - VOLCANO.x, z - VOLCANO.z)).toBeGreaterThan(CRATER_R);
  });

  it('a killed leader comes back after quiet minutes, not while a player is near', () => {
    const home = [...spots(ICE)][0], { w, pack, player } = fake('ice', home, [BotKind.Yeti, BotKind.Gloop, BotKind.Gloop]);
    const yeti = pack.members[0], p = player(1, { x: home.x + 40, z: home.z });
    yeti.alive = false; yeti.respawnAt = Infinity;
    const quiet = (secs: number) => { for (let i = 0; i < secs; i++) { w.time++; w.tickPacks([p]); } };
    quiet(400); expect(yeti.alive).toBe(false);
    p.x = home.x + 300; quiet(100); expect(yeti.alive).toBe(false);
    quiet(100); expect(yeti.alive).toBe(true); expect(yeti.hp).toBe(yeti.maxHp);
  });
});
