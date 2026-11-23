// Usage: node tools/assets/report.mjs [--json]   Prints measured numbers vs budgets; exit 1 on any violation.
import path from 'node:path';
import { checkAll } from './measure.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const res = await checkAll(root);
let bad = 0;
for (const { rel, m, problems } of res) {
  if (process.argv.includes('--json')) { console.log(JSON.stringify({ rel, ...m, file: undefined })); continue; }
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${rel}  ${(m.bytes / 1024).toFixed(0)} KB  tris ${m.tris}/${m.tris1}  mats ${m.materials}  draws ${m.drawCalls}  morphs ${m.morphs}  tex ${m.textures}@${m.texMaxDim}${problems.length ? `  -> ${problems.join('; ')}` : ''}`);
  bad += problems.length ? 1 : 0;
}
process.exit(bad ? 1 : 0);
