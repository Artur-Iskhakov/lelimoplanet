// VS-06 Molly Institute exterior: the E prompt at the entrance (always) and shots + renderer.info (LEO_SHOTS=1).
//   LEO_SHOTS=1 npx playwright test tests/e2e/institute-exterior.spec.ts --trace off
import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../helpers';

test.use({ viewport: { width: 1280, height: 720 }, launchOptions: { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } });
const OUT = '/tmp/claude-0/-home-user-lelimoplanet/03f72faa-5f30-537f-a973-40948d4e10be/scratchpad/vs06';

async function enter(page: Page, port: number, preset = 'low') {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(p => { try { localStorage.setItem('leo.preset', p); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; }, preset);
  await page.goto(`http://127.0.0.1:${port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 90_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
}
const at = (page: Page, x: number, z: number) => page.waitForFunction(([x, z]) => { (window as any).__steps = 2; const me = (window as any).__leo.me; return Math.hypot(me.x - x, me.z - z) < 1; }, [x, z], { polling: 300, timeout: 30_000 });

test('E prompt shows at the Institute entrance and not behind the building', async ({ page }) => {
  test.setTimeout(150_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await enter(page, srv.port);
    await srv.admin('tp Lev -3.9 1.9');
    await at(page, -3.9, 1.9);
    await expect(page.locator('#prompt')).toContainText('MOLLY INSTITUTE', { timeout: 20_000 });
    await expect(page.locator('#prompt')).not.toHaveClass(/hidden/);
    await srv.admin('tp Lev -16 10');
    await at(page, -16, 10);
    await expect(page.locator('#prompt')).toHaveClass(/hidden/, { timeout: 20_000 });
  } finally { await srv.stop(); }
});

const SHOTS: { name: string; phase: number; cam: number[]; preset?: string }[] = [
  { name: 'plaza-noon', phase: 0.25, cam: [7, 5.6, 3, -9, 4.4, 5] },
  { name: 'plaza-sunset', phase: 0.46, cam: [8, 7.5, 21, -8, 4.2, 3] },
  { name: 'plaza-night', phase: 0.75, cam: [7, 5.6, 3, -9, 4.4, 5] },
  { name: 'entrance-closeup', phase: 0.36, cam: [-1.2, 3.9, 6.2, -4.6, 4.2, 2.6] },
  { name: 'back-three-quarter', phase: 0.4, cam: [-17, 6.5, 14, -9, 5, 4] },
];
for (const s of SHOTS) {
  test(`shot ${s.name}`, async ({ page }) => {
    test.skip(!process.env.LEO_SHOTS, 'shots only');
    test.setTimeout(240_000);
    fs.mkdirSync(OUT, { recursive: true });
    const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: String(s.phase), LEO_SIEGE_FIRST: '99999' });
    try {
      await enter(page, srv.port, 'medium');
      await page.evaluate(() => { (window as any).__steps = 6; });
      await page.waitForFunction(() => (window as any).__steps === 0, null, { polling: 300 });
      const r = await page.evaluate(c => {
        const w = window as any, l = w.__leo, e = l.engine;
        e.camera.position.set(c[0], c[1], c[2]); e.camera.lookAt(c[3], c[4], c[5]); e.camera.updateMatrixWorld();
        for (const m of [l.npcs, l.remotes]) m.forEach((v: any) => { v.av.root.visible = false; });
        e.scene.traverse((o: any) => { if (o.isInstancedMesh && Array.isArray(o.material) && o.material.length === 3) o.visible = false; });
        for (const id of ['hud', 'toasts', 'tutorial', 'hint', 'prompt']) { const el = document.getElementById(id); if (el) el.style.visibility = 'hidden'; }
        e.renderer.info.autoReset = false; e.renderer.info.reset(); e.render(0);
        const i = e.renderer.info;
        return { url: e.renderer.domElement.toDataURL('image/png'), calls: i.render.calls, tris: i.render.triangles };
      }, s.cam);
      fs.writeFileSync(path.join(OUT, `${s.name}-v2.png`), Buffer.from(r.url.split(',')[1], 'base64'));
      console.log('INFO', s.name, r.calls, r.tris);
    } finally { await srv.stop(); }
  });
}
