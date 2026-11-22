// ⬆️ What Molly Stars and knowledge are FOR (competitor research: learning must pay in what the player already wants).
// 1) Gear: level 2 of a gadget needs its matching research, level 3 needs 50% mastery of that topic (coins still pay).
// 2) Mk II / Mk III: research upgrades that make YOUR buildings better for good — they cost Molly Stars + mastery.
import type { ArtifactId } from './artifacts';
import type { ModuleId } from './buildings';
import type { TopicId } from './learning/types';

/** The topic each gadget is built on (so the knowledge matches the gear). */
export const GEAR_TOPIC: Record<ArtifactId, TopicId> = {
  boots: 'motion', spring: 'motion', hoverboard: 'motion', jetpack: 'motion', teleport: 'motion',
  magnet: 'power', megamagnet: 'power', superzap: 'power', rover: 'power',
  heart: 'plants', freezeray: 'heat', petdrone: 'teams', cloak: 'triz', goldhelm: 'area',
};
export const GEAR_L3_MASTERY = 50;
/** Institute research node id of each topic (teams = the Teamwork node). */
export const TOPIC_NODE: Record<TopicId, string> = { power: 'power', oxygen: 'oxygen', plants: 'plants', heat: 'heat', area: 'area', motion: 'motion', teams: 'teamwork', triz: 'triz', neuro: 'neuro' };

/** Why a gadget can't go up to `next` level yet (null = OK). */
export function gearBlocker(id: ArtifactId, next: number, nodes: string[], mastery: Record<string, number>, topicTitle: (t: TopicId) => string): string | null {
  const t = GEAR_TOPIC[id];
  if (next >= 2 && !nodes.includes(TOPIC_NODE[t])) return `🔬 Level ${next} needs the research "${topicTitle(t)}" in the Molly Institute.`;
  if (next >= 3 && (mastery[t] ?? 0) < GEAR_L3_MASTERY) return `🎓 Level 3 needs ${GEAR_L3_MASTERY}% mastery of "${topicTitle(t)}" (you: ${mastery[t] ?? 0}%) — practise it in the Molly Institute.`;
  return null;
}

/** Mk II / Mk III research upgrades: which buildings get better, how, and the price. */
export interface MkDef { topic: TopicId; types: ModuleId[]; perks: [string, string]; stars: [number, number]; mastery: [number, number] }
export const MK: MkDef[] = [
  { topic: 'power', types: ['solar', 'battery'], perks: ['Solar Panels 1100 W, Batteries 750 W', 'Solar Panels 1300 W, Batteries 900 W'], stars: [12, 25], mastery: [50, 80] },
  { topic: 'oxygen', types: ['oxygen'], perks: ['Oxygen Generators need only 150 W', 'Oxygen Generators need only 110 W'], stars: [12, 25], mastery: [50, 80] },
  { topic: 'heat', types: ['pump'], perks: ['Water Pumps need only 230 W', 'Water Pumps need only 170 W'], stars: [12, 25], mastery: [50, 80] },
  { topic: 'plants', types: ['greenhouse'], perks: ['Greenhouses +1 coin every 30 s', 'Greenhouses +2 coins every 30 s'], stars: [12, 25], mastery: [50, 80] },
  { topic: 'motion', types: ['turret'], perks: ['Laser Turrets reach 19 m', 'Laser Turrets reach 22 m'], stars: [12, 25], mastery: [50, 80] },
  { topic: 'area', types: ['habitat', 'wall', 'gate'], perks: ['Domes, walls and gates +25% HP', 'Domes, walls and gates +50% HP'], stars: [12, 25], mastery: [50, 80] },
];
export const MK_BY_TOPIC = Object.fromEntries(MK.map(m => [m.topic, m])) as Partial<Record<TopicId, MkDef>>;
export const mkTopicOf = (type: ModuleId) => MK.find(m => m.types.includes(type))?.topic;
/** Why the next Mk of a topic can't be bought yet (null = OK). `cur` = 1 (none yet) or 2. */
export function mkBlocker(topic: TopicId, cur: number, stars: number, nodes: string[], mastery: number): string | null {
  const d = MK_BY_TOPIC[topic]; if (!d) return 'No upgrade for this topic.';
  if (cur >= 3) return 'Already Mk III — the best there is!';
  if (!nodes.includes(TOPIC_NODE[topic])) return 'Research the topic first.';
  const i = cur - 1;
  if (mastery < d.mastery[i]) return `Needs ${d.mastery[i]}% mastery (you: ${mastery}%) — practise in the Molly Institute.`;
  if (stars < d.stars[i]) return `Needs ${d.stars[i]} ⭐ (you have ${stars}).`;
  return null;
}
