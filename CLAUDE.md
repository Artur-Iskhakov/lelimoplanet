# CLAUDE.md — Leo Planet

A 3D browser game with learning built in: a shared multiplayer world (Levi Coins, artifacts, missions, clans, base defense), the **Molly Institute** with 8 labs, and **🪰 Neuro Lab**, a real fruit-fly brain model running in the browser. Owner: Artur. Designer: Lev (writes scenarios and mechanics in English). Players are aged 5+ up to adults; the target is schools later (British curriculum / IB).

## Stack and commands
- TypeScript everywhere. Client: Three.js + Preact, built by Vite (`client/` → `dist/client`). Server: Node 22.13+ (`server/`, bundled by esbuild to `dist/server.mjs`), WebSocket (`ws`), SQLite built into the runtime (`node:sqlite` / `bun:sqlite`), zod for every client message. `shared/` holds the game rules used by both sides.
- `npm run check` = typecheck + lint (Biome) + build + unit/server/fuzz tests. Run it before every PR. `npm run test:e2e` = Playwright (needs `npx playwright install chromium`).
- Local run: `npm run build && npm start` (http://localhost:3000; the room password is printed). On the Mac Artur uses `Start Leo Planet.command`.
- Server env: `LEO_DATA` (save folder), `LEO_PASSWORD`, `LEO_OPEN=1` (no room password), `LEO_PROXY=fly|tailscale` (which header holds the real IP), `LEO_BUILD` (commit, shown on `/health`), `ANTHROPIC_API_KEY` (optional Neuro Lab goal helper).

## How we work (decided by Artur, 2026-11-22)
- Work on a branch, open a PR, wait for CI (`check` + `image`) to be green, then **merge the PR yourself** (squash). Never push straight to `main`, never force-push `main`.
- `main` deploys itself to Fly.io (see `docs/DEPLOY.md`): it waits for 0 players online and never deploys Saturday 09:00–20:00 Warsaw time (playtest day).
- Never commit secrets (`.env`, keys, tokens), `data/` (real players' progress) or `dist/`.
- Bump `GAME_VERSION` in `shared/config.ts` when the protocol changes (the client must refresh) and add a CHANGELOG.md entry for player-visible changes.
- Every change to the server keeps the existing safety nets: zod validation of client messages, rate limits in `server/guard.ts`, the admin console only from localhost (never through a proxy), no secrets in logs.

## Product rules
- UI text is English (Neuro Lab has an EN/RU switch). Simple words: young children read it.
- Real science: anything presented as science must be correct; label what is real data and what is a model; cite sources for Neuro Lab data.
- Not a textbook: learning comes through play, building and experiments, never a compulsory lesson. Solo-doable missions, faster as a team. Weekly (Saturday) rhythm, not daily streaks.
- Visual quality matters ("stylized-real + scientific exhibit"), balanced with performance on a MacBook Air.
- Children never talk to an LLM directly (the Neuro Lab helper only maps one sentence to a fixed goal card).
- Design docs: `GAME_DESIGN.md`, `LEARNING_DESIGN.md`, `BACKLOG.md`, `docs/` (Neuro Lab spec, playtest checklist, roadmap research).

## Talking to people
- Artur: reply in Russian, direct and precise; challenge weak spots; bring strategic choices as options with a recommendation. Never write anything in his name.
- Telegram channel (decided by Artur, 2026-11-23): the bot in `tools/channel-bot/` publishes the weekly Saturday post itself (autopilot) as the project, never as Artur. Rules and red lines: `promo/channel/STYLE.md`; plan: `promo/channel/CALENDAR.md`. Changing those files changes every future post.
- Lev: simple English, guide him with questions and good suggestions.
- Always write model names in English ("Claude", "GPT").

## Studio, current goal and ops (decided by Artur, 2026-11-22)
- **Current goal (Artur, 2026-12-18): the freeze is lifted.** More mechanics and learning, starting with the fly path (J1: train the fly in Neuro Lab → pet on the field → upgrades, `docs/specs/fly-pet.md`). The vertical-slice quality bar (`docs/specs/vertical-slice.md`) still applies to everything new.
- Budget for tools is 0 (free / open-source with commercial rights). Team: Artur + agents; kids playtest on Saturdays. Focus 80% product / 20% promotion.
- Agent roles: `.claude/agents/` (producer orchestrates; authors vs gate agents: qa-skeptic, code-reviewer, science-gate and safety-gate with veto, ux5-gate). Procedures: `.claude/skills/`. Overview: `docs/GAMEDEV_STUDIO.md`. Parallel work is welcome (Artur, 2026-12-18): contract first, then lanes with disjoint files, each builder in its own worktree; at most 3 code writers at once; one PR per feature (skill `parallel-slice`).
- Ops files: `docs/ops/WEEK.md` (plan of the week, Artur approves), `PROGRESS.md`, `DECISIONS.md`, `QUOTAS.md`. Gemini queue: `art/queue.yaml`; every generated asset goes to `docs/art/concepts/PROVENANCE.md`.
- Art direction: `docs/art/ART_DIRECTION.md` (style A + clean detail, morphology-specific **sealed** suits, 7 heroes, science realism: fiction must be justified by a stated physical/chemical/biological change).
- Science claims registry: `science/claims.json` (REAL / MODEL / FICTION / GAME_RULE + source). No source, no merge.

## Model routing (decided 2026-11-23)
- Main session = orchestrator (producer role): Opus, effort `medium`, set in `.claude/settings.json` (override per session with `/model`, `/effort`). Type `ultrathink` only for a hard plan or a hard bug.
- Subagents run on the model in their frontmatter, never on the main one (Artur, 2026-12-18): **Fable for all parallel authoring work** (builders, designers, art, research); reviewers on another model than the authors: code-reviewer Sonnet, playtest-evaluator, tech-lead, the producer and the veto gates (science, safety) Opus; Haiku for qa-skeptic and ux5-gate (run tests, report exit codes, check lists).
- Token hygiene: one feature per session, then a new session (no endless threads); verbose output (tests, logs, builds) goes to a subagent that returns a short summary; no agent teams; keep this file short — procedures live in `.claude/skills/`.
