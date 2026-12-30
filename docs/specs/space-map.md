# 🚀 Space Map (J4): the real Solar System today

Status: slice 1 built 2026-12-30. Page: `/spacemap.html`, opened from the Space Lab of the Molly Institute.
Research and options: `docs/research/J4_space_map.md`. This slice is its v1, without the link to the colony's fuel and without the small bodies.

## 1. Why
"Fly a rocket to real objects and study them. Realism is the value" (Artur, BACKLOG J4). School pictures squeeze the
distances and hide that planets move. So the two things this page must teach are **how empty space is** and **aim where
Mars will be, not where it is**.

## 2. What a child does (any order, nothing is locked, nothing can be failed)
| Activity | Doing | Done when | Molly Stars |
|---|---|---|---|
| Fly | tap a world, the camera flies there; a card shows size next to Earth, day, year, temperature, sunlight time | 5 worlds | no |
| Real size | guess: the Sun is a football, how far is Earth? Then everything gets its real size; 4 steps, each 10 times closer | Earth reached; any guess counts | no |
| Jump | choose a world, say how high (box, table, door, giraffe), jump in real time next to a jump on Earth | 3 worlds; a wrong guess counts the same | no |
| To Mars! | choose a launch day, launch, see who arrives where. After the first miss the page shows the path and where Mars will be | rocket and Mars meet | kind `spacemars` |

Medals are kept in this browser (`space.medals`) and removed by "Delete my player".

## 3. What is real, what is a model
- **REAL:** positions (Astronomy Engine; planets, Pluto and our Moon checked against JPL DE421 on six dates 1969-2045: under 1/30 of a degree; Jupiter's moons not checked), 5,044 stars, numbers (NASA fact sheets), Saturn's ring widths, axis tilts and turns, Earth's coastlines.
- **DRAWING:** all other surfaces. The page says so.
- **MODEL:** the flight (half an ellipse, flat, no steering), the jump (same push, no air, no suit).
- **GAME_RULE:** within 12 degrees counts as meeting Mars.
- **FICTION kept out:** Leo Planet and Libi are not on this map.

Scale rule: distances are never squeezed. `bigger()` and `biggerSun()` in `worlds.ts` make worlds bigger when the camera is far;
the plate on the screen always shows the number; near a world it is 1.

Claims: `space-*` in `science/claims.json`.

## 4. The check of the flight
Eleven real launches (1975-2020) lie within 45 days of the model's best day. Shown to grown-ups, tested in `tests/space/flight.test.ts`.
From 30 December 2026 the next good days are 19 November to 24 December 2028.

## 5. Technical
- Separate page, no server connection. Float64 km on the CPU, everything is drawn relative to the camera and divided by its distance; logarithmic depth on this page only.
- `ephem.ts`, `flight.ts`, `game.ts`, `worlds.ts` are pure and unit-tested; `tests/e2e/spacemap.spec.ts` plays all four activities by clicks.
- `tools/space/build_data.py` rebuilds `client/public/space/` and the DE421 table.
- Stars go to the game tab over the existing `leo-neuro` BroadcastChannel. New kind: `GAME_VERSION` 44.

## 6. Later (not in this slice)
- Photo maps of the surfaces (Solar System Scope, CC BY 4.0, based on NASA data; never its "fictional" ones).
- Fuel: the flight costs ⛽ from the colony, with an honest Δv formula (needs server work).
- Ceres, Vesta, Bennu, Halley, Apophis from JPL; eclipses.
- Free flight with your own burns; landing on the Moon; stars with planets.
