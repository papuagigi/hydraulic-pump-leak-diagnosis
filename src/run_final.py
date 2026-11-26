"""Final experiment: frozen recipe (configs/final_config.json), common seeds, one test evaluation.

For every DL condition (P, F, PF) and every seed in the config:
  train on train -> select the epoch with the best validation macro-F1 -> save checkpoint -> predict val and test.
Baselines (logistic regression with C chosen on validation, random forest) are fitted on train and predicted once.

Usage:  .venv/bin/python src/run_final.py
Outputs: checkpoints/final/*.pt, results/final/predictions_all.csv, results/final/runs.json
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from baseline import load_features, make_lr, make_rf, tune_lr_on_val  # noqa: E402
from common import CKPT_DIR, CONFIG_DIR, RESULT_DIR, load_json, save_json  # noqa: E402
from metrics import evaluate  # noqa: E402
from train import Prepared, get_device, train_one  # noqa: E402

OUT = RESULT_DIR / "final"


def pred_rows(model: str, seed: int, split: str, cycle_id, y_true, prob):
    prob = np.asarray(prob)
    return pd.DataFrame({"model": model, "seed": seed, "split": split, "cycle_id": cycle_id, "y_true": y_true,
                         "y_pred": prob.argmax(1), "p0": prob[:, 0], "p1": prob[:, 1], "p2": prob[:, 2]})


def main():
    cfg_all = load_json(CONFIG_DIR / "final_config.json")
    seeds = cfg_all["seeds"]
    OUT.mkdir(parents=True, exist_ok=True)
    rows, runs = [], {}

    # ---- baselines ----
    for s in ["P", "F", "PF"]:
        X, y, tab, idx = load_features(s)
        tr, va, te = idx["train"], idx["val"], idx["test"]
        cid = tab["cycle_id"].to_numpy()
        lr_sel = tune_lr_on_val(s)
        m = make_lr(lr_sel["best_C"]).fit(X[tr], y[tr])
        for sp, ii in [("val", va), ("test", te)]:
            rows.append(pred_rows(f"LR_{s}", -1, sp, cid[ii], y[ii], m.predict_proba(X[ii])))
        runs[f"LR_{s}"] = {"best_C": lr_sel["best_C"], "test": evaluate(y[te], m.predict(X[te]))}
        for seed in seeds:
            rf = make_rf(seed).fit(X[tr], y[tr])
            for sp, ii in [("val", va), ("test", te)]:
                rows.append(pred_rows(f"RF_{s}", seed, sp, cid[ii], y[ii], rf.predict_proba(X[ii])))
        print(f"baseline {s}: LR C={lr_sel['best_C']} test F1={runs[f'LR_{s}']['test']['macro_f1']:.4f}", flush=True)

    # ---- deep learning ----
    dev = get_device()
    prep = Prepared(cfg_all["recipe"]["norm"], dev)
    for s in ["P", "F", "PF"]:
        cfg = {**cfg_all["recipe"], "sensors": s}
        for seed in seeds:
            ck = CKPT_DIR / "final" / f"CNN_{s}_seed{seed}.pt"
            r = train_one(cfg, seed, prep, predict_splits=("val", "test"), ckpt_path=ck)
            for sp in ("val", "test"):
                pr = r["preds"][sp]
                rows.append(pred_rows(f"CNN_{s}", seed, sp, pr["cycle_id"], pr["y_true"], pr["prob"]))
            runs[f"CNN_{s}_seed{seed}"] = {k: v for k, v in r.items() if k != "preds"}
            print(f"CNN {s} seed {seed}: best_ep={r['best_epoch']} val F1={r['val_metrics']['macro_f1']:.4f} "
                  f"test F1={r['test_metrics']['macro_f1']:.4f} ({r['train_time_s']:.0f}s)", flush=True)

    pd.concat(rows).to_csv(OUT / "predictions_all.csv", index=False)
    save_json(runs, OUT / "runs.json")


if __name__ == "__main__":
    main()
