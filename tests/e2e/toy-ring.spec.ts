// 🧸 The rainbow ring on the plaza: walk into it and you are on Toy Moon, no key needed; the ring there brings you home.
import { expect, test } from '@playwright/test';
import { TOY_HOME_PORTAL, TOY_PORTAL } from '../../shared/toymoon';
import { startServer } from '../helpers';

test('walking into the Toy Moon ring travels there and back', async ({ page }) => {
  test.setTimeout(180_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  const walkTo = (p: { x: number; z: number }) => page.evaluate(t => { const me = (window as any).__leo.me; me.camYaw = Math.atan2(t.x - me.x, t.z - me.z); }, p);
  const far = (p: { x: number; z: number }) => page.evaluate(t => { const me = (window as any).__leo.me; return Math.hypot(me.x - t.x, me.z - t.z); }, p);
  try {
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.ringkid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.fill('#f-name', 'RingKid'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    for (const [from, ring] of [[TOY_PORTAL, TOY_PORTAL], [TOY_HOME_PORTAL, TOY_HOME_PORTAL]]) {
      const start = { x: from.x - 4, z: from.z + 2 };
      await srv.admin(`tp RingKid ${start.x} ${start.z}`);
      await expect.poll(() => far(start), { timeout: 30_000 }).toBeLessThan(1);
      await walkTo(ring);
      await page.keyboard.down('KeyW');
      await expect.poll(() => far(ring), { timeout: 60_000 }).toBeGreaterThan(200); // another place
      await page.keyboard.up('KeyW');
    }
    expect(await far(TOY_PORTAL)).toBeLessThan(15); // home on the plaza
  } finally { await srv.stop(); }
});
