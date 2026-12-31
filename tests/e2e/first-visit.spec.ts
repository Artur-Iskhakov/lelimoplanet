// The first five minutes of a new scout: the LAND button is on the screen, the story shows space, the tutorial works without a mouse
// pointer (it is locked in the game), one goal at a time, and all three task cards of the docked Institute panel can be read.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('first visit: login, story, first coins, tutorial by keyboard, task cards', async ({ page }) => {
  test.setTimeout(180_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const ui = (patch: Record<string, unknown>) => page.evaluate(p => (window as any).__ui.set(p), patch);
  const state = (k: string) => page.evaluate(k => (window as any).__ui.state[k], k);
  const view = () => page.evaluate(() => document.querySelector<HTMLElement>('#game canvas')!.dataset.view);
  try {
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    // the button is on the screen without scrolling, on a small laptop and on a very low window too
    for (const height of [800, 720, 560]) {
      await page.setViewportSize({ width: 1280, height });
      await expect(page.locator('#f-join')).toBeInViewport({ ratio: 1 });
    }
    // the callsign and the PIN are on the screen too, without scrolling the form, on every small laptop window
    for (const [width, height] of [[1366, 650], [1280, 720], [1280, 600], [1024, 600]]) {
      await page.setViewportSize({ width, height });
      for (const id of ['#f-name', '#f-pin', '#f-join']) await expect(page.locator(id), `${id} at ${width}x${height}`).toBeInViewport({ ratio: 1 });
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(page.locator('#f-name-hint')).toBeInViewport({ ratio: 1 });
    // a name in another alphabet: the message says which letters work
    await page.fill('#f-name', 'Лев'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await expect(page.locator('#f-err')).toContainText('English letters');
    await page.fill('#f-pin', '');
    // a missing PIN: the message is on the screen and the cursor is in the right box
    await page.fill('#f-name', 'FirstKid'); await page.click('#f-join');
    await expect(page.locator('#f-err')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#f-pin')).toBeFocused();
    await page.fill('#f-pin', '1234'); await page.click('#f-join');

    // the story: three panels in space, then the plaza; the mouse is free, so its bubble can be clicked
    await page.waitForFunction(() => (window as any).__ui.state.intro >= 0, null, { polling: 200, timeout: 60_000 });
    for (const [panel, where] of [[0, 'space'], [2, 'space'], [3, 'plaza']] as const) { await ui({ intro: panel }); await expect.poll(view, { timeout: 20_000 }).toBe(where); }
    expect(await page.evaluate(() => !!document.pointerLockElement)).toBe(false);
    await ui({ intro: 4 }); await page.locator('#intro .bubble').click();
    await expect.poll(() => state('intro')).toBe(-1);
    await expect.poll(() => state('tutorial'), { timeout: 20_000 }).toBe(0);

    // one goal: the tutorial card; the mission waits for it, no colony plan and no team quest yet; the marker shows the nearest coin
    await expect(page.locator('#h-mission')).toBeHidden();
    await expect(page.locator('#h-ready')).toBeHidden(); await expect(page.locator('#h-team')).toBeHidden();
    await expect(page.locator('.objpill')).toContainText('Levi Coin', { timeout: 20_000 });
    // walking straight on finds the first coins
    await page.keyboard.down('KeyW');
    await page.waitForFunction(() => +document.getElementById('h-coins')!.textContent! >= 1, null, { polling: 200, timeout: 60_000 });
    await page.keyboard.up('KeyW');

    await expect(page.locator('#tutorial')).toBeVisible({ timeout: 30_000 }); // it waits for the wide first view and for the HQ radio
    await expect(page.locator('#h-mission')).toBeHidden();

    // the shop and Institute steps can be passed with Enter, and Enter does not open the chat
    await ui({ tutorial: 3 });
    await expect(page.locator('.objpill')).toContainText('Levi Shop', { timeout: 20_000 });
    await page.keyboard.press('Enter'); await expect.poll(() => state('tutorial')).toBe(4);
    await expect(page.locator('#say')).toBeHidden();
    await page.keyboard.press('Enter'); await page.keyboard.press('Enter'); await expect.poll(() => state('tutorial')).toBe(-1);
    await expect(page.locator('#h-mission')).toBeVisible();
    await page.keyboard.press('Enter'); await expect(page.locator('#say')).toBeVisible(); // after the tutorial Enter is the chat again
    await page.keyboard.press('Escape');

    // the Institute: three task cards, none cut off at the side; the mission cards do not shine through
    await srv.admin('tp FirstKid -3.9 1.9');
    await expect(page.locator('#prompt .keyE')).toBeVisible({ timeout: 30_000 });
    await page.keyboard.press('KeyE');
    await page.locator('#lab .labcard[data-lab="chemistry"]').click();
    await page.locator('#lab .labnodes .node').first().click(); await page.locator('#lab .actions .big').click();
    await expect(page.locator('#lab .offercard')).toHaveCount(3);
    await expect.poll(() => page.evaluate(() => document.body.classList.contains('in-interior')), { timeout: 60_000 }).toBe(true);
    const over = await page.evaluate(() => { const r = document.querySelector('#lab .panel.lab')!.getBoundingClientRect(); return [...document.querySelectorAll('#lab .offercard')].filter(c => c.getBoundingClientRect().right > r.right).length; });
    expect(over).toBe(0);
    await expect(page.locator('#h-mission')).toBeHidden();
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});
