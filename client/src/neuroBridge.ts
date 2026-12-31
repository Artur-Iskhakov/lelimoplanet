// 🪰 Neuro Lab ⇄ game tab. The Neuro Lab page (its own tab, no server connection) posts achievements on a
// BroadcastChannel; this tab answers its pings, forwards achievements to the server and passes the answer back.
// Fly School (docs/specs/fly-pet.md): `neuroFly` / `neuroFlyAct` go to the server as `flypet`; the server's `flypet`
// reply goes back as `neuroFlyState`; every pong carries the pet state from `you.pet`.
import type { ClientMsg, ServerMsg } from '../../shared/protocol';
import type { FlyPetView } from '../../shared/flypet';
import { NEURO_CHANNEL, parseNeuroBus, type NeuroBus } from '../../shared/neuro';
import { OWNER_KEY, forgetFlySchool } from './neuro/flySchool';
import { SPACE_KEY, WORM_KEY } from '../../shared/neuro';

export interface NeuroBridge {
  reply(m: Extract<ServerMsg, { t: 'neuro' }>): void;
  /** the server's answer to a `flypet` message: the lab page shows the new pet state */
  flypet(m: Extract<ServerMsg, { t: 'flypet' }>): void;
}

/** "Delete my player" in this browser: forget the lab fly kept here too (its saved memory and its Fly School progress) and the Worm Lab and Space Map medals. */
export const forgetLabFly = () => { forgetFlySchool(); try { localStorage.removeItem(WORM_KEY); localStorage.removeItem(SPACE_KEY); localStorage.removeItem(OWNER_KEY); } catch { /* private mode */ } };

/**
 * send = the game's ui.send; ready = logged in and connected (else the Neuro Lab says "open Leo Planet");
 * little = a little profile (U9); pet = the player's pet state (`you.pet`), sent with every pong.
 */
export function startNeuroBridge(send: (m: ClientMsg) => void, ready: () => boolean, little: () => boolean = () => false, pet: () => FlyPetView | undefined = () => undefined): NeuroBridge {
  if (typeof BroadcastChannel === 'undefined') return { reply() {}, flypet() {} };
  const bc = new BroadcastChannel(NEURO_CHANNEL);
  const post = (m: NeuroBus) => bc.postMessage(m);
  bc.onmessage = e => {
    const m = parseNeuroBus(e.data);
    if (m?.t === 'neuroPing') { const p = ready() ? pet() : undefined; post(p ? { t: 'neuroPong', ready: ready(), little: little(), pet: p } : { t: 'neuroPong', ready: ready(), little: little() }); }
    else if (m?.t === 'neuroTm' && ready()) send({ t: 'tm', k: m.k, v: m.v }); // 📊 numbers only
    else if (m?.t === 'neuroAch' && ready()) send({ t: 'neuro', kind: m.kind, ts: m.ts });
    else if (m?.t === 'neuroFly' && ready()) send({ t: 'flypet', act: 'stage', stage: m.stage, ts: m.ts });
    else if (m?.t === 'neuroFlyAct' && ready()) send({ t: 'flypet', act: 'release' });
  };
  return {
    reply: m => post({ t: 'neuroStars', kind: m.kind, stars: m.stars, first: m.first, text: m.text }),
    flypet: m => post(m.why ? { t: 'neuroFlyState', pet: m.pet, why: m.why } : { t: 'neuroFlyState', pet: m.pet }),
  };
}
