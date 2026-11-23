# Neuro Lab framing text: "a model of a real fruit-fly brain"

Status: ready for a builder. Apply from 2026-11-30 (game code is frozen until then). One pass, one PR.
Decided by Artur 2026-11-23 (`docs/ops/DECISIONS.md`: framing accepted; `CREDITS[8]` removed). Registry: `science/claims.json` (`neuro-framing-model-of-real-brain`, `neuro-flywire-real-brain`, `neuro-source-schlegel-annotation`, `neuro-species-drosophila-melanogaster`, `neuro-whole-brain-spiking-model`).
Spec rules: U19 (`docs/specs/vertical-slice.md`): DOI links ONLY in the credits, the inspector and the "Why so?" grown-ups fold, marked "↗ leaves Leo Planet", `target="_blank" rel="noopener noreferrer"`. The little path and every other place get plain text, no `<a>`. VS-15/U19 test: in the little path there is no off-origin `a[href]` at all; in the full lab, outside links appear only in credits, inspector and the grown-ups fold.

## 1. Sources and DOIs (to cite by name)

| Short name in text | Full reference | DOI link (credits / inspector / fold only) |
|---|---|---|
| Dorkenwald et al. 2024, Nature | Dorkenwald S. et al. (FlyWire Consortium), Neuronal wiring diagram of an adult brain. Nature 634:124-138 | https://doi.org/10.1038/s41586-024-07558-y |
| Schlegel et al. 2024, Nature | Schlegel P. et al., Whole-brain annotation and multi-connectome cell typing of Drosophila. Nature 634:139-152 | https://doi.org/10.1038/s41586-024-07686-5 |
| Shiu et al. 2024, Nature | Shiu P.K. et al., A Drosophila computational brain model reveals sensorimotor processing. Nature 634:210-219 | https://doi.org/10.1038/s41586-024-07763-9 |
| species | Drosophila melanogaster (one adult female, per Dorkenwald 2024) | no link |

DOI check (2026-11-23, WebSearch on PubMed / PMC / Princeton / Cambridge records): all three confirmed as Nature vol. 634, issue 8032, published online 2 Oct 2024; pages 124-138, 139-152, 210-219. Dorkenwald DOI matched the PubMed record 39358518; Schlegel PMID 39358521 (PMC11446831); Shiu PMC11446845, and the IDEAS/RePEc record carries `10.1038_s41586-024-07763-9`. nature.com itself is not reachable from the agent session. re-verified by science-gate 2026-11-23 (PubMed 39358518 / 39358521, PMC11446845): OK. Re-verified by science-gate 2026-11-23 (PubMed 39358518 / 39358521, PMC11446845): OK.

Plain-text source line (reused below, key `sourceLine`):
- EN: `Wiring: FlyWire connectome v783 (Dorkenwald et al. 2024, Nature; Schlegel et al. 2024, Nature). Brain-signal model: Shiu et al. 2024, Nature. Fly: Drosophila melanogaster.`
- RU: `Схема: коннектом FlyWire v783 (Dorkenwald et al. 2024, Nature; Schlegel et al. 2024, Nature). Модель с импульсами: Shiu et al. 2024, Nature. Мушка: Drosophila melanogaster.`

Author names and journal stay in Latin letters in RU, as everywhere in the game.

## 2. String table

Legend: "—" = no change or no RU version exists (EN-only file). Keys marked NEW do not exist yet. "E1, E3, fix 5..." point to `science/reviews/2026-11-22-science-gate-claims.md` §3 and are applied in the same edit.

| # | file#key | current text | new text EN | new text RU |
|---|---|---|---|---|
| 1 | `client/src/neuro/i18n.ts#subtitle` | EN `a real fruit-fly brain` / RU `настоящий мозг мушки` | `a model of a real fruit-fly brain (Drosophila melanogaster)` | `модель настоящего мозга мушки (Drosophila melanogaster)` |
| 2 | `client/src/neuro/i18n.ts#loadTitle` | EN `Waking up a real fly brain` / RU `Будим настоящий мозг мушки` | `Waking up a model of a real fly brain` | `Будим модель настоящего мозга мушки` |
| 3 | `client/neurolab.html#load-title` (`<h1 id="load-title">`, static fallback before i18n runs) | `Waking up a real fly brain` | `Waking up a model of a real fly brain` | — (HTML is EN; i18n overwrites it in RU) |
| 4 | `client/neurolab.html` `<meta name="description">` | `A real fruit-fly brain, 138,639 neurons wired from the FlyWire connectome, learning live in your browser.` | `A model of a real fruit-fly brain (Drosophila melanogaster): 138,639 neurons wired from the FlyWire connectome (Dorkenwald et al. 2024, Nature), learning live in your browser.` | — |
| 5 | `client/neurolab.html` `<p class="nl-load-sub">` (loading screen, shown in the little path: plain text) | `FlyWire connectome v783 · 138,639 neurons · 15,091,983 connections` | `FlyWire connectome v783 (Dorkenwald et al. 2024, Nature; Schlegel et al. 2024, Nature) · 138,639 neurons · 15,091,983 connections` | — (HTML is EN) |
| 6 | `client/neurolab.html` NEW second `<p class="nl-load-sub">` right after #5 | — | `Brain-signal model: Shiu et al. 2024, Nature · Fly: Drosophila melanogaster` | — |
| 7 | `client/src/neuro/i18n.ts#NARR.viz.welcome` (EN block line ~289, RU block line ~347; Molly's first line, spoken + captioned) | EN `Hello! I am Professor Dr. Molly. This is a real fly brain. Pick a goal, or give the fly some dopamine!` / RU `Привет! Я профессор доктор Молли. Это настоящий мозг мушки. Выбери цель или дай мушке дофамин!` | `Hello! I am Professor Dr. Molly. This is a model of a real fly brain. Pick a goal, or give the fly some dopamine!` | `Привет! Я профессор доктор Молли. Это модель настоящего мозга мушки. Выбери цель или дай мушке дофамин!` |
| 8 | `client/src/neuro/i18n.ts#creditsIntro` (credits dialog; includes E1) | EN `The wiring is real: every neuron and synapse comes from a scan of a real fly brain. The learning rule, the body and the arena are models we built to match experiments.` / RU `Схема настоящая: каждый нейрон и синапс взяты из скана мозга живой мушки. Правило обучения, тело и арена — модели, которые мы сделали по опытам учёных.` | `This is a model of a real fruit-fly brain (Drosophila melanogaster). The wiring is real: every neuron and synapse comes from a scan of one real fly brain. The spikes, the learning rule, the body and the arena are models we built to match experiments.` | `Это модель настоящего мозга мушки (Drosophila melanogaster). Схема настоящая: каждый нейрон и синапс взяты из скана мозга настоящей мушки. Импульсы, правило обучения, тело и арена — модели, которые мы сделали по опытам учёных.` |
| 9 | `client/src/neuro/ui.tsx#CREDITS[0]` `.who` + NEW `links` (credits = DOI links allowed) | `FlyWire Consortium · Dorkenwald et al. 2024, Nature; Schlegel et al. 2024, Nature · FlyWire v783` (url `https://flywire.ai`) | `FlyWire Consortium · Dorkenwald et al. 2024, Nature 634:124 · Schlegel et al. 2024, Nature 634:139 · FlyWire v783 · Drosophila melanogaster` + `links: [{label:'Dorkenwald 2024', doi:'10.1038/s41586-024-07558-y'}, {label:'Schlegel 2024', doi:'10.1038/s41586-024-07686-5'}]` | `Консорциум FlyWire · Dorkenwald et al. 2024, Nature 634:124 · Schlegel et al. 2024, Nature 634:139 · FlyWire v783 · Drosophila melanogaster` (same links) |
| 10 | `client/src/neuro/ui.tsx#CREDITS[2]` `.who` + NEW `links` | `Shiu et al. 2024, Nature: a leaky integrate-and-fire model of the entire fly brain` | `Shiu et al. 2024, Nature 634:210: a leaky integrate-and-fire model of the entire fly brain, built on the FlyWire wiring` + `links: [{label:'Shiu 2024', doi:'10.1038/s41586-024-07763-9'}]` | `Shiu et al. 2024, Nature 634:210: модель всего мозга мушки на основе схемы FlyWire (нейрон «копит» сигнал и даёт импульс)` (same link) |
| 11 | `client/src/neuro/ui.tsx#CREDITS[8]` | `{ what: Future body / Будущее тело, who: 'NeuroMechFly v2 (Wang-Chen et al. 2024) is the plan for a physics fly body' }` | DELETE the whole entry (CREDITS[9] "Professor Dr. Molly, the game" becomes [8]) | DELETE |
| 12 | `client/src/neuro/ui.tsx#CREDITS[7]` `.who` (same array, science-gate fix 5) | `Semmelhack & Wang 2009 (vinegar) · Stensmyr et al. 2012 (geosmin) · Suh et al. 2004 (CO₂). Blue and Orange are made-up training smells.` | `Semmelhack & Wang 2009 (vinegar) · Stensmyr et al. 2012 (geosmin) · Suh et al. 2004 (CO₂). Blue, Orange and Teal are made-up training smells.` | `Semmelhack & Wang 2009 (уксус) · Stensmyr et al. 2012 (геосмин) · Suh et al. 2004 (CO₂). Синий, Оранжевый и Бирюзовый — выдуманные запахи для тренировки.` |
| 13 | `client/src/neuro/i18n.ts#sourceLine` NEW key; shown as small plain text under the Neuro Lab bar / brain panel footer in BOTH paths | — | (text in §1 EN) | (text in §1 RU) |
| 14 | `client/src/neuro/i18n.ts#inspSource` NEW key; one line at the bottom of the inspector next to `inspCodex` (DOI link allowed; full lab only — if the inspector is reachable in the little path, show the same text as plain text with no `<a>`) | — | `Data: FlyWire connectome v783 · Dorkenwald et al. 2024, Nature ↗ leaves Leo Planet` (link: `https://doi.org/10.1038/s41586-024-07558-y`) | `Данные: коннектом FlyWire v783 · Dorkenwald et al. 2024, Nature ↗ уходит из Leo Planet` (same link) |
| 15 | VS-15 "Why so?" grown-ups fold, NEW key `whyFramingGrownups` (links allowed, all three DOIs, "↗ leaves Leo Planet"; full lab only — if reachable in the little path, plain text with no `<a>`) | — | `This is a model of a real fruit-fly brain (Drosophila melanogaster). Real: the wiring of the brain of one adult female fly (Dorkenwald et al. 2024, Nature; Schlegel et al. 2024, Nature). Model: the spikes (Shiu et al. 2024, Nature), the learning rule, the body and the arena.` + 3 DOI links | `Это модель настоящего мозга мушки (Drosophila melanogaster). Настоящее: схема связей мозга одной взрослой самки (Dorkenwald et al. 2024, Nature; Schlegel et al. 2024, Nature). Модель: импульсы (Shiu et al. 2024, Nature), правило обучения, тело и арена.` + 3 DOI links |
| 16 | `client/src/ui/app.tsx#NeuroLabCard` text (plaza card, outside the lab: plain text, no link) and the JSDoc above it | `Be a brain scientist! A real fruit-fly brain — 138,639 neurons — lives here. Set the fly a goal, give it dopamine, and watch it learn.` | `Be a brain scientist! A model of a real fruit-fly brain (FlyWire connectome, Dorkenwald et al. 2024, Nature) — 138,639 neurons — lives here. Set the fly a goal, give it dopamine, and watch it learn.` | — (plaza is EN) |
| 17 | `client/src/ui/app.tsx` line ~135 lab special label | `🪰 Fly brain` | `🪰 Fly-brain model` | — |
| 18 | `shared/learning/labs.ts` lab `neuro` `.tagline` | `How do brains learn? Meet a real fly brain!` | `How do brains learn? Meet a model of a real fly brain!` | — |
| 19 | `shared/learning/neuro.ts#NEURO_TOPIC.blurb` | `Reflexes, memories and dopamine in a real fly brain.` | `Reflexes, memories and dopamine in a model of a real fly brain.` | — |
| 20 | `shared/learning/neuro.ts#LESSON[0].concept` (first sentence only; E3 / fix 7) | `A fruit fly has a tiny brain with 138,639 nerve cells (neurons).` | `A fruit fly has a tiny brain with about 140,000 nerve cells (neurons).` | — |
| 21 | `shared/learning/neuro.ts#LESSON[0].realLife` (fix 7 + names the source in plain text) | `Scientists mapped every one of the 138,639 neurons of a fly brain (FlyWire, 2024). In the 🪰 Neuro Lab you can switch APL off and watch smells blur together.` | `Scientists mapped about 139,000 neurons of one fly brain (FlyWire, Dorkenwald et al. 2024, Nature). Our lab loads 138,639 of them and runs a model on that wiring. In the 🪰 Neuro Lab you can switch APL off and watch smells blur together.` | — |
| 22 | `shared/learning/neuro.ts` calc-task step (line ~123) | `The real brain model gave 258 of 5,177 — the same!` | `The fly-brain model gave 258 of 5,177 — the same!` | — |
| 23 | `shared/learning/neuro.ts` calc-task step (line ~123) | `With APL on, the real model lights only about 258 (5%).` | `With APL on, the fly-brain model lights only about 258 (5%).` | — |

Total: 23 strings (rows 1-23; rows 1, 2, 7, 8, 9, 10, 12 also have an RU version; rows 13-15 are new keys; row 11 is a deletion; row 12 and rows 20, 21 are science-gate §3 fixes 5 and 7 / E3 merged into the same lines; row 8 includes E1).

## 3. Occurrences checked and deliberately left unchanged

These say "real" about something that really is real, so they are not framing errors:
- `i18n.ts#real` `Real wiring · FlyWire` / `Настоящая схема · FlyWire`, `realTip`: wiring is real. Keep.
- `i18n.ts#rasterTip` `Spikes of real neurons in the whole-brain model`, `motorModelTip`: say "model" already. Keep.
- `i18n.ts#FACTS[1]` `Scientists cut a real fly brain into 7,000 super-thin slices…` (EN + RU): true statement about the real scan. Keep. (FACTS[2] changes only through science-gate fix 6, see §4.)
- `neuro.ts` lines about "a real fly has 5,177 Kenyon cells" and "like a real fly" (`explore.ts`): comparisons with the animal. Keep.
- Code comments (`flyView.ts`, `world.ts`, `neuro.ts` header, `mbView.ts`, `mushroom.ts`): not shown to players.
- `client/src/main.ts`: no framing string found.
- Outside the game: `README.md` line 108, `GAME_DESIGN.md` line 170, `docs/NEURO_LAB_SPEC.md`, `CHANGELOG.md`, `CLAUDE.md` ("a real fruit-fly brain" in the product description): docs, not player text; the producer may align them. `promo/channel/STYLE.md` and `tools/channel-bot/src/compose.ts` already require the word «модель»; the new RU phrase «модель настоящего мозга мушки» passes that check.

## 4. Other approved fixes in the same files (not overlapping strings; apply in the same pass)

From `science/reviews/2026-11-22-science-gate-claims.md` §3, verbatim texts are there: fixes 1, 2, 3, 4, 6, 9, 10, 11; RU parity list; E2, E4, E5 (optional), E6; `odor.vinegarTooStrong`. The builder should apply them in the same PR; they are not repeated here to avoid two copies.

## 5. Credits and docs notes

- `CREDITS[*].who` is a plain string today. Row 9/10 need a small shape change: add `whoRu?: string` and `links?: {label: string; doi: string}[]`; render each link as `<a href={'https://doi.org/' + doi} target="_blank" rel="noopener noreferrer">{label} ↗ {leavesLeoPlanet}</a>` with a new i18n key `leavesLeoPlanet` (EN `leaves Leo Planet`, RU `уходит из Leo Planet`). The credits dialog is full-lab only (U19).
- Keep `url: 'https://flywire.ai'` on CREDITS[0].
- NeuroMechFly: after row 11 the game credits no longer mention it. The paper stays cited in `docs/FLY_MODE.md` (checked: line 210 `Wang-Chen S. et al. (2024) NeuroMechFly v2. Nature Methods 21:2353. github.com/NeLy-EPFL/flygym (Apache-2.0, v2.x since March 2026)`, plus lines 51, 53, 151, 197). Nothing to add. Registry: `neuro-neuromechfly-future-body` and `neuro-neuromechfly-roadmap-credit` are marked `"status": "retired"`.
- Tests: the VS-15 check "every `where` key exists in code" will fail for rows 13-15 (new keys) and the `where` paths in the new registry entries until the builder creates them (the checker does not exist yet; the retired entries have `where: []` and `"status": "retired"`, the checker must skip them). No test under `tests/` greps the old game strings (only `tests/channel-bot`, which is about channel posts).
