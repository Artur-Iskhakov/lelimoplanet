// 🔬🏗️ One world: a locked building in Build Mode → E → its topic opens right there → closing returns to Build Mode →
// research → "BUILD IT NOW". Also: a refused remote study leaves no dead panel, Esc in Build Mode shows no PAUSED menu,
// and the "Click to look around" hint never covers the prompt, the ability bar, the palette or the tutorial card.
import { expect as baseExpect, test, type Page } from '@playwright/test';
import { MODULES } from '../../shared/buildings';
import { startServer } from '../helpers';

const expect = baseExpect.configure({ timeout: 15_000 }); // the CI computer draws about one picture a second
const SHOTS = process.env.LEO_SHOTS;
const slot = (id: string) => MODULES.findIndex(m => m.id === id);
const boxOf = (page: Page, sel: string) => page.evaluate(s => { const el = document.querySelector<HTMLElement>(s); if (!el?.getClientRects().length) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, r: r.right, b: r.bottom }; }, sel);
const apart = (a: { x: number; y: number; r: number; b: number }, b: { x: number; y: number; r: number; b: number }) => a.r <= b.x || b.r <= a.x || a.b <= b.y || b.b <= a.y;

test('locked building → E → topic → close → Build Mode again → research → BUILD IT NOW', async ({ page }) => {
  test.setTimeout(240_000);
  const srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1', LEO_NO_BOTS: '1' });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const building = () => page.evaluate(() => document.body.classList.contains('building') && (window as any).__leo.base.active);
  const selected = () => page.evaluate(() => (window as any).__leo.base.selected.id);
  const unlock = () => page.evaluate(() => { if (document.pointerLockElement) document.exitPointerLock(); });
  try {
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.buildkid', '1'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.labSeen', '1'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.fill('#f-name', 'BuildKid'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    // on the plaza, but far from the Institute door and the shop: E does nothing here by itself
    await srv.admin('tp BuildKid 10 8');
    await page.waitForFunction(() => { const me = (window as any).__leo.me; return Math.hypot(me.x - 10, me.z - 8) < 1; }, null, { polling: 200, timeout: 30_000 });
    await page.evaluate(() => (window as any).__ui.send({ t: 'learnLevel', level: 0 }));
    await page.waitForFunction(() => (window as any).__ui.state.you?.learn.level === 0);

    // --- Build Mode, a locked building: the palette says what E does
    await page.keyboard.press('KeyC');
    await expect(page.locator('#palette')).toBeVisible();
    await page.keyboard.press(`Digit${slot('oxygen') + 1}`);
    await expect(page.locator('#palette .bp-learn')).toHaveText('🔒 Press E to learn "Making Oxygen" and unlock it.');
    await expect(page.locator('#prompt')).toHaveText('E — 🔬 LEARN HOW TO BUILD: OXYGEN GENERATOR'); // the prompt says what E does now
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/learn-palette.png` });
    // a building whose topic needs another topic first: E opens that first one. The palette follows the key at once,
    // even when no picture is drawn (a very slow computer): the frames are stopped here
    await page.evaluate(() => { (window as any).__pause = true; });
    await page.keyboard.press(`Digit${slot('pump') + 1}`);
    await expect(page.locator('#palette .bp-learn')).toHaveText('🔒 Press E to learn "Electric Power" first. Then "Heat & Melting" unlocks it.');
    await page.evaluate(() => { (window as any).__pause = false; });
    await page.keyboard.press('KeyE');
    await expect(page.locator('#lab .ntitle')).toContainText('Electric Power');
    await page.keyboard.press('Escape');
    await expect(page.locator('#lab')).toHaveCount(0);
    expect(await building()).toBe(true);
    expect(await selected()).toBe('pump'); // the same building is still selected

    // --- E on the locked Oxygen Generator → its topic; ✕ → back in Build Mode
    await page.keyboard.press(`Digit${slot('oxygen') + 1}`);
    await page.keyboard.press('KeyE');
    await expect(page.locator('#lab .ntitle')).toContainText('Making Oxygen');
    await expect(page.locator('#lab .lesson')).toBeVisible();
    expect(await page.evaluate(() => (window as any).__ui.state.you.studying)).toBe(true);
    await page.locator('#lab .lab-head .x').click();
    await expect(page.locator('#lab')).toHaveCount(0);
    expect(await building()).toBe(true);
    expect(await selected()).toBe('oxygen');
    await expect(page.locator('#palette')).toBeVisible();
    await expect.poll(() => page.evaluate(() => (window as any).__ui.state.you.studying)).toBe(false);

    // --- a click on the game does the same as E (it does not send a build that the server refuses)
    const canvas = page.locator('#game canvas');
    if (!(await page.evaluate(() => !!document.pointerLockElement))) await canvas.click({ position: { x: 300, y: 200 } }); // the first click only takes the mouse
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
    expect(await building()).toBe(true);
    // a panel opened and closed at once: the browser reports the freed mouse late. That is not the player's Esc, so Build Mode stays
    await page.evaluate(() => new Promise<void>(done => {
      document.addEventListener('pointerlockchange', () => setTimeout(done, 50), { once: true });
      for (const code of ['KeyJ', 'Escape']) window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    }));
    expect(await building()).toBe(true);
    if (!(await page.evaluate(() => !!document.pointerLockElement))) await canvas.click({ position: { x: 300, y: 200 } });
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(true);
    await page.mouse.move(300, 200); await page.mouse.down(); await page.mouse.up();
    await expect(page.locator('#lab .ntitle')).toContainText('Making Oxygen');

    // --- research it right there, then BUILD IT NOW
    await page.locator('.actions .big').click();
    for (let i = 0; i < 3; i++) {
      await page.locator('.offercard.d1').click({ timeout: 10_000 });
      await expect(page.locator('.taskscreen .q')).toBeVisible({ timeout: 10_000 });
      await page.evaluate(() => { const ui = (window as any).__ui; const t = ui.state.task.task; ui.send({ t: 'answer', tid: t.tid, resp: t.answer, hint: false }); });
      await expect(page.locator('.resultbox.good')).toBeVisible({ timeout: 10_000 });
      if (i < 2) { await expect(page.locator('.resultbox .buildnow')).toHaveCount(0); await page.locator('.resultbox .big').click(); }
    }
    await expect(page.locator('.resultbox .buildnow')).toHaveText('🏗️ BUILD IT NOW');
    await expect(page.locator('.resultbox .big')).toHaveText('BACK TO THE LAB'); // the old button stays
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/learn-buildnow.png` });
    await page.locator('.resultbox .buildnow').click();
    await expect(page.locator('#lab')).toHaveCount(0);
    expect(await building()).toBe(true);
    expect(await selected()).toBe('oxygen');
    await expect(page.locator('#palette .bp.on')).not.toHaveClass(/locked/);
    await expect(page.locator('#palette .bp-learn')).toHaveCount(0);

    // --- BUILD IT NOW from outside Build Mode (research finished at the Institute) selects the new building
    await page.keyboard.press('KeyC');
    expect(await building()).toBe(false);
    await page.evaluate(() => (window as any).__ui.buildNow('power'));
    expect(await building()).toBe(true);
    expect(await selected()).toBe('battery');

    // --- Esc in Build Mode: the browser frees the mouse (pointerlockchange) → Build Mode ends, no PAUSED menu
    await unlock();
    await page.evaluate(() => document.dispatchEvent(new Event('pointerlockchange')));
    expect(await building()).toBe(false);
    await expect(page.locator('#menu')).toBeHidden();
    await expect(page.locator('#abilities')).toBeVisible();
    // outside Build Mode Esc still pauses. The game ignores a second Esc within 0.4 s of leaving Build Mode (one key press must not do both), so wait that out
    await expect.poll(() => page.evaluate(() => !!document.pointerLockElement)).toBe(false);
    await page.waitForTimeout(600);
    await page.evaluate(() => document.dispatchEvent(new Event('pointerlockchange')));
    await expect(page.locator('#menu')).toBeVisible();
    await page.evaluate(() => document.getElementById('menu')!.classList.add('hidden'));

    // --- not calm (Battle Mode): a short "no", and no dead panel is left open
    await page.keyboard.press('KeyC');
    await page.keyboard.press(`Digit${slot('pump') + 1}`);
    await page.evaluate(() => (window as any).__ui.send({ t: 'battle', on: true }));
    await page.waitForFunction(() => (window as any).__ui.state.you.battle);
    await page.keyboard.press('KeyE');
    await expect(page.locator('#toasts')).toContainText('Battle Mode');
    await expect(page.locator('#lab')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__ui.state.you.studying)).toBe(false);
    expect(await building()).toBe(true);

    // --- 🖱️ "Click to look around": the mouse is free and no panel is open
    await unlock();
    if (!(await building())) await page.keyboard.press('KeyC'); // freeing the mouse is what Esc does: it left Build Mode
    await expect(page.locator('#palette')).toBeVisible();
    const hint = page.locator('#lookhint');
    for (const vp of [{ width: 1100, height: 620 }, { width: 1280, height: 720 }]) {
      await page.setViewportSize(vp);
      await expect(hint).toBeVisible({ timeout: 10_000 });
      expect(await hint.evaluate(el => getComputedStyle(el).pointerEvents)).toBe('none');
      const h = (await boxOf(page, '#lookhint'))!;
      // Build Mode: the palette (with its longest line) is on screen
      const pal = (await boxOf(page, '#palette'))!;
      expect(apart(h, pal), `palette ${JSON.stringify([vp, h, pal])}`).toBe(true);
      if (SHOTS && vp.width === 1100) await page.screenshot({ path: `${SHOTS}/learn-lookhint-build.png` });
    }
    await page.keyboard.press('KeyC'); // leave Build Mode: the ability bar is back
    // the tutorial card and the big E prompt at the Institute door
    await srv.admin('tp BuildKid -3.9 1.9');
    await page.waitForFunction(() => { const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 200, timeout: 30_000 });
    await page.evaluate(() => (window as any).__ui.set({ tutorial: 4 }));
    await page.mouse.wheel(0, 1); // the first camera view hides the card for 6 s of drawn frames (minutes on the CI computer): the wheel ends it at once
    await expect(page.locator('#tutorial')).toBeVisible();
    await expect(page.locator('#prompt')).toBeVisible({ timeout: 10_000 });
    for (const vp of [{ width: 1100, height: 620 }, { width: 1280, height: 720 }]) {
      await page.setViewportSize(vp);
      await expect(hint).toBeVisible({ timeout: 10_000 });
      const h = (await boxOf(page, '#lookhint'))!;
      for (const sel of ['#prompt', '#abilities', '#tutorial']) { const b = (await boxOf(page, sel))!; expect(b, sel).not.toBeNull(); expect(apart(h, b), `${sel} ${JSON.stringify([vp, h, b])}`).toBe(true); }
      if (SHOTS && vp.width === 1100) await page.screenshot({ path: `${SHOTS}/learn-lookhint.png` });
    }
    // never while the tutorial's first step says it, in the story, on the little astronauts' tap menu, or with a panel open
    for (const patch of [{ tutorial: 0 }, { tutorial: -1, intro: 0 }, { intro: -1, toyMenu: true }, { toyMenu: false, journalOpen: true }]) {
      await page.evaluate(p => (window as any).__ui.set(p), patch);
      await expect(hint, JSON.stringify(patch)).toBeHidden();
    }
    await page.evaluate(() => (window as any).__ui.set({ journalOpen: false }));
    await expect(hint).toBeVisible({ timeout: 10_000 });
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});

test('Levi Shop: an upgrade blocked by research has a "Learn it" button that opens the topic', async ({ page }) => {
  test.setTimeout(120_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.shopkid', '1'); localStorage.setItem('leo.news', '9999'); localStorage.setItem('leo.labSeen', '1'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.fill('#f-name', 'ShopKid'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    await srv.admin('give ShopKid 500');
    await srv.admin('tp ShopKid 0 -9');
    await page.waitForFunction(() => { const me = (window as any).__leo.me; return Math.hypot(me.x, me.z + 9) < 1; }, null, { polling: 200, timeout: 30_000 });
    await page.evaluate(() => (window as any).__ui.send({ t: 'learnLevel', level: 0 }));
    await page.waitForFunction(() => (window as any).__ui.state.you?.vault === 500 && (window as any).__ui.state.you.learn.level === 0);
    await page.keyboard.press('KeyE');
    await expect(page.locator('#shop')).toBeVisible();
    await page.locator('#shop .buy[data-id="boots"]').click();
    const boots = page.locator('#shop .item', { has: page.locator('.buy[data-id="boots"]') });
    await expect(boots.locator('.next.bad')).toContainText('needs the research');
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/learn-shop.png` });
    await boots.locator('.learn').evaluate(el => (el as HTMLElement).click()); // the shop list is redrawn all the time: click without waiting for it to rest
    await expect(page.locator('#shop')).toBeHidden();
    await expect(page.locator('#lab .ntitle')).toContainText('Electric Power'); // boots → Aim & Motion, which needs Electric Power first
  } finally { await srv.stop(); }
});
