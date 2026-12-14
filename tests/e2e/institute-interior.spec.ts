// VS-07 Institute interior: entering the Institute shows the hub over a 3D interior (canvas data-view="institute"),
// leaving restores the plaza. Shots + budget (LEO_SHOTS=1):  LEO_SHOTS=1 npx playwright test tests/e2e/institute-interior.spec.ts --trace off
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../helpers';

test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

async function enter(page: Page, port: number, preset = 'medium') {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; }, preset);
  await page.goto(`http://127.0.0.1:${port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 90_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
}
const at = (page: Page, x: number, z: number) => page.waitForFunction(([x, z]) => { (window as any).__steps = 2; const me = (window as any).__leo.me; return Math.hypot(me.x - x, me.z - z) < 1; }, [x, z], { polling: 300, timeout: 30_000 });
const view = (page: Page) => page.evaluate(() => (window as any).__leo.engine.renderer.domElement.dataset.view);
async function step(page: Page, n = 3) { await page.evaluate(k => { (window as any).__steps = k; }, n); await page.waitForFunction(() => (window as any).__steps === 0, null, { polling: 200, timeout: 60_000 }); }

test('entering the Institute shows the hub over the interior canvas, leaving restores the plaza', async ({ page }) => {
  test.setTimeout(180_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await enter(page, srv.port);
    await srv.admin('tp Lev -3.9 1.9'); await at(page, -3.9, 1.9);
    expect(await view(page)).toBe('plaza');
    await page.evaluate(() => (window as any).__ui.set({ labOpen: true, lab: null, node: null }));
    await step(page, 4);
    await expect(page.locator('#lab')).toBeVisible();
    await page.waitForFunction(() => { (window as any).__steps = 2; return (window as any).__leo.engine.renderer.domElement.dataset.view === 'institute'; }, null, { polling: 300, timeout: 30_000 });
    expect(await page.evaluate(() => !!(window as any).__interior())).toBe(true);
    await page.evaluate(() => (window as any).__ui.set({ labOpen: false }));
    await step(page, 3);
    expect(await view(page)).toBe('plaza');
  } finally { await srv.stop(); }
});

test('re-opening the hub does not grow GPU memory; Calm lights keeps the camera still; the hub docks right', async ({ page }) => {
  test.setTimeout(240_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await page.addInitScript(() => { try { localStorage.setItem('leo.calm', '1'); } catch { /* */ } });
    await enter(page, srv.port);
    await srv.admin('tp Lev -3.9 1.9'); await at(page, -3.9, 1.9);
    const mem = () => page.evaluate(() => { const i = (window as any).__leo.engine.renderer.info.memory; return [i.geometries, i.textures]; });
    // Each frame costs about a second on software WebGL (CI), so pump as few as possible: the wait itself runs the frames.
    const open = async (on: boolean) => {
      await page.evaluate(v => (window as any).__ui.set({ labOpen: v, lab: null, node: null }), on);
      await page.waitForFunction(v => { (window as any).__steps = 1; return (window as any).__leo.engine.renderer.domElement.dataset.view === (v ? 'institute' : 'plaza'); }, on, { polling: 200, timeout: 60_000 });
    };
    await open(true); await open(false); // first build + one warm-up round (the world creates a few lazy things too)
    const built = await page.evaluate(() => ((window as any).__i0 = (window as any).__interior()) !== null);
    expect(built).toBe(true);
    const first = await mem();
    for (let i = 0; i < 2; i++) { await open(true); await open(false); }
    expect(await page.evaluate(() => (window as any).__interior() === (window as any).__i0)).toBe(true); // never rebuilt
    const now = await mem(); // a rebuild would add dozens of geometries; the world itself drifts by a few
    expect(now[0]).toBeLessThanOrEqual(first[0] + 15); expect(now[1]).toBeLessThanOrEqual(first[1] + 3);
    // Calm lights: no drift
    await open(true);
    const cam = () => page.evaluate(() => { const c = (window as any).__interior().camera; return [c.position.x, c.position.y, c.position.z].map((v: number) => +v.toFixed(5)); });
    const a = await cam(); await step(page, 3);
    expect(await cam()).toEqual(a);
    // the hub is docked to the right so the left strip shows the exhibit
    const left = await page.evaluate(() => document.querySelector('#lab .panel.lab')!.getBoundingClientRect().left);
    expect(left).toBeGreaterThan(700);
  } finally { await srv.stop(); }
});

for (const name of ['wing', 'atrium', 'exhibit'] as const) {
  test(`shot ${name}`, async ({ page }) => {
    test.skip(!process.env.LEO_SHOTS, 'shots only');
    test.setTimeout(240_000);
    const OUT = process.env.LEO_SHOTS_DIR ?? test.info().outputPath('vs07');
    fs.mkdirSync(OUT, { recursive: true });
    const srv = await startServer({ LEO_NO_BOTS: '1' });
    try {
      await enter(page, srv.port);
      await srv.admin('tp Lev -3.9 1.9'); await at(page, -3.9, 1.9);
      await page.evaluate(() => { for (const id of ['hud', 'toasts', 'tutorial', 'hint', 'prompt']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } (window as any).__ui.set({ labOpen: true, lab: null, node: null }); });
      await page.waitForFunction(() => { (window as any).__steps = 2; return !!(window as any).__interior(); }, null, { polling: 300, timeout: 30_000 });
      await page.evaluate(n => (window as any).__interior().setShot(n), name);
      await step(page, 4);
      const stats = await page.evaluate(() => { const e = (window as any).__leo.engine; e.renderer.info.autoReset = false; e.renderer.info.reset(); e.render(0); const i = e.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, tex: i.memory.textures }; });
      console.log('INFO', name, JSON.stringify(stats));
      await page.screenshot({ path: path.join(OUT, `${name}-hub-open.png`), timeout: 60_000 });
      await page.evaluate(() => (window as any).__ui.set({ labOpen: false })); // closed view = the canvas itself, with the interior forced on
            const url = await page.evaluate(() => { const l = (window as any).__leo; const i = (window as any).__interior(); l.engine.interior = i; i.update(1, true); l.engine.render(0); return l.engine.renderer.domElement.toDataURL('image/png'); });
      fs.writeFileSync(path.join(OUT, `${name}-hub-closed.png`), Buffer.from(url.split(',')[1], 'base64'));
    } finally { await srv.stop(); }
  });
}

for (const [w, h] of [[1100, 720], [1366, 768], [800, 600]]) {
  test(`docked hub fits at ${w}x${h} (shot with LEO_SHOTS)`, async ({ page }) => {
    test.setTimeout(240_000);
    const OUT = process.env.LEO_SHOTS_DIR ?? test.info().outputPath('vs07');
    const srv = await startServer({ LEO_NO_BOTS: '1' });
    try {
      await page.setViewportSize({ width: w, height: h });
      await enter(page, srv.port);
      await srv.admin('tp Lev -3.9 1.9'); await at(page, -3.9, 1.9);
      await page.evaluate(() => { for (const id of ['hud', 'toasts', 'hint', 'prompt']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } (window as any).__ui.set({ tutorial: 0, labOpen: true, lab: null, node: null }); });
      await page.waitForFunction(() => { (window as any).__steps = 2; return (window as any).__leo.engine.renderer.domElement.dataset.view === 'institute'; }, null, { polling: 300, timeout: 40_000 });
      await page.locator('#lab .levelcard').first().click({ timeout: 20_000 }).catch(() => {}); // first visit asks for a level: pick one so the real hub shows
      await page.waitForSelector('#lab .inst-grid', { timeout: 20_000 });
      await step(page, 4);
      const r = await page.evaluate(() => { const p = document.querySelector('#lab .panel.lab')!; const b = p.getBoundingClientRect(); const cards = [...p.querySelectorAll('.labcard')].map(c => c.getBoundingClientRect()); return { left: b.left, right: b.right, sx: p.scrollWidth - p.clientWidth, out: cards.filter(c => c.left < b.left - 1 || c.right > b.right + 1).length, tut: getComputedStyle(document.getElementById('tutorial')!).display, speak: [...document.querySelectorAll('#lab .speak')].map(e => { const q = e.getBoundingClientRect(); return [q.width, q.height]; }) }; });
      expect(r.sx).toBeLessThanOrEqual(1); expect(r.out).toBe(0); expect(r.tut).toBe('none');
      for (const [sw, sh] of r.speak) { expect(sw).toBeGreaterThanOrEqual(44); expect(sh).toBeGreaterThanOrEqual(44); }
      if (w >= 1100) expect(r.left).toBeGreaterThan(w * 0.5); else expect(r.left).toBeLessThan(w * 0.2);
      if (process.env.LEO_SHOTS) { fs.mkdirSync(OUT, { recursive: true }); await page.screenshot({ path: path.join(OUT, `wing-hub-open-${w}x${h}.png`), timeout: 60_000 }); }
    } finally { await srv.stop(); }
  });
}
