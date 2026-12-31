// VS-01: perf HUD + slice stress scene (plaza, 6 avatars, bots on, Medium).
// Budgets: spec §7 VS-01 / docs/art/STYLE_LOCK.md §Budgets: calls <= 400, tris <= 1.2M, textures <= 384 MB.
// Frame times (p50/p95) are only RECORDED: SwiftShader is a software GPU and says nothing about a MacBook (SAT VS-PERF-PLAZA).
// The stress test runs only with LEO_PERF=1 (like perf.spec.ts); the HUD visibility test is cheap and always runs.
import { expect, test } from '@playwright/test';
import { Client, startServer } from '../helpers';

const BUDGET = { calls: 400, tris: 1_200_000, texMB: 384 };
const PRESET = process.env.LEO_PERF_PRESET ?? 'medium'; // LEO_PERF_PRESET=low checks the Low preset with the same scene

test('perf HUD is visible only with ?perf=1', async ({ page }) => {
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.waitForFunction(() => (window as any).__leo);
    await page.waitForFunction(() => document.readyState === 'complete' && !!(window as any).__leo.engine);
    expect(await page.locator('#perf-hud').count()).toBe(0);
    expect(await page.evaluate(() => (window as any).__perf)).toBeUndefined();
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1&perf=1#pass=test`);
    await page.waitForFunction(() => (window as any).__leo);
    await page.fill('#f-name', 'Perf'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    await page.evaluate(() => { (window as any).__steps = 5; });
    await expect(page.locator('#perf-hud')).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('#perf-hud')).toContainText('p95');
  } finally { await srv.stop(); }
});

test('slice stress: plaza, 6 avatars, bots on, Medium stays within count budgets', async ({ page }) => {
  test.skip(!process.env.LEO_PERF, 'set LEO_PERF=1');
  test.setTimeout(480_000);
  await page.setViewportSize({ width: 640, height: 360 }); // software GL: small canvas, same scene (counts do not depend on size)
  const srv = await startServer({ LEO_PROXY: 'fly' }); // bots ON; fly mode lets each mate come from its own address (max 10 new players per IP)
  const mates: Client[] = [];
  try {
    for (let i = 0; i < 5; i++) { const c = await Client.open(srv.port, { 'fly-client-ip': `10.8.0.${i + 2}` }); await c.join(`Mate${i}`, '1234'); mates.push(c); await c.walkTo(2 + i * 1.5, 3 + (i % 2) * 2, 1, 5, 20); }
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); } catch { /* */ } }, PRESET);
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1&perf=1#pass=test`);
    await page.waitForFunction(() => (window as any).__leo);
    await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 240_000 });
    // a new player starts with the story intro, whose camera looks down on the WHOLE island from 670 m: skip it (as the
    // other specs do), so the numbers are the plaza at play height (the intro overview is reported in the VS-01 perf PR)
    await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
    await srv.admin('tp Lev 0 2');
    await page.waitForFunction(() => (window as any).__leo.remotes.size >= 5, null, { polling: 500, timeout: 30_000 });
    // let frames run (software GL is slow), then read the HUD numbers
    await page.waitForFunction(() => ((window as any).__perf?.stats().frames ?? 0) > 20, null, { polling: 500, timeout: 120_000 });
    const f0 = await page.evaluate(() => (window as any).__perf.stats().frames);
    await page.waitForFunction(n => (window as any).__perf.stats().frames >= n + 10, f0, { polling: 500, timeout: 120_000 });
    const s = await page.evaluate(() => {
      const p = (window as any).__perf.stats(), l = (window as any).__leo;
      return { ...p, preset: l.engine.preset, avatars: l.remotes.size + 1, bots: l.bots instanceof Map ? l.bots.size : 0 };
    });
    console.log('PERF-SLICE', JSON.stringify(s));
    await test.info().attach('perf-slice.json', { body: JSON.stringify({ budget: BUDGET, ...s }, null, 1), contentType: 'application/json' });
    expect(s.preset).toBe(PRESET);
    expect(s.avatars).toBeGreaterThanOrEqual(6);
    expect(s.bots).toBeGreaterThan(0);
    expect(s.calls).toBeGreaterThan(0);
    expect.soft(s.calls).toBeLessThanOrEqual(BUDGET.calls);
    expect.soft(s.tris).toBeLessThanOrEqual(BUDGET.tris);
    expect.soft(s.texMB).toBeLessThanOrEqual(BUDGET.texMB);
    // soft: all three numbers are reported even when one is over budget
    // p50 / p95 frame ms: recorded above, deliberately NOT asserted on SwiftShader
  } finally { mates.forEach(c => c.close()); await srv.stop(); }
});
