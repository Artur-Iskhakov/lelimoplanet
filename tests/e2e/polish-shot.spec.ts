// Quality pass screenshots (LEO_SHOTS=<folder>): Molly's challenge in a lesson; build-mode ranges, construction and a siege with the wave preview.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { test, type Page } from '@playwright/test';
import { startServer } from '../helpers';
const dir = process.env.LEO_SHOTS;
test.skip(!dir, 'shots only');
test.use({ launchOptions: { args: [] } });
const shot = (page: Page, name: string) => page.screenshot({ path: `${dir}/${name}.png`, timeout: 15_000 }).catch(e => console.log('shot failed', name, e.message));

test('lesson challenge', async ({ page }) => {
  test.setTimeout(120_000);
  const port = 5250 + Math.floor(Math.random() * 50);
  const vite: ChildProcess = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    for (let i = 0; i < 60; i++) { try { await page.goto(`http://localhost:${port}/harness.html`); break; } catch { await page.waitForTimeout(500); } }
    await page.waitForSelector('.levelpick');
    await page.locator('.levelcard').first().click();
    await page.locator('.labcard', { hasText: 'Energy Lab' }).click();
    await page.locator('.node b', { hasText: 'Electric Power' }).click();
    await shot(page, 'p01-challenge');
    const slider = page.locator('.lesson input[type=range]');
    await slider.evaluate((el: HTMLInputElement) => { el.value = '3'; el.dispatchEvent(new Event('input', { bubbles: true })); });
    await page.waitForTimeout(1000);
    await shot(page, 'p02-challenge-solved');
    console.log('challenge:', await page.locator('.challenge').textContent());
    // ⚡ Molly Arcade
    await page.locator('.lesson').waitFor();
    await page.evaluate(() => (window as any).__ui.set({ node: null, lab: 'matheng' }));
    await page.locator('.arcadecard .pill').click();
    for (let k = 0; k < 9; k++) {
      await page.evaluate(() => { const w = window as any; const A = w.__arc; w.__ui.send({ t: 'arcade', act: 'answer', a: A.i === 3 ? -1 : A.qs[A.i].a }); });
      await page.waitForTimeout(80);
    }
    await shot(page, 'p07-arcade');
    await page.evaluate(() => (window as any).__ui.send({ t: 'arcade', act: 'end' }));
    await page.waitForTimeout(200);
    await shot(page, 'p08-arcade-done');
    await page.evaluate(() => (window as any).__ui.set({ labOpen: false, newsOpen: true }));
    await page.waitForTimeout(300);
    await shot(page, 'p00-news');
  } finally { vite.kill(); }
});

test('build ranges + siege preview', async ({ page }) => {
  test.setTimeout(240_000);
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-polish-'));
  const modules = [
    { id: 1, type: 'turret', x: 40, z: 20, rot: 0, owner: 'lev' }, { id: 2, type: 'turret', x: 52, z: 28, rot: 0, owner: 'lev' },
    { id: 3, type: 'solar', x: 46, z: 24, rot: 0, owner: 'lev' }, { id: 4, type: 'oxygen', x: 44, z: 28, rot: 0, owner: 'lev' },
    { id: 5, type: 'wall', x: 38, z: 30, rot: 0, owner: 'lev' }, { id: 6, type: 'wall', x: 40.5, z: 30, rot: 0, owner: 'lev' }, { id: 7, type: 'habitat', x: 50, z: 20, rot: 0, owner: 'lev' },
  ];
  fs.writeFileSync(path.join(d, 'world.json'), JSON.stringify({ modules, nextId: 8, landed: false }));
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.3', LEO_SIEGE_FIRST: '99999' }, d);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  await srv.admin('tp Lev 30 14');
  for (let i = 0; i < 10; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(250); }
  const frame = async (name: string, cam?: number[]) => {
    await page.evaluate(async c => {
      const l = (window as any).__leo, e = l.engine; e.renderer.shadowMap.enabled = false;
      (window as any).__steps = 8; await new Promise(r => setTimeout(r, 500));
      if (c) { e.camera.position.set(c[0], c[1], c[2]); e.camera.lookAt(c[3], c[4], c[5]); e.camera.updateMatrixWorld(); }
      e.__render(e.scene, e.camera);
      const img = (document.getElementById('shotbg') as HTMLImageElement) ?? Object.assign(document.createElement('img'), { id: 'shotbg' });
      img.src = e.renderer.domElement.toDataURL('image/png');
      Object.assign(img.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: '1' });
      document.body.prepend(img); await new Promise(r => setTimeout(r, 200));
    }, cam);
    await shot(page, name);
  };
  // 🏗️ the building card: stand next to the Solar Panel and look at it
  await srv.admin('tp Lev 45 21');
  for (let i = 0; i < 6; i++) { await page.evaluate(() => { const l = (window as any).__leo; l.me.camYaw = Math.atan2(46 - l.me.x, 24 - l.me.z); (window as any).__steps = 10; }); await page.waitForTimeout(250); }
  await frame('p06-building-card');
  console.log('card:', await page.locator('#bcard').textContent());
  // build mode: my turret ranges + the ghost's range
  await page.evaluate(() => { const l = (window as any).__leo; l.base.setActive(true); for (l.base.sel = 0; l.base.selected.id !== 'turret'; l.base.sel++); l.me.camYaw = Math.atan2(46 - l.me.x, 24 - l.me.z); });
  await frame('p03-build-ranges', [22, 34, 2, 44, 0, 24]);
  await page.evaluate(() => { (window as any).__leo.base.setActive(false); });
  // siege with the wave preview
  console.log(await srv.admin('siege'));
  await page.waitForFunction(() => !document.getElementById('h-siege')!.classList.contains('hidden'), null, { polling: 300, timeout: 20_000 });
  await frame('p04-siege-warn');
  console.log('objective', await page.evaluate(() => { const o = (window as any).__leo.objective; return JSON.stringify({ t: o.target, off: o.off, pill: document.querySelector('.objpill')?.className }); }));
  // a teammate ping
  await page.keyboard.press('KeyI');
  await page.waitForTimeout(300);
  await frame('p05-ping');
  await srv.stop();
});
