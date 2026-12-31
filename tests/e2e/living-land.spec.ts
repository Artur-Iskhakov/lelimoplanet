// 🌱 Living land (docs/specs/living-land.md): a colony is awake right at login, a new machine wakes the land step by step.
// With LEO_SHOTS=<folder> it also writes before / after pictures and the frame numbers.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { MODULE_INDEX, placementError, type ModuleId, type Placed } from '../../shared/buildings';
import { biomeAt, heightAt } from '../../shared/terrain';
import { camps } from '../../shared/world';

const OUT = process.env.LEO_SHOTS;
/** offsets of a small colony (5 generators, 2 pumps, 4 greenhouses, 2 domes) from its pump */
const PLAN: [ModuleId, number, number][] = [
  ['pump', 0, 0], ['pump', 0, 6], ['solar', -4, -4], ['solar', -4, 4], ['solar', -8, 10], ['solar', -14, 4], ['solar', -14, -6], ['solar', -18, 0],
  ['greenhouse', -8, 0], ['greenhouse', -8, -8], ['greenhouse', -14, 10], ['greenhouse', -20, 6], ['habitat', -14, -1], ['habitat', -2, 12],
  ['oxygen', -4, 0], ['oxygen', -18, -6], ['oxygen', -10, 5], ['oxygen', -4, -8], ['oxygen', -20, 12],
];
function colony(): { x: number; z: number; mods: Placed[] } {
  for (let x = 130; x > 60; x -= 2) for (let z = -50; z < 60; z += 2) {
    if (biomeAt(x, z) !== 0) continue;
    const mods: Placed[] = [];
    for (const [type, dx, dz] of PLAN) if (!placementError(type, x + dx, z + dz, mods, camps)) mods.push({ id: mods.length + 1, type, x: x + dx, z: z + dz, rot: 0, owner: 'lev' });
    if (mods.length === PLAN.length) return { x, z, mods };
  }
  throw new Error('no place for the colony');
}
const C = colony();

async function open(page: Page, mods: Placed[], preset = 'low', extra: Record<string, string> = {}): Promise<TestServer> {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-land-'));
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules: mods, nextId: 100, landed: false }));
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25', LEO_SIEGE_FIRST: '99999', ...extra }, dir);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; }, preset);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  return srv;
}
const steps = (page: Page, n: number) => page.evaluate(async n => { const w = window as any; w.__steps = n; while (w.__steps > 0) await new Promise(r => setTimeout(r, 30)); }, n);
/** run the land alone for some seconds (a software-GPU frame is slow, the land does not need the picture) */
const pass = (page: Page, s: number) => page.evaluate(([s, x, z]) => { const l = (window as any).__leo; for (let t = 0; t < s; t += 0.125) l.land.update(0.125, { x, z }); }, [s, C.x - 10, C.z] as const);
const look = (page: Page) => page.evaluate(([x, z]) => { const l = (window as any).__leo; return { ...l.land.state(), here: l.world.lifeAt(x, z), far: l.world.lifeAt(x - 60, z) }; }, [C.x - 8, C.z] as const);
const snapOf = (m: Placed) => [m.id, MODULE_INDEX[m.type], m.x, m.z, m.rot, m.owner, 1, 100, 0, 0];

test('a team with a colony logs in to land that is already awake', async ({ page }) => {
  const srv = await open(page, C.mods);
  try {
    await steps(page, 2);
    const s = await look(page);
    expect(s.here).toBeGreaterThan(0.95);
    expect(s.far).toBe(0);
    expect(s.patches.every((p: any) => p.k === 1)).toBe(true);
    expect(s.ponds.length).toBe(1);
    await expect(page.locator('#toasts')).not.toContainText(/Wild plants|pond is filling|sky is clearing/);
  } finally { await srv.stop(); }
});

test('new machines wake the land step by step, a removed greenhouse lets it sleep', async ({ page }) => {
  const srv = await open(page, []);
  try {
    await steps(page, 2);
    expect((await look(page)).here).toBe(0);
    await page.waitForTimeout(3200); // after the first 3 s every change is animated
    const add = (list: Placed[]) => page.evaluate(m => { const l = (window as any).__leo; l.base.apply(m, true); l.land.changed(); }, list.map(snapOf));
    await add(C.mods);
    await pass(page, 1.5);
    const early = await look(page);
    await pass(page, 20);
    const late = await look(page);
    const k = (s: any) => s.patches.filter((p: any) => p.kind === 'life').reduce((a: number, p: any) => a + p.r, 0);
    expect(k(early)).toBeGreaterThan(0);
    expect(k(early)).toBeLessThan(k(late) * 0.8);
    expect(late.here).toBeGreaterThan(0.95);
    expect(late.dust).toBeLessThan(early.dust);
    await expect(page.locator('#toasts')).toContainText('Wild plants wake up');
    await page.evaluate(ids => { const l = (window as any).__leo; l.base.remove(ids); l.land.changed(); }, C.mods.map(m => m.id));
    await pass(page, 30);
    expect(await look(page)).toMatchObject({ here: 0, patches: [], ponds: [] });
  } finally { await srv.stop(); }
});

for (const preset of ['low', 'medium']) for (const [name, mods] of [['before', []], ['after', C.mods]] as const) test(`shots ${preset} ${name}`, async ({ page }) => {
  test.skip(!OUT, 'shots only');
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  const srv = await open(page, [...mods], preset);
  try {
    await srv.admin(`tp Lev ${C.x - 28} ${C.z - 4}`);
    await steps(page, 12);
    await page.waitForTimeout(3000);
    await page.evaluate(() => { (window as any).__leo.objective.off = true; });
    await steps(page, 1);
    const y = heightAt(C.x - 10, C.z), px = C.x, pz = C.z;
    const cams = [[px - 34, y + 7, pz - 14, px - 8, y + 1, pz + 1], [px + 8, y + 5, pz - 12, px - 8, y + 1, pz + 4], [px - 10, y + 32, pz + 40, px - 10, y, pz], [14, 7, 20, 0, 3, 0]];
    const res = await page.evaluate(async ([cams, x, z]) => {
      const l = (window as any).__leo, e = l.engine, out: any[] = [];
      for (const [i, k] of (cams as number[][]).entries()) {
        const f = i === 3 ? { x: 0, y: 2, z: 0 } : { x: x as number, y: k[1], z: z as number };
        for (let t = 0; t < 12; t += 0.25) l.land.update(0.25, f);
        e.camera.position.set(k[0], k[1], k[2]); e.camera.lookAt(k[3], k[4], k[5]); e.camera.updateMatrixWorld();
        l.env.update(0.016, e.camera, f); e.followLight(f.x, f.y, f.z, l.env.lightDir);
        const info = e.renderer.info; info.autoReset = false; info.reset();
        e.render(0);
        out.push({ url: e.renderer.domElement.toDataURL('image/png'), calls: info.render.calls, tris: info.render.triangles });
      }
      const t0 = performance.now(); for (let i = 0; i < 20; i++) l.land.paint([0, 0, 310, 310]); const full = (performance.now() - t0) / 20;
      const c = [Math.round((x as number + 310) / 2), Math.round((z as number + 310) / 2)], t1 = performance.now();
      for (let i = 0; i < 200; i++) l.land.paint([c[0] - 14, c[1] - 14, c[0] + 14, c[1] + 14]);
      return { out, full, one: (performance.now() - t1) / 200 };
    }, [cams, C.x - 10, C.z] as const);
    res.out.forEach((s: any, i: number) => { fs.writeFileSync(`${OUT}/${preset}-${name}-${i}.png`, Buffer.from(s.url.split(',')[1], 'base64')); });
    console.log(preset, name, JSON.stringify(res.out.map((s: any) => [s.calls, s.tris])), 'paint all', res.full.toFixed(2), 'ms, one patch', res.one.toFixed(3), 'ms');
  } finally { await srv.stop(); }
});
