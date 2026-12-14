// 📊 VS-16: a Neuro Lab goal pick travels Neuro Lab tab → BroadcastChannel (neuroTm) → game tab → server as `tm` (numbers only).
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';
import { releaseGameGpu } from './a11y-helpers';

test('the client sends tm when a goal is picked in the Neuro Lab', async ({ context }) => {
  test.setTimeout(120_000);
  const srv = await startServer({ LEO_NO_BOTS: '1' });
  try {
    const lab = await context.newPage();
    await lab.goto(`http://127.0.0.1:${srv.port}/neurolab.html?mock=1&quality=low`);
    await lab.waitForFunction(() => (window as any).__neuro?.ready === true, null, { timeout: 60_000, polling: 250 });
    const game = await context.newPage();
    const sent: string[] = [];
    game.on('websocket', ws => ws.on('framesent', f => { if (typeof f.payload === 'string' && f.payload.includes('"t":"tm"')) sent.push(f.payload); }));
    await game.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
    await game.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
    await game.fill('#f-name', 'Tmtester');
    await game.fill('#f-pin', '1234');
    await game.click('#f-join');
    await expect(game.locator('#hud')).toBeVisible({ timeout: 20_000 });
    await releaseGameGpu(game); // an idle software-GL game context would starve the Neuro Lab tab (see helper)
    await lab.waitForFunction(() => (window as any).__neuro.S.starLink === true, null, { timeout: 15_000, polling: 250 });
    await lab.evaluate(() => (window as any).__neuro.api.setGoal('escape'));
    await expect.poll(() => sent.map(s => JSON.parse(s)), { timeout: 10_000 }).toEqual(expect.arrayContaining([{ t: 'tm', k: 'neuro_open', v: 1 }]));
    await new Promise(r => setTimeout(r, 1200)); // the server accepts one tm per second
    await lab.evaluate(() => (window as any).__neuro.api.setGoal('groom'));
    // escape (index 3) × card (0) = 9; groom (4) × card = 12
    await expect.poll(() => sent.map(s => JSON.parse(s).v), { timeout: 10_000 }).toContain(12);
    for (const s of sent) expect(Object.keys(JSON.parse(s)).sort()).toEqual(['k', 't', 'v']);
  } finally { await srv.stop(); }
});
