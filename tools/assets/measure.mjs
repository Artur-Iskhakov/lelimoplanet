// Asset measuring + budget checking (dev tooling only; nothing here runs in the game).
// Reads .glb/.gltf with gltf-transform, returns numbers, compares them with tools/assets/budgets.json.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

export async function makeIO() {
  await MeshoptDecoder.ready;
  return new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
}

/** Measure one asset. Meshes named *_LOD<n> are counted per LOD; all others count as LOD0. */
export async function measure(file, io) {
  io ??= await makeIO();
  const doc = await io.read(file);
  const root = doc.getRoot();
  const lods = {};
  const mats = new Set();
  let morphs = 0;
  for (const mesh of root.listMeshes()) {
    const m = /_LOD(\d+)$/.exec(mesh.getName());
    const lod = m ? Number(m[1]) : 0;
    const l = (lods[lod] ??= { tris: 0, drawCalls: 0 });
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      const n = idx ? idx.getCount() : pos ? pos.getCount() : 0;
      l.tris += Math.floor(n / 3);
      l.drawCalls++;
      const mat = prim.getMaterial();
      if (mat) mats.add(mat);
      if (lod === 0) morphs = Math.max(morphs, prim.listTargets().length);
    }
  }
  let texMaxDim = 0;
  for (const tex of root.listTextures()) {
    const size = tex.getSize();
    if (size) texMaxDim = Math.max(texMaxDim, size[0], size[1]);
  }
  const bytes = fs.statSync(file).size + (file.endsWith('.gltf')
    ? root.listBuffers().reduce((s, b) => { const u = b.getURI(); const p = u && path.join(path.dirname(file), decodeURIComponent(u)); return s + (p && fs.existsSync(p) ? fs.statSync(p).size : 0); }, 0)
    : 0);
  return {
    file,
    bytes,
    tris: lods[0]?.tris ?? 0,
    tris1: lods[1]?.tris ?? 0,
    materials: mats.size,
    drawCalls: lods[0]?.drawCalls ?? 0,
    morphs,
    textures: root.listTextures().length,
    texMaxDim,
    meshopt: root.listExtensionsUsed().some(e => e.extensionName === 'EXT_meshopt_compression'),
    ktx2: root.listTextures().some(t => t.getMimeType() === 'image/ktx2'),
  };
}

const KEYS = { bytes: 'maxBytes', tris: 'maxTris', tris1: 'maxTrisLod1', materials: 'maxMaterials', drawCalls: 'maxDrawCalls', morphs: 'maxMorphs', textures: 'maxTextures', texMaxDim: 'maxTexDim' };

/** The limits that apply to one asset: its own entry, else the first matching glob's class, else "prop". */
export function limitsFor(budgets, rel) {
  const own = budgets.assets[rel];
  if (own) return { ...budgets.classes[own.class ?? 'prop'], ...own };
  for (const [glob, cls] of Object.entries(budgets.globs ?? {})) {
    const re = new RegExp(`^${glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*')}$`);
    if (re.test(rel)) return budgets.classes[cls];
  }
  return budgets.classes.prop;
}

/** Human-readable list of broken limits (empty = pass). */
export function violations(m, limits) {
  const out = [];
  for (const [k, lim] of Object.entries(KEYS)) {
    if (limits[lim] !== undefined && m[k] > limits[lim]) out.push(`${k} ${m[k]} > ${lim} ${limits[lim]}`);
  }
  return out;
}

export function listAssets(root, dirs) {
  const files = [];
  for (const d of dirs) {
    const abs = path.join(root, d);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs, { recursive: true })) {
      if (/\.(glb|gltf)$/.test(String(f))) files.push(path.join(abs, String(f)));
    }
  }
  return files.sort();
}

export async function checkAll(root) {
  const budgets = JSON.parse(fs.readFileSync(path.join(root, 'tools/assets/budgets.json'), 'utf8'));
  const io = await makeIO();
  const results = [];
  for (const file of listAssets(root, budgets.scan)) {
    const rel = path.relative(root, file).split(path.sep).join('/');
    const m = await measure(file, io);
    const limits = limitsFor(budgets, rel);
    results.push({ rel, m, limits, problems: violations(m, limits) });
  }
  return results;
}
