"""Initial experiments on train/validation ONLY (the test split is never predicted here).

Stages (each changes one thing relative to the previous reference, 3 seeds each):
  B : baselines (majority class, summary features + logistic regression with C tuned on val, random forest)
  E1: reference CNN recipe  - scalar normalisation, mid fusion, 60 epochs, lr 1e-3, dropout 0.3, class-weighted CE
  E2: normalisation         - per-timestep normalisation instead of scalar (P, F, PF)
  E3: fusion position       - late fusion instead of mid fusion (PF only), using the better normalisation
  E4: regularisation        - amplitude-scale + noise augmentation (P, F, PF), using the better normalisation
  E5: training length       - 100 epochs instead of 60 (P, F, PF)

Usage:  .venv/bin/python src/run_initial.py [--stages B,E1,E2,E3,E4,E5]
Outputs: results/initial/*.json, logs/initial_*.txt
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from baseline import load_features, make_rf, tune_lr_on_val  # noqa: E402
from common import RESULT_DIR, save_json  # noqa: E402
from metrics import evaluate  # noqa: E402
from train import Prepared, get_device, train_one  # noqa: E402

INIT_SEEDS = [100, 101, 102]   # initial-experiment seeds (distinct from the final seeds 0-4)
OUT = RESULT_DIR / "initial"


def summarise(runs):
    f1 = np.array([r["val_metrics"]["macro_f1"] for r in runs])
    wm = np.array([r["val_metrics"]["weak_missed_as_normal"][0] for r in runs])
    fa = np.array([r["val_metrics"]["normal_false_alarm"][0] for r in runs])
    return {"val_macro_f1_mean": float(f1.mean()), "val_macro_f1_sd": float(f1.std(ddof=1)),
            "val_macro_f1_runs": f1.tolist(),
            "weak_missed_mean": float(wm.mean()), "normal_false_alarm_mean": float(fa.mean()),
            "n_weak": runs[0]["val_metrics"]["weak_missed_as_normal"][1],
            "n_normal": runs[0]["val_metrics"]["normal_false_alarm"][1],
            "best_epochs": [r["best_epoch"] for r in runs],
            "train_time_s_mean": float(np.mean([r["train_time_s"] for r in runs])),
            "n_params": runs[0]["n_params"]}


def strip(r):
    return {k: v for k, v in r.items() if k not in ("preds",)}


def run_cnn(tag: str, cfg: dict, prep_cache: dict, dev) -> dict:
    norm = cfg.get("norm", "scalar")
    if norm not in prep_cache:
        prep_cache[norm] = Prepared(norm, dev)
    runs = []
    for s in INIT_SEEDS:
        r = train_one(cfg, s, prep_cache[norm], predict_splits=("val",))
        runs.append(r)
        print(f"[{tag}] seed {s}: val F1={r['val_metrics']['macro_f1']:.4f} best_ep={r['best_epoch']} "
              f"weak_missed={r['val_metrics']['weak_missed_as_normal']} FA={r['val_metrics']['normal_false_alarm']} "
              f"({r['train_time_s']:.0f}s)", flush=True)
    summ = summarise(runs)
    save_json({"tag": tag, "cfg": cfg, "summary": summ, "runs": [strip(r) for r in runs]}, OUT / f"{tag}.json")
    print(f"[{tag}] mean val F1 = {summ['val_macro_f1_mean']:.4f} ± {summ['val_macro_f1_sd']:.4f}", flush=True)
    return summ


def stage_baselines():
    out = {}
    for s in ["P", "F", "PF"]:
        X, y, tab, idx = load_features(s)
        tr, va = idx["train"], idx["val"]
        maj = np.bincount(y[tr]).argmax()
        out[f"majority_{s}"] = evaluate(y[va], np.full(len(va), maj))
        lr = tune_lr_on_val(s)
        out[f"lr_{s}"] = lr
        rf_runs = [evaluate(y[va], make_rf(seed).fit(X[tr], y[tr]).predict(X[va])) for seed in INIT_SEEDS]
        out[f"rf_{s}"] = {"runs": rf_runs, "val_macro_f1_mean": float(np.mean([r["macro_f1"] for r in rf_runs]))}
        print(f"[B] {s}: majority F1={out[f'majority_{s}']['macro_f1']:.3f}  "
              f"LR best C={lr['best_C']} F1={lr['per_C'][str(lr['best_C'])]['macro_f1']:.4f}  "
              f"RF F1={out[f'rf_{s}']['val_macro_f1_mean']:.4f}", flush=True)
    save_json(out, OUT / "B_baselines.json")
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stages", default="B,E1,E2,E3,E4,E5")
    ap.add_argument("--norm-choice", default=None, help="override normalisation used in E3-E5")
    args = ap.parse_args()
    stages = args.stages.split(",")
    OUT.mkdir(parents=True, exist_ok=True)
    dev = get_device()
    print("device:", dev, flush=True)
    cache, table = {}, {}
    if "B" in stages:
        stage_baselines()
    if "E1" in stages:
        for s in ["P", "F", "PF"]:
            table[f"E1_{s}"] = run_cnn(f"E1_{s}", {"sensors": s, "norm": "scalar"}, cache, dev)
    if "E2" in stages:
        for s in ["P", "F", "PF"]:
            table[f"E2_{s}"] = run_cnn(f"E2_{s}", {"sensors": s, "norm": "timestep"}, cache, dev)
    # decide normalisation for later stages by mean val F1 over the three sensor conditions (rule fixed in advance)
    norm = args.norm_choice
    if norm is None:
        def mean_f1(stage):
            vals = []
            for s in ["P", "F", "PF"]:
                f = OUT / f"{stage}_{s}.json"
                if f.exists():
                    vals.append(json.load(open(f))["summary"]["val_macro_f1_mean"])
            return np.mean(vals) if len(vals) == 3 else -1
        norm = "timestep" if mean_f1("E2") > mean_f1("E1") else "scalar"
    print("normalisation for E3-E5:", norm, flush=True)
    if "E3" in stages:
        table["E3_PF_late"] = run_cnn("E3_PF_late", {"sensors": "PF", "norm": norm, "fusion": "late"}, cache, dev)
    if "E4" in stages:
        for s in ["P", "F", "PF"]:
            table[f"E4_{s}"] = run_cnn(f"E4_{s}", {"sensors": s, "norm": norm, "aug_noise": 0.05, "aug_scale": 0.05},
                                       cache, dev)
    if "E5" in stages:
        for s in ["P", "F", "PF"]:
            table[f"E5_{s}"] = run_cnn(f"E5_{s}", {"sensors": s, "norm": norm, "epochs": 100}, cache, dev)
    save_json(table, OUT / f"summary_{'_'.join(stages)}.json")


if __name__ == "__main__":
    main()
