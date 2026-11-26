"""Step 1: download (if needed) the official UCI archive, extract PS1/FS1/profile, audit, and cache as npz.

Usage:  .venv/bin/python src/prepare_data.py
Outputs: data/processed/hydraulic_ps1_fs1.npz, results/data_audit.json
"""
from __future__ import annotations

import hashlib
import sys
import urllib.request
import zipfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import (PROC_DIR, PROFILE_COLS, RAW_DIR, RAW_ZIP, RESULT_DIR, UCI_URL,  # noqa: E402
                    ensure_dirs, save_json)

NEEDED = ["PS1.txt", "FS1.txt", "profile.txt", "description.txt", "documentation.txt"]


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def fetch_and_extract() -> dict:
    RAW_ZIP.parent.mkdir(parents=True, exist_ok=True)
    if not RAW_ZIP.exists():
        print(f"downloading {UCI_URL}")
        urllib.request.urlretrieve(UCI_URL, RAW_ZIP)
    with zipfile.ZipFile(RAW_ZIP) as zf:
        bad = zf.testzip()
        if bad is not None:
            raise RuntimeError(f"CRC failure in {bad}")
        members = {i.filename: i.file_size for i in zf.infolist()}
        RAW_DIR.mkdir(parents=True, exist_ok=True)
        for name in NEEDED:
            if not (RAW_DIR / name).exists():
                zf.extract(name, RAW_DIR)
    return {"zip_sha256": sha256(RAW_ZIP), "zip_bytes": RAW_ZIP.stat().st_size,
            "zip_members": members, "crc_ok": True}


def load_txt(name: str) -> np.ndarray:
    arr = np.loadtxt(RAW_DIR / name, delimiter="\t", dtype=np.float64)
    return arr


def describe(arr: np.ndarray) -> dict:
    return {
        "shape": list(arr.shape),
        "n_nan": int(np.isnan(arr).sum()),
        "n_inf": int(np.isinf(arr).sum()),
        "min": float(np.nanmin(arr)),
        "max": float(np.nanmax(arr)),
        "mean": float(np.nanmean(arr)),
        "p001": float(np.nanpercentile(arr, 0.1)),
        "p999": float(np.nanpercentile(arr, 99.9)),
    }


def main() -> None:
    ensure_dirs()
    audit = {"source": fetch_and_extract()}

    # Line counts straight from the text files (row correspondence check before parsing).
    line_counts = {}
    for name in ["PS1.txt", "FS1.txt", "profile.txt"]:
        with open(RAW_DIR / name, "rb") as f:
            line_counts[name] = sum(1 for _ in f)
    audit["line_counts"] = line_counts

    ps1 = load_txt("PS1.txt")
    fs1 = load_txt("FS1.txt")
    prof = load_txt("profile.txt")
    assert ps1.shape[0] == fs1.shape[0] == prof.shape[0], "row mismatch between files"
    assert ps1.shape[1] == 6000 and fs1.shape[1] == 600 and prof.shape[1] == 5

    audit["PS1"] = describe(ps1)
    audit["FS1"] = describe(fs1)
    # Per-cycle summaries to detect anomalous cycles (e.g. flatlines, spikes).
    for name, arr in [("PS1", ps1), ("FS1", fs1)]:
        cyc_std = arr.std(axis=1)
        cyc_mean = arr.mean(axis=1)
        z_mean = (cyc_mean - cyc_mean.mean()) / cyc_mean.std()
        audit[name]["n_cycles_zero_std"] = int((cyc_std < 1e-9).sum())
        audit[name]["n_cycles_negative_values"] = int((arr < 0).any(axis=1).sum())
        audit[name]["n_cycles_mean_absz_gt4"] = int((np.abs(z_mean) > 4).sum())
        audit[name]["cycle_mean_range"] = [float(cyc_mean.min()), float(cyc_mean.max())]
        audit[name]["n_duplicate_rows"] = int(arr.shape[0] - np.unique(arr, axis=0).shape[0])

    prof_int = prof.astype(int)
    assert np.allclose(prof, prof_int)
    audit["profile_unique"] = {c: {str(v): int((prof_int[:, i] == v).sum())
                                   for v in np.unique(prof_int[:, i])}
                               for i, c in enumerate(PROFILE_COLS)}

    cycle_id = np.arange(1, ps1.shape[0] + 1)
    np.savez_compressed(PROC_DIR / "hydraulic_ps1_fs1.npz",
                        ps1=ps1.astype(np.float32), fs1=fs1.astype(np.float32),
                        profile=prof_int, cycle_id=cycle_id)
    save_json(audit, RESULT_DIR / "data_audit.json")
    print("rows:", line_counts)
    print("PS1:", audit["PS1"])
    print("FS1:", audit["FS1"])
    print("profile:", audit["profile_unique"])


if __name__ == "__main__":
    main()
