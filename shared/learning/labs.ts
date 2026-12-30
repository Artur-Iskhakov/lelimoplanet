// 🏛️ The Molly Institute (Prof. Molly Institute of Science & Discovery): every discipline lives in exactly ONE of 8 labs,
// named by theme. MECE: each tech node, its topic and each special card belongs to one lab (tests/shared/labs.test.ts).
// The 🔁 Daily review, the level picker, the Library and the stars stay institute-wide (top of the hub).
import { TECH, TECH_BY_ID, type TechNode } from './tech';

/** Special cards that are not tech nodes: 🪰 Neuro Lab (the fly-brain page) and ⚡ Molly Arcade. */
export type LabSpecial = 'neurolab' | 'arcade' | 'spacemap';
export type LabId = 'energy' | 'chemistry' | 'life' | 'neuro' | 'physics' | 'matheng' | 'space' | 'strategy';

export interface LabDef {
  id: LabId;
  icon: string;
  name: string;
  /** One short line a 9-year-old understands. */
  tagline: string;
  /** Accent colour (CSS). */
  color: string;
  /** Tech nodes (= topics) researched in this lab. May name a node that has not landed in TECH yet (see PENDING_TECH). */
  techIds: string[];
  special: LabSpecial[];
  /** Short "coming next" line, shown on the lab page. */
  future?: string;
}

export const INSTITUTE_NAME = 'Molly Institute';
export const INSTITUTE_SUBTITLE = 'Prof. Molly Institute of Science & Discovery';

export const LABS: LabDef[] = [
  { id: 'energy',    icon: '⚡', name: 'Energy Lab',               color: '#ffd23a', techIds: ['power', 'heat'],    special: [],           tagline: 'Sunlight, sparks and heat — power up your colony!' },
  { id: 'chemistry', icon: '🧪', name: 'Chemistry Lab',            color: '#4fe3c1', techIds: ['oxygen'],           special: [],           tagline: 'Split water and make air to breathe.' },
  { id: 'life',      icon: '🌱', name: 'Life Sciences Lab',        color: '#7be35a', techIds: ['plants'],           special: [],           tagline: 'Grow plants and keep living things happy.' },
  { id: 'neuro',     icon: '🧠', name: 'Neuroscience Lab',         color: '#ff7ad9', techIds: ['neuro'],            special: ['neurolab'], tagline: 'How do brains learn? Meet a real fly brain!' },
  { id: 'physics',   icon: '🎯', name: 'Physics Lab',              color: '#38e0ff', techIds: ['motion', 'shields'], special: [],          tagline: 'Forces, flying shots and force fields.' },
  { id: 'matheng',   icon: '📐', name: 'Math & Engineering Lab',   color: '#ff9f43', techIds: ['area'],             special: ['arcade'],   tagline: 'Measure, calculate — and race Molly at maths!' },
  { id: 'space',     icon: '🚀', name: 'Space Lab',                color: '#8c9bff', techIds: ['fuel', 'pad'],      special: ['spacemap'], tagline: 'Rocket fuel and landing pads — reach for the stars!' },
  { id: 'strategy',  icon: '♟️', name: 'Strategy & Invention Lab', color: '#b48cff', techIds: ['teamwork', 'triz'], special: [],          tagline: 'Team up, think smart and invent.' },
];
export const LAB_BY_ID = Object.fromEntries(LABS.map(l => [l.id, l])) as Record<LabId, LabDef>;
export const isLabId = (id: unknown): id is LabId => typeof id === 'string' && Object.hasOwn(LAB_BY_ID, id);

/** Tech nodes that a lab already names but that are still being added to TECH (shown as "coming soon" until they land). */
export const PENDING_TECH: Record<string, { icon: string; title: string }> = {};

/** The lab a tech node is researched in (undefined for an unknown id). */
export function labOfTech(id: string): LabDef | undefined { return LABS.find(l => l.techIds.includes(id)); }
/** The lab a special card lives in. */
export function labOfSpecial(s: LabSpecial): LabDef { return LABS.find(l => l.special.includes(s))!; }
/** The lab's tech nodes that exist right now, in TECH order (so prerequisites come first). */
export function labTech(lab: LabDef): TechNode[] { return TECH.filter(n => lab.techIds.includes(n.id)); }
/** The lab's tech ids that have not landed in TECH yet. */
export function labPending(lab: LabDef): string[] { return lab.techIds.filter(id => !Object.hasOwn(TECH_BY_ID, id)); }
