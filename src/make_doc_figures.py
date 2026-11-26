"""Figures written for the report document (data files, data structure, leak concept, normalisation, model, code).

Usage:  .venv/bin/python src/make_doc_figures.py
Outputs: figures/doc/*.png   (needs data/processed and splits/; no model or result files)
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plot_style as ps  # noqa: E402
from common import FIG_DIR, RAW_DIR, ROOT  # noqa: E402
from data import Normaliser, get_arrays, split_indices  # noqa: E402

import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Rectangle  # noqa: E402

OUT = FIG_DIR / "doc"
SAMPLE_IDS = {0: 1790, 1: 1750, 2: 1710}       # same as eda.py: cooler 100 %, valve 100 %, accumulator 130 bar
CLS_KO = ["정상(0)", "약한 누설(1)", "심한 누설(2)"]
LIGHT = {"blue": "#e7f1fb", "orange": "#f9ece7", "green": "#e5f4e4", "gray": "#f0efec", "yellow": "#f9eeda"}


def raw_lines(name: str, n: int) -> list[list[str]]:
    with open(RAW_DIR / name, encoding="latin-1") as fh:
        return [next(fh).rstrip("\n").split("\t") for _ in range(n)]


# ---------------------------------------------------------------- A. raw files as a spreadsheet view
def fig_data_files() -> None:
    specs = [("PS1.txt", "압력 PS1 · 2,205행 × 6,000열", [0, 1, 2, 3, 4, 5], 6000, lambda j: f"{j / 100:.2f} s"),
             ("FS1.txt", "유량 FS1 · 2,205행 × 600열", [0, 1, 2, 3, 4, 5], 600, lambda j: f"{j / 10:.1f} s"),
             ("profile.txt", "상태 정답 profile · 2,205행 × 5열", [0, 1, 2, 3, 4], 5, None)]
    prof_head = ["냉각기 %", "밸브 %", "펌프 누설", "축압기 bar", "안정 플래그"]
    fig, axes = plt.subplots(3, 1, figsize=(8.0, 7.4), gridspec_kw={"height_ratios": [1, 1, 1]})
    for ax, (fname, title, cols, ncol, tlab) in zip(axes, specs):
        rows = raw_lines(fname, 5)
        ax.set_axis_off()
        ax.set_xlim(0, 10)
        ax.set_ylim(7.2, 0)
        # file tab
        ax.add_patch(Rectangle((0, 0), 2.3, 0.85, fc="#dcdad3", ec=ps.AXIS, lw=0.8))
        ax.text(0.15, 0.45, fname, family="Menlo", fontsize=9.5, va="center", color=ps.INK)
        ax.text(2.5, 0.45, title, fontsize=9.5, va="center", color=ps.INK2)
        show = [str(c + 1) for c in cols]
        has_last = ncol > len(cols)
        ncell = len(cols) + (2 if has_last else 0)
        x0, w_row = 0.0, 0.9
        w = (10 - w_row) / ncell
        # header rows
        for k in range(ncell):
            x = w_row + k * w
            if has_last and k == len(cols):
                head, sub = "…", ""
            elif has_last and k == len(cols) + 1:
                head, sub = f"열 {ncol}", tlab(ncol - 1)
            else:
                j = cols[k]
                head = f"열 {j + 1}"
                sub = tlab(j) if tlab else prof_head[j]
            ax.add_patch(Rectangle((x, 0.85), w, 1.25, fc="#ecebe6", ec=ps.AXIS, lw=0.6))
            ax.text(x + w / 2, 1.2, head, ha="center", va="center", fontsize=8.5, color=ps.INK, weight="bold")
            ax.text(x + w / 2, 1.75, sub, ha="center", va="center", fontsize=8, color=ps.INK2)
        ax.add_patch(Rectangle((x0, 0.85), w_row, 1.25, fc="#ecebe6", ec=ps.AXIS, lw=0.6))
        for i, vals in enumerate(rows):
            y = 2.1 + i * 1.0
            ax.add_patch(Rectangle((x0, y), w_row, 1.0, fc="#ecebe6", ec=ps.AXIS, lw=0.6))
            ax.text(w_row / 2, y + 0.5, f"행 {i + 1}", ha="center", va="center", fontsize=8.5, color=ps.INK2)
            for k in range(ncell):
                x = w_row + k * w
                if has_last and k == len(cols):
                    v = "…"
                elif has_last and k == len(cols) + 1:
                    v = vals[ncol - 1]
                else:
                    v = vals[cols[k]]
                fc = "white"
                if fname == "profile.txt" and k == 2:
                    fc = LIGHT["orange"]
                ax.add_patch(Rectangle((x, y), w, 1.0, fc=fc, ec=ps.GRID, lw=0.6))
                ax.text(x + w - 0.08, y + 0.5, v, ha="right", va="center", fontsize=9, family="Menlo", color=ps.INK)
    fig.tight_layout(h_pad=0.4)
    fig.savefig(OUT / "doc_data_files.png")
    plt.close(fig)


# ---------------------------------------------------------------- B. how one row of each file maps to one cycle
def box(ax, x, y, w, h, text, fc, ec=None, ls="-", fs=9, color=None, weight="normal", r=0.06):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0,rounding_size={r}", fc=fc,
                                ec=ec or ps.AXIS, lw=0.9, ls=ls))
    ax.text(x + w / 2, y + h / 2, text, ha="center", va="center", fontsize=fs, color=color or ps.INK,
            weight=weight, linespacing=1.35)


def arrow(ax, p, q, color=None, lw=1.1, style="-|>", rad=0.0, ls="-"):
    ax.add_patch(FancyArrowPatch(p, q, arrowstyle=style, mutation_scale=11, color=color or ps.INK2, lw=lw,
                                 connectionstyle=f"arc3,rad={rad}", linestyle=ls, shrinkA=0, shrinkB=0))


def fig_data_structure() -> None:
    fig, ax = plt.subplots(figsize=(8.4, 4.6))
    ax.set_axis_off()
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 5.6)
    ax.text(0, 5.35, "세 파일의 같은 행 번호 = 같은 60초 운전 1회 (예: 행 1750 = 운전 ID 1750)", fontsize=10,
            weight="bold", color=ps.INK)
    xs, cwid = 2.35, 0.9                       # first cell x, cell width
    rows = [(4.25, "PS1.txt 행 i", "압력 bar · 6,000개 · 0.01초 간격", "0.00 s", "0.01 s", "59.99 s"),
            (3.15, "FS1.txt 행 i", "유량 L/min · 600개 · 0.1초 간격", "0.0 s", "0.1 s", "59.9 s")]
    for y, lab, sub, t0, t1, tl in rows:
        ax.text(0.1, y + 0.42, lab, fontsize=9.2, va="center", color=ps.INK, weight="bold")
        ax.text(0.1, y + 0.12, sub, fontsize=7.6, va="center", color=ps.INK2)
        for k, t in enumerate([t0, t1, "…", tl]):
            ax.add_patch(Rectangle((xs + k * cwid, y), cwid, 0.55, fc="white" if t != "…" else ps.SURFACE,
                                   ec=ps.AXIS, lw=0.7))
            ax.text(xs + k * cwid + cwid / 2, y + 0.275, t, ha="center", va="center", fontsize=8, color=ps.INK2)
    ax.add_patch(Rectangle((0, 3.0), 6.15, 1.95, fc="none", ec=ps.BLUE, lw=0.9, ls="--"))
    # profile row
    y = 1.55
    ax.text(0.1, y + 0.42, "profile.txt 행 i", fontsize=9.2, va="center", color=ps.INK, weight="bold")
    ax.text(0.1, y + 0.12, "상태 정답 · 5개", fontsize=7.6, va="center", color=ps.INK2)
    labs = ["냉각기 %", "밸브 %", "펌프 누설\n0·1·2", "축압기 bar", "안정\n플래그"]
    for k, t in enumerate(labs):
        fc = LIGHT["orange"] if k == 2 else "white"
        ax.add_patch(Rectangle((xs + k * cwid, y - 0.05), cwid, 0.75, fc=fc, ec=ps.AXIS, lw=0.7))
        ax.text(xs + k * cwid + cwid / 2, y + 0.32, t, ha="center", va="center", fontsize=7.6, color=ps.INK2,
                linespacing=1.1)
    # roles
    box(ax, 7.3, 3.7, 2.6, 0.55, "모델 입력 (두 파형)", LIGHT["blue"], ec=ps.BLUE, fs=9, weight="bold")
    box(ax, 7.3, 2.45, 2.6, 0.55, "정답 (3열만)", LIGHT["orange"], ec=ps.ORANGE, fs=9, weight="bold")
    box(ax, 7.3, 1.2, 2.6, 0.55, "분할·오류 분석에만 사용", LIGHT["gray"], ec=ps.AXIS, fs=8.6)
    arrow(ax, (6.15, 3.975), (7.3, 3.975), color=ps.BLUE)
    arrow(ax, (xs + 2.5 * cwid, y + 0.7), (7.3, 2.72), color=ps.ORANGE, rad=-0.2)
    arrow(ax, (xs + 5 * cwid, y + 0.25), (7.3, 1.47), color=ps.MUTED)
    ax.text(0, 0.55, "열은 측정 항목(키·몸무게 같은)이 아니라 측정 시각이다. PS1의 열 j = 운전 시작 후 (j-1)/100초의 압력.",
            fontsize=8.8, color=ps.INK2)
    ax.text(0, 0.15, "센서마다 측정 간격이 달라 같은 60초가 PS1은 6,000칸, FS1은 600칸이다.", fontsize=8.8, color=ps.INK2)
    fig.savefig(OUT / "doc_data_structure.png")
    plt.close(fig)


# ---------------------------------------------------------------- C. what internal leakage is (concept sketch)
def fig_leak_concept() -> None:
    fig, ax = plt.subplots(figsize=(8.0, 3.6))
    ax.set_axis_off()
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 4.4)
    box(ax, 0.1, 1.5, 1.6, 1.1, "기름 탱크\n(저압)", LIGHT["gray"])
    # pump body
    ax.add_patch(FancyBboxPatch((3.0, 1.0), 2.6, 2.1, boxstyle="round,pad=0,rounding_size=0.15", fc=LIGHT["blue"],
                                ec=ps.BLUE, lw=1.2))
    ax.text(4.3, 2.82, "펌프", ha="center", fontsize=10, weight="bold", color=ps.INK)
    ax.text(3.15, 1.35, "흡입 쪽\n(저압)", fontsize=8.3, color=ps.INK2, va="center")
    ax.text(5.45, 1.35, "토출 쪽\n(고압)", fontsize=8.3, color=ps.INK2, va="center", ha="right")
    box(ax, 7.6, 1.5, 2.3, 1.1, "밸브·작동기\n(일을 하는 부분)", LIGHT["gray"])
    arrow(ax, (1.7, 2.05), (3.0, 2.05), color=ps.INK2, lw=1.6)
    arrow(ax, (5.6, 2.05), (7.6, 2.05), color=ps.INK2, lw=2.4)
    ax.text(6.6, 2.25, "내보내는 유량", ha="center", fontsize=8.5, color=ps.INK2)
    # leakage path inside pump: from outlet side back to inlet side
    arrow(ax, (5.2, 1.95), (3.4, 1.95), color=ps.ORANGE, lw=1.8, rad=0.45, ls="--")
    ax.text(4.3, 1.2, "", fontsize=8)
    ax.text(4.3, 3.45, "내부 누설: 고압 쪽 기름이 닳은 틈새로 저압 쪽에 되돌아감", ha="center", fontsize=9,
            color=ps.ORANGE, weight="bold")
    ax.text(5.0, 0.45, "결과: 같은 회전수에서 밖으로 내보내는 유량이 줄고, 되돌아간 기름의 압력 에너지는 열로 바뀐다.",
            ha="center", fontsize=8.8, color=ps.INK2)
    ax.text(5.0, 0.05, "개념도(직접 작성). 실제 시험 장치의 배관·센서 위치를 그린 것이 아니다.", ha="center",
            fontsize=7.8, color=ps.MUTED)
    fig.savefig(OUT / "doc_leak_concept.png")
    plt.close(fig)


# ---------------------------------------------------------------- D. raw vs per-timestep normalised (train stats)
def moving_avg(x: np.ndarray, k: int) -> np.ndarray:
    return np.convolve(x, np.ones(k) / k, mode="same")


def fig_normalisation() -> None:
    P, F, y, tab = get_arrays()
    idx = split_indices(tab)
    norm = Normaliser("timestep").fit("P", P[idx["train"]]).fit("F", F[idx["train"]])
    ids = tab["cycle_id"].to_numpy()
    rows = {c: int(np.where(ids == cid)[0][0]) for c, cid in SAMPLE_IDS.items()}
    tp, tf = np.arange(6000) / 100, np.arange(600) / 10
    fig, axes = plt.subplots(2, 2, figsize=(6.3, 5.0), sharex=True)
    for c, r in rows.items():
        col = ps.CLASS_COLORS[c]
        lab = f"ID {SAMPLE_IDS[c]} · {CLS_KO[c]}"
        axes[0, 0].plot(tp, P[r], color=col, lw=1.0, label=lab)
        axes[1, 0].plot(tf, F[r], color=col, lw=1.0)
        zp, zf = norm.transform("P", P[r][None])[0], norm.transform("F", F[r][None])[0]
        axes[0, 1].plot(tp, zp, color=col, lw=0.4, alpha=0.25)
        axes[0, 1].plot(tp, moving_avg(zp, 100), color=col, lw=1.6)
        axes[1, 1].plot(tf, zf, color=col, lw=0.4, alpha=0.25)
        axes[1, 1].plot(tf, moving_avg(zf, 10), color=col, lw=1.6)
    axes[0, 0].set_title("정규화 전: 원본 값")
    axes[0, 1].set_title("정규화 후: 시점별 z-score")
    axes[0, 0].set_ylabel("PS1 압력 (bar)")
    axes[1, 0].set_ylabel("FS1 유량 (L/min)")
    axes[0, 1].set_ylabel("PS1 z-score")
    axes[1, 1].set_ylabel("FS1 z-score")
    for ax in axes[1]:
        ax.set_xlabel("운전 시작 후 시간 (s)")
    for ax in axes[:, 1]:
        ax.axhline(0, color=ps.MUTED, lw=0.8)
        ax.set_ylim(-3.2, 3.2)
    axes[0, 0].legend(loc="upper right", fontsize=7.2, handlelength=1.2)
    fig.tight_layout()
    fig.savefig(OUT / "doc_normalisation.png")
    plt.close(fig)


# ---------------------------------------------------------------- E. model structure (vertical)
def fig_architecture() -> None:
    fig, ax = plt.subplots(figsize=(7.6, 9.2))
    ax.set_axis_off()
    ax.set_xlim(0, 10)
    ax.set_ylim(0, 12.2)
    W, H = 3.3, 0.62
    xl, xr, xc = 0.35, 6.35, 3.35        # left column (pressure), right column (flow), centre column
    def mod(x, y, t, fc=LIGHT["gray"], ec=None, weight="normal"):
        box(ax, x, y, W, H, t, fc, ec=ec, fs=8.8, weight=weight)
    def shape(x, y, t):
        ax.text(x, y, t, fontsize=8.3, color=ps.INK2, ha="left", va="center", family="Menlo")
    # inputs
    box(ax, xl, 11.2, W, 0.75, "압력 PS1 입력\n1 × 6,000 (100 Hz, 60초)", LIGHT["blue"], ec=ps.BLUE, fs=8.8, weight="bold")
    box(ax, xr, 11.2, W - 0.05, 0.75, "유량 FS1 입력\n1 × 600 (10 Hz, 60초)", LIGHT["orange"], ec=ps.ORANGE, fs=8.8, weight="bold")
    # pressure stem
    mod(xl, 10.05, "Conv1d k=11 · BN · ReLU")
    shape(xl + W + 0.1, 10.05 + H / 2, "16×6000")
    mod(xl, 9.05, "MaxPool1d ÷10", fc=LIGHT["yellow"])
    shape(xl + W + 0.1, 9.05 + H / 2, "16×600")
    mod(xl, 8.05, "Conv1d k=5 · BN · ReLU")
    shape(xl + W + 0.1, 8.05 + H / 2, "32×600")
    # flow stem
    mod(xr, 10.05, "Conv1d k=5 · BN · ReLU")
    shape(xr - 0.95, 10.05 + H / 2, "16×600")
    mod(xr, 8.05, "Conv1d k=5 · BN · ReLU")
    shape(xr - 0.95, 8.05 + H / 2, "32×600")
    ax.add_patch(Rectangle((xl - 0.2, 7.85), W + 1.45, 3.0, fc="none", ec=ps.BLUE, lw=0.9, ls="--"))
    ax.text(0.1, 7.75, "압력 stem\n100 Hz → 10 Hz", fontsize=8, color=ps.BLUE, va="top", linespacing=1.3)
    ax.add_patch(Rectangle((xr - 1.05, 7.85), W + 1.25, 3.0, fc="none", ec=ps.ORANGE, lw=0.9, ls="--"))
    ax.text(xr + W + 0.15, 7.75, "유량 stem\n(이미 10 Hz)", fontsize=8, color=ps.ORANGE, va="top", ha="right", linespacing=1.3)
    for x in (xl, xr):
        cx = x + W / 2
        arrow(ax, (cx, 11.2), (cx, 10.05 + H))
    arrow(ax, (xl + W / 2, 10.05), (xl + W / 2, 9.05 + H))
    arrow(ax, (xl + W / 2, 9.05), (xl + W / 2, 8.05 + H))
    arrow(ax, (xr + W / 2, 10.05), (xr + W / 2, 8.05 + H))
    # fusion
    box(ax, xc, 6.55, W, 0.7, "채널 방향으로 이어 붙임 (concat)", LIGHT["green"], ec=ps.AQUA, fs=8.8, weight="bold")
    shape(xc + W + 0.1, 6.9, "64×600")
    ax.text(xc + W + 0.1, 6.62, "← 두 센서가 만나는 곳\n   같은 0.1초 시각끼리 나란히", fontsize=8, color=ps.AQUA, va="top", linespacing=1.3)
    ax.text(0.1, 1.95, "압력 단독·유량 단독 모델:\n해당 stem 하나만 쓰고\ntrunk 입력이 32×600이 된다.\n나머지 층은 같다.", fontsize=8, color=ps.INK2, va="top", linespacing=1.35)
    arrow(ax, (xl + W / 2, 8.05), (xc + 0.8, 6.55 + 0.7), rad=0.15)
    arrow(ax, (xr + W / 2, 8.05), (xc + W - 0.8, 6.55 + 0.7), rad=-0.15)
    # trunk
    ys = [5.25, 4.25, 3.25]
    labs = ["Conv1d k=5 · BN · ReLU · MaxPool ÷2", "Conv1d k=5 · BN · ReLU · MaxPool ÷2", "Conv1d k=5 · BN · ReLU"]
    outs = ["64×300", "64×150", "128×150"]
    prev = 6.55
    for yy, lab, o in zip(ys, labs, outs):
        mod(xc, yy, lab)
        shape(xc + W + 0.1, yy + H / 2, o)
        arrow(ax, (xc + W / 2, prev), (xc + W / 2, yy + H))
        prev = yy
    ax.add_patch(Rectangle((xc - 0.2, 3.05), W + 1.55, 3.0, fc="none", ec=ps.MUTED, lw=0.9, ls="--"))
    ax.text(xc - 1.95, 4.55, "공통 trunk\n(세 모델이\n같은 구조)", fontsize=8, color=ps.INK2, linespacing=1.3)
    mod(xc, 2.2, "Global Average Pooling (시간 평균)")
    shape(xc + W + 0.1, 2.2 + H / 2, "128")
    arrow(ax, (xc + W / 2, 3.25), (xc + W / 2, 2.2 + H))
    mod(xc, 1.2, "Dropout 0.3 · Linear 128→3")
    shape(xc + W + 0.1, 1.2 + H / 2, "3")
    arrow(ax, (xc + W / 2, 2.2), (xc + W / 2, 1.2 + H))
    box(ax, xc, 0.15, W, 0.62, "softmax → 정상 / 약한 / 심한 확률", LIGHT["gray"], fs=8.8, weight="bold")
    arrow(ax, (xc + W / 2, 1.2), (xc + W / 2, 0.77))
    ax.text(0.0, 12.0, "회색 상자 = 연산 층, 오른쪽 글자 = 그 층의 출력 크기(채널 × 시간 길이)", fontsize=8.3, color=ps.INK2)
    fig.savefig(OUT / "doc_architecture.png")
    plt.close(fig)


# ---------------------------------------------------------------- F. code excerpt rendered as an editor view
KW = r"\b(def|class|return|if|else|for|in|import|from|self|super|None)\b"


def fig_code(path: Path, ranges: list[tuple[int, int]], out: str, title: str) -> None:
    allx = path.read_text(encoding="utf-8").splitlines()
    numbered: list[tuple[str, str]] = []
    for k, (a, b) in enumerate(ranges):
        if k:
            numbered.append(("", "..."))
        numbered += [(str(i), allx[i - 1]) for i in range(a, b + 1)]
    lines = [t for _, t in numbered]
    fs, lh = 8.6, 1.42                      # font size (pt) and line height (in units of font size)
    cw = 0.602 * fs                         # Menlo advance width (pt)
    ncols = max(len(s) for s in lines) + 6
    w_in = (ncols * cw + 30) / 72
    h_in = (len(lines) * fs * lh + 40) / 72
    fig = plt.figure(figsize=(w_in, h_in))
    ax = fig.add_axes([0, 0, 1, 1])
    ax.set_axis_off()
    W, Hh = w_in * 72, h_in * 72
    ax.set_xlim(0, W)
    ax.set_ylim(Hh, 0)
    ax.add_patch(Rectangle((0, 0), W, Hh, fc="#fbfbf9", ec=ps.AXIS, lw=1))
    ax.add_patch(Rectangle((0, 0), W, 22, fc="#ecebe6", ec=ps.AXIS, lw=1))
    ax.text(10, 11, title, fontsize=8.5, va="center", family="Menlo", color=ps.INK2)
    x0 = 12 + 5 * cw
    for i, s in enumerate(lines):
        y = 32 + i * fs * lh + fs / 2
        ax.text(12 + 3 * cw, y, numbered[i][0], fontsize=fs, family="Menlo", color=ps.MUTED, ha="right", va="center")
        code, _, com = s.partition("#")
        segs = []
        pos = 0
        for m in re.finditer(KW + r"|(\"[^\"]*\"|'[^']*')|\b(\d+)\b", code):
            if m.start() > pos:
                segs.append((code[pos:m.start()], ps.INK))
            c = "#8b3fd1" if m.group(1) else ("#1a7f4b" if m.group(2) else "#b4580a")
            segs.append((m.group(0), c))
            pos = m.end()
        segs.append((code[pos:], ps.INK))
        if _:
            segs.append(("#" + com, ps.MUTED))
        col = 0
        for t, c in segs:
            if t:
                ax.text(x0 + col * cw, y, t, fontsize=fs, family="Menlo", color=c, va="center", ha="left")
                col += len(t)
    fig.savefig(OUT / out, dpi=220, bbox_inches=None)
    plt.close(fig)


def main() -> None:
    ps.apply()
    OUT.mkdir(parents=True, exist_ok=True)
    fig_data_files()
    fig_data_structure()
    fig_leak_concept()
    fig_normalisation()
    fig_architecture()
    fig_code(ROOT / "src" / "models.py", [(23, 26), (32, 35), (41, 50), (78, 85)], "doc_code_models.png",
             "src/models.py (excerpt)")
    print("wrote", sorted(p.name for p in OUT.glob("*.png")))


if __name__ == "__main__":
    main()
