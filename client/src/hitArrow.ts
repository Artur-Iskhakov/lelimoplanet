// B1 (first hour): "what hit me?" A red arc around the middle of the screen points to the attacker for 1.5 s,
// and a soft orange chevron warns about a monster that comes from outside the view. No flash: it also shows in Calm lights.
import { arrowAngle, type Pt } from '../../shared/objective';
import { BotKind, type BotSnap } from '../../shared/protocol';

/** How long the red arc stays, seconds. */
export const HIT_SECS = 1.5;
/** A monster this close, outside the view, gets a chevron. At most THREAT_MAX of them. */
export const THREAT_M = 10, THREAT_MAX = 2;
/** Slower than this towards me is not "coming", metres per second. */
const COMING = 0.6;

export interface Threat { x: number; z: number; vx: number; vz: number; kind: number; wind: boolean; inView: boolean }

/** The monsters to warn about, nearest first: hostile, near, not on the screen, and coming at me or winding up. */
export function pickThreats(me: Pt, list: Iterable<Threat>): Threat[] {
  const out: { t: Threat; d: number }[] = [];
  for (const t of list) {
    if (t.kind === BotKind.Zip || t.inView) continue; // a Zipbot runs away with coins, it does not attack
    const dx = me.x - t.x, dz = me.z - t.z, d = Math.hypot(dx, dz);
    if (d >= THREAT_M) continue;
    const coming = d > 0.01 && (t.vx * dx + t.vz * dz) / d > COMING;
    if (t.wind || coming) out.push({ t, d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, THREAT_MAX).map(o => o.t);
}

/** Where a pointer stands on an oval around the middle of the screen (angle: clockwise from "up"). */
export function onOval(angle: number, w: number, h: number): { x: number; y: number } {
  const rx = Math.max(120, Math.min(w / 2 - 330, 440)), ry = Math.max(100, Math.min(h / 2 - 150, 250));
  return { x: w / 2 + Math.sin(angle) * rx, y: h / 2 - Math.cos(angle) * ry };
}

type BotEntry = { snap: BotSnap; view: { root: { position: { x: number; y: number; z: number } } }; ip: { buf: { t: number; x: number; z: number }[] } };
type Cam = { x: number; y: number; z: number };

export class HitArrows {
  private box: HTMLDivElement;
  private arcs: { el: HTMLDivElement; x: number; z: number; until: number }[] = [];
  private chevs: HTMLDivElement[] = [];
  private list: Threat[] = [];

  /** `project` turns a world point into screen space (-1..1 on x and y, z > 1 = behind the camera). */
  constructor(hud: HTMLElement, private project: (x: number, y: number, z: number) => Cam) {
    this.box = document.createElement('div'); this.box.id = 'hitfx'; this.box.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 3; i++) {
      const el = document.createElement('div'); el.className = 'hitarc hidden';
      el.innerHTML = '<svg viewBox="-100 -100 200 200" width="300" height="300"><path d="M -57.4 -81.9 A 100 100 0 0 1 57.4 -81.9" /><path class="tip" d="M -16 -96 L 0 -116 L 16 -96 Z" /></svg>';
      this.box.append(el); this.arcs.push({ el, x: 0, z: 0, until: 0 });
    }
    for (let i = 0; i < THREAT_MAX; i++) {
      const el = document.createElement('div'); el.className = 'threat hidden'; el.innerHTML = '<i>▲</i>';
      this.box.append(el); this.chevs.push(el);
    }
    hud.append(this.box);
  }

  /** I was hit from this place (kb.from). */
  hit(from: [number, number], now = performance.now()) {
    const a = this.arcs.reduce((m, c) => (c.until < m.until ? c : m));
    a.x = from[0]; a.z = from[1]; a.until = now + HIT_SECS * 1000;
    a.el.classList.remove('hidden', 'out'); a.el.style.animation = 'none'; void a.el.offsetWidth; a.el.style.animation = '';
  }

  /** Every frame. `quiet`: nothing is shown (a panel is open, I am down, Peaceful mode for the chevrons). */
  update(me: Pt, camYaw: number, bots: Iterable<BotEntry>, hidden: boolean, peace: boolean, now = performance.now()) {
    for (const a of this.arcs) {
      if (!a.until) continue;
      if (now > a.until || hidden) { a.until = 0; a.el.classList.add('hidden'); continue; }
      a.el.classList.toggle('out', a.until - now < 350);
      a.el.style.transform = `translate(-50%, -50%) rotate(${arrowAngle(me, a, camYaw).toFixed(3)}rad)`;
    }
    this.list.length = 0;
    if (!hidden && !peace) for (const b of bots) {
      if (b.snap[8] !== 1) continue;
      const p = b.view.root.position;
      if (Math.abs(p.x - me.x) > THREAT_M || Math.abs(p.z - me.z) > THREAT_M) continue;
      const n = b.ip.buf.length, s1 = b.ip.buf[n - 1], s0 = b.ip.buf[n - 2];
      const dt = s0 && s1 ? (s1.t - s0.t) / 1000 : 0, v = this.project(p.x, p.y + 1, p.z);
      this.list.push({ x: p.x, z: p.z, vx: dt > 0 ? (s1.x - s0.x) / dt : 0, vz: dt > 0 ? (s1.z - s0.z) / dt : 0, kind: b.snap[1], wind: b.snap[10] === 1, inView: v.z < 1 && Math.abs(v.x) < 0.92 && Math.abs(v.y) < 0.92 });
    }
    const th = this.list.length ? pickThreats(me, this.list) : this.list;
    for (let i = 0; i < this.chevs.length; i++) {
      const el = this.chevs[i], t = th[i];
      el.classList.toggle('hidden', !t);
      if (!t) continue;
      const ang = arrowAngle(me, t, camYaw), at = onOval(ang, window.innerWidth, window.innerHeight);
      el.classList.toggle('wind', t.wind);
      el.style.transform = `translate(${at.x.toFixed(0)}px, ${at.y.toFixed(0)}px) rotate(${ang.toFixed(3)}rad)`;
    }
  }
}
