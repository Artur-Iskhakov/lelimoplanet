// Draw calls with a big base (no building limit any more). Runs only with LEO_PERF=1.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test.skip(!process.env.LEO_PERF, 'set LEO_PERF=1');

test('draw calls stay low with 300 buildings', async ({ page }) => {
  test.setTimeout(300_000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-perf-'));
  const types = ['solar', 'oxygen', 'pump', 'greenhouse', 'habitat', 'turret', 'wall', 'school', 'gym', 'lamp', 'battery', 'gate', 'shieldgen', 'mine', 'fuelplant'];
  const modules = [];
  let id = 1;
  for (let i = 0; i < 20; i++) for (let j = 0; j < 15; j++) modules.push({ id: id++, type: types[(i + j) % types.length], x: 20 + i * 5, z: -35 + j * 5, rot: 0, owner: 'builder', lvl: 1 + ((i * 7 + j) % 3) });
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules, nextId: id, landed: false }));
  const srv = await startServer({ LEO_NO_BOTS: '1' }, dir);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  // software WebGL is slow: draw nothing while the game loads, then measure ONE real frame
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await srv.admin('tp Lev 10 0');
  await page.evaluate(() => { (window as any).__steps = 30; });
  await page.waitForTimeout(4000);
  const info = await page.evaluate(() => {
    const l = (window as any).__leo, r = l.engine.renderer;
    let meshes = 0; l.engine.scene.traverse((o: any) => { if (o.isMesh && o.visible) meshes++; });
    const per: Record<string, number> = {};
    for (const e of l.base.mods.values()) { let n = 0; e.obj.traverse((o: any) => { if (o.isMesh) n++; }); per[e.p.type] = n; }
    let modMeshes = 0; for (const e of l.base.mods.values()) e.obj.traverse((o: any) => { if (o.isMesh) modMeshes++; });
    const sh = r.shadowMap.enabled;
    r.info.autoReset = false; r.info.reset(); r.shadowMap.enabled = false;
    l.engine.__render(l.engine.scene, l.engine.camera);
    const noShadow = r.info.render.calls; r.shadowMap.enabled = sh; r.shadowMap.needsUpdate = true;
    r.info.autoReset = false; r.info.reset();
    l.engine.__render(l.engine.scene, l.engine.camera);
    return { batchCalls: l.base.batch.drawCalls, calls: r.info.render.calls, noShadow, tris: r.info.render.triangles, meshes, modMeshes, per, mods: l.base.mods.size };
  });
  console.log('PERF', JSON.stringify(info));
  if (process.env.LEO_SHOTS) {
    const png = await page.evaluate(() => {
      const l = (window as any).__leo, cam = l.engine.camera;
      cam.position.set(14, 8, -12); cam.lookAt(30, 1, -22); cam.updateMatrixWorld();
      l.engine.__render(l.engine.scene, cam);
      return l.engine.renderer.domElement.toDataURL('image/png');
    });
    fs.writeFileSync(`${process.env.LEO_SHOTS}/perf-buildings.png`, Buffer.from(png.split(',')[1], 'base64'));
  }
  expect(info.mods).toBe(300);
  expect(info.batchCalls).toBeLessThan(80); // ~9 kinds × a few parts, not ~1400 meshes
  expect(info.calls).toBeLessThan(700);
  await srv.stop();
});
