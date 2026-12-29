// 🚀 The first three panels of the story comic happen in space: the crowded Home Planet, the flight to Leo Planet, the meteor storm.
// A small scene of its own (built when the story starts, thrown away when it ends). Leo Planet's globe is painted from the real game map.
import * as THREE from 'three';
import { WORLD_HALF, VOLCANO } from '../../shared/config';
import { biomeAt, heightAt } from '../../shared/terrain';
import { disposeTree } from './dispose';

/** Comic panels 0, 1 and 2 are shown in space; from panel 3 on the camera is on the planet. */
export const SPACE_PANELS = 3;

const canvasTex = (w: number, h: number, paint: (x: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
};

/** A soft glow at the edge of a globe (the air around it). */
function air(r: number, color: number) {
  return new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(color) } },
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 c; varying vec3 vN; varying vec3 vV; void main(){ float k = pow(clamp(-dot(normalize(vN), normalize(vV)) * 1.9, 0.0, 1.0), 3.0); gl_FragColor = vec4(c * k, k); }',
  }));
}

/** A tail of light: an open cone along +Y, bright at y = 0 and gone at its tip (additive: black = nothing). */
function tail(r: number, len: number, color: number) {
  const g = new THREE.ConeGeometry(r, len, 16, 6, true).translate(0, len / 2, 0), p = g.attributes.position, col = new Float32Array(p.count * 3), c = new THREE.Color(color);
  for (let i = 0; i < p.count; i++) { const k = (1 - p.getY(i) / len) ** 2; col.set([c.r * k, c.g * k, c.b * k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
const glow = (opacity: number) => new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });

export class IntroSpace {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
  private rnd: () => number;
  private home = new THREE.Group();
  private homeBall!: THREE.Mesh;
  private traffic!: THREE.InstancedMesh;
  private lanes: { r: number; a: number; v: number; q: THREE.Quaternion }[] = [];
  private leo = new THREE.Group();
  private clouds!: THREE.Mesh;
  private giant = new THREE.Group();
  private ship = new THREE.Group();
  private flame!: THREE.Mesh;
  private rocks!: THREE.InstancedMesh;
  private tails!: THREE.InstancedMesh;
  private fall: { x: number; y: number; z: number; v: number; s: number; at: number }[] = [];
  private sparks!: THREE.Points;
  private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private q = new THREE.Quaternion(); private s = new THREE.Vector3();

  constructor() {
    let seed = 7;
    this.rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // its own numbers: the page's random stream is not touched
    this.scene.background = new THREE.Color(0x04060f);
    const sun = new THREE.DirectionalLight(0xfff2df, 4.2); sun.position.set(-8, 5, 7);
    this.scene.add(sun, new THREE.AmbientLight(0x6a84c8, 0.35));
    this.makeStars(); this.makeHome(); this.makeLeo(); this.makeShip(); this.makeStorm();
  }

  private makeStars() {
    const n = 1600, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const z = this.rnd() * 2 - 1, a = this.rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z);
      pos.set([r * Math.cos(a) * 600, z * 600, r * Math.sin(a) * 600], i * 3);
      c.setHSL(0.55 + this.rnd() * 0.12, 0.5, 0.45 + this.rnd() * 0.55); col.set([c.r, c.g, c.b], i * 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.scene.add(new THREE.Points(g, new THREE.PointsMaterial({ size: 1.8, sizeAttenuation: false, vertexColors: true })));
  }

  /** Home Planet is full: city lights everywhere and ships all around it. */
  private makeHome() {
    const W = 1024, H = 512, rnd = this.rnd;
    const towns = Array.from({ length: 90 }, () => ({ x: rnd() * W, y: H * (0.14 + rnd() * 0.72), r: 14 + rnd() * 46 }));
    const land = canvasTex(W, H, x => {
      x.fillStyle = '#3d4f6e'; x.fillRect(0, 0, W, H);
      for (const t of towns) { x.fillStyle = ['#8a7a68', '#9a8872', '#77695c'][Math.floor(rnd() * 3)]; x.beginPath(); x.ellipse(t.x, t.y, t.r * 1.5, t.r, rnd() * 3, 0, 7); x.fill(); }
    });
    const lights = canvasTex(W, H, x => {
      x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
      for (const t of towns) for (let i = 0; i < t.r * 3.2; i++) {
        const a = rnd() * 6.3, d = Math.sqrt(rnd()) * t.r;
        x.fillStyle = rnd() < 0.75 ? '#ffc76a' : '#fff0cc'; x.fillRect(t.x + Math.cos(a) * d * 1.5, t.y + Math.sin(a) * d, 1.6, 1.6);
      }
    });
    this.homeBall = new THREE.Mesh(new THREE.SphereGeometry(10, 64, 40), new THREE.MeshStandardMaterial({ map: land, emissiveMap: lights, emissive: 0xffffff, emissiveIntensity: 2.4, roughness: 0.9 }));
    this.traffic = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.09, 0.09), new THREE.MeshBasicMaterial({ color: 0xcfe9ff }), 110);
    this.traffic.frustumCulled = false;
    for (let i = 0; i < this.traffic.count; i++) this.lanes.push({ r: 11.2 + Math.floor(rnd() * 4) * 0.8, a: rnd() * 6.3, v: 0.12 + rnd() * 0.12, q: new THREE.Quaternion().setFromEuler(new THREE.Euler((Math.floor(rnd() * 3) - 1) * 0.5, 0, (Math.floor(rnd() * 3) - 1) * 0.45)) });
    this.home.add(this.homeBall, this.traffic, air(10.9, 0xb08a60));
    this.scene.add(this.home);
  }

  /** Leo Planet: the game's own map (island, volcano, ice) on an ocean globe, with the ringed giant behind it. */
  private makeLeo() {
    const W = 2048, H = 1024, iw = 320, ih = 264, rnd = this.rnd;
    const map = canvasTex(W, H, x => {
      x.fillStyle = '#16618c'; x.fillRect(0, 0, W, H);
      const small = document.createElement('canvas'); small.width = iw; small.height = ih; // painted small, then drawn bigger with soft edges
      const sx = small.getContext('2d')!, img = sx.createImageData(iw, ih);
      for (let j = 0; j < ih; j++) for (let i = 0; i < iw; i++) {
        const wx = (i / iw * 2 - 1) * WORLD_HALF, wz = (j / ih * 2 - 1) * WORLD_HALF, h = heightAt(wx, wz), b = biomeAt(wx, wz);
        const edge = Math.min(1, Math.min(i, j, iw - 1 - i, ih - 1 - j) / 24);
        let c = h < -0.3 ? [22 + 26 * Math.max(0, 1 + h / 5) * edge, 97 + 60 * Math.max(0, 1 + h / 5) * edge, 140 + 34 * Math.max(0, 1 + h / 5) * edge]
          : b === 3 ? [84, 60, 54] : b === 4 ? [226, 238, 250] : h < 1.2 ? [228, 204, 146] : h > 21 ? [240, 244, 250] : b === 1 ? [136, 100, 196] : b === 2 ? [222, 182, 112] : [84, 168, 72];
        if (b === 3 && Math.hypot(wx - VOLCANO.x, wz - VOLCANO.z) < 14) c = [255, 120, 40];
        const o = (j * iw + i) * 4; img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
      }
      sx.putImageData(img, 0, 0);
      x.imageSmoothingQuality = 'high'; x.drawImage(small, (W - 800) / 2, (H - 660) / 2, 800, 660);
    });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(14, 64, 40), new THREE.MeshStandardMaterial({ map, roughness: 0.75 }));
    ball.rotation.y = -Math.PI / 2; // the middle of the map looks at the camera
    const sky = canvasTex(512, 256, x => {
      x.clearRect(0, 0, 512, 256);
      for (let i = 0; i < 46; i++) { // little puffs in long streaks
        const cx = rnd() * 512, cy = 30 + rnd() * 196;
        for (let k = 0; k < 9; k++) { x.fillStyle = `rgba(255,255,255,${0.1 + rnd() * 0.16})`; x.beginPath(); x.ellipse(cx + (rnd() - 0.5) * 60, cy + (rnd() - 0.5) * 9, 6 + rnd() * 13, 2 + rnd() * 4, 0, 0, 7); x.fill(); }
      }
    });
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(14.25, 48, 32), new THREE.MeshStandardMaterial({ map: sky, transparent: true, depthWrite: false, roughness: 1 }));
    this.leo.add(ball, this.clouds, air(15.4, 0x58b8ff)); this.leo.position.set(9, 0, -34);
    const bands = canvasTex(8, 128, x => { for (let i = 0; i < 128; i++) { const k = Math.sin(i * 0.31) * 0.5 + Math.sin(i * 0.83) * 0.3; x.fillStyle = `rgb(${205 + k * 26},${168 + k * 22},${192 + k * 18})`; x.fillRect(0, i, 8, 1); } });
    const ringMap = canvasTex(256, 4, x => { for (let i = 0; i < 256; i++) { const a = Math.max(0, Math.sin((i / 256) * Math.PI)) * (0.45 + 0.4 * Math.sin(i * 0.21) * Math.sin(i * 0.057)); x.fillStyle = `rgba(236,214,232,${a})`; x.fillRect(i, 0, 1, 4); } });
    const rg = new THREE.RingGeometry(52, 88, 96, 1), rp = rg.attributes.position, uv = rg.attributes.uv;
    for (let i = 0; i < rp.count; i++) uv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - 52) / 36, 0.5);
    const ring = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ map: ringMap, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.set(-1.25, 0.28, 0);
    this.giant.add(new THREE.Mesh(new THREE.SphereGeometry(40, 48, 32), new THREE.MeshStandardMaterial({ map: bands, roughness: 1 })), ring);
    this.giant.position.set(-105, 48, -230);
    this.scene.add(this.leo, this.giant);
  }

  /** The landing pod: the same shape as the rocket that stands on the plaza (plaza.ts buildPod). Its nose is +Y. */
  private makeShip() {
    const shell = new THREE.MeshStandardMaterial({ color: 0xf1ede4, roughness: 0.4 }), dark = new THREE.MeshStandardMaterial({ color: 0x2b3142, roughness: 0.6 }), gold = new THREE.MeshStandardMaterial({ color: 0xe0a030, roughness: 0.35 });
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y - 2, z); this.ship.add(o); return o; };
    add(new THREE.LatheGeometry([[0, 0.45], [0.6, 0.45], [0.95, 0.9], [1.08, 2.0], [0.92, 3.1], [0.55, 3.8], [0, 4.4]].map(([r, y]) => new THREE.Vector2(r, y)), 28), shell);
    add(new THREE.CylinderGeometry(1.09, 1.09, 0.16, 28), gold, 0, 2.55);
    add(new THREE.CylinderGeometry(0.5, 0.68, 0.4, 20), dark, 0, 0.3);
    const fin = new THREE.Shape(); fin.moveTo(0.9, 1.6); fin.lineTo(1.8, 0.2); fin.lineTo(1.8, -0.1); fin.lineTo(0.85, 0.7); fin.closePath();
    for (let k = 0; k < 3; k++) { const f = add(new THREE.ExtrudeGeometry(fin, { depth: 0.12, bevelEnabled: false }), dark); f.rotation.y = (k / 3) * Math.PI * 2 + Math.PI / 6; }
    for (const s of [1, -1]) { // a window on both sides, so one always looks at the camera
      const rim = add(new THREE.CylinderGeometry(0.46, 0.46, 0.14, 20), gold, 0, 1.95, 1.02 * s); rim.rotation.x = Math.PI / 2;
      const win = add(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 20), new THREE.MeshBasicMaterial({ color: 0xffd890 }), 0, 1.95, 1.1 * s); win.rotation.x = Math.PI / 2;
    }
    this.flame = add(tail(0.5, 5, 0xffa040).rotateX(Math.PI), glow(1), 0, 0.15);
    this.ship.scale.setScalar(0.62);
    this.scene.add(this.ship);
  }

  private makeStorm() {
    const n = 34, rnd = this.rnd;
    this.rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), new THREE.MeshStandardMaterial({ color: 0x8a6a58, roughness: 1, flatShading: true, emissive: 0xff5a18, emissiveIntensity: 0.35 }), n);
    this.tails = new THREE.InstancedMesh(tail(0.46, 9, 0xff8a34), glow(0.7), n);
    this.rocks.frustumCulled = this.tails.frustumCulled = false;
    for (let i = 0; i < n; i++) this.fall.push({ x: (rnd() - 0.5) * 44, y: (rnd() - 0.5) * 22, z: i % 3 ? -6 - rnd() * 18 : 2.5 + rnd() * 2, v: 15 + rnd() * 13, s: 0.4 + rnd() * 1.1, at: rnd() * 60 });
    const pos = new Float32Array(90 * 3); for (let i = 0; i < pos.length; i++) pos[i] = rnd() * 2 - 1;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.sparks = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffb050, size: 0.13, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.sparks.frustumCulled = false;
    this.scene.add(this.rocks, this.tails, this.sparks);
  }

  /** panel 0..2, t = seconds since the panel opened. `calm`: no shaking. */
  update(panel: number, t: number, aspect: number, calm: boolean) {
    const cam = this.camera;
    if (cam.aspect !== aspect) { cam.aspect = aspect; cam.updateProjectionMatrix(); }
    this.home.visible = panel === 0; this.leo.visible = this.giant.visible = this.ship.visible = panel > 0;
    this.rocks.visible = this.tails.visible = panel === 2;
    this.sparks.visible = false;
    if (panel === 0) {
      this.homeBall.rotation.y = 0.6 + t * 0.05;
      this.lanes.forEach((l, i) => {
        const a = l.a + t * l.v;
        this.p.set(Math.cos(a) * l.r, 0, Math.sin(a) * l.r).applyQuaternion(l.q);
        this.q.copy(l.q).multiply(new THREE.Quaternion().setFromAxisAngle(this.s.set(0, 1, 0), -a - Math.PI / 2));
        this.traffic.setMatrixAt(i, this.m.compose(this.p, this.q, this.s.set(1, 1, 1)));
      });
      this.traffic.instanceMatrix.needsUpdate = true;
      cam.position.set(4 - t * 0.35, 3, 27 - t * 0.7); cam.lookAt(0, -2.6, 0);
      return;
    }
    this.clouds.rotation.y = t * 0.025;
    const storm = panel === 2, hit = storm ? Math.max(0, 1 - Math.abs(t - 3) / 1.2) : 0;
    this.leo.position.set(9, -1, storm ? -27 : -38 + t * 0.9);
    this.ship.position.set(storm ? -1 : -6 + t * 0.55, (storm ? 0.6 : -0.6) + Math.sin(t * 1.4) * 0.15, 0);
    this.ship.quaternion.setFromUnitVectors(this.s.set(0, 1, 0), this.p.set(0.86, storm ? -0.12 : 0.05, -0.5).normalize());
    if (storm && !calm) this.ship.rotateX(Math.sin(t * 9) * (0.05 + hit * 0.22)).rotateZ(Math.sin(t * 7) * (0.04 + hit * 0.2));
    this.flame.scale.set(1, 0.85 + Math.sin(t * 31) * 0.12, 1);
    if (storm) {
      const down = this.q.setFromUnitVectors(this.s.set(0, 1, 0), this.p.set(0.8, 0.6, 0)).clone(); // the tail points back to where the rock came from
      this.fall.forEach((f, i) => {
        const d = ((f.at + t * f.v) % 60) - 30;
        this.p.set(f.x - d * 0.8, f.y - d * 0.6, f.z);
        this.rocks.setMatrixAt(i, this.m.compose(this.p, this.q.setFromAxisAngle(this.s.set(0.6, 0.8, 0), t * 2 + i), this.s.setScalar(f.s)));
        this.tails.setMatrixAt(i, this.m.compose(this.p, down, this.s.setScalar(f.s)));
      });
      this.rocks.instanceMatrix.needsUpdate = this.tails.instanceMatrix.needsUpdate = true;
      if (t > 3 && t < 5) { this.sparks.visible = true; this.sparks.position.copy(this.ship.position); this.sparks.scale.setScalar(0.4 + (t - 3) * 3.2); (this.sparks.material as THREE.PointsMaterial).opacity = Math.max(0, 1 - (t - 3) / 1.8); }
    }
    cam.position.set(storm ? 0.5 : -1 + t * 0.2, 1.4, storm ? 11 : 13);
    if (hit && !calm) { cam.position.x += Math.sin(t * 53) * 0.1 * hit; cam.position.y += Math.cos(t * 47) * 0.1 * hit; }
    cam.lookAt(storm ? 0.8 : 0.5, storm ? -0.9 : -1.2, 0);
  }

  dispose() { disposeTree(this.scene); }
}
