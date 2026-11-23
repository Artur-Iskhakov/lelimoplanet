// Read-only GitHub inputs: editorial files on main, merged PRs, the weekly screenshot set on the `channel-shots` branch.
// Token: fine-grained, this repository only, Contents: read + Pull requests: read. The bot never writes to the repo.

export interface ShotInfo { id: string; file: string; title?: string; captured?: string }
export interface MergedPr { number: number; title: string; merged_at: string; body: string }

export class GitHub {
  private token: string;
  private repo: string;
  private api: string;
  constructor(token: string, repo: string, api = 'https://api.github.com') { this.token = token; this.repo = repo; this.api = api; }

  private async get(path: string, accept = 'application/vnd.github+json'): Promise<Response> {
    const r = await fetch(`${this.api}/repos/${this.repo}/${path}`, {
      headers: { authorization: `Bearer ${this.token}`, accept, 'x-github-api-version': '2022-11-28', 'user-agent': 'leo-planet-channel-bot' },
    });
    if (!r.ok) throw new Error(`GitHub ${path.split('?')[0]}: HTTP ${r.status}`);
    return r;
  }

  /** A text file from a branch, or null if it is not there. */
  async text(path: string, ref = 'main'): Promise<string | null> {
    try { return await (await this.get(`contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`, 'application/vnd.github.raw')).text(); }
    catch (e) { if (String(e).includes('HTTP 404')) return null; throw e; }
  }

  async bytes(path: string, ref: string): Promise<Uint8Array> {
    return new Uint8Array(await (await this.get(`contents/${encodeURI(path)}?ref=${encodeURIComponent(ref)}`, 'application/vnd.github.raw')).arrayBuffer());
  }

  /** PRs merged into main after `since` (ISO), newest first. */
  async mergedSince(since: string): Promise<MergedPr[]> {
    const list = (await (await this.get('pulls?state=closed&base=main&sort=updated&direction=desc&per_page=50')).json()) as { number: number; title: string; merged_at: string | null; body: string | null }[];
    return list.filter(p => p.merged_at && p.merged_at > since)
      .map(p => ({ number: p.number, title: p.title, merged_at: p.merged_at!, body: (p.body ?? '').slice(0, 600) }));
  }

  /** The screenshots captured this week (written by .github/workflows/channel-shots.yml). */
  async shots(branch = 'channel-shots'): Promise<{ captured: string; build: string; shots: ShotInfo[] } | null> {
    const raw = await this.text('manifest.json', branch).catch(() => null);
    return raw ? JSON.parse(raw) : null;
  }
}
