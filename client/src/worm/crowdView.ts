// 🪱 Worm Lab, smell school in 3D: 20 small worms (one instanced draw call, bent in the vertex shader) and two foods on the dish.
import * as THREE from 'three';
import { DISH_R } from './body';
import { DROP_R, DROPS, WORMS, type Crowd, type Food } from './smell';

const R = DISH_R * 10;            // the dish in world units (view.ts: 10 per body length)
const LEN = 4.4;                  // one small worm
export const FOOD_COLOR: Record<Food, number> = { purple: 0xb07cff, green: 0x5fe08a };

export class CrowdView {
  readonly group = new THREE.Group();
  private readonly a: THREE.InstancedBufferAttribute; private readonly ill = { value: 0 };
  private readonly food: Record<Food, THREE.Mesh>; private readonly show: Record<Food, number> = { purple: 1, green: 1 };
  /** 0 = the purple food lies at its own place, 1 = in the middle (the lesson) */
  private mid = 0;
  constructor() {
    this.food = { purple: this.makeFood('purple'), green: this.makeFood('green') };
    this.group.add(this.food.purple, this.food.green);
    const g = new THREE.InstancedBufferGeometry(), N = 22, pos: number[] = [], idx: number[] = [];
    for (let i = 0; i <= N; i++) { pos.push(i / N, -1, 0, i / N, 1, 0); if (i) { const k = 2 * i; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); } }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(WORMS * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('a', this.a); g.instanceCount = WORMS;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ill: this.ill },
      vertexShader: /* glsl */`
        attribute vec4 a; varying vec2 q; // a = x, z, heading, phase; position.x = 0 nose … 1 tail
        void main(){
          float s = position.x, amp = .32 * (.75 + .5 * s), w = 9.5;
          float y = amp * sin(w * s - a.w), dy = amp * w * cos(w * s - a.w) / ${LEN.toFixed(1)};
          float r = .30 * pow(min(1., s / .12 + .12), .5) * pow(min(1., (1. - s) / .35 + .03), .8);
          vec2 n = normalize(vec2(dy, 1.));
          vec2 p = vec2((.5 - s) * ${LEN.toFixed(1)}, y) + n * position.y * r;
          float c = cos(a.z), k = sin(a.z);
          q = vec2(s, position.y);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(a.x + c * p.x - k * p.y, .3, a.y + k * p.x + c * p.y, 1.);
        }`,
      fragmentShader: /* glsl */`
        varying vec2 q; uniform float ill;
        void main(){
          float e = abs(q.y), rim = smoothstep(.45, 1., e), gut = smoothstep(.55, .2, e) * smoothstep(.16, .24, q.x) * smoothstep(.95, .8, q.x);
          vec3 c = mix(vec3(.50, .74, .90), vec3(.92, .98, 1.), rim * .8);
          c = mix(c, vec3(.86, .60, .36), gut * .6);
          c = mix(c, vec3(1., .55, .66), smoothstep(.14, .06, q.x) * smoothstep(.8, .3, e) * .8);
          c = mix(c, vec3(.60, .74, .36), ill * .65);
          gl_FragColor = vec4(c, .95 * smoothstep(1., .86, e));
          #include <colorspace_fragment>
        }`,
    }));
    m.frustumCulled = false; m.renderOrder = 3;
    this.group.add(m); this.group.visible = false;
  }
  /** a round lawn of bacteria. A mark tells the two apart without colour: rings on purple, dots on green */
  private makeFood(f: Food) {
    const r = DROP_R * R, m = new THREE.Mesh(new THREE.CircleGeometry(r * 1.5, 64), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { col: { value: new THREE.Color(FOOD_COLOR[f]) }, on: { value: 1 } },
      vertexShader: 'varying vec2 p; void main(){ p = position.xy / ' + r.toFixed(3) + '; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 p; uniform vec3 col; uniform float on;
        void main(){
          float d = length(p), w = .025 * sin(atan(p.y, p.x) * 9.) , body = smoothstep(1. + w, .96 + w, d);
          float mark = ${f === 'purple' ? 'smoothstep(.10, .04, abs(fract(d * 3. + .25) - .5))' : 'smoothstep(.30, .22, length(fract(p * 3.2) - .5))'};
          float a = body * (.34 + .30 * mark + .25 * smoothstep(.85, .97, d)) + (1. - body) * .22 * smoothstep(1.5, 1., d);
          gl_FragColor = vec4(col, a * on);
          #include <colorspace_fragment>
        }`,
    }));
    m.rotation.x = -Math.PI / 2; m.position.set(DROPS[f].x * R, 0.05, DROPS[f].y * R); m.renderOrder = 1;
    return m;
  }
  /** `lesson`: only the purple food is there, in the middle */
  frame(c: Crowd, lesson: boolean, dt: number) {
    const k = Math.min(1, dt * 5);
    this.mid = lesson ? 1 : 0; // it does not slide over the dish: it fades out here and in there
    const at = this.food.purple.position, want = DROPS.purple.x * R * (1 - this.mid), moved = Math.abs(at.x - want) > 0.01;
    this.show.purple += ((moved ? 0 : 1) - this.show.purple) * k; this.show.green += ((lesson ? 0 : 1) - this.show.green) * k;
    if (moved && this.show.purple < 0.08) at.x = want;
    for (const f of ['purple', 'green'] as const) (this.food[f].material as THREE.ShaderMaterial).uniforms.on.value = this.show[f];
    this.ill.value = c.ill;
    c.worms.forEach((w, i) => { this.a.setXYZW(i, w.x * R, w.y * R, w.h, w.phase); });
    this.a.needsUpdate = true;
  }
}
/** half width and depth the camera must show */
export const CROWD_FIT = { x: 0.86 * R, z: 0.33 * R };
