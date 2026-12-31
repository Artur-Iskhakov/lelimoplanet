// 🗺️ The big map (key M): the minimap drawn large, with names on the places. The game goes on behind it.
export interface MapSpot { x: number; y: number; icon: string; name: string; /** my own places stand out */ mine?: boolean }
export const BIG = 600;
let box: HTMLDivElement | null = null, cx: CanvasRenderingContext2D | null = null;
export const bigMapOpen = () => !!box && !box.classList.contains('hidden');
export function toggleBigMap(on = !bigMapOpen()) {
  if (!box) {
    if (!on) return;
    box = document.createElement('div'); box.id = 'bigmap'; box.className = 'glass'; box.setAttribute('role', 'img'); box.setAttribute('aria-label', 'Map of the planet');
    box.innerHTML = `<canvas width="${BIG}" height="${BIG}"></canvas><div class="foot"><b>You are the white arrow.</b> <kbd>M</kbd> closes the map &nbsp; ⛏️ ore &nbsp; 🧊 ice</div>`;
    document.body.append(box); cx = box.querySelector('canvas')!.getContext('2d');
  }
  box.classList.toggle('hidden', !on);
}
/** `draw` paints the minimap (`size` pixels wide) into the context it gets; the spots are in the same pixels. */
export function drawBigMap(size: number, draw: (c: CanvasRenderingContext2D) => void, spots: MapSpot[]) {
  if (!cx || !bigMapOpen()) return;
  const k = BIG / size;
  cx.save(); cx.scale(k, k); draw(cx); cx.restore();
  cx.textAlign = 'center'; cx.lineJoin = 'round';
  for (const s of [...spots].sort((a, b) => +!!a.name - +!!b.name)) { // names go on top of the plain icons
    const x = Math.max(60, Math.min(BIG - 60, s.x * k)), y = Math.max(26, Math.min(BIG - 26, s.y * k));
    cx.font = `${s.mine ? 30 : 22}px sans-serif`; cx.textBaseline = 'middle'; cx.fillStyle = '#fff'; cx.fillText(s.icon, x, y);
    if (!s.name) continue;
    cx.font = `800 ${s.mine ? 17 : 14}px 'Exo 2', sans-serif`; cx.textBaseline = 'top';
    cx.strokeStyle = 'rgba(0,0,0,0.85)'; cx.lineWidth = 4; cx.strokeText(s.name, x, y + 14);
    cx.fillStyle = s.mine ? '#7ff6ff' : '#fff'; cx.fillText(s.name, x, y + 14);
  }
}
/** The middle of the biggest group of points (my base): the point with the most others within `r`, then the mean of them. */
export function baseCentre(pts: { x: number; z: number }[], r = 40): { x: number; z: number } | null {
  let best: { x: number; z: number }[] = [];
  for (const p of pts) { const g = pts.filter(q => Math.hypot(q.x - p.x, q.z - p.z) <= r); if (g.length > best.length) best = g; }
  return best.length ? { x: best.reduce((s, p) => s + p.x, 0) / best.length, z: best.reduce((s, p) => s + p.z, 0) / best.length } : null;
}
