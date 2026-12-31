import type { ClientMsg, PlayerSnap, ServerMsg } from '../../shared/protocol';
import { homeX, inGlow, sideX } from '../../shared/glowside';

type Handler = (m: any) => void;

/** 🌗 The one place where the two sides of the planet are translated. The server keeps flipped players far to the west
 *  (shared/glowside.ts); the page thinks in normal coordinates on both sides. `glow` = my side, told by the server in every `tp`. */
export class SideMap {
  glow = false;
  /** players of the last snapshot who are on the OTHER side than me */
  readonly far = new Set<number>();
  /** Fold one server message to normal coordinates. Returns null when it happened on the other side and must not be seen or heard here. */
  incoming(m: ServerMsg): ServerMsg | null {
    switch (m.t) {
      case 'welcome': this.glow = false; this.far.clear(); return m;
      case 'tp': this.glow = inGlow(m.x); return this.glow ? { ...m, x: homeX(m.x) } : m;
      case 'gain': return inGlow(m.x) ? { ...m, x: homeX(m.x) } : m; // always mine
      case 'snap': {
        this.far.clear();
        for (const p of m.p as PlayerSnap[]) { const g = inGlow(p[3]); if (g !== this.glow) this.far.add(p[0]); if (g) p[3] = homeX(p[3]); }
        return this.glow ? { ...m, b: [], k: [], n: [] } : m; // monsters and crews stay on the normal side
      }
      // things that are seen and heard where they happen
      case 'poof': case 'super': case 'colony': case 'cargo': case 'impact': case 'meteor': return inGlow(m.x) !== this.glow ? null : this.glow ? { ...m, x: homeX(m.x) } : m;
      case 'zap': return inGlow(m.from[0]) === this.glow && !this.glow ? m : null;
      case 'erupt': return this.glow ? null : m;
      default: return m;
    }
  }
  outgoing(m: ClientMsg): ClientMsg { return this.glow && m.t === 'in' ? { ...m, x: sideX(m.x, true) } : m; }
}

export class Net {
  ws: WebSocket;
  readonly side = new SideMap();
  private handlers = new Map<string, Handler[]>();
  onClose: (() => void) | null = null;

  constructor() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws.onmessage = (e) => {
      let m: ServerMsg | null;
      try { m = JSON.parse(e.data) as ServerMsg; } catch { return; }
      m = this.side.incoming(m);
      if (m) for (const h of this.handlers.get(m.t) ?? []) h(m);
    };
    this.ws.onclose = () => this.onClose?.();
  }
  ready() { return new Promise<void>((res, rej) => { this.ws.onopen = () => res(); this.ws.onerror = () => rej(new Error('Cannot reach the game server.')); }); }
  on<T extends ServerMsg['t']>(t: T, h: (m: Extract<ServerMsg, { t: T }>) => void) {
    if (!this.handlers.has(t)) this.handlers.set(t, []);
    this.handlers.get(t)!.push(h);
  }
  send(m: ClientMsg) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(this.side.outgoing(m))); }
}
