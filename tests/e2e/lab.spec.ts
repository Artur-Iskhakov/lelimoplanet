// The Molly Institute in a real browser: open it at the plaza, pick a level, go into a lab, read the lesson, research and solve tasks.
import { expect, test } from '@playwright/test';
import { startServer } from '../helpers';

test('research in the Molly Institute (Chemistry Lab) unlocks the Oxygen Generator', async ({ page }) => {
  const srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1' });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.labkid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'LabKid'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; });
  await srv.admin('tp LabKid -3.9 1.9');
  await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 300, timeout: 30_000 });
  await page.keyboard.press('KeyE');
  await expect(page.locator('.levelpick')).toHaveCount(0); // VS-12: a first visit gets Cadet silently
  await page.locator('.inst-grid').waitFor();
  // 🏛️ the hub: the institute header and its 8 labs
  await expect(page.locator('#lab .lab-title h2')).toHaveText('MOLLY INSTITUTE');
  await expect(page.locator('#lab .inst-grid .labcard')).toHaveCount(8);
  await page.locator('.labcard', { hasText: 'Chemistry Lab' }).click();
  await expect(page.locator('.labhero h3')).toHaveText('Chemistry Lab');
  await page.locator('.node b', { hasText: 'Making Oxygen' }).click();
  await expect(page.locator('canvas.sim')).toBeVisible(); // lessons start with Explore
  for (const tab of ['Idea', 'Formula', 'Example']) await page.locator('.lesson .tabs button', { hasText: tab }).click();
  await expect(page.locator('.example')).toBeVisible();
  await page.locator('.actions .big').click();
  for (let i = 0; i < 3; i++) {
    // ★ / ★★ / ★★★: pick one of the three tasks (the hard one gives the most stars)
    await page.locator('.offercard.d3').click({ timeout: 10_000 });
    await expect(page.locator('.taskscreen .q')).toBeVisible({ timeout: 10_000 });
    // the test server reveals the answer; send it like the widget would
    await page.evaluate(() => { const ui = (window as any).__ui; const t = ui.state.task.task; ui.send({ t: 'answer', tid: t.tid, resp: t.answer, hint: false }); });
    await expect(page.locator('.resultbox.good')).toBeVisible({ timeout: 10_000 });
    await page.locator('.resultbox .big').click();
  }
  await expect(page.locator('.node.done b', { hasText: 'Making Oxygen' })).toBeVisible({ timeout: 10_000 }); // back in the Chemistry Lab
  await page.locator('.labpage .back').click();
  await expect(page.locator('.labcard[data-lab="chemistry"] .lres')).toHaveText('✔ 1/1');
  expect(Number(await page.locator('.lab-head .stars-n').textContent())).toBeGreaterThan(5);
  await page.keyboard.press('Escape');
  await page.keyboard.press('KeyL');
  await expect(page.locator('#library')).toBeVisible();
  const tasksTab = page.locator('#library .tabs button', { hasText: 'My tasks' });
  if (process.env.LEO_DEBUG) console.log(await page.evaluate(() => { const b = [...document.querySelectorAll('#library .tabs button')][1] as HTMLElement; const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) as HTMLElement; return [r.x, r.y, r.width, r.height, top?.tagName, top?.id, top?.className, top?.textContent?.slice(0, 40)].join(' | '); }));
  // the panel re-renders on every update, so retry the click until the tab is really on
  await expect(async () => { await tasksTab.click({ force: true }); await expect(tasksTab).toHaveClass(/on/, { timeout: 1000 }); }).toPass({ timeout: 10_000 });
  await expect(page.locator('details.att.good')).toHaveCount(3);
  expect(errors).toEqual([]);
  await srv.stop();
});

// Every kind of task, answered with real clicks like a child would (the test server reveals the answer).
test('every task widget works with the mouse', async ({ page }) => {
  test.setTimeout(300_000);
  const setRange = (l: import('@playwright/test').Locator, v: number) => l.evaluate((el, x) => { const i = el as HTMLInputElement; i.value = String(x); i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const srv = await startServer({ LEO_TEST_REVEAL_ANSWERS: '1' });
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => { try { localStorage.setItem('leo.preset', 'low'); localStorage.setItem('leo.seen.widgetkid', '1'); localStorage.setItem('leo.news', '9999'); } catch { /* */ } (window as any).__pause = true; (window as any).__steps = 3; });
  await page.goto(`http://127.0.0.1:${srv.port}/?test=1#pass=test`);
  await page.fill('#f-name', 'WidgetKid'); await page.fill('#f-pin', '1234'); await page.click('#f-join');
  await page.waitForFunction(() => !document.getElementById('hud')!.classList.contains('hidden'), null, { polling: 300, timeout: 60_000 });
  await page.evaluate(() => { document.getElementById('game')!.style.display = 'none'; });
  await srv.admin('tp WidgetKid -3.9 1.9');
  await page.waitForFunction(() => { (window as any).__steps = 1; const me = (window as any).__leo.me; return Math.hypot(me.x + 3.9, me.z - 1.9) < 1; }, null, { polling: 300, timeout: 30_000 });
  await page.keyboard.press('KeyE');
  await page.locator('.inst-grid').waitFor();
  await page.locator('.molly-more > button').click(); await page.locator('.molly-more >> text=Level').click(); // Cadet was applied silently; the level lives behind ⋯ on a first visit
  await page.locator('.levelcard').nth(1).click();
  const seen: Record<string, number> = {};
  const topics = ['power', 'oxygen', 'plants', 'heat', 'area', 'motion'];
  const shots = process.env.LEO_SHOTS;
  // task variants are random: keep drawing until all 7 kinds were answered
  for (let i = 0; i < 160 && Object.keys(seen).length < 7; i++) {
    const topic = topics[i % topics.length];
    const level = Math.floor(i / 6) % 3;
    await page.evaluate(([tp, lv]) => { const ui = (window as any).__ui; ui.send({ t: 'learnLevel', level: lv }); ui.set({ task: null, result: null }); ui.send({ t: 'task', topic: tp, mode: 'practice', diff: 2 }); }, [topic, level] as const);
    await expect(page.locator('.taskscreen .q')).toBeVisible({ timeout: 10_000 });
    await page.waitForFunction(() => (window as any).__ui.state.task?.task);
    const t = await page.evaluate(() => (window as any).__ui.state.task.task);
    await expect(page.locator(`.taskscreen[data-tid="${t.tid}"]`)).toBeVisible(); // the panel has re-rendered for this task
    if ((seen[t.kind] ?? 0) >= 2) continue;
    seen[t.kind] = (seen[t.kind] ?? 0) + 1;
    const a = t.answer;
    if (t.kind === 'number') { await page.fill('.numrow input', String(a)); await page.click('.numrow .check'); }
    else if (t.kind === 'choice') await page.locator('.choices .choice').nth(a).click();
    else if (t.kind === 'mistake') { await page.locator('.wline').nth(a).click(); await page.click('.mistake .check'); }
    else if (t.kind === 'order') { for (const idx of a) await page.locator('.pool .choice', { hasText: t.items[idx] }).first().click(); await page.click('.order .check'); }
    else if (t.kind === 'design') { const r = page.locator('.design input[type=range]'); for (let k = 0; k < a.length; k++) await setRange(r.nth(k), a[k]); await page.click('.design .check'); }
    else if (t.kind === 'slider') { await setRange(page.locator('.sliderrow input[type=range]'), a); await expect(page.locator('.sliderrow .sval')).toContainText(String(Math.round(a * 10) / 10)); await page.locator('.sliderrow .check').click(); }
    else if (t.kind === 'tiles') { for (let k = 0; k < a.length; k++) for (let n = 0; n < a[k]; n++) await page.locator('.tile').nth(k).locator('button').nth(1).click(); await page.locator('.taskscreen .check').click(); }
    if (shots) await page.screenshot({ path: `${shots}/task-${t.kind}-${seen[t.kind]}.png`, timeout: 15_000 }).catch(() => {});
    await expect(page.locator('.resultbox.good'), `${t.kind}: ${t.prompt}`).toBeVisible({ timeout: 10_000 });
  }
  expect(Object.keys(seen).sort()).toEqual(['choice', 'design', 'mistake', 'number', 'order', 'slider', 'tiles']);
  expect(errors).toEqual([]);
  await srv.stop();
});
