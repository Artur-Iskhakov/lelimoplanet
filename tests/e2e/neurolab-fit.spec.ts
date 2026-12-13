// Neuro Lab must fit small screens: the top bar and the "Brain → body" panel stay fully inside the viewport, no scrollbars.
import { expect, test } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

const SIZES = [[1024, 768], [1280, 720], [1366, 768], [800, 600]] as const;

for (const [w, h] of SIZES) {
  test(`Neuro Lab fits ${w}x${h}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: w, height: h });
    await page.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
    await page.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    const m = await page.evaluate(() => {
      const box = (s: string) => { const r = document.querySelector(s)!.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
      // every direct child of the top bar must also sit inside the bar (nothing clipped by overflow)
      const top = document.querySelector('.nl-top')!;
      const bar = top.getBoundingClientRect();
      const kids = [...top.querySelectorAll('button, input, .goalbtn, .dopa, .ctl')].filter(e => (e as HTMLElement).offsetParent).map(e => { const r = e.getBoundingClientRect(); return { n: (e as HTMLElement).className || e.tagName, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
      return { top: box('.nl-top'), motor: box('.nl-motor'), bar: { l: bar.left, r: bar.right, t: bar.top, b: bar.bottom }, kids, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, iw: innerWidth, ih: innerHeight };
    });
    for (const k of ['top', 'motor'] as const) {
      expect(m[k].l, `${k} left`).toBeGreaterThanOrEqual(0);
      expect(m[k].t, `${k} top`).toBeGreaterThanOrEqual(0);
      expect(m[k].r, `${k} right`).toBeLessThanOrEqual(m.iw);
      expect(m[k].b, `${k} bottom`).toBeLessThanOrEqual(m.ih);
    }
    expect(m.sw, 'horizontal overflow').toBeLessThanOrEqual(m.iw);
    expect(m.sh, 'vertical overflow').toBeLessThanOrEqual(m.ih);
    for (const k of m.kids) {
      expect(k.r, `top bar child ${k.n} right edge`).toBeLessThanOrEqual(m.bar.r + 1);
      expect(k.b, `top bar child ${k.n} bottom edge`).toBeLessThanOrEqual(m.bar.b + 1);
    }
  });
}
