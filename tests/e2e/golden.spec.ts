// VS-02 golden screenshots: fixed scenes at 1280x720 (SwiftShader), compared with tests/golden/*.png.
// Run: npm run build && npm run test:golden   (update the baseline: npm run test:golden:update, art-director ACCEPT first).
// Determinism: server LEO_FREEZE_PHASE + LEO_NO_BOTS, seeded Math.random (particles, grass, rocks), fake rAF clock,
// paused frame loop (?test=1 hooks, inert for players), camera set by the test, HUD hidden. Fonts blocked (offline).
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';

/** Runs before the page scripts: seeded random and a fixed frame clock (16.67 ms per frame) so sway/water/particles repeat. */
function determinism() {
  let s = 0x1eed;
  Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  // the clock only advances on stepped frames: day phase (performance.now), sway, water and particles repeat exactly
  let n = 0;
  const w = window as any;
  const real = performance.now.bind(performance), fake = () => 1000 + n * 16.667;
  w.__fakeClock = true; // snap() turns it off so Playwright's own screenshot waits use real time
  performance.now = () => (w.__fakeClock ? fake() : real());
  // each stepped frame restarts the random stream: particles depend on the frame number only
  window.requestAnimationFrame = cb => window.setTimeout(() => { if (w.__steps > 0) { n++; s = 0x1eed + n * 7919; } cb(fake()); }, 4);
  w.__pause = true; w.__steps = 0;
  try { localStorage.setItem('leo.preset', 'medium'); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.suit', '3'); } catch { /* */ }
}

/** Screenshot now (no stability polling: the frame loop is paused) and compare with tests/golden/<name>. */
async function snap(page: Page, name: string) {
  await page.evaluate(() => { (window as any).__fakeClock = false; });
  const png = await page.screenshot({ timeout: 90_000 });
  await page.evaluate(() => { (window as any).__fakeClock = true; });
  expect(png).toMatchSnapshot(name);
}

const PHASES = { noon: 0.25, sunset: 0.46, night: 0.75 } as const;
type Cam = [number, number, number, number, number, number];

async function enter(page: Page, srv: TestServer) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(determinism);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  await page.evaluate(() => { (window as any).__leo.me.emoteT = 0; }); // VS-12 'wave hello' on entry must not be caught mid-wave
  await srv.admin('tp Lev 0 0');
  // let the world settle: models, snapshots, grass
  await step(page, 8);
}

/** Run exactly n frames of the paused game (a SwiftShader frame with bloom takes ~1 s), then let the last one finish. */
const step = (page: Page, n: number) => page.evaluate(async n => {
  const w = window as any; w.__steps = n;
  while (w.__steps > 0) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 1500));
}, n);

/** Step the (paused) game a fixed number of frames, then render once from `cam` and return the 3D canvas as a PNG (no HUD). */
async function frame(page: Page, cam: Cam | null, steps = 4): Promise<Buffer> {
  const url = await page.evaluate(async ([c, n]) => {
    const w = window as any, l = w.__leo, e = l.engine;
    w.__steps = n as number;
    while (w.__steps > 0) await new Promise(r => setTimeout(r, 100));
    await new Promise(r => setTimeout(r, 1500)); // the last stepped frame has finished
    if (c) { const k = c as number[]; e.camera.position.set(k[0], k[1], k[2]); e.camera.lookAt(k[3], k[4], k[5]); e.camera.updateMatrixWorld(); }
    // the server scatters Levi Coins at random (and the pickups bob): hide the instanced coin mesh (3 materials) so the scene is the same every run
    e.scene.traverse((o: any) => { if (o.isInstancedMesh && Array.isArray(o.material) && o.material.length === 3) o.visible = false; });
    // the star field is rolled with Math.random at start-up and the call count before it varies: rebuild it from a fixed generator (same size and shape)
    e.scene.traverse((o: any) => {
      if (!o.isPoints || o.material.size !== 2.2 || o.material.sizeAttenuation !== false) return;
      let q = 12345; const r = () => { q = (Math.imul(q, 1664525) + 1013904223) | 0; return (q >>> 0) / 4294967296; };
      const pa = o.geometry.attributes.position, ca = o.geometry.attributes.color;
      for (let i = 0; i < pa.count; i++) {
        const z = r() * 2 - 1, a = r() * 6.2832, k = Math.sqrt(1 - z * z); let y = z; y = Math.abs(y) * 0.9 + 0.05;
        const x = k * Math.cos(a), zz = k * Math.sin(a), n = Math.hypot(x, y, zz);
        pa.setXYZ(i, (x / n) * 1800, (y / n) * 1800, (zz / n) * 1800); const g = 0.75 + r() * 0.25; ca.setXYZ(i, g * 0.85, g * 0.92, g);
      }
      pa.needsUpdate = ca.needsUpdate = true;
    });
    // wandering NPCs and other players are server-driven: hide them too (the player's own avatar stays)
    for (const m of [l.npcs, l.remotes]) m.forEach((v: any) => { v.av.root.visible = false; });
    e.render(0);
    return e.renderer.domElement.toDataURL('image/png'); // read in the same task as the render: no compositor wait
  }, [cam, steps] as const);
  return Buffer.from(url.split(',')[1], 'base64');
}

for (const [name, phase] of Object.entries(PHASES)) {
  test(`plaza ${name}`, async ({ page }) => {
    const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: String(phase), LEO_SIEGE_FIRST: '99999' });
    try {
      await enter(page, srv);
      expect(await frame(page, [14, 7, 20, 0, 3, 0])).toMatchSnapshot(`plaza-${name}.png`);
    } finally { await srv.stop(); }
  });
}

test('institute', async ({ page }) => {
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: String(PHASES.noon), LEO_SIEGE_FIRST: '99999' });
  await page.addInitScript(() => { try { localStorage.setItem('leo.labSeen', '1'); localStorage.removeItem('leo.little'); } catch { /* */ } }); // pinned: not a first visit, so no silent Cadet and the level picker shows
  try {
    await enter(page, srv);
    // Molly Institute hub (the 8 labs)
    await page.evaluate(() => { for (const id of ['hud', 'toasts', 'tutorial', 'hint']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; } }); // live numbers in the HUD vary
    await page.evaluate(() => (window as any).__ui.set({ labOpen: true, lab: null, node: null }));
    await step(page, 2);
    await page.locator('#lab .levelcard').first().dispatchEvent('click', undefined, { timeout: 20_000 }); // a returning player (lab seen) who has no level yet picks Cadet: same full hub as before VS-12
    await step(page, 2);
    await page.waitForSelector('#lab .inst-grid', { timeout: 20_000 });
    await page.evaluate(() => document.fonts.ready);
    await frame(page, null, 2);
    // the 3D world behind the panel holds server-spawned loot that varies per run: shoot the panel on a plain background
    await page.evaluate(() => { document.querySelectorAll('canvas').forEach(c => { c.style.visibility = 'hidden'; }); document.body.style.background = '#0b1020'; });
    await snap(page, 'institute.png');
  } finally { await srv.stop(); }
});

// Hero turntable: today's in-game avatar (myAvatar) at four angles around it.
// TODO(slice heroes): add Finn and Barbara here once their models are wired (from 30.11); same camera, same four angles.
test('hero turntable (today\'s avatar)', async ({ page }) => {
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: String(PHASES.noon), LEO_SIEGE_FIRST: '99999' });
  try {
    await enter(page, srv);
    const p = await page.evaluate(() => { const l = (window as any).__leo; return [l.me.x, l.me.y, l.me.z]; });
    for (const [i, deg] of [0, 90, 180, 270].entries()) {
      const a = (deg * Math.PI) / 180;
      expect.soft(await frame(page, [p[0] + Math.sin(a) * 3.2, p[1] + 1.4, p[2] + Math.cos(a) * 3.2, p[0], p[1] + 0.9, p[2]], i ? 1 : 4)).toMatchSnapshot(`hero-avatar-${deg}.png`);
    }
  } finally { await srv.stop(); }
});

test('neuro lab (mock)', async ({ page }) => {
  const srv = await startServer();
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(determinism);
    await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
    await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    await page.waitForTimeout(3000);
    await snap(page, 'neurolab-mock.png');
  } finally { await srv.stop(); }
});
