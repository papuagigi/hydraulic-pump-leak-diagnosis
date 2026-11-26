"""Shared test setup: project paths, and skips for tests that need data, results, or checkpoints.

Run all tests from the project root:  python -m unittest discover -s tests -v
"""
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"
if str(SRC) not in sys.path:          # works with or without `pip install -e .`
    sys.path.insert(0, str(SRC))

HAS_DATA = (ROOT / "data" / "processed" / "hydraulic_ps1_fs1.npz").exists()
HAS_RAW = (ROOT / "data" / "raw" / "extracted" / "PS1.txt").exists()
HAS_RESULTS = (ROOT / "results" / "final" / "predictions_all.csv").exists() and \
    (ROOT / "checkpoints" / "final" / "CNN_PF_seed0.pt").exists()

needs_data = unittest.skipUnless(HAS_DATA, "data/processed missing: run `python src/prepare_data.py` first")
needs_raw = unittest.skipUnless(HAS_RAW, "data/raw/extracted missing: run `python src/prepare_data.py` first")
needs_results = unittest.skipUnless(HAS_RESULTS, "results/final or checkpoints/final missing: run `python src/run_final.py`")
