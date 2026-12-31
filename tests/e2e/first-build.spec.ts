// "Power Up" is the fifth mission: a new scout is led out of the plaza to a free place and told which key opens Build Mode.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('Power Up: the light leads to a place to build, C and a click put the Solar Panel there', async ({ page }) => {
  test.setTimeout(150_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.buildkid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.fill('#f-name', 'BuildKid'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
    await srv.admin('give BuildKid 50');
    await srv.admin('mission BuildKid m17');
    await expect(page.locator('#h-mission')).toContainText('Build a Solar Panel');
    await expect(page.locator('.objpill')).toContainText('Go to: A good place to build', { timeout: 20_000 });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/build-1.png` });
    const at = await page.evaluate(() => { const m = (window as any).__leo.me; return { x: m.x, z: m.z }; });
    expect(Math.hypot(at.x, at.z)).toBeLessThan(24); // still on the plaza
    await srv.admin('tp BuildKid 40 0');
    await expect(page.locator('#h-mission')).toContainText('Press C', { timeout: 20_000 });
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/build-2.png` });
    await page.keyboard.press('KeyC');
    await expect(page.locator('body')).toHaveClass(/building/);
    if (process.env.SHOTS) { await page.waitForTimeout(1500); await page.screenshot({ path: `${process.env.SHOTS}/build-3.png` }); }
    await expect(page.locator('#palette')).toContainText('Solar Panel'); // already chosen
    await page.mouse.click(640, 330);
    await expect(async () => { await page.mouse.click(640, 330); expect(await page.evaluate(() => (window as any).__ui.state.you.mission.title)).not.toBe('Power Up'); }).toPass({ timeout: 30_000 });
  } finally { await srv.stop(); }
});
