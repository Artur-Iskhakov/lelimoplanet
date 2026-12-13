// VS-11 [PW]: an emotion icon appears above the hero on a game event (Medium graphics, Finn v2 loaded).
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('hero shows an emotion icon on a game event', async ({ page }) => {
  test.setTimeout(120_000);
  const srv = await startServer();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'medium'); localStorage.setItem('leo.species', '1'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'Emo');
  await page.fill('#f-pin', '1234');
  await page.click('#f-join');
  await expect(page.locator('#hud')).toBeVisible({ timeout: 30_000 });
  // a new player starts with the story intro: its camera sees the whole island, and on SwiftShader each of those frames
  // takes seconds, so the 30 s wait below polled only ~2 times and timed out. Skip it, as the other specs do.
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  await page.waitForFunction(() => (window as any).__leo.myAvatar.heroState().loaded, null, { timeout: 60_000 });
  expect(await page.evaluate(() => (window as any).__leo.myAvatar.emoteState())).toMatchObject({ emotion: null, bubble: false });
  const st = await page.evaluate(() => { const l = (window as any).__leo; l.gameEvent('coin'); return l.myAvatar.emoteState(); });
  expect(st).toMatchObject({ emotion: 'happy', bubble: true, drawCalls: 1 });
  // the face morph blends in over a few frames
  await page.waitForFunction(() => { const l = (window as any).__leo; l.__steps = 0; (window as any).__steps = 4; return l.myAvatar.heroState().morph === 'happy'; }, null, { timeout: 30_000, polling: 300 });
  // one LOD at a time, face morph agrees with the icon
  expect(await page.evaluate(() => (window as any).__leo.myAvatar.heroState())).toMatchObject({ lod0: true, lod1: false, morph: 'happy' });
  expect(errors).toEqual([]);
  await srv.stop();
});
