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
  await expect(dlg).toContainText('press Esc, choose Delete my player and type the PIN');
  await expect(dlg).toContainText('Without the PIN we cannot tell who the player belongs to');
  await expect(dlg).not.toContainText('@'); // no e-mail address anywhere on the page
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

test('Delete my player: wrong PIN, Cancel, then the full flow removes the player and clears the saved nickname', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.seen.labkid', '1'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForSelector('#f-name');
  await page.fill('#f-name', 'Byebye'); await page.fill('#f-pin', '2468'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; });
  await page.waitForFunction(() => { const u = (window as any).__ui; if (u.state.intro >= 0 || u.state.tutorial >= 0) { u.set({ intro: -1, tutorial: -1 }); return true; } return false; }, null, { timeout: 20_000, polling: 200 }).catch(() => {});
  const openMenuAndDelete = async () => {
    await page.evaluate(() => { document.exitPointerLock(); document.getElementById('menu')!.classList.remove('hidden'); });
    await page.locator('#m-delete').click();
    return page.getByRole('dialog', { name: 'Delete my player' });
  };
  const small = (d: import('@playwright/test').Locator) => d.locator('button').evaluateAll(els => els.filter(e => { const r = e.getBoundingClientRect(); return r.height < 44 || r.width < 44; }).length);
  let dlg = await openMenuAndDelete();
  expect(await small(dlg)).toBe(0);
  // wrong PIN: the server refuses, we are back on step 1 with a message
  await dlg.getByLabel('PIN').fill('1111');
  await dlg.getByRole('button', { name: 'Next' }).click();
  await expect(dlg.getByText('This deletes your player, coins, buildings and answers forever. Ask a grown-up first.')).toBeVisible();
  expect(await small(dlg)).toBe(0);
  await dlg.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(dlg.getByText('Wrong PIN. Nothing was deleted.')).toBeVisible();
  // Cancel is as easy as Delete
  await dlg.getByRole('button', { name: 'Cancel' }).click();
  await expect(dlg).toBeHidden();
  // the whole flow with the right PIN
  dlg = await openMenuAndDelete();
  await dlg.getByLabel('PIN').fill('2468');
  await dlg.getByRole('button', { name: 'Next' }).click();
  await dlg.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.waitForSelector('#f-name', { state: 'visible', timeout: 30_000 });
  await expect(page.locator('#f-name')).toHaveValue('');
  expect(await page.evaluate(() => localStorage.getItem('leo.name') ?? '')).toBe('');
  expect(srv.out.join('')).not.toMatch(/byebye/i);
});

test('Delete my player: a little astronaut only sees "Ask a grown-up to do this." and no dialog opens', async ({ page }) => {
  test.setTimeout(150_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.seen.labkid', '1'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForSelector('#f-name');
  await page.check('#f-little');
  await page.fill('#f-name', 'Tinylit'); await page.fill('#f-pin', '2468'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; (window as any).__ui.set({ intro: -1, tutorial: -1 }); });
  await page.waitForFunction(() => (window as any).__ui.state.toyMenu === true, null, { timeout: 20_000, polling: 200 });
  await page.evaluate(() => { document.exitPointerLock(); document.getElementById('menu')!.classList.remove('hidden'); });
  await expect(page.locator('#m-delete-note')).toBeHidden();
  await page.evaluate(() => document.getElementById('m-delete')!.click());
  await expect(page.locator('#m-delete-note')).toHaveText('Ask a grown-up to do this.');
  await expect(page.getByRole('dialog', { name: 'Delete my player' })).toHaveCount(0);
  await page.evaluate(() => (window as any).__ui.set({ grownupsOpen: true }));
  await expect(page.getByRole('dialog', { name: 'For grown-ups' })).toContainText('If it is lost, ask the grown-up who invited you to Leo Planet.');
  await expect(page.getByRole('dialog', { name: 'For grown-ups' }).getByRole('button', { name: 'Delete my player' })).toHaveCount(0);
});

test('Download my data: wrong PIN, then one JSON file with this player and no PIN hash', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.seen.keeper', '1'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'Keeper'); await page.fill('#f-pin', '2468'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; (window as any).__ui.set({ intro: -1, tutorial: -1 }); document.exitPointerLock(); document.getElementById('menu')!.classList.remove('hidden'); });
  await page.locator('#m-export').click();
  const dlg = page.getByRole('dialog', { name: 'Download my data' });
  await dlg.getByLabel('PIN').fill('1111'); await dlg.getByRole('button', { name: 'Download' }).click();
  await expect(dlg.getByText('Wrong PIN. Try again.')).toBeVisible();
  await dlg.getByLabel('PIN').fill('2468');
  const [file] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', { name: 'Download' }).click()]);
  expect(file.suggestedFilename()).toBe('leo-planet-my-data.json');
  const data = JSON.parse((await import('node:fs')).readFileSync(await file.path(), 'utf8'));
  expect(data.nickname).toBe('Keeper'); expect(data.progress.hash).toBeUndefined();
  await expect(dlg).toBeHidden();
});
