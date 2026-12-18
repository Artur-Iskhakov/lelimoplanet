# Fly School and the fly pet (BACKLOG J1)

Status: draft 2026-12-18, for science-gate, safety-gate, ux5-gate, then a builder. Author: game-designer agent.
Ask (Artur, 2026-12-18): more ways to control the fly in Neuro Lab; a path where the player trains the fly and learns how its brain and body work; the trained fly becomes a pet that flies next to the player; the pet keeps growing.
Grounded in: `docs/NEURO_LAB_SPEC.md`, `docs/FLY_MODE.md` §6 (autonomy ladder), `client/src/neuro/little.ts` (little path: 3 cards `jump` / `eat` / `teach`), `client/src/neuro/achievements.ts` + `shared/neuro.ts` + `server/world/neuro.ts` (lab tab → BroadcastChannel → game tab → server), `science/claims.json`, `docs/research/J0_core_loop_motivation.md` ("the creature grows only honestly"; no participation rewards).

## 1. Goal and player fantasy
- **Goal:** turn Neuro Lab from "a set of experiments" into "my project": one fly that is mine, that I taught, and that comes with me.
- **Fantasy (child):** "I am the fly's teacher. I showed it things, it learned, and now it flies with me."
- **Fantasy (adult):** "I can see which circuit does what, and I can prove the fly learned."
- **Learning goal:** sense → brain → body as one visible chain; reflex vs learned; dopamine writes a memory. Nothing is a compulsory lesson: every stage is a toy first.
- **Pillars:** Colonize ("bring life from home"), Explore. No effect on Economy or Compete.

## 2. Loop
| Scale | What happens |
|---|---|
| 2-4 min | One stage: do one thing to the fly → watch the chain light up (sense, brain part, wire, body part) → the fly does it → a medallion fills |
| 10-15 min | 3 stages → open the hatch → the fly flies out to the plaza and follows me |
| Saturday to Saturday | New stages and practice lessons add skills, tricks and looks. Nothing decays between Saturdays |

Motivation rules (J0): the reward for a stage is the fly's new skill, visible on the pet. **Fly School pays no stars and no coins.** The existing Neuro Lab star awards (`shared/neuro.ts`) are untouched. No hunger, no sadness, no decay, no "your fly misses you", no notifications, no daily counter, no streak.

## 3. The training path ("Fly School"), 7 stages
Every stage: one new control, one chain of real biology, one clear picture of success, one skill for the pet. Stages 1-3 are in order (each needs the one before). Stages 4-7 open together after release; any order (autonomy).

| # | id | The player does | Chain shown (sense → brain → body) | Success on screen | Fly gains | Labels |
|---|---|---|---|---|---|---|
| 1 | `jump` | Taps the **shadow** button; a shadow grows over the fly | eye → optic lobe (blue) → Giant Fiber (white flash) → legs and wings | The fly jumps and flies off; chain lights left to right in one sweep | **Startle** | REAL: loom detectors, Giant Fiber escape (`neuro-loom-shadow-detectors`, `neuro-giant-fiber-escape-reflex`). MODEL: spikes, body motion |
| 2 | `drive` | Taps 4 **wire buttons**: ▲ walk, ◀ ▶ turn, ▼ back. Each tap switches one real command-neuron type on for 1 s. Goal: bring the fly to the sugar bead | wire lit (P9 / DNa02 left, right / MDN) → legs on that side move | The fly touches the sugar and eats (proboscis out) | **Moonwalk** trick | REAL: these neuron types and what they do in real flies when switched on with light (`neuro-walk-turn-backup-neurons`, `neuro-optogenetics`). MODEL: our spikes; the body moves from firing rates. GAME_RULE: 1 s per tap, the resting fly |
| 3 | `blue` | Blue smell cloud comes (circle shape); taps **NOW** to give a treat (3 rounds, untimed or 8 s, Molly helps after 2 misses). Then the T-maze: 6 choices | antenna → mushroom body (gold) ← dopamine wave (PAM) → "go to" vote → legs turn | 6 pictures; filled = went to Blue. 4 or more filled = done. Fewer: "Let us try again!" (no fail state) | **Loves Blue** + the hatch opens | REAL: mushroom body, dopamine as teacher signal, PAM reward, T-maze method. MODEL: learning rule, navigation. FICTION: Blue is a made-up smell. GAME_RULE: "4 of 6" |
| 4 | `sugar` | Taps the floor to drop sugar with a vinegar cloud, far from the fly | antenna → smell detectors → walk and turn; feet and proboscis taste → MN9 → proboscis out | The fly finds the bead by itself and eats | **Sniff**: pet points to the 🎯 mission marker | REAL: vinegar attraction, taste on feet and proboscis, sugar → feeding. MODEL: navigation, hunger |
| 5 | `danger` | Orange smell (triangle); taps **NOW** on the ⚡ button; then the T-maze | antenna → mushroom body ← dopamine wave (PPL1, purple) → "go away" vote | 4 or more of 6 choices avoid Orange | **Careful**: pet tucks behind the helmet when a monster is near | REAL: PPL1 punishment signal. MODEL: PPL1 only in the learning layer (`neuro-ppl1-model-note`). FICTION: Orange is made up |
| 6 | `groom` | Taps the **puff** button; air blows on the antennae | antenna (Johnston's organ) → aDN1 → front legs | The fly stops and wipes its antennae | **Tidy**: idle clean-up on the player's shoulder | REAL: Johnston's organ, antennal grooming command circuit. MODEL: animation |
| 7 | `brake` | Flips the **brake switch** (APL) off, teaches Blue, tests Blue vs Teal (square), then the same with the brake on | Kenyon cells: few dots lit (brake on) vs many (brake off) | Two result rows side by side: mixed up without the brake, told apart with it | **Sharp nose** (badge on the pet) | REAL: APL keeps the code sparse; weaker APL → similar smells confused. MODEL: 5 % vs 16 % |

Notes for the builder:
- Stages 1 and 3 are today's little cards `jump` and `teach`; stage 4 is `eat`. Stage 2 is new. The existing `AchievementDetector` already sees stage 1 (`reflex`) and the T-maze result; stage success is decided by the lab page and reported like a `neuroAch`.
- Stage 2 "resting fly": the autonomous P9 walk drive is set to 0 for this stage only, so the fly moves only when a wire is tapped (clean cause → effect). P9 (DNp09), DNa02 and MDN are small cell types, allowed in L1 by `optoPolicy`. Molly helps: after 90 s or 20 taps the bead hops next to the fly.
- "4 of 6" is a game threshold, not proof: with 6 choices a naive fly gets 4 or more about 1 time in 3. The result line stays the honest count ("Our model fly went to Blue n times out of 6."). Older players see PI in the full lab.
- Individual learning during life is real biology. The fly never mutates, never inherits skills, never changes species (J0 warning: Spore).

## 4. Lab controls and feedback
New entry: a **🎓 Fly School** button (picture of a fly with a medallion strip) on the Neuro Lab bar and as the default view of the little path. It reuses `littleView.tsx`.

| New control | Input | The fly does | Stage |
|---|---|---|---|
| Wire pad ▲ ◀ ▶ ▼ | tap, or arrow keys (single press) | walks 1 s / turns / backs up | 2 |
| Shadow, puff buttons | tap | jump / groom | 1, 6 |
| Drop sugar | tap the floor | walks to it by smell | 4 |
| NOW (treat 🍬 / danger ⚡) | tap, untimed or 8 s window | memory written | 3, 5 |
| Brake switch | tap (2 states, picture of a brake) | smells blur / sharpen | 7 |
| Hatch | tap, after stage 3 | the fly flies out | release |

Feedback, the same in every stage:
- **Chain ribbon** (new, bottom of the screen): 4 round pictures: sense organ → brain part → wire → body part. They light in order, driven by real model events (spike rate over a threshold, dopamine level, motor Hz), never by a timer. One colour and one shape per stage.
- **Brain map** (new, small): a flat brain outline with 4 zones in the `brainView` colours: optic lobes (blue), mushroom body (gold), taste zone SEZ (teal), command wires (white). The active zone pulses; the big 3D brain glows in the same place.
- **Body map**: on the arena fly the active part gets an outline (eye, antenna, proboscis, legs, wings).
- **Medallion strip**: 7 pictures of the result; done = filled, next = pulsing, others = outline. No numbers, no lock icons with text.
- Molly speaks every line (EN/RU, `speak.ts`), at most 12 words, show first, then name.
- Badges 🔬 real / 🧮 model / ✨ made-up on the ribbon and behind the "?" chip (U14, U19 rules of `docs/specs/vertical-slice.md`).

## 5. UX for a 5-year-old (no reading)
1. Input contract of the slice holds: click or single key press only; no hold, no drag, no chord, no timing skill.
2. No fail state anywhere. A stage either fills its medallion or says "Let us try again!". Molly helps after 2 misses.
3. Every state is picture + voice + motion. Smells keep shape + colour (circle / triangle / square).
4. One decision per screen: one pulsing button.
5. A stage takes 2-4 minutes; the child can leave at any time; progress so far is kept.
6. Calm lights on by default; no flashes brighter than the existing little path.
7. Release is a celebration that asks for nothing: hatch opens, the fly loops once, Molly: "Your fly is ready. Go back to the game!"
8. In the game: one pet button (fly picture) in the HUD, one key. Out / home is the same button.
9. The pet has no free-text name. Looks are picked from pictures.

## 6. The pet on the field
**What it is (proposal, see Q1):** a small **robot fly body that carries a copy of what your lab fly learned**. A real fruit fly is 2-3 mm long and needs oxygen; the plaza air has none (`plaza-sky-blue`). So the pet is a robot about 0.3 m long, shaped like the arena fly (`neuro-fly-anatomy`: red eyes, 2 wings, 2 halteres, 6 legs), with a small antenna light. Label FICTION with this justification.
**Honesty:** on the field the brain model does **not** run (no 33 MB load in the game tab, no cost on a MacBook Air). The pet acts out its lab skills with simple rules. The "?" chip says so (label GAME_RULE).

| Behaviour | Rule | Needs |
|---|---|---|
| Follow | Hovers 0.9 m to the side, 2.1 m up, eases to the player (spring, max 14 m/s); teleports if more than 30 m away | released |
| Idle | Player still for 5 s → lands on the shoulder, wings fold | released |
| Startle | Player is hit or frozen, or a monster within 12 m → a hop and a "!" shape bubble | `jump` |
| Moonwalk | Trick button → flies a backward loop | `drive`, level 2 |
| Blue dance | Trick button near another pet or player → circle loop with a blue circle bubble | `blue`, level 2 |
| Sniff | Every 20 s turns and points to the 🎯 mission marker the HUD already shows | `sugar` |
| Careful | Monster within 12 m → tucks behind the helmet | `danger` |
| Tidy | Idle on the shoulder → wipes antennae | `groom` |
| Sharp nose | A small star on the antenna light | `brake` |

- **Never pay-to-win, never economy:** the pet collects nothing, fights nothing, cannot be hurt or lost, gives no speed, coins or stars. It shows only information the player already has (monsters are on screen, 🎯 is in the HUD). The paid Pet Drone artifact (`F.Pet`) is unrelated and can be out at the same time.
- **Call / send home:** the HUD fly button or one key (builder picks a free key; proposal `P`). Home = it flies to the Institute door and fades. The choice is saved.
- **Multiplayer:** everybody sees every pet that is out (level and look only). Pets do not collide, block or target. Tricks are seen by players nearby. No text on the pet.
- **Performance (MacBook Air, Medium):** motion is computed on each client from the owner's avatar position (no extra network traffic besides one small number per player in the snapshot). One `InstancedMesh` for bodies and one for wings: at most 2 draw calls for all pets, at most 300 triangles per pet, no textures (vertex colours), no per-frame allocation. At most 12 nearest pets drawn; on Low the pet is a billboard sprite. Wing beat is a 2-frame flicker, not a simulation.

## 7. Upgrades (after release)
| Level | Name | How (GAME_RULE) | Unlocks | Real science next to it |
|---|---|---|---|---|
| 1 | Pupil | Stages 1-3 done and the hatch opened | Pet follows, idle, Startle | — |
| 2 | Trained | 1 **practice lesson** after release: any finished stage done again | Trick button (Moonwalk, Blue dance), 3 leg-band colours | REAL: repeating a lesson with rests makes a real fly's memory last longer (Tully et al. 1994). MODEL: in our model each extra treat moves the "go to" vote further |
| 3 | Explorer | 5 stages done | Sniff or Careful or Tidy shown on the pet, 3 wing tints | — |
| 4 | Scientist's fly | All 7 stages done | Sharp-nose star, lab-coat-white shell | — |

- Levels are counted from real things the fly did in the lab; nothing is bought. Level, tricks and looks are GAME_RULE; the skills behind them are the lab results.
- Practice lessons after level 4 add looks at 3, 6 and 10 lessons in total. No time component: 10 lessons in one Saturday count the same as 10 Saturdays.
- **Saturday card:** once a week Molly's desk shows one optional experiment card (for example "Teach Teal"). Skipping costs nothing; there is no counter of missed weeks.
- Later (out of scope): pet exhibition wall, friends' pets doing a shared dance, the pet as a field sensor (J1 v2), NeuroMechFly body.

## 8. MVP slice for this session
Scope: **stages 1-3 (`jump`, `drive`, `blue`) + release + pet follows on the plaza + level 2.** Everything else in §3, §6, §7 is later.

In: Fly School strip with 3 medallions; wire pad; chain ribbon (brain map and body outline may be simplified to the ribbon alone if the session runs short); hatch; server state and messages (§9); procedural pet with Follow, Idle, Startle; pet button and key; level 2 by one practice lesson; Moonwalk trick; 3 band colours; 3 new claims and their texts; CHANGELOG; `GAME_VERSION` 34 → 35.
Out: stages 4-7, levels 3-4, Blue dance, Sniff, Careful, Tidy, Saturday card, Low-preset sprite (on Low the same mesh is fine for the MVP if the perf test passes), touch input.

### Acceptance criteria: server and shared (tests, no sleeps)
Tests: `tests/shared/flypet.test.ts` (pure rules), `tests/server/flypet.test.ts` (messages, persistence). The rules are a pure function with `now` passed in; the server answers **every** `flypet` message with exactly one reply, so tests await the reply instead of waiting for "nothing happened". Spam gaps use `LEO_TEST_NEURO_GAP_SCALE`.

| id | Check |
|---|---|
| FP-01 | `parseClientMsg` accepts each valid `flypet` act; refuses an unknown `act` or `stage`, `band` outside 0-7, `ts` not finite, and any extra key (`.strict()`) |
| FP-02 | A new profile has no `flyPet`; `welcome.you.pet` is the empty view (`stages: []`, `released: false`, `out: false`, `level: 0`) |
| FP-03 | `stage: 'drive'` before `jump` → reply `ok: false, why: 'order'`, state unchanged. `jump` → `drive` → `blue` each reply `ok: true, up: 'stage'` and append once |
| FP-04 | The same `stage` again before release, or the same `ts` twice → `ok: false, why: 'dup'`, state unchanged |
| FP-05 | `release` with fewer than 3 stages → `why: 'early'`. With 3 → `released: true, out: true, level: 1, up: 'release'`; a second `release` → `why: 'dup'` |
| FP-06 | After release every other connected client gets `PlayerSnap[16] = level + 8 × band` (non-zero) for that player in the next snapshot; after `home` it is 0; after `out` non-zero again. `out` / `home` before release → `why: 'early'` |
| FP-07 | After release, `stage` with a finished stage → `practice` +1 and `level: 2, up: 'level'` the first time; later ones raise `practice` only; level never passes 2 in the MVP |
| FP-08 | `trick` at level 1 → `why: 'level'`. At level 2 → sender gets `ok: true` and all others get `{ t: 'flytrick', id }`; a second `trick` within `FLY_TRICK_GAP_S` (3 s, by the injected clock) → `why: 'slow'`, no broadcast |
| FP-09 | `band` 0 always allowed; 1-3 need level 2 (`why: 'level'`); 4-7 → `why: 'level'` in the MVP |
| FP-10 | Economy invariant: across any sequence of `flypet` messages `coins`, `vault`, `arts`, `learn.stars`, `learn.starsTotal`, `mission` are byte-identical; no `gain`, `items` or `neuro` message is caused by them |
| FP-11 | Persistence: after the store saves and the player reconnects (same name and PIN), `welcome.you.pet` equals the last view, including `out` and `band` |
| FP-12 | `deleteMe` removes the pet with the profile (no pet data outside the profile JSON); `metric` rows hold only kind, number and stage id |
| FP-13 | Guard: two `flypet` messages closer than `FLY_MIN_GAP_S` (1 s × gap scale) → the second replies `why: 'slow'` and changes nothing |
| FP-14 | `parseNeuroBus` accepts `neuroFly`, `neuroFlyAct`, `neuroFlyState` with valid fields and returns `null` for bad stage ids or non-object `pet` |
| FP-15 | Every new science line in `little.ts` lists claim ids that exist in `science/claims.json` (extend `tests/neuro/little.test.ts`) |
| FP-16 | Lab page unit test (fake clock): in stage `drive` with no taps the fly's walk drive stays 0 for 30 s of model time; one ▲ tap gives P9 drive for 1 s, then 0 |

### Acceptance criteria: client must show (Playwright where possible, else the Saturday checklist)
| id | Check |
|---|---|
| FC-01 | Fly School shows 3 medallions; exactly one pulses; a finished one stays filled after a page reload (state comes from the game tab; without a game tab, from `localStorage` and it syncs on link) |
| FC-02 | Stage 2: each wire tap lights that wire on the ribbon and the fly moves in that direction within 0.5 s; reaching the bead fills the medallion; no text is needed to finish (ux5-gate walk-through) |
| FC-03 | The ribbon steps light only from model events (a test stubs the frame data: no event → no light) |
| FC-04 | After stage 3 the hatch pulses; a tap plays the fly-out and the line "Your fly is ready. Go back to the game!" (spoken) |
| FC-05 | In the game tab the pet appears at the Institute door within 2 s of release and follows; after 5 s standing still it lands on the shoulder |
| FC-06 | The pet button (and the key) sends it home and calls it back; a second browser sees both changes |
| FC-07 | Level 2: the trick button appears; pressing it plays the Moonwalk on both browsers |
| FC-08 | `perf-slice` e2e stays inside the budget with 12 pets out (draw calls +2 at most) |
| FC-09 | Little path (U19): no off-origin link on any Fly School screen |

## 9. Data model sketch
New file `shared/flypet.ts` (rules shared by server, game tab, lab page and tests, like `shared/neuro.ts`). The name `fly` is taken (`{ t: 'fly' }` is the rocket flight) and `pet` means the Pet Drone, so everything here is `flypet` / `flyPet`.

```ts
export const FLY_STAGES = ['jump', 'drive', 'blue', 'sugar', 'danger', 'groom', 'brake'] as const;
export type FlyStage = (typeof FLY_STAGES)[number];
export const FLY_CORE: readonly FlyStage[] = ['jump', 'drive', 'blue']; // in order, needed for release
export const FLY_MVP_MAX_LEVEL = 2;
export const FLY_ACTS = ['stage', 'release', 'out', 'home', 'trick', 'band'] as const;
export type FlyWhy = 'order' | 'dup' | 'early' | 'level' | 'slow';

/** What the server keeps per player (persistent, inside the profile). */
export interface FlyPetState { stages: FlyStage[]; released: boolean; out: boolean; practice: number; band: number; ts: number[] /* last 20, dedupe */ }
/** What clients see. level is derived, never stored. */
export interface FlyPetView { stages: FlyStage[]; released: boolean; out: boolean; level: number; practice: number; band: number }
export function flyLevel(S: FlyPetState): number;
/** Pure: apply one act, mutate S, say what happened. now = ms. */
export function flyPetApply(S: FlyPetState, G: { at: number; trickAt: number }, m: { act: FlyAct; stage?: FlyStage; ts?: number; band?: number }, now: number, gapScale?: number)
  : { ok: boolean; why?: FlyWhy; up?: 'stage' | 'release' | 'level' };
export const packPet = (v: FlyPetView) => (v.released && v.out ? v.level + 8 * v.band : 0);
```

| Where | Change |
|---|---|
| `server/store.ts` `Profile` | `flyPet?: import('../shared/flypet').FlyPetState` (optional field in the profile JSON, like `neuro?` and `arcade?`; no schema migration; deleted with the profile by `deleteMe` and `forget`) |
| `server/world/flypet.ts` | `onFlyPet(p, m)`: guard, `flyPetApply`, reply, `metric`, `markDirty`, `sendYou`; attached in `server/room.ts` like `neuroMethods`. Session guard `p.flyGuard` in `server/world/common.ts` |
| `shared/schema.ts` | `z.object({ t: z.literal('flypet'), act: z.enum(FLY_ACTS), stage: z.enum(FLY_STAGES).optional(), ts: num(0, 1e15).optional(), band: int(0, 7).optional() }).strict()` |
| `shared/protocol.ts` ClientMsg | `{ t: 'flypet'; act: FlyAct; stage?: FlyStage; ts?: number; band?: number }` |
| `shared/protocol.ts` ServerMsg | to the sender: `{ t: 'flypet'; ok: boolean; act: FlyAct; why?: FlyWhy; up?: 'stage' \| 'release' \| 'level'; pet: FlyPetView }`; to the others: `{ t: 'flytrick'; id: number }` |
| `YouState` | `pet?: FlyPetView` (so `welcome` and reconnects carry it) |
| `PlayerSnap` | new optional 17th field `pet` = `packPet(view)` (appended like `species` and `hat`) |
| `shared/neuro.ts` `NeuroBus` | lab → game: `{ t: 'neuroFly'; stage: FlyStage; ts: number }`, `{ t: 'neuroFlyAct'; act: 'release' }`; game → lab: `{ t: 'neuroFlyState'; pet: FlyPetView; why?: FlyWhy }`; `neuroPong` gains `pet?: FlyPetView`. All validated in `parseNeuroBus` |
| `client/src/neuroBridge.ts` | forwards the three bus messages, as it does for `neuroAch` |
| `client/src/neuro/little.ts` / `littleView.tsx` | Fly School strip, stage `drive`, ribbon, hatch |
| `client/src/models.ts` or new `client/src/flyPet.ts` | instanced pet, follow / idle / startle / trick |

Trust and safety nets: the lab tab has no server connection, so the server cannot check that training really happened (same as today's `neuroAch`). That is acceptable because the pet has no economic value (FP-10). Kept nets: zod on every message, `server/guard.ts` rate limits plus the per-player gap, ts dedupe (two game tabs), no free text anywhere, nothing in logs but ids.
**Saved flies and weights:** the Fly School fly autosaves to one reserved local slot `neuro.save.pet` (same format as today's slots, about 330 KB, not counted in the 8 manual slots) and is loaded when Fly School opens. Weights stay in `localStorage`; the server stores only the discrete state above. On another computer the medallions are filled (server state) but the local memory is naive: Molly offers a quick practice lesson, which also counts as practice. Rule `neuro-saved-fly-memory` (paused like a photo) covers the pet.
**Telemetry** (server `metric`, numbers and ids only, 90-day retention): `fly_stage` (info = stage id, value 1), `fly_practice`, `fly_release`, `fly_level` (value = level), `fly_out` (toggles per session), `fly_trick`. Questions they answer: how many reach release in one sitting, which stage stalls, does the child come back next Saturday on their own (`fly_practice` on a later date), is the pet kept out.

## 10. Science claims table (for science-gate)
Existing ids are reused as they are. NEW rows need a registry entry before merge. Kid lines are spoken; sources appear only under the grown-ups fold.

| # | On-screen statement (EN) | Label | Registry id | Primary source |
|---|---|---|---|---|
| 1 | The shadow grew and the fly jumped! That was a reflex: no learning needed. | REAL | `neuro-giant-fiber-escape-reflex`, `neuro-loom-shadow-detectors` | von Reyn et al. 2014, Nat Neurosci 17:962 |
| 2 | Scientists can switch one kind of nerve cell on with light. | REAL | `neuro-optogenetics` | Klapoetke et al. 2014, Nat Methods 11:338 |
| 3 | These are real "walk" wires. Switch one on and the fly walks, turns or backs up. | REAL (neurons and their effect in real flies) | `neuro-walk-turn-backup-neurons` | Bidaye et al. 2014, Science 344:97 (MDN, backward); Bidaye et al. 2020, Neuron 108:469 (P9, forward); Rayshubskiy et al. 2025, eLife (DNa02, steering) |
| 4 | In our model the body moves from how fast these cells fire. | MODEL | `neuro-navigation-is-model`, `neuro-whole-brain-spiking-model` | Shiu et al. 2024, Nature 634:210 |
| 5 | One tap = one second of light. The fly rests until you tap. | GAME_RULE | NEW `flypet-wire-pad-rule` | — |
| 6 | Blue is a made-up smell. Tap NOW to give a treat! | FICTION + GAME_RULE | `neuro-made-up-smells`, `neuro-dopamine-buttons-coach` | real-lab pair: Tully & Quinn 1985 |
| 7 | A treat right now tells the fly: remember this! | REAL | `neuro-dopamine-teacher-signal`, `neuro-pam-reward-ppl1-punish` | Claridge-Chang et al. 2009, Cell 139:405; Liu et al. 2012, Nature 488:512 |
| 8 | Flies learn smells in the mushroom body. | REAL | `neuro-mushroom-body-learning-centre`, `neuro-mb-circuit-kc-mbon` | de Belle & Heisenberg 1994, Science 263:692; Aso et al. 2014, eLife 3:e04580 |
| 9 | The lines that were busy got weaker. That is a memory. | REAL with a MODEL rule (already `needs_human_review`) | `neuro-dopamine-weakens-kc-mbon`, `neuro-learning-rule-model` | Hige et al. 2015, Neuron 88:985 |
| 10 | Our model fly went to Blue n times out of 6. | MODEL result, REAL method | `neuro-tmaze-performance-index`, `neuro-learning-rule-model` | Tully & Quinn 1985, J Comp Physiol A 157:263 |
| 11 | 4 of 6 fills the medallion. | GAME_RULE | NEW `flypet-stage-threshold` (state the 1-in-3 chance under the fold) | binomial, as in the existing PI-spread entry |
| 12 | Practice again and the fly's "go to Blue" vote gets stronger. | MODEL | `neuro-learning-rule-model` | model output, `mushroom.ts` |
| 13 | Real flies remember longer when lessons are repeated with rests. | REAL | NEW `flypet-spaced-practice` | Tully, Preat, Boynton & Del Vecchio 1994, Cell 79:35 (already cited inside `neuro-saved-fly-memory`) |
| 14 | A real fruit fly is only 2 to 3 mm long and needs air with oxygen. So your fly's lessons ride in a small robot fly. | FICTION (justified by size and the 0 % O2 plaza air) with a REAL size | NEW `flypet-robot-body`; `neuro-arena-scale`, `plaza-sky-blue` | size: Pratt et al. 2024, Curr Biol; body plan: `neuro-fly-anatomy` |
| 15 | Out here the pet acts out what it learned. The brain model runs only in the lab. | GAME_RULE | NEW `flypet-field-rules` | — |
| 16 | Your fly keeps what it learned, like a photo. | GAME_RULE | `neuro-saved-fly-memory` | Why card WHY-04 |
| 17 | Level, tricks and colours are game rules. | GAME_RULE | NEW `flypet-levels` | — |
| later 4 | Flies taste with their feet and their proboscis; vinegar smell pulls them in. | REAL | `neuro-fact-taste-feet-proboscis`, `neuro-sugar-taste-mn9-feeding`, `neuro-vinegar-attraction-dm5` | Vosshall & Stocker 2007; Semmelhack & Wang 2009, Nature 459:218 |
| later 5 | Another dopamine group says "danger". | REAL; MODEL note | `neuro-pam-reward-ppl1-punish`, `neuro-ppl1-model-note` | Claridge-Chang et al. 2009 |
| later 6 | Air on the antennae makes the fly clean them. | REAL | `neuro-johnston-organ-puff`, `neuro-antennal-grooming-innate` | Kamikouchi et al. 2009, Nature 458:165; Hampel et al. 2015, eLife 4:e08758 |
| later 7 | A brake cell keeps smells apart. | REAL; MODEL numbers | `neuro-apl-sparse-code`, `neuro-apl-off-similar-smells` | Lin et al. 2014, Nat Neurosci 17:559 |
| later | The two tiny knobs behind the wings (halteres) help a fly keep its balance in flight. | REAL | NEW, **TO VERIFY** | Dickinson 1999, Phil Trans R Soc B 354:903 (title and pages TO VERIFY) |

Checks asked of science-gate: (a) row 3: P9 activation in real flies gives forward walking with a turn to the same side, and DNa02's causal role is weaker than the wording "switch on and it turns" may suggest: is the kid line fair? (b) row 9 keeps its open human-review flag; (c) row 14: is "robot body" the right fiction, see Q1; (d) the pet's anatomy on the field follows `neuro-fly-anatomy`.

## 11. Risks
| # | Risk | Mitigation |
|---|---|---|
| R1 | Children read the pet as a living fly with a mind, or think "a brain can be uploaded" | Row 14-15 lines, the "?" chip, the robot look, Molly's "this is a model" line stays |
| R2 | The pet turns into a Tamagotchi (guilt, checking in) | No needs, no decay, no notifications, no streak; safety-gate checks this list |
| R3 | Stage 2 is the only new mechanic and may not work for a 5-year-old (turn direction from the fly's point of view) | Buttons sit around the fly picture and rotate with it; Molly moves the bead after 90 s; ux5-gate walk-through before merge |
| R4 | Stage 3 depends on a stochastic model (mean PI +0.58; 4 of 6 is not guaranteed) | No fail state; a retry adds pairings; telemetry counts retries; if more than 2 retries are common, lower to 3 rounds + Molly coach on |
| R5 | Weights live in `localStorage`; a new browser has a "trained" pet with a naive lab fly | Quick practice lesson; said honestly on the "?" chip |
| R6 | Client-trusted progress can be faked | Accepted: zero economic value (FP-10); guards and dedupe stay |
| R7 | Two tabs, 33 MB lab download and a child: the pet appears only in the other tab | Existing "Go back to the game!" line; pet appears at the Institute door when the game tab gets focus |
| R8 | MVP is large for one session (new stage + ribbon + server + pet) | Cut order if short: brain map and body outline → band colours → Startle. Never cut: FP-01…FP-13, release, follow |

## 12. Out of scope
Stages 4-7 and levels 3-4 (next sessions); the brain model running on the field; the pet as a world sensor or quest helper; pet names typed by players; trading, gifting or selling pets; pet combat or coin pickup; exhibition wall and reactions; NeuroMechFly body; touch input; any LLM in front of the child.

## 13. Decisions taken in this spec (reversible; producer logs them in `docs/ops/DECISIONS.md`)
1. Fly School pays no stars or coins; existing Neuro Lab awards stay as they are.
2. Message and field names `flypet` / `flyPet`; pet shown through a 17th `PlayerSnap` field; pet motion is client-side.
3. The server replies to every `flypet` message (deterministic tests).
4. No pet name in the MVP; no free text ever.
5. Stage threshold 4 of 6; level 2 = one practice lesson; trick gap 3 s; message gap 1 s.
6. Weights stay local; the server stores only discrete state.

## 14. Вопросы Артуру (варианты + рекомендация)

> **Решено 2026-12-18 (Артур):** Q1 = A (робот-муха), Q2 = A (провода в MVP), Q3 = A (без звёзд), Q4 = A (без имени). Q5 открыт для Льва.
- **Q1. Что такое питомец на поле?** A) маленький робот-муха, который несёт то, чему научилась муха в лабе (рекомендую: честно про масштаб 2-3 мм и воздух без кислорода, проходит science-gate); B) живая муха в герметичном шарике (больше фантастики, сложнее обосновать размер); C) просто большая муха без объяснений (science-gate, скорее всего, наложит вето). Позже: Лев может поменять лор.
- **Q2. Новая механика «провода» (этап 2) входит в MVP?** A) да (рекомендую: это и есть «больше управления мухой»); B) нет, MVP = три готовые карточки `jump` / `eat` / `teach` (быстрее и надёжнее, но нового управления нет). Позже: вернуться после субботы.
- **Q3. Звёзды за Fly School.** A) не платим, награда = сам питомец (рекомендую, по J0); B) платим как за обычные опыты. Позже: A/B на двух субботах.
- **Q4. Имя питомца.** A) без имени в MVP (рекомендую); B) выбор из готового списка картинок-имён; свободный ввод не предлагаю (данные детей, модерация).
- **Q5. Сценарий Льва.** Этапы 4-7 и трюки открыты для его идей: спросить его в субботу, что муха должна уметь на поле.
