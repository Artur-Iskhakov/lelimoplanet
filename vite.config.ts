import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
const page = (f: string) => fileURLToPath(new URL(`./client/${f}`, import.meta.url));
export default defineConfig({
  root: 'client',
  // 🌗 the NEW_LANDS switch (shared/shore.ts): `LEO_NEW_LANDS=1 npm run build` makes a client with the new lands; the server needs the same variable.
  // Defined ONLY when the variable is set: without it the client falls back to NEW_LANDS_DEFAULT, the same as the server does
  // (an always-defined `false` would disagree with a server whose default became `true`, and no join would ever work).
  // LEO_GLOWSIDE (shared/glowside.ts, the flip) works the same way.
  define: {
    ...(process.env.LEO_NEW_LANDS ? { __LEO_NEW_LANDS__: JSON.stringify(process.env.LEO_NEW_LANDS === '1') } : {}),
    ...(process.env.LEO_GLOWSIDE ? { __LEO_GLOWSIDE__: JSON.stringify(process.env.LEO_GLOWSIDE === '1') } : {}),
  },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
  build: {
    outDir: '../dist/client', emptyOutDir: true, chunkSizeWarningLimit: 2000,
    // four pages: the game, 🪰 Neuro Lab, 🪱 Worm Lab and 🚀 Space Map (harness.html stays dev-only)
    rollupOptions: { input: { main: page('index.html'), neurolab: page('neurolab.html'), wormlab: page('wormlab.html'), spacemap: page('spacemap.html') } },
  },
  worker: { format: 'es' },
  server: { host: true, port: 5173, proxy: { '/ws': { target: 'ws://localhost:3000', ws: true }, '/api': { target: 'http://localhost:3000' } } },
});
