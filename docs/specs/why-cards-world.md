# "Why so?" cards: the world and the heroes (4 cards)

Status: draft 2026-11-23, for science-gate and ux5-gate. Facts follow `science/reviews/2026-11-23-science-gate-spec-drafts.md` exactly; no new numbers.
Rules (spec U14, U19): optional, opened only by the "?" chip, tap-only, never blocks the next step, no quiz. Picture + spoken kid line first. Label = icon + word + shape (🔬 real / 🧮 model / ✨ made-up; GAME_RULE shown with the made-up shape, word "game rule"). Sources only under the "for grown-ups" fold. In the little path: plain text, no links. Full lab: links only in the fold, marked "↗ leaves Leo Planet".
The kid line is also the spoken line (RU: same text spoken in RU mode). Text must be copied from `science/claims.json` once the registry carries these strings (science-card skill).

World lore decisions of 2026-11-23 (all A) are used here. Every card ends with: **Lev may change this lore** (spec note only, not on-screen text) (see each card). If Lev changes it, update the card and the registry entry together, and science-gate re-checks.

---

## WHY-01 — Why do the heroes wear suits?

- **id:** `why-suit-uv`
- **Where:** plaza, "?" chip on a hero standing outdoors (and on the suit in the hero picker). Never at the door by itself.
- **Picture:** a hero in a sealed suit, the sun with wavy rays hitting a lightly tinted UV-filter visor; the face still shows through clearly; a small ozone-layer-missing sky ring over the plaza.
- **Kid line EN (9 words):** "The air here has no oxygen. Suits give us air."
- **Kid line RU:** «Здесь в воздухе нет кислорода. Костюм даёт нам воздух.»
- **More (EN, 35 words):** "No oxygen means no ozone layer. So the sun's strong UV light reaches the ground and burns skin and eyes much faster than on Earth. Suits cover all skin and have lightly tinted UV-filter visors."
- **More (RU):** «Нет кислорода — нет и озонового слоя. Поэтому сильный ультрафиолет солнца доходит до земли и жжёт кожу и глаза гораздо быстрее, чем на Земле. Костюмы закрывают всю кожу, а стёкла шлемов слегка затемнены и не пропускают ультрафиолет.»
- **Label:** FICTION (✨ made-up). Justification, one line: the plaza air has 0 % O2 (mostly nitrogen); no O2 means no ozone (O3 forms from O2), so UV-B/UV-C reach the ground.
- **Grown-ups fold:**
  - Real part (REAL physics behind the story): ozone is made from oxygen; without O2 there is no ozone shield. Cockell et al. 2000, *Icarus* 146:343, "The ultraviolet environment of Mars: biological implications past, present, and future" (Mars surface DNA-weighted UV about 1000 times Earth; Mars has 0.006 bar CO2, our plaza is about 1 bar N2, so the plaza value is lower but still far above Earth's; not quantified) (a world with CO2 can hold trace ozone made from CO2, as on Mars; our plaza air has little CO2, so we show no ozone layer: simplification).
  - Why a whole-body seal: a frog breathes through its skin and in 0 % O2 oxygen would leave the blood outward (Feder & Burggren 1985); a bee breathes only through spiracles, small holes along the body (Harrison 2013; Bailey 1954) (insect tracheal plan: Harrison et al. 2013, Physiology 28:18, on locusts; honeybee spiracles: Bailey 1954, cited via J Exp Biol). About 1 bar, so gas-tight suits, no pressure suit.
  - Simplified: for humans, red panda and flamingo an O2 mask would be enough to breathe; the reason for the full suit is UV. This reason was decided 2026-11-23 (gate question 1, option A; Lev may change). Cold, dust and planetary protection were rejected as reasons.
- **Registry ids:** `hero-sealed-suit-outdoors` (FICTION), `plaza-sky-blue` (the sky colour on screen).
- **Lev may change this lore.**

## WHY-02 — Why is the big planet always in the same place?

- **id:** `why-giant-fixed`
- **Where:** plaza, "?" chip on the ringed giant in the sky.
- **Picture:** the ringed giant hanging still over the plaza; two small frames below: a thin crescent at noon, an almost full disc at night.
- **Kid line EN (10 words):** "The big planet stays in one spot in our sky."
- **Kid line RU:** «Большая планета всегда на одном месте в нашем небе.»
- **More (EN, 30 words):** "Our moon always shows one face to the giant, like Iapetus at Saturn. So the giant stays in one spot. Its lit part changes: a thin crescent near noon, almost full at night."
- **More (RU):** «Наша луна всегда повёрнута к гиганту одной стороной, как Япет у Сатурна. Поэтому гигант стоит на месте. Меняется его освещённая часть: тонкий серп около полудня, почти полный круг ночью.»
- **Label:** FICTION (✨ made-up) with a REAL precedent. Justification, one line: a moon locked by tides to a giant planet sees it fixed in the sky, and its phase follows the time of day (we look at its night side when the sun is on the far side).
- **Grown-ups fold:**
  - Real precedent: Iapetus (Saturn), tidally locked, orbit about 15.5 degrees to Saturn's equator, sees the rings open (JPL PIA08387, photojournal.jpl.nasa.gov/catalog/PIA08387). NASA Science: Tidal locking (science.nasa.gov/moon/tidal-locking). The game is called Leo Planet, but our world is a large moon; 'planet' in the name is kept.
  - Phase locked to the time of day: crescent near local noon, nearly full at local midnight (exception: giant low near the horizon with the sun high opposite gives a thick crescent or half at noon). A fully lit giant at noon is wrong.
  - Simplifications: ring tilt fixed (really about 20 degrees open, edge-on twice per orbit); no libration; day length 8 minutes instead of one orbit (days or weeks); giant drawn larger than a 20-degree-inclined orbit would allow (a huge disc implies a close equatorial orbit with rings edge-on; Iapetus-like distance would show it about 1.9 degrees wide, roughly 4 full Moons); no solar eclipses by the giant; the small moon follows its own period and phase (if fixed in code, say so).
- **Registry ids:** `sky-ringed-planet-fixed` (FICTION; apply the science-gate text), `plaza-sky-blue` (sky colour: the sky is blue by scattering in thick air, shown on the same screen).
- **Lev may change this lore** (gate option B, "we are a planet and the giant is a neighbour that rises and sets", breaks the fixed-position rule and needs a new card and science-gate review).

## WHY-03 — Why does Barbara have only 4 limbs?

- **id:** `why-barbara-limbs`
- **Where:** plaza and institute, "?" chip on Barbara (bee hero) in the hero picker or when she is the speaker.
- **Picture:** cartoon Barbara in her suit beside a small drawn real bee with 6 legs and 4 wings, legs numbered; real bee drawn correctly: 3 body parts; all 6 legs on the middle part (thorax); 2 antennae; 4 wings drawn spread apart so all 4 are visible.
- **Kid line EN (9 words):** "Barbara is a cartoon. A real bee has six legs."
- **Kid line RU:** «Барбара — мультяшная. У настоящей пчелы шесть лапок.»
- **More (EN, 27 words):** "A real bee has 6 legs and 4 wings. Our heroes are cartoon characters, drawn to be fun, not to teach bee bodies. Their talking is made up too."
- **More (RU):** «У настоящей пчелы 6 лапок и 4 крыла. Наши герои — мультяшные персонажи, их нарисовали для радости, а не как урок про тело пчелы. Их речь тоже выдумана.»
- **Label:** FICTION (✨ made-up) for Barbara's form + REAL (🔬 real) for the real-bee line and drawing (registry bee-six-legs-four-wings); exempt under ART_DIRECTION §4 bullet 3 (cartoon form). Justification, one line: she is a cartoon character, not presented as a bee model; the science in the game is the world and the suit physics (WHY-01), not her body or speech.
- **Grown-ups fold:**
  - Real fact (REAL): honeybee, Apis mellifera: 3 pairs of legs and 2 pairs of wings, all on the thorax; in flight a row of tiny hooks (hamuli) on the hind wing catches a fold on the forewing, so each pair beats as one wing. Snodgrass R.E. (1910) The anatomy of the honey bee, USDA Bureau of Entomology Technical Series 18; Eraghi S.H. et al. (2021) Wing coupling in bees and wasps, Advanced Science 8:2004383. Barbara's 4 limbs are a character design choice (cartoon form, ART_DIRECTION §4 bullet 3).
  - Decision logged in `docs/ops/DECISIONS.md`: heroes are Lev's cartoon characters; their form and speech are not presented as science. For the slice Barbara keeps 4 limbs with this Why-line (option A); middle legs may be added in production (option B).
- **Registry ids:** `hero-animal-astronauts` (FICTION), `bee-six-legs-four-wings` (REAL); the suit physics stays in `hero-sealed-suit-outdoors`.
- **Lev may change this lore** (for example, give Barbara six limbs).

## WHY-04 — Why does the saved fly not forget?

- **id:** `why-saved-fly-paused`
- **Where:** Neuro Lab, "?" chip next to the Save / saved-fly button and next to the "memory written" message.
- **Picture:** a fly in a photo frame (paused, calm) next to a fly with a fading thought bubble.
- **Kid line EN (8 words):** "Your saved fly is paused, like a photo."
- **Kid line RU:** «Твоя сохранённая мушка на паузе, как фото.»
- **More (EN, 30 words):** "A real fly forgets a one-time 'danger' lesson in about a day, and a 'treat' lesson in a few days. Your saved fly is paused, like a photo."
- **More (RU):** «Настоящая мушка забывает урок „опасно“ примерно за день, а урок „вкусно“ — за несколько дней. Твоя сохранённая мушка на паузе, как фото.»
- **Label:** GAME_RULE for the saved fly + REAL (🔬) for the 'A real fly forgets…' sentence (✨ shape, word "game rule"). No fiction justification needed: this is a game rule that avoids punishing the weekly (Saturday) rhythm; the real fact is stated beside it.
- **Grown-ups fold:**
  - One "danger" (shock) session: memory mostly fades within a day (Tully & Quinn 1985). One "treat" (sugar) session: a hungry fly can remember for a few days (Krashes & Waddell 2008, J Neurosci 28:3103-3113, doi 10.1523/JNEUROSCI.5333-07.2008, PMC2516741). Spaced repeated shock training: at least 7 days (Tully et al. 1994, doi 10.1016/0092-8674(94)90398-0). Tully & Quinn 1985 doi 10.1007/BF01350033. One lesson lasting a week is not shown in real flies.
  - Neuro Lab offers both treat and danger goals.
  - Simplification: saved state does not decay in the game; realistic forgetting between Saturdays was option B and was not chosen (gate recommendation A).
- **Registry ids:** `neuro-saved-fly-memory` (GAME_RULE), `neuro-fact-one-trial-learning` (REAL; use "mostly fades within about a day"), `neuro-fact-sugar-memory-days` (REAL).
- **Lev may change this lore** (for example, let the saved fly slowly forget).

---

## Open checks for the gates

1. science-gate: confirm WHY-01 "no oxygen" kid line is acceptable for a child; the card must not suggest children can go outside without a suit.
2. ux5-gate: kid lines are at most 12 words and tested for a 5-year-old reader-by-ear; icons for labels still to be drawn by art-director.
3. Registry: the new card ids (`why-*`) are card ids; each card's text must point to the registry ids above, and the `where` keys must exist in code (VS-15 test).
4. DONE: DOI of Krashes & Waddell 2008 verified (doi 10.1523/JNEUROSCI.5333-07.2008).
