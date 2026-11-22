// A look at the planet Nova (runs only with LEO_SHOTS=<folder>).
import fs from 'node:fs';
import { test } from '@playwright/test';
import { startServer } from '../helpers';
test.skip(!process.env.LEO_SHOTS, 'shots only');
test('nova shot', async ({ page }) => {
  test.setTimeout(200_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.3' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('seen.lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await srv.admin('tp Lev nova');
  for (let i = 0; i < 12; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(250); }
  const shots = await page.evaluate(() => {
    const l = (window as any).__leo, cam = l.engine.camera, out: string[] = [];
    for (const [px, py, pz, lx, lz] of [[1215, 9, 25, 1200, -5], [1160, 30, 120, 1200, 0], [1240, 6, -40, 1160, -90]]) {
      cam.position.set(px, py, pz); cam.lookAt(lx, 3, lz); cam.updateMatrixWorld();
      l.env.update(0.016, cam, cam.position);
      l.engine.__render(l.engine.scene, cam);
      out.push(l.engine.renderer.domElement.toDataURL('image/png'));
    }
    return out;
  });
  shots.forEach((s, i) => fs.writeFileSync(`${process.env.LEO_SHOTS}/nova-${i}.png`, Buffer.from(s.split(',')[1], 'base64')));
  await srv.stop();
});
