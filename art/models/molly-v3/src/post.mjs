// Stage 5: raw.glb (Blender export) -> molly_v3.glb
//   material fixes glTF needs (metallic 0, emissive star from the same atlas), atlas re-encoded as JPEG (4:4:4, q92),
//   then gltf-transform: dedup, prune, resample (drop redundant keys), meshopt (quantize + EXT_meshopt_compression, like the other heroes).
//   No weld and no simplify: the duplicated lip vertices and the zero-area mouth strip must survive.
// usage: node post.mjs <raw.glb> <out.glb> [--plain]   (--plain: no meshopt / quantization, for tools without a decoder)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, meshopt, sparse } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
const [src, dst, flag] = process.argv.slice(2);
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(src);
const root = doc.getRoot();
const tex = root.listTextures()[0];
tex.setName('molly_v3_atlas_1024');
const jpg = await sharp(Buffer.from(tex.getImage())).jpeg({ quality: 92, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
tex.setImage(new Uint8Array(jpg)).setMimeType('image/jpeg');
for (const t of root.listTextures().slice(1)) t.dispose();
for (const m of root.listMaterials()) {
  m.setDoubleSided(false).setAlphaMode('OPAQUE').setMetallicFactor(0).setBaseColorTexture(tex).setBaseColorFactor([1, 1, 1, 1]);
  m.setMetallicRoughnessTexture(null).setNormalTexture(null).setOcclusionTexture(null);
  if (m.getName() === 'Molly_Glow') m.setRoughnessFactor(0.5).setEmissiveTexture(tex).setEmissiveFactor([1, 1, 1]);
  else m.setRoughnessFactor(0.78).setEmissiveTexture(null).setEmissiveFactor([0, 0, 0]);
  for (const info of [m.getBaseColorTextureInfo(), m.getEmissiveTextureInfo()]) if (info) info.setWrapS(33071).setWrapT(33071).setMinFilter(9987).setMagFilter(9729);
}
for (const mesh of root.listMeshes()) {       // Blender names the primitives' mesh after the object; keep targetNames for the game
  const names = mesh.getExtras().targetNames;
  mesh.setExtras(names ? { targetNames: names } : {});
}
root.getAsset().extras = { generator: 'Leo Planet art/models/molly-v3/src (Blender 5.3 bpy + gltf-transform, scripted)',
  license: 'mesh: TRELLIS (MIT) output from our own Gemini concept, cleaned and rebuilt; clips retargeted from Quaternius CC0' };
await doc.transform(dedup(), prune({ keepAttributes: true, keepLeaves: true }), resample(), sparse({ ratio: 0.5 }));
// one quantisation volume for the whole scene: LOD0 and LOD1 then keep identical inverse bind matrices, i.e. one shared skin
if (flag !== '--plain') await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizationVolume: 'scene' }), dedup());
await io.write(dst, doc);
const fs = await import('fs');
console.log('wrote', dst, fs.statSync(dst).size, 'bytes; atlas jpeg', jpg.length);
