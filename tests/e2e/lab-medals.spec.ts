// Two children on one computer: Worm Lab and Space Map medals belong to the child who is logged in, also in lab tabs left open,
// and the first child's trained fly survives the second child's visit to the Neuro Lab.
// Needs `npm run build` first.
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { releaseGameGpu } from './a11y-helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

async function login(ctx: BrowserContext, name: string) {
  const g = await ctx.newPage();
  await g.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } sessionStorage.clear(); (window as any).__pause = true; (window as any).__steps = 3; });
  await g.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await g.fill('#f-name', name); await g.fill('#f-pin', '1234'); await g.click('#f-join');
  await expect(g.locator('#hud')).toBeVisible({ timeout: 20_000 });
  await releaseGameGpu(g);
  return g;
}
async function lab(ctx: BrowserContext, file: string) {
  const p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${srv.port}/${file}?test=1&quality=low`);
  await p.waitForFunction(() => document.body.dataset.ready === '1' || (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 200 });
  return p;
}
const medals = (p: Page, cls: string) => p.locator(`.${cls}[data-done="1"]`);

test('each child keeps their own lab medals and trained fly', async ({ context }) => {
  test.setTimeout(240_000);
  // medals and a fly from before
  const seed = await context.newPage();
  await seed.goto(`http://127.0.0.1:${srv.port}/health`);
  await seed.evaluate(() => { localStorage.setItem('worm.medals', '["laser"]'); localStorage.setItem('space.medals', '["visit"]'); localStorage.setItem('neuro.save.pet', '{"v":1,"weights":"AAAA"}'); });
  await seed.close();

  let game = await login(context, 'Ann');
  const worm = await lab(context, 'wormlab.html'), space = await lab(context, 'spacemap.html');
  await expect(medals(worm, 'wl-mode')).toHaveCount(1); await expect(medals(space, 'sm-mode')).toHaveCount(1);
  await game.close();

  game = await login(context, 'Ben'); // the lab tabs are still open
  await expect(medals(worm, 'wl-mode')).toHaveCount(0); await expect(medals(space, 'sm-mode')).toHaveCount(0);
  const neuro = await lab(context, 'neurolab.html');
  await neuro.close(); await game.close();

  game = await login(context, 'Ann');
  await expect(medals(worm, 'wl-mode')).toHaveCount(1); await expect(medals(space, 'sm-mode')).toHaveCount(1);
  expect(await game.evaluate(() => localStorage.getItem('neuro.save.pet'))).toBe('{"v":1,"weights":"AAAA"}');
});
