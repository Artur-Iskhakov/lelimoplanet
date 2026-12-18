---
name: game-spec
description: Use when turning an idea, Lev's scenario or a backlog item into a buildable spec for Leo Planet.
---

# game-spec

1. Copy the template below into `docs/specs/<feature>.md`.
2. Fill every section; acceptance criteria must be testable by Playwright/vitest or a playtest observation. If more than one builder will work on it, the last four sections are mandatory (see `.claude/skills/parallel-slice/SKILL.md`); for a one-lane spec write "one lane".
3. Get game-designer + learning-science-designer sign-off; producer adds it to `WEEK.md`.

```
# <Feature>
Goal / player fantasy:
Loop (minutes):
UX for a 5-year-old (no reading):
Science content + claims (ids in science/claims.json):
Acceptance criteria:
Telemetry (local only):
Risks / safety notes:
Out of scope:
Contract changes (shared/protocol.ts, shared/schema.ts, shared/<feature>.ts, GAME_VERSION bump yes/no):
Files owned per lane (lane → file list; lists must not overlap):
Verification commands (per lane, targeted: npx vitest run tests/...):
Evidence (test ids, screenshot names per acceptance criterion):
```
