// 🌋❄️ A magma pack and a frost pack (LEO_SHOTS=<folder>; PRESET=low|medium).
import { test, type Page } from '@playwright/test';
import { startServer } from '../helpers';
const dir = process.env.LEO_SHOTS;
test.skip(!dir, 'shots only');
test.use({ launchOptions: { args: [] } });
const shot = (page: Page, name: string) => page.screenshot({ path: `${dir}/${name}.png`, timeout: 15_000 }).catch(e => console.log('shot failed', name, e.message));

test('danger zone packs', async ({ page }) => {
  test.setTimeout(240_000);
  const preset = process.env.PRESET ?? 'low';
  const srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_SIEGE_FIRST: '99999' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; }, preset);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  if (preset !== 'low') await page.waitForFunction(() => (window as any).__leo.models.has('yeti'), null, { polling: 500, timeout: 60_000 }).catch(() => {});
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  for (const zone of ['volcano', 'ice']) {
    const line = (await srv.admin('packs')).split('\n').find(l => l.startsWith(zone))!;
    const [, x, z] = line.match(/at \((-?\d+), (-?\d+)\)/)!.map(Number);
    await srv.admin(`tp Lev ${x - 40} ${z + 4}`);
    for (let i = 0; i < 12; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(250); }
    await page.evaluate(async ([px, pz]) => {
      const l = (window as any).__leo, e = l.engine; e.renderer.shadowMap.enabled = false;
      l.me.camYaw = Math.atan2(px - l.me.x, pz - l.me.z); (window as any).__steps = 8; await new Promise(r => setTimeout(r, 500));
      const gy = l.me.y;
      e.camera.position.set(px - 14, gy + 7, pz + 9); e.camera.lookAt(px, gy, pz); e.camera.updateMatrixWorld();
      e.__render(e.scene, e.camera);
      const img = (document.getElementById('shotbg') as HTMLImageElement) ?? Object.assign(document.createElement('img'), { id: 'shotbg' });
      img.src = e.renderer.domElement.toDataURL('image/png');
      Object.assign(img.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', zIndex: '1' });
      document.body.prepend(img); await new Promise(r => setTimeout(r, 200));
    }, [x, z]);
    await shot(page, `danger-${zone}-${preset}`);
  }
  await srv.stop();
});
