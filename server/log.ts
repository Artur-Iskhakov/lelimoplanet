// Small logger: prints to the Terminal and appends to data/logs/leo-YYYY-MM-DD.log (kept for 14 days).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

let dir = '';
let day = '';
let stream: fs.WriteStream | null = null;

function file() {
  if (!dir) return null;
  const d = new Date().toISOString().slice(0, 10);
  if (d !== day || !stream) {
    stream?.end();
    day = d;
    stream = fs.createWriteStream(path.join(dir, `leo-${d}.log`), { flags: 'a' });
    stream.on('error', () => { stream = null; });
    try { // remove logs older than 14 days
      for (const f of fs.readdirSync(dir)) {
        const m = f.match(/^leo-(\d{4}-\d\d-\d\d)\.log$/);
        if (m && Date.now() - Date.parse(m[1]) > 14 * 86400_000) fs.rmSync(path.join(dir, f));
      }
    } catch { /* ignore */ }
  }
  return stream;
}

function write(level: string, args: unknown[], toConsole: boolean) {
  const text = args.map(a => a instanceof Error ? (a.stack || a.message) : typeof a === 'string' ? a : JSON.stringify(a)).join(' ');
  const line = `${new Date().toISOString()} ${level} ${text}`;
  if (toConsole) (level === 'ERROR' ? console.error : console.log)(level === 'INFO' ? text : `${level} ${text}`);
  file()?.write(line + '\n');
}

const SALT = crypto.randomBytes(16).toString('hex'); // random per process start: tags cannot be linked across restarts or reversed
/** Short non-reversible tag for a player / clan in logs (never log the name itself). */
export const tag = (s: string) => crypto.createHash('sha256').update(SALT + String(s).toLowerCase()).digest('hex').slice(0, 6);

export const log = {
  init(dataDir: string) { dir = path.join(dataDir, 'logs'); fs.mkdirSync(dir, { recursive: true }); },
  /** Shown in the Terminal and saved. */
  info: (...a: unknown[]) => write('INFO', a, true),
  warn: (...a: unknown[]) => write('WARN', a, true),
  error: (...a: unknown[]) => write('ERROR', a, true),
  /** Saved to the log file only (economy events: buys, trades, gives…). */
  event: (...a: unknown[]) => write('EVENT', a, false),
  close() { stream?.end(); stream = null; },
};
