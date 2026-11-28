// Finn / Barbara visual evidence (VS-09/10/11): 1280x720 shots + renderer.info. Runs only with LEO_SHOTS=1.
//   LEO_SHOTS=1 npx playwright test tests/e2e/hero-shots.spec.ts --trace off
// Shots: test-results/hero-shots/*.png, copied to the scratchpad heroes folder.
import fs from 'node:fs';
import path from 'node:path';
import { test, type Page } from '@playwright/test';
import { startServer } from '../helpers';

test.skip(!process.env.LEO_SHOTS, 'shots only');
test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });

const OUT = path.resolve('test-results/hero-shots');
const COPY = '/tmp/claude-0/-home-user-lelimoplanet/03f72faa-5f30-537f-a973-40948d4e10be/scratchpad/heroes';
fs.mkdirSync(OUT, { recursive: true });

async function enter(page: Page, preset: string, species: number) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(([p, s]) => { try { localStorage.setItem('leo.preset', p as string); localStorage.setItem('leo.species', String(s)); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 0; }, [preset, species] as const);
}
async function join(page: Page, port: number) {
  await page.goto(`http://127.0.0.1:${port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 90_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
}
const step = (page: Page, n: number) => page.evaluate(async n => {
  const w = window as any; w.__steps = n;
  while (w.__steps > 0) await new Promise(r => setTimeout(r, 100));
  await new Promise(r => setTimeout(r, 1200));
}, n);

type Look = { name: string; angle: number; dist: number; h: number; ly: number; emote?: string; both?: boolean };
/** Orbit the camera around the hero (angle 0 = in front of it), animate a little, render once, save a PNG and the renderer.info. */
async function shoot(page: Page, l: Look) {
  // the bubble pops in over ~0.2 s of stepped frames: fire the event, step, then render
  if (l.emote) { await page.evaluate(e => { const lib = (window as any).__leo; if (e === 'angry') lib.myAvatar.emote('angry'); else lib.gameEvent(e); }, l.emote); await step(page, 4); }
  const r = await page.evaluate(async (l) => {
    const w = window as any, lib = w.__leo, e = lib.engine, av = lib.myAvatar, p = av.root.position;
    const ext = lib.__ext as any;
    for (let i = 0; i < 8; i++) { if (ext) ext.animate(0, i * 0.1, 0.1, 0, 0, 0); }
    const a = av.root.rotation.y + l.angle;
    e.camera.position.set(p.x + Math.sin(a) * l.dist, p.y + l.h, p.z + Math.cos(a) * l.dist);
    e.camera.lookAt(p.x, p.y + l.ly, p.z); e.camera.updateMatrixWorld();
    for (const m of [lib.npcs, lib.remotes]) m.forEach((v: any) => { v.av.root.visible = false; });
    e.scene.traverse((o: any) => { if (o.isInstancedMesh && Array.isArray(o.material) && o.material.length === 3) o.visible = false; });
    e.renderer.info.autoReset = false; e.renderer.info.reset();
    e.render(0);
    const i = e.renderer.info;
    return { url: e.renderer.domElement.toDataURL('image/png'), info: { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries } };
  }, l);
  fs.writeFileSync(path.join(OUT, `${l.name}.png`), Buffer.from(r.url.split(',')[1], 'base64'));
  console.log('INFO', l.name, JSON.stringify(r.info));
  return r.info;
}

async function waitHero(page: Page, expr: string) {
  await page.waitForFunction(expr, null, { polling: 500, timeout: 90_000 });
}
const cleanEmote = (page: Page) => page.evaluate(() => { const a = (window as any).__leo.myAvatar; a.emoAge = 99; });

test('hero shots (medium)', async ({ page }) => {
  test.setTimeout(900_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25', LEO_SIEGE_FIRST: '99999' });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  try {
    await enter(page, 'medium', 0);
    await join(page, srv.port);
    await srv.admin('tp Lev 0 6');
    await step(page, 6);
    await waitHero(page, '(window).__leo.models.has("habitat")');
    // baseline: the classic astronaut, twice (me + a second one)
    await page.evaluate(() => { const l = (window as any).__leo; const a = new l.Avatar(0xff4f6a, 'Bee'); l.engine.scene.add(a.root); l.__ext = a; const p = l.myAvatar.root.position; a.root.position.set(p.x + 1.6, p.y, p.z); });
    const classic = await shoot(page, { name: 'z_classic_pair', angle: 0, dist: 6, h: 2, ly: 1.1 });
    await page.evaluate(() => { const l = (window as any).__leo; l.engine.scene.remove(l.__ext.root); l.__ext = null; });
    // Finn
    await page.evaluate(() => (window as any).__leo.myAvatar.setSpecies(1));
    await waitHero(page, '(window).__leo.myAvatar.heroState().loaded');
    await step(page, 6);
    const looks: Look[] = [
      { name: 'a1_finn_front', angle: 0, dist: 7, h: 2.5, ly: 1.2 },
      { name: 'a2_finn_34', angle: 0.8, dist: 7, h: 2.5, ly: 1.2 },
      { name: 'a3_finn_front_close', angle: 0, dist: 3.2, h: 1.6, ly: 1.5 },
      { name: 'a4_finn_34_close', angle: 0.8, dist: 3.2, h: 1.6, ly: 1.5 },
    ];
    for (const l of looks) await shoot(page, l);
    await shoot(page, { name: 'c1_finn_coin', angle: 0.3, dist: 5, h: 2.2, ly: 1.6, emote: 'coin' });
    await step(page, 5);
    await shoot(page, { name: 'c0_finn_angry_shiftV', angle: 0.3, dist: 5, h: 2.2, ly: 1.6, emote: 'angry' });
    await step(page, 5);
    await shoot(page, { name: 'c2_finn_ko', angle: 0.3, dist: 5, h: 2.2, ly: 1.6, emote: 'ko' });
    await step(page, 5);
    await shoot(page, { name: 'e_finn_game_distance_bubble', angle: 0.5, dist: 8.5, h: 3.5, ly: 1.5, emote: 'meteor' });
    await step(page, 3);
    // Barbara
    await cleanEmote(page);
    await page.evaluate(() => (window as any).__leo.myAvatar.setSpecies(3));
    await waitHero(page, '(window).__leo.myAvatar.heroState().loaded');
    await step(page, 6);
    for (const l of looks) await shoot(page, { ...l, name: l.name.replace('finn', 'barbara').replace('a1', 'b1').replace('a2', 'b2').replace('a3', 'b3').replace('a4', 'b4') });
    await shoot(page, { name: 'c3_barbara_coin', angle: 0.3, dist: 5, h: 2.2, ly: 1.6, emote: 'coin' });
    await step(page, 5);
    await shoot(page, { name: 'c4_barbara_ko', angle: 0.3, dist: 5, h: 2.2, ly: 1.6, emote: 'ko' });
    await step(page, 5);
    await shoot(page, { name: 'c5_barbara_angry_shiftV', angle: 0.3, dist: 5, h: 2.2, ly: 1.6, emote: 'angry' });
    await step(page, 5);
    // wings in a punch (Barbara's wings flap there)
    await shoot(page, { name: 'b5_barbara_hit_flap', angle: 1.1, dist: 3.8, h: 1.8, ly: 1.4 });
    // side by side: me = Barbara, second avatar = Finn
    await page.evaluate(() => { const l = (window as any).__leo; if (l.__ext) l.engine.scene.remove(l.__ext.root); const a = new l.Avatar(0x38e0ff, 'Finn'); l.engine.scene.add(a.root); l.__ext = a; a.setSpecies(1); const m = l.myAvatar.root; a.root.position.set(m.position.x + 1.7, m.position.y, m.position.z); a.root.rotation.y = m.rotation.y; });
    await page.waitForFunction(() => (window as any).__leo.__ext.heroState().loaded, null, { polling: 500, timeout: 90_000 });
    await step(page, 4);
    await cleanEmote(page);
    const pair = await shoot(page, { name: 'd_finn_and_barbara', angle: 0.2, dist: 6.5, h: 2.2, ly: 1.3 });
    console.log('RENDERER_INFO classic pair', JSON.stringify(classic), 'Finn+Barbara', JSON.stringify(pair));
    console.log('CONSOLE_ERRORS medium', JSON.stringify(errors));
  } finally {
    await srv.stop();
    fs.mkdirSync(COPY, { recursive: true });
    for (const f of fs.readdirSync(OUT)) fs.copyFileSync(path.join(OUT, f), path.join(COPY, f));
  }
});

test('hero shots (low graphics)', async ({ page }) => {
  test.setTimeout(600_000);
  const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: '0.25', LEO_SIEGE_FIRST: '99999' });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push('pageerror ' + e.message));
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
  try {
    await enter(page, 'low', 1);
    await join(page, srv.port);
    await srv.admin('tp Lev 0 6');
    await step(page, 6);
    await shoot(page, { name: 'f1_low_frog_selected', angle: 0.5, dist: 5, h: 2, ly: 1.2, emote: 'coin' });
    await page.evaluate(() => (window as any).__leo.myAvatar.setSpecies(3));
    await step(page, 3);
    await shoot(page, { name: 'f2_low_bee_selected', angle: 0.5, dist: 5, h: 2, ly: 1.2, emote: 'ko' });
    console.log('CONSOLE_ERRORS low', JSON.stringify(errors));
  } finally {
    await srv.stop();
    fs.mkdirSync(COPY, { recursive: true });
    for (const f of fs.readdirSync(OUT)) fs.copyFileSync(path.join(OUT, f), path.join(COPY, f));
  }
});
