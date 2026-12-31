# 🪰 Neuro Lab: build spec (v1)

Internal engineering spec for the "be a fly scientist" mode. The product and research doc for Artur is `FLY_MODE.md` in the Leo Planet project. **This file is the contract for everyone writing code.**

## 0. What we are building (one paragraph)
A new page, `/neurolab.html`, opened from a card in Dr. Molly's Lab. The player is a **scientist**, not the fly. A real fruit-fly brain, 138,639 neurons wired from the FlyWire v783 connectome, runs live in a Web Worker and drives a 3D fly in a 3D arena. The fly acts **on its own**. The player sets a **goal** (pick a card or type text), changes the world (food, smells, shadows, puffs of air), and can **give dopamine**: 🍬 reward through the PAM cluster, ⚡ punishment through the PPL1 cluster. The player watches the brain light up and the fly **learn**. Audience: Lev (IB grade 3, about 8–9) and Molly, plus adults. Everything must look **top quality** and be **scientifically honest**. Every number shown must come from the model, and anything not taken from the connectome carries a "MODEL" badge.

## 1. Architecture
```
main thread (neurolab page)                                    Web Worker (brain.worker.ts)
┌─────────────────────────────────────────────┐   sense 30Hz   ┌───────────────────────────────────────────┐
│ world.ts   arena, drops, odour plumes,      │ ─────────────▶ │ L1 engine.ts  whole-brain LIF (Shiu 2024)  │
│            shadow, puffs, fly body physics  │                │    138,639 neurons · 15.1M connections     │
│            sensors → SpikingSense + odor[]  │                │    taste→MN9, JO→aDN1, loom→Giant Fiber,   │
│ behaviour  motor Hz → body motion           │                │    P9 walk, DNa02 steer, MDN back          │
│ (in world) MB valence × odour gradient →    │                │ L2 mushroom.ts learning centre (rate model │
│            steer drive (DNa02 L/R)          │ ◀───────────── │    on REAL PN→KC→MBON wiring + DAN→MBON    │
│ experiments.ts goals, trials, scoring,      │   frame 30Hz   │    compartments, APL k-WTA, DA-gated LTD)  │
│            auto-coach (reward shaping)      │  spikes, motor │ PAM/PPL1 reinforcement also drives the     │
│ goals.ts   text → goal (keywords; Claude    │  MB state      │    real DAN neurons in L1 (visible spikes) │
│            via /api/fly-goal if enabled)    │                └───────────────────────────────────────────┘
│ brainView  138k point cloud + glow + MB map │
│ flyView    procedural 3D fly + arena        │
│ ui.tsx     Preact panels, charts, Molly     │
└─────────────────────────────────────────────┘
```
Why two layers, as measured on the real data (2026-11-21, `tools/neuro` probes):
- L1 (the Shiu LIF model) is validated for taste and mechanosensation: r = 0.9996 vs Brian2, according to FLY67. Sugar at 100 Hz → MN9 at about 50 Hz. 1 s of brain time takes about 47 ms in Node, so it runs about 21× faster than real time.
- **Smell breaks L1.** Driving just 5 DM1 ORNs at 20 Hz makes 551 of 685 PNs and 3,331 of 5,177 KCs fire, and two different odours share 3,360 of about 3,400 active KCs. The real fly has about 5% KCs active, kept sparse by APL. The run also slows to 0.3× real time. So **odours never go into L1.** They go into L2, which uses the same real wiring with a rate model and APL-style sparsening.
- The L2 prototype (`/home/claude/work/mbproto.mjs`, reference implementation) on the real wiring gives:
  - 258 of 5,177 KCs active per odour (5%), with an overlap of only 16 between two odours.
  - reward A ×3 → valence(A) = +9.4 and valence(B) = +0.5.
  - punish B ×3 → valence(B) = −5.9.
  - **APL off** → about 3,000 KCs active, overlap 2,558, and learning A also makes B attractive (+102 vs +125). The fly can't tell the odours apart, as in Lin et al. 2014.

## 2. Files and owners
| File | What | Owner |
|---|---|---|
| `client/src/neuro/types.ts` | shared contract (exists, change only with care) | lead |
| `client/src/neuro/engine.ts` | TypeScript port of FLY67 `engine.js` (MIT, keep the copyright header) | SIM |
| `client/src/neuro/neurons.ts` | port of FLY67 `neurons.js` (neuron table, selectors) | SIM |
| `client/src/neuro/loader.ts` | fetch with progress, split gzip, DecompressionStream | SIM |
| `client/src/neuro/circuits.ts` | sensor and motor neuron sets (FLY67 `circuits.js`) + DAN sets for reinforcement | SIM |
| `client/src/neuro/mushroom.ts` | L2 learning centre (pure TS, no DOM; runs in the worker and in Node tests) | SIM |
| `client/src/neuro/brain.worker.ts` | worker: owns L1 + L2, the protocol in `types.ts` | SIM |
| `tests/neuro/engine.test.ts`, `tests/neuro/mushroom.test.ts` | Node tests on the real data | SIM |
| `client/src/neuro/world.ts` | arena, objects, odour plumes, sensors, body kinematics, navigation glue | WORLD |
| `client/src/neuro/odors.ts` | the odour library (glomerular profiles, innate valence, colours, citations) | WORLD |
| `client/src/neuro/experiments.ts` | goal templates, trials, success metrics, auto-coach | WORLD |
| `client/src/neuro/goals.ts` | offline text → goal parser (EN + RU keywords) | WORLD |
| `server/flygoal.ts` + route in `server/server.ts` | optional Claude text→goal endpoint | WORLD |
| `tests/neuro/world.test.ts`, `tests/neuro/goals.test.ts`, `tests/server/flygoal.test.ts` | tests | WORLD |
| `client/neurolab.html`, `client/src/neuro/main.ts` | page boot, render loop, wiring | VIZ |
| `client/src/neuro/brainView.ts` | 3D brain: 138k glowing point cloud, spikes, MB highlight, inspector picking | VIZ |
| `client/src/neuro/flyView.ts` | 3D arena and procedural fly (may port FLY67 `arena3d.js`, MIT) | VIZ |
| `client/src/neuro/mbView.ts` | the "learning centre" circuit diagram (KC → MBON ← DAN), live weights | VIZ |
| `client/src/neuro/ui.tsx`, `charts.ts`, `i18n.ts`, `neuro.css` | panels, charts, Molly narration, EN/RU | VIZ |
| `vite.config.ts` (multi-page input), Lab card in `client/src/ui/app.tsx` | integration | lead |

Never edit another owner's files. Need a change in someone else's file? Write it down in your final report.

## 3. Data (already in `client/public/neuro/`, CC-BY 4.0)
- `connectome.json` + `connectome.bin.gz.part00/01`: CSR graph, FLY67 format (see `/home/claude/ext/fly67/data/README.md`). N = 138,639, E = 15,091,983.
- `neurons.bin.gz` + `neurons.json`: per neuron FlyWire root id, position (int16, 0.1 µm, centred), super class, side, NT, cell class, cell type, out/in degree.
- `mb.json`: the mushroom body circuit (see `MBData` in `types.ts`):
  - 53 glomeruli, 685 PN, 5,177 KC, 96 MBON, 323 DAN (307 PAM + 16 PPL1), 2 APL.
  - edges: glomerulus→PN 2,061; PN→KC 27,848; KC→MBON 62,261; DAN→MBON 1,990.
  - Built by `tools/neuro/build_mb.mjs`.
- Vite serves `client/public/neuro/*` at `/neuro/*`. The worker loads from `base = '/neuro/'`.

## 4. L1 whole-brain spiking engine (SIM)
- Port `engine.js`, `neurons.js`, `loader.js` and `circuits.js` from `/home/claude/ext/fly67/src/` to strict TypeScript. Keep the algorithm **identical**: the lazy exact integration and Brian2's conditional write. Keep the MIT header ("FLY67 © 2026 Ruben Gexhaw, MIT") plus a line saying it was ported to TS for Leo Planet.
- `circuits.ts`: SENSORS and MOTORS as in FLY67. Add `DAN_PAM` (cell types starting with `PAM`) and `DAN_PPL1` (types starting with `PPL1`). The worker drives PAM at `reinforce.pam × 120 Hz` so reward shows as real spikes in the brain view. **PPL1 is NOT driven into L1** (`L1_DRIVE_PPL1 = false`): driving it ignites the model's unstable olfactory loop. Punishment is learned in L2 from all 16 PPL1 cells, and the page shows PPL1 from `mb.da`.
- Worker loop: copy FLY67 `worker.js` timing (MessageChannel tick, 14 ms budget, no backlog > 150 ms). Post a `frame` every ≥ 30 ms. Speed control 0.25–2×.
- Sense → drive: SpikingSense Hz go to the matching neuron sets. Map `walkL/R` to DNp09 left/right and `steerL/R` to DNa02 left/right. Opto rules: `on` = Poisson at `hz` (default 150), `off` = silence.

## 5. L2 learning centre (SIM): `mushroom.ts`
Class `MushroomBody` built from `MBData`. Pure functions on typed arrays: allocate once, no garbage per step.
1. **Input**: `odor` Float32Array(G), glomerular activation 0..1.
2. **PN layer**: `p_j = Σ_g W_gj·a_g / Σ_g W_gj` (W = ORN→PN synapses). Then **divisive normalization** across PNs, `p ← p·(1+σ)/(σ + mean-ish total)`, as in the prototype (Olsen, Bhandawat & Wilson 2010).
3. **KC layer**: `x_k = Σ_j W_jk·p_j` (real PN→KC synapse counts). **APL on**: keep the top `sparsity = 5%` of all 5,177 KCs (k-winners-take-all = APL feedback inhibition; Lin et al. 2014, Papadopoulou et al. 2011). **APL off**: every KC with `x_k > ε` fires. KC output is binary 0/1 per step. The prototype uses a sort; use a cheaper selection (histogram or quickselect) since this runs every 10–30 ms.
4. **Eligibility trace** per KC: `e_k ← e_k·exp(−dt/τe) + y_k·(1−exp(−dt/τe))`, with τe = 1.5 s. Learning needs odour and dopamine close in time (Handler et al. 2019).
5. **Dopamine per compartment**: `da_m = Σ_d D_dm · r_d / max_m(...)`, with D = real DAN→MBON synapse counts and r_d = reinforce.pam for PAM DANs and reinforce.ppl1 for PPL1 DANs. Low-pass with τ = 0.3 s.
6. **Plasticity** (DA-gated long-term depression at KC→MBON; Hige et al. 2015, Cohn et al. 2015): for every KC→MBON edge, `M ← M − η·learnRate·e_k·da_m·dt·M`, clamped to [0.05, 1.5]. Forgetting: `M ← M + forget·(1 − M)·dt/60`. Tune η so that **3 pairings of 1 s each** at reinforce = 1 give a clear memory, similar to a real T-maze, where flies learn in one or a few trials (Tully & Quinn 1985).
7. **MBON output**: `y_m = 20·Σ_k W_km·M_km·y_k / Σ_k W_km`, the naive-weight-normalised drive. Also compute the naive `y0_m` with M = 1 (same loop).
8. **MBON valence from the wiring**: `v_m = (PPL1_in − PAM_in)/(PPL1_in + PAM_in)` from the DAN→MBON synapses; 0 if fewer than 10 synapses. Result at |v| > 0.3: 40 approach (+), 37 avoid (−), 19 weak or unclassified (17 have fewer than 10 DAN synapses). Reward (PAM) depresses avoid-MBONs → approach (valence-balance model; Aso et al. 2014b, Owald & Waddell 2015).
9. **Learned valence** `V = Σ_m v_m·(y_m − y0_m)`, scaled so the max is about 1 after strong training (report both raw and a squashed `tanh(V/scale)`). A naive fly gives V = 0 by construction.
10. `probe(odor)` returns V and the number of active KCs without changing traces or weights. Use it for memory tests and the learning curve.
11. API: `step(dtMs, odor, reinforce)`, `frame(): MBFrame`, `probe(odor)`, `set(settings)`, `resetMemory()`, `snapshotWeights()` / `loadWeights()` (Float32Array, for saving a trained fly in localStorage).

**Tests on the real data** (`tests/neuro/mushroom.test.ts`, load from `client/public/neuro/mb.json`):
- sparseness of a 4-glomerulus odour with APL on: 4–7% of KCs.
- two odours with disjoint glomeruli → KC overlap < 15% of active KCs.
- naive V(A) = 0 ± 1e-9.
- after 3 × 1 s of A + reward: V(A) > 0.5 (squashed), |V(B)| < 0.25·V(A).
- after punish B: V(B) < 0, and V(A) is still > 0.
- APL off: > 30% of KCs active, overlap > 60%, and after rewarding A, V(B) > 0.5·V(A) (generalisation).
- resetMemory → V(A) = 0.
- performance: 1,000 steps (10 ms each) in < 1.5 s in Node.

## 6. World, body and behaviour (WORLD): `world.ts`
- Units: millimetres and milliseconds. Arena: a circle of radius 24 mm (like FLY67), or a **T-maze** layout for conditioning tests (two arms with different odours). The fly is about 2.5 mm long and walks at roughly 0–15 mm/s (real *Drosophila* walks up to about 20 mm/s).
- Objects:
  - food drops: sugar, bitter or water, with amount.
  - odour sources: an odour id from `odors.ts` and a strength. The plume is Gaussian, `c = s·exp(−d²/2σ²)`, σ about 6 mm, plus slow noise. Concentrations add up.
  - shadow / looming threat, air puff and wind: copy the FLY67 semantics.
- Sensors per tick:
  - taste Hz when the head touches a drop (FLY67 values: sugar 110, bitter 160, water 150).
  - JO when puffed.
  - loom L/R from the threat bearing.
  - `odorL` and `odorR` glomerular vectors at the left and right antenna (antennae 0.3 mm apart, scaled up ×3 in the game so the gradient is usable). Mean → worker `odor`.
- Body from motor Hz: copy FLY67 `MOTOR_GAIN` and the update logic (feed, groom, Giant Fiber escape flight, P9 forward, DNa02 turn, MDN back). Drop the "six-seven" easter egg.
- **Navigation glue (badge MODEL)**, the part that turns MB output into a turn:
  - `drive = V_learned_squashed + Σ_odours innate_valence(odour)·share`
  - `steer = k·drive·(cR − cL)/(cR + cL + ε)`, positive = turn right.
  - Convert to DNa02 Poisson drive: `steerR = max(0, steer)·Hz_max` and `steerL = max(0, −steer)·Hz_max`. The turn **goes through the real DNa02 neurons** of L1.
  - Exploration: a slow random walk on P9 (base 70–90 Hz with Ornstein-Uhlenbeck noise), plus run-and-tumble: when the smell gets worse and drive > 0, raise the turn noise (klinotaxis).
  - Hunger: the fly is hungry (P9 higher, sugar drive full). After eating 3 s of sugar it is fed: P9 lower, MN9 less likely. Label MODEL.
- Innate valence lives in `odors.ts` and has the MODEL badge ("hard-wired lateral horn, not simulated"). Sources: Semmelhack & Wang 2009 (vinegar → DM1 + VA2 attraction, DM5 at high concentration → less attraction); Stensmyr et al. 2012 (geosmin → DA2, aversion); Suh et al. 2004 (CO₂ → V glomerulus, aversion).
- `odors.ts` library. Each entry has id, name EN/RU, emoji, colour, glomerulus profile, innate valence, source note:
  - `vinegar` 🍎: DM1 1, VA2 .8, DM2 .5, DM4 .5, VM2 .3, DP1m .3 (six glomeruli; attraction carried by DM1 + VA2; at high concentration DM5 joins and attraction drops — Semmelhack & Wang 2009); innate +0.3.
  - `geosmin` 🍄 (mould): DA2 1; innate −0.8.
  - `co2` 💨: V 1; innate −0.6.
  - `blue` 🔵 "Blue scent" (made-up training odour): DL5 1, VA5 .8, DC2 .6, VC3 .5; innate 0.
  - `orange` 🟠 "Orange scent" (made-up): DM6 1, VA6 .8, DL1 .6, VC1 .5; innate 0.
  - `banana` 🍌: DM2 .9, DM3 .7, VA2 .5, DM1 .3 (fruity esters, approximate); innate +0.2.
  - The training odours are honest "made-up mixtures": the label says so.

## 7. Experiments and goals (WORLD): `experiments.ts`, `goals.ts`
A **goal** = `{ kind, params, success(world, history) → 0..1, setup(world), coach?(world) → Reinforce }`. Templates (EN + RU names):
1. `findFood`: 🍬 "Find the sugar". Sugar drop with a vinegar plume. Innate + natural reward (eating sugar sends a reward pulse to PAM; real sugar activates PAM DANs, Liu et al. 2012, Huetteroth et al. 2015). Metric: time to food per trial. Learning curve over trials.
2. `conditionOdor`: 🔵 "Teach: Blue = treat" (classical conditioning, T-maze).
   - Phases: training (Blue on → reward pulses; Orange on → nothing; 3 rounds) → test (Blue in one arm, Orange in the other).
   - Metric: Performance Index `PI = (n_blue − n_orange)/n`, as in Tully & Quinn 1985.
   - Fly choices repeat over trials.
3. `avoidOdor`: 🟠 "Teach: Orange = danger" (punishment with PPL1). The metric is the negative PI.
4. `escape`: 🦅 "Escape the shadow". A looming shadow → Giant Fiber → takeoff. Metric: escape latency. Innate, no learning; the point is to show it is a reflex.
5. `groom`: 🧹 "Clean your antennae". Puff on JO → aDN1 → grooming. Innate.
6. `free`: 🌐 "Explore". No goal; the fly wanders and the player plays.
- **Auto-coach** ("Molly trains the fly", a toggle): during `conditionOdor`/`avoidOdor` training the coach delivers reinforcement by the protocol. During `findFood` it rewards approach (shaping: a reward pulse when the distance to the goal shrinks by > 3 mm while the goal odour is present). Manual mode: the player presses 🍬 / ⚡ (hold = continuous, tap = 1 s pulse).
- `goals.ts` offline parser, text (EN or RU) → `{ kind, odor?, reinforce? }`. Examples: "find sugar"/"найди сахар" → findFood; "learn that blue means food"/"научи: синий = еда" → conditionOdor(blue); "be afraid of orange"/"бойся оранжевого" → avoidOdor(orange); "run from the shadow" → escape; "clean yourself" → groom. Unknown text → `null` with a friendly hint listing the cards.
- **Claude endpoint** (optional): `POST /api/fly-goal {text}` →
  - 404 when `ANTHROPIC_API_KEY` is not set.
  - Otherwise: text ≤ 200 chars; rate limit 10/min per IP and 100/day total.
  - Calls the Messages API (model id from env `FLY_GOAL_MODEL`, default `claude-haiku-5-5`) with a fixed system prompt that may only answer JSON.
  - Validated by a zod schema: `{kind: enum, odor?: enum, explanation_en: string ≤ 200, explanation_ru: string ≤ 200}`.
  - Anything else → `{kind:null}`.
  - No conversation memory, no free text shown that has not passed the schema. The child never chats with the LLM.
  - Use `fetch` (no SDK dependency). 10 s timeout.
  - Tests mock fetch.

## 8. Visualisation and UI (VIZ). The bar is **top quality**
Layout on a 1440×900 MacBook screen, dark lab look matching the game's glass panels:
- **Left 58%: 3D arena** with the fly. Soft studio light, subtle floor grid, a scale bar ("5 mm"), odour plumes as coloured volumetric fog / particles, sugar drops as glossy beads, the threat as a dark disc, air puffs as streaks. Chase camera with orbit. Click the floor with the current tool to place things.
- **Right 42%: 3D brain**, 138,639 points.
  - One draw call, additive glow. Colour by region (optic lobes cool blue, central brain violet, SEZ teal, MB gold).
  - A spike flashes white-hot and decays over ~250 ms.
  - Slow auto-rotate; drag to orbit.
  - Highlight groups: hovering a legend item lights KCs, MBONs, DANs, MN9, Giant Fiber, DNa02 and so on.
  - Neuron inspector on click: type, class, NT, side, in/out degree, current rate, FlyWire id link `https://codex.flywire.ai/app/cell_details?root_id=…`.
  - Bloom (UnrealBloomPass, which three.js already ships).
- **Bottom strip**:
  - **Learning centre view** (`mbView`, the star of the show): a 2D/3D circuit.
    - Smell → PN (53 glomeruli as small dots) → KC layer (5,177 as a dense field; active ones glow) → MBON nodes (96, grouped into approach ↑ green and avoid ↓ red, by `v_m`) ← DAN nodes (PAM 🍬 gold / PPL1 ⚡ purple).
    - Synapse strength drawn as line thickness/brightness per MBON. When dopamine arrives, a golden or purple "wave" flows into the compartments and the KC→MBON lines that were active **fade**. The kids must *see* memory being written.
    - A balance meter "approach ⟷ avoid" (= V).
  - Motor bars: walk, turn L/R, feed (MN9), groom, escape (GF), back (MDN).
  - Scrolling spike raster for chosen groups.
- **Top bar**:
  - goal card picker + text box ("Tell the fly what to learn…");
  - dopamine buttons 🍬 REWARD / ⚡ PUNISH (hold);
  - auto-coach toggle; speed; pause; EN/RU; ⟲ reset memory.
- **Side drawer "Experiments"**:
  - toggle APL (with a Molly explanation);
  - learning rate; forgetting;
  - optogenetics (search a cell type, activate or silence it; FLY67 had 8,840 types);
  - a "save this trained fly" slot.
- **Learning curve chart**: trials on x; time-to-food or PI on y; a dashed line at chance.
- **Molly narration**: short captions bottom-left, tied to real events, EN/RU (written only: the browser voice was removed on 2026-12-31). Examples:
  - "⚡ Giant Fiber fired → jump! This is a reflex, no learning needed."
  - "🍬 Dopamine! The KC→MBON synapses that were active just got weaker. That is a memory being written."
  - "APL is off: 3,000 Kenyon cells fire for every smell, so Blue and Orange look the same to the fly."
- **Honesty badges**: small chips "REAL WIRING · FlyWire" vs "MODEL" on every panel/stat. Credits panel (ⓘ) with all sources and licences.
- Performance budget: 60 fps on a MacBook Air M2 at Medium. If frame time > 20 ms for 2 s, drop the point size/bloom. No per-frame allocations. Dispose GPU resources on exit.
- A loading screen with real progress (33 MB download, about 1 s decode) plus a "Did you know?" fact carousel.
- Entry: `/neurolab.html?lang=en|ru`. The Lab card opens it in a new tab (the game keeps running).

## 8b. Lessons learned during the build (2026-11-21)
- **Trace conditioning leak.** With 2 s gaps the control odour fell inside the KC eligibility trace of the dopamine window and was learned too (orange +0.65 vs blue +0.94). The protocol is now clean air 6 s → CS 4 s (DA at 2–3 s) → clean air 6 s → control 4 s. Result: blue +0.90, orange +0.12.
- **Review round (independent Opus review).** APL-off is now weaker inhibition (`APL_OFF_SPARSITY = 0.16`) plus a similar odour `teal`. Result: APL on gives V(teal)/V(blue) 0.41 and V(orange)/V(blue) 0.08; APL off gives 0.73 and 0.25. That matches Lin et al. 2014 (similar odours get confused, dissimilar ones do not). Optogenetics reaches L2 (per-DAN drive, KC/MBON/DAN masks). `optoPolicy` keeps olfactory cells, KCs, PNs, PPL1 and types with more than 300 cells out of L1, and the worker sends `overload` below 0.6× of the requested speed. The real L1 has a **right-turn bias**: DNa02 R ≈ 12 Hz vs L ≈ 3 Hz at equal P9 drive, so 25/32 naive choices went right; a MODEL course trim (τ = 10 s) fixes it, giving L/R 31/33. Kid flow: coach OFF for conditioning, a 2.5 s "NOW!" window, Molly helps after 2 misses, protocol 2 baseline + 3 rounds + 6 tests.
- **Validation.** `tests/neuro/brian2.test.ts` compares the TS engine with the authors' Brian2 model on v783 (r = 0.9991, MN9 55.1 vs 55.4 Hz). `tests/neuro/closedloop.test.ts` (run with `LEO_SLOW=1`) drives the real World with the real brain: final numbers after the review round: naive 16 seeds × 4 trials blue 31 / orange 33, left 31 / right 33; conditioned mean PI +0.58 (12 seeds, 0 wrong sign); avoid −0.39 (1 wrong sign); findFood 5/8.

## 9. Acceptance (the night's definition of done)
1. `npm run typecheck`, `npm run lint` and `npm test` are green, except the failure that existed before this work (`tests/server/arcade.test.ts`).
2. `npm run build` produces `dist/client/neurolab.html` and the worker bundle.
3. Node tests prove L1 sugar→MN9 (mean MN9 rate within ±15% of the FLY67 reference of about 68 Hz at 100 Hz sugar, 1 s, several trials) and all L2 tests in §5.
4. A Playwright smoke test opens `/neurolab.html`, waits for "ready", runs 5 s, and finds no console errors. Screenshot saved to `test-results/neurolab.png`.
5. No new runtime dependencies. If one becomes unavoidable, it must be MIT/Apache with >5k stars and is reported in TECH_STACK.md.
6. Attribution file `client/public/neuro/ATTRIBUTION.md` plus the in-app credits.
