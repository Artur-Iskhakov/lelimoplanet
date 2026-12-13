// World system: economy (methods of World, split out of room.ts)
import { RANGE, SHOP_POS, } from '../../shared/config';
import { isArtifactId, ARTIFACT_BY_ID, MAX_LEVEL, TRADE_TAX, levelCost, sellBackValue, type ArtifactId, } from '../../shared/artifacts';
import { gearBlocker } from '../../shared/upgrades';
import { TOPIC_BY_ID } from '../../shared/learning/topics';
import { mastery } from './learning';
import { log, tag as ltag } from '../log';
import type { World } from '../room';
import type { Player, } from './common';

function nearShop(this: World, p: Player) { return Math.hypot(p.x - SHOP_POS.x, p.z - SHOP_POS.z) < RANGE.shop + 1; }

function pay(this: World, p: Player, price: number) {
  const fromCarried = Math.min(p.profile.coins, price);
  p.profile.coins -= fromCarried; p.profile.vault -= price - fromCarried;
}

function onBuy(this: World, p: Player, id: ArtifactId) {
  const a = isArtifactId(id) ? ARTIFACT_BY_ID[id] : undefined;
  if (!a) return;
  if (!this.nearShop(p)) return this.err(p, 'Walk to the Levi Shop first.');
  if (p.profile.arts[id]) return this.err(p, 'You already have it — upgrade it instead.');
  if (p.profile.coins + p.profile.vault < a.price) return this.err(p, `Need ${a.price - p.profile.coins - p.profile.vault} more Levi Coins.`);
  this.pay(p, a.price);
  this.metric(p, 'gear_coins', a.price, `${id} 1`);
  p.profile.arts[id] = 1;
  this.refreshStats(p);
  if (id === 'heart') p.hearts += p.st.extraHearts;
  this.event(p, 'buy');
  this.dirty(p);
  this.sys(`${p.profile.name} bought ${a.icon} ${a.name}!`);
  log.event(`[buy] ${ltag(p.profile.name)} ${id} for ${a.price}`);
}

function onUpgrade(this: World, p: Player, id: ArtifactId) {
  const a = isArtifactId(id) ? ARTIFACT_BY_ID[id] : undefined; const lv = a ? p.profile.arts[id] : 0;
  if (!a || !lv) return;
  if (!this.nearShop(p)) return this.err(p, 'Walk to the Levi Shop first.');
  if (lv >= MAX_LEVEL) return this.err(p, 'Already max level!');
  const L = p.profile.learn, ms: Record<string, number> = {};
  for (const [t, k] of Object.entries(L.know)) ms[t] = mastery(k);
  const why = gearBlocker(id, lv + 1, L.nodes, ms, t => TOPIC_BY_ID[t].title); // 🔬 knowledge unlocks better gear
  if (why) return this.err(p, why);
  const cost = levelCost(a, lv + 1);
  if (p.profile.coins + p.profile.vault < cost) return this.err(p, `Need ${cost - p.profile.coins - p.profile.vault} more Levi Coins.`);
  this.pay(p, cost);
  this.metric(p, 'gear_coins', cost, `${id} ${lv + 1}`);
  p.profile.arts[id] = lv + 1;
  const oldMax = this.maxHearts(p); this.refreshStats(p); p.hearts += this.maxHearts(p) - oldMax;
  this.event(p, 'upgrade');
  this.dirty(p);
  this.sys(`${p.profile.name} upgraded ${a.icon} ${a.name} to level ${lv + 1}!`);
  log.event(`[upgrade] ${ltag(p.profile.name)} ${id} -> ${lv + 1} for ${cost}`);
}

function onSellBack(this: World, p: Player, id: ArtifactId) {
  const a = isArtifactId(id) ? ARTIFACT_BY_ID[id] : undefined; const lv = a ? p.profile.arts[id] : 0;
  if (!a || !lv) return;
  if (!this.nearShop(p)) return this.err(p, 'Walk to the Levi Shop first.');
  const v = sellBackValue(a, lv);
  delete p.profile.arts[id];
  p.profile.coins += v;
  if (id === 'hoverboard') p.hover = false;
  if (id === 'rover') p.rover = false;
  this.refreshStats(p); p.hearts = Math.min(p.hearts, this.maxHearts(p));
  this.dirty(p);
  this.send(p, { t: 'sys', text: `Sold ${a.name} to the shop for ${v} Levi Coins.` });
  log.event(`[sellback] ${ltag(p.profile.name)} ${id} lvl ${lv} for ${v}`);
}

function onVault(this: World, p: Player, op: string, amount: number) {
  if (!this.nearShop(p)) return this.err(p, 'The Vault is at the Levi Shop.');
  const n = Math.floor(amount);
  if (!(n > 0)) return;
  if (op === 'dep') {
    const v = Math.min(n, p.profile.coins); if (!v) return;
    p.profile.coins -= v; p.profile.vault += v;
    this.event(p, 'deposit', v);
  } else {
    const v = Math.min(n, p.profile.vault); if (!v) return;
    p.profile.vault -= v; p.profile.coins += v;
  }
  this.dirty(p);
}

function onOffer(this: World, p: Player, to: number, id: ArtifactId, price: number) {
  if (this.time - p.offerSentAt < 3) return this.err(p, 'Wait a moment before sending another offer.');
  const a = isArtifactId(id) ? ARTIFACT_BY_ID[id] : undefined; const lv = a ? p.profile.arts[id] : 0;
  const o = this.players.get(to);
  price = Math.floor(price);
  if (!a || !lv) return this.err(p, 'You don\'t have that artifact.');
  if (!o || o === p) return this.err(p, 'That player is not here.');
  if (!(price >= TRADE_TAX && price <= 100000)) return this.err(p, `Price must be at least ${TRADE_TAX} (the shop tax).`);
  if (o.profile.arts[id]) return this.err(p, `${o.profile.name} already has ${a.name}.`);
  if (o.offer && o.offer.exp > this.time && o.offer.fromId !== p.id) return this.err(p, `${o.profile.name} is deciding on another offer. Try again soon.`);
  p.offerSentAt = this.time;
  const oid = this.nextOfferId++;
  o.offer = { oid, fromId: p.id, id, level: lv, price, exp: this.time + 30 };
  this.send(o, { t: 'offer', oid, fromId: p.id, from: p.profile.name, id, level: lv, price });
  this.send(p, { t: 'sys', text: `Offer sent to ${o.profile.name}: ${a.name} (level ${lv}) for ${price}.` });
}

function onOfferReply(this: World, p: Player, accept: boolean, oid?: number, price?: number) {
  const off = p.offer;
  if (!off || off.exp < this.time) { p.offer = null; return; }
  // the reply must name the exact offer and price the buyer saw (no last-second price change)
  if (oid !== off.oid || price !== off.price) return this.err(p, 'That offer changed. Look at it again.');
  p.offer = null;
  const s = this.players.get(off.fromId);
  if (!accept) { if (s) this.send(s, { t: 'sys', text: `${p.profile.name} said no to your offer.` }); return; }
  const a = ARTIFACT_BY_ID[off.id];
  if (!s || s.profile.arts[off.id] !== off.level) return this.err(p, 'The offer is no longer valid.');
  if (p.profile.arts[off.id]) return this.err(p, 'You already have it.');
  if (p.profile.coins + p.profile.vault < off.price) return this.err(p, 'Not enough Levi Coins.');
  this.pay(p, off.price);
  s.profile.vault += off.price - TRADE_TAX; // money goes straight to the seller's Vault (safe)
  delete s.profile.arts[off.id];
  if (off.id === 'hoverboard') s.hover = false;
  p.profile.arts[off.id] = off.level;
  this.refreshStats(s); this.refreshStats(p);
  s.hearts = Math.min(s.hearts, this.maxHearts(s));
  this.event(p, 'trade'); this.event(s, 'trade');
  this.dirty(p); this.dirty(s);
  this.sys(`🤝 ${s.profile.name} sold ${a.icon} ${a.name} (lvl ${off.level}) to ${p.profile.name} for ${off.price}.`);
  log.event(`[trade] ${ltag(s.profile.name)} -> ${ltag(p.profile.name)} ${off.id} lvl ${off.level} for ${off.price}`);
}

function onChat(this: World, p: Player, raw: string) {
  const text = String(raw).replace(/[\u0000-\u001f<>]/g, '').slice(0, 140).trim();
  if (!text) return;
  const now = Date.now();
  p.chatTimes = p.chatTimes.filter(t => now - t < 10_000);
  if (p.chatTimes.length >= 6) return this.err(p, 'Slow down with chat.');
  p.chatTimes.push(now);
  if (text.startsWith('/give ')) return this.give(p, text);
  if (text === '/help') return this.send(p, { t: 'sys', text: 'Commands: /give <name> <amount> — send carried Levi Coins to a friend.' });
  this.broadcast({ t: 'chat', from: p.profile.name, text, color: p.color });
}

function give(this: World, p: Player, text: string) {
  const m = text.match(/^\/give\s+(.+?)\s+(\d{1,6})$/);
  if (!m) return this.err(p, 'Usage: /give <name> <amount>');
  const amount = parseInt(m[2], 10);
  const target = this.findOnline(m[1]);
  if (!target || target === p) return this.err(p, 'That player is not online.');
  if (amount < 1 || amount > p.profile.coins) return this.err(p, 'Not enough carried Levi Coins.');
  p.profile.coins -= amount; target.profile.coins += amount;
  this.dirty(p); this.dirty(target);
  this.send(target, { t: 'sys', text: `🎁 ${p.profile.name} gave you ${amount} Levi Coins!` });
  this.send(p, { t: 'sys', text: `You gave ${amount} Levi Coins to ${target.profile.name}.` });
  log.event(`[give] ${ltag(p.profile.name)} -> ${ltag(target.profile.name)} ${amount}`);
}

declare module '../room' {
  interface World {
    nearShop: typeof nearShop;
    pay: typeof pay;
    onBuy: typeof onBuy;
    onUpgrade: typeof onUpgrade;
    onSellBack: typeof onSellBack;
    onVault: typeof onVault;
    onOffer: typeof onOffer;
    onOfferReply: typeof onOfferReply;
    onChat: typeof onChat;
    give: typeof give;
  }
}

export const economyMethods = { nearShop, pay, onBuy, onUpgrade, onSellBack, onVault, onOffer, onOfferReply, onChat, give };
