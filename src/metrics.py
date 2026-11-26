"""Evaluation metrics focused on the research question (missed weak leaks, false alarms on normal pumps)."""
from __future__ import annotations

import numpy as np
from sklearn.metrics import confusion_matrix, f1_score, precision_recall_fscore_support


def evaluate(y_true: np.ndarray, y_pred: np.ndarray) -> dict:
    cm = confusion_matrix(y_true, y_pred, labels=[0, 1, 2])
    p, r, f, s = precision_recall_fscore_support(y_true, y_pred, labels=[0, 1, 2], zero_division=0)
    n0, n1, n2 = cm.sum(1)
    out = {
        "macro_f1": float(f1_score(y_true, y_pred, average="macro", labels=[0, 1, 2], zero_division=0)),
        "accuracy": float((y_true == y_pred).mean()),
        "precision": p.tolist(), "recall": r.tolist(), "f1": f.tolist(), "support": s.tolist(),
        "confusion": cm.tolist(),
        # research-question counts (numerator, denominator)
        "weak_missed_as_normal": [int(cm[1, 0]), int(n1)],
        "normal_false_alarm": [int(cm[0, 1] + cm[0, 2]), int(n0)],
        "severe_missed_as_normal": [int(cm[2, 0]), int(n2)],
        "weak_detected_but_called_severe": [int(cm[1, 2]), int(n1)],
        "severe_detected_but_called_weak": [int(cm[2, 1]), int(n2)],
    }
    leak_true = y_true > 0
    leak_pred = y_pred > 0
    out["leak_detection_recall"] = float((leak_true & leak_pred).sum() / max(leak_true.sum(), 1))
    out["leak_detection_precision"] = float((leak_true & leak_pred).sum() / max(leak_pred.sum(), 1))
    return out
