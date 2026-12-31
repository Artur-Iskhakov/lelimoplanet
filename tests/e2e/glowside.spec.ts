// 🌗 The flip in a real browser (docs/specs/glowside.md, slice 2a). Needs a client AND a server with the switch on:
//   LEO_GLOWSIDE=1 npm run build && LEO_GLOWSIDE=1 npx playwright test tests/e2e/glowside.spec.ts --trace off
// (then `npm run build` again: dist/ must not stay with the switch on). Screenshots go to LEO_SHOTS or test-results/glowside/.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { runAxe, smallTargets } from './a11y-helpers';

test.skip(process.env.LEO_GLOWSIDE !== '1', 'the flip is off: build and run with LEO_GLOWSIDE=1');
test.use({ viewport: { width: 860, height: 500 } }); // software WebGL in CI: fewer pixels
const OUT = process.env.LEO_SHOTS ?? path.join('test-results', 'glowside');
const save = (name: string, png: Buffer) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${name}.png`), png); };

async function join(page: Page, srv: TestServer, name: string, preset: 'low' | 'medium', calm = false) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.hints', 'off'); for (const n of ['ann', 'bea', 'cat']) localStorage.setItem(`leo.seen.${n}`, '1'); } catch { /* */ } }, preset);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', name); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 120_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  expect(await page.evaluate(() => !!(window as any).__leo.glowView), 'dist/client was built without LEO_GLOWSIDE=1').toBe(true);
}
const side = (page: Page, glow: boolean) => page.waitForFunction(g => { const L = (window as any).__leo; return (window as any).__ui.state.glow === g && L.glowView.wave.k === (g ? 1 : 0); }, glow, { polling: 100, timeout: 60_000 });
/** E until it works: the key rests for a second after a flip */
const goHome = async (page: Page) => { await expect.poll(async () => { await page.keyboard.press('KeyE'); return page.evaluate(() => (window as any).__ui.state.glow); }, { intervals: [700], timeout: 60_000 }).toBe(false); await side(page, false); };
const atStone = (page: Page) => page.waitForFunction(() => (window as any).__ui.state.atStone, null, { polling: 100, timeout: 60_000 });
/** the button itself: while the game holds the mouse, a click at a place on the screen goes to the game */
const press = (page: Page, id: string) => page.evaluate(i => document.querySelector<HTMLButtonElement>(i)!.click(), id);
const frames = (page: Page, n: number) => page.evaluate(k => new Promise<void>(res => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : res()); f(); }), n);
/** mean brightness (0..1) of the 3D picture, and of its darkest tenth of tiles */
async function light(page: Page) {
  const b64 = (await page.screenshot()).toString('base64');
  return page.evaluate(async b => {
    const img = new Image(); img.src = `data:image/png;base64,${b}`; await img.decode();
    const c = document.createElement('canvas'); c.width = 32; c.height = 18; const x = c.getContext('2d')!; x.drawImage(img, 0, 0, 32, 18);
    const d = x.getImageData(0, 0, 32, 18).data, l: number[] = [];
    for (let i = 0; i < d.length; i += 4) l.push((0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255);
    return l.reduce((a, v) => a + v, 0) / l.length;
  }, b64);
}

test('there and back with E: the sea is gone, the seabed is ground, and nothing is compiled at the flip', async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await join(page, srv, 'Ann', 'medium');
    await srv.admin('tp Ann 26 9'); await atStone(page);
    const btn = page.locator('#h-flip'); await expect(btn).toBeVisible(); await expect(btn).toContainText('Flip to Glowside');
    await frames(page, 6); save('stone-home', await page.screenshot());
    const programs = () => page.evaluate(() => (window as any).__leo.engine.renderer.info.programs.length);
    const lights = () => page.evaluate(() => { let n = 0; (window as any).__leo.engine.scene.traverse((o: any) => { if (o.isLight && o.visible) n++; }); return n; });
    const p0 = await programs(), l0 = await lights();
    await page.keyboard.press('KeyE'); await side(page, true); await frames(page, 6);
    expect(await programs(), 'shader programs after the flip').toBe(p0); expect(await lights()).toBe(l0);
    save('stone-glow', await page.screenshot());
    expect(await page.evaluate(() => { const L = (window as any).__leo; return { sea: L.world.water.visible, x: Math.round(L.me.x) }; })).toEqual({ sea: false, x: 26 });
    await expect(page.locator('#h-flip')).toContainText('Go home'); await expect(page.getByTestId('glowname')).toContainText('Glowside');
    const box = (await page.locator('#h-flip').boundingBox())!; expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(64);
    expect(await smallTargets(page, 44, '.glowdock')).toEqual([]);

    // the bottom of the sea is a place to stand (the plain server position is GLOW_DX to the west)
    await srv.admin('tp Ann -960 -240'); // = (240, -240) on the normal map: deep sea
    await page.waitForFunction(() => { const m = (window as any).__leo.me; return Math.abs(m.x - 240) < 3 && m.y < -2 && m.onGround; }, null, { polling: 100, timeout: 60_000 });
    await frames(page, 8); save('seabed', await page.screenshot());
    // building and zapping stay at home
    await page.keyboard.press('KeyC'); expect(await page.evaluate(() => (window as any).__leo.base.active)).toBe(false);

    // home from the middle of the sea: the nearest dry land
    await goHome(page); await frames(page, 4);
    expect(await page.evaluate(() => { const L = (window as any).__leo; return { sea: L.world.water.visible, y: L.world.water.position.y === 0, dry: L.me.y > 0 }; })).toEqual({ sea: true, y: true, dry: true });
    save('home-again', await page.screenshot());
    expect(errors).toEqual([]);
    await srv.admin('tp Ann 26 9'); await atStone(page);
    expect(await runAxe(page, { include: '.glowdock' })).toEqual([]); // last: the audit opens a page of its own, so the game loses the mouse and pauses
  } finally { await srv.stop(); }
});

test('midnight is never dark, on Low, in Calm, with and without "Lighter"', async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.75' });
  try {
    await join(page, srv, 'Bea', 'low', true);
    await srv.admin('tp Bea 26 9'); await atStone(page);
    await press(page, '#h-flip'); await side(page, true); await frames(page, 6);
    const dark = await light(page); save('midnight-low', await page.screenshot());
    expect(dark, 'mean brightness at midnight').toBeGreaterThanOrEqual(0.18);
    for (const [i, at] of ['-1269 -87', '-1083 9', '-1195 -135', '-1290 60', '-960 -240'].entries()) {
      await srv.admin(`tp Bea ${at}`); await frames(page, 8);
      const l = await light(page); save(`midnight-place-${i}`, await page.screenshot()); expect(l, at).toBeGreaterThanOrEqual(0.18);
    }
    await srv.admin('tp Bea -1174 9'); await frames(page, 8);
    await page.keyboard.press('Digit6'); await expect(page.locator('#h-lighter')).toHaveAttribute('aria-pressed', 'true'); await frames(page, 16); // eased over half a second
    const lit = await light(page); save('midnight-lighter', await page.screenshot());
    expect(lit, '"Lighter" makes it lighter').toBeGreaterThan(dark * 1.1);
  } finally { await srv.stop(); }
});

test('two players: the one on the other side is a shape of light, and comes back as an astronaut', async ({ browser }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  const a = await (await browser.newContext({ viewport: { width: 720, height: 420 } })).newPage(), b = await (await browser.newContext({ viewport: { width: 720, height: 420 } })).newPage();
  const view = (page: Page) => page.evaluate(() => { const L = (window as any).__leo; const [id, r] = [...L.remotes][0] ?? []; return id === undefined ? null : { body: r.av.root.visible, light: L.glowView.shown(id), near: Math.round(Math.hypot(r.av.root.position.x - L.me.x, r.av.root.position.z - L.me.z)) }; });
  try {
    await join(a, srv, 'Ann', 'low'); await join(b, srv, 'Bea', 'low');
    await srv.admin('tp Ann 26 9'); await srv.admin('tp Bea 23 11'); await atStone(a);
    await expect.poll(() => view(b), { timeout: 60_000 }).toMatchObject({ body: true, light: false });
    await a.keyboard.press('KeyE'); await side(a, true);
    await expect.poll(() => view(b), { timeout: 60_000 }).toMatchObject({ body: false, light: true, near: 4 });
    await expect.poll(() => view(a), { timeout: 60_000 }).toMatchObject({ body: false, light: true, near: 4 });
    await frames(a, 5); save('friend-from-glow', await a.screenshot()); await frames(b, 5); save('friend-from-home', await b.screenshot());
    await goHome(a);
    await expect.poll(() => view(b), { timeout: 60_000 }).toMatchObject({ body: true, light: false });
  } finally { await a.context().close(); await b.context().close(); await srv.stop(); }
});

test('many flips leave nothing behind', async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  try {
    await join(page, srv, 'Cat', 'low'); await srv.admin('tp Cat 26 9'); await atStone(page); await frames(page, 5);
    const mem = () => page.evaluate(() => { const i = (window as any).__leo.engine.renderer.info; let n = 0; (window as any).__leo.engine.scene.traverse(() => n++); return { g: i.memory.geometries, t: i.memory.textures, p: i.programs.length, n }; });
    // the look only (the server lets a player in once in 8 s): the same call the `tp` handler makes; one picture in the middle of the wave, one at its end
    const cycle = (n: number) => page.evaluate(async k => {
      const g = (window as any).__leo.glowView, L = (window as any).__leo, next = () => new Promise<void>(r => requestAnimationFrame(() => r()));
      for (let i = 0; i < k * 2; i++) { g.flip(i % 2 === 0, L.me.x, L.me.z); g.wave.step(0.25); await next(); g.wave.step(1); await next(); }
    }, n);
    // The world goes on meanwhile (a crew astronaut or a coin is seen for the first time), so a few new things are fine;
    // a leak of even one object per flip would add 50 in these 25 rounds.
    await cycle(5); const m0 = await mem(); await cycle(25); const m1 = await mem();
    const grew = `${JSON.stringify(m0)} -> ${JSON.stringify(m1)}`;
    expect(m1.g - m0.g, grew).toBeLessThan(25); expect(m1.t - m0.t, grew).toBeLessThan(25); expect(m1.p - m0.p, grew).toBeLessThanOrEqual(5); expect(m1.n - m0.n, grew).toBeLessThan(50);
  } finally { await srv.stop(); }
});
