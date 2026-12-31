# 🌗 Glowside and the new lands (J3)

Status: draft 2026-12-31. Artur chose concept B on 2026-12-31: a second layer of the same map plus new islands.
Requirements (Russian, for Artur): https://claude.ai/artifact/FPvS1D5uJYKZkTz7kgg46V. Earlier research: `docs/research/J3_upside_down.md`.
"Glowside" (RU «Мерцалье») is a **working name**; Lev picks the final one. Keep it in one constant so it is easy to change.
Nothing from the show that inspired the idea is used: no names, creatures or look.

## The whole feature in four slices (one PR each)
| # | Slice | Player gets | Size |
|---|---|---|---|
| 1 | **Tide Shore** (this spec) | a new island with a land bridge, a landmark, tide pools, shy creatures, hidden shells | M |
| 2 | Flip core | flip stones, instant other look of the same map, friends as glowing outlines, dry seabed, no creatures yet | L |
| 3 | Glowside life | two creatures, other-light goggles (UV, heat), one mission from Dr. Molly, paired spots | M-L |
| 4 | Second island + cross-layer puzzles | Geyser Field; "do it here, it changes there"; free flip as a tool | M |

Rules for every slice: no fight, death, timer or loss in Glowside; creatures never chase; one press returns home from anywhere;
the screen is never black; at most three flashes a second (WCAG 2.3.1). The flip itself is labelled FICTION; what you find is REAL or MODEL.
Slices 2-4 get their own sections in this file before they are built.

---

# Slice 1: Tide Shore

Reviewed 2026-12-31 by game-designer (blocked the first draft; its five blocking points are in this text) and learning-science-designer (sign-off with changes; the claims table below is theirs). science-gate, safety-gate and ux5-gate still have to pass on the built PR.
Two PRs to keep each one size M: **1a** the place, creatures, discoveries; **1b** the "?" cards and their four Earth claims.

Goal / player fantasy: "There is a new island! I can see a big rock arch from far away. I walk there, look into the pools and find sea animals that hide when I run and come out when I stand still."
It answers three gaps from the 2026-12-31 review: nothing is hidden to find, every creature behaves the same, the world does not respond.

Loop (minutes): a sparkle on the minimap and the objective beam lead to the bridge (first visit only) → cross the land bridge (1:00) → find a tide pool, stand still, the animals come out (0:30 each, 8 pools)
→ collect shells hidden behind rocks (12, two of them walk away: hermit crabs) → the Shore page fills, empty places stay visible. Nothing is time-gated.

## The place
- A round island in today's ocean: centre **(-192, -192)**, radius **85 m** (about +22% land; no terrain vertices added, the grid already covers it; about 26 m of sea stays between it and the main coast). Constant `TIDE = { x: -192, z: -192, r: 85 }` in `shared/config.ts`.
- Its own biome number **6**, `BIOME_NAMES[6] = 'Tide Shore'`: low wet sand and dark rock, height mostly 0.5 to 4 m, a rocky headland up to 12 m, eight shallow pools (height -0.3 to -0.1 m, flat bottom). Biome 6 never covers main-island land (test). Its own number also keeps it out of the "living planet" sleep rule (`asleepAt` in `shared/livingLand.ts` only sleeps biomes 0 and 2).
- A land bridge from the main island, built by the existing `bridge()` in `shared/terrain.ts`, as for the Volcano and the Ice Caves.
- **Landmark:** the Sea Arch, a rock arch about 14 m tall on the headland, visible from the main island's south-west coast on Medium (fog 280 m).
- **Safe land:** Tide Shore is added to `inSafe` (`server/world/common.ts`): nothing spawns there, no bot crosses its edge, no PvP hit lands there.
- **The land answers you (client only):** footprints stay in wet sand for 20 s; stepping in a pool makes ripples; walking under the arch plays a soft echo.
- Something to find about every 10 to 15 seconds of walking: 8 pools + 12 shells + 1 chest behind the arch + the arch itself.
- Decorations use their own random stream (`WORLD_SEED + 888`), so the main island, Volcano, Ice Caves and Libi stay exactly as they are.

## Creatures (ambient, harmless, client-side only)
Local animals of Leo Planet with invented names (**Lev names them**; working names below). They look like Earth animals and the cards say so.
| Creature (working name) | Where | Behaviour | Why it is different from a monster |
|---|---|---|---|
| Side-walker (looks like a crab) | sand near pools | walks sideways; hides at the nearest rock only from the **local** player moving within 5 m; eyes peek after 1.5 s of standing still, fully out after 4 s | you get close by being slow |
| Pool flower (looks like an anemone) | inside pools | open arms; closes while the local player stands in the pool; opens 6 s after they step out (6 s is a GAME_RULE) | you watch from the edge |
| Rock hat (looks like a limpet) | pool rocks | does not move | found by looking |
| Shell-walker (looks like a hermit crab) | 2 of the 12 shells | walks 3 m away when you reach for it; comes back when you stand still | the hidden one |

Each client computes the behaviour from its own player, so one running child never spoils it for the others. No health, cannot be zapped, no coins, not on the server. Positions come from the shared random stream.

## Discoveries
- Standing still within 3 m of an open pool flower, an out-of-hiding side-walker or a rock hat for 2 s counts as "seen". Picking up a shell counts as "found".
- **Everything is per player:** shells, pool sparkles and the arch chest are drawn from the player's own `shore` set; one child's pick-up never removes anything for another. The chest opens once per profile.
- The server keeps per player: `shore: { pools: number[], shells: number[], seen: string[], arch: boolean, chest: boolean, gift: boolean }`. The client sends `{ t: 'shore', kind, i }`; the server checks the player's distance to that spot (within 6 m) before saving. zod-validated; at most 2 `shore` messages a second on top of the normal cap.
- Reward: one coin gift (20, about the price of a Solar Panel) for the first pool, paid once per profile and safe against resends; a "Shore Explorer" stamp on the Shore page for all 8 pools. Coins lying on the island have value 1. No reward depends on time spent.
- **Shore page:** a new HUD shell button (64 px or more) opens it: 8 pool pictures, 12 shell places, 4 animals, the arch. Empty places are grey shapes. (Today's journal is a text list in the Esc menu, so this is a new small page, not an extension of it.)

UX for a 5-year-old (no reading):
- Until the first `shore_enter`, the minimap shows a sparkle on the island and the objective beam points to the bridge when no mission target is active (new kind `shore` in `shared/objective.ts`). After that the arch is the invitation.
- A pool not yet seen has a soft sparkle; a seen pool has none. Shells glint once every few seconds.
- "Seen" plays one soft chime and the animal's picture flies into the shell button.
- Creatures hiding teaches "slow down" without words: stop, and they come out.
- Nothing on the island can hurt (safe land, see above); water in pools is ankle-deep.
- PR 1b: a "?" chip on a seen animal opens a "Why so?" card (optional, tap-only, never blocks; caption, no voice).

Learning objectives (seen on a Saturday, no quiz):
1. After one creature hides, the child slows or stops near the next pool without an adult's prompt, in at least 2 of 3 pools.
2. The child tells a friend or an adult a cause: "it hid because I ran", "it closes to stay safe".

Science content + claims (ids in science/claims.json; science-gate before merge):
| id | Kid line | Label | Source (read 2026-12-31 by learning-science-designer) | PR |
|---|---|---|---|---|
| `shore-animals-local` | "These animals are made up. They live only here, without oxygen. They look a bit like Earth's crabs, sea anemones and limpets. Those need oxygen." | FICTION | precedent only: Levin 2010, "Anaerobic Metazoans: No longer an oxymoron", doi 10.1186/1741-7007-8-31 (commentary read; original Danovaro 2010 paper and later disputes not checked) | 1a |
| `shore-tides-here` | "On Earth, the Moon pulls on the sea and makes tides. Our world is a moon itself, so the big ringed planet pulls on our sea." | REAL (Earth tides; a locked moon on an oval orbit still has tides) + FICTION (our world, its sea, its orbit) | NOAA "What Causes Tides" https://oceanservice.noaa.gov/education/tutorial_tides/tides02_cause.html ; JPL PIA15606 (Titan) | 1a |
| `shore-tidepool-hard-life` | "On Earth, a pool at low tide gets hot and the oxygen in the water runs low. The animals wait for the sea." | REAL (Earth) | NOAA, "What is a tide pool?" https://oceanservice.noaa.gov/facts/tide-pool.html | 1b |
| `shore-tide-brings-food` | "On Earth, each high tide brings tiny food." | REAL (Earth) | same NOAA page | 1b |
| `shore-anemone-closes` | "An Earth anemone pulls its arms in to stay wet when the water goes away, and to keep safe." | REAL | Aquarium of the Pacific, "Green Sea Anemone"; NPS "Anemone" https://www.nps.gov/places/anemone.htm | 1b |
| `shore-crab-hides` | "On Earth, shore crabs hide under seaweed and stones. Gulls eat crabs." | REAL (Earth) | MarLIN, "Common shore crab (Carcinus maenas)" https://www.marlin.ac.uk/species/detail/1497 | 1b |

FICTION justification for `shore-animals-local` (science-gate, 2026-12-31): "Biological change: native shore animals use nitrate instead of oxygen to get energy from food, like `land-native-plants`. Consequence: they can live where O2 = 0 %. Size, speed and UV tolerance are game choices." The precedent (Levin 2010 on Danovaro 2010) is disputed (Bernhard 2015, Danovaro 2016, Mentel 2016); never say "scientists found animals that live without oxygen". The Shore page shows the FICTION badge and "Made-up animals" beside the animals.
Must agree with existing claims `hero-sealed-suit-outdoors`, `plaza-sky-blue`, `plaza-no-outdoor-plants`, `flypet-robot-body`, `sky-ringed-planet-fixed`. So: no Earth animals outdoors, no birds (the side-walker hides from "big moving things"), no "two moons" (the registry has one small moon), and never say how often the tide comes (a day here is 8 minutes).
Not verified and therefore not used: anemones closing on touch; crabs avoiding the sun; ocean (not solid-body) tides on a locked moon. The sea level does not move in this slice, so no card may say "watch the tide go out". No number is shown to children.

Acceptance criteria:
1. `heightAt` on a 4 m grid: at least 60% of points within 70 m of the island centre are above water; the bridge is above water along its whole line; every existing height sample of the main island, Volcano, Ice Caves, Toy Moon and Libi is bit-identical to `main` (vitest, 2,000 fixed points); biome 6 never covers a point within `ISLAND_RADIUS` of the origin.
2. A player can walk from the plaza to the island centre without swimming (server movement test along the bridge).
3. The number and positions of decorations outside Tide Shore are unchanged (vitest).
4. All 8 pools, 12 shells, the chest and the arch are reachable: on land or in a pool, slope below 0.9, at least 2 m from any solid (vitest).
5. A side-walker within 5 m of the moving local player hides in under 1.5 s, peeks 1.5 s and is fully out 4 s after that player stops; a second moving player does not reset it (client unit test of the pure behaviour function).
6. `{ t: 'shore' }` is rejected when the player is farther than 6 m from the spot, when the index is out of range, and above 2 a second (server test + fuzz).
7. Discoveries survive a reconnect, and are removed by "Delete my player" (server test); the data download does not exist yet.
8. Tide Shore is in `inSafe`: no spawn inside it, a chasing bot stops at its edge, no PvP hit lands there, no raid, siege or meteor targets it (server tests).
9. Coins on the island have value 1 and their own bounded counter (ADR 001): never more than 20 items there (server test).
10. The gift is paid once per profile even when the message is resent; the chest opens once per profile (server test).
11. Entering biome 6 does not advance mission m11 (`biome_new`) (server test).
12. Two clients: both children collect the same shell and both see the same pool as "seen" for themselves (e2e).
13. The minimap shows the island, the bridge and, before the first visit, the sparkle (e2e screenshot `shore-minimap`).
14. Golden screenshots `shore-arch` (from the main island coast, Medium) and `shore-pool`; plaza goldens unchanged.
15. Performance (perf-budget skill), Medium, at the island centre and at the bridge head: at most 400 draw calls and 1.2M triangles. Frame time is measured on Artur's MacBook Air before the switch is turned on.
16. a11y e2e passes on the Shore page; every new tap target is at least 44 px (the shell button 64 px); no text is needed to finish the loop (ux5-gate).
17. With the switch off, `npm run check` and all existing goldens are unchanged.
18. [SAT] Playtest sheet: minutes each child spends on the island, the first thing each child says there, and the two learning objectives.

Telemetry (local only): `shore_enter` (first step on the island per session), `shore_seen` (kind), `shore_shell`, `shore_all_pools`. Counters only, no text and no positions, in the existing metrics table (rows carry the nickname, are pruned after 90 days and are deleted with the player).

Switch: `NEW_LANDS` in `shared/config.ts`, a build-time constant read by both client and server (the terrain is computed on both sides and must match). It is `false` on `main` until the MacBook Air measurement passes; tests run both values. Turning it on is a one-line PR with a `GAME_VERSION` bump and a CHANGELOG entry.

Measurement step for Artur (once, about 10 minutes): run the local build with the switch on, open `http://localhost:3000/?perf=1` on the MacBook Air, Medium quality, and read the "p95" number at four places: plaza, Volcano rim, Ice Caves, Tide Shore centre. Pass: every number is 20 ms or less.

Risks / safety notes:
- Empty land, and too little for a 10-year-old. Mitigation: the density above, the shell-walkers, the land that answers; criterion 18 tells us.
- Animals that need no oxygen are fiction with a thin real precedent. science-gate has a veto; Lev may change the lore and the names.
- Goldens: the island centre is 271 m from the plaza, beyond Medium fog; criteria 14 and 17 guard it.
- `main.ts` is edited by open PRs #110 and #112: the build starts after they merge.
- The "living planet" thread (branch `claude/project-thread-sni90d`, agreed 2026-12-31) rewrites ground colours: `WorldView` keeps `bareCol` and `wakeCol`, and `paintLand()` mixes them; `colorFor` gets a last argument `bare`. Its PR merges first. This slice adds a biome-6 branch in `colorFor` and does not touch `asleepAt` or `paintLand`. Slice 2 (the flip) swaps those two arrays and calls `paintLand` over the whole grid: that is the one place.
- Safety: nothing chases, nothing is lost, no timer, no reward for time spent, no free text; discoveries are game progress and follow the existing delete and download paths.

Out of scope: the flip, Glowside look, goggles, moving sea level, building on the island, monsters and danger zones there, missions that require the island, new music.

Contract changes (shared/protocol.ts, shared/schema.ts, shared/<feature>.ts, GAME_VERSION bump yes/no):
- New `shared/shore.ts`: pool, shell, chest and creature positions (pure, seeded), `shoreSpot(kind, i)`, the pure behaviour functions of the four creatures.
- `shared/config.ts`: `TIDE`, `NEW_LANDS`. `shared/terrain.ts`: `tideHeight`, biome 6 and its name, one more `bridge()` call. `shared/world.ts`: one new decoration block. `shared/objective.ts`: kind `shore`.
- `shared/schema.ts`: client message `{ t: 'shore', kind: 'pool'|'shell'|'seen'|'arch'|'chest', i: int 0..11 }`. `shared/protocol.ts`: `shore` state in the `you` snapshot.
- Saves: a new optional `shore` field on the profile; old saves load unchanged.
- `GAME_VERSION` bump: yes, when the switch is turned on (heights change on both sides). Not for the PR that lands the code with the switch off.

Files owned per lane (lane → file list; lists must not overlap):
- Lane A (rules and server): `shared/config.ts`, `shared/shore.ts`, `shared/terrain.ts`, `shared/world.ts`, `shared/objective.ts`, `shared/schema.ts`, `shared/protocol.ts`, `shared/telemetry.ts`, `server/world/common.ts`, `server/world/combat.ts`, `server/world/items.ts`, `server/world/bots.ts`, `server/world/events.ts`, `server/world/players.ts`, `server/room.ts`, `server/guard.ts`, `science/claims.json`, `tests/shared/shore.test.ts`, `tests/server/shore.test.ts`.
- Lane B (client): `client/src/shore.ts` (new: props, creatures, sparkle, footprints, ripples), `client/src/worldView.ts` (biome-6 branch in `colorFor`, one call to build shore props), `client/src/env.ts` (mood for biome 6), `client/src/main.ts` (minimap colour and sparkle, init, send `shore`), `client/src/ui/*` and `client/index.html` (shell button, Shore page; "?" cards in PR 1b), `tests/client/shore.test.ts`, `tests/e2e/shore.spec.ts`, goldens.
- Built 2026-12-31, also touched (all needed): `shared/buildings.ts`, `server/server.ts`, `server/store.ts`, `tests/server/fuzz.test.ts`, `tests/shared/fixtures/*`, `client/src/audio.ts`, `vite.config.ts`, `.github/workflows/ci.yml`. `TIDE` and `NEW_LANDS` live in `shared/shore.ts`, not in `shared/config.ts`.
- Lane A lands the contract first; lane B starts from it. Hot file with a single writer: `client/src/main.ts` (lane B only).

Verification commands (per lane, targeted: npx vitest run tests/...):
- Lane A: `npx vitest run tests/shared/shore.test.ts tests/server/shore.test.ts`, then `npm run check`.
- Lane B: `npx vitest run tests/client/shore.test.ts`, `npx playwright test tests/e2e/shore.spec.ts --trace off`, golden-screenshot and perf-budget skills.

Evidence (test ids, screenshot names per acceptance criterion):
1-4 `tests/shared/shore.test.ts`; 5 `tests/client/shore.test.ts`; 6-11 `tests/server/shore.test.ts` and the fuzz suite; 12-13 `tests/e2e/shore.spec.ts`, `shore-minimap.png`; 14 `shore-arch.png`, `shore-pool.png`; 15 perf-budget report plus Artur's four numbers; 16 `tests/e2e/shore.spec.ts` (a11y) and the ux5-gate report; 17 CI `check` with the switch off; 18 the playtest sheet.

---

# Slice 2: the flip (2a = the flip itself, 2b = things to find)

Written 2026-12-31. Requirements: Ф1-Ф14, Ф20-Ф26 of the requirements document. Slice 2a holds everything risky (server positions, look, performance, always being able to go home). Slice 2b only adds content on top. Both live behind their own switch.

Working name of the layer: **Glowside**, in one constant (`GLOW_NAME` in `shared/glowside.ts`). Lev picks the final name.

## The idea in one paragraph
The planet has a second side. Touch a flip stone and you stand on the same spot, but the sky is violet, the ground glows, there are no monsters and there is no sea: you can walk down onto the seabed. Press one key and you are home again, from anywhere, at any time. Friends on the other side are glowing shapes with their names. Nobody can hurt you there and nothing there is lost.

## 2a: rules
- **Switch** `GLOWSIDE` (`LEO_GLOWSIDE=1` at build and at server start), separate from `NEW_LANDS`, `false` on `main`. The server says its value in `welcome.glowside`; a page that disagrees reloads once (same rule as `newLands`).
- **Where a flipped player is.** The server keeps a flipped player at `x + GLOW_DX` (`GLOW_DX = -1200`), as it does for Libi Planet. So monsters, zaps, coins, buildings and raids of the normal side are 1,200 m away without one new rule in each system. `heightAt`, `biomeAt`, `inBounds`, `clampBounds` fold x back. The page keeps its own position in normal coordinates and translates in one place (`net.ts`).
- **Entry** (`{ t: 'flip', to: 1 }`): only within 4 m of a flip stone (4 stones: beside the plaza, in the dunes on the way to Tide Shore, east coast, north coast). Refused with one short sentence when the player is knocked out, frozen, riding or driving, studying, in Battle Mode, was hit in the last 5 s, or flipped home less than 8 s ago.
- **Home** (`{ t: 'flip', to: 0 }`): works from anywhere, has no pause and is never refused. The server puts you on the same spot, or on the nearest safe spot when there is water, a steep slope, a building, a monster within 12 m or another team's building within 16 m. Nobody lands inside a danger zone (Volcano, Ice Island).
- **On Glowside:** no damage, no zaps, no building, no coins, no missions, no exploring reward, no calls from Molly. Talking, waving, quick phrases, team pings, the shop pages and settings work as before. `GLOW_ALLOWED` lists every client message as allowed or not; the type checker fails when a new message is added without a choice.
- **No sea:** the seabed is ground. You walk on it. The hoverboard is off; jumping and the jet pack work as before. Trees, rocks, buildings and the plaza stay visible and solid, so the place is recognised.
- **Reconnect:** you arrive at the plaza on the normal side, as today. Nothing about the flip is saved in 2a.
- **Look:** the same ground mesh with a second set of colours in the same shader (`GLOW_GROUND` in `client/src/glowside.ts`), one extra sky dome, other fog and light colours. No light is added, removed or hidden. The change is a wave that starts under the player's feet and reaches the horizon in 0.6 s, in one direction, so there is no flash. In Calm it is an even cross-fade of the same length.
- **Friends on the other side:** a glowing shape with the name, drawn through the ground. A cloaked player is never shown.
- **Tutorial:** the stones sleep until the tutorial is over (one new thing at a time).
- **Leaving is obvious:** a 64 px home button is on screen whenever no panel or menu is open; E always goes home there. E and the button rest for one second after a flip (no picture turned back halfway).
- **"Lighter" button:** key 6 or one tap makes Glowside brighter, eased over half a second; the page remembers it.
- **Paid by the normal side:** a player on Glowside gets no siege pay unless they hit a monster of that siege before. The Meteor Shield still pays: giving coins to it works from both sides.

Science labels: the flip is FICTION and says so ("Made up: nobody can flip a planet"). The 8 s pause and the stones are GAME_RULE. No real-world claim is made in 2a. Nothing may look like a known series: no red lightning, spores, vines, decay, monsters or gates in walls.

## 2a: acceptance criteria
1. With the switch off: `npm run check` and every golden are unchanged, `welcome` is the same byte for byte, `flip` is rejected.
2. All 4 stones stand on dry land (height ≥ 0.8), slope below 0.3, at least 2 m from any solid, and can be reached on foot from the plaza (vitest). Nothing can be built within 6 m of a stone.
3. Entry works within 4 m of a stone and is refused beyond it, and for each of the blockers above (server test, one case each).
4. Going home is accepted in every state in which a player can be on Glowside, also right after entering (server test).
5. From 2,000 fixed points on Glowside, including the deep sea, the volcano crater and the inside of a building, going home puts the player on dry ground, slope ≤ 0.9, outside every solid, and in under 5 ms each (vitest).
6. A flipped player is never hit, targeted, zapped or paid by anything of the normal side, and exploring on Glowside does not count for a mission (server tests).
7. A player cannot walk from one side to the other, and a stale position after a flip is ignored (server test).
8. Every client message is in `GLOW_ALLOWED`; blocked ones change nothing on the server (test + fuzz run with the player flipped).
9. Flip key to picture: ≤ 300 ms after the server's answer; no frame longer than 50 ms on Artur's MacBook Air (measured by Artur before the switch is turned on).
10. No new shader program is compiled by the first flip (`renderer.info.programs.length` is the same before and after, e2e).
11. 50 flips add no geometry, texture, scene object or program of their own (e2e; the world around may add a few).
12. Average picture brightness on Glowside at midnight is at least 18% (e2e, read from the screenshot), and higher with "Lighter".
13. During the transition brightness moves in one direction only; the reduced motion setting makes it a plain cross-fade; the camera never moves.
14. Two players on different sides see each other as shapes with names; cloaked players are not shown (e2e + client test).
15. The home button is ≥ 64 px, "Lighter" is ≥ 44 px, both have a name for screen readers; the a11y e2e passes on Glowside.
16. The minimap has Glowside colours, shows the plaza and the stones, and hides monsters and coins.
17. `glow_enter` and `glow_home` are counted once per flip, with no position and no text.
18. science-gate and safety-gate pass.

## 2b: things to find
19. Six landmarks on the seabed (two within 60 m of a stone), each with one thing to look at and one thing to do; seen from at least 60 m.
20. Twelve glow finds per player, remembered in the profile, each paid once; deleted with the player.
21. A Glowside page in the journal: what was found, with REAL / MODEL / FICTION badges and sources for each real claim.
22. No reward for time spent, no timer, no daily streak.
23. [SAT] Playtest sheet: does each child find the way home without help; what do they call the place.

### 2b: rules
- **Six places** on the dry seabed (`shared/glowFinds.ts`), each a real form of Earth's sea floor or lava: sand ripples (43 m from North stone), stone columns (59 m from East stone), salt cubes, a hot chimney, pillow lava, metal lumps. A lilac pillar of light marks each from far away, a lilac diamond marks it on the map.
- **One thing to look at, one thing to do**, with the body only, no new key: ripples light up behind your feet; low column tops play a note when you step on them; salt grows while you stand still; the chimney puffs when you come close; the cracks of pillow lava glow when you jump; the big lump opens and shows rings around a shark tooth.
- **Place card** within 14 m: picture, name, one sentence about the real Earth with the REAL badge, and what to do there with the "Made up" badge.
- **Twelve pearls**, two at each place, picked up by walking to them. The message is `{ t: 'pearl', i }`; the server checks the side and the distance (6 m), pays 5 Levi Coins once per pearl and player and saves it in `profile.glow`. At most 2 messages a second are handled.
- **Page of finds** (key 7, the "Finds" button, or the pause menu): a place not found yet is a grey picture and "?"; a found one shows its sentence, the REAL badge and a "?" card with the source for grown-ups.
- **Nothing pushes the player:** no timer, no streak, no pay for time, no list of who is first, nothing expires.
- **Solid things** (columns, chimney, salt, pillows, the big lump) stop the walker on the page only: on the normal side the same spot is open sea.

| Place | Claim | Label |
|---|---|---|
| ripples | "On Earth, waves rock the water to and fro. That pushes the sand into ripples." | REAL (`glow-ripples`) |
| columns | "On Earth, thick lava can crack into columns as it cools and shrinks. Many have six sides." | REAL (`glow-columns`) |
| salt | "On Earth, when sea water dries up, salt is left. Its crystals are often cubes." | REAL (`glow-salt`) |
| vent | "On Earth, very hot water comes out of the deep sea floor. Its minerals build a chimney. The dark cloud is not smoke!" | REAL (`glow-vent`) |
| pillows | "On Earth, hot lava under water gets a skin very fast. Then it swells like a pillow." | REAL (`glow-pillows`) |
| nodules | "On Earth, lumps as big as a potato grow on the deep sea floor around a small thing, like a shark tooth. It can take millions of years." | REAL (`glow-nodules`) |
| all | "Made up: the glow, the pearls, the notes, the giant sizes, the lump that opens, and salt that grows while you watch." | FICTION (`glow-places-play`) |

Out of scope for slice 2: the peek lens (slice 3), monsters or animals on Glowside, puzzles across the two sides (slice 4), missions.

## 2a: files
`shared/glowside.ts` (new), `shared/{planets,terrain,schema,protocol,telemetry,buildings,world}.ts`, `server/world/glowside.ts` (new), `server/world/{movement,common,combat,players,learning,calls,pings}.ts`, `server/{room,server}.ts`, `client/src/glowside.ts` (new), `client/src/{net,main,env,worldView,player,music}.ts`, `client/src/ui/glowside.{tsx,css}` (new), `client/src/{flipWave,shore,audio}.ts`, `client/src/ui/{app,store}.ts*`, `server/admin.ts`, `server/world/siege.ts`, `vite.config.ts`, `.github/workflows/ci.yml`, `tests/server/fuzz.test.ts`, tests `tests/{shared,server,client,e2e}/glowside.*`, `science/claims.json`.

## 2b: files
`shared/glowFinds.ts` (new), `shared/{glowside,schema,protocol,telemetry}.ts`, `server/world/glowside.ts`, `server/{room,server,store,guard}.ts`, `client/src/{placeBrain,glowPlaces}.ts` (new), `client/src/ui/glowFinds.{tsx,css}` (new), `client/src/{glowside,main,audio}.ts`, `client/src/ui/{glowside,store,app,shore}.ts*`, `client/index.html`, `science/claims.json`, tests `tests/{shared,server,client,e2e}/glowFinds.*`, `docs/playtests/glowside.md`.

# Slice 3: life on the other side (3a = the peek lens, 3b = other light, two creatures, a call from Molly)

Written 2026-12-31. Requirements Ф9, Ф12 and mechanics 2, 3, 5, 6 of the requirements document. Same switch `GLOWSIDE`, off on `main`. Two PRs: 3a changes shaders (risk), 3b adds content.

Goal / player fantasy: "I can look through the board before I turn it over", then "with other light I see what was hidden".
Loop (minutes): peek at a stone (0.2) → flip (0.1) → follow a creature or a striped flower (2-4) → find the paired thing at home (1) → page of finds.
UX for a 5-year-old (no reading): one round button with an eye. Hold it: a circle at your feet shows the other side. On Glowside the same button turns the colour of the light: sun, flower, flame.

## 3a: the peek lens
- **Look:** a circle of 7 m on the ground around my hero shows the other side: glowing ground at home, the normal ground on Glowside. It is NOT a second picture of the world (one more render pass is too expensive): the ground shader already draws both sets of colours on either side of the flip wave, so the lens is that wave standing still at 7 m. The sea gets the same hole in its own shader, so at the shore the dry seabed shows through the water.
- **What else is in the circle:** pearls and place things near my hero (they are drawn already on Glowside; at home only those within 7 m). A pearl seen this way can not be picked up: flip first.
- **Use:** hold key 8 or the eye button; let go and it closes in 0.3 s. A tap on the button (touch, or a child who can not hold) keeps it open for 5 s. No fuel, no pause, works everywhere on the home planet, not in the tutorial, not while riding, not on Libi or Toy Moon.
- **As built:** a short press of key 8 counts as a tap too; at least 1 s between two openings; the edge is a low curtain of light, because the plaza floor looks the same on both sides; under water the circle is measured on the surface of the sea, so the hole shows only the other seabed.
- **Page only:** no message to the server, nothing paid, nothing saved. Other players do not see my circle.

Acceptance criteria:
1. Switch off: nothing changes (`npm run check`, goldens).
2. Opening, moving with and closing the lens compiles no shader and adds no draw call for the ground (e2e: programs and calls before and after).
3. With the lens open the ground 3 m away has the colours of the other side and the ground 12 m away has not (e2e: pixel check at both points, by day and at midnight).
4. At the shore the seabed is seen through the circle, and my hero still swims or stands as before (e2e).
5. A flip while the lens is open closes the lens first; ten fast presses leave the picture as it was (unit test of the lens state + e2e).
6. In Calm the circle fades in evenly and its edge does not move. Never more than three light changes a second.
7. [AIR] frame time with the lens open within 1 ms of closed.

## 3b: other light, creatures, pairs
- **Three kinds of light on Glowside** (same button, a tap goes to the next, a picture and a shape for each): plain, flower light, warm light. It changes colours of what is there; it never hides the ground, the way home or friends.
- **Striped flowers** (12, near the stones): plain colour in plain light, stripes that point to the middle in flower light. Do: touch the middle, the flower opens. Made-up local flowers.
- **Flutterers** (3 small groups): local, made-up fliers. They drift to the nearest flower that stands in flower light, so a child can lead them. They never come to the face, never follow the player, and scatter softly when somebody runs.
- **Burrowers** (4 burrows): local, made-up, round and sleepy. In plain light only a mound; in warm light the mound shows a warm shape at its opening. Stand still 3 s: it looks out. Running near it: it goes in. Nothing hunts, nothing is hurt, nothing can be caught.
- **Pairs** (4): the same spot at home has a small stone sign with the shape of what lives there on the other side, so the normal world is a map of Glowside.
- **One call from Dr. Molly** (once, optional, no timer, solo): "Lead the flutterers to three striped flowers." Pays like the smallest home mission.
- **Page of finds:** two more groups, "Flowers" and "Who lives here", with the same badges.

As built (2026-12-31):
- The light has its own button and key 9, beside "Lighter"; the eye (8) stays the lens on both sides. One button for both would have hidden the way to look home.
- A light changes colours only, over half a second; the brightness stays. The first time a light is used on a device, a card says that its colours are painted (MODEL).
- A group goes to the nearest flower within 12 m of a hero with flower light on and keeps 3.2 m from the hero. In the other lights it stays where it is. "Running" means the run key.
- A flower gives 2 coins, a creature 5, the call 10, each once. The call is offered after the first flower and can be left on the page of finds.
- The page cannot prove to the server where a group is, so the server checks only the side, the flower and the distance. The most a cheat could win is 69 coins, once.

Acceptance criteria:
8. Each kind of light is told apart by picture and shape, not only by colour; no text is needed (ux5-gate).
9. Flutterers and burrowers answer to my hero only, as pure functions with unit tests (same pattern as `ShoreBrain`).
10. No creature ever moves towards a player who does nothing, and none comes nearer than 1.5 m on its own (unit test, 10 minutes of play).
11. Found flowers and creatures are kept in `profile.glow`, checked for side and distance by the server, paid once, deleted with the player.
12. The call can be refused, left and done alone; it is offered once and never again after "no" on the same day.
13. At most 6 more draw calls in the scene; no new shader after the first frames.
14. [SAT] A child picks the right light to find the sleepy animal, without being told.

## Science content + claims (science-gate 2026-12-31: pass with conditions; in `science/claims.json`)
| Id | Kid line | Label | Source |
|---|---|---|---|
| `glow-bee-uv` | "Bees see a kind of light that we can not see: ultraviolet." | REAL | USDA Forest Service, Visual Cues: https://www.fs.usda.gov/wildflowers/pollinators/Plant_Strategies/visualcues.shtml |
| `glow-flower-guides` | "Some flowers have hidden patterns in that light. They can help bees find the food." | REAL | USDA Forest Service, Visual Cues: https://www.fs.usda.gov/wildflowers/pollinators/Plant_Strategies/visualcues.shtml |
| `glow-flower-light` | "We paint the hidden pattern in colours you can see. A bee does not see it like this." | MODEL | USDA Forest Service, Visual Cues: https://www.fs.usda.gov/wildflowers/pollinators/Plant_Strategies/visualcues.shtml |
| `glow-flies-uv` | "Many flying insects go to ultraviolet light more than to the light we see." | REAL | Gao et al. 2008, Neuron: https://pmc.ncbi.nlm.nih.gov/articles/PMC2665173 |
| `glow-snake-warm` | "Some snakes can feel the warmth of an animal from a little way off." | REAL | Gracheva et al. 2010, Nature: https://pubmed.ncbi.nlm.nih.gov/20228791/ |
| `glow-warm-light` | "We paint warmth in colours you can see. A snake does not see these colours." | MODEL | Gracheva et al. 2010, Nature: https://pubmed.ncbi.nlm.nih.gov/20228791/ |
| `glow-life-local` | "Made up: these flowers, flutterers and sleepy burrowers live only here. Your colour-changing light is made up too." | FICTION | Disputed precedent: Levin 2010, BMC Biology 8:31: https://doi.org/10.1186/1741-7007-8-31 |

Sentences that must not appear: "this is how a bee sees", "all flowers have ultraviolet marks", "heat vision sees through walls".

Telemetry (server only, counters): `glow_flower`, `glow_creature`. No text, no coordinates.
Risks / safety notes: small things that fly can scare a child (criterion 10); red colours for warm light must not blink; the lens must not be the only way to find something (a child who can not hold a key).
Out of scope: animals in the normal world changing because of Glowside, puzzles across the two sides, flipping anywhere (slice 4).
Contract changes: 3a none. 3b: two new messages `glowFind` (kind + number) and `glowCall`, `GLOW_ALLOWED`, `profile.glow` gets `flowers`, `seen` and `call`; `GAME_VERSION` only when the switch goes on.
Files (one lane each): 3a (built) `client/src/{glowside,glowPlaces,worldView,main,audio}.ts`, new `client/src/peekLens.ts`, `client/src/ui/{glowside.*,store.ts}`, `shared/glowFinds.ts`; 3b new `shared/glowLife.ts`, `server/world/{glowside,calls}.ts`, new `client/src/{lifeBrain,glowLife}.ts`, `client/src/ui/glowFinds.*`, `science/claims.json`.
Verification: `LEO_GLOWSIDE=1 npx vitest run tests/{shared,server,client}/glow*.test.ts`; `LEO_GLOWSIDE=1 npm run build && LEO_GLOWSIDE=1 npx playwright test tests/e2e/glow*.spec.ts --trace off`.
Evidence: screenshots `lens-shore`, `lens-midnight`, `light-plain|flower|warm`, `burrow-out`.
