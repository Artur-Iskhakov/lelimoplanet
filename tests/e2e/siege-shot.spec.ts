import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from '@playwright/test';
import { startServer } from '../helpers';
test.skip(!process.env.LEO_SHOTS, 'shots only');
test('siege shot', async ({ page }) => {
  test.setTimeout(200_000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-siege-'));
  const modules = []; let id = 1;
  for (let i = 0; i < 4; i++) modules.push({ id: id++, type: 'wall', x: 40 + i * 2.5, z: 10, rot: 0, owner: 'lev' });
  for (const t of ['solar', 'oxygen', 'turret', 'habitat']) modules.push({ id: id++, type: t, x: 40 + (id % 4) * 5, z: 18, rot: 0, owner: 'lev' });
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules, nextId: id, landed: false }));
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_SIEGE_FAST: '1', LEO_SIEGE_FIRST: '99999', LEO_FREEZE_PHASE: '0.3' }, dir);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('seen.lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await srv.admin('tp Lev 46 2');
  await srv.admin('siege');
  for (let i = 0; i < 24; i++) {
    await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(250);
    if (i % 6 !== 5) continue;
    const png = await page.evaluate(() => {
      const l = (window as any).__leo, cam = l.engine.camera;
      cam.position.set(58, 16, 2); cam.lookAt(45, 0, 15); cam.updateMatrixWorld();
      l.engine.__render(l.engine.scene, cam);
      return [l.engine.renderer.domElement.toDataURL('image/png'), [...l.bots.values()].filter((b: any) => b.snap[8]).length];
    });
    console.log('BOTS', i, png[1]);
    fs.writeFileSync(`${process.env.LEO_SHOTS}/siege-${i}.png`, Buffer.from((png[0] as string).split(',')[1], 'base64'));
  }
  const png = await page.evaluate(() => {
    const l = (window as any).__leo, cam = l.engine.camera;
    cam.position.set(58, 16, 2); cam.lookAt(45, 0, 15); cam.updateMatrixWorld();
    l.engine.__render(l.engine.scene, cam);
    return l.engine.renderer.domElement.toDataURL('image/png');
  });
  fs.writeFileSync(`${process.env.LEO_SHOTS}/siege.png`, Buffer.from(png.split(',')[1], 'base64'));
  await srv.stop();
});
