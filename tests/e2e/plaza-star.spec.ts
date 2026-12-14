// VS-05 acceptance [PW]: the Molly star is visible from every spawn point (STYLE_LOCK §Plaza "Do"; spec §5.1 "project star position + raycast").
// A geometry test on the built scene, not a pixel test. Spawn points: the server puts a new player on the circle of radius 7 around
// (0, 3) (Room.spawnPoint), at any angle; the test takes every 10 degrees, both as the server places the player and after the client
// has pushed him out of the solids (shared/world.resolveCollision), as the game does on the first step.
// From each of them it tries the chase camera the game allows (distance 7, 10 or 16 m behind the player, pitch -0.35, 0 or 0.35,
// yaw turned to the star or up to 0.7 rad beside it) and passes when, for at least one of them, the star centre projects inside the
// 1280x720 view AND more than half of a 3 x 3 grid of points on the star's face (2.2 m square) is reachable by a ray, against every
// opaque mesh of the scene (glass and other transparent materials do not block). A control block in front of the star must hide it.
import { expect, test } from '@playwright/test';
import { PLAYER, introCamYaw } from '../../shared/config';
import { resolveCollision } from '../../shared/world';
import { startServer } from '../helpers';

test('Molly star is visible from every spawn point', async ({ page }) => {
  test.setTimeout(120_000);
  const spawns: { deg: number; x: number; z: number; pushed: boolean }[] = [];
  for (let deg = 0; deg < 360; deg += 10) {
    const a = (deg * Math.PI) / 180, x = Math.cos(a) * 7, z = Math.sin(a) * 7 + 3;
    spawns.push({ deg, x, z, pushed: false });
    const p = resolveCollision(x, z, PLAYER.radius);
    if (Math.hypot(p.x - x, p.z - z) > 1e-3) spawns.push({ deg, x: p.x, z: p.z, pushed: true });
  }
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.waitForFunction(() => (window as any).__leo);
    await page.fill('#f-name', 'Lev'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
    const r = await page.evaluate(spawns => {
      const l = (window as any).__leo, T = l.THREE, e = l.engine, sc = e.scene, cam = e.camera.clone();
      cam.aspect = 16 / 9; cam.fov = e.baseFov; cam.updateProjectionMatrix();
      sc.updateMatrixWorld(true);
      const star = l.world.labStar, sp = new T.Vector3(); star.getWorldPosition(sp);
      const shown = (o: any) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      const avatars = new Set<any>([l.myAvatar.root]); for (const m of [l.npcs, l.remotes]) m.forEach((v: any) => avatars.add(v.av.root));
      const underAvatar = (o: any) => { for (let p = o; p; p = p.parent) if (avatars.has(p)) return true; return false; };
      const occluders = () => { const list: any[] = []; sc.traverse((o: any) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o !== star && shown(o) && !underAvatar(o) && !(Array.isArray(o.material) ? o.material[0] : o.material)?.transparent) list.push(o); }); return list; };
      let lastHit = '';
      /** share of a 3 x 3 grid on the star face that `from` can see */
      const seen = (from: any, list: any[]) => {
        const toStar = sp.clone().sub(from).normalize(), right = new T.Vector3().crossVectors(toStar, new T.Vector3(0, 1, 0)).normalize(), up = new T.Vector3().crossVectors(right, toStar).normalize();
        let n = 0;
        for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
          const target = sp.clone().addScaledVector(right, i * 0.7).addScaledVector(up, j * 0.7), d = target.clone().sub(from), len = d.length();
          const h = new T.Raycaster(from, d.normalize(), 0, len - 0.05).intersectObjects(list, false)[0];
          if (!h) n++; else lastHit = `${h.object.geometry.type} tris=${(h.object.geometry.index?.count ?? h.object.geometry.attributes.position.count) / 3} at ${h.point.toArray().map((v: number) => v.toFixed(1))}`;
        }
        return n / 9;
      };
      const GROUND = 2.2, HEAD = GROUND + 1.65;
      /** the best chase camera (game: target = head, camera `dist` behind at `pitch`, looking 2 m ahead of the head) for a player at (x, z) */
      const check = (list: any[], x: number, z: number) => {
        let best = { score: -1, dist: 0, pitch: 0, turn: 0, share: 0, inView: false, hit: '' };
        for (const turn of [0, 0.4, -0.4, 0.7, -0.7]) for (const dist of [7, 10, 16]) for (const pitch of [-0.35, 0, 0.35]) {
          const yaw = Math.atan2(sp.x - x, sp.z - z) + turn;
          const cp = Math.cos(pitch), c = new T.Vector3(x - Math.sin(yaw) * cp * dist, HEAD + Math.sin(pitch) * dist, z - Math.cos(yaw) * cp * dist);
          c.y = Math.max(c.y, GROUND + 0.6);
          cam.position.copy(c); cam.lookAt(x + Math.sin(yaw) * 2, HEAD + 0.35, z + Math.cos(yaw) * 2); cam.updateMatrixWorld(true);
          const ndc = sp.clone().project(cam), inView = Math.abs(ndc.x) < 0.95 && Math.abs(ndc.y) < 0.95 && ndc.z < 1;
          lastHit = '';
          const share = inView ? seen(c, list) : 0, score = share + (inView ? 1 : 0);
          if (score > best.score) best = { score, dist, pitch, turn, share, inView, hit: lastHit };
        }
        return best;
      };
      const list = occluders();
      const res = spawns.map((s: any) => ({ deg: s.deg, pushed: s.pushed, ...check(list, s.x, s.z) }));
      // control: an opaque block between the head of a player at 40 degrees and the star must hide it from every camera
      const a = (40 * Math.PI) / 180, sx = Math.cos(a) * 7, sz = Math.sin(a) * 7 + 3;
      const blk = new T.Mesh(new T.BoxGeometry(6, 40, 6), new T.MeshBasicMaterial());
      blk.position.set(sx + (sp.x - sx) * 0.6, 14, sz + (sp.z - sz) * 0.6); sc.add(blk); blk.updateMatrixWorld(true);
      const ctrl = check(occluders(), sx, sz); sc.remove(blk);
      return { n: list.length, res, ctrl, star: sp.toArray(), lastHit };
    }, spawns);
    console.log('STAR', JSON.stringify({ meshes: r.n, star: r.star, spawns: r.res.length, worst: r.res.reduce((m: number, x: any) => Math.min(m, x.share), 1), ctrl: r.ctrl }));
    expect(r.n).toBeGreaterThan(20);
    expect(r.ctrl.share, 'control block must hide the star').toBeLessThan(0.5);
    const bad = r.res.filter((x: any) => !x.inView || x.share <= 0.5);
    expect(bad, `spawns with the star out of view or more than half hidden (last blocker: ${r.lastHit}): ${JSON.stringify(bad)}`).toEqual([]);
  } finally { await srv.stop(); }
});

// 5A (Artur, 2026-12-14): a new player's camera starts facing the Institute and its star. With the first-view camera the game gives a new player
// (me.camDist / me.camPitch = INTRO_CAM, yaw = introCamYaw, no turning by the player) the star centre must project inside the 1280x720 view and more than half of its face must be unoccluded.
// Checked for the real spawn (the live game camera after it settled) and for the spawn circle every 10 degrees (the game's camera maths).
test('a new player sees the Molly star at spawn with the default camera, without turning', async ({ page }) => {
  test.setTimeout(120_000);
  const spawns: { deg: number; x: number; z: number }[] = [];
  for (let deg = 0; deg < 360; deg += 10) {
    const a = (deg * Math.PI) / 180, x = Math.cos(a) * 7, z = Math.sin(a) * 7 + 3, p = resolveCollision(x, z, PLAYER.radius);
    spawns.push({ deg, x: p.x, z: p.z });
  }
  const yaws = spawns.map(s => introCamYaw(s.x, s.z));
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } });
    await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await page.waitForFunction(() => (window as any).__leo);
    await page.fill('#f-name', 'Sam'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
    await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
    await page.evaluate(() => (window as any).__ui.set({ intro: -1, tutorial: -1 }));
    await page.waitForTimeout(2500); // the follow camera settles behind the player
    const r = await page.evaluate(({ spawns, yaws }) => {
      const l = (window as any).__leo, T = l.THREE, e = l.engine, sc = e.scene, me = l.me, star = l.world.labStar, sp = new T.Vector3();
      const cam = e.camera.clone(); cam.aspect = 16 / 9; cam.fov = e.baseFov; cam.updateProjectionMatrix();
      sc.updateMatrixWorld(true); star.getWorldPosition(sp);
      const shown = (o: any) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
      const avatars = new Set<any>([l.myAvatar.root]); for (const m of [l.npcs, l.remotes]) m.forEach((v: any) => avatars.add(v.av.root));
      const underAvatar = (o: any) => { for (let p = o; p; p = p.parent) if (avatars.has(p)) return true; return false; };
      const list: any[] = []; sc.traverse((o: any) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o !== star && shown(o) && !underAvatar(o) && !(Array.isArray(o.material) ? o.material[0] : o.material)?.transparent) list.push(o); });
      const seen = (from: any) => {
        const toStar = sp.clone().sub(from).normalize(), right = new T.Vector3().crossVectors(toStar, new T.Vector3(0, 1, 0)).normalize(), up = new T.Vector3().crossVectors(right, toStar).normalize();
        let n = 0;
        for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) {
          const d = sp.clone().addScaledVector(right, i * 0.7).addScaledVector(up, j * 0.7).sub(from), len = d.length();
          if (!new T.Raycaster(from, d.normalize(), 0, len - 0.05).intersectObjects(list, false)[0]) n++;
        }
        return n / 9;
      };
      const eval1 = (c: any) => { const ndc = sp.clone().project(c); return { inView: Math.abs(ndc.x) < 0.95 && Math.abs(ndc.y) < 0.95 && ndc.z < 1, ndc: [ndc.x, ndc.y], share: seen(c.position) }; };
      // the live camera: the game's own position and orientation, 16:9
      cam.position.copy(e.camera.position); cam.quaternion.copy(e.camera.quaternion); cam.updateMatrixWorld(true);
      const live = { ...eval1(cam), yaw: me.camYaw, dist: me.camDist, pitch: me.camPitch };
      // the spawn circle: the game's camera maths with the default distance / pitch and the intro yaw
      const GROUND = 2.2, HEAD = GROUND + 1.65;
      const ring = spawns.map((s: any, i: number) => {
        const yaw = yaws[i], cp = Math.cos(me.camPitch);
        cam.position.set(s.x - Math.sin(yaw) * cp * me.camDist, Math.max(HEAD + Math.sin(me.camPitch) * me.camDist, GROUND + 0.6), s.z - Math.cos(yaw) * cp * me.camDist);
        cam.lookAt(s.x + Math.sin(yaw) * 2, HEAD + 0.35, s.z + Math.cos(yaw) * 2); cam.updateMatrixWorld(true);
        return { deg: s.deg, ...eval1(cam) };
      });
      return { live, ring };
    }, { spawns, yaws });
    console.log('STAR-SPAWN', JSON.stringify(r.live));
    expect(r.live.inView, `live camera: star outside the view ${JSON.stringify(r.live)}`).toBe(true);
    expect(r.live.share, 'live camera: star more than half hidden').toBeGreaterThan(0.5);
    const bad = r.ring.filter((x: any) => !x.inView || x.share <= 0.5);
    expect(bad, `spawn-circle cameras with the star out of view or more than half hidden: ${JSON.stringify(bad)}`).toEqual([]);
  } finally { await srv.stop(); }
});
