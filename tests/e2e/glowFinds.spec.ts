// 🌗 Things to find on Glowside, in a real browser (docs/specs/glowside.md, slice 2b, criteria 19-21). Needs LEO_GLOWSIDE=1 at build and here,
// like glowside.spec.ts. Screenshots go to LEO_SHOTS or test-results/glowside/.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { GLOW_PLACES, PEARLS, PLACES } from '../../shared/glowFinds';
import { startServer } from '../helpers';
import { runAxe, smallTargets } from './a11y-helpers';

test.skip(process.env.LEO_GLOWSIDE !== '1', 'the flip is off: build and run with LEO_GLOWSIDE=1');
test.use({ viewport: { width: 860, height: 500 } });
const OUT = process.env.LEO_SHOTS ?? path.join('test-results', 'glowside');
const save = (name: string, png: Buffer) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${name}.png`), png); };

test('six places, a pearl from each, and the page that remembers them', async ({ page }) => {
  test.setTimeout(900_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const frames = (n: number) => page.evaluate(k => new Promise<void>(res => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : res()); f(); }), n);
  /** to normal (x, z) on the other side, looking at (lx, lz) */
  const go = async (x: number, z: number, lx: number, lz: number) => {
    await srv.admin(`tp Ann ${x - 1200} ${z}`);
    await page.waitForFunction(([a, b]) => { const m = (window as any).__leo.me; return Math.hypot(m.x - a, m.z - b) < 4 && m.onGround; }, [x, z], { polling: 100, timeout: 60_000 });
    await page.evaluate(([a, b]) => { const m = (window as any).__leo.me; m.yaw = m.camYaw = Math.atan2(a - m.x, b - m.z); m.camPitch = 0.12; }, [lx, lz]);
  };
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'medium'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.hints', 'off'); localStorage.setItem('leo.seen.ann', '1'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.waitForFunction(() => (window as any).__leo);
    await page.fill('#f-name', 'Ann'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 120_000 });
    await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
    await expect(page.locator('#h-finds')).toHaveCount(0);

    for (const [i, k] of GLOW_PLACES.entries()) {
      const p = PLACES[k];
      if (process.env.LEO_SHOTS) { await go(p.x, p.z + 60, p.x, p.z); await frames(8); save(`far-${k}`, await page.screenshot()); }
      await go(p.x - 3, p.z + 11, p.x, p.z); await expect(page.getByTestId('placecard')).toHaveAttribute('data-place', k); await frames(8);
      // 0.2 is enough to see it grow: a frame counts for at most 0.05 s of game time, so on a slow CI machine the whole 4 s take minutes (tests/client/glowFinds.test.ts covers the end)
      if (k === 'salt') await page.waitForFunction(() => (window as any).__leo.glowView.places.brain.grow > 0.2, null, { polling: 100, timeout: 60_000 });
      if (k === 'pillows') { await page.keyboard.press('Space'); await page.waitForFunction(() => (window as any).__leo.glowView.places.brain.crack > 0, null, { polling: 50, timeout: 60_000 }); await frames(2); }
      if (process.env.LEO_SHOTS || i === 0) save(`place-${k}`, await page.screenshot());
      const pearl = PEARLS[i * 2 + 1]; await go(pearl.x, pearl.z, p.x, p.z);
      await page.waitForFunction(n => (window as any).__ui.state.you.glow.pearls.includes(n), i * 2 + 1, { polling: 100, timeout: 60_000 });
    }
    const coins = await page.evaluate(() => (window as any).__ui.state.you.coins);
    expect(coins).toBeGreaterThanOrEqual(30); await expect(page.locator('#h-finds')).toContainText('6/12');
    expect(await smallTargets(page, 44, '.glowdock')).toEqual([]);

    await page.keyboard.press('Digit7'); const pg = page.locator('#finds-page'); await expect(pg).toBeVisible();
    await expect(pg.locator('li.on')).toHaveCount(6); await expect(pg.locator('.findlabel[data-label="REAL"]')).toHaveCount(6); await expect(pg.locator('.findlabel[data-label="FICTION"]')).toHaveCount(4); // the places, and the three kinds of living things
    save('finds-page', await page.screenshot());
    await pg.locator('.why-chip').first().click(); await expect(page.getByTestId('why-card')).toContainText('National Park Service');
    for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement?.closest('#finds-page, .why-card'))).toBe(true); }
    await page.keyboard.press('Escape'); await expect(page.getByTestId('why-card')).toHaveCount(0);
    expect(await runAxe(page, { include: '#finds-page' })).toEqual([]);
    await page.keyboard.press('Digit7'); await expect(pg).toHaveCount(0);
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});
