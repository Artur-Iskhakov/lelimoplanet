// Fetch with progress + native gzip decompression (no dependencies).
// Copyright (c) 2026 Ruben Gexhaw. MIT License. (FLY67 © 2026 Ruben Gexhaw, MIT)
// Ported to TypeScript for Leo Planet Neuro Lab.

export type ProgressFn = (loaded: number, total: number) => void;

async function fetchRaw(url: string, onChunk: (n: number) => void): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  if (!res.body?.getReader) {
    const u8 = new Uint8Array(await res.arrayBuffer());
    onChunk(u8.length);
    return u8;
  }
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    n += value.length;
    onChunk(value.length);
  }
  return concat(chunks, n);
}

function concat(chunks: Uint8Array[], n: number = chunks.reduce((s, c) => s + c.length, 0)): Uint8Array {
  const out = new Uint8Array(n);
  let o = 0;
  for (const c of chunks) {
    out.set(c, o);
    o += c.length;
  }
  return out;
}

async function gunzipIfNeeded(u8: Uint8Array): Promise<Uint8Array> {
  // Some hosts transparently decode .gz (Content-Encoding) — only gunzip if still compressed.
  if (u8[0] !== 0x1f || u8[1] !== 0x8b) return u8;
  const stream = new Blob([u8 as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export async function fetchBytes(url: string, onProgress: ProgressFn = () => {}): Promise<Uint8Array> {
  let loaded = 0;
  return gunzipIfNeeded(await fetchRaw(url, (k) => onProgress((loaded += k), 0)));
}

/**
 * Fetch a gzip file stored as several parts (kept under GitHub's 25 MB browser-upload limit).
 * manifestUrl points to a JSON { bytes, parts: [{ file, bytes }] } next to the parts.
 * `manifestUrl` may be relative (e.g. '/neuro/connectome.json'): parts are resolved by plain
 * directory concatenation, which also works inside a Web Worker without `new URL(rel)`.
 */
export async function fetchSplit(manifestUrl: string, onProgress: ProgressFn = () => {}): Promise<Uint8Array> {
  const m = (await (await fetch(manifestUrl)).json()) as { bytes: number; parts: { file: string; bytes: number }[] };
  const dir = manifestUrl.slice(0, manifestUrl.lastIndexOf('/') + 1);
  let loaded = 0;
  const bufs: Uint8Array[] = [];
  for (const p of m.parts) bufs.push(await fetchRaw(dir + p.file, (k) => onProgress((loaded += k), m.bytes)));
  return gunzipIfNeeded(concat(bufs));
}
