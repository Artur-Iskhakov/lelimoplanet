// Decode the meshopt-compressed Quaternius source (CC0) to a plain GLB so retarget.py can read the animation accessors.
// usage: node decode_clips.mjs <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dequantize } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
const [src, dst] = process.argv.slice(2);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
for (const e of doc.getRoot().listExtensionsUsed()) if (e instanceof EXTMeshoptCompression) e.dispose();
await doc.transform(dequantize());
// animation samplers must be float for the numpy reader
for (const a of doc.getRoot().listAnimations()) for (const s of a.listSamplers()) for (const acc of [s.getInput(), s.getOutput()]) {
  if (acc.getComponentType() !== 5126) { const arr = new Float32Array(acc.getCount() * acc.getElementSize()); const el = []; for (let i = 0; i < acc.getCount(); i++) { acc.getElement(i, el); arr.set(el, i * acc.getElementSize()); } acc.setArray(arr).setNormalized(false); }
}
await io.write(dst, doc);
console.log('decoded', src, '->', dst);
