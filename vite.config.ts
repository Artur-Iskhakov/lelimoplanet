import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
const page = (f: string) => fileURLToPath(new URL(`./client/${f}`, import.meta.url));
export default defineConfig({
  root: 'client',
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    outDir: '../dist/client', emptyOutDir: true, chunkSizeWarningLimit: 2000,
    // three pages: the game, 🪰 Neuro Lab and 🪱 Worm Lab (harness.html stays dev-only)
    rollupOptions: { input: { main: page('index.html'), neurolab: page('neurolab.html'), wormlab: page('wormlab.html') } },
  },
  worker: { format: 'es' },
  server: { host: true, port: 5173, proxy: { '/ws': { target: 'ws://localhost:3000', ws: true }, '/api': { target: 'http://localhost:3000' } } },
});
