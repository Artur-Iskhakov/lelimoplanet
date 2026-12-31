// 🏗️ Warcraft-style building card: what a building does, with its real numbers, why it is (not) working,
// and how knowledge makes it better (tuning now, Mk upgrades for good). Pure — the client draws it, tests check it.
import { MODULE_BY_ID, POWER_RANGE, SHIELD_RADIUS, computePower, greenhouseGrowth, isBroken, maxHpOf, turretRange, wattsOf, type Placed } from './buildings';
import { TUNABLE, TURRET_RANGE, TURRET_TUNED_RANGE } from './learning/tune';
import { MK_BY_TOPIC, mkTopicOf } from './upgrades';

export type InfoTone = 'good' | 'bad' | 'info' | 'learn';
export interface InfoLine { text: string; tone: InfoTone }
export interface BuildingCard { icon: string; name: string; mk: number; hp: number; maxHp: number; lines: InfoLine[] }

const ROMAN = ['', 'I', 'II', 'III'];
const W = (w: number) => (w >= 1000 ? `${(w / 1000).toFixed(w % 1000 ? 2 : 0).replace(/0$/, '')} kW` : `${w} W`);

/**
 * @param m the building (hp = hit points left, tunedUntil set if it is tuned)
 * @param team every building of its team (for power); empty = not my team (no power details)
 */
export function buildingCard(m: Placed, team: Placed[], night: boolean, mine: boolean, now = Date.now()): BuildingCard {
  const def = MODULE_BY_ID[m.type], mk = m.mk ?? 1, maxHp = maxHpOf(m), hp = Math.max(0, Math.round(m.hp ?? maxHp));
  const lines: InfoLine[] = [];
  const L = (text: string, tone: InfoTone = 'info') => lines.push({ text, tone });
  const tuned = (m.tunedUntil ?? 0) > now;
  if (isBroken(m)) L('💥 BROKEN — it does nothing until it is repaired (E).', 'bad');
  else if (hp < maxHp) L(`🔧 Damaged: ${hp}/${maxHp} HP — repair with E.`, 'bad');

  if (team.length && !isBroken(m)) {
    const copy = team.map(x => ({ ...x }));
    const me = copy.find(x => x.id === m.id) ?? { ...m };
    const grids = computePower(copy, night);
    const near = (a: Placed, b: Placed) => Math.hypot(a.x - b.x, a.z - b.z) <= POWER_RANGE;
    if (m.type === 'solar') {
      const w = Math.round(wattsOf(m) * (tuned ? 1.25 : 1));
      L(night ? `🌙 Asleep at night. By day it makes ${W(w)}.` : `☀️ Makes ${W(w)} now.`, night ? 'info' : 'good');
      const g = grids.get(m.id);
      if (g) L(`⚡ Its grid: ${W(g.supply)} made, ${W(g.used)} used by ${g.count} machine${g.count === 1 ? '' : 's'} → ${W(g.supply - g.used)} spare.`);
      if (night) {
        const bats = copy.filter(b => b.type === 'battery' && !isBroken(b) && near(b, m)).length;
        L(bats ? `🔋 It charges ${bats} batter${bats === 1 ? 'y' : 'ies'} for the night.` : '🔋 No Battery within 14 m — nothing keeps the machines running at night.', bats ? 'good' : 'bad');
      }
    } else if (m.type === 'battery') {
      const charged = copy.some(s => s.type === 'solar' && !isBroken(s) && near(s, m));
      L(charged ? `🔋 Gives ${W(Math.round(wattsOf(m) * (tuned ? 1.25 : 1)))} at night.` : '✘ No Solar Panel within 14 m — it can\'t charge!', charged ? 'good' : 'bad');
      const g = grids.get(m.id);
      if (night && g) L(`⚡ Night grid: ${W(g.supply)} made, ${W(g.used)} used → ${W(g.supply - g.used)} spare.`);
    } else if (def.needsPower) {
      const need = wattsOf(m);
      const srcs = copy.filter(s => !isBroken(s) && near(s, m) && (night ? s.type === 'battery' && copy.some(p => p.type === 'solar' && !isBroken(p) && near(p, s)) : s.type === 'solar'));
      if (me.powered) L(`⚡ Needs ${W(need)} — ✔ running.`, 'good');
      else if (!srcs.length) L(`⚡ Needs ${W(need)} — ✘ no ${night ? 'charged Battery' : 'Solar Panel'} within 14 m.`, 'bad');
      else {
        const g = grids.get(srcs[0].id)!;
        L(`⚡ Needs ${W(need)} — ✘ its grid has only ${W(g.supply - g.used)} spare (${W(g.supply)} made, ${W(g.used)} used). Add a ${night ? 'Battery' : 'Solar Panel'}!`, 'bad');
      }
      if (m.type === 'greenhouse') {
        const gr = greenhouseGrowth(me, copy);
        const slow = (['light', 'water', 'co2'] as const).filter(k => gr[k] < 1);
        L(`🌱 Grows ${gr.coins + (me.powered ? mk - 1 : 0)} coin${gr.coins === 1 ? '' : 's'} every 30 s${slow.length ? ` — slowed by ${slow.map(k => ({ light: 'no light (power)', water: 'no pump near', co2: 'no dome near' })[k]).join(', ')}` : ''}.`, slow.length ? 'bad' : 'good');
      }
    }
  }
  if (m.type === 'turret') L(`🎯 Shoots monsters up to ${turretRange(m) + (tuned ? TURRET_TUNED_RANGE - TURRET_RANGE : 0)} m away${tuned ? ' (tuned)' : ''}.`, 'info');
  if (m.type === 'shieldgen') L(`🛡️ Your buildings within ${SHIELD_RADIUS} m take only HALF damage (needs ${W(wattsOf(m))}).`, 'info');

  if (m.type === 'terrarium' && isBroken(m)) L('🪱 The computer worms are safe. Repair the dish to see them again.', 'info');
  else if (m.type === 'terrarium') {
    L('👆 E: tap the glass. Tap many times, then let the worms rest. With real pets: just look!', 'info');
    L('🔬 Shown much bigger than real, and faster: real worms need a few minutes of rest. Meet them in the Worm Lab in the Molly Institute!', 'learn');
  }

  // knowledge makes it better
  const tn = TUNABLE[m.type];
  if (tn && mine && !isBroken(m)) L(tuned ? `⚙️ Tuned: ${tn.what}.` : `🔧 E: tune it with a Lab task → ${tn.what} for 30 min.`, tuned ? 'good' : 'learn');
  const topic = mkTopicOf(m.type), mkd = topic ? MK_BY_TOPIC[topic] : undefined;
  if (mkd && mine) L(mk >= 3 ? '⬆️ Mk III — the best there is.' : `⬆️ Mk ${ROMAN[mk + 1]} in the Molly Institute (${mkd.stars[mk - 1]} ⭐, ${mkd.mastery[mk - 1]}% mastery): ${mkd.perks[mk - 1]}.`, 'learn');
  return { icon: def.icon, name: def.name, mk, hp, maxHp, lines };
}
