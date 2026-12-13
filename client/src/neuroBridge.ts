// 🪰 Neuro Lab ⇄ game tab. The Neuro Lab page (its own tab, no server connection) posts achievements on a
// BroadcastChannel; this tab answers its pings, forwards achievements to the server and passes the answer back.
import type { ClientMsg, ServerMsg } from '../../shared/protocol';
import { NEURO_CHANNEL, parseNeuroBus, type NeuroBus } from '../../shared/neuro';

export interface NeuroBridge { reply(m: Extract<ServerMsg, { t: 'neuro' }>): void }

/** send = the game's ui.send; ready = logged in and connected (else the Neuro Lab says "open Leo Planet"); little = a little profile (U9). */
export function startNeuroBridge(send: (m: ClientMsg) => void, ready: () => boolean, little: () => boolean = () => false): NeuroBridge {
  if (typeof BroadcastChannel === 'undefined') return { reply() {} };
  const bc = new BroadcastChannel(NEURO_CHANNEL);
  const post = (m: NeuroBus) => bc.postMessage(m);
  bc.onmessage = e => {
    const m = parseNeuroBus(e.data);
    if (m?.t === 'neuroPing') post({ t: 'neuroPong', ready: ready(), little: little() });
    else if (m?.t === 'neuroTm' && ready()) send({ t: 'tm', k: m.k, v: m.v }); // 📊 numbers only
    else if (m?.t === 'neuroAch' && ready()) send({ t: 'neuro', kind: m.kind, ts: m.ts });
  };
  return { reply: m => post({ t: 'neuroStars', kind: m.kind, stars: m.stars, first: m.first, text: m.text }) };
}
