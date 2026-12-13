// Raids on a real server (frozen at night): rules, building damage, alarms, breaking, repair, the newbie shield.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { camps } from '../../shared/world';
import { Client, sleep, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.75', LEO_SHIELD_DAYS: '0', LEO_REL_COOLDOWN: '1', LEO_NO_BOTS: '1', LEO_NPC_RAID_CHANCE: '0', LEO_RAID_DMG_MUL: '5', LEO_WAR_NOW: '1', LEO_UNDER_ATTACK: '2' }); });
afterAll(async () => { await srv.stop(); });

let ip = 1;
async function player(name: string) {
  const c = await Client.open(srv.port, { 'cf-connecting-ip': `10.8.0.${ip++}` });
  await c.join(name);
  return c;
}
function flatSpot(minZ = -30) {
  for (let x = 30; x <= 80; x += 2) for (let z = minZ; z <= 60; z += 2) if (placementError('beacon', x, z, [], camps) === null && placementError('solar', x - 6, z, [], camps) === null) return { x, z };
  throw new Error('no spot');
}
// The crews' astronauts walk up to 70 m from their camp to pick up coins, and at night the Void Raiders hunt
// every player within 22 m of them: a raider that downs the attacker (a downed player can't zap) or steps into
// the line of fire turned a single zap into a lost hit. A quiet spot is out of their reach (70 + 22 m, with a margin).
const QUIET = 100;
const quietSpots: { x: number; z: number }[] = [];
/** A flat spot for a building with room for the attacker 6 m west of it, out of reach of every crew, and not used before (a retried test builds again). */
function quietSpot() {
  const far = (x: number, z: number) => camps.every(c => Math.hypot(c.x - x, c.z - z) >= QUIET);
  for (let x = 30; x <= 90; x += 2) for (let z = -60; z <= 60; z += 2) {
    if (!far(x, z) || !far(x - 6, z) || quietSpots.some(q => Math.hypot(q.x - x, q.z - z) < 16)) continue;
    if (placementError('beacon', x, z, [], camps) === null && placementError('solar', x - 6, z, [], camps) === null) { quietSpots.push({ x, z }); return { x, z }; }
  }
  throw new Error('no quiet spot');
}
/** Put a player at (x, z) with the host's tp command (no long walk across the island) and wait until the client knows it. */
async function moveTo(server: TestServer, c: Client, name: string, x: number, z: number) {
  await c.act(() => server.admin(`tp ${name} ${x} ${z}`), m => m.t === 'tp' && Math.hypot(m.x - x, m.z - z) < 0.5);
}
const yawTo = (c: Client, x: number, z: number) => Math.atan2(x - c.pos.x, z - c.pos.z);
const hpOf = (c: Client, id: number) => [...c.msgs].reverse().find(m => m.t === 'mods' && m.add?.some((a: number[]) => a[0] === id))?.add.find((a: number[]) => a[0] === id)[7];
const hpIs = (id: number, ok: (hp: number) => boolean) => (m: any) => m.t === 'mods' && m.add?.some((x: number[]) => x[0] === id && ok(x[7]));
/** Zap at (x, z) until `who` gets a message the server sends only for a real hit or refusal (a zap can be lost: cooldown, something in the way). */
async function zapUntil(c: Client, x: number, z: number, who: Client, pred: (m: any) => boolean, since = who.mark(), ms = 15_000) {
  const end = Date.now() + ms;
  for (;;) {
    c.send({ t: 'zap', yaw: yawTo(c, x, z) });
    const got = await who.wait(pred, since, 700).catch(() => null); // 0.7 s > the 0.45 s zap cooldown
    if (got) return got;
    if (Date.now() > end) throw new Error(`no answer to ${Math.round(ms / 1000)} s of zapping`);
  }
}

describe('raids', () => {
  let round = 0;
  it('only clans at war can raid; buildings break, owners get alarms and can repair', async () => {
    // CI retries a failed test once on the same server: a retry needs its own players, clans and spot
    const n = ++round > 1 ? String(round) : '', dn = `Defender${n}`, an = `Attacker${n}`, homeTag = n ? `HM${n}` : 'HOME', owlTag = n ? `OW${n}` : 'OWL';
    const d = await player(dn), a = await player(an);
    try {
      await d.act(() => d.send({ t: 'clan', act: 'create', name: `Home Guard${n}`, tag: homeTag }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === homeTag));
      await a.act(() => a.send({ t: 'clan', act: 'create', name: `Night Owls${n}`, tag: owlTag }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === owlTag));
      const home = [...a.msgs].reverse().find(m => m.t === 'clans').clans.find((c: any) => c.tag === homeTag);
      // the defender builds a solar panel
      await d.act(() => srv.admin(`give ${dn} 200`), m => m.t === 'you' && m.you.vault >= 200);
      const s = quietSpot();
      await moveTo(srv, d, dn, s.x - 4, s.z);
      const built = await d.act(() => d.send({ t: 'build', m: 'solar', x: s.x, z: s.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
      if (built.t === 'err') throw new Error(built.msg);
      const id = built.add[0][0];
      // the attacker stands 6 m away in Battle Mode
      await moveTo(srv, a, an, s.x - 6, s.z + 0.5);
      await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
      const notWar = await zapUntil(a, s.x, s.z, a, m => m.t === 'err');
      expect(notWar.msg).toMatch(/not at war/);
      expect(hpOf(d, id)).toBe(100); // refused: no damage
      await a.act(() => a.send({ t: 'clan', act: 'rel', clan: home.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war' && (r[0] === home.id || r[1] === home.id)));
      // first hit: damage + alarm for the defender
      const alarm = await zapUntil(a, s.x, s.z, d, m => m.t === 'alarm');
      expect(alarm.text).toMatch(/attacking your Solar Panel/);
      expect(hpOf(d, id)).toBeLessThan(100); // the damage update comes just before the alarm
      // keep zapping until it breaks (30 HP)
      await zapUntil(a, s.x, s.z, d, hpIs(id, hp => hp === 0), 0); // the panel breaks only once
      expect(hpOf(d, id)).toBe(0);
      // the attacker lost their own newbie shield
      await a.wait(m => m.t === 'sys' && /newbie shield is gone/.test(m.text), 0, 5000);
      // repair: next to it, costs coins; no repairs while under attack (LEO_UNDER_ATTACK s after the last hit), so ask until the server agrees
      await d.walkTo(s.x - 2.5, s.z);
      const end = Date.now() + 20_000;
      let repaired: any = null;
      while (!repaired) {
        const i = d.mark();
        d.send({ t: 'repair', id });
        const r = await d.wait(m => hpIs(id, hp => hp === 100)(m) || m.t === 'err', i);
        if (r.t === 'mods') { repaired = await d.wait(m => m.t === 'sys' && /repaired/.test(m.text), i, 5000); break; }
        expect(r.msg).toMatch(/Under attack/);
        if (Date.now() > end) throw new Error('still "under attack" 20 s after the last hit');
        await sleep(500);
      }
      expect(repaired.text).toMatch(/−10 coins/); // half of 20 coins for a fully broken panel
      // the attacker can't repair someone else's building
      const notMine = await a.act(() => a.send({ t: 'repair', id }), m => m.t === 'err' || hpIs(id, () => true)(m));
      expect(notMine.t).toBe('err');
      expect(notMine.msg).toMatch(/only your own or your clan/);
    } finally { a.close(); d.close(); }
  }, 60_000);

  it('a sleeping base is safe: nobody from the clan online → no raid', async () => {
    const d = await player('Sleeper'), a = await player('Raider');
    await d.act(() => d.send({ t: 'clan', act: 'create', name: 'Dream Team', tag: 'ZZZ' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'ZZZ'));
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Wake Up', tag: 'WAKE' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'WAKE'));
    const zzz = [...a.msgs].reverse().find(m => m.t === 'clans').clans.find((c: any) => c.tag === 'ZZZ');
    await d.act(() => srv.admin('give Sleeper 100'), m => m.t === 'you' && m.you.vault >= 100);
    const { x, z } = quietSpot();
    await moveTo(srv, d, 'Sleeper', x - 4, z);
    const built = await d.act(() => d.send({ t: 'build', m: 'wall', x, z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    if (built.t === 'err') throw new Error(built.msg);
    d.close();
    await a.act(() => a.send({ t: 'clan', act: 'rel', clan: zzz.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war'));
    await moveTo(srv, a, 'Raider', x - 6, z);
    await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    const why = await zapUntil(a, x, z, a, m => m.t === 'err');
    expect(why.msg).toMatch(/sleeping bases are safe/);
    a.close();
  }, 60_000);

  it('breaking a Command Beacon captures the base: 30% loot, occupation, repair frees it; owners collect coins', async () => {
    const d = await player('Keeper'), a = await player('Taker');
    await d.act(() => d.send({ t: 'clan', act: 'create', name: 'Keepers', tag: 'KEEP' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'KEEP'));
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Takers', tag: 'TAKE' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'TAKE'));
    const cl = [...a.msgs].reverse().find(m => m.t === 'clans').clans, keep = cl.find((c: any) => c.tag === 'KEEP'), take = cl.find((c: any) => c.tag === 'TAKE');
    await d.act(() => srv.admin('give Keeper 300'), m => m.t === 'you' && m.you.vault >= 300);
    await d.act(() => srv.admin('teach Keeper teamwork'), m => m.t === 'you' && m.you.learn.nodes.includes('teamwork'));
    const s = flatSpot(20);
    await d.walkTo(s.x - 4, s.z);
    const built = await d.act(() => d.send({ t: 'build', m: 'beacon', x: s.x, z: s.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    if (built.t === 'err') throw new Error(built.msg);
    const id = built.add[0][0];
    const second = await d.act(() => d.send({ t: 'build', m: 'beacon', x: s.x, z: s.z + 6, rot: 0 }), m => m.t === 'err');
    expect(second.msg).toMatch(/one per player/);
    expect(await srv.admin('beacon Keeper 100')).toMatch(/100 coins/);
    await a.act(() => a.send({ t: 'clan', act: 'rel', clan: keep.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war' && (r[0] === keep.id || r[1] === keep.id)));
    await a.walkTo(s.x - 6, s.z + 0.5);
    await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    const coins0 = [...a.msgs].reverse().find(m => m.t === 'you').you.coins;
    const captured = a.wait(m => m.t === 'sys' && /captured Keeper's base/.test(m.text), a.mark(), 30_000);
    for (let i = 0; i < 60; i++) { a.send({ t: 'zap', yaw: Math.atan2(s.x - a.pos.x, s.z - a.pos.z) }); await sleep(480); if ([...a.msgs].some(m => m.t === 'sys' && /captured/.test(m.text))) break; }
    const cap = await captured;
    expect(cap.text).toMatch(/took 30 coins/);
    const snapOf = () => [...d.msgs].reverse().find(m => m.t === 'mods' && m.add?.some((x: number[]) => x[0] === id)).add.find((x: number[]) => x[0] === id);
    await sleep(200);
    expect(snapOf()[8]).toBe(take.id); // occupied
    expect(snapOf()[9]).toBe(70);       // 100 − 30% loot
    const you = await a.wait(m => m.t === 'you' && m.you.coins >= coins0 + 30, 0, 3000);
    expect(you.you.coins).toBeGreaterThanOrEqual(coins0 + 30);
    // the owners repair the beacon → the base is free again
    await sleep(2200);
    await d.walkTo(s.x - 2.5, s.z);
    const free = d.wait(m => m.t === 'sys' && /free again/.test(m.text), d.mark(), 5000);
    d.send({ t: 'repair', id });
    await free;
    await sleep(300); // the repair's own update arrives first
    expect(snapOf()[8]).toBe(0);
    // collect the stored coins into the Vault
    const vault = [...d.msgs].reverse().find(m => m.t === 'you').you.vault;
    await d.act(() => d.send({ t: 'collect', id }), m => m.t === 'you' && m.you.vault === vault + 70);
    a.close(); d.close();
  }, 90_000);

  it('the host can send Void Raiders: they walk to the base and damage it', async () => {
    const d = await player('Lonely');
    await d.act(() => srv.admin('give Lonely 100'), m => m.t === 'you' && m.you.vault >= 100);
    const s = flatSpot(40);
    await d.walkTo(s.x - 4, s.z);
    const built = await d.act(() => d.send({ t: 'build', m: 'wall', x: s.x, z: s.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    if (built.t === 'err') throw new Error(built.msg);
    const id = built.add[0][0];
    await d.walkTo(0, 0); // wait safely on the plaza
    const alarm = d.wait(m => m.t === 'alarm', d.mark(), 5000);
    expect(await srv.admin('npcraid Lonely')).toMatch(/on their way/);
    expect((await alarm).text).toMatch(/Void Raiders are coming/);
    const hit = await d.wait(m => m.t === 'mods' && m.add?.some((x: number[]) => x[0] === id && x[7] < 100), d.mark(), 60_000).catch(async e => { console.log('NPC', await srv.admin('players'), d.msgs.filter(m => m.t === 'sys' || m.t === 'alarm').map(m => m.text).slice(-6), JSON.stringify([...d.msgs].reverse().find(m => m.t === 'snap')?.n.filter((n: any[]) => n[1] === 2)), s); throw e; });
    expect(hit).toBeTruthy();
    d.close();
  }, 90_000);
});

describe('raid rules without test shortcuts', () => {
  let s2: TestServer;
  beforeAll(async () => { s2 = await startServer({ LEO_FREEZE_PHASE: '0.75', LEO_NO_BOTS: '1', LEO_NPC_RAID_CHANCE: '0', LEO_REL_COOLDOWN: '1' }); });
  afterAll(async () => { await s2.stop(); });
  let round = 0;
  it('a war declared tonight allows raids only from the next night; new players are shielded; nobody leaves a clan at war at night', async () => {
    // CI retries a failed test once on the same server: a retry needs its own players, clans and spot
    const n = ++round > 1 ? String(round) : '', dn = `Newbie${n}`, an = `Hasty${n}`, freshTag = n ? `NW${n}` : 'NEW', fastTag = n ? `FS${n}` : 'FAST';
    const d = await Client.open(s2.port, { 'cf-connecting-ip': `10.5.${round}.1` }); await d.join(dn);
    const a = await Client.open(s2.port, { 'cf-connecting-ip': `10.5.${round}.2` }); await a.join(an);
    try {
      await d.act(() => d.send({ t: 'clan', act: 'create', name: `Fresh Ones${n}`, tag: freshTag }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === freshTag));
      await a.act(() => a.send({ t: 'clan', act: 'create', name: `Hasty Ones${n}`, tag: fastTag }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === fastTag));
      const fresh = [...a.msgs].reverse().find(m => m.t === 'clans').clans.find((c: any) => c.tag === freshTag);
      await d.act(() => s2.admin(`give ${dn} 100`), m => m.t === 'you' && m.you.vault >= 100);
      const s = quietSpot();
      await moveTo(s2, d, dn, s.x - 4, s.z);
      const built = await d.act(() => d.send({ t: 'build', m: 'wall', x: s.x, z: s.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
      if (built.t === 'err') throw new Error(built.msg);
      await moveTo(s2, a, an, s.x - 6, s.z + 0.5);
      await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
      // The server decides "night" on its first tick and stamps the night's start then; a war declared before
      // that stamp counts as older than tonight (and the shield message wins). The night rule is checked before
      // the war rule, so "not at war" can only come once the night has started: wait for it, then declare.
      await zapUntil(a, s.x, s.z, a, m => m.t === 'err' && /not at war/.test(m.msg));
      await a.act(() => a.send({ t: 'clan', act: 'rel', clan: fresh.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war'));
      // the war rule is checked before the shield rule: this message proves the war is tonight's
      const why = await zapUntil(a, s.x, s.z, a, m => m.t === 'err' && !/not at war/.test(m.msg));
      expect(why.msg).toMatch(/started tonight/);
      const stay = await d.act(() => d.send({ t: 'clan', act: 'leave' }), m => m.t === 'err');
      expect(stay.msg).toMatch(/at war/);
    } finally { a.close(); d.close(); }
  }, 60_000);
});
