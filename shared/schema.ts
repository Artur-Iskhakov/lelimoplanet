// Runtime validation for every message a client can send.
// The server trusts nothing: ids must be real catalogue ids, numbers must be finite and in range.
import { z } from 'zod';
import { ARTIFACTS } from './artifacts';
import { MODULES } from './buildings';
import { SAY_IDS } from './chat';
import { FLY_ACTS, FLY_STAGES } from './flypet';
import { NEURO_KINDS } from './neuro';
import { NOVA } from './planets';
import { TECH } from './learning/tech';
import { TOPICS } from './learning/topics';
import { TM_COUNT, TM_KINDS, tmValid } from './telemetry';
import { PEARLS } from './glowFinds';
import { NEW_LANDS, SHORE_COUNT, SHORE_KINDS } from './shore';
import { CALL_ACTS, FLOWERS, GLOW_FIND_COUNT, GLOW_FIND_KINDS } from './glowLife';
import { GLOWSIDE, GLOW_DX } from './glowside';

const num = (min: number, max: number) => z.number().finite().min(min).max(max);
const int = (min: number, max: number) => z.number().int().min(min).max(max);
// Leo Planet spans ±1000; Libi Planet sits around x = 1200 (up to ~1390)
const coord = num(-1000, NOVA.x + NOVA.half + 10);
/** where a player stands: also the other side, GLOW_DX to the west (only when the flip is on) */
const standX = GLOWSIDE ? num(GLOW_DX - 310, NOVA.x + NOVA.half + 10) : coord;
const yaw = num(-1e4, 1e4);
const id = int(0, 1e9);
const artifactId = z.enum(ARTIFACTS.map(a => a.id) as [string, ...string[]]);
const moduleId = z.enum(MODULES.map(m => m.id) as [string, ...string[]]);

export const ClientMsgSchema = z.discriminatedUnion('t', [
  z.object({
    t: z.literal('join'), name: z.string().max(32), pin: z.string().max(12).optional(), token: z.string().max(80).optional(),
    pass: z.string().max(80), ver: z.number(), suit: int(0, 64).optional(), visor: int(0, 64).optional(), species: int(0, 16).optional(), little: z.boolean().optional(),
  }),
  z.object({ t: z.literal('deleteMe'), pin: z.string().regex(/^\d{4,6}$/) }).strict(), // VS-19: "Delete my player" (needs the PIN again)
  z.object({ t: z.literal('in'), x: standX, y: num(-50, 300), z: coord, yaw, anim: int(0, 32) }),
  z.object({ t: z.literal('zap'), yaw }),
  z.object({ t: z.literal('buy'), id: artifactId }),
  z.object({ t: z.literal('upgrade'), id: artifactId }),
  z.object({ t: z.literal('sellback'), id: artifactId }),
  z.object({ t: z.literal('vault'), op: z.enum(['dep', 'wd']), amount: int(1, 1e7) }),
  z.object({ t: z.literal('battle'), on: z.boolean() }),
  z.object({ t: z.literal('peace'), on: z.boolean() }).strict(),
  z.object({ t: z.literal('ability'), a: z.enum(['freeze', 'cloak', 'hover', 'teleport', 'rover']), yaw: yaw.optional() }),
  z.object({ t: z.literal('ride'), id }),
  z.object({ t: z.literal('offer'), to: id, id: artifactId, price: int(0, 100000) }),
  z.object({ t: z.literal('offerReply'), accept: z.boolean(), offer: id.optional(), price: int(0, 100000).optional() }),
  z.object({ t: z.literal('emote') }),
  z.object({ t: z.literal('revive'), id }),
  z.object({ t: z.literal('build'), m: moduleId, x: coord, z: coord, rot: int(0, 3) }),
  z.object({ t: z.literal('demolish'), id }),
  z.object({ t: z.literal('super') }),
  z.object({ t: z.literal('crew'), npc: id, act: z.enum(['gift', 'help', 'protect', 'buy']), id: artifactId.optional() }),
  z.object({ t: z.literal('say'), k: z.enum(SAY_IDS) }).strict(), // 💬 a phrase id only: any typed text is refused
  z.object({ t: z.literal('give'), to: id, amount: int(1, 999_999) }).strict(),
  z.object({ t: z.literal('study'), open: z.boolean() }),
  z.object({ t: z.literal('learnLevel'), level: int(0, 2) }),
  z.object({ t: z.literal('missionPick'), k: int(0, 2) }), // 📡 journal: choose a bonus mission
  z.object({ t: z.literal('research'), node: z.enum(TECH.map(n => n.id) as [string, ...string[]]) }),
  z.object({ t: z.literal('task'), topic: z.enum(TOPICS.map(t => t.id) as [string, ...string[]]).optional(), mode: z.enum(['practice', 'research', 'review']), diff: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional() }),
  z.object({ t: z.literal('pick'), tid: z.number().int().nonnegative() }),
  z.object({ t: z.literal('hint'), tid: id }),
  z.object({ t: z.literal('answer'), tid: id, resp: z.union([num(-1e7, 1e7), z.array(num(-1e7, 1e7)).max(8)]), hint: z.boolean() }),
  z.object({ t: z.literal('library') }),
  z.object({ t: z.literal('repair'), id }),
  z.object({ t: z.literal('gym'), id }),
  z.object({ t: z.literal('tune'), id }),
  z.object({ t: z.literal('mk'), topic: z.string().max(16) }),
  z.object({ t: z.literal('callReply'), id: int(0, 1e9), accept: z.boolean() }),
  z.object({ t: z.literal('gearTune'), id: z.string().max(16) }),
  z.object({ t: z.literal('feedback'), face: int(0, 3), text: z.string().max(300) }),
  z.object({ t: z.literal('progress'), act: z.enum(['view', 'goal', 'parent']), who: z.string().max(16).optional(), tasks: int(1, 200).optional(), reward: z.string().max(80).optional(), parent: z.string().max(16).optional() }),
  z.object({ t: z.literal('toy'), act: z.enum(['go', 'home', 'start', 'answer', 'hat']), game: z.string().max(16).optional(), id: int(0, 1e9).optional(), a: int(0, 9).optional(), hat: int(0, 9).optional() }),
  z.object({ t: z.literal('fly') }),
  z.object({ t: z.literal('reinforce'), id }),
  z.object({ t: z.literal('collect'), id }),
  z.object({ t: z.literal('fund'), amount: int(1, 50) }),
  z.object({ t: z.literal('siegeEarly') }),
  z.object({ t: z.literal('ping'), x: coord, z: coord }),
  z.object({ t: z.literal('arcade'), act: z.enum(['start', 'answer', 'end', 'quit']), a: num(-1e7, 1e7).optional() }),
  // 📊 slice telemetry: k from a fixed list, v a small integer index checked per k; strict = unknown keys are refused
  z.object({ t: z.literal('tm'), k: z.enum(TM_KINDS), v: z.number().int().min(0).max(Math.max(...Object.values(TM_COUNT)) - 1) }).strict().refine(m => tmValid(m.k, m.v)),
  z.object({ t: z.literal('neuro'), kind: z.enum(NEURO_KINDS), ts: num(0, 1e15).optional() }),
  // 🐚 Tide Shore discovery: a kind and an index, nothing else (the per-kind range is checked in parseClientMsg and on the server)
  z.object({ t: z.literal('shore'), kind: z.enum(SHORE_KINDS), i: int(0, Math.max(...Object.values(SHORE_COUNT)) - 1) }).strict(),
  z.object({ t: z.literal('flip'), to: int(0, 1) }).strict(), // 🌗 1 = to the other side, 0 = home (said out loud, so sending it twice is safe)
  z.object({ t: z.literal('glowFind'), k: z.enum(GLOW_FIND_KINDS), i: int(0, FLOWERS.length - 1) }).strict(),
  z.object({ t: z.literal('glowCall'), act: z.enum(CALL_ACTS), i: int(0, FLOWERS.length - 1).optional() }).strict(),
  z.object({ t: z.literal('pearl'), i: int(0, PEARLS.length - 1) }).strict(), // 🌗 a pearl of Glowside was picked up
  z.object({ t: z.literal('flypet'), act: z.enum(FLY_ACTS), stage: z.enum(FLY_STAGES).optional(), ts: num(0, 1e15).optional(), band: int(0, 7).optional(), tint: int(0, 3).optional(), shell: int(0, 1).optional() }).strict(),
  z.object({
    t: z.literal('clan'), act: z.enum(['create', 'invite', 'join', 'decline', 'leave', 'kick', 'lead', 'rel', 'answer', 'merge', 'role']),
    name: z.string().max(32).optional(), tag: z.string().max(8).optional(), color: int(0, 64).optional(), clan: id.optional(),
    rel: z.enum(['ally', 'neutral', 'war']).optional(), yes: z.boolean().optional(), role: z.enum(['engineer', 'defender', 'scientist', 'none']).optional(),
    kind: z.enum(['ally', 'peace', 'merge']).optional(), // answer: the kind of offer on the screen
  }),
]);

export type ValidClientMsg = z.infer<typeof ClientMsgSchema>;

/** Parse and validate one raw client message. Returns null if anything is wrong. */
export function parseClientMsg(raw: string): ValidClientMsg | null {
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return null; }
  const r = ClientMsgSchema.safeParse(data);
  if (!r.success) return null;
  // 🐚 no such message while the new lands are off; the index must fit its kind
  if (r.data.t === 'shore' && (!NEW_LANDS || r.data.i >= SHORE_COUNT[r.data.kind])) return null;
  if ((r.data.t === 'flip' || r.data.t === 'pearl' || r.data.t === 'glowFind' || r.data.t === 'glowCall') && !GLOWSIDE) return null; // 🌗 no such message while the flip is off
  if (r.data.t === 'glowFind' && r.data.i >= GLOW_FIND_COUNT[r.data.k]) return null;
  return r.data;
}
