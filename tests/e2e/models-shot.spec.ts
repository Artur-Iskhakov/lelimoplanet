// 🎨 Medium graphics with the professional models (runs only with LEO_SHOTS=<folder>).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from '@playwright/test';
import { startServer } from '../helpers';
test.skip(!process.env.LEO_SHOTS, 'shots only');
test('models shot', async ({ page }) => {
  test.setTimeout(270_000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-models-'));
  const types = ['solar', 'oxygen', 'pump', 'greenhouse', 'habitat', 'turret', 'battery', 'beacon', 'school', 'gym', 'mine', 'fuelplant', 'wall', 'lamp'];
  const modules = []; let id = 1;
  types.forEach((t, i) => modules.push({ id: id++, type: t, x: 30 + (i % 5) * 7, z: -30 + Math.floor(i / 5) * 7, rot: 0, owner: 'lev' }));
  modules.push({ id: id++, type: 'pad', x: 66, z: -16, rot: 0, owner: 'lev' });
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules, nextId: id, landed: false }));
  const srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: process.env.NOBOTS ?? '' }, dir);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'medium'); localStorage.setItem('seen.lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  page.on('console', m => { if (/model|rror/i.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  console.log('STEP loaded');
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.waitForFunction(() => (window as any).__leo.models.has('habitat'), null, { polling: 500, timeout: 60_000 });
  console.log('STEP models ready'); await page.waitForTimeout(3000);
  await srv.admin('tp Lev 20 -20');
  for (let i = 0; i < 4; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(500); }
  await page.evaluate(() => { const r = (window as any).__leo.engine.renderer; r.shadowMap.enabled = false; }); // software GL: skip the shadow pass
  const shots = await page.evaluate(() => {
    const l = (window as any).__leo, cam = l.engine.camera, out: string[] = [];
    const bot = [...l.bots.values()].find((b: any) => b.snap[8] && b.snap[1] === 0);
    const views: number[][] = [[22, 12, -42, 46, -20], [-10, 30, 60, 30, 100]];
    if (bot) { const p = bot.view.root.position; views.push([p.x + 2.5, p.y + 1.6, p.z + 2.5, p.x, p.z, p.y + 0.6]); }
    const info: any[] = [];
    for (const [px, py, pz, lx, lz, ly] of views) {
      cam.position.set(px, py, pz); cam.lookAt(lx, ly ?? 1, lz); cam.updateMatrixWorld();
      l.world.cullTrees(px, pz);
      const r = l.engine.renderer; r.info.autoReset = false; r.info.reset();
      l.engine.__render(l.engine.scene, cam);
      info.push([r.info.render.calls, r.info.render.triangles]);
      out.push(l.engine.renderer.domElement.toDataURL('image/png'));
    }
    return { out, info };
  });
  console.log('STEP info', JSON.stringify(shots.info));
  shots.out.forEach((s: string, i: number) => fs.writeFileSync(`${process.env.LEO_SHOTS}/models-${i}.png`, Buffer.from(s.split(',')[1], 'base64')));
  await srv.stop();
});
