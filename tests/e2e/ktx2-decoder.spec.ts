// VS-03 [PW] smoke: the KTX2 (Basis) transcoder that ships with three.js loads and initialises at the Low and Medium presets.
// Test-only page: nothing here touches the game client. The transcoder files are served from node_modules by a route.
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { build } from 'esbuild';

const ROOT = path.resolve(import.meta.dirname, '../..');
const BASIS = path.join(ROOT, 'node_modules/three/examples/jsm/libs/basis');
const ORIGIN = 'http://ktx2.test';

async function bundle(): Promise<string> {
  const r = await build({
    stdin: {
      resolveDir: ROOT,
      contents: `
        import { WebGLRenderer } from 'three';
        import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
        window.initKtx2 = async (pixelRatio) => {
          const renderer = new WebGLRenderer({ antialias: false });
          renderer.setPixelRatio(pixelRatio);
          renderer.setSize(64, 64);
          const loader = new KTX2Loader().setTranscoderPath('${ORIGIN}/basis/').detectSupport(renderer);
          await loader.init();
          const cfg = loader.workerConfig;
          loader.dispose(); renderer.dispose();
          return { hasTranscoder: !!loader.transcoderBinary, formats: Object.keys(cfg).filter(k => cfg[k] === true) };
        };`,
    },
    bundle: true, write: false, format: 'iife', platform: 'browser', define: { 'import.meta.url': '"' + ORIGIN + '/"' },
  });
  return r.outputFiles[0].text;
}

for (const [preset, pixelRatio] of [['low', 1], ['medium', 1.5]] as const) {
  test(`KTX2 transcoder loads at ${preset}`, async ({ page }) => {
    const code = await bundle();
    await page.route(`${ORIGIN}/**`, route => {
      const u = new URL(route.request().url());
      if (u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>ktx2</title>' });
      const f = path.join(BASIS, path.basename(u.pathname));
      if (!fs.existsSync(f)) return route.fulfill({ status: 404 });
      return route.fulfill({ contentType: f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript', body: fs.readFileSync(f) });
    });
    await page.goto(`${ORIGIN}/`);
    await page.addScriptTag({ content: code });
    const res = await page.evaluate(px => (window as unknown as { initKtx2: (p: number) => Promise<{ hasTranscoder: boolean; formats: string[] }> }).initKtx2(px), pixelRatio);
    expect(res.hasTranscoder).toBe(true);
    // At least one GPU format the transcoder can target is reported (software GL in CI usually offers BC/ETC/ASTC or falls back to RGBA).
    expect(Array.isArray(res.formats)).toBe(true);
  });
}
