// 🌧️ A rainy day is not a white screen (the bloom of Medium), and the shop's buttons stay inside their card.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('rain is darker than a clear day; shop buttons fit', async ({ page }) => {
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25', LEO_SIEGE_FIRST: '99999' });
  try {
    await page.setViewportSize({ width: 1024, height: 640 });
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.fill('#f-name', 'Rainy'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
    // the story's space view is gone only after the next drawn frame. A scout who landed next to the shop has the prompt already, so on a
    // slow computer the test came to the sky below before that frame and measured the space view twice (26.95 = 26.95)
    await page.waitForFunction(() => (window as any).__leo.engine.renderer.domElement.dataset.view === 'plaza', null, { polling: 100, timeout: 60_000 });

    // the shop: a gadget I own has three buttons (UPGRADE, Tune, Sell)
    await srv.admin('give Rainy 900'); await srv.admin('tp Rainy 0 -5');
    await page.evaluate(() => (window as any).__ui.send({ t: 'buy', id: 'rover' }));
    await expect(page.locator('#prompt')).toContainText('LEVI SHOP', { timeout: 20_000 });
    await page.keyboard.press('KeyE');
    await expect(page.locator('.sell[data-id=rover]')).toBeVisible({ timeout: 20_000 });
    const out = await page.evaluate(() => [...document.querySelectorAll('#shop-items .item button')].filter(b => b.getBoundingClientRect().right > b.closest('.item')!.getBoundingClientRect().right).map(b => b.textContent));
    expect(out).toEqual([]);

    // the sky: the same view at noon, towards the sun, clear and in rain
    const light = await page.evaluate(() => {
      const w = window as any, { engine: e, env, THREE: T } = w.__leo; w.__pause = true; w.__steps = 0;
      e.setPreset('medium'); env.frozen = true; env.phase = 0.25;
      const c = document.createElement('canvas'); c.width = 64; c.height = 40; const k = c.getContext('2d')!;
      return [0, 1].map(r => {
        env.weather = r; env.rainAmount = r; e.camera.position.set(30, 5, 0); env.update(0.001, e.camera, new T.Vector3(30, 3, 0));
        const s = env.sky.material.uniforms.sunPosition.value; e.camera.lookAt(30 + s.x, 5 + 0.1 * Math.hypot(s.x, s.z), s.z); e.camera.updateMatrixWorld();
        e.followLight(30, 5, 0, env.lightDir); e.render(0); k.drawImage(e.renderer.domElement, 0, 0, 64, 40);
        const d = k.getImageData(0, 0, 64, 40).data; let m = 0; for (let i = 0; i < d.length; i += 4) m += (d[i] + d[i + 1] + d[i + 2]) / 3;
        return m / 2560;
      });
    });
    expect(light[1], `clear ${light[0]}, rain ${light[1]}`).toBeLessThan(light[0]); // it was 213 against 138
    expect(light[1]).toBeGreaterThan(50);
  } finally { await srv.stop(); }
});
