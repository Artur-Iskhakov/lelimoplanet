// Neuro Lab on a phone, and things that used to get stuck: the full lab is one column that scrolls and every control can be
// reached; the "?" card keeps its ✕ on the screen; the NOW! button lets go when it disappears; 🎓 wakes a paused lab.
import { expect, test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

async function open(page: Page) {
  await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
  await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
  await expect(page.locator('#loading')).toHaveCount(0);
}
/** Controls (of the open panel, else of the page) that cannot be brought on the screen, are covered, or are too small for a finger. */
const unreachable = (page: Page) => page.evaluate(() => {
  const bad: string[] = [], root = document.querySelector('.goalmenu, .drawer, .modal .card') ?? document;
  for (const e of root.querySelectorAll<HTMLElement>('button, input, label, .goalstatus, .cap, canvas')) {
    if (e.matches('.toggle input, #mb-canvas') || // (the learning-centre drawing slides sideways in its panel)
       (!e.offsetParent && getComputedStyle(e).position !== 'fixed')) continue;
    e.scrollIntoView({ block: 'center' });
    const r = e.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const name = `${e.tagName}.${e.className}#${e.id} "${(e.getAttribute('aria-label') || e.textContent || '').trim().slice(0, 24)}"`;
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) bad.push(`off the screen: ${name}`);
    else if (!hit || !(e.contains(hit) || hit.contains(e))) bad.push(`covered: ${name}`);
    if (e.matches('button, input, label') && (r.width < 44 || r.height < 44)) bad.push(`small: ${name} ${r.width}x${r.height}`);
  }
  return bad;
});

for (const [w, h] of [[360, 740], [844, 390]] as const) {
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
    test('full lab on a phone: every control can be reached, nothing covers anything', async ({ page }) => {
      test.setTimeout(120_000);
      await open(page);
      const set = (p: object) => page.evaluate(p => (window as any).__neuro.api.set(p), p);
      for (const lang of ['en', 'ru']) {
        await page.evaluate(l => (window as any).__neuro.api.setLang(l), lang);
        expect(await unreachable(page), `${lang} page`).toEqual([]);
        expect(await page.evaluate(() => { const n = document.querySelector('.nl')!; return n.scrollWidth - n.clientWidth; })).toBe(0);
        expect((await page.locator('#arena-canvas').boundingBox())!.height).toBeGreaterThanOrEqual(240);
        for (const [sel, p] of [['.goalmenu', 'goalMenu'], ['.drawer', 'drawer'], ['.modal .card', 'credits']] as const) {
          await set({ [p]: true });
          await expect(page.locator(sel)).toBeVisible();
          await page.locator(sel).evaluate(e => Promise.all(e.getAnimations().map(a => a.finished)));
          expect(await unreachable(page), `${lang} ${sel}`).toEqual([]);
          await set({ [p]: false });
        }
      }
    });
    test('"?" card with the grown-ups fold open: the ✕ stays on the screen, also after scrolling', async ({ page }) => {
      await open(page);
      await page.evaluate(() => (window as any).__neuro.api.set({ credits: true }));
      await page.locator('.modal .why-chip').first().click();
      const card = page.getByTestId('why-card');
      await card.locator('summary').click();
      await expect(card).toContainText('Source');
      expect((await card.boundingBox())!.y).toBeGreaterThanOrEqual(0);
      await expect(card.locator('.why-x')).toBeInViewport({ ratio: 1 });
      const left = await card.evaluate(e => { e.scrollTop = e.scrollHeight; return e.scrollHeight - e.clientHeight - e.scrollTop; });
      expect(left).toBeLessThanOrEqual(1);
      await expect(card.locator('.why-x')).toBeInViewport({ ratio: 1 });
      await card.locator('.why-x').click();
      await expect(card).toHaveCount(0);
    });
  });
}

test('NOW! held until its window ends: the reward stops with the button', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  await page.evaluate(() => { const a = (window as any).__neuro.api; a.setGoal('conditionOdor', 'blue'); a.setSpeed(2); });
  const now = page.locator('.nowbanner');
  await now.waitFor({ timeout: 60_000 });
  const b = (await now.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.waitForFunction(() => (window as any).__neuro.S.manual.pam === 1);
  await expect(now).toHaveCount(0, { timeout: 60_000 });
  await page.waitForFunction(() => (window as any).__neuro.S.manual.pam === 0, null, { timeout: 5_000 });
  await page.mouse.up();
});

test('a paused, slow full lab: 🎓 Fly School runs at normal speed; paid stars show there as pictures', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await open(page);
  await page.evaluate(() => { const a = (window as any).__neuro.api; a.setSpeed(0.25); a.setRunning(false); });
  await page.getByTestId('school-open').click();
  await expect(page.getByTestId('fly-school')).toBeVisible();
  const st = () => page.evaluate(() => { const S = (window as any).__neuro.S; return [S.running, S.speed, S.simTime] as [boolean, number, number]; });
  const a = await st();
  expect(a.slice(0, 2)).toEqual([true, 1]);
  await expect.poll(async () => (await st())[2], { timeout: 15_000 }).toBeGreaterThan(a[2] + 200);
  // the server's answer about a lesson, as the game tab passes it on
  await page.evaluate(() => new BroadcastChannel('leo-neuro').postMessage({ t: 'neuroStars', kind: 'reflex', stars: 3, first: true, text: '+3 Molly Stars' }));
  await expect(page.getByTestId('lt-stars')).toHaveText('⭐⭐⭐');
  await expect(page.getByTestId('lt-stars')).toBeInViewport({ ratio: 1 });
});
