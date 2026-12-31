// 🙂 The Neuro Lab as the game opens it: big fly and brain, five game buttons, and one button to the full lab that is remembered.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('the game opens the Neuro Lab in the easy view; the full lab is one button away', async ({ page }) => {
  test.setTimeout(150_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('**/stand-in', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>game</title>' })); // a page of the same site to hold the lab window
  try {
    for (const [width, height] of [[1024, 640], [1280, 720]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`http://127.0.0.1:${srv.port}/stand-in`);
      await page.evaluate(() => { localStorage.removeItem('neuro.view'); document.body.innerHTML = '<iframe id="lab" style="position:fixed;inset:0;width:100%;height:100%;border:0" src="/neurolab.html?mock=1&quality=low&view=easy"></iframe>'; });
      const lab = page.frameLocator('#lab'), frame = () => page.frames().find(f => f.url().includes('neurolab'))!;
      await expect.poll(() => !!frame()).toBe(true);
      await frame().waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
      await expect(lab.locator('.easygames button')).toHaveCount(5);
      for (const hard of ['.tell', '.legend', '.nl-bottom', '.brainstats']) await expect(lab.locator(hard)).toBeHidden();
      // all of the top bar is on the screen
      const cut = await frame().evaluate(() => [...document.querySelectorAll('.nl-top button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || b.scrollWidth > b.clientWidth + 2); }).map(b => b.textContent));
      expect(cut, `${width}`).toEqual([]);
      await lab.locator('.easygames button').nth(3).click();
      await expect(lab.locator('.goalstatus')).toContainText('shadow', { timeout: 20_000 });
      if (process.env.LEO_SHOTS) await page.screenshot({ path: `${process.env.LEO_SHOTS}/easy-${width}.png` });
      await lab.getByTestId('view-toggle').click();
      await expect(lab.locator('.tell')).toBeVisible(); await expect(lab.locator('.nl-bottom')).toBeVisible();
      expect(await page.evaluate(() => localStorage.getItem('neuro.view'))).toBe('full');
    }
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});
