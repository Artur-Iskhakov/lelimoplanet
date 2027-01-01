// 🌗 Somebody turns Glowside and Tide Shore off while a child is playing (docs/DEPLOY.md): the open page reloads itself and the child plays on.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('off and on again while the page is open: same build, no broken login', async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_GLOWSIDE: '1', LEO_NEW_LANDS: '1' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.seen.ann', '1'); } catch { /* */ } });
  const open = async () => { await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`); await page.waitForFunction(() => (window as any).__leo); };
  const join = async () => {
    await page.fill('#f-name', 'Ann'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 120_000 });
    await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  };
  const has = () => page.evaluate(() => ({ glow: !!(window as any).__leo.glowView, shore: !!(window as any).__leo.world.shore }));
  /** the server comes back with other values; the page sees it, reloads by itself and shows the join screen */
  const change = async (env: Record<string, string>) => {
    await page.evaluate(() => { (window as any).__old = true; });
    await srv.restart(env);
    await page.waitForFunction(() => !(window as any).__old && !document.getElementById('login')!.classList.contains('hidden'), null, { polling: 300, timeout: 120_000 });
    await open(); // the address lost its ?test=1 when the child joined
  };
  try {
    await open(); await join(); expect(await has()).toEqual({ glow: true, shore: true });
    // the worst moment: the child is on the other side
    await srv.admin('tp Ann -1177 8'); await page.waitForFunction(() => (window as any).__ui.state.glow, null, { polling: 100, timeout: 60_000 });
    await change({ LEO_GLOWSIDE: '0', LEO_NEW_LANDS: '0' });
    await join(); expect(await has()).toEqual({ glow: false, shore: false });
    expect(await page.evaluate(() => Math.hypot((window as any).__leo.me.x, (window as any).__leo.me.z))).toBeLessThan(25);
    await change({}); await join(); expect(await has()).toEqual({ glow: true, shore: true });
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});
