// World system: 🧸 Toy Moon — the safe playground for the youngest players (see shared/toymoon.ts).
import { HATS, TOY, TOY_HOME_PORTAL, TOY_PORTAL, TOY_STATIONS, TOY_TURBO_EVERY, TOY_TURBO_MS, isToyGame, makeToyRound, onToy, stickersOf, STICKERS, type ToyGame } from '../../shared/toymoon';
import { heightAt } from '../../shared/terrain';
import { SHOP_POS } from '../../shared/config';
import { LifeState } from '../../shared/protocol';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import type { Player } from './common';

let roundId = 0;
export type ToyMsg = { act: 'go' | 'home' | 'start' | 'answer' | 'hat'; game?: string; id?: number; a?: number; hat?: number };

function junior(p: Player) { return (p.profile.junior ??= { right: 0, hat: 0 }); }

function onToyMoon(this: World, p: Player, m: ToyMsg) {
  if (p.life !== LifeState.Alive) return;
  const J = junior(p);
  switch (m.act) {
    case 'go': {
      if (Math.hypot(p.x - TOY_PORTAL.x, p.z - TOY_PORTAL.z) > 4) return this.err(p, 'Walk into the Toy Moon portal on the plaza.');
      const x = TOY.x + (Math.random() - 0.5) * 4, z = TOY.z - 14;
      this.send(p, { t: 'travel', planet: 2 });
      this.teleport(p, { x, y: heightAt(x, z) + 0.5, z });
      return;
    }
    case 'home': {
      if (Math.hypot(p.x - TOY_HOME_PORTAL.x, p.z - TOY_HOME_PORTAL.z) > 4 && !(p.little && onToy(p.x, p.z))) return;
      p.little = false;
      // 2 m from the plaza portal (its own E prompt shows, the way back), on the side away from the Levi Shop (outside the shop's range)
      const dx = TOY_PORTAL.x - SHOP_POS.x, dz = TOY_PORTAL.z - SHOP_POS.z, d = Math.hypot(dx, dz);
      const x = TOY_PORTAL.x + (dx / d) * 2, z = TOY_PORTAL.z + (dz / d) * 2;
      this.teleport(p, { x, y: heightAt(x, z) + 0.5, z });
      return;
    }
    case 'start': {
      if (!isToyGame(m.game) || !onToy(p.x, p.z)) return;
      const st = TOY_STATIONS.find(s => s.game === m.game)!;
      if (!p.little && Math.hypot(p.x - st.x, p.z - st.z) > 6) return this.err(p, 'Walk to the play station first.'); // little astronauts play from the tap menu
      const { round, answer } = makeToyRound(m.game as ToyGame, (Date.now() ^ (++roundId * 7919)) >>> 0, J.right);
      p.toy = { id: ++roundId, game: m.game as ToyGame, answer, at: this.time };
      this.send(p, { t: 'toyRound', round: { ...round, id: p.toy.id } });
      return;
    }
    case 'answer': {
      const cur = p.toy;
      if (!cur || cur.id !== m.id || !Number.isInteger(m.a) || this.time - cur.at < 0.6) return;
      p.toy = null; p.lastToyAt = this.time;
      const ok = m.a === cur.answer;
      this.metric(p, ok ? 'toy_ok' : 'toy_miss', 1, cur.game);
      let sticker: string | undefined, hat: number | undefined, turbo = false;
      if (ok) {
        const before = stickersOf(J.right);
        J.right++;
        if (stickersOf(J.right) > before) sticker = STICKERS[stickersOf(J.right) - 1];
        hat = HATS.findIndex(h => h.need === J.right); if (hat <= 0) hat = undefined;
        if (J.right % TOY_TURBO_EVERY === 0) {
          // 🔋 the little one charged the family's batteries: +25% at night for 10 minutes
          const k = this.teamOf(p.profile.name), ts = this.teamState(k);
          ts.turboUntil = Math.max(Date.now(), ts.turboUntil ?? 0) + TOY_TURBO_MS; this.save.markDirty();
          this.tellTeam(k, `🧸🔋 ${p.profile.name} played on Toy Moon and CHARGED your batteries: +25% at night for 10 more minutes!`);
          this.recompute(); turbo = true;
        }
        this.store.markDirty(p.profile.name);
        log.event(`[toy] ${ltag(p.profile.name)} ${cur.game} ok (${J.right})`);
        // 🧑‍🏫 Cadet Coach: a big player standing next to a LITTLE astronaut shares the success (+1 Molly Star, at most 10 a day)
        const today = new Date().toISOString().slice(0, 10);
        if (p.little) for (const o of this.players.values()) {
          if (o === p || o.little || o.toy || this.time - (o.lastToyAt ?? -99) < 30 || Math.hypot(o.x - p.x, o.z - p.z) > 8) continue; // coaches don't play the games themselves
          const cc = (o.profile.coach ??= { day: today, n: 0 }); if (cc.day !== today) { cc.day = today; cc.n = 0; }
          if (cc.n >= 10) continue;
          cc.n++; o.profile.learn.stars++; o.profile.learn.starsTotal++; this.store.markDirty(o.profile.name);
          this.send(o, { t: 'sys', text: `🧑‍🏫 Coach bonus: +1 ⭐ — you helped ${p.profile.name} on Toy Moon!` }); this.sendYou(o);
          this.metric(o, 'coach', 1); // no name in `info`: the little child's nickname must not live in a grown-up's row (forget, VS-19)
        }
      }
      this.send(p, { t: 'toyResult', ok, answer: cur.answer, sticker, hat, turbo });
      this.sendYou(p);
      return;
    }
    case 'hat': {
      const h = m.hat ?? 0;
      if (!Number.isInteger(h) || h < 0 || h >= HATS.length || HATS[h].need > J.right) return;
      J.hat = h; this.store.markDirty(p.profile.name); this.sendYou(p);
      return;
    }
  }
}

/** 🧸 Little astronaut mode: the player starts on Toy Moon and plays from a tap menu (no walking needed). */
function littleStart(this: World, p: Player) {
  p.little = true;
  if (!p.profile.littleSeen) { p.profile.littleSeen = true; p.profile.peace = true; this.store.markDirty(p.profile.name); this.sendYou(p); } // 🌿 the youngest start in Peaceful mode
  const x = TOY.x, z = TOY.z - 8;
  this.teleport(p, { x, y: heightAt(x, z) + 0.5, z });
  log.event(`[toy] ${ltag(p.profile.name)} started as a little astronaut`);
}

declare module '../room' {
  interface World { onToyMoon: typeof onToyMoon; littleStart: typeof littleStart }
}
export const toyMethods = { onToyMoon, littleStart };
