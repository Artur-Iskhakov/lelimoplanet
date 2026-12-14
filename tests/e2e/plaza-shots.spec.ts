// VS-05 review shots (dev tool, runs only with LEO_SHOTS=<output dir>): the plaza at noon / sunset / night from the canonical
// camera, three spawn views, and 64 px black-on-white silhouettes of the pylon, landing pod and Levi Shop (STYLE_LOCK §Plaza).
// Same determinism as golden.spec.ts. It never compares anything, so it needs no baseline.
import fs from 'node:fs';
import { test, type Page } from '@playwright/test';
import { startServer, type TestServer } from '../helpers';

const OUT = process.env.LEO_SHOTS;
const PHASES = { noon: 0.25, sunset: 0.46, night: 0.75 } as const;

function determinism() {
  let s = 0x1eed;
  Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  let n = 0;
  const w = window as any;
  const real = performance.now.bind(performance), fake = () => 1000 + n * 16.667;
  w.__fakeClock = true;
  performance.now = () => (w.__fakeClock ? fake() : real());
  window.requestAnimationFrame = cb => window.setTimeout(() => { if (w.__steps > 0) { n++; s = 0x1eed + n * 7919; } cb(fake()); }, 4);
  w.__pause = true; w.__steps = 0;
  try { localStorage.setItem('leo.preset', 'medium'); localStorage.setItem('leo.seen.Lev', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ }
}

async function enter(page: Page, srv: TestServer) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(determinism);
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
  await srv.admin('tp Lev 0 0');
  await page.evaluate(async () => { const w = window as any; w.__steps = 8; while (w.__steps > 0) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 1500)); });
}

/** cams: [x, y, z, lookX, lookY, lookZ][]; returns one PNG data URL per camera (coins, NPCs and other players hidden as in the goldens). */
async function frames(page: Page, cams: number[][]): Promise<{ url: string; calls: number; tris: number }[]> {
  return page.evaluate(async cams => {
    const w = window as any, l = w.__leo, e = l.engine;
    w.__steps = 4;
    while (w.__steps > 0) await new Promise(r => setTimeout(r, 100));
    await new Promise(r => setTimeout(r, 1500));
    e.scene.traverse((o: any) => { if (o.isInstancedMesh && Array.isArray(o.material) && o.material.length === 3) o.visible = false; });
    for (const m of [l.npcs, l.remotes]) m.forEach((v: any) => { v.av.root.visible = false; });
    l.myAvatar.root.visible = false;
    const out: { url: string; calls: number; tris: number }[] = [];
    for (const k of cams) {
      e.camera.position.set(k[0], k[1], k[2]); e.camera.lookAt(k[3], k[4], k[5]); e.camera.updateMatrixWorld();
      const info = e.renderer.info; info.autoReset = false; info.reset();
      e.render(0);
      out.push({ url: e.renderer.domElement.toDataURL('image/png'), calls: info.render.calls, tris: info.render.triangles });
    }
    return out;
  }, cams);
}

const save = (name: string, url: string) => fs.writeFileSync(`${OUT}/${name}.png`, Buffer.from(url.split(',')[1], 'base64'));

for (const [name, phase] of Object.entries(PHASES)) {
  test(`shots ${name}`, async ({ page }) => {
    test.skip(!OUT, 'set LEO_SHOTS=<dir>');
    test.setTimeout(240_000);
    fs.mkdirSync(OUT!, { recursive: true });
    const srv = await startServer({ LEO_NO_BOTS: '1', LEO_FREEZE_PHASE: String(phase), LEO_SIEGE_FIRST: '99999' });
    try {
      await page.setViewportSize({ width: 1280, height: 720 });
      await enter(page, srv);
      const top = 2.23;
      // three spawn views: spawn points lie on a circle of radius 7 around (0, 3); the camera stands 4 m behind the player (seen from the
      // Molly star) and 2.4 m up, and looks at the star, so the shot shows what hides it (nothing, if VS-05 is right)
      const spawn = (deg: number) => {
        const a = (deg * Math.PI) / 180, sx = Math.cos(a) * 7, sz = Math.sin(a) * 7 + 3;
        const tx = -10, tz = 5, d = Math.hypot(tx - sx, tz - sz), ux = (tx - sx) / d, uz = (tz - sz) / d;
        return [sx - ux * 4, top + 2.4, sz - uz * 4, tx, top + 12.5, tz];
      };
      const cams = [[14, 7, 20, 0, 3, 0], spawn(20), spawn(150), spawn(260), [9, 4.6, 33, 0, 2.6, 16]]; // last: from outside the safe-zone ring, bollards in view
      const urls = await frames(page, cams);
      save(`plaza-${name}`, urls[0].url);
      if (name === 'noon') ['spawn-A', 'spawn-B', 'spawn-C'].forEach((n, i) => save(n, urls[i + 1].url));
      else ['spawn-A', 'spawn-B', 'spawn-C'].forEach((n, i) => save(`${n}-${name}`, urls[i + 1].url));
      save(`bollards-${name}`, urls[4].url);
      fs.writeFileSync(`${OUT}/counts-${name}.json`, JSON.stringify(urls.map(u => ({ calls: u.calls, tris: u.tris }))));
      // the Molly star at 64 px (a render of the scene at 64 x 64, framed on the star)
      save(`star64-${name}`, await page.evaluate(() => {
        const l = (window as any).__leo, e = l.engine, r = e.renderer, cam = e.camera, T = l.THREE, sp = new T.Vector3(); l.world.labStar.getWorldPosition(sp);
        const keep = { pos: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, asp: cam.aspect, pr: r.getPixelRatio(), size: r.getSize(new T.Vector2()) };
        cam.position.set(sp.x + 14, sp.y - 6, sp.z + 14); cam.fov = 12; cam.aspect = 1; cam.lookAt(sp); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        r.setPixelRatio(1); r.setSize(64, 64, false); e.render(0);
        const url = r.domElement.toDataURL('image/png');
        r.setPixelRatio(keep.pr); r.setSize(keep.size.x, keep.size.y, false); cam.position.copy(keep.pos); cam.quaternion.copy(keep.q); cam.fov = keep.fov; cam.aspect = keep.asp; cam.updateProjectionMatrix();
        return url;
      }));
      if (name === 'noon') {
        // silhouettes: black on white, 64 px; the part is cut out of the scene with a box of clipping planes (floor excluded)
        const parts: Record<string, { box: number[] }> = {
          pylon: { box: [-1.5, 2.35, -1.5, 1.5, 6.4, 1.5] },
          pod: { box: [8.6, 2.35, 6.2, 13.6, 8, 11.8] },
          shop: { box: [-6, 2.35, -15, 6, 12, -3] },
        };
        const shots = await page.evaluate(async parts => {
          const w = window as any, l = w.__leo, e = l.engine, r = e.renderer, sc = e.scene, cam = e.camera, T = l.THREE;
          // a pylon: the first one that is built (angle 0.2 + k * 45 degrees, skipped near the shop, pod and portal)
          const pyl = (() => { for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + 0.2, x = Math.cos(a) * 14.4, z = Math.sin(a) * 14.4; if (Math.hypot(x, z + 9) >= 6 && Math.hypot(x - 11, z - 9) >= 3 && Math.hypot(x - 7.5, z + 11) >= 3) return { x, z }; } return { x: 0, z: 0 }; })();
          const out: Record<string, string> = {};
          const black = new T.MeshBasicMaterial({ color: 0x000000 });
          const saved = { bg: sc.background, fog: sc.fog, env: sc.environment, tm: r.toneMapping, pr: r.getPixelRatio(), size: r.getSize(new T.Vector2()), clear: r.getClearColor(new T.Color()).getHex(), ca: r.getClearAlpha() };
          const savedCam = { pos: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov, asp: cam.aspect };
          for (const [name, p] of Object.entries(parts) as [string, { box: number[] }][]) {
            let [x0, y0, z0, x1, y1, z1] = p.box;
            if (name === 'pylon') { x0 += pyl.x; x1 += pyl.x; z0 += pyl.z; z1 += pyl.z; }
            const planes = [[1, 0, 0, -x0], [-1, 0, 0, x1], [0, 1, 0, -y0], [0, -1, 0, y1], [0, 0, 1, -z0], [0, 0, -1, z1]].map(([a, b, c, d]) => new T.Plane(new T.Vector3(a, b, c), d));
            const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, cy = (y0 + y1) / 2, rad = Math.hypot(x1 - x0, y1 - y0, z1 - z0) * 0.5;
            cam.fov = 16; cam.aspect = 1;
            const dist = (rad * 1.05) / Math.tan((cam.fov * Math.PI) / 360);
            const n = Math.hypot(0.62, 0.28, 0.73);
            cam.position.set(cx + (0.62 / n) * dist, cy + (0.28 / n) * dist, cz + (0.73 / n) * dist); cam.lookAt(cx, cy, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
            sc.background = null; sc.fog = null; sc.environment = null; sc.overrideMaterial = black; r.toneMapping = 0; r.clippingPlanes = planes;
            r.setClearColor(0xffffff, 1); r.setPixelRatio(1); r.setSize(64, 64, false);
            r.render(sc, cam);
            out[name] = r.domElement.toDataURL('image/png');
            r.clippingPlanes = []; sc.overrideMaterial = null;
          }
          r.setPixelRatio(saved.pr); r.setSize(saved.size.x, saved.size.y, false); r.setClearColor(saved.clear, saved.ca); r.toneMapping = saved.tm;
          sc.background = saved.bg; sc.fog = saved.fog; sc.environment = saved.env;
          cam.position.copy(savedCam.pos); cam.quaternion.copy(savedCam.q); cam.fov = savedCam.fov; cam.aspect = savedCam.asp; cam.updateProjectionMatrix();
          return out;
        }, parts);
        for (const [k, v] of Object.entries(shots)) save(`sil-${k}`, v);
      }
    } finally { await srv.stop(); }
  });
}
