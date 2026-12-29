// 🪱 Worm Lab in a real browser: all four activities by clicks only, medals kept, stars paid in the game tab, axe clean, big buttons.
// Needs `npm run build` first. The model clock is pushed with __worm.advance, so the test does not wait on software WebGL.
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { releaseGameGpu, runAxe, smallTargets, stubSpeech } from './a11y-helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

async function open(page: Page, q = '') {
  await stubSpeech(page);
  await page.goto(`http://127.0.0.1:${srv.port}/wormlab.html?test=1&quality=low${q}`);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30_000, polling: 200 });
}
/** press the touch button and let the model run until the worm is free again */
async function touch(page: Page, end: 'head' | 'tail') {
  const b = page.locator(`[data-touch=${end}]`);
  await expect(b).toBeEnabled({ timeout: 15_000 });
  await b.click();
  await page.evaluate(() => (window as any).__worm.advance(6000));
}

test('touch, laser, detective and nerve map; the stars arrive in the game tab', async ({ context }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  const game = await context.newPage();
  game.on('pageerror', e => errors.push(`game: ${e.message}`));
  await game.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await game.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await game.fill('#f-name', 'Wormy'); await game.fill('#f-pin', '1234'); await game.click('#f-join');
  await expect(game.locator('#hud')).toBeVisible({ timeout: 20_000 });
  await releaseGameGpu(game);

  const p = await context.newPage();
  p.on('pageerror', e => errors.push(`worm: ${e.message}`));
  await open(p);
  await p.waitForFunction(() => (window as any).__worm.link.linked === true, null, { timeout: 15_000, polling: 250 });
  const done = (m: string) => expect(p.locator(`[data-mode=${m}].wl-mode`)).toHaveAttribute('data-done', '1');

  await touch(p, 'tail'); await touch(p, 'head');
  await done('touch');

  await p.click('.wl-mode[data-mode=laser]');
  for (const [i, [group, end]] of ([['front', 'head'], ['rear', 'tail'], ['forward', 'tail']] as const).entries()) {
    await p.locator(`[data-group=${group}]`).click();
    await expect(p.locator(`[data-group=${group}]`)).toHaveAttribute('data-off', '1');
    await p.locator('[data-guess=stay]').click();
    await touch(p, end);
    await expect(p.locator('[data-testid=wl-actions]')).toHaveAttribute('data-tries', String(i + 1));
    if (i < 2) await p.getByTestId('wl-fresh').click();
  }
  await done('laser');
  await expect(game.locator('#toasts .toast', { hasText: 'Worm Lab' }).first()).toBeVisible({ timeout: 10_000 });
  await expect(p.getByTestId('wl-toast')).toContainText('+3', { timeout: 10_000 });

  await p.click('.wl-mode[data-mode=detective]');
  for (let i = 0; i < 2; i++) {
    await touch(p, 'head'); await touch(p, 'tail');
    const group = await p.evaluate(() => (window as any).__worm.game.mystery.group as string);
    await p.locator(`[data-pick=${group}]`).click(); // the big pictures at the bottom work like the card
    await expect(p.locator('[data-testid=wl-actions]')).toHaveAttribute('data-solved', String(i + 1));
    if (i < 1) await p.getByTestId('wl-nextcase').click();
  }
  await done('detective');

  await p.click('.wl-mode[data-mode=map]');
  await p.evaluate(() => { const w = (window as any).__worm; for (const n of ['AVAL', 'PLML', 'AVM', 'DB1', 'CANL']) w.pick(w.brain.names.indexOf(n)); });
  await expect(p.getByTestId('wl-cell')).toHaveAttribute('data-cell', 'CANL');
  await expect(p.getByTestId('wl-cell')).toContainText('Our map has no wires for this cell');
  await done('map');

  await p.reload(); // medals stay in this browser
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30_000, polling: 200 });
  await expect(p.locator('.wl-mode[data-done="1"]')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('axe clean and no small buttons: touch, laser, map, for grown-ups; phone and phone on its side', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const check = async (name: string) => {
    expect(await runAxe(page), `axe on ${name}`).toEqual([]);
    expect(await smallTargets(page, 44), `small targets on ${name}`).toEqual([]);
  };
  await check('touch');
  await page.click('.wl-mode[data-mode=laser]'); await check('laser');
  await page.click('.wl-mode[data-mode=map]');
  await page.evaluate(() => { const w = (window as any).__worm; w.pick(w.brain.names.indexOf('AVAL')); });
  await check('map');
  await page.getByTestId('wl-about').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('about');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // every button can really be hit (nothing lies over it) on small screens, when choosing a group, guessing and naming the suspect
  const covered = () => page.evaluate(() => [...document.querySelectorAll('button:not(:disabled)')].filter(b => {
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, at = document.elementFromPoint(x, y);
    if (!r.width) return false; // not shown on this size
    return r.width < 44 || r.height < 44 || r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !(at && b.contains(at));
  }).map(b => b.textContent || b.getAttribute('aria-label')));
  const sizes = [[390, 780], [320, 568], [844, 390], [667, 375], [1024, 768]] as const;
  async function sweep(step: string) {
    for (const [width, height] of sizes) for (const lang of ['EN', 'RU']) {
      await page.setViewportSize({ width, height });
      await page.getByTestId('wl-lang').click();
      await expect(page.getByTestId('wl-lang')).toHaveText(lang);
      expect(await covered(), `${step} ${width}x${height} ${lang}`).toEqual([]);
      expect(await page.locator('[data-group=front]:not(:disabled):visible, [data-pick=front]:not(:disabled):visible, [data-guess=stay]:visible').count(), `${step} ${width}x${height}: something to choose`).toBeGreaterThan(0);
    }
  }
  await page.click('.wl-mode[data-mode=laser]');
  await sweep('laser pick');
  await page.locator('[data-pick=backward]').click();
  await expect(page.locator('[data-guess=stay]')).toBeVisible();
  await sweep('laser guess');
  await page.click('.wl-mode[data-mode=detective]');
  await touch(page, 'head'); await touch(page, 'tail');
  await expect(page.locator('[data-pick=front]')).toBeEnabled();
  await sweep('detective');
  await check('detective');
});
