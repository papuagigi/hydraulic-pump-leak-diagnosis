"""Check whether the fixed recording order (in each block pump 2 -> 1 -> 0) could explain the flow difference
through slow drift such as oil temperature. TS1 (oil temperature) is used ONLY for this check, never as model input.

Usage:  .venv/bin/python src/confound_check.py
Output: results/confound_check.json
"""
from __future__ import annotations

import sys
import zipfile
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RAW_DIR, RAW_ZIP, RESULT_DIR, SPLIT_DIR, load_processed, save_json  # noqa: E402


def main():
    if not (RAW_DIR / "TS1.txt").exists():
        with zipfile.ZipFile(RAW_ZIP) as zf:
            zf.extract("TS1.txt", RAW_DIR)
    ts = np.loadtxt(RAW_DIR / "TS1.txt", delimiter="\t")
    d = load_processed()
    tab = pd.read_csv(SPLIT_DIR / "split_assignment.csv")
    tab["TS1"] = ts.mean(1)
    tab["F"] = d["fs1"].mean(1)
    st = tab[tab.stable == 0].copy()
    g = st.groupby(["cooler", "valve", "accumulator", "pump"])["TS1"].mean().unstack("pump")
    gf = st.groupby(["cooler", "valve", "accumulator", "pump"])["F"].mean().unstack("pump")
    st["k"] = st.groupby("group_id").cumcount()
    drift = st[st.k < 10].groupby("group_id").apply(
        lambda q: np.polyfit(q.k, q.F, 1)[0] * 9 if len(q) > 2 else np.nan, include_groups=False)
    out = {
        "n_settings": int(len(g)),
        "TS1_weak_minus_normal_q25_q50_q75_C": np.percentile(g[1] - g[0], [25, 50, 75]).round(3).tolist(),
        "TS1_severe_minus_normal_q25_q50_q75_C": np.percentile(g[2] - g[0], [25, 50, 75]).round(3).tolist(),
        "F_weak_minus_normal_q25_q50_q75_lpm": np.percentile(gf[1] - gf[0], [25, 50, 75]).round(3).tolist(),
        "F_severe_minus_normal_q25_q50_q75_lpm": np.percentile(gf[2] - gf[0], [25, 50, 75]).round(3).tolist(),
        "F_change_within_10cycle_group_q25_q50_q75_lpm": np.nanpercentile(drift, [25, 50, 75]).round(4).tolist(),
        "n_settings_flow_lower_weak": int(((gf[1] - gf[0]) < 0).sum()),
        "n_settings_flow_lower_severe": int(((gf[2] - gf[0]) < 0).sum()),
    }
    save_json(out, RESULT_DIR / "confound_check.json")
    print(out)


if __name__ == "__main__":
    main()
