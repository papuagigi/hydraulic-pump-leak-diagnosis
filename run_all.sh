#!/usr/bin/env bash
# Re-run the whole pipeline from the official UCI archive to figures and the deck.
# Usage: bash run_all.sh            (all steps)
#        bash run_all.sh figures    (only regenerate figures/deck from saved results)
set -euo pipefail
cd "$(dirname "$0")"
PY=.venv/bin/python

if [[ "${1:-all}" != "figures" ]]; then
  $PY src/prepare_data.py          # download/verify UCI ZIP, extract PS1/FS1/profile, audit -> data/processed/*.npz
  $PY src/make_split.py            # groups, fixed split (seed 2026, ~3.5 min) -> splits/
  $PY src/run_initial.py --stages B,E1,E2          # initial experiments (train/val only)
  $PY src/run_initial.py --stages E3,E4,E5 --norm-choice timestep
  $PY src/run_final.py             # frozen recipe, seeds 0-4, one test evaluation -> checkpoints/final, results/final
fi
$PY src/eda.py                     # EDA figures fig01-fig04, raw sample table (needs data + split only)
$PY src/analyze.py                 # metrics, paired comparison, bootstrap, error analysis
$PY src/confound_check.py          # recording-order / temperature check (TS1 used only here)
$PY src/walkthrough.py             # fig13: one test cycle through the trained PF model
$PY src/make_figures.py            # fig05-fig12, fig14
$PY src/export_deck_data.py        # report/deck_data.json
$PY src/write_tables.py            # results/final/performance_table.md and README result tables
NODE_PATH=report/node_modules node report/build_deck.js   # report/최종보고서_유압펌프_내부누설진단.pptx
