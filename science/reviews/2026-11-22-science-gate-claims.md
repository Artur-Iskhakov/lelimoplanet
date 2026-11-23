# Science-gate review — `science/claims.json` v1 (task 4.2, 2026-11-22)

Copied by the main session from the science-gate agent's verdict (gate agents cannot write files).

## 1. Verdict
**PASS WITH FIXES, no veto.** No on-screen statement is harmful or wrong at its core. The registry has one reversed science statement (dopamine timing), two wrong "RU parity OK" notes and a few unsupported or wrong-attribution numbers; six more on-screen texts must change. The registry PASSES after task 4.3 applies the FIX column. Code text fixes from 2026-11-30 (build frozen).

Method: WebSearch worked; WebFetch reached only github.com. Not reachable from the session: nature.com, link.springer.com, pmc.ncbi.nlm.nih.gov, pubmed.ncbi.nlm.nih.gov, biorxiv.org, elifesciences.org, zenodo.org, eprints.whiterose.ac.uk. Repo data read directly: `client/public/neuro/neurons.json` has `"N":138639`; `mb.json` lists 53 glomeruli.

## 2. Per-claim changes required (OK entries omitted)
| id | verdict | evidence | required change |
|---|---|---|---|
| neuro-flywire-real-brain | FIX | Dorkenwald 2024 Nature 634:124: ~5×10^7 synapses, 139,255 neurons, one adult female | "RU parity OK" is wrong: RU `creditsIntro` says «живой мушки»; tissue was fixed. Mark RU MISMATCH (E1). |
| neuro-flywire-neuron-count | FIX | Paper 139,255; repo `neurons.json` N=138639 from Shiu repo v783 `Completeness_783.csv` (ATTRIBUTION.md) | Source = data release (Shiu repo commit 91bdd1e, `Completeness_783.csv`; FlyWire Zenodo 10676866), paper number as context. Add lesson lines (E3) to `where`. Human review: yes. |
| neuro-flywire-connection-count | FIX | 15,091,983 = edge count of shipped file. FlyWire papers count a connection as a neuron pair with ≥5 synapses (≈3 M, estimate from connection probability 0.000161) | Source = data file. Definition: "pair of neurons joined by ≥1 synapse in Shiu v783 file"; note FlyWire's ≥5-synapse count is much smaller (≈3 M, estimate). Human review: yes. |
| neuro-fact-50m-synapses-hundreds-of-people | OK (text FIX) | Abstract 5×10^7 | Apply bridge sentence (fix 6); then human review false. |
| neuro-fact-giant-fiber-fastest | FIX | GF axon ~7–8 µm, among largest (eNeuro 2019); no source says "THE fastest"; von Reyn 2014: GF short-mode takeoffs ~8 ms faster | Text fix 4; keep human review. |
| neuro-dopamine-weakens-kc-mbon | FIX (minor) | Hige 2015 Neuron 88:985: odour-specific, timing-dependent, per compartment (several) | "in one compartment" → "in several compartments, mainly with punishment-type dopamine". Add Owald 2015 Neuron or Cohn 2015 Cell for reward side after checking. |
| neuro-water-taste | OK (RU FIX) | Cameron 2010 Nature 465:91 (ppk28) | Keep RU mismatch note until fixed; human review false. |
| neuro-walk-turn-backup-neurons | FIX | DNa02 version of record: Rayshubskiy et al. 2025 eLife, doi 10.7554/eLife.102230 | Replace 2020 bioRxiv citation. |
| neuro-neurotransmitter-predictions | FIX (text) | Eckstein 2024 Cell 187:2574: predictions, 87% per synapse / 94% per neuron | `inspNT` label "(predicted)" (E6); add to `where`. |
| neuro-apl-off-thousands-kc | WRONG on screen | 0.16 × 5,177 ≈ 828 vs 258 with APL on | Text fix 1; entry stays MODEL. |
| neuro-tmaze-achievement-pi | FIX | 6 trials: PI ≥ 0.5 = ≥5 of 6, ~11% by chance; for "avoid" PI is negative, sign shown wrong | Text fix 3. |
| neuro-conditioning-timing | FIX — registry wording WRONG (order reversed) | Handler 2019 Cell 178:60; Tanimoto 2004 Nature 430:983; Tully & Quinn 1985; `docs/FLY_MODE.md` | Simplification → "Real flies: dopamine that comes while the smell is on writes the memory. Dopamine that comes BEFORE the smell can write the opposite memory (Tanimoto 2004, Handler 2019). Dopamine long after the smell writes little. 'Nothing was learned' is our model." |
| neuro-banana-odour-profile | FIX | No primary source for banana / 4 glomeruli / attraction; isoamyl acetate attracts but repels at some doses; Or22a = DM2 confirmed | Keep MODEL; source Hallem & Carlson 2006 (receptors only); state "glomerulus list and +0.2 are guesses"; credits line (fix 9). Human review: yes. |
| neuro-glomeruli-53-detectors | FIX | `mb.json` 53 incl. VM6l/m/v (VM6 split, Task et al. 2022); Schlegel 2021: 51 olfactory + 7 thermo/hygro with VM6 as one | Text "about 50" (fix 2); registry explains why 53. |
| neuro-made-up-smells | OK (text FIX) | FICTION justification meets ART_DIRECTION §4 | Credits fix 5; then human review false. |
| neuro-optogenetics | FIX | Klapoetke 2014 Nat Methods 11:338 | EN `opto.why.orn`/`opto.why.pn` "go to the learning centre only" is biologically false (PNs also go to lateral horn; ORNs end in antennal lobe). Text fix E2. Optional source for silencing. |
| neuro-arena-scale | FIX (minor) | Animal Diversity Web is secondary | Human to supply a primary source for body length; human review true. |
| neuro-neuromechfly-future-body | FIX | Wang-Chen 2024 Nat Methods 21:2353, doi 10.1038/s41592-024-02497-y | Paper REAL; "is the plan" is a roadmap promise → split as GAME_RULE or remove (fix 8). |
| learn-neuro-mb-cell-counts | FIX | Not confirmable (full texts blocked); KC ≈ 2× hemibrain fits 5,177; PPL1 12/side, some reach MB, fits 16 | Split: counts = REAL (source v783 annotation / `mb.json`); 258 active = MODEL. Keep human review. |
| learn-neuro-tully-quinn-invented-tmaze | FIX | Built on Quinn, Harris & Benzer 1974 | Text fix 10. |
| learn-neuro-reflex-vs-learned | FIX | Shiu 2024: sugar → proboscis motor neurons via a chain of relay neurons | Text E4. |

Other entries: OK (neuro-fact-140k-neurons-poppy-seed, -7000-slices, -human-86-billion, mushroom-body-learning-centre, dopamine-teacher-signal, one-trial-learning, taste-feet-proboscis, mb-circuit-kc-mbon, pam-reward-ppl1-punish, sugar-is-reward, sugar-taste-mn9-feeding, bitter-taste, loom-shadow-detectors (raster label fix 11, optional E5), giant-fiber-escape-reflex (RU label), johnston-organ-puff, antennal-grooming-innate, navigation-is-model, whole-brain-spiking-model, learning-rule-model, ppl1-model-note, apl-sparse-code (RU "about"), apl-off-similar-smells, tmaze-performance-index, vinegar-attraction-dm5 (EN "Another"), geosmin-aversion, co2-aversion, innate-valence-model, opto-cell-limit, dopamine-buttons-coach, achievements-stars, brain-region-legend (optional E5), learn-neuro-halving-and-trace-model, learn-neuro-pi-chance-wobble, learn-neuro-flyhash).

## 3. Final on-screen text fixes (apply in code from 2026-11-30)
1. `viz.aplOff` — EN: "APL is off: in our model about 3 times more Kenyon cells now fire for each smell. Scientists saw this kind of change in 2014. Similar smells like Blue and Teal get mixed up." RU: «APL выключен: в нашей модели на каждый запах вспыхивает примерно в 3 раза больше клеток Кеньона. Похожее учёные видели в опыте 2014 года. Похожие запахи, Синий и Бирюзовый, путаются.» (No "~800": the panel shows the live number.)
2. `viz.place.odor` — EN: "A smell: {odor}. The fly smells it with about 50 kinds of smell detectors." RU: «Запах: {odor}. Мушка чует его примерно 50 видами датчиков запаха.»
3. `NEURO_LABEL.tmaze` — EN: "🧭 T-maze: the fly mostly chose as trained" RU: «🧭 Т-лабиринт: мушка чаще выбирала, как её учили» (threshold target × PI ≥ 0.5 stays in the registry only).
4. `FACTS[6]` — EN: "The Giant Fiber is one of the thickest, fastest wires in the fly. Once it fires, the jump starts in a few thousandths of a second." RU: «Гигантское волокно — один из самых толстых и быстрых проводов мушки. Когда оно срабатывает, прыжок начинается за несколько тысячных секунды.»
5. `CREDITS[7]` — EN: "Blue, Orange and Teal are made-up training smells." RU: «Синий, Оранжевый и Бирюзовый — выдуманные запахи для тренировки.»
6. `FACTS[2]` — EN: "Hundreds of people, and AI, worked for years to trace the 50 million synapses in this brain. Two neurons are often joined by many synapses, so that makes about 15 million connections." RU: «Сотни людей вместе с ИИ годами прослеживали 50 миллионов синапсов этого мозга. Два нейрона часто соединены многими синапсами, поэтому связей получается около 15 миллионов.»
7. 138,639 stays on loading screen and brain panel. Lesson (E3): `LESSON[0].realLife` EN: "Scientists mapped about 139,000 neurons of one fly brain (FlyWire, 2024). Our lab loads 138,639 of them. In the 🪰 Neuro Lab you can switch APL off and watch smells blur together." `LESSON[0].concept` start: "A fruit fly has a tiny brain with about 140,000 nerve cells (neurons)."
8. `CREDITS[8]` — product choice (Artur): "NeuroMechFly v2 (Wang-Chen et al. 2024): a physics fly body. Not in this lab yet." or remove.
9. Banana credits — EN: "Banana: an approximate model of a fruity smell." RU: «Банан: примерная модель фруктового запаха.»
10. `LESSON[1].realLife` — EN: "Tully & Quinn (1985) made the T-maze smell test for many flies at once. Labs still use it and score memory with PI today. In the 🪰 Neuro Lab your own fly gets a PI."
11. Raster label — EN "Shadow (LC4, LPLC2)"; RU «Тень (LC4, LPLC2)».
12. PPL1 / MB counts — registry only, no on-screen change.

RU parity:
- `viz.place.water` RU: «Капля воды. Мушки пьют, когда хотят пить.»
- `opto.why.pn` — EN: "In our model, smell projection neurons act only in the learning centre. In the whole-brain spiking model they set off a runaway loop." RU: «В нашей модели проекционные нейроны запаха работают только в центре обучения. В модели всего мозга они запускают „разгон“.»
- `CREDITS[*].who` — translate the explanation sentences for RU; author names stay Latin.
- `aplExplainOn` RU «…загораются только около 5 из 100.»; `viz.aplOn` RU «…загораются только около 5 клеток из 100.»
- `NEURO_LABEL.reflex` RU «⚡ Рефлекс: побег через гигантское волокно»
- Use «мушка» everywhere (goal blurbs, `NEURO_LABEL.tmaze`, achievements).
- `odor.vinegarTooStrong` EN: "Too much vinegar! Another glomerulus (DM5) switches on and the fly backs off. Scientists found this in 2009."

New fixes:
- E1 RU `creditsIntro`: «из скана мозга живой мушки» → «из скана мозга настоящей мушки».
- E2 EN `opto.why.orn`: "In our model, smell cells act only in the learning centre: switching them on is a pretend smell for that glomerulus." RU: «В нашей модели клетки запаха работают только в центре обучения: включить их — это „понарошку“ запах для этого клубочка.»
- E3 see fix 7.
- E4 `REFLEX[1].why`: "Sugar-taste cells drive the feeding motor neurons through a short chain of neurons — no training needed."
- E5 (optional) `viz.place.threat` "…The shadow detectors behind the eyes see it." / «…детекторы тени за глазами»; `regOptic` "Seeing brain (optic lobes)" / «Зрительный мозг (зрительные доли)».
- E6 `inspNT`: "Message chemical (predicted)" / «Химический сигнал (предсказан)».

## 4. Before Saturday (no freeze break needed; Artur can explain out loud)
- APL off: text says "thousands", panel shows ~830 — panel is right.
- T-maze toast "the fly learned" after 5 of 6, ~1 in 9 by luck.
- RU credits say the brain was "living".
- Optogenetics on smell cells: "learning centre only" is our model's limit, not biology.
- Framing (R3, Artur decides, public wording): subtitle "a model of a real fruit-fly brain"; welcome "This is a model of a real fly brain."; RU «модель настоящего мозга мушки». Recommendation: accept.

## 5. For a human scientist (R3)
1. 138,639 vs 139,255 (616 missing: filter, version, proofreading).
2. What the 15,091,983 connections are (synapse threshold in v783 file) vs FlyWire ≥5-synapse count.
3. v783 counts vs FlyWire Codex: KC 5,177; MBON 96; PAM 307; PPL1 16 (MB-projecting only?); APL 2; PN 685; 53 glomeruli.
4. Lin et al. 2014 Results: real KC response fraction APL on vs loop blocked vs model 5% → 16%.
5. Hige 2015 scope; same depression rule for reward fair? (Owald 2015, Cohn 2015).
6. MBON valence from dopamine input (40 / 37 / 19) vs Aso 2014b.
7. PPL1 "runaway": Shiu model property or bug in our FLY67 port?
8. Giant Fiber "one of the fastest"; ms from GF spike to takeoff (Tanouye & Wyman 1980; von Reyn 2014).
9. Primary sources for banana profile/attraction and fly body length.
10. Tully & Quinn 1985 protocol details (one trial, 12 shocks / 60 s).
11. Spot-check standard citations not re-checked.
