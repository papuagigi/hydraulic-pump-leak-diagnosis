"""Follow one real test cycle through the trained pressure+flow CNN and record each layer's output shape.

Usage:  .venv/bin/python src/walkthrough.py [--cycle ID] [--seed 0]
Default cycle = representative case E (weak leak) from results/final/representative_cases.json (else the first test weak leak).
Outputs: figures/fig13_walkthrough.png, results/final/walkthrough.json
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
import torch

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plot_style as ps  # noqa: E402
from common import CKPT_DIR, FIG_DIR, RESULT_DIR, load_json, save_json  # noqa: E402
from data import get_arrays  # noqa: E402
from models import LeakCNN  # noqa: E402

import matplotlib.pyplot as plt  # noqa: E402

CLS = ["정상", "약한 누설", "심한 누설"]


def load_model(sensors: str, seed: int):
    ck = torch.load(CKPT_DIR / "final" / f"CNN_{sensors}_seed{seed}.pt", map_location="cpu", weights_only=False)
    cfg = ck["cfg"]
    m = LeakCNN(cfg["sensors"], cfg["fusion"], dropout=cfg["dropout"])
    m.load_state_dict(ck["state_dict"])
    m.eval()
    return m, ck


def norm(x, stats):
    mu, sd = stats
    return (x - mu.numpy()) / sd.numpy()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cycle", type=int, default=None)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--pf-only", action="store_true",
                    help="panel 4 shows the pressure+flow model only; writes figures/doc/r2_walkthrough_pf.png instead of fig13")
    a = ap.parse_args()
    P, F, y, tab = get_arrays()
    if a.cycle is None:
        reps = load_json(RESULT_DIR / "final" / "representative_cases.json")
        cid = reps.get("E_weak_called_severe_by_P_not_PF", {}).get("cycle_id")
        if cid is None:
            cid = int(tab[(tab.split == "test") & (tab.pump == 1)].cycle_id.iloc[0])
    else:
        cid = a.cycle
    i = cid - 1
    m, ck = load_model("PF", a.seed)
    st = ck["norm_stats"]
    p = torch.tensor(norm(P[i], st["P"]), dtype=torch.float32)[None, None]
    f = torch.tensor(norm(F[i], st["F"]), dtype=torch.float32)[None, None]
    shapes = {"input_pressure": list(p.shape[1:]), "input_flow": list(f.shape[1:])}
    with torch.no_grad():
        ps_out = m.p_stem(p); fs_out = m.f_stem(f)
        fused = torch.cat([ps_out, fs_out], 1)
        shapes.update({"pressure_stem": list(ps_out.shape[1:]), "flow_stem": list(fs_out.shape[1:]),
                       "fused": list(fused.shape[1:])})
        h = fused
        stage_maps = []
        for li, layer in enumerate(m.trunks[0].net):
            h = layer(h)
            if isinstance(layer, (torch.nn.MaxPool1d,)) or li == len(m.trunks[0].net) - 1:
                stage_maps.append(h.clone())
                shapes[f"trunk_after_layer{li}"] = list(h.shape[1:])
        gap = h.mean(-1)
        logits = m.head(gap)
        prob = torch.softmax(logits, 1)[0].numpy()
        shapes["gap"] = list(gap.shape[1:]); shapes["logits"] = list(logits.shape[1:])
    probs = {"PF": prob.tolist()}
    for s in ["P", "F"]:
        ms, cks = load_model(s, a.seed)
        stt = cks["norm_stats"]
        with torch.no_grad():
            pp = torch.tensor(norm(P[i], stt["P"]), dtype=torch.float32)[None, None] if "P" in s else None
            ff = torch.tensor(norm(F[i], stt["F"]), dtype=torch.float32)[None, None] if "F" in s else None
            probs[s] = torch.softmax(ms(pp, ff), 1)[0].numpy().tolist()

    ps.apply()
    fig = plt.figure(figsize=(8.1, 5.3))
    gs = fig.add_gridspec(3, 3, height_ratios=[1, 1.1, 1], width_ratios=[1, 1, 0.6], hspace=0.75, wspace=0.35)
    tP = np.arange(6000) / 100; tF = np.arange(600) / 10
    ax = fig.add_subplot(gs[0, 0]); ax.plot(tP, P[i], color=ps.BLUE, lw=0.9)
    ax.set_title("① PS1 압력 1×6000", loc="left", fontsize=9.5); ax.set_ylabel("bar"); ax.set_xlabel("s")
    ax = fig.add_subplot(gs[0, 1]); ax.plot(tF, F[i], color=ps.ORANGE, lw=1.1)
    ax.set_title("① FS1 유량 1×600", loc="left", fontsize=9.5); ax.set_ylabel("L/min"); ax.set_xlabel("s")
    for col, (mat, ttl) in enumerate([(ps_out[0].numpy(), "② 압력 stem 출력 32×600"),
                                      (fs_out[0].numpy(), "② 유량 stem 출력 32×600")]):
        ax = fig.add_subplot(gs[1, col])
        ax.imshow(mat, aspect="auto", cmap="Blues" if col == 0 else "Oranges", extent=[0, 60, mat.shape[0], 0])
        ax.set_title(ttl, loc="left", fontsize=9.5); ax.set_ylabel("채널"); ax.set_xlabel("s (10 Hz 격자)"); ax.grid(False)
    ax = fig.add_subplot(gs[2, 0:2])
    last = stage_maps[-1][0].numpy()
    ax.imshow(last, aspect="auto", cmap="Greens", extent=[0, 60, last.shape[0], 0])
    ax.set_title("③ 결합 64×600 → trunk → 128×150 특징 지도 (→ 시간 평균 128개)", loc="left", fontsize=9.5)
    ax.set_ylabel("채널"); ax.set_xlabel("s"); ax.grid(False)
    ax = fig.add_subplot(gs[:, 2])
    names = [("PF", "압력+유량")] if a.pf_only else [("P", "압력 단독"), ("F", "유량 단독"), ("PF", "압력+유량")]
    yb = np.arange(len(names))
    for j, (k, lab) in enumerate(names):
        left = 0
        for c in range(3):
            ax.barh(j, probs[k][c], left=left, color=ps.CLASS_COLORS[c], height=0.55, edgecolor="white", lw=1.5,
                    label=CLS[c] if j == 0 else None)
            if probs[k][c] > 0.12:
                ax.text(left + probs[k][c] / 2, j, f"{probs[k][c]:.2f}", ha="center", va="center", color="white",
                        fontsize=8.5, fontweight="bold")
            left += probs[k][c]
    ax.set_yticks(yb, ["압+유"] if a.pf_only else ["압력", "유량", "압+유"]); ax.set_xlim(0, 1); ax.invert_yaxis()
    if a.pf_only:
        ax.set_ylim(2.5, -2.5)   # one thin bar in the middle of the tall panel
    ax.set_title(f"④ 확률 (seed {a.seed})", loc="left", fontsize=9.5); ax.set_xlabel("확률"); ax.grid(False)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.16), ncol=1, fontsize=8)
    r = tab.iloc[i]
    if a.pf_only:
        fig.savefig(FIG_DIR / "doc" / "r2_walkthrough_pf.png")
        plt.close(fig)
        print("wrote figures/doc/r2_walkthrough_pf.png", probs["PF"])
        return
    fig.savefig(FIG_DIR / "fig13_walkthrough.png")
    plt.close(fig)
    save_json({"cycle_id": cid, "y_true": int(y[i]), "seed": a.seed, "shapes": shapes, "probs": probs,
               "cooler": int(r.cooler), "valve": int(r.valve), "accumulator": int(r.accumulator), "stable": int(r.stable)},
              RESULT_DIR / "final" / "walkthrough.json")
    print(shapes, probs)


if __name__ == "__main__":
    main()
