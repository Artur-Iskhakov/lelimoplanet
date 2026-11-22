# Learning design — how Leo Planet teaches without being boring

Research done 2026-10-25. Short version: **the science must be the game, not a quiz in front of the game.**

## What the research says (and what we take from it)
| # | Finding | Source | What we do in Leo Planet |
|---|---|---|---|
| 1 | **Intrinsic integration:** when the maths is part of the core game mechanic (not a quiz that "unlocks" fun), children learned more. In free time they played that version **7× longer**. | Habgood & Ainsworth, *Zombie Division* (J. Learning Sciences 2011) | Real game rules are real science: power balance in W, batteries at night, melting energy for pumps, limiting factor in greenhouses, dome volume → colonists, projectile range for aiming. Players use the formulas to make **decisions** (how many panels, where to build), not only in the Lab. |
| 2 | Games beat non-game instruction (effect size 0.33). **Augmented** designs (extra scaffolding, feedback) add another 0.34 over plain games. More sessions work better than one. | Clark, Tanner-Smith & Killingsworth, meta-analysis (Rev. Educ. Research 2016); Wouters et al. 2013 | Short research sessions (3 tasks), daily review, explanation of every mistake, hints in steps. |
| 3 | **Implicit scaffolding:** explore first; few, bounded controls; immediate visual feedback; "illuminating cases"; built-in challenges; minimal text. | PhET (Univ. of Colorado), Podolefsky, Moore & Perkins 2013 | Lessons start with **Explore** (play with the picture), then Idea → Formula → Example. Sliders with bounded ranges, live pictures, a challenge in every picture. |
| 4 | **Erroneous examples** ("find the mistake in this solution") are more confusing during practice but produce **better delayed test results** than plain problem solving. | Richey, McLaren et al. 2019 (decimal tutor); Decimal Point game | New task type: **Robot Bolt-9 solved it — which step is wrong?** |
| 5 | **Worked examples, then fade them** (show full solution → solve the last step → solve it all) beats only solving problems for beginners. | Renkl & Atkinson (backward fading) | Example tab, then **hint ladder**: 1st hint = thinking trick (free), 2nd hint = the first step of the solution (−1 ⭐). |
| 6 | **Spacing and interleaving** (mixing topics over days) improve retention, and help students tell problem types apart. | Rohrer et al.; meta-analyses on spacing in mathematics (Murray, Horner & Göbel 2025) | **Daily Lab review**: 3 mixed tasks from learned topics, ×2 ⭐, topics you haven't practised come first. |
| 7 | Feedback that **explains why** an answer is wrong, not only "wrong". | Brilliant.org design; ITS research | Each task knows common wrong answers (forgot to round up, added instead of multiplied, sign error, minutes vs hours, radius vs diameter, forgot latent heat…) and says what probably went wrong. |
| 8 | **Concreteness fading:** start with concrete pictures, then icons, then symbols (DragonBox does this with cards → x). | Fyfe et al. 2014; DragonBox | Cadet = pictures and counting, Engineer = pictures + formulas, Scientist = formulas + models. Same topic, three levels. |
| 9 | Adaptive challenge (stay in the "zone": not too easy, not too hard) and mastery before moving on. | Mastery learning; adaptive tutors (Khan Academy, Duolingo half-life regression) | **Mastery 0–100% per topic**, numbers get harder as mastery grows, mastery slowly fades if not practised (→ review). |

| 10 | **Experience the dilemma before the theory:** students who first *play* a social dilemma and then name it understand cooperation, free riding and equilibria better than from the definitions alone. | Classroom economics experiments (public-goods and prisoner's-dilemma games, Holt & Laury; Axelrod's tournaments on tit-for-tat) | The ☄️ Meteor Shield is a real public good in the game (×1.6, shared by everyone, free riders included) and the Meteor Overlord is a stag hunt (prize grows with every hunter). The Lab topic 🤝 Teamwork & Strategy then names it: public good, free rider, dominant strategy, Nash equilibrium, tit-for-tat. Dilemmas between players are only positive-sum. |

## Rules for writing tasks (checklist)
1. **Variety:** a research session never shows the same task type twice in a row. Types: picture slider, atom tiles, *predict-then-see*, *find the mistake*, *put the steps in order*, *design with several right answers*, *estimate*, number, choice.
2. **Think, not just calculate:** at least 1 of every 3 tasks is conceptual (predict, find the mistake, order, design).
3. **A reason from the story:** every task is a colony problem ("the base needs…"), never a bare sum.
4. **Hide the outcome until the answer** (no slide-until-green): the picture shows what happens *after* you commit.
5. **Two tries, then the full solution** — never a dead end, never a penalty for a wrong answer (only fewer stars).
6. **Short:** one task ≈ 30–90 s, research = 3 tasks.
7. **Correct science only:** every generator is tested (300 random cases per topic/level, equations atom-balanced).

## Sources
- [Habgood & Ainsworth — Motivating children to learn effectively: intrinsic integration (Zombie Division)](https://shura.shu.ac.uk/3556/)
- [Clark, Tanner-Smith & Killingsworth — Digital Games, Design, and Learning: meta-analysis](https://docs.opendeved.net/lib/YHX5ZVR8)
- [Karl Kapp — abstracts of serious-game meta-analyses (Wouters 2013, Sitzmann 2011)](https://karlkapp.com/?p=4333)
- [Podolefsky, Moore & Perkins — Implicit scaffolding in interactive simulations (PhET)](https://arxiv.org/pdf/1306.6544)
- [Richey et al. — More confusion and frustration, better learning: erroneous examples](https://mail.editlib.org/p//209945)
- [Renkl & Atkinson — learning from worked examples, fading (ASU)](https://faculty.engineering.asu.edu/mre/wp-content/uploads/sites/31/2020/02/Exp_Rev_LI06.pdf)
- [Meta-analysis on spaced practice in mathematics (summary)](https://tipsforteachers.substack.com/p/research-bite-53-a-meta-analytic)
- [IES — Efficacy study of interleaved mathematics practice](https://ies.ed.gov/use-work/awards/efficacy-study-interleaved-mathematics-practice)
- [Brilliant — why interactive problem solving](https://brilliant.org/help/why-brilliant)
- [DragonBox — design-based approach to playful algebra learning](https://researchwith.montclair.edu/en/publications/a-design-based-approach-to-playful-algebra-learning-with-dragonbo/)
- [Kerbal Space Program — orbital mechanics knowledge training study](https://downloads.hci.informatik.uni-wuerzburg.de/2018-vsgames-ksp-preprint.pdf)
- [Duolingo — half-life regression for spaced repetition](https://preview.aclanthology.org/fix_video/P16-1174.pdf)
