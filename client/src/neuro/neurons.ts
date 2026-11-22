// Neuron metadata (positions, classes, types, FlyWire IDs) + helpers to resolve neuron sets.
// Copyright (c) 2026 Ruben Gexhaw. MIT License. (FLY67 © 2026 Ruben Gexhaw, MIT)
// Ported to TypeScript for Leo Planet Neuro Lab.

/** neurons.json: lookup tables for the integer codes in neurons.bin. */
export interface NeuronMeta {
  version?: number;
  N?: number;
  E?: number;
  superClasses: string[];
  cellClasses: string[];
  cellTypes: string[];
  nts: string[];
  [k: string]: unknown;
}

export interface NeuronColumns {
  N: number;
  ids: string[];
  /** x,y,z interleaved, int16, 0.1 µm, centred */
  pos: Int16Array;
  superClass: Uint8Array;
  side: Uint8Array;
  nt: Uint8Array;
  cellClass: Uint16Array;
  cellType: Uint16Array;
  outDeg: Uint16Array;
  inDeg: Uint16Array;
}

export interface NeuronSelector {
  ids?: string[];
  types?: string[];
  typePrefix?: string | string[];
  side?: 'left' | 'right' | 'center';
}

export interface SearchHit {
  kind: 'neuron' | 'type';
  label: string;
  indices: number[];
  score?: number;
}

export function decodeNeurons(buffer: ArrayBuffer | Uint8Array, meta: NeuronMeta): NeuronTable {
  const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'F67N') throw new Error('not a FLY67 neurons file');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const N = dv.getUint32(8, true);
  let p = 12;
  const take = <T extends { buffer: ArrayBufferLike }>(Ctor: { new (n: number): T; BYTES_PER_ELEMENT: number }, count: number): T => {
    const bytes = count * Ctor.BYTES_PER_ELEMENT;
    const out = new Ctor(count);
    new Uint8Array(out.buffer).set(u8.subarray(p, p + bytes));
    p += bytes;
    return out;
  };
  const idsRaw = take(BigUint64Array, N);
  const pos = take(Int16Array, 3 * N);
  const superClass = take(Uint8Array, N);
  const side = take(Uint8Array, N);
  const nt = take(Uint8Array, N);
  const cellClass = take(Uint16Array, N);
  const cellType = take(Uint16Array, N);
  const outDeg = take(Uint16Array, N);
  const inDeg = take(Uint16Array, N);
  const ids = new Array<string>(N);
  for (let i = 0; i < N; i++) ids[i] = idsRaw[i].toString();
  return new NeuronTable({ N, ids, pos, superClass, side, nt, cellClass, cellType, outDeg, inDeg }, meta);
}

const SIDES = ['', 'left', 'right', 'center'];

export class NeuronTable {
  readonly N: number;
  readonly ids: string[];
  readonly pos: Int16Array;
  readonly superClass: Uint8Array;
  readonly side: Uint8Array;
  readonly nt: Uint8Array;
  readonly cellClass: Uint16Array;
  readonly cellType: Uint16Array;
  readonly outDeg: Uint16Array;
  readonly inDeg: Uint16Array;
  readonly meta: NeuronMeta;
  readonly idToIndex: Map<string, number>;
  readonly byType: Map<string, number[]>;

  constructor(cols: NeuronColumns, meta: NeuronMeta) {
    this.N = cols.N;
    this.ids = cols.ids;
    this.pos = cols.pos;
    this.superClass = cols.superClass;
    this.side = cols.side;
    this.nt = cols.nt;
    this.cellClass = cols.cellClass;
    this.cellType = cols.cellType;
    this.outDeg = cols.outDeg;
    this.inDeg = cols.inDeg;
    this.meta = meta;
    this.idToIndex = new Map(this.ids.map((id, i) => [id, i]));
    this.byType = new Map();
    for (let i = 0; i < this.N; i++) {
      const t = meta.cellTypes[this.cellType[i]];
      if (!t) continue;
      let list = this.byType.get(t);
      if (!list) this.byType.set(t, (list = []));
      list.push(i);
    }
  }

  typeOf(i: number): string {
    return this.meta.cellTypes[this.cellType[i]] || '';
  }
  classOf(i: number): string {
    return this.meta.cellClasses[this.cellClass[i]] || '';
  }
  superClassOf(i: number): string {
    return this.meta.superClasses[this.superClass[i]] || '';
  }
  sideOf(i: number): string {
    return SIDES[this.side[i]];
  }
  ntOf(i: number): string {
    return this.meta.nts[this.nt[i]] || '';
  }
  label(i: number): string {
    return this.typeOf(i) || this.classOf(i) || this.superClassOf(i) || 'neuron';
  }

  /**
   * Resolve a selector into neuron indices.
   *  { ids: [...] }                    explicit FlyWire root IDs (missing ones are skipped)
   *  { types: [...], side?: 'left' }   exact cell types
   *  { typePrefix: 'JO-C', side? }     cell types starting with prefix
   */
  select(sel: NeuronSelector): number[] {
    let out: number[] = [];
    if (sel.ids) {
      for (const id of sel.ids) {
        const i = this.idToIndex.get(String(id));
        if (i !== undefined) out.push(i);
      }
    }
    if (sel.types) for (const t of sel.types) for (const i of this.byType.get(t) || []) out.push(i);
    if (sel.typePrefix) {
      const pre = ([] as string[]).concat(sel.typePrefix);
      for (const [t, list] of this.byType) if (pre.some((p) => t.startsWith(p))) for (const i of list) out.push(i);
    }
    if (sel.side) out = out.filter((i) => SIDES[this.side[i]] === sel.side);
    return [...new Set(out)];
  }

  search(query: string, limit = 30): SearchHit[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    if (/^\d{6,}$/.test(q)) {
      const i = this.idToIndex.get(q);
      return i === undefined ? [] : [{ kind: 'neuron', label: `${this.label(i)} · ${this.sideOf(i)}`, indices: [i] }];
    }
    const res: (SearchHit & { score: number })[] = [];
    for (const [t, list] of this.byType) {
      const tl = t.toLowerCase();
      if (tl.includes(q)) res.push({ kind: 'type', label: t, indices: list, score: tl === q ? 0 : tl.startsWith(q) ? 1 : 2 });
    }
    res.sort((a, b) => a.score - b.score || a.label.length - b.label.length);
    return res.slice(0, limit);
  }
}
