"""Step 2: build contiguous-setting groups and a fixed group-level train/val/test split.

Grouping rule (from the task): consecutive cycles whose (cooler, valve, pump, accumulator) settings are identical
form one group. The stable flag is NOT used to cut groups.

Stricter assignment unit: groups that share the identical 4-component setting (even if not contiguous) are assigned
to the same split ("setting unit"). This guarantees that no group spans splits AND that no test setting combination
was seen during training.

The three long warm-up units (>= 200 cycles, all pump=0) are forced into train, because a single 200+ cycle unit
would dominate the validation/test normal class. Remaining units are assigned per pump class with target
60/20/20 (train/val/test by unit count) using a seeded random search that balances cooler/valve/accumulator levels.

Usage:  .venv/bin/python src/make_split.py
Outputs: splits/split_assignment.csv, splits/{train,val,test}_cycle_ids.txt, results/split_summary.json
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RESULT_DIR, SPLIT_DIR, ensure_dirs, load_processed, save_json  # noqa: E402

SPLIT_SEED = 2026
N_TRIALS = 20000
TARGET = {"train": 0.6, "val": 0.2, "test": 0.2}
LONG_UNIT_MIN = 200


def build_table() -> pd.DataFrame:
    d = load_processed()
    p = d["profile"]
    df = pd.DataFrame(p, columns=["cooler", "valve", "pump", "accumulator", "stable"])
    df.insert(0, "cycle_id", d["cycle_id"])
    key = p[:, :4]
    change = np.r_[True, (key[1:] != key[:-1]).any(1)]
    df["group_id"] = np.cumsum(change) - 1
    setting = df[["cooler", "valve", "pump", "accumulator"]].astype(str).agg("-".join, axis=1)
    df["setting"] = setting
    codes, _ = pd.factorize(setting)  # in order of first appearance
    df["unit_id"] = codes
    return df


def balance_score(units: pd.DataFrame, assign: dict) -> float:
    s = 0.0
    for k, uk in units.groupby("pump"):
        lab = uk["unit_id"].map(assign)
        free = lab.index[~uk["forced"].values]
        for f in ["cooler", "valve", "accumulator"]:
            overall = uk.loc[free, f].value_counts(normalize=True)
            for sp in ["val", "test"]:
                sel = uk.loc[free][lab.loc[free] == sp]
                if len(sel) == 0:
                    return 1e9
                dist = sel[f].value_counts(normalize=True).reindex(overall.index, fill_value=0)
                s += float(np.abs(dist - overall).sum())
        # cycle-count fraction among non-forced units
        n_free = uk.loc[free, "n_cycles"].sum()
        for sp in ["val", "test"]:
            frac = uk.loc[free][lab.loc[free] == sp]["n_cycles"].sum() / n_free
            s += 4.0 * abs(frac - TARGET[sp])
    return s


def main() -> None:
    ensure_dirs()
    df = build_table()
    units = (df.groupby("unit_id")
               .agg(n_cycles=("cycle_id", "size"), n_groups=("group_id", "nunique"),
                    cooler=("cooler", "first"), valve=("valve", "first"), pump=("pump", "first"),
                    accumulator=("accumulator", "first"), max_group_len=("group_id", lambda g: g.value_counts().max()))
               .reset_index())
    units["forced"] = units["max_group_len"] >= LONG_UNIT_MIN

    rng = np.random.default_rng(SPLIT_SEED)
    best, best_score = None, np.inf
    for _ in range(N_TRIALS):
        assign = {}
        for k, uk in units.groupby("pump"):
            forced = uk[uk["forced"]]["unit_id"].tolist()
            free = uk[~uk["forced"]]["unit_id"].to_numpy().copy()
            rng.shuffle(free)
            n = len(free)
            n_test = int(round(n * TARGET["test"]))
            n_val = int(round(n * TARGET["val"]))
            for u in forced:
                assign[u] = "train"
            for u in free[:n_test]:
                assign[u] = "test"
            for u in free[n_test:n_test + n_val]:
                assign[u] = "val"
            for u in free[n_test + n_val:]:
                assign[u] = "train"
        sc = balance_score(units, assign)
        if sc < best_score:
            best, best_score = assign, sc
    df["split"] = df["unit_id"].map(best)
    units["split"] = units["unit_id"].map(best)

    # ---- checks ----
    grp_splits = df.groupby("group_id")["split"].nunique()
    unit_splits = df.groupby("unit_id")["split"].nunique()
    setting_overlap = {}
    for a, b in [("train", "val"), ("train", "test"), ("val", "test")]:
        sa = set(df.loc[df.split == a, "setting"])
        sb = set(df.loc[df.split == b, "setting"])
        setting_overlap[f"{a}&{b}"] = len(sa & sb)
    group_overlap = {}
    for a, b in [("train", "val"), ("train", "test"), ("val", "test")]:
        ga = set(df.loc[df.split == a, "group_id"])
        gb = set(df.loc[df.split == b, "group_id"])
        group_overlap[f"{a}&{b}"] = len(ga & gb)

    per_class = {}
    for sp in ["train", "val", "test"]:
        sub = df[df.split == sp]
        per_class[sp] = {
            "cycles_total": int(len(sub)),
            "cycles_by_pump": {int(k): int(v) for k, v in sub["pump"].value_counts().sort_index().items()},
            "groups_by_pump": {int(k): int(v) for k, v in sub.groupby("pump")["group_id"].nunique().sort_index().items()},
            "units_by_pump": {int(k): int(v) for k, v in sub.groupby("pump")["unit_id"].nunique().sort_index().items()},
            "stable1_cycles": int((sub["stable"] == 1).sum()),
            "cooler_levels": sorted(map(int, sub["cooler"].unique())),
            "valve_levels": sorted(map(int, sub["valve"].unique())),
            "acc_levels": sorted(map(int, sub["accumulator"].unique())),
        }
    summary = {
        "split_seed": SPLIT_SEED, "n_trials": N_TRIALS, "best_balance_score": best_score,
        "n_groups_contiguous": int(df["group_id"].nunique()),
        "group_length_counts": {int(k): int(v) for k, v in df.groupby("group_id").size().value_counts().sort_index().items()},
        "n_setting_units": int(df["unit_id"].nunique()),
        "forced_train_units": units[units["forced"]][["unit_id", "cooler", "valve", "pump", "accumulator", "n_cycles"]].to_dict("records"),
        "max_splits_per_group": int(grp_splits.max()),
        "max_splits_per_unit": int(unit_splits.max()),
        "group_overlap_between_splits": group_overlap,
        "setting_overlap_between_splits": setting_overlap,
        "per_split": per_class,
    }
    assert summary["max_splits_per_group"] == 1 and all(v == 0 for v in group_overlap.values())

    df.drop(columns=["setting"]).to_csv(SPLIT_DIR / "split_assignment.csv", index=False)
    for sp in ["train", "val", "test"]:
        np.savetxt(SPLIT_DIR / f"{sp}_cycle_ids.txt", df.loc[df.split == sp, "cycle_id"].to_numpy(), fmt="%d")
    units.to_csv(SPLIT_DIR / "setting_units.csv", index=False)
    save_json(summary, RESULT_DIR / "split_summary.json")
    import json
    print(json.dumps(summary, ensure_ascii=False, indent=1, default=str))


if __name__ == "__main__":
    main()
