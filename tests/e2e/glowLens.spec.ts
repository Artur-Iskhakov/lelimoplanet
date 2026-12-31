// 👁 The peek lens in a real browser (docs/specs/glowside.md, slice 3a). Needs LEO_GLOWSIDE=1 at build and here, like glowside.spec.ts.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';
import { runAxe } from './a11y-helpers';

test.skip(process.env.LEO_GLOWSIDE !== '1', 'the flip is off: build and run with LEO_GLOWSIDE=1');
test.use({ viewport: { width: 860, height: 500 } });
const OUT = process.env.LEO_SHOTS ?? path.join('test-results', 'glowside');
const save = (name: string, png: Buffer) => { fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, `${name}.png`), png); };
const frames = (page: Page, n: number) => page.evaluate(k => new Promise<void>(res => { const f = () => (k-- > 0 ? requestAnimationFrame(f) : res()); f(); }), n);

async function join(page: Page, srv: TestServer, preset: 'low' | 'medium', calm = false) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  if (calm) await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.hints', 'off'); localStorage.setItem('leo.seen.ann', '1'); } catch { /* */ } }, preset);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Ann'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 120_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  await page.evaluate(() => { (window as any).__leo.objective.off = true; }); // its gold ring moves over the ground that is measured
}
/** to normal (x, z) of the side I am on, looking along `yaw` from above */
async function go(page: Page, srv: TestServer, x: number, z: number, yaw = 0, pitch = 0.55) {
  const glow = await page.evaluate(() => (window as any).__ui.state.glow);
  await srv.admin(`tp Ann ${x - (glow ? 1200 : 0)} ${z}`);
  await page.waitForFunction(([a, b]) => { const m = (window as any).__leo.me; return Math.hypot(m.x - a, m.z - b) < 3; }, [x, z], { polling: 100, timeout: 60_000 });
  await page.evaluate(([y, p]) => { const m = (window as any).__leo.me; m.yaw = m.camYaw = y; m.camPitch = p; m.camDist = 12; }, [yaw, pitch]);
  await frames(page, 25); // the camera eases there
}
const lens = (page: Page, a: number) => page.waitForFunction(v => (window as any).__leo.glowView.lens.a === v, a, { polling: 50, timeout: 60_000 });
/** colour of the picture where the ground is, d metres to both sides of my hero: [near and far, r g b] */
async function ground(page: Page, dists: number[]) {
  const b64 = (await page.screenshot()).toString('base64');
  return page.evaluate(async ({ b, dists }) => {
    const L = (window as any).__leo, img = new Image(); img.src = `data:image/png;base64,${b}`; await img.decode();
    const c = document.createElement('canvas'); c.width = innerWidth; c.height = innerHeight; const x = c.getContext('2d')!; x.drawImage(img, 0, 0, innerWidth, innerHeight);
    const cam = L.engine.camera, right = new L.THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).setY(0).normalize();
    return dists.map(d => {
      const p = new L.THREE.Vector3(L.me.x + right.x * d, L.me.y, L.me.z + right.z * d).project(cam), q = x.getImageData(Math.round((p.x + 1) / 2 * innerWidth) - 4, Math.round((1 - p.y) / 2 * innerHeight) - 4, 9, 9).data;
      let r = 0, g = 0, bl = 0; for (let i = 0; i < q.length; i += 4) { r += q[i]; g += q[i + 1]; bl += q[i + 2]; }
      const n = q.length / 4; return [r / n, g / n, bl / n];
    });
  }, { b: b64, dists });
}
const diff = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** open, flat, empty ground on both sides */
const FIELD = { x: 60, z: 40 };

for (const [name, phase, preset, calm] of [['day', '0.25', 'medium', false], ['midnight', '0.75', 'low', true]] as const) test(`the circle shows the other side, only near me (${name}${calm ? ', Calm' : ''})`, async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: phase });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await join(page, srv, preset, calm); await go(page, srv, FIELD.x, FIELD.z);
    const info = () => page.evaluate(() => ({ p: (window as any).__leo.engine.renderer.info.programs.length }));
    // the same moment drawn twice, without and with the lens (astronauts and coins come and go between two frames)
    const calls = await page.evaluate(() => { const L = (window as any).__leo, g = L.glowView, E = L.engine, now = performance.now() / 1000; const n = () => { g.update(1, 0, E.camera, L.world.water, 1, L.me, true); E.renderer.render(E.scene, E.camera); return E.renderer.info.render.calls; };
      n(); const shut = n(); g.lens.press(now); g.lens.step(1, now, true); const open = n(); g.lens.cut(); return { shut, open }; });
    expect(calls.open, 'draw calls').toBe(calls.shut);
    const near = [-3, 3], far = [-11, 11], all = [...near, ...far];
    const shut = await ground(page, all), i0 = await info();
    await page.keyboard.down('Digit8'); await lens(page, 1); await frames(page, 3);
    const open = await ground(page, all), i1 = await info(); save(`lens-${name}`, await page.screenshot());
    expect(i1.p, 'shader programs').toBe(i0.p);
    await expect(page.locator('#h-peek')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.up('Digit8'); await lens(page, 0);

    // the same spot on the other side: what the circle promised
    await page.evaluate(() => { const L = (window as any).__leo; L.glowView.flip(true, L.me.x, L.me.z, true); }); await frames(page, 4);
    const other = await ground(page, all);
    await page.keyboard.down('Digit8'); await lens(page, 1); await frames(page, 3);
    const back = await ground(page, all); save(`lens-back-${name}`, await page.screenshot());
    await page.keyboard.up('Digit8');
    const say = JSON.stringify({ shut, open, other, back }, (_, v) => typeof v === 'number' ? Math.round(v) : v);
    for (const i of [0, 1]) { expect(diff(open[i], shut[i]), say).toBeGreaterThan(25); expect(diff(back[i], other[i]), say).toBeGreaterThan(25); }
    for (const i of [2, 3]) { expect(diff(open[i], shut[i]), say).toBeLessThan(14); expect(diff(back[i], other[i]), say).toBeLessThan(14); }
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});

test('at sea the dry seabed and its pearl are seen through the water; nothing can be taken; the flip shuts the lens', async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25' });
  try {
    await join(page, srv, 'medium');
    await go(page, srv, 172 - 3, 30 + 5); // the stone columns, in the sea of the normal side
    const y0 = await page.evaluate(() => (window as any).__leo.me.y); save('lens-sea-shut', await page.screenshot());
    await page.keyboard.down('Digit8'); await lens(page, 1); await frames(page, 3); save('lens-sea', await page.screenshot());
    const s = await page.evaluate(() => { const L = (window as any).__leo; return { y: L.me.y, sea: L.world.water.visible, places: L.glowView.places.root.visible, pearls: (window as any).__ui.state.you.glow.pearls.length }; });
    expect(Math.abs(s.y - y0), 'my hero stays where he was').toBeLessThan(0.6); expect(s).toMatchObject({ sea: true, places: true, pearls: 0 });
    await page.keyboard.up('Digit8'); await lens(page, 0); await frames(page, 2);
    expect(await page.evaluate(() => (window as any).__leo.glowView.places.root.visible)).toBe(false);

    // the eye button: a tap (or Enter) keeps the circle open; ten fast ones leave the picture as it was
    await go(page, srv, 26, 9); await page.waitForFunction(() => (window as any).__ui.state.atStone, null, { polling: 100, timeout: 60_000 });
    const box = (await page.locator('#h-peek').boundingBox())!; expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(64);
    await page.evaluate(() => { for (let i = 0; i < 10; i++) document.querySelector<HTMLButtonElement>('#h-peek')!.click(); }); await frames(page, 10);
    expect(await page.evaluate(() => (window as any).__leo.glowView.lens.a)).toBe(0);
    await page.keyboard.down('Digit8'); await lens(page, 1); save('lens-stone', await page.screenshot());
    await page.keyboard.press('KeyE'); await page.waitForFunction(() => (window as any).__ui.state.glow && (window as any).__leo.glowView.wave.k === 1, null, { polling: 100, timeout: 60_000 });
    expect(await page.evaluate(() => (window as any).__leo.glowView.lens.a)).toBe(0);
    await page.keyboard.up('Digit8'); await frames(page, 3); expect(await page.evaluate(() => (window as any).__leo.glowView.lens.a)).toBe(0);
    expect(await runAxe(page, { include: '.eyebtn' })).toEqual([]);
  } finally { await srv.stop(); }
});
