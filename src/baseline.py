"""Simple baseline: hand-crafted summary features + multinomial logistic regression (and a random forest as a
non-linear reference). Feature scaling statistics are fitted on the training split only (inside the Pipeline).
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from data import feature_table, get_arrays, split_indices  # noqa: E402
from metrics import evaluate  # noqa: E402

LR_C_GRID = [0.01, 0.1, 1.0, 10.0, 100.0, 1000.0]


def make_lr(C: float):
    return make_pipeline(StandardScaler(), LogisticRegression(C=C, class_weight="balanced", max_iter=5000))


def make_rf(seed: int):
    return RandomForestClassifier(n_estimators=500, min_samples_leaf=2, class_weight="balanced",
                                  random_state=seed, n_jobs=-1)


def load_features(sensors: str):
    P, F, y, tab = get_arrays()
    X = feature_table(P, F, sensors).to_numpy()
    return X, y, tab, split_indices(tab)


def tune_lr_on_val(sensors: str) -> dict:
    """Pick C by validation macro-F1 (train-only fitting). Returns per-C val results and the chosen C."""
    X, y, tab, idx = load_features(sensors)
    tr, va = idx["train"], idx["val"]
    res = {}
    for C in LR_C_GRID:
        m = make_lr(C).fit(X[tr], y[tr])
        res[C] = evaluate(y[va], m.predict(X[va]))
    best_C = max(LR_C_GRID, key=lambda c: (res[c]["macro_f1"], -c))  # tie -> stronger regularisation
    return {"per_C": {str(c): res[c] for c in LR_C_GRID}, "best_C": best_C}
