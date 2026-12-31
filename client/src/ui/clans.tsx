// Clan panel (K): create or join a clan, invite friends, and set relations with other clans (ally / neutral / war).
// NPC crews are shown in the same table (their relation comes from your friendship with them).
import { useEffect, useState } from 'preact/hooks';
import { CLAN_COLORS, CLAN_MAX, REL_LABEL, ROLES, crewRel, type ClanView, type Rel } from '../../../shared/clans';
import { CREWS, isHostile } from '../../../shared/crews';
import { BIOME_NAMES } from '../../../shared/terrain';
import { RAID_RULES } from '../../../shared/raids';
import { rocketLevel } from '../../../shared/levels';
import { LIBI_STAGES } from '../../../shared/planets';
import { clanOfName, relOf, ui, useUI } from './store';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
export const Tag = ({ c }: { c: ClanView }) => <b class="ctag" style={{ color: hex(c.color) }}>[{c.tag}]</b>;
const send = (m: Omit<Extract<import('../../../shared/protocol').ClientMsg, { t: 'clan' }>, 't'>) => ui.send({ t: 'clan', ...m });
const dropOffer = (clan: number, kind: string) => ui.set({ offers: ui.state.offers.filter(o => !(o.clan === clan && o.kind === kind)) });

/** Offers that still make sense (called when the clans or their relations change): an invitation while I have no clan; a proposal to
 *  my clan while I lead it and the relation is the one it was made for (an alliance from neutral, peace from war, a merge from allies). */
export function offersThatFit<O extends { kind: string; clan: number }>(offers: O[], myName: string, st: { clans: ClanView[]; rels: [number, number, Rel][] }): O[] {
  const me = myName.toLowerCase(), mine = st.clans.find(c => c.members.includes(me));
  const need: Record<string, Rel> = { ally: 'neutral', peace: 'war', merge: 'ally' };
  return offers.filter(o => {
    if (!st.clans.some(c => c.id === o.clan)) return false;
    if (o.kind === 'invite') return !mine;
    if (mine?.leader !== me || mine.id === o.clan) return false;
    const rel = st.rels.find(([a, b]) => (a === mine.id && b === o.clan) || (b === mine.id && a === o.clan))?.[2] ?? 'neutral';
    return rel === need[o.kind];
  });
}

function close() { ui.set({ clanOpen: false }); ui.onClose(); }

export function ClanPanel() {
  const s = useUI();
  if (!s.clanOpen || !s.you) return null;
  const mine = clanOfName(s.myName, s);
  const leader = !!mine && mine.leader === s.myName.toLowerCase();
  const online = new Set(s.board.map(r => r[0].toLowerCase()));
  return (
    <div class="overlay dim" id="clans">
      <div class="panel lab">
        <div class="lab-head"><div class="lab-title"><h2>🏴 CLANS</h2><small>Up to {CLAN_MAX} scouts · allies never hurt each other</small></div>
          <div class="lab-right"><button class="x" onClick={close}>✕</button></div></div>
        <Offers mine={mine} />
        {mine ? <MyClan c={mine} leader={leader} online={online} /> : <Create />}
        <h3 class="sect">🌐 Relations</h3>
        <table class="rels">
          <tr><th>Clan / crew</th><th>Scouts</th><th>Relation</th><th /></tr>
          {s.clans.filter(c => c.id !== mine?.id).map(c => {
            const rel = relOf(mine?.id, c.id, s);
            return (
              <tr><td><Tag c={c} /> {c.name}</td><td>{c.members.length} ({c.members.filter(m => online.has(m)).length} online)</td>
                <td class={`rel ${rel}`}>{REL_LABEL[rel]}</td>
                <td class="acts">{leader && <RelButtons clan={c.id} rel={rel} />}</td></tr>
            );
          })}
          {CREWS.map(cr => {
            const f = s.you!.friends?.[cr.id] ?? 0, rel = crewRel(f, isHostile(cr.id, f, false));
            return <tr class="crew"><td><b style={{ color: hex(cr.color) }}>{cr.short}</b> {cr.name} <small>(NPC crew)</small></td><td>friendship {f}</td><td class={`rel ${rel}`}>{REL_LABEL[rel]}</td><td class="acts"><small>gifts and help (E next to them)</small></td></tr>;
          })}
        </table>
        {!s.clans.length && <p class="say">No clans yet. Be the first to found one!</p>}
        <Race />
        <h3 class="sect">⚔️ Raid rules</h3>
        <ul class="fine raidrules">{RAID_RULES.map(r => <li>{r}</li>)}</ul>
      </div>
    </div>
  );
}

/** 🏁 The rocket race: every clan builds its own rocket base; players without a clan build together as Free Colonists. */
function Race() {
  const s = useUI();
  if (!s.race.length) return null;
  const mine = clanOfName(s.myName, s), myKey = mine ? `c${mine.id}` : 'free';
  return (
    <>
      <h3 class="sect">🏁 Rocket race</h3>
      <table class="rels race">
        <tr><th>Team</th><th>Rocket level</th><th>Readiness</th><th>🪐 Libi</th></tr>
        {s.race.map(([k, name, tag, color, level, total, , libi]) => (
          <tr class={k === myKey ? 'me' : ''}><td><b style={{ color: hex(color) }}>[{tag}]</b> {name}{k === myKey ? ' (you)' : ''}</td><td>{rocketLevel(level).icon} {level} · {rocketLevel(level).name}</td>
            <td><span class="racebar"><span style={{ width: `${total}%` }} /></span> {total}%</td>
            <td>{libi ? `${LIBI_STAGES[libi - 1].icon} ${LIBI_STAGES[libi - 1].name}` : '—'}</td></tr>
        ))}
      </table>
      <p class="fine">Each clan builds its own base and rocket. Power works only inside your team. Enemy clans can break your buildings at night (see the raid rules). 🪐 Libi: ⛺ Outpost → 🏘️ Town → 🏙️ City — every stage pays each player once.</p>
    </>
  );
}

function RelButtons({ clan, rel }: { clan: number; rel: Rel }) {
  const set = (r: Rel) => send({ act: 'rel', clan, rel: r });
  if (rel === 'ally') return <><button class="pill go" title="Your ally's players move into your clan (if there is room)" onClick={() => send({ act: 'merge', clan })}>🔗 Invite to merge</button> <button class="pill" onClick={() => set('neutral')}>End alliance</button></>;
  if (rel === 'war') return <button class="pill go" onClick={() => set('neutral')}>🕊️ Offer peace</button>;
  return <><button class="pill go" onClick={() => set('ally')}>🤝 Offer alliance</button> <button class="pill warbtn" onClick={() => set('war')}>⚔️ War</button></>;
}

function Offers({ mine }: { mine?: ClanView }) {
  const s = useUI();
  const now = Date.now();
  const list = s.offers.filter(o => o.exp > now && (o.kind === 'invite' ? !mine : !!mine));
  if (!list.length) return null;
  return (
    <div class="clanoffers">{list.map(o => {
      const c = s.clans.find(x => x.id === o.clan); if (!c) return null;
      const text = o.kind === 'invite' ? <>{o.from} invites you to <Tag c={c} /> {c.name}</>
        : o.kind === 'ally' ? <><Tag c={c} /> {c.name} offers an ALLIANCE</>
        : o.kind === 'merge' ? <><Tag c={c} /> {c.name} invites your whole clan to JOIN them (one clan, one rocket)</>
        : <><Tag c={c} /> {c.name} offers PEACE</>;
      const yes = () => { if (o.kind === 'invite') send({ act: 'join', clan: o.clan }); else send({ act: 'answer', clan: o.clan, yes: true, kind: o.kind }); dropOffer(o.clan, o.kind); };
      const no = () => { if (o.kind === 'invite') send({ act: 'decline', clan: o.clan }); else send({ act: 'answer', clan: o.clan, yes: false, kind: o.kind }); dropOffer(o.clan, o.kind); };
      return <div class="clanoffer"><span>📨 {text}</span><span><button class="pill go" onClick={yes}>Yes</button> <button class="pill" onClick={no}>No</button></span></div>;
    })}</div>
  );
}

function Create() {
  const [name, setName] = useState(''), [tag, setTag] = useState(''), [color, setColor] = useState(0);
  return (
    <div class="clancreate">
      <p class="say">You are not in a clan. Found one, or ask a friend to invite you.</p>
      <div class="row">
        <label>Clan name<input value={name} maxLength={18} placeholder="e.g. Star Wolves" onInput={e => setName((e.target as HTMLInputElement).value)} /></label>
        <label>Tag<input value={tag} maxLength={4} placeholder="WOLF" onInput={e => setTag((e.target as HTMLInputElement).value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} /></label>
      </div>
      <div class="swatches">{CLAN_COLORS.map((c, i) => <button class={`sw ${i === color ? 'on' : ''}`} style={{ background: hex(c) }} onClick={() => setColor(i)} title="clan colour" />)}</div>
      <button class="big" disabled={name.trim().length < 3 || tag.length < 2} onClick={() => send({ act: 'create', name: name.trim(), tag, color })}>🏴 FOUND THE CLAN</button>
    </div>
  );
}

function MyClan({ c, leader, online }: { c: ClanView; leader: boolean; online: Set<string> }) {
  const s = useUI();
  const free = s.board.filter(r => !r[4] && r[0].toLowerCase() !== s.myName.toLowerCase());
  const [pick, setPick] = useState(''), [sure, setSure] = useState(false);
  useEffect(() => setSure(false), [c.id, c.members.length]); // the clan changed: ask again
  const level = s.race.find(r => r[0] === `c${c.id}`)?.[4];
  return (
    <div class="myclan" style={{ borderColor: hex(c.color) }}>
      <h3><Tag c={c} /> {c.name}</h3>
      <ul class="members">{c.members.map(m => {
        const row = s.board.find(r => r[0].toLowerCase() === m);
        return (
          <li><span class={`dot ${online.has(m) ? 'on' : ''}`} />{m === c.leader ? '👑 ' : ''}{row ? row[0] : m}
            {c.roles?.[m] && <span class="role" title={ROLES[c.roles[m]].perk}> {ROLES[c.roles[m]].icon} {ROLES[c.roles[m]].name}</span>}
            <small>{row ? (row[5] < 0 ? 'Plaza' : BIOME_NAMES[row[5]] ?? 'Libi Planet') : 'offline'}</small>
            {leader && <select class="rolepick" value={c.roles?.[m] ?? 'none'} onChange={e => send({ act: 'role', name: m, role: (e.target as HTMLSelectElement).value })}>
              <option value="none">no role</option>{(Object.keys(ROLES) as (keyof typeof ROLES)[]).map(r => <option value={r}>{ROLES[r].icon} {ROLES[r].name}</option>)}</select>}
            {leader && m !== c.leader && <span class="macts"><button class="pill" onClick={() => send({ act: 'lead', name: m })}>make leader</button> <button class="pill" onClick={() => send({ act: 'kick', name: m })}>remove</button></span>}
          </li>
        );
      })}</ul>
      <div class="row">
        {c.members.length < CLAN_MAX && (free.length
          ? <><select value={pick} onChange={e => setPick((e.target as HTMLSelectElement).value)}><option value="">invite a scout…</option>{free.map(r => <option value={r[0]}>{r[0]}</option>)}</select>
              <button class="pill go" disabled={!pick} onClick={() => { send({ act: 'invite', name: pick }); setPick(''); }}>📨 Invite</button></>
          : <small class="fine">Everyone online is already in a clan.</small>)}
        <button class={`pill ${sure ? 'warbtn' : ''}`} onClick={() => { if (!sure) return setSure(true); setSure(false); send({ act: 'leave' }); }}>{sure ? 'Yes, leave' : 'Leave clan'}</button>
        {sure && <button class="pill" onClick={() => setSure(false)}>Stay</button>}
      </div>
      {sure && <p class="say" role="alert">{c.members.length === 1
        ? `You are the last one in the clan. If you leave, the clan is gone for ever, with its rocket level${level ? ` (${level})` : ''} and everything in its storage. Your buildings stay yours.`
        : 'Do you really want to leave? You can come back only if a friend invites you.'}</p>}
      <p class="fine">🎭 Roles (the leader chooses, each can change every 10 min): {(Object.keys(ROLES) as (keyof typeof ROLES)[]).map(r => `${ROLES[r].icon} ${ROLES[r].name} — ${ROLES[r].perk}`).join(' · ')}</p>
    </div>
  );
}
