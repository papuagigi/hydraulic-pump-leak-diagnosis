"""Portrait-page versions (6.3 in wide) of the wide result figures, from saved results only (no training).

Usage:  .venv/bin/python src/make_report_figures.py
Outputs: figures/doc/rep_*.png   (used by report/build_report_docx.js)
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_figures as mf  # noqa: E402
import plot_style as ps  # noqa: E402
from common import FIG_DIR, SPLIT_DIR, load_json  # noqa: E402

import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402

OUT = FIG_DIR / "doc"
W = 6.3
NAME = {"LR": "로지스틱 회귀", "RF": "랜덤 포레스트", "CNN": "CNN"}
SENS = {"P": "압력", "F": "유량", "PF": "압력+유량"}


def learning_curves():
    fig, axes = plt.subplots(2, 2, figsize=(W, 4.7))
    ax = [axes[0, 0], axes[0, 1], axes[1, 0]]
    for s in ["P", "F", "PF"]:
        runs = load_json(mf.INIT / f"E2_{s}.json")["runs"]
        c, ep = ps.SENSOR_COLORS[s], np.arange(1, len(runs[0]["history"]) + 1)
        for a, key in zip(ax, ["train_loss", "val_loss", "val_macro_f1"]):
            m, lo, hi = mf._hist_mean(runs, key)
            a.fill_between(ep, lo, hi, color=c, alpha=0.15, lw=0)
            a.plot(ep, m, color=c, lw=1.6, label=mf.COND_KO[s])
        be = [r["best_epoch"] for r in runs]
        ax[2].scatter(be, [r["history"][b - 1]["val_macro_f1"] for r, b in zip(runs, be)], color=c, s=24, zorder=5,
                      edgecolor="white", lw=1)
    for a, t in zip(ax, ["train loss", "validation loss", "validation macro-F1"]):
        a.set_title(t, loc="left"); a.set_xlabel("epoch")
    for a in ax[:2]:
        a.set_yscale("log")
        a.yaxis.set_major_formatter(FuncFormatter(lambda v, _: f"{v:g}"))
        a.yaxis.set_minor_formatter(FuncFormatter(lambda v, _: ""))
    ax[2].set_ylim(0.3, 1.01)
    axes[1, 1].set_axis_off()
    h, lab = ax[0].get_legend_handles_labels()
    axes[1, 1].legend(h, lab, loc="center left", fontsize=9.5, title="선 = seed 3개 평균, 띠 = 범위\n점 = 선택된 epoch",
                      title_fontsize=9, alignment="left")
    fig.tight_layout(); fig.savefig(OUT / "rep_learning_curves.png"); plt.close(fig)


def test_f1(summ):
    order = [f"{m}_{s}" for m in ("LR", "RF", "CNN") for s in ("P", "F", "PF")]
    fig, ax = plt.subplots(figsize=(W, 3.5))
    for i, m in enumerate(order):
        r = summ[summ.model == m].iloc[0]
        kind, s = m.split("_")
        c, mk = mf.MCOL[s], {"LR": "D", "RF": "s", "CNN": "o"}[kind]
        ax.scatter(r["macro_f1_runs"], [i] * len(r["macro_f1_runs"]), color=c, alpha=0.5, s=16, lw=0)
        right = r["macro_f1_mean"]
        if len(r["macro_f1_runs"]) > 1:
            lo, hi = r["macro_f1_ci95"]
            ax.errorbar(r["macro_f1_mean"], i, xerr=[[r["macro_f1_mean"] - lo], [hi - r["macro_f1_mean"]]], fmt=mk, color=c,
                        ms=7, mec="white", capsize=3, zorder=5)
            right = max(hi, max(r["macro_f1_runs"]))
        else:
            ax.scatter(r["macro_f1_mean"], i, marker=mk, color=c, s=50, edgecolor="white", zorder=5)
        ax.text(right + 0.008, i, f"{r['macro_f1_mean']:.3f}", va="center", fontsize=9, color=ps.INK2)
    ax.set_yticks(range(len(order)), [f"{NAME[m.split('_')[0]]} · {SENS[m.split('_')[1]]}" for m in order], fontsize=9)
    for y in (2.5, 5.5):
        ax.axhline(y, color=ps.AXIS, lw=1)
    ax.invert_yaxis(); ax.set_xlim(0.70, 1.045); ax.set_xticks([0.7, 0.8, 0.9, 1.0]); ax.set_xlabel("test macro-F1")
    ax.grid(axis="y", visible=False)
    fig.tight_layout(); fig.savefig(OUT / "rep_test_f1.png"); plt.close(fig)


def confusion(summ):
    fig, axes = plt.subplots(1, 3, figsize=(W, 2.75), sharey=True)
    short = ["정상", "약한", "심한"]
    for ax, m in zip(axes, ["CNN_P", "CNN_F", "CNN_PF"]):
        r = summ[summ.model == m].iloc[0]
        cm = np.array(r["cm_sum"], dtype=float) / r["n_runs"]
        n = cm.sum(1, keepdims=True)
        ax.imshow(cm / n, cmap="Blues", vmin=0, vmax=1)
        for i in range(3):
            for j in range(3):
                f = cm[i, j] / n[i, 0]
                ax.text(j, i, f"{cm[i, j]:.1f}\n({f * 100:.0f}%)", ha="center", va="center", fontsize=8.2,
                        color="white" if f > 0.55 else ps.INK)
        ax.set_xticks(range(3), short, fontsize=9)
        ax.set_yticks(range(3), [f"{c}\n(n={int(n[k, 0])})" for k, c in enumerate(short)], fontsize=8.5)
        ax.set_xlabel("예측 등급"); ax.grid(False)
        ax.set_title(f"{mf.COND_KO[m.split('_')[1]]} CNN", loc="left", fontsize=9.5)
    axes[0].set_ylabel("실제 등급")
    fig.tight_layout(); fig.savefig(OUT / "rep_confusion.png"); plt.close(fig)


def paired():
    pc = pd.read_csv(mf.FIN / "paired_changes_test.csv")
    pairs = [("CNN_P->CNN_PF", "압력 단독 → 압력+유량"), ("CNN_F->CNN_PF", "유량 단독 → 압력+유량"),
             ("CNN_P->CNN_F", "압력 단독 → 유량 단독")]
    fig, axes = plt.subplots(3, 1, figsize=(W, 5.9), sharex=True, sharey=True)
    for ax, (pr, ttl) in zip(axes, pairs):
        a, b = pr.split("->")
        g = pc[pc.pair == pr]
        cols = [f"weak_missed_by_{a}_detected_by_{b}", f"weak_detected_by_{a}_missed_by_{b}",
                f"severe_missed_by_{a}_detected_by_{b}", f"severe_detected_by_{a}_missed_by_{b}",
                f"normal_FA_by_{a}_fixed_by_{b}", f"normal_ok_by_{a}_FA_by_{b}",
                f"severity_wrong_by_{a}_fixed_by_{b}", f"severity_right_by_{a}_wrong_by_{b}"]
        for i, col in enumerate(cols):
            v = g[col].to_numpy()
            ax.bar(i, v.mean(), color=ps.AQUA if i % 2 == 0 else ps.INK2, width=0.6, alpha=0.85)
            ax.scatter([i] * len(v), v, color=ps.INK, s=9, zorder=4)
            ax.text(i, max(v.max(), v.mean()) + 1.2, f"{v.mean():.1f}", ha="center", va="bottom", fontsize=8.5, color=ps.INK2)
        ax.set_ylim(0, 62); ax.axvline(5.5, color=ps.AXIS, lw=1)
        ax.set_title(ttl, loc="left", fontsize=9.8); ax.grid(axis="x", visible=False); ax.set_ylabel("운전 수", fontsize=9)
    axes[-1].set_xticks(range(8), ["약한 누설\n새로 감지", "약한 누설\n새로 놓침", "심한 누설\n새로 감지", "심한 누설\n새로 놓침",
                                   "오경보\n해소", "오경보\n발생", "심각도\n해소", "심각도\n새 오류"], fontsize=8.2)
    fig.tight_layout(); fig.savefig(OUT / "rep_paired.png"); plt.close(fig)


def error_by_component():
    pr = pd.read_csv(mf.FIN / "predictions_all.csv")
    tab = pd.read_csv(SPLIT_DIR / "split_assignment.csv")
    models = ["CNN_P", "CNN_F", "CNN_PF"]
    t = pr[(pr.split == "test") & pr.model.isin(models)].merge(tab, on="cycle_id", suffixes=("", "_t"))
    t["ln"] = (t.y_true == 0) != (t.y_pred == 0)
    t["sev"] = (t.y_true > 0) & (t.y_pred > 0) & (t.y_true != t.y_pred)
    comps = [("cooler", "냉각기 (%)"), ("valve", "밸브 (%)"), ("accumulator", "축압기 (bar)"), ("stable", "안정 플래그 (1 = 미안정 가능)")]
    fig, axes = plt.subplots(2, 2, figsize=(W, 5.2), sharey=True)
    for k, (ax, (comp, lab)) in enumerate(zip(axes.ravel(), comps)):
        lv = sorted(t[comp].unique())
        for j, m in enumerate(models):
            g = t[t.model == m].groupby(comp).agg(n=("cycle_id", "size"), ln=("ln", "sum"), sev=("sev", "sum")).reindex(lv)
            ln, sv, x = g.ln / g.n * 100, g.sev / g.n * 100, np.arange(len(lv)) + (j - 1) * 0.26
            c, nm = mf.MCOL[m.split("_")[1]], mf.COND_KO[m.split("_")[1]]
            ax.bar(x, ln, width=0.26, color=c, label=f"{nm}: 정상↔누설 오류" if k == 0 else None)
            ax.bar(x, sv, width=0.26, bottom=ln, color=c, alpha=0.35, label=f"{nm}: 약한↔심한 혼동" if k == 0 else None)
        ax.set_xticks(range(len(lv)), [str(v) for v in lv]); ax.set_xlabel(lab); ax.grid(axis="x", visible=False)
    for ax in axes[:, 0]:
        ax.set_ylabel("오분류 비율 (%)")
    h, lab = axes[0, 0].get_legend_handles_labels()
    order = [0, 1, 2, 3, 4, 5]
    fig.legend([h[i] for i in order], [lab[i] for i in order], loc="upper center", ncol=3, fontsize=8, columnspacing=1.2)
    fig.tight_layout(rect=(0, 0, 1, 0.91)); fig.savefig(OUT / "rep_error_by_component.png"); plt.close(fig)


def cases():
    from data import get_arrays
    reps = load_json(mf.FIN / "representative_cases.json")
    P, F, y, tab = get_arrays()
    sel = [(k, v) for k, v in reps.items() if v.get("cycle_id")][:3]
    tr = tab[tab.split == "train"]
    tP, tF = np.arange(6000) / 100, np.arange(600) / 10
    short = {"A": "누설을 정상으로 놓침", "C": "정상에 누설 경보", "E": "약한 누설을 심한 누설로 판단"}
    fig = plt.figure(figsize=(W, 6.5), layout="constrained")
    subs = fig.subfigures(3, 1, hspace=0.04)
    for sf, (k, v) in zip(subs, sel):
        i = v["cycle_id"] - 1
        ref = tr[(tr.pump == 0) & (tr.cooler == v["cooler"]) & (tr.accumulator == v["accumulator"]) & (tr.stable == 0)].index.to_numpy()
        sf.suptitle(f"{short[k[0]]}: ID {v['cycle_id']} · 실제 {mf.CLS_KO[v['y_true']]} · 압력 단독 오판 {v['P_wrong_seeds']}/5 seed\n"
                    f"냉각기 {v['cooler']}% · 밸브 {v['valve']}% · 축압기 {v['accumulator']} bar · 안정 플래그 {v['stable']}",
                    x=0.01, ha="left", fontsize=9.2, fontweight="bold")
        a1, a2, a3 = sf.subplots(1, 3, gridspec_kw={"width_ratios": [1, 1, 1.05]})
        if len(ref):
            a1.plot(tP, np.median(P[ref], 0), color=ps.MUTED, lw=0.9)
            a2.plot(tF, np.median(F[ref], 0), color=ps.MUTED, lw=0.9)
        a1.plot(tP, P[i], color=ps.INK, lw=0.8); a2.plot(tF, F[i], color=ps.INK, lw=0.8)
        a1.set_ylabel("압력 (bar)", fontsize=8.5); a2.set_ylabel("유량 (L/min)", fontsize=8.5)
        for a in (a1, a2):
            a.set_xlabel("시간 (s)", fontsize=8.5); a.set_xticks([0, 20, 40, 60]); a.tick_params(labelsize=8)
        for j, m in enumerate(["P_prob", "F_prob", "PF_prob"]):
            left = 0
            for c in range(3):
                pv = v[m][c]
                a3.barh(j, pv, left=left, color=ps.CLASS_COLORS[c], height=0.62, edgecolor="white", lw=1)
                if pv > 0.13:
                    a3.text(left + pv / 2, j, f"{pv:.2f}", ha="center", va="center", color="white", fontsize=8, fontweight="bold")
                left += pv
        a3.set_yticks(range(3), ["압력", "유량", "압력+유량"], fontsize=8); a3.set_xlim(0, 1); a3.invert_yaxis(); a3.grid(False)
        a3.set_xlabel("예측 확률 (seed 5개 평균)", fontsize=8.5); a3.tick_params(axis="x", labelsize=8)
    handles = [plt.Rectangle((0, 0), 1, 1, color=c) for c in ps.CLASS_COLORS] + \
              [plt.Line2D([], [], color=ps.INK), plt.Line2D([], [], color=ps.MUTED)]
    fig.legend(handles, mf.CLS_KO + ["해당 운전", "train 정상 중앙값"], loc="outside lower center", ncol=5, fontsize=8.2,
               columnspacing=1.2, handlelength=1.4)
    fig.savefig(OUT / "rep_cases.png"); plt.close(fig)


if __name__ == "__main__":
    ps.apply()
    OUT.mkdir(parents=True, exist_ok=True)
    s = pd.read_json(mf.FIN / "summary_test.json")
    learning_curves(); test_f1(s); confusion(s); paired(); error_by_component(); cases()
    print("wrote", sorted(p.name for p in OUT.glob("rep_*.png")))
