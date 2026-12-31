// 🐚 Tide Shore in a real browser (docs/specs/glowside.md, slice 1; criteria 12-16).
// Needs a client AND a server with the new lands on, so it is skipped in the normal e2e run (the switch is off on main):
//   LEO_NEW_LANDS=1 npm run build && LEO_NEW_LANDS=1 npx playwright test tests/e2e/shore.spec.ts --trace off
// (then `npm run build` again: dist/ must not stay with the switch on). Screenshots go to LEO_SHOTS or test-results/shore/.
// No fixed sleeps: every wait is a deadline on the game's own state.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { POOL_WATER, SEA_ARCH, SHORE_BRIDGE_HEAD, SHORE_CREATURES, SHORE_POOLS, SHORE_SHELLS, TIDE, isShellWalker } from '../../shared/shore';
import { startServer, type TestServer } from '../helpers';
import { runAxe, smallTargets } from './a11y-helpers';

test.skip(process.env.LEO_NEW_LANDS !== '1', 'the new lands are off: build and run with LEO_NEW_LANDS=1');

const OUT = process.env.LEO_SHOTS ?? path.join('test-results', 'shore');
const save = (name: string, png: Buffer) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${name}.png`), png); };
const BUDGET = { calls: 400, tris: 1_200_000 };
/** about how high the sand is around the middle of the island (for the footprint camera) */
const heightAtCam = 2;

/** a rock hat and the place to stand: 1.5 m from it, on the side of its pool (inside the pool's reach) */
const HAT = SHORE_CREATURES.find(c => c.kind === 'rockhat')!;
const hatSpot = (() => { const p = SHORE_POOLS[HAT.pool], d = Math.hypot(p.x - HAT.x, p.z - HAT.z); return { x: HAT.x + ((p.x - HAT.x) / d) * 1.5, z: HAT.z + ((p.z - HAT.z) / d) * 1.5 }; })();
/** a shell that lies still (not a shell-walker) */
const SHELL = SHORE_SHELLS.findIndex((_, i) => !isShellWalker(i));
const r1 = (n: number) => n.toFixed(1);
/** how many minimap pixels around the island's middle have the sparkle's own colour (#fff7c2; sand is 226, 208, 160) */
const sparklePixels = (page: Page) => page.evaluate(([cx, cz]) => {
  const d = document.querySelector<HTMLCanvasElement>('#minimap')!.getContext('2d')!.getImageData(0, 0, 200, 200).data;
  const mx = Math.round(((cx + 310) / 620) * 200), my = Math.round(((cz + 310) / 620) * 200);
  let n = 0;
  for (let y = my - 16; y <= my + 16; y++) for (let x = mx - 16; x <= mx + 16; x++) { const o = (y * 200 + x) * 4; if (Math.abs(d[o] - 255) < 10 && Math.abs(d[o + 1] - 247) < 10 && Math.abs(d[o + 2] - 194) < 14) n++; }
  return n;
}, [TIDE.x, TIDE.z]);

async function join(page: Page, srv: TestServer, name: string, preset: 'low' | 'medium', query = '') {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.hints', '0'); } catch { /* */ } }, preset);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1${query}#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', name); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 120_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  // this page was built with the new lands (else the spec would test nothing)
  expect(await page.evaluate(() => !!(window as any).__leo.world.shore), 'dist/client was built without LEO_NEW_LANDS=1').toBe(true);
}
const shore = (page: Page) => page.evaluate(() => (window as any).__ui.state.you.shore);
/** wait (with a deadline) until `you.shore` on this page says so */
const until = (page: Page, what: string, arg: unknown, f: (a: any) => boolean) =>
  page.waitForFunction(([src, a]) => { const s = (window as any).__ui.state.you?.shore; return !!s && new Function('s', 'a', `return (${src})(a)`)(s, a); }, [f.toString().replace(/^\(?a\)?\s*=>/, 'a =>').replace(/\bs\./g, 's.'), arg] as const, { polling: 250, timeout: 120_000 }).catch(e => { throw new Error(`${what}: ${e.message}`); });

test('one player: the island is on the map, a pool is seen, a shell is picked up, the Shore page shows it', async ({ page }) => {
  test.setTimeout(300_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await join(page, srv, 'Ann', 'low');
    // the shell button: there, 64 px or more, with a name for a screen reader
    const btn = page.locator('#h-shore');
    await expect(btn).toBeVisible();
    const box = (await btn.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(64);
    await expect(btn).toHaveAttribute('aria-label', 'Shore page');
    // the key hint is a key cap with a digit a child can read (16 px or more)
    const cap = await btn.locator('.key').evaluate(el => { const c = getComputedStyle(el, '::before'), k = getComputedStyle(el); return { text: c.content, px: parseFloat(k.fontSize), w: el.getBoundingClientRect().width, border: parseFloat(k.borderBottomWidth) }; });
    expect(cap.text).toBe('"5"'); expect(cap.px).toBeGreaterThanOrEqual(16); expect(cap.w).toBeGreaterThanOrEqual(24); expect(cap.border).toBeGreaterThan(2);
    expect((await shore(page)).visited).toBe(false);

    // criterion 13: the minimap shows the island, the bridge and (before the first visit) the sparkle
    await page.waitForFunction(() => { // the island's pixels are painted (pale sand where there was sea)
      const d = document.querySelector<HTMLCanvasElement>('#minimap')!.getContext('2d')!.getImageData(0, 0, 200, 200).data;
      const px = (x: number, y: number) => { const o = (y * 200 + x) * 4; return d[o] + d[o + 1] + d[o + 2]; };
      return px(38, 60) > 380; // (−192, −124): sand of the island north of its middle (the sparkle covers the middle)
    }, null, { polling: 250, timeout: 60_000 });
    const mapPx = await page.evaluate(([bx, bz]) => {
      const d = document.querySelector<HTMLCanvasElement>('#minimap')!.getContext('2d')!.getImageData(0, 0, 200, 200).data;
      const at = (x: number, z: number) => { const o = (Math.round(((z + 310) / 620) * 200) * 200 + Math.round(((x + 310) / 620) * 200)) * 4; return [d[o], d[o + 1], d[o + 2]]; };
      return { bridge: at(bx, bz), sea: at(bx + 22, bz - 22), middle: at(-192, -192) };
    }, [(SHORE_BRIDGE_HEAD.x + TIDE.x) / 2 + 10, (SHORE_BRIDGE_HEAD.z + TIDE.z) / 2 + 10]);
    expect(mapPx.bridge[2], `bridge ${mapPx.bridge} is land, not sea`).toBeLessThan(mapPx.bridge[0] + 30);
    expect(mapPx.sea[2], `beside the bridge ${mapPx.sea} is sea`).toBeGreaterThan(mapPx.sea[0] + 20);
    // the sparkle, by its own colour (plain sand is bright too): there before the first visit, gone after it (below)
    const sparkleBefore = await sparklePixels(page);
    expect(sparkleBefore, `sparkle-coloured pixels on the island, middle = ${mapPx.middle}`).toBeGreaterThan(40);
    save('shore-minimap', await page.locator('#minimap').screenshot());

    // see a pool: stand still by a rock hat at the water
    await srv.admin(`tp Ann ${r1(hatSpot.x)} ${r1(hatSpot.z)}`);
    await until(page, 'the pool and the rock hat are seen', HAT.pool, a => (window as any).__ui.state.you.shore.pools.includes(a) && (window as any).__ui.state.you.shore.seen.includes('rockhat'));
    expect((await shore(page)).visited).toBe(true);
    await expect.poll(() => sparklePixels(page), { timeout: 30_000, message: `the sparkle is gone after the first visit (it had ${sparkleBefore} pixels)` }).toBe(0); // the minimap redraws every 0.1 s of game time: on a CI runner with software WebGL that is seconds
    expect(await page.evaluate(i => (window as any).__leo.world.shore.brain.has('pool', i), HAT.pool)).toBe(true);
    // the first pool pays the gift once
    expect((await page.evaluate(() => (window as any).__ui.state.you.shore.gift))).toBe(true);

    // pick up a shell
    const sh = SHORE_SHELLS[SHELL];
    expect(await page.evaluate(i => (window as any).__leo.world.shore.shellShown(i), SHELL)).toBe(true);
    await srv.admin(`tp Ann ${r1(sh.x + 0.6)} ${r1(sh.z)}`);
    await until(page, 'the shell is found', SHELL, a => (window as any).__ui.state.you.shore.shells.includes(a));
    expect(await page.evaluate(i => (window as any).__leo.world.shore.shellShown(i), SHELL)).toBe(false);

    // the Shore page: opened with the button, filled in, accessible, closed with Esc; opened and closed with the keyboard
    const hudAxe = await runAxe(page, { include: '.shoredock' });
    expect(hudAxe, JSON.stringify(hudAxe)).toEqual([]);
    save('shore-hud', await page.screenshot());
    await btn.dispatchEvent('click'); // a tap (tablet). With a mouse the pointer is locked while playing: key 5, or Esc and the menu (below)
    const pg = page.locator('#shore-page');
    await expect(pg).toBeVisible();
    await expect(pg.locator('[data-testid=shore-pools] li[data-on="1"]')).toHaveCount(1);
    await expect(pg.locator('[data-testid=shore-pools] li')).toHaveCount(8);
    await expect(pg.locator('[data-testid=shore-shells] li[data-on="1"]')).toHaveCount(1);
    await expect(pg.locator('[data-testid=shore-shells] li')).toHaveCount(12);
    await expect(pg.locator('[data-testid=shore-animals] li[data-on="1"]')).toHaveCount(1);
    await expect(pg.locator('[data-testid=shore-animals] li')).toHaveCount(4);
    await expect(pg.locator('[data-testid=shore-animals] li[data-on="1"] small')).toHaveText('Rock hat');
    await expect(pg.locator('[data-testid=shore-stamp]')).toHaveAttribute('data-on', '0');
    // found / not found is a mark with its own shape and sign, not a colour: ✓ on every found tile, ? on every other
    for (const [grid, found, all] of [['pools', 1, 8], ['shells', 1, 12], ['animals', 1, 4], ['arch', 0, 1]] as const) {
      await expect(pg.locator(`[data-testid=shore-${grid}] li[data-on="1"] .shoremark[data-mark=tick]`)).toHaveCount(found);
      await expect(pg.locator(`[data-testid=shore-${grid}] li[data-on="0"] .shoremark[data-mark=q]`)).toHaveCount(all - found);
      await expect(pg.locator(`[data-testid=shore-${grid}] .shoremark`)).toHaveCount(all);
    }
    await expect(pg.locator('[data-testid=shore-pools] li[data-on="1"] .shoremark')).toHaveText('✓');
    await expect(pg.locator('[data-testid=shore-pools] li[data-on="0"] .shoremark').first()).toHaveText('?');
    await expect(pg.locator('[data-testid=shore-pools] li[data-on="0"] .shoremark').first()).toBeVisible();
    // the science label beside "Animals": icon + words + shape, as on the "Why so?" cards
    await expect(pg.locator('[data-testid=shore-fiction]')).toHaveText('✨ Made-up animals ◆');
    await expect(pg.getByRole('img', { name: `Pool ${HAT.pool + 1}: found` })).toBeVisible();
    const axe = await runAxe(page, { include: '#shore-page' });
    expect(axe, JSON.stringify(axe)).toEqual([]); // criterion 16
    expect(await smallTargets(page, 44, '#shore-page')).toEqual([]);
    await expect(pg.getByRole('button', { name: 'Close' })).toBeFocused();
    save('shore-page', await page.screenshot());
    await page.keyboard.press('Escape');
    await expect(pg).toBeHidden();
    // headless Chromium can drop a pointer lock on its own, and the lost lock opens the PAUSED menu: keys work on the field, not in a panel (as in flypet.spec)
    await page.evaluate(() => document.getElementById('menu')!.classList.add('hidden'));
    await page.keyboard.press('Digit5');
    await expect(pg).toBeVisible();
    await page.keyboard.press('Tab'); // one control: the focus stays on Close
    await expect(pg.getByRole('button', { name: 'Close' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(pg).toBeHidden();
    await expect(btn).toBeFocused(); // the focus goes back to the shell button
    if (await page.evaluate(() => !!document.pointerLockElement)) { // playing with the mouse locked: a key never presses the focused button
      await page.keyboard.press('Enter');
      await expect(page.locator('#say')).toBeVisible(); // Enter did its game job (the phrase wheel) ...
      await expect(pg).toBeHidden();                    // ... and did not press the shell button
      await page.keyboard.press('Escape');
      await expect(page.locator('#say')).toBeHidden();
    }
    // a narrow screen (a phone held upright): the header wraps, nothing is cut off or pushed out
    await page.setViewportSize({ width: 400, height: 760 });
    await page.keyboard.press('Digit5');
    await expect(pg).toBeVisible();
    const narrow = await page.evaluate(() => {
      const pg = document.getElementById('shore-page')!, box = (q: string) => pg.querySelector(q)!.getBoundingClientRect();
      const h = box('.shorehead'), t = box('#shore-title'), c = box('.shoreclose'), st = box('.shorestamp');
      return { over: pg.scrollWidth - pg.clientWidth, inside: [t, c, st].every(r => r.left >= h.left - 1 && r.right <= h.right + 1 && r.right <= innerWidth), stampUnder: st.top >= t.bottom - 1, closeBesideTitle: c.top < t.bottom && c.left >= t.right - 1 };
    });
    expect(narrow).toEqual({ over: 0, inside: true, stampUnder: true, closeBesideTitle: true });
    save('shore-page-narrow', await page.screenshot());
    await page.keyboard.press('Escape');
    await expect(pg).toBeHidden();
    await page.setViewportSize({ width: 1100, height: 620 });
    // with a mouse: Esc frees the pointer and opens the menu, which has the page too
    await page.evaluate(() => document.exitPointerLock());
    await page.evaluate(() => { const m = document.getElementById('menu')!; if (m.classList.contains('hidden')) document.dispatchEvent(new Event('pointerlockchange')); }); // headless: the lock may never have been taken
    await expect(page.locator('#menu')).toBeVisible();
    await expect(btn).toBeHidden(); // the dock steps aside for the menu
    await page.locator('#m-shore').click();
    await expect(pg).toBeVisible();
    await expect(page.locator('#menu')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(pg).toBeHidden();

    // all 8 pools: the "Shore Explorer" stamp (the state comes from the server; here it is put in by hand to see the page)
    await page.evaluate(() => { // every `you` from the server is shown with 8 pools until the test puts `set` back
      const u = (window as any).__ui, real = u.set.bind(u); u.__set = u.set;
      u.set = (p: any) => real(p.you ? { ...p, you: { ...p.you, shore: { ...p.you.shore, pools: [0, 1, 2, 3, 4, 5, 6, 7] } } } : p);
      u.set({ you: u.state.you, shoreOpen: true });
    });
    await expect(pg.locator('[data-testid=shore-stamp]')).toHaveAttribute('data-on', '1');
    await expect(pg.locator('[data-testid=shore-stamp]')).toContainText('Shore Explorer');
    const axe2 = await runAxe(page, { include: '#shore-page' });
    expect(axe2, JSON.stringify(axe2)).toEqual([]);
    save('shore-page-stamp', await page.screenshot());
    await page.evaluate(() => { const u = (window as any).__ui; u.set = u.__set; });
    await page.keyboard.press('Escape');

    // dispose() frees what the view made and the game goes on without it
    const left = await page.evaluate(() => { const l = (window as any).__leo, s = l.world.shore, n = l.engine.preRender.length; s.dispose(); return { hooks: n - l.engine.preRender.length, inScene: !!l.engine.scene.getObjectByName('tide-shore') }; });
    expect(left).toEqual({ hooks: 1, inScene: false });
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});

test('two players: both pick up the same shell and both see the same pool, each for themselves (criterion 12)', async ({ browser }) => {
  test.setTimeout(420_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  const ca = await browser.newContext({ viewport: { width: 640, height: 360 } }), cb = await browser.newContext({ viewport: { width: 640, height: 360 } });
  try {
    const ann = await ca.newPage(), ben = await cb.newPage();
    await join(ann, srv, 'Ann', 'low'); await join(ben, srv, 'Ben', 'low');
    const sh = SHORE_SHELLS[SHELL];
    // Ann picks the shell up; for Ben it still lies there
    await srv.admin(`tp Ben ${r1(sh.x + 4)} ${r1(sh.z)}`); // Ben stands 4 m away and watches
    await srv.admin(`tp Ann ${r1(sh.x + 0.6)} ${r1(sh.z)}`);
    await until(ann, 'Ann has the shell', SHELL, a => (window as any).__ui.state.you.shore.shells.includes(a));
    await until(ben, 'Ben is on the island', 0, () => (window as any).__ui.state.you.shore.visited);
    expect((await shore(ben)).shells).toEqual([]);
    expect(await ben.evaluate(i => (window as any).__leo.world.shore.shellShown(i), SHELL)).toBe(true);
    expect(await ann.evaluate(i => (window as any).__leo.world.shore.shellShown(i), SHELL)).toBe(false);
    // Ben picks up the very same shell
    await srv.admin(`tp Ben ${r1(sh.x + 0.6)} ${r1(sh.z)}`);
    await until(ben, 'Ben has the shell too', SHELL, a => (window as any).__ui.state.you.shore.shells.includes(a));
    // both look into the same pool; each gets it (and the gift) for themselves
    await srv.admin(`tp Ann ${r1(hatSpot.x)} ${r1(hatSpot.z)}`);
    await srv.admin(`tp Ben ${r1(hatSpot.x + 0.8)} ${r1(hatSpot.z + 0.8)}`);
    for (const [who, p] of [['Ann', ann], ['Ben', ben]] as const) await until(p, `${who} has seen the pool`, HAT.pool, a => (window as any).__ui.state.you.shore.pools.includes(a));
    for (const p of [ann, ben]) expect(await shore(p)).toMatchObject({ pools: [HAT.pool], shells: [SHELL], gift: true });
  } finally { await ca.close(); await cb.close(); await srv.stop(); }
});

test('Medium: the arch from the main coast, a pool close up, and the draw-call budget on the island (criteria 14, 15)', async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  try {
    await join(page, srv, 'Lev', 'medium', '&perf=1');
    /** numbers of the ?perf=1 HUD after 10 more frames at a place */
    const measure = async (x: number, z: number) => {
      await srv.admin(`tp Lev ${r1(x)} ${r1(z)}`);
      await page.waitForFunction(([px, pz]) => Math.hypot((window as any).__leo.me.x - px, (window as any).__leo.me.z - pz) < 2, [x, z], { polling: 250, timeout: 60_000 });
      const f0 = await page.evaluate(() => (window as any).__perf.stats().frames);
      await page.waitForFunction(n => (window as any).__perf.stats().frames >= n + 10, f0, { polling: 500, timeout: 240_000 });
      return page.evaluate(() => { const s = (window as any).__perf.stats(); return { calls: s.calls, tris: s.tris, p95: Math.round(s.p95) }; });
    };
    const perf = { centre: await measure(TIDE.x, TIDE.z), bridgeHead: await measure(SHORE_BRIDGE_HEAD.x, SHORE_BRIDGE_HEAD.z) };
    console.log('SHORE-PERF', JSON.stringify(perf)); // frame ms on SwiftShader says nothing about a MacBook Air: counts only
    await test.info().attach('shore-perf.json', { body: JSON.stringify({ budget: BUDGET, ...perf }, null, 1), contentType: 'application/json' });
    for (const s of Object.values(perf)) { expect.soft(s.calls).toBeLessThanOrEqual(BUDGET.calls); expect.soft(s.tris).toBeLessThanOrEqual(BUDGET.tris); expect(s.calls).toBeGreaterThan(0); }

    /** stop the game, put the camera somewhere, draw one frame (as the player would see it, without the HUD) */
    const shot = async (cam: number[]) => Buffer.from((await page.evaluate(c => {
      const w = window as any, l = w.__leo, e = l.engine;
      w.__pause = true; w.__steps = 0;
      e.camera.position.set(c[0], c[1], c[2]); e.camera.lookAt(c[3], c[4], c[5]); e.camera.updateMatrixWorld();
      l.env.update(0, e.camera, e.camera.position);
      e.render(0);
      const url = e.renderer.domElement.toDataURL('image/png');
      w.__pause = false;
      return url;
    }, cam)).split(',')[1], 'base64');
    // the arch, from the main island's coast at the start of the bridge (the player stands there)
    const h = SHORE_BRIDGE_HEAD;
    save('shore-arch', await shot([h.x + 22, 12, h.z - 14, SEA_ARCH.x, 12, SEA_ARCH.z])); // a few steps along the coast, beside the 🎯 beam
    // a pool: the player stands still at the water, so its animals are out
    const p = SHORE_POOLS[HAT.pool];
    await srv.admin(`tp Lev ${r1(p.x + POOL_WATER + 1.2)} ${r1(p.z + 1)}`);
    await page.waitForFunction(([px, pz]) => Math.hypot((window as any).__leo.me.x - px, (window as any).__leo.me.z - pz) < 9, [p.x, p.z], { polling: 250, timeout: 60_000 });
    const f0 = await page.evaluate(() => (window as any).__perf.stats().frames);
    await page.waitForFunction(n => (window as any).__perf.stats().frames >= n + 4, f0, { polling: 500, timeout: 120_000 });
    save('shore-pool', await shot([p.x + 9.5, 4.2, p.z + 7.5, p.x - 1, 0.2, p.z - 1]));
    // the land answers: walk over wet sand (footprints), then through the pool (ripples)
    const walk = async (x: number, z: number, metres: number) => {
      await srv.admin(`tp Lev ${r1(x)} ${r1(z)}`);
      await page.waitForFunction(([px, pz]) => Math.hypot((window as any).__leo.me.x - px, (window as any).__leo.me.z - pz) < 1.5, [x, z], { polling: 250, timeout: 60_000 });
      await page.keyboard.down('KeyW');
      await page.waitForFunction(([px, pz, m]) => Math.hypot((window as any).__leo.me.x - px, (window as any).__leo.me.z - pz) > m, [x, z, metres], { polling: 100, timeout: 120_000 });
      await page.keyboard.up('KeyW');
      return page.evaluate(() => { const l = (window as any).__leo, b = l.world.shore.brain; return { x: l.me.x, z: l.me.z, prints: b.footprints.length, ripples: b.ripples.length }; });
    };
    const sand = await walk(TIDE.x + 2, TIDE.z + 6, 7);
    expect(sand.prints).toBeGreaterThanOrEqual(5);
    save('shore-footprints', await shot([sand.x + 3.5, heightAtCam + 3.2, sand.z + 4.5, sand.x, heightAtCam, sand.z - 2]));
    const wet = await walk(p.x - 2.5, p.z + 2.5, 3);
    expect(wet.ripples).toBeGreaterThanOrEqual(1);
    save('shore-ripples', await shot([wet.x + 4, 3, wet.z + 5, wet.x, 0, wet.z]));
    save('shore-arch-near', await shot([SEA_ARCH.x + 15, 15, SEA_ARCH.z + 15, SEA_ARCH.x, 18, SEA_ARCH.z]));
  } finally { await srv.stop(); }
});
