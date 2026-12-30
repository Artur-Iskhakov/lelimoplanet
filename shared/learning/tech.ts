// Tech tree: research a node in Dr. Molly's Lab (pay Molly Stars, pass a 3-task challenge) to unlock blueprints.
import type { ModuleId } from '../buildings';
import type { Branch, TopicId } from './types';

export interface TechNode {
  id: string; title: string; icon: string; branch: Branch;
  /** The topic whose tasks make up the challenge (null = a mix of the required topics). */
  topic: TopicId | null;
  /** Molly Stars to start the research. */
  cost: number;
  requires: string[];
  unlocks: ModuleId[];
  /** What the research gives when it unlocks no building. */
  perk?: string;
}

export const CHALLENGE_TASKS = 3;     // correct answers needed to finish a research
export const CHALLENGE_BONUS = 3;     // extra Molly Stars when it is done

export const TECH: TechNode[] = [
  { id: 'power',  title: 'Electric Power', icon: '⚡', branch: 'energy',      topic: 'power',  cost: 0,  requires: [], unlocks: ['battery'] },
  { id: 'oxygen', title: 'Making Oxygen',  icon: '🫧', branch: 'chemistry',   topic: 'oxygen', cost: 0,  requires: [], unlocks: ['oxygen'] },
  { id: 'area',   title: 'Area & Volume',  icon: '📐', branch: 'engineering', topic: 'area',   cost: 0,  requires: [], unlocks: ['habitat'] },
  { id: 'plants', title: 'How Plants Grow', icon: '🌱', branch: 'life',       topic: 'plants', cost: 6,  requires: ['oxygen'], unlocks: ['greenhouse'] },
  { id: 'heat',   title: 'Heat & Melting', icon: '🔥', branch: 'physics',     topic: 'heat',   cost: 6,  requires: ['power'], unlocks: ['pump'] },
  { id: 'motion', title: 'Aim & Motion',   icon: '🎯', branch: 'physics',     topic: 'motion', cost: 8,  requires: ['power'], unlocks: ['turret'] },
  { id: 'teamwork', title: 'Teamwork & Strategy', icon: '🤝', branch: 'mind', topic: 'teams', cost: 0, requires: [], unlocks: ['beacon', 'school', 'gym'] },
  { id: 'fuel',   title: 'Rocket Fuel',    icon: '⛽', branch: 'space',       topic: null,     cost: 10, requires: ['oxygen', 'heat'], unlocks: ['mine', 'fuelplant', 'refinery', 'cargo'] },
  { id: 'triz',   title: 'Inventor\'s Workshop', icon: '💡', branch: 'mind',  topic: 'triz',   cost: 4,  requires: ['teamwork'], unlocks: [], perk: '💡 the inventor tricks behind every thinking hint' },
  { id: 'shields', title: 'Force Fields',  icon: '🛡️', branch: 'physics',     topic: null,     cost: 10, requires: ['motion'], unlocks: ['gate', 'shieldgen'] },
  { id: 'neuro',  title: 'How a Fly Learns', icon: '🧠', branch: 'neuro', topic: 'neuro',  cost: 0,  requires: [], unlocks: ['terrarium'], perk: '🧠 Neuro Lab experiments pay Molly Stars — repeats too, not only firsts' },
  { id: 'pad',    title: 'Landing Pad',    icon: '🛬', branch: 'space',       topic: null,     cost: 15, requires: ['area', 'motion', 'plants'], unlocks: ['pad'] },
];
export const TECH_BY_ID = Object.fromEntries(TECH.map(n => [n.id, n])) as Record<string, TechNode>;
export const isTechId = (id: unknown): id is string => typeof id === 'string' && Object.hasOwn(TECH_BY_ID, id);

/** Modules anyone can build without research. */
export const FREE_MODULES: ModuleId[] = ['solar', 'wall', 'lamp'];

/** Which research unlocks a module (undefined = free). */
export function nodeForModule(m: ModuleId): TechNode | undefined { return TECH.find(n => n.unlocks.includes(m)); }

export function canBuild(m: ModuleId, nodes: string[]) {
  if (FREE_MODULES.includes(m)) return true;
  const n = nodeForModule(m);
  return !n || nodes.includes(n.id);
}

/** Why a research can't start yet (or null if it can). */
export function researchBlocker(node: TechNode, nodes: string[], stars: number): string | null {
  if (nodes.includes(node.id)) return 'Already researched.';
  const missing = node.requires.filter(r => !nodes.includes(r));
  if (missing.length) return `First research: ${missing.map(m => TECH_BY_ID[m].title).join(', ')}.`;
  if (stars < node.cost) return `Needs ${node.cost} ⭐ Molly Stars (you have ${stars}).`;
  return null;
}

/** Topic for the next challenge task (mixed nodes rotate through their required topics). */
export function challengeTopic(node: TechNode, done: number): TopicId {
  if (node.topic) return node.topic;
  const topics = node.requires.map(r => TECH_BY_ID[r].topic).filter(Boolean) as TopicId[];
  return topics[done % topics.length];
}

/** Molly Stars for a correct answer. */
export function starsFor(level: number, usedHint: boolean, tries: number, diff: 1 | 2 | 3 = 1) {
  return Math.max(1, [2, 3, 4][level] - (usedHint ? 1 : 0) - (tries > 0 ? 1 : 0)) * diff;
}
/** ★ easy ×1, ★★ medium ×2, ★★★ hard ×3 Molly Stars. */
export const DIFF_LABEL = ['', '★ Easy', '★★ Medium', '★★★ Hard'] as const;
