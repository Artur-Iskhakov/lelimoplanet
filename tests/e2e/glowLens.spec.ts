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
/**
 * One moment drawn four times in one go: this side without and with the lens, then the other side without and with it.
 * Nothing can walk, fly or be hit in between, and the camera stands where the test puts it, however slow the machine is.
 * Each picture gives its draw calls and the colour of the ground d metres to the left and right of my hero.
 */
const fourPictures = (page: Page, dists: number[]) => page.evaluate(dists => {
  const L = (window as any).__leo, g = L.glowView, E = L.engine, V = L.THREE.Vector3, me = L.me; let now = performance.now() / 1000;
  const cam = E.camera.clone(); cam.position.set(me.x, me.y + 9, me.z + 11); cam.lookAt(me.x, me.y, me.z); cam.updateMatrixWorld(true);
  const src = E.renderer.domElement as HTMLCanvasElement, c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const x = c.getContext('2d', { willReadFrequently: true })!;
  const draw = () => {
    g.update(1, 0, cam, L.world.water, 1, me, true); E.renderer.render(E.scene, cam); const calls = E.renderer.info.render.calls as number; x.drawImage(src, 0, 0);
    return { calls, ground: dists.map(d => {
      const p = new V(me.x + d, me.y, me.z).project(cam), px = Math.round((p.x + 1) / 2 * c.width), py = Math.round((1 - p.y) / 2 * c.height);
      if (px < 5 || py < 5 || px > c.width - 5 || py > c.height - 5) throw new Error(`the point ${d} m away is not in the picture`);
      const q = x.getImageData(px - 4, py - 4, 9, 9).data, s = [0, 0, 0]; for (let i = 0; i < q.length; i++) if (i % 4 < 3) s[i % 4] += q[i] / 81;
      return s;
    }) };
  };
  // the clock goes on 2 s: the lens opens at most once a second
  const both = () => { draw(); const shut = draw(); now += 2; g.lens.press(now); g.lens.step(1, now, true); const open = draw(); g.lens.cut(); return { shut, open }; };
  const home = both(); g.flip(true, me.x, me.z, true); const there = both(); g.flip(false, me.x, me.z, true); draw();
  return { home, there };
}, dists);
const diff = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** open, flat, empty ground on both sides */
const FIELD = { x: 60, z: 40 };

for (const [name, phase, preset, calm] of [['day', '0.25', 'medium', false], ['midnight', '0.75', 'low', true]] as const) test(`the circle shows the other side, only near me (${name}${calm ? ', Calm' : ''})`, async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: phase });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  try {
    await join(page, srv, preset, calm); await go(page, srv, FIELD.x, FIELD.z);
    const near = [-4.5, -4, -3.5, -3, -2.5, 2.5, 3, 3.5, 4, 4.5], far = [-12, -11, -10, 10, 11, 12];
    const four = await fourPictures(page, [...near, ...far]), say = JSON.stringify(four, (_, v) => typeof v === 'number' ? Math.round(v) : v);
    for (const { shut, open } of [four.home, four.there]) {
      expect(open.calls, 'draw calls').toBe(shut.calls);
      const change = open.ground.map((q, i) => diff(q, shut.ground[i]));
      // a chest or a coin may lie on some of the near points and looks the same on both sides: most of them must show the other ground
      expect(change.slice(0, near.length).filter(v => v > 25).length, say).toBeGreaterThanOrEqual(7);
      for (const v of change.slice(near.length)) expect(v, say).toBeLessThan(14);
    }

    // the real key, on both sides: nothing is compiled when the circle opens
    const programs = () => page.evaluate(() => (window as any).__leo.engine.renderer.info.programs.length);
    await frames(page, 3); const i0 = await programs();
    await page.keyboard.down('Digit8'); await lens(page, 1); await frames(page, 3); save(`lens-${name}`, await page.screenshot());
    expect(await programs(), 'shader programs').toBe(i0);
    await expect(page.locator('#h-peek')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.up('Digit8'); await lens(page, 0);
    await page.evaluate(() => { const L = (window as any).__leo; L.glowView.flip(true, L.me.x, L.me.z, true); }); await frames(page, 4);
    await page.keyboard.down('Digit8'); await lens(page, 1); await frames(page, 3); save(`lens-back-${name}`, await page.screenshot());
    await page.keyboard.up('Digit8');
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
