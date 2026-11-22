import { shared, disposeTree } from './dispose';
import * as THREE from 'three';
import { glowTexture } from './models';

/** One big pooled particle system: sparks, dust, embers. Cheap: a single draw call. */
class Particles {
  readonly max = 3000;
  pos = new Float32Array(this.max * 3);
  vel = new Float32Array(this.max * 3);
  col = new Float32Array(this.max * 3);
  life = new Float32Array(this.max);
  maxLife = new Float32Array(this.max);
  grav = new Float32Array(this.max);
  drag = new Float32Array(this.max);
  size = new Float32Array(this.max);
  private next = 0;
  points: THREE.Points;
  constructor(scene: THREE.Scene) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: glowTexture('#ffffff') }, scale: { value: 500 } },
      vertexShader: `attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale;
        void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position,1.0);
          if (size <= 0.0 || mv.z > -0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; return; }
          gl_PointSize = clamp(size * scale / -mv.z, 1.0, 48.0); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * 2.0, t.a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }
  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: THREE.Color, life: number, size: number, grav = 12, drag = 1.5) {
    const i = this.next; this.next = (this.next + 1) % this.max;
    this.pos.set([x, y, z], i * 3); this.vel.set([vx, vy, vz], i * 3);
    this.col.set([color.r, color.g, color.b], i * 3);
    this.life[i] = life; this.maxLife[i] = life; this.size[i] = size; this.grav[i] = grav; this.drag[i] = drag;
  }
  update(dt: number) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) { if (this.size[i] !== 0) this.size[i] = 0; continue; }
      this.life[i] -= dt;
      const k = i * 3, d = Math.exp(-this.drag[i] * dt);
      this.vel[k] *= d; this.vel[k + 1] = this.vel[k + 1] * d - this.grav[i] * dt; this.vel[k + 2] *= d;
      this.pos[k] += this.vel[k] * dt; this.pos[k + 1] += this.vel[k + 1] * dt; this.pos[k + 2] += this.vel[k + 2] * dt;
      if (this.life[i] <= 0) this.size[i] = 0;
      else { const f = this.life[i] / this.maxLife[i]; this.size[i] *= 0.985 + 0.015 * f; }
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.size.needsUpdate = true; g.attributes.color.needsUpdate = true;
  }
}

interface Beam { group: THREE.Group; life: number; max: number; }
interface Floater { sprite: THREE.Sprite; life: number; vy: number; }
interface Ring { mesh: THREE.Mesh; life: number; max: number; size: number; }
interface Bomb { obj: THREE.Sprite; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; warn: THREE.Mesh; onImpact: () => void; }
interface Flyer { obj: THREE.Object3D; from: THREE.Vector3; to: () => THREE.Vector3; t: number; dur: number; }
interface Meteor { obj: THREE.Group; from: THREE.Vector3; to: THREE.Vector3; t: number; dur: number; warn: THREE.Mesh; onImpact: () => void; }

export class Fx {
  parts: Particles;
  private beams: Beam[] = [];
  private floaters: Floater[] = [];
  private rings: Ring[] = [];
  private meteors: Meteor[] = [];
  private flyers: Flyer[] = [];
  private bombs: Bomb[] = [];
  private rockets: { obj: THREE.Group; t: number }[] = [];
  private beamGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  private ringGeo = shared(new THREE.RingGeometry(0.85, 1, 64).rotateX(-Math.PI / 2));
  private tmpC = new THREE.Color();

  constructor(private scene: THREE.Scene) { this.parts = new Particles(scene); }

  burst(x: number, y: number, z: number, color: number, n = 40, speed = 7, size = 0.35, grav = 10) {
    const c = this.tmpC.setHex(color);
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(speed * (0.3 + Math.random() * 0.7));
      v.y = Math.abs(v.y) * 0.8 + speed * 0.25;
      this.parts.emit(x, y, z, v.x, v.y, v.z, c, 0.5 + Math.random() * 0.6, size * (0.6 + Math.random() * 0.8), grav, 2);
    }
  }

  dust(x: number, y: number, z: number, n = 6, color = 0x9a8a78) {
    const c = this.tmpC.setHex(color).multiplyScalar(0.25);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, s = 1 + Math.random() * 2;
      this.parts.emit(x + Math.cos(a) * 0.3, y + 0.1, z + Math.sin(a) * 0.3, Math.cos(a) * s, 0.6 + Math.random(), Math.sin(a) * s, c, 0.6 + Math.random() * 0.4, 0.9, -0.4, 3);
    }
  }

  trail(x: number, y: number, z: number, color: number, size = 0.5) {
    this.parts.emit(x, y, z, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, this.tmpC.setHex(color), 0.35 + Math.random() * 0.2, size, 0, 2);
  }

  beam(from: number[], to: number[], color = 0x6ff4ff, width = 0.06) {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const g = new THREE.Group();
    const core = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    core.scale.set(width * 0.45, width * 0.45, 1);
    const glow = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.set(width * 2.2, width * 2.2, 1);
    g.add(core, glow);
    g.position.copy(a); g.lookAt(b); g.scale.set(1, 1, a.distanceTo(b));
    this.scene.add(g);
    this.beams.push({ group: g, life: 0.16, max: 0.16 });
    // muzzle flash + sparks along the beam
    const c = this.tmpC.setHex(color);
    for (let i = 0; i < 6; i++) this.parts.emit(a.x, a.y, a.z, (Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3, c, 0.15, 0.6, 0, 4);
    for (let i = 0; i < 10; i++) { const p = a.clone().lerp(b, Math.random()); this.parts.emit(p.x, p.y, p.z, (Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5), c, 0.25, 0.25, 0, 2); }
  }

  ring(x: number, y: number, z: number, color: number, size: number, dur = 0.6) {
    const m = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    m.position.set(x, y + 0.15, z); m.scale.setScalar(0.1);
    this.scene.add(m);
    this.rings.push({ mesh: m, life: dur, max: dur, size });
  }

  floatText(text: string, x: number, y: number, z: number, color = '#ffd25a', scale = 1) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 80;
    const g = c.getContext('2d')!;
    g.font = '700 58px Rajdhani, system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 7; g.strokeStyle = 'rgba(5,8,18,0.9)'; g.strokeText(text, 128, 40); g.fillStyle = color; g.fillText(text, 128, 40);
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    s.scale.set(2.4 * scale, 0.75 * scale, 1); s.position.set(x + (Math.random() - 0.5) * 0.6, y, z); s.renderOrder = 12;
    this.scene.add(s);
    this.floaters.push({ sprite: s, life: 1.2, vy: 2.4 });
  }

  /** A burning meteor that flies in from the sky and lands at (x,y,z) after `eta` seconds. */
  meteor(x: number, y: number, z: number, eta: number, onImpact: () => void) {
    const obj = new THREE.Group();
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4, 1), new THREE.MeshStandardMaterial({ color: 0x2a1a10, emissive: 0xff5010, emissiveIntensity: 2.5, flatShading: true }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#ff8a3a'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.setScalar(14);
    obj.add(rock, glow);
    const to = new THREE.Vector3(x, Math.max(y, 0), z);
    const dir = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    const from = to.clone().add(dir.multiplyScalar(260)).setY(to.y + 380);
    obj.position.copy(from);
    this.scene.add(obj);
    const warn = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3a1a).multiplyScalar(2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    warn.position.set(x, Math.max(y, 0) + 0.2, z); warn.scale.setScalar(7);
    this.scene.add(warn);
    this.meteors.push({ obj, from, to, t: 0, dur: eta, warn, onImpact });
  }

  impact(x: number, y: number, z: number) {
    const yy = Math.max(y, 0);
    this.burst(x, yy + 1, z, 0xff7a2a, 160, 16, 0.7, 14);
    this.burst(x, yy + 1, z, 0xffd27a, 60, 9, 0.4, 6);
    for (let i = 0; i < 40; i++) this.dust(x + (Math.random() - 0.5) * 6, yy, z + (Math.random() - 0.5) * 6, 2, 0x5a4a40);
    this.ring(x, yy, z, 0xffa040, 22, 0.8);
    this.ring(x, yy, z, 0xff5010, 12, 0.5);
  }

  /** An object that flies in an arc to a moving target (coins to the player), then disappears. */
  fly(obj: THREE.Object3D, from: THREE.Vector3, to: () => THREE.Vector3, dur = 0.35) {
    obj.position.copy(from); this.scene.add(obj);
    this.flyers.push({ obj, from: from.clone(), to, t: 0, dur });
  }

  /** A lava bomb flying in an arc from (fx,fy,fz) to (x,y,z), landing after `dur` seconds. */
  bomb(from: THREE.Vector3, x: number, y: number, z: number, dur: number, onImpact: () => void) {
    const obj = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#ff7a2a'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    obj.scale.setScalar(2.4); obj.position.copy(from);
    const warn = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3a1a).multiplyScalar(2), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    warn.position.set(x, y + 0.2, z); warn.scale.setScalar(3.2);
    this.scene.add(obj, warn);
    this.bombs.push({ obj, from: from.clone(), to: new THREE.Vector3(x, y, z), t: 0, dur, warn, onImpact });
  }

  /** Ambient life around the player: fireflies at night, pollen by day, snow in the Ice Caves, embers at the volcano. */
  ambient(x: number, y: number, z: number, night: number, dt: number, biome = 0) {
    if (biome === 4 || biome === 3) {
      const n = Math.random() < dt * 40 ? 2 : 0;
      for (let i = 0; i < n; i++) {
        const px = x + (Math.random() - 0.5) * 40, pz = z + (Math.random() - 0.5) * 40;
        if (biome === 4) this.parts.emit(px, y + 10 + Math.random() * 6, pz, (Math.random() - 0.5) * 0.8, -2 - Math.random(), (Math.random() - 0.5) * 0.8, this.tmpC.setHex(0xffffff).multiplyScalar(0.35), 6, 0.16, 0, 0.1);
        else this.parts.emit(px, y + Math.random() * 3, pz, (Math.random() - 0.5) * 0.6, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 0.6, this.tmpC.setHex(0xff6a1a), 2 + Math.random() * 2, 0.18, -0.1, 0.3);
      }
      return;
    }
    const n = Math.random() < dt * (night > 0.5 ? 14 : 5) ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28, r = 3 + Math.random() * 18;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, py = y + 0.3 + Math.random() * 2.5;
      if (night > 0.5) this.parts.emit(px, py, pz, (Math.random() - 0.5) * 0.6, (Math.random() - 0.3) * 0.4, (Math.random() - 0.5) * 0.6, this.tmpC.setHex(Math.random() < 0.7 ? 0xc8ff6a : 0x6affd8), 3 + Math.random() * 3, 0.22, -0.02, 0.2);
      else this.parts.emit(px, py, pz, 0.4 + Math.random() * 0.3, (Math.random() - 0.3) * 0.2, (Math.random() - 0.5) * 0.3, this.tmpC.setHex(0x8a8060).multiplyScalar(0.35), 4, 0.12, -0.03, 0.1);
    }
  }

  /** 📦 a small cargo rocket takes off from Libi Planet and flies home */
  cargoRocket(x: number, y: number, z: number) {
    const obj = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 1.6, 12), new THREE.MeshStandardMaterial({ color: 0xf2f3f6, roughness: 0.35 }));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.6, 12), new THREE.MeshStandardMaterial({ color: 0xe0503a, roughness: 0.5 })); nose.position.y = 1.1;
    const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture('#ffb040'), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); flame.position.y = -1.1; flame.scale.setScalar(1.8);
    obj.add(body, nose, flame); obj.position.set(x + 0.5, y + 1.4, z - 0.6);
    this.scene.add(obj); this.rockets.push({ obj, t: 0 });
    this.burst(x, y + 0.5, z, 0xffd25a, 25, 5, 0.4, 2);
  }

  update(dt: number) {
    this.parts.update(dt);
    for (let i = this.rockets.length - 1; i >= 0; i--) {
      const r = this.rockets[i]; r.t += dt;
      r.obj.position.y += dt * (4 + r.t * r.t * 14); r.obj.rotation.z = Math.min(0.35, r.t * 0.08);
      if (Math.random() < 0.8) this.trail(r.obj.position.x, r.obj.position.y - 1.2, r.obj.position.z, Math.random() < 0.5 ? 0xffb040 : 0xdddddd, 0.7);
      if (r.t > 4) { disposeTree(r.obj); this.rockets.splice(i, 1); }
    }
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]; b.t += dt;
      const k = Math.min(1, b.t / b.dur);
      b.obj.position.lerpVectors(b.from, b.to, k); b.obj.position.y += Math.sin(k * Math.PI) * (12 + b.from.distanceTo(b.to) * 0.3);
      if (Math.random() < 0.7) this.trail(b.obj.position.x, b.obj.position.y, b.obj.position.z, Math.random() < 0.5 ? 0xff6a1a : 0x553322, 0.9);
      (b.warn.material as THREE.MeshBasicMaterial).opacity = 0.3 + Math.sin(b.t * 12) * 0.2;
      if (k >= 1) {
        this.scene.remove(b.obj, b.warn); (b.warn.material as THREE.Material).dispose(); b.obj.material.dispose();
        this.burst(b.to.x, b.to.y + 0.5, b.to.z, 0xff7a2a, 40, 9, 0.45, 12); this.ring(b.to.x, b.to.y, b.to.z, 0xff5010, 5, 0.35);
        b.onImpact(); this.bombs.splice(i, 1);
      }
    }
    for (let i = this.flyers.length - 1; i >= 0; i--) {
      const f = this.flyers[i]; f.t += dt;
      const k = Math.min(1, f.t / f.dur), e = k * k * (3 - 2 * k);
      const to = f.to();
      f.obj.position.lerpVectors(f.from, to, e); f.obj.position.y += Math.sin(k * Math.PI) * 1.2;
      f.obj.rotation.y += dt * 20; f.obj.scale.setScalar(1 - k * 0.6);
      if (k >= 1) { this.scene.remove(f.obj); this.flyers.splice(i, 1); this.trail(to.x, to.y, to.z, 0xffd25a, 0.6); }
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.life -= dt;
      const k = Math.max(0, b.life / b.max);
      b.group.children.forEach(c => { ((c as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = k * (c === b.group.children[0] ? 1 : 0.55); });
      b.group.scale.x = b.group.scale.y = 0.5 + k * 0.5;
      if (b.life <= 0) { this.scene.remove(b.group); b.group.children.forEach(c => ((c as THREE.Mesh).material as THREE.Material).dispose()); this.beams.splice(i, 1); }
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i]; f.life -= dt;
      f.sprite.position.y += f.vy * dt; f.vy *= Math.exp(-dt * 2);
      f.sprite.material.opacity = Math.min(1, f.life / 0.4);
      if (f.life <= 0) { this.scene.remove(f.sprite); f.sprite.material.map?.dispose(); f.sprite.material.dispose(); this.floaters.splice(i, 1); }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.life -= dt;
      const k = 1 - r.life / r.max;
      r.mesh.scale.setScalar(0.1 + r.size * (1 - Math.pow(1 - k, 3)));
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 1 - k;
      if (r.life <= 0) { this.scene.remove(r.mesh); (r.mesh.material as THREE.Material).dispose(); this.rings.splice(i, 1); }
    }
    for (let i = this.meteors.length - 1; i >= 0; i--) {
      const m = this.meteors[i]; m.t += dt;
      const k = Math.min(1, m.t / m.dur);
      const e = k * k; // accelerate
      m.obj.position.lerpVectors(m.from, m.to, e);
      m.obj.rotation.x += dt * 3; m.obj.rotation.y += dt * 2;
      for (let j = 0; j < 4; j++) this.trail(m.obj.position.x + (Math.random() - 0.5) * 2, m.obj.position.y + (Math.random() - 0.5) * 2, m.obj.position.z + (Math.random() - 0.5) * 2, j % 2 ? 0xff6a1a : 0xffc060, 2.4);
      m.warn.rotation.y += dt;
      (m.warn.material as THREE.MeshBasicMaterial).opacity = 0.35 + Math.sin(m.t * 10) * 0.25;
      m.warn.scale.setScalar(7 - k * 3);
      if (k >= 1) { disposeTree(m.obj); disposeTree(m.warn); this.impact(m.to.x, m.to.y, m.to.z); m.onImpact(); this.meteors.splice(i, 1); }
    }
  }
}
