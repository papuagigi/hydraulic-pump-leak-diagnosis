// Build the Korean final-report deck from report/deck_data.json and figures/*.png.
// Usage (from the project root):  NODE_PATH=report/node_modules node report/build_deck.js
// Every number on the slides comes from deck_data.json, which src/export_deck_data.py builds from results/.
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");

const ROOT = path.resolve(__dirname, "..");
const FIG = (f) => path.join(ROOT, "figures", f);
const D = JSON.parse(fs.readFileSync(path.join(__dirname, "deck_data.json"), "utf8"));
const OUT = path.join(__dirname, "archive", "최종보고서_유압펌프_내부누설진단.pptx");   // first 24-slide deck (2026-11-24), kept as an earlier version
const SKILL_THEME = process.env.APPLY_THEME_JS;

const THEME = {
  name: "Hydraulic Steel",
  headFontFace: "Malgun Gothic",
  bodyFontFace: "Malgun Gothic",
  colors: {
    dk1: "1A1F24", lt1: "FFFFFF", dk2: "0F2A36", lt2: "EEF3F4",
    accent1: "2A78D6", accent2: "EB6834", accent3: "1BAF7A", accent4: "0F6E7A",
    accent5: "6B6A66", accent6: "D03B3B", hlink: "2A78D6", folHlink: "6250D6",
  },
};
const HEX = THEME.colors;

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.title = "압력·유량 시계열을 이용한 유압 펌프 내부 누설 진단";
pres.subject = "경희대학교 인공지능 팀프로젝트 최종보고서";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const SH = pres.ShapeType;
const W = 13.333, M = 0.6, CW = W - 2 * M;

// ---------- helpers ----------
function pngSize(file) {
  const b = fs.readFileSync(file);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}
// place an image inside a box, keeping aspect ratio; align top-left (or center horizontally)
function img(slide, file, x, y, maxW, maxH, opts = {}) {
  const { w, h } = pngSize(FIG(file));
  let ww = maxW, hh = (maxW * h) / w;
  if (hh > maxH) { hh = maxH; ww = (maxH * w) / h; }
  const xx = opts.center ? x + (maxW - ww) / 2 : x;
  slide.addImage({ path: FIG(file), x: xx, y, w: ww, h: hh, altText: opts.alt || file });
  return { x: xx, y, w: ww, h: hh };
}
const f1 = (v) => v.toFixed(3);
const pm = (m, s) => `${m.toFixed(3)} ± ${s.toFixed(3)}`;
const n1 = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(1));
let objCount = 0;
const oname = (p) => `${p}_${++objCount}`;

function txt(slide, text, o) {
  slide.addText(text, { isTextBox: true, margin: 0, fontSize: 14, color: C.text1, valign: "top", objectName: oname("t"), ...o });
}
function card(slide, x, y, w, h, fill = C.background2, extra = {}) {
  slide.addShape(SH.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: fill }, line: { color: fill, width: 0 },
    objectName: oname("card"), ...extra });
}
function arrow(slide, x1, y1, x2, y2, color = HEX.accent5, width = 1.5) {
  const x = Math.min(x1, x2), y = Math.min(y1, y2);
  slide.addShape(SH.line, { x, y, w: Math.abs(x2 - x1) || 0.001, h: Math.abs(y2 - y1) || 0.001,
    flipH: x2 < x1, flipV: y2 < y1, line: { color, width, endArrowType: "triangle" }, objectName: oname("arrow") });
}
function bullets(slide, items, o) {
  const runs = items.map((it, i) => {
    const t = typeof it === "string" ? it : it.text;
    const opt = typeof it === "string" ? {} : it.options || {};
    return { text: t, options: { bullet: { indent: 14 }, paraSpaceAfter: 6, breakLine: i < items.length - 1, ...opt } };
  });
  txt(slide, runs, { fontSize: 14, ...o });
}
function table(slide, rows, o) {
  slide.addTable(rows, { fontFace: THEME.bodyFontFace, fontSize: 12, color: HEX.dk1, valign: "middle", margin: 0.05,
    border: { type: "solid", pt: 0.75, color: "D5DCDE" }, objectName: oname("table"), ...o });
}
const TH = (t, o = {}) => ({ text: t, options: { bold: true, fill: { color: HEX.dk2 }, color: "FFFFFF", align: "center", ...o } });
const TD = (t, o = {}) => ({ text: String(t), options: { align: "center", ...o } });

// ---------- layouts ----------
const FOOTER = "경희대학교 인공지능 팀프로젝트 · 압력·유량 시계열을 이용한 유압 펌프 내부 누설 진단";
pres.defineSlideMaster({
  title: "CONTENT",
  background: { color: "FFFFFF" },
  margin: [0.4, 0.6, 0.6, 0.6],
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 0.32, w: CW, h: 0.72, fontSize: 28, bold: true,
      color: C.text1, valign: "middle", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "msg", type: "body", x: M, y: 1.04, w: CW, h: 0.5, fontSize: 15,
      color: C.accent4, valign: "top", margin: 0 }, text: "" } },
    { text: { text: FOOTER, options: { x: M, y: 7.08, w: 9.5, h: 0.28, fontSize: 10, color: C.accent5, margin: 0 } } },
  ],
  slideNumber: { x: 12.23, y: 7.08, w: 0.5, h: 0.28, fontSize: 10, color: C.accent5, align: "right" },
});
pres.defineSlideMaster({
  title: "DARK",
  background: { color: HEX.dk2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: M, y: 2.0, w: CW, h: 1.6, fontSize: 40, bold: true,
      color: C.background1, valign: "top", align: "left", margin: 0 }, text: "" } },
    { placeholder: { options: { name: "sub", type: "body", x: M, y: 3.75, w: CW, h: 0.9, fontSize: 20,
      color: "CFE3E6", valign: "top", align: "left", margin: 0 }, text: "" } },
  ],
});

function content(section, title, msg) {
  const s = pres.addSlide({ masterName: "CONTENT", sectionTitle: section });
  s.addText(title, { placeholder: "title" });
  if (msg) s.addText(msg, { placeholder: "msg" });
  return s;
}

// =====================================================================
// 1. 표지
pres.addSection({ title: "도입" });
{
  const s = pres.addSlide({ masterName: "DARK", sectionTitle: "도입" });
  txt(s, "SDG 9 산업·혁신·인프라  |  인공지능 팀프로젝트 최종보고서", { x: M, y: 1.25, w: CW, h: 0.4, fontSize: 16, color: "8FC6CC" });
  s.addText("압력·유량 시계열을 이용한\n유압 펌프 내부 누설 진단", { placeholder: "title" });
  s.addText("압력 센서에 유량 센서를 더하면 약한 내부 누설을 정상으로 놓치는 운전이 줄어드는가?", { placeholder: "sub" });
  txt(s, [
    { text: "데이터  ", options: { bold: true, color: "FFFFFF" } },
    { text: "UCI Condition Monitoring of Hydraulic Systems · 실제 유압 시험 장비 운전 2,205회 (60초/회)", options: { color: "CFE3E6", breakLine: true } },
    { text: "모델  ", options: { bold: true, color: "FFFFFF" } },
    { text: "기준 모델(요약 특징 + 로지스틱 회귀) · 1D CNN 3종(압력 단독 / 유량 단독 / 압력+유량)", options: { color: "CFE3E6", breakLine: true } },
    { text: "평가  ", options: { bold: true, color: "FFFFFF" } },
    { text: "설정 조합이 겹치지 않는 고정 test 운전 317회 · 공통 seed 5개", options: { color: "CFE3E6" } },
  ], { x: M, y: 5.2, w: CW, h: 1.2, fontSize: 14, paraSpaceAfter: 4 });
  txt(s, "경희대학교 2026-2학기 인공지능", { x: M, y: 6.75, w: 6, h: 0.35, fontSize: 12, color: "8FC6CC" });
}

// 2. 핵심 결과 요약
{
  const T = D.test, PR = D.paired_mean["CNN_P->CNN_PF"];
  const wm = (m) => `${n1(T[m].weak_missed_mean)}/${T[m].n_weak}`;
  const fa = (m) => `${n1(T[m].normal_FA_mean)}/${T[m].n_normal}`;
  const s = content("도입", "핵심 결과: 연구 질문에 대한 답",
    `고정 test ${D.split.test.total}회 운전, seed ${D.recipe.seeds.length}개 평균. 분모 = 해당 실제 등급의 test 운전 수`);
  const cards = [
    { k: "약한 누설을 정상으로 놓친 운전", a: wm("CNN_P"), b: wm("CNN_PF"),
      note: "두 모델 모두 5개 seed에서 0건. 줄어들 여지가 없었다" },
    { k: "정상 운전에 누설 경보를 낸 운전", a: fa("CNN_P"), b: fa("CNN_PF"),
      note: "seed 평균. 압력 단독은 seed별 0~8건" },
    { k: "test macro-F1", a: f1(T["CNN_P"].macro_f1_mean), b: f1(T["CNN_PF"].macro_f1_mean),
      note: `유량 단독 ${f1(T["CNN_F"].macro_f1_mean)} · 기준 LR(압력+유량) ${f1(T["LR_PF"].macro_f1_mean)}` },
  ];
  cards.forEach((c, i) => {
    const x = M + i * 4.12, y = 1.75, w = 3.85, h = 2.55;
    card(s, x, y, w, h);
    txt(s, c.k, { x: x + 0.3, y: y + 0.22, w: w - 0.6, h: 0.4, fontSize: 15, bold: true });
    txt(s, "압력 단독", { x: x + 0.3, y: y + 0.78, w: 1.5, h: 0.3, fontSize: 12, color: C.accent5 });
    txt(s, "압력+유량", { x: x + 2.12, y: y + 0.78, w: 1.5, h: 0.3, fontSize: 12, color: C.accent5 });
    txt(s, c.a, { x: x + 0.3, y: y + 1.08, w: 1.55, h: 0.65, fontSize: 26, bold: true, color: C.text1, valign: "middle" });
    txt(s, "→", { x: x + 1.8, y: y + 1.08, w: 0.3, h: 0.65, fontSize: 20, color: C.accent5, valign: "middle" });
    txt(s, c.b, { x: x + 2.12, y: y + 1.08, w: 1.6, h: 0.65, fontSize: 26, bold: true, color: C.accent4, valign: "middle" });
    txt(s, c.note, { x: x + 0.3, y: y + 1.9, w: w - 0.6, h: 0.5, fontSize: 11, color: C.accent5 });
  });
  bullets(s, D.summary_bullets, { x: M, y: 4.6, w: CW, h: 2.3, fontSize: 15 });
}

// 3. SDG
pres.addSection({ title: "주제와 데이터" });
{
  const s = content("주제와 데이터", "왜 펌프 내부 누설 진단인가: SDG 9.4와의 연결",
    "누설을 놓치는 오류와 정상 장비에 경보하는 오류는 점검 판단을 서로 반대 방향으로 틀리게 만든다");
  const y = 1.75;
  card(s, M, y, 3.95, 3.55);
  txt(s, "누설을 놓치면 (미탐)", { x: M + 0.25, y: y + 0.2, w: 3.5, h: 0.4, fontSize: 17, bold: true, color: C.accent6 });
  bullets(s, [
    "내부 누설은 토출한 기름 일부가 펌프 안에서 저압 쪽으로 되돌아가는 현상 → 같은 압력에서 실제로 보내는 유량이 줄어듦",
    "정상으로 판정되면 점검이 미뤄지고, 효율이 떨어진 상태로 운전이 계속됨",
    "약한 누설 단계는 압력 변화가 작아 놓치기 쉬움",
  ], { x: M + 0.25, y: y + 0.7, w: 3.5, h: 2.8, fontSize: 14 });
  card(s, M + 4.15, y, 3.95, 3.55);
  txt(s, "정상인데 경보하면 (오경보)", { x: M + 4.4, y: y + 0.2, w: 3.5, h: 0.4, fontSize: 17, bold: true, color: C.accent1 });
  bullets(s, [
    "멀쩡한 펌프를 세우고 분해 점검 → 생산 중단, 인력·부품 소모",
    "오경보가 잦으면 현장이 경보를 무시하게 되어 실제 누설도 늦게 대응",
    "그래서 미탐과 오경보를 따로, 분모와 함께 보고함",
  ], { x: M + 4.4, y: y + 0.7, w: 3.5, h: 2.8, fontSize: 14 });
  card(s, M + 8.3, y, 3.83, 3.55, C.text2);
  txt(s, "SDG 9.4", { x: M + 8.55, y: y + 0.2, w: 3.4, h: 0.4, fontSize: 17, bold: true, color: "8FC6CC" });
  txt(s, [
    { text: "2030년까지 인프라를 개선하고 산업 설비를 개조해 지속가능하게 만들고, 자원 이용 효율을 높이며 청정·친환경 기술과 공정의 도입을 늘린다.", options: { breakLine: true } },
    { text: "원문 일부: “retrofit industries to make them sustainable” (UN DESA)", options: { fontSize: 11, color: "8FC6CC", breakLine: true } },
    { text: "지표 9.4.1: 부가가치 단위당 CO₂ 배출", options: { fontSize: 12, color: "CFE3E6" } },
  ], { x: M + 8.55, y: y + 0.7, w: 3.35, h: 2.8, fontSize: 13, color: "FFFFFF", paraSpaceAfter: 8 });
  card(s, M, 5.5, CW, 1.35, "E6F1F2");
  txt(s, [
    { text: "연결 경로  ", options: { bold: true, color: C.accent4 } },
    { text: "센서 기록 → 누설 등급 진단 → 필요한 펌프만 점검·정비 → 산업 설비의 효율적 운영 (9.4의 '설비 개조·자원 이용 효율')", options: { breakLine: true } },
    { text: "측정 범위  ", options: { bold: true, color: C.accent4 } },
    { text: "이 프로젝트가 실제로 측정한 것은 진단 성능(오류 건수)까지다. 에너지 절감량·정비비·수명 연장은 근거 자료가 없어 수치로 제시하지 않는다.", options: {} },
  ], { x: M + 0.25, y: 5.62, w: CW - 0.5, h: 1.15, fontSize: 13, paraSpaceAfter: 6 });
}

// 4. 연구 질문과 비교 설계
{
  const s = content("주제와 데이터", "연구 질문과 공정한 비교 설계",
    "센서만 바꾸고 나머지(분할·학습 예산·선택 기준·seed)는 모두 같게 둔다");
  card(s, M, 1.7, CW, 1.0, "E6F1F2");
  txt(s, [
    { text: "연구 질문  ", options: { bold: true, color: C.accent4 } },
    { text: "압력 센서만 쓸 때보다 유량 센서를 함께 쓸 때, 약한 내부 누설을 정상으로 놓치는 운전이 줄어드는가?", options: { breakLine: true } },
    { text: "표본·정답  ", options: { bold: true, color: C.accent4 } },
    { text: "60초 운전 1회 = 표본 1개, 그 운전 당시 펌프 상태: 정상(0) · 약한 누설(1) · 심한 누설(2)", options: {} },
  ], { x: M + 0.25, y: 1.8, w: CW - 0.5, h: 0.85, fontSize: 14, paraSpaceAfter: 4 });
  const conds = [
    ["① 기준 모델", "운전마다 센서별 요약 특징 21개(평균·분위수·부하 구간 6개의 평균·표준편차) → 로지스틱 회귀 (보조: 랜덤 포레스트)", C.accent5],
    ["② 압력 단독 CNN", "PS1 파형 1×6000 (100 Hz)", C.accent1],
    ["③ 유량 단독 CNN", "FS1 파형 1×600 (10 Hz)", C.accent2],
    ["④ 압력+유량 CNN", "두 파형을 10 Hz 시간 격자에서 결합", C.accent3],
  ];
  conds.forEach((c, i) => {
    const x = M + i * 3.07, y = 2.95, w = 2.87, h = 1.75;
    card(s, x, y, w, h);
    s.addShape(SH.ellipse, { x: x + 0.22, y: y + 0.25, w: 0.22, h: 0.22, fill: { color: c[2] }, line: { color: c[2], width: 0 }, objectName: oname("dot") });
    txt(s, c[0], { x: x + 0.55, y: y + 0.18, w: w - 0.7, h: 0.38, fontSize: 15, bold: true });
    txt(s, c[1], { x: x + 0.22, y: y + 0.7, w: w - 0.4, h: 1.0, fontSize: 12, color: C.accent5 });
  });
  table(s, [
    [TH("같게 맞춘 조건"), TH("내용")],
    [TD("분할", { bold: true }), TD("하나의 고정 train / validation / test (그룹 단위, 설정 조합 중복 없음)", { align: "left" })],
    [TD("학습 예산", { bold: true }), TD(`${D.recipe.epochs} epoch · batch ${D.recipe.batch_size} · AdamW lr ${D.recipe.lr} · 같은 trunk·head 구조`, { align: "left" })],
    [TD("모델 선택", { bold: true }), TD("epoch마다 validation macro-F1 계산 → 가장 높은 epoch의 가중치 (test는 선택에 쓰지 않음)", { align: "left" })],
    [TD("반복", { bold: true }), TD(`공통 seed ${D.recipe.seeds.join(", ")} → 평균 ± 표준편차, 95% 구간`, { align: "left" })],
  ], { x: M, y: 4.95, w: CW, colW: [2.0, CW - 2.0], fontSize: 12, rowH: 0.36 });
}

// 5. 데이터 선정·확보
{
  const s = content("주제와 데이터", "데이터 선정과 확보: UCI 유압 시스템 상태 모니터링 데이터",
    "실제 시험 장비에서 부품 상태를 바꿔 가며 기록한 원시 파형과, 운전마다 붙은 펌프 누설 정답");
  card(s, M, 1.7, 5.9, 5.15);
  txt(s, "왜 이 데이터인가", { x: M + 0.25, y: 1.85, w: 5.4, h: 0.4, fontSize: 17, bold: true, color: C.accent4 });
  bullets(s, [
    "실제 유압 시험 장비(ZeMA gGmbH)의 원시 센서 파형 — 시뮬레이션이 아님",
    "운전 2,205회 모두에 펌프 내부 누설 등급(0·1·2) 정답이 있음",
    "압력(PS1, 100 Hz)과 유량(FS1, 10 Hz)이 같은 운전에서 동시에 기록됨 → 센서 추가 효과를 같은 표본으로 비교 가능",
    "냉각기·밸브·축압기 상태도 함께 바뀜 → 다른 부품의 영향 속에서 누설을 구분해야 하는 현실적 조건",
  ], { x: M + 0.25, y: 2.35, w: 5.4, h: 2.6, fontSize: 13 });
  txt(s, "시험 장비와 운전 조건", { x: M + 0.25, y: 4.95, w: 5.4, h: 0.4, fontSize: 17, bold: true, color: C.accent4 });
  bullets(s, [
    "주 작동 회로 + 냉각·여과 보조 회로, 두 회로는 오일 탱크로 연결",
    "60초 일정 부하 사이클을 반복하며 압력·유량·온도 등을 기록",
    "냉각기 3수준 × 밸브 4수준 × 펌프 3수준 × 축압기 4수준을 정량적으로 바꿈",
  ], { x: M + 0.25, y: 5.4, w: 5.4, h: 1.4, fontSize: 13 });
  // acquisition flow
  const steps = [
    ["UCI 공식 ZIP 다운로드", `${(D.audit.zip_bytes / 1e6).toFixed(1)} MB · src/prepare_data.py`],
    ["무결성 확인", `CRC 오류 없음 · SHA-256 ${D.audit.sha256.slice(0, 12)}…`],
    ["필요 파일만 추출", "PS1.txt · FS1.txt · profile.txt (+ 설명 문서)"],
    ["코드로 점검", `행 ${D.audit.rows}개 일치 · 결측·무한대 ${D.audit.n_nan}개 · 중복 행 0`],
  ];
  steps.forEach((st, i) => {
    const x = 6.85, y = 1.75 + i * 1.02, w = 5.85, h = 0.82;
    card(s, x, y, w, h, "FFFFFF", { line: { color: "C9D6D9", width: 1 } });
    s.addShape(SH.ellipse, { x: x + 0.18, y: y + 0.2, w: 0.42, h: 0.42, fill: { color: HEX.accent4 }, line: { color: HEX.accent4, width: 0 }, objectName: oname("num") });
    txt(s, String(i + 1), { x: x + 0.18, y: y + 0.2, w: 0.42, h: 0.42, fontSize: 14, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
    txt(s, st[0], { x: x + 0.78, y: y + 0.1, w: w - 0.95, h: 0.32, fontSize: 14, bold: true });
    txt(s, st[1], { x: x + 0.78, y: y + 0.44, w: w - 0.95, h: 0.3, fontSize: 12, color: C.accent5 });
  });
  card(s, 6.85, 5.88, 5.85, 0.97, "E6F1F2");
  txt(s, [
    { text: "출처  ", options: { bold: true } },
    { text: "UCI Machine Learning Repository #447, doi:10.24432/C5CW21", options: { breakLine: true } },
    { text: "라이선스  ", options: { bold: true } },
    { text: "CC BY 4.0 · 원 연구: Helwig, Pignanelli, Schütze (I2MTC 2015)", options: {} },
  ], { x: 7.05, y: 5.98, w: 5.5, h: 0.8, fontSize: 12, paraSpaceAfter: 4 });
}

// 6. 장비 모식도 (직접 작성)
{
  const s = content("주제와 데이터", "시험 장비 구성 (직접 그린 기능 모식도)",
    "부품 이름과 회로 구성은 UCI 설명과 Tao et al.(2024) 표 6을 따랐다. 실제 배관 경로와 센서 설치 위치는 나타내지 않는다");
  const box = (x, y, w, h, t1, t2, fill, lc) => {
    s.addShape(SH.roundRect, { x, y, w, h, rectRadius: 0.06, fill: { color: fill }, line: { color: lc, width: 1.25 }, objectName: oname("blk") });
    txt(s, [{ text: t1, options: { bold: true, breakLine: !!t2 } }, ...(t2 ? [{ text: t2, options: { fontSize: 11, color: C.accent5 } }] : [])],
      { x: x + 0.08, y: y + 0.06, w: w - 0.16, h: h - 0.12, fontSize: 13, align: "center", valign: "middle" });
  };
  // primary circuit frame
  s.addShape(SH.roundRect, { x: M, y: 1.75, w: 8.3, h: 3.0, rectRadius: 0.05, fill: { color: "F4F8F9" }, line: { color: HEX.accent4, width: 1, dashType: "dash" }, objectName: oname("frame") });
  txt(s, "주 작동 회로 (primary working circuit)", { x: M + 0.2, y: 1.85, w: 5, h: 0.3, fontSize: 13, bold: true, color: C.accent4 });
  box(0.9, 2.55, 1.6, 1.0, "전동기", "구동", "FFFFFF", "9AA9AD");
  box(2.95, 2.55, 1.9, 1.0, "주 펌프 MP1", "내부 누설 0·1·2", "FDE7DC", HEX.accent2);
  box(5.3, 2.55, 1.75, 1.0, "밸브 V10", "전환 상태 73~100%", "FFFFFF", "9AA9AD");
  box(7.35, 2.55, 1.35, 1.0, "부하", "60초 사이클", "FFFFFF", "9AA9AD");
  box(5.3, 3.75, 1.75, 0.8, "축압기 A1~A4", "가스 압력 90~130 bar", "FFFFFF", "9AA9AD");
  arrow(s, 2.5, 3.05, 2.95, 3.05); arrow(s, 4.85, 3.05, 5.3, 3.05); arrow(s, 7.05, 3.05, 7.35, 3.05);
  arrow(s, 4.95, 3.05, 5.3, 4.15, HEX.accent5, 1.0);
  // tank
  box(3.4, 5.05, 2.6, 0.75, "오일 탱크", "두 회로를 연결", "FFFFFF", "9AA9AD");
  arrow(s, 3.9, 5.05, 3.9, 3.55, HEX.accent5, 1.0);
  // cooling circuit frame
  s.addShape(SH.roundRect, { x: M, y: 4.95, w: 2.55, h: 1.9, rectRadius: 0.05, fill: { color: "F4F8F9" }, line: { color: HEX.accent4, width: 1, dashType: "dash" }, objectName: oname("frame") });
  txt(s, "냉각·여과 회로", { x: M + 0.15, y: 5.02, w: 2.3, h: 0.3, fontSize: 12, bold: true, color: C.accent4 });
  box(0.8, 5.45, 2.15, 1.25, "냉각기 C1", "효율 3·20·100%\n(+ 여과기)", "FFFFFF", "9AA9AD");
  arrow(s, 3.4, 5.42, 2.95, 5.9, HEX.accent5, 1.0);
  // sensors box
  card(s, 9.2, 1.75, 3.53, 3.0, "E6F1F2");
  txt(s, "이 프로젝트가 쓰는 측정값", { x: 9.4, y: 1.88, w: 3.2, h: 0.35, fontSize: 14, bold: true, color: C.accent4 });
  txt(s, [
    { text: "PS1  압력 · bar · 100 Hz", options: { bold: true, color: C.accent1, breakLine: true } },
    { text: "운전 1회 = 6,000점", options: { fontSize: 12, color: C.accent5, breakLine: true } },
    { text: "FS1  유량 · L/min · 10 Hz", options: { bold: true, color: C.accent2, breakLine: true } },
    { text: "운전 1회 = 600점", options: { fontSize: 12, color: C.accent5, breakLine: true } },
    { text: "profile.txt 3열  펌프 누설 등급", options: { bold: true, breakLine: true } },
    { text: "1·2·4열(냉각기·밸브·축압기)과 5열(안정 플래그)은 분할·오류 분석에만 사용", options: { fontSize: 12, color: C.accent5 } },
  ], { x: 9.4, y: 2.3, w: 3.2, h: 2.4, fontSize: 13, paraSpaceAfter: 3 });
  card(s, 6.35, 5.05, 6.38, 1.8);
  txt(s, "모식도 읽는 법", { x: 6.55, y: 5.15, w: 6, h: 0.3, fontSize: 13, bold: true });
  bullets(s, [
    "주황 테두리 = 이번 진단 대상(펌프 내부 누설). 다른 부품의 상태 변화는 진단을 어렵게 만드는 배경 조건",
    "장비 사진·원 논문 그림은 저작권 조건을 확인하지 못해 싣지 않고, 이 모식도를 직접 그렸다",
  ], { x: 6.55, y: 5.5, w: 6.0, h: 1.3, fontSize: 12 });
}

// 7. 실제 샘플
{
  const s = content("주제와 데이터", "원자료에서 직접 고른 실제 운전 3건",
    "다른 부품 설정이 같고 펌프 상태만 다른 운전을 골랐다. 차이는 눈으로 겨우 보이는 수준이다");
  img(s, "fig02_sample_cycles.png", M, 1.7, 7.55, 5.2, { alt: "운전 1790·1750·1710의 PS1·FS1 파형" });
  const ids = D.samples.ids;
  const head = [TH("t (s)")].concat(ids.flatMap((id) => [TH(`${id} P`), TH(`${id} F`)]));
  const rows = [head];
  D.samples.rows.forEach((r) => rows.push([TD(r.t, { bold: true })].concat(ids.flatMap((id) => [TD(r[id].P.toFixed(2)), TD(r[id].F.toFixed(2))]))));
  table(s, rows, { x: 8.35, y: 1.75, w: 4.38, colW: [0.5, 0.68, 0.63, 0.68, 0.63, 0.68, 0.58], fontSize: 10, rowH: 0.3 });
  txt(s, [
    { text: "등급  ", options: { bold: true } },
    { text: `ID ${ids[0]} 정상(0) · ID ${ids[1]} 약한 누설(1) · ID ${ids[2]} 심한 누설(2)`, options: { breakLine: true } },
    { text: "공통 설정  ", options: { bold: true } },
    { text: "냉각기 100% · 밸브 100% · 축압기 130 bar · 안정 플래그 0", options: { breakLine: true } },
    { text: "P = PS1 압력(bar), F = FS1 유량(L/min). 원시값을 소수 둘째 자리로 표시", options: { color: C.accent5 } },
  ], { x: 8.35, y: 4.55, w: 4.38, h: 2.3, fontSize: 12, paraSpaceAfter: 4 });
}

// 8. 데이터 점검과 반복 구조
pres.addSection({ title: "데이터 탐색과 분할" });
{
  const s = content("데이터 탐색과 분할", "데이터 점검과 운전 순서의 반복 구조",
    "같은 설정이 대부분 10회씩 연속된다 → 운전 단위로 무작위 분할하면 거의 같은 운전이 train과 test에 함께 들어간다");
  const A = D.audit;
  table(s, [
    [TH("점검 항목"), TH("코드로 확인한 결과")],
    [TD("행 대응", { bold: true }), TD(`PS1·FS1·profile 모두 ${A.rows}행`, { align: "left" })],
    [TD("크기", { bold: true }), TD("PS1 2205×6000 · FS1 2205×600", { align: "left" })],
    [TD("결측·무한대", { bold: true }), TD(`${A.n_nan}개 (두 센서 모두)`, { align: "left" })],
    [TD("값 범위", { bold: true }), TD(`PS1 ${A.ps1_min}~${A.ps1_max} bar\nFS1 ${A.fs1_min}~${A.fs1_max} L/min`, { align: "left" })],
    [TD("이상값", { bold: true }), TD(`운전 평균 |z|>4: PS1 ${A.ps1_z4}회, FS1 ${A.fs1_z4}회 → 냉각기 3% 고압·저유량 상태로, 측정 오류가 아니어서 유지`, { align: "left" })],
    [TD("등급 분포", { bold: true }), TD(`정상 ${A.class_counts[0]} · 약한 ${A.class_counts[1]} · 심한 ${A.class_counts[2]}`, { align: "left" })],
    [TD("반복 구조", { bold: true }), TD(`연속 동일 설정 그룹 ${D.split.n_groups}개 (10회 ${D.split.len_counts["10"]}개, 1회 전환 ${D.split.len_counts["1"]}개, 200회 이상 3개)`, { align: "left" })],
  ], { x: M, y: 1.75, w: 4.75, colW: [1.25, 3.5], fontSize: 11, rowH: 0.42 });
  img(s, "fig01_component_timeline.png", 5.55, 1.7, 7.18, 5.25, { alt: "운전 번호순 부품 상태와 분할" });
}

// 9. 분할
{
  const s = content("데이터 탐색과 분할", "그룹 단위 고정 분할: test 설정은 학습 때 한 번도 본 적 없는 조합",
    "그룹·설정 조합이 train·validation·test에 걸치지 않게 나누고, 각 분할에 모든 부품 수준이 들어가게 했다");
  const SP = D.split;
  const rows = [[TH("분할"), TH("정상 운전 (그룹)"), TH("약한 누설 (그룹)"), TH("심한 누설 (그룹)"), TH("합계 운전"), TH("미안정 운전")]];
  ["train", "val", "test"].forEach((k) => {
    const r = SP[k];
    rows.push([TD(k === "val" ? "validation" : k, { bold: true }), TD(`${r.c[0]} (${r.g[0]})`), TD(`${r.c[1]} (${r.g[1]})`), TD(`${r.c[2]} (${r.g[2]})`), TD(r.total), TD(r.stable1)]);
  });
  table(s, rows, { x: M, y: 1.75, w: 7.4, colW: [1.25, 1.4, 1.4, 1.4, 1.0, 0.95], fontSize: 12, rowH: 0.42 });
  // stacked horizontal bars drawn with shapes (renders identically in PowerPoint and Keynote)
  txt(s, "분할별 운전 수 (등급별)", { x: 8.25, y: 1.72, w: 4.48, h: 0.3, fontSize: 12, bold: true });
  const maxTot = Math.max(...["train", "val", "test"].map((k) => SP[k].total));
  const scale = 3.2 / maxTot, cols = [HEX.accent1, HEX.accent2, HEX.accent3];
  ["train", "val", "test"].forEach((k, r) => {
    const y = 2.15 + r * 0.62;
    txt(s, k === "val" ? "validation" : k, { x: 8.25, y, w: 1.0, h: 0.42, fontSize: 11, valign: "middle", color: C.accent5 });
    let x = 9.3;
    SP[k].c.forEach((v, j) => {
      const w = Math.max(v * scale, 0.02);
      s.addShape(SH.rect, { x, y, w, h: 0.42, fill: { color: cols[j] }, line: { color: "FFFFFF", width: 1.5 }, objectName: oname("bar") });
      if (w > 0.32) txt(s, String(v), { x, y, w, h: 0.42, fontSize: 10, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
      x += w;
    });
  });
  [["정상", 0], ["약한 누설", 1], ["심한 누설", 2]].forEach(([lab, j], i) => {
    const x = 9.3 + i * 1.12;
    s.addShape(SH.rect, { x, y: 4.1, w: 0.18, h: 0.18, fill: { color: cols[j] }, line: { color: cols[j], width: 0 }, objectName: oname("key") });
    txt(s, lab, { x: x + 0.24, y: 4.04, w: 0.85, h: 0.3, fontSize: 10, color: C.accent5 });
  });
  const rules = [
    ["그룹", `연속해서 냉각기·밸브·펌프·축압기 설정이 같은 운전 묶음 ${SP.n_groups}개. 안정 플래그로는 자르지 않음`],
    ["더 엄격한 배정 단위", `같은 설정이면 떨어져 있어도 같은 분할로 (설정 단위 ${SP.n_units}개)`],
    ["장시간 워밍업 3단위", "200회 이상 이어진 정상 구간은 하나가 test를 지배하므로 train에 고정"],
    ["배정 방법", "펌프 등급별 60/20/20 (단위 수 기준), seed 2026으로 20,000회 무작위 배정 중 부품 수준 균형이 가장 좋은 것"],
    ["확인 결과", `그룹 중복 ${SP.group_overlap} · 설정 중복 ${SP.setting_overlap} · 세 분할 모두 냉각기 3·밸브 4·축압기 4 수준 포함`],
  ];
  rules.forEach((r, i) => {
    const y = 3.55 + i * 0.66;
    txt(s, r[0], { x: M, y, w: 2.1, h: 0.55, fontSize: 13, bold: true, color: C.accent4 });
    txt(s, r[1], { x: M + 2.15, y, w: 5.2, h: 0.6, fontSize: 12 });
  });
  card(s, 8.25, 4.95, 4.48, 1.9, "E6F1F2");
  txt(s, [
    { text: "의미  ", options: { bold: true, color: C.accent4 } },
    { text: "test는 '같은 시험 장비의 다른 운전 구간·다른 부품 조합'에 대한 일반화를 잰다. 무작위 운전 분할보다 어렵고 현실에 가깝지만, 새 장비·새 공장에 대한 검증은 아니다.", options: {} },
  ], { x: 8.45, y: 5.07, w: 4.1, h: 1.7, fontSize: 12 });
}

module.exports = { pres, D, THEME, HEX, C, SH, M, CW, W, content, img, txt, card, arrow, bullets, table, TH, TD, f1, pm, n1, oname, OUT };
if (require.main === module) {
  require("./build_deck_part2.js");
}
