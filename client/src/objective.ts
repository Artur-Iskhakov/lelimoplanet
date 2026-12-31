// 🎯 GTA-style objective marker: a light beam in the world, a floating screen marker
// (clamped to the screen edge with an arrow when the target is off-screen) and a label pill.
import * as THREE from 'three';
import { heightAt } from '../../shared/terrain';
import { ARRIVED, pillText, type Target } from '../../shared/objective';

/** the map and the mission cards take this much of the right side: an off-screen marker stops before them */
const HUD_R = 330;
const hexCss = (c: number) => '#' + c.toString(16).padStart(6, '0');

function beamTexture() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 128;
  const x = c.getContext('2d')!; const g = x.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.55, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,1)');
  x.fillStyle = g; x.fillRect(0, 0, 4, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class ObjectiveView {
  target: Target | null = null;
  private group = new THREE.Group();
  private inner: THREE.Mesh; private outer: THREE.Mesh; private ring: THREE.Mesh;
  private mats: THREE.MeshBasicMaterial[];
  private marker: HTMLDivElement; private pill: HTMLDivElement;
  private v = new THREE.Vector3();
  private key = '';
  /** hidden by the player (O) */
  off = false;

  constructor(scene: THREE.Scene, hud: HTMLElement, private camera: THREE.Camera) {
    const tex = beamTexture();
    const mk = (o: number) => new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.mats = [mk(0.9), mk(0.35), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })];
    this.inner = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 70, 10, 1, true).translate(0, 35, 0), this.mats[0]);
    this.outer = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.1, 70, 14, 1, true).translate(0, 35, 0), this.mats[1]);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.1, 32).rotateX(-Math.PI / 2), this.mats[2]);
    this.inner.renderOrder = this.outer.renderOrder = this.ring.renderOrder = 5;
    this.group.add(this.inner, this.outer, this.ring); this.group.visible = false;
    scene.add(this.group);
    this.marker = document.createElement('div'); this.marker.className = 'objmark hidden';
    this.marker.innerHTML = '<i class="arr">▲</i><span class="ic"></span><b class="d"></b>';
    this.pill = document.createElement('div'); this.pill.className = 'objpill glass hidden';
    hud.append(this.marker, this.pill);
  }

  set(t: Target | null) {
    this.target = t;
    const k = t ? `${t.kind}|${t.label}|${t.color}` : '';
    if (k === this.key) return;
    this.key = k;
    if (!t) return;
    for (const m of this.mats) m.color.setHex(t.color);
    this.marker.style.setProperty('--c', hexCss(t.color));
    this.pill.style.setProperty('--c', hexCss(t.color));
    (this.marker.querySelector('.ic') as HTMLElement).textContent = t.icon;
  }

  update(me: { x: number; y: number; z: number }, time: number, hidden: boolean) {
    const t = this.target;
    const d = t ? Math.hypot(t.x - me.x, t.z - me.z) : 0;
    const near0 = t?.kind === 'coin' ? 2.5 : ARRIVED; // a coin is small: its light stays until you almost touch it
    const show = !!t && !this.off && !hidden && d > near0;
    this.group.visible = show; this.marker.classList.toggle('hidden', !show); this.pill.classList.toggle('hidden', !show);
    if (!show || !t) return;
    const gy = Math.max(heightAt(t.x, t.z), -0.5);
    this.group.position.set(t.x, gy, t.z);
    const pulse = 0.75 + Math.sin(time * 3) * 0.25;
    const near = Math.min(1, (d - near0) / 25); // fades as you arrive
    this.mats[0].opacity = 0.85 * pulse * (0.3 + 0.7 * near);
    this.mats[1].opacity = 0.32 * pulse * (0.3 + 0.7 * near);
    this.mats[2].opacity = 0.7 * pulse;
    const s = 1 + Math.min(2.5, d / 60); // stays visible from far away
    this.inner.scale.set(s, 1, s); this.outer.scale.set(s, 1, s);
    this.ring.scale.setScalar(1 + ((time * 0.8) % 1) * 1.5);
    const dist = d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km`;
    (this.marker.querySelector('.d') as HTMLElement).textContent = dist;
    this.pill.innerHTML = `<span class="ic">${t.icon}</span> ${pillText(t)} <b>${dist}</b>`;
    // screen marker
    const W = window.innerWidth, H = window.innerHeight, M = 46, MB = 120; // MB: keep clear of the ability bar
    this.v.set(t.x, gy + 3, t.z).project(this.camera);
    let x = (this.v.x * 0.5 + 0.5) * W, y = (-this.v.y * 0.5 + 0.5) * H;
    const behind = this.v.z > 1;
    if (behind) { x = W - x; y = H; }
    const off = behind || x < M || x > W - M || y < M || y > H - MB;
    let ang = 0;
    if (off) {
      const cx = W / 2, cy = (M + H - MB) / 2, dx = x - cx, dy = y - cy;
      ang = Math.atan2(dx, -dy);
      const k = Math.min((W / 2 - M) / Math.max(1e-3, Math.abs(dx)), ((H - MB - M) / 2) / Math.max(1e-3, Math.abs(dy)));
      x = Math.min(cx + dx * Math.min(1, k), W > 900 ? W - HUD_R : W); y = cy + dy * Math.min(1, k);
    }
    this.marker.classList.toggle('off', off);
    this.marker.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    (this.marker.querySelector('.arr') as HTMLElement).style.transform = `rotate(${ang}rad)`;
  }
}
