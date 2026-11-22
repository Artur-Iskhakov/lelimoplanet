// 🐸 Animal astronauts on Medium graphics (runs only with LEO_SHOTS=<folder>).
import fs from 'node:fs';
import { test } from '@playwright/test';
import { startServer } from '../helpers';
test.skip(!process.env.LEO_SHOTS, 'shots only');
test('species shot', async ({ page }) => {
  test.setTimeout(240_000);
  const srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_NO_BOTS: '1' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'medium'); localStorage.setItem('leo.species', '1'); localStorage.setItem('seen.lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  page.on('console', m => { if (/model|rror/i.test(m.text())) console.log('CONSOLE', m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.screenshot({ path: `${process.env.LEO_SHOTS}/species-login.png` });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.waitForTimeout(4000);
  for (let i = 0; i < 3; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(400); }
  // three more animal astronauts next to me, each with a different animation
  const shots = await page.evaluate(async () => {
    const l = (window as any).__leo, cam = l.engine.camera, r = l.engine.renderer; r.shadowMap.enabled = false;
    const me = l.myAvatar.root.position;
    const avs: any[] = [];
    for (const s of [2, 3, 4, 0]) { const a = new l.Avatar(0xff8a3a, 'Test' + s); a.setSpecies(s); a.setHat(avs.length + 1); a.root.position.set(me.x + 2.2 * (avs.length + 1), me.y, me.z); l.engine.scene.add(a.root); avs.push(a); }
    await new Promise(res => setTimeout(res, 2500));
    const out: string[] = [];
    for (const [k, t] of [[0, 0.5], [1, 1.3]]) {
      avs.forEach((a, i) => a.animate([1, 2, 0, 3][i], t, 0.4, 5, 0, i === 2 ? 1 : 0));
      l.myAvatar.animate(k ? 2 : 0, t, 0.4, 8, 0, 0);
      cam.position.set(me.x + 5, me.y + 2.6, me.z + 8.5); cam.lookAt(me.x + 4.5, me.y + 1.1, me.z); cam.updateMatrixWorld();
      l.engine.__render(l.engine.scene, cam);
      out.push(r.domElement.toDataURL('image/png'));
    }
    return out;
  });
  shots.forEach((s: string, i: number) => fs.writeFileSync(`${process.env.LEO_SHOTS}/species-${i}.png`, Buffer.from(s.split(',')[1], 'base64')));
  await srv.stop();
});
