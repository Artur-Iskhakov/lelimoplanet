#!/usr/bin/env node
// Extracts the mushroom-body learning circuit from the packed FlyWire v783 connectome
// (client/public/neuro/*, FLY67 format, CC-BY 4.0) into client/public/neuro/mb.json.
//
//   node tools/neuro/build_mb.mjs [dataDir]
//
// What goes into mb.json (all indices are GLOBAL neuron indices into neurons.bin, so the
// 3D brain view can light up exactly these cells):
//   glomeruli  – the 53 olfactory glomeruli (from ORN_<glomerulus> cell types)
//   pn         – antennal-lobe projection neurons (cell class ALPN)
//   gp         – glomerulus → PN weights = total ORN_<g> → PN synapse count   [sparse triplets]
//   kc         – Kenyon cells (cell class Kenyon_Cell), with their KC subtype
//   pk         – PN → KC synapse counts                                       [sparse triplets]
//   mbon       – MB output neurons (types MBON*)
//   km         – KC → MBON synapse counts                                     [sparse triplets]
//   dan        – dopamine neurons of the PAM (reward) and PPL1 (punishment) clusters
//   dm         – DAN → MBON synapse counts = which compartment each DAN teaches [sparse triplets]
//   apl        – the APL giant inhibitory neuron(s)
// Weights are synapse COUNTS (absolute): the learning module decides signs.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { join } from 'node:path';

const dir = process.argv[2] || new URL('../../client/public/neuro/', import.meta.url).pathname;

function readVarints(u8, pos, count, out) {
  let p = pos;
  for (let i = 0; i < count; i++) {
    let b = u8[p++], v = b & 0x7f;
    if (b & 0x80) { b = u8[p++]; v |= (b & 0x7f) << 7;
      if (b & 0x80) { b = u8[p++]; v |= (b & 0x7f) << 14;
        if (b & 0x80) { b = u8[p++]; v |= (b & 0x7f) << 21;
          if (b & 0x80) { b = u8[p++]; v += (b & 0x7f) * 268435456; } } } }
    out[i] = v;
  }
  return p;
}
function decodeConnectome(u8) {
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'F67C') throw new Error('bad connectome');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const N = dv.getUint32(8, true), E = dv.getUint32(12, true);
  let p = 28;
  const lens = new Uint32Array(N); p = readVarints(u8, p, N, lens);
  const rowptr = new Uint32Array(N + 1); for (let i = 0; i < N; i++) rowptr[i + 1] = rowptr[i] + lens[i];
  const col = new Uint32Array(E); p = readVarints(u8, p, E, col);
  for (let i = 0; i < N; i++) { let a = 0; for (let e = rowptr[i]; e < rowptr[i + 1]; e++) { a += col[e]; col[e] = a; } }
  const zz = new Uint32Array(E); readVarints(u8, p, E, zz);
  const w = new Int16Array(E); for (let e = 0; e < E; e++) { const z = zz[e]; w[e] = (z >>> 1) ^ -(z & 1); }
  return { N, E, rowptr, col, w };
}
function decodeNeurons(u8, meta) {
  if (String.fromCharCode(...u8.subarray(0, 4)) !== 'F67N') throw new Error('bad neurons');
  const N = new DataView(u8.buffer, u8.byteOffset).getUint32(8, true);
  let p = 12;
  const take = (C, n) => { const b = n * C.BYTES_PER_ELEMENT, o = new C(n); new Uint8Array(o.buffer).set(u8.subarray(p, p + b)); p += b; return o; };
  take(BigUint64Array, N); take(Int16Array, 3 * N); take(Uint8Array, N);
  const side = take(Uint8Array, N); take(Uint8Array, N);
  const cellClass = take(Uint16Array, N), cellType = take(Uint16Array, N);
  return { N, side, cls: (i) => meta.cellClasses[cellClass[i]] || '', type: (i) => meta.cellTypes[cellType[i]] || '' };
}

const man = JSON.parse(readFileSync(join(dir, 'connectome.json'), 'utf8'));
const g = decodeConnectome(gunzipSync(Buffer.concat(man.parts.map((x) => readFileSync(join(dir, x.file))))));
const meta = JSON.parse(readFileSync(join(dir, 'neurons.json'), 'utf8'));
const nr = decodeNeurons(gunzipSync(readFileSync(join(dir, 'neurons.bin.gz'))), meta);
if (nr.N !== g.N) throw new Error('neuron count mismatch');
const N = g.N;

const glomeruli = [], gOf = new Int16Array(N).fill(-1);
const role = new Uint8Array(N); // 1 PN, 2 KC, 3 MBON, 4 PAM, 5 PPL1, 6 APL
const kcTypes = [];
for (let i = 0; i < N; i++) {
  const t = nr.type(i), c = nr.cls(i);
  if (t.startsWith('ORN_')) { const gl = t.slice(4); let k = glomeruli.indexOf(gl); if (k < 0) { k = glomeruli.length; glomeruli.push(gl); } gOf[i] = k; }
  if (c === 'ALPN') role[i] = 1;
  else if (c === 'Kenyon_Cell' || /^KC/.test(t)) role[i] = 2;
  else if (/^MBON/.test(t)) role[i] = 3;
  else if (/^PAM/.test(t)) role[i] = 4;
  else if (/^PPL1/.test(t)) role[i] = 5;
  else if (t === 'APL') role[i] = 6;
}
const list = (r) => { const a = []; for (let i = 0; i < N; i++) if (role[i] === r) a.push(i); return a; };
const pn = list(1), kc = list(2), mbon = list(3), pam = list(4), ppl = list(5), apl = list(6);
const dan = [...pam, ...ppl];
const local = new Int32Array(N).fill(-1);
for (const arr of [pn, kc, mbon, dan, apl]) arr.forEach((i, k) => { local[i] = k; });

const gp = new Map(), pk = [], km = [], dm = [], kcApl = new Uint16Array(kc.length), aplKc = new Uint16Array(kc.length);
for (let i = 0; i < N; i++) {
  const ri = role[i], gi = gOf[i];
  if (gi < 0 && ri === 0) continue;
  for (let e = g.rowptr[i]; e < g.rowptr[i + 1]; e++) {
    const j = g.col[e], rj = role[j], w = Math.abs(g.w[e]);
    if (gi >= 0 && rj === 1) { const key = gi * 100000 + local[j]; gp.set(key, (gp.get(key) || 0) + w); }
    else if (ri === 1 && rj === 2) pk.push(local[i], local[j], w);
    else if (ri === 2 && rj === 3) km.push(local[i], local[j], w);
    else if ((ri === 4 || ri === 5) && rj === 3) dm.push(local[i], local[j], w);
    else if (ri === 2 && rj === 6) kcApl[local[i]] = Math.min(65535, kcApl[local[i]] + w);
    else if (ri === 6 && rj === 2) aplKc[local[j]] = Math.min(65535, aplKc[local[j]] + w);
  }
}
const gpFlat = []; for (const [key, w] of [...gp].sort((a, b) => a[0] - b[0])) gpFlat.push(Math.floor(key / 100000), key % 100000, w);
const typeIdx = (arr) => { const names = [], idx = arr.map((i) => { const t = nr.type(i); let k = names.indexOf(t); if (k < 0) { k = names.length; names.push(t); } return k; }); return { names, idx }; };
const out = {
  format: 'leo-neuro-mb/1',
  source: 'FlyWire v783 (Dorkenwald et al. 2024; Schlegel et al. 2024), packed by FLY67 (CC-BY 4.0). Built by tools/neuro/build_mb.mjs',
  glomeruli,
  pn, kc, mbon, dan, apl,
  kcType: typeIdx(kc), mbonType: typeIdx(mbon), danType: typeIdx(dan),
  danCluster: dan.map((i) => (role[i] === 4 ? 0 : 1)), // 0 = PAM (reward), 1 = PPL1 (punishment)
  side: { pn: pn.map((i) => nr.side[i]), kc: kc.map((i) => nr.side[i]), mbon: mbon.map((i) => nr.side[i]), dan: dan.map((i) => nr.side[i]) },
  gp: gpFlat, pk, km, dm,
  kcToApl: Array.from(kcApl), aplToKc: Array.from(aplKc),
};
writeFileSync(join(dir, 'mb.json'), JSON.stringify(out));
console.log(`mb.json: glomeruli ${glomeruli.length}, PN ${pn.length}, KC ${kc.length}, MBON ${mbon.length}, DAN ${dan.length} (PAM ${pam.length}, PPL1 ${ppl.length}), APL ${apl.length}`);
console.log(`edges: glom→PN ${gpFlat.length / 3}, PN→KC ${pk.length / 3}, KC→MBON ${km.length / 3}, DAN→MBON ${dm.length / 3}`);
