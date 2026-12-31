// First hour, lane B (B4): no two HUD boxes overlap at 1280×720 and 1024×640 in the tutorial, a mission radio, the boss,
// a siege, build mode and Molly's call. Plus the new parts in a real page: hit arrow, Peaceful card, Battle question, stage banner, ship card.
// The server side of the contract is faked: the page's WebSocket gets extra messages.
import { expect, test, type Page } from '@playwright/test';
import { startServer } from '../helpers';

const BOXES = ['.wallet', '.hud-stars', '#h-hearts', '#h-status', '#h-super', '#h-fuel', '.mapwrap', '#h-siege', '#h-shield', '#h-ready', '#h-mission', '#h-team', '#radio', '#bossbar', '#prompt', '#bcard', '#toasts .toast', '#abilities', '#palette', '#chatlog > div', '#tutorial', '#hintcard', '.callcard', '.petdock', '.objpill', '#offer', '.siegeres', '#askcard', '.stagebanner', '#shipcard', '#why-plaza'];

/** Pairs of visible HUD boxes that cover each other (a box clipped by its parent counts only where it is drawn). */
const overlaps = (page: Page) => page.evaluate(sels => {
  type R = { left: number; top: number; right: number; bottom: number };
  const vis = (el: Element): R | null => {
    for (let e: Element | null = el; e; e = e.parentElement) { const c = getComputedStyle(e); if (c.visibility === 'hidden' || +c.opacity < 0.05 || c.display === 'none') return null; }
    const r = el.getBoundingClientRect(); let q: R = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
    for (let e = el.parentElement; e; e = e.parentElement) if (getComputedStyle(e).overflow === 'hidden') { const c = e.getBoundingClientRect(); q = { left: Math.max(q.left, c.left), top: Math.max(q.top, c.top), right: Math.min(q.right, c.right), bottom: Math.min(q.bottom, c.bottom) }; }
    return q.right - q.left < 2 || q.bottom - q.top < 2 ? null : q;
  };
  const list: { s: string; el: Element; r: R }[] = [];
  for (const s of sels) document.querySelectorAll(s).forEach(el => { const r = vis(el); if (r) list.push({ s, el, r }); });
  const out: string[] = [];
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 1 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 1) out.push(`${a.s} x ${b.s}`);
  }
  return out;
}, BOXES);
const shown = (page: Page, sel: string) => page.evaluate(s => [...document.querySelectorAll(s)].some(el => el.getBoundingClientRect().height > 0), sel);

async function enter(page: Page, port: number, name: string) {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.addInitScript(() => {
    try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.news', '9999'); } catch { /* */ }
    const W = window as any, O = window.WebSocket; W.__fake = { bots: [], you: null, ws: null, last: null };
    // the game's socket: snapshots can carry extra monsters, `you` can carry extra fields, and tests can send any server message
    W.WebSocket = class extends O {
      fn: ((e: { data: string }) => void) | null = null;
      constructor(url: string | URL, p?: string | string[]) { super(url, p); W.__fake.ws = this; }
      set onmessage(fn: any) {
        this.fn = fn;
        super.onmessage = (e: MessageEvent) => {
          let d = e.data;
          try {
            const m = JSON.parse(d);
            if (m.t === 'snap' && W.__fake.bots.length) { m.b.push(...W.__fake.bots); d = JSON.stringify(m); }
            if (m.t === 'you' || m.t === 'welcome') { W.__fake.last = JSON.parse(JSON.stringify(m.you)); if (W.__fake.you) { Object.assign(m.you, W.__fake.you); d = JSON.stringify(m); } }
          } catch { /* not JSON */ }
          fn({ data: d });
        };
      }
      get onmessage() { return this.fn; }
    };
    W.__srv = (m: unknown) => W.__fake.ws.fn({ data: JSON.stringify(m) });
    W.__you = (patch: object | null) => { W.__fake.you = patch; W.__srv({ t: 'you', you: { ...JSON.parse(JSON.stringify(W.__fake.last)), ...(patch ?? {}) } }); };
  });
  await page.goto(`http://127.0.0.1:${port}/?test=1#pass=test`);
  await page.waitForFunction(() => (window as any).__leo);
  if (!process.env.LEO_SHOTS) await page.evaluate(() => { (window as any).__leo.engine.renderer.render = () => {}; }); // the test needs no picture
  await page.fill('#f-name', name); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await expect(page.locator('#hud')).toBeVisible({ timeout: 30_000 });
  await page.evaluate(() => { (window as any).__ui.set({ intro: -1 }); });
  // the first step: the wide first view ends and the tutorial card may show
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', bubbles: true })));
  await page.waitForFunction(() => !document.body.classList.contains('intro-cam'), null, { timeout: 30_000 });
  await page.evaluate(() => window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyW', bubbles: true })));
}
const key = (page: Page, code: string) => page.evaluate(c => { window.dispatchEvent(new KeyboardEvent('keydown', { code: c, bubbles: true })); }, code);
const srv = (page: Page, m: object) => page.evaluate(x => (window as any).__srv(x), m);
const RADIO = { t: 'radio', title: 'FIRST STEPS', text: 'Scout, we need Levi Coins to start the colony. They lie around the landing site. Pick up ten of them!', goal: 'Collect 10 Levi Coins', done: 'Mission complete: +20 LEVI' };
const OLD = { arts: { superzap: 2, freezeray: 1, cloak: 1, hoverboard: 1, rover: 1, teleport: 1, jetpack: 1 }, team: { title: 'Coin rush', goal: 'Collect 60 coins together', prog: 12, count: 60, reward: 20, secsLeft: 300 }, mission: { n: 12, story: 30, title: 'First Breath', goal: 'Build a powered Oxygen Generator', prog: 0, count: 1, reward: 40, ev: 'kill_any' } };

for (const [w, h] of [[1280, 720], [1024, 640]]) test(`no HUD box covers another at ${w}×${h}`, async ({ page }) => {
  test.setTimeout(240_000);
  const server = await startServer({ LEO_FREEZE_PHASE: '0.3' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.setViewportSize({ width: w, height: h });
  await enter(page, server.port, `Box${w}`);
  const clean = async (what: string, need: string[]) => {
    for (const s of need) await expect.poll(() => shown(page, s), { message: `${what}: ${s} is on the screen`, timeout: 20_000 }).toBe(true);
    await expect.poll(() => overlaps(page), { message: what, timeout: 20_000 }).toEqual([]);
  };
  const chat = () => page.evaluate(() => { for (let i = 0; i < 4; i++) (window as any).__srv({ t: 'sys', text: `Levi found a treasure chest in the Crystal Forest! ${i}` }); });

  // tutorial, with the first radio, chat lines and a toast
  await page.evaluate(() => (window as any).__ui.set({ tutorial: 3 }));
  await srv(page, RADIO); await chat(); await srv(page, { t: 'err', msg: 'You need 20 more coins for that.' });
  await clean('first radio', ['#radio', '#toasts .toast']);
  expect(await shown(page, '#tutorial'), 'one voice at a time').toBe(false);
  await page.evaluate(() => document.getElementById('radio')!.classList.add('hidden')); await chat();
  await clean('tutorial', ['#tutorial']);
  expect(await shown(page, '#h-mission'), 'one goal: the mission waits for the tutorial').toBe(false);
  // nothing that talks covers the middle of the picture
  expect(await page.evaluate(() => document.getElementById('tutorial')!.getBoundingClientRect().right)).toBeLessThan(w * 0.34);
  // a mission radio for a player with the whole HUD: the team quest and Molly's hint wait behind it
  await page.evaluate(y => { const W = window as any; W.__ui.set({ tutorial: -1 }); W.__you(y); W.__ui.set({ hint: { id: 'x', text: 'Your hearts are low! Run to the plaza in the middle. It is a safe zone.' } }); }, OLD);
  await srv(page, RADIO);
  await clean('mission radio', ['#radio', '#h-ready', '#h-mission']);
  expect(await shown(page, '#hintcard')).toBe(false); expect(await shown(page, '#h-team')).toBe(false);
  await page.evaluate(() => document.getElementById('radio')!.classList.add('hidden'));
  await clean('after the radio', ['#hintcard']);
  // the colony plan is one line until the mission is about the colony
  const plan = () => page.evaluate(() => document.getElementById('h-ready')!.offsetHeight);
  const patch = (ev: string) => page.evaluate(([y, e]) => { const o = y as any; (window as any).__you({ ...o, mission: { ...o.mission, ev: e } }); }, [OLD, ev] as const);
  await patch('chest'); await expect.poll(plan).toBeLessThan(70);
  await patch('build_oxygen'); await expect.poll(plan).toBeGreaterThan(90);
  // the boss is near: its bar joins the stack
  await page.evaluate(() => { const W = window as any, m = W.__leo.me; W.__fake.bots = [[99001, 6, m.x + 25, m.y, m.z + 25, 0, 240, 270, 1, 0, 0, 0]]; });
  await srv(page, RADIO);
  await clean('boss', ['#bossbar', '#radio']);
  await page.evaluate(() => { const W = window as any, m = W.__leo.me; W.__fake.bots = [[99001, 6, m.x + 95, m.y, m.z, 0, 240, 270, 1, 0, 0, 0]]; });
  await expect.poll(() => shown(page, '#bossbar'), { message: 'the boss is over 90 m away: no bar' }).toBe(false);
  await page.evaluate(() => { (window as any).__fake.bots = []; (window as any).__ui.set({ hint: null }); });
  // a siege with the meteor shield fund, the radio and chat
  await page.evaluate(() => { const W = window as any, m = W.__leo.me; W.__srv({ t: 'siege', state: 'on', team: 'free', tag: 'FREE', x: m.x + 20, z: m.z, secsLeft: 95, wave: 1, waves: 3, left: 5, broken: 1, next: { x: m.x + 60, z: m.z + 30, secs: 40, mites: 4, brutes: 2, queen: true, early: 15 } }); W.__srv({ t: 'shield', state: 'open', secsLeft: 120, fund: 20, target: 100, givers: 2, mine: 5 }); });
  await srv(page, RADIO); await chat();
  await clean('siege', ['#h-siege', '#h-shield', '#radio']);
  // Molly's call, with the E prompt of the shop and a trade offer
  await page.evaluate(() => { const W = window as any; W.__srv({ t: 'tp', x: 0, y: W.__leo.me.y, z: -5 }); W.__srv({ t: 'call', id: 7, title: 'The pump is too weak', text: 'Scout, my Water Pump gives only half of the water. Can you help me find out why? It takes one minute.' }); W.__srv({ t: 'offer', oid: 1, from: 'Levi', id: 'cloak', level: 2, price: 50 }); });
  await clean("Molly's call", ['.callcard', '#prompt', '#offer']);
  // build mode
  await page.evaluate(() => { const W = window as any; W.__ui.set({ call: null }); document.getElementById('offer')!.classList.add('hidden'); W.__srv({ t: 'siege', state: 'won', team: 'free', tag: 'FREE', x: 0, z: 0 }); });
  await key(page, 'KeyC'); await srv(page, RADIO);
  await clean('build mode', ['#palette', '#radio', '#prompt']);
  expect(errors).toEqual([]);
  await server.stop();
});

test('hit arrow, Peaceful mode, the Battle question, the stage banner and the Colony Ship card', async ({ page }) => {
  test.setTimeout(240_000);
  const server = await startServer({ LEO_FREEZE_PHASE: '0.3' });
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  const sent: any[] = []; page.on('websocket', ws => ws.on('framesent', f => { try { sent.push(JSON.parse(String(f.payload))); } catch { /* */ } }));
  await page.setViewportSize({ width: 1024, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' }); // Calm lights: everything still shows, nothing moves
  await enter(page, server.port, 'Peace');
  await page.evaluate(() => (window as any).__ui.set({ tutorial: -1 }));
  const ask = () => page.evaluate(() => { const el = document.getElementById('askcard'); return el && !el.classList.contains('hidden') ? el.dataset.ask + ': ' + el.querySelector('.q span:last-child')!.textContent : null; });

  // B1: hit from a place -> a red arc, also in Calm lights; a monster winding up behind the camera -> one chevron; none in Peaceful mode
  await page.evaluate(() => { const W = window as any, m = W.__leo.me, f = [Math.sin(m.camYaw), Math.cos(m.camYaw)]; m.camDist = 3; W.__fake.bots = [[99002, 0, m.x - f[0] * 8, m.y, m.z - f[1] * 8, 0, 3, 3, 1, 0, 1, 0]]; W.__srv({ t: 'kb', vx: 0, vy: 0, vz: 0, from: [m.x - f[0] * 6, m.z - f[1] * 6] }); });
  expect(await page.locator('.hitarc:not(.hidden)').count()).toBe(1);
  expect(await page.evaluate(() => getComputedStyle(document.querySelector('.hitarc:not(.hidden) svg')!).animationName)).toBe('none');
  await expect.poll(() => page.locator('.threat:not(.hidden)').count()).toBe(1);
  await expect.poll(() => page.locator('.hitarc:not(.hidden)').count(), { message: 'the arc goes after 1.5 s', timeout: 15_000 }).toBe(0);
  await page.evaluate(() => (window as any).__srv({ t: 'kb', vx: 0, vy: 0, vz: 0 })); // lava: no attacker, no arc
  expect(await page.locator('.hitarc:not(.hidden)').count()).toBe(0);
  // B8: a heart comes back
  await page.evaluate(() => { const W = window as any; W.__you({ hearts: 2 }); W.__you({ hearts: 3 }); });
  expect(await page.locator('#h-hearts i.heal').count()).toBe(1);
  // B2: my bag takes the marker, and hides while I am down
  await page.evaluate(() => { const W = window as any, m = W.__leo.me; W.__you({ hearts: 3, bag: { x: m.x + 30, z: m.z + 5, value: 17 } }); });
  await expect.poll(() => page.evaluate(() => (window as any).__leo.objective.target?.label)).toBe('Your coins (17)');
  await expect(page.locator('.objpill')).toContainText('Your coins (17)');
  // B5: the first knock-out of the visit -> one card at the respawn, Y turns Peaceful mode on
  await page.evaluate(() => { const W = window as any; W.__fake.bots = []; W.__you({ life: 1, hearts: 0, lifeUntil: 9, bag: W.__fake.you.bag }); });
  await expect.poll(() => page.evaluate(() => (window as any).__leo.objective.target?.kind)).not.toBe('bag');
  expect(await ask()).toBeNull();
  await page.evaluate(() => { const W = window as any; W.__you({ life: 0 }); });
  expect(await ask()).toBe('peace: Too many monsters? Turn on Peaceful mode');
  await key(page, 'KeyY');
  expect(await ask()).toBeNull();
  await expect.poll(() => sent.filter(m => m.t === 'peace')).toEqual([{ t: 'peace', on: true }]);
  await page.evaluate(() => (window as any).__you({ peace: true }));
  await expect(page.locator('#h-hearts .leaf')).toBeVisible();
  await expect(page.locator('#m-peace')).toHaveAttribute('aria-checked', 'true');
  expect(await page.locator('.threat:not(.hidden)').count()).toBe(0);
  await page.evaluate(() => { const W = window as any; W.__you({ peace: true, life: 1 }); W.__you({ peace: true, life: 0 }); });
  expect(await ask(), 'once per visit').toBeNull();
  // B6: B asks first; N sends nothing, Y sends it; off needs no question; in Peaceful mode B only explains
  await key(page, 'KeyB'); expect(await ask()).toBeNull();
  await page.evaluate(() => (window as any).__you({ peace: false }));
  await key(page, 'KeyB'); expect(await ask()).toBe('battle: Other players can zap you. Turn on Battle Mode?');
  await key(page, 'KeyN'); expect(await ask()).toBeNull();
  await key(page, 'KeyB'); await key(page, 'KeyY');
  await expect.poll(() => sent.filter(m => m.t === 'battle')).toEqual([{ t: 'battle', on: true }]);
  await page.evaluate(() => (window as any).__you({ battle: true }));
  await key(page, 'KeyB'); expect(await ask()).toBeNull();
  await expect.poll(() => sent.filter(m => m.t === 'battle')).toEqual([{ t: 'battle', on: true }, { t: 'battle', on: false }]);
  // B7: the banner waits for an open panel, then shows for 4 s
  await page.evaluate(() => { document.getElementById('menu')!.classList.remove('hidden'); (window as any).__srv({ t: 'stage', n: 0, title: 'Oxygen' }); });
  expect(await page.locator('.stagebanner').count()).toBe(0);
  await page.evaluate(() => document.getElementById('menu')!.classList.add('hidden'));
  await expect(page.locator('.stagebanner')).toContainText('Stage 1 done!', { timeout: 10_000 });
  await expect(page.locator('.stagebanner')).toContainText('Oxygen');
  await expect(page.locator('.stagebanner')).toHaveCount(0, { timeout: 15_000 });
  // B9: E at the plaza rocket
  await page.evaluate(() => { const W = window as any; W.__srv({ t: 'tp', x: 11, y: W.__leo.me.y, z: 11.5 }); });
  await expect(page.locator('#prompt')).toHaveText('E — COLONY SHIP', { timeout: 15_000 });
  await key(page, 'KeyE');
  await expect(page.locator('#shipcard')).toContainText('Planet ready: 0%');
  await expect(page.locator('#shipcard')).toContainText('Oxygen Generators');
  await expect.poll(() => overlaps(page), { timeout: 15_000 }).toEqual([]);
  await key(page, 'KeyE');
  await expect(page.locator('#shipcard')).toBeHidden();
  await expect(page.locator('#h-mission .biggoal')).toContainText('Build a base and fly the Colony Ship!'); // the first mission card tells the big goal
  expect(errors).toEqual([]);
  await server.stop();
});
