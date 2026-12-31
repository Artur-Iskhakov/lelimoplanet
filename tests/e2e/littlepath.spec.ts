// VS-13: the Neuro Lab little path (`?path=little&mock=1`): no text box, three picture cards with shapes, captions,
// an untimed NOW! (no countdown, no "missed"), a 6-picture result that matches Molly's count, Back to the plaza.
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../helpers';

/** every caption shown is recorded; window.close is counted */
function recordCaptions() {
  const w = window as any;
  w.__caps = [] as string[]; w.__closed = 0;
  window.close = () => { w.__closed++; };
  new MutationObserver(() => { for (const el of document.querySelectorAll('.lt-cap')) { const t = el.textContent ?? ''; if (t && !w.__caps.includes(t)) w.__caps.push(t); } }).observe(document, { childList: true, subtree: true, characterData: true });
}

async function open(page: Page, port: number, size = { width: 1280, height: 720 }) {
  await page.setViewportSize(size);
  await page.addInitScript(recordCaptions);
  await page.goto(`http://127.0.0.1:${port}/neurolab.html?mock=1&path=little&quality=low`);
  await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
  await expect(page.getByTestId('little-path')).toBeVisible();
}

test('little path: no text box, 3 picture cards with shapes, targets, no off-origin links, captions', async ({ page }) => {
  const srv = await startServer();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    for (const size of [{ width: 1280, height: 720 }, { width: 1440, height: 900 }]) {
      await open(page, srv.port, size);
      // U10: no text goal box, no input at all
      await expect(page.locator('.nl input, .nl textarea, .nl select')).toHaveCount(0);
      await expect(page.locator('form.tell')).toHaveCount(0);
      // the dense lab is not on screen
      await expect(page.locator('.nl-brain')).toBeHidden();
      // U10: three cards, each ≥ 64 px
      const cards = page.locator('.lt-card');
      await expect(cards).toHaveCount(3);
      for (const c of await cards.all()) { const b = (await c.boundingBox())!; expect(b.width).toBeGreaterThanOrEqual(64); expect(b.height).toBeGreaterThanOrEqual(64); }
      // U8: the big targets ≥ 64, every other visible control ≥ 44
      await expect(page.getByTestId('lt-calm')).toHaveAttribute('aria-pressed', 'true'); // U17: Calm lights on by default
      for (const id of ['lt-back', 'lt-sound', 'lt-calm']) { const b = (await page.getByTestId(id).boundingBox())!; expect(b.width, id).toBeGreaterThanOrEqual(64); expect(b.height, id).toBeGreaterThanOrEqual(64); }
      for (const el of await page.locator('.nl button:visible, .nl summary:visible, .nl a:visible').all()) {
        const b = (await el.boundingBox())!;
        expect(b.width, await el.innerHTML()).toBeGreaterThanOrEqual(44); expect(b.height, await el.innerHTML()).toBeGreaterThanOrEqual(44);
      }
      // text ≥ 18 px
      const small = await page.evaluate(() => [...document.querySelectorAll('.lt *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent!.trim()) && parseFloat(getComputedStyle(e).fontSize) < 18).map(e => e.textContent));
      expect(small).toEqual([]);
      // U19: no off-origin link
      const hrefs = await page.locator('a[href]').evaluateAll(as => as.map(a => (a as HTMLAnchorElement).href));
      for (const h of hrefs) expect(new URL(h).origin).toBe(location_origin(srv.port));
      // the pick prompt is written, and the 🔊 button is for sounds (on)
      expect(await page.evaluate(() => (window as any).__caps)).toContain('Tap a picture!');
      await expect(page.getByTestId('lt-sound')).toHaveAttribute('aria-pressed', 'true');
    }
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});

test('little path: teach Blue with no input at all: untimed NOW!, nudge, Molly helps, 6-picture result, Back', async ({ page }) => {
  test.setTimeout(420_000);
  const srv = await startServer();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    await open(page, srv.port);
    // the card shows the RESULT: a fly walking to a circle (Blue = circle)
    await expect(page.locator('.lt-card-teach [data-shape="circle"]')).toHaveCount(1);
    await page.evaluate(() => (window as any).__neuro.api.setSpeed(4)); // sim time only; nothing else changes
    await page.locator('.lt-card-teach').click();
    // zero key presses after the card click: NOW! shows up, and we never touch it
    const now = page.getByTestId('lt-now');
    await expect(now).toBeVisible({ timeout: 90_000 });
    const b = (await now.boundingBox())!; expect(b.width).toBeGreaterThanOrEqual(64); expect(b.height).toBeGreaterThanOrEqual(64);
    // U11: no countdown number, shrinking bar, "missed"/"wrong" text or red state anywhere in the little path
    const dom = async () => page.evaluate(() => ({ text: document.querySelector('.nl')!.textContent ?? '', bars: document.querySelectorAll('.nl .prog, .nl .fillbar, .nl progress, .nl meter').length, red: [...document.querySelectorAll('.lt *')].filter(e => { const c = getComputedStyle(e); return [c.backgroundColor, c.color].some(col => { const m = col.match(/\d+(\.\d+)?/g)?.map(Number); if (!m || m.length < 3 || (m.length > 3 && m[3] === 0)) return false; const [r, g, b] = m; return r > 200 && g < 90 && b < 90; }); }).length }));
    let d = await dom();
    expect(d.text).not.toMatch(/miss|wrong|fail|[0-9]\s*%|\bPI\b|countdown/i);
    expect(d.bars).toBe(0); expect(d.red).toBe(0);
    // after miss 1 NOW! pulses harder (class nudge); after miss 2 Molly says she helps
    await expect.poll(() => page.evaluate(() => (window as any).__neuro.S.exp.missed), { timeout: 120_000 }).toBeGreaterThanOrEqual(1);
    await expect.poll(() => page.evaluate(() => (window as any).__caps.some((c: string) => /Next time, tap the NOW button/.test(c))), { timeout: 30_000 }).toBe(true);
    await expect.poll(() => page.evaluate(() => (window as any).__caps.some((c: string) => /Molly helps/.test(c))), { timeout: 150_000 }).toBe(true);
    // the path still reaches the result with no input
    await expect(page.getByTestId('lt-result')).toBeVisible({ timeout: 300_000 });
    await page.waitForTimeout(300);
    // U13: six pictures, the filled count is the number Molly says
    const shapes = page.locator('[data-testid=lt-result] .lt-shape');
    await expect(shapes).toHaveCount(6);
    const filled = await page.locator('[data-testid=lt-result] .lt-shape.filled').count();
    const cap = await page.getByTestId('lt-caption').textContent();
    expect(cap).toBe(`Our model fly went to Blue ${filled} times out of 6.`);
    d = await dom();
    expect(d.text).not.toMatch(/%|\bPI\b|perfect/i);
    // U15: Back to the plaza calls window.close(); blocked → a picture of the game tab, no shortcut text
    await page.getByTestId('lt-back').click();
    expect(await page.evaluate(() => (window as any).__closed)).toBeGreaterThanOrEqual(1);
    const pic = page.getByTestId('lt-tabpic');
    await expect(pic).toBeVisible();
    expect((await pic.textContent()) ?? '').toBe('Go back to the game!');
    expect((await pic.textContent()) ?? '').not.toMatch(/ctrl|cmd|⌘|alt|shift|\bkey\b|\+/i);
    await pic.click(); // it answers, it does not vanish
    await expect(pic).toBeVisible();
    const pb = (await pic.boundingBox())!; expect(pb.height).toBeGreaterThanOrEqual(64);
    expect(errors).toEqual([]);
  } finally { await srv.stop(); }
});

test('little path: the jump card names the reflex after it happens, then the cards come back', async ({ page }) => {
  test.setTimeout(180_000);
  const srv = await startServer();
  try {
    await open(page, srv.port);
    await page.locator('.lt-card-jump').click();
    await expect.poll(() => page.evaluate(() => (window as any).__caps.some((c: string) => /That was a reflex: no learning needed/.test(c))), { timeout: 120_000 }).toBe(true);
    await expect(page.locator('.lt-card')).toHaveCount(3, { timeout: 60_000 });
  } finally { await srv.stop(); }
});

test('full lab still has its text box; the grown-ups fold of the little path opens it', async ({ page }) => {
  const srv = await startServer();
  try {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
    await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    await expect(page.locator('form.tell input')).toHaveCount(1);
    await expect(page.getByTestId('little-path')).toHaveCount(0);
    await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&path=little&quality=low`);
    await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    await page.locator('.lt-grown summary').click();
    await page.locator('.lt-full').click();
    await expect(page.locator('form.tell input')).toHaveCount(1);
  } finally { await srv.stop(); }
});

const location_origin = (port: number) => `http://127.0.0.1:${port}`;

test('little path: switching the sound back on says Molly\'s line again (and switching it off says nothing)', async ({ page }) => {
  const srv = await startServer();
  try {
    await page.addInitScript(() => {
      const w = window as any; w.__plays = [];
      HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) { w.__plays.push(this.src.split('/').pop()); return Promise.resolve(); };
    });
    await open(page, srv.port);
    await expect.poll(() => page.evaluate(() => (window as any).__caps)).toContain('Tap a picture!');
    const plays = () => page.evaluate(() => (window as any).__plays.length as number);
    const sound = page.getByTestId('lt-sound');
    await sound.click(); // off
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    const muted = await plays();
    await sound.click(); // on again: the line on the screen is said again
    await expect(sound).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(plays).toBe(muted + 1);
    await sound.click(); // off: nothing new is played
    await expect(sound).toHaveAttribute('aria-pressed', 'false');
    expect(await plays()).toBe(muted + 1);
  } finally { await srv.stop(); }
});
