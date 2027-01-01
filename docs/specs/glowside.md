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
- The "living planet" thread (branch `claude/project-thread-sni90d`, agreed 2026-12-31) rewrites ground colours: `WorldView` keeps `bareCol` and `wakeCol`, and `paintLand()` mixes them; `colorFor` gets a last argument `bare`. Its PR merges first. This slice adds a biome-6 branch in `colorFor` and does not touch `asleepAt` or `paintLand`. Slice 2 (the flip) needs its own full repaint, see "Slice 2: How it is built".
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

# Slice 2: Flip core

Design by tech-lead, 2026-12-31 (read from the code after the "living land" merge; nothing measured on a GPU). Two PRs: **2a** is playable alone and holds all the risk; **2b** adds content.
Switch: `GLOWSIDE` (`LEO_GLOWSIDE=1`, `__LEO_GLOWSIDE__`), resolved exactly like `NEW_LANDS` (`resolveNewLands` in `shared/shore.ts`), off by default.

Goal / player fantasy: "I touch the strange stone, the whole world changes colour and the sea is gone. I can walk where the water was. My friends are glowing shapes. One big button always takes me home."

Loop (minutes): find the flip stone by the plaza (0:30) → flip (instant) → walk down onto the dry seabed toward an island (2:00) → press Home, arrive on that island's beach in the normal world → look for the next stone.

## Rules
- **Entering:** only within 4 m of a flip stone. Refused when downed, frozen, riding, driving, studying, in an Arcade or Toy game, hit in the last 5 s, or within 8 s of the last return.
- **Going home:** always works, from anywhere, in any state, with no cooldown, in under 1 s. It is handled before every other check.
- **Where you arrive at home:** the server keeps the last 8 dry spots you stood on while flipped (home ground at least 0.3 m above the sea, outside solids, at least 4 m apart). Candidates in order: where you stand if it is dry, those spots from newest to oldest, the stone you used, the plaza. A candidate is skipped if a hostile bot or crew is within 12 m, a bomb or meteor within 10 m, the crater within 15 m, or another team's building within 8 m (so Glowside cannot be used to pass raid walls). You arrive with 3 s of protection. "Nearest shore" was rejected: it can strand a child on an islet.
- **In Glowside:** no sea (the seabed is ground), no swimming, no monsters, crews or shore animals, no fight, no building, no study, no raids, sieges, boss or meteors, no loss of anything. Day and night are shared with home. Zap, build, abilities and study do nothing.
- **Friends:** players in the other layer are drawn as one glowing outline each, with their name, at the same spot of the map. Quick chat and pings pass between layers.
- **Reconnect:** you always rejoin at home.
- **Look:** the same ground, trees, rocks and plaza in a second palette, with a bright glowing sky; never dark. Colours ease over 0.35 s (1 s in Calm mode). No screen fade through black. Player bases are hidden and not solid there (faint outlines come in 2b).

## How it is built
- **Server:** a flipped player lives at an x offset, `GLOW_DX = -2000` (`onGlow(x) = x < -1000`), the way Libi players live at x > 700. Combat, pick-ups, bot targeting and every distance check then separate by themselves; a `layer` field would need a check in each. `heightAt`, `biomeAt` (biome 7), `inBounds`, `clampBounds` fold the offset back. The wire carries server x; only the client converts, in one file.
- **Client:** `me.x` stays in home coordinates. `WorldView.setLayer(on)` picks a second pair of ground colour arrays (`glowBare`, `glowWake`) and writes all vertices; `paintLand` reads the active pair, so the living land keeps working. (The note in slice 1 that "swap the arrays and call `paintLand`" is enough was wrong: `paintLand` skips every vertex that never sleeps.) The sea mesh stays but drops to y = -7.4 as wet seabed, so no void shows at the edge. Sky, fog and light colours change through existing uniforms; **no light is added, removed or hidden** (the plaza group holds a light: never hide it), so no shader recompiles. A second small environment map is baked once.
- **No hitch:** `engine.prewarm(root)` compiles with the same render target the frame uses (bloom on: the composer's buffer), after `welcome` and again on preset or Calm change, including one dummy avatar in the outline material.

Science content + claims: none shown in 2a. One registry entry, `glow-flip-fiction`: "The flip is made up. No one can step into another layer of a world." Label FICTION / GAME_RULE, no physical justification claimed; science-gate decides whether that is acceptable under the art-direction rule. Real science arrives with slice 3 (other-light goggles).

UX for a 5-year-old (no reading): the stone glows and hums; standing on it shows one big button. In Glowside a Home button (at least 64 px) is always on screen. The frame of the screen, the sky and the music tell you where you are.

Acceptance criteria (2a unless marked):
1. Switch off: heights, decorations and spawn results match `main`; `flip` is rejected; `GAME_VERSION` unchanged; existing goldens unchanged.
2. `heightAt(x + GLOW_DX, z) === heightAt(x, z)` at 2,000 points.
3. Home works from 500 random spots, also when downed or frozen; the teleport is sent in the same call.
4. Every arrival is dry, outside solids and clear of the listed dangers.
5. From the middle of the sea you return to your last dry spot.
6. You never return inside another team's base.
7. Entry is refused when downed, frozen, riding, driving, studying, hit under 5 s ago, in cooldown, or too far from a stone.
8. Enter, home, home, enter: the second home does nothing harmful; the second entry waits 8 s.
9. Walking the seabed for 60 s causes no correcting teleport.
10. Ten minutes flipped at night with a boss and a siege running: no hearts lost, no bot targets the player.
11. Zap, build, ability and study do nothing there.
12. (2b) At most 24 finds there; home item counts are unaffected.
13. Disconnect while flipped, rejoin at home.
14. Fuzz: a malformed `flip` never throws.
15. Two clients see each other as outlines at the right spot, both ways (e2e).
16. The first flip adds 0 shader programs on Medium, Low and Calm (e2e, `renderer.info.programs`).
17. At midnight the mean screen brightness stays above a set floor on every frame of the transition, with at most 3 brightness reversals a second (e2e).
18. The Home button is at least 64 px, always visible in Glowside, and changes the layer in under 1 s (e2e).
19. Glowside draws no more calls or triangles than the same view at home (e2e).
20. [Air] MacBook Air: worst flip frame 50 ms or less, p95 20 ms or less. [SAT] A 5-year-old gets home with no help.

Telemetry (local only): `flip_in`, `flip_home`, seconds flipped per session.

Risks / safety notes:
- A missed coordinate conversion on the client puts a thing 2,000 m away. Mitigation: convert in `client/src/glow.ts` only; a test per positional message.
- First-flip hitch. Mitigation: pre-warm and criterion 16; real numbers only from the Air.
- Unsafe or exploitable return. Mitigation: the candidate list with the plaza as last resort; criteria 3 to 6.
- Being alone in a strange world. Mitigation: friends' outlines and names, the Home button, bright palette, no creatures in this slice.

Out of scope for 2a (goes to 2b): stones 2 to 4, finds, leaf and grass tint, a Glowside minimap, base outlines, sound, telemetry. Out of scope for slice 2: creatures, goggles, missions, free flip, cross-layer puzzles.

Contract changes: new `shared/glow.ts` (switch, offset, stones, `homeX`); client message `{ t: 'flip', to: 'glow' | 'home' }` (strict; rejected when the switch is off); optional `welcome.glowside`, `you.flipIn`; confirmation is the existing `tp`. `in.x` accepts the offset range; `build` and `ping` cannot target Glowside. `GAME_VERSION` bump: only when the switch is turned on.

Files owned per lane:
- Lane A (rules and server): `shared/glow.ts`, `shared/terrain.ts`, `shared/planets.ts`, `shared/world.ts`, `shared/buildings.ts`, `shared/schema.ts`, `shared/protocol.ts`, `server/world/glow.ts`, `server/world/{common,combat,movement,bots,players,items,calls}.ts`, `server/server.ts`, `server/room.ts`, `vite.config.ts`, `.github/workflows/ci.yml`, `docs/adr/005-glowside-layer.md`, `tests/shared/glow.test.ts`, `tests/server/glow.test.ts`, fuzz.
- Lane B (client): `client/src/{glow,worldView,env,engine,player,building,models,shore,main}.ts`, `client/index.html`, `client/src/style.css`, `tests/client/glow.test.ts`, `tests/e2e/glow.spec.ts`.
- Single writer: `main.ts` (B), `movement.ts` and `terrain.ts` (A). Order: A, then B, then gates.

Verification commands: Lane A `npx vitest run tests/shared/glow.test.ts tests/server/glow.test.ts` with the switch off and on, then `npm run check`. Lane B `npx vitest run tests/client/glow.test.ts`, the glow e2e with the switch on, smoke and plaza goldens with it off.

Evidence: 1-14 the two vitest files and the fuzz suite; 15-19 `tests/e2e/glow.spec.ts` with screenshots `glow-plaza`, `glow-seabed`, `glow-friends`; 20 Artur's numbers and the playtest sheet.
