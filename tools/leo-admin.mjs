// Host commands on the server (Fly): fly ssh console -a lelimoplanet -C "node admin.mjs players"
// Talks to the local admin console with the secret token from /data/config.json (the console never answers through the proxy).
import fs from 'node:fs';
import path from 'node:path';
const dir = process.env.LEO_DATA || '/data';
const { adminToken } = JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8'));
const cmd = process.argv.slice(2).join(' ').trim() || 'help';
const r = await fetch(`http://127.0.0.1:${process.env.PORT || 3000}/admin`, { method: 'POST', headers: { 'x-admin-token': adminToken }, body: cmd });
process.stdout.write(r.ok ? await r.text() : `admin console said ${r.status}\n`);
