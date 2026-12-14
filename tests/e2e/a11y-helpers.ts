// VS-18 accessibility harness: axe runner, target-size helper, silent speechSynthesis stub with a speak() call counter.
// Helpers only (no tests here). Used by a11y.spec.ts and, later, VS-12 / VS-13 / VS-15.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** Install BEFORE page.goto. Replaces speechSynthesis with a silent stub; every speak() is recorded in window.__speech. */
export async function stubSpeech(page: Page) {
  await page.addInitScript(() => {
    const log: { text: string; lang: string; t: number }[] = [];
    const stub = {
      speaking: false, pending: false, paused: false,
      getVoices: () => [] as unknown[],
      speak(u: { text?: string; lang?: string }) { log.push({ text: String(u?.text ?? ''), lang: String(u?.lang ?? ''), t: performance.now() }); },
      cancel() { /* silent */ }, pause() { /* silent */ }, resume() { /* silent */ },
      onvoiceschanged: null as unknown, addEventListener() { /* silent */ }, removeEventListener() { /* silent */ },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: stub, configurable: true });
    if (typeof (window as any).SpeechSynthesisUtterance === 'undefined') (window as any).SpeechSynthesisUtterance = class { text: string; lang = ''; rate = 1; pitch = 1; voice: unknown = null; constructor(t = '') { this.text = t; } };
    (window as any).__speech = { calls: log };
  });
}
/** Number of speak() calls so far (optionally only those whose text matches). */
export async function speakCount(page: Page, match?: RegExp): Promise<number> {
  const texts = await page.evaluate(() => ((window as any).__speech?.calls ?? []).map((c: { text: string }) => c.text) as string[]);
  return match ? texts.filter(t => match.test(t)).length : texts.length;
}
export const speakLog = (page: Page) => page.evaluate(() => ((window as any).__speech?.calls ?? []) as { text: string; lang: string; t: number }[]);

export interface TargetSize { selector: string; text: string; w: number; h: number }
/** Every VISIBLE button / link / input / [role=button] inside `scope` with its rendered size (hidden controls don't count, U8). */
export async function targetSizes(page: Page, scope = 'body'): Promise<TargetSize[]> {
  return page.evaluate((sc) => {
    const out: { selector: string; text: string; w: number; h: number }[] = [];
    const root = document.querySelector(sc);
    if (!root) return out;
    for (const el of root.querySelectorAll<HTMLElement>('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [tabindex]:not([tabindex="-1"])')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0 || (el as HTMLInputElement).disabled) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      const id = el.id ? `#${el.id}` : el.className && typeof el.className === 'string' ? `.${el.className.trim().split(/\s+/).join('.')}` : '';
      out.push({ selector: el.tagName.toLowerCase() + id, text: (el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '').trim().slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) });
    }
    return out;
  }, scope);
}
/** Controls smaller than `min` px in either direction. */
export async function smallTargets(page: Page, min = 44, scope = 'body'): Promise<TargetSize[]> {
  return (await targetSizes(page, scope)).filter(t => t.w < min || t.h < min);
}

export interface AxeFinding { id: string; impact: string; nodes: number; help: string; sample: string }
/** Run axe (WCAG 2.x A + AA tags) on the current page and return a compact list. Never throws on violations: the caller decides. */
export async function runAxe(page: Page, opts: { include?: string; exclude?: string[] } = {}): Promise<AxeFinding[]> {
  let b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (opts.include) b = b.include(opts.include);
  for (const e of opts.exclude ?? []) b = b.exclude(e);
  const r = await b.analyze();
  return r.violations.map(v => ({ id: v.id, impact: String(v.impact), nodes: v.nodes.length, help: v.help, sample: String(v.nodes[0]?.target?.[0] ?? '') }));
}

/**
 * Release the GAME tab's WebGL context (needs `?test=1`). Call it once the game page no longer has to render (the rest of the
 * test only reads its DOM / socket) and BEFORE a second tab (the Neuro Lab) has to boot or keep running.
 * Why: on a software GPU (SwiftShader, as on CI) an idle live WebGL context in one tab starves every other tab.
 * Measured with `taskset -c 0`, Neuro Lab (?mock=1&path=little) boot: 4 s with no game tab, 33-42 s with the game tab alive and
 * idle, 10 s after this call. Stopping rAF, nulling the socket handler, hiding the DOM or forceContextLoss() alone did not help;
 * removing the canvas alone gave 17 s. Real GPUs do not need it. After this the game page still answers DOM / WebSocket checks.
 */
export async function releaseGameGpu(page: Page) {
  await page.evaluate(() => { const r = (window as any).__leo.engine.renderer; r.dispose(); r.forceContextLoss(); r.domElement.remove(); });
}
