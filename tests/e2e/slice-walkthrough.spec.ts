// VS-17 slice walk-through (U2 input contract): login as Finn -> plaza -> Institute door -> hub -> Neuroscience Lab -> Neuro Lab
// (?mock=1, little path) -> T-maze result line -> Back. ONLY `click` and single `press` are used: no hold, chord, drag or timed
// input. Everything is asserted on DOM / state, never on pixels (the Institute interior is being redone in VS-07).
// Axe (A/AA) runs on every step. Draw calls / triangles at the plaza are printed as `SLICE-PERF {...}` for the PR body.
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../helpers';
import { runAxe, smallTargets, stubSpeech, type AxeFinding } from './a11y-helpers';

const steps: Record<string, { axe: AxeFinding[]; small: number }> = {};
/** a named step that prints its wall time (`WALK-STEP name 12.3s`), so a CI log shows where a slow or hung run stops */
async function step<T>(name: string, fn: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  console.log(`WALK-STEP > ${name}`);
  try { return await test.step(name, fn); } finally { console.log(`WALK-STEP < ${name} ${((Date.now() - t0) / 1000).toFixed(1)}s`); }
}
async function axeStep(name: string, page: Page, opts: { smallMax?: number } = {}) {
  const axe = await runAxe(page);
  const small = await smallTargets(page, 44);
  steps[name] = { axe, small: small.length };
  console.log(`WALK-AXE ${name} ${JSON.stringify({ axe, smallTargets44: small.length, sample: small.slice(0, 5) })}`);
  expect(axe, `axe A/AA violations at step "${name}"`).toEqual([]);
  if (opts.smallMax !== undefined) expect(small.length, `controls under 44 px at step "${name}"`).toBeLessThanOrEqual(opts.smallMax);
}

test('slice walk-through: Finn, plaza, Institute, Neuroscience Lab, Neuro Lab little path, T-maze result, Back', async ({ page, context }) => {
  test.setTimeout(600_000); // CI SwiftShader is 2-3x slower than a laptop: the little path alone waits on the mock brain in real time
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  const errors: string[] = [];
  let nl!: Page; // the Neuro Lab tab (opened in step 5)
  page.on('pageerror', e => errors.push(e.message));
  try {
    await stubSpeech(page);
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(() => {
      try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.walkkid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ }
      const w = window as any; w.__pause = true; w.__steps = 3;
      w.__opened = [] as string[]; // the hub button calls window.open('/neurolab.html', '_blank', 'noopener'): record it, the test opens the page itself
      w.open = (url: string, target?: string, feat?: string) => { w.__opened.push(`${url}|${target}|${feat}`); return null; };
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1&perf=1#pass=test`);

    // ---- 1 login as Finn (pictures + click only)
    await step('1 login', async () => {
      await page.waitForSelector('#f-name');
      await expect(page.locator('#f-portraits .portrait')).toHaveCount(2);
      await page.locator('#f-portraits .portrait').nth(0).click();
      await expect(page.locator('#f-species-name')).toContainText('Finn');
      await page.fill('#f-name', 'Finn'); await page.fill('#f-pin', '1234');
      await page.click('#f-join');
      await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 90_000 });
      await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));

    });
    // ---- 2 plaza: perf numbers (draw calls / triangles of the frame at play height), then axe
    await step('2 plaza', async () => {
      await page.waitForFunction(() => { (window as any).__steps = 2; return ((window as any).__perf?.stats().frames ?? 0) > 5; }, null, { polling: 300, timeout: 90_000 });
      const perf = await page.evaluate(() => { const p = (window as any).__perf.stats(); return { calls: p.calls, tris: p.tris, texMB: Math.round(p.texMB), preset: (window as any).__leo.engine.preset }; });
      console.log(`SLICE-PERF ${JSON.stringify(perf)}`);
      await test.info().attach('slice-perf.json', { body: JSON.stringify(perf), contentType: 'application/json' });
      expect(perf.calls).toBeGreaterThan(0);
      await page.evaluate(() => { document.getElementById('perf-hud')?.remove(); document.getElementById('game')!.style.display = 'none'; });

    });
    // ---- 3 the Institute door (teleport: walking needs held keys, which the contract forbids; the admin console stands in)
    await step('3 door', async () => {
      await srv.admin('tp Finn -3.9 1.9');
      await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 300, timeout: 30_000 });
      await expect(page.locator('#prompt .keyE')).toBeVisible({ timeout: 30_000 });
      await axeStep('plaza-door-prompt', page);

    });
    // ---- 4 hub (one E press) -> Neuroscience Lab (one click)
    await step('4 hub', async () => {
      await page.keyboard.press('KeyE');
      await page.locator('#lab .inst-grid').waitFor();
      await expect(page.locator('#lab .inst-grid .labcard')).toHaveCount(8);
      await axeStep('hub', page, { smallMax: 0 });
      await page.locator('#lab .labcard[data-lab="neuro"]').click();
      await expect(page.locator('.labhero h3')).toBeVisible();
      await expect(page.locator('.neurocard .go')).toBeVisible();

    });
    // ---- 5 the Neuro Lab button asks the browser for a new tab; the page itself is opened here with ?mock=1 and the little path
    await step('5 neurolab-open', async () => {
      await page.locator('.neurocard .go').click();
      expect(await page.evaluate(() => (window as any).__opened)).toEqual(['/neurolab.html|_blank|noopener']);
      // Root cause of the CI timeout (measured with `taskset -c 0`: Neuro Lab boot 4 s alone, 41 s with the game tab's idle WebGL
      // renderer alive, 10 s once it is disposed; stopping rAF / the socket / hiding the DOM changes nothing): on a software GPU the
      // game tab's live WebGL context starves every other tab. From here on the walk is DOM-only (hub, lab page, Neuro Lab tab), so
      // release the game's context before opening the second tab. Real GPUs do not need this.
      await page.evaluate(() => { const r = (window as any).__leo.engine.renderer; r.dispose(); r.forceContextLoss(); r.domElement.remove(); });
      nl = await context.newPage();
      await nl.setViewportSize({ width: 800, height: 500 }); // software GL: a smaller canvas is the biggest CI speed-up; the little path is DOM, not pixels
      nl.on('pageerror', e => errors.push(`neurolab: ${e.message}`));
      await nl.addInitScript(() => {
        const w = window as any; w.__closed = 0; w.__caps = [] as string[];
        window.close = () => { w.__closed++; };
        new MutationObserver(() => { for (const el of document.querySelectorAll('.lt-cap')) { const t = el.textContent ?? ''; if (t && !w.__caps.includes(t)) w.__caps.push(t); } }).observe(document, { childList: true, subtree: true, characterData: true });
      });
      await stubSpeech(nl);
      await nl.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&path=little&quality=low`);
      await nl.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 90_000, polling: 250 });
      await expect(nl.getByTestId('little-path')).toBeVisible();
      await expect(nl.locator('.lt-card')).toHaveCount(3);
      await axeStep('neurolab-little', nl, { smallMax: 0 });

    });
    // ---- 6 teach Blue: one card click, one NOW! click (the window is untimed, 8 s), then the T-maze result line
    await step('6 little-path', async () => {
      await nl.evaluate(() => (window as any).__neuro.api.setSpeed(12)); // sim time only
      await nl.locator('.lt-card-teach').click();
      const now = nl.getByTestId('lt-now');
      await expect(now).toBeVisible({ timeout: 120_000 });
      console.log('WALK-STEP . NOW! visible');
      await now.click({ force: true }); // the button pulses (CSS animation), so Playwright never sees it as "stable"; one plain click
      await expect(nl.getByTestId('lt-result')).toBeVisible({ timeout: 360_000 });
      console.log('WALK-STEP . result visible');
      await expect(nl.locator('[data-testid=lt-result] .lt-shape')).toHaveCount(6);
      await expect(nl.getByTestId('lt-caption')).toHaveText(/^Our model fly went to Blue \d times out of 6\.$/);
      const filled = await nl.locator('[data-testid=lt-result] .lt-shape.filled').count();
      await expect(nl.getByTestId('lt-caption')).toHaveText(`Our model fly went to Blue ${filled} times out of 6.`);
      await axeStep('neurolab-result', nl, { smallMax: 0 });
      // silent device: every spoken line was also written
      const { spoken, caps } = await nl.evaluate(() => ({ spoken: ((window as any).__speech.calls as { text: string }[]).map(c => c.text), caps: (window as any).__caps as string[] }));
      for (const t of spoken) expect(caps, `spoken but not captioned: ${t}`).toContain(t);

    });
    // ---- 7 Back to the plaza: window.close() (blocked in the test) -> picture of the game tab; the game tab is still in the game
    await step('7 back', async () => {
      await nl.getByTestId('lt-back').click();
      await expect.poll(() => nl.evaluate(() => (window as any).__closed)).toBeGreaterThanOrEqual(1);
      await expect(nl.getByTestId('lt-tabpic')).toBeVisible();
      await axeStep('neurolab-back', nl, { smallMax: 0 });
      await nl.close();
      await page.bringToFront();
      await expect(page.locator('#hud')).toBeVisible();
    });
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});
