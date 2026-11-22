// 🎯 The objective marker: beam + screen marker + pill + minimap (runs only with LEO_SHOTS=<folder>).
import fs from 'node:fs';
import { test } from '@playwright/test';
import { startServer } from '../helpers';
test.skip(!process.env.LEO_SHOTS, 'shots only');
test.use({ launchOptions: { args: [] } });
test('objective shot', async ({ page }) => {
  test.setTimeout(240_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.3' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  await srv.admin('mission Lev m21'); // 🌋 Into the Fire
  await srv.admin('tp Lev 150 -60');
  for (let i = 0; i < 12; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(300); }
  for (const [name, yaw] of [['ahead', 0], ['behind', Math.PI]] as const) {
    const info = await page.evaluate(async y => {
      const l = (window as any).__leo, me = l.me;
      const t = { x: 228, z: -132 };
      me.camYaw = Math.atan2(t.x - me.x, t.z - me.z) + y;
      (window as any).__steps = 2; await new Promise(r => setTimeout(r, 400));
      l.engine.renderer.shadowMap.enabled = false;
      l.engine.__render(l.engine.scene, l.engine.camera);
      // the WebGL canvas is not captured by page screenshots in headless Chromium: show the frame as an image under the HUD
      const img = (document.getElementById('shotbg') as HTMLImageElement) ?? Object.assign(document.createElement('img'), { id: 'shotbg' });
      img.src = l.engine.renderer.domElement.toDataURL('image/png');
      Object.assign(img.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: '1' });
      document.body.prepend(img); await new Promise(r => setTimeout(r, 200));
      return { pill: document.querySelector('.objpill')?.textContent, mark: (document.querySelector('.objmark') as HTMLElement)?.style.transform, off: document.querySelector('.objmark')?.classList.contains('off') };
    }, yaw);
    console.log(name, JSON.stringify(info));
    await page.screenshot({ path: `${process.env.LEO_SHOTS}/objective-${name}.png`, timeout: 15_000 }).catch(e => console.log('shot failed', e.message));
  }
  fs.existsSync(String(process.env.LEO_SHOTS));
  await srv.stop();
});
