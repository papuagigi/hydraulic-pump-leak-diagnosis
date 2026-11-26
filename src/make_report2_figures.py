"""Figures for the rewritten report (2026-11-26): concept diagrams, model structure in the lecture's LeNet-5 style,
experiment design, and test-result views. Reads saved results only (no training).

Usage:  .venv/bin/python src/make_report2_figures.py
Outputs: figures/doc/r2_*.png
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plot_style as ps  # noqa: E402
from common import FIG_DIR, RESULT_DIR  # noqa: E402

import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch, Polygon, Rectangle  # noqa: E402

OUT = FIG_DIR / "doc"
W = 6.3
LIGHT = {"blue": "#e7f1fb", "orange": "#f9ece7", "green": "#e5f4e4", "gray": "#f0efec", "yellow": "#f9eeda", "red": "#fbebeb"}
RED = "#c8382b"


def box(ax, x, y, w, h, text, fc, ec=None, fs=8.5, weight="normal", color=None, r=0.08, ls="-", lw=0.9, ha="center"):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0,rounding_size={r}", fc=fc, ec=ec or ps.AXIS, lw=lw, ls=ls))
    tx = x + w / 2 if ha == "center" else x + 0.12
    ax.text(tx, y + h / 2, text, ha=ha, va="center", fontsize=fs, weight=weight, color=color or ps.INK, linespacing=1.3)


def arrow(ax, p, q, color=None, lw=1.1, rad=0.0, ms=10):
    ax.add_patch(FancyArrowPatch(p, q, arrowstyle="-|>", mutation_scale=ms, color=color or ps.INK2, lw=lw,
                                 connectionstyle=f"arc3,rad={rad}", shrinkA=0, shrinkB=0))


def canvas(w, h, xmax, ymax):
    fig, ax = plt.subplots(figsize=(w, h))
    ax.set_axis_off(); ax.set_xlim(0, xmax); ax.set_ylim(0, ymax)
    return fig, ax


# ---------------------------------------------------------------- 1. maintenance strategies (concept)
def maintenance():
    fig, ax = plt.subplots(figsize=(W, 3.1))
    t = np.linspace(0, 12, 480)
    cond = 100 - 2.2 * t - 0.55 * np.exp(0.42 * t)
    tf = t[np.argmax(cond < 30)]
    m = t <= tf
    ax.plot(t[m], cond[m], color=ps.INK, lw=1.8)
    ax.axhline(30, color=RED, lw=0.9, ls="--"); ax.text(0.1, 26, "고장(설비 정지)", color=RED, fontsize=8.5, va="top")
    tp = t[np.argmax(cond < 80)]
    ax.scatter([tp], [80], color=ps.AQUA, s=40, zorder=5)
    ax.annotate("상태 기반 정비:\n센서로 이상을 잡아 고장 전에 점검", (tp, 80), (tp - 2.6, 55), fontsize=8.3, color=ps.INK,
                arrowprops=dict(arrowstyle="-|>", color=ps.AQUA, lw=1))
    ax.scatter([tf], [30], color=RED, s=40, zorder=5)
    ax.annotate("고장 후 정비:\n멈춘 뒤에 수리", (tf, 30), (tf - 1.1, 72), fontsize=8.3, color=ps.INK,
                arrowprops=dict(arrowstyle="-|>", color=RED, lw=1))
    for k, x in enumerate([2.0, 4.0, 6.0]):
        ax.axvline(x, color=ps.ORANGE, lw=0.9, ls=":")
    ax.text(2.05, 101, "주기 정비: 정해진 시간마다 분해·교체 (아직 멀쩡해도)", color=ps.ORANGE, fontsize=8.3, va="bottom")
    ax.set_xlim(0, tf + 0.6); ax.set_ylim(15, 108)
    ax.set_xlabel("운전 시간"); ax.set_ylabel("설비 상태 (%)")
    ax.set_xticks([]); ax.grid(axis="x", visible=False)
    fig.tight_layout(); fig.savefig(OUT / "r2_maintenance.png"); plt.close(fig)


# ---------------------------------------------------------------- 2. TP/FP/FN/TN quadrant
def quadrant():
    fig, ax = canvas(W, 4.0, 10, 6.4)
    x0, y0, cw, chh = 2.1, 0.25, 3.9, 2.45
    ax.text(x0 + cw, 6.25, "모델의 판단 (예측)", ha="center", fontsize=9.5, weight="bold")
    ax.text(x0 + cw / 2, 5.55, "누설 있음 (양성, positive)", ha="center", fontsize=8.8)
    ax.text(x0 + 1.5 * cw, 5.55, "정상 (음성, negative)", ha="center", fontsize=8.8)
    ax.text(0.15, y0 + 1.5 * chh, "실제\n누설 있음", ha="left", va="center", fontsize=8.8, linespacing=1.3)
    ax.text(0.15, y0 + 0.5 * chh, "실제\n정상", ha="left", va="center", fontsize=8.8, linespacing=1.3)
    ax.text(1.35, y0 + chh, "실제 상태", rotation=90, ha="center", va="center", fontsize=9.5, weight="bold")
    cells = [
        (0, 1, "TP  참 양성", "누설을 누설로 맞힘", "→ 필요한 점검을 제때 한다", LIGHT["green"], ps.AQUA),
        (1, 1, "FN  거짓 음성 = 미탐", "누설을 정상으로 놓침", "→ 효율이 떨어진 채 계속 운전,\n   더 큰 고장으로 이어질 수 있다", LIGHT["red"], RED),
        (0, 0, "FP  거짓 양성 = 오경보", "정상을 누설로 판단", "→ 불필요한 정지·분해 점검,\n   멀쩡한 부품 교체", LIGHT["yellow"], ps.ORANGE),
        (1, 0, "TN  참 음성", "정상을 정상으로 맞힘", "→ 그대로 운전한다", LIGHT["green"], ps.AQUA),
    ]
    for cx, cy, head, what, cons, fc, ec in cells:
        x, y = x0 + cx * cw, y0 + cy * chh
        ax.add_patch(Rectangle((x, y), cw, chh, fc=fc, ec="white", lw=3))
        ax.text(x + 0.18, y + chh - 0.38, head, fontsize=9.5, weight="bold", color=ec if ec != ps.AQUA else "#137a55")
        ax.text(x + 0.18, y + chh - 0.95, what, fontsize=8.8, color=ps.INK)
        ax.text(x + 0.18, y + chh - 1.55, cons, fontsize=8.2, color=ps.INK2, va="top", linespacing=1.35)
    fig.savefig(OUT / "r2_quadrant.png"); plt.close(fig)


# ---------------------------------------------------------------- 3. class counts by split
def class_counts():
    tab = pd.read_csv(RESULT_DIR.parent / "splits" / "split_assignment.csv")
    names = ["정상 (0)", "약한 누설 (1)", "심한 누설 (2)"]
    colors = {"train": "#9a988f", "val": "#7fb2ea", "test": "#f2a283"}
    lab = {"train": "train", "val": "validation", "test": "test"}
    fig, ax = plt.subplots(figsize=(W, 2.3))
    for i, c in enumerate([0, 1, 2]):
        left = 0
        for s in ["train", "val", "test"]:
            n = int(((tab.pump == c) & (tab.split == s)).sum())
            ax.barh(i, n, left=left, color=colors[s], height=0.6, edgecolor="white", lw=1.5, label=lab[s] if i == 0 else None)
            if n > 60:
                ax.text(left + n / 2, i, f"{n:,}", ha="center", va="center", fontsize=8.3, color="white" if s != "val" else ps.INK)
            left += n
        ax.text(left + 15, i, f"합계 {left:,}회", va="center", fontsize=8.8, color=ps.INK2)
    ax.set_yticks(range(3), names); ax.invert_yaxis(); ax.set_xlim(0, 1450); ax.set_xlabel("운전 수 (회)")
    ax.grid(axis="y", visible=False)
    ax.legend(loc="lower right", ncol=3, fontsize=8, bbox_to_anchor=(1.0, 1.0))
    fig.tight_layout(); fig.savefig(OUT / "r2_class_counts.png"); plt.close(fig)


# ---------------------------------------------------------------- 4. preprocessing flow
def preprocess_flow():
    fig, ax = canvas(W, 2.75, 10, 4.3)
    steps = [("원본 ZIP", "센서 17종\n+ profile", LIGHT["gray"], ps.AXIS),
             ("① 품질\n검사", "행 2,205 일치\n결측·중복 0", LIGHT["blue"], ps.BLUE),
             ("② 입력·정답\n분리", "입력 PS1·FS1\n정답 3열", LIGHT["blue"], ps.BLUE),
             ("③ 그룹 단위\n분할", "train·val·test\n그룹째 배정", LIGHT["blue"], ps.BLUE),
             ("④ 시점별\n정규화", "train 통계로\n변환", LIGHT["blue"], ps.BLUE),
             ("모델 입력", "1×6,000\n1×600", LIGHT["green"], ps.AQUA)]
    bw, gap = 1.42, 0.27
    for k, (h, sub, fc, ec) in enumerate(steps):
        x = 0.05 + k * (bw + gap)
        box(ax, x, 1.55, bw, 1.75, "", fc, ec=ec)
        ax.text(x + bw / 2, 2.82, h, ha="center", va="center", fontsize=7.9, weight="bold", linespacing=1.15)
        ax.text(x + bw / 2, 2.0, sub, ha="center", va="center", fontsize=7.1, color=ps.INK2, linespacing=1.2)
        if k:
            arrow(ax, (x - gap, 2.22), (x, 2.22))
    why = ["", "같은 운전이 같은\n행인지·빈 값이\n없는지 확인", "누설 대신 다른\n정보를 외우지\n않게 함", "비슷한 연속 운전이\ntest에 섞여 점수가\n부풀지 않게 함", "공통 부하를 빼서\n작은 누설 차이를\n드러냄", ""]
    for k, t in enumerate(why):
        if t:
            x = 0.05 + k * (bw + gap)
            ax.text(x + bw / 2, 1.38, t, ha="center", va="top", fontsize=7.2, color=ps.INK2, linespacing=1.25)
    ax.text(0.05, 0.12, "아래 글씨: 그 단계가 필요한 이유", fontsize=7.2, color=ps.MUTED)
    fig.savefig(OUT / "r2_preprocess_flow.png"); plt.close(fig)


# ---------------------------------------------------------------- 5. random vs group split
def group_split():
    rng = np.random.default_rng(3)
    fig, ax = canvas(W, 2.7, 10, 4.3)
    groups = np.repeat(np.arange(5), 6)
    gcol = ["#cfe0f5", "#f7dccf", "#d7efe2", "#efe3c4", "#e3dcf3"]
    for row, (title, assign) in enumerate([("무작위 분할", rng.choice(["T", "E"], size=30, p=[0.7, 0.3])),
                                           ("그룹 단위 분할 (우리 방법)", np.array(["T"] * 12 + ["E"] * 6 + ["T"] * 12))]):
        y = 2.65 - row * 1.85
        ax.text(0.05, y + 0.85, title, fontsize=8.8, weight="bold")
        for i in range(30):
            x = 0.05 + i * 0.322
            ax.add_patch(Rectangle((x, y), 0.29, 0.5, fc=gcol[groups[i]], ec="white", lw=1))
            col = ps.INK if assign[i] == "T" else RED
            ax.text(x + 0.145, y + 0.25, "학" if assign[i] == "T" else "시", ha="center", va="center", fontsize=6.8, color=col,
                    weight="bold" if assign[i] == "E" else "normal")
    ax.text(0.05, 0.02, "칸 하나 = 운전 1회, 같은 색 = 같은 부품 설정이 이어진 그룹(파형이 거의 같음).  학 = train, 시 = test",
            fontsize=7.4, color=ps.INK2)
    ax.text(9.95, 2.65 + 0.85, "같은 색 그룹이 train과 test에 함께 들어감 → test 점수가 부풀 수 있음", ha="right", fontsize=7.4, color=RED)
    ax.text(9.95, 0.8 + 0.85, "그룹 전체가 한쪽에만 들어감", ha="right", fontsize=7.4, color="#137a55")
    fig.savefig(OUT / "r2_group_split.png"); plt.close(fig)


# ---------------------------------------------------------------- 6. model structure in the LeNet-5 style of the lecture
def stack(ax, x, y, length, ch, color, label, label_above=True):
    """Feature maps drawn as offset strips: width ~ log10(length), number of strips ~ channels."""
    w = 0.55 + 0.42 * np.log10(length)
    n = int(np.clip(np.round(np.log2(ch) / 1.4) + 1, 1, 6))
    d = 0.11
    for i in range(n):
        ax.add_patch(Rectangle((x + i * d, y + i * d), w, 0.62, fc=color, ec=ps.INK2, lw=0.7))
    top = y + (n - 1) * d + 0.62
    if label_above:
        ax.text(x + (n - 1) * d / 2 + w / 2, top + 0.12, label, ha="center", va="bottom", fontsize=7.3, color=ps.INK, linespacing=1.15)
    return x + (n - 1) * d + w, y + (n - 1) * d / 2 + 0.31


def lenet_model():
    fig, ax = canvas(7.6, 6.6, 15.2, 13.2)
    cP, cF, cM = "#d6e6f8", "#fbe0d4", "#d4efe3"
    ax.text(0.05, 12.9, "압력 경로 (PS1, 100 Hz)", fontsize=8.6, weight="bold", color=ps.BLUE)
    xe, ym = stack(ax, 0.1, 10.8, 6000, 1, "white", "INPUT\n1@6000")
    xs = [xe]
    x1, _ = stack(ax, 2.6, 10.8, 6000, 16, cP, "C1: f. maps\n16@6000")
    x2, _ = stack(ax, 5.25, 10.8, 600, 16, cP, "S2: f. maps\n16@600")
    x3, _ = stack(ax, 7.6, 10.8, 600, 32, cP, "C3: f. maps\n32@600")
    for a, b in [(xe, 2.6), (x1, 5.25), (x2, 7.6)]:
        arrow(ax, (a + 0.08, 11.15), (b - 0.08, 11.15), lw=0.9, ms=8)
    ax.text(0.05, 9.05, "유량 경로 (FS1, 10 Hz)", fontsize=8.6, weight="bold", color=ps.ORANGE)
    xe2, _ = stack(ax, 0.1, 7.0, 600, 1, "white", "INPUT\n1@600")
    y1, _ = stack(ax, 2.6, 7.0, 600, 16, cF, "C1: f. maps\n16@600")
    y2, _ = stack(ax, 5.25, 7.0, 600, 32, cF, "C2: f. maps\n32@600")
    for a, b in [(xe2, 2.6), (y1, 5.25)]:
        arrow(ax, (a + 0.08, 7.35), (b - 0.08, 7.35), lw=0.9, ms=8)
    # concat
    xc, _ = stack(ax, 10.6, 8.85, 600, 64, cM, "결합(concat)\n64@600")
    arrow(ax, (x3 + 0.08, 11.2), (10.55, 9.45), lw=0.9, ms=8, rad=-0.15)
    arrow(ax, (y2 + 0.08, 7.4), (10.55, 9.05), lw=0.9, ms=8, rad=0.15)
    ax.text(11.95, 8.45, "두 센서가 만나는 곳\n(같은 0.1초끼리)", fontsize=7.2, color="#137a55", va="top", linespacing=1.2)
    # trunk
    ax.text(1.0, 4.5, "공통 trunk와 출력 (세 모델이 같음)", fontsize=8.6, weight="bold", color=ps.INK2)
    t1, _ = stack(ax, 0.1, 2.35, 600, 64, cM, "C4: f. maps\n64@600")
    t2, _ = stack(ax, 2.55, 2.35, 300, 64, cM, "S5: f. maps\n64@300")
    t3, _ = stack(ax, 4.85, 2.35, 300, 64, cM, "C6: f. maps\n64@300")
    t4, _ = stack(ax, 7.1, 2.35, 150, 64, cM, "S7: f. maps\n64@150")
    t5, _ = stack(ax, 9.3, 2.35, 150, 128, cM, "C8: f. maps\n128@150")
    for a, b in [(t1, 2.55), (t2, 4.85), (t3, 7.1), (t4, 9.3)]:
        arrow(ax, (a + 0.08, 2.7), (b - 0.08, 2.7), lw=0.9, ms=8)
    ax.plot([11.75, 11.75, 0.3, 0.3], [8.8, 5.05, 5.05, 3.95], color=ps.INK2, lw=0.9)
    arrow(ax, (0.3, 4.0), (0.3, 3.3), lw=0.9, ms=8)
    # GAP / FC / output (vectors)
    for x, n, lab in [(12.0, 6, "GAP\n128"), (13.3, 3, "FC\n3"), (14.45, 3, "OUTPUT\n정상·약한·심한")]:
        for i in range(n):
            ax.add_patch(Rectangle((x, 2.25 + i * 0.22), 0.28, 0.2, fc=cM if x < 14 else "white", ec=ps.INK2, lw=0.7))
        ax.text(x + 0.14, 2.25 + n * 0.22 + 0.12, lab, ha="center", va="bottom", fontsize=7.3, linespacing=1.15)
    arrow(ax, (t5 + 0.08, 2.7), (11.95, 2.7), lw=0.9, ms=8)
    arrow(ax, (12.33, 2.7), (13.25, 2.6), lw=0.9, ms=8)
    arrow(ax, (13.63, 2.6), (14.4, 2.6), lw=0.9, ms=8)
    # parameter rows (lecture style: h / s / k / p under each operation)
    def prm(x, y, txt, op):
        ax.text(x, y, op, fontsize=7.0, color=ps.INK2, style="italic")
        ax.text(x, y - 0.32, txt, fontsize=7.0, color=ps.INK, family="Menlo", va="top", linespacing=1.15)
    prm(1.55, 10.5, "h=11 s=1\nk=16 p=5", "Convolution")
    prm(4.2, 10.5, "h=10\ns=10", "Max pooling")
    prm(6.6, 10.5, "h=5 s=1\nk=32 p=2", "Convolution")
    prm(1.55, 6.7, "h=5 s=1\nk=16 p=2", "Convolution")
    prm(4.2, 6.7, "h=5 s=1\nk=32 p=2", "Convolution")
    prm(1.35, 2.05, "h=5 s=1\nk=64 p=2", "Conv")
    prm(3.75, 2.05, "h=2\ns=2", "Max pool")
    prm(6.05, 2.05, "h=5 s=1\nk=64 p=2", "Conv")
    prm(8.3, 2.05, "h=2\ns=2", "Max pool")
    prm(10.6, 2.05, "h=5 s=1\nk=128 p=2", "Conv")
    ax.text(0.05, 0.25, "h: kernel 크기   s: stride   k: kernel 개수(= 출력 채널 수)   p: padding      "
            "n@w: 채널 n개, 길이 w의 feature map   Conv 뒤에는 BatchNorm·ReLU", fontsize=7.0, color=ps.INK2)
    fig.savefig(OUT / "r2_lenet_model.png"); plt.close(fig)


# ---------------------------------------------------------------- 7. experiment design
def experiment_design():
    fig, ax = canvas(W, 3.9, 10, 6.2)
    box(ax, 0.05, 4.75, 3.15, 1.3, "train 1,582회\n모델 가중치를 학습", LIGHT["gray"], ec=ps.AXIS, fs=8.4)
    box(ax, 3.4, 4.75, 3.15, 1.3, "validation 306회\n설정과 epoch를 고름", LIGHT["blue"], ec=ps.BLUE, fs=8.4)
    box(ax, 6.75, 4.75, 3.2, 1.3, "test 317회\n마지막에 1번만 평가", LIGHT["orange"], ec=ps.ORANGE, fs=8.4)
    ax.text(0.05, 6.12, "데이터 3묶음의 역할 (설정 조합 단위로 나눔, 4.3.3)", fontsize=8.4, weight="bold")
    box(ax, 0.05, 1.3, 4.55, 2.85, "", "white", ec=ps.BLUE, lw=1.2)
    ax.text(0.2, 3.85, "단계 A. validation set으로 설정 고르기", fontsize=8.4, weight="bold", color=ps.BLUE)
    ax.text(0.2, 3.5, "· seed 100·101·102\n· 정규화·결합 위치·증강·학습 길이를\n  하나씩 바꿔 validation macro-F1 비교\n· 세 입력 구성(압력·유량·압력+유량) 평균\n· 채택 규칙은 결과를 보기 전에 정함",
            fontsize=7.8, va="top", linespacing=1.4)
    box(ax, 5.4, 1.3, 4.55, 2.85, "", "white", ec=ps.ORANGE, lw=1.2)
    ax.text(5.55, 3.85, "단계 B. test set으로 최종 판단", fontsize=8.4, weight="bold", color=ps.ORANGE)
    ax.text(5.55, 3.5, "· 고른 설정을 고정\n· seed 0~4로 다시 학습(epoch는 validation)\n· test를 1번 예측해 판단 기준과 비교\n· 이 결과를 보고 다시 조정하지 않음",
            fontsize=7.8, va="top", linespacing=1.4)
    arrow(ax, (4.62, 3.05), (5.38, 3.05), lw=1.3)
    ax.text(5.0, 3.25, "설정\n고정", ha="center", va="bottom", fontsize=7.4, color=ps.INK2, linespacing=1.1)
    box(ax, 0.05, 0.05, 9.9, 1.05, "진단 모델: 압력+유량 1D CNN (설정 선택에는 처음 계획대로 압력 단독·유량 단독 모델도 함께 학습)\n"
        "판단 기준: 누설 recall 0.99 이상, 누설 precision 0.95 이상, 등급별 F1 0.95 이상 (seed 5개 모두)", LIGHT["gray"], fs=7.6)
    fig.savefig(OUT / "r2_experiment_design.png"); plt.close(fig)


# ---------------------------------------------------------------- 8. where weak / normal cycles went (test, 5-seed mean)
def weak_outcomes():
    pr = pd.read_csv(RESULT_DIR / "final" / "predictions_all.csv")
    pr = pr[(pr.split == "test") & pr.model.isin(["CNN_P", "CNN_F", "CNN_PF"])]
    names = {"CNN_P": "압력 단독", "CNN_F": "유량 단독", "CNN_PF": "압력+유량"}
    pred_lab = ["정상으로 판단", "약한 누설로 판단", "심한 누설로 판단"]
    fig, axes = plt.subplots(1, 2, figsize=(W, 2.6), sharey=True)
    for ax, true_c, n, title in [(axes[0], 1, 102, "실제 약한 누설 102회의 판단"), (axes[1], 0, 112, "실제 정상 112회의 판단")]:
        for i, m in enumerate(["CNN_P", "CNN_F", "CNN_PF"]):
            g = pr[(pr.model == m) & (pr.y_true == true_c)]
            cnt = [len(g[g.y_pred == c]) / g.seed.nunique() for c in range(3)]
            left = 0
            for c in range(3):
                ax.barh(i, cnt[c], left=left, color=ps.CLASS_COLORS[c], height=0.6, edgecolor="white", lw=1.2,
                        label=pred_lab[c] if (i == 0 and true_c == 1) else None)
                if cnt[c] >= 9:
                    ax.text(left + cnt[c] / 2, i, f"{cnt[c]:.1f}", ha="center", va="center", fontsize=8, color="white")
                left += cnt[c]
            wrong = n - cnt[true_c]
            ax.text(n + 2, i, f"틀림 {wrong:.1f}", va="center", fontsize=8, color=RED if wrong > 0 else ps.INK2)
        ax.set_title(title, loc="left", fontsize=9.5); ax.set_xlim(0, n + 22); ax.set_xlabel("운전 수 (seed 5개 평균)")
        ax.grid(axis="y", visible=False)
    axes[0].set_yticks(range(3), [names[m] for m in ["CNN_P", "CNN_F", "CNN_PF"]]); axes[0].invert_yaxis()
    fig.legend(loc="lower center", ncol=3, fontsize=8, bbox_to_anchor=(0.55, -0.02))
    fig.tight_layout(rect=(0, 0.1, 1, 1)); fig.savefig(OUT / "r2_weak_outcomes.png"); plt.close(fig)


# ---------------------------------------------------------------- 9. differences with 95% group-bootstrap intervals
def ci_forest():
    b = json.load(open(RESULT_DIR / "final" / "bootstrap_test.json"))
    w = json.load(open(RESULT_DIR / "final" / "weak_leak_test.json"))
    rows = [("CNN_P", "CNN_F", "유량 단독 - 압력 단독"), ("CNN_F", "CNN_PF", "압력+유량 - 유량 단독"), ("CNN_P", "CNN_PF", "압력+유량 - 압력 단독")]
    panels = [("macro-F1 차이", lambda a, c: b[f"diff_{c}_minus_{a}_macro_f1"]),
              ("약한 누설 F1 차이", lambda a, c: w[f"diff_{c}_minus_{a}_weak_f1"]),
              ("정상 오경보 수 차이 (/112)", lambda a, c: b[f"diff_{c}_minus_{a}_normal_FA"])]
    fig, axes = plt.subplots(1, 3, figsize=(W, 2.35), sharey=True)
    for ax, (title, get) in zip(axes, panels):
        for i, (a, c, _) in enumerate(rows):
            d = get(a, c); lo, hi = d["ci95"]
            sig = lo > 0 or hi < 0
            col = ps.AQUA if sig else ps.MUTED
            ax.plot([lo, hi], [i, i], color=col, lw=2.2, solid_capstyle="round")
            ax.scatter([d["point"]], [i], color=col, s=30, zorder=5, edgecolor="white", lw=0.8)
            ax.text(d["point"], i - 0.3, f"{d['point']:+.3f}" if "F1" in title else f"{d['point']:+.1f}", ha="center", fontsize=7.4, color=ps.INK2)
        ax.axvline(0, color=ps.INK2, lw=0.9)
        ax.set_xlim(*( (-9, 2) if "오경보" in title else (-0.03, 0.31) ))
        ax.set_title(title, loc="left", fontsize=8.8); ax.grid(axis="y", visible=False); ax.tick_params(labelsize=7.5)
    axes[0].set_yticks(range(3), [r[2] for r in rows], fontsize=7.8); axes[0].invert_yaxis(); axes[0].set_ylim(2.6, -0.7)
    fig.tight_layout(); fig.savefig(OUT / "r2_ci_forest.png"); plt.close(fig)


# ---------------------------------------------------------------- 10. photo pairs (licensed images, see report sources)
def pair(files, labels, out, h=520):
    from PIL import Image, ImageDraw, ImageFont
    web = FIG_DIR.parent / "report" / "assets" / "web_images"
    ims = []
    for f in files:
        im = Image.open(web / f).convert("RGB")
        ims.append(im.resize((int(im.width * h / im.height), h)))
    gap, pad = 24, 46
    canvas_ = Image.new("RGB", (sum(i.width for i in ims) + gap * (len(ims) - 1), h + pad), "white")
    font = ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 26)
    tw = [max(im.width, int(font.getlength(lab)) + 12) for im, lab in zip(ims, labels)]
    canvas_ = Image.new("RGB", (sum(tw) + gap * (len(ims) - 1), h + pad), "white")
    x = 0
    for im, lab, w in zip(ims, labels, tw):
        canvas_.paste(im, (x + (w - im.width) // 2, 0))
        ImageDraw.Draw(canvas_).text((x + 4, h + 8), lab, fill=(40, 40, 40), font=font)
        x += w + gap
    canvas_.save(OUT / out)


# ---------------------------------------------------------------- research question: criteria and confusion matrix
def criteria():
    c = json.loads((RESULT_DIR / "final" / "criteria_test.json").read_text(encoding="utf-8"))
    m, crit = c["main"], c["criteria"]
    rows = [("leak_recall", "누설 recall\n(미탐이 적을수록 높음)"), ("leak_precision", "누설 precision\n(오경보가 적을수록 높음)"),
            ("f1_normal", "정상 F1"), ("f1_weak", "약한 누설 F1"), ("f1_severe", "심한 누설 F1")]
    seeds = sorted(m["per_seed"], key=int)
    offs = np.linspace(-0.16, 0.16, len(seeds))
    fig, ax = plt.subplots(figsize=(W, 3.5))
    n = len(rows)
    for i, (k, _) in enumerate(rows):
        y = n - 1 - i
        t = crit[k]
        ax.plot([t, t], [y - 0.3, y + 0.3], color=RED, lw=1.4, ls="--", zorder=2)
        ax.text(t - 0.002, y + 0.3, f"기준 {t:.2f}", ha="right", va="center", fontsize=7.4, color=RED)
        vals = [m["per_seed"][s][k] for s in seeds]
        ax.scatter(vals, y + offs, s=22, color=ps.BLUE, edgecolor="white", linewidth=0.6, zorder=3)
        ax.text(1.004, y, f"{np.mean(vals):.3f}", va="center", fontsize=8.2, color=ps.INK)
    ax.set_yticks(range(n), [lab for _, lab in rows][::-1], fontsize=8)
    ax.set_xlim(0.90, 1.014); ax.set_ylim(-0.6, n - 0.4)
    ax.set_xlabel("값 (1.000이 가장 좋음). 오른쪽 숫자 = seed 5개 평균")
    ax.set_title("압력+유량 1D CNN과 판단 기준 (test 317회, seed 5개)", loc="left", fontsize=9.5)
    from matplotlib.lines import Line2D
    handles = [Line2D([], [], marker="o", ls="", color=ps.BLUE, markersize=5, label="seed별 값 (5개)"),
               Line2D([], [], color=RED, ls="--", lw=1.4, label="판단 기준 (이 값 이상)")]
    ax.legend(handles=handles, loc="lower left", fontsize=7.8, frameon=True)
    fig.tight_layout(); fig.savefig(OUT / "r2_criteria.png"); plt.close(fig)


def confusion_pf():
    from matplotlib.colors import LinearSegmentedColormap
    pr = pd.read_csv(RESULT_DIR / "final" / "predictions_all.csv")
    t = pr[(pr.split == "test") & (pr.model == "CNN_PF")]
    cms = [pd.crosstab(g.y_true, g.y_pred).reindex(index=[0, 1, 2], columns=[0, 1, 2], fill_value=0).to_numpy()
           for _, g in t.groupby("seed")]
    cm = np.mean(cms, axis=0)
    names = ["정상", "약한 누설", "심한 누설"]
    fig, ax = plt.subplots(figsize=(4.6, 3.6))
    ax.imshow(cm, cmap=LinearSegmentedColormap.from_list("b", ["#ffffff", ps.BLUE]), vmin=0, vmax=cm.max())
    tag = {(1, 0): "미탐(FN)", (2, 0): "미탐(FN)", (0, 1): "오경보(FP)", (0, 2): "오경보(FP)", (1, 2): "등급 혼동", (2, 1): "등급 혼동"}
    for i in range(3):
        for j in range(3):
            v = cm[i, j]
            ax.text(j, i - (0.08 if (i, j) in tag else 0), f"{v:.0f}" if float(v).is_integer() else f"{v:.1f}",
                    ha="center", va="center", fontsize=11, color="white" if v > cm.max() / 2 else ps.INK)
            if (i, j) in tag:
                ax.text(j, i + 0.26, tag[(i, j)], ha="center", va="center", fontsize=7, color=RED if "혼동" not in tag[(i, j)] else ps.INK2)
    ax.set_xticks(range(3), names); ax.set_yticks(range(3), names)
    ax.set_xlabel("모델의 판단"); ax.set_ylabel("실제 등급"); ax.grid(False)
    ax.set_title("압력+유량 1D CNN의 test 혼동 행렬\n(운전 수, seed 5개 평균)", loc="left", fontsize=9.5)
    fig.tight_layout(); fig.savefig(OUT / "r2_confusion_pf.png"); plt.close(fig)


def learning_curves_pf():
    runs = json.loads((RESULT_DIR / "final" / "runs.json").read_text(encoding="utf-8"))
    pf = sorted((d for d in runs.values() if isinstance(d, dict) and d.get("cfg", {}).get("sensors") == "PF"), key=lambda d: d["seed"])
    fig, (a1, a2) = plt.subplots(1, 2, figsize=(W, 2.8))
    for d in pf:
        h = d["history"]; ep = [x["epoch"] for x in h]
        a1.plot(ep, [x["train_loss"] for x in h], color=ps.BLUE, lw=0.9, alpha=0.85)
        a1.plot(ep, [x["val_loss"] for x in h], color=ps.ORANGE, lw=0.9, alpha=0.85, ls="--")
        a2.plot(ep, [x["val_macro_f1"] for x in h], color=ps.AQUA, lw=0.9, alpha=0.9)
        hb = next(x for x in h if x["epoch"] == d["best_epoch"])
        a2.scatter([d["best_epoch"]], [hb["val_macro_f1"]], s=16, color=ps.INK, zorder=3)
    a1.set_yscale("log"); a1.set_xlabel("epoch"); a1.set_ylabel("loss (로그 눈금)")
    a1.minorticks_off(); a1.set_yticks([1, 0.1, 0.01, 0.001], ["1", "0.1", "0.01", "0.001"])
    a1.set_title("train loss(실선)와 validation loss(점선)", loc="left", fontsize=9)
    a2.set_xlabel("epoch"); a2.set_ylabel("validation macro-F1"); a2.set_ylim(0.5, 1.02)
    a2.set_title("validation macro-F1 (점 = 선택된 epoch)", loc="left", fontsize=9)
    fig.tight_layout(); fig.savefig(OUT / "r2_learning_pf.png"); plt.close(fig)


if __name__ == "__main__":
    ps.apply()
    OUT.mkdir(parents=True, exist_ok=True)
    maintenance(); quadrant(); class_counts(); preprocess_flow(); group_split(); lenet_model(); experiment_design()
    weak_outcomes(); ci_forest(); criteria(); confusion_pf(); learning_curves_pf()
    pair(["injection_molding_robot.jpg", "excavator.jpg"], ["(가) 공장의 생산 설비", "(나) 유압으로 팔을 움직이는 굴착기"], "r2_industry.png")
    pair(["pressure_sensor_ru.jpg", "turbine_flowmeter.png"], ["(가) 산업용 압력 센서", "(나) 터빈 유량계 구조"], "r2_sensors.png")
    print("wrote", sorted(p.name for p in OUT.glob("r2_*.png")))
