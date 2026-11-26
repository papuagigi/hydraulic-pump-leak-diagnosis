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
    T, I, BV, B = D["test"], D["initial"], D["baseline_val"], D["boot"]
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
    L.append(f"#### test set으로 최종 비교 (운전 {D['split']['test']['total']}회: 정상 {D['split']['test']['c'][0]} · 약한 {D['split']['test']['c'][1]} · "
             f"심한 {D['split']['test']['c'][2]}; CNN·RF는 seed 0~4 평균)\n")
    L.append("| 모델 | macro-F1 (평균 ± sd) [95% t-구간] | 약한→정상 미탐 | 정상→누설 오경보 | 심한→정상 미탐 | 약한→심한 | 심한→약한 |")
    L.append("|---|---|---|---|---|---|---|")
    names = {"LR_P": "LR 압력", "LR_F": "LR 유량", "LR_PF": "LR 압력+유량", "RF_P": "RF 압력", "RF_F": "RF 유량",
             "RF_PF": "RF 압력+유량", "CNN_P": "CNN 압력", "CNN_F": "CNN 유량", "CNN_PF": "CNN 압력+유량"}
    for m, lab in names.items():
        t = T[m]
        ci = t.get("macro_f1_ci95")
        cis = f" [{ci[0]:.3f}, {ci[1]:.3f}]" if ci else " (1회)"
        L.append(f"| {lab} | {t['macro_f1_mean']:.3f} ± {t['macro_f1_sd']:.3f}{cis} | {n(t['weak_missed_mean'])}/{t['n_weak']} | "
                 f"{n(t['normal_FA_mean'])}/{t['n_normal']} | {n(t['severe_missed_mean'])}/{t['n_severe']} | "
                 f"{n(t['weak_as_severe_mean'])}/{t['n_weak']} | {n(t['severe_as_weak_mean'])}/{t['n_severe']} |")
    L.append("")
    W = load_json(RESULT_DIR / "final" / "weak_leak_test.json")
    nw = W["n_weak_test"]
    L.append(f"#### 약한 누설 구분 (test 약한 누설 {nw}회, CNN seed 0~4 평균, 차이 = 압력+유량 − 압력, 그룹 bootstrap 95% 구간)\n")
    L.append("| 약한 누설 지표 | 압력 | 유량 | 압력+유량 | 차이 [95% 구간] |")
    L.append("|---|---|---|---|---|")
    for key, lab, fmt in [("weak_recall", "재현율", "ratio"), ("weak_precision", "정밀도", "ratio"), ("weak_f1", "F1", "ratio"),
                          ("weak_called_severe", "심한 누설로 판단", "count"), ("weak_called_normal", "정상으로 놓침(미탐)", "count")]:
        d = W[f"diff_CNN_PF_minus_CNN_P_{key}"]
        if fmt == "ratio":
            cells = [f"{W[f'CNN_{s}_{key}']['point']:.3f}" for s in ("P", "F", "PF")]
            diff = f"{d['point']:+.3f} [{d['ci95'][0]:+.3f}, {d['ci95'][1]:+.3f}]"
        else:
            cells = [f"{n(W[f'CNN_{s}_{key}']['point'])}/{nw}" for s in ("P", "F", "PF")]
            diff = f"{d['point']:+.1f} [{d['ci95'][0]:+.1f}, {d['ci95'][1]:+.1f}]"
        L.append(f"| {lab} | {' | '.join(cells)} | {diff} |")
    L.append("")
    L.append("약한 누설 지표는 test 예측을 저장한 뒤 보고서를 다시 쓰면서(2026-11-26) 같은 예측으로 계산했다"
             "(`src/weak_leak_analysis.py`). 모델은 다시 학습하지 않았다.\n")
    pp = D["paired_mean"]["CNN_P->CNN_PF"]
    L.append("#### 운전 ID 짝 비교 (같은 seed의 CNN 압력 → CNN 압력+유량, 5 seed 평균)\n")
    L.append("| 항목 | 압력 단독은 틀리고 두 센서는 맞음 | 반대 경우 |")
    L.append("|---|---|---|")
    L.append(f"| 약한 누설: 정상으로 놓침 | {n(pp['weak_missed_by_CNN_P_detected_by_CNN_PF'])} | {n(pp['weak_detected_by_CNN_P_missed_by_CNN_PF'])} |")
    L.append(f"| 심한 누설: 정상으로 놓침 | {n(pp['severe_missed_by_CNN_P_detected_by_CNN_PF'])} | {n(pp['severe_detected_by_CNN_P_missed_by_CNN_PF'])} |")
    L.append(f"| 정상: 누설 경보 | {n(pp['normal_FA_by_CNN_P_fixed_by_CNN_PF'])} | {n(pp['normal_ok_by_CNN_P_FA_by_CNN_PF'])} |")
    L.append(f"| 누설: 심각도 오분류 | {n(pp['severity_wrong_by_CNN_P_fixed_by_CNN_PF'])} | {n(pp['severity_right_by_CNN_P_wrong_by_CNN_PF'])} |")
    L.append("")
    L.append("#### test 그룹 bootstrap (2,000회, 등급 안에서 test 그룹 재표집, seed 평균 지표의 차이와 95% 구간)\n")
    L.append("| 비교 | macro-F1 차이 | 정상 오경보 차이 | 약한 누설 미탐 차이 |")
    L.append("|---|---|---|---|")
    for a, b, lab in [("CNN_P", "CNN_PF", "압력+유량 − 압력"), ("CNN_P", "CNN_F", "유량 − 압력"), ("CNN_F", "CNN_PF", "압력+유량 − 유량")]:
        f = B[f"diff_{b}_minus_{a}_macro_f1"]; fa = B[f"diff_{b}_minus_{a}_normal_FA"]; wm = B[f"diff_{b}_minus_{a}_weak_missed"]
        L.append(f"| {lab} | {f['point']:+.3f} [{f['ci95'][0]:+.3f}, {f['ci95'][1]:+.3f}] | {fa['point']:+.1f} [{fa['ci95'][0]:+.1f}, {fa['ci95'][1]:+.1f}] | "
                 f"{wm['point']:+.1f} [{wm['ci95'][0]:+.1f}, {wm['ci95'][1]:+.1f}] |")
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
