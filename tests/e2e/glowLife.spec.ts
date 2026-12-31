// 🌗 The life of Glowside in a real browser (docs/specs/glowside.md, slice 3b). Needs LEO_GLOWSIDE=1 at build and here, like glowside.spec.ts.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { BURROWS, FLOWERS } from '../../shared/glowLife';
import { startServer } from '../helpers';
import { runAxe, smallTargets } from './a11y-helpers';

test.skip(process.env.LEO_GLOWSIDE !== '1', 'the flip is off: build and run with LEO_GLOWSIDE=1');
test.use({ viewport: { width: 1100, height: 640 } });
const OUT = process.env.LEO_SHOTS ?? path.join('test-results', 'glowside');
const save = (name: string, png: Buffer) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${name}.png`), png); };

test('three lights, a flower, a sleepy burrower, the flutterers and the call', async ({ page }) => {
  test.setTimeout(900_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const frames = (n: number) => page.evaluate(k => new Promise<void>(res => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : res()); f(); }), n);
  let glow = false;
  const go = async (x: number, z: number, lx: number, lz: number, dist = 7) => {
    await srv.admin(`tp Ann ${x - (glow ? 1200 : 0)} ${z}`);
    await page.waitForFunction(([a, b]) => { const m = (window as any).__leo.me; return Math.hypot(m.x - a, m.z - b) < 3 && m.onGround; }, [x, z], { polling: 100, timeout: 60_000 });
    await page.evaluate(([a, b, d]) => { const m = (window as any).__leo.me; m.yaw = m.camYaw = Math.atan2(a - m.x, b - m.z) + 0.55; m.camPitch = 0.3; m.camDist = d; }, [lx, lz, dist]);
  };
  // game time is slow on a computer without a GPU: the behaviour itself is moved on by hand (tests/client/lifeBrain.test.ts has the seconds)
  const live = (secs: number) => page.evaluate(s => { const L = (window as any).__leo, u = (window as any).__ui; for (let i = 0; i < s * 20; i++) L.glowView.life.brain.step(0.05, { x: L.me.x, z: L.me.z, still: true, run: false }, u.state.glowKind, u.state.you.glow.flowers); }, secs);
  const mine = (what: string) => page.evaluate(w => { const g = (window as any).__ui.state.you.glow; return w === 'call' ? g.call : g[w].length; }, what);
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'medium'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.hints', 'off'); localStorage.setItem('leo.seen.ann', '1'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.waitForFunction(() => (window as any).__leo);
    await page.fill('#f-name', 'Ann'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 120_000 });
    await page.evaluate(() => { (window as any).__ui.set({ intro: -1, tutorial: -1 }); (window as any).__leo.objective.off = true; });

    // the stone sign at home, and what the lens shows at the same spot
    const F = FLOWERS[0], B = BURROWS[0]; await go(B.x + 3.5, B.z - 4, B.x, B.z, 5); await frames(15); save('sign-home', await page.screenshot());
    await page.keyboard.down('Digit8'); await page.waitForFunction(() => (window as any).__leo.glowView.lens.a === 1, null, { polling: 50, timeout: 60_000 }); await frames(3); save('sign-lens', await page.screenshot()); await page.keyboard.up('Digit8');
    await expect(page.locator('#h-kind')).toHaveCount(0);
    await go(26, 9, F.x, F.z); await page.waitForFunction(() => (window as any).__ui.state.atStone, null, { polling: 100, timeout: 60_000 });
    await page.keyboard.press('KeyE'); await page.waitForFunction(() => (window as any).__ui.state.glow && (window as any).__leo.glowView.wave.k === 1, null, { polling: 100, timeout: 60_000 }); glow = true;

    // the lights: plain → flower → warm → plain; nothing compiles; each has its own picture and word
    await go(F.x + 3.5, F.z - 3.5, F.x, F.z, 5); await frames(12); save('light-plain', await page.screenshot());
    const programs = () => page.evaluate(() => (window as any).__leo.engine.renderer.info.programs.length), p0 = await programs(), kind = page.locator('#h-kind');
    await expect(kind).toContainText('Plain light');
    const lit = (v: string) => page.waitForFunction(k => (window as any).__leo.glowView[k] === 1, v, { polling: 100, timeout: 60_000 });
    await page.keyboard.press('Digit9'); await expect(kind).toContainText('Flower light'); await expect(page.getByTestId('lightcard')).toContainText('We paint the hidden pattern'); await lit('flower'); await frames(2); save('light-flower', await page.screenshot());
    await expect(page.getByTestId('glowcall')).toHaveCount(0);

    // a flower opens, once; then Dr. Molly calls
    await go(F.x + 1, F.z - 1, F.x, F.z, 5); await expect.poll(() => mine('flowers'), { timeout: 60_000 }).toBe(1);
    const call = page.getByTestId('glowcall'); await expect(call).toBeVisible(); await live(1); await frames(3); save('flower-call', await page.screenshot());
    expect(await smallTargets(page, 44, '.glowdock, .glowcall')).toEqual([]);
    await page.keyboard.press('KeyY'); await expect(call).toHaveCount(0); await expect(page.getByTestId('glowtrack')).toContainText('0/3');
    for (const [n, i] of [0, 1, 2].entries()) {
      const q = FLOWERS[i]; await go(q.x + 4, q.z - 3, q.x, q.z, 6); await live(16);
      await expect.poll(async () => { const c = await mine('call'); return c.s === 'done' ? 3 : c.led.length; }, { timeout: 60_000 }).toBeGreaterThanOrEqual(n + 1);
      if (n === 1) { await frames(3); save('flutterers', await page.screenshot()); }
    }
    expect(await mine('call')).toMatchObject({ s: 'done' }); await expect(page.getByTestId('glowtrack')).toHaveCount(0);

    // warm light shows who sleeps in the mound; standing still brings it out
    await page.keyboard.press('Digit9'); await expect(kind).toContainText('Warm light'); await lit('warmth');
    await go(B.x + 3.5, B.z - 4, B.x, B.z, 5); await expect(page.getByTestId('lightcard')).toContainText('We paint warmth'); await frames(4); save('light-warm', await page.screenshot());
    await live(8); await expect.poll(() => mine('seen'), { timeout: 60_000 }).toBeGreaterThanOrEqual(2); await frames(2); save('burrow-warm-out', await page.screenshot());
    await page.keyboard.press('Digit9'); await expect(kind).toContainText('Plain light'); await expect(page.getByTestId('lightcard')).toHaveCount(0);
    await page.waitForFunction(() => (window as any).__leo.glowView.warmth === 0, null, { polling: 100, timeout: 60_000 }); await live(8); await frames(2); save('burrow-out', await page.screenshot());
    expect(await programs(), 'shader programs').toBe(p0);
    const calls = await page.evaluate(() => { const g = (window as any).__leo.glowView.life; let n = 0; g.there.traverse((o: any) => { if (o.isMesh) n++; }); return n; }); expect(calls).toBeLessThanOrEqual(6);

    // the page of finds
    await page.keyboard.press('Digit7'); const pg = page.locator('#finds-page'); await expect(pg).toBeVisible();
    await expect(pg.locator('[data-life="flower"]')).toHaveAttribute('data-found', /[1-3]/); await expect(pg.locator('[data-life="burrower"]')).toHaveAttribute('data-found', '1'); await expect(pg.locator('[data-life="flutterer"]')).toHaveAttribute('data-found', /[1-3]/);
    await expect(pg.locator('.findlabel[data-label="MODEL"]')).toHaveCount(2);
    await pg.locator('[data-life="burrower"]').scrollIntoViewIfNeeded(); save('finds-life', await page.screenshot());
    await pg.locator('[data-life="burrower"] .why-chip').first().click(); await expect(page.getByTestId('why-card')).toContainText('Gracheva'); await page.keyboard.press('Escape');
    expect(await smallTargets(page, 44, '#finds-page')).toEqual([]); expect(await runAxe(page, { include: '#finds-page' })).toEqual([]);
    await page.keyboard.press('Digit7'); expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});
