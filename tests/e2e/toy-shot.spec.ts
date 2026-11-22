// 🧸 Toy Moon: the island, the games and the hats (runs only with LEO_SHOTS=<folder>).
import fs from 'node:fs';
import { test } from '@playwright/test';
import { TOY, TOY_STATIONS } from '../../shared/toymoon';
import { startServer } from '../helpers';
test.skip(!process.env.LEO_SHOTS, 'shots only');
test('toy moon shot', async ({ page }) => {
  test.setTimeout(300_000);
  const dir = process.env.LEO_SHOTS!;
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.3' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.species', '0'); localStorage.setItem('seen.lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; try { (window as any).speechSynthesis.speak = () => {}; } catch { /* */ } });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { const e = (window as any).__leo.engine; e.__render = e.renderer.render.bind(e.renderer); e.renderer.render = () => {}; });
  await page.fill('#f-name', 'Tiny'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.waitForTimeout(3000);
  const render = async (name: string, cam: number[], look: number[]) => {
    const png = await page.evaluate(([c, l]) => {
      const L = (window as any).__leo, cm = L.engine.camera, r = L.engine.renderer; r.shadowMap.enabled = false;
      cm.position.set(c[0], c[1], c[2]); cm.lookAt(l[0], l[1], l[2]); cm.updateMatrixWorld();
      L.env.update(0.016, cm, cm.position); L.engine.__render(L.engine.scene, cm);
      return r.domElement.toDataURL('image/png');
    }, [cam, look]);
    fs.writeFileSync(`${dir}/${name}.png`, Buffer.from(png.split(',')[1], 'base64'));
  };
  await render('toy-portal', [18, 7, -2], [10, 3, -10]);
  const st = TOY_STATIONS[0];
  await srv.admin(`tp Tiny ${st.x.toFixed(1)} ${(st.z - 3).toFixed(1)}`);
  for (let i = 0; i < 12; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(250); }
  await page.evaluate(() => (window as any).__leo.myAvatar.setHat(4));
  for (let i = 0; i < 6; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(250); }
  await render('toy-island', [TOY.x + 26, 16, TOY.z - 28], [TOY.x, 3, TOY.z]);
  const me = await page.evaluate(() => { const p = (window as any).__leo.myAvatar.root.position; return [p.x, p.y, p.z]; });
  await render('toy-hat', [me[0] + 2.2, me[1] + 2.2, me[2] - 3.2], [me[0], me[1] + 1.4, me[2]]);
  for (const game of ['count', 'shapes', 'sort', 'pattern', 'more']) {
    const s = TOY_STATIONS.find(x => x.game === game)!;
    await srv.admin(`tp Tiny ${s.x.toFixed(1)} ${(s.z - 2).toFixed(1)}`);
    for (let i = 0; i < 4; i++) { await page.evaluate(() => { (window as any).__steps = 10; }); await page.waitForTimeout(250); }
    await page.evaluate(g => { const ui = (window as any).__ui; ui.set({ toyGame: g, toyRound: null, toyResult: null }); ui.send({ t: 'toy', act: 'start', game: g }); }, game);
    await page.waitForFunction(() => (window as any).__ui.state.toyRound, null, { timeout: 10_000 });
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${dir}/toy-game-${game}.png`, timeout: 15_000 }).catch(() => console.log('SHOTFAIL', game));
  }
  await page.evaluate(() => (window as any).__ui.set({ toyAlbum: true }));
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}/toy-album.png`, timeout: 15_000 }).catch(() => console.log('SHOTFAIL album'));
  await srv.stop();
});
