// Keys and panels: no game key works under the opening story; Esc closes the shop, trade panel and Esc menu; P does not open
// Progress over a panel; the E prompt names what E really does; Y / N answer a trade offer over any panel; a bad trade price is
// explained; the build palette shows the engineer price and the Mk II watts the server will use.
import { expect, test, type Page } from '@playwright/test';
import { buildPrice, MODULES } from '../../shared/buildings';
import { Client, startServer, type TestServer } from '../helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

const state = (page: Page, k: string) => page.evaluate(k => (window as any).__ui.state[k], k);
async function land(page: Page, name: string) {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', name); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => (window as any).__ui.state.intro >= 0, null, { polling: 200, timeout: 60_000 });
}

test('the opening story: game keys and clicks do nothing, the key that ends it does not open the phrases', async ({ page }) => {
  test.setTimeout(150_000);
  await land(page, 'StoryKid');
  for (const k of ['KeyL', 'KeyJ', 'KeyK', 'KeyC', 'KeyP', 'KeyT', 'KeyF']) await page.keyboard.press(k);
  for (const k of ['libraryOpen', 'journalOpen', 'clanOpen', 'progressOpen']) expect(await state(page, k), k).toBe(false);
  expect(await page.evaluate(() => document.body.classList.contains('building')), 'Build Mode under the story').toBe(false);
  await expect(page.locator('#trade')).toBeHidden(); await expect(page.locator('#palette')).toBeHidden();
  const at = await state(page, 'intro'); expect(at, 'seven keys did not move the story').toBeLessThanOrEqual(1); // on a slow machine its own 6.5 s timer may turn one page
  await page.keyboard.press('Space'); expect(await state(page, 'intro')).toBeGreaterThan(at); // the story's own keys still work
  await page.evaluate(() => (window as any).__ui.set({ intro: 4 }));
  await expect(page.locator('#intro .more')).toContainText('5/5');
  await expect(async () => { await page.keyboard.press('Enter'); expect(await state(page, 'intro')).toBe(-1); }).toPass({ timeout: 10_000 }); // the story takes the key once its last panel is drawn
  await expect(page.locator('#say')).toBeHidden();
});

test('Esc, P, Y/N, the E prompt, the trade price and the build palette', async ({ page }) => {
  test.setTimeout(240_000);
  await land(page, 'Tester');
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1, newsOpen: false }));
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 200, timeout: 30_000 });
  const friend = await Client.open(srv.port); await friend.join('Friend');
  await srv.admin('give Friend 5000'); await srv.admin('give Tester 5000'); await srv.admin('tp Friend 0 -6');
  for (const id of ['boots', 'spring']) await friend.act(() => friend.send({ t: 'buy', id }), m => m.t === 'you' && !!m.you.arts[id]);
  const prompt = page.locator('#prompt'), shop = page.locator('#shop'), trade = page.locator('#trade'), menu = page.locator('#menu'), offer = page.locator('#offer');

  // the Toy Moon portal stands inside the shop range: E teleports there, so the prompt must say so
  await srv.admin('tp Tester 7.5 -11');
  await expect(prompt).toContainText('TOY MOON', { timeout: 20_000 });
  // shop: P does not open Progress over it, Esc closes it
  await srv.admin('tp Tester 0 -6');
  await expect(prompt).toContainText('LEVI SHOP', { timeout: 20_000 });
  await page.keyboard.press('KeyE'); await expect(shop).toBeVisible();
  await page.keyboard.press('KeyP'); expect(await state(page, 'progressOpen'), 'Progress over the shop').toBe(false);
  await page.evaluate(() => document.querySelector<HTMLElement>('.buy[data-id="magnet"]')!.click()); // the list is drawn again many times a second: a mouse click may miss
  await page.waitForFunction(() => !!(window as any).__ui.state.you?.arts?.magnet, null, { timeout: 10_000 });
  await page.keyboard.press('Escape'); await expect(shop).toBeHidden();

  // trade: a price that is not a whole number, or too big, is explained and not sent; Esc closes the panel even from the price box
  await page.keyboard.press('KeyT'); await expect(trade).toBeVisible();
  const mark = friend.mark();
  for (const bad of ['12.5', '200000', '3']) { await page.fill('#t-price', bad); await page.click('#t-send'); await expect(page.locator('#toasts')).toContainText('Price: a whole number from 5 to 100000.'); await page.evaluate(() => { document.getElementById('toasts')!.innerHTML = ''; }); }
  await friend.flush(); expect(friend.msgs.slice(mark).some(m => m.t === 'offer'), 'a bad price was sent').toBe(false);
  await page.fill('#t-price', '20'); const myId = (await friend.act(() => page.click('#t-send'), m => m.t === 'offer' && m.price === 20)).fromId as number;
  await page.focus('#t-price'); await page.keyboard.press('Escape'); await expect(trade).toBeHidden();

  // the Esc menu (opened when the mouse lock is lost) closes with Esc and stays closed
  await page.mouse.click(640, 360);
  await page.waitForFunction(() => !!document.pointerLockElement, null, { timeout: 10_000 });
  await page.evaluate(() => document.exitPointerLock()); await expect(menu).toBeVisible();
  await expect(async () => { await page.keyboard.press('Escape'); await expect(menu).toBeHidden({ timeout: 400 }); }).toPass({ timeout: 10_000 });

  // a trade offer: Y accepts it while the Clans panel is open
  await page.keyboard.press('KeyK'); expect(await state(page, 'clanOpen')).toBe(true);
  await expect(async () => { friend.send({ t: 'offer', to: myId, id: 'spring', price: 30 }); await expect(offer).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 20_000 });
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('KeyY'); await expect(offer).toBeHidden();
  await page.waitForFunction(() => !!(window as any).__ui.state.you?.arts?.spring, null, { timeout: 10_000 });
  await page.keyboard.press('Escape'); expect(await state(page, 'clanOpen')).toBe(false);
  // the phrase grid and the offer card do not cover each other; N declines while the grid is open
  await expect(async () => { friend.send({ t: 'offer', to: myId, id: 'boots', price: 30 }); await expect(offer).toBeVisible({ timeout: 1500 }); }).toPass({ timeout: 20_000 }); // the server takes one offer every 3 s
  await page.evaluate(() => (window as any).__ui.set({ tutorial: -1 })); // a tutorial step would take Enter
  await page.keyboard.press('Enter'); await expect(page.locator('#say')).toBeVisible();
  const [a, b] = await Promise.all([offer.boundingBox(), page.locator('#say').boundingBox()]);
  expect(a!.y + a!.height <= b!.y || b!.y + b!.height <= a!.y, `offer ${JSON.stringify(a)} over phrases ${JSON.stringify(b)}`).toBe(true);
  await page.keyboard.press('KeyN'); await expect(offer).toBeHidden();
  await page.keyboard.press('Escape'); await expect(page.locator('#say')).toBeHidden();

  // Build Mode: the palette shows the engineer price (10% off) and a new Oxygen Generator at Mk II needs 150 W, as on the server
  await page.keyboard.press('KeyC'); await expect(page.locator('#palette .bp-desc')).toBeVisible({ timeout: 10_000 });
  const oxy = MODULES.findIndex(m => m.id === 'oxygen');
  await page.waitForFunction(() => !!(window as any).__leo.base.power, null, { timeout: 10_000 });
  const pal = await page.evaluate(i => {
    const base = (window as any).__leo.base; base.sel = i;
    const read = (eng: boolean, mk: number) => { base.mkOf = { oxygen: mk }; const el = document.createElement('div'); base.renderPalette(el, 99999, ['oxygen'], eng); return { price: +el.querySelectorAll('.pr')[i].textContent!, text: el.textContent ?? '', power: el.querySelector('.bp-power')?.textContent ?? '' }; };
    return { plain: read(false, 1), eng: read(true, 1), mk2: read(false, 2) };
  }, oxy);
  expect(pal.plain.price).toBe(buildPrice('oxygen', 0)); expect(pal.eng.price).toBe(buildPrice('oxygen', 0, true)); expect(pal.eng.price).toBeLessThan(pal.plain.price);
  expect(pal.eng.text).toContain('Engineer: 10% off');
  expect(pal.plain.power).toContain('200 W'); expect(pal.mk2.power).toContain('150 W'); expect(pal.mk2.power).not.toContain('200 W');
  friend.ws.close();
});
