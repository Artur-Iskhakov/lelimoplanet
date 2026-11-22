# Neuro Lab — data and code credits

The files in this folder are derived from open scientific data. We are grateful to the people who made them.

| File | What | Source | Licence |
|---|---|---|---|
| `connectome.json`, `connectome.bin.gz.part00/01` | 138,639 neurons × 15,091,983 connections (synapse counts, signed by predicted transmitter) | FlyWire v783 — Dorkenwald et al. 2024, *Nature* 634:124; connectivity as packaged by Shiu et al. 2024, *Nature* 634:210 (github.com/philshiu/Drosophila_brain_model, commit 91bdd1e); packed by `tools/neuro/build_data.py` (from FLY67, github.com/znatgost/fly67) | Data CC-BY 4.0 (FlyWire, Zenodo 10.5281/zenodo.10676866); model data MIT (Shiu & Spiller) |
| `neurons.bin.gz`, `neurons.json` | per-neuron cell type, class, side, predicted transmitter, position | FlyWire annotations, github.com/flyconnectome/flywire_annotations (commit a83b277): Schlegel et al. 2024 *Nature* 634:139; Dorkenwald et al. 2024; Matsliah et al. 2024; Berg et al. 2026; Tastekin et al. 2026; transmitters: Eckstein et al. 2024 *Cell* 187:2574 | CC-BY 4.0 — please cite the papers |
| `mb.json` | the mushroom-body learning circuit (glomeruli → PN → KC → MBON, DAN → MBON) extracted from the files above | `tools/neuro/build_mb.mjs` (Leo Planet) | CC-BY 4.0 (derived data) |

Code credits: the spiking engine is a TypeScript port of FLY67 by Ruben Gexhaw (https://github.com/znatgost/fly67, MIT), which re-implements the leaky integrate-and-fire model of Shiu et al. 2024 (validated against Brian2: Pearson r = 0.9996 on sugar → feeding).

**Reproduce:** `python3 tools/neuro/build_data.py --src <Drosophila_brain_model> --ann <flywire_annotations>/supplemental_files/Supplemental_file1_neuron_annotations.tsv --out client/public/neuro && node tools/neuro/build_mb.mjs`. Checked on 2026-11-21: the rebuilt connectome is byte-identical (SHA-256 af5bd9b4…) to the one shipped with FLY67.
