"""How well each CNN tells weak leaks apart (test set), with the same group bootstrap as analyze.py.

Added on 2026-11-26 for the rewritten report. It reads the saved test predictions only: no training, no tuning.
The question comes from the team's topic proposal (2026-11-11): "does adding flow help distinguish weak leaks?"

Usage:  .venv/bin/python src/weak_leak_analysis.py
Output: results/final/weak_leak_test.json
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RESULT_DIR, SPLIT_DIR, save_json  # noqa: E402

N_BOOT, SEED = 2000, 0                      # same as analyze.py
MODELS = ["CNN_P", "CNN_F", "CNN_PF"]
PAIRS = [("CNN_P", "CNN_PF"), ("CNN_P", "CNN_F"), ("CNN_F", "CNN_PF")]
NAMES = ["weak_recall", "weak_precision", "weak_f1", "weak_not_identified", "weak_called_severe", "weak_called_normal"]


def weak_stats(y: np.ndarray, p: np.ndarray) -> list[float]:
    tp = np.sum((y == 1) & (p == 1))
    n_true, n_pred = np.sum(y == 1), np.sum(p == 1)
    rec = tp / n_true
    prec = tp / n_pred if n_pred else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return [rec, prec, f1, float(n_true - tp), float(np.sum((y == 1) & (p == 2))), float(np.sum((y == 1) & (p == 0)))]


def main() -> None:
    pr = pd.read_csv(RESULT_DIR / "final" / "predictions_all.csv")
    tab = pd.read_csv(SPLIT_DIR / "split_assignment.csv")
    sub = pr[(pr.split == "test") & pr.model.isin(MODELS)].merge(tab[["cycle_id", "group_id"]], on="cycle_id")
    groups = sub.drop_duplicates("cycle_id")[["cycle_id", "group_id", "y_true"]]
    g_by_cls = {k: groups[groups.y_true == k].group_id.unique() for k in range(3)}
    cyc_of_group = groups.groupby("group_id").cycle_id.apply(list).to_dict()
    ytrue = groups.set_index("cycle_id").y_true
    pred = {(m, s): g.set_index("cycle_id").y_pred for (m, s), g in sub.groupby(["model", "seed"])}

    def stat(cids):                          # seed-averaged statistics per model
        y = ytrue.loc[cids].to_numpy()
        return {m: np.mean([weak_stats(y, p.loc[cids].to_numpy()) for (mm, s), p in pred.items() if mm == m], axis=0)
                for m in MODELS}

    all_c = groups.cycle_id.tolist()
    point = stat(all_c)
    y_all = ytrue.loc[all_c].to_numpy()
    per_seed = {m: {int(s): dict(zip(NAMES, map(float, weak_stats(y_all, p.loc[all_c].to_numpy()))))
                    for (mm, s), p in pred.items() if mm == m} for m in MODELS}
    rng = np.random.default_rng(SEED)
    boots = []
    for _ in range(N_BOOT):
        cids = [c for k in range(3) for gid in rng.choice(g_by_cls[k], size=len(g_by_cls[k]), replace=True)
                for c in cyc_of_group[gid]]
        boots.append(stat(cids))
    out = {"note": "added 2026-11-26; saved test predictions only; group bootstrap within class, seed 0",
           "n_boot": N_BOOT, "n_weak_test": int(np.sum(ytrue == 1)), "per_seed": per_seed}
    for m in MODELS:
        for i, n in enumerate(NAMES):
            arr = np.array([b[m][i] for b in boots])
            out[f"{m}_{n}"] = {"point": float(point[m][i]), "ci95": [float(np.percentile(arr, 2.5)), float(np.percentile(arr, 97.5))]}
    for a, b in PAIRS:
        for i, n in enumerate(NAMES):
            arr = np.array([bb[b][i] - bb[a][i] for bb in boots])
            out[f"diff_{b}_minus_{a}_{n}"] = {"point": float(point[b][i] - point[a][i]),
                                              "ci95": [float(np.percentile(arr, 2.5)), float(np.percentile(arr, 97.5))]}
    save_json(out, RESULT_DIR / "final" / "weak_leak_test.json")
    for m in MODELS:
        print(m, {n: round(out[f"{m}_{n}"]["point"], 3) for n in NAMES})
    for a, b in PAIRS:
        print(f"{b}-{a}", {n: (round(out[f'diff_{b}_minus_{a}_{n}']['point'], 3),
                                [round(v, 3) for v in out[f'diff_{b}_minus_{a}_{n}']['ci95']]) for n in NAMES[:4]})


if __name__ == "__main__":
    main()
