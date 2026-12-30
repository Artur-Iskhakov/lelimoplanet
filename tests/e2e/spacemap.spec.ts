// 🚀 Space Map in a real browser: all four activities by clicks only, medals kept, stars paid in the game tab, axe clean, big buttons.
// Needs `npm run build` first. The page clock is fixed (?date=) and pushed with __space.advance, so nothing waits on software WebGL.
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { releaseGameGpu, runAxe, smallTargets, stubSpeech } from './a11y-helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

async function open(page: Page) {
  await stubSpeech(page);
  await page.addInitScript(() => { try { localStorage.setItem('leo.calm', '1'); } catch { /* */ } }); // calm = no camera flights
  await page.goto(`http://127.0.0.1:${srv.port}/spacemap.html?test=1&quality=low&date=2026-12-30T12:00:00Z`);
  await page.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30_000, polling: 200 });
}
const run = (page: Page, s: number) => page.evaluate(n => { for (let i = 0; i < n * 20; i++) (window as any).__space.advance(0.05); }, s);
async function jump(page: Page, world: string, height: string) {
  await page.locator(`[data-place=${world}]`).click();
  await page.locator(`[data-height=${height}]`).click();
  await run(page, 9);
  await expect(page.getByTestId('sm-jump')).toHaveAttribute('data-landed', '1');
}

test('fly, real size, jump and Mars; the stars arrive in the game tab', async ({ context }) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  const game = await context.newPage();
  game.on('pageerror', e => errors.push(`game: ${e.message}`));
  await game.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await game.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await game.fill('#f-name', 'Astra'); await game.fill('#f-pin', '1234'); await game.click('#f-join');
  await expect(game.locator('#hud')).toBeVisible({ timeout: 20_000 });
  await releaseGameGpu(game);

  const p = await context.newPage();
  p.on('pageerror', e => errors.push(`space: ${e.message}`));
  await open(p);
  await p.waitForFunction(() => (window as any).__space.link.linked === true, null, { timeout: 15_000, polling: 250 });
  const done = (m: string) => expect(p.locator(`.sm-mode[data-mode=${m}]`)).toHaveAttribute('data-done', '1');
  const enter = (m: string) => p.click(`.sm-mode[data-mode=${m}]`);

  // fly: the plate says how much bigger the planets are drawn; near a world everything is real size
  expect(Number(await p.getByTestId('sm-plate').getAttribute('data-bigger'))).toBeGreaterThan(100);
  for (const w of ['earth', 'moon', 'mars', 'jupiter', 'saturn']) { await p.click(`.sm-world[data-world=${w}]`); await expect(p.getByTestId('sm-card')).toHaveAttribute('data-world', w); }
  await expect(p.getByTestId('sm-plate')).toHaveAttribute('data-bigger', '1');
  await done('visit');

  await enter('size');
  await p.click('[data-far=room]');
  for (let i = 1; i <= 4; i++) { await p.getByTestId('sm-closer').click(); await expect(p.getByTestId('sm-actions')).toHaveAttribute('data-step', String(i)); }
  await done('size');

  await enter('jump');
  await jump(p, 'moon', 'door'); await jump(p, 'mars', 'box'); await jump(p, 'pluto', 'giraffe');
  await done('jump');

  await enter('mars');
  await p.getByTestId('sm-launch').click(); await run(p, 10); // today Mars is somewhere else
  await expect(p.getByTestId('sm-actions')).toHaveAttribute('data-landed', 'miss');
  await p.getByTestId('sm-retry').click();
  await p.locator('#sm-day').fill('705'); // early December 2028
  await expect(p.locator('.sm-days')).toContainText('December 2028');
  await p.getByTestId('sm-launch').click(); await run(p, 10);
  await expect(p.getByTestId('sm-actions')).toHaveAttribute('data-landed', 'hit');
  await done('mars');
  await expect(game.locator('#toasts .toast', { hasText: 'Space Map' }).first()).toBeVisible({ timeout: 10_000 });
  await expect(p.getByTestId('sm-toast')).toContainText('+3', { timeout: 10_000 });

  await p.reload(); // medals stay in this browser
  await p.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30_000, polling: 200 });
  await expect(p.locator('.sm-mode[data-done="1"]')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('axe clean, every button big and free: laptop, phone, phone on its side, EN and RU', async ({ page }) => {
  test.setTimeout(150_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page);
  const check = async (name: string) => {
    expect(await runAxe(page), `axe on ${name}`).toEqual([]);
    expect(await smallTargets(page, 44), `small targets on ${name}`).toEqual([]);
  };
  // a button scrolled out of the row of worlds is fine; anything else must be on the screen with nothing over it
  const covered = () => page.evaluate(() => [...document.querySelectorAll('button:not(:disabled), input')].filter(b => {
    const r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!r.width || (b.closest('.sm-worlds') && (x < 14 || x > innerWidth - 14))) return false;
    const at = document.elementFromPoint(x, y);
    return r.width < 44 || r.height < 44 || (!b.closest('.sm-worlds') && (r.left < 0 || r.right > innerWidth + 1)) || r.top < 0 || r.bottom > innerHeight + 1 || !(at && b.contains(at));
  }).map(b => b.textContent || b.getAttribute('aria-label') || b.id));
  async function sweep(step: string) {
    for (const [width, height] of [[390, 780], [320, 568], [844, 390], [667, 375], [1024, 768], [1100, 620]] as const) for (const lang of ['EN', 'RU']) {
      await page.setViewportSize({ width, height });
      await page.getByTestId('sm-lang').click();
      await expect(page.getByTestId('sm-lang')).toHaveText(lang);
      expect(await covered(), `${step} ${width}x${height} ${lang}`).toEqual([]);
    }
  }
  await check('fly'); await page.click('.sm-world[data-world=saturn]'); await check('a world'); await page.getByTestId('sm-fast').click(); await sweep('a world');
  await page.click('.sm-mode[data-mode=size]'); await check('size'); await sweep('size question');
  await page.click('[data-far=street]'); await expect(page.getByTestId('sm-closer')).toBeVisible(); await sweep('real size');
  await page.click('.sm-mode[data-mode=jump]'); await sweep('jump place'); await page.locator('[data-place=venus]').click(); await check('jump'); await sweep('jump guess');
  await page.click('.sm-mode[data-mode=mars]'); await check('mars'); await sweep('mars');
  await page.getByTestId('sm-about').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await check('about');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
