// 🏛️ Molly Institute: the hub with its 8 labs and one lab page (Neuroscience), in the dev-only UI harness (no WebGL).
// Checks the layout and saves screenshots (to the test output folder, or docs/institute-shots/ with LEO_SHOTS=1) (1440×900 and 1280×720).
import fs from 'node:fs';
import { spawn, type ChildProcess } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';

// Shots go to the test's output folder; set LEO_SHOTS=1 to refresh the tracked docs/institute-shots/ pictures on purpose.
const docsDir = 'docs/institute-shots';
// the GPU flags from playwright.config (software WebGL) can make screenshots hang — the harness has no 3D, use plain Chromium
test.use({ launchOptions: { args: [] } });
const shot = (page: Page, name: string) => page.screenshot({ path: process.env.LEO_SHOTS === '1' ? `${docsDir}/${name}.png` : test.info().outputPath(`${name}.png`), timeout: 15_000 });

/** No horizontal overflow and every lab card fully inside the panel. */
async function fits(page: Page) {
  const r = await page.evaluate(() => {
    const panel = document.querySelector('#lab .panel.lab')!.getBoundingClientRect();
    const cards = [...document.querySelectorAll('#lab .labcard')].map(c => c.getBoundingClientRect());
    return { panel: { l: panel.left, r: panel.right }, out: cards.filter(c => c.left < panel.left - 1 || c.right > panel.right + 1).length, sx: document.querySelector('#lab .panel.lab')!.scrollWidth - document.querySelector('#lab .panel.lab')!.clientWidth };
  });
  expect(r.out).toBe(0);
  expect(r.sx).toBeLessThanOrEqual(1);
}

test('Molly Institute hub and Neuroscience Lab', async ({ page }) => {
  test.setTimeout(120_000);
  if (process.env.LEO_SHOTS === '1') fs.mkdirSync(docsDir, { recursive: true });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const port = 5300 + Math.floor(Math.random() * 50);
  const vite: ChildProcess = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.setViewportSize({ width: 1440, height: 900 });
    for (let i = 0; i < 60; i++) { try { await page.goto(`http://localhost:${port}/harness.html`); break; } catch { await page.waitForTimeout(500); } }
    await page.waitForSelector('.inst-grid'); // VS-12: first visit = Cadet silently, no level screen
    // a scout a few sessions in: three topics learned, one research running, stars to spend, the daily review waiting
    await page.evaluate(() => {
      const w = window as any; const L = w.__learn;
      Object.assign(L, { level: 0, stars: 14, nodes: ['power', 'oxygen', 'teamwork', 'area'], mastery: { power: 82, oxygen: 64, teams: 45, area: 90 }, research: { node: 'heat', done: 1, need: 3 } });
      L.know = { power: { solved: 9, tries: 11 }, oxygen: { solved: 6, tries: 8 }, teams: { solved: 3, tries: 5 }, area: { solved: 7, tries: 7 } };
      w.__push();
    });
    await page.evaluate(() => (window as any).__ui.set({ labOpen: false }));
    await page.waitForSelector('#lab', { state: 'detached' });
    await page.evaluate(() => (window as any).__ui.set({ labOpen: true })); // a new visit: this scout is not on a first visit any more, the full hub shows
    await page.evaluate(() => document.fonts.ready);
    const hub = page.locator('#lab .inst-grid');
    await expect(hub).toBeVisible();
    await expect(page.locator('#lab .lab-title h2')).toHaveText('MOLLY INSTITUTE');
    await expect(page.locator('#lab .lab-title small')).toContainText('Prof. Molly Institute of Science & Discovery');
    await expect(hub.locator('.labcard')).toHaveCount(8);
    await expect(hub.locator('.labcard .ln')).toHaveText(['Energy Lab', 'Chemistry Lab', 'Life Sciences Lab', 'Neuroscience Lab', 'Physics Lab', 'Math & Engineering Lab', 'Space Lab', 'Strategy & Invention Lab']);
    await expect(hub.locator('.labcard[data-lab="space"]')).toContainText('Space Map'); // J4
    await expect(page.locator('#lab .review')).toBeVisible(); // institute-wide: the daily review sits above the labs
    await expect(hub.locator('.labcard[data-lab="energy"]')).toHaveClass(/hot/); // research running
    await expect(hub.locator('.labcard[data-lab="life"]')).toHaveClass(/hot/); // How Plants Grow is affordable now
    await expect(hub.locator('.labcard[data-lab="space"]')).not.toHaveClass(/hot/);
    await fits(page);
    await page.mouse.move(0, 0);
    await shot(page, 'institute-hub');

    await hub.locator('.labcard', { hasText: 'Neuroscience Lab' }).click();
    await expect(page.locator('.labhero h3')).toHaveText('Neuroscience Lab');
    await expect(page.locator('.labpage .neurocard')).toBeVisible();
    await expect(page.locator('.labpage .wormcard')).toBeVisible(); // J2
    await expect(page.locator('.labpage .arcadecard:not(.neurocard):not(.wormcard)')).toHaveCount(0); // the Arcade lives in Math & Engineering
    await expect(page.locator('.labpage .node')).toHaveCount(1); // 'How a Fly Learns' — the real node, or "coming soon" until it lands
    await expect(page.locator('.labpage .node b')).toContainText('How a Fly Learns');
    await shot(page, 'neuroscience-lab');

    await page.locator('.labpage .back').click();
    await hub.locator('.labcard', { hasText: 'Space Lab' }).click();
    await expect(page.locator('.labpage .spacecard')).toBeVisible(); // J4

    await page.locator('.labpage .back').click();
    await hub.locator('.labcard', { hasText: 'Math & Engineering Lab' }).click();
    await expect(page.locator('.labpage .arcadecard')).toBeVisible();
    await expect(page.locator('.labpage .node b')).toHaveText(['Area & Volume']);
    await page.locator('.labpage .node').first().click(); // a topic → its lesson, back → its lab
    await expect(page.locator('.lesson')).toBeVisible();
    await page.locator('.back', { hasText: 'Math & Engineering Lab' }).click();
    await expect(page.locator('.labhero h3')).toHaveText('Math & Engineering Lab');
    await page.locator('.labpage .back').click();

    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForTimeout(200);
    await fits(page);
    await page.mouse.move(0, 0);
    await shot(page, 'institute-hub-1280x720');
    // the whole hub fits a 1280×720 laptop screen without scrolling
    const scroll = await page.evaluate(() => { const p = document.querySelector('#lab .panel.lab')!; return p.scrollHeight - p.clientHeight; });
    expect(scroll).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  } finally { vite.kill(); }
});
