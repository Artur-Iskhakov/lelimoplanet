// 🪰 The pet fly in the game tab (docs/specs/fly-pet.md FC-05..FC-08), two real browsers on one server.
// The Lab's part (stages, release) is sent through the page's own connection, the way the Neuro Lab bridge forwards it.
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../helpers';

const leo = (p: Page, fn: string) => p.evaluate(`(() => { const l = window.__leo, ui = window.__ui, pets = l.flyPets; ${fn} })()`);
const waitLeo = (p: Page, cond: string, timeout = 30_000) => p.waitForFunction(`(() => { const l = window.__leo, ui = window.__ui, pets = l.flyPets; return ${cond}; })()`, null, { timeout, polling: 100 });

async function join(page: Page, port: number, name: string) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.muted', '1'); } catch { /* */ } });
  await page.setViewportSize({ width: 640, height: 360 }); // software GL: a small canvas keeps the frames coming
  await page.goto(`http://127.0.0.1:${port}/?test=1#pass=test`);
  await page.fill('#f-name', name); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await expect(page.locator('#hud')).toBeVisible({ timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1, newsOpen: false }));
}
/** One flypet message, then wait for the server's answer to arrive in `you.pet`. */
async function fly(page: Page, msg: Record<string, unknown>, until: string) {
  await leo(page, `ui.send(${JSON.stringify({ t: 'flypet', ...msg })});`);
  await waitLeo(page, `(p => !!p && (${until}))(ui.state.you && ui.state.you.pet)`);
}

test('pet fly: door -> follow -> shoulder; home / out and the Moonwalk on two browsers; 12 pets = 2 draw calls', async ({ browser }) => {
  test.setTimeout(300_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_TEST_NEURO_GAP_SCALE: '0' });
  const ctxA = await browser.newContext(), ctxB = await browser.newContext();
  const a = await ctxA.newPage(), b = await ctxB.newPage();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', e => errors.push(e.message));
  try {
    await join(a, srv.port, 'Ann'); await join(b, srv.port, 'Ben');
    await srv.admin('tp Ann -4 2'); await srv.admin('tp Ben -2 4');
    await waitLeo(b, 'l.remotes.size === 1');
    // no pet yet: no dock, nothing drawn
    await expect(a.getByTestId('petdock')).toHaveCount(0);
    expect(await leo(a, 'return pets.stats().calls;')).toBe(0);

    // the Lab: three stages, then the hatch
    await fly(a, { act: 'stage', stage: 'jump', ts: 11 }, 'p.stages.length === 1');
    await fly(a, { act: 'stage', stage: 'drive', ts: 12 }, 'p.stages.length === 2');
    await fly(a, { act: 'stage', stage: 'blue', ts: 13 }, 'p.stages.length === 3');
    // FC-05: the pet is there within 2 s of the release (timed inside the page: a software-GL frame can take a while), at the Institute door
    const ms = await a.evaluate(() => new Promise<number>(res => {
      const w = window as any, t = performance.now();
      w.__ui.send({ t: 'flypet', act: 'release' });
      const iv = setInterval(() => { if (w.__leo.flyPets.sims.size === 1) { clearInterval(iv); res(performance.now() - t); } }, 10);
    }));
    expect(ms).toBeLessThan(2000);
    await waitLeo(a, 'pets.stats().drawn === 1');
    await expect(a.getByTestId('petdock')).toHaveAttribute('data-out', '1');
    await waitLeo(a, '[...pets.sims.values()].every(s => Math.hypot(s.x - l.me.x, s.z - l.me.z) < 1.6 && s.show === 1)');
    await waitLeo(a, '[...pets.sims.values()][0].perched === true', 60_000); // 5 s standing still (game time) -> on the shoulder
    // FC-06: the other browser sees it
    await waitLeo(b, 'pets.sims.size === 1 && pets.stats().calls === 2');
    await expect(b.getByTestId('petdock')).toHaveCount(0); // Ben has no fly: no dock for him

    // FC-06: the key sends it home, both browsers see it leave; the button calls it back
    await a.locator('body').click({ position: { x: 5, y: 5 } }).catch(() => {});
    await a.keyboard.press('Digit2');
    await expect(a.getByTestId('petdock')).toHaveAttribute('data-out', '0');
    await waitLeo(a, 'pets.sims.size === 0');
    await waitLeo(b, 'pets.sims.size === 0');
    await a.waitForTimeout(1100); // the dock sends one message a second at most
    await a.evaluate(() => document.exitPointerLock?.());
    await a.getByTestId('pet-toggle').click();
    await expect(a.getByTestId('petdock')).toHaveAttribute('data-out', '1');
    await waitLeo(a, 'pets.sims.size === 1');
    await waitLeo(b, 'pets.sims.size === 1 && [...pets.sims.values()][0].level === 1');

    // FC-07: level 1 has no trick button; one practice lesson -> level 2 -> the button plays the Moonwalk on both browsers
    await expect(a.getByTestId('pet-trick')).toHaveCount(0);
    await fly(a, { act: 'stage', stage: 'jump', ts: 14 }, 'p.level === 2');
    await waitLeo(b, '[...pets.sims.values()][0].level === 2');
    await a.waitForTimeout(1100);
    await a.getByTestId('pet-trick').click();
    await waitLeo(a, '[...pets.sims.values()][0].trickT > 0', 5000);
    await waitLeo(b, '[...pets.sims.values()][0].trickT > 0', 5000);
    // a band colour reaches the other browser as part of PlayerSnap[16]
    await a.waitForTimeout(1100);
    await a.locator('.petband[data-band="2"]').click();
    await waitLeo(b, '[...pets.sims.values()][0].band === 2');

    // the honest "?" chip: a robot, made big, no brain inside; nothing here is labelled "real"
    await a.locator('.petdock .why-chip').click();
    await expect(a.getByTestId('why-card')).toContainText('It is a machine: no brain inside.');
    await expect(a.locator('.why-card .why-label')).toHaveAttribute('data-label', 'FICTION');
    await a.keyboard.press('Escape');
    expect(await a.locator('.petdock input, .petdock textarea').count()).toBe(0);

    // FC-08: 12 pets out are still 2 draw calls more than no pet at all
    await leo(a, `for (let i = 0; i < 11; i++) pets.sync(9000 + i, 1 + 8 * (i % 4), { x: l.me.x + 1 + i * 0.4, y: l.me.y, z: l.me.z + 2, yaw: 0, speed: 0 }, false);`);
    await waitLeo(a, 'pets.stats().drawn === 12');
    // same paused scene and camera, with the 12 pets and then without them
    const calls12 = await framesCalls(a);
    await leo(a, 'pets.clear();');
    const calls0 = await framesCalls(a);
    console.log('FLYPET-PERF', JSON.stringify({ calls0, calls12, trisPerPet: await leo(a, 'return pets.stats().trisPerPet;') }));
    expect(calls12 - calls0).toBeLessThanOrEqual(2);
    expect(calls12 - calls0).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  } finally { await ctxA.close(); await ctxB.close(); await srv.stop(); }
});

/** Draw calls of one frame with the game paused (same camera, same scene): the smallest of a few frames, so a passing particle does not count. The page stays paused. */
async function framesCalls(p: Page): Promise<number> {
  let best = Infinity;
  for (let i = 0; i < 4; i++) {
    await p.evaluate(() => { (window as any).__pause = true; (window as any).__steps = 1; });
    await p.waitForFunction(() => (window as any).__steps === 0, null, { timeout: 30_000, polling: 50 });
    await p.waitForTimeout(150);
    best = Math.min(best, await p.evaluate(() => (window as any).__leo.engine.renderer.info.render.calls));
  }
  return best;
}
