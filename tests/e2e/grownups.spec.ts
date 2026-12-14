// VS-19: the "For grown-ups" page opens from the login screen and from the Esc menu, shows the contact and the deletion
// section, fits 1280x720 with 44 px targets, and closes again.
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

async function checkPage(page: Page) {
  const dlg = page.getByRole('dialog', { name: 'For grown-ups' });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByRole('heading', { name: 'Delete your child’s data' })).toBeVisible();
  await expect(dlg.getByRole('link', { name: 'privacy@thetimeofheroes.com' })).toHaveAttribute('href', 'mailto:privacy@thetimeofheroes.com');
  await expect(dlg).toContainText('within 7 days');
  await expect(dlg).toContainText('Cloudflare');
  await expect(dlg).not.toContainText('EU');
  const small = await dlg.locator('button, a').evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 44 || r.width < 44); }).length);
  expect(small, 'controls under 44 px').toBe(0);
  return dlg;
}

test('For grown-ups: login link, contact, deletion section, Esc menu link', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.seen.labkid', '1'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForSelector('#f-name');
  await page.locator('#f-grownups').click();
  const dlg = await checkPage(page);
  await page.screenshot({ path: process.env.GU_SHOT ?? 'test-results/grownups.png' });
  if (process.env.GU_FULL) { // doc helper: the whole page in one tall shot + plain text
    await page.setViewportSize({ width: 1280, height: 2000 });
    await page.screenshot({ path: `${process.env.GU_FULL}/grownups-full.png` });
    (await import('node:fs')).writeFileSync(`${process.env.GU_FULL}/page.txt`, (await dlg.innerText()).replace(/\n{2,}/g, '\n') + '\n');
    await page.setViewportSize({ width: 1280, height: 720 });
  }
  await page.keyboard.press('Escape');
  await expect(dlg).toBeHidden();

  await page.fill('#f-name', 'GrownUp'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; }); // software GL would starve the hit-testing (same as a11y.spec)
  // the first-visit story and tutorial cover the screen: skip them, as the other e2e tests do
  await page.waitForFunction(() => { const u = (window as any).__ui; if (u.state.intro >= 0 || u.state.tutorial >= 0) { u.set({ intro: -1, tutorial: -1 }); return true; } return false; }, null, { timeout: 20_000, polling: 200 }).catch(() => {});
  await page.evaluate(() => { document.exitPointerLock(); document.getElementById('menu')!.classList.remove('hidden'); }); // the real menu opens when the mouse is released
  await page.locator('#m-grownups').click();
  await checkPage(page);
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog', { name: 'For grown-ups' })).toBeHidden();
  await page.evaluate(() => { document.exitPointerLock(); document.getElementById('menu')!.classList.remove('hidden'); }); // the real menu opens when the mouse is released
  await page.locator('#m-grownups').click();
  await expect(page.getByRole('dialog', { name: 'For grown-ups' })).toBeVisible();
  await page.keyboard.press('Escape'); // in game, Esc closes the page too
  await expect(page.getByRole('dialog', { name: 'For grown-ups' })).toBeHidden();
});
