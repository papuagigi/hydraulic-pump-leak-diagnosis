#!/usr/bin/env bash
# Re-run the whole pipeline from the official UCI archive to figures, the report and the deck,
# then run the regression tests.
# Usage: bash run_all.sh            (all steps)
#        bash run_all.sh figures    (no training: analysis, figures, tables, report and deck from saved results)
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
$PY src/weak_leak_analysis.py      # weak-leak recall/precision/F1 with group bootstrap -> results/final/weak_leak_test.json
$PY src/criteria_check.py          # research question: pressure+flow CNN vs the criteria -> results/final/criteria_test.json
$PY src/confound_check.py          # recording-order / temperature check (TS1 used only here)
$PY src/walkthrough.py             # fig13: one test cycle through the trained PF model
$PY src/walkthrough.py --pf-only   # report version of fig13: pressure+flow model only -> figures/doc/r2_walkthrough_pf.png
$PY src/make_figures.py            # fig05-fig12, fig14
$PY src/make_doc_figures.py        # report figures figures/doc/doc_*
$PY src/make_report_figures.py     # report figures figures/doc/rep_*
$PY src/make_report2_figures.py    # report figures figures/doc/r2_*
$PY src/export_deck_data.py        # report/deck_data.json
$PY src/write_tables.py            # results/final/performance_table.md and README result tables
NODE_PATH=report/node_modules node report/build_deck.js   # earlier 24-slide deck -> report/archive/최종보고서_유압펌프_내부누설진단.pptx
NODE_PATH=report/node_modules node report/build_report_docx.js   # Word report -> report/보고서_재작성_유압펌프_내부누설진단.docx
if [[ -d ../02_보고서 ]]; then cp report/보고서_재작성_유압펌프_내부누설진단.docx ../02_보고서/; fi   # team-folder copy; skipped in a fresh clone
$PY -m unittest discover -s tests  # regression tests R1-R6
