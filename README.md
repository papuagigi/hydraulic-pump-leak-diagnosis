# 압력·유량 시계열을 이용한 유압 펌프 내부 누설 진단

경희대학교 2026-2학기 인공지능 팀프로젝트 (SDG 9.4). 60초 운전 1회를 표본 하나로 삼아 펌프 상태를
정상(0)·약한 내부 누설(1)·심한 내부 누설(2)로 분류하고, **압력 센서만 쓸 때보다 유량 센서를 함께 쓸 때
약한 누설을 정상으로 놓치는 운전이 줄어드는지** 비교했다.

## 한눈에 보는 결과 (고정 test, seed 0~4 평균)

- 약한 누설을 정상으로 놓친 운전은 **압력 단독 0/102 → 압력+유량 0/102**로 변하지 않았다. 압력 단독도 5개 seed 모두 0건이었다.
  그래서 "압력만 쓰면 약한 누설을 놓친다"는 가설은 이 데이터에서 지지되지 않았다.
- 유량을 더해 줄어든 것은 **정상 오경보(3.2/112 → 0/112)**와 **약한↔심한 심각도 혼동(seed당 34.4건 → 0건)**이다.
- 이득의 대부분은 유량 자체에서 왔다. macro-F1은 압력 0.876 → 유량 단독 0.992 → 압력+유량 1.000이다.
  두 센서를 결합한 추가 이득은 +0.008, test 그룹 bootstrap 95% 구간 [0.001, 0.020]이다.
- test는 학습 때 한 번도 없던 부품 설정 조합 29개(운전 그룹 38개)다. 같은 시험 장비 안의 결과이며, 새 장비나 실제 공장에서는 검증하지 않았다.

자세한 표는 아래 [실험 결과](#실험-결과)에 있다. 최종보고서는 `report/최종보고서_유압펌프_내부누설진단.pptx`(24장)에 있다.

## 데이터

| 항목 | 내용 |
|---|---|
| 공식 페이지 | https://archive.ics.uci.edu/dataset/447/condition+monitoring+of+hydraulic+systems |
| 직접 받은 파일 | https://archive.ics.uci.edu/static/public/447/condition+monitoring+of+hydraulic+systems.zip (76,601,704 B) |
| SHA-256 | `24128aad2ee45eea7e6b63ebbd9992cdf25d0483a2cebefbfc13bc69079af1f2` (2026-11-23 다운로드, ZIP CRC 오류 없음) |
| DOI · 라이선스 | doi:10.24432/C5CW21 · CC BY 4.0 |
| 원 연구 | N. Helwig, E. Pignanelli, A. Schütze, "Condition Monitoring of a Complex Hydraulic System Using Multivariate Statistics", I2MTC 2015. doi:10.1109/I2MTC.2015.7151267 |
| 사용 파일 | `PS1.txt` 압력 100 Hz (2205×6000), `FS1.txt` 유량 10 Hz (2205×600), `profile.txt` 3열 = 펌프 내부 누설 등급 |

`profile.txt`의 1·2·4열(냉각기·밸브·축압기)과 5열(안정 플래그)은 **분할과 오류 분석에만** 썼고, 모델 입력에는 넣지 않았다.
`TS1.txt`(오일 온도)는 기록 순서 교란 점검(`src/confound_check.py`)에만 썼다.

## 환경

- macOS, Apple M5 Pro, PyTorch MPS 백엔드 (CUDA 없음). CPU에서도 돌지만 더 느리다.
- Python 3.12.14, 패키지 버전은 `requirements.txt`에 있다.
- PPT 생성에는 Node.js와 `pptxgenjs@3.12.0`이 필요하다(`report/node_modules`).

```bash
uv venv --python 3.12 .venv
```

```bash
uv pip install --python .venv/bin/python -r requirements.txt lxml defusedxml
```

```bash
cd report && npm install pptxgenjs@3.12.0 && cd ..
```

## 실행 명령

전체 파이프라인을 처음부터 다시 실행한다(다운로드 → 분할 → 초기 실험 → 최종 실험 → 분석 → 그림 → PPT, M5 Pro에서 약 40분).

```bash
bash run_all.sh
```

저장된 결과로 그림·표·PPT만 다시 만든다(학습 없음).

```bash
bash run_all.sh figures
```

단계별 명령:

| 단계 | 명령 | 결과물 |
|---|---|---|
| 데이터 준비 | `.venv/bin/python src/prepare_data.py` | `data/processed/hydraulic_ps1_fs1.npz`, `results/data_audit.json` |
| 고정 분할 | `.venv/bin/python src/make_split.py` (약 3.5분) | `splits/split_assignment.csv`, `splits/*_cycle_ids.txt`, `results/split_summary.json` |
| 탐색 그림 | `.venv/bin/python src/eda.py` | `figures/fig01~fig04`, `results/sample_cycles_table.csv` |
| 초기 실험 | `.venv/bin/python src/run_initial.py --stages B,E1,E2` 그리고 `--stages E3,E4,E5 --norm-choice timestep` | `results/initial/*.json` |
| 최종 학습·test 평가 | `.venv/bin/python src/run_final.py` | `checkpoints/final/*.pt`, `results/final/predictions_all.csv`, `results/final/runs.json` |
| 분석 | `.venv/bin/python src/analyze.py` | `results/final/summary_test.json`, `paired_changes_test.csv`, `bootstrap_test.json` 등 |
| 교란 점검 | `.venv/bin/python src/confound_check.py` | `results/confound_check.json` |
| 그림 재생성 | `.venv/bin/python src/walkthrough.py` 그리고 `.venv/bin/python src/make_figures.py` | `figures/fig05~fig14` |
| PPT | `.venv/bin/python src/export_deck_data.py` 그리고 `NODE_PATH=report/node_modules node report/build_deck.js` | `report/최종보고서_유압펌프_내부누설진단.pptx` |
| 표 갱신 | `.venv/bin/python src/write_tables.py` | `results/final/performance_table.md`, 이 README의 결과 표 |

재현성: 같은 seed로 다시 학습했을 때 이 장비에서 test 예측과 확률이 비트 단위로 같았다(압력·압력+유량 seed 0으로 확인).
MPS 연산은 장비·드라이버가 바뀌면 결정적이라고 보장되지 않는다.

## 실험 설계

**분할.** 냉각기·밸브·펌프·축압기 설정이 연속해서 같은 운전 묶음을 그룹으로 정했다(194개, 안정 플래그로는 자르지 않음).
이어서 같은 설정을 가진 그룹은 떨어져 있어도 같은 분할에 넣었다(설정 단위 144개). 200회 이상 이어진 워밍업 정상 구간 3개는
하나만으로 test를 지배하므로 train에 고정했다. 나머지는 펌프 등급별로 60/20/20(단위 수 기준)으로 나누었다.
seed 2026으로 20,000번 무작위 배정해 부품 수준의 균형이 가장 좋은 배정을 골랐다. 확인 결과, 그룹 중복 0, 설정 중복 0이었다.

| 분할 | 정상 운전 (그룹) | 약한 누설 (그룹) | 심한 누설 (그룹) | 합계 |
|---|---|---|---|---|
| train | 1008 (50) | 287 (35) | 287 (35) | 1582 |
| validation | 101 (11) | 103 (13) | 102 (12) | 306 |
| test | 112 (13) | 102 (12) | 103 (13) | 317 |

**모델.** 기준 모델은 센서별 요약 특징 21개(평균·분위수·부하 구간 6개의 평균·표준편차)를 쓰는 로지스틱 회귀(보조로 랜덤 포레스트)다.
딥러닝은 1D CNN 세 가지(압력 단독 / 유량 단독 / 압력+유량)다. 압력 stem은 Conv(k=11) 뒤 10배 max-pooling으로 6000점을 600점(10 Hz)으로 줄인다.
그 결과를 유량 stem 출력(600점)과 **채널 방향으로 결합(mid-fusion)**한 뒤, 공통 trunk(Conv 3층, GAP)와 head(Linear → 3)를 거친다.
단일 센서 모델은 해당 stem 하나에 같은 trunk·head를 붙인 구조다(파라미터 75,411 / 75,315 / 88,387).

**공정 비교.** 세 딥러닝 조건은 분할·학습 예산(60 epoch, batch 64, AdamW lr 1e-3, OneCycle)·모델 선택 기준
(epoch마다 validation macro-F1을 계산해 가장 높은 epoch의 가중치 선택)·seed(0~4)가 모두 같다. 정규화 통계는 train에서만 계산한다(시점별 평균·표준편차).

**초기 실험과 최종 평가의 분리.** 초기 실험(seed 100~102)은 train·validation만 썼다. 전처리·학습 설정은 세 조건의 평균 validation macro-F1로
한 번에 정했고, 개선폭이 seed 표준편차보다 클 때만 채택했다. 확정한 설정은 `configs/final_config.json`에 고정했다. 그 뒤 seed 0~4로 재학습하고
test는 한 번만 예측했다. test 결과를 보고 다시 튜닝하지 않았다. 시도와 판단의 시간순 기록은 `notes/experiment_log.md`에 있다.

## 실험 결과

<!-- RESULTS:START -->
#### 초기 실험 (train·validation만, seed 100·101·102, validation macro-F1 평균 ± 표준편차)

| 단계 | 바꾼 것 | 압력 | 유량 | 압력+유량 | 결정 |
|---|---|---|---|---|---|
| B | 요약 특징 + 로지스틱 회귀 (C는 val로 선택) | 0.784 | 0.954 | 0.974 | 기준선 |
| B | 요약 특징 + 랜덤 포레스트 | 0.841 | 0.987 | 0.987 | 참고 |
| E1 | 기준 CNN (scalar 정규화, mid-fusion, 60 epoch) | 0.816 ± 0.008 | 0.998 ± 0.002 | 0.995 ± 0.002 | 출발점 |
| E2 | 정규화 scalar → 시점별 | 0.899 ± 0.035 | 0.988 ± 0.004 | 1.000 ± 0.000 | 채택 |
| E4 | 증강(진폭 ±5%, 잡음 0.05) | 0.752 ± 0.017 | 0.986 ± 0.002 | 0.995 ± 0.005 | 기각 |
| E5 | 60 → 100 epoch | 0.890 ± 0.019 | 0.989 ± 0.002 | 1.000 ± 0.000 | 기각 |
| E3 | late fusion (PF만) | - | - | 0.993 ± 0.003 | 기각 |

#### 최종 test (운전 317회: 정상 112 · 약한 102 · 심한 103; CNN·RF는 seed 0~4 평균)

| 모델 | macro-F1 (평균 ± sd) [95% t-구간] | 약한→정상 미탐 | 정상→누설 오경보 | 심한→정상 미탐 | 약한→심한 | 심한→약한 |
|---|---|---|---|---|---|---|
| LR 압력 | 0.743 ± 0.000 (1회) | 3/102 | 21/112 | 2/103 | 19/102 | 37/103 |
| LR 유량 | 0.948 ± 0.000 (1회) | 1/102 | 1/112 | 0/103 | 4/102 | 10/103 |
| LR 압력+유량 | 0.991 ± 0.000 (1회) | 1/102 | 1/112 | 0/103 | 0/102 | 1/103 |
| RF 압력 | 0.884 ± 0.007 [0.875, 0.893] | 0/102 | 1/112 | 1.4/103 | 7.8/102 | 25.2/103 |
| RF 유량 | 0.994 ± 0.000 [0.994, 0.994] | 0/102 | 1/112 | 0/103 | 1/102 | 0/103 |
| RF 압력+유량 | 0.991 ± 0.001 [0.989, 0.993] | 0/102 | 1/112 | 0/103 | 1/102 | 0.8/103 |
| CNN 압력 | 0.876 ± 0.034 [0.834, 0.919] | 0/102 | 3.2/112 | 0.6/103 | 11.6/102 | 22.8/103 |
| CNN 유량 | 0.992 ± 0.003 [0.988, 0.995] | 0/102 | 0.6/112 | 0/103 | 1.6/102 | 0.4/103 |
| CNN 압력+유량 | 1.000 ± 0.000 [1.000, 1.000] | 0/102 | 0/112 | 0/103 | 0/102 | 0/103 |

#### 운전 ID 짝 비교 (같은 seed의 CNN 압력 → CNN 압력+유량, 5 seed 평균)

| 항목 | 압력 단독은 틀리고 두 센서는 맞음 | 반대 경우 |
|---|---|---|
| 약한 누설: 정상으로 놓침 | 0 | 0 |
| 심한 누설: 정상으로 놓침 | 0.6 | 0 |
| 정상: 누설 경보 | 3.2 | 0 |
| 누설: 심각도 오분류 | 34.4 | 0 |

#### test 그룹 bootstrap (2,000회, 등급 안에서 test 그룹 재표집, seed 평균 지표의 차이와 95% 구간)

| 비교 | macro-F1 차이 | 정상 오경보 차이 | 약한 누설 미탐 차이 |
|---|---|---|---|
| 압력+유량 − 압력 | +0.124 [+0.058, +0.201] | -3.2 [-7.8, -0.4] | +0.0 [+0.0, +0.0] |
| 유량 − 압력 | +0.115 [+0.050, +0.194] | -2.6 [-7.6, +1.0] | +0.0 [+0.0, +0.0] |
| 압력+유량 − 유량 | +0.008 [+0.001, +0.020] | -0.6 [-1.8, +0.0] | +0.0 [+0.0, +0.0] |
<!-- RESULTS:END -->

## 해석과 한계

- 압력 단독의 약점은 누설을 놓치는 것보다 **심각도 구분**에 있었다. 심각도 혼동(seed당 34.4건) 중 24.0건이 냉각기 3%,
  22.2건이 밸브 73%에서 나왔다. 혼동된 운전 65개 중 38개는 20~49초 유량이 3 L/min 미만인 고압·저유량 상태였다.
- 정상 오경보 11개 운전 중 7개는 test 그룹 하나(냉각기 100%·밸브 90%·축압기 130 bar)에서 나왔다. 오류가 군집되어 있어 건수의 구간이 넓다.
- 각 블록에서 누설 등급이 2→1→0 순서로 기록됐다. 같은 설정 안의 오일 온도 차이는 중앙값 0.04~0.08 °C였다.
  10회 그룹 안의 유량 변화도 −0.001 L/min으로 작았다. 그래서 기록 순서 효과가 유량 차이를 설명할 가능성은 낮다고 판단했지만, 완전히 배제하지는 못했다.
- test 그룹은 38개(등급당 12~13개)뿐이다. 압력+유량의 1.000은 '이 test에서 오류 0건'이라는 뜻이며, 오류율이 0이라는 뜻이 아니다.
- 유량 단독과 압력+유량 모델은 validation에서 이미 0.99~1.00이었다(천장 효과). 그래서 튜닝 판단은 주로 압력 모델 결과로 이루어졌다.
  압력 모델만을 위한 별도 튜닝(커널 크기, 용량)은 하지 않았다.
- 압력 단독의 validation 점수(선택된 epoch 기준 0.932)는 test(0.876)보다 높았다. 가장 좋은 epoch를 고르는 방식이 validation 점수를 낙관적으로 만든다.
- 에너지 절감량, 정비비, 수명 연장은 측정하지 않았다.
- Tao et al. (Sensors 2024, doi:10.3390/s24020353)의 Case II는 같은 데이터에 무작위 5-fold를 써서 펌프 정확도 99.94%를 보고했다.
  이 프로젝트는 설정 조합 단위 분할이라 그 수치와 직접 비교할 수 없다.

## 폴더 구조

```
hydraulic_pump_diagnosis_claude/
├── README.md, requirements.txt, run_all.sh
├── configs/final_config.json        확정 레시피와 seed
├── data/raw/                        UCI ZIP과 추출 파일 (재다운로드 가능)
├── data/processed/                  npz 캐시
├── splits/                          고정 분할 목록 (운전 ID, 그룹, 설정 단위, 분할)
├── src/                             모든 코드
├── checkpoints/final/               선택된 체크포인트 15개 (조건 3 × seed 5, train 정규화 통계 포함)
├── results/initial/                 초기 실험 결과 (validation만)
├── results/final/                   운전별 예측, 성능표, 짝 비교, bootstrap, 오류 분해
├── figures/                         발표용 그림 fig01~fig14
├── notes/experiment_log.md          실험 기록 (사전 결정 → 관찰 → 결정)
└── report/                          PPT 빌더, deck_data.json, 최종보고서 PPTX
```

## 참고문헌

1. N. Helwig, E. Pignanelli, A. Schütze, "Condition Monitoring of a Complex Hydraulic System Using Multivariate Statistics," I2MTC 2015. doi:10.1109/I2MTC.2015.7151267
2. N. Helwig, E. Pignanelli, A. Schütze, Condition Monitoring of Hydraulic Systems [Dataset], UCI Machine Learning Repository, 2018. doi:10.24432/C5CW21
3. H. Tao, P. Jia, X. Wang, L. Wang, "Real-Time Fault Diagnosis for Hydraulic System Based on Multi-Sensor Convolutional Neural Network," Sensors 24(2):353, 2024. doi:10.3390/s24020353
4. UN DESA, Goal 9. https://sdgs.un.org/goals/goal9
