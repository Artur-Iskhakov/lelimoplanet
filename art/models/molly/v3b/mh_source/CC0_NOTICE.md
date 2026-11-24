# MakeHuman base mesh and targets: CC0 notice

Source: https://github.com/makehumancommunity/makehuman , commit a8bc2d54 , files used (read from a read-only clone, never modified):
- `makehuman/data/3dobjs/base.obj` (basemesh hm08)
- `makehuman/data/targets/macrodetails/caucasian-female-child.target`
- `makehuman/data/targets/head/head-fat-incr.target`, `head-round.target`

Licence (verbatim from the file headers): "This asset was explicitly released as CC0 in september 2020. The license text for CC0 can be found in the root of this repository."
Copyright holders at the point of the CC0 release: Data Collection AB (https://www.datacollection.se), Joel Palmius, Jonas Hauquier; target files originally (C) 2014 Manuel Bastioni.
CC0 1.0 Universal: https://creativecommons.org/publicdomain/zero/1.0/ . No attribution is required; this note records the origin.

What we did by hand to it: see `../src/skin_build.py` (head/eye/nose/cheek reshaping, head enlargement, split into head / hands / legs, decimation) and `../BUDGET.md`.
Only the geometry is derived from MakeHuman; no MakeHuman texture, skeleton or proxy asset is used.
