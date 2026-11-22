// 🪐 A Libi Planet colony: Crystal Refinery, Cargo Launcher and the HUD (runs only with LEO_SHOTS=<folder>; PRESET=low|medium).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from '@playwright/test';
import { startServer } from '../helpers';
test.skip(!process.env.LEO_SHOTS, 'shots only');
test('libi shot', async ({ page }) => {
  test.setTimeout(240_000);
  const preset = process.env.PRESET ?? 'low';
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-libi-'));
  const modules = [
    { id: 1, type: 'solar', x: 1234, z: 0, rot: 0, owner: 'lev' }, { id: 2, type: 'habitat', x: 1238, z: 0, rot: 0, owner: 'lev' },
    { id: 3, type: 'refinery', x: 1232, z: 4, rot: 0, owner: 'lev' }, { id: 4, type: 'cargo', x: 1238, z: 6, rot: 0, owner: 'lev' },
  ];
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules, nextId: 5, landed: false }));
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.3', LEO_INCOME_EVERY: '3' }, dir);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('seen.lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; }, preset);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  if (preset !== 'low') await page.waitForFunction(() => (window as any).__leo.models.has('cargo'), null, { polling: 500, timeout: 60_000 });
  await srv.admin('tp Lev 1228 -6');
  for (let i = 0; i < 20; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(300); }
  const shot = await page.evaluate(() => {
    const l = (window as any).__leo, cam = l.engine.camera, r = l.engine.renderer; r.shadowMap.enabled = false;
    cam.position.set(1230, 9.5, 12); cam.lookAt(1236, 4.5, 3); cam.updateMatrixWorld();
    l.env.update(0.016, cam, cam.position);
    l.engine.__render(l.engine.scene, cam);
    return r.domElement.toDataURL('image/png');
  });
  fs.writeFileSync(`${process.env.LEO_SHOTS}/libi-${preset}.png`, Buffer.from(shot.split(',')[1], 'base64'));
  console.log('HUD', await page.evaluate(() => [...document.querySelectorAll('.g.res')].map(e => e.textContent).join(' | ')));
  await srv.stop();
});
