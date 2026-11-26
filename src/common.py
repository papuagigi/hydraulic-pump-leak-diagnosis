"""Shared paths and small helpers for the hydraulic pump leakage project."""
from __future__ import annotations

import json
import os
import random
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
RAW_ZIP = ROOT / "data" / "raw" / "uci_447_hydraulic.zip"
RAW_DIR = ROOT / "data" / "raw" / "extracted"
PROC_DIR = ROOT / "data" / "processed"
SPLIT_DIR = ROOT / "splits"
RESULT_DIR = ROOT / "results"
FIG_DIR = ROOT / "figures"
CKPT_DIR = ROOT / "checkpoints"
LOG_DIR = ROOT / "logs"
CONFIG_DIR = ROOT / "configs"

UCI_URL = "https://archive.ics.uci.edu/static/public/447/condition+monitoring+of+hydraulic+systems.zip"
UCI_PAGE = "https://archive.ics.uci.edu/dataset/447/condition+monitoring+of+hydraulic+systems"

CLASS_NAMES = ["정상(0)", "약한 누설(1)", "심한 누설(2)"]
CLASS_NAMES_EN = ["normal", "weak", "severe"]
PROFILE_COLS = ["cooler", "valve", "pump", "accumulator", "stable"]

PS1_HZ = 100
FS1_HZ = 10


def ensure_dirs() -> None:
    for d in [PROC_DIR, SPLIT_DIR, RESULT_DIR, FIG_DIR, CKPT_DIR, LOG_DIR, CONFIG_DIR]:
        d.mkdir(parents=True, exist_ok=True)


def set_seed(seed: int) -> None:
    random.seed(seed)
    np.random.seed(seed)
    os.environ["PYTHONHASHSEED"] = str(seed)
    try:
        import torch

        torch.manual_seed(seed)
    except ImportError:
        pass


def save_json(obj, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2, default=_json_default)


def load_json(path: Path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _json_default(o):
    if isinstance(o, (np.integer,)):
        return int(o)
    if isinstance(o, (np.floating,)):
        return float(o)
    if isinstance(o, np.ndarray):
        return o.tolist()
    raise TypeError(type(o))


def load_processed():
    """Return dict with ps1 (N,6000) float32, fs1 (N,600) float32, profile (N,5) int, cycle_id (N,) int (1-based)."""
    d = np.load(PROC_DIR / "hydraulic_ps1_fs1.npz")
    return {k: d[k] for k in d.files}
