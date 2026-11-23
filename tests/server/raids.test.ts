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
const yawTo = (c: Client, x: number, z: number) => Math.atan2(x - c.pos.x, z - c.pos.z);
const hpOf = (c: Client, id: number) => [...c.msgs].reverse().find(m => m.t === 'mods' && m.add?.some((a: number[]) => a[0] === id))?.add.find((a: number[]) => a[0] === id)[7];

describe('raids', () => {
  it('only clans at war can raid; buildings break, owners get alarms and can repair', async () => {
    const d = await player('Defender'), a = await player('Attacker');
    await d.act(() => d.send({ t: 'clan', act: 'create', name: 'Home Guard', tag: 'HOME' }), m => m.t === 'clans' && m.clans.length >= 1);
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Night Owls', tag: 'OWL' }), m => m.t === 'clans' && m.clans.length >= 2);
    const home = [...a.msgs].reverse().find(m => m.t === 'clans').clans.find((c: any) => c.tag === 'HOME');
    // the defender builds a solar panel
    await d.act(() => srv.admin('give Defender 200'), m => m.t === 'you' && m.you.vault >= 200);
    const s = flatSpot();
    await d.walkTo(s.x - 4, s.z);
    const built = await d.act(() => d.send({ t: 'build', m: 'solar', x: s.x, z: s.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    if (built.t === 'err') throw new Error(built.msg);
    const id = built.add[0][0];
    // the attacker stands 6 m away in Battle Mode
    await a.walkTo(s.x - 6, s.z + 0.5);
    await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    // (a night bot may walk into the line of fire, so try a few times)
    let notWar: any = null;
    for (let i = 0; i < 4 && !notWar; i++) { await sleep(i ? 4200 : 0); notWar = await a.act(() => a.send({ t: 'zap', yaw: yawTo(a, s.x, s.z) }), m => m.t === 'err', 1500).catch(() => null); }
    expect(notWar.msg).toMatch(/not at war/);
    await a.act(() => a.send({ t: 'clan', act: 'rel', clan: home.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war'));
    // first hit: damage + alarm for the defender
    const alarm = d.act(async () => {}, m => m.t === 'alarm', 6000);
    await sleep(500);
    a.send({ t: 'zap', yaw: yawTo(a, s.x, s.z) });
    expect((await alarm).text).toMatch(/attacking your Solar Panel/);
    await sleep(300);
    expect(hpOf(d, id)).toBeLessThan(100);
    // keep zapping until it breaks (30 HP, 4 per zap)
    for (let i = 0; i < 12 && hpOf(d, id) > 0; i++) { await sleep(500); a.send({ t: 'zap', yaw: yawTo(a, s.x, s.z) }); }
    await sleep(300);
    expect(hpOf(d, id)).toBe(0);
    // the attacker lost their own newbie shield
    expect([...a.msgs].some(m => m.t === 'sys' && /newbie shield is gone/.test(m.text))).toBe(true);
    // repair: next to it, costs coins
    await sleep(2200); // no repairs while under attack
    await d.walkTo(s.x - 2.5, s.z);
    const repaired = d.wait(m => m.t === 'sys' && /repaired/.test(m.text), d.mark(), 5000);
    // a slow CI machine can still be inside the "under attack" window: retry until the server accepts the repair
    for (let i = 0; i < 8; i++) {
      const r = await d.act(() => d.send({ t: 'repair', id }), m => (m.t === 'mods' && m.add?.some((x: number[]) => x[0] === id && x[7] === 100)) || m.t === 'err');
      if (r.t === 'mods') break;
      expect(r.msg).toMatch(/Under attack/);
      await sleep(1000);
    }
    expect((await repaired).text).toMatch(/−10 coins/); // half of 20 coins for a fully broken panel
    // the attacker can't repair someone else's building
    const notMine = await a.act(() => a.send({ t: 'repair', id }), m => m.t === 'err' || m.t === 'mods', 2000).catch(() => null);
    expect(notMine === null || notMine.t === 'err').toBe(true);
    a.close(); d.close();
  }, 60_000);

  it('a sleeping base is safe: nobody from the clan online → no raid', async () => {
    const d = await player('Sleeper'), a = await player('Raider');
    await d.act(() => d.send({ t: 'clan', act: 'create', name: 'Dream Team', tag: 'ZZZ' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'ZZZ'));
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Wake Up', tag: 'WAKE' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'WAKE'));
    const zzz = [...a.msgs].reverse().find(m => m.t === 'clans').clans.find((c: any) => c.tag === 'ZZZ');
    await d.act(() => srv.admin('give Sleeper 100'), m => m.t === 'you' && m.you.vault >= 100);
    const s = flatSpot(), x = s.x, z = s.z + 10;
    await d.walkTo(x - 4, z);
    const built = await d.act(() => d.send({ t: 'build', m: 'wall', x, z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    if (built.t === 'err') throw new Error(built.msg);
    d.close();
    await a.act(() => a.send({ t: 'clan', act: 'rel', clan: zzz.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war'));
    await a.walkTo(x - 6, z);
    await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    const why = await a.act(() => a.send({ t: 'zap', yaw: yawTo(a, x, z) }), m => m.t === 'err');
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
  it('a war declared tonight allows raids only from the next night; new players are shielded; nobody leaves a clan at war at night', async () => {
    const d = await Client.open(s2.port, { 'cf-connecting-ip': '10.5.0.1' }); await d.join('Newbie');
    const a = await Client.open(s2.port, { 'cf-connecting-ip': '10.5.0.2' }); await a.join('Hasty');
    await d.act(() => d.send({ t: 'clan', act: 'create', name: 'Fresh Ones', tag: 'NEW' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'NEW'));
    await a.act(() => a.send({ t: 'clan', act: 'create', name: 'Hasty Ones', tag: 'FAST' }), m => m.t === 'clans' && m.clans.some((c: any) => c.tag === 'FAST'));
    const fresh = [...a.msgs].reverse().find(m => m.t === 'clans').clans.find((c: any) => c.tag === 'NEW');
    await d.act(() => s2.admin('give Newbie 100'), m => m.t === 'you' && m.you.vault >= 100);
    const s = flatSpot(-30);
    await d.walkTo(s.x - 4, s.z);
    const built = await d.act(() => d.send({ t: 'build', m: 'wall', x: s.x, z: s.z, rot: 0 }), m => m.t === 'mods' || m.t === 'err');
    if (built.t === 'err') throw new Error(built.msg);
    await a.act(() => a.send({ t: 'clan', act: 'rel', clan: fresh.id, rel: 'war' }), m => m.t === 'clans' && m.rels.some((r: any[]) => r[2] === 'war'));
    await a.walkTo(s.x - 6, s.z + 0.5);
    await a.act(() => a.send({ t: 'battle', on: true }), m => m.t === 'you' && m.you.battle);
    const why = await a.act(() => a.send({ t: 'zap', yaw: Math.atan2(s.x - a.pos.x, s.z - a.pos.z) }), m => m.t === 'err');
    expect(why.msg).toMatch(/started tonight/);
    const stay = await d.act(() => d.send({ t: 'clan', act: 'leave' }), m => m.t === 'err');
    expect(stay.msg).toMatch(/at war/);
    a.close(); d.close();
  }, 60_000);
});
