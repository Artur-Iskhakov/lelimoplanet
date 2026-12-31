// 🪱 Worm Lab in a real browser: all six activities by clicks only, medals kept, stars paid in the game tab, axe clean, big buttons.
// Needs `npm run build` first. The model clock is pushed with __worm.advance, so the test does not wait on software WebGL.
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { releaseGameGpu, runAxe, smallTargets } from './a11y-helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

async function open(page: Page, q = '') {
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

  await p.click('.wl-mode[data-mode=smell]');
  const act = p.locator('[data-testid=wl-actions]'), school = () => p.evaluate(() => (window as any).__worm.school(12));
  await p.getByTestId('ws-choose').click(); await school();
  await expect(act).toHaveAttribute('data-step', 'teach');
  await p.getByTestId('ws-teach').click(); await school();
  await p.locator('[data-most=green]').click(); await school();
  await expect(act).toHaveAttribute('data-runs', '1');
  const purple = async (w: string) => Number(await p.locator(`[data-count=${w}]`).getAttribute('data-purple'));
  expect(await purple('before')).toBeGreaterThanOrEqual(13); expect(await purple('after')).toBeLessThanOrEqual(7);
  await p.getByTestId('ws-again').click();
  await p.locator('[data-cut=teacher]').click();
  await expect(p.locator('[data-part-node=teacher]')).toHaveAttribute('data-off', '1');
  await p.getByTestId('ws-choose').click(); await school();
  expect(await purple('before')).toBeGreaterThanOrEqual(13);
  await p.getByTestId('ws-teach').click(); await school();
  await p.locator('[data-most=purple]').click(); await school();
  expect(await purple('after')).toBeGreaterThanOrEqual(13); // no teacher cells, no memory
  await done('smell');
  await expect(p.getByTestId('wl-toast')).toContainText('+3', { timeout: 10_000 });

  await p.click('.wl-mode[data-mode=duel]');
  await p.waitForFunction(() => (window as any).__worm.S.lesson !== null, null, { timeout: 20_000, polling: 200 });
  for (const [i, [who, fly, worm]] of ([['fly', '1', '0'], ['fly', '0', '1'], ['both', '1', '1'], ['both', '1', '1']] as const).entries()) {
    await p.locator(`[data-who=${who}]`).click();
    const right = (['fly', 'worm', 'both', 'both'] as const)[i]; // the right button is marked after every pick, a wrong pick gets its own mark
    await expect(p.locator(`[data-who=${right}]`)).toHaveAttribute('data-mark', 'right'); await expect(p.locator(`[data-who=${right}] .wl-mark`)).toHaveText('✓');
    if (who !== right) { await expect(p.locator(`[data-who=${who}]`)).toHaveAttribute('data-mark', 'wrong'); await expect(p.locator(`[data-who=${who}] .wl-mark`)).toHaveText('✗'); }
    await expect(p.locator('[data-side=fly]')).toHaveAttribute('data-yes', fly); await expect(p.locator('[data-side=worm]')).toHaveAttribute('data-yes', worm);
    if (i === 2) for (const m of ['fly', 'worm']) expect(Number(await p.locator(`[data-meter=${m}]`).getAttribute('data-after'))).toBeLessThan(-0.3);
    if (i < 3) await p.getByTestId('wd-next').click();
  }
  await done('duel');

  await p.reload(); // medals stay in this browser
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30_000, polling: 200 });
  await expect(p.locator('.wl-mode[data-done="1"]')).toHaveCount(6);
  expect(errors).toEqual([]);
});

// every button can really be hit (nothing lies over it) on small screens, when choosing a group, guessing and naming the suspect
const covered = (page: Page) => page.evaluate(() => [...document.querySelectorAll('button:not(:disabled)')].filter(b => {
  const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, at = document.elementFromPoint(x, y);
  if (!r.width) return false; // not shown on this size
  return r.width < 44 || r.height < 44 || r.left < 0 || r.top < 0 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 || !(at && b.contains(at));
}).map(b => b.textContent || b.getAttribute('aria-label')));
const sizes = [[390, 780], [320, 568], [844, 390], [667, 375], [1024, 768]] as const;
async function sweep(page: Page, step: string, choose = '[data-group=front]:not(:disabled):visible, [data-pick=front]:not(:disabled):visible, [data-guess=stay]:visible') {
  for (const [width, height] of sizes) for (const lang of ['EN', 'RU']) {
    await page.setViewportSize({ width, height });
    await page.getByTestId('wl-lang').click();
    await expect(page.getByTestId('wl-lang')).toHaveText(lang);
    expect(await covered(page), `${step} ${width}x${height} ${lang}`).toEqual([]);
    expect(await page.locator(choose).count(), `${step} ${width}x${height}: something to choose`).toBeGreaterThan(0);
  }
}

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

  await page.click('.wl-mode[data-mode=laser]');
  await sweep(page, 'laser pick');
  await page.locator('[data-pick=backward]').click();
  await expect(page.locator('[data-guess=stay]')).toBeVisible();
  await sweep(page, 'laser guess');
  await page.click('.wl-mode[data-mode=detective]');
  await touch(page, 'head'); await touch(page, 'tail');
  await expect(page.locator('[data-pick=front]')).toBeEnabled();
  await sweep(page, 'detective');
  await check('detective');
});

test('smell school and fly or worm: axe clean, every button can be hit on small screens', async ({ page }) => {
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const school = () => page.evaluate(() => (window as any).__worm.school(12));
  const check = async (name: string) => { expect(await runAxe(page), `axe on ${name}`).toEqual([]); expect(await smallTargets(page, 44), `small targets on ${name}`).toEqual([]); };
  await page.click('.wl-mode[data-mode=smell]');
  await sweep(page, 'smell start', '[data-testid=ws-choose]:visible'); await check('smell start');
  await page.getByTestId('ws-choose').click(); await school();
  await page.getByTestId('ws-teach').click(); await school();
  await sweep(page, 'smell guess', '[data-most=green]:visible'); await check('smell guess');
  await page.locator('[data-most=green]').click(); await school();
  await sweep(page, 'smell seen', '[data-testid=ws-again]:visible'); await check('smell seen');
  await page.getByTestId('ws-again').click();
  await sweep(page, 'smell off', '[data-cut=nose]:not(:disabled):visible, [data-part-node=nose]:not(:disabled):visible');
  await page.click('.wl-mode[data-mode=duel]');
  await sweep(page, 'duel ask', '[data-who=both]:visible'); await check('duel ask');
  await page.locator('[data-who=fly]').click();
  await sweep(page, 'duel told', '[data-testid=wd-next]:visible'); await check('duel told');
});
