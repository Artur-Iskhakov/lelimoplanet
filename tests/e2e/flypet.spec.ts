// 🪰 The pet fly in the game tab (docs/specs/fly-pet.md FC-05..FC-08, slice 2: FS-10, FS-11), two real browsers on one server.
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
/** Click a dock button until the game state says it worked (the dock sends one message a second at most): a deadline, not a sleep. */
async function tap(page: Page, selector: string, until: string) {
  const done = () => leo(page, `const p = ui.state.you && ui.state.you.pet; return !!p && (${until});`);
  await expect(async () => {
    // the answer to an earlier click may arrive after the check: look first, click only while it has not worked
    if (await done()) return;
    await page.locator(selector).click({ timeout: 5000 });
    expect(await done()).toBe(true);
  }).toPass({ timeout: 30_000, intervals: [300, 600, 1200] });
}

test('pet fly: door -> follow -> shoulder; home / out and the Moonwalk on two browsers; 12 pets = 2 draw calls', async ({ browser }) => {
  test.setTimeout(480_000); // two software-GL browsers on a 2-core CI runner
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
    // FC-05: the pet exists in the very task that handles the server's answer (no wall-clock limit here: a software-GL frame
    // can take over a second; "appears on the first frame, well inside 2 s" is checked with a fake clock in tests/client/flypet.test.ts)
    await leo(a, `ui.send({ t: 'flypet', act: 'release' });`);
    const there = await a.waitForFunction(() => { const w = window as any; return w.__ui.state.you?.pet?.released ? { n: w.__leo.flyPets.sims.size } : false; }, null, { timeout: 30_000, polling: 50 });
    expect(await there.jsonValue()).toEqual({ n: 1 });
    await waitLeo(a, 'pets.stats().drawn === 1');
    await expect(a.getByTestId('petdock')).toHaveAttribute('data-out', '1');
    await waitLeo(a, '[...pets.sims.values()].every(s => Math.hypot(s.x - l.me.x, s.z - l.me.z) < 1.6 && s.show === 1)');
    await waitLeo(a, '[...pets.sims.values()][0].perched === true', 60_000); // 5 s standing still (game time) -> on the shoulder
    // FC-06: the other browser sees it
    await waitLeo(b, 'pets.sims.size === 1 && pets.stats().calls === 2');
    await expect(b.getByTestId('petdock')).toHaveCount(0); // Ben has no fly: no dock for him

    // FC-06: the key sends it home, both browsers see it leave; the button calls it back
    await a.keyboard.press('Digit2');
    await expect(a.getByTestId('petdock')).toHaveAttribute('data-out', '0');
    await waitLeo(a, 'pets.sims.size === 0');
    await waitLeo(b, 'pets.sims.size === 0');
    await a.waitForTimeout(1100); // the dock sends one message a second at most
    // a locked mouse cannot click the HUD: Esc frees it (the pause menu opens, the dock stays on top of it)
    await a.evaluate(() => document.exitPointerLock?.());
    await a.getByTestId('pet-toggle').click();
    await expect(a.getByTestId('petdock')).toHaveAttribute('data-out', '1');
    await waitLeo(a, 'pets.sims.size === 1');
    await waitLeo(b, 'pets.sims.size === 1 && [...pets.sims.values()][0].level === 1');

    // FC-07: level 1 has no trick button; one practice lesson -> level 2 -> the button plays a trick on both browsers.
    // FD-01: Ben stands 3 m away, so the first one is the Blue dance; inside its 10 s gap the next one is the Moonwalk
    await expect(a.getByTestId('pet-trick')).toHaveCount(0);
    await fly(a, { act: 'stage', stage: 'jump', ts: 14 }, 'p.level === 2');
    await waitLeo(b, '[...pets.sims.values()][0].level === 2');
    await a.waitForTimeout(1100);
    await a.getByTestId('pet-trick').click();
    await waitLeo(a, '(s => s.trickT > 0 && s.dance)([...pets.sims.values()][0])', 5000);
    await waitLeo(b, '(s => s.trickT > 0 && s.dance)([...pets.sims.values()][0])', 5000);
    // FD-02: "Other flies: hidden" in the Esc menu: Ben's screen draws no other pet, Ann's own stays; and back
    const menu = (p: Page, open: boolean) => p.evaluate(o => document.getElementById('menu')!.classList.toggle('hidden', !o), open);
    await waitLeo(b, 'pets.stats().drawn === 1');
    await menu(b, true);
    const petsBtn = () => b.locator('#m-pets').evaluate(el => (el as HTMLElement).click()); // (this tiny test window puts the tutorial card over the menu)
    await petsBtn();
    await expect(b.locator('#m-pets')).toHaveAttribute('aria-pressed', 'true');
    await waitLeo(b, 'pets.sims.size === 1 && pets.stats().drawn === 0');
    expect(await b.evaluate(() => localStorage.getItem('leo.hidepets'))).toBe('1');
    await petsBtn(); await menu(b, false);
    await waitLeo(b, 'pets.stats().drawn === 1');
    // a band colour reaches the other browser as part of PlayerSnap[16]
    await a.waitForTimeout(1100);
    await a.locator('.petband[data-band="2"]').click();
    await waitLeo(b, '[...pets.sims.values()][0].band === 2');
    await a.waitForTimeout(1100);
    await a.evaluate(() => document.getElementById('menu')!.classList.add('hidden')); // keys work on the field, not in a panel
    await a.keyboard.press('Digit4'); // the band key: the next colour
    await waitLeo(b, '[...pets.sims.values()][0].band === 3');

    // FS-11 (slice 2): lessons 4-7 in any order -> level 3 shows the wing colours, level 4 the coat; the second browser sees both.
    // (The state is made the way the Lab makes it: stage ids through the page's own connection, gap scale 0 on this server.)
    await expect(a.locator('.pettint')).toHaveCount(0);
    await fly(a, { act: 'stage', stage: 'groom', ts: 21 }, 'p.stages.length === 4 && p.level === 2');
    await expect(a.locator('.pettint')).toHaveCount(0); // 4 stages: still level 2
    await fly(a, { act: 'stage', stage: 'sugar', ts: 22 }, 'p.level === 3');
    await expect(a.locator('.pettint')).toHaveCount(4); // clear + 3 tints
    await expect(a.getByTestId('pet-shell')).toHaveCount(0); // the coat is level 4
    await waitLeo(b, '(s => s.level === 3 && s.groom && s.sugar && !s.danger && !s.brake && s.tint === 0)([...pets.sims.values()][0])');
    await tap(a, '.pettint[data-tint="2"]', 'p.tint === 2');
    await expect(a.locator('.pettint[data-tint="2"]')).toHaveAttribute('aria-pressed', 'true');
    await waitLeo(b, '[...pets.sims.values()][0].tint === 2');
    await fly(a, { act: 'stage', stage: 'brake', ts: 23 }, 'p.stages.length === 6 && p.level === 3');
    await fly(a, { act: 'stage', stage: 'danger', ts: 24 }, 'p.level === 4');
    await expect(a.getByTestId('petdock')).toHaveAttribute('data-level', '4');
    await expect(a.getByTestId('pet-shell')).toHaveAttribute('aria-pressed', 'false');
    await tap(a, '[data-testid="pet-shell"]', 'p.shell === 1');
    await expect(a.getByTestId('pet-shell')).toHaveAttribute('aria-pressed', 'true');
    // the other browser: the coat, the tint, the star (`brake`) and all four lessons, drawn from PlayerSnap[16] alone
    await waitLeo(b, '(s => s.level === 4 && s.shell === 1 && s.tint === 2 && s.band === 3 && s.sugar && s.danger && s.groom && s.brake)([...pets.sims.values()][0])');
    await waitLeo(b, 'pets.stats().drawn === 1 && pets.look.array[0] === 1 && pets.look.array[1] === 1 && pets.wings.instanceColor.array[0] < 0.5 && pets.stats().calls === 2');
    // S14: no "new" dot or badge on the dock when the looks unlock; S19: Ben still has no dock and sees no level anywhere
    expect(await a.locator('.petdock .new, .petdock .dot, .petdock .badge, .petdock [class*="pulse"]').count()).toBe(0);
    await expect(b.getByTestId('petdock')).toHaveCount(0);
    // S17: Sniff is for the owner's browser only
    expect(await leo(a, 'return [...pets.sims.values()][0].local;')).toBe(true);
    expect(await leo(b, 'return [...pets.sims.values()][0].local;')).toBe(false);

    // a picture for the reviewers (camera close, the pet with its band next to its owner)
    await a.evaluate(() => document.getElementById('menu')!.classList.add('hidden'));
    await leo(a, 'l.me.camDist = 3; l.me.camPitch = 0.25; ui.set({ tutorial: -1 });');
    await waitLeo(a, '[...pets.sims.values()][0].trickT === 0');
    await a.waitForTimeout(1500);
    await a.screenshot({ path: test.info().outputPath('flypet.png') });

    // the honest "?" chip: a robot, made big, no brain inside; nothing here is labelled "real"
    await a.locator('.petdock .why-chip').click();
    await expect(a.getByTestId('why-card')).toContainText('It is a machine: no brain inside.');
    await expect(a.locator('.why-card .why-label')).toHaveAttribute('data-label', 'FICTION');
    await a.keyboard.press('Escape');
    expect(await a.locator('.petdock input, .petdock textarea').count()).toBe(0);

    // FC-08 / FS-10: 12 pets out, all at level 4 with coat, tint, band, star and every skill, are still 2 draw calls more than no pet at all
    await leo(a, `for (let i = 0; i < 11; i++) pets.sync(9000 + i, 4 | ((i % 4) << 3) | ((1 + i % 3) << 6) | (1 << 8) | (15 << 9), { x: l.me.x + 1 + i * 0.4, y: l.me.y, z: l.me.z + 2, yaw: 0, speed: 0 }, false);`);
    await waitLeo(a, 'pets.stats().drawn === 12');
    // the very same paused frame drawn twice: with the 12 pets and with the two pet meshes hidden
    await a.evaluate(() => { (window as any).__pause = true; (window as any).__steps = 0; });
    await a.waitForTimeout(300);
    const perf = await a.evaluate(() => {
      const l = (window as any).__leo, r = l.engine.renderer, pets = l.flyPets;
      const draw = (on: boolean) => { pets.body.visible = pets.wings.visible = on; r.info.reset(); r.render(l.engine.scene, l.engine.camera); return { calls: r.info.render.calls, tris: r.info.render.triangles }; };
      const with12 = draw(true), without = draw(false);
      pets.body.visible = pets.wings.visible = true;
      return { with12, without, trisPerPet: pets.stats().trisPerPet };
    });
    console.log('FLYPET-PERF', JSON.stringify(perf));
    expect(perf.with12.calls - perf.without.calls).toBe(2);
    expect(perf.with12.tris - perf.without.tris).toBeLessThanOrEqual(12 * 300);
    expect(errors).toEqual([]);
  } finally { await ctxA.close(); await ctxB.close(); await srv.stop(); }
});
