// VS-11 / U21: the emote bubble above a hero's head. One shared sprite sheet (3 x 2 cells, drawn here, no file),
// one sprite per bubble = 1 draw call. Each icon has its own SHAPE (not only colour):
// happy = smile arc, laugh = open mouth, surprised = "!" bar and dot, thinking = three dots in a cloud,
// sad = tear drop, angry = lightning bolt (never a flame).
import * as THREE from 'three';
import { EMOTIONS, emotionCell, type Emotion } from '../../shared/emotes';
import { shared } from './dispose';

const CELL = 128, COLS = 3, ROWS = 2;
const COLOR: Record<Emotion, string> = { happy: '#ffd23f', laugh: '#ff9f43', surprised: '#4fd8ff', thinking: '#b9a6ff', sad: '#5b8cff', angry: '#ff5a5a' };

function drawIcon(g: CanvasRenderingContext2D, e: Emotion, cx: number, cy: number) {
  const c = COLOR[e];
  // bubble: white disc with a dark rim and a little tail
  g.save(); g.translate(cx, cy);
  g.fillStyle = '#101a30'; g.beginPath(); g.arc(0, -4, 54, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(-10, 46); g.lineTo(0, 62); g.lineTo(10, 46); g.closePath(); g.fill();
  g.lineWidth = 5; g.strokeStyle = '#ffffff'; g.beginPath(); g.arc(0, -4, 51, 0, Math.PI * 2); g.stroke();
  g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
  const y0 = -4;
  if (e === 'happy') { // smile arc + two eyes
    g.beginPath(); g.arc(-17, y0 - 14, 6, 0, 7); g.arc(17, y0 - 14, 6, 0, 7); g.fill();
    g.beginPath(); g.arc(0, y0 + 2, 26, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
  } else if (e === 'laugh') { // wide open half-disc mouth + squint arcs
    g.lineWidth = 7; g.beginPath(); g.arc(-18, y0 - 12, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke(); g.beginPath(); g.arc(18, y0 - 12, 9, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    g.beginPath(); g.moveTo(-28, y0 + 4); g.lineTo(28, y0 + 4); g.arc(0, y0 + 4, 28, 0, Math.PI); g.closePath(); g.fill();
  } else if (e === 'surprised') { // exclamation: bar and dot
    g.beginPath(); g.roundRect(-8, y0 - 36, 16, 42, 8); g.fill();
    g.beginPath(); g.arc(0, y0 + 24, 9, 0, 7); g.fill();
  } else if (e === 'thinking') { // three dots rising in a cloud outline
    g.lineWidth = 6; g.beginPath(); g.arc(-18, y0 + 6, 17, Math.PI * 0.5, Math.PI * 1.5); g.arc(0, y0 - 12, 19, Math.PI, Math.PI * 2); g.arc(19, y0 + 6, 17, Math.PI * 1.5, Math.PI * 0.5); g.closePath(); g.stroke();
    g.beginPath(); g.arc(-16, y0 + 8, 6, 0, 7); g.arc(0, y0 + 2, 6, 0, 7); g.arc(16, y0 - 4, 6, 0, 7); g.fill();
  } else if (e === 'sad') { // tear drop
    g.beginPath(); g.moveTo(0, y0 - 38); g.bezierCurveTo(30, y0 - 2, 28, y0 + 30, 0, y0 + 30); g.bezierCurveTo(-28, y0 + 30, -30, y0 - 2, 0, y0 - 38); g.fill();
    g.fillStyle = '#ffffff99'; g.beginPath(); g.ellipse(-9, y0 + 8, 5, 9, 0.3, 0, 7); g.fill();
  } else { // angry: lightning bolt
    g.beginPath(); g.moveTo(10, y0 - 40); g.lineTo(-20, y0 + 4); g.lineTo(-2, y0 + 4); g.lineTo(-10, y0 + 38); g.lineTo(22, y0 - 8); g.lineTo(3, y0 - 8); g.closePath(); g.fill();
  }
  g.restore();
}

let sheetCanvas: HTMLCanvasElement | null = null;
let sheetTex: THREE.CanvasTexture | null = null;
const mats = new Map<Emotion, THREE.SpriteMaterial>();

/** The one shared sheet (built lazily the first time an emote is shown). */
function sheet() {
  if (sheetTex) return sheetTex;
  sheetCanvas = document.createElement('canvas'); sheetCanvas.width = CELL * COLS; sheetCanvas.height = CELL * ROWS;
  const g = sheetCanvas.getContext('2d')!;
  for (const e of EMOTIONS) { const i = emotionCell(e); drawIcon(g, e, (i % COLS) * CELL + CELL / 2, Math.floor(i / COLS) * CELL + CELL / 2 + 2); }
  sheetTex = new THREE.CanvasTexture(sheetCanvas); sheetTex.colorSpace = THREE.SRGBColorSpace; sheetTex.userData.shared = true;
  return sheetTex;
}

/** One material per cell, all views of the same sheet texture (the image is uploaded once). */
function material(e: Emotion) {
  let m = mats.get(e);
  if (!m) {
    const t = sheet().clone(); t.needsUpdate = true; // clone shares the canvas source: one GPU upload
    const i = emotionCell(e);
    t.repeat.set(1 / COLS, 1 / ROWS); t.offset.set((i % COLS) / COLS, 1 - (Math.floor(i / COLS) + 1) / ROWS);
    m = new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false });
    shared(m); mats.set(e, m);
  }
  return m;
}

export class EmoteBubble {
  readonly sprite = new THREE.Sprite();
  emotion: Emotion | null = null;
  constructor() { this.sprite.visible = false; this.sprite.renderOrder = 10; this.sprite.userData.shared = true; }
  show(e: Emotion) { this.emotion = e; this.sprite.material = material(e); this.sprite.visible = true; }
  hide() { this.emotion = null; this.sprite.visible = false; }
  /** `age` = seconds since shown, `total` = how long it stays. Pops in, bobs, shrinks out. */
  update(age: number, total: number) {
    const pop = Math.min(1, age / 0.18), out = Math.min(1, (total - age) / 0.25);
    const s = 1.25 * (1 + 0.25 * Math.sin(Math.min(1, pop) * Math.PI)) * Math.max(0, Math.min(pop, out));
    this.sprite.scale.set(s, s, 1);
  }
}
