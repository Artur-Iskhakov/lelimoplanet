// A real zap on a real monster: squash, the short hold, the defeat pop, and Calm lights without the hold.
import fs from 'node:fs';
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

for (const calm of [false, true]) test(`zapping a monster until it is beaten${calm ? ' (Calm lights)' : ''}`, async ({ page }) => {
  test.setTimeout(150_000);
  const srv = await startServer({ LEO_FREEZE_PHASE: '0.3' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(c => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.calm', c ? '1' : '0'); localStorage.setItem('seen.zap', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; }, calm);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  if (!process.env.LEO_SHOTS) await page.evaluate(() => { (window as any).__leo.engine.renderer.render = () => {}; }); // the test needs no picture
  await page.fill('#f-name', 'Zap'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await expect(page.locator('#hud')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => { (window as any).__ui.set({ intro: -1, tutorial: -1 }); (window as any).__pause = false; }); // the story is over: no zap works under it
  const spot = await page.waitForFunction(() => {
    const l = (window as any).__leo, b = [...l.bots.values()].find((v: any) => v.snap[1] === 0 && v.snap[8] === 1 && !v.snap[11]) as any; // an ordinary Gloop
    return b ? [b.snap[0], b.snap[2], b.snap[4]] : null;
  }, null, { polling: 200, timeout: 30_000 }).then(h => h.jsonValue()) as number[];
  await srv.admin(`tp Zap ${(spot[1] + 5).toFixed(1)} ${spot[2].toFixed(1)}`);
  // aim at that Gloop and fire; watch what its body does in every frame
  const r = await page.evaluate(async id => {
    const l = (window as any).__leo, out = { hits: 0, held: 0, low: 1, died: false, small: 1, end: 0 };
    const until = performance.now() + 45_000;
    while (performance.now() < until) {
      await new Promise(res => requestAnimationFrame(res));
      const b = l.bots.get(id), j = b?.view.juice; if (!b) { out.end = 2; break; }
      const p = b.snap; l.me.camYaw = Math.atan2(p[2] - l.me.x, p[4] - l.me.z);
      const d = Math.hypot(p[2] - l.me.x, p[4] - l.me.z);
      if (j.isDying) { out.died = true; out.small = Math.min(out.small, b.view.root.scale.y); }
      else if (out.died) { if (b.snap[8] === 1) break; } // beaten for the picture, alive for the server: wrong
      else if (p[8] === 1 && d < 14) window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true }));
      if (j.hold > 0) out.held++;
      if (b.hitAt && !out.died) { out.hits++; out.low = Math.min(out.low, j.sy); }
    }
    return out;
  }, spot[0]);
  if (process.env.LEO_SHOTS) fs.writeFileSync(`${process.env.LEO_SHOTS}/hits-${calm}.json`, JSON.stringify(r));
  expect(r.died).toBe(true);
  expect(r.small).toBeLessThan(0.9);
  expect(r.end).toBe(2);
  expect(r.hits).toBeGreaterThan(0);
  if (calm) { expect(r.held).toBe(0); expect(r.low).toBeGreaterThan(0.85); }
  else { expect(r.held).toBeGreaterThan(0); expect(r.low).toBeLessThan(0.85); }
  expect(errors).toEqual([]);
  await srv.stop();
});
