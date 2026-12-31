# Leo Planet — Backlog

Last update: 2026-12-29 (statuses checked against `main` up to #92 + the Fly School leftovers). Earlier: 2026-11-22 (vision and big bets J1–J7; v2.9 🪰 Neuro Lab; Molly Institute with 8 labs). Earlier: 2026-10-29 (v2.1 Libi Planet; v2.0 Rocket Race; v1.6 Dr. Molly's Lab). Sources: the new requirements from Artur (learning, clans, base defense, library, onboarding, hints, rules), the game design doc, and a full code audit (every file in `shared/`, `server/` and `client/`, with the worst issues reproduced on a test server).

**Priorities:** P0 = must have for the sprint / blocks other work; P1 = should have; P2 = later.
**Sprints:** S4 "Learn" → S5 "Clans & Defense" → S6 "Invent" → S7 Heroes → S8 Pets & home life → S9 Blocks.

**Structure (MECE):** A–F are *what the player gets* (learning, strategy, clans, missions, journey, content). G–I are *how it is built* (security, platform, operations). Every gap goes into exactly one section.

## Decisions taken (2026-10-25)
- **Learning is hybrid.**
  - Unlocking a blueprint needs a task.
  - Tuning a building is optional and gives a bonus.
  - Big projects are done as a team or in several attempts.
- **Curriculum:** British programme, in English.
  - Players start from Year 1, but most are Year 3 and up.
  - Cadet level must work for early readers.
- **Task formats:** 70% interactive, 25% number input, 5% multiple choice.
- **Knowledge is personal**, plus a bonus for solving together.
- **First strategy layer:** tech tree, plus metal and hydrogen. The Science sprint goes first.
- **Missions:** every mission can be done solo. A team is faster and easier.
- **Studying happens only in a safe place:** a Lab terminal on the plaza, or the clan's own Lab or Habitat.
  - The player is shielded but can't move.
  - The base stays vulnerable.
  - Every lesson shows how it works, the formula, and a worked example.
- **Currency: ⭐ Molly Stars.** A stylized star with Molly's portrait in the game's style.
- **Character: Professor Dr. Molly,** Chief Science Officer of HQ. Drawn in the game's own style; no real photos are committed or shipped.
- **Thinking skills (MECE, TRIZ, game theory)** are named and explained properly in lessons: what it is, how it works, what it is used for.
  - TRIZ depth grows by level: 6, then 12, then 20 principles.
  - TRIZ principles are also used as **solution hints** for any task.
- **Dilemmas between players** happen only in positive-sum games (public good, stag hunt, auctions).
- **Clans:** anyone can create one, max 4 people. NPC crews sit in the same relations table.
- **Raids:**
  - Only at in-game night, and only when a defender is online.
  - The Vault is never lootable.
  - New players have a 3-day shield.
  - Attackers ≤ defenders + 1.
- **Capture** = a share of the storage + a 1-day occupation that the owners can win back.
- **Intro:** in-engine cinematic with comic-style subtitle bubbles, no voice. Claude drafts the story, Lev approves it.
- **Parent progress report:** yes.
- **Backlog lives in** BACKLOG.md and the Leo_Planet project (not in the PM system).
- **Tools for v2:** see TECH_STACK.md (Preact 10, Zod 4, KaTeX, built-in SQLite, Vitest, fast-check, Playwright Test, Biome, GitHub Actions).

## Open questions
1. Voltage symbol: the lessons now use **V** (P = V × I), as in UK/IB schools. Some countries write U. Keep V?
2. Night power: Battery 600 W, Solar Panel 900 W, machines 150–300 W. Is the night too hard for younger players?
(Answered earlier: Molly art via Gemini; read-aloud yes; public repo (was private; public since 2026-12).)

## 🌌 J. Vision and big bets (Artur, 2026-11-22)
**North star (Artur's words, condensed):**
- Leo Planet is a space where a child can do *anything*: try many sciences and directions, pick what they love, and grow their own projects. They can go far and deep into real science.
- It must stay a game, never a textbook or a compulsory lesson-game. It should spark the child to create on their own.
- Ages 5+, and adults must enjoy it too.
- **Later the game goes to schools**, so three things are top requirements: models and science must be realistic, everything must be easy to understand, and it must adapt to each child.

| ID | Idea (Artur) | What it means in practice | Depends on |
|---|---|---|---|
| J1 | **Raise your creature in Neuro Lab.** ✅ Fly School 1–7 and the pet robot fly, levels 1–4 (#78, #88), Blue dance, practice colours and "Other flies: hidden" (2026-12-29). Open: Saturday card (no design yet), picture names, touch input. The more you develop it, the cooler it is. A trained creature that can live and react to stimuli can be released into the world. | A "creature level" made of real learned skills (memories written, T-maze PI, reflexes mastered, foods found). Saved weights (exist since v1) travel with the creature. Release = the fly as an NPC pet in Leo Planet (the v2 "fly in the world"). | Neuro Lab v1 ✅, saved flies ✅, v2 fly-in-world |
| J2 | **More animals in Neuro Lab, only with real data** (e.g. a worm). Every model shows where it comes from, what it is built on, the dates, and links to the key papers. | Candidates: *C. elegans* (302 neurons; connectome White et al. 1986, Cook et al. 2019; OpenWorm models) and the larval fruit fly (Winding et al. 2023). A **Model card** for every animal: data source and version, method, dates, licence, key papers, what is real vs model. | Neuro Lab architecture (layers + honesty chips) |
| J3 | **"Upside Down" mode.** Travel to another world with something special (inspired by Stranger Things). | Our own concept and names (not the show's, for IP). Give it a science twist so it teaches something, e.g. a mirror world with inverted gravity or mirror chemistry, or a "night biology" ecosystem. | World/planet system (Libi, Nova) |
| J4 | **A real map of space.** ✅ slice 1: Space Map page (`docs/specs/space-map.md`, 2026-12-30). Open: §6 of the spec. Fly a rocket to real objects and study them. Realism is the value. | Real positions and orbits (e.g. NASA JPL Horizons/SPICE ephemerides, Gaia stars, NASA Exoplanet Archive; licences to check). Honest scale with any compression explained. Missions to real bodies with their real data. | Rocket levels ✅, planets ✅ |
| J5 | **A GTA VI-style format.** Similar mechanics and freedom of action, for players from 5 years old to adults. | Borrow the *mechanics*: seamless open world, vehicles, a living city and NPC routines, a phone UI, cinematic missions, emergent systems. **Not** the crime or violence themes. Target an age rating fit for 5+ and schools (PEGI 3–7 level). | Open-world engine work, J6 |
| J6 | **Modern, realistic, exciting visuals,** everything carefully crafted. Must not look like 2008 game heroes. | An art bible (style, palette, materials, lighting). Hero assets first: avatar, plaza, Molly Institute building, fly. A PBR pipeline with LODs. Performance targets per device class (MacBook Air, school laptops). | Asset pipeline, performance budget |
| J7 | (from "give it to schools") **School edition** | Classes and a teacher view. Children's privacy (GDPR, UK Children's Code). Hosting that does not depend on a MacBook. Curriculum mapping (British/IB). Safe chat. | Platform track (H, I) |

**Challenge (Claude), so the vision does not stall:**
1. **Scope.** J1–J7 are each months of work. Run **one big bet at a time** with a Saturday-measurable outcome, and treat the rest as short research spikes. Otherwise everything stays 30% done.
2. **J5 vs ages 5+ vs schools.** GTA's core loop is crime. Take the freedom, the city and the missions, and decide the age rating up front, because schools will ask.
3. **J6 vs school hardware.** Realistic graphics in the browser need an asset pipeline and LODs. Fix the target devices before the art bible, or the result will be beautiful but unplayable at school.
4. **J7 is a different product, not a feature.** Accounts, privacy of minors, teacher tools and hosting are needed before any school pilot. Plan it as its own track.
5. **J3 IP.** Use no names, creatures or look from Stranger Things. Make our own world.

**Proposed order** (after the Saturday playtest data):
1. J1 raise-your-creature, together with the fly in the world. It continues Neuro Lab directly.
2. J6 art bible and hero assets. It affects everything, so do it early to avoid rework.
3. J4 real space map. It builds on rockets, Libi and Nova.
4. J2 the worm with a model card. Cheap, and very honest science.
5. J5 the open-world city.
6. J3 the Upside Down.
7. J7 the school track, started as soon as a school pilot is on the horizon.

## A. Learning system (science + thinking skills)
| ID | Item | Gap today | Pri | Sprint |
|---|---|---|---|---|
| A1 | **Problem engine**: seeded generators per topic × 3 levels (Cadet / Engineer / Scientist), numbers taken from the player's real base, answer checked on the server | No learning content or validation at all | P0 | ✅ v1.6 |
| A2 | **Task widgets**: slider simulation (70%), number input (25%), multiple choice (5%, Cadet only); equation builder from "atom tiles" | Only plain HTML panels | P0 | ✅ v1.6 |
| A3 | **Lesson flow** for every topic: what it is → live picture of how it works → formula broken into parts → worked example → guided try → own try → feedback that shows *which step* went wrong | — | P0 | ✅ v1.6 |
| A4 | **Safe study**: tasks can only be opened at a Lab terminal (plaza, your clan Lab, Habitat). While studying you are shielded but can't move; your base is not | No safe-study concept | P0 | ✅ v1.6 |
| A5 | **⭐ Molly Stars** (knowledge currency, star with Molly's portrait) earned by solving tasks; spent in the tech tree | Only Levi Coins | P0 | ✅ v1.6 |
| A6 | **Tech tree**: branches ⚡ Energy, 🧪 Chemistry, 🌱 Life, 📐 Engineering, 🧠 Mind → 🚀 Space. Blueprints unlock modules (old buildings stay) | All modules are free to build | P0 | ✅ v1.6 |
| A7 | **Tune a building** (E): optional task → +25% output for the day | — | P1 | S5 |
| A8 | **Adaptive difficulty** (start level chosen, then auto-adjust by success rate) | Mastery 0–100% per topic exists (v1.7); numbers don't scale with it yet | P1 | ✅ #90 (2026-12-21) |
| A9 | First 6 topics (British KS2–KS4): electric power, electrolysis, photosynthesis, heat & melting, area & volume, projectile motion | — | P0 | ✅ v1.6 |
| A10 | **MECE**: sector search & rescue, greenhouse diagnosis tree, Mission Planner | — | P1 | S4 |
| A11 | **Game theory** via clans and crews: repeated dilemma with hidden crew strategies, stag hunt (boss), public good (meteor shield), auctions (Vickrey), BATNA in trade | Lab topic + Meteor Shield + stag-hunt boss ✅ v1.8; crew strategies, auctions, BATNA open | P1 | S5 → S6 |
| A12 | **TRIZ workshop**: contradiction puzzles, principle cards, IFR scoring, module variants, Patent Office | — | P1 | S6 |
| A13 | Teach-a-friend bonus (both get Molly Stars when solving together) | — | P2 | S5 |
| A14 | Content QA: unit tests for every generator (answer correct, numbers sensible, units right) | — | P0 | ✅ v1.6 |
| A15 | **Learning v2** (research: LEARNING_DESIGN.md): predict-then-see, find Bolt-9's mistake, put in order, design with several answers; "why" feedback for typical mistakes; hint ladder; mastery; daily review; Explore-first lessons | — | P0 | ✅ v1.7 |
| A16 | **Real watts**: power grid in watts, ⚡ build-mode planner, Smart Grid / Night Shift missions (the Lab maths is the game rule) | — | P0 | ✅ v1.7 |
| A17 | Same "real numbers" idea for other topics: ✅ greenhouse limiting factor (v1.7); next: dome volume → colonists, turret aim by angle, pump melting ice | Power and greenhouses done | P1 | S5 |
| A18 | Mastery perks: high mastery makes your buildings better (e.g. greenhouses pay faster) | — | P2 | S5 |

## B. Strategy & economy
| ID | Item | Gap today | Pri | Sprint |
|---|---|---|---|---|
| B1 | Resources beyond coins: energy (W/Wh), water, oxygen, metal, hydrogen; base storage | Power is only on/off per machine | P0 | S4 (metal, hydrogen, battery) → S6 |
| B2 | Real power balance: production vs consumption, night drain, batteries | Solar = "powers 3 machines" | P0 | ✅ v1.6 |
| B3 | Production chains: mine → smelter → parts; electrolysis → hydrogen → rocket fuel | — | P1 | S6 |
| B4 | Outposts in zones, territory on the minimap | — | P2 | S6 |
| B5 | Worker drones (automation) | — | P2 | later |
| B6 | Rocket to the next planet as the endgame team project | ✅ v1.9 rocket levels (bigger ship each time: more points per stage, 🌙 night shift from L2, 🛡️ guarded pad from L3); next: own twists for L4+ (fuel chain B3, hospital/school, survive a raid), a real flight to a 2nd planet | P1 | S6 |
| B6a | No building limit per player (was 40); only a technical planet cap (2000) | Asked by Artur, Oct 28 | P0 | ✅ v1.9 |

## C. Clans, diplomacy, base defense
| ID | Item | Gap today | Pri | Sprint |
|---|---|---|---|---|
| C1 | **Player clans**: create / join / leave, tag, color, leader, roles | — | P0 | ✅ v1.8 (roles → C6) |
| C2 | **Who's online panel**: all players, their clan, role, zone; relation of *your* clan to each clan (ally / neutral / war) incl. NPC crews | — | P0 | ✅ v1.8 |
| C3 | Diplomacy actions: alliance, truce, war, trade deal (with cool-downs so kids can't flip-flop every second) | Trade deals not yet | P0 | ✅ v1.8 (trade deals later) |
| C4 | **Building HP, damage, repair** (costs metal) | Repair costs coins until metal exists (B1) | P0 | ✅ v1.8 |
| C5 | **Defense**: wall upgrades, laser towers aim at enemy clans, gates for allies, shield generator | Turrets vs raiders ✅; wall upgrades, gates, shield generator open | P0 | v1.8 part / S6 |
| C6 | **Roles**: Guard (border patrol zone, bonus vs raiders), Builder, Scientist, Scout, Trader | — | P1 | S5 |
| C7 | **Raids & capture**: base core (Command Beacon), capture timer, loot share, temporary occupation, recapture | — | P0 | ✅ v1.8 |
| C8 | Offline protection (rules pending) and NPC raids that test your defenses | — | P0 | ✅ v1.8 |
| C9 | Base alarms (toast + minimap ping + sound) when your base is attacked | — | P0 | ✅ v1.8 |

## D. Missions
| ID | Item | Gap today | Pri | Sprint |
|---|---|---|---|---|
| D1 | **Mission engine v2**: goals checked against world state (e.g., "base survives the night with ≥1200 W"), multi-step, branches, several valid solutions | Missions are only "count event N times" | P0 | ✅ #87 (2026-12-21) |
| D2 | **Solo-or-team scaling**: every mission doable alone; teams finish faster (split sub-goals, shared progress, bigger rewards per hour, not per person) | Team quests need many players; boss HP scales but solo boss is very hard | P0 | S4–S5 |
| D3 | Science missions tied to buildings (night power, oxygen for N colonists, melt ice for water) | — | P0 | part: night power in real watts ✅ #87; the rest open |
| D4 | Mission log / journal (current, done, available) | Only the current mission is shown | P1 | ✅ #89 (2026-12-21) |

## E. Player journey
| ID | Item | Gap today | Pri | Sprint |
|---|---|---|---|---|
| E1 | **Tutorial** for new players (5–7 min): goal, move, zap, coins & Vault, build, study at the Lab, clan | New player gets only radio missions | P0 | ✅ v1.6 |
| E2 | **Story intro**: in-engine cinematic 60–90 s with subtitles and music, skippable, replay from menu | No story intro | P1 | ✅ v1.6 |
| E3 | **Smart hints**: context hints (low hearts, unpowered building, carrying many coins, night coming, base under attack), each shown max N times; toggle in menu | Only static radio text | P1 | ✅ v1.6 |
| E4 | **Rules & Help** in the menu: goal, controls, economy, clans, safe zones, learning | README only, not in game | P0 | ✅ v1.6 |
| E5 | **Library**: everything the player / clan learned: topics, formulas, worked examples, own solved tasks, own mistakes to retry, inventions, game-theory cards | — | P0 | ✅ v1.6 (v1) |
| E6 | Progress report for parents (topics learned, accuracy, time) | — | P2 | S5 |
| E7 | **"My project" meta-loop, Exhibition, Elo adaptivity, ⭐ A/B** (from `docs/research/J0_core_loop_motivation.md`) | Research only; frozen until the vertical slice is done | P2 | frozen |
| E8 | **Recorded Molly voice** (adult voice talent or CC0/TTS, never a child) for the youngest players | The browser voice was removed on 2026-12-31 (Artur: it sounds very bad); since 2026-12-31 recordings (ElevenLabs "Alice") cover the story, tutorial, Toy Moon and Fly School; still silent: the 28 "n times out of 6" lines, tasks, Worm Lab, Space Map, Russian | P2 | after slice |
| E9 | **Pre-beta access & chat**: free-text chat off (server drops `chat` except `/give`, no input), access restriction (room password or `newplayers` lock persisted in `LEO_DATA`), then fixed-phrase chat (enum ids, no free text); own safety-gate review of all contact channels | Quick chat and the persisted lock are done (2026-12-30). **Open before a public beta:** the other contact channels and the privacy items in `docs/specs/reviews/2026-12-30-safety-gate-e9.md`; close registration or set a password | P1 before beta | partly done; before promotion / beta |
| E10 | **`stats --anon` host command** printing P-codes instead of callsigns | Manual P1/P2 replacement before sharing | P2 | after slice |

## F. Content already planned
| ID | Item | Pri | Sprint |
|---|---|---|---|
| F1 | Preset heroes + 6 powers (Shield, Dash-Ram, Team Heal, Ice Wall, Chain Lightning, Turret Drone) | P1 | S7 |
| F2 | Pets (helper animals) + 3 home plants + 3 home animals (Life branch) | P1 | S8 |
| F3 | Block building next to modules | P2 | S9 |
| F4 | Mounts (alien animals) | P2 | later |
| F5 | Crew goals (builders build, traders shop, raiders hunt bases) — merges into C | P1 | S5 |

## G. Security & fair play (from the code audit)
| ID | Item | Found | Pri | Sprint |
|---|---|---|---|---|
| G1 | Fake catalogue ids ("constructor") gave unlimited coins and a world-breaking building | Reproduced | — | ✅ v1.4.1 |
| G2 | A bad URL (`/%FF`) crashed the server; a bug in one message handler or the tick stopped everyone | Reproduced | — | ✅ v1.4.1 |
| G3 | **Runtime schema for every client message** (types, ranges, finite numbers), not only TypeScript types | Root cause of G1 | P0 | ✅ v1.5 |
| G4 | **Movement anti-cheat**: knockback budget grows without limit after teleports/KOs (a 180 m jump was accepted); slack is not scaled by time; free flight in y; pickup range is measured from the claimed position | Reproduced | P0 | ✅ v1.5 |
| G5 | Room password `word-word-NN` (~12.8k options) has no attempt limit; a 4-digit PIN falls by brute force; anyone can lock a friend's name | Code | P0 | ✅ v1.5 |
| G6 | Unlimited new profiles + synchronous scrypt (45 ms) → a join flood freezes the game loop | Measured | P1 | ✅ v1.5 |
| G7 | Sockets that never join stay open forever; one timer per socket; no connection cap | Code | P1 | ✅ v1.5 |
| G8 | Trade bait-and-switch: the seller can change the price just before the buyer accepts (no offer id) | Code | P1 | ✅ v1.5 |
| G9 | Leaving while downed keeps the carried coins; rejoining resets cooldowns | Code | P1 | ✅ v1.5 |
| G10 | Spam: Battle Mode toggle and offers can be sent 60×/s (chat flood) | Code | P1 | ✅ v1.5 |
| G11 | Farming with alt accounts (KO bounty, revive, high-five) — cap rewards per pair per hour | Code | P2 | S5 |
| G12 | Chat safety for ages 10–30: mute, block, report, word filter | Missing | P1 | S5 |
| G13 | `window.__leo` exposes game internals (test hook) — only enable in test builds | Code | P2 | ✅ v1.5 |

## H. Platform & architecture
| ID | Item | Gap today | Pri | Sprint |
|---|---|---|---|---|
| H1 | **Storage → SQLite** (players, clans, learning attempts, library, world), with schema versions and migrations | Whole JSON files rewritten every 3 s; learning history would make them grow without limit; no schema version | P0 | ✅ v1.5 |
| H2 | **Safe saving**: fsync, keep last N hourly/daily backups; a broken file must not silently reset all accounts (today it does → anyone can take old names) | Code | P0 | ✅ v1.5 |
| H3 | **Split the server god file** (`room.ts`, 1 270 lines) into systems: economy, combat, bots, crews, building, missions, learning, clans | Hard to extend safely | P0 | ✅ v1.6 |
| H4 | **Client UI layer** (Preact, 3 KB) for panels: tech tree, lessons with simulations, library, clans/diplomacy, rules, tutorial. `main.ts` builds HTML from strings | Will not scale to the new panels | P0 | ✅ v1.6 |
| H5 | **Mission engine v2** (state checks, steps, branches, solo/team scaling) — see D1 | Counter-only missions | P0 | ✅ #87 (= D1) |
| H6 | **Content as data** (topics, lessons, missions, rules text) in checked files that Lev can edit, with a validator | Content is inside code | P1 | S4 |
| H7 | **Tests in the repo + GitHub Actions**: economy invariants (coins finite, ≥0), message fuzzing, movement validator, problem generators, a browser smoke test | 22 test scripts exist only outside the repo | P0 | ✅ v1.5 |
| H8 | **Heartbeat** (ping/pong) and session takeover with the right PIN; a dead connection today blocks the name ("already playing") | Code | P0 | ✅ v1.5 |
| H9 | **Auto-reconnect** with backoff and a session token; today a drop reloads the page and asks for the PIN again; if the socket closes before "welcome" the button stays on "CONNECTING…" | Code | P1 | ✅ v1.5 |
| H10 | **Bandwidth**: every snapshot sends every player/bot/NPC (≈35 KB/s per client before compression); dead temporary bots stay in it; no backpressure for slow clients → filter by distance, send deltas, skip when the buffer is full | Measured | P1 | ✅ #91 (2026-12-21) |
| H11 | **GPU memory leaks**: removed players, bots, items, buildings, craters are never disposed; every avatar/bot creates its own geometry and materials → shared assets + `dispose()` | Code | P0 | ✅ v1.5 |
| H12 | **Draw calls**: ~45 meshes per avatar, 15–40 per bot, all casting shadows; MSAA on top of antialias → merge/instance parts, lower MSAA on Air | Estimated | P1 | S5 |
| H13 | Per-frame garbage (new Color/Vector3/arrays each frame) | Code | P2 | S5 |
| H14 | Client and server use different ranges (shop 9 vs 7 m, revive 3.5 vs 3.2, ride 6 vs 4.5) → one shared constant each | Code | P1 | ✅ v1.5 |
| H15 | World time, boss and eruption timers reset on every restart | Code | P2 | S5 |
| H16 | Coins above 600 on the map are silently not drawn | Code | P2 | S5 |

## I. Operations, hosting, accessibility
| ID | Item | Gap today | Pri | Sprint |
|---|---|---|---|---|
| I1 | **Admin commands** for the host: kick, ban, reset PIN, remove a building, rotate the room password, reset the world | Today only by editing JSON | P0 | ✅ v1.5 |
| I2 | **Logs**: buys, trades, gives, errors, joins — to a rotating file | Only join/leave in the Terminal | P1 | ✅ v1.5 |
| I3 | **Permanent link**: a named Cloudflare tunnel on your own domain (needs a free Cloudflare account + domain) instead of a new random link every start | Quick tunnel URL changes | P2 | S5 |
| I4 | The server lives only while the Mac is awake; consider a small cloud server later if friends play without you | Architecture | P2 | ✅ runs on Fly.io (docs/DEPLOY.md) |
| I5 | Verify checksums of downloaded Bun and cloudflared in the start script | No checksum check | P1 | ✅ v1.5 |
| I6 | Accessibility: reduce motion/flashes (shake, red hit flash, lightning), key remapping, colour-blind-safe cues, remember mute | Missing | P1 | part: Calm lights, flash cap, remembered mute ✅ #46; key remapping open |
| I7 | Touch controls (tablets/phones) | Keyboard + trackpad only (as decided) | P2 | later |
| I8 | Commit and publish the repo in GitHub Desktop (nothing is committed on the Mac yet) | Not done | P0 | ✅ public repo, PRs + CI |

## Lev's request (2026-11-04): danger zones
"Make the ice and volcano islands much harder and more profitable — swarming with monsters attacking in groups, giving coins."
Done in v2.8: 6 packs × 5 per zone (leader + 4), pack aggro, +50% HP, ×3 coins, 30-coin bag per wiped pack, pack respawn 75 s, DANGER ZONE warning, `packs` host command; snapshots now send only monsters within 160 m.
Watch on Saturday: economy inflation (a full clear of 12 packs ≈ 1,500 coins) and whether Lev can survive a pack alone (5 hearts vs 5 monsters). Knobs: ZONE_COIN_MUL, ZONE_HP_MUL, PACK_RESPAWN, pack size in shared/danger.ts.
Bug (found 2026-11-23 by tech-lead while fixing the flaky test, fix after the 28.11 playtest): pack members spawn at home ±2–4.5 m with no ground check (`spawnPacks` → `addBot`, `server/world/danger.ts`, `bots.ts:12`), so one can land in shallow water: it never moves (bots step only onto ground > 0.25, `bots.ts:196`, also after respawn) and dies without ×3 coins (coins land only on ground > 0.2, `items.ts:80`; the bag still drops). Fix: place members only on spawnable ground (e.g. `zoneSpot`). P1. ✅ Fixed 2026-12-21: `packMemberSpot` (`shared/danger.ts`) puts members only on spawnable ground, at spawn and respawn; test `tests/shared/danger.test.ts`.

## Sprint 12 "Ready for Saturday" — status (2026-11-03)
Artur: reliability + onboarding first, then the building card.
Done in v2.7: ⚡ Molly Arcade (Synthesis-style 60 s race vs Molly's ghost; 2 ⭐ per win, 3 a day; family best; not counted as Lab tasks).
Ops finding: the project folder is in iCloud-synced Documents and macOS evicted 385 files (incl. bun, leo.db) overnight — Artur set "Keep Downloaded" on 2026-11-03. Better: move the project out of ~/Documents (SQLite in a synced folder is risky).
Done in v2.6: Saturday rehearsal — 3-player soak (tests/soak, LEO_SOAK=1) + browser leak test (tests/e2e/client-soak) — all green; 🆕 What's new card; 🏗️ Warcraft-style building card with real numbers and the reason a machine is dark.
Not done on purpose: turret upgrade branches — they would be a THIRD way to get more turret range (after Mk and tuning) and would confuse a 9-year-old; revisit after Saturday's data.
Code freeze: Thursday evening.

## Sprint 11 "Like the Greats" — status (2026-11-02)
Artur: raise quality along the references — tower defense, GTA, Warcraft, Synthesis.
Done in v2.5: 🎯 GTA objective marker (beam + screen marker + pill + minimap, O hides) (S11.1); ☠️ siege wave preview, ⏩ call next wave early (Y) for a bonus, ★ rating card, range circles in Build Mode and during a siege (S11.2); 🏗️ construction animation, 📍 team pings (I) (S11.3); 🔬 Molly's challenge in every lesson Explore tab (S11.4).
Next candidates: Warcraft-style building selection card (click a building → HP, power, Mk, tune); hero level-ups with a choice; a mini "tech tree" view of Mk; Molly Arcade duel (Synthesis); narrated explorable with a warm voice; turret upgrade paths (TD: two branches per turret).

## Sprint 10 "Saturday" — status (2026-11-02)
They play only on Saturdays → build a lot during the week, then measure on Saturday (docs/PLAYTEST_SATURDAY.md).
Done in v2.4: metrics + `stats` (S10.1); Molly calls at the moment of need (S10.2); gear tuning (S10.3); kind number input (S10.4); weekly Molly streak (Artur: weekly, not daily) + Progress panel with goals by the child or a linked parent, EN/RU (S10.5–S10.6, Artur: inside the game, child and optionally parent); Cadet Coach, Cadet read-aloud, feedback box (S10.7).
Next after Saturday's data: narrated explorable with a warm voice; team research; Molly Arcade duel; Scientist+ tier; more Molly calls (O₂ low, broken buildings after a raid, fuel for Libi).

## Sprint 9 — status (2026-11-02)
Real-log findings (26 Oct – 2 Nov): nobody tried v2.1/v2.2 yet; the Free Colonists lost 3 sieges out of 3 (1–2 defenders, 13–28 buildings broken); one siege took 24 min (server timer late); Lev spends coins on gear eagerly but rarely does Lab tasks.
Done in v2.3: fairer sieges + practice siege + brave reward (S9.1); tick catch-up + `[lag]` log + caffeinate -ims; little-astronaut mode (S9.2); Mk II/III upgrades for stars + mastery, gear level 2/3 needs the matching topic (S9.3); competitor research → docs/COMPETITORS.md (S9.4).
**Next, from the research (top picks):** Gear Tuning (jetpack/rover tasks from the player's real stats) · learning at the moment of need (blackout / O₂ low / jetpack empty → Molly radio task on the spot) · balance metrics (`stats`: tasks per 10 min of play, coins on gear vs stars) · input tolerance audit (never mark a right answer wrong) · daily Molly streak with freezes · parent goals + weekly report (Russian) · narrated explorable with a warm voice · team research / big-sibling "Cadet Coach" on Toy Moon.

## Sprint 8 "Little Explorers + knowledge in action" — status (2026-10-29)
Decided with Artur: Toy Moon = a safe island in the same world (portal on the plaza); English voice + pictures; little ones help their team a little (+25% night batteries); scope today A + C, B tomorrow.
Done in v2.2: 🧸 Toy Moon (S8.1: 5 voice-led games, stickers, hats, team battery bonus); 🔧 tuning with the real numbers of the base (S8.2: 8 machine types, +25% for 30 min, Field Engineer mission).
**Next (B, agreed for tomorrow): a reason to save Molly Stars.** Today stars only start research (the whole tree costs 59 ⭐) and pay for the "first step" hint — after that they have no use. Plan: Mk II / Mk III upgrades per research (stars + mastery of the topic), e.g. Solar Panel Mk II 1200 W, Turret Mk II longer range, Greenhouse Mk II faster.
Later: field emergencies (night blackout, broken pump) solved with knowledge; more Toy Moon games (letters? colours?) after watching a 5–7 year old play; Toy Moon in Polish/Russian if needed.

## Sprint 7 "Libi Planet" — status (2026-10-29)
Done in v2.1: second planet renamed Libi Planet (Lev); animal astronauts (S7.1); Libi colony stages + Crystal Refinery + Cargo Launcher with Libi storage (S7.2); fix — walking/building on Libi was rejected by the server; growing building price after 60 per player (S7.3, replaces the "one player fills the planet" risk); level-time log (`times`); playtest page for Lev (S7.4).
Next: Lev's playtest answers → tasks; tune siege and the L5 deadline with `times`; P2: server-side wall/gate collision for players; pets, preset heroes, block building.

## Sprint 6 "Rocket Race" — status (2026-10-28)
Done in v2.0: team rockets + race + merge (S6.1–S6.3), Monster Sieges (S6.4), Lab difficulty ★/★★/★★★ (S6.5), deposits, mines and fuel (S6.7), Lev's L4–L5 rules + School + Gym, defenses (S6.8), clan roles (S6.9), TRIZ Inventor's Workshop (S6.10), planet Nova with rocket flights and colonies, CC0 3D models on Medium/High + blob shadows on Low, permanent link via Tailscale Funnel (needs Artur's login once).
Known risk (resolved in v2.1): no per-player building limit by decision — now every building after a player's 60th costs 2% more.
Next ideas: animal astronaut avatars (Quaternius models), Nova-only content (building, monster), name for Nova (Lev), Level 6+, siege difficulty tuning after playtests.

## Sprint 4 "Learn" — status
Done in v1.5–v1.6: foundations, learning core, Lab UI, library, tutorial, intro, rules, hints, battery + night power.
Done in v1.7: learning v2 (A15), real watts + planner (A16), first state-based science missions (part of D1/D3), full playthrough test, content review.
Moved to sprint 5: A7 tuning, A8 adaptive numbers, A10 MECE missions, A17, A18, B1 metal & hydrogen resources, D4 journal, H6 content files for Lev.

### Original plan
1. Foundations first (week 1): G3, G4, G5, H1, H2, H3, H4, H5, H7, H8, H11, I1.
2. Learning core: A1–A6, A9, A14, B1 (metal, hydrogen, battery), B2, D1, D3.
3. Player journey: E1 tutorial, E4 rules, E3 hints (toggle), E5 library v1, E2 intro cinematic.
4. Nice to have if time allows: A7 tuning, A8 adaptive difficulty, A10 MECE missions, D4 journal.
