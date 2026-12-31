// 🗺️ The big map (M): opens over the game with my base on it, M and Esc close it, a panel closes it.
import { expect, test } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer(); });
test.afterAll(() => srv.stop());

test('M opens and closes the big map; Esc closes it and does not open the menu', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'Mapper'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => (window as any).__ui.state.intro >= 0, null, { polling: 200, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1, newsOpen: false }));
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 200, timeout: 30_000 });
  const map = page.locator('#bigmap');
  await page.keyboard.press('KeyM'); await expect(map).toBeVisible();
  const box = (await map.boundingBox())!;
  expect(box.y).toBeGreaterThanOrEqual(0); expect(box.y + box.height).toBeLessThanOrEqual(720);
  await expect.poll(() => page.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('#bigmap canvas')!; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 400) if (d[i]) n++; return n; }), { timeout: 30_000 }).toBeGreaterThan(500);
  if (process.env.LEO_SHOTS) await page.screenshot({ path: `${process.env.LEO_SHOTS}/bigmap.png` });
  await page.keyboard.press('KeyM'); await expect(map).toBeHidden();
  await page.keyboard.press('KeyM'); await expect(map).toBeVisible();
  await page.keyboard.press('Escape'); await expect(map).toBeHidden(); await expect(page.locator('#menu')).toBeHidden();
});
