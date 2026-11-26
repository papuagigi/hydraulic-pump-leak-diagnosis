"""Data access: fixed split, sensor selection, train-only normalisation, hand-crafted features."""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import SPLIT_DIR, load_processed  # noqa: E402

# Load-cycle phase boundaries (seconds) read off the PS1/FS1 mean profile (steps at ~9.5, 19, 29, 39, 49 s).
PHASES_S = [(0.0, 9.5), (9.5, 19.0), (19.0, 29.0), (29.0, 39.0), (39.0, 49.0), (49.0, 60.0)]


def load_split_table() -> pd.DataFrame:
    return pd.read_csv(SPLIT_DIR / "split_assignment.csv")


def get_arrays():
    """Return P (N,6000), F (N,600), y (N,), table (N rows, cycle order)."""
    d = load_processed()
    tab = load_split_table()
    assert (tab["cycle_id"].to_numpy() == d["cycle_id"]).all()
    y = d["profile"][:, 2].astype(np.int64)
    return d["ps1"], d["fs1"], y, tab


class Normaliser:
    """Per-sensor normalisation whose statistics come from the training rows only.

    mode="scalar":  one mean/std per sensor (keeps the load-cycle shape).
    mode="timestep": mean/std per time index (removes the common load profile, keeps deviations).
    """

    def __init__(self, mode: str = "scalar"):
        assert mode in ("scalar", "timestep")
        self.mode = mode
        self.stats = {}

    def fit(self, name: str, x_train: np.ndarray) -> "Normaliser":
        if self.mode == "scalar":
            mu, sd = float(x_train.mean()), float(x_train.std())
        else:
            mu, sd = x_train.mean(0), x_train.std(0)
            sd = np.maximum(sd, 1e-3 * float(x_train.std()))
        self.stats[name] = (mu, sd)
        return self

    def transform(self, name: str, x: np.ndarray) -> np.ndarray:
        mu, sd = self.stats[name]
        return ((x - mu) / sd).astype(np.float32)


def split_indices(tab: pd.DataFrame) -> dict:
    return {s: np.where(tab["split"].to_numpy() == s)[0] for s in ("train", "val", "test")}


# ---------------- hand-crafted features for the baseline ----------------

def _phase_slices(hz: int):
    return [slice(int(a * hz), int(b * hz)) for a, b in PHASES_S]


def sensor_features(x: np.ndarray, hz: int, prefix: str) -> pd.DataFrame:
    feats = {
        f"{prefix}_mean": x.mean(1), f"{prefix}_std": x.std(1), f"{prefix}_min": x.min(1), f"{prefix}_max": x.max(1),
    }
    for q in (5, 25, 50, 75, 95):
        feats[f"{prefix}_p{q}"] = np.percentile(x, q, axis=1)
    for i, sl in enumerate(_phase_slices(hz)):
        seg = x[:, sl]
        feats[f"{prefix}_ph{i}_mean"] = seg.mean(1)
        feats[f"{prefix}_ph{i}_std"] = seg.std(1)
    return pd.DataFrame(feats)


def feature_table(P: np.ndarray, F: np.ndarray, sensors: str) -> pd.DataFrame:
    parts = []
    if "P" in sensors:
        parts.append(sensor_features(P, 100, "P"))
    if "F" in sensors:
        parts.append(sensor_features(F, 10, "F"))
    return pd.concat(parts, axis=1)
