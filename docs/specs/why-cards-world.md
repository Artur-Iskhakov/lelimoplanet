# "Why so?" cards: the world and the heroes (4 cards)

Status: draft 2026-11-23, for science-gate and ux5-gate. Facts follow `science/reviews/2026-11-23-science-gate-spec-drafts.md` exactly; no new numbers.
Rules (spec U14, U19): optional, opened only by the "?" chip, tap-only, never blocks the next step, no quiz. Picture + spoken kid line first. Label = icon + word + shape (🔬 real / 🧮 model / ✨ made-up; GAME_RULE shown with the made-up shape, word "game rule"). Sources only under the "for grown-ups" fold. In the little path: plain text, no links. Full lab: links only in the fold, marked "↗ leaves Leo Planet".
The kid line is also the spoken line (RU: same text spoken in RU mode). Text must be copied from `science/claims.json` once the registry carries these strings (science-card skill).

World lore decisions of 2026-11-23 (all A) are used here. Every card ends with: **Lev may change this lore** (see each card). If Lev changes it, update the card and the registry entry together, and science-gate re-checks.

---

## WHY-01 — Why do the heroes wear suits?

- **id:** `why-suit-uv`
- **Where:** plaza, "?" chip on a hero standing outdoors (and on the suit in the hero picker). Never at the door by itself.
- **Picture:** a hero in a sealed suit, the sun with wavy rays hitting a visor that shows a darker tint; a small ozone-layer-missing sky ring over the plaza.
- **Kid line EN (10 words):** "The air here has no oxygen, so suits protect us."
- **Kid line RU:** «Здесь в воздухе нет кислорода, и костюм нас бережёт.»
- **More (EN, 30 words):** "No oxygen means no ozone layer. So the sun's strong UV light reaches the ground and burns skin and eyes. Suits cover all skin and have tinted visors."
- **More (RU):** «Нет кислорода — нет и озонового слоя. Поэтому сильный ультрафиолет солнца доходит до земли и жжёт кожу и глаза. Костюмы закрывают всю кожу, а стёкла шлемов затемнены.»
- **Label:** FICTION (✨ made-up). Justification, one line: the plaza air has 0 % O2 (mostly nitrogen); no O2 means no ozone (O3 forms from O2), so UV-B/UV-C reach the ground.
- **Grown-ups fold:**
  - Real part (REAL physics behind the story): ozone is made from oxygen; without O2 there is no ozone shield. Cockell et al. 2000, *Icarus* 146:343, "The ultraviolet environment of Mars: biological implications past, present, and future" (Mars surface DNA-weighted UV about 1000 times Earth; Mars has 0.006 bar CO2, our plaza is about 1 bar N2, so the plaza value is lower but still far above Earth's; not quantified).
  - Why a whole-body seal: a frog breathes through its skin and in 0 % O2 oxygen would leave the blood outward (Feder & Burggren 1985); a bee breathes only through spiracles, small holes along the body (Harrison 2013; Bailey 1954). About 1 bar, so gas-tight suits, no pressure suit.
  - Simplified: for humans, red panda and flamingo an O2 mask would be enough to breathe; the reason for the full suit is UV. This reason was decided 2026-11-23 (gate question 1, option A; Lev may change). Cold, dust and planetary protection were rejected as reasons.
- **Registry ids:** `hero-sealed-suit-outdoors` (FICTION; add the UV text per the science-gate fix before this card ships), `plaza-sky-blue` (the sky colour on screen).
- **Lev may change this lore.**

## WHY-02 — Why is the big planet always in the same place?

- **id:** `why-giant-fixed`
- **Where:** plaza, "?" chip on the ringed giant in the sky.
- **Picture:** the ringed giant hanging still over the plaza; two small frames below: a thin crescent at noon, an almost full disc at night.
- **Kid line EN (9 words):** "We live on a moon. The big planet stays still."
- **Kid line RU:** «Мы живём на луне. Большая планета стоит на месте.»
- **More (EN, 30 words):** "Our moon always shows one face to the giant, like Iapetus at Saturn. So the giant stays in one spot. Its shape changes: thin near noon, almost full at night."
- **More (RU):** «Наша луна всегда повёрнута к гиганту одной стороной, как Япет у Сатурна. Поэтому гигант стоит на месте. Его форма меняется: тонкий серп днём, почти полный круг ночью.»
- **Label:** FICTION (✨ made-up) with a REAL precedent. Justification, one line: a moon locked by tides to a giant planet sees it fixed in the sky, and its phase follows the time of day (we look at its night side when the sun is on the far side).
- **Grown-ups fold:**
  - Real precedent: Iapetus (Saturn), tidally locked, orbit about 15.5 degrees to Saturn's equator, sees the rings open (JPL PIA08387).
  - Phase locked to the time of day: crescent near local noon, nearly full at local midnight (exception: giant low near the horizon with the sun high opposite gives a thick crescent or half at noon). A fully lit giant at noon is wrong.
  - Simplifications: ring tilt fixed (really about 20 degrees open, edge-on twice per orbit); no libration; day length 8 minutes instead of one orbit (days or weeks); giant drawn larger than a 20-degree-inclined orbit would allow (a huge disc implies a close equatorial orbit with rings edge-on; Iapetus-like distance would show it about 1.9 degrees wide, roughly 4 full Moons); no solar eclipses by the giant; the small moon follows its own period and phase (if fixed in code, say so).
- **Registry ids:** `sky-ringed-planet-fixed` (FICTION; apply the science-gate text), `plaza-sky-blue` (sky colour: the sky is blue by scattering in thick air, shown on the same screen).
- **Lev may change this lore** (gate option B, "we are a planet and the giant is a neighbour that rises and sets", breaks the fixed-position rule and needs a new card and science-gate review).

## WHY-03 — Why does Barbara have only 4 limbs?

- **id:** `why-barbara-limbs`
- **Where:** plaza and institute, "?" chip on Barbara (bee hero) in the hero picker or when she is the speaker.
- **Picture:** cartoon Barbara in her suit beside a small drawn real bee with 6 legs and 4 wings, legs numbered.
- **Kid line EN (9 words):** "Barbara is a cartoon. A real bee has six legs."
- **Kid line RU:** «Барбара — мультяшная. У настоящей пчелы шесть лапок.»
- **More (EN, 28 words):** "A real bee has 6 legs and 4 wings. Our heroes are Lev's cartoon characters, drawn to be fun, not to teach bee bodies. Their talking is made up too."
- **More (RU):** «У настоящей пчелы 6 лапок и 4 крыла. Наши герои — мультяшные персонажи Лёвы, их нарисовали для радости, а не как урок про тело пчелы. Их речь тоже выдумана.»
- **Label:** FICTION (✨ made-up), exempt under ART_DIRECTION §4 bullet 3 (cartoon form). Justification, one line: she is a cartoon character, not presented as a bee model; the science in the game is the world and the suit physics (WHY-01), not her body or speech.
- **Grown-ups fold:**
  - No source needed for a cartoon form; the card states the real fact (bee: 6 legs, 4 wings; insects have 6 legs by definition) and that the hero form is a design choice.
  - Decision logged in `docs/ops/DECISIONS.md`: heroes are Lev's cartoon characters; their form and speech are not presented as science. For the slice Barbara keeps 4 limbs with this Why-line (option A); middle legs may be added in production (option B).
  - Check the "6 legs, 4 wings" statement against the registry source for bees before shipping; no new facts are added here.
- **Registry ids:** `hero-animal-astronauts` (FICTION); the suit physics stays in `hero-sealed-suit-outdoors`.
- **Lev may change this lore** (for example, give Barbara six limbs).

## WHY-04 — Why does the saved fly not forget?

- **id:** `why-saved-fly-paused`
- **Where:** Neuro Lab, "?" chip next to the Save / saved-fly button and next to the "memory written" message.
- **Picture:** a fly in a photo frame (paused, calm) next to a fly with a fading thought bubble.
- **Kid line EN (8 words):** "Your saved fly is paused, like a photo."
- **Kid line RU:** «Твоя сохранённая мушка на паузе, как фото.»
- **More (EN, 30 words):** "A real fly forgets a one-time 'danger' lesson in about a day, and a 'treat' lesson in a few days. Your saved fly is paused, like a photo."
- **More (RU):** «Настоящая мушка забывает урок „опасно“ примерно за день, а урок „вкусно“ — за несколько дней. Твоя сохранённая мушка на паузе, как фото.»
- **Label:** GAME_RULE (✨ shape, word "game rule"). No fiction justification needed: this is a game rule that avoids punishing the weekly (Saturday) rhythm; the real fact is stated beside it.
- **Grown-ups fold:**
  - One "danger" (shock) session: memory mostly fades within a day (Tully & Quinn 1985). One "treat" (sugar) session: a hungry fly can remember for a few days (Krashes & Waddell 2008, *J Neurosci* 28:3103, PMC2516741; DOI to be verified before merge). Spaced repeated shock training: at least 7 days (Tully et al. 1994). One lesson lasting a week is not shown in real flies.
  - Neuro Lab offers both treat and danger goals.
  - Simplification: saved state does not decay in the game; realistic forgetting between Saturdays was option B and was not chosen (gate recommendation A).
- **Registry ids:** `neuro-saved-fly-memory` (GAME_RULE), `neuro-fact-one-trial-learning` (REAL; use "mostly fades within about a day").
- **Lev may change this lore** (for example, let the saved fly slowly forget).

---

## Open checks for the gates

1. science-gate: confirm WHY-01 "no oxygen" kid line is acceptable for a child; the card must not suggest children can go outside without a suit.
2. ux5-gate: kid lines are at most 12 words and tested for a 5-year-old reader-by-ear; icons for labels still to be drawn by art-director.
3. Registry: the new card ids (`why-*`) are card ids; each card's text must point to the registry ids above, and the `where` keys must exist in code (VS-15 test).
4. DOI of Krashes & Waddell 2008 to be verified before merge (science-gate note).
