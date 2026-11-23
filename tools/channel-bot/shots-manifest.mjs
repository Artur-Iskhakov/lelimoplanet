// Builds the weekly screenshot set for the channel bot.
//   node tools/channel-bot/shots-manifest.mjs <folder with PNGs> <output folder> [build sha]
// Output: <out>/shots/<id>.png + <out>/manifest.json. The id is the file name without .png ("species-0", "neurolab-arena-overview").
// Titles come from promo/channel/shots.json ({ "id": "what is in the frame" }); shots listed under "_blocked" there are left out
// (for example frames where a face based on a real person could be visible).
import fs from 'node:fs';
import path from 'node:path';

const [src, out, build = 'unknown'] = process.argv.slice(2);
if (!src || !out) { console.error('usage: shots-manifest.mjs <src> <out> [build]'); process.exit(2); }

let meta = {};
try { meta = JSON.parse(fs.readFileSync('promo/channel/shots.json', 'utf8')); } catch { /* no titles yet */ }
const blocked = new Set(meta._blocked ?? []);
/** Exact id first, then the longest matching "prefix*" key. */
const titleOf = id => meta[id] ?? Object.keys(meta).filter(k => k.endsWith('*') && id.startsWith(k.slice(0, -1))).sort((a, b) => b.length - a.length).map(k => meta[k])[0];

fs.mkdirSync(path.join(out, 'shots'), { recursive: true });
const shots = [];
for (const f of fs.readdirSync(src).sort()) {
  if (!/\.png$/i.test(f)) continue;
  const id = f.replace(/\.png$/i, '').toLowerCase().replace(/[^a-z0-9.-]+/g, '-');
  const size = fs.statSync(path.join(src, f)).size;
  if (blocked.has(id)) { console.log(`skip ${id}: blocked in promo/channel/shots.json`); continue; }
  if (size < 20_000) { console.log(`skip ${id}: ${size} bytes, probably blank`); continue; }
  if (size > 9_500_000) { console.log(`skip ${id}: over Telegram's 10 MB photo limit`); continue; }
  fs.copyFileSync(path.join(src, f), path.join(out, 'shots', `${id}.png`));
  shots.push({ id, file: `${id}.png`, ...(titleOf(id) ? { title: titleOf(id) } : {}) });
}
const manifest = { captured: new Date().toISOString(), build, shots };
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`${shots.length} shots → ${out}`);
