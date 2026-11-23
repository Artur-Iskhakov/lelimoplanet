// 🪰 Neuro Lab in a real browser (Chromium + SwiftShader): the REAL brain worker loads the 31 MB FlyWire connectome,
// the page becomes ready, the brain runs for 5 s, the player gives dopamine, and nothing throws.
// Needs `npm run build` first: the game server serves dist/client (incl. dist/client/neuro and the worker bundle).
import { expect, test } from '@playwright/test';
import { NARR } from '../../client/src/neuro/i18n';
import { startServer } from '../helpers';

/** Runs in the page before its scripts: counts the frames that send the PLAYER's dopamine (PAM, button or R on) to the
 *  brain worker (Molly's coach can give some too: not counted), and remembers every reward caption rendered on screen. */
function recordDopamine() {
  const w = window as any;
  const seen = (w.__seen = { da: 0, caps: [] as string[] });
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (this: Worker, m: any, ...rest: any[]) {
    if (m?.t === 'sense' && m.reinforce?.pam > 0 && w.__neuro?.S.manual.pam === 1) seen.da++;
    return (post as (...a: unknown[]) => void).call(this, m, ...rest);
  } as typeof post;
  new MutationObserver(() => {
    for (const el of document.querySelectorAll('.cap.reward')) {
      const r = el.getBoundingClientRect(), t = el.textContent ?? '';
      if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden' && !seen.caps.includes(t)) seen.caps.push(t);
    }
  }).observe(document, { childList: true, subtree: true, characterData: true });
}

test('Neuro Lab boots the real brain, runs and takes dopamine', async ({ page }) => {
  test.setTimeout(180_000);
  const srv = await startServer();
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.addInitScript(recordDopamine);
  try {
    // quality=low keeps SwiftShader fast enough; the brain and the learning centre are the same
    await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?quality=low`);
    await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    await expect(page.locator('#loading')).toHaveCount(0, { timeout: 5_000 });
    // the real worker (not the dev mock) is running
    expect(await page.evaluate(() => (window as any).__neuro.S.mock)).toBe(false);
    const t0 = await page.evaluate(() => (window as any).__neuro.S.simTime as number);
    await page.waitForTimeout(5_000);
    const t1 = await page.evaluate(() => (window as any).__neuro.S.simTime as number);
    expect(t1 - t0).toBeGreaterThan(1_000); // brain time advances

    // 🍬 reward: hold R (keyboard path), then tap the button (pointer path).
    // The proof is recorded as EVENTS, not polled as state: a tap is a 1 s pulse and the page keeps only the last 2
    // captions, so on a slow software GPU a poll of "now" could miss both (the pulse is over, newer captions pushed it out).
    await page.keyboard.down('KeyR');
    await page.waitForFunction(() => (window as any).__neuro.S.manual.pam === 1, null, { timeout: 5_000 });
    // while R is held, the dopamine goes to the brain worker with every frame
    await page.waitForFunction(() => (window as any).__seen.da > 0, null, { timeout: 20_000, polling: 100 });
    // and Molly's reward caption was on screen
    const lang = await page.evaluate(() => (window as any).__neuro.S.lang as 'en' | 'ru');
    await page.waitForFunction(t => (window as any).__seen.caps.includes(t), NARR[lang]['viz.reward'], { timeout: 10_000, polling: 100 });
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyR');
    await page.waitForFunction(() => (window as any).__neuro.S.manual.pam === 0, null, { timeout: 5_000 }); // released: no more of the player's dopamine
    const da = await page.evaluate(() => (window as any).__seen.da);
    await page.locator('.da.reward').click();
    await page.waitForFunction(n => (window as any).__seen.da > n, da, { timeout: 20_000, polling: 100 }); // the tap's pulse reached the brain
    await page.waitForTimeout(1_500);

    // panels are there and labelled honestly
    await expect(page.locator('#brain-ui .chip.real')).toBeVisible();
    await expect(page.locator('#arena-ui .chip.model')).toBeVisible();
    await expect(page.locator('#mb-head .chip.real')).toBeVisible();

    await page.screenshot({ path: 'test-results/neurolab.png' });
    expect(errors).toEqual([]);
    expect(consoleErrors.filter(e => !/GL Driver|GPU stall|WebGL/i.test(e))).toEqual([]);
  } finally {
    await srv.stop();
  }
});

test('Neuro Lab in Russian: a conditioning goal at 2× reaches the T-maze', async ({ page }) => {
  test.setTimeout(240_000);
  const srv = await startServer();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: 1280, height: 720 });
  try {
    await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?quality=low&lang=ru`);
    await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    await expect(page.locator('.goalbtn')).toContainText('Цель');
    // pick the card "Teach: Blue = treat" from the goal menu, then run at 2×
    await page.locator('.goalbtn').click();
    await page.locator('.gcard', { hasText: 'Синий' }).first().click();
    await page.locator('.ov-tr .seg button', { hasText: '2×' }).click();
    expect(await page.evaluate(() => (window as any).__neuro.S.exp.goal)).toBe('conditionOdor');
    expect(await page.evaluate(() => (window as any).__neuro.S.coach)).toBe(false); // conditioning: the child gives the dopamine
    // the naive T-maze phase is short (2 trials, here at 2×): check the world AND the Russian status text in the same poll
    await page.waitForFunction(() => {
      const n = (window as any).__neuro;
      const txt = document.querySelector('.goalstatus small')?.textContent ?? '';
      return n.world.layout === 'tmaze' && n.S.exp?.status === 'status.tmaze' && txt.includes('Т-лабиринт');
    }, null, { timeout: 150_000, polling: 200 });
    expect(errors).toEqual([]);
  } finally {
    await srv.stop();
  }
});
