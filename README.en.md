<h1 align="center">Hydraulic Pump Internal-Leak Diagnosis</h1>
<p align="center">A case study on the UCI hydraulic test rig with pressure and flow time series and 1D CNNs</p>

<div align="center">

![Animation of an external gear pump: two meshing gears carry oil from the inlet to the outlet](assets/readme-banner.gif)

</div>

<p align="center">
  <a href="#how-to-run">How to run</a> &nbsp;|&nbsp;
  <a href="#development-process">Development process</a> &nbsp;|&nbsp;
  <a href="#results">Results</a> &nbsp;|&nbsp;
  <a href="README.md" lang="ko">한국어</a>
</p>

## How to run

### Installation

Get the repository

```sh
git clone https://github.com/papuagigi/hydraulic-pump-leak-diagnosis.git
```

```sh
cd hydraulic-pump-leak-diagnosis
```

Requires Python 3.12 or later. From the repository root, create a project-only virtual environment and install the package in editable mode

```sh
uv venv --python 3.12 .venv
```

```sh
uv pip install --python .venv/bin/python -e .
```

With `pip`, activate the environment and run `python -m pip install -e .`. Editable mode (`-e`) is required: `src/common.py` finds `data/`, `splits/` and `results/` relative to its own file

Training ran on the PyTorch MPS backend on Apple Silicon (no CUDA). The CPU also works, more slowly

Building the Word report and the slide deck needs Node.js and the packages in [`report/package.json`](report/package.json)

```sh
npm --prefix report install
```

### Input data

`src/prepare_data.py` downloads the official UCI ZIP, checks its SHA-256 and extracts it. The raw data is not stored in the repository

```text
data/
├── raw/
│   ├── uci_447_hydraulic.zip      official UCI ZIP (76,601,704 B)
│   └── extracted/                 (partial list)
│       ├── PS1.txt                pressure 100 Hz, 2,205 rows × 6,000 columns (bar)
│       ├── FS1.txt                flow 10 Hz, 2,205 rows × 600 columns (L/min)
│       ├── profile.txt            2,205 rows × 5 columns, column 3 = internal pump leakage (label)
│       └── TS1.txt                oil temperature, used only for the confound check
└── processed/
    └── hydraulic_ps1_fs1.npz      cache of PS1, FS1 and profile
```

All files are tab-separated without a header; one row is one 60-second cycle. Columns 1, 2 and 4 of `profile.txt` (cooler, valve and accumulator settings) and column 5 (stable flag) are used only for the split and error analysis, never as model input

### Commands

Full re-run: download → split → validation-stage experiments → test evaluation → analysis → figures → report → regression tests (about 40 minutes on an M5 Pro)

```sh
bash run_all.sh
```

Re-create the analysis, figures, tables and report from saved results, without training

```sh
bash run_all.sh figures
```

| Command | Role | Output |
| --- | --- | --- |
| `src/prepare_data.py` | ZIP download, SHA-256 check, extraction, quality audit | `data/processed/hydraulic_ps1_fs1.npz`, `results/data_audit.json` |
| `src/make_split.py` | group and setting-unit split (seed 2026, about 3.5 minutes) | `splits/` |
| `src/run_initial.py` | validation-stage experiments (train and validation only) | `results/initial/` |
| `src/run_final.py` | training with the frozen recipe for seeds 0–4, one test prediction | `checkpoints/final/`, `results/final/predictions_all.csv` |
| `src/analyze.py` | metrics, paired comparison by cycle ID, group bootstrap | `results/final/summary_test.json` and others |
| `src/weak_leak_analysis.py` | weak-leak recall, precision, F1 and 95% intervals | `results/final/weak_leak_test.json` |
| `src/criteria_check.py` | checks the pressure + flow CNN against the criteria | `results/final/criteria_test.json` |
| `src/write_tables.py` | performance tables, results section of the Korean README | `results/final/performance_table.md` |

| Option | Role |
| --- | --- |
| `run_all.sh figures` | skips data preparation, split and training |
| `run_initial.py --stages` | experiment stages to run (default `B,E1,E2,E3,E4,E5`: `B` baselines, `E1` base CNN, `E2` normalisation, `E3` fusion position, `E4` augmentation, `E5` training length) |
| `run_initial.py --norm-choice` | normalisation for E3–E5 (for example `timestep`) |
| `walkthrough.py --cycle --seed` | test cycle ID and seed for the input-to-output figure |

### Regression tests

```sh
.venv/bin/python -m unittest discover -s tests -v
```

27 tests, about 17 seconds on the M5 Pro CPU. Tests that need data or checkpoints skip with a reason when those files are missing. See [Requirements and tests](#requirements-and-tests)

### Required libraries

Main libraries installed with the package. [Full list](requirements.txt)

| Library | Version | Use |
| --- | --- | --- |
| PyTorch | `==2.15.0` | 1D CNN training and prediction (MPS or CPU) |
| NumPy | `==2.5.5` | array operations |
| pandas | `==3.1.1` | split tables, per-cycle prediction CSV |
| scikit-learn | `==1.9.1` | baselines (logistic regression, random forest), F1 and confusion matrix |
| SciPy | `==1.18.1` | t-intervals over seeds |
| Matplotlib | `==3.11.2` | figures |
| python-pptx · pypdf · pypdfium2 | `==1.0.2` · `==7.1.1` · `==5.15.2` | visual checks of the report and deck |
| docx · pptxgenjs (Node.js) | `9.6.0` · `^3.12.0` | Word report and slide deck |

## Overview

- **Target** 2,205 sixty-second cycles of the UCI hydraulic test rig, internal pump leakage in three grades (normal, weak leak, severe leak)
- **Research question** Is a 1D CNN fed with both pressure and flow accurate enough to separate the three grades with almost no missed leaks or false alarms, on setting combinations never seen in training?
- **Criteria** leak recall ≥ 0.99, leak precision ≥ 0.95, F1 ≥ 0.95 for every class, in all five seeds
- **Goal** fewer diagnosis errors (missed leaks, FN; false alarms that stop healthy equipment, FP) and the energy and parts they waste (SDG 9.4)

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    A["Pressure PS1 · flow FS1<br/>2,205 cycles of 60 s"] --> B["Split by setting combination<br/>train · validation · test"]
    B --> C["1D CNN<br/>pressure + flow input"]
    C --> D["Normal · weak leak · severe leak"]
    D --> E["Maintenance decision<br/>missed leak (FN) · false alarm (FP)"]
    classDef data fill:#1F3A4D,stroke:#6FA8DC,color:#FFFFFF;
    classDef model fill:#2E4F3E,stroke:#7BC79A,color:#FFFFFF;
    classDef result fill:#6B3E1F,stroke:#E0A060,color:#FFFFFF;
    class A,B data;
    class C model;
    class D,E result;
```

## Development process

The project follows the seven software-engineering stages. The regression tests (stage 5), the install setup and the git repository (stages 6 and 7) were added after the experiments, on 2026-11-26, to protect the saved results

| Stage | Work | Artefacts |
| --- | --- | --- |
| 1 Problem definition | linked leak-diagnosis errors to energy and parts waste (SDG 9.4); set the research question and criteria (changed after the experiments, on 2026-11-26, to ask about diagnosis accuracy) | [report draft](report/보고서_재작성.md), chapters 1–3 (Korean) |
| 2 Requirements analysis | requirements R1–R6: data integrity, input limit, no leakage, fair comparison, reproducibility, reported numbers | [Requirements and tests](#requirements-and-tests) |
| 3 Design | split by setting combination, two-input 1D CNN, separate validation stage and test evaluation, decision rules fixed before results | [Design](#design), [`notes/experiment_log.md`](notes/experiment_log.md) section 0 |
| 4 Development | data preparation, split, training, analysis and figure code (22 modules) | [`src/`](src) |
| 5 Testing | 27 regression tests by requirement, also the last step of `run_all.sh` | [`tests/`](tests) |
| 6 Deployment | editable package install, one-command re-run, Word report and deck | [`pyproject.toml`](pyproject.toml), [`run_all.sh`](run_all.sh), [`report/`](report) |
| 7 Maintenance | decision → observation → decision log with corrections, git history, version history | [`notes/experiment_log.md`](notes/experiment_log.md), [Version history](#version-history) |

### Requirements and tests

| ID | Requirement | Test |
| --- | --- | --- |
| R1 | the three official files align on 2,205 cycles, have no missing values, and match the documented class counts (normal 1,221 · weak 492 · severe 492) | [`test_data.py`](tests/test_data.py) |
| R2 | the model input is the two waveforms only (no component settings, no stable flag) | [`test_models.py`](tests/test_models.py) |
| R3 | no group, setting unit or setting combination appears in two splits; normalisation statistics come from train only | [`test_split.py`](tests/test_split.py), [`test_normaliser.py`](tests/test_normaliser.py) |
| R4 | the three CNNs share the trunk and head and differ only in the input stems (75,411 · 75,315 · 88,387 parameters) | [`test_models.py`](tests/test_models.py) |
| R5 | the same seed gives the same predictions; a saved checkpoint gives back the saved test predictions | [`test_reproducibility.py`](tests/test_reproducibility.py) |
| R6 | numbers in the report and README equal values recomputed from the saved per-cycle predictions | [`test_reported_results.py`](tests/test_reported_results.py), [`test_metrics.py`](tests/test_metrics.py) |

### Design

**Split.** If cycles with the same settings fall into both train and test, the model can memorise the settings and inflate the score. Consecutive cycles with the same settings form a group, groups with the same setting combination form a setting unit, and whole units are assigned to a split: 194 groups, 144 units. Three warm-up units of 200+ normal cycles stay in train; the rest are split 60/20/20 by unit count within each pump grade (seed 2026, best component balance out of 20,000 random assignments)

| Split | Normal (groups) | Weak leak (groups) | Severe leak (groups) | Total |
| --- | --- | --- | --- | --- |
| train | 1,008 (50) | 287 (35) | 287 (35) | 1,582 |
| validation | 101 (11) | 103 (13) | 102 (12) | 306 |
| test | 112 (13) | 102 (12) | 103 (13) | 317 |

**Model.** The pressure stem reduces 6,000 points at 100 Hz by a factor of 10 with max pooling to the 600-point (10 Hz) grid of the flow signal; the two stem outputs are concatenated along the channel axis

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    P["Pressure PS1<br/>1 × 6000"] --> PS["Pressure stem<br/>Conv k11 → MaxPool 10 → Conv k5<br/>32 × 600"]
    F["Flow FS1<br/>1 × 600"] --> FS["Flow stem<br/>Conv k5 → Conv k5<br/>32 × 600"]
    PS --> M["Channel concatenation<br/>64 × 600"]
    FS --> M
    M --> T["Shared trunk<br/>3 Conv layers · 2 MaxPool 2<br/>128 × 150"]
    T --> G["GAP<br/>128"]
    G --> H["FC<br/>3 class scores"]
    classDef data fill:#1F3A4D,stroke:#6FA8DC,color:#FFFFFF;
    classDef model fill:#2E4F3E,stroke:#7BC79A,color:#FFFFFF;
    classDef result fill:#6B3E1F,stroke:#E0A060,color:#FFFFFF;
    class P,F data;
    class PS,FS,M,T,G model;
    class H result;
```

`channels × length` in each box is the size of that stage's output feature map. The baselines are logistic regression and random forest on 21 summary features per sensor

**Evaluation order.** The recipe was chosen on the validation set (seeds 100–102) by the mean of three input configurations (pressure, flow, pressure + flow) and frozen in [`configs/final_config.json`](configs/final_config.json). The pressure + flow model was then retrained with seeds 0–4, predicted the test set once, and was compared with the criteria. All models share the training budget (60 epochs, batch 64, AdamW lr 1e-3, OneCycle) and epoch selection (highest validation macro-F1); normalisation statistics come from train only. Nothing was tuned after seeing test results

## Results

- **Answer: the hypothesis is supported.** The pressure + flow 1D CNN meets every criterion in all five seeds (leak recall, leak precision and the F1 of every class are all 1.000)
- On the test set: 0 of 205 leaks missed, 0 of 112 normal cycles flagged, no weak/severe mix-ups
- Baseline models on the same inputs (summary features + random forest or logistic regression) also meet the criteria (macro-F1 0.991, 1–2 errors left), so the accuracy is not unique to deep learning
- Scope: the same test rig, 29 setting combinations (38 cycle groups) never seen in training; other rigs and real plants were not tested. Zero errors is not a zero error rate: the 95% upper bound (3 ÷ sample size) on the miss rate lies between about 1.5% (cycles) and 12% (groups)
- The research question and the criteria were set on 2026-11-26, after the test predictions had been saved; the first plan (2026-11-23) asked whether adding flow reduces weak leaks missed as normal

Test set, 317 cycles (112 normal, 102 weak, 103 severe); five seeds

| Metric | Criterion | Mean of 5 seeds | Lowest seed | Verdict |
| --- | --- | --- | --- | --- |
| Leak recall (missed leaks) | ≥ 0.99 | 1.000 | 1.000 | met |
| Leak precision (false alarms) | ≥ 0.95 | 1.000 | 1.000 | met |
| F1 normal | ≥ 0.95 | 1.000 | 1.000 | met |
| F1 weak leak | ≥ 0.95 | 1.000 | 1.000 | met |
| F1 severe leak | ≥ 0.95 | 1.000 | 1.000 | met |

| Model (pressure + flow input) | Macro-F1 | Missed leaks (/205) | False alarms (/112) | Meets criteria |
| --- | --- | --- | --- | --- |
| 1D CNN (5 seeds) | 1.000 | 0 | 0 | yes |
| Baseline: random forest (5 seeds) | 0.991 | 0 | 1 | yes |
| Baseline: logistic regression (1 run) | 0.991 | 1 | 1 | yes |

Full tables: [`results/final/performance_table.md`](results/final/performance_table.md) (Korean labels)

## Project structure

| Path | Role |
| --- | --- |
| [`src/`](src) | data preparation, split, training, analysis and figure code |
| [`tests/`](tests) | regression tests for R1–R6 |
| [`configs/final_config.json`](configs/final_config.json) | recipe and seeds frozen after the validation stage |
| [`splits/`](splits) | fixed split (cycle ID, group, setting unit, split) |
| [`checkpoints/final/`](checkpoints/final) | 15 checkpoints used on the test set (3 conditions × 5 seeds, with train normalisation statistics) |
| [`results/`](results) | validation-stage results, per-cycle test predictions, metrics, bootstrap |
| [`figures/`](figures) | analysis figures `fig01`–`fig14`, report figures in `figures/doc/` |
| [`notes/experiment_log.md`](notes/experiment_log.md) | experiment log (Korean) |
| [`report/`](report) | report draft (`보고서_재작성.md`) and Word report, presentation script draft (`발표대본_유압펌프_내부누설진단.md`), Word and deck builders, earlier versions (`report/archive/`) |
| (outside the repository) team folder `01_발표자료/`, `02_보고서/` | the submitted deck (final version edited by hand in Keynote) and the presentation script in Word; not in this repository. `run_all.sh` copies the Word report there only when the folder exists |
| [`run_all.sh`](run_all.sh) | full re-run |
| [`pyproject.toml`](pyproject.toml) | package install setup |

## Source paper and data

| Item | Details |
| --- | --- |
| Official page | https://archive.ics.uci.edu/dataset/447/condition+monitoring+of+hydraulic+systems |
| File | https://archive.ics.uci.edu/static/public/447/condition+monitoring+of+hydraulic+systems.zip (76,601,704 B) |
| SHA-256 | `24128aad2ee45eea7e6b63ebbd9992cdf25d0483a2cebefbfc13bc69079af1f2` (downloaded 2026-11-23, no ZIP CRC errors) |
| DOI · licence | doi:10.24432/C5CW21 · CC BY 4.0 |

1. N. Helwig, E. Pignanelli, A. Schütze, "Condition Monitoring of a Complex Hydraulic System Using Multivariate Statistics," I2MTC 2015. doi:10.1109/I2MTC.2015.7151267
2. N. Helwig, E. Pignanelli, A. Schütze, Condition Monitoring of Hydraulic Systems [Dataset], UCI Machine Learning Repository, 2018. doi:10.24432/C5CW21
3. H. Tao, P. Jia, X. Wang, L. Wang, "Real-Time Fault Diagnosis for Hydraulic System Based on Multi-Sensor Convolutional Neural Network," Sensors 24(2):353, 2024. doi:10.3390/s24020353

Banner: Jahobr, [Gear pump animation](https://commons.wikimedia.org/wiki/File:Gear_pump_animation.gif), Wikimedia Commons, CC0

## Version history

- v1.0.0 (2026-11-26) regression tests, install setup, git repository, README rewrite, rewritten report
