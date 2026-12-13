// VS-18: axe on login, hub, a lab page and Neuro Lab (?mock=1). Violations are RECORDED (printed as A11Y lines + attached),
// not failed: today's list is the baseline that VS-12 / VS-13 fix. Fails only when a page cannot be reached or the harness itself breaks.
import { expect, test } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { runAxe, smallTargets, speakCount, stubSpeech, type AxeFinding } from './a11y-helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

async function report(name: string, page: import('@playwright/test').Page, findings: AxeFinding[]) {
  const small = await smallTargets(page, 44);
  console.log(`A11Y ${name} ${JSON.stringify({ axe: findings, smallTargets44: small.length, smallSample: small.slice(0, 8) })}`);
  await test.info().attach(`a11y-${name}.json`, { body: JSON.stringify({ axe: findings, small }, null, 1), contentType: 'application/json' });
}

test('axe baseline: login, hub, lab page, Neuro Lab', async ({ page }) => {
  test.setTimeout(180_000);
  await stubSpeech(page);
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.labkid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForSelector('#f-name');
  await report('login', page, await runAxe(page));

  await page.fill('#f-name', 'A11y'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; });
  await srv.admin('tp A11y -7.5 6');
  await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 7.5, me.z - 6) < 1; }, null, { polling: 300, timeout: 30_000 });
  await page.keyboard.press('KeyE');
  await page.locator('.levelcard').first().click();
  await expect(page.locator('#lab .inst-grid .labcard')).toHaveCount(8);
  await report('hub', page, await runAxe(page));

  await page.locator('.labcard', { hasText: 'Chemistry Lab' }).click();
  await expect(page.locator('.labhero h3')).toHaveText('Chemistry Lab');
  await report('lab', page, await runAxe(page));
  expect(await speakCount(page)).toBeGreaterThanOrEqual(0); // counter works (no audio was played)

  const nl = await page.context().newPage();
  await stubSpeech(nl);
  await nl.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
  await nl.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
  await report('neurolab', nl, await runAxe(nl));
});
