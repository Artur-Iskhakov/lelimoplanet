// 🪐 Nova: a second planet — fly there from your team's Landing Pad for rocket fuel, low gravity, coins, fly home.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { placementError } from '../../shared/buildings';
import { NOVA, onNova } from '../../shared/planets';
import { heightAt } from '../../shared/terrain';
import { camps } from '../../shared/world';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
beforeAll(async () => { srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1', LEO_BUILD_RATE: '100', LEO_INCOME_EVERY: '2' }); });
afterAll(async () => { await srv.stop(); });

describe('planet Nova', () => {
  it('Nova has land, a spaceport and building rules', () => {
    expect(heightAt(NOVA.x, NOVA.z)).toBeCloseTo(3, 1);
    expect(placementError('solar', NOVA.x + 5, NOVA.z, [], camps)).toMatch(/spaceport/);
    let ok = 0;
    for (let x = NOVA.x - 100; x < NOVA.x + 100; x += 10) for (let z = -100; z < 100; z += 10) if (placementError('habitat', x, z, [], camps) === null) ok++;
    expect(ok).toBeGreaterThan(50);
  });

  it('fly from the team pad to Nova (costs fuel), and fly home from the spaceport', async () => {
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.14.0.1' });
    await c.join('Pilot');
    await srv.admin('teach Pilot all'); await srv.admin('give Pilot 900');
    let spot = { x: 0, z: 0 };
    find: for (let x = 40; x < 120; x += 2) for (let z = -40; z < 60; z += 2) if (placementError('pad', x, z, [], camps) === null) { spot = { x, z }; break find; }
    await c.walkTo(spot.x - 4.5, spot.z);
    const b = await c.act(() => c.send({ t: 'build', m: 'pad', x: spot.x, z: spot.z, rot: 0 }), m => (m.t === 'mods' && m.add?.length === 1) || m.t === 'err');
    if (b.t === 'err') throw new Error(b.msg);
    const noShip = await c.act(() => c.send({ t: 'fly' }), m => m.t === 'err');
    expect(noShip.msg).toMatch(/no rocket yet/);
    await srv.admin('level free 2');
    const noFuel = await c.act(() => c.send({ t: 'fly' }), m => m.t === 'err');
    expect(noFuel.msg).toMatch(/fuel/);
    await srv.admin('fuel free 7');
    const tr = await c.act(() => c.send({ t: 'fly' }), m => m.t === 'travel');
    expect(tr.planet).toBe(1);
    const tp = await c.wait(m => m.t === 'tp');
    expect(onNova(tp.x)).toBe(true);
    c.pos.x = tp.x; c.pos.y = tp.y; c.pos.z = tp.z;
    expect(await srv.admin('level')).toMatch(/rocket level 2/);
    // walking back across space is not possible; flying home from the spaceport is free
    const home = await c.act(() => c.send({ t: 'fly' }), m => m.t === 'travel');
    expect(home.planet).toBe(0);
    const back = await c.wait(m => m.t === 'tp' && !onNova(m.x));
    expect(Math.hypot(back.x - spot.x, back.z - spot.z)).toBeLessThan(8);
    c.close();
  }, 60_000);
});

describe('Libi colony', () => {
  it('Refinery and Cargo Launcher only on Libi; fuel made there is shipped home; colony stages pay once', async () => {
    expect(placementError('refinery', 60, 30, [], camps)).toMatch(/only on Libi/);
    expect(placementError('cargo', 60, 30, [], camps)).toMatch(/only on Libi/);
    const c = await Client.open(srv.port, { 'cf-connecting-ip': '10.14.0.2' });
    await c.join('Colonist');
    await srv.admin('teach Colonist all'); await srv.admin('give Colonist 2000');
    await srv.admin('tp Colonist libi');
    const tp = await c.wait(m => m.t === 'tp' && onNova(m.x));
    c.pos.x = tp.x; c.pos.y = tp.y; c.pos.z = tp.z;
    const taken: { id: number; type: any; x: number; z: number; rot: number; owner: string }[] = [];
    const spot = (type: string) => {
      for (let r = 0; r < 30; r += 2) for (let a = 0; a < 6.28; a += 0.3) {
        const x = 2 * Math.round((NOVA.x + 34 + Math.cos(a) * r) / 2), z = 2 * Math.round((NOVA.z + Math.sin(a) * r) / 2);
        if (placementError(type as any, x, z, taken as any, camps) === null) { taken.push({ id: taken.length, type, x, z, rot: 0, owner: 'colonist' }); return { x, z }; }
      }
      throw new Error('no spot for ' + type);
    };
    const build = async (m: string) => {
      const s = spot(m);
      await c.walkTo(s.x - 3, s.z - 3);
      const r = await c.act(() => c.send({ t: 'build', m, x: s.x, z: s.z, rot: 0 }), x => (x.t === 'mods' && x.add?.length === 1) || x.t === 'err');
      if (r.t === 'err') throw new Error(`${m}: ${r.msg}`);
    };
    await build('solar');
    await srv.admin('fuel free 0');
    const outpost = c.act(() => build('habitat'), m => m.t === 'gain' && /LIBI OUTPOST/.test(m.what));
    expect((await outpost).amount).toBe(200); // the first colony on the planet pays double
    await build('refinery');
    await build('cargo');
    const launch = await c.wait(m => m.t === 'cargo', c.mark(), 15_000);
    expect(onNova(launch.x)).toBe(true);
    const home = await c.wait(m => m.t === 'ready' && (m.r.res?.fuel ?? 0) > 0, 0, 15_000);
    expect(home.r.libi).toBe(1);
    // a new clan (team) reaching the Outpost again pays nothing more to the same player
    const mark = c.mark();
    await c.act(() => c.send({ t: 'clan', act: 'create', name: 'Libi Hoppers', tag: 'HOP' }), m => m.t === 'clans');
    await new Promise(r => setTimeout(r, 2500));
    expect(c.msgs.slice(mark).some(m => m.t === 'gain' && /LIBI/.test(m.what))).toBe(false);
    c.close();
  }, 90_000);
});
