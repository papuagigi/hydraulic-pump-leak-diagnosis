"""Write markdown performance tables from saved results and insert them into README.md between markers.

Usage:  .venv/bin/python src/write_tables.py
Outputs: results/final/performance_table.md, README.md (section between <!-- RESULTS:START --> and <!-- RESULTS:END -->)
"""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import RESULT_DIR, ROOT, load_json  # noqa: E402

D = load_json(ROOT / "report" / "deck_data.json")


def n(v):
    return str(int(round(v))) if abs(v - round(v)) < 1e-9 else f"{v:.1f}"


def main():
    I, BV = D["initial"], D["baseline_val"]
    L = []
    L.append("#### validation set으로 설정 고르기 (train·validation만 사용, seed 100·101·102, validation macro-F1 평균 ± 표준편차)\n")
    L.append("| 단계 | 바꾼 것 | 압력 | 유량 | 압력+유량 | 결정 |")
    L.append("|---|---|---|---|---|---|")
    L.append(f"| B | 요약 특징 + 로지스틱 회귀 (C는 val로 선택) | {BV['P']['lr']:.3f} | {BV['F']['lr']:.3f} | {BV['PF']['lr']:.3f} | 기준선 |")
    L.append(f"| B | 요약 특징 + 랜덤 포레스트 | {BV['P']['rf']:.3f} | {BV['F']['rf']:.3f} | {BV['PF']['rf']:.3f} | 참고 |")
    iv = lambda t: f"{I[t]['mean']:.3f} ± {I[t]['sd']:.3f}" if t in I else "-"
    rows = [("E1", "기준 CNN (scalar 정규화, mid-fusion, 60 epoch)", "출발점"), ("E2", "정규화 scalar → 시점별", "채택"),
            ("E4", "증강(진폭 ±5%, 잡음 0.05)", "기각"), ("E5", "60 → 100 epoch", "기각")]
    for tag, what, dec in rows:
        L.append(f"| {tag} | {what} | {iv(tag + '_P')} | {iv(tag + '_F')} | {iv(tag + '_PF')} | {dec} |")
    L.append(f"| E3 | late fusion (PF만) | - | - | {iv('E3_PF_late')} | 기각 |")
    L.append("")
    C = load_json(RESULT_DIR / "final" / "criteria_test.json")
    nt = C["n_test"]; n_leak = nt["weak"] + nt["severe"]; M = C["main"]
    L.append(f"#### test set으로 최종 판단 (운전 {nt['total']}회: 정상 {nt['normal']} · 약한 {nt['weak']} · 심한 {nt['severe']}; "
             "압력+유량 1D CNN, seed 0~4)\n")
    L.append("| 지표 | 판단 기준 | seed 5개 평균 | 가장 낮은 seed | 판정 |")
    L.append("|---|---|---|---|---|")
    labels = {"leak_recall": "누설 recall (미탐)", "leak_precision": "누설 precision (오경보)", "f1_normal": "정상 F1",
              "f1_weak": "약한 누설 F1", "f1_severe": "심한 누설 F1"}
    for k, t in C["criteria"].items():
        ok = all(r[k] >= t for r in M["per_seed"].values())
        L.append(f"| {labels[k]} | {t:.2f} 이상 | {M[k]['mean']:.3f} | {M[k]['min']:.3f} | {'충족' if ok else '미달'} |")
    L.append(f"| 미탐 수 (누설 {n_leak}회 중) | - | {n(M['missed_leaks']['mean'])} | - | - |")
    L.append(f"| 오경보 수 (정상 {nt['normal']}회 중) | - | {n(M['false_alarms']['mean'])} | - | - |")
    L.append("")
    L.append(f"판정: seed 5개 모두 모든 기준 {'충족' if M['meets_all'] else '미달'}. 연구 질문과 판단 기준은 test 예측을 저장한 뒤"
             "(2026-11-26) 정했다(`src/criteria_check.py`).\n")
    L.append("#### 같은 압력+유량 입력을 쓴 모델 (test, 기준 모델은 참고)\n")
    L.append("| 모델 | macro-F1 (평균 ± sd) | 누설 recall | 누설 precision | F1 정상 / 약한 / 심한 | 미탐 | 오경보 | 기준 충족 |")
    L.append("|---|---|---|---|---|---|---|---|")
    names = {"RF_PF": "기준 모델: 랜덤 포레스트 (seed 5개)", "LR_PF": "기준 모델: 로지스틱 회귀 (1회)"}
    for lab, x in [("1D CNN (seed 5개)", M)] + [(names[m], C["reference"][m]) for m in ("RF_PF", "LR_PF")]:
        L.append(f"| {lab} | {x['macro_f1']['mean']:.3f} ± {x['macro_f1']['sd']:.3f} | {x['leak_recall']['mean']:.3f} | "
                 f"{x['leak_precision']['mean']:.3f} | {x['f1_normal']['mean']:.3f} / {x['f1_weak']['mean']:.3f} / "
                 f"{x['f1_severe']['mean']:.3f} | {n(x['missed_leaks']['mean'])}/{n_leak} | {n(x['false_alarms']['mean'])}/{nt['normal']} | "
                 f"{'예' if x['meets_all'] else '아니오'} |")
    md = "\n".join(L) + "\n"
    (RESULT_DIR / "final" / "performance_table.md").write_text(md, encoding="utf-8")
    readme = ROOT / "README.md"
    if readme.exists():
        s = readme.read_text(encoding="utf-8")
        a, b = "<!-- RESULTS:START -->", "<!-- RESULTS:END -->"
        if a in s and b in s:
            s = s[: s.index(a) + len(a)] + "\n" + md + s[s.index(b):]
            readme.write_text(s, encoding="utf-8")
    print(md)


if __name__ == "__main__":
    main()
