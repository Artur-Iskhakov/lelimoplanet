# Living land (slice 1): the ground wakes up around your base

Status: v0.2, 2026-12-31, after science-gate. Asked by Artur ("Живая планета и сочные удары"). One lane.

**Goal / player fantasy:** I built this, and the planet changed. Look around and see how far your base has come, without reading a bar.

## What the player sees
| Machine that works | What changes near it | Size |
|---|---|---|
| nothing yet | Mint Meadows and Sunny Dunes on the main island are bare: rust-red dry ground, no grass, leafless sleeping trees. A dusty, butterscotch haze near the horizon | the start |
| 🫧 Oxygen Generator | the dust haze over the base clears, the sky turns clear blue | within 45 m; 1 generator already helps a lot, 5 = fully clear |
| 💧 Water Pump | a small stone-edged pond fills next to it, the ground around turns dark and damp, a little grass at the edge | 9 m; pumps within 14 m share one bigger pond |
| 🌱 Greenhouse | green spreads outward: ground, grass, flowers, sleeping trees open their leaves | 11 m (no pump) to 18 m (with a pump and a dome near); greenhouses close together reach up to 26 m |

Violet Woods, Volcano, Ice Caves, Toy Moon and Libi do not change: the woods show what awake land looks like.
The plaza ring (22 m) stays bare (STYLE_LOCK §Plaza).

**Loop (minutes):** build → see the land change in about 10 s → the next machine reaches further.

**UX for a 5-year-old:** no reading. The change starts at the machine and spreads outward. One short toast the first time my team gets each of the three effects. No counter, no new button.

## Rules
1. Everything is worked out from the buildings that the client already knows. Nothing new is saved or sent, so everybody sees the same land.
2. A machine counts when it is not broken and has power **by day** (the same daytime rule as Planet Readiness). The land does not go to sleep every night.
3. Stage order does not matter here, and neither does the rocket level: after a ship lands and the bar drops, the land stays awake.
4. A broken or removed machine: its patch goes back to sleep slowly (about 20 s). Repair wakes it again.
5. Only looks: no collisions, coins, enemies or movement change. Sleeping trees are as solid as before.
6. **A team that already has a colony** finds its land already awake on login (no replay, no loss, no message). Only changes during play are animated.

## Science content + claims (science/claims.json)
science-gate 2026-12-31: FIX, no veto; all fixes are in this version. The outside air stays at 0 % O₂: suits stay on, and the Oxygen bar counts air made for sealed buildings. Full texts and sources are in the registry.
- **`land-native-plants` (FICTION):** what grows outside is the planet's own life, not plants from home. It makes food from light without giving off oxygen (electrons from iron in damp ground, which leaves rust) and uses nitrate instead of oxygen. Some real bacteria do both; no known real plant can live its whole life this way. Plants from home still live only in greenhouses.
- **`land-sleeping-trees` (FICTION, real pattern):** in dry ground native plants are asleep, not dead. Rain here is too light and dries before it reaches the roots (invented). A pump soaks the ground deeply. Violet Woods is awake because natural underground water reaches the roots there (invented). Seconds instead of days to weeks.
- **`land-greenhouse-care` (GAME_RULE):** a greenhouse shares spare water and minerals (nitrate) with the soil around it. It stays sealed and shares no air. It reaches further when light, water and CO₂ are all full.
- **`land-dust-sky` (FICTION with a REAL fact):** dry bare ground gives rust dust, and dust colours the sky as on Mars. The air machines of the Molly Institute (`habitat-breathable-air`) already clear most of the sky over the plaza (to about 32 m). Rain also washes dust out. **Oxygen itself does not change the colour of the sky**: the generator's fans pull air through a dust filter.
- Narrowed: `plaza-no-outdoor-plants` ("plants from home"), `plaza-sky-blue` ("where the dust has settled").

On-screen texts:
- Toast 1: "🫧 Your Oxygen Generator filters the dust. The sky is clearing!" (never shorten to "oxygen clears the sky")
- Toast 2: "💧 Your pump works. A pond is filling!"
- Toast 3: "🌱 Wild plants wake up around your Greenhouse!"
- "Why so?" card `why-land-asleep` on the plaza (FICTION, EN + RU in `client/src/whySo.tsx`).

## Acceptance criteria
1. New world, no buildings: every meadow and dune point of the main island has life 0; Violet Woods has life 1. [vitest]
2. A powered greenhouse raises life around it to 1 at the centre and 0 outside its reach; with a pump and a dome it reaches further. Unpowered or broken: 0. [vitest]
3. The night flag `powered=false` from the server does not change the land. [vitest]
4. Same buildings in any order give the same land and ponds. A pond never overlaps a building and stays on land. [vitest]
5. On login with a colony the land is awake in the first frame, no toast. [PW]
6. Before/after screenshots at noon show a clear difference on Low and on Medium. [PW, art-director]
7. Budget: no more than +6 draw calls in the plaza scene and no more than +2 ms of CPU per frame while the land changes. [measured, in the PR]

**Telemetry:** none. **Safety:** no flashing (slow changes only), no text input, nothing collected. Calm lights: same.
**Out of scope:** a new toy per stage, animals, colonists, weather, Libi, saving how long land has been awake.
**Contract changes:** none in the protocol or the save; no GAME_VERSION bump.
**Files:** `shared/livingLand.ts`, `client/src/livingLand.ts` (new); `client/src/worldView.ts`, `env.ts`, `culledInstances.ts`, `engine.ts` (tuft counts), `building.ts` (`allMods`), a few lines in `main.ts`, `whySo.tsx`, `ui/whyWorld.tsx`; `science/claims.json`; `tests/shared/livingLand.test.ts`, `tests/client/livingLand.test.ts`, `tests/e2e/living-land.spec.ts`, `tests/neuro/claims.test.ts`; `docs/art/STYLE_LOCK.md`.
**Verification:** `npx vitest run tests/shared/livingLand.test.ts`, `npx playwright test living-land`, `npm run check`.
