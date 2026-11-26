"""Collect every number shown on the slides into report/deck_data.json (single source for the deck builder).

Usage:  .venv/bin/python src/export_deck_data.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import CONFIG_DIR, RESULT_DIR, ROOT, load_json, save_json  # noqa: E402

FIN = RESULT_DIR / "final"
INIT = RESULT_DIR / "initial"


def _n(v):
    """Format a seed-averaged count: integers without decimals, otherwise one decimal."""
    return str(int(round(v))) if abs(v - round(v)) < 1e-9 else f"{v:.1f}"


def _clean(o):
    """Replace NaN/inf with None so the file is strict JSON for the Node builder."""
    if isinstance(o, dict):
        return {k: _clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple)):
        return [_clean(v) for v in o]
    if isinstance(o, (float, np.floating)) and not np.isfinite(o):
        return None
    if isinstance(o, np.integer):
        return int(o)
    if isinstance(o, np.floating):
        return float(o)
    return o


def main():
    audit = load_json(RESULT_DIR / "data_audit.json")
    split = load_json(RESULT_DIR / "split_summary.json")
    cfg = load_json(CONFIG_DIR / "final_config.json")
    D = {}
    D["audit"] = {
        "zip_bytes": audit["source"]["zip_bytes"], "sha256": audit["source"]["zip_sha256"],
        "rows": audit["line_counts"]["PS1.txt"], "n_nan": audit["PS1"]["n_nan"] + audit["FS1"]["n_nan"] +
        audit["PS1"]["n_inf"] + audit["FS1"]["n_inf"],
        "ps1_min": round(audit["PS1"]["min"], 2), "ps1_max": round(audit["PS1"]["max"], 2),
        "fs1_min": round(audit["FS1"]["min"], 2), "fs1_max": round(audit["FS1"]["max"], 2),
        "ps1_z4": audit["PS1"]["n_cycles_mean_absz_gt4"], "fs1_z4": audit["FS1"]["n_cycles_mean_absz_gt4"],
        "class_counts": [audit["profile_unique"]["pump"][k] for k in ("0", "1", "2")],
    }
    sp = {"n_groups": split["n_groups_contiguous"], "n_units": split["n_setting_units"],
          "len_counts": {str(k): v for k, v in split["group_length_counts"].items()},
          "group_overlap": sum(split["group_overlap_between_splits"].values()),
          "setting_overlap": sum(split["setting_overlap_between_splits"].values())}
    for k in ("train", "val", "test"):
        r = split["per_split"][k]
        sp[k] = {"c": [r["cycles_by_pump"][str(i)] for i in range(3)], "g": [r["groups_by_pump"][str(i)] for i in range(3)],
                 "total": r["cycles_total"], "stable1": r["stable1_cycles"],
                 "units": sum(r["units_by_pump"].values())}
    D["split"] = sp

    st = pd.read_csv(RESULT_DIR / "sample_cycles_table.csv")
    ids = sorted(st.cycle_id.unique(), key=lambda c: st[st.cycle_id == c].pump_label.iloc[0])
    rows = []
    for t in [0, 10, 20, 30, 40, 50]:
        r = {"t": int(t)}
        for c in ids:
            q = st[(st.cycle_id == c) & (st.t_s == t)].iloc[0]
            r[str(c)] = {"P": float(q.PS1_bar), "F": float(q.FS1_lpm)}
        rows.append(r)
    D["samples"] = {"ids": [str(c) for c in ids], "rows": rows}

    # initial experiments
    it = pd.read_csv(INIT / "initial_table.csv")
    D["initial"] = {r.tag: {"mean": r.val_f1_mean, "sd": r.val_f1_sd, "weak_missed": r.weak_missed_mean, "fa": r.fa_mean,
                            "best_epochs": json.loads(r.best_epochs)} for r in it.itertuples()}
    b = load_json(INIT / "B_baselines.json")
    D["baseline_val"] = {s: {"lr": b[f"lr_{s}"]["per_C"][str(b[f"lr_{s}"]["best_C"])]["macro_f1"],
                             "lr_C": b[f"lr_{s}"]["best_C"], "rf": b[f"rf_{s}"]["val_macro_f1_mean"],
                             "majority": b[f"majority_{s}"]["macro_f1"]} for s in ("P", "F", "PF")}
    D["recipe"] = {**cfg["recipe"], "seeds": cfg["seeds"]}

    runs = load_json(FIN / "runs.json")
    D["params"] = {s: runs[f"CNN_{s}_seed0"]["n_params"] for s in ("P", "F", "PF")}
    D["best_epochs"] = {s: [runs[f"CNN_{s}_seed{k}"]["best_epoch"] for k in cfg["seeds"]] for s in ("P", "F", "PF")}
    D["train_time"] = {s: float(np.mean([runs[f"CNN_{s}_seed{k}"]["train_time_s"] for k in cfg["seeds"]])) for s in ("P", "F", "PF")}
    D["lr_C_final"] = {s: runs[f"LR_{s}"]["best_C"] for s in ("P", "F", "PF")}

    summ = pd.read_json(FIN / "summary_test.json")
    summ_val = pd.read_json(FIN / "summary_val.json")
    D["test"] = {r["model"]: {k: (v if not isinstance(v, (np.floating, np.integer)) else v.item()) for k, v in r.items()}
                 for r in summ.to_dict("records")}
    D["val_final"] = {r["model"]: {"macro_f1_mean": r["macro_f1_mean"], "macro_f1_sd": r["macro_f1_sd"]}
                      for r in summ_val.to_dict("records")}
    pc = pd.read_csv(FIN / "paired_changes_test.csv")
    D["paired_mean"] = {p: g.drop(columns=["pair"]).dropna(axis=1, how="all").mean(numeric_only=True).to_dict()
                        for p, g in pc.groupby("pair")}
    D["paired_runs"] = {p: g.drop(columns=["pair"]).dropna(axis=1, how="all").to_dict("records") for p, g in pc.groupby("pair")}
    D["paired_ens"] = load_json(FIN / "paired_changes_ensemble_test.json")
    D["ensemble"] = load_json(FIN / "ensemble_metrics_test.json")
    D["boot"] = load_json(FIN / "bootstrap_test.json")
    D["reps"] = load_json(FIN / "representative_cases.json")
    wt = FIN / "walkthrough.json"
    D["walk"] = load_json(wt) if wt.exists() else None
    e = pd.read_csv(FIN / "error_by_component_test.csv")
    D["err"] = e.to_dict("records")
    D["confound"] = load_json(RESULT_DIR / "confound_check.json")
    tab = pd.read_csv(ROOT / "splits" / "split_assignment.csv").set_index("cycle_id")
    fa_ids = D["reps"]["C_normal_FA_by_P_not_PF"]["candidate_ids"]
    vc = tab.loc[fa_ids, "group_id"].value_counts()
    g0 = int(vc.index[0]); r0 = tab[tab.group_id == g0].iloc[0]
    D["fa_groups"] = {"n_cycles": len(fa_ids), "top_group": g0, "top_count": int(vc.iloc[0]), "n_groups": int(len(vc)),
                      "top_setting": f"냉각기 {int(r0.cooler)}%·밸브 {int(r0.valve)}%·축압기 {int(r0.accumulator)} bar"}
    # high-pressure / low-flow state at cooler 3 (20-49 s window): counts per split and pump class
    from common import load_processed
    pd_ = load_processed()
    fmid = pd_["fs1"][:, 200:490].mean(1); pmid = pd_["ps1"][:, 2000:4900].mean(1)
    tb = pd.read_csv(ROOT / "splits" / "split_assignment.csv")
    low = tb[fmid < 3]
    D["regime"] = {sp: [int(((low.split == sp) & (low.pump == k)).sum()) for k in range(3)] for sp in ("train", "val", "test")}
    for key in ("A_leak_missed_by_P_detected_by_PF", "E_weak_called_severe_by_P_not_PF"):
        c = D["reps"][key].get("cycle_id")
        if c:
            D["reps"][key]["P_mid_bar"] = round(float(pmid[c - 1]), 1)
            D["reps"][key]["F_mid_lpm"] = round(float(fmid[c - 1]), 2)
    # where the pressure-only model confused severity (per-seed sums / 5) and how many confused cycles are in that state
    prd = pd.read_csv(FIN / "predictions_all.csv")
    tp = prd[(prd.split == "test") & (prd.model == "CNN_P")].merge(tb, on="cycle_id", suffixes=("", "_t"))
    sv = tp[(tp.y_true > 0) & (tp.y_pred > 0) & (tp.y_true != tp.y_pred)]
    ns = tp.seed.nunique()
    ids = sv.cycle_id.unique()
    D["sev_P"] = {"per_seed": round(len(sv) / ns, 1), "cooler3": round(float((sv.cooler == 3).sum()) / ns, 1),
                  "valve73": round(float((sv.valve == 73).sum()) / ns, 1), "n_cycles": int(len(ids)),
                  "n_cycles_in_state": int((fmid[ids - 1] < 3).sum())}
    D["err_rate"] = pd.read_csv(FIN / "error_rate_by_component_test.csv").to_dict("records")
    T, PM, B = D["test"], D["paired_mean"], D["boot"]
    pp = PM["CNN_P->CNN_PF"]
    D["summary_bullets"] = [
        f"약한 누설을 정상으로 놓친 운전은 압력 단독에서 이미 0/{T['CNN_P']['n_weak']}였다. 그래서 유량을 더해도 줄어들 여지가 없었다(가설과 다른 결과). "
        f"유량을 더해 줄어든 것은 정상 오경보({_n(T['CNN_P']['normal_FA_mean'])}→{_n(T['CNN_PF']['normal_FA_mean'])}건/112)와 "
        f"약한↔심한 심각도 혼동({_n(pp['severity_wrong_by_CNN_P_fixed_by_CNN_PF'])}건 해소, 새 오류 {_n(pp['severity_right_by_CNN_P_wrong_by_CNN_PF'])}건)이다.",
        f"유량 단독 CNN만으로 macro-F1 {T['CNN_F']['macro_f1_mean']:.3f}: 개선의 대부분은 유량 자체에서 왔다. "
        f"두 센서 결합의 추가 이득은 +{B['diff_CNN_PF_minus_CNN_F_macro_f1']['point']:.3f} "
        f"[{B['diff_CNN_PF_minus_CNN_F_macro_f1']['ci95'][0]:.3f}, {B['diff_CNN_PF_minus_CNN_F_macro_f1']['ci95'][1]:.3f}]로 작다.",
        f"test는 학습 때 한 번도 없던 부품 설정 조합 {D['split']['test']['units']}개(운전 그룹 {sum(D['split']['test']['g'])}개)이다. "
        f"같은 시험 장비 안의 결과이며, 새 장비·실제 공장에서는 검증하지 않았다.",
    ]
    extra = ROOT / "report" / "deck_text.json"
    if extra.exists():
        D.update(load_json(extra))
    save_json(_clean(D), ROOT / "report" / "deck_data.json")
    print("wrote report/deck_data.json with keys:", list(D))


if __name__ == "__main__":
    main()
