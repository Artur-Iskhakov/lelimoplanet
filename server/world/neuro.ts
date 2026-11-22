// World system: 🪰 Neuro Lab experiments pay Molly Stars. The Neuro Lab tab has no server connection: it posts an
// achievement on a BroadcastChannel and the game tab forwards it here. Firsts pay 3 ⭐ once per player (ever),
// repeats pay 1 ⭐ after the 🧠 research, at most 5 ⭐ a day; spam and duplicates (two game tabs) are ignored.
import { dayKey } from '../../shared/arcade';
import { NEURO_MIN_GAP_S, NEURO_NODE, NEURO_SAME_KIND_GAP_S, neuroAward, neuroText, type NeuroKind } from '../../shared/neuro';
import type { World } from '../room';
import type { Player } from './common';

/** automated tests only: shrink the spam gaps (e.g. 0.01) */
const TEST_GAP = process.env.LEO_TEST_NEURO_GAP_SCALE;
const gapScale = () => (TEST_GAP === undefined ? 1 : Math.max(0, Number(TEST_GAP) || 0));

function onNeuro(this: World, p: Player, kind: NeuroKind, ts?: number) {
  const now = Date.now(), k = gapScale();
  const G = (p.neuroGuard ??= { at: 0, kind: {}, ts: [] });
  if (ts !== undefined && G.ts.includes(ts)) return; // the same achievement forwarded twice
  if (now - G.at < NEURO_MIN_GAP_S * 1000 * k) return;
  if (now - (G.kind[kind] ?? 0) < NEURO_SAME_KIND_GAP_S * 1000 * k) return;
  G.at = now; G.kind[kind] = now;
  if (ts !== undefined) { G.ts.push(ts); if (G.ts.length > 20) G.ts.shift(); }
  const L = p.profile.learn;
  const S = (p.profile.neuro ??= { kinds: [], day: dayKey(), stars: 0, n: 0 });
  const a = neuroAward(S, kind, L.nodes.includes(NEURO_NODE), dayKey());
  if (a.stars > 0) { L.stars += a.stars; L.starsTotal += a.stars; }
  const text = neuroText(kind, a);
  this.send(p, { t: 'neuro', kind, stars: a.stars, first: a.first, text });
  this.metric(p, 'neuro', 1, `${kind} ${a.why}`);
  if (a.stars > 0) this.metric(p, 'neuro_stars', a.stars, kind);
  this.store.markDirty(p.profile.name);
  this.sendYou(p);
}

declare module '../room' { interface World { onNeuro: typeof onNeuro } }
export const neuroMethods = { onNeuro };
