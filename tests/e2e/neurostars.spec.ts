// ⭐ Neuro Lab → Molly Stars across two real tabs: the Neuro Lab (no server connection) says "open Leo Planet",
// the game tab logs in, the link appears, an achievement goes over the BroadcastChannel → game → server → stars
// come back to both tabs. Needs `npm run build` first. The dev mock brain keeps the Neuro Lab tab light.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';
import { releaseGameGpu } from './a11y-helpers';

test('a Neuro Lab achievement pays Molly Stars in the game tab', async ({ context }) => {
  test.setTimeout(120_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  const errors: string[] = [];
  try {
    const lab = await context.newPage();
    lab.on('pageerror', e => errors.push(`lab: ${e.message}`));
    await lab.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
    await lab.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    // no game tab yet: the hint is shown
    await expect(lab.locator('.starlink')).toContainText('Open Leo Planet in another tab to collect Molly Stars', { timeout: 10_000 });

    const game = await context.newPage();
    game.on('pageerror', e => errors.push(`game: ${e.message}`));
    await game.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
    await game.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await game.fill('#f-name', 'Starry');
    await game.fill('#f-pin', '1234');
    await game.click('#f-join');
    await expect(game.locator('#hud')).toBeVisible({ timeout: 20_000 });
    await releaseGameGpu(game); // an idle software-GL game context would starve the Neuro Lab tab (see helper)

    // the Neuro Lab finds the logged-in game tab
    await lab.waitForFunction(() => (window as any).__neuro.S.starLink === true, null, { timeout: 15_000, polling: 250 });
    await expect(lab.locator('.starlink')).toHaveCount(0);
    // an experiment succeeds (the detector itself is unit-tested): it is sent, and the stars come back
    await lab.evaluate(() => (window as any).__neuro.link.achieve('reflex'));
    await expect(game.locator('#toasts .toast', { hasText: 'Neuro Lab' })).toBeVisible({ timeout: 10_000 });
    await expect(lab.locator('.startoast.stars')).toContainText('+3', { timeout: 10_000 });
    expect(errors).toEqual([]);
  } finally {
    await srv.stop();
  }
});
