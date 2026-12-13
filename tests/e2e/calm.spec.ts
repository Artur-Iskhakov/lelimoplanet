// VS-00c: Calm lights + mute controls exist, are >= 44 px, persist, and prefers-reduced-motion turns calm on.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

const big = async (loc: import('@playwright/test').Locator) => {
  const b = await loc.boundingBox();
  expect(b).not.toBeNull();
  expect(b!.width).toBeGreaterThanOrEqual(44);
  expect(b!.height).toBeGreaterThanOrEqual(44);
};

test('Esc menu: Calm lights and mute are 44 px, reduced motion turns calm on', async ({ page }) => {
  const srv = await startServer();
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.evaluate(() => document.getElementById('menu')!.classList.remove('hidden'));
  await big(page.locator('#m-calm'));
  await big(page.locator('#m-mute'));
  await expect(page.locator('#m-calm')).toHaveAttribute('aria-pressed', 'true');
  await page.locator('#m-mute').click();
  await expect(page.locator('#m-mute')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => localStorage.getItem('leo.muted'))).toBe('1');
  await srv.stop();
});

test('Esc menu: Calm lights is off by default and the choice is remembered', async ({ page }) => {
  const srv = await startServer();
  const url = `http://127.0.0.1:${srv.port}/?test=1#pass=test`;
  await page.addInitScript(() => { try { if (!localStorage.getItem('leo.preset')) localStorage.setItem('leo.preset', 'low'); } catch { /* */ } });
  await page.goto(url);
  await page.evaluate(() => document.getElementById('menu')!.classList.remove('hidden'));
  await expect(page.locator('#m-calm')).toHaveAttribute('aria-pressed', 'false');
  await page.locator('#m-calm').click();
  await expect(page.locator('#m-calm')).toHaveAttribute('aria-pressed', 'true');
  // Root cause of the CI failure: page.reload() aborted the game's own in-flight loads (world, models, websocket) under load.
  // Same device = same browser context, so a NEW page checks persistence without aborting anything.
  const again = await page.context().newPage();
  await page.close();
  await again.goto(url, { waitUntil: 'domcontentloaded' });
  await again.evaluate(() => document.getElementById('menu')!.classList.remove('hidden'));
  await expect(again.locator('#m-calm')).toHaveAttribute('aria-pressed', 'true');
  await srv.stop();
});

test('Neuro Lab bar: Calm lights and mute are 44 px; reduced motion turns calm on', async ({ page }) => {
  test.setTimeout(90_000);
  const srv = await startServer();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
  const calm = page.getByTestId('calm-toggle'), mute = page.getByTestId('mute-toggle');
  await expect(calm).toBeVisible({ timeout: 60_000 });
  await big(calm);
  await big(mute);
  await expect(calm).toHaveAttribute('aria-pressed', 'true');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await srv.stop();
});
