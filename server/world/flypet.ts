// World system: 🪰 Fly School → pet fly (spec: docs/specs/fly-pet.md §9). The rules are shared/flypet.ts; this file only
// keeps the state in the profile, answers EVERY message with exactly one `flypet` reply (so clients and tests never wait
// for "nothing happened"), and tells the others about a trick. The pet has no economic value: nothing here touches coins,
// stars, items or missions (FP-10). Other players see only PlayerSnap[16], `flytrick { id }` and `flydance { id }` (safety review S11).
import { flyLevel, flyPetApply, flyView, newFlyGuard, newFlyPet, type FlyMsg } from '../../shared/flypet';
import type { World } from '../room';
import type { Player } from './common';

/** automated tests only: shrink (or, with 0, switch off) the spam gaps — the same switch as the Neuro Lab guard */
const TEST_GAP = process.env.LEO_TEST_NEURO_GAP_SCALE;
const gapScale = () => (TEST_GAP === undefined ? 1 : Math.max(0, Number(TEST_GAP) || 0));

function onFlyPet(this: World, p: Player, m: FlyMsg) {
  const G = (p.flyGuard ??= newFlyGuard());
  // a refused message must leave the profile as it was, so a player without a pet works on a scratch state
  const S = p.profile.flyPet ?? newFlyPet();
  const was = { stages: S.stages.length, released: S.released, out: S.out, practice: S.practice, band: S.band, tint: S.tint ?? 0, shell: S.shell ?? 0, level: flyLevel(S) };
  const r = flyPetApply(S, G, { act: m.act, stage: m.stage, ts: m.ts, band: m.band, tint: m.tint, shell: m.shell }, Date.now(), gapScale());
  const changed = r.ok && (S.stages.length !== was.stages || S.released !== was.released || S.out !== was.out || S.practice !== was.practice || S.band !== was.band
    || (S.tint ?? 0) !== was.tint || (S.shell ?? 0) !== was.shell);
  if (changed) p.profile.flyPet = S; // created on the first accepted change
  const pet = flyView(p.profile.flyPet);
  this.send(p, { t: 'flypet', ok: r.ok, act: m.act, ...(r.why ? { why: r.why } : {}), ...(r.up ? { up: r.up } : {}), pet });
  if (!r.ok) return;
  // 📊 numbers and stage ids only (never the `ts` nonces, S8; nothing else from the lab ever arrives here, S18)
  if (m.act === 'stage' && m.stage) this.metric(p, S.practice > was.practice ? 'fly_practice' : 'fly_stage', 1, m.stage);
  if (m.act === 'release') this.metric(p, 'fly_release');
  if (pet.level > was.level && m.act === 'stage') this.metric(p, 'fly_level', pet.level);
  if ((m.act === 'out' || m.act === 'home') && S.out !== was.out) this.metric(p, 'fly_out', S.out ? 1 : 0);
  if (m.act === 'trick') { this.metric(p, 'fly_trick'); this.broadcast({ t: 'flytrick', id: p.id }, p.id); }
  if (m.act === 'dance') { this.metric(p, 'fly_trick', 1, 'dance'); this.broadcast({ t: 'flydance', id: p.id }, p.id); } // never says who stood near
  if (changed) { this.store.markDirty(p.profile.name); this.sendYou(p); }
}

declare module '../room' { interface World { onFlyPet: typeof onFlyPet } }
export const flyPetMethods = { onFlyPet };
