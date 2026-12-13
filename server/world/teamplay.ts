// World system: positive-sum team games (game theory in play) — the ☄️ Meteor Shield fund, a threshold public good.
// Everyone online gets the same share of the multiplied fund, givers and free riders alike; if the target is not
// reached the coins are given back (an assurance contract) but the meteor storm hits the buildings of everyone online.
import { isBroken, maxHpOf } from '../../shared/buildings';
import { heightAt } from '../../shared/terrain';
import { SHIELD_MULT, SHIELD_PER_PLAYER, SHIELD_SECONDS } from '../../shared/teamplay';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import { r2, type Player } from './common';

const EVERY = Number(process.env.LEO_SHIELD_EVERY ?? 720);    // seconds between storms
const FIRST = Number(process.env.LEO_SHIELD_FIRST ?? 360);    // first storm after the server starts
const MIN_PLAYERS = Number(process.env.LEO_SHIELD_MIN ?? 2);  // a public good needs a public
const LEN = Number(process.env.LEO_SHIELD_SECONDS ?? SHIELD_SECONDS);

function shieldView(this: World, p: Player) {
  const s = this.shield!;
  let fund = 0; for (const v of s.fund.values()) fund += v;
  return { t: 'shield' as const, state: 'open' as const, target: s.target, fund, secsLeft: Math.max(0, Math.ceil(s.endsAt - this.time)), mine: s.fund.get(p.profile.name) ?? 0, givers: s.fund.size };
}
function sendShield(this: World) { if (this.shield) for (const p of this.players.values()) this.send(p, this.shieldView(p)); }

function tickShield(this: World) {
  const t = this.time;
  if (this.nextShieldAt < 0) this.nextShieldAt = t + FIRST;
  if (!this.shield) {
    if (t < this.nextShieldAt) return;
    const n = this.players.size;
    if (n < MIN_PLAYERS) { this.nextShieldAt = t + 60; return; }
    // the team is fixed when the warning comes: the target and the shares are counted for exactly these players
    this.shield = { endsAt: t + LEN, target: SHIELD_PER_PLAYER * n, fund: new Map(), nextPing: t + 10, team: new Set([...this.players.values()].map(p => p.profile.name.toLowerCase())) };
    this.sys(`☄️ HQ: a METEOR STORM arrives in ${Math.round(LEN / 60)} min! Fund the Meteor Shield together: ${this.shield.target} coins. Press U to give 5. If it is funded, HQ multiplies the fund ×${SHIELD_MULT} and shares it with EVERYONE online.`);
    this.sendShield();
    return;
  }
  if (t >= this.shield.nextPing) { this.shield.nextPing = t + 10; this.sendShield(); }
  if (t >= this.shield.endsAt) this.resolveShield();
}

function onFund(this: World, p: Player, amount: number) {
  const s = this.shield;
  if (!s) return this.err(p, 'There is no meteor storm coming right now.');
  if (!s.team.has(p.profile.name.toLowerCase())) return this.err(p, 'You arrived after the storm warning — the next shield is yours.');
  let fund = 0; for (const v of s.fund.values()) fund += v;
  // the fund is capped at the target (otherwise the ×1.6 bonus would print coins without limit)
  const a = Math.min(Math.floor(amount), s.target - fund);
  if (a < 1) return this.err(p, fund >= s.target ? 'The shield is fully funded — well done, team!' : 'Give at least 1 coin.');
  if (p.profile.coins + p.profile.vault < a) return this.err(p, 'Not enough Levi Coins.');
  this.pay(p, a);
  s.fund.set(p.profile.name, (s.fund.get(p.profile.name) ?? 0) + a);
  this.dirty(p);
  this.sendShield();
}

function resolveShield(this: World) {
  const s = this.shield!; this.shield = null; this.nextShieldAt = this.time + EVERY;
  let fund = 0; for (const v of s.fund.values()) fund += v;
  const online = [...this.players.values()];
  const team = online.filter(p => s.team.has(p.profile.name.toLowerCase())); // shares only for the team of the warning, still online
  const givers = [...s.fund.entries()].sort((a, b) => b[1] - a[1]);
  if (fund >= s.target && team.length) {
    const each = Math.floor((fund * SHIELD_MULT) / s.team.size); // divided by the whole team, even if someone left
    for (const p of team) {
      p.profile.vault += each; this.send(p, { t: 'gain', amount: each, x: p.x, y: p.y + 2.5, z: p.z, what: 'shield bonus' });
      if (s.fund.has(p.profile.name)) this.event(p, 'shield');
      this.dirty(p);
    }
    const free = team.filter(p => !s.fund.has(p.profile.name)).length;
    const text = `🛡️ The Meteor Shield held! ${fund} coins × ${SHIELD_MULT} = ${Math.round(fund * SHIELD_MULT)}, shared by ${s.team.size} → ${each} each.${free ? ` ${free} scout${free > 1 ? 's' : ''} gave nothing and still got ${each} — free riders. If everyone did that, the shield would fail.` : ' Everybody helped — the best result for the whole team!'}`;
    this.sys(text);
    for (const p of online) this.send(p, { t: 'shield', state: 'done', target: s.target, fund, secsLeft: 0, mine: s.fund.get(p.profile.name) ?? 0, givers: givers.length, text });
    log.event(`[shield] funded ${fund}/${s.target} by ${givers.map(([n, v]) => `${ltag(n)}:${v}`).join(' ')}`);
    return;
  }
  // not funded: everyone gets their coins back, and the storm hits
  for (const [name, v] of s.fund) { const prof = this.store.get(name); if (prof) { prof.vault += v; this.store.markDirty(name); } const p = this.findOnline(name); if (p) this.dirty(p); }
  const owners = new Set(online.map(p => p.profile.name.toLowerCase()));
  const targets = this.save.data.modules.filter(m => owners.has(m.owner) && !isBroken(m)).sort(() => Math.random() - 0.5).slice(0, Math.min(8, 2 * online.length));
  for (const m of targets) {
    this.broadcast({ t: 'meteor', x: r2(m.x), y: r2(heightAt(m.x, m.z)), z: r2(m.z), eta: 2 });
    setTimeout(() => {
      if (!this.save.data.modules.includes(m) || isBroken(m)) return; // removed or broken in the meantime
      this.broadcast({ t: 'impact', x: r2(m.x), y: r2(heightAt(m.x, m.z)), z: r2(m.z) });
      this.damageModule(m, Math.ceil(maxHpOf(m) * 0.4), 'the meteor storm');
    }, 2000);
  }
  const text = `☄️ The shield failed: only ${fund} of ${s.target} coins. Everybody got their coins back — but meteors hit ${targets.length} building${targets.length === 1 ? '' : 's'}. Next time, team up!`;
  this.sys(text);
  for (const p of online) this.send(p, { t: 'shield', state: 'failed', target: s.target, fund, secsLeft: 0, mine: s.fund.get(p.profile.name) ?? 0, givers: givers.length, text });
}

declare module '../room' {
  interface World {
    shieldView: typeof shieldView; sendShield: typeof sendShield; tickShield: typeof tickShield; onFund: typeof onFund; resolveShield: typeof resolveShield;
  }
}

export const teamplayMethods = { shieldView, sendShield, tickShield, onFund, resolveShield };
