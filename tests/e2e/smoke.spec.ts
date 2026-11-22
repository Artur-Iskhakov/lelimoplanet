// Browser smoke test: the page loads, a player joins, the HUD shows, and there are no page errors.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('join the game in a real browser', async ({ page }) => {
  const srv = await startServer();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'Smoke');
  await page.fill('#f-pin', '1234');
  await page.click('#f-join');
  await expect(page.locator('#hud')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#h-mission')).toContainText('HQ mission');
  expect(await page.evaluate(() => !!(window as any).__leo)).toBe(true);
  expect(errors).toEqual([]);
  await srv.stop();
});
