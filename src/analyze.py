"""Analyse the frozen final runs on the fixed test split (no training, no tuning here).

Usage:  .venv/bin/python src/analyze.py
Inputs : results/final/predictions_all.csv, results/final/runs.json, splits/split_assignment.csv
Outputs: results/final/metrics_per_run.csv, summary_table.csv, key_counts.csv, paired_changes.csv,
         ensemble_metrics.json, bootstrap_diff.json, error_by_component.csv, representative_cases.json
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RESULT_DIR, SPLIT_DIR, save_json  # noqa: E402
from metrics import evaluate  # noqa: E402

FIN = RESULT_DIR / "final"
DL = ["CNN_P", "CNN_F", "CNN_PF"]
ALL_MODELS = ["LR_P", "LR_F", "LR_PF", "RF_P", "RF_F", "RF_PF"] + DL
N_BOOT = 2000


def load():
    pr = pd.read_csv(FIN / "predictions_all.csv")
    tab = pd.read_csv(SPLIT_DIR / "split_assignment.csv")
    return pr, tab


def per_run_metrics(pr: pd.DataFrame, split: str) -> pd.DataFrame:
    rows = []
    for (m, s), g in pr[pr.split == split].groupby(["model", "seed"]):
        e = evaluate(g.y_true.to_numpy(), g.y_pred.to_numpy())
        rows.append({"model": m, "seed": s, "macro_f1": e["macro_f1"], "accuracy": e["accuracy"],
                     **{f"prec_{k}": e["precision"][k] for k in range(3)},
                     **{f"rec_{k}": e["recall"][k] for k in range(3)},
                     "weak_missed": e["weak_missed_as_normal"][0], "n_weak": e["weak_missed_as_normal"][1],
                     "normal_FA": e["normal_false_alarm"][0], "n_normal": e["normal_false_alarm"][1],
                     "severe_missed": e["severe_missed_as_normal"][0], "n_severe": e["severe_missed_as_normal"][1],
                     "weak_as_severe": e["weak_detected_but_called_severe"][0],
                     "severe_as_weak": e["severe_detected_but_called_weak"][0],
                     "leak_det_recall": e["leak_detection_recall"],
                     "cm": e["confusion"]})
    return pd.DataFrame(rows)


def summarise(per: pd.DataFrame) -> pd.DataFrame:
    cols = ["macro_f1", "accuracy", "prec_0", "prec_1", "prec_2", "rec_0", "rec_1", "rec_2",
            "weak_missed", "normal_FA", "severe_missed", "weak_as_severe", "severe_as_weak", "leak_det_recall"]
    out = []
    for m in ALL_MODELS:
        g = per[per.model == m]
        if g.empty:
            continue
        r = {"model": m, "n_runs": len(g)}
        for c in cols:
            v = g[c].to_numpy(dtype=float)
            r[f"{c}_mean"] = v.mean()
            r[f"{c}_sd"] = v.std(ddof=1) if len(v) > 1 else 0.0
            if len(v) > 1:
                h = stats.t.ppf(0.975, len(v) - 1) * r[f"{c}_sd"] / np.sqrt(len(v))
                r[f"{c}_ci95"] = [v.mean() - h, v.mean() + h]
            r[f"{c}_runs"] = v.tolist()
        r["n_weak"], r["n_normal"], r["n_severe"] = int(g.n_weak.iloc[0]), int(g.n_normal.iloc[0]), int(g.n_severe.iloc[0])
        r["cm_sum"] = np.sum(np.array(g.cm.tolist()), axis=0).tolist()
        out.append(r)
    return pd.DataFrame(out)


def ensemble(pr: pd.DataFrame, split: str) -> dict:
    """Seed-ensemble: average class probabilities over seeds of the same model."""
    out = {}
    sub = pr[pr.split == split]
    for m in ALL_MODELS:
        g = sub[sub.model == m]
        if g.empty:
            continue
        avg = g.groupby("cycle_id")[["p0", "p1", "p2", "y_true"]].mean().sort_index()
        yp = avg[["p0", "p1", "p2"]].to_numpy().argmax(1)
        out[m] = {"cycle_id": avg.index.to_numpy(), "y_true": avg.y_true.to_numpy().astype(int), "y_pred": yp,
                  "prob": avg[["p0", "p1", "p2"]].to_numpy(), "metrics": evaluate(avg.y_true.to_numpy().astype(int), yp)}
    return out


def paired_changes(pr: pd.DataFrame, a: str, b: str, split: str = "test") -> pd.DataFrame:
    """Per seed, pair cycles by ID and count where model a and model b disagree about 'leak vs normal'."""
    rows = []
    sub = pr[pr.split == split]
    seeds = sorted(set(sub[sub.model == a].seed) & set(sub[sub.model == b].seed))
    for s in seeds:
        A = sub[(sub.model == a) & (sub.seed == s)].set_index("cycle_id").sort_index()
        B = sub[(sub.model == b) & (sub.seed == s)].set_index("cycle_id").sort_index()
        assert (A.index == B.index).all()
        y = A.y_true.to_numpy(); pa = A.y_pred.to_numpy(); pb = B.y_pred.to_numpy()
        r = {"pair": f"{a}->{b}", "seed": s}
        for cls, name in [(1, "weak"), (2, "severe")]:
            m = y == cls
            r[f"{name}_missed_by_{a}_detected_by_{b}"] = int(((pa == 0) & (pb > 0) & m).sum())
            r[f"{name}_detected_by_{a}_missed_by_{b}"] = int(((pa > 0) & (pb == 0) & m).sum())
            r[f"{name}_both_missed"] = int(((pa == 0) & (pb == 0) & m).sum())
        lk = y > 0
        r[f"severity_wrong_by_{a}_fixed_by_{b}"] = int((lk & (pa > 0) & (pa != y) & (pb == y)).sum())
        r[f"severity_right_by_{a}_wrong_by_{b}"] = int((lk & (pa == y) & (pb > 0) & (pb != y)).sum())
        r[f"weak_called_severe_by_{a}_fixed_by_{b}"] = int(((y == 1) & (pa == 2) & (pb == 1)).sum())
        r[f"severe_called_weak_by_{a}_fixed_by_{b}"] = int(((y == 2) & (pa == 1) & (pb == 2)).sum())
        m0 = y == 0
        r[f"normal_FA_by_{a}_fixed_by_{b}"] = int(((pa > 0) & (pb == 0) & m0).sum())
        r[f"normal_ok_by_{a}_FA_by_{b}"] = int(((pa == 0) & (pb > 0) & m0).sum())
        r["n_weak"], r["n_severe"], r["n_normal"] = int((y == 1).sum()), int((y == 2).sum()), int(m0.sum())
        rows.append(r)
    return pd.DataFrame(rows)


def group_bootstrap(pr: pd.DataFrame, tab: pd.DataFrame, pairs, split="test", seed=0) -> dict:
    """Cluster bootstrap over test groups (resampled within pump class) for the seed-averaged macro-F1 and
    the seed-averaged weak-miss / false-alarm counts, and their paired differences between models."""
    rng = np.random.default_rng(seed)
    sub = pr[pr.split == split].merge(tab[["cycle_id", "group_id"]], on="cycle_id")
    groups = sub.drop_duplicates("cycle_id")[["cycle_id", "group_id", "y_true"]]
    g_by_cls = {k: groups[groups.y_true == k].group_id.unique() for k in range(3)}
    models = sorted({m for p in pairs for m in p})
    # pre-index predictions per (model, seed) by cycle
    pred = {}
    for (m, s), g in sub[sub.model.isin(models)].groupby(["model", "seed"]):
        pred[(m, s)] = g.set_index("cycle_id").y_pred
    cyc_of_group = groups.groupby("group_id").cycle_id.apply(list).to_dict()
    ytrue = groups.set_index("cycle_id").y_true

    def stat(cids):
        res = {}
        for m in models:
            f1s, wm, fa = [], [], []
            for (mm, s), p in pred.items():
                if mm != m:
                    continue
                e = evaluate(ytrue.loc[cids].to_numpy(), p.loc[cids].to_numpy())
                f1s.append(e["macro_f1"]); wm.append(e["weak_missed_as_normal"][0]); fa.append(e["normal_false_alarm"][0])
            res[m] = (np.mean(f1s), np.mean(wm), np.mean(fa))
        return res

    boots = []
    for _ in range(N_BOOT):
        cids = []
        for k in range(3):
            for gid in rng.choice(g_by_cls[k], size=len(g_by_cls[k]), replace=True):
                cids.extend(cyc_of_group[gid])
        boots.append(stat(cids))
    point = stat(groups.cycle_id.tolist())
    out = {"n_boot": N_BOOT, "n_groups_by_class": {k: int(len(v)) for k, v in g_by_cls.items()}}
    names = ["macro_f1", "weak_missed", "normal_FA"]
    for m in models:
        for i, n in enumerate(names):
            arr = np.array([b[m][i] for b in boots])
            out[f"{m}_{n}"] = {"point": float(point[m][i]), "ci95": [float(np.percentile(arr, 2.5)), float(np.percentile(arr, 97.5))]}
    for a, b in pairs:
        for i, n in enumerate(names):
            arr = np.array([bb[b][i] - bb[a][i] for bb in boots])
            out[f"diff_{b}_minus_{a}_{n}"] = {"point": float(point[b][i] - point[a][i]),
                                              "ci95": [float(np.percentile(arr, 2.5)), float(np.percentile(arr, 97.5))]}
    return out


def error_by_component(pr: pd.DataFrame, tab: pd.DataFrame, split="test") -> pd.DataFrame:
    sub = pr[(pr.split == split) & pr.model.isin(DL)].merge(tab, on="cycle_id", suffixes=("", "_t"))
    rows = []
    for m in DL:
        g = sub[sub.model == m]
        for comp in ["cooler", "valve", "accumulator", "stable"]:
            for lv, gg in g.groupby(comp):
                n_seed = gg.seed.nunique()
                w = gg[gg.y_true == 1]; nrm = gg[gg.y_true == 0]; sv = gg[gg.y_true == 2]
                rows.append({"model": m, "component": comp, "level": lv,
                             "weak_missed_per_seed": float((w.y_pred == 0).sum() / n_seed), "n_weak": int(len(w) / n_seed),
                             "normal_FA_per_seed": float((nrm.y_pred > 0).sum() / n_seed), "n_normal": int(len(nrm) / n_seed),
                             "severe_missed_per_seed": float((sv.y_pred == 0).sum() / n_seed), "n_severe": int(len(sv) / n_seed),
                             "macro_f1_pooled": evaluate(gg.y_true.to_numpy(), gg.y_pred.to_numpy())["macro_f1"]})
    return pd.DataFrame(rows)


def representative_cases(pr: pd.DataFrame, ens: dict, tab: pd.DataFrame, split: str = "test") -> dict:
    """Per-seed selection (P and PF of the SAME seed are compared; F shown for reference).

    The first rule (seed-ensemble disagreement) produced no candidates because the ensemble of the pressure model
    made no leak-vs-normal errors, so cases are chosen from per-seed decisions. This affects only which examples are
    shown, not any metric. For each category: candidate cycles where P was wrong in >= 1 seed while PF of that seed
    was right; pick the cycle wrong in the most seeds, then the highest mean P probability of the wrong decision,
    then the lowest cycle ID. Reverse categories (PF wrong, P right) are counted the same way.
      A: actual leak (weak or severe) predicted normal by P
      C: actual normal predicted leak by P (false alarm)
      E: actual weak predicted severe by P (detected, severity wrong)
    """
    sub = pr[pr.split == split]
    P = sub[sub.model == "CNN_P"].pivot(index="cycle_id", columns="seed", values="y_pred").sort_index()
    PF = sub[sub.model == "CNN_PF"].pivot(index="cycle_id", columns="seed", values="y_pred").sort_index()
    y = sub[sub.model == "CNN_P"].drop_duplicates("cycle_id").set_index("cycle_id").y_true.sort_index()
    eP, eF, ePF = ens["CNN_P"], ens["CNN_F"], ens["CNN_PF"]
    pos = {c: i for i, c in enumerate(eP["cycle_id"])}
    yv = y.to_numpy()[:, None]
    wrongP = {"A": (yv > 0) & (P.to_numpy() == 0), "C": (yv == 0) & (P.to_numpy() > 0),
              "E": (yv == 1) & (P.to_numpy() == 2)}
    rightPF = {"A": PF.to_numpy() > 0, "C": PF.to_numpy() == 0, "E": PF.to_numpy() == 1}
    wrongPF = {"A": (yv > 0) & (PF.to_numpy() == 0), "C": (yv == 0) & (PF.to_numpy() > 0),
               "E": (yv == 1) & (PF.to_numpy() == 2)}
    rightP = {"A": P.to_numpy() > 0, "C": P.to_numpy() == 0, "E": P.to_numpy() == 1}
    score_col = {"A": 0, "C": None, "E": 2}
    names = {"A": "A_leak_missed_by_P_detected_by_PF", "C": "C_normal_FA_by_P_not_PF", "E": "E_weak_called_severe_by_P_not_PF"}
    t = tab.set_index("cycle_id")
    out = {}
    for k in ["A", "C", "E"]:
        hit = wrongP[k] & rightPF[k]
        n_seeds = hit.sum(1)
        rev = (wrongPF[k] & rightP[k]).sum()
        ids = P.index.to_numpy()[n_seeds > 0]
        info = {"rule": names[k], "n_cycles": int(len(ids)), "n_cycle_seed_pairs": int(hit.sum()),
                "reverse_cycle_seed_pairs": int(rev), "candidate_ids": ids.tolist()}
        if len(ids):
            def sc(c):
                i = pos[c]
                pp = eP["prob"][i]
                s = (1 - pp[0]) if score_col[k] is None else pp[score_col[k]]
                return (-int(n_seeds[list(P.index).index(c)]), -s, c)
            c = sorted(ids, key=sc)[0]
            i = pos[c]; r = t.loc[c]
            info.update({"cycle_id": int(c), "y_true": int(y.loc[c]), "P_wrong_seeds": int(n_seeds[list(P.index).index(c)]),
                         "P_pred_by_seed": P.loc[c].astype(int).tolist(), "PF_pred_by_seed": PF.loc[c].astype(int).tolist(),
                         "P_prob": np.round(eP["prob"][i], 4).tolist(), "F_prob": np.round(eF["prob"][i], 4).tolist(),
                         "PF_prob": np.round(ePF["prob"][i], 4).tolist(),
                         "cooler": int(r.cooler), "valve": int(r.valve), "accumulator": int(r.accumulator),
                         "stable": int(r.stable), "group_id": int(r.group_id)})
        out[names[k]] = info
    return out


def main():
    pr, tab = load()
    per_test = per_run_metrics(pr, "test"); per_val = per_run_metrics(pr, "val")
    per_test.drop(columns="cm").to_csv(FIN / "metrics_per_run_test.csv", index=False)
    per_val.drop(columns="cm").to_csv(FIN / "metrics_per_run_val.csv", index=False)
    summ = summarise(per_test); summ.to_json(FIN / "summary_test.json", orient="records", indent=1, force_ascii=False)
    summ_val = summarise(per_val); summ_val.to_json(FIN / "summary_val.json", orient="records", indent=1, force_ascii=False)

    ens = ensemble(pr, "test")
    save_json({m: v["metrics"] for m, v in ens.items()}, FIN / "ensemble_metrics_test.json")
    pairs = [("CNN_P", "CNN_PF"), ("CNN_F", "CNN_PF"), ("CNN_P", "CNN_F")]
    pc = pd.concat([paired_changes(pr, a, b) for a, b in pairs])
    pc.to_csv(FIN / "paired_changes_test.csv", index=False)
    # ensemble-level pairing
    ens_pairs = {}
    for a, b in pairs:
        y = ens[a]["y_true"]; pa = ens[a]["y_pred"]; pb = ens[b]["y_pred"]
        ens_pairs[f"{a}->{b}"] = {
            "weak_missed_by_a_detected_by_b": int(((y == 1) & (pa == 0) & (pb > 0)).sum()),
            "weak_detected_by_a_missed_by_b": int(((y == 1) & (pa > 0) & (pb == 0)).sum()),
            "severe_missed_by_a_detected_by_b": int(((y == 2) & (pa == 0) & (pb > 0)).sum()),
            "severe_detected_by_a_missed_by_b": int(((y == 2) & (pa > 0) & (pb == 0)).sum()),
            "normal_FA_by_a_fixed_by_b": int(((y == 0) & (pa > 0) & (pb == 0)).sum()),
            "normal_ok_by_a_FA_by_b": int(((y == 0) & (pa == 0) & (pb > 0)).sum()),
            "severity_wrong_by_a_fixed_by_b": int(((y > 0) & (pa > 0) & (pa != y) & (pb == y)).sum()),
            "severity_right_by_a_wrong_by_b": int(((y > 0) & (pa == y) & (pb > 0) & (pb != y)).sum())}
    save_json(ens_pairs, FIN / "paired_changes_ensemble_test.json")
    boot = group_bootstrap(pr, tab, pairs)
    save_json(boot, FIN / "bootstrap_test.json")
    error_by_component(pr, tab).to_csv(FIN / "error_by_component_test.csv", index=False)
    reps = representative_cases(pr, ens, tab)
    save_json(reps, FIN / "representative_cases.json")
    # ensemble predictions per cycle for the record
    rows = []
    for m, v in ens.items():
        for i in range(len(v["cycle_id"])):
            rows.append({"model": m, "cycle_id": int(v["cycle_id"][i]), "y_true": int(v["y_true"][i]),
                         "y_pred_ensemble": int(v["y_pred"][i]), "p0": v["prob"][i, 0], "p1": v["prob"][i, 1], "p2": v["prob"][i, 2]})
    pd.DataFrame(rows).to_csv(FIN / "predictions_ensemble_test.csv", index=False)

    show = ["model", "macro_f1_mean", "macro_f1_sd", "weak_missed_mean", "normal_FA_mean", "severe_missed_mean",
            "weak_as_severe_mean", "rec_1_mean"]
    print(summ[show].round(4).to_string())
    print(pc.groupby("pair").mean(numeric_only=True).round(2).T.to_string())
    print({k: v for k, v in boot.items() if k.startswith("diff")})
    print(reps)


if __name__ == "__main__":
    main()
