// VS-18: axe on login, hub, a lab page and Neuro Lab (?mock=1). Fails on any axe A/AA violation (0 today) and when a page has more
// controls under 44 px than the baseline (it can only go down).
import { expect, test } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { releaseGameGpu, runAxe, smallTargets, stubSpeech, type AxeFinding } from './a11y-helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

// Baseline of visible controls under 44 px (2026-12-13). The gate fails if a page gets MORE; lower it as VS-12 / VS-13 fix them.
const SMALL_BASELINE: Record<string, number> = { login: 0, grownups: 0, 'delete-pin': 0, 'delete-confirm': 0, hub: 0, lab: 0, neurolab: 0 };

async function report(name: string, page: import('@playwright/test').Page, findings: AxeFinding[]) {
  const small = await smallTargets(page, 44);
  console.log(`A11Y ${name} ${JSON.stringify({ axe: findings, smallTargets44: small.length, smallSample: small.slice(0, 8) })}`);
  await test.info().attach(`a11y-${name}.json`, { body: JSON.stringify({ axe: findings, small }, null, 1), contentType: 'application/json' });
  expect(findings, `axe A/AA violations on ${name}`).toEqual([]);
  expect(small.length, `controls under 44 px on ${name} (baseline ${SMALL_BASELINE[name]})`).toBeLessThanOrEqual(SMALL_BASELINE[name]);
}

test('axe baseline: login, For grown-ups page, hub, lab page, Neuro Lab', async ({ page }) => {
  test.setTimeout(180_000);
  await stubSpeech(page);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.labkid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForSelector('#f-name');
  await report('login', page, await runAxe(page));
  await page.locator('#f-grownups').click(); // VS-19
  await expect(page.getByRole('dialog', { name: 'For grown-ups' })).toBeVisible();
  await report('grownups', page, await runAxe(page));
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'For grown-ups' })).toBeHidden();

  await page.fill('#f-name', 'A11y'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; });
  await page.waitForFunction(() => { const u = (window as any).__ui; if (u.state.intro >= 0 || u.state.tutorial >= 0) { u.set({ intro: -1, tutorial: -1 }); return true; } return false; }, null, { timeout: 20_000, polling: 200 }).catch(() => {});
  await page.evaluate(() => { document.exitPointerLock(); (window as any).__ui.set({ deleteOpen: true }); }); // VS-19: Delete my player, both steps
  const del = page.getByRole('dialog', { name: 'Delete my player' });
  await expect(del).toBeVisible();
  await report('delete-pin', page, await runAxe(page));
  await del.getByLabel('PIN').fill('1234');
  await del.getByRole('button', { name: 'Next' }).click();
  await expect(del.getByText('forever')).toBeVisible();
  await report('delete-confirm', page, await runAxe(page));
  await del.getByRole('button', { name: 'Cancel' }).click();
  await expect(del).toBeHidden();
  await srv.admin('tp A11y -3.9 1.9');
  await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 300, timeout: 30_000 });
  await page.keyboard.press('KeyE');
  await page.locator('#lab .inst-grid').waitFor(); // VS-12: Cadet is applied silently on a first visit
  await expect(page.locator('#lab .inst-grid .labcard')).toHaveCount(8);
  await report('hub', page, await runAxe(page));

  await page.locator('.labcard', { hasText: 'Chemistry Lab' }).click();
  await expect(page.locator('.labhero h3')).toHaveText('Chemistry Lab');
  await report('lab', page, await runAxe(page));

  await releaseGameGpu(page); // the game tab is done: an idle software-GL context would starve the Neuro Lab tab (see helper)
  const nl = await page.context().newPage();
  await stubSpeech(nl);
  await nl.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
  await nl.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
  await report('neurolab', nl, await runAxe(nl));
});
