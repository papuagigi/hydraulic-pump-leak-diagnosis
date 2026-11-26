<h1 align="center">유압 펌프 내부 누설 진단</h1>
<p align="center">압력·유량 시계열과 1D CNN을 이용한 UCI 유압 시험 장치 사례 연구</p>

<div align="center">

![두 기어가 맞물려 돌며 기름을 흡입구에서 토출구로 보내는 외접 기어 펌프 애니메이션](assets/readme-banner.gif)

</div>

<p align="center">
  <a href="#실행-방법">실행 방법</a> &nbsp;|&nbsp;
  <a href="#개발-과정">개발 과정</a> &nbsp;|&nbsp;
  <a href="#결과-요약">결과 요약</a> &nbsp;|&nbsp;
  <a href="README.en.md" lang="en">English</a>
</p>

## 실행 방법

### 설치

Python 3.12 이상 필요. 저장소 루트에서 프로젝트 전용 가상환경을 만든 뒤 편집 가능 모드로 패키지 설치

```sh
uv venv --python 3.12 .venv
```

```sh
uv pip install --python .venv/bin/python -e .
```

`pip`를 쓸 때는 가상환경을 켠 뒤 `python -m pip install -e .` 실행. 편집 가능 모드(`-e`)가 필요한 이유는 `src/common.py`가 자기 파일 위치를 기준으로 `data/`, `splits/`, `results/`를 찾기 때문

학습은 Apple Silicon의 PyTorch MPS 백엔드에서 실행(CUDA 없음). CPU에서도 동작하지만 느림

Word 보고서와 PPT 생성에는 Node.js와 [`report/package.json`](report/package.json)의 패키지 필요

```sh
npm --prefix report install
```

### 입력 데이터

`src/prepare_data.py`가 UCI 공식 ZIP을 내려받아 SHA-256을 확인한 뒤 압축 해제. 원천 데이터는 저장소에 넣지 않음

```text
data/
├── raw/
│   ├── uci_447_hydraulic.zip      UCI 공식 ZIP (76,601,704 B)
│   └── extracted/                 (일부)
│       ├── PS1.txt                압력 100 Hz, 2,205행 × 6,000열 (bar)
│       ├── FS1.txt                유량 10 Hz, 2,205행 × 600열 (L/min)
│       ├── profile.txt            2,205행 × 5열, 3열 = 펌프 내부 누설 등급 (정답)
│       └── TS1.txt                오일 온도, 교란 점검에만 사용
└── processed/
    └── hydraulic_ps1_fs1.npz      PS1 · FS1 · profile을 묶은 캐시
```

모든 파일은 탭 구분, 머리글 없음, 한 행 = 60초 운전 1회. `profile.txt`의 1·2·4열(냉각기·밸브·축압기 설정)과 5열(안정 플래그)은 분할과 오류 분석에만 쓰고 모델 입력에는 넣지 않음

### 실행 명령

전체 재실행: 다운로드 → 분할 → validation 단계 실험 → test 평가 → 분석 → 그림 → 보고서 → 회귀 테스트 (M5 Pro 약 40분)

```sh
bash run_all.sh
```

학습 없이 저장된 결과로 분석·그림·표·보고서만 다시 생성

```sh
bash run_all.sh figures
```

| 명령 | 역할 | 결과물 |
| --- | --- | --- |
| `src/prepare_data.py` | ZIP 다운로드, SHA-256 확인, 압축 해제, 품질 검사 | `data/processed/hydraulic_ps1_fs1.npz`, `results/data_audit.json` |
| `src/make_split.py` | 그룹·설정 단위 분할 (seed 2026, 약 3.5분) | `splits/` |
| `src/run_initial.py` | validation 단계 실험 (train·validation만 사용) | `results/initial/` |
| `src/run_final.py` | 확정 설정으로 seed 0~4 학습, test 1회 예측 | `checkpoints/final/`, `results/final/predictions_all.csv` |
| `src/analyze.py` | 지표, 운전 ID 짝 비교, 그룹 bootstrap | `results/final/summary_test.json` 외 |
| `src/weak_leak_analysis.py` | 약한 누설 재현율·정밀도·F1과 95% 구간 | `results/final/weak_leak_test.json` |
| `src/write_tables.py` | 성능표 작성, 이 README의 결과 표 갱신 | `results/final/performance_table.md` |

| 옵션 | 역할 |
| --- | --- |
| `run_all.sh figures` | 데이터 준비·분할·학습 단계 생략 |
| `run_initial.py --stages` | 실행할 실험 단계 (기본 `B,E1,E2,E3,E4,E5`. `B` 기준 모델, `E1` 기준 CNN, `E2` 정규화, `E3` 결합 위치, `E4` 증강, `E5` 학습 길이) |
| `run_initial.py --norm-choice` | E3~E5에 쓸 정규화 지정 (예: `timestep`) |
| `walkthrough.py --cycle --seed` | 입력→출력 과정 그림에 쓸 test 운전 ID와 seed |

### 회귀 테스트

```sh
.venv/bin/python -m unittest discover -s tests -v
```

테스트 27개, M5 Pro CPU에서 약 17초. 데이터나 체크포인트가 없으면 해당 테스트는 이유를 출력하고 건너뜀. 무엇을 확인하는지는 [요구사항과 검증](#요구사항과-검증)에 정리

### 필수 라이브러리

패키지 설치 시 함께 설치되는 주요 라이브러리. [전체 설치 목록](requirements.txt)

| 라이브러리 | 버전 조건 | 용도 |
| --- | --- | --- |
| PyTorch | `==2.15.0` | 1D CNN 학습·예측 (MPS 또는 CPU) |
| NumPy | `==2.5.5` | 배열 연산 |
| pandas | `==3.1.1` | 분할 표, 운전별 예측 CSV 처리 |
| scikit-learn | `==1.9.1` | 기준 모델(로지스틱 회귀·랜덤 포레스트), F1·혼동행렬 |
| SciPy | `==1.18.1` | seed 평균의 t-구간 |
| Matplotlib | `==3.11.2` | 그림 |
| python-pptx · pypdf · pypdfium2 | `==1.0.2` · `==7.1.1` · `==5.15.2` | 보고서·PPT 화면 점검 |
| docx · pptxgenjs (Node.js) | `9.6.0` · `^3.12.0` | Word 보고서·PPT 생성 |

## 개요

- **진단 대상** UCI 유압 시험 장치의 60초 운전 2,205회, 펌프 내부 누설 3등급(정상 · 약한 누설 · 심한 누설)
- **연구 질문** 압력 센서에 유량 센서를 더하면 약한 누설을 더 잘 구분하는가
- **비교 조건** 압력 단독 · 유량 단독 · 압력+유량 1D CNN을 같은 분할, 같은 학습 예산, seed 5개로 비교
- **연결 목표** 진단 오류(누설을 놓치는 미탐 FN, 정상 설비를 멈추는 오경보 FP)가 만드는 에너지·부품 낭비 감소 (SDG 9.4)

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    A["압력 PS1 · 유량 FS1<br/>60초 운전 2,205회"] --> B["설정 조합 단위 분할<br/>train · validation · test"]
    B --> C["1D CNN 3가지<br/>압력 / 유량 / 압력+유량"]
    C --> D["정상 · 약한 누설 · 심한 누설"]
    D --> E["점검 판단<br/>미탐(FN) · 오경보(FP)"]
    classDef data fill:#1F3A4D,stroke:#6FA8DC,color:#FFFFFF;
    classDef model fill:#2E4F3E,stroke:#7BC79A,color:#FFFFFF;
    classDef result fill:#6B3E1F,stroke:#E0A060,color:#FFFFFF;
    class A,B data;
    class C model;
    class D,E result;
```

## 개발 과정

소프트웨어 공학의 7단계에 맞춰 진행. 회귀 테스트(5단계), 패키지 설치 설정과 git 저장소(6·7단계)는 실험을 마친 뒤(2026-11-26) 저장된 결과를 지키려고 추가

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    S1["1 문제 정의"] --> S2["2 요구사항 분석"] --> S3["3 설계"] --> S4["4 개발"] --> S5["5 테스트"] --> S6["6 배포"] --> S7["7 유지보수"]
    S7 -. "오류 · 변경 요청" .-> S2
    classDef data fill:#1F3A4D,stroke:#6FA8DC,color:#FFFFFF;
    classDef model fill:#2E4F3E,stroke:#7BC79A,color:#FFFFFF;
    classDef result fill:#6B3E1F,stroke:#E0A060,color:#FFFFFF;
    class S1,S2 data;
    class S3,S4 model;
    class S5,S6,S7 result;
```

| 단계 | 한 일 | 산출물 |
| --- | --- | --- |
| 1 문제 정의 | 내부 누설 진단 오류가 에너지·부품 낭비로 이어지는 문제를 SDG 9.4와 연결하고, 팀 주제 제안서(2026-11-11)의 연구 질문을 확정 | [보고서 원고](report/보고서_재작성.md) 1~3장 |
| 2 요구사항 분석 | 데이터 정합성, 입력 제한, 정보 누출 방지, 공정 비교, 재현성, 보고 수치 일치를 요구사항 R1~R6으로 정의 | [요구사항과 검증](#요구사항과-검증) |
| 3 설계 | 설정 조합 단위 분할, 압력·유량 두 입력 1D CNN, validation 단계와 test 평가 분리, 결과를 보기 전의 판단 규칙 | [설계](#설계), [`notes/experiment_log.md`](notes/experiment_log.md) 0절 |
| 4 개발 | 데이터 준비, 분할, 학습, 분석, 그림 코드 (모듈 22개) | [`src/`](src), [프로젝트 구조](#프로젝트-구조) |
| 5 테스트 | 요구사항별 회귀 테스트 27개. `run_all.sh`의 마지막 단계에서도 실행 | [`tests/`](tests) |
| 6 배포 | 편집 가능 패키지 설치, 명령 한 줄 재실행, Word 보고서·PPT 생성 | [`pyproject.toml`](pyproject.toml), [`run_all.sh`](run_all.sh), [`report/`](report) |
| 7 유지보수 | 사전 결정 → 관찰 → 결정과 정정 내역 기록, git 커밋 이력, 버전 이력 | [`notes/experiment_log.md`](notes/experiment_log.md), [버전 이력](#버전-이력) |

### 요구사항과 검증

| 번호 | 요구사항 | 검증 테스트 |
| --- | --- | --- |
| R1 | 공식 파일 3개가 운전 2,205회 기준으로 행이 맞고, 결측이 없으며, 등급 수가 문서와 같음 (정상 1,221 · 약한 492 · 심한 492) | [`test_data.py`](tests/test_data.py) |
| R2 | 모델 입력은 압력·유량 파형 두 개뿐 (부품 설정·안정 플래그는 입력에 넣지 않음) | [`test_models.py`](tests/test_models.py) |
| R3 | 같은 그룹·설정 단위·설정 조합이 두 분할에 들어가지 않고, 정규화 통계는 train에서만 계산 | [`test_split.py`](tests/test_split.py), [`test_normaliser.py`](tests/test_normaliser.py) |
| R4 | 세 CNN 조건은 같은 trunk·head를 쓰고 입력 stem만 다름 (파라미터 75,411 · 75,315 · 88,387) | [`test_models.py`](tests/test_models.py) |
| R5 | 같은 seed로 다시 학습하면 같은 예측이 나오고, 저장된 체크포인트가 저장된 test 예측을 다시 만듦 | [`test_reproducibility.py`](tests/test_reproducibility.py) |
| R6 | 보고서와 README의 수치가 저장된 운전별 예측에서 다시 계산한 값과 같음 | [`test_reported_results.py`](tests/test_reported_results.py), [`test_metrics.py`](tests/test_metrics.py) |

### 설계

**데이터 분할.** 같은 설정의 운전이 train과 test에 함께 들어가면 모델이 설정을 외워 점수가 부풀 수 있음. 그래서 설정이 같은 연속 운전을 그룹으로, 같은 설정 조합의 그룹을 설정 단위로 묶은 뒤 단위째 배정. 200회 이상 이어진 워밍업 정상 구간 3개는 train에 고정하고, 나머지는 펌프 등급별 60/20/20(단위 수 기준)으로 나눔 (seed 2026, 20,000번 무작위 배정 중 부품 수준 균형이 가장 좋은 배정)

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    A["운전 2,205회"] --> B["그룹 194개<br/>설정이 같은 연속 운전"]
    B --> C["설정 단위 144개<br/>같은 설정 조합의 그룹 묶음"]
    C --> T1["train 1,582회<br/>학습"]
    C --> T2["validation 306회<br/>설정 선택 · epoch 선택"]
    C --> T3["test 317회<br/>마지막에 한 번 평가"]
    classDef data fill:#1F3A4D,stroke:#6FA8DC,color:#FFFFFF;
    classDef model fill:#2E4F3E,stroke:#7BC79A,color:#FFFFFF;
    classDef result fill:#6B3E1F,stroke:#E0A060,color:#FFFFFF;
    class A,B,C data;
    class T1,T2 model;
    class T3 result;
```

| 분할 | 정상 운전 (그룹) | 약한 누설 (그룹) | 심한 누설 (그룹) | 합계 |
| --- | --- | --- | --- | --- |
| train | 1,008 (50) | 287 (35) | 287 (35) | 1,582 |
| validation | 101 (11) | 103 (13) | 102 (12) | 306 |
| test | 112 (13) | 102 (12) | 103 (13) | 317 |

**모델.** 압력 stem이 100 Hz 압력 6,000점을 MaxPool로 10배 줄여 유량과 같은 600점(10 Hz)에 맞춘 뒤, 두 stem 출력을 채널 방향으로 결합. 단일 센서 모델은 해당 stem 하나에 같은 trunk·head를 붙인 구조

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart LR
    P["압력 PS1<br/>1 × 6000"] --> PS["압력 stem<br/>Conv k11 → MaxPool 10 → Conv k5<br/>32 × 600"]
    F["유량 FS1<br/>1 × 600"] --> FS["유량 stem<br/>Conv k5 → Conv k5<br/>32 × 600"]
    PS --> M["채널 방향 결합<br/>64 × 600"]
    FS --> M
    M --> T["공통 trunk<br/>Conv 3층 · MaxPool 2 두 번<br/>128 × 150"]
    T --> G["GAP<br/>128"]
    G --> H["FC<br/>3개 등급 점수"]
    classDef data fill:#1F3A4D,stroke:#6FA8DC,color:#FFFFFF;
    classDef model fill:#2E4F3E,stroke:#7BC79A,color:#FFFFFF;
    classDef result fill:#6B3E1F,stroke:#E0A060,color:#FFFFFF;
    class P,F data;
    class PS,FS,M,T,G model;
    class H result;
```

상자 안의 `채널 × 길이`는 그 단계 출력 feature map의 크기. 기준 모델은 센서별 요약 특징 21개(평균·분위수·부하 구간별 평균·표준편차)를 쓰는 로지스틱 회귀와 랜덤 포레스트

**공정 비교와 평가 순서.** 세 CNN 조건은 분할, 학습 예산(60 epoch, batch 64, AdamW lr 1e-3, OneCycle), epoch 선택 기준(validation macro-F1이 가장 높은 epoch), seed가 같음. 정규화 통계는 train에서만 계산. 설정은 validation set(seed 100·101·102)으로 정해 [`configs/final_config.json`](configs/final_config.json)에 고정한 뒤, seed 0~4로 다시 학습해 test set을 한 번만 예측. test 결과를 보고 다시 튜닝하지 않음

## 결과 요약

- **답: 가설 지지.** 유량을 더하자 약한 누설 F1이 0.829에서 1.000으로 상승 (차이 +0.171, 95% 구간 [+0.082, +0.272])
- 개선은 약한 누설을 심한 누설로 잘못 판단하던 오류(seed 5개 평균 11.6건)가 사라진 데서 나옴. 약한 누설을 정상으로 놓친 미탐(FN)은 압력 단독에서도 0건이라 줄어들 여지가 없었음
- 정상 오경보(FP)는 정상 112회 중 3.2건에서 0건으로 감소 (차이 −3.2 [−7.8, −0.4]). macro-F1은 0.876에서 1.000으로 상승 (+0.124 [+0.058, +0.201])
- 개선의 대부분은 유량 센서 자체에서 나옴. 유량 단독도 약한 누설 F1 0.990이고, 두 센서를 합친 추가 효과는 +0.010 [+0.000, +0.027]
- 범위: 같은 시험 장치에서 train에 없던 설정 조합 29개(운전 그룹 38개)로 잰 결과. 다른 장치나 실제 현장에서는 검증하지 않음

근거와 그림은 [보고서 원고](report/보고서_재작성.md) 6장과 Word 보고서 `report/보고서_재작성_유압펌프_내부누설진단.docx`에 있음. 아래 표는 `src/write_tables.py`가 저장된 결과에서 만듦

<!-- RESULTS:START -->
#### validation set으로 설정 고르기 (train·validation만 사용, seed 100·101·102, validation macro-F1 평균 ± 표준편차)

| 단계 | 바꾼 것 | 압력 | 유량 | 압력+유량 | 결정 |
|---|---|---|---|---|---|
| B | 요약 특징 + 로지스틱 회귀 (C는 val로 선택) | 0.784 | 0.954 | 0.974 | 기준선 |
| B | 요약 특징 + 랜덤 포레스트 | 0.841 | 0.987 | 0.987 | 참고 |
| E1 | 기준 CNN (scalar 정규화, mid-fusion, 60 epoch) | 0.816 ± 0.008 | 0.998 ± 0.002 | 0.995 ± 0.002 | 출발점 |
| E2 | 정규화 scalar → 시점별 | 0.899 ± 0.035 | 0.988 ± 0.004 | 1.000 ± 0.000 | 채택 |
| E4 | 증강(진폭 ±5%, 잡음 0.05) | 0.752 ± 0.017 | 0.986 ± 0.002 | 0.995 ± 0.005 | 기각 |
| E5 | 60 → 100 epoch | 0.890 ± 0.019 | 0.989 ± 0.002 | 1.000 ± 0.000 | 기각 |
| E3 | late fusion (PF만) | - | - | 0.993 ± 0.003 | 기각 |

#### test set으로 최종 비교 (운전 317회: 정상 112 · 약한 102 · 심한 103; CNN·RF는 seed 0~4 평균)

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

#### 약한 누설 구분 (test 약한 누설 102회, CNN seed 0~4 평균, 차이 = 압력+유량 − 압력, 그룹 bootstrap 95% 구간)

| 약한 누설 지표 | 압력 | 유량 | 압력+유량 | 차이 [95% 구간] |
|---|---|---|---|---|
| 재현율 | 0.886 | 0.984 | 1.000 | +0.114 [+0.035, +0.224] |
| 정밀도 | 0.781 | 0.996 | 1.000 | +0.219 [+0.080, +0.349] |
| F1 | 0.829 | 0.990 | 1.000 | +0.171 [+0.082, +0.272] |
| 심한 누설로 판단 | 11.6/102 | 1.6/102 | 0/102 | -11.6 [-22.8, -3.6] |
| 정상으로 놓침(미탐) | 0/102 | 0/102 | 0/102 | +0.0 [+0.0, +0.0] |

약한 누설 지표는 test 예측을 저장한 뒤 보고서를 다시 쓰면서(2026-11-26) 같은 예측으로 계산했다(`src/weak_leak_analysis.py`). 모델은 다시 학습하지 않았다.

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

- 압력 단독의 약점은 누설을 놓치는 것보다 심각도 구분. 심각도 혼동(seed당 34.4건) 중 24.0건이 냉각기 3%, 22.2건이 밸브 73% 운전에서 나옴(두 조건은 겹칠 수 있음). 혼동된 운전 65개 중 38개는 20~49초 평균 유량이 3 L/min 미만인 고압·저유량 상태
- 정상 오경보 11개 운전 중 7개가 test 그룹 하나(냉각기 100% · 밸브 90% · 축압기 130 bar)에서 나옴. 오류가 몰려 있어 건수의 구간이 넓음
- 각 블록에서 누설 등급이 2→1→0 순서로 기록됨. 같은 설정 안의 오일 온도 차이는 중앙값 0.04~0.08 °C, 10회 그룹 안의 유량 변화는 −0.001 L/min으로 작음. 그래서 기록 순서가 유량 차이를 설명할 가능성은 낮다고 판단했지만 완전히 배제하지는 못함
- test 그룹은 38개(등급당 12~13개)뿐. 압력+유량의 1.000은 "이 test에서 오류 0건"이라는 뜻이며 오류율이 0이라는 뜻은 아님
- 약한 누설 지표는 test 예측을 저장한 뒤 보고서를 다시 쓰면서 같은 예측으로 계산한 사후 분석. 모델은 다시 학습하거나 고치지 않음
- 유량 단독과 압력+유량은 validation에서 이미 0.99~1.00(천장 효과). 그래서 설정 판단은 주로 압력 모델 결과로 이루어졌고, 압력 모델만을 위한 별도 튜닝은 하지 않음
- 압력 단독의 validation 점수(선택된 epoch 기준 0.932)가 test(0.876)보다 높음. 가장 좋은 epoch를 고르는 방식이 validation 점수를 낙관적으로 만듦
- 에너지 절감량, 정비비, 수명 연장은 측정하지 않음
- Tao et al. (2024) Case II는 같은 데이터에 무작위 5-fold를 써서 펌프 정확도 99.94%를 보고함. 설정 조합 단위로 나눈 이 프로젝트와는 직접 비교할 수 없음

## 프로젝트 구조

```mermaid
%%{init: {"flowchart": {"wrappingWidth": 400}}}%%
flowchart TB
    scripts["실행 스크립트 · python src/이름.py<br/>prepare_data · make_split · run_initial · run_final<br/>analyze · weak_leak_analysis · confound_check<br/>eda · make_figures · walkthrough · write_tables"]
    tests["tests/<br/>회귀 테스트 27개"]
    subgraph lib["라이브러리 모듈 · pip install -e . 로 설치"]
        train["train<br/>학습 · 예측 · 체크포인트"]
        baseline["baseline<br/>요약 특징 + LR · RF"]
        models["models<br/>LeakCNN"]
        data["data<br/>분할 · 정규화"]
        metrics["metrics<br/>F1 · 미탐 · 오경보"]
        plot["plot_style<br/>그림 서식"]
        common["common<br/>경로 · seed · 저장"]
    end
    scripts --> lib
    tests --> lib
    train --> models
    train --> data
    train --> metrics
    baseline --> data
    baseline --> metrics
    data --> common
    classDef data fill:#1F3A4D,stroke:#6FA8DC,color:#FFFFFF;
    classDef model fill:#2E4F3E,stroke:#7BC79A,color:#FFFFFF;
    classDef result fill:#6B3E1F,stroke:#E0A060,color:#FFFFFF;
    class scripts data;
    class train,baseline,models,data,metrics,plot,common model;
    class tests result;
```

화살표는 import 방향. 대부분의 모듈이 쓰는 `common`으로 가는 화살표는 `data`의 것만 표시

| 경로 | 역할 |
| --- | --- |
| [`src/`](src) | 데이터 준비, 분할, 학습, 분석, 그림 코드 |
| [`tests/`](tests) | 요구사항 R1~R6 회귀 테스트 |
| [`configs/final_config.json`](configs/final_config.json) | validation 단계에서 확정한 설정과 seed |
| [`splits/`](splits) | 고정 분할 (운전 ID, 그룹, 설정 단위, 분할) |
| [`checkpoints/final/`](checkpoints/final) | test 평가에 쓴 체크포인트 15개 (조건 3 × seed 5, train 정규화 통계 포함) |
| [`results/initial/`](results/initial) | validation 단계 실험 결과 |
| [`results/final/`](results/final) | 운전별 test 예측, 성능표, 짝 비교, bootstrap, 오류 분해 |
| [`figures/`](figures) | 분석 그림 `fig01`~`fig14`, 보고서 그림 `figures/doc/` |
| [`notes/experiment_log.md`](notes/experiment_log.md) | 실험 기록 (사전 결정 → 관찰 → 결정, 정정 내역) |
| [`report/`](report) | 보고서 원고와 Word 보고서(현재본 `보고서_재작성`), PPT 빌더 |
| [`assets/`](assets) | README 배너 |
| [`run_all.sh`](run_all.sh) | 전체 재실행 |
| [`pyproject.toml`](pyproject.toml) | 패키지 설치 설정 |

## 원본 논문과 데이터

| 항목 | 내용 |
| --- | --- |
| 공식 페이지 | https://archive.ics.uci.edu/dataset/447/condition+monitoring+of+hydraulic+systems |
| 직접 받은 파일 | https://archive.ics.uci.edu/static/public/447/condition+monitoring+of+hydraulic+systems.zip (76,601,704 B) |
| SHA-256 | `24128aad2ee45eea7e6b63ebbd9992cdf25d0483a2cebefbfc13bc69079af1f2` (2026-11-23 다운로드, ZIP CRC 오류 없음) |
| DOI · 라이선스 | doi:10.24432/C5CW21 · CC BY 4.0 |
| 사용 파일 | `PS1.txt` 압력, `FS1.txt` 유량, `profile.txt` 3열 펌프 내부 누설 등급. `TS1.txt` 오일 온도는 교란 점검에만 사용 |

1. N. Helwig, E. Pignanelli, A. Schütze, "Condition Monitoring of a Complex Hydraulic System Using Multivariate Statistics," I2MTC 2015. doi:10.1109/I2MTC.2015.7151267
2. N. Helwig, E. Pignanelli, A. Schütze, Condition Monitoring of Hydraulic Systems [Dataset], UCI Machine Learning Repository, 2018. doi:10.24432/C5CW21
3. H. Tao, P. Jia, X. Wang, L. Wang, "Real-Time Fault Diagnosis for Hydraulic System Based on Multi-Sensor Convolutional Neural Network," Sensors 24(2):353, 2024. doi:10.3390/s24020353
4. UN DESA, Goal 9. https://sdgs.un.org/goals/goal9

배너: Jahobr, [Gear pump animation](https://commons.wikimedia.org/wiki/File:Gear_pump_animation.gif), Wikimedia Commons, CC0

## 버전 이력

- v1.0.0 (2026-11-26) 회귀 테스트, 패키지 설치 설정, git 저장소, README 개편, 보고서 재작성본
