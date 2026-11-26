"""Research question check: is the pressure + flow 1D CNN accurate enough on the test set?

The question and the criteria were set on 2026-11-26, after the test predictions had been saved.
Criteria: leak recall >= 0.99, leak precision >= 0.95, F1 of every class >= 0.95, met by every one of the
five seeds. "Leak" is the positive class (weak or severe), so a missed leak is a false negative (FN) and an
alarm on a normal cycle is a false positive (FP). Reads saved predictions only; nothing is retrained.

Usage:  .venv/bin/python src/criteria_check.py
Output: results/final/criteria_test.json
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RESULT_DIR, save_json  # noqa: E402
from metrics import evaluate  # noqa: E402

CRITERIA = {"leak_recall": 0.99, "leak_precision": 0.95, "f1_normal": 0.95, "f1_weak": 0.95, "f1_severe": 0.95}
MAIN = "CNN_PF"
REFERENCE = ("RF_PF", "LR_PF")   # baseline models with the same two inputs, reported for reference only


def run_metrics(y_true, y_pred):
    e = evaluate(y_true, y_pred)
    return {"leak_recall": float(e["leak_detection_recall"]), "leak_precision": float(e["leak_detection_precision"]),
            "f1_normal": float(e["f1"][0]), "f1_weak": float(e["f1"][1]), "f1_severe": float(e["f1"][2]),
            "macro_f1": float(e["macro_f1"]),
            "missed_leaks": int(e["weak_missed_as_normal"][0] + e["severe_missed_as_normal"][0]),
            "false_alarms": int(e["normal_false_alarm"][0]),
            "severity_confusions": int(e["weak_detected_but_called_severe"][0] + e["severe_detected_but_called_weak"][0])}


def summarise(model: str, test: pd.DataFrame) -> dict:
    runs = {int(s): run_metrics(g.y_true.to_numpy(), g.y_pred.to_numpy())
            for s, g in test[test.model == model].groupby("seed")}
    out = {"model": model, "n_runs": len(runs), "per_seed": runs}
    for key in next(iter(runs.values())):
        v = np.array([r[key] for r in runs.values()], dtype=float)
        out[key] = {"mean": float(v.mean()), "sd": float(v.std(ddof=1)) if len(v) > 1 else 0.0,
                    "min": float(v.min()), "max": float(v.max())}
    out["meets_all"] = all(r[k] >= t for r in runs.values() for k, t in CRITERIA.items())
    return out


def main():
    pr = pd.read_csv(RESULT_DIR / "final" / "predictions_all.csv")
    test = pr[pr.split == "test"]
    one = test[(test.model == MAIN) & (test.seed == test[test.model == MAIN].seed.min())]
    counts = np.bincount(one.y_true.to_numpy(), minlength=3)
    out = {
        "note": "question and criteria set 2026-11-26 after the test predictions were saved; saved predictions only",
        "criteria": CRITERIA,
        "rule": "every seed meets every criterion",
        "n_test": {"normal": int(counts[0]), "weak": int(counts[1]), "severe": int(counts[2]), "total": int(counts.sum())},
        "main": summarise(MAIN, test),
        "reference": {m: summarise(m, test) for m in REFERENCE},
    }
    save_json(out, RESULT_DIR / "final" / "criteria_test.json")
    m = out["main"]
    print(f"{MAIN}: meets all criteria in every seed = {m['meets_all']}")
    for k, t in CRITERIA.items():
        print(f"  {k:15s} >= {t:.2f}   mean {m[k]['mean']:.3f}   lowest seed {m[k]['min']:.3f}")
    print(f"  missed leaks {m['missed_leaks']['mean']:.1f}/{counts[1] + counts[2]}, "
          f"false alarms {m['false_alarms']['mean']:.1f}/{counts[0]}, severity confusions {m['severity_confusions']['mean']:.1f}")
    for r in REFERENCE:
        x = out["reference"][r]
        print(f"{r} (reference): meets all = {x['meets_all']}, macro-F1 {x['macro_f1']['mean']:.3f}, "
              f"missed {x['missed_leaks']['mean']:.1f}, false alarms {x['false_alarms']['mean']:.1f}")


if __name__ == "__main__":
    main()
