# safety-gate review: E9, quick chat and what a public beta still needs (2026-12-30)

Copied by the main session from the safety-gate agent's verdict (gate agents cannot write files), shortened.

## Closed family stage: PASS WITH FIXES (applied in the same PR)
- `give` had no limit of its own → one gift per 3 s.
- Anyone can name any player as "my parent", and a reward they typed appeared on that player's screen → hidden unless the parent typed it.
- Wording that said "no typed text at all" corrected: callsigns, clan names and a linked parent's reward are still typed.
- At deploy: `LEO_OPEN=1` and the lock is off by default. When all testers are registered, `newplayers off`. While locked, a child who deletes their player cannot register again.

## Public beta: FAIL until these are closed
| Channel | Risk | Smallest fix |
|---|---|---|
| Callsign (`server/server.ts` NAME_RE) | 16 free characters seen by all | names from word lists |
| Clan name and tag (`shared/clans.ts`, `server/world/clans.ts`) | 18 free characters sent to all; the 60 s gap resets on reconnect | word-list names, ready tags, gap per player key |
| Parent link (`server/world/progress.ts`) | a child can be talked into linking a stranger, who then sees play time and mistakes | one-time code from the parent's account, and the parent accepts |
| Goal reward (`server/world/progress.ts`) | 80 typed characters to a linked child | ready reward list |
| Clan invites | unasked contact, can be repeated | off by default, gap per target |
| Gifts, trades (`server/world/economy.ts`) | grooming by gifts, unasked pop-ups, digits in prices | linked players only |
| No hide / report | a child cannot stop a stranger | hide a player + report button |
| Board (Tab) | everybody sees everybody's zone and coins | clan and linked players only |
| `resetpin` | the first person to type the name sets the new PIN | one-time code |

Not blockers: phrases, pings, emotes (covered by "hide a player"), feedback (add "no names or addresses" next to the box).

## "For grown-ups" page: does not say yet
Parent link and typed rewards in "What we keep"; created / last-seen dates; IP addresses (memory only); that others see zone and coins; that the nightly backup passes through a GitHub runner; `goal.by` keeps a deleted parent's callsign (a code bug, to fix); the Cloudflare 30-day rule is a manual bucket setting to check.

## Missing for GDPR / UK Children's Code (not legal advice)
- Art. 12-14: controller and contact, purposes and legal basis, recipients, transfers, rights, complaint authority, a version for children.
- Art. 15 / 20: "Download my data". Art. 16: correcting a callsign. Art. 8: parental consent below 16 (Poland) if consent is the basis.
- Processor agreements, record of processing, breach plan, limit for inactive players, DPIA; check UK representative and Online Safety Act.
