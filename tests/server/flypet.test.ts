// 🪰 Fly School → pet fly on a real server (docs/specs/fly-pet.md §8: FP-02 … FP-13, §15.6: FP-17 … FP-23; safety review S7, S8, S11, S18).
// Timing: no test here sleeps. The server answers EVERY `flypet` message with exactly one reply, so each step awaits its
// reply; "this did NOT happen" is checked after flush() (a ping → pong round trip on the same socket).
// The spam gaps compare Date.now(), which a test cannot steer, so the servers run at the two ends that do not depend on
// how fast the computer is: gap scale 0 (no gap: nothing is ever "slow") and gap scale 1000 (a 1000 s gap: the second
// message is always "slow"). The exact 1 s / 3 s limits are checked with an injected clock in tests/shared/flypet.test.ts.
import { afterAll, describe, expect, it } from 'vitest';
import { Database } from '../../server/store';
import type { FlyPetView } from '../../shared/flypet';
import { Client, startServer, type TestServer } from '../helpers';

const NO_GAP = { LEO_NO_BOTS: '1', LEO_TEST_NEURO_GAP_SCALE: '0' };
const LONG_GAP = { LEO_NO_BOTS: '1', LEO_TEST_NEURO_GAP_SCALE: '1000' };
const EMPTY: FlyPetView = { stages: [], released: false, out: false, level: 0, practice: 0, band: 0, tint: 0, shell: 0 };
const CORE = ['jump', 'drive', 'blue'] as const;

const servers: TestServer[] = [];
afterAll(async () => { for (const s of servers) await s.stop(); });

type Fly = { act: string; stage?: string; ts?: number; band?: number; tint?: number; shell?: number };
const isFly = (m: { t: string }) => m.t === 'flypet';
/** send one flypet message and wait for the server's answer to it */
const fly = (c: Client, m: Fly) => c.act(() => c.send({ t: 'flypet', ...m }), isFly);
async function open(s: TestServer, name: string, ip: string, pin = '2468') {
  const c = await Client.open(s.port, { 'cf-connecting-ip': ip });
  expect((await c.join(name, pin)).t).toBe('welcome');
  return c;
}
/** what `watcher` sees of player `id` in a snapshot (PlayerSnap[16]) */
const petOf = (m: any, id: number): number | undefined => m.p.find((r: any[]) => r[0] === id)?.[16];
const seesPet = (watcher: Client, id: number, want: (n: number) => boolean, since: number) =>
  watcher.wait(m => m.t === 'snap' && want(petOf(m, id) ?? -1), since).then(m => petOf(m, id));
/** the economy as the client sees it (FP-10) */
const econ = (you: any) => JSON.stringify([you.coins, you.vault, you.arts, you.learn.stars, you.mission]);
/** train the three stages and open the hatch */
async function release(c: Client, ts0: number) {
  for (let i = 0; i < CORE.length; i++) expect(await fly(c, { act: 'stage', stage: CORE[i], ts: ts0 + i })).toMatchObject({ ok: true, up: 'stage' });
  expect(await fly(c, { act: 'release' })).toMatchObject({ ok: true, up: 'release' });
}

describe('server: pet fly', () => {
  it('FP-02..10: stages in order, release, what the others see, practice, trick, band; one reply per message; the economy never moves', async () => {
    const s = await startServer(NO_GAP); servers.push(s);
    const a = await open(s, 'Flykeeper', '10.61.0.1'), b = await open(s, 'Watcher', '10.61.0.2'), c = await open(s, 'Third', '10.61.0.3');
    const id = a.welcome.id;
    // FP-02 a new player: the empty view, and the others see no pet
    expect(a.welcome.you.pet).toEqual(EMPTY);
    await b.ticks(1);
    expect(petOf(b.msgs.findLast(m => m.t === 'snap'), id)).toBe(0);
    const econ0 = econ(a.you), from = a.mark(), bFrom = b.mark(), cFrom = c.mark();
    let sent = 0;
    const go = async (m: Fly) => { sent++; return fly(a, m); };

    // FP-03 order
    expect(await go({ act: 'stage', stage: 'drive', ts: 100 })).toEqual({ t: 'flypet', ok: false, act: 'stage', why: 'order', pet: EMPTY });
    expect(await go({ act: 'stage', stage: 'sugar' })).toEqual({ t: 'flypet', ok: false, act: 'stage', why: 'order', pet: EMPTY });
    // FP-05 / FP-06 / FP-08 / FP-09 before anything is trained
    expect(await go({ act: 'release' })).toEqual({ t: 'flypet', ok: false, act: 'release', why: 'early', pet: EMPTY });
    expect(await go({ act: 'out' })).toEqual({ t: 'flypet', ok: false, act: 'out', why: 'early', pet: EMPTY });
    expect(await go({ act: 'home' })).toEqual({ t: 'flypet', ok: false, act: 'home', why: 'early', pet: EMPTY });
    expect(await go({ act: 'trick' })).toEqual({ t: 'flypet', ok: false, act: 'trick', why: 'level', pet: EMPTY });
    expect(await go({ act: 'band', band: 1 })).toEqual({ t: 'flypet', ok: false, act: 'band', why: 'level', pet: EMPTY });
    expect(await go({ act: 'band', band: 0 })).toEqual({ t: 'flypet', ok: true, act: 'band', pet: EMPTY });
    expect(a.you.pet).toEqual(EMPTY);

    expect(await go({ act: 'stage', stage: 'jump', ts: 101 })).toEqual({ t: 'flypet', ok: true, act: 'stage', up: 'stage', pet: { ...EMPTY, stages: ['jump'] } });
    await a.wait(m => m.t === 'you' && m.you.pet.stages.length === 1, from); // the HUD state follows an accepted change
    // FP-04 the same stage again, and a nonce used before (a second game tab forwards the same lesson)
    expect(await go({ act: 'stage', stage: 'jump', ts: 102 })).toMatchObject({ ok: false, why: 'dup', pet: { stages: ['jump'] } });
    expect(await go({ act: 'stage', stage: 'drive', ts: 101 })).toMatchObject({ ok: false, why: 'dup', pet: { stages: ['jump'] } });
    expect(await go({ act: 'stage', stage: 'blue', ts: 103 })).toMatchObject({ ok: false, why: 'order', pet: { stages: ['jump'] } });
    expect(await go({ act: 'release' })).toMatchObject({ ok: false, why: 'early' }); // 1 stage
    expect(await go({ act: 'stage', stage: 'drive', ts: 104 })).toMatchObject({ ok: true, up: 'stage', pet: { stages: ['jump', 'drive'] } });
    expect(await go({ act: 'release' })).toMatchObject({ ok: false, why: 'early' }); // 2 stages
    expect(await go({ act: 'stage', stage: 'blue', ts: 105 })).toMatchObject({ ok: true, up: 'stage', pet: { stages: ['jump', 'drive', 'blue'], released: false, level: 0 } });

    // FP-05 release → level 1, out; FP-06 the others see it in the next snapshots
    let at = b.mark();
    const core = { stages: ['jump', 'drive', 'blue'], released: true, out: true, level: 1, practice: 0, band: 0, tint: 0, shell: 0 };
    expect(await go({ act: 'release' })).toEqual({ t: 'flypet', ok: true, act: 'release', up: 'release', pet: core });
    expect(await seesPet(b, id, n => n > 0, at)).toBe(1); // level 1 + 8 × band 0
    expect(await seesPet(c, id, n => n > 0, cFrom)).toBe(1);
    expect(await go({ act: 'release' })).toEqual({ t: 'flypet', ok: false, act: 'release', why: 'dup', pet: core });
    at = b.mark();
    expect(await go({ act: 'home' })).toEqual({ t: 'flypet', ok: true, act: 'home', pet: { ...core, out: false } });
    expect(await seesPet(b, id, n => n === 0, at)).toBe(0);
    at = b.mark();
    expect(await go({ act: 'out' })).toEqual({ t: 'flypet', ok: true, act: 'out', pet: core });
    expect(await seesPet(b, id, n => n > 0, at)).toBe(1);

    // FP-08 / FP-09 at level 1
    expect(await go({ act: 'trick' })).toMatchObject({ ok: false, why: 'level' });
    expect(await go({ act: 'band', band: 2 })).toMatchObject({ ok: false, why: 'level', pet: { band: 0 } });
    // FP-07 practice: level 2 once, then only the counter
    expect(await go({ act: 'tint', tint: 1 })).toMatchObject({ ok: false, why: 'level', pet: { tint: 0, level: 1 } });
    expect(await go({ act: 'shell', shell: 1 })).toMatchObject({ ok: false, why: 'level', pet: { shell: 0, level: 1 } });
    expect(await go({ act: 'stage', stage: 'drive', ts: 105 })).toMatchObject({ ok: false, why: 'dup', pet: { practice: 0, level: 1 } });
    expect(await go({ act: 'stage', stage: 'drive', ts: 107 })).toEqual({ t: 'flypet', ok: true, act: 'stage', up: 'level', pet: { ...core, level: 2, practice: 1 } });
    for (let n = 2; n <= 4; n++) {
      const r = await go({ act: 'stage', stage: CORE[n % 3], ts: 200 + n });
      expect(r).toEqual({ t: 'flypet', ok: true, act: 'stage', pet: { ...core, level: 2, practice: n } }); // no `up`, level stays 2
    }
    // FP-09 bands at level 2; FP-06 the number is level + 8 × band
    expect(await go({ act: 'band', band: 4 })).toMatchObject({ ok: false, why: 'level', pet: { band: 0 } });
    expect(await go({ act: 'band', band: 7 })).toMatchObject({ ok: false, why: 'level', pet: { band: 0 } });
    at = b.mark();
    expect(await go({ act: 'band', band: 3 })).toMatchObject({ ok: true, pet: { band: 3, level: 2, out: true } });
    expect(await seesPet(b, id, n => n > 1, at)).toBe(2 + 8 * 3);

    // FP-08 / S11 a trick: the sender gets the reply, everyone else `flytrick` with exactly t and id
    await b.flush(); await c.flush();
    expect(b.msgs.slice(bFrom).some(m => m.t === 'flytrick')).toBe(false); // the refused tricks above reached nobody
    const [bAt, cAt] = [b.mark(), c.mark()];
    expect(await go({ act: 'trick' })).toEqual({ t: 'flypet', ok: true, act: 'trick', pet: { ...core, level: 2, practice: 4, band: 3 } });
    expect(await b.wait(m => m.t === 'flytrick', bAt)).toEqual({ t: 'flytrick', id });
    expect(await c.wait(m => m.t === 'flytrick', cAt)).toEqual({ t: 'flytrick', id });
    expect(await go({ act: 'trick' })).toMatchObject({ ok: true }); // gap scale 0: never "slow" on this server
    // FD-01 the Blue dance: the others get exactly t and id, never who stood near
    const dAt = b.mark();
    expect(await go({ act: 'dance' })).toEqual({ t: 'flypet', ok: true, act: 'dance', pet: { ...core, level: 2, practice: 4, band: 3 } });
    expect(await b.wait(m => m.t === 'flydance', dAt)).toEqual({ t: 'flydance', id });
    expect(await go({ act: 'home' })).toMatchObject({ ok: true, pet: { out: false, band: 3 } });

    await a.flush(); await b.flush(); await c.flush();
    const mine = a.msgs.slice(from);
    // exactly one reply per message, to the sender only
    expect(mine.filter(isFly)).toHaveLength(sent);
    expect(b.msgs.slice(bFrom).some(isFly)).toBe(false); expect(c.msgs.slice(cFrom).some(isFly)).toBe(false);
    expect(mine.some(m => m.t === 'flytrick')).toBe(false);
    for (const w of [b.msgs.slice(bFrom), c.msgs.slice(cFrom)]) expect(w.filter(m => m.t === 'flytrick')).toEqual([{ t: 'flytrick', id }, { t: 'flytrick', id }]);
    // S8 the nonces never leave the server
    for (const m of mine.filter(m => isFly(m) || m.t === 'you')) expect(Object.keys(m.t === 'you' ? m.you.pet : m.pet).sort()).toEqual(['band', 'level', 'out', 'practice', 'released', 'shell', 'stages', 'tint']);
    // FP-10 the economy is byte-identical in every state the server sent, and nothing was paid, picked up or awarded
    const yous = mine.filter(m => m.t === 'you');
    expect(yous.length).toBeGreaterThan(0);
    for (const m of yous) expect(econ(m.you)).toBe(econ0);
    expect(econ(a.you)).toBe(econ0);
    expect(a.you.pet).toEqual({ ...core, out: false, level: 2, practice: 4, band: 3 });
    expect(mine.some(m => m.t === 'gain' || m.t === 'neuro')).toBe(false);
    for (const w of [mine, b.msgs.slice(bFrom)]) expect(w.some(m => m.t === 'items' && (m.rem ?? []).some((r: number[]) => r[1] === id))).toBe(false);
    a.close(); b.close(); c.close();
  }, 60_000);

  it('FP-10..13: saved across a restart and a reconnect; back-to-back messages are slow; metric rows hold ids and numbers only; deleteMe removes it all', async () => {
    const s = await startServer(NO_GAP); servers.push(s);
    const NONCE = 7770001; // distinctive, so a leak into a metric or a log would be found
    const a = await open(s, 'Petowner', '10.62.0.1'), q = await open(s, 'Spammer', '10.62.0.2'), r = await open(s, 'Refused', '10.62.0.3'), z = await open(s, 'Control', '10.62.0.4');
    await release(a, NONCE);
    expect(await fly(a, { act: 'stage', stage: 'blue', ts: NONCE + 5 })).toMatchObject({ ok: true, up: 'level' });
    expect(await fly(a, { act: 'stage', stage: 'jump', ts: NONCE + 6 })).toMatchObject({ ok: true });
    expect(await fly(a, { act: 'band', band: 2 })).toMatchObject({ ok: true });
    expect(await fly(a, { act: 'trick' })).toMatchObject({ ok: true });
    expect(await fly(a, { act: 'home' })).toMatchObject({ ok: true });
    expect(await fly(a, { act: 'home' })).toMatchObject({ ok: true }); // already home: accepted, no change
    const last = (await fly(a, { act: 'band', band: 2 })).pet; // the same band again: no change either
    expect(last).toEqual({ stages: ['jump', 'drive', 'blue'], released: true, out: false, level: 2, practice: 2, band: 2, tint: 0, shell: 0 });
    // a player whose messages were all refused keeps a profile without a pet (FP-02)
    for (const m of [{ act: 'stage', stage: 'drive' }, { act: 'stage', stage: 'sugar' }, { act: 'release' }, { act: 'out' }, { act: 'trick' }, { act: 'band', band: 3 }, { act: 'band', band: 0 }, { act: 'tint', tint: 2 }, { act: 'tint', tint: 0 }, { act: 'shell', shell: 1 }, { act: 'shell', shell: 0 }]) await fly(r, m);
    expect(r.you.pet).toEqual(EMPTY);
    for (const c of [a, q, r, z]) c.close();

    // FP-11 the server saves on shutdown; the same name and PIN get the last view back, `out` and `band` included
    await s.restart(LONG_GAP);
    const a2 = await open(s, 'Petowner', '10.62.0.1'), q2 = await open(s, 'Spammer', '10.62.0.2'), w = await open(s, 'Watcher', '10.62.0.5');
    expect(a2.welcome.you.pet).toEqual(last);
    await w.ticks(1);
    expect(petOf(w.msgs.findLast(m => m.t === 'snap'), a2.welcome.id)).toBe(0); // it was sent home before the restart
    // FP-13 two messages back to back (the gap is 1000 s here): the second is "slow" and changes nothing
    let from = q2.mark();
    q2.send({ t: 'flypet', act: 'stage', stage: 'jump', ts: 1 }); q2.send({ t: 'flypet', act: 'stage', stage: 'drive', ts: 2 });
    await q2.flush();
    expect(q2.msgs.slice(from).filter(isFly)).toEqual([
      { t: 'flypet', ok: true, act: 'stage', up: 'stage', pet: { ...EMPTY, stages: ['jump'] } },
      { t: 'flypet', ok: false, act: 'stage', why: 'slow', pet: { ...EMPTY, stages: ['jump'] } },
    ]);
    expect(q2.you.pet.stages).toEqual(['jump']);
    // FP-08 a second trick inside the gap: "slow", and the others get one `flytrick`, not two
    from = a2.mark(); const wFrom = w.mark();
    a2.send({ t: 'flypet', act: 'trick' }); a2.send({ t: 'flypet', act: 'trick' }); a2.send({ t: 'flypet', act: 'out' });
    await a2.flush(); await w.flush();
    expect(a2.msgs.slice(from).filter(isFly)).toEqual([
      { t: 'flypet', ok: true, act: 'trick', pet: last },
      { t: 'flypet', ok: false, act: 'trick', why: 'slow', pet: last },
      { t: 'flypet', ok: false, act: 'out', why: 'slow', pet: last },
    ]);
    expect(w.msgs.slice(wFrom).filter(m => m.t === 'flytrick')).toEqual([{ t: 'flytrick', id: a2.welcome.id }]);
    for (const c of [a2, q2, w]) c.close();
    await s.stop();

    // what is on the disk
    let db = (await Database.open(s.dir)).db as any;
    const profile = (name: string) => JSON.parse(db.prepare('SELECT data FROM players WHERE key = ?').get(name).data);
    expect(profile('petowner').flyPet).toEqual({ stages: ['jump', 'drive', 'blue'], released: true, out: false, practice: 2, band: 2, ts: [NONCE, NONCE + 1, NONCE + 2, NONCE + 5, NONCE + 6] });
    expect(profile('spammer').flyPet).toMatchObject({ stages: ['jump'], released: false });
    expect('flyPet' in profile('refused')).toBe(false); expect('flyPet' in profile('control')).toBe(false);
    // FP-10 on the disk too: the pet owner's money, gear, stars and mission equal those of a player who never had a fly
    const money = (p: any) => JSON.stringify([p.coins, p.vault, p.arts, p.learn.stars, p.learn.starsTotal, p.mission]);
    expect(typeof profile('control').learn.starsTotal).toBe('number');
    expect(money(profile('petowner'))).toBe(money(profile('control')));
    // FP-12 / S7 metric rows: the player key, a kind, a number and at most a stage id
    const rows = db.prepare("SELECT player, kind, value, info FROM metrics WHERE kind LIKE 'fly%' ORDER BY id").all().map((x: any) => ({ ...x }));
    expect(rows.filter((x: any) => x.player === 'petowner').map((x: any) => [x.kind, x.value, x.info])).toEqual([
      ['fly_stage', 1, 'jump'], ['fly_stage', 1, 'drive'], ['fly_stage', 1, 'blue'], ['fly_release', 1, null],
      ['fly_practice', 1, 'blue'], ['fly_level', 2, null], ['fly_practice', 1, 'jump'],
      ['fly_trick', 1, null], ['fly_out', 0, null], // home once: the repeated `home` and `band` changed nothing
      ['fly_trick', 1, null], // after the restart; the "slow" ones left no row
    ]);
    expect(rows.filter((x: any) => x.player === 'spammer').map((x: any) => [x.kind, x.value, x.info])).toEqual([['fly_stage', 1, 'jump']]);
    expect(rows.some((x: any) => x.player === 'refused' || x.player === 'control')).toBe(false);
    // S8 the nonces live in the profile JSON and nowhere else
    const outside = () => {
      let t = '';
      for (const [tab, cols] of [['metrics', 'player, kind, value, info'], ['attempts', 'player, task, resp'], ['kv', 'key, value']] as const)
        for (const x of db.prepare(`SELECT ${cols} FROM ${tab}`).all()) t += JSON.stringify(x) + '\n';
      return t;
    };
    expect(outside()).not.toContain(String(NONCE)); expect(outside()).not.toMatch(/flypet/i);
    expect(s.out.join('')).not.toContain(String(NONCE));
    db.close?.();

    // FP-12 "Delete my player" removes the pet with the profile
    await s.restart(NO_GAP);
    const a3 = await open(s, 'Petowner', '10.62.0.1');
    expect(a3.welcome.you.pet).toEqual(last);
    const gone = await a3.act(() => a3.send({ t: 'deleteMe', pin: '2468' }), m => m.t === 'deleteResult' || m.t === 'kicked');
    expect(gone).toMatchObject({ t: 'kicked', deleted: true });
    const fresh = await open(s, 'Petowner', '10.62.0.6', '1357'); // the name is free again: a NEW player with no fly
    expect(fresh.welcome.you.pet).toEqual(EMPTY);
    fresh.close();
    await s.stop();
    db = (await Database.open(s.dir)).db as any;
    expect('flyPet' in profile('petowner')).toBe(false);
    expect(db.prepare("SELECT COUNT(*) AS n FROM metrics WHERE player = 'petowner' AND kind LIKE 'fly%'").get().n).toBe(0);
    let all = '';
    for (const x of db.prepare('SELECT key, data FROM players').all()) all += JSON.stringify(x) + '\n';
    expect(all + outside()).not.toContain(String(NONCE));
    expect(profile('spammer').flyPet).toMatchObject({ stages: ['jump'] }); // the others keep theirs
    db.close?.();
  }, 120_000);
  it('FP-17..23 slice 2: stages 4-7 after release in any order, levels 3 and 4, wing tint, lab coat; saved; the economy never moves; metrics hold stage ids only', async () => {
    const s = await startServer(NO_GAP); servers.push(s);
    const NONCE = 8880001;
    const a = await open(s, 'Scientist', '10.63.0.1'), b = await open(s, 'Watcher', '10.63.0.2'), z = await open(s, 'Control', '10.63.0.3');
    const id = a.welcome.id, econ0 = econ(a.you), from = a.mark(), bFrom = b.mark();
    const EXTRA = ['brake', 'sugar', 'groom', 'danger'] as const; // not the order of the list: any order is fine
    // FP-17 before release (0 and 3 core stages): refused with "order", nothing kept
    for (const stage of EXTRA) expect(await fly(a, { act: 'stage', stage, ts: NONCE + 50 })).toEqual({ t: 'flypet', ok: false, act: 'stage', why: 'order', pet: EMPTY });
    for (let i = 0; i < CORE.length; i++) expect(await fly(a, { act: 'stage', stage: CORE[i], ts: NONCE + i })).toMatchObject({ ok: true, up: 'stage' });
    for (const stage of EXTRA) expect(await fly(a, { act: 'stage', stage, ts: NONCE + 51 })).toMatchObject({ ok: false, why: 'order', pet: { stages: [...CORE], released: false, level: 0 } });
    expect(await fly(a, { act: 'release' })).toMatchObject({ ok: true, up: 'release', pet: { level: 1 } });
    const base = { released: true, out: true, practice: 0, band: 0, tint: 0, shell: 0 };

    // FP-18 / FP-19 the first new stage: level 2 without any practice; the reply keeps its shape
    let at = b.mark();
    expect(await fly(a, { act: 'stage', stage: 'brake', ts: NONCE + 10 })).toEqual({ t: 'flypet', ok: true, act: 'stage', up: 'level', pet: { ...base, stages: [...CORE, 'brake'], level: 2 } });
    expect(await seesPet(b, id, n => n > 1, at)).toBe(2 | (8 << 9)); // level 2 + the `brake` bit
    // FP-20 looks below their level
    for (const tint of [1, 2, 3]) expect(await fly(a, { act: 'tint', tint })).toMatchObject({ ok: false, why: 'level', pet: { tint: 0 } });
    expect(await fly(a, { act: 'shell', shell: 1 })).toMatchObject({ ok: false, why: 'level', pet: { shell: 0 } });
    expect(await fly(a, { act: 'tint', tint: 0 })).toMatchObject({ ok: true, pet: { tint: 0 } });
    expect(await fly(a, { act: 'shell', shell: 0 })).toMatchObject({ ok: true, pet: { shell: 0 } });
    // the same stage again = practice (no second copy), the same nonce again = dup
    expect(await fly(a, { act: 'stage', stage: 'brake', ts: NONCE + 10 })).toMatchObject({ ok: false, why: 'dup', pet: { practice: 0 } });
    expect(await fly(a, { act: 'stage', stage: 'brake', ts: NONCE + 11 })).toEqual({ t: 'flypet', ok: true, act: 'stage', pet: { ...base, stages: [...CORE, 'brake'], level: 2, practice: 1 } });
    // 5 stages = level 3: wing tints open, the coat not yet
    at = b.mark();
    expect(await fly(a, { act: 'stage', stage: 'sugar', ts: NONCE + 12 })).toMatchObject({ ok: true, up: 'level', pet: { stages: [...CORE, 'brake', 'sugar'], level: 3, practice: 1 } });
    expect(await seesPet(b, id, n => (n & 7) === 3, at)).toBe(3 | (9 << 9));
    expect(await fly(a, { act: 'shell', shell: 1 })).toMatchObject({ ok: false, why: 'level', pet: { shell: 0, level: 3 } });
    at = b.mark();
    expect(await fly(a, { act: 'tint', tint: 2 })).toMatchObject({ ok: true, pet: { tint: 2 } });
    expect(await seesPet(b, id, n => ((n >> 6) & 3) === 2, at)).toBe(3 | (2 << 6) | (9 << 9));
    await a.wait(m => m.t === 'you' && m.you.pet.tint === 2, from); // the HUD state follows
    // 6 stages: still level 3 (`up: stage`); 7 = level 4
    expect(await fly(a, { act: 'stage', stage: 'groom', ts: NONCE + 13 })).toMatchObject({ ok: true, up: 'stage', pet: { level: 3 } });
    expect(await fly(a, { act: 'stage', stage: 'danger', ts: NONCE + 14 })).toMatchObject({ ok: true, up: 'level', pet: { stages: [...CORE, ...EXTRA], level: 4 } });
    at = b.mark();
    expect(await fly(a, { act: 'shell', shell: 1 })).toMatchObject({ ok: true, pet: { shell: 1, tint: 2 } });
    expect(await fly(a, { act: 'band', band: 1 })).toMatchObject({ ok: true, pet: { band: 1 } });
    const full = 4 | (1 << 3) | (2 << 6) | (1 << 8) | (15 << 9);
    expect(await seesPet(b, id, n => n === full, at)).toBe(full);
    expect(full).toBeLessThan(1 << 13);
    // never above 4, never down: more practice, every stage again, a trick, home and out
    for (let i = 0; i < 7; i++) expect(await fly(a, { act: 'stage', stage: [...CORE, ...EXTRA][i], ts: NONCE + 20 + i })).toEqual({ t: 'flypet', ok: true, act: 'stage', pet: { stages: [...CORE, ...EXTRA], released: true, out: true, level: 4, practice: 2 + i, band: 1, tint: 2, shell: 1 } });
    expect(await fly(a, { act: 'trick' })).toMatchObject({ ok: true, pet: { level: 4 } });
    // FP-20 both look fields on the wrong act: accepted by the schema, ignored by the rules
    expect(await fly(a, { act: 'home', tint: 0, shell: 0 })).toMatchObject({ ok: true, pet: { out: false, tint: 2, shell: 1 } });
    const outAt = a.mark();
    expect(await fly(a, { act: 'out', tint: 1, shell: 0 })).toMatchObject({ ok: true, pet: { out: true, tint: 2, shell: 1 } });
    await a.wait(m => m.t === 'you' && m.you.pet.out === true, outAt); // the HUD state follows the reply
    const last: FlyPetView = { stages: [...CORE, ...EXTRA], released: true, out: true, level: 4, practice: 8, band: 1, tint: 2, shell: 1 };
    expect(a.you.pet).toEqual(last);
    // outside the schema's range: no reply at all (the message is dropped), the state stays
    const mark = a.mark();
    for (const bad of [{ act: 'tint', tint: 4 }, { act: 'tint', tint: -1 }, { act: 'shell', shell: 2 }, { act: 'stage', stage: 'brake', on: 5, off: 2 }, { act: 'stage', stage: 'danger', choices: [1, 1, 0] }, { act: 'stage', stage: 'sugar', x: 12, y: 3 }]) a.send({ t: 'flypet', ...bad });
    await a.flush();
    expect(a.msgs.slice(mark).some(isFly)).toBe(false);
    expect(a.you.pet).toEqual(last);

    // S11 the others got the snapshot number and one `flytrick`, nothing else about the pet
    await b.flush();
    const seen = b.msgs.slice(bFrom);
    expect(seen.some(isFly)).toBe(false);
    expect(seen.filter(m => m.t === 'flytrick')).toEqual([{ t: 'flytrick', id }]);
    for (const m of seen.filter(m => m.t === 'snap')) { const n = petOf(m, id)!; expect(Number.isInteger(n) && n >= 0 && n < (1 << 13)).toBe(true); }
    // FP-22 (= FP-10 re-run): the economy is byte-identical in every state the server sent
    await a.flush();
    const mine = a.msgs.slice(from), yous = mine.filter(m => m.t === 'you');
    expect(yous.length).toBeGreaterThan(5);
    for (const m of yous) expect(econ(m.you)).toBe(econ0);
    expect(econ(a.you)).toBe(econ0);
    expect(mine.some(m => m.t === 'gain' || m.t === 'neuro')).toBe(false);
    for (const m of mine.filter(m => isFly(m) || m.t === 'you')) expect(Object.keys(m.t === 'you' ? m.you.pet : m.pet).sort()).toEqual(['band', 'level', 'out', 'practice', 'released', 'shell', 'stages', 'tint']);
    for (const c of [a, b, z]) c.close();

    // FP-23 saved across a restart and a reconnect: tint, shell and the new stages
    await s.restart(NO_GAP);
    const a2 = await open(s, 'Scientist', '10.63.0.1'), w = await open(s, 'Watcher', '10.63.0.2');
    expect(a2.welcome.you.pet).toEqual(last);
    expect(await seesPet(w, a2.welcome.id, n => n > 0, 0)).toBe(full);
    expect(await fly(a2, { act: 'shell', shell: 0 })).toMatchObject({ ok: true, pet: { ...last, shell: 0 } }); // the coat comes off again: a toggle, not a one-way prize
    expect(await fly(a2, { act: 'tint', tint: 0 })).toMatchObject({ ok: true, pet: { ...last, shell: 0, tint: 0 } });
    for (const c of [a2, w]) c.close();
    await s.stop();

    const db = (await Database.open(s.dir)).db as any;
    const profile = (name: string) => JSON.parse(db.prepare('SELECT data FROM players WHERE key = ?').get(name).data);
    expect(profile('scientist').flyPet).toMatchObject({ stages: [...CORE, ...EXTRA], released: true, out: true, practice: 8, band: 1, tint: 0, shell: 0 });
    // FP-22 on the disk: money, gear, stars and mission equal those of a player who never had a fly
    const money = (p: any) => JSON.stringify([p.coins, p.vault, p.arts, p.learn.stars, p.learn.starsTotal, p.mission]);
    expect(money(profile('scientist'))).toBe(money(profile('control')));
    // metric `fly_level` on every level-up (2, 3, 4), once each; FP-12 / S18: a row is the player, a kind, a number and at most a STAGE ID
    const rows = db.prepare("SELECT player, kind, value, info FROM metrics WHERE kind LIKE 'fly%' ORDER BY id").all().map((x: any) => ({ ...x }));
    expect(rows.every((x: any) => x.player === 'scientist')).toBe(true);
    expect(rows.map((x: any) => [x.kind, x.value, x.info])).toEqual([
      ['fly_stage', 1, 'jump'], ['fly_stage', 1, 'drive'], ['fly_stage', 1, 'blue'], ['fly_release', 1, null],
      ['fly_stage', 1, 'brake'], ['fly_level', 2, null], ['fly_practice', 1, 'brake'],
      ['fly_stage', 1, 'sugar'], ['fly_level', 3, null], ['fly_stage', 1, 'groom'], ['fly_stage', 1, 'danger'], ['fly_level', 4, null],
      ...[...CORE, ...EXTRA].map(st => ['fly_practice', 1, st]),
      ['fly_trick', 1, null], ['fly_out', 0, null], ['fly_out', 1, null],
    ]);
    const STAGE_IDS = [...CORE, ...EXTRA] as string[];
    for (const x of rows) {
      expect(x.info === null || STAGE_IDS.includes(x.info), `${x.kind} info ${x.info}`).toBe(true); // looks (tint, shell, band) leave no row at all
      expect(['fly_stage', 'fly_practice', 'fly_release', 'fly_level', 'fly_out', 'fly_trick']).toContain(x.kind);
      expect(Number.isInteger(x.value) && x.value >= 0 && x.value <= 4).toBe(true);
    }
    // S8 / S18 nothing of the refused extras (tap spot, choices, brake counts) or the nonces is anywhere outside the profile
    let outside = '';
    for (const [tab, cols] of [['metrics', 'player, kind, value, info'], ['attempts', 'player, task, resp'], ['kv', 'key, value']] as const)
      for (const x of db.prepare(`SELECT ${cols} FROM ${tab}`).all()) outside += JSON.stringify(x) + '\n';
    expect(outside).not.toContain(String(NONCE)); expect(outside).not.toMatch(/flypet|choices/i);
    expect(s.out.join('')).not.toContain(String(NONCE));
    db.close?.();
  }, 120_000);
});
