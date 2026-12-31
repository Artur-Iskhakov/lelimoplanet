// 🚪 Neuro Lab, Worm Lab and Space Map open inside the game: no new tab, the player stays logged in at the same Institute
// page, Esc and the house button lead back there, and Molly Stars still arrive. Needs `npm run build` first.
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../helpers';

async function atInstitute(page: Page, port: number, admin: (c: string) => Promise<string>, name: string) {
  await page.addInitScript(n => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem(`leo.seen.${n}`, '1'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.labSeen', '1'); } catch { /* */ } if (window === window.top) { (window as any).__pause = true; (window as any).__steps = 3; } }, name.toLowerCase());
  await page.goto(`http://127.0.0.1:${port}/?test=1#pass=test`);
  await page.fill('#f-name', name); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.send({ t: 'learnLevel', level: 0 }));
  await admin(`tp ${name} -3.9 1.9`);
  await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 300, timeout: 30_000 });
  await page.keyboard.press('KeyE');
  await page.locator('#lab .labcard[data-lab="neuro"]').click();
  await expect(page.locator('.wormcard .go')).toBeVisible();
}

test('Worm Lab opens inside the game; the house and Esc lead back to the same Institute page', async ({ page, context }) => {
  test.setTimeout(180_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await atInstitute(page, srv.port, srv.admin, 'WormKid');
    const lab = page.frameLocator('#labframe iframe');
    await page.locator('.wormcard .go').click();
    await expect(page.locator('#labframe')).toBeVisible();
    await expect(lab.locator('body[data-ready="1"]')).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('.lf-door')).toHaveClass(/open/);
    expect(context.pages()).toHaveLength(1);
    await expect(lab.getByTestId('wl-back')).toHaveAttribute('aria-label', 'Back to the Institute');

    // still playing: logged in and shielded
    expect(await page.evaluate(() => (window as any).__ui.state.you.studying)).toBe(true);
    // the house: the same lab page is behind it
    await lab.getByTestId('wl-back').click();
    await expect(page.locator('#labframe')).toHaveCount(0);
    await expect(page.locator('.labpage[data-lab="neuro"]')).toBeVisible();

    // Esc closes the lab's own dialog first, then the lab, and never the Institute
    await page.locator('.wormcard .go').click();
    await expect(lab.locator('body[data-ready="1"]')).toBeVisible({ timeout: 60_000 });
    await lab.getByTestId('wl-about').click();
    await expect(lab.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lab.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('#labframe')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#labframe')).toHaveCount(0);
    await expect(page.locator('.labpage[data-lab="neuro"]')).toBeVisible();
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});

test('Neuro Lab inside the game: linked at once, stars arrive, Esc leads back', async ({ page }) => {
  test.setTimeout(180_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await atInstitute(page, srv.port, srv.admin, 'FlyKid');
    await page.evaluate(() => (window as any).__ui.set({ labPage: { id: 'neurolab', url: '/neurolab.html?mock=1&quality=low' } })); // the light mock brain
    const lab = page.frameLocator('#labframe iframe');
    await expect(lab.getByTestId('nl-back')).toBeVisible({ timeout: 90_000 });
    const frame = page.frames().find(f => f.url().includes('neurolab'))!;
    await frame.waitForFunction(() => (window as any).__neuro?.S.starLink === true, null, { timeout: 60_000, polling: 250 });
    await frame.evaluate(() => (window as any).__neuro.link.achieve('reflex'));
    await expect(lab.locator('.startoast.stars')).toContainText('+3', { timeout: 15_000 });
    await lab.locator('.goalbtn').click(); await expect(lab.locator('.goalmenu')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lab.locator('.goalmenu')).toHaveCount(0);
    await expect(page.locator('#labframe')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#labframe')).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});
