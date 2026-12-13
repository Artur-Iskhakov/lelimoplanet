// VS-15: a "?" chip in Neuro Lab (?mock=1) opens a "Why so?" card by keyboard, never by itself; the page behind it
// stays usable; Esc closes it and focus goes back to the chip; outside links carry rel="noopener noreferrer" and "↗".
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('Neuro Lab "?" chip opens a Why so? card (keyboard, focus return, next step clickable)', async ({ page }) => {
  const srv = await startServer();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
    await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    await page.waitForTimeout(500);
    // never opens by itself
    await expect(page.getByTestId('why-card')).toHaveCount(0);
    const chip = page.locator('.why-chip').first();
    const box = await chip.boundingBox();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
    // keyboard open (Enter)
    await chip.focus();
    await page.keyboard.press('Enter');
    const card = page.getByTestId('why-card');
    await expect(card).toBeVisible();
    await expect(card.locator('.why-label')).toContainText(/real|model|made-up|game rule/);
    // the next step stays clickable while the card is open (no scrim)
    const next = page.locator('#top button').first();
    await next.click({ trial: true, timeout: 3000 });
    // sources are under the grown-ups fold; outside links are marked and safe
    await card.locator('summary').click();
    await expect(card).toContainText('Source');
    for (const a of await card.locator('a[href]').all()) {
      expect(await a.getAttribute('rel')).toBe('noopener noreferrer');
      expect(await a.textContent()).toContain('↗');
    }
    // Esc closes, focus returns to the chip
    await page.keyboard.press('Escape');
    await expect(card).toHaveCount(0);
    expect(await chip.evaluate(el => el === document.activeElement)).toBe(true);
    // Space opens too
    await page.keyboard.press('Space');
    await expect(card).toBeVisible();
  } finally { await srv.stop(); }
});
