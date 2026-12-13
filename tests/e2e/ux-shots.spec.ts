// Screenshots of every screen for a design review. Runs only with LEO_SHOTS=<folder>.
import { test, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import { startServer } from '../helpers';

const dir = process.env.LEO_SHOTS;
test.skip(!dir, 'set LEO_SHOTS=<folder> to take screenshots');
// the GPU flags from playwright.config (software WebGL) make screenshots hang after a few frames — use plain Chromium here
test.use({ launchOptions: { args: [] } });

const shot = (page: Page, name: string) => page.screenshot({ path: `${dir}/${name}.png`, timeout: 10_000 }).catch(e => console.log('shot failed', name, e.message));

test('ux screenshots', async ({ page }) => {
  test.setTimeout(400_000);
  const srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort()); // no internet here: a hanging web-font request blocks screenshots
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await shot(page, '01-login');
  // software WebGL in headless Chromium blocks screenshots once the world renders — the review is about the UI, so skip 3D drawing
  await page.waitForFunction(() => (window as any).__leo);
  await page.evaluate(() => { (window as any).__leo.engine.renderer.render = () => {}; });
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { (window as any).__steps = 20; });
  await page.waitForTimeout(1500);
  await shot(page, '02-intro');
  for (let i = 0; i < 6; i++) { await page.keyboard.press('Space'); await page.evaluate(() => { (window as any).__steps = 5; }); await page.waitForTimeout(400); }
  await shot(page, '03-after-intro');
  await shot(page, '04-hud');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await shot(page, '05-menu');
  await page.keyboard.press('Escape');
  await srv.admin('tp Lev -3.9 1.9');
  await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 300, timeout: 30_000 });
  await page.waitForTimeout(500);
  await shot(page, '06-near-lab');
  await page.keyboard.press('KeyE');
  await page.waitForTimeout(300);
  await shot(page, '07-level-pick');
  await page.locator('.levelcard').first().click();
  await shot(page, '08-tree');
  await page.locator('.labcard', { hasText: 'Energy Lab' }).click();
  await page.locator('.node b', { hasText: 'Electric Power' }).click();
  await shot(page, '09-lesson-explore');
  await page.locator('#lab button.x').click();
  await srv.admin('teach Lev all'); await srv.admin('give Lev 500'); await srv.admin('level 3');
  await srv.admin('tp Lev 40 4');
  await page.waitForTimeout(800);
  await page.keyboard.press('KeyC');
  await page.keyboard.press('Digit2');
  await page.evaluate(() => { (window as any).__steps = 5; });
  await page.waitForTimeout(500);
  await shot(page, '40-build-oxygen-no-power');
  await page.keyboard.press('Digit1');
  await page.evaluate(() => { (window as any).__steps = 5; });
  await page.waitForTimeout(500);
  await shot(page, '41-build-solar');
  await page.keyboard.press('Minus');
  await page.evaluate(() => { (window as any).__steps = 5; });
  await page.waitForTimeout(400);
  await shot(page, '42-build-beacon');
  await page.keyboard.press('KeyC');
  await page.keyboard.down('Tab'); await page.waitForTimeout(300);
  await shot(page, '43-tab-board');
  await page.keyboard.up('Tab');
  await srv.stop();
});

// The Molly Institute and Library in the dev-only UI harness (no WebGL, fake server in the page): every screen and task kind.
test('ux screenshots: lab harness', async ({ page }) => {
  test.setTimeout(300_000);
  const port = 5190 + Math.floor(Math.random() * 50);
  const vite: ChildProcess = spawn('npx', ['vite', '--port', String(port), '--strictPort'], { stdio: 'pipe' });
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    for (let i = 0; i < 60; i++) { try { await page.goto(`http://localhost:${port}/harness.html`); break; } catch { await page.waitForTimeout(500); } }
    await page.waitForSelector('.levelpick');
    await shot(page, 'h01-level-pick');
    await page.locator('.levelcard').first().click();
    await shot(page, 'h02-tree');
    await page.locator('.labcard', { hasText: 'Strategy & Invention Lab' }).click();
    await page.locator('.node b', { hasText: 'Teamwork' }).click();
    await shot(page, 'h02b-teams-explore');
    await page.locator('.back').first().click(); // → the lab page
    await page.locator('.back').first().click(); // → the institute hub
    await page.locator('.labcard', { hasText: 'Energy Lab' }).click();
    await page.locator('.node b', { hasText: 'Electric Power' }).click();
    for (const tab of ['Explore', 'Idea', 'Formula', 'Example']) { await page.locator('.lesson .tabs button', { hasText: tab }).click(); await shot(page, `h03-lesson-${tab}`); }
    await page.locator('.actions .big').click();
    await page.waitForSelector('.taskscreen');
    await shot(page, 'h04-task');
    await page.locator('.hints .pill').click(); await page.locator('.hints .pill').click(); await page.waitForTimeout(100);
    await shot(page, 'h05-hints');
    const send = (wrong: boolean) => page.evaluate(w => { const ui = (window as any).__ui; const t = ui.state.task.task; const a = t.answer; ui.send({ t: 'answer', tid: t.tid, resp: w ? (Array.isArray(a) ? a.map((v: number) => v + 1000) : a + 999) : a, hint: false }); }, wrong);
    await send(true); await page.waitForTimeout(150); await shot(page, 'h06-wrong');
    await send(true); await page.waitForTimeout(150); await shot(page, 'h07-solution');
    for (const level of [0, 1, 2]) {
      await page.evaluate(l => { const w = window as any; w.__learn.level = l; w.__push(); }, level);
      const seen = new Set<string>();
      for (let i = 0; i < 80 && seen.size < 7; i++) {
        await page.evaluate(tp => { const ui = (window as any).__ui; ui.set({ task: null, result: null }); ui.send({ t: 'task', topic: tp, mode: 'practice', diff: 2 }); }, ['power', 'oxygen', 'plants', 'heat', 'area', 'motion'][i % 6]);
        await page.waitForFunction(() => (window as any).__ui.state.task);
        const k = await page.evaluate(() => { const t = (window as any).__ui.state.task.task; return t.kind === 'choice' && t.sim ? 'predict' : t.kind; });
        if (seen.has(k)) continue;
        seen.add(k);
        await page.waitForTimeout(120);
        await shot(page, `h1${level}-${k}`);
        await send(false); await page.waitForTimeout(150);
        await shot(page, `h1${level}-${k}-done`);
      }
    }
    await page.evaluate(() => { const ui = (window as any).__ui; ui.set({ task: null, result: null, node: null }); });
    await shot(page, 'h20-tree-after');
    await page.locator('.lab-head .pill', { hasText: 'Library' }).click(); await page.waitForTimeout(200);
    await shot(page, 'h21-library');
    await page.locator('#library .tabs button', { hasText: 'My tasks' }).click({ force: true }); await page.waitForTimeout(100);
    await shot(page, 'h22-library-tasks');
    await page.evaluate(() => (window as any).__ui.set({ libraryOpen: false, labOpen: false, journalOpen: true }));
    await shot(page, 'h25-journal');
    await page.evaluate(() => (window as any).__ui.set({ journalOpen: false, clanOpen: true }));
    await shot(page, 'h26-clans-none');
    await page.fill('.clancreate input >> nth=0', 'Leo Rangers'); await page.fill('.clancreate input >> nth=1', 'LEO');
    await page.locator('.clancreate .big').click(); await page.waitForTimeout(150);
    await shot(page, 'h27-clans-mine');
    await page.evaluate(() => (window as any).__ui.set({ clanOpen: false, labOpen: true, libraryOpen: true }));
    await page.setViewportSize({ width: 390, height: 780 }); // phone / small tablet
    await page.locator('#library .x').click({ force: true });
    await shot(page, 'h30-phone-tree');
  } finally { vite.kill(); }
});
