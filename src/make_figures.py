"""Regenerate result figures for the report from saved JSON/CSV results (no training).

Usage:  .venv/bin/python src/make_figures.py
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plot_style as ps  # noqa: E402
from common import FIG_DIR, RESULT_DIR, load_json  # noqa: E402

import matplotlib.pyplot as plt  # noqa: E402

INIT = RESULT_DIR / "initial"
FIN = RESULT_DIR / "final"
COND_KO = {"P": "압력 단독", "F": "유량 단독", "PF": "압력+유량"}
CLS_KO = ["정상", "약한 누설", "심한 누설"]


def _hist_mean(runs, key):
    arr = np.array([[h[key] for h in r["history"]] for r in runs])
    return arr.mean(0), arr.min(0), arr.max(0)


def fig_learning_curves(tags: dict, out: str, title: str):
    """tags: {"P": path_to_json, ...} -- each JSON has 'runs' with per-epoch history."""
    fig, axes = plt.subplots(1, 3, figsize=(12.1, 3.1))
    for s, path in tags.items():
        if not Path(path).exists():
            continue
        d = json.load(open(path))
        runs = d["runs"]
        c = ps.SENSOR_COLORS[s]
        ep = np.arange(1, len(runs[0]["history"]) + 1)
        for ax, key, ls in [(axes[0], "train_loss", "-"), (axes[1], "val_loss", "-"), (axes[2], "val_macro_f1", "-")]:
            m, lo, hi = _hist_mean(runs, key)
            ax.fill_between(ep, lo, hi, color=c, alpha=0.15, lw=0)
            ax.plot(ep, m, color=c, lw=1.8, ls=ls, label=COND_KO[s])
        be = [r["best_epoch"] for r in runs]
        axes[2].scatter(be, [r["history"][b - 1]["val_macro_f1"] for r, b in zip(runs, be)], color=c, s=26,
                        zorder=5, edgecolor="white", lw=1)
    axes[0].set_title("train loss (가중치 없는 CE)", loc="left"); axes[1].set_title("validation loss", loc="left")
    axes[2].set_title("validation macro-F1 (점 = 선택된 epoch)", loc="left")
    for ax in axes:
        ax.set_xlabel("epoch")
    from matplotlib.ticker import FuncFormatter
    for ax in axes[:2]:
        ax.set_yscale("log")
        ax.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:g}"))
        ax.yaxis.set_minor_formatter(FuncFormatter(lambda v, _: ""))
    axes[2].set_ylim(0.3, 1.01)
    axes[0].legend(loc="lower left", fontsize=8.5)
    fig.tight_layout()
    fig.savefig(FIG_DIR / out)
    plt.close(fig)


def initial_table() -> pd.DataFrame:
    rows = []
    for f in sorted(INIT.glob("E*_*.json")):
        d = json.load(open(f))
        s = d["summary"]
        rows.append({"tag": d["tag"], "sensors": d["cfg"]["sensors"], "norm": d["cfg"].get("norm", "scalar"),
                     "fusion": d["cfg"].get("fusion", "mid"), "epochs": d["cfg"].get("epochs", 60),
                     "aug": d["cfg"].get("aug_noise", 0) > 0, "val_f1_mean": s["val_macro_f1_mean"],
                     "val_f1_sd": s["val_macro_f1_sd"], "runs": s["val_macro_f1_runs"],
                     "weak_missed_mean": s["weak_missed_mean"], "fa_mean": s["normal_false_alarm_mean"],
                     "best_epochs": s["best_epochs"], "n_params": s["n_params"]})
    return pd.DataFrame(rows)


def fig_initial_summary(tab: pd.DataFrame, base: dict):
    stages = [("B", "기준 모델\n(요약 특징+LR)"), ("E1", "첫 CNN\n(센서당 정규화)"), ("E2", "정규화 방식\n(시점별)"),
              ("E3", "결합 위치\n(late fusion)"), ("E4", "데이터 증강"), ("E5", "학습 길이\n(100 epoch)")]
    fig, ax = plt.subplots(figsize=(8.0, 2.9))
    xs = np.arange(len(stages))
    offs = {"P": -0.22, "F": 0.0, "PF": 0.22}
    for s in ["P", "F", "PF"]:
        for j, (st, _) in enumerate(stages):
            if st == "B":
                v = base.get(s)
                if v is None:
                    continue
                ax.scatter(j + offs[s], v, marker="D", s=40, color=ps.SENSOR_COLORS[s], edgecolor="white", zorder=4)
                continue
            if st == "E3":
                sel = tab[(tab.tag == "E3_PF_late")] if s == "PF" else tab.iloc[0:0]
            else:
                sel = tab[tab.tag == f"{st}_{s}"]
            if sel.empty:
                continue
            r = sel.iloc[0]
            ax.scatter([j + offs[s]] * len(r.runs), r.runs, s=14, color=ps.SENSOR_COLORS[s], alpha=0.5, lw=0)
            ax.errorbar(j + offs[s], r.val_f1_mean, yerr=r.val_f1_sd, fmt="o", color=ps.SENSOR_COLORS[s], ms=7,
                        mec="white", capsize=3, zorder=5, label=COND_KO[s] if j == 1 else None)
    ax.set_xticks(xs, [s[1] for s in stages], fontsize=8.5)
    ax.set_ylabel("validation macro-F1")
    ax.set_ylim(0.70, 1.01)
    ax.legend(loc="lower left", ncol=3, fontsize=8.5)
    ax.set_title("초기 실험별 validation macro-F1 (작은 점 = seed 100·101·102, 큰 점·막대 = 평균±표준편차, ◆ = 로지스틱 회귀)", loc="left", fontsize=9.5)
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig06_initial_summary.png")
    plt.close(fig)


def main():
    ps.apply()
    if (INIT / "E1_P.json").exists():
        fig_learning_curves({s: INIT / f"E1_{s}.json" for s in ["P", "F", "PF"]}, "fig05_learning_curves_E1.png",
                            "초기 실험 E1 학습 곡선 (scalar 정규화, 60 epoch, seed 3개 평균과 범위)")
    if (INIT / "E2_P.json").exists():
        fig_learning_curves({s: INIT / f"E2_{s}.json" for s in ["P", "F", "PF"]}, "fig05b_learning_curves_E2.png",
                            "초기 실험 E2 학습 곡선 (시점별 정규화, 60 epoch, seed 3개 평균과 범위)")
    tab = initial_table()
    if not tab.empty:
        base = {}
        bfile = INIT / "B_baselines.json"
        if bfile.exists():
            b = json.load(open(bfile))
            for s in ["P", "F", "PF"]:
                lr = b[f"lr_{s}"]
                base[s] = lr["per_C"][str(lr["best_C"])]["macro_f1"]
        fig_initial_summary(tab, base)
        tab.to_csv(RESULT_DIR / "initial" / "initial_table.csv", index=False)
        print(tab[["tag", "val_f1_mean", "val_f1_sd", "weak_missed_mean", "fa_mean", "best_epochs"]].round(4).to_string())


# ============================ final-experiment figures ============================
MODEL_KO = {"LR_P": "LR 압력", "LR_F": "LR 유량", "LR_PF": "LR 압력+유량", "RF_P": "RF 압력", "RF_F": "RF 유량",
            "RF_PF": "RF 압력+유량", "CNN_P": "CNN 압력", "CNN_F": "CNN 유량", "CNN_PF": "CNN 압력+유량"}
MCOL = {"P": ps.BLUE, "F": ps.ORANGE, "PF": ps.AQUA}


def _sensor(m):
    return m.split("_", 1)[1]


def fig_final_learning_curves():
    runs = load_json(FIN / "runs.json")
    fig, axes = plt.subplots(1, 3, figsize=(12.1, 3.15))
    from matplotlib.ticker import FuncFormatter
    for s in ["P", "F", "PF"]:
        rr = [v for k, v in runs.items() if k.startswith(f"CNN_{s}_seed")]
        c = MCOL[s]
        ep = np.arange(1, len(rr[0]["history"]) + 1)
        for ax, key in [(axes[0], "train_loss"), (axes[1], "val_loss"), (axes[2], "val_macro_f1")]:
            arr = np.array([[h[key] for h in r["history"]] for r in rr])
            ax.fill_between(ep, arr.min(0), arr.max(0), color=c, alpha=0.15, lw=0)
            ax.plot(ep, arr.mean(0), color=c, lw=1.8, label=COND_KO[s])
        axes[2].scatter([r["best_epoch"] for r in rr], [r["history"][r["best_epoch"] - 1]["val_macro_f1"] for r in rr],
                        color=c, s=26, zorder=5, edgecolor="white", lw=1)
    for ax in axes[:2]:
        ax.set_yscale("log")
        ax.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:g}"))
        ax.yaxis.set_minor_formatter(FuncFormatter(lambda v, _: ""))
    axes[0].set_title("train loss", loc="left"); axes[1].set_title("validation loss", loc="left")
    axes[2].set_title("validation macro-F1 (점 = 선택된 epoch)", loc="left"); axes[2].set_ylim(0.3, 1.01)
    for ax in axes:
        ax.set_xlabel("epoch")
    axes[0].legend(loc="lower left", fontsize=8.5)
    fig.tight_layout(); fig.savefig(FIG_DIR / "fig07_final_learning_curves.png"); plt.close(fig)


def fig_test_f1(summ):
    order = ["LR_P", "LR_F", "LR_PF", "RF_P", "RF_F", "RF_PF", "CNN_P", "CNN_F", "CNN_PF"]
    fig, ax = plt.subplots(figsize=(12.1, 3.1))
    for i, m in enumerate(order):
        r = summ[summ.model == m].iloc[0]
        c = MCOL[_sensor(m)]
        runs = r["macro_f1_runs"]
        ax.scatter([i] * len(runs), runs, color=c, alpha=0.5, s=18, lw=0)
        mk = "D" if m.startswith("LR") else ("s" if m.startswith("RF") else "o")
        if len(runs) > 1:
            lo, hi = r["macro_f1_ci95"]
            ax.errorbar(i, r["macro_f1_mean"], yerr=[[r["macro_f1_mean"] - lo], [hi - r["macro_f1_mean"]]], fmt=mk,
                        color=c, ms=8, mec="white", capsize=4, zorder=5)
        else:
            ax.scatter(i, r["macro_f1_mean"], marker=mk, color=c, s=60, edgecolor="white", zorder=5)
        ax.text(i + 0.12, r["macro_f1_mean"], f"{r['macro_f1_mean']:.3f}", ha="left", va="center", fontsize=9, color=ps.INK2)
    ax.set_xticks(range(len(order)), [MODEL_KO[m] for m in order], fontsize=9)
    for x in (2.5, 5.5):
        ax.axvline(x, color=ps.AXIS, lw=1)
    ax.set_ylabel("test macro-F1"); ax.set_ylim(0.70, 1.015)
    ax.set_title("test macro-F1 (작은 점 = seed별, 막대 = seed 5개 평균의 95% t-구간, LR은 seed와 무관한 1회)", loc="left", fontsize=9.5)
    fig.tight_layout(); fig.savefig(FIG_DIR / "fig08_test_macro_f1.png"); plt.close(fig)


def fig_confusion(summ):
    fig, axes = plt.subplots(1, 3, figsize=(11.0, 3.5))
    for ax, m in zip(axes, ["CNN_P", "CNN_F", "CNN_PF"]):
        r = summ[summ.model == m].iloc[0]
        cm = np.array(r["cm_sum"], dtype=float) / r["n_runs"]
        rown = cm.sum(1, keepdims=True)
        ax.imshow(cm / rown, cmap="Blues", vmin=0, vmax=1)
        for i in range(3):
            for j in range(3):
                frac = cm[i, j] / rown[i, 0]
                ax.text(j, i, f"{cm[i, j]:.1f}\n({frac*100:.0f}%)", ha="center", va="center", fontsize=9.5,
                        color="white" if frac > 0.55 else ps.INK)
        ax.set_xticks(range(3), CLS_KO); ax.set_yticks(range(3), [f"{c}\n(n={int(rown[k,0])})" for k, c in enumerate(CLS_KO)])
        ax.set_xlabel("예측"); ax.set_ylabel("실제"); ax.grid(False)
        ax.set_title(f"{COND_KO[_sensor(m)]} CNN (칸 = seed 5개 평균 운전 수)", loc="left", fontsize=9.5)
    fig.tight_layout(); fig.savefig(FIG_DIR / "fig09_confusion.png"); plt.close(fig)


def fig_key_counts(summ):
    keys = [("weak_missed", "약한 누설 → 정상 (미탐)", "n_weak"), ("normal_FA", "정상 → 누설 (오경보)", "n_normal"),
            ("severe_missed", "심한 누설 → 정상 (미탐)", "n_severe"), ("weak_as_severe", "약한 → 심한 (감지 성공, 심각도 오분류)", "n_weak")]
    models = ["LR_P", "LR_PF", "CNN_P", "CNN_F", "CNN_PF"]
    fig, axes = plt.subplots(1, 4, figsize=(12.1, 3.4), sharey=False)
    for ax, (k, ttl, nk) in zip(axes, keys):
        for i, m in enumerate(models):
            r = summ[summ.model == m].iloc[0]
            c = MCOL[_sensor(m)]
            v = np.array(r[f"{k}_runs"])
            ax.scatter([i] * len(v), v, color=c, alpha=0.55, s=16, lw=0)
            ax.bar(i, v.mean(), color=c, width=0.6, alpha=0.9 if m.startswith("CNN") else 0.45)
            ax.text(i, v.mean(), f"{v.mean():.1f}", ha="center", va="bottom", fontsize=9.5, color=ps.INK2)
        ax.set_xticks(range(len(models)), ["LR\n압력", "LR\n압+유", "CNN\n압력", "CNN\n유량", "CNN\n압+유"], fontsize=9)
        n = int(summ[summ.model == "CNN_P"].iloc[0][nk])
        ax.set_title(f"{ttl}\n분모 {n}회", loc="left", fontsize=10.5)
        ax.grid(axis="x", visible=False)
    axes[0].set_ylabel("test 운전 수 (seed 평균, 점 = seed별)")
    fig.tight_layout(); fig.savefig(FIG_DIR / "fig10_key_counts.png"); plt.close(fig)


def fig_paired():
    pc = pd.read_csv(FIN / "paired_changes_test.csv")
    pairs = [("CNN_P->CNN_PF", "압력 → 압력+유량"), ("CNN_F->CNN_PF", "유량 → 압력+유량"), ("CNN_P->CNN_F", "압력 → 유량")]
    fig, axes = plt.subplots(1, 3, figsize=(12.1, 3.3), sharey=True)
    for ax, (pr, ttl) in zip(axes, pairs):
        a, b = pr.split("->")
        g = pc[pc.pair == pr]
        items = [(f"weak_missed_by_{a}_detected_by_{b}", "약한\n새 감지", ps.AQUA),
                 (f"weak_detected_by_{a}_missed_by_{b}", "약한\n새 놓침", ps.INK2),
                 (f"severe_missed_by_{a}_detected_by_{b}", "심한\n새 감지", ps.AQUA),
                 (f"severe_detected_by_{a}_missed_by_{b}", "심한\n새 놓침", ps.INK2),
                 (f"normal_FA_by_{a}_fixed_by_{b}", "오경보\n해소", ps.AQUA),
                 (f"normal_ok_by_{a}_FA_by_{b}", "오경보\n발생", ps.INK2),
                 (f"severity_wrong_by_{a}_fixed_by_{b}", "심각도\n해소", ps.AQUA),
                 (f"severity_right_by_{a}_wrong_by_{b}", "심각도\n발생", ps.INK2)]
        for i, (col, lab, c) in enumerate(items):
            v = g[col].to_numpy()
            ax.bar(i, v.mean(), color=c, width=0.62, alpha=0.85)
            ax.scatter([i] * len(v), v, color=ps.INK, s=10, zorder=4)
            ax.text(i, max(v.max(), v.mean()) + 0.8, f"{v.mean():.1f}", ha="center", va="bottom", fontsize=8.5, color=ps.INK2)
        ax.set_xticks(range(len(items)), [it[1] for it in items], fontsize=8)
        ax.set_ylim(0, 58)
        ax.axvline(5.5, color=ps.AXIS, lw=1)
        ax.set_title(ttl, loc="left"); ax.grid(axis="x", visible=False)
    axes[0].set_ylabel("판단이 바뀐 test 운전 수\n(막대 = 5 seed 평균, 점 = seed별)")
    fig.tight_layout(); fig.savefig(FIG_DIR / "fig11_paired.png"); plt.close(fig)


def fig_case():
    from data import get_arrays
    reps = load_json(FIN / "representative_cases.json")
    P, F, y, tab = get_arrays()
    sel = [(k, v) for k, v in reps.items() if v.get("cycle_id")][:3]
    if not sel:
        return
    fig, axes = plt.subplots(3, len(sel), figsize=(12.1, 4.5), gridspec_kw={"height_ratios": [1, 1, 0.8]}, squeeze=False,
                             layout="constrained")
    tr = tab[tab.split == "train"]
    tP = np.arange(6000) / 100; tF = np.arange(600) / 10
    short = {"A": "누설을 정상으로 놓침 → 두 센서는 감지", "C": "정상에 경보 → 두 센서는 정상",
             "E": "약한 누설을 심한 누설로 → 두 센서는 약한 누설"}
    for col, (k, v) in enumerate(sel):
        i = v["cycle_id"] - 1
        ref = tr[(tr.pump == 0) & (tr.cooler == v["cooler"]) & (tr.accumulator == v["accumulator"]) & (tr.stable == 0)]
        refi = ref.index.to_numpy()
        a1, a2, a3 = axes[0][col], axes[1][col], axes[2][col]
        if len(refi):
            a1.plot(tP, np.median(P[refi], 0), color=ps.MUTED, lw=0.9, label="train 정상 중앙값")
            a2.plot(tF, np.median(F[refi], 0), color=ps.MUTED, lw=0.9)
        a1.plot(tP, P[i], color=ps.BLUE, lw=0.8, label=f"ID {v['cycle_id']}")
        a2.plot(tF, F[i], color=ps.ORANGE, lw=0.9)
        a1.set_title(f"{short[k[0]]}\nID {v['cycle_id']} · 실제 {CLS_KO[v['y_true']]} · 압력 단독 오판 {v['P_wrong_seeds']}/5 seed",
                     loc="left", fontsize=9.5)
        a1.tick_params(labelbottom=False)
        if col == 0:
            a1.set_ylabel("PS1 (bar)"); a2.set_ylabel("FS1 (L/min)")
        a2.set_xlabel(f"s · 냉각기 {v['cooler']}% · 밸브 {v['valve']}% · 축압기 {v['accumulator']} bar · 안정 플래그 {v['stable']}",
                      fontsize=8.5)
        for j, (m, lab) in enumerate([("P_prob", "압력"), ("F_prob", "유량"), ("PF_prob", "압+유")]):
            left = 0
            for c in range(3):
                pv = v[m][c]
                a3.barh(j, pv, left=left, color=ps.CLASS_COLORS[c], height=0.62, edgecolor="white", lw=1.0,
                        label=CLS_KO[c] if (j == 0 and col == 0) else None)
                if pv > 0.13:
                    a3.text(left + pv / 2, j, f"{pv:.2f}", ha="center", va="center", color="white", fontsize=8, fontweight="bold")
                left += pv
        a3.set_yticks(range(3), ["압력", "유량", "압+유"], fontsize=8.5); a3.set_xlim(0, 1); a3.invert_yaxis(); a3.grid(False)
        a3.tick_params(axis="x", labelsize=8)
        if col == 0:
            a3.set_ylabel("5 seed 평균 확률", fontsize=8.5)
    handles = [plt.Rectangle((0, 0), 1, 1, color=c) for c in ps.CLASS_COLORS] + [plt.Line2D([], [], color=ps.MUTED)]
    fig.legend(handles, CLS_KO + ["train 정상 운전 중앙값(같은 냉각기·축압기)"], loc="outside lower center",
               ncol=4, fontsize=8.5)
    fig.savefig(FIG_DIR / "fig12_cases.png"); plt.close(fig)


def fig_error_by_component():
    """Per component level: error rate split into leak-vs-normal errors (solid) and severity confusion (light)."""
    from common import SPLIT_DIR
    pr = pd.read_csv(FIN / "predictions_all.csv")
    tab = pd.read_csv(SPLIT_DIR / "split_assignment.csv")
    t = pr[(pr.split == "test") & pr.model.isin(["CNN_P", "CNN_F", "CNN_PF"])].merge(tab, on="cycle_id", suffixes=("", "_t"))
    t["ln"] = (t.y_true == 0) != (t.y_pred == 0)
    t["sev"] = (t.y_true > 0) & (t.y_pred > 0) & (t.y_true != t.y_pred)
    comps = [("cooler", "냉각기 (%)"), ("valve", "밸브 (%)"), ("accumulator", "축압기 (bar)"), ("stable", "안정 플래그 (1=미안정)")]
    fig, axes = plt.subplots(1, 4, figsize=(12.1, 3.45))
    rows = []
    for ax, (comp, lab) in zip(axes, comps):
        lv = sorted(t[comp].unique())
        w = 0.26
        for j, m in enumerate(["CNN_P", "CNN_F", "CNN_PF"]):
            g = t[t.model == m].groupby(comp).agg(n=("cycle_id", "size"), ln=("ln", "sum"), sev=("sev", "sum")).reindex(lv)
            ln = g.ln / g.n * 100; sv = g.sev / g.n * 100
            x = np.arange(len(lv)) + (j - 1) * w
            c = MCOL[_sensor(m)]
            ax.bar(x, ln, width=w, color=c, label=f"{COND_KO[_sensor(m)]}: 정상↔누설 오류" if comp == "cooler" else None)
            ax.bar(x, sv, width=w, bottom=ln, color=c, alpha=0.35,
                   label=f"{COND_KO[_sensor(m)]}: 약한↔심한 혼동" if comp == "cooler" else None)
            for L, a, b, nn in zip(lv, ln, sv, g.n / 5):
                rows.append({"model": m, "component": comp, "level": L, "n_cycles": nn, "leak_normal_err_pct": a, "severity_err_pct": b})
        ax.set_xticks(range(len(lv)), [str(x) for x in lv]); ax.set_xlabel(lab); ax.grid(axis="x", visible=False)
    axes[0].set_ylabel("오분류 비율 (%)\n(해당 수준 test 운전, 5 seed 합산)")
    fig.legend(loc="upper center", bbox_to_anchor=(0.5, 1.0), ncol=6, fontsize=8)
    fig.tight_layout(rect=(0, 0, 1, 0.9)); fig.savefig(FIG_DIR / "fig14_error_by_component.png"); plt.close(fig)
    pd.DataFrame(rows).to_csv(FIN / "error_rate_by_component_test.csv", index=False)


def final_figures():
    if not (FIN / "summary_test.json").exists():
        return
    summ = pd.read_json(FIN / "summary_test.json")
    fig_final_learning_curves(); fig_test_f1(summ); fig_confusion(summ); fig_key_counts(summ)
    fig_paired(); fig_case(); fig_error_by_component()


if __name__ == "__main__":
    main()
    final_figures()
