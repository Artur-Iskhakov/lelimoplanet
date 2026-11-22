// ⛏️ Ore and 🧊 ice deposits: glowing crystal clusters with a label (the same places for everyone).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { DEPOSITS, RES_ICON, RES_NAME } from '../../shared/resources';
import { heightAt } from '../../shared/terrain';

export function addDeposits(scene: THREE.Scene) {
  const oreMat = new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.6, metalness: 0.5, emissive: 0xff8a2a, emissiveIntensity: 0.35, flatShading: true });
  const iceMat = new THREE.MeshPhysicalMaterial({ color: 0x9fe8ff, roughness: 0.05, transparent: true, opacity: 0.85, clearcoat: 1, emissive: 0x2fb8ff, emissiveIntensity: 0.45, flatShading: true });
  for (const d of DEPOSITS) {
    const g = new THREE.Group();
    const mat = d.kind === 'ore' ? oreMat : iceMat;
    const n = d.rich ? 9 : 6;
    const parts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + i, r = 0.4 + (i % 3) * 0.7, h = 0.8 + ((i * 37) % 10) / 6;
      const geo = new THREE.OctahedronGeometry(0.45 + (i % 2) * 0.2, 0).scale(1, h * 1.6, 1);
      geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, h * 0.45, Math.sin(a) * r), new THREE.Quaternion().setFromEuler(new THREE.Euler((i % 3) * 0.25 - 0.25, a, (i % 2) * 0.3 - 0.15)), new THREE.Vector3(1, 1, 1)));
      parts.push(geo);
    }
    const crystals = new THREE.Mesh(mergeGeometries(parts), mat); // one draw call per deposit
    crystals.castShadow = true; g.add(crystals);
    // a label so kids can find it
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48;
    const x = cv.getContext('2d')!;
    x.fillStyle = 'rgba(8,12,24,0.6)'; x.beginPath(); x.roundRect(4, 4, 248, 40, 10); x.fill();
    x.font = '700 24px Rajdhani, system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = d.kind === 'ore' ? '#ffb06a' : '#9fe8ff';
    x.fillText(`${RES_ICON[d.kind]} ${RES_NAME[d.kind]} deposit${d.rich ? ' · RICH' : ''}`, 128, 26);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    label.scale.set(4.2, 0.8, 1); label.position.y = 3.6; g.add(label);
    g.position.set(d.x, heightAt(d.x, d.z), d.z);
    scene.add(g);
  }
}
