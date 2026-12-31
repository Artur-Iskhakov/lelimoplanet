# 🪱 Worm Lab (J2): the real wiring of C. elegans

Status: slice 1 built 2026-12-29; smell school and "Fly or worm?" (section 7) built 2026-12-30. Page: `/wormlab.html`, opened from the Neuro Lab page of the Molly Institute.

## 1. Why
The fly brain has about 140,000 cells: a child can watch it but not hold it in the head. *C. elegans* has 302, every one has a
name, and its touch circuit is small enough to see whole. So the worm can teach what the fly cannot: **a wire, a switch and
an experiment** (say what will happen, look, explain).

## 2. What a child does (any order, nothing is locked, nothing can be failed)
| Activity | Doing | Done when | Molly Stars |
|---|---|---|---|
| Touch | touch the front, touch the back; the signal runs along the wires and the worm answers | two different answers seen | no |
| Laser | switch one of 4 cell groups off, **say what the touch will do**, then touch | 3 different tries; a wrong guess counts the same | kind `wormlaser` |
| Detective | a mystery worm has one group off; touch both ends, read the clues, name the group | 2 solved; a wrong pick costs nothing | kind `wormcase` |
| Nerve map | tap the dots, meet cells by name and see their strongest partners | 5 cells | no |

Stars follow the Neuro Lab rules in `shared/neuro.ts` (first time +3, repeats only after the 🧠 research, daily cap).
Medals are kept in this browser (`worm.medals`) and removed by "Delete my player".

## 3. What is real, what is a model
- **REAL:** who is connected to whom: 279 cells, 6,394 chemical contacts, 890 gap junctions (Varshney et al. 2011, CC BY).
- **MODEL:** cell shapes (OpenWorm atlas), the signs and strengths of the contacts, the movement. One graded equation per cell, no spikes (`client/src/worm/brain.ts`).
- **GAME_RULE:** tries, mysteries, medals, stars; the laser only touches a computer worm.
- Data NOT used: Cook et al. 2019 and Witvliet et al. 2021 (no explicit licence found on the tables).

Claims: `worm-*` in `science/claims.json`.

## 4. The check against real experiments
The strengths are tuned to the table below (a fit, not a prediction). The rows live in `CHALFIE` (`client/src/worm/text.ts`), are shown to grown-ups
on the page and are tested in `tests/worm/chalfie.test.ts` (Chalfie et al. 1985, J Neurosci 5:956-964). 9 of 12 rows match.

Known mismatches, kept visible on purpose:
- **AVD off:** our worm only stops at a front touch; a real adult still answers, then soon stops answering.
- **ALM off:** our worm still backs up strongly; the real one answers only weakly.
- **AVM off:** our worm does not answer at the front; a real one does (ALM is enough).

The game never asks about these single cells: its four groups are the ones where the model and the real worm agree.

## 5. Technical
- Separate page: no server connection, about 45 KB of worm data (gzip), works on weak machines (`?quality=low`). Fibres, dots and skin bend in the vertex shader from one pose texture.
- `tools/worm/build_data.py` rebuilds `client/public/worm/worm.json` from the PyPI packages `cect` 0.3.5 and `c302` 0.12.1.
- Stars go to the game tab over the existing `leo-neuro` BroadcastChannel. New kinds: `GAME_VERSION` 42.
- `brain.ts`, `body.ts`, `game.ts` are pure and unit-tested; `tests/e2e/wormlab.spec.ts` plays all four activities by clicks.

## 6. Later (not built)
- Habituation: the real worm gets used to repeated touches; the lab worm does not. Planned for the terrarium (section 8).

## 7. Part 2: smell school and "Fly or worm?" (2026-12-30)
Goal: the child sees that 302 cells are enough to **learn**, finds out which parts are needed for it, and compares two animals.

| Activity | Doing | Done when | Molly Stars |
|---|---|---|---|
| Smell school | 20 small worms choose between a purple and a green food → they taste the purple one and feel ill → **say where most will go** → look. Then new worms: switch off Nose, Teacher or Link, let these worms choose first, and give the same lesson | 2 lessons, the second with a part off; a wrong guess counts the same | kind `wormsmell` |
| Fly or worm? | 4 questions, pick fly / both / worm: who jumps from a shadow, who has fewer nerve cells, who remembers a bad smell, who can sleep | all 4 answered, right or wrong | no |

**Real:** which cells are needed and what goes missing without them (Zhang, Lu & Bargmann 2005; Ha et al. 2010). The contacts ADF→RIA (31) and RIA→head-turning SMD (69) are on the Varshney map.
**Model (`client/src/worm/smell.ts`):** one number for "likes the smell", 3 in 4 before and 1 in 4 after a lesson; the lesson counts only if the route Teacher → Link → head turn is whole. The numbers are ours and clearer than in real worms; the page says so.

| Off | Real worm (Ha et al. 2010) | Our model |
|---|---|---|
| nothing | prefers PA14 a little; after training no longer | 15 of 20, then 5 of 20 (±1) |
| Nose (AWB + AWC) | AWB off: no preference, no learning; AWC off: similar but weaker. Both off together is our model | half and half, always |
| Teacher (ADF) | no learning; preference somewhat weaker | no learning; preference whole |
| Link (RIA) | preference kept, no learning | the same |

**Fly or worm:** the smell question runs two live models: the fly's learning centre (`client/src/neuro/mushroom.ts` on `neuro/mb.json`, loaded only when the activity opens) and the worm's smell route. The other three are drawings of known facts. A touch round was left out: our fly has no gentle body-touch reflex to compare with.

Acceptance: `tests/worm/smell.test.ts` (every row above for 39 seeds, both models learn), `tests/e2e/wormlab.spec.ts` (all six by clicks, axe, 5 screen sizes, EN and RU). `GAME_VERSION` 44 (new star kind).
Out of scope: long memory over days, odour gradients, real chemotaxis (pirouettes).

## 8. Part 3: the Worm Terrarium at the base (2026-12-30)
A building with a little experiment with computer worms: **do animals get used to things?** It belongs to the game world, so it has its own pull request and goes live after the playtest of 2 January.

- **Building** `terrarium` (last in `MODULES`, key `/`): 30 coins, 40 HP, no power, no coins, no readiness points. It opens with the free research "How a Fly Learns".
- **What a child does:** press E = tap the glass. The worms crawl backwards. Tap again and again: they go back less and less. Leave them for about a minute: they answer again. One short line tells what happened. Nothing is paid, nothing can go wrong, nobody has to feed anything.
- **Real:** worms back up from a tap; the answer gets smaller with many taps; a rest brings it back (Rankin, Beck & Chiba 1990; review Bozorgmehr et al. 2013).
- **Ours:** the numbers in `Habit` (`client/src/terrarium.ts`), backing up exactly along their track, five worms, the size (much bigger than real, said on the building and its card).
- **Kind to animals:** the text says "computer worms" and "with real pets: look, don't tap".
- **Technical:** the dish is instanced like every building; the worms of the 4 nearest dishes are one more draw call and are drawn within 26 m only. The taps live in the browser of the player: no message to the server, other players do not see them.

Acceptance: the tests in `tests/shared/terrarium.test.ts` and `tests/e2e/terrarium.spec.ts`.
