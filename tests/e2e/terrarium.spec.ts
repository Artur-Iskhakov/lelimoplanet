// 🪱 The Worm Terrarium in a real browser: the prompt, E = tap, the worms back up, less with many taps.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('tap the glass of a Worm Terrarium', async ({ page }) => {
  test.setTimeout(150_000);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'leo-terra-'));
  fs.writeFileSync(path.join(dir, 'world.json'), JSON.stringify({ modules: [{ id: 1, type: 'terrarium', x: 24, z: -20, rot: 0, owner: 'lev' }], nextId: 2, landed: false }));
  const srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1' }, dir);
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 })); // no story or tutorial over the game keys (as in the other tests)
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await srv.admin('tp Lev 24 -17.6');
  const step = (n: number) => page.evaluate(k => { (window as any).__steps = k; }, n);
  await page.waitForFunction(() => { (window as any).__steps = 1; return /TAP THE GLASS/.test(document.getElementById('prompt')!.textContent ?? ''); }, null, { polling: 300, timeout: 30_000 });
  const worms = () => page.evaluate(() => { const w = (window as any).__leo.worms; return { n: w.mesh.count, back: w.backing(1) }; });
  expect((await worms()).n).toBe(5 * 18);
  const line = page.locator('#toasts .tapglass');
  await page.keyboard.press('KeyE');
  await expect(line).toContainText('crawl backwards');
  const first = (await worms()).back; expect(first).toBeGreaterThan(0.2);
  for (let i = 0; i < 8; i++) { await page.waitForFunction(n => performance.now() - n > 820, await page.evaluate(() => performance.now()), { polling: 50 }); await page.keyboard.press('KeyE'); }
  await expect(line).toHaveCount(1);
  await expect(line).toContainText('got used to the tap');
  await step(2);
  if (process.env.LEO_SHOTS) {
    const shots = await page.evaluate(() => { const l = (window as any).__leo, cam = l.engine.camera, y = l.base.terrariums()[0].y; return [[26.4, 2.3, -17.6], [24.9, 1.9, -18.7]].map(([x, dy, z]) => { cam.position.set(x, y + dy, z); cam.lookAt(24, y + 0.8, -20); cam.updateMatrixWorld(); l.engine.__render(l.engine.scene, cam); return l.engine.renderer.domElement.toDataURL('image/png'); }); });
    shots.forEach((s: string, i: number) => { fs.writeFileSync(`${process.env.LEO_SHOTS}/terrarium-${i}.png`, Buffer.from(s.split(',')[1], 'base64')); });
  }
  // the 20th building has its own key in Build Mode
  await page.keyboard.press('KeyC'); await page.keyboard.press('Slash'); await step(20);
  await expect(page.locator('#palette .bp.on .key')).toHaveText('/');
  await expect(page.locator('#palette .bp-desc')).toContainText('Worm Terrarium');
  expect(errors).toEqual([]);
  await srv.stop();
});
