// Bot state: one JSON file on the Fly volume. Written atomically (tmp + rename), so a restart never leaves half a file.
import fs from 'node:fs';
import path from 'node:path';
import type { Draft, History } from './compose.ts';

export interface Prepared { issue: string; draft: Draft; preparedAt: string; cancelled: boolean; approved?: boolean }
export interface Published { issue: string; at: string; messageIds: number[]; firstLink?: string }

export interface State {
  paused: boolean;
  updateOffset: number;
  topicOverride?: string;
  prepared?: Prepared;
  published: Published[]; // newest first
  history: History[]; // newest first, what Claude sees against repeats
  lastPostAt?: string; // ISO; PRs merged after this are "news"
  failures: { issue: string; at: string; error: string }[];
}

const EMPTY: State = { paused: false, updateOffset: 0, published: [], history: [], failures: [] };

export class Store {
  state: State;
  private file: string;
  constructor(file: string) {
    this.file = file;
    try { this.state = { ...EMPTY, ...JSON.parse(fs.readFileSync(file, 'utf8')) }; }
    catch { this.state = structuredClone(EMPTY); }
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.state, null, 2));
    fs.renameSync(tmp, this.file);
  }
}
