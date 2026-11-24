// Offline asset optimiser (run by hand; its OUTPUT is committed, CI only validates budgets).
//   node tools/assets/optimize.mjs <in.glb> <out.glb> [--max-tex 1024] [--ktx2]
// Steps: dedup -> prune -> resize textures (needs optional `sharp`) -> meshopt compression -> KTX2 (needs `toktx` from KTX-Software on PATH).
// Missing optional tools are reported and skipped; they never silently change the result.
import { spawnSync } from 'node:child_process';
import { dedup, meshopt, prune, textureCompress } from '@gltf-transform/functions';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { MeshoptEncoder } from 'meshoptimizer';
import { makeIO } from './measure.mjs';

const [src, dst] = process.argv.slice(2).filter(a => !a.startsWith('--'));
if (!src || !dst) { console.error('usage: optimize.mjs <in.glb> <out.glb> [--max-tex N] [--ktx2]'); process.exit(2); }
const maxTex = Number(process.argv[process.argv.indexOf('--max-tex') + 1]) || 1024;

await MeshoptEncoder.ready;
const io = await makeIO();
io.registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const steps = [dedup(), prune()];

let sharp = null;
try { sharp = (await import('sharp')).default; } catch { console.warn('resize skipped: optional dependency `sharp` is not installed'); }
if (sharp) steps.push(textureCompress({ encoder: sharp, resize: [maxTex, maxTex] }));
steps.push(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await doc.transform(...steps);
await io.write(dst, doc);
console.log(`wrote ${dst} (meshopt${sharp ? `, textures <= ${maxTex}` : ''})`);

if (process.argv.includes('--ktx2')) {
  const probe = spawnSync('toktx', ['--version']);
  if (probe.error) console.warn('KTX2 skipped: `toktx` (KTX-Software, Apache-2.0) not on PATH. Encode on a machine that has it, commit the .glb.');
  else console.log('toktx found: run `npx @gltf-transform/cli etc1s|uastc <out.glb> <out.glb>` to finish (see tools/assets/README.md)');
}
