"""Step 3: exploratory figures and the raw-sample table.

Usage:  .venv/bin/python src/eda.py
Outputs: figures/fig01_component_timeline.png, fig02_sample_cycles.png, fig03_confounding.png,
         fig04_class_mean_diff.png, results/sample_cycles_table.csv, results/eda_stats.json
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plot_style as ps  # noqa: E402
from common import FIG_DIR, RESULT_DIR, SPLIT_DIR, ensure_dirs, load_processed, save_json  # noqa: E402

import matplotlib.pyplot as plt  # noqa: E402

# Raw cycles picked by hand: identical cooler=100 %, valve=100 %, accumulator=130 bar, stable=0; only pump differs.
SAMPLE_IDS = {0: 1790, 1: 1750, 2: 1710}
CLS_KO = ["정상(0)", "약한 누설(1)", "심한 누설(2)"]


def fig_timeline(df: pd.DataFrame) -> None:
    rows = [("cooler", "냉각기 (%)"), ("valve", "밸브 (%)"), ("pump", "펌프 누설 등급"),
            ("accumulator", "축압기 (bar)"), ("stable", "안정 플래그")]
    fig, axes = plt.subplots(len(rows), 1, figsize=(7.4, 5.5), sharex=True)
    x = df["cycle_id"].to_numpy()
    # split shading as contiguous spans
    spl = df["split"].to_numpy()
    starts = np.r_[0, np.where(spl[1:] != spl[:-1])[0] + 1]
    ends = np.r_[starts[1:], len(spl)]
    for ax, (col, lab) in zip(axes, rows):
        for s, e in zip(starts, ends):
            ax.axvspan(x[s] - 0.5, x[e - 1] + 0.5, color=ps.SPLIT_COLORS[spl[s]], lw=0, zorder=0)
        ax.step(x, df[col], where="mid", color=ps.INK2 if col != "pump" else ps.ORANGE, lw=1.2, zorder=2)
        ax.set_ylabel(lab, rotation=0, ha="right", va="center", fontsize=8.5)
        ax.set_yticks(sorted(df[col].unique()))
        ax.grid(axis="x", visible=False)
    axes[-1].set_xlabel("운전 번호 (cycle ID, 1~2205)")
    handles = [plt.Rectangle((0, 0), 1, 1, color=ps.SPLIT_COLORS[k]) for k in ["train", "val", "test"]]
    axes[0].legend(handles, ["train", "validation", "test"], ncol=3, loc="lower right", fontsize=8.5,
                   bbox_to_anchor=(1.0, 1.02))
    axes[0].set_title("운전 번호순 부품 상태와 고정 분할", loc="left")
    fig.savefig(FIG_DIR / "fig01_component_timeline.png")
    plt.close(fig)


def fig_samples(P: np.ndarray, F: np.ndarray, df: pd.DataFrame) -> pd.DataFrame:
    tP = np.arange(6000) / 100.0
    tF = np.arange(600) / 10.0
    fig, (a1, a2) = plt.subplots(2, 1, figsize=(7.6, 5.0), sharex=True, gridspec_kw={"height_ratios": [1, 1]})
    for k, cid in SAMPLE_IDS.items():
        i = cid - 1
        a1.plot(tP, P[i], color=ps.CLASS_COLORS[k], lw=1.1, label=f"ID {cid} · {CLS_KO[k]}")
        a2.plot(tF, F[i], color=ps.CLASS_COLORS[k], lw=1.4, label=f"ID {cid} · {CLS_KO[k]}")
    a1.set_ylabel("PS1 압력 (bar)\n100 Hz, 6000점")
    a2.set_ylabel("FS1 유량 (L/min)\n10 Hz, 600점")
    a2.set_xlabel("운전 시작 후 시간 (s)")
    a1.legend(loc="upper right", ncol=1, fontsize=8.5)
    a1.set_title("같은 시간축의 압력(위)·유량(아래): 펌프 상태만 다른 운전 3건", loc="left")
    # inset zoom on flow plateau
    ax_in = a2.inset_axes([0.22, 0.52, 0.30, 0.42])
    for k, cid in SAMPLE_IDS.items():
        sl = slice(200, 280)
        ax_in.plot(tF[sl], F[cid - 1][sl], color=ps.CLASS_COLORS[k], lw=1.2)
    ax_in.set_title("20-28 s 유량 확대", fontsize=8, fontweight="normal")
    ax_in.tick_params(labelsize=7)
    fig.align_ylabels([a1, a2])
    fig.savefig(FIG_DIR / "fig02_sample_cycles.png")
    plt.close(fig)

    rows = []
    for k, cid in SAMPLE_IDS.items():
        i = cid - 1
        r = df.iloc[i]
        for t in [0, 5, 10, 20, 30, 40, 50, 59]:
            rows.append({"cycle_id": cid, "pump_label": k, "cooler": int(r.cooler), "valve": int(r.valve),
                         "accumulator": int(r.accumulator), "stable": int(r.stable), "split": r.split,
                         "t_s": t, "PS1_bar": float(P[i, t * 100]), "FS1_lpm": float(F[i, t * 10])})
    tab = pd.DataFrame(rows)
    tab.to_csv(RESULT_DIR / "sample_cycles_table.csv", index=False)
    return tab


def fig_confounding(df: pd.DataFrame) -> dict:
    """Jittered strip plots of per-cycle mean flow / pressure by cooler level and pump class (shows bimodality)."""
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(8.4, 3.4))
    stats = {}
    rng = np.random.default_rng(0)
    levels = sorted(df["cooler"].unique())
    for ax, (feat, lab) in zip([a1, a2], [("F_mean", "운전 평균 유량 FS1 (L/min)"),
                                         ("P_mean", "운전 평균 압력 PS1 (bar)")]):
        for k in range(3):
            for j, lv in enumerate(levels):
                y = df[(df.cooler == lv) & (df.pump == k)][feat].to_numpy()
                x = j + (k - 1) * 0.27 + rng.uniform(-0.09, 0.09, len(y))
                ax.scatter(x, y, s=4, color=ps.CLASS_COLORS[k], alpha=0.55, lw=0,
                           label=CLS_KO[k] if j == 0 else None)
        ax.set_xticks(range(len(levels)), [f"{lv}%" for lv in levels])
        ax.set_xlabel("냉각기 효율 (해석용, 모델 입력 아님)"); ax.set_ylabel(lab)
        stats[f"{feat}_by_cooler_and_pump_median"] = (df.groupby(["cooler", "pump"])[feat].median().round(3)
                                                      .unstack().to_dict())
    a1.legend(loc="lower right", markerscale=2.5, fontsize=8.5)
    a1.set_title("운전 평균 유량", loc="left")
    a2.set_title("운전 평균 압력", loc="left")
    low = df[(df.cooler == 3) & (df.F_mean < 5)]
    stats["cooler3_lowflow_cycles_by_pump"] = {int(k): int(v) for k, v in low["pump"].value_counts().sort_index().items()}
    stats["cooler3_lowflow_normal_ids"] = low[low.pump == 0]["cycle_id"].tolist()
    fig.tight_layout()
    fig.savefig(FIG_DIR / "fig03_confounding.png")
    plt.close(fig)
    return stats


def fig_within_setting_diff(P: np.ndarray, F: np.ndarray, df: pd.DataFrame) -> dict:
    """Mean waveform difference (leak - normal) computed inside identical cooler/valve/accumulator settings,
    using stable cycles only, then averaged over the 48 settings."""
    st = df[df.stable == 0]
    dP = {1: [], 2: []}; dF = {1: [], 2: []}
    for (c, v, a), g in st.groupby(["cooler", "valve", "accumulator"]):
        idx = {k: g[g.pump == k].index.to_numpy() for k in range(3)}
        if any(len(idx[k]) == 0 for k in range(3)):
            continue
        for k in (1, 2):
            dP[k].append(P[idx[k]].mean(0) - P[idx[0]].mean(0))
            dF[k].append(F[idx[k]].mean(0) - F[idx[0]].mean(0))
    fig, (a1, a2) = plt.subplots(2, 1, figsize=(6.0, 3.5), sharex=True)
    tP = np.arange(6000) / 100.0; tF = np.arange(600) / 10.0
    out = {}
    for k in (1, 2):
        mP = np.median(dP[k], 0); mF = np.median(dF[k], 0)
        a1.plot(tP, mP, color=ps.CLASS_COLORS[k], lw=1.0, label=f"{CLS_KO[k]} - 정상")
        a2.plot(tF, mF, color=ps.CLASS_COLORS[k], lw=1.4, label=f"{CLS_KO[k]} - 정상")
        out[f"n_settings_{k}"] = len(dP[k])
        out[f"flow_diff_mean_20to50s_{k}"] = float(mF[200:500].mean())
        out[f"pressure_diff_mean_20to50s_{k}"] = float(mP[2000:5000].mean())
    for ax in (a1, a2):
        ax.axhline(0, color=ps.AXIS, lw=1)
    a1.set_ylabel("압력 차이 (bar)"); a2.set_ylabel("유량 차이 (L/min)")
    a2.set_xlabel("운전 시작 후 시간 (s)")
    a1.legend(loc="lower right", ncol=2, fontsize=8)
    a1.set_title("같은 설정 안의 '누설 - 정상' 평균 파형 (48개 설정 중앙값)", loc="left")
    fig.align_ylabels([a1, a2])
    fig.savefig(FIG_DIR / "fig04_class_mean_diff.png")
    plt.close(fig)
    return out


def main() -> None:
    ensure_dirs(); ps.apply()
    d = load_processed()
    P, F = d["ps1"], d["fs1"]
    df = pd.read_csv(SPLIT_DIR / "split_assignment.csv")
    df["P_mean"] = P.mean(1); df["F_mean"] = F.mean(1)
    fig_timeline(df)
    tab = fig_samples(P, F, df)
    stats = {"sample_ids": SAMPLE_IDS}
    stats.update(fig_confounding(df))
    stats.update(fig_within_setting_diff(P, F, df))
    save_json(stats, RESULT_DIR / "eda_stats.json")
    print(tab.pivot_table(index="t_s", columns="cycle_id", values=["PS1_bar", "FS1_lpm"]).round(2))
    print({k: v for k, v in stats.items() if not isinstance(v, dict)})


if __name__ == "__main__":
    main()
