// 🎬 Client leak check (LEO_SOAK=1): a browser plays through a sped-up siege while a teammate pings and builds/demolishes
// next to it; build mode goes on and off. GPU memory (geometries, textures) and scene objects must not keep growing.
import { expect, test } from '@playwright/test';
import { Client, sleep, startServer } from '../helpers';

test.skip(!process.env.LEO_SOAK, 'set LEO_SOAK=1');
test.use({ viewport: { width: 480, height: 270 } });

test('no leaks in a siege with pings, construction and build mode', async ({ page }) => {
  test.setTimeout(420_000);
  const srv = await startServer({ LEO_FREEZE_PHASE: '0.3', LEO_SIEGE_FAST: '1', LEO_SIEGE_FIRST: '99999', LEO_BUILD_RATE: '1000', LEO_FIRST_METEOR: '15' });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  // a teammate builds a base (6+ buildings → a siege can start) next to Lev
  const mate = await Client.open(srv.port, { 'cf-connecting-ip': '10.91.0.2' }); await mate.join('Mate');
  await srv.admin('give Mate 5000'); await srv.admin('tp Lev 34 12');
  const spots: [string, number, number][] = [['turret', 36, 18], ['turret', 50, 26], ['wall', 36, 30], ['wall', 38.5, 30], ['wall', 41, 30], ['lamp', 46, 28], ['habitat', 52, 20]];
  for (const [m, x, z] of spots) { await mate.walkTo(x - 3, z, 1.2, 30); await mate.act(() => mate.send({ t: 'build', m, x, z, rot: 0 }), r => (r.t === 'mods' && r.add?.length === 1) || r.t === 'err', 4000).catch(() => null); }
  const probe = () => page.evaluate(() => {
    const l = (window as any).__leo, r = l.engine.renderer; let objs = 0; l.engine.scene.traverse(() => { objs++; });
    return { geo: r.info.memory.geometries, tex: r.info.memory.textures, objs, heap: Math.round(((performance as any).memory?.usedJSHeapSize ?? 0) / 1e6) };
  });
  await sleep(3000);
  const loop = async (rounds: number) => {
    for (let i = 0; i < rounds; i++) {
      await mate.walkTo(42 + (i % 3), 16, 1.2, 30);
      const b = await mate.act(() => mate.send({ t: 'build', m: 'wall', x: 44, z: 14 + (i % 2) * 3, rot: 0 }), r => (r.t === 'mods' && r.add?.length === 1) || r.t === 'err', 4000).catch(() => null);
      mate.send({ t: 'ping', x: 40 + i % 5, z: 20 });
      await page.evaluate(on => { const l = (window as any).__leo; l.base.setActive(on); }, i % 2 === 0);
      await sleep(1600);
      if (b?.t === 'mods') mate.send({ t: 'demolish', id: b.add[0][0] });
      await sleep(400);
    }
  };
  await loop(6); // warm-up: every kind of effect has been made once
  const a = await probe();
  console.log(await srv.admin('siege'));
  await loop(25);
  await page.evaluate(() => { (window as any).__leo.base.setActive(false); });
  await sleep(4000);
  const b = await probe();
  console.log('CLIENT SOAK', JSON.stringify({ before: a, after: b }));
  expect(b.geo - a.geo).toBeLessThan(40);
  expect(b.tex - a.tex).toBeLessThan(10);
  expect(b.objs - a.objs).toBeLessThan(200);
  mate.close(); await srv.stop();
});
