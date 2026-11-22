import type { ClientMsg, ServerMsg } from '../../shared/protocol';

type Handler = (m: any) => void;
export class Net {
  ws: WebSocket;
  private handlers = new Map<string, Handler[]>();
  onClose: (() => void) | null = null;

  constructor() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    this.ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws.onmessage = (e) => {
      let m: ServerMsg;
      try { m = JSON.parse(e.data); } catch { return; }
      this.handlers.get(m.t)?.forEach(h => h(m));
    };
    this.ws.onclose = () => this.onClose?.();
  }
  ready() { return new Promise<void>((res, rej) => { this.ws.onopen = () => res(); this.ws.onerror = () => rej(new Error('Cannot reach the game server.')); }); }
  on<T extends ServerMsg['t']>(t: T, h: (m: Extract<ServerMsg, { t: T }>) => void) {
    if (!this.handlers.has(t)) this.handlers.set(t, []);
    this.handlers.get(t)!.push(h);
  }
  send(m: ClientMsg) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
}
