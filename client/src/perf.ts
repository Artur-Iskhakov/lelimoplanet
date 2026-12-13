// ?perf=1 HUD (VS-01): p50/p95 frame ms, draw calls, triangles, texture MB. Loaded with a dynamic import only when the
// flag is set, so the normal game never even downloads this file. Dev tool, not a player feature.
import type * as THREE from 'three';

export interface PerfTarget { renderer: THREE.WebGLRenderer; scene: THREE.Scene }
export interface PerfStats { p50: number; p95: number; calls: number; tris: number; texMB: number; frames: number }
export interface PerfHud { begin(): void; frame(now: number): void; stats(): PerfStats }

export const perfOn = () => new URLSearchParams(location.search).has('perf');

/** Rough GPU size of every texture the scenes use: w*h*4 bytes, +1/3 for mipmaps (compressed formats are over-counted, so this is a safe upper bound). */
export function textureMB(scenes: THREE.Scene[]): number {
  const seen = new Set<THREE.Texture>();
  let bytes = 0;
  const add = (t: unknown) => {
    const tex = t as THREE.Texture | null;
    if (!tex || !(tex as { isTexture?: boolean }).isTexture || seen.has(tex)) return;
    seen.add(tex);
    const img = tex.image as { width?: number; height?: number; videoWidth?: number } | undefined;
    const w = img?.width ?? img?.videoWidth ?? 0, h = img?.height ?? 0;
    bytes += w * h * 4 * (tex.generateMipmaps ? 4 / 3 : 1);
  };
  for (const sc of scenes) {
    add(sc.background); add(sc.environment);
    sc.traverse(o => {
      const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
      for (const mat of Array.isArray(m) ? m : m ? [m] : []) for (const v of Object.values(mat)) add(v);
    });
  }
  return bytes / 1048576;
}

export function mountPerf(targets: PerfTarget[], label: string): PerfHud {
  const el = document.createElement('div');
  el.id = 'perf-hud';
  el.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:99999;font:11px/1.35 ui-monospace,monospace;color:#9ff6ff;background:#000a;padding:4px 7px;border-radius:4px;pointer-events:none;white-space:pre';
  document.body.appendChild(el);
  for (const t of targets) t.renderer.info.autoReset = false; // one frame can render several passes: count them all
  const times: number[] = [];
  let last = 0, shown = 0, texMB = 0, texAt = 0, frames = 0;
  let calls = 0, tris = 0;
  const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  const stats = (): PerfStats => ({ p50: pct(times, 0.5), p95: pct(times, 0.95), calls, tris, texMB, frames });
  const hud: PerfHud = {
    begin() { for (const t of targets) t.renderer.info.reset(); },
    frame(now) {
      if (last) { times.push(now - last); if (times.length > 120) times.shift(); }
      last = now; frames++;
      calls = 0; tris = 0;
      for (const t of targets) { calls += t.renderer.info.render.calls; tris += t.renderer.info.render.triangles; }
      if (now - texAt > 1000) { texAt = now; texMB = textureMB(targets.map(t => t.scene)); }
      if (now - shown > 500) {
        shown = now; const s = stats();
        el.textContent = `perf ${label}\nframe p50 ${s.p50.toFixed(1)} ms  p95 ${s.p95.toFixed(1)} ms\ncalls ${s.calls}  tris ${(s.tris / 1000).toFixed(0)}k\ntextures ${s.texMB.toFixed(0)} MB`;
      }
    },
    stats,
  };
  (window as unknown as { __perf: PerfHud }).__perf = hud;
  return hud;
}
