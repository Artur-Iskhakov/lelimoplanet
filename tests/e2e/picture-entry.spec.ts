// VS-12 picture-first entry: hero portraits with spoken names, the E key picture at the Institute door, the first-visit hub.
import { expect, test } from '@playwright/test';
import { HOVER_DWELL_MS } from '../../shared/picture';
import { startServer } from '../helpers';

test('picture-first entry: portraits, spoken names, E key picture, first-visit hub', async ({ page }) => {
  test.setTimeout(120_000);
  const srv = await startServer();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.picturekid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ }
    (window as any).__pause = true; (window as any).__steps = 3;
    const said: string[] = []; (window as any).__said = said;
    const ss: any = window.speechSynthesis;
    ss.speak = (u: SpeechSynthesisUtterance) => { said.push(u.text); (window as any).__saidAt = performance.now(); };
    ss.cancel = () => {};
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  const said = () => page.evaluate(() => (window as any).__said as string[]);

  // U3: two big portrait buttons (picture + name), a real-name hint
  const portraits = page.locator('#f-portraits .portrait');
  await expect(portraits).toHaveCount(2);
  for (const p of await portraits.all()) {
    const b = (await p.boundingBox())!, i = (await p.locator('img').boundingBox())!;
    expect(b.width).toBeGreaterThanOrEqual(64); expect(b.height).toBeGreaterThanOrEqual(64);
    expect(i.width).toBeGreaterThanOrEqual(64);
  }
  await expect(page.locator('#f-name-hint')).toHaveText("Don't use your real name.");
  await portraits.nth(0).click();
  expect(await said()).toEqual(['Finn the Frog']);
  await expect(portraits.nth(0)).toHaveClass(/on/);
  await portraits.nth(1).click();
  expect(await said()).toEqual(['Finn the Frog', 'Barbara the Bee']);
  await expect(page.locator('#f-species-name')).toContainText('Barbara the Bee');

  await page.evaluate(() => { (window as any).__said.length = 0; });
  await page.focus('#f-name');
  expect(await said()).toEqual(['Ask a grown-up to help type your name. Don\'t use your real name.']);
  await expect(page.locator('.grownup')).toBeVisible();
  await expect(page.locator('#f-pass')).toBeVisible(); // this test server needs a room password
  for (const sel of ['#f-suit button', '#f-visor button', '.little']) for (const el of await page.locator(sel).all()) { const b = (await el.boundingBox())!; expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44); }
  await page.fill('#f-name', 'PictureKid'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; });

  // U4: standing at the Institute door shows the key picture (>= 64 px) + the Institute icon; voice at most twice
  await page.evaluate(() => { (window as any).__said.length = 0; });
  await srv.admin('tp PictureKid -3.9 1.9');
  await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 300, timeout: 30_000 });
  const key = page.locator('#prompt .keyE');
  await expect(key).toBeVisible();
  const kb = (await key.boundingBox())!;
  expect(kb.width).toBeGreaterThanOrEqual(64); expect(kb.height).toBeGreaterThanOrEqual(64);
  await expect(page.locator('#prompt .instIcon')).toBeVisible();
  // jump the in-range clock to just before 10 s (slow software GPUs would need minutes of real time), then let real frames cross it
  await page.evaluate(() => { const w = window as any; w.__leo.ePrompt.secs = 9.9; w.__steps = 400; });
  await expect(page.locator('#prompt')).toHaveClass(/hard/, { timeout: 30_000 });
  await page.waitForTimeout(500);
  const spoken = (await said()).filter(t => /Press E/.test(t));
  expect(spoken.length).toBeGreaterThanOrEqual(1); expect(spoken.length).toBeLessThanOrEqual(2);

  // U6 / U7: first-visit hub
  await page.keyboard.press('KeyE');
  await page.locator('#lab .inst-grid').waitFor();
  // a card that appears or shifts under the resting pointer starts a 600 ms hover dwell and speaks its name, which is
  // right in the game but leaks into the speech checks below; moving the pointer off the cards cancels it (pointerleave)
  const offCards = async () => { await page.mouse.move(1, 1); await expect(page.locator('#lab .labcard:hover')).toHaveCount(0); };
  await offCards();
  await expect(page.locator('.levelpick, .levelcard, #lab .leveltip, #lab .review, #lab .say')).toHaveCount(0);
  for (const sel of ['#lab .lab-right .pill', '#lab .lab-right .x']) for (const el of await page.locator(sel).all()) { const b = (await el.boundingBox())!; expect(b.width).toBeGreaterThanOrEqual(44); expect(b.height).toBeGreaterThanOrEqual(44); }
  const neuro = page.locator('#lab .labcard[data-lab="neuro"]');
  const nb = (await neuro.boundingBox())!;
  expect(nb.width).toBeGreaterThanOrEqual(120); expect(nb.height).toBeGreaterThanOrEqual(120);
  expect(nb.y + nb.height).toBeLessThanOrEqual(720);
  await page.evaluate(() => { (window as any).__said.length = 0; });
  await neuro.locator('xpath=..').locator('.lspeak').click();
  expect(await said()).toEqual(['Brain lab']);
  await offCards(); // the click left the pointer where a neighbouring card can slide under it
  // keyboard focus and hover speak once, 600 ms after they began and not before. The page's own clock measures the wait:
  // a slow CI runner may answer late, and then sleeping in the test and looking at `said` would fail for no reason.
  await neuro.evaluate(el => { for (const ev of ['focus', 'pointerenter']) el.addEventListener(ev, () => { (window as any).__beganAt = performance.now(); }); });
  const speaksAfterDwell = async (begin: () => Promise<void>) => {
    await page.evaluate(() => { const w = window as any; w.__said.length = 0; w.__beganAt = w.__saidAt = Number.NaN; });
    await begin();
    await expect.poll(said, { timeout: 15_000 }).toEqual(['Brain lab']);
    expect(await page.evaluate(() => (window as any).__saidAt - (window as any).__beganAt)).toBeGreaterThanOrEqual(HOVER_DWELL_MS - 20);
  };
  await speaksAfterDwell(async () => { await page.keyboard.press('Shift'); await neuro.focus(); });
  await neuro.blur();
  await speaksAfterDwell(() => neuro.hover());
  expect(errors).toEqual([]);
  await srv.stop();
});
