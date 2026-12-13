// Stall watch thread (ADR 002, see server/watchdog.ts). Built to dist/watchdog-worker.mjs. It only reads one shared number
// (the tick loop's last beat) and the restart budget file; it keeps running when the main thread is blocked.
import fs from 'node:fs';
import path from 'node:path';
import { parentPort, workerData } from 'node:worker_threads';
import { StallWatch, claimTrip, fileBudget, logFile, type WorkerData } from './watchdog';

const d = workerData as WorkerData;
const hb = new Int32Array(d.sab);
const budget = fileBudget(path.join(d.dataDir, 'watchdog.json'));
// straight to stderr and the log file: the main thread (which owns console and the logger) may be hung
const say = (msg: string) => {
  const line = `${new Date().toISOString()} ERROR ${msg}\n`;
  try { fs.writeSync(2, `ERROR ${msg}\n`); } catch { /* ignore */ }
  try { fs.appendFileSync(logFile(d.dataDir), line); } catch { /* ignore */ }
};
const watch = new StallWatch(d, {
  lastBeat: () => (d.baseSec + Atomics.load(hb, 0)) * 1000,
  ask: quietMs => parentPort?.postMessage({ t: 'stall', quietMs }),
  claim: now => { try { return claimTrip(budget, now); } catch (e) { return { ok: false, why: `cannot write the budget file (${(e as Error).message})` }; } },
  kill: () => process.kill(process.pid, 'SIGKILL'), // process.exit() in a worker only ends the worker
  say,
});
parentPort?.on('message', (m: { t: string }) => { if (m?.t === 'declined') watch.declined(); });
const period = Math.max(250, Math.min(10_000, d.stallMs / 4));
setInterval(() => watch.check(), period);
