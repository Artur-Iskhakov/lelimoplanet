// A tiny shared state for the Preact panels (Molly Institute, Library). main.ts writes, components read.
import { useEffect, useState } from 'preact/hooks';
import type { AttemptView, BoardRow, ClientMsg, RaceRow, ServerMsg, YouState } from '../../../shared/protocol';
import type { ClanView, Rel } from '../../../shared/clans';
import type { TaskView } from '../../../shared/learning/types';

export type TaskMsg = { task: TaskView; mode: 'practice' | 'research' | 'review' | 'tune' | 'call' | 'gear'; node?: string; diff?: 1 | 2 | 3 };
export type TaskOfferMsg = Extract<ServerMsg, { t: 'taskOffer' }>;
export type ResultMsg = Extract<ServerMsg, { t: 'result' }>;

export interface UIState {
  you: YouState | null;
  labOpen: boolean;
  /** 🚪 a lab page open inside the game (ui/labFrame.tsx) */
  labPage: { id: import('./labFrame').LabPageId; url: string } | null;
  libraryOpen: boolean;
  task: TaskMsg | null;
  /** ★/★★/★★★: three tasks to choose from */
  taskOffer: TaskOfferMsg | null;
  result: ResultMsg | null;
  library: AttemptView[] | null;
  /** 🏛️ Molly Institute: the lab page open (a LabId from shared/learning/labs; null = the institute hub) */
  lab: string | null;
  /** tech node or topic open in the Institute (null = the lab page or the hub) */
  node: string | null;
  rulesOpen: boolean;
  /** HQ mission journal */
  journalOpen: boolean;
  /** clans: all clans, relations between them, offers waiting for me, the clan panel */
  clans: ClanView[];
  rels: [number, number, Rel][];
  offers: { kind: 'invite' | 'ally' | 'peace' | 'merge'; clan: number; from: string; exp: number }[];
  /** 🏁 the rocket race: every team's level and readiness */
  race: RaceRow[];
  clanOpen: boolean;
  /** who is online (from the server every 2 s) */
  board: BoardRow[];
  myName: string;
  /** second hint level: the first step of the solution (from the server) */
  stepHint: { tid: number; step: string } | null;
  /** smart hint shown right now */
  hint: { id: string; text: string } | null;
  /** tutorial step (-1 = off) */
  tutorial: number;
  /** coins picked up so far in the coin step of the tutorial */
  tutCoins: number;
  /** intro comic panel (-1 = off) */
  intro: number;
  /** Molly's recorded voice in the story and the tutorial: off until the player turns it on (Artur) */
  introSound: boolean;
  /** 🧸 Toy Moon: the game being played, its round and the last result; the sticker album */
  toyGame: import('../../../shared/toymoon').ToyGame | null;
  toyRound: import('../../../shared/toymoon').ToyRound | null;
  toyResult: Extract<ServerMsg, { t: 'toyResult' }> | null;
  toyAlbum: boolean;
  /** 🧸 little astronaut mode: the tap menu of games */
  toyMenu: boolean;
  /** 📻 Dr. Molly is calling (Y = help, N = later) */
  call: { id: number; title: string; text: string } | null;
  /** 📈 the Progress panel (P) and its data from the server */
  progressOpen: boolean;
  /** 🆕 the "What's new" card (once per update) */
  newsOpen: boolean;
  /** VS-19: the "For grown-ups" page (login screen and Esc menu) */
  grownupsOpen: boolean;
  /** VS-19: "Delete my player" dialog; `deleteMsg` = the server's answer when the PIN was wrong; `deleteBusy` = waiting for the server */
  deleteOpen: boolean; deleteMsg: string; deleteBusy: boolean;
  /** ⚡ Molly Arcade: the race on screen (arcadeOn = the arcade view is open) */
  arcade: import('./arcade').ArcadeMsg | null;
  arcadeOn: boolean;
  progress: Extract<ServerMsg, { t: 'progress' }> | null;
  /** 🐚 the Shore page, and the newest thing found on Tide Shore (its picture flies into the shell button; n = a counter) */
  /** 🌗 I am on the other side · the "Lighter" button · I stand at a flip stone */
  glow: boolean; glowLight: boolean; atStone: boolean;
  /** 👁 the peek lens: null = not here, false = shut, true = open */
  glowPeek: boolean | null;
  /** 🌗 which of the three lights of Glowside is on · its card is shown (the first time it is used) */
  glowKind: import('../lifeBrain').LightKind; glowKindCard: boolean;
  /** 🌗 the page of finds · the place I stand at */
  glowOpen: boolean; glowPlace: import('../../../shared/glowFinds').GlowPlace | null;
  shoreOpen: boolean;
  shoreNew: { kind: import('../../../shared/shore').ShoreKind; i: number; n: number } | null;
}

const listeners = new Set<() => void>();
export const ui = {
  state: { you: null, labOpen: false, labPage: null, libraryOpen: false, task: null, taskOffer: null, result: null, library: null, lab: null, node: null, rulesOpen: false, journalOpen: false, clans: [], rels: [], offers: [], race: [], clanOpen: false, board: [], myName: '', stepHint: null, hint: null, tutorial: -1, tutCoins: 0, intro: -1, introSound: false, toyGame: null, toyRound: null, toyResult: null, toyAlbum: false, toyMenu: false, call: null, progressOpen: false, newsOpen: false, grownupsOpen: false, deleteOpen: false, deleteMsg: '', deleteBusy: false, arcade: null, arcadeOn: false, progress: null, glow: false, glowLight: false, atStone: false, glowPeek: null, glowKind: 'plain', glowKindCard: false, glowOpen: false, glowPlace: null, shoreOpen: false, shoreNew: null } as UIState,
  send: (_m: ClientMsg) => {},
  /** Called when a panel closes (to lock the mouse again etc.). */
  onClose: () => {},
  /** 🏗️ "Build it now": close the Institute and enter Build Mode with a building of this research selected (set by main.ts). */
  buildNow: (_node: string) => {},
  /** 🌗 Flip to the other side or go home (set by main.ts). */
  flip: () => {},
  /** 👁 The eye button or its key goes down (true) or up (set by main.ts). */
  peek: (_down: boolean) => {},
  set(patch: Partial<UIState>) { this.state = { ...this.state, ...patch }; for (const l of listeners) l(); },
};

/** Clan helpers used by the panels and the 3D name tags. */
export function clanOfName(name: string, s = ui.state) { const k = name.toLowerCase(); return s.clans.find(c => c.members.includes(k)); }
export function relOf(a: number | undefined, b: number | undefined, s = ui.state): Rel {
  if (!a || !b) return 'neutral';
  if (a === b) return 'ally';
  return s.rels.find(([x, y]) => (x === a && y === b) || (x === b && y === a))?.[2] ?? 'neutral';
}

export function useUI() {
  const [, force] = useState(0);
  const seen = ui.state;
  useEffect(() => {
    const l = () => force(x => x + 1);
    listeners.add(l);
    if (ui.state !== seen) l(); // the state changed between the first render and this effect — don't miss it
    return () => { listeners.delete(l); };
  }, []);
  return ui.state;
}
