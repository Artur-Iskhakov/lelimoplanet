# Worm Lab (J2) slice 1: gate reviews, 2026-12-29

| Gate | Verdict | What changed because of it |
|---|---|---|
| science-gate | PASS WITH FIXES | "most of the laser experiments" (not all); the signal on screen is named as our model; `worm-switch-cells` and `worm-laser-method` made exact; the map is "pieced together from several worms"; AVA, AVB and AVB+PVC rows say what really happened; no "passes signals on" for CANL/CANR; a hair instead of sound-like arcs on the feelers |
| safety-gate | PASS WITH FIXES | "Never point a real laser at eyes, people or animals!"; "computer worm" in Detective and on the plaza card; Calm lights by default for little profiles; "Delete my player" also clears an open Worm Lab tab; the speaker button works when muted; "Switch all cells on" instead of "New worm" |
| code-reviewer | fix before merge | phone on its side under 761 px and 320x568 (now in the e2e sweep: 5 sizes, EN and RU); a second tap on the open activity no longer wipes progress; Neuro Lab ignores worm toasts |
| ux5-gate | CONDITIONAL PASS | the four answers are big pictures at the bottom in Laser and Detective; a sound and a new line at the moment of the touch; shorter lines; "crawls" has its own picture |

Not changed: dots on the nerve map stay small to look at, but a tap within 30 px picks the nearest one. The link counts stay numbers.

**Open for a person** (`needs_human_review` in `science/claims.json`): read Table III of Chalfie et al. 1985 in the printed paper for `worm-switch-cells`
(it was read through a text extractor), and confirm the ALM+AVM row for `worm-touch-cells` (stated in the review Bozorgmehr et al. 2013).

# Part 2 (smell school, "Fly or worm?"): gate reviews, 2026-12-30

| Gate | Verdict | What changed because of it |
|---|---|---|
| science-gate | PASS WITH FIXES | Nose off = "they like both foods the same" (sensing or learning is open in Ha et al.); no "almost all"; "not real size" on the page; no moon over the worm; sleep-like state, light sense and the weaker preference without ADF are told to grown-ups; exact training times; no unsourced midday rest |
| safety-gate | PASS WITH FIXES | "computer worms: nobody is hurt" at the tummy ache; "Feed the worms" button; softer lesson question; calm mode caps the glow of the smell card |
| code-reviewer | fix before merge | worms with a part switched off now choose before the lesson too (the old "Before" bar came from other worms), with tests; a plain answer when the fly model did not load |

**Open for a person:** `worm-smell-cells` (Ha et al. 2010 was read through a text extractor).

# Part 3 (Worm Terrarium): gate reviews, 2026-12-30

| Gate | Verdict | What changed because of it |
|---|---|---|
| science-gate | PASS WITH FIXES | the card says that real worms need a few minutes of rest; "adult" worms in the tap claim; backing up exactly along the track is named as ours |
| safety-gate | PASS WITH FIXES | "computer worms" and "with real pets: look, don't tap"; a broken dish says that the worms are safe |
| code-reviewer | request changes | the E prompt and the E action now use one rule (`dishHere`): a Gym, a ready ship or a closer building to reinforce or tune comes first; no fixed sleep in the e2e test |

ux5-gate was not run.
