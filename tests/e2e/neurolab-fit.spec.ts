// Neuro Lab must fit small screens: the top bar and the "Brain → body" panel stay fully inside the viewport, no scrollbars.
import { expect, test } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';

let srv: TestServer;
test.beforeAll(async () => { srv = await startServer({ LEO_NO_BOTS: '1' }); });
test.afterAll(async () => { await srv?.stop(); });

const SIZES = [[1024, 768], [1280, 720], [1366, 768], [1440, 900], [800, 600]] as const;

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

    // The "Open Leo Planet" star link (shown when no game tab is linked) must not touch the legend or any panel header, and stays >= 44 px tall.
    await page.evaluate(() => { const n = (window as any).__neuro; n.S.starLink = false; n.api.set({ starLink: false }); });
    await page.waitForSelector('.starlink');
    const sl = await page.evaluate(() => {
      const box = (e: Element) => { const r = e.getBoundingClientRect(); return { n: (e as HTMLElement).className || e.tagName, l: r.left, r: r.right, t: r.top, b: r.bottom, h: r.height }; };
      const link = box(document.querySelector('.starlink')!);
      const others = [...document.querySelectorAll('.legend, .head-row, .brainstats, .nl-top, .goalstatus')].filter(e => (e as HTMLElement).offsetParent).map(box);
      return { link, others, brain: box(document.querySelector('.nl-brain')!) };
    });
    expect(sl.link.h, 'star link height').toBeGreaterThanOrEqual(44);
    expect(sl.link.l >= sl.brain.l && sl.link.r <= sl.brain.r && sl.link.b <= sl.brain.b, 'star link inside the Brain panel').toBe(true);
    for (const o of sl.others) expect(o.l < sl.link.r && sl.link.l < o.r && o.t < sl.link.b && sl.link.t < o.b, `star link overlaps ${o.n}`).toBe(false);
    // Regression (legend + arena): region names in the brain legend must not be stacked on each other, and the goal card must not cover the fly.
    // wait until the camera has applied its goal-card view offset (the fly is framed beside the card), no fixed sleep
    await expect.poll(() => page.evaluate(() => { const n = (window as any).__neuro; return n.fly.camera.view?.enabled === true; }), { timeout: 15_000, message: 'camera view offset applied' }).toBe(true);
    const lay = await page.evaluate(() => {
      const labels = [...document.querySelectorAll('.legend .lg-t')].map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent ?? '', l: r.left, r: r.right, tp: r.top, b: r.bottom }; });
      const card = document.querySelector('.goalstatus')!.getBoundingClientRect();
      const cv = document.getElementById('arena-canvas')!.getBoundingClientRect();
      const n = (window as any).__neuro;
      const p = n.fly.fly.root.position.clone().project(n.fly.camera);
      return { labels, legendNote: !!document.querySelector('.legend .lg-more'), card: { l: card.left, r: card.right, t: card.top, b: card.bottom, h: card.height }, fly: { x: cv.left + (p.x + 1) / 2 * cv.width, y: cv.top + (1 - p.y) / 2 * cv.height, inFront: p.z < 1 }, cv: { h: cv.height } };
    });
    expect(lay.labels.length, 'legend has region labels').toBeGreaterThanOrEqual(6);
    expect(lay.legendNote, 'legend still has the "Cell groups" link').toBe(true);
    for (let i = 0; i < lay.labels.length; i++) for (let j = i + 1; j < lay.labels.length; j++) {
      const a = lay.labels[i], b = lay.labels[j];
      const overlap = a.l < b.r - 1 && b.l < a.r - 1 && a.tp < b.b - 1 && b.tp < a.b - 1;
      expect(overlap, `legend labels "${a.t}" and "${b.t}" overlap`).toBe(false);
    }
    // The whole legend (every row, the model note, the "Cell groups" link) is fully visible inside the Brain panel with no scrolling.
    if (w >= 1280) {
      const lg = await page.evaluate(() => {
        const L = document.querySelector('.legend')!;
        const brain = document.querySelector('.nl-brain')!.getBoundingClientRect();
        const rows = [...L.querySelectorAll('.lg, .lg-note, .lg-more')].map(e => { const r = e.getBoundingClientRect(); return { n: (e.textContent ?? '').trim().slice(0, 24), t: r.top, b: r.bottom, l: r.left, r: r.right, h: r.height }; });
        return { rows, scrolls: L.scrollHeight > L.clientHeight + 1, brain: { t: brain.top, b: brain.bottom, l: brain.left, r: brain.right } };
      });
      expect(lg.scrolls, 'legend needs scrolling').toBe(false);
      expect(lg.rows.length, 'legend rows + note').toBeGreaterThanOrEqual(8);
      for (const r of lg.rows) {
        expect(r.t >= lg.brain.t && r.b <= lg.brain.b && r.l >= lg.brain.l && r.r <= lg.brain.r, `legend row "${r.n}" inside the Brain panel`).toBe(true);
      }
      // no label is cut off, and the projected brain cloud sits right of the legend (the camera frames it in the free area)
      const fit = await page.evaluate(() => {
        const b = (window as any).__neuro.brain;
        const cut = [...document.querySelectorAll('.legend .lg-t')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent);
        const cv = b.canvas.getBoundingClientRect();
        b.camera.updateMatrixWorld(); b.points.updateMatrixWorld();
        const pos = b.points.geometry.getAttribute('position');
        const v = new b.camera.position.constructor();
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
        for (let i = 0; i < pos.count; i += 5) {
          v.fromBufferAttribute(pos, i).applyMatrix4(b.points.matrixWorld).project(b.camera);
          const x = cv.left + (v.x + 1) / 2 * cv.width, y = cv.top + (1 - v.y) / 2 * cv.height;
          minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
        const L = document.querySelector('.legend')!.getBoundingClientRect();
        return { cut, minX, maxX, cvR: cv.right, L: { r: L.right } };
      });
      expect(fit.cut, 'truncated legend labels').toEqual([]);
      expect(fit.minX, 'brain left edge vs legend right edge').toBeGreaterThanOrEqual(fit.L.r - 4);
      expect(fit.maxX, 'brain right edge inside the panel').toBeLessThanOrEqual(fit.cvR + 2);
      for (const r of lg.rows.filter(r => r.h > 0)) expect(r.h, `legend row "${r.n}" height`).toBeGreaterThanOrEqual(24);
    }
    expect(lay.card.h, 'goal card height').toBeLessThanOrEqual(lay.cv.h * 0.7);
    expect(lay.fly.inFront, 'fly is in front of the camera').toBe(true);
    {
      const hit = lay.fly.x >= lay.card.l && lay.fly.x <= lay.card.r && lay.fly.y >= lay.card.t && lay.fly.y <= lay.card.b;
      expect(hit, `goal card covers the fly at ${Math.round(lay.fly.x)},${Math.round(lay.fly.y)}`).toBe(false);
    }

    // Picking still lines up with what is drawn (the view offset changes the projection): a smell placed by a click lands where it was aimed.
    await page.evaluate(() => { const n = (window as any).__neuro; n.api.setRunning(false); n.api.setTool('sugar'); n.world.clearObjects(); });
    await page.waitForTimeout(100);
    const pt = await page.evaluate(() => {
      // aim at a floor point near the fly that is on screen and not under an overlay (card, captions, tool bar)
      const n = (window as any).__neuro;
      const cv = document.getElementById('arena-canvas')!.getBoundingClientRect();
      const f = n.fly.fly.root.position;
      for (const k of [0.5, 0.7, 0.3, 0.9, 0.1, -0.3, -0.6]) for (const [ox, oz] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3]]) {
        const tx = f.x * k + ox, tz = f.z * k + oz;
        if (Math.hypot(tx, tz) > n.world.R - 1) continue;
        const p = f.clone().set(tx, 0, tz).project(n.fly.camera);
        const x = cv.left + (p.x + 1) / 2 * cv.width, y = cv.top + (1 - p.y) / 2 * cv.height;
        if (p.x > -0.95 && p.x < 0.95 && p.y > -0.95 && p.y < 0.95 && document.elementFromPoint(x, y)?.id === 'arena-canvas') return { x, y, fx: tx, fz: tz, on: true };
      }
      return { x: 0, y: 0, fx: 0, fz: 0, on: false };
    });
    expect(pt.on, 'found a free floor point on the canvas').toBe(true);
    await page.mouse.click(pt.x, pt.y);
    const drop = await page.evaluate(() => { const d = (window as any).__neuro.world.drops; return d.length ? { x: d[d.length - 1].x, y: d[d.length - 1].y } : null; });
    expect(drop, 'a click places a drop').not.toBeNull();
    expect(Math.hypot(drop!.x - pt.fx, drop!.y - pt.fz), 'picked point is the aimed point').toBeLessThan(1.5);
  });
}
