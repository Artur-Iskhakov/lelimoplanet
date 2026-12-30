// 💬 Quick chat: Enter opens a grid of ready phrases, a click or a key sends one, there is no text box anywhere on the plaza.
import { expect, test } from '@playwright/test';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

test('Enter, pick a phrase by key and by click; both players see it; no typing', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.seen.talker', '1'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'Talker'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.waitForFunction(() => { const u = (window as any).__ui; if (u.state.intro >= 0 || u.state.tutorial >= 0) { u.set({ intro: -1, tutorial: -1 }); return true; } return false; }, null, { timeout: 10_000, polling: 200 }).catch(() => {});
  const friend = await Client.open(srv.port); await friend.join('Friend');

  const box = page.getByRole('dialog', { name: 'Say something' });
  await page.keyboard.press('Enter');
  await expect(box).toBeVisible();
  await expect(box.locator('#say-grid button')).toHaveCount(12);
  await expect(box.locator('input, textarea, [contenteditable]')).toHaveCount(0);
  await expect(page.locator('#hud input, #hud textarea')).toHaveCount(0);
  const small = await box.locator('button').evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length);
  expect(small, 'controls under 44 px').toBe(0);
  await page.screenshot({ path: process.env.SAY_SHOT ?? 'test-results/quickchat.png' });

  await friend.act(() => page.keyboard.press('Digit2'), m => m.t === 'say' && m.k === 'follow' && m.from === 'Talker');
  await expect(box).toBeHidden();
  await expect(page.locator('#chatlog')).toContainText('Follow me!');

  await page.keyboard.press('Enter');
  await friend.act(() => box.getByRole('button', { name: 'Great job, thank you!' }).click(), m => m.t === 'say' && m.k === 'great');
  await expect(box).toBeHidden();

  friend.send({ t: 'say', k: 'coming' });
  await expect(page.locator('#chatlog')).toContainText("I'm coming!");

  await page.keyboard.press('Enter'); await expect(box).toBeVisible();
  await page.keyboard.press('Escape'); await expect(box).toBeHidden();
  friend.close();
});
