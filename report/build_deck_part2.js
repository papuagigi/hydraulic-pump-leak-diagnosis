// Slides 10-24 of the final-report deck. Loaded by build_deck.js; writes the .pptx and applies the theme.
const path = require("path");
const B = require("./build_deck.js");
const { pres, D, THEME, HEX, C, SH, M, CW, content, img, txt, card, arrow, bullets, table, TH, TD, f1, pm, n1, oname, OUT } = B;

const T = D.test, BT = D.boot, PMn = D.paired_mean;
const ci = (k) => `[${BT[k].ci95[0].toFixed(3)}, ${BT[k].ci95[1].toFixed(3)}]`;
const ciN = (k) => `[${BT[k].ci95[0].toFixed(1)}, ${BT[k].ci95[1].toFixed(1)}]`;
const mf = (m) => `${T[m].macro_f1_mean.toFixed(3)} ± ${T[m].macro_f1_sd.toFixed(3)}`;
const I = D.initial;
const iv = (tag) => (I[tag] ? `${I[tag].mean.toFixed(3)} ± ${I[tag].sd.toFixed(3)}` : "-");
const imean = (st) => ["P", "F", "PF"].map((s) => I[`${st}_${s}`].mean).reduce((a, b) => a + b, 0) / 3;

// 10. 탐색 단서
{
  const s = content("데이터 탐색과 분할", "탐색에서 얻은 단서: 유량은 누설을 직접 반영하지만 다른 부품의 영향도 크다",
    "운전 평균만 봐도 유량은 등급별로 갈리고 압력은 겹친다. 냉각기 3%의 저유량 상태는 예외");
  img(s, "fig03_confounding.png", M, 1.65, 8.35, 3.3, { alt: "냉각기 수준별 운전 평균 유량·압력" });
  card(s, 9.2, 1.7, 3.53, 3.2, C.text2);
  txt(s, "탐색 후 세운 가설", { x: 9.4, y: 1.85, w: 3.15, h: 0.35, fontSize: 15, bold: true, color: "8FC6CC" });
  txt(s, "압력 평균은 등급 간 차이보다 다른 부품에 따른 차이가 커서, 압력만 쓰면 약한 누설을 정상과 가르기 어려울 것이다. 유량을 더하면 약한 누설 미탐이 줄 것이다.",
    { x: 9.4, y: 2.3, w: 3.15, h: 2.0, fontSize: 13, color: "FFFFFF" });
  txt(s, "→ 결과는 18~19쪽에서 확인", { x: 9.4, y: 4.4, w: 3.15, h: 0.35, fontSize: 12, color: "8FC6CC" });
  const cf = D.confound;
  const cards = [
    ["유량", `같은 냉각기·밸브·축압기 설정 48개 모두에서 누설 시 유량이 낮다. 정상 대비 중앙값: 약한 ${cf.F_weak_minus_normal_q25_q50_q75_lpm[1].toFixed(2)}, 심한 ${cf.F_severe_minus_normal_q25_q50_q75_lpm[1].toFixed(2)} L/min`],
    ["압력", "누설에 따른 압력 차이는 0.3~0.8 bar 수준이다. 냉각기·밸브·축압기에 따른 차이가 더 커서 평균값으로는 등급이 겹친다"],
    ["주의할 운전", "냉각기 3%에서 운전 평균 유량 약 3.3 L/min·압력 약 173 bar인 고압·저유량 상태가 누설 운전 상당수와 정상 운전 15건에서 나타난다 → 오경보·혼동 후보"],
  ];
  cards.forEach((c, i) => {
    const x = M + i * 4.12, y = 5.15, w = 3.88, h = 1.72;
    card(s, x, y, w, h);
    txt(s, c[0], { x: x + 0.22, y: y + 0.15, w: w - 0.44, h: 0.32, fontSize: 14, bold: true, color: C.accent4 });
    txt(s, c[1], { x: x + 0.22, y: y + 0.52, w: w - 0.44, h: 1.15, fontSize: 12 });
  });
}

// 11. 모델 선정 이유
pres.addSection({ title: "모델 설계" });
{
  const s = content("모델 설계", "딥러닝 모델 선정: 데이터 특성에서 설계를 정했다",
    "고정된 60초 부하 패턴 위의 작은 편차, 서로 다른 샘플링 주파수, 적은 운전 수 → 두 갈래 1D CNN");
  const r = img(s, "fig04_class_mean_diff.png", M, 1.65, 5.9, 3.4, { alt: "같은 설정 안의 누설-정상 평균 파형 차이" });
  txt(s, "같은 설정 안에서 본 '누설 − 정상' 파형 차이는 사이클 전체에 걸친 작은 오프셋이다. 큰 부하 패턴 위에 얹힌 신호라서, 부하 패턴을 지우는 전처리와 국소 패턴을 보는 합성곱이 맞다.",
    { x: M, y: r.y + r.h + 0.12, w: 5.9, h: 1.2, fontSize: 12, color: C.accent5 });
  const rows = [[TH("데이터 특성"), TH("설계 선택"), TH("이유")]];
  [
    ["모든 운전이 같은 60초 부하 패턴을 반복, 누설 신호는 작은 편차", "시점별 정규화(train 평균·표준편차) + 1D CNN", "부하 패턴은 지우고 남은 편차를 합성곱 필터가 잡는다"],
    ["압력 100 Hz(6000점), 유량 10 Hz(600점)", "센서별 stem. 압력은 합성곱 뒤 10배 max-pooling", "두 센서를 같은 10 Hz 시간 격자에 맞춘다(보간·자르기 없음)"],
    ["누설 = 같은 압력에서 유량이 줄어드는 관계", "stem 뒤 채널 결합(mid-fusion) + 공통 trunk", "결합 뒤의 층이 같은 시각의 압력·유량을 함께 본다"],
    [`train 운전 ${D.split.train.total}회로 작음`, `파라미터 약 ${(D.params.P / 1e4).toFixed(1)}만~${(D.params.PF / 1e4).toFixed(1)}만, GAP, dropout 0.3, weight decay`, "과적합을 줄인다"],
    ["공정 비교에는 여러 seed 반복이 필요", `M5 Pro(MPS)에서 1회 ${Math.round(D.train_time.F)}~${Math.round(D.train_time.PF)}초`, "조건 3 × seed 5 = 15회 학습이 가능하다"],
  ].forEach((rw) => rows.push(rw.map((t) => TD(t, { align: "left" }))));
  table(s, rows, { x: 6.75, y: 1.7, w: 5.98, colW: [2.05, 2.05, 1.88], fontSize: 10.5, rowH: [0.4, 0.74, 0.74, 0.74, 0.62, 0.62] });
  txt(s, "RNN·Transformer는 6000점 시퀀스에 느리고 데이터가 적어 제외했다. 이웃한 운전은 입력으로 쓰지 않는다(운전 1회 = 독립 표본).",
    { x: 6.75, y: 5.8, w: 5.98, h: 0.7, fontSize: 11, color: C.accent5 });
}

// 12. 구조도 (native shapes)
{
  const s = content("모델 설계", "모델 구조: 운전 1회 입력에서 세 등급 확률까지",
    "각 상자 = 층에서 하는 연산 / 출력 크기(채널×시간). 두 센서는 10 Hz 격자에서 채널 방향으로 합쳐진다");
  const box = (x, y, w, h, t1, t2, fill, lc, bold = true) => {
    s.addShape(SH.roundRect, { x, y, w, h, rectRadius: 0.06, fill: { color: fill }, line: { color: lc, width: 1.25 }, objectName: oname("blk") });
    txt(s, [{ text: t1, options: { bold, breakLine: true } }, { text: t2, options: { fontSize: 11, color: C.accent5 } }],
      { x: x + 0.06, y: y + 0.04, w: w - 0.12, h: h - 0.08, fontSize: 12, align: "center", valign: "middle" });
  };
  const PB = "E3EEFB", FB = "FDE7DC", GB = "DDF3EA", NB = "F3F5F6";
  // pressure row
  box(0.6, 1.8, 1.75, 1.0, "입력: PS1 압력", "1 × 6000 · 100 Hz", PB, HEX.accent1);
  box(2.65, 1.8, 2.0, 1.0, "Conv1d k=11, 16ch", "→ 16 × 6000", PB, HEX.accent1);
  box(4.95, 1.8, 2.05, 1.0, "MaxPool ×10 → Conv k=5, 32ch", "→ 32 × 600 (10 Hz)", PB, HEX.accent1);
  arrow(s, 2.35, 2.3, 2.65, 2.3); arrow(s, 4.65, 2.3, 4.95, 2.3);
  // flow row
  box(0.6, 4.1, 1.75, 1.0, "입력: FS1 유량", "1 × 600 · 10 Hz", FB, HEX.accent2);
  box(2.65, 4.1, 2.0, 1.0, "Conv1d k=5, 16ch", "→ 16 × 600", FB, HEX.accent2);
  box(4.95, 4.1, 2.05, 1.0, "Conv1d k=5, 32ch", "→ 32 × 600 (10 Hz)", FB, HEX.accent2);
  arrow(s, 2.35, 4.6, 2.65, 4.6); arrow(s, 4.65, 4.6, 4.95, 4.6);
  txt(s, "압력 stem", { x: 2.65, y: 1.45, w: 2, h: 0.3, fontSize: 11, bold: true, color: C.accent1 });
  txt(s, "유량 stem", { x: 2.65, y: 5.15, w: 2, h: 0.3, fontSize: 11, bold: true, color: C.accent2 });
  // fusion
  box(7.3, 2.85, 1.5, 1.2, "채널 결합 (concat)", "→ 64 × 600", GB, HEX.accent3);
  txt(s, "★ 두 센서가 합쳐지는 위치", { x: 6.95, y: 4.1, w: 2.2, h: 0.3, fontSize: 11, bold: true, color: C.accent3, align: "center" });
  arrow(s, 7.0, 2.3, 7.45, 2.85); arrow(s, 7.0, 4.6, 7.45, 4.05);
  // trunk (vertical)
  const tx = 9.25, tw = 1.95;
  const tb = [["Conv k=5, 64ch → MaxPool 2", "→ 64 × 300"], ["Conv k=5, 64ch → MaxPool 2", "→ 64 × 150"], ["Conv k=5, 128ch", "→ 128 × 150"],
    ["시간 평균 (GAP)", "→ 128"], ["Dropout 0.3 → Linear", "→ 3 (logit) → softmax"]];
  tb.forEach((b, i) => {
    const y = 1.75 + i * 1.0;
    box(tx, y, tw, 0.78, b[0], b[1], i < 3 ? NB : (i === 3 ? NB : "E6F1F2"), "9AA9AD");
    if (i > 0) arrow(s, tx + tw / 2, y - 0.22, tx + tw / 2, y);
  });
  txt(s, "공통 trunk·head", { x: tx, y: 1.42, w: tw, h: 0.3, fontSize: 11, bold: true, color: C.accent4, align: "center" });
  arrow(s, 8.8, 3.45, tx, 2.14);
  // outputs
  const outs = [["정상 (0)", HEX.accent1], ["약한 누설 (1)", HEX.accent2], ["심한 누설 (2)", HEX.accent3]];
  outs.forEach((o, i) => {
    const y = 5.5 + i * 0.47;
    s.addShape(SH.roundRect, { x: 11.5, y, w: 1.23, h: 0.38, rectRadius: 0.06, fill: { color: o[1] }, line: { color: o[1], width: 0 }, objectName: oname("out") });
    txt(s, o[0], { x: 11.5, y, w: 1.23, h: 0.38, fontSize: 11, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
  });
  arrow(s, tx + tw, 6.14, 11.5, 6.14);
  txt(s, "가장 높은 확률\n= 예측 등급", { x: 11.45, y: 4.95, w: 1.33, h: 0.5, fontSize: 10, color: C.accent5, align: "center" });
  // note
  card(s, M, 5.65, 8.25, 1.2, "E6F1F2");
  txt(s, [
    { text: "단일 센서 모델  ", options: { bold: true, color: C.accent4 } },
    { text: "해당 센서의 stem 하나 + 같은 trunk·head (trunk 첫 층 입력만 32채널). 모든 Conv 뒤 BatchNorm + ReLU.", options: { breakLine: true } },
    { text: "파라미터 수  ", options: { bold: true, color: C.accent4 } },
    { text: `압력 ${D.params.P.toLocaleString()} · 유량 ${D.params.F.toLocaleString()} · 압력+유량 ${D.params.PF.toLocaleString()} (차이는 stem 하나와 trunk 첫 층)`, options: {} },
  ], { x: M + 0.2, y: 5.75, w: 7.9, h: 1.05, fontSize: 12, paraSpaceAfter: 4 });
}

// 13. 운전 한 건 따라가기
{
  const W = D.walk;
  const CLS = ["정상", "약한 누설", "심한 누설"];
  const s = content("모델 설계", `실제 test 운전 한 건(ID ${W.cycle_id})이 모델을 통과하는 과정`,
    `실제 등급 ${CLS[W.y_true]} · 냉각기 ${W.cooler}% · 밸브 ${W.valve}% · 축압기 ${W.accumulator} bar — 학습에 없던 설정 조합의 운전`);
  img(s, "fig13_walkthrough.png", M, 1.65, 8.1, 5.25, { alt: "운전 674의 층별 출력과 확률" });
  const p = W.probs;
  const pct = (v) => (v * 100).toFixed(1) + "%";
  bullets(s, [
    { text: `① 입력: 압력 6000점과 유량 600점. 각 시점에서 train 평균을 빼고 train 표준편차로 나눈다`, options: {} },
    { text: `② stem: 압력은 0.11초 폭 필터 16개를 거친 뒤 10배로 줄여 32×600, 유량도 32×600. 이제 두 센서가 같은 0.1초 격자 위에 있다`, options: {} },
    { text: `③ 결합·trunk: 64×600 → 128×150 특징 지도 → 시간 평균 128개 값`, options: {} },
    { text: `④ 판단: 압력+유량 모델은 약한 누설 ${pct(p.PF[1])}. 같은 seed의 압력 단독 모델은 심한 누설 ${pct(p.P[2])}로 심각도를 틀렸다`, options: {} },
  ], { x: 8.95, y: 1.7, w: 3.78, h: 4.1, fontSize: 12.5 });
  card(s, 8.95, 5.85, 3.78, 1.0, "E6F1F2");
  txt(s, `이 운전은 냉각기 3%의 고압·저유량 상태다(20~49초 유량 3 L/min 미만). 압력 단독은 5개 seed 모두 심한 누설로 판단했고, 압력 단독이 심각도를 혼동한 ${D.sev_P.n_cycles}개 운전 중 ${D.sev_P.n_cycles_in_state}개가 이 상태다.`,
    { x: 9.1, y: 5.93, w: 3.5, h: 0.85, fontSize: 11.5 });
}

// 14. 초기 실험 ①
pres.addSection({ title: "초기 실험" });
{
  const s = content("초기 실험", "초기 실험 ①: 기준 모델과 첫 CNN (train·validation만 사용)",
    "기준 모델이 넘어야 할 선을 정하고, 첫 CNN이 제대로 학습되는지 곡선으로 확인했다 (seed 100·101·102)");
  const bv = D.baseline_val;
  const rows = [[TH("validation macro-F1"), TH("압력"), TH("유량"), TH("압력+유량")]];
  rows.push([TD("다수 등급만 예측", { align: "left" }), TD(f1(bv.P.majority)), TD(f1(bv.F.majority)), TD(f1(bv.PF.majority))]);
  rows.push([TD("요약 특징 + 로지스틱 회귀 (C는 val로 선택)", { align: "left" }), TD(`${f1(bv.P.lr)} (C=${bv.P.lr_C})`), TD(`${f1(bv.F.lr)} (C=${bv.F.lr_C})`), TD(`${f1(bv.PF.lr)} (C=${bv.PF.lr_C})`)]);
  rows.push([TD("요약 특징 + 랜덤 포레스트", { align: "left" }), TD(f1(bv.P.rf)), TD(f1(bv.F.rf)), TD(f1(bv.PF.rf))]);
  rows.push([TD("E1 CNN (scalar 정규화, 60 epoch)", { align: "left", bold: true }), TD(iv("E1_P")), TD(iv("E1_F")), TD(iv("E1_PF"))]);
  table(s, rows, { x: M, y: 1.7, w: 7.6, colW: [3.1, 1.5, 1.5, 1.5], fontSize: 11, rowH: 0.38 });
  card(s, 8.45, 1.7, 4.28, 1.95);
  bullets(s, [
    "유량을 쓰면 기준 모델도 0.95 이상 → 유량 신호가 강하다",
    `압력 CNN(${I.E1_P.mean.toFixed(3)})은 LR(${bv.P.lr.toFixed(3)})보다 낫지만, 아래 곡선에서 loss가 20~45 epoch에 크게 흔들리고 선택된 epoch가 ${I.E1_P.best_epochs.join("·")}로 끝에 몰림 → 입력 스케일을 의심해 E2에서 정규화를 바꿈`,
  ], { x: 8.62, y: 1.8, w: 3.98, h: 1.8, fontSize: 11.5 });
  img(s, "fig05_learning_curves_E1.png", M, 3.75, CW, 3.15, { center: true, alt: "E1 학습 곡선" });
}

// 15. 초기 실험 ②
{
  const s = content("초기 실험", "초기 실험 ②: 한 번에 하나씩 바꾸고, 미리 정한 규칙으로 채택·기각",
    "채택 규칙: 세 조건(P·F·PF)의 평균 val macro-F1이 seed 표준편차보다 크게 좋아질 때만. 같은 레시피를 세 조건에 공통 적용");
  img(s, "fig06_initial_summary.png", M, 1.6, 8.0, 2.85, { alt: "초기 실험 단계별 val macro-F1" });
  card(s, 8.85, 1.65, 3.88, 2.75, C.text2);
  txt(s, "무엇이 달라졌나", { x: 9.05, y: 1.78, w: 3.5, h: 0.35, fontSize: 15, bold: true, color: "8FC6CC" });
  txt(s, `시점별 정규화로 압력 CNN이 ${I.E1_P.mean.toFixed(3)} → ${I.E2_P.mean.toFixed(3)}. 유량은 ${I.E1_F.mean.toFixed(3)} → ${I.E2_F.mean.toFixed(3)}로 조금 낮아졌다. 증강은 압력 모델을 크게 떨어뜨렸다(약한 누설을 정상으로 놓친 운전이 평균 ${I.E4_P.weak_missed.toFixed(1)}건).`,
    { x: 9.05, y: 2.2, w: 3.5, h: 2.1, fontSize: 12, color: "FFFFFF" });
  const rows = [[TH("단계"), TH("바꾼 것 (직전 기준 대비 하나)"), TH("압력"), TH("유량"), TH("압력+유량"), TH("3조건 평균"), TH("결정")]];
  const dec = (t) => TD(t, { align: "left" });
  rows.push([TD("E1"), dec("기준 CNN: scalar 정규화, mid-fusion, 60 epoch"), TD(iv("E1_P")), TD(iv("E1_F")), TD(iv("E1_PF")), TD(imean("E1").toFixed(3)), dec("출발점")]);
  rows.push([TD("E2"), dec("정규화: scalar → 시점별"), TD(iv("E2_P")), TD(iv("E2_F")), TD(iv("E2_PF")), TD(imean("E2").toFixed(3)), dec("채택")]);
  rows.push([TD("E3"), dec("융합 위치: mid → late (PF만)"), TD("-"), TD("-"), TD(iv("E3_PF_late")), TD("-"), dec("기각 (mid보다 낮음)")]);
  rows.push([TD("E4"), dec("증강: 진폭 ±5% + 잡음 0.05"), TD(iv("E4_P")), TD(iv("E4_F")), TD(iv("E4_PF")), TD(imean("E4").toFixed(3)), dec("기각 (크게 하락)")]);
  rows.push([TD("E5"), dec("학습 길이: 60 → 100 epoch"), TD(iv("E5_P")), TD(iv("E5_F")), TD(iv("E5_PF")), TD(imean("E5").toFixed(3)), dec("기각 (개선 없음)")]);
  table(s, rows, { x: M, y: 4.6, w: CW, colW: [0.6, 3.6, 1.45, 1.45, 1.45, 1.05, 2.53], fontSize: 10.5, rowH: 0.36 });
}

// 16. 최종 실험 절차
pres.addSection({ title: "최종 실험" });
{
  const s = content("최종 실험", "최종 실험 절차: 레시피를 고정한 뒤 test는 한 번만 평가",
    "초기 검증(val)과 최종 test를 분리했다. test 결과를 보고 다시 튜닝하지 않았다");
  const steps = [["초기 실험", "train·val만, seed 100~102"], ["레시피 고정", "configs/final_config.json"],
    ["재학습", "조건 3 × seed 0~4 = 15회"], ["체크포인트 선택", "run마다 val macro-F1 최고 epoch"], ["test 1회 예측", "운전별 예측 저장 → 분석"]];
  steps.forEach((st, i) => {
    const x = M + i * 2.47, w = 2.2;
    card(s, x, 1.7, w, 0.95, i === 4 ? "E6F1F2" : HEX.lt2);
    txt(s, [{ text: st[0], options: { bold: true, breakLine: true } }, { text: st[1], options: { fontSize: 11, color: C.accent5 } }],
      { x: x + 0.1, y: 1.75, w: w - 0.2, h: 0.85, fontSize: 13, align: "center", valign: "middle" });
    if (i < 4) arrow(s, x + w + 0.02, 2.17, x + 2.45, 2.17);
  });
  const R = D.recipe;
  txt(s, [
    { text: "확정 레시피  ", options: { bold: true, color: C.accent4 } },
    { text: `시점별 정규화 · mid-fusion · ${R.epochs} epoch · batch ${R.batch_size} · AdamW(lr ${R.lr}, wd ${R.weight_decay}) · OneCycle · dropout ${R.dropout} · 등급 가중 cross-entropy · 증강 없음`, options: { breakLine: true } },
    { text: "선택된 epoch  ", options: { bold: true, color: C.accent4 } },
    { text: `압력 ${D.best_epochs.P.join("·")} / 유량 ${D.best_epochs.F.join("·")} / 압력+유량 ${D.best_epochs.PF.join("·")}`, options: {} },
  ], { x: M, y: 2.85, w: CW, h: 0.7, fontSize: 12, paraSpaceAfter: 3 });
  img(s, "fig07_final_learning_curves.png", M, 3.65, CW, 3.25, { center: true, alt: "최종 학습 곡선" });
}

// 17. 최종 결과 ① macro-F1
{
  const s = content("최종 실험", "최종 결과 ①: 고정 test에서 유량을 쓰는 모델은 모두 0.99 이상",
    `test ${D.split.test.total}회 운전(정상 ${D.split.test.c[0]} · 약한 ${D.split.test.c[1]} · 심한 ${D.split.test.c[2]}). CNN·RF는 seed 5개 평균 ± 표준편차 [95% t-구간]`);
  img(s, "fig08_test_macro_f1.png", M, 1.6, CW, 3.2, { center: true, alt: "test macro-F1" });
  const rows = [[TH("CNN"), TH("macro-F1 [95% 구간]"), TH("정상 P / R"), TH("약한 누설 P / R"), TH("심한 누설 P / R"), TH("val macro-F1 (참고)")]];
  [["CNN_P", "압력 단독"], ["CNN_F", "유량 단독"], ["CNN_PF", "압력+유량"]].forEach(([m, lab]) => {
    const t = T[m], c = t.macro_f1_ci95;
    rows.push([TD(lab, { bold: true }), TD(`${mf(m)} [${c[0].toFixed(3)}, ${c[1].toFixed(3)}]`),
      TD(`${t.prec_0_mean.toFixed(3)} / ${t.rec_0_mean.toFixed(3)}`), TD(`${t.prec_1_mean.toFixed(3)} / ${t.rec_1_mean.toFixed(3)}`),
      TD(`${t.prec_2_mean.toFixed(3)} / ${t.rec_2_mean.toFixed(3)}`), TD(D.val_final[m].macro_f1_mean.toFixed(3))]);
  });
  table(s, rows, { x: M, y: 4.95, w: CW, colW: [1.4, 3.0, 1.9, 1.9, 1.9, 2.03], fontSize: 11, rowH: 0.34 });
  txt(s, `P = precision, R = recall. 압력 단독의 val(선택된 epoch) ${D.val_final.CNN_P.macro_f1_mean.toFixed(3)} > test ${T.CNN_P.macro_f1_mean.toFixed(3)}: val 최고 epoch 선택이 val 점수를 낙관적으로 만든다. 참고로 Tao et al.(2024) Case II는 무작위 5-fold에서 펌프 정확도 99.94%를 보고했지만 분할 방식이 달라 직접 비교할 수 없다.`,
    { x: M, y: 6.38, w: CW, h: 0.55, fontSize: 10.5, color: C.accent5 });
}

// 18. 최종 결과 ② 혼동행렬 + 핵심 건수
{
  const s = content("최종 실험", "최종 결과 ②: 혼동행렬과 연구 질문의 핵심 건수",
    "약한 누설을 심한 누설로 본 경우는 '감지 성공 + 심각도 오분류'로 미탐과 따로 센다");
  img(s, "fig09_confusion.png", M, 1.55, CW, 3.55, { center: true, alt: "test 혼동행렬" });
  const row = (lab, key, nkey, extra) => [TD(lab, { align: "left", bold: true }), TD(T.CNN_P[nkey]),
    ...["CNN_P", "CNN_F", "CNN_PF", "LR_P", "LR_PF"].map((m) => TD(`${n1(T[m][key + "_mean"])}`, m === "CNN_PF" ? { bold: true } : {}))];
  const rows = [[TH("test 운전 수 (CNN은 seed 5개 평균)"), TH("분모"), TH("CNN 압력"), TH("CNN 유량"), TH("CNN 압력+유량"), TH("LR 압력"), TH("LR 압력+유량")]];
  rows.push(row("실제 약한 누설 → 정상 (미탐)", "weak_missed", "n_weak"));
  rows.push(row("실제 정상 → 누설 (오경보)", "normal_FA", "n_normal"));
  rows.push(row("실제 심한 누설 → 정상 (미탐)", "severe_missed", "n_severe"));
  rows.push(row("실제 약한 → 심한 (감지 성공, 심각도 오분류)", "weak_as_severe", "n_weak"));
  rows.push(row("실제 심한 → 약한 (감지 성공, 심각도 오분류)", "severe_as_weak", "n_severe"));
  table(s, rows, { x: M, y: 5.12, w: CW, colW: [4.13, 0.8, 1.45, 1.45, 1.55, 1.35, 1.4], fontSize: 10.5, rowH: 0.29 });
}

// 19. 운전 ID 대응 비교
{
  const p = PMn["CNN_P->CNN_PF"], f = PMn["CNN_F->CNN_PF"];
  const R = D.reps;
  const s = content("최종 실험", "같은 운전 ID로 짝지은 비교: 압력 단독 → 압력+유량에서 바뀐 판단",
    "같은 seed의 두 모델을 같은 운전끼리 비교했다. 새로 생긴 오류는 모든 항목에서 0건");
  img(s, "fig11_paired.png", M, 1.55, CW, 3.35, { center: true, alt: "짝지은 비교" });
  const cards = [
    ["약한 누설 (분모 102)", `압력 단독이 놓치고 두 센서가 감지: ${n1(p.weak_missed_by_CNN_P_detected_by_CNN_PF)}\n반대 경우: ${n1(p.weak_detected_by_CNN_P_missed_by_CNN_PF)}\n→ 압력 단독도 이미 놓친 운전이 없었다`],
    ["심한 누설 (분모 103)", `압력 단독이 놓치고 두 센서가 감지: ${n1(p.severe_missed_by_CNN_P_detected_by_CNN_PF)}\n(운전 ID ${R.A_leak_missed_by_P_detected_by_PF.candidate_ids.join(", ")}, ${R.A_leak_missed_by_P_detected_by_PF.n_cycle_seed_pairs}개 seed)\n반대 경우: ${n1(p.severe_detected_by_CNN_P_missed_by_CNN_PF)}`],
    ["정상 (분모 112)", `압력 단독 오경보를 두 센서가 해소: ${n1(p.normal_FA_by_CNN_P_fixed_by_CNN_PF)}\n(${R.C_normal_FA_by_P_not_PF.n_cycles}개 운전, ${R.C_normal_FA_by_P_not_PF.n_cycle_seed_pairs}개 운전-seed 쌍)\n새 오경보: ${n1(p.normal_ok_by_CNN_P_FA_by_CNN_PF)}`],
    ["심각도 (누설 205회)", `심각도 오분류 해소: ${n1(p.severity_wrong_by_CNN_P_fixed_by_CNN_PF)}\n(약→심 ${n1(p.weak_called_severe_by_CNN_P_fixed_by_CNN_PF)}, 심→약 ${n1(p.severe_called_weak_by_CNN_P_fixed_by_CNN_PF)})\n새 심각도 오류: ${n1(p.severity_right_by_CNN_P_wrong_by_CNN_PF)}`],
  ];
  cards.forEach((c, i) => {
    const x = M + i * 3.07, y = 5.05, w = 2.87, h = 1.82;
    card(s, x, y, w, h);
    txt(s, c[0], { x: x + 0.18, y: y + 0.12, w: w - 0.36, h: 0.32, fontSize: 13, bold: true, color: C.accent4 });
    txt(s, c[1], { x: x + 0.18, y: y + 0.5, w: w - 0.36, h: 1.25, fontSize: 11 });
  });
}

// 20. 대표 사례
{
  const R = D.reps;
  const s = content("최종 실험", "판단이 달라진 대표 사례 3건 (파형·예측)",
    "선택 규칙: 압력 단독이 틀리고 같은 seed의 두 센서 모델이 맞은 운전 중, 압력 단독이 틀린 seed가 가장 많은 운전 (코드로 고정)");
  img(s, "fig12_cases.png", M, 1.55, CW, 4.45, { center: true, alt: "대표 사례 파형과 확률" });
  const a = R.A_leak_missed_by_P_detected_by_PF, c = R.C_normal_FA_by_P_not_PF, e = R.E_weak_called_severe_by_P_not_PF;
  const notes = [
    `A · 펌프 상태가 바뀐 직후의 전환 운전. 20~49초 압력 ${a.P_mid_bar.toFixed(0)} bar·유량 ${a.F_mid_lpm.toFixed(1)} L/min 상태(train: 정상 ${D.regime.train[0]}·약한 ${D.regime.train[1]}·심한 ${D.regime.train[2]}회). 압력 단독은 ${a.P_wrong_seeds}/5 seed에서 정상`,
    `C · 이 운전이 속한 test 그룹(${D.fa_groups.top_setting})에서 정상 운전 ${D.fa_groups.top_count}개가 압력 단독의 경보를 받았다. 유량이 들어간 모델은 정상 1.00`,
    `E · 냉각기 3% 저유량 상태. 유량 단독도 약한 ${e.F_prob[1].toFixed(2)} 대 심한 ${e.F_prob[2].toFixed(2)}로 망설였고, 두 센서를 함께 볼 때 약한 누설 ${e.PF_prob[1].toFixed(2)}`,
  ];
  notes.forEach((t, i) => txt(s, t, { x: M + 0.1 + i * 4.05, y: 6.05, w: 3.85, h: 0.62, fontSize: 10.5 }));
  txt(s, "처음 정한 'seed 평균 확률' 기준은 후보가 0건이어서 seed별 기준으로 바꿨다. 이 변경은 보여 줄 사례 선택에만 영향을 준다.",
    { x: M, y: 6.72, w: CW, h: 0.28, fontSize: 9.5, color: C.accent5 });
}

// 21. 오류 분석
{
  const s = content("최종 실험", "오류는 어디에 몰렸나: 다른 부품 조건별 분해",
    "부품 상태는 모델 입력이 아니라 해석용으로만 썼다. 압력 단독의 혼동은 냉각기 3%·밸브 73%에 집중");
  img(s, "fig14_error_by_component.png", M, 1.55, CW, 3.45, { center: true, alt: "부품 조건별 오분류율" });
  const cf = D.confound;
  const cards = [
    ["심각도 혼동의 위치", `압력 단독의 약한↔심한 혼동(seed당 ${D.sev_P.per_seed}건) 중 ${D.sev_P.cooler3}건이 냉각기 3%, ${D.sev_P.valve73}건이 밸브 73%에서 나왔다. 혼동된 ${D.sev_P.n_cycles}개 운전 중 ${D.sev_P.n_cycles_in_state}개가 20~49초 유량 3 L/min 미만인 고압·저유량 상태`],
    ["오경보는 한 그룹에 군집", `압력 단독 오경보 ${D.fa_groups.n_cycles}개 운전 중 ${D.fa_groups.top_count}개가 test 그룹 하나(${D.fa_groups.top_setting})에서 나왔다(나머지는 ${D.fa_groups.n_groups - 1}개 그룹에 1개씩) → 건수의 구간이 넓다`],
    ["기록 순서 교란 점검", `각 블록에서 등급이 2→1→0 순서로 기록됐다. 오일 온도(TS1, 분석 전용) 차이 중앙값 ${Math.min(cf.TS1_weak_minus_normal_q25_q50_q75_C[1], cf.TS1_severe_minus_normal_q25_q50_q75_C[1]).toFixed(2)}~${Math.max(cf.TS1_weak_minus_normal_q25_q50_q75_C[1], cf.TS1_severe_minus_normal_q25_q50_q75_C[1]).toFixed(2)} °C, 그룹 안 유량 변화 ${cf.F_change_within_10cycle_group_q25_q50_q75_lpm[1].toFixed(3)} L/min → 순서 효과로 보기 어렵다`],
  ];
  cards.forEach((c, i) => {
    const x = M + i * 4.12, y = 5.1, w = 3.88, h = 1.77;
    card(s, x, y, w, h);
    txt(s, c[0], { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.32, fontSize: 13, bold: true, color: C.accent4 });
    txt(s, c[1], { x: x + 0.2, y: y + 0.5, w: w - 0.4, h: 1.22, fontSize: 11 });
  });
}

// 22. 결론
pres.addSection({ title: "결론" });
{
  const s = content("결론", "결론: 유량을 추가하자 무엇이 바뀌었나",
    "test 결과(seed 5개 평균)로 답한다. 구간 = test 그룹을 다시 뽑는 bootstrap 2,000회의 95% 구간");
  const qa = [
    ["유량을 추가하자 약한 누설 미탐과 정상 오경보는 각각 몇 건에서 몇 건으로?",
      `약한 누설 미탐 ${n1(T.CNN_P.weak_missed_mean)}/${T.CNN_P.n_weak} → ${n1(T.CNN_PF.weak_missed_mean)}/${T.CNN_PF.n_weak} (변화 없음, 압력 단독도 5 seed 모두 0건). 정상 오경보 ${n1(T.CNN_P.normal_FA_mean)}/${T.CNN_P.n_normal} → ${n1(T.CNN_PF.normal_FA_mean)}/${T.CNN_PF.n_normal} (차이 ${BT.diff_CNN_PF_minus_CNN_P_normal_FA.point.toFixed(1)}, ${ciN("diff_CNN_PF_minus_CNN_P_normal_FA")}). 심한 누설 미탐 ${n1(T.CNN_P.severe_missed_mean)} → 0.`],
    ["유량 자체의 쓸모와 두 센서를 함께 쓴 효과는?",
      `압력 → 유량 단독: macro-F1 +${BT.diff_CNN_F_minus_CNN_P_macro_f1.point.toFixed(3)} ${ci("diff_CNN_F_minus_CNN_P_macro_f1")} → 이득의 대부분은 유량 자체. 유량 → 두 센서: +${BT.diff_CNN_PF_minus_CNN_F_macro_f1.point.toFixed(3)} ${ci("diff_CNN_PF_minus_CNN_F_macro_f1")}. 작지만 남은 심각도 혼동 ${n1(PMn["CNN_F->CNN_PF"].severity_wrong_by_CNN_F_fixed_by_CNN_PF)}건과 오경보 ${n1(PMn["CNN_F->CNN_PF"].normal_FA_by_CNN_F_fixed_by_CNN_PF)}건을 없앴다(사례 E).`],
    ["기대와 다른 결과는?",
      "가설(압력만 쓰면 약한 누설을 정상으로 놓친다)은 지지되지 않았다. 압력 단독의 실제 약점은 누설 심각도 구분(냉각기 3%에 집중)과 일부 정상 오경보였다. 데이터 증강은 오히려 성능을 낮췄다."],
    ["어디까지 적용할 수 있나?",
      `같은 시험 장비에서 학습에 없던 부품 설정 조합 ${D.split.test.units}개까지 확인했다. 새 펌프·다른 장비·실제 공장(센서 위치·유량계 유무·부하 패턴·자연 마모)은 검증하지 않았다.`],
  ];
  qa.forEach((q, i) => {
    const y = 1.65 + i * 1.32;
    card(s, M, y, CW, 1.2, i === 0 ? "E6F1F2" : HEX.lt2);
    txt(s, `Q${i + 1}. ${q[0]}`, { x: M + 0.25, y: y + 0.1, w: CW - 0.5, h: 0.32, fontSize: 14, bold: true, color: C.accent4 });
    txt(s, q[1], { x: M + 0.25, y: y + 0.45, w: CW - 0.5, h: 0.72, fontSize: 12.5 });
  });
}

// 23. 한계와 개선
{
  const s = content("결론", "한계와 개선 방안",
    "결과를 과장하지 않기 위해 확인하지 못한 것을 따로 적는다");
  card(s, M, 1.65, 6.0, 5.2);
  txt(s, "한계 (근거)", { x: M + 0.25, y: 1.78, w: 5.5, h: 0.35, fontSize: 16, bold: true, color: C.accent6 });
  bullets(s, [
    `test는 운전 ${D.split.test.total}회지만 그룹 ${D.split.test.g.reduce((a, b) => a + b, 0)}개(등급당 12~13개)라 실질 표본이 작다. 압력+유량 1.000은 '이 test에서 오류 0건'이지 오류율 0이 아니다`,
    "누설 등급이 블록마다 2→1→0 순서로 기록됐다. 온도 점검으로는 순서 효과가 작았지만 완전히 배제하지는 못했다",
    "유량·융합 모델은 val이 천장(0.99~1.00)이라 튜닝 판단은 주로 압력 모델로 이뤄졌다. 압력 전용 튜닝(커널·용량)은 하지 않았다",
    "누설은 시험 장비에서 3단계로 조절된 상태다. 실제 점진적 마모·다른 고장과 겹친 경우는 다루지 않았다",
    "에너지·정비비 절감은 측정하지 않았다",
  ], { x: M + 0.25, y: 2.22, w: 5.55, h: 4.55, fontSize: 13.5 });
  card(s, 6.8, 1.65, 5.93, 5.2, "E6F1F2");
  txt(s, "개선 방안", { x: 7.05, y: 1.78, w: 5.5, h: 0.35, fontSize: 16, bold: true, color: C.accent4 });
  bullets(s, [
    "다른 장비·실제 현장 데이터로 외부 검증, 냉각기 수준 하나를 통째로 빼는 등 조건 이동 분할로 더 어려운 평가",
    "유량계가 없는 현장을 위해 압력+모터 전력(EPS1) 같은 대체 센서 조합 비교",
    "누설 정도를 연속값으로 다루는 회귀·이상 탐지로 점진적 마모에 대응",
    "오경보·미탐 비용을 반영한 임계값 조정과 확률 보정(calibration)",
    "운전 1회의 압력·유량 파형과 예측 확률을 함께 보여 주는 점검 보조 화면 시연",
  ], { x: 7.05, y: 2.22, w: 5.5, h: 4.55, fontSize: 13.5 });
}

// 24. 재현 정보·참고문헌
{
  const s = content("결론", "제출물, 재현 방법, 참고문헌",
    "공식 데이터 링크와 실행 명령, 고정 분할·seed·체크포인트·운전별 예측을 함께 제출한다");
  card(s, M, 1.65, 6.0, 5.2);
  txt(s, "재현 (프로젝트 폴더 hydraulic_pump_diagnosis_claude/)", { x: M + 0.2, y: 1.75, w: 5.6, h: 0.35, fontSize: 13, bold: true, color: C.accent4 });
  txt(s, [
    { text: "데이터: archive.ics.uci.edu/dataset/447", options: { breakLine: true } },
    { text: "환경: Python 3.12 · PyTorch 2.15 (MPS) · requirements.txt", options: { breakLine: true } },
    { text: "전체 재실행: bash run_all.sh", options: { breakLine: true, bold: true } },
    { text: "그림·PPT만: bash run_all.sh figures", options: { breakLine: true, bold: true } },
    { text: " ", options: { breakLine: true } },
    { text: "splits/  고정 분할 목록 (운전 ID·그룹·분할)", options: { breakLine: true } },
    { text: "configs/final_config.json  레시피·seed", options: { breakLine: true } },
    { text: "checkpoints/final/  선택된 체크포인트 15개", options: { breakLine: true } },
    { text: "results/final/  운전별 예측·성능표·bootstrap", options: { breakLine: true } },
    { text: "figures/  발표용 그림 · notes/experiment_log.md  실험 기록", options: {} },
  ], { x: M + 0.2, y: 2.2, w: 5.6, h: 4.5, fontSize: 12, fontFace: "Consolas", paraSpaceAfter: 3 });
  card(s, 6.8, 1.65, 5.93, 5.2, "FFFFFF", { line: { color: "C9D6D9", width: 1 } });
  txt(s, "참고문헌", { x: 7.0, y: 1.75, w: 5.5, h: 0.35, fontSize: 13, bold: true, color: C.accent4 });
  txt(s, [
    { text: "[1] N. Helwig, E. Pignanelli, A. Schütze, “Condition Monitoring of a Complex Hydraulic System Using Multivariate Statistics,” I2MTC 2015, Pisa. doi:10.1109/I2MTC.2015.7151267", options: { breakLine: true } },
    { text: "[2] N. Helwig, E. Pignanelli, A. Schütze, Condition Monitoring of Hydraulic Systems [Dataset], UCI Machine Learning Repository, 2018. doi:10.24432/C5CW21 (CC BY 4.0)", options: { breakLine: true } },
    { text: "[3] H. Tao, P. Jia, X. Wang, L. Wang, “Real-Time Fault Diagnosis for Hydraulic System Based on Multi-Sensor Convolutional Neural Network,” Sensors 24(2):353, 2024. doi:10.3390/s24020353", options: { breakLine: true } },
    { text: "[4] UN DESA, Goal 9 — targets and indicators. sdgs.un.org/goals/goal9", options: {} },
  ], { x: 7.0, y: 2.2, w: 5.55, h: 4.5, fontSize: 11.5, paraSpaceAfter: 10 });
}

(async () => {
  await pres.writeFile({ fileName: OUT });
  const applyPath = process.env.APPLY_THEME_JS || path.join(__dirname, "apply_theme.js");
  if (applyPath) {
    const { applyTheme } = require(applyPath);
    await applyTheme(OUT, THEME);
  }
  console.log("wrote", OUT);
})();
