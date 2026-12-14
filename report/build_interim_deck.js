// Build the interim presentation deck (중간발표) from report/보고서_재작성.md (revised 2026-11-27).
//
//   NODE_PATH=report/node_modules node report/build_interim_deck.js      (run from the project root)
//
// Writes report/archive/중간발표_유압펌프_내부누설진단.pptx (an earlier version) and never touches the other decks.
// The 19 slides follow the report's 7-part outline. Every number on a slide is copied from the report or from
// results/final/criteria_test.json; checkNumbers() stops the build if that JSON no longer says what the slides say.
// The team name and members were not known when this was written: fill in TEAM and rebuild.
"use strict";
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const imageSize = require("image-size");
const { applyTheme } = require("./apply_theme.js");

const TEAM = { name: "[팀 이름]", members: "[팀원 이름]" };

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(__dirname, "archive", "중간발표_유압펌프_내부누설진단.pptx");
const FIG = (f) => path.join(ROOT, "figures", f);
const DOC = (f) => path.join(ROOT, "figures", "doc", f);
const ASSET = (f) => path.join(__dirname, "assets", f);

// ---------------------------------------------------------------- numbers that come from criteria_test.json
function checkNumbers() {
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, "results", "final", "criteria_test.json"), "utf8"));
  const m = j.main, rf = j.reference.RF_PF, lr = j.reference.LR_PF;
  const c = j.criteria;
  const expect = [
    ["criteria 0.99 / 0.95 / 0.95 x3", c.leak_recall === 0.99 && c.leak_precision === 0.95 && c.f1_normal === 0.95 && c.f1_weak === 0.95 && c.f1_severe === 0.95],
    ["rule: every seed meets every criterion", j.rule === "every seed meets every criterion"],
    ["test 317 = 112 + 102 + 103", j.n_test.total === 317 && j.n_test.normal === 112 && j.n_test.weak === 102 && j.n_test.severe === 103],
    ["CNN_PF: 5 seeds, meets all", m.model === "CNN_PF" && m.n_runs === 5 && m.meets_all === true],
    ["CNN_PF: every metric 1.000 in every seed", ["leak_recall", "leak_precision", "f1_normal", "f1_weak", "f1_severe", "macro_f1"].every((k) => m[k].min === 1)],
    ["CNN_PF: 0 missed / 0 false alarms / 0 confusions", m.missed_leaks.max === 0 && m.false_alarms.max === 0 && m.severity_confusions.max === 0],
    ["RF_PF: 5 seeds, macro-F1 0.991, missed 0, false alarms 1.0, meets all", rf.n_runs === 5 && rf.macro_f1.mean.toFixed(3) === "0.991" && rf.missed_leaks.mean === 0 && rf.false_alarms.mean === 1 && rf.meets_all === true],
    ["LR_PF: 1 run, macro-F1 0.991, missed 1, false alarms 1, meets all", lr.n_runs === 1 && lr.macro_f1.mean.toFixed(3) === "0.991" && lr.missed_leaks.mean === 1 && lr.false_alarms.mean === 1 && lr.meets_all === true],
  ];
  const bad = expect.filter(([, ok]) => !ok).map(([what]) => what);
  if (bad.length) throw new Error("results/final/criteria_test.json no longer matches the slides: " + bad.join("; "));
}

// ---------------------------------------------------------------- theme and frame
const THEME = {
  name: "Hydraulic Interim",
  headFontFace: "Apple SD Gothic Neo",
  bodyFontFace: "Apple SD Gothic Neo",
  colors: {
    dk1: "1E2226", lt1: "FFFFFF", dk2: "14313D", lt2: "F0EFEC",
    // accent1-5 are the report figures' colors: pressure blue, flow orange, green, criteria red, amber
    accent1: "2A78D6", accent2: "EB6834", accent3: "1BAF7A", accent4: "C8382B", accent5: "EDA100",
    accent6: "5F5E5A", hlink: "2A78D6", folHlink: "6250D6",
  },
};
const FONT = THEME.bodyFontFace;
const TINT = { blue: "E7F1FB", orange: "F9ECE7", green: "E5F4E4", gray: "F0EFEC", amber: "F9EEDA", red: "FBEBEB", line: "D9D8D2",
  train: "E1E0D9", val: "CDE2FB", test: "FBD9CA" };
const INK = { blue: "1F5FAE", orange: "B5481F", green: "137A55", red: "B22F23", amber: "8A5A00", faint: "8A8984", onDark: "A9BCC6", flag: "F2B84B" };
const SDG9 = "FD6925"; // the SDG 9 icon's own orange

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.title = "압력·유량 시계열을 이용한 유압 펌프 내부 누설 진단 (중간발표)";
pres.subject = "경희대학교 인공지능 팀 프로젝트 중간발표";
pres.author = "인공지능 팀 프로젝트";
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const SH = pres.ShapeType;

const W = 13.333, MX = 0.6, CW = W - 2 * MX; // content width 12.133
const TOP = 1.66, BOT = 6.95;                 // body area of a content slide
const SECTIONS = ["", "문제 정의", "문제 해결 방법", "주제 설명", "데이터셋", "딥러닝 모델", "실험", "결론 및 향후 개선 방향"];

// Seven numbered dots at the top right of every content slide: the report's outline, current part filled.
function outlineDots(current) {
  const d = 0.3, gap = 0.1, x0 = W - MX - (7 * d + 6 * gap);
  return SECTIONS.slice(1).map((name, i) => {
    const on = i + 1 === current;
    return { text: { text: String(i + 1), options: {
      shape: SH.ellipse, x: x0 + i * (d + gap), y: 0.36, w: d, h: d, objectName: `outline ${i + 1} ${name}`,
      fill: { color: on ? C.text2 : TINT.gray }, line: { color: on ? C.text2 : TINT.line, width: 0.75 },
      fontFace: FONT, fontSize: 11, bold: on, color: on ? "FFFFFF" : INK.faint, align: "center", valign: "middle", margin: 0 } } };
  });
}

pres.defineSlideMaster({
  title: "COVER",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 1.3, w: 11.4, h: 2.4, fontFace: FONT, lang: "ko-KR",
      fontSize: 44, bold: true, color: C.background1, align: "left", valign: "bottom", margin: 0, lineSpacingMultiple: 1.05 }, text: "" } },
  ],
});
for (let s = 1; s <= 7; s++) {
  pres.defineSlideMaster({
    title: `SEC${s}`,
    background: { color: C.background1 },
    slideNumber: { x: W - MX - 0.7, y: 7.03, w: 0.7, h: 0.3, fontFace: FONT, fontSize: 11, color: INK.faint, align: "right" },
    objects: [
      ...outlineDots(s),
      { placeholder: { options: { name: "title", type: "title", x: MX, y: 0.72, w: CW, h: 0.8, fontFace: FONT, lang: "ko-KR",
        fontSize: 36, bold: true, color: C.text1, align: "left", valign: "middle", margin: 0 }, text: "" } },
    ],
  });
}

// ---------------------------------------------------------------- Korean line breaking
// Keynote breaks Hangul between any two syllables ("떨어/진") and ignores eaLnBrk, so the builder breaks lines itself,
// at spaces only, and puts a soft break (<a:br/>) there. Widths are Apple SD Gothic Neo advance widths in 1/1000 em,
// measured with Pillow from /System/Library/Fonts/AppleSDGothicNeo.ttc (Regular = face 0, Bold = face 6); every Hangul
// syllable is 865. Lines are filled to FILL of the box so a slightly wider substitute font (PowerPoint on Windows) still fits.
const ASCII_R = [263,258,331,512,505,827,625,203,317,317,371,543,226,432,226,338,630,357,533,536,555,499,554,490,575,554,284,284,577,523,576,451,883,605,586,570,650,550,516,633,668,259,422,584,505,796,666,684,553,685,578,504,544,653,600,853,597,556,542,341,338,341,459,336,504,472,545,450,545,500,323,506,536,227,227,478,227,803,536,534,545,542,346,415,350,530,492,728,477,482,451,364,282,364,533];
const ASCII_B = [263,279,383,530,521,878,661,209,341,341,384,513,251,376,251,358,646,375,535,536,587,513,577,515,594,577,274,274,487,534,487,435,902,650,621,586,680,574,543,659,699,292,449,632,527,843,696,714,596,714,619,532,571,681,642,905,646,598,568,359,358,359,473,351,504,506,577,469,577,531,353,537,567,257,257,523,257,844,567,565,577,576,377,445,377,561,532,770,523,524,479,377,286,377,648];
const OTHER = "°±·×÷ü—…←→↔−①②③④≥ ";
const OTHER_R = [299, 564, 303, 564, 564, 530, 812, 865, 705, 705, 744, 865, 865, 865, 865, 865, 564, 263];
const OTHER_B = [337, 564, 303, 564, 564, 540, 812, 865, 865, 865, 865, 865, 865, 865, 865, 865, 564, 263];
const FILL = 0.92, LS = 1.1, NB = " ";
function em(ch, bold) {
  const c = ch.codePointAt(0);
  if (c >= 0xac00 && c <= 0xd7a3) return 0.865;
  if (c >= 32 && c < 127) return (bold ? ASCII_B : ASCII_R)[c - 32] / 1000;
  const k = OTHER.indexOf(ch);
  return k >= 0 ? (bold ? OTHER_B : OTHER_R)[k] / 1000 : 1;
}
const widthIn = (s, pt, bold) => ([...s].reduce((a, ch) => a + em(ch, bold), 0) * pt) / 72;
// Keep a number with its unit (0.8 bar, 10 Hz) and a label with its number (seed 5, C4 64×600) on one line.
function keepTogether(s) {
  return s
    .replace(/(\d) (bar\)?|Hz|L\/min|°C|epoch|바이트|이상)/g, `$1${NB}$2`)
    .replace(/(^|[\s(·→])(seed|약|열|행|ID|C\d|S\d|GAP|FC|결합) (\d)/g, `$1$2${NB}$3`)
    .replace(/\(j − 1\)/g, `(j${NB}−${NB}1)`)
    .replace(/\) ([=÷]) /g, `)${NB}$1${NB}`)
    .replace(/ ([=÷]) /g, ` $1${NB}`);
}
// A string, an array of lines, or pptxgenjs runs -> runs (fresh option objects; pptxgenjs mutates them).
function toRuns(text) {
  if (typeof text === "string") return [{ text, options: {} }];
  return text.map((r, k) => typeof r === "string"
    ? { text: r, options: k < text.length - 1 ? { breakLine: true } : {} }
    : { text: r.text, options: Object.assign({}, r.options) });
}
// Break runs at spaces so no line is wider than maxW inches. Returns new runs with softBreakBefore where a line ends.
function wrapRuns(runs, maxW, base) {
  const out = [];
  let lineW = 0, indent = 0, newPara = true;
  for (const r of runs) {
    const o = Object.assign({}, r.options);
    const endPara = !!o.breakLine;
    delete o.breakLine;
    if (newPara) { indent = o.bullet ? (o.bullet.indent || 27) / 72 : 0; newPara = false; }
    const pt = o.fontSize || base.fontSize || 14, bold = o.bold ?? base.bold ?? false;
    const limit = (maxW - indent) * FILL;
    let seg = "", soft = false;
    const push = () => {
      const opts = Object.assign({}, o);
      if (soft) { opts.softBreakBefore = true; delete opts.bullet; }
      out.push({ text: seg, options: opts });
      seg = ""; soft = false;
    };
    for (const t of keepTogether(String(r.text)).split(/( +)/)) {
      if (!t) continue;
      const w = widthIn(t, pt, bold);
      if (/^ +$/.test(t)) { if (lineW > 0) { seg += t; lineW += w; } continue; }
      if (lineW > 0 && lineW + w > limit) {
        seg = seg.replace(/ +$/, "");
        if (seg) push();
        soft = true; lineW = 0;
      }
      seg += t; lineW += w;
    }
    if (seg || !out.length) push();
    if (endPara) { out[out.length - 1].options.breakLine = true; lineW = 0; newPara = true; }
  }
  return out;
}
// Height in inches of wrapped runs: 1.2 x font size per line times the line spacing, plus paragraph spacing.
function textHeight(runs, base, ls) {
  let h = 0, linePt = 0, after = 0;
  runs.forEach((r, i) => {
    const o = r.options, pt = o.fontSize || base.fontSize || 14;
    if (o.softBreakBefore) { h += (linePt * 1.2 * ls) / 72; linePt = 0; }
    linePt = Math.max(linePt, pt);
    after = Math.max(after, o.paraSpaceAfter || 0);
    const last = i === runs.length - 1;
    if (o.breakLine || last) { h += (linePt * 1.2 * ls) / 72 + (last ? 0 : after / 72); linePt = 0; after = 0; }
  });
  return h;
}
let slideNo = 1;
const short = (runs) => runs.map((r) => r.text).join("").slice(0, 28);

// ---------------------------------------------------------------- helpers
// Text box. Margins are 0 so text lines up with the shapes around it; positions carry the padding.
// Warns when the wrapped text is taller than its box, which is the overflow check before rendering.
function T(slide, text, o) {
  const opts = Object.assign({ fontFace: FONT, lang: "ko-KR", isTextBox: true, color: C.text1, fontSize: 14,
    valign: "top", margin: 0, lineSpacingMultiple: LS }, o);
  const runs = wrapRuns(toRuns(text), opts.w, { fontSize: opts.fontSize, bold: opts.bold });
  const need = textHeight(runs, { fontSize: opts.fontSize }, opts.lineSpacingMultiple);
  if (need > opts.h + 0.03) console.warn(`  overflow on slide ${slideNo}: "${short(runs)}" needs ${need.toFixed(2)} in, box is ${opts.h.toFixed(2)} in`);
  slide.addText(runs, opts);
  return need;
}
// Paragraphs: each item is a string, [text, opts], or [[text, opts], [text, opts]] for several runs in one paragraph.
// Paragraph-level options (spacing, alignment, bullet) given on any run of a paragraph move to its first run, because the
// paragraph's <a:pPr> is the one written with the first run (fixParagraphs drops the rest).
const PARA_KEYS = ["paraSpaceAfter", "paraSpaceBefore", "align", "bullet", "lineSpacingMultiple", "indentLevel"];
function P(...items) {
  const runs = [];
  items.forEach((it, i) => {
    const group = (typeof it === "string" ? [[it, {}]] : Array.isArray(it[0]) ? it : [it]).map(([t, o]) => [t, Object.assign({}, o)]);
    for (const [, o] of group.slice(1)) for (const k of PARA_KEYS) if (k in o) { if (!(k in group[0][1])) group[0][1][k] = o[k]; delete o[k]; }
    group.forEach(([t, o], k) => runs.push({ text: t, options: Object.assign(o, k === group.length - 1 && i < items.length - 1 ? { breakLine: true } : {}) }));
  });
  return runs;
}
function box(slide, x, y, w, h, fill, o = {}) {
  slide.addShape(SH.roundRect, { x, y, w, h, rectRadius: 0.08, fill: { color: fill },
    line: { color: o.border || fill, width: o.border ? 1.25 : 0.75 }, objectName: o.name });
}
// Rounded card with a bold title line and body paragraphs. h = null sizes the card to its text. Returns the card height.
function card(slide, x, y, w, h, fill, title, body, o = {}) {
  const pad = o.pad ?? 0.15;
  const items = [];
  if (title) items.push([title, { bold: true, color: o.titleColor || C.text1, fontSize: o.titleSize || 15, paraSpaceAfter: 4 }]);
  (Array.isArray(body) ? body : [body]).forEach((b) => items.push(typeof b === "string" ? [b, { fontSize: o.bodySize || 14, color: o.bodyColor || C.text1, paraSpaceAfter: o.gap ?? 3 }] : b));
  const runs = P(...items);
  if (h == null) h = textHeight(wrapRuns(toRuns(runs), w - 2 * pad, { fontSize: 14 }), { fontSize: 14 }, LS) + 1.7 * pad + 0.06;
  box(slide, x, y, w, h, fill, o);
  T(slide, runs, { x: x + pad, y: y + pad * 0.85, w: w - 2 * pad, h: h - 1.7 * pad, valign: o.valign || "top" });
  return h;
}
function caption(slide, text, x, y, w, h, o = {}) {
  T(slide, text, Object.assign({ x, y, w, h, fontSize: 10.5, color: C.accent6, lineSpacingMultiple: 1.05 }, o));
}
function dims(file) { const d = imageSize(file); return { w: d.width, h: d.height }; }
// Picture at its own aspect ratio: give w or h, pass null for the other.
function img(slide, file, x, y, w, h, alt) {
  const d = dims(file);
  if (h == null) h = (w * d.h) / d.w;
  if (w == null) w = (h * d.w) / d.h;
  slide.addImage({ path: file, x, y, w, h, altText: alt });
  return { x, y, w, h };
}
// Part of a picture: show pixel box [x0, y0, x1, y1] of the file at (x, y), w inches wide.
function imgCrop(slide, file, pxBox, x, y, w, alt) {
  const d = dims(file);
  const [x0, y0, x1, y1] = pxBox, s = w / (x1 - x0);
  slide.addImage({ path: file, x, y, w: d.w * s, h: d.h * s, altText: alt,
    sizing: { type: "crop", x: x0 * s, y: y0 * s, w: (x1 - x0) * s, h: (y1 - y0) * s } });
  return { x, y, w, h: (y1 - y0) * s, s, x0, y0 };
}
// Outline around pixel box [x0, y0, x1, y1] of a picture placed with imgCrop.
function mark(slide, f, pxBox, color, name, dash) {
  const [x0, y0, x1, y1] = pxBox;
  slide.addShape(SH.roundRect, { x: f.x + (x0 - f.x0) * f.s, y: f.y + (y0 - f.y0) * f.s, w: (x1 - x0) * f.s, h: (y1 - y0) * f.s,
    rectRadius: 0.04, line: { color, width: 2.5, dashType: dash ? "dash" : "solid" }, objectName: name });
}
// Table: rows[0] is the header unless o.header === false. A cell is a string, an array of lines, or { text, options }.
// Each row is at least as tall as its wrapped text needs (o.rowH is the minimum). Returns the table height in inches.
function table(slide, rows, o) {
  const fs = o.fontSize || 14, mg = o.margin || [0.05, 0.09, 0.05, 0.09]; // top, right, bottom, left
  const heights = [];
  const data = rows.map((r, ri) => {
    let need = 0;
    const cells = r.map((c, ci) => {
      const isHead = ri === 0 && o.header !== false;
      let text = c, extra = {};
      if (c && typeof c === "object" && !Array.isArray(c)) { text = c.text; extra = c.options || {}; }
      const base = isHead
        ? { bold: true, color: "FFFFFF", fill: { color: C.text2 }, fontSize: o.headSize || fs }
        : { color: C.text1, fill: { color: "FFFFFF" }, fontSize: fs };
      const opts = Object.assign({ fontFace: FONT, lang: "ko-KR" }, base, (!isHead && o.colOpts && o.colOpts[ci]) || {}, extra);
      const runs = wrapRuns(toRuns(text), o.colW[ci] - mg[1] - mg[3], { fontSize: opts.fontSize, bold: opts.bold });
      need = Math.max(need, textHeight(runs, { fontSize: opts.fontSize }, 1) + mg[0] + mg[2] + 0.04);
      return { text: runs, options: opts };
    });
    const min = Array.isArray(o.rowH) ? o.rowH[ri] : o.rowH || 0;
    heights.push(Math.max(need, min));
    return cells;
  });
  slide.addTable(data, { x: o.x, y: o.y, w: o.w, colW: o.colW, rowH: heights, fontFace: FONT, fontSize: fs, color: C.text1,
    valign: "middle", margin: mg, border: { type: "solid", pt: 0.75, color: TINT.line }, autoPage: false });
  const total = heights.reduce((a, b) => a + b, 0);
  if (o.maxBottom && o.y + total > o.maxBottom + 0.02) console.warn(`  table overflow on slide ${slideNo}: ends at ${(o.y + total).toFixed(2)} in, limit ${o.maxBottom.toFixed(2)} in`);
  return total;
}
let section = 0;
function contentSlide(sec, kicker, title, notes) {
  const name = `${sec} ${SECTIONS[sec]}`;
  if (sec !== section) { pres.addSection({ title: name }); section = sec; }
  const s = pres.addSlide({ masterName: `SEC${sec}`, sectionTitle: name });
  slideNo += 1;
  T(s, kicker, { x: MX, y: 0.34, w: 8.6, h: 0.34, fontSize: 14, bold: true, color: C.accent6, valign: "middle", objectName: "kicker" });
  s.addText(title, { placeholder: "title" });
  s.addNotes(notes);
  return s;
}

// ================================================================ 1. cover
function slideCover() {
  pres.addSection({ title: "표지" });
  const s = pres.addSlide({ masterName: "COVER", sectionTitle: "표지" });
  s.addText(P("압력·유량 시계열을 이용한", "유압 펌프 내부 누설 진단"), { placeholder: "title" });
  const field = (label, value, y) => {
    const blank = value.startsWith("[");
    T(s, label, { x: 0.8, y, w: 1.3, h: 0.56, fontSize: 16, color: INK.onDark, valign: "middle" });
    if (blank) s.addShape(SH.roundRect, { x: 2.1, y, w: 4.6, h: 0.56, rectRadius: 0.06, line: { color: INK.flag, width: 1.25, dashType: "dash" }, objectName: `${label} 입력 칸` });
    T(s, blank ? `${value}  ← 입력 필요` : value, { x: blank ? 2.28 : 2.1, y, w: 8.5, h: 0.56, fontSize: 22, bold: true, color: blank ? INK.flag : C.background1, valign: "middle" });
  };
  field("팀 이름", TEAM.name, 4.25);
  field("팀원", TEAM.members, 4.98);
  T(s, "SDG 9", { shape: SH.roundRect, rectRadius: 0.08, x: 0.8, y: 6.05, w: 1.5, h: 0.56, fill: { color: SDG9 }, line: { color: SDG9, width: 0.75 },
    fontSize: 20, bold: true, color: "FFFFFF", align: "center", valign: "middle", objectName: "SDG 9" });
  s.addNotes(
    "안녕하세요. 저희 주제는 '압력·유량 시계열을 이용한 유압 펌프 내부 누설 진단'입니다. " +
    "이 주제는 UN 지속가능발전목표 SDG 9, 그중 세부목표 9.4와 이어집니다. " +
    "발표는 보고서와 같은 순서로 진행합니다. 1 문제 정의, 2 문제 해결 방법, 3 주제 설명, 4 데이터셋, 5 딥러닝 모델, 6 실험, 7 결론 및 향후 개선 방향입니다. " +
    "오른쪽 위의 번호 7개가 지금 어느 부분인지 보여 줍니다.");
}

// ================================================================ 2. 문제 정의
function slideProblem() {
  const s = contentSlide(1, "1  문제 정의", "누설을 모른 채 정비하면 자원이 낭비된다",
    "공장 설비는 쓰는 동안 조금씩 닳습니다. 정비 방식은 크게 세 가지입니다. " +
    "고장 후 정비는 설비가 멈춘 뒤 수리해서, 성능이 떨어진 채 오래 운전하고 생산이 갑자기 멈출 수 있습니다. " +
    "주기 정비는 정해진 시간마다 분해·교체해서, 아직 쓸 수 있는 부품을 버리고 필요 없는 정지가 생깁니다. " +
    "상태 기반 정비는 센서로 본 상태가 나빠졌을 때만 손을 대므로 두 문제를 줄입니다. 단, 센서 기록으로 상태를 정확히 진단해야 합니다. 그림의 수치는 설명용이며 측정값이 아닙니다.\n\n" +
    "이 문제는 SDG 9(회복력 있는 기반시설을 만들고, 포용적이고 지속가능한 산업화를 촉진하며, 혁신을 장려한다)의 세부목표 9.4와 이어집니다. " +
    "9.4는 2030년까지 기반시설을 개선하고 산업을 개조(retrofit)해, 자원 이용 효율을 높이는 목표입니다.\n\n" +
    "저희가 다루는 것은 유압 펌프의 내부 누설입니다. 펌프 안쪽 부품이 닳으면 기름이 펌프 안의 틈새로 새는데, 밖으로 새지 않아 눈으로 볼 수 없습니다. " +
    "기어 펌프 연구(Szwemin & Fiebig, 2021)는 이 틈새 누설 때문에 체적 효율이 떨어진다고 보고했습니다. " +
    "그래서 문제는 '내부 누설을 겉으로 볼 수 없어, 언제 점검해야 할지 판단하기 어렵다'이고, " +
    "목표는 '압력·유량 센서의 60초 기록으로 펌프 상태를 정상·약한 누설·심한 누설 중 하나로 진단해, 필요할 때만 점검하게 하는 것'입니다.");
  const LW = 7.0;
  const f = img(s, DOC("r2_maintenance.png"), MX, TOP, LW, null, "정비 방식 세 가지: 설비 상태가 시간에 따라 나빠지는 곡선 위에 주기 정비, 상태 기반 정비, 고장 후 정비의 시점을 표시한 개념도");
  caption(s, "그림. 정비 방식 세 가지의 개념도(직접 작성). 수치는 설명용이며 측정값이 아니다.", MX, f.y + f.h + 0.05, LW, 0.3);
  const cy = 5.45, cw = (LW - 0.3) / 3;
  [["고장 후 정비", "멈춘 뒤 수리. 성능이 떨어진 채 운전하고 생산이 멈춘다", TINT.gray, C.text1],
   ["주기 정비", "정해진 시간마다 교체. 멀쩡한 부품을 버리고 불필요하게 멈춘다", TINT.gray, C.text1],
   ["상태 기반 정비", "상태가 나빠질 때 점검. 두 문제를 줄이지만 진단이 정확해야 한다", TINT.green, INK.green]]
    .forEach(([t, b, fill, tc], i) => card(s, MX + i * (cw + 0.15), cy, cw, BOT - cy, fill, t, b, { titleColor: tc, name: t }));

  const RX = MX + LW + 0.35, RW = W - MX - RX;
  box(s, RX, TOP, RW, 2.0, TINT.gray, { name: "SDG 9.4" });
  img(s, ASSET("web_images/sdg09_icon.png"), RX + 0.15, TOP + 0.13, 0.95, 0.95, "SDG 9 아이콘");
  T(s, P(["SDG 9 · 세부목표 9.4", { bold: true, fontSize: 17, paraSpaceAfter: 3 }], ["산업을 개조(retrofit)해 자원 이용 효율을 높인다", { fontSize: 14 }]),
    { x: RX + 1.25, y: TOP + 0.13, w: RW - 1.4, h: 0.95, valign: "middle" });
  caption(s, "아이콘: UN SDG 웹사이트, UN 사용 지침에 따른 정보 제공 목적. The content of this publication has not been approved by the United Nations and does not reflect the views of the United Nations or its officials or Member States.",
    RX + 0.15, TOP + 1.17, RW - 0.3, 0.76, { fontSize: 10 });
  card(s, RX, TOP + 2.13, RW, 1.63, TINT.red, "문제", [
    "유압 펌프의 내부 누설을 겉으로 볼 수 없어, 언제 점검해야 할지 판단하기 어렵다",
    ["내부 누설: 부품이 닳아 기름이 펌프 안 틈새로 새는 것", { fontSize: 12, color: C.accent6 }]], { titleColor: INK.red, name: "문제" });
  card(s, RX, TOP + 3.89, RW, BOT - (TOP + 3.89), TINT.green, "목표",
    "압력·유량 센서의 60초 기록으로 펌프 상태를 정상·약한 누설·심한 누설 중 하나로 진단해, 필요할 때만 점검하게 한다", { titleColor: INK.green, name: "목표" });
}

// ================================================================ 3. 문제 해결 방법
function slideMethod() {
  const s = contentSlide(2, "2  문제 해결을 위한 방법", "센서로 진단하고 미탐·오경보로 평가한다",
    "해결 방법은 센서 기록으로 펌프 상태를 판단하는 딥러닝 진단 모델입니다. 펌프가 60초 동안 운전하는 사이 압력 센서와 유량 센서가 값을 기록하고, " +
    "딥러닝 모델이 그 기록을 받아 정상·약한 누설·심한 누설 중 하나를 고르고, 담당자가 그 판단을 보고 점검할지 정합니다. " +
    "새 기계를 들이지 않고 센서와 소프트웨어만 더하므로 9.4의 개조(retrofit)에 해당합니다.\n\n" +
    "이 방법이 쓸모 있으려면 진단이 맞아야 합니다. '누설 있음'을 양성으로 두면 진단 결과는 네 칸으로 나뉩니다. " +
    "누설을 정상으로 놓치는 미탐(FN)은 효율이 떨어진 펌프를 계속 돌게 하고 더 큰 고장으로 이어질 수 있습니다. " +
    "정상을 누설로 판단하는 오경보(FP)는 멀쩡한 설비를 멈추고 분해하게 하고, 잦으면 담당자가 경보를 믿지 않게 됩니다. " +
    "그래서 재현율(recall)로 미탐을, 정밀도(precision)로 오경보를 잽니다. 예를 들어 누설 운전 100회 중 95회를 잡고 5회를 놓치면 재현율은 0.95입니다. " +
    "세 등급이라서 약한 누설과 심한 누설을 바꿔 말하는 등급 혼동도 따로 셉니다.");
  const bw = (CW - 2 * 0.5) / 3, bh = 1.05;
  ["60초 운전 동안 압력 센서와 유량 센서가 값을 기록한다",
   "딥러닝 모델이 기록을 받아 정상·약한 누설·심한 누설 중 하나를 고른다",
   "담당자가 모델의 판단을 보고 점검할지 정한다"].forEach((t, i) => {
    const x = MX + i * (bw + 0.5);
    box(s, x, TOP, bw, bh, TINT.gray, { name: `단계 ${i + 1}` });
    T(s, String(i + 1), { shape: SH.ellipse, x: x + 0.16, y: TOP + (bh - 0.46) / 2, w: 0.46, h: 0.46, fill: { color: C.text2 }, line: { color: C.text2, width: 0.75 },
      fontSize: 16, bold: true, color: "FFFFFF", align: "center", valign: "middle" });
    T(s, t, { x: x + 0.76, y: TOP + 0.1, w: bw - 0.88, h: bh - 0.2, fontSize: 14, valign: "middle" });
    if (i < 2) s.addShape(SH.rightArrow, { x: x + bw + 0.11, y: TOP + bh / 2 - 0.14, w: 0.28, h: 0.28, fill: { color: INK.faint }, line: { color: INK.faint, width: 0.5 }, objectName: "화살표" });
  });
  T(s, "새 기계를 들이지 않고 설비에 달린 센서와 소프트웨어만 더한다  →  SDG 9.4의 개조(retrofit)", { x: MX, y: TOP + bh + 0.12, w: CW, h: 0.34, fontSize: 14, color: C.accent6 });

  const qy = 3.32;
  const q = img(s, DOC("r2_quadrant.png"), MX, qy, 5.05, null, "진단 결과의 네 경우: 행은 실제 상태(누설 있음, 정상), 열은 모델의 판단. TP 참 양성, FN 미탐, FP 오경보, TN 참 음성");
  caption(s, "그림. 진단 결과의 네 경우(직접 작성). 행: 실제 상태, 열: 모델의 판단.", MX, q.y + q.h + 0.04, 5.05, 0.26);
  const tx = MX + 5.05 + 0.35;
  const th = table(s, [
    ["지표", "계산", "무엇을 보나"],
    [["재현율", "(recall)"], "TP ÷ (TP + FN)", "실제 누설 중 잡은 비율. 미탐이 적을수록 높다"],
    [["정밀도", "(precision)"], "TP ÷ (TP + FP)", "누설이라 한 것 중 진짜 비율. 오경보가 적을수록 높다"],
    ["F1", "정밀도와 재현율의 조화평균", "두 값을 함께 본 값"],
    ["macro-F1", "세 등급 F1의 단순 평균", "수가 적은 누설 등급도 정상과 같은 무게로 본다"],
  ], { x: tx, y: qy, w: W - MX - tx, colW: [1.55, 1.95, W - MX - tx - 3.5], rowH: 0.42, colOpts: { 0: { bold: true } }, maxBottom: 6.3 });
  T(s, "예: 누설 운전 100회 중 95회를 잡고 5회를 놓치면 recall = 0.95. 세 등급이라서 약한 누설과 심한 누설을 바꿔 말하는 '등급 혼동'도 따로 센다.",
    { x: tx, y: qy + th + 0.14, w: W - MX - tx, h: BOT - (qy + th + 0.14), fontSize: 12.5, color: C.accent6 });
}

// ================================================================ 4. 배경지식
function slideBackground() {
  const s = contentSlide(3, "3  주제 설명 · 3.1 배경지식", "내부 누설은 내보내는 유량을 줄인다",
    "배경지식입니다. 유압 시스템은 기름에 압력을 걸어 큰 힘을 전달하는 장치입니다. 유압 펌프는 모터의 회전을 기름의 흐름으로 바꿉니다. " +
    "대표적인 기어 펌프는 두 기어가 맞물려 돌면서 흡입구(저압) 쪽 기름을 토출구(고압) 쪽으로 보냅니다.\n\n" +
    "누설은 기름이 원래 가야 할 길이 아닌 곳으로 새는 것입니다. 펌프 밖으로 새는 외부 누설은 기름 자국으로 보이지만, " +
    "내부 누설은 고압 쪽 기름이 펌프 안의 틈새를 지나 저압 쪽으로 되돌아가는 것이라 보이지 않습니다. 부품이 닳아 틈새가 커지면 내부 누설이 늘어납니다. " +
    "왼쪽 그림의 파란 화살표가 기어 펌프 안의 누설 경로입니다.\n\n" +
    "되돌아간 기름만큼 밖으로 내보내는 유량이 줄어듭니다. 유량은 일정 시간 동안 흐른 기름의 부피(L/min)이고, 체적 효율은 실제 유량을 이론 유량으로 나눈 값입니다. " +
    "예를 들어 이론 유량 10 L/min에서 누설이 0.3 L/min이면 실제 유량은 9.7 L/min, 체적 효율은 97%입니다. " +
    "이 데이터의 압력 센서 PS1은 압력(bar)을 0.01초마다, 유량 센서 FS1은 유량(L/min)을 0.1초마다 잽니다.");
  const g = img(s, ASSET("paper_figures/szwemin2021_fig12.png"), MX, TOP, null, 3.95, "외접 기어 펌프 안의 누설 흐름을 파란 화살표로 표시한 3D 그림(Qr, Qa, Qb, Qm)");
  caption(s, "그림. 외접 기어 펌프 안의 누설 흐름(파란 화살표). Qr: 기어 끝과 몸체 사이 틈, Qa: 기어 옆면 틈, Qb: 베어링 쪽, Qm: 기어가 맞물리는 부분. 출처: Szwemin & Fiebig (2021), Energies 14(15), 4468, Fig. 12, CC BY 4.0.",
    MX, g.y + g.h + 0.06, g.w, BOT - (g.y + g.h + 0.06), { fontSize: 10 });
  const RX = MX + g.w + 0.35, RW = W - MX - RX;
  const lw = Math.min(RW, 8.4);
  const lc = imgCrop(s, DOC("doc_leak_concept.png"), [0, 100, 1280, 585], RX + (RW - lw) / 2, TOP, lw,
    "내부 누설 개념도: 기름 탱크에서 펌프를 거쳐 밸브·작동기로 가는 흐름 중 펌프 안에서 고압 쪽 기름이 저압 쪽으로 되돌아가 내보내는 유량이 준다");
  const cy = lc.y + lc.h + 0.2, cw = (RW - 0.4) / 3;
  [["유량", "일정 시간 동안 흐른 기름의 부피. 단위 L/min은 1분에 흐른 리터"],
   ["체적 효율", "실제 유량 ÷ 이론 유량. 실제 유량 = 이론 유량 − 누설 유량"],
   ["예", "이론 유량 10 L/min, 누설 0.3 L/min이면 실제 유량 9.7 L/min, 체적 효율 97%"]]
    .forEach(([t, b], i) => card(s, RX + i * (cw + 0.2), cy, cw, BOT - cy, i === 2 ? TINT.blue : TINT.gray, t, b, { titleColor: i === 2 ? INK.blue : C.text1, name: t }));
}

// ================================================================ 5. 연구 질문
function slideQuestion() {
  const s = contentSlide(3, "3  주제 설명 · 3.2 연구 질문", "연구 질문과 판단 기준",
    "진단 모델이 현장에서 쓸모 있으려면 두 가지가 필요합니다. 누설을 놓치지 않고 정상 설비에 경보를 울리지 않아야 하고, " +
    "점검의 급한 정도를 정하려면 약한 누설과 심한 누설도 구분해야 합니다. 그래서 연구 질문은 " +
    "'압력·유량 시계열을 함께 입력한 1D CNN은 학습에 없던 설정 조합에서도 미탐·오경보를 거의 내지 않고 세 등급을 구분할 만큼 정확한가?'입니다. " +
    "설정 조합은 냉각기·밸브·펌프·축압기 네 부품의 상태 값 조합입니다. 가설은 '그렇다'입니다.\n\n" +
    "판단 기준은 누설 recall 0.99 이상, 누설 precision 0.95 이상, 정상·약한 누설·심한 누설 F1 각각 0.95 이상입니다. " +
    "미탐은 더 큰 고장으로 이어지므로 recall 기준을 가장 엄격하게 두었고, 오경보는 불필요한 정지와 점검으로 끝나 조금 느슨하게 두었습니다. " +
    "seed를 바꿔 5번 따로 학습한 모델이 모두 모든 기준을 넘어야 '충분히 정확하다'고 봅니다.\n\n" +
    "밝혀 둘 점이 있습니다. 처음 계획(11월 23일)의 연구 질문은 센서 비교였고, 실험을 마친 뒤(11월 26일) 진단 성능을 직접 묻도록 바꾸었습니다. " +
    "판단 기준도 이때 정했으므로, test 결과를 보기 전에 정한 기준이 아닙니다.");
  box(s, MX, TOP, CW, 1.12, C.text2, { name: "연구 질문" });
  T(s, "연구 질문", { x: MX + 0.25, y: TOP, w: 1.6, h: 1.12, fontSize: 16, bold: true, color: INK.flag, valign: "middle" });
  T(s, "압력·유량 시계열을 함께 입력한 1D CNN은 학습에 없던 설정 조합에서도 미탐·오경보를 거의 내지 않고 세 등급을 구분할 만큼 정확한가?",
    { x: MX + 1.95, y: TOP, w: CW - 2.2, h: 1.12, fontSize: 20, bold: true, color: "FFFFFF", valign: "middle" });
  const y0 = TOP + 1.12 + 0.22, LW = 5.3;
  T(s, P(["가설", { bold: true, fontSize: 15, color: C.text2, paraSpaceAfter: 2 }],
         ["그렇다. 압력+유량 1D CNN은 오른쪽 판단 기준을 모두 넘는다.", { paraSpaceAfter: 10 }],
         ["이렇게 예상한 이유", { bold: true, fontSize: 15, color: C.text2, paraSpaceAfter: 2 }],
         ["내부 누설은 내보내는 유량을 직접 줄이고, 압력 파형은 부하에 따른 운전 상태를 보여 준다. 두 신호를 함께 보면 누설의 단서를 운전 상태와 함께 읽을 수 있다.", { paraSpaceAfter: 10 }],
         ["판정 규칙", { bold: true, fontSize: 15, color: C.text2, paraSpaceAfter: 2 }],
         "seed(학습의 무작위 시작값)를 바꿔 5번 따로 학습한 모델이 모두 모든 기준을 넘으면 '충분히 정확하다'고 본다."),
    { x: MX, y: y0, w: LW, h: 5.95 - y0, fontSize: 14 });
  const tx = MX + LW + 0.35, tw = W - MX - tx;
  table(s, [
    ["지표", "기준", "재는 것", "기준을 이렇게 둔 이유"],
    ["누설 recall", "0.99 이상", "미탐", "미탐은 효율이 떨어진 펌프를 계속 돌게 한다. 그래서 가장 엄격하게 둔다"],
    ["누설 precision", "0.95 이상", "오경보", "피해(불필요한 정지·점검)가 미탐보다 작아 조금 느슨하게 둔다"],
    [["등급별 F1", "(정상·약한·심한)"], ["각각", "0.95 이상"], "등급 구분", "약한↔심한 누설 혼동은 미탐·오경보 지표로 잡히지 않는다"],
  ], { x: tx, y: y0, w: tw, colW: [1.7, 1.15, 1.05, tw - 3.9], rowH: 0.42, colOpts: { 0: { bold: true }, 1: { bold: true, color: C.accent4 } }, maxBottom: 5.95 });
  box(s, MX, 6.03, CW, BOT - 6.03, TINT.amber, { name: "기준을 정한 시점" });
  T(s, P([["기준을 정한 시점  ", { bold: true, color: INK.amber }],
          ["처음 계획(2026-11-23)의 연구 질문은 센서 비교였다. 실험을 마친 뒤(2026-11-26) 진단 성능을 직접 묻도록 질문을 바꾸고 판단 기준도 이때 정했다. 따라서 이 기준은 test 결과를 보기 전에 정한 것이 아니다.", {}]]),
    { x: MX + 0.2, y: 6.03, w: CW - 0.4, h: BOT - 6.03, fontSize: 14, valign: "middle" });
}

// ================================================================ 6. 데이터셋 개요
function slideDataset() {
  const s = contentSlide(4, "4  데이터셋 · 4.1 선정 이유와 확보 방법", "실제 시험 장치에서 잰 공개 데이터",
    "데이터는 UCI Machine Learning Repository의 공개 데이터셋 'Condition Monitoring of Hydraulic Systems'입니다. " +
    "실제 유압 시험 장치에서 펌프 누설 정도를 바꿔 가며 잰 60초 운전 2,205회의 기록이고, 운전 1회가 표본 1개입니다.\n\n" +
    "고른 이유는 네 가지입니다. 시뮬레이션이 아니라 실제 장치에서 잰 값이고 다른 부품 3개의 상태도 함께 바뀌어 여러 고장이 섞인 상황을 담고 있습니다. " +
    "연구자가 펌프 누설 정도를 정해 두고 재서 운전마다 0·1·2 정답이 있습니다. 펌프 쪽 압력과 유량을 같은 운전에서 함께 기록해 두 신호를 한 모델의 입력으로 묶을 수 있습니다. " +
    "공식 DOI와 CC BY 4.0 라이선스가 있어 누구나 같은 파일로 다시 실험할 수 있습니다.\n\n" +
    "확보는 세 단계입니다. UCI에서 공식 ZIP 파일(76,601,704 바이트)을 내려받고, 압축 파일의 CRC 검사를 통과하는지 확인하고 SHA-256 값을 기록했습니다(비교할 공식 값은 없습니다). " +
    "그다음 PS1.txt, FS1.txt, profile.txt를 하나의 배열 파일로 저장했습니다. 모두 src/prepare_data.py 한 번으로 다시 실행됩니다. " +
    "등급은 정상 1,221회, 약한 누설 492회, 심한 누설 492회로, 정상이 약 2.5배 많습니다.");
  const cw = 2.55, ch = 1.42, gap = 0.2;
  [["2,205회", "60초 운전 기록", "운전 1회 = 표본 1개"],
   ["17종", "센서 파일", "압력·유량·온도·전력 등"],
   ["3등급", "펌프 내부 누설 정답", "정상 1,221 · 약한·심한 각 492"],
   ["CC BY 4.0", "공개 라이선스", "DOI 10.24432/C5CW21"]].forEach(([big, label, sub], i) => {
    const x = MX + (i % 2) * (cw + gap), y = TOP + Math.floor(i / 2) * (ch + gap);
    box(s, x, y, cw, ch, TINT.gray, { name: label });
    T(s, P([big, { fontSize: i === 3 ? 24 : 28, bold: true, color: C.text2, paraSpaceAfter: 2 }], [label, { fontSize: 14, bold: true, paraSpaceAfter: 1 }], [sub, { fontSize: 12.5, color: C.accent6 }]),
      { x: x + 0.16, y: y + 0.1, w: cw - 0.3, h: ch - 0.18, valign: "middle", lineSpacingMultiple: 1.0 });
  });
  const ay = TOP + 2 * ch + gap + 0.25;
  T(s, P(["확보 방법", { bold: true, fontSize: 15, color: C.text2, paraSpaceAfter: 4 }],
         ["①  UCI 공식 ZIP 파일(76,601,704 바이트)을 내려받았다", { paraSpaceAfter: 3 }],
         ["②  압축 파일의 CRC 검사 통과를 확인하고 SHA-256 값을 기록했다", { paraSpaceAfter: 3 }],
         ["③  PS1·FS1·profile을 배열 파일 하나로 저장했다", { paraSpaceAfter: 5 }],
         ["모두 src/prepare_data.py 한 번으로 다시 실행된다", { fontSize: 12.5, color: C.accent6 }]),
    { x: MX, y: ay, w: 2 * cw + gap, h: BOT - ay, fontSize: 14 });
  const tx = MX + 2 * cw + gap + 0.4, tw = W - MX - tx;
  const th = table(s, [
    ["선정 기준", "이 데이터가 만족하는 점"],
    ["현실성", "시뮬레이션이 아니라 실제 장치에서 잰 값이다. 다른 부품 3개의 상태도 함께 바뀌어, 여러 고장이 섞인 상황을 담고 있다"],
    ["정답", "펌프 누설 정도를 연구자가 정해 두고 재서, 운전마다 0·1·2 정답이 있다"],
    ["주제와 맞음", "펌프 쪽 압력과 유량을 같은 운전에서 함께 기록해, 두 신호를 한 모델의 입력으로 묶을 수 있다"],
    ["공개·재현", "공식 DOI가 있고 라이선스가 CC BY 4.0이다. 누구나 같은 파일로 다시 실험할 수 있다"],
  ], { x: tx, y: TOP, w: tw, colW: [1.45, tw - 1.45], rowH: [0.42, 0.95, 0.75, 0.75, 0.75], colOpts: { 0: { bold: true } }, maxBottom: 6.2 });
  caption(s, "데이터 출처: Helwig, N., Pignanelli, E., & Schütze, A. Condition Monitoring of Hydraulic Systems [데이터셋]. UCI Machine Learning Repository. doi.org/10.24432/C5CW21, CC BY 4.0.",
    tx, TOP + th + 0.15, tw, 0.6);
}

// ================================================================ 7. 회로도: 왜 PS1과 FS1인가
function slideCircuit() {
  const s = contentSlide(4, "4  데이터셋 · 4.2 시험 장치와 센서 위치", "왜 PS1과 FS1을 입력으로 골랐나",
    "데이터를 만든 시험 장치의 주 회로입니다. 시험 장치는 같은 60초 부하 순서를 계속 반복하고, 연구자들은 부품 4개의 상태를 일부러 바꾸며 기록했습니다. " +
    "냉각기 C1의 냉각 성능, 밸브 V10의 전환 성능, 주 펌프 MP1의 내부 누설, 축압기 A1~A4의 압력입니다.\n\n" +
    "센서는 17종이고 그중 압력 센서가 6개(PS1~PS6), 유량 센서가 2개(FS1·FS2)입니다. 저희는 펌프 상태가 가장 직접 드러나는 위치의 두 센서를 골랐습니다. " +
    "파란 칸의 PS1은 누설 정도를 바꾼 주 펌프 MP1 쪽 배관에 있고, 상태를 바꾼 밸브 V10보다 앞에 있습니다. " +
    "주황 칸의 FS1은 주 회로에 있는 유일한 유량 센서입니다(밸브 V11 뒤 배관). " +
    "PS2는 V10 뒤에, PS3은 FS1 뒤 배관에 있고, PS4~PS6과 FS2는 다른 펌프 SP1이 돌리는 냉각·여과 회로에 있습니다(이 그림에는 없는 보조 회로).\n\n" +
    "누설 정도를 실제로 어떻게 만들었는지는 저희가 확인한 자료에 적혀 있지 않습니다. 원 논문은 열람하지 못했습니다.");
  const fw = 11.0;
  const f = imgCrop(s, ASSET("paper_figures/tao2024_fig_g007.png"), [0, 0, 3159, 960], MX + (CW - fw) / 2, TOP, fw,
    "시험 장치의 주 유압 회로도. 주 펌프 MP1, 압력 센서 PS1~PS3, 밸브 V10·V11, 유량 센서 FS1, 축압기 A1~A4가 배관으로 연결되어 있다");
  mark(s, f, [180, 405, 420, 545], THEME.colors.dk2, "강조: 주 펌프 MP1");
  mark(s, f, [1434, 290, 1554, 420], THEME.colors.accent1, "강조: PS1");
  mark(s, f, [1585, 420, 1705, 680], INK.faint, "강조: 밸브 V10", true);
  mark(s, f, [2600, 130, 2725, 258], THEME.colors.accent2, "강조: FS1");
  caption(s, "그림. 데이터를 만든 시험 장치의 주 회로. MP1: 주 펌프, PS: 압력 센서, FS: 유량 센서, TS: 온도 센서, V10·V11: 밸브, A1~A4: 축압기. 굵은 칸은 우리가 표시했다. 출처: Tao 등 (2024), Sensors 24(2), 353, Fig. 7(a), CC BY 4.0.",
    MX, f.y + f.h + 0.06, CW, 0.42);
  const cy = f.y + f.h + 0.55, cw = (CW - 0.4) / 3;
  card(s, MX, cy, cw, BOT - cy, TINT.blue, "PS1 · 압력(bar)", "누설 정도를 바꾼 주 펌프 MP1 쪽 배관에 있고, 상태를 바꾼 밸브 V10보다 앞이다",
    { titleColor: INK.blue, border: THEME.colors.accent1, name: "PS1 이유" });
  card(s, MX + cw + 0.2, cy, cw, BOT - cy, TINT.orange, "FS1 · 유량(L/min)", "주 회로에 있는 유일한 유량 센서다(밸브 V11 뒤 배관)",
    { titleColor: INK.orange, border: THEME.colors.accent2, name: "FS1 이유" });
  card(s, MX + 2 * (cw + 0.2), cy, cw, BOT - cy, TINT.gray, "고르지 않은 센서", "PS2는 V10 뒤, PS3은 FS1 뒤. PS4~PS6·FS2는 다른 펌프(SP1)의 냉각·여과 회로에 있다",
    { name: "다른 센서" });
}

// ================================================================ 8. 원본 파일
function slideRawFiles() {
  const s = contentSlide(4, "4  데이터셋 · 4.2 원본 파일과 열", "원본 파일은 머리글 없는 숫자 표다",
    "원본 파일의 실제 모습입니다. 파일은 쉼표가 아니라 탭으로 값을 나눈 텍스트이고, 머리글 행이 없습니다. 그림의 회색 머리글(열 번호·시각·항목 이름)은 설명을 위해 붙였고, 값은 원본 그대로입니다.\n\n" +
    "사람 인적사항 표라면 행은 사람 한 명, 열은 키·몸무게 같은 항목입니다. 이 데이터에서 행은 운전 1회이고, PS1과 FS1의 열은 항목이 아니라 측정 시각입니다. " +
    "PS1은 0.01초마다(100 Hz) 압력을 재서 60초가 6,000열이 됩니다. 열 1은 0.00초, 열 2,001은 20.00초, 열 6,000은 59.99초입니다. " +
    "FS1은 0.1초마다(10 Hz) 유량을 재서 600열입니다. 예를 들어 PS1 1행은 151.47, 151.45, … 151.19 bar로 이어지는 60초 압력 파형 하나입니다. " +
    "사용한 파일의 크기는 PS1 2,205 × 6,000, FS1 2,205 × 600, profile 2,205 × 5입니다.");
  const fw = 8.35, file = DOC("doc_data_files.png");
  const a = imgCrop(s, file, [0, 20, 1583, 482], MX, TOP, fw, "원본 PS1.txt 앞 5행: 행마다 151 bar 안팎의 압력 값이 열 1(0.00초)부터 열 6000(59.99초)까지 이어진다");
  const b = imgCrop(s, file, [0, 498, 1583, 960], MX, a.y + a.h + 0.1, fw, "원본 FS1.txt 앞 5행: 행마다 유량 값이 열 1(0.0초)부터 열 600(59.9초)까지 이어진다");
  caption(s, "그림. 원본 파일 앞 5행의 값을 그대로 옮긴 표(앞 6열과 마지막 열). 회색 머리글은 설명을 위해 붙였다.", MX, b.y + b.h + 0.04, fw, 0.28);
  const RX = MX + fw + 0.3, RW = W - MX - RX;
  const blocks = [
    ["행 = 운전 1회", "2,205행. 세 파일의 같은 행 번호가 같은 운전이다", TINT.gray, C.text1],
    ["PS1.txt · 압력(bar)", "100 Hz × 60초 = 6,000열. 열 j는 운전 시작 후 (j − 1) ÷ 100초. 예: 열 2,001 = 20.00초", TINT.blue, INK.blue],
    ["FS1.txt · 유량(L/min)", "10 Hz × 60초 = 600열. 열 j는 (j − 1) ÷ 10초. 예: 열 201 = 20.0초", TINT.orange, INK.orange],
    ["파일 형식", "탭으로 값을 나눈 텍스트. 머리글 행이 없다", TINT.gray, C.text1],
  ];
  let y = TOP;
  blocks.forEach(([t, b2, fill, tc]) => { y += card(s, RX, y, RW, null, fill, t, b2, { titleColor: tc, name: t }) + 0.12; });
  if (y - 0.12 > BOT + 0.02) console.warn(`  overflow on slide ${slideNo}: right column ends at ${(y - 0.12).toFixed(2)} in`);
}

// ================================================================ 9. 데이터 구조와 정답
function slideStructure() {
  const s = contentSlide(4, "4  데이터셋 · 4.2 데이터 구조와 정답", "세 파일의 같은 행이 같은 운전 1회다",
    "세 파일은 같은 행 번호가 같은 운전을 가리킵니다. 예를 들어 행 1750은 세 파일 모두 운전 ID 1750입니다. " +
    "압력·유량 파형은 모델 입력이고, profile.txt의 3열(펌프 내부 누설 0·1·2)이 정답입니다. " +
    "나머지 profile 열(냉각기, 밸브, 축압기 상태, 안정 플래그)은 입력에서 빼고 데이터를 나누는 분할과 교란 요인 점검에만 씁니다. " +
    "현장에서는 이 값들을 미리 알 수 없고, 모델이 누설 대신 이 정보를 외워 답을 맞힐 수 있기 때문입니다.\n\n" +
    "profile의 각 열은 오른쪽 표와 같습니다. 냉각기는 효율(%), 밸브는 전환 성능(%, 낮을수록 늦게 전환), 축압기는 압력(bar, 낮을수록 기능이 떨어짐)이고, " +
    "안정 플래그는 상태가 아직 안정되지 않았을 수 있는 운전을 표시합니다. 값의 뜻과 운전 수는 데이터셋의 documentation.txt에서 가져왔습니다.\n\n" +
    "정답 등급은 점검 판단과 이어집니다. 정상이면 점검하지 않고 운전하고, 약한 누설이면 다음 계획 점검 때 살펴보고, 심한 누설이면 빨리 점검합니다. " +
    "이 점검 규칙은 설명을 위한 예시이고 데이터에 있는 값이 아닙니다.");
  const LW = 6.55;
  const f = imgCrop(s, DOC("doc_data_structure.png"), [0, 15, 1342, 725], MX, TOP, 6.3,
    "세 파일의 같은 행 번호가 같은 60초 운전을 가리킨다: PS1 행과 FS1 행은 모델 입력, profile 3열은 정답, 나머지 profile 열은 분할·오류 분석에만 쓴다");
  const ly = f.y + f.h + 0.1;
  T(s, P([["정답 등급과 점검 판단", { bold: true, color: C.text2 }], ["  (설명용 예시, 데이터의 값이 아님)", { color: C.accent6, fontSize: 12.5 }]]),
    { x: MX, y: ly, w: LW, h: 0.32, fontSize: 14, valign: "middle" });
  const cy = ly + 0.4, cw = (LW - 0.3) / 3;
  [["0 정상", "점검하지 않고 운전", "틀리면: 오경보", TINT.blue, INK.blue],
   ["1 약한 누설", "다음 계획 점검 때 살펴봄", "틀리면: 미탐·등급 혼동", TINT.orange, INK.orange],
   ["2 심한 누설", "빨리 점검", "틀리면: 미탐·등급 혼동", TINT.green, INK.green]].forEach(([t, d, wrong, fill, tc], i) =>
    card(s, MX + i * (cw + 0.15), cy, cw, BOT - cy, fill, t, [d, [wrong, { fontSize: 12, color: C.accent6 }]], { titleColor: tc, titleSize: 14, pad: 0.13, name: t }));
  const tx = MX + LW + 0.3, tw = W - MX - tx;
  const th = table(s, [
    ["열", "항목", "값의 뜻 (운전 수)", "쓰임"],
    ["1", "냉각기 상태 (%)", ["3 거의 고장 (732)", "20 효율 저하 (732)", "100 완전한 효율 (741)"], "분할·점검"],
    ["2", "밸브 상태 (%)", ["100 최적 (1,125)", "90 약간 지연 (360)", "80 심한 지연 (360)", "73 거의 고장 (360)"], "분할·점검"],
    [{ text: "3", options: { fill: { color: TINT.orange }, bold: true } }, { text: "펌프 내부 누설", options: { fill: { color: TINT.orange }, bold: true } },
     { text: ["0 없음 (1,221)", "1 약함 (492)", "2 심함 (492)"], options: { fill: { color: TINT.orange }, bold: true } },
     { text: "정답", options: { fill: { color: TINT.orange }, bold: true, color: INK.orange } }],
    ["4", "축압기 압력 (bar)", ["130 최적 (599)", "115 조금 낮음 (399)", "100 많이 낮음 (399)", "90 거의 고장 (808)"], "분할·점검"],
    ["5", "안정 플래그", ["0 안정 (1,449)", "1 미안정 가능 (756)"], "사용 안 함"],
  ], { x: tx, y: TOP, w: tw, colW: [0.45, 1.4, tw - 3.0, 1.15], rowH: 0.4, fontSize: 13.5, colOpts: { 0: { align: "center" } }, maxBottom: 6.45 });
  caption(s, "분할·점검: 그룹 단위 분할과 교란 요인 점검에만 쓰고 입력에서 뺐다. 값의 뜻과 운전 수는 데이터셋 documentation.txt에서 가져왔다.", tx, TOP + th + 0.1, tw, BOT - (TOP + th + 0.1));
}

// ================================================================ 10. 전처리와 분할
function slidePreprocess() {
  const s = contentSlide(4, "4  데이터셋 · 4.3 전처리", "전처리 네 단계와 그룹 단위 분할",
    "원본을 바로 모델에 넣으면 네 가지 문제가 생겨 전처리 네 단계를 거쳤습니다. " +
    "첫째 품질 검사: 세 파일 모두 2,205행이고 결측값·무한대·중복 운전·음수·평탄한 운전은 0개였습니다. " +
    "운전 평균이 전체에서 4 표준편차 넘게 벗어난 운전(PS1 11회, FS1 4회)은 측정 오류 흔적이 없어 지우지 않았습니다. " +
    "둘째 입력과 정답 분리: 입력은 PS1·FS1 파형뿐이고 정답은 profile 3열입니다.\n\n" +
    "셋째 그룹 단위 분할: 같은 설정의 연속 운전은 파형이 거의 같아서, 무작위로 나누면 train과 거의 같은 운전이 test에 들어가 점수가 부풀 수 있습니다. " +
    "그래서 냉각기·밸브·펌프·축압기 네 값, 즉 설정 조합이 연속으로 같은 운전을 그룹으로 묶었고(194개), 같은 설정 조합이 다른 시점에 다시 나오면 하나의 설정 단위로 묶었습니다(144개). " +
    "200~210회 이어지는 구간을 포함한 설정 단위 3개(모두 정상)는 train에 고정하고, 나머지는 펌프 등급별로 60:20:20으로 나눴습니다. " +
    "seed 2026으로 무작위 배정을 2만 번 만들어 다른 부품 수준이 세 묶음에 가장 고르게 퍼진 배정을 골랐습니다.\n\n" +
    "그 결과 세 묶음 사이에 겹치는 그룹과 설정 조합은 0개입니다. 다만 펌프를 뺀 운전 조건만 보면 test 317회 중 234회는 같은 조건이 다른 펌프 등급으로 train에 있고, 83회만 조건까지 처음입니다. " +
    "넷째 시점별 정규화는 다음 슬라이드에서 설명합니다.");
  const fw = 7.9;
  const f = imgCrop(s, DOC("r2_preprocess_flow.png"), [0, 100, 1016, 445], MX, TOP, fw,
    "전처리 흐름: 원본 ZIP → ① 품질 검사 → ② 입력·정답 분리 → ③ 그룹 단위 분할 → ④ 시점별 정규화 → 모델 입력(1×6,000, 1×600). 상자 아래에 각 단계가 필요한 이유");
  const RX = MX + fw + 0.35, RW = W - MX - RX;
  T(s, P(["그룹 단위 분할 방법", { bold: true, fontSize: 15, color: C.text2, paraSpaceAfter: 5 }],
         ["①  설정 조합이 연속으로 같은 운전을 한 그룹으로 묶었다(194개)", { paraSpaceAfter: 4 }],
         ["②  같은 설정 조합은 하나의 설정 단위로 묶었다(144개)", { paraSpaceAfter: 4 }],
         ["③  펌프 등급별로 설정 단위를 60:20:20으로 배정했다", { paraSpaceAfter: 4 }],
         "④  seed 2026으로 2만 번 배정해 다른 부품 수준이 가장 고른 배정을 골랐다"),
    { x: RX, y: TOP, w: RW, h: f.h, fontSize: 14 });
  const ty = Math.max(f.y + f.h, TOP + 2.75) + 0.2;
  const sc = (fill) => ({ fill: { color: fill }, bold: true });
  const th = table(s, [
    ["묶음", "정상 운전 (그룹)", "약한 누설 운전 (그룹)", "심한 누설 운전 (그룹)", "운전 합계", "설정 단위"],
    [{ text: "train", options: sc(TINT.train) }, "1,008 (50)", "287 (35)", "287 (35)", "1,582", "86"],
    [{ text: "validation", options: sc(TINT.val) }, "101 (11)", "103 (13)", "102 (12)", "306", "29"],
    [{ text: "test", options: sc(TINT.test) }, "112 (13)", "102 (12)", "103 (13)", "317", "29"],
  ], { x: MX, y: ty, w: CW, colW: [1.9, 2.15, 2.15, 2.15, 1.85, CW - 10.2], rowH: 0.38, colOpts: { 1: { align: "center" }, 2: { align: "center" }, 3: { align: "center" }, 4: { align: "center" }, 5: { align: "center" } } });
  T(s, "설정 조합 = 냉각기·밸브·펌프·축압기 상태 값 네 개. 세 묶음 사이에 겹치는 그룹과 설정 조합은 0개다(코드로 확인). 단, 펌프를 뺀 냉각기·밸브·축압기 조건만 보면 test 317회 중 234회는 train에 같은 조건이 있고, 83회는 이 조건까지 처음이다.",
    { x: MX, y: ty + th + 0.12, w: CW, h: BOT - (ty + th + 0.12), fontSize: 13, color: C.accent6 });
}

// ================================================================ 11. 시점별 정규화
function slideNormalisation() {
  const s = contentSlide(4, "4  데이터셋 · 4.3 전처리 4: 시점별 정규화", "부하를 빼야 작은 누설 차이가 보인다",
    "모든 운전이 같은 60초 부하 순서를 반복하기 때문에, 원본 파형에서는 부하 변화(압력 약 145~191 bar)가 누설 차이(압력 약 0.3~0.8 bar)보다 훨씬 큽니다. " +
    "왼쪽 그림은 같은 설정 안에서 누설 운전과 정상 운전의 평균 파형 차이입니다. 누설이 있으면 유량이 10초 이후 내내 약 0.25~0.4 L/min 낮습니다. " +
    "이 그림은 test를 포함한 전체 2,205회로 그린 탐색 그림입니다. 모델 설정은 validation 결과로만 골랐지만, test를 전혀 보지 않고 탐색한 것은 아닙니다.\n\n" +
    "시점별 정규화는 시각마다 train 평균을 빼고 train 표준편차로 나눠, 모든 운전에 공통인 부하를 뺍니다. " +
    "오른쪽 그림처럼 정규화 뒤에는 유량 10~19초 구간이 정상 약 +1, 약한 누설 약 −0.3, 심한 누설 약 −0.9로 나뉩니다. " +
    "평균과 표준편차는 train 운전만으로 구하고 같은 값을 validation·test에도 쓰므로 test 정보가 입력 변환에 섞이지 않습니다.\n\n" +
    "이 방식은 validation 실험에서 골랐습니다. 센서당 평균·표준편차 하나만 쓰는 정규화와 비교해, 설정 선택에 쓴 세 모델의 validation macro-F1 평균이 0.936에서 0.962로 올랐습니다.");
  const h = 3.72;
  const wa = (h * 1081) / 715, wb = (h * 1242) / 983, gap = 0.4;
  const x0 = MX + (CW - (wa + gap + wb)) / 2;
  img(s, FIG("fig04_class_mean_diff.png"), x0, TOP, wa, h, "같은 설정 안의 누설 − 정상 평균 파형 차이: 압력 차이는 약 −0.3~−0.8 bar, 유량 차이는 10초 이후 약 −0.25~−0.4 L/min");
  img(s, DOC("doc_normalisation.png"), x0 + wa + gap, TOP, wb, h, "정규화 전후 비교: 원본에서는 세 운전의 파형이 거의 겹치고, 시점별 z-score 뒤에는 유량 10~19초 구간에서 등급별로 나뉜다");
  caption(s, "그림. 같은 설정 안의 '누설 − 정상' 평균 파형 차이(48개 설정의 중앙값). test를 포함한 전체 2,205회로 그린 탐색 그림이다.", x0, TOP + h + 0.05, wa, 0.5);
  caption(s, "그림. 정규화 전후(train 운전 3건: ID 1790 정상, 1750 약한 누설, 1710 심한 누설). 오른쪽 굵은 선은 1초 이동평균.", x0 + wa + gap, TOP + h + 0.05, wb, 0.5);
  const by = 5.98;
  box(s, MX, by, CW, BOT - by, TINT.gray, { name: "정규화 식" });
  T(s, P(["왜 필요한가", { bold: true, color: C.text2, paraSpaceAfter: 2 }], "압력의 부하 변화(약 145~191 bar)가 누설 차이(약 0.3~0.8 bar)보다 훨씬 크다"),
    { x: MX + 0.2, y: by + 0.06, w: 4.3, h: BOT - by - 0.12, fontSize: 14, valign: "middle" });
  T(s, P(["정규화된 값 = (원본 값 − 같은 시각의 train 평균) ÷ 같은 시각의 train 표준편차", { bold: true, paraSpaceAfter: 2 }],
         ["시각마다(PS1 6,000개, FS1 600개) train 운전만으로 계산한다", { color: C.accent6, fontSize: 13 }]),
    { x: MX + 4.75, y: by + 0.06, w: CW - 4.95, h: BOT - by - 0.12, fontSize: 14, valign: "middle" });
}

// ================================================================ 12. 왜 1D CNN인가
function slideWhyCnn() {
  const s = contentSlide(5, "5  딥러닝 모델 · 5.1 선행 연구, 5.2 선정 이유", "왜 작은 1D CNN인가",
    "모델을 고른 이유입니다. 표본 하나가 길이가 정해진 60초 파형이라서 운전 1회를 입력 1개로 받는 분류 모델을 썼습니다. " +
    "누설 차이는 10초 이후 거의 일정한 작은 차이라서 1D convolution으로 파형 모양을 읽고 시간 평균으로 전체를 요약합니다. " +
    "압력은 100 Hz, 유량은 10 Hz라서 센서마다 입구를 두고 압력 길이를 1/10로 줄였습니다. train이 1,582회로 작아 파라미터 약 8.8만 개의 작은 모델을 썼고, " +
    "정상이 누설보다 약 3.5배 많아 손실에 등급 가중치를 줬습니다.\n\n" +
    "MLP는 6,600개 값을 모두 연결하면 파라미터가 많고 이웃한 시각의 관계를 따로 다루지 못하고, LSTM은 6,000단계를 차례로 처리해 느리고, " +
    "Transformer는 이 정도 데이터에는 큽니다. 다만 이 판단은 실험으로 비교하지는 않았습니다. 딥러닝이 꼭 필요한지 보려고 요약 특징 기준 모델도 만들었습니다.\n\n" +
    "같은 데이터를 쓴 선행 연구는 대부분 센서 17종을 쓰고 운전을 무작위로 나누거나 교차검증으로 평가해 98~99.9%의 정확도를 보고했습니다. " +
    "저희는 설정 조합 단위로 나눠 더 어려운 조건에서 평가하고, 압력 1개와 유량 1개만 쓰고, 미탐·오경보·등급별 성능을 따로 쟀습니다. " +
    "진단 대상과 데이터 나누기가 달라 점수를 직접 비교할 수는 없습니다. 선행 연구 정리는 모델 설계를 마친 뒤에 했으므로 설계의 근거가 아니라 비교 대상입니다.");
  const LW = 6.45;
  table(s, [
    ["데이터의 특성 (4장에서 확인)", "그래서 고른 것"],
    ["표본 하나가 길이가 정해진 60초 파형이다", "운전 1회를 입력 1개로 받아 세 등급 중 하나를 고르는 분류 모델"],
    ["누설 차이는 10초 이후 거의 일정한 작은 차이다", "1D convolution으로 파형 모양을 읽고, 시간 평균(GAP)으로 전체를 요약"],
    ["압력은 100 Hz(6,000개), 유량은 10 Hz(600개)다", "센서마다 입구(stem)를 두고, 압력은 길이를 1/10로 줄여 맞춤"],
    ["train이 1,582회로 작다", "파라미터 약 8.8만 개의 작은 모델"],
    ["정상이 누설보다 약 3.5배 많다 (train 1,008 대 287)", "등급 빈도의 역수로 손실에 가중치"],
  ], { x: MX, y: TOP, w: LW, colW: [3.0, LW - 3.0], rowH: [0.42, 0.64, 0.64, 0.64, 0.64, 0.64], maxBottom: 5.5 });
  card(s, MX, 5.62, LW, BOT - 5.62, TINT.gray, "기준 모델",
    "딥러닝이 꼭 필요한지 보려고, 센서마다 요약 특징 21개(평균·표준편차, 백분위수, 부하 구간별 통계 등)를 계산해 로지스틱 회귀·랜덤 포레스트로 분류했다", { name: "기준 모델" });
  const RX = MX + LW + 0.35, RW = W - MX - RX;
  T(s, "선행 연구와 다른 점", { x: RX, y: TOP, w: RW, h: 0.38, fontSize: 16, bold: true, color: C.text2, valign: "middle" });
  const ch = 1.22, cg = 0.12, c0 = TOP + 0.48;
  [["1  데이터 나누기", "선행 연구의 정확도 98~99.9%는 무작위 분할이나 교차검증에서 나왔다. 우리는 설정 조합 단위로 나눴다"],
   ["2  센서", "선행 연구는 센서 17종을 모두 쓰거나 그중에서 골라 썼다. 우리는 압력 1개와 유량 1개만 쓴다"],
   ["3  평가", "정확도 하나 대신 미탐·오경보·등급별 성능을 따로 재고 판단 기준과 비교한다"]].forEach(([t, b], i) =>
    card(s, RX, c0 + i * (ch + cg), RW, ch, TINT.blue, t, b, { titleColor: INK.blue, name: t }));
  const cy = c0 + 3 * ch + 2 * cg + 0.12;
  caption(s, "선행 연구: Helwig 등(2015), Schneider 등(2017), Goodarzi 등(2023), Dong 등(2023), Tao 등(2024). 진단 대상과 데이터 나누기가 달라 점수를 직접 비교할 수 없다. 이 정리는 모델 설계를 마친 뒤에 했다.",
    RX, cy, RW, BOT - cy);
}

// ================================================================ 13. 모델 구조
function slideModel() {
  const s = contentSlide(5, "5  딥러닝 모델 · 5.3 딥러닝 모델 구조", "압력+유량 1D CNN의 구조",
    "모델 구조입니다. 그림은 강의 자료 AI_04_CNN의 LeNet-5 양식을 따라 그렸고, 층마다 feature map을 '채널 수@길이'로 적었습니다. " +
    "압력 경로는 1×6,000 파형을 길이 11 kernel 16개로 convolution하고, MaxPool로 길이를 1/10인 600으로 줄인 뒤, 길이 5 kernel 32개로 32×600을 만듭니다. " +
    "유량 경로는 1×600 파형을 두 번 convolution해 32×600을 만듭니다.\n\n" +
    "두 출력을 같은 0.1초 시각끼리 이어 붙이면 64×600이 되고, 공통 trunk가 convolution 세 번과 MaxPool 두 번으로 128×150을 만듭니다. " +
    "GAP가 시간축으로 평균해 128개 값을 만들고, FC가 정상·약한·심한 세 등급의 점수를 내고 softmax로 확률이 됩니다. 학습 파라미터는 모두 88,387개이고, 모든 convolution 뒤에는 BatchNorm과 ReLU가 있습니다.\n\n" +
    "센서마다 입구를 둔 것은 측정 간격과 값의 범위가 다르기 때문이고, 선행 연구(Goodarzi 등)도 센서별 경로가 낫다고 보고했습니다. " +
    "유량을 늘리지 않고 압력을 줄인 것은 유량에 없는 값을 만들지 않고 계산량도 줄이기 위해서입니다. " +
    "중간 결합은 validation에서 끝 결합(0.993)보다 높았습니다(1.000).");
  const fh = 4.85;
  const f = img(s, DOC("r2_lenet_model.png"), MX, TOP, null, fh,
    "압력+유량 CNN 구조: 압력 경로(C1 16@6000, S2 16@600, C3 32@600)와 유량 경로(C1 16@600, C2 32@600)가 결합(64@600)된 뒤 공통 trunk(C4, S5, C6, S7, C8 128@150), GAP 128, FC 3으로 이어진다");
  caption(s, "그림. 강의 자료(AI_04_CNN)의 LeNet-5 양식으로 그린 구조", MX, f.y + f.h + 0.04, f.w, BOT - (f.y + f.h + 0.04));
  const RX = MX + f.w + 0.35, RW = W - MX - RX;
  T(s, "feature map 크기 (채널 수 × 길이)", { x: RX, y: TOP, w: RW, h: 0.36, fontSize: 15, bold: true, color: C.text2, valign: "middle" });
  const pipe = [
    ["압력", "1×6,000 → C1 16×6,000 → S2 16×600 → C3 32×600", TINT.blue, INK.blue, 0.48],
    ["유량", "1×600 → C1 16×600 → C2 32×600", TINT.orange, INK.orange, 0.48],
    ["공통", "결합 64×600 → C4 64×600 → S5 64×300 → C6 64×300 → S7 64×150 → C8 128×150 → GAP 128 → FC 3", TINT.green, INK.green, 0.8],
  ];
  let y = TOP + 0.42;
  pipe.forEach(([t, b, fill, tc, h]) => {
    box(s, RX, y, RW, h, fill, { name: `${t} 경로` });
    T(s, P([[t + "  ", { bold: true, color: tc }], [b, {}]]), { x: RX + 0.14, y: y + 0.04, w: RW - 0.26, h: h - 0.08, fontSize: 14, valign: "middle" });
    y += h + 0.08;
  });
  y += 0.08;
  T(s, "이렇게 설계한 이유", { x: RX, y, w: RW, h: 0.36, fontSize: 15, bold: true, color: C.text2, valign: "middle" });
  T(s, P(["①  센서마다 입구(stem): 측정 간격과 값의 범위가 달라 먼저 따로 처리한다", { paraSpaceAfter: 5 }],
         ["②  압력 입구의 MaxPool(크기 10): 압력을 유량과 같은 0.1초 간격으로 맞춘다. 유량을 늘려 없는 값을 만들지 않는다", { paraSpaceAfter: 5 }],
         ["③  중간 결합: 같은 시각끼리 붙여 같은 순간의 압력·유량 조합을 본다 (validation: 끝 결합 0.993, 중간 결합 1.000)", { paraSpaceAfter: 5 }],
         "④  GAP와 작은 모델: 파형 전체에 퍼진 차이를 시간 평균으로 요약한다. 학습 파라미터 88,387개"),
    { x: RX, y: y + 0.42, w: RW, h: BOT - (y + 0.42), fontSize: 14 });
}

// ================================================================ 14. 운전 1건의 흐름과 학습 설정
function slideWalkthrough() {
  const s = contentSlide(5, "5  딥러닝 모델 · 5.3 동작 예, 5.4 학습 설정", "실제 운전 1건이 모델을 통과하는 과정",
    "실제 test 운전 1건이 모델을 통과하는 모습입니다. 운전 ID 674는 약한 누설이고, 냉각기 3%, 밸브 90%, 축압기 90 bar 설정입니다. " +
    "20~49초에 압력이 약 188 bar로 높고 유량이 약 1 L/min으로 낮은 운전 상태를 보입니다. " +
    "①은 입력 파형, ②는 각 입구의 출력(32×600), ③은 결합 후 trunk의 feature map(128×150), ④는 등급 확률입니다. " +
    "seed 0 모델은 약한 누설 확률 0.998로 맞혔고, seed 5개 모델 모두 이 운전을 약한 누설로 맞혔습니다.\n\n" +
    "학습 설정입니다. 손실은 train 등급 빈도의 역수로 가중한 cross-entropy이고, optimizer는 AdamW(학습률 0.001, weight decay 0.0001), " +
    "학습률은 OneCycleLR로 전체의 20% 동안 올렸다가 내립니다. 60 epoch, batch 64로 학습했고 100 epoch와 비교해 차이가 없었습니다. " +
    "증강을 넣으면 함께 학습한 압력 단독 모델이 나빠져 증강은 쓰지 않았습니다. 최종 가중치는 epoch마다 validation macro-F1을 재서 가장 높은 epoch의 것을 쓰고, test는 쓰지 않습니다. " +
    "1회 학습은 Apple MPS에서 약 37초 걸렸습니다.");
  const fh = 4.85;
  const f = img(s, DOC("r2_walkthrough_pf.png"), MX, TOP, null, fh,
    "test 운전 ID 674가 모델을 지나는 과정: ① PS1 압력과 FS1 유량 입력 파형, ② 각 입구의 출력 32×600, ③ 결합 후 trunk의 128×150 feature map, ④ 약한 누설 확률 1.00 막대");
  caption(s, "그림. test 운전 ID 674(약한 누설)를 seed 0 압력+유량 모델에 넣은 결과. ① 입력 파형 → ② 각 입구의 출력 → ③ 결합 후 trunk의 feature map → ④ 등급 확률.",
    MX, f.y + f.h + 0.05, f.w, BOT - (f.y + f.h + 0.05));
  const RX = MX + f.w + 0.35, RW = W - MX - RX;
  card(s, RX, TOP, RW, 1.22, TINT.gray, "이 운전", "test 운전 ID 674: 약한 누설, 냉각기 3%·밸브 90%·축압기 90 bar. 20~49초에 압력 약 188 bar, 유량 약 1 L/min", { name: "이 운전" });
  card(s, RX, TOP + 1.34, RW, 1.1, TINT.green, "결과", "seed 0: 약한 누설 확률 0.998로 맞힘. seed 5개 모델 모두 약한 누설로 맞힘", { titleColor: INK.green, name: "결과" });
  const ty = TOP + 2.58;
  T(s, "학습 설정", { x: RX, y: ty, w: RW, h: 0.34, fontSize: 15, bold: true, color: C.text2, valign: "middle" });
  table(s, [
    ["손실 함수", "등급 가중 cross-entropy (train 빈도의 역수)"],
    ["optimizer", "AdamW, 학습률 0.001, weight decay 0.0001"],
    ["학습률 일정", "OneCycleLR (전체의 20% 동안 올렸다가 내림)"],
    ["학습 길이", "60 epoch, batch 64. 1회 약 37초 (Apple MPS)"],
    ["규제", "출력층 앞 Dropout 0.3, 데이터 증강 없음"],
    ["가중치 선택", "validation macro-F1 최고 epoch (test 안 씀)"],
  ], { header: false, x: RX, y: ty + 0.4, w: RW, colW: [1.3, RW - 1.3], rowH: 0.34, fontSize: 13, colOpts: { 0: { bold: true, fill: { color: TINT.gray } } }, maxBottom: BOT });
}

// ================================================================ 15. 실험 설계
function slideDesign() {
  const s = contentSlide(6, "6  실험 · 6.1 실험 설계", "validation으로 고르고, test로 한 번 판단",
    "실험의 목적은 연구 질문에 답하는 것입니다. 데이터 세 묶음의 역할을 나눴습니다. train 1,582회로 가중치를 학습하고, validation 306회로 설정과 epoch를 고르고, " +
    "test 317회는 설정을 고정한 뒤 한 번만 예측해 판단 기준과 비교했습니다.\n\n" +
    "설정을 고를 때 쓴 데이터로 성능을 재면, 여러 후보 중 그 데이터에서 가장 좋은 것을 골랐기 때문에 점수가 실제보다 높게 나옵니다. " +
    "그래서 설정은 validation으로만 고르고 test는 마지막에 한 번만 썼습니다. seed도 설정 선택(100·101·102)과 최종 판단(0~4)에 다르게 써서 두 실행을 분리했습니다.\n\n" +
    "처음 계획에 따라 설정 선택에는 압력 단독·유량 단독 모델도 함께 학습했고, 설정은 세 모델의 평균 성능으로 골랐습니다. " +
    "같은 압력+유량 입력의 요약 특징 기준 모델도 참고로 평가했습니다.");
  const fw = 6.85;
  const f = img(s, DOC("r2_experiment_design.png"), MX, TOP, fw, null,
    "실험 설계: 위는 train 1,582회·validation 306회·test 317회의 역할, 가운데는 단계 A(validation으로 설정 고르기)와 단계 B(test로 최종 판단), 아래는 진단 모델과 판단 기준");
  caption(s, "그림. 실험 설계(직접 작성). 위: 세 묶음의 역할, 가운데: 진행 순서, 아래: 진단 모델과 판단 기준.", MX, f.y + f.h + 0.05, fw, 0.45);
  const RX = MX + fw + 0.35, RW = W - MX - RX;
  table(s, [
    ["항목", "내용"],
    ["목적", "압력+유량 1D CNN이 판단 기준을 넘을 만큼 정확한지 확인"],
    [{ text: "train 1,582회", options: { fill: { color: TINT.train } } }, "모델 가중치 학습"],
    [{ text: "validation 306회", options: { fill: { color: TINT.val } } }, "설정(정규화·결합 위치·증강·학습 길이)과 epoch 선택"],
    [{ text: "test 317회", options: { fill: { color: TINT.test } } }, "설정을 고정한 뒤 1번만 예측해 판단 기준과 비교"],
    ["반복", "설정 선택 seed 100·101·102, 최종 판단 seed 0~4 (seed마다 다시 학습)"],
    ["기준 모델", "요약 특징 21개 + 로지스틱 회귀·랜덤 포레스트. 같은 압력+유량 입력 (참고)"],
    ["왜 나눴나", "설정을 고른 데이터로 성능을 재면 점수가 실제보다 높게 나온다"],
  ], { x: RX, y: TOP, w: RW, colW: [1.6, RW - 1.6], rowH: 0.4, colOpts: { 0: { bold: true } }, maxBottom: BOT });
}

// ================================================================ 16. validation으로 설정 고르기
function slideSelection() {
  const s = contentSlide(6, "6  실험 · 6.2.1 validation set으로 설정 고르기", "바꾼 설정은 시점별 정규화 하나다",
    "설정은 validation에서 한 번에 하나만 바꿔 비교했습니다. 처음 계획에 따라 압력 단독·유량 단독·압력+유량 세 모델을 같은 설정으로 학습했고, " +
    "채택 규칙은 결과를 보기 전에 정했습니다. 세 모델의 평균이 seed 간 표준편차보다 크게 오를 때만 바꿉니다. 표에는 진단 모델인 압력+유량의 값만 보였습니다.\n\n" +
    "시점별 정규화는 세 모델 평균을 0.936에서 0.962로 올려(개선폭 0.026이 seed 간 표준편차 0.011보다 큼) 채택했고, 압력+유량은 seed 3개 모두 1.000이 되었습니다. " +
    "결합 위치를 끝으로 옮기면 0.993, 증강을 넣으면 0.995로 나아지지 않았고, 증강은 함께 학습한 압력 단독 모델을 크게 떨어뜨려 기각했습니다. " +
    "100 epoch도 1.000 그대로라 60 epoch를 유지했습니다.\n\n" +
    "오른쪽은 고른 설정으로 seed 0~4를 다시 학습한 학습 곡선입니다. 약 30 epoch 이후 validation macro-F1이 1.000 근처에서 안정되었고, " +
    "점은 선택된 epoch(seed 순서대로 49·56·58·60·56)입니다.");
  const LW = 6.3;
  const adopt = { fill: { color: TINT.green }, bold: true, color: INK.green };
  const th = table(s, [
    ["실험 (앞 실험에서 바꾼 것 하나)", ["압력+유량", "macro-F1"], "결정"],
    ["기준 모델: 요약 특징 + 로지스틱 회귀", "0.974", "비교 기준"],
    ["기준 모델: 요약 특징 + 랜덤 포레스트", "0.987", "비교 기준"],
    ["첫 CNN: 센서당 정규화, 중간 결합, 60 epoch", "0.995 ± 0.002", "출발점"],
    [{ text: "정규화만 시점별로", options: adopt }, { text: "1.000 ± 0.000", options: adopt }, { text: "채택", options: adopt }],
    ["결합 위치만 끝으로 (late fusion)", "0.993 ± 0.003", "기각"],
    ["데이터 증강만 추가", "0.995 ± 0.005", "기각"],
    ["학습만 60 → 100 epoch", "1.000 ± 0.000", "기각 (개선 없음)"],
  ], { x: MX, y: TOP, w: LW, colW: [3.05, 1.62, LW - 4.67], rowH: 0.4, colOpts: { 1: { align: "center" } }, maxBottom: 5.75 });
  caption(s, "validation macro-F1, seed 3개(100·101·102)의 평균 ± 표준편차. 채택 규칙(결과를 보기 전에 정함): 처음 계획대로 함께 학습한 세 입력 구성(압력·유량·압력+유량)의 평균이 seed 간 표준편차보다 크게 오를 때만 바꾼다. 시점별 정규화: 평균 0.936 → 0.962 (개선폭 0.026 > 표준편차 0.011).",
    MX, TOP + th + 0.14, LW, BOT - (TOP + th + 0.14), { fontSize: 11.5 });
  const RX = MX + LW + 0.35, RW = W - MX - RX;
  const f = img(s, DOC("r2_learning_pf.png"), RX, TOP, RW, null,
    "고른 설정으로 다시 학습한 압력+유량 모델의 학습 곡선(seed 0~4): train·validation loss가 줄고, validation macro-F1이 약 30 epoch 이후 1.0 근처에서 안정된다");
  caption(s, "그림. 고른 설정으로 다시 학습한 압력+유량 모델의 학습 곡선(seed 0~4, 선 하나가 seed 하나). 왼쪽: train loss(실선)·validation loss(점선), 오른쪽: validation macro-F1.",
    RX, f.y + f.h + 0.05, RW, 0.6);
  const ky = f.y + f.h + 0.75;
  box(s, RX, ky, RW, BOT - ky, TINT.gray, { name: "읽는 법" });
  T(s, [
    { text: "고른 설정의 결과", options: { bold: true, fontSize: 15, color: C.text2, breakLine: true, paraSpaceAfter: 4 } },
    { text: "압력+유량 모델의 validation macro-F1: seed 3개 모두 1.000", options: { bullet: { indent: 14 }, breakLine: true, paraSpaceAfter: 4 } },
    { text: "다시 학습한 seed 0~4: 약 30 epoch 이후 1.000 근처에서 안정", options: { bullet: { indent: 14 }, breakLine: true, paraSpaceAfter: 4 } },
    { text: "점 = 선택된 epoch (seed 0~4: 49·56·58·60·56)", options: { bullet: { indent: 14 } } },
  ], { x: RX + 0.15, y: ky + 0.13, w: RW - 0.3, h: BOT - ky - 0.22, fontSize: 14 });
}

// ================================================================ 17. test 결과
function slideResults() {
  const s = contentSlide(6, "6  실험 · 6.2.2 test set으로 최종 판단, 6.3 연구 질문에 대한 답", "다섯 기준을 seed 5개 모두 넘었다",
    "test는 운전 317회(정상 112, 약한 누설 102, 심한 누설 103)입니다. 압력+유량 1D CNN을 seed 0부터 4까지 다시 학습해 test를 한 번 예측했습니다(src/criteria_check.py, results/final/criteria_test.json).\n\n" +
    "왼쪽 그림의 점이 seed별 값이고 빨간 점선이 판단 기준입니다. 누설 recall, 누설 precision, 정상·약한 누설·심한 누설 F1 다섯 지표 모두 seed 5개가 1.000으로 기준을 넘었습니다. " +
    "가운데 혼동 행렬은 행이 실제 등급, 열이 모델의 판단이고, 모든 운전이 대각선 칸에 있습니다. " +
    "미탐은 실제 누설이 판단 정상인 칸, 오경보는 실제 정상이 판단 누설인 칸입니다. 미탐은 누설 205회 중 0건, 오경보는 정상 112회 중 0건, 약한·심한 누설을 바꿔 말한 등급 혼동도 0건입니다.\n\n" +
    "test는 학습에 없던 설정 조합 29개(운전 그룹 38개)로 이루어져 있으므로, 처음 보는 설정 조합에 대한 결과입니다. 따라서 연구 질문에 대한 답은 '가설은 지지되었다'입니다.");
  box(s, MX, TOP, CW, 0.6, TINT.green, { name: "답" });
  T(s, P([["답: 가설은 지지되었다  ", { bold: true, color: INK.green }], ["seed 5개 모델이 모두 판단 기준 다섯 개를 넘었다 (모든 지표 1.000)", { color: C.text1 }]]),
    { x: MX + 0.2, y: TOP, w: CW - 0.4, h: 0.6, fontSize: 17, valign: "middle" });
  const fy = TOP + 0.78, fh = 3.55;
  const a = img(s, DOC("r2_criteria.png"), MX, fy, null, fh,
    "판단 기준과 test 결과: 다섯 지표(누설 recall, 누설 precision, 정상·약한 누설·심한 누설 F1) 모두 seed 5개 값이 1.000으로 빨간 기준선(0.99, 0.95)보다 오른쪽에 있다");
  const b = img(s, DOC("r2_confusion_pf.png"), a.x + a.w + 0.25, fy, null, fh,
    "test 혼동 행렬(seed 5개 평균 운전 수): 정상 112, 약한 누설 102, 심한 누설 103이 모두 대각선 칸에 있고 나머지 칸은 0");
  const sx = b.x + b.w + 0.25, sw = W - MX - sx, sh = (fh - 0.24) / 3;
  [["0 / 205", "미탐(FN)", "누설 → 정상"], ["0 / 112", "오경보(FP)", "정상 → 누설"], ["0 / 205", "등급 혼동", "약한 ↔ 심한"]].forEach(([n, l, d], i) => {
    const y = fy + i * (sh + 0.12);
    box(s, sx, y, sw, sh, TINT.gray, { name: l });
    T(s, P([n, { fontSize: 24, bold: true, color: C.text2, paraSpaceAfter: 1 }], [l, { fontSize: 13, bold: true }], [d, { fontSize: 11, color: C.accent6 }]),
      { x: sx + 0.12, y: y + 0.04, w: sw - 0.24, h: sh - 0.08, valign: "middle", align: "center", lineSpacingMultiple: 1.0 });
  });
  T(s, "test = 학습에 없던 설정 조합 29개(운전 그룹 38개)의 317회: 정상 112 · 약한 누설 102 · 심한 누설 103. 압력+유량 1D CNN을 seed 0~4로 다시 학습해 test를 한 번 예측했다. 오른쪽 건수의 분모는 test의 해당 운전 수다.",
    { x: MX, y: fy + fh + 0.18, w: CW, h: BOT - (fy + fh + 0.18), fontSize: 13.5, color: C.accent6 });
}

// ================================================================ 18. 결과를 얼마나 믿을 수 있나
function slideReliability() {
  const s = contentSlide(6, "6  실험 · 6.4 결과를 얼마나 믿을 수 있나", "오류 0건이어도 남는 한계 세 가지",
    "결과를 얼마나 믿을 수 있는지, 먼저 세 가지 한계를 밝힙니다. 첫째, 연구 질문과 판단 기준은 test 결과를 본 뒤에 정했습니다.\n\n" +
    "둘째, 같은 압력+유량 입력을 쓴 기준 모델도 기준을 넘었습니다. 랜덤 포레스트(seed 5개)는 macro-F1 0.991, 미탐 0건, 오경보 1.0건이었고, " +
    "로지스틱 회귀(무작위성이 없어 1회)는 macro-F1 0.991, 미탐 1건, 오경보 1건이었습니다. 1D CNN은 이 남은 오류까지 0건이었지만, " +
    "'충분한 정확도'를 1D CNN만의 결과라고 말하기는 어렵습니다.\n\n" +
    "셋째, 오류가 0건이어도 실제 오류율이 0이라는 뜻은 아닙니다. 관측 오류가 0건일 때 실제 오류율의 95% 상한은 대략 3을 표본 수로 나눈 값입니다(rule of three). " +
    "운전 하나하나를 독립 표본으로 보면 미탐률 상한은 약 1.5%이지만, 같은 그룹의 연속 운전은 서로 비슷하므로 그룹 단위로 보면 약 12%입니다. " +
    "오경보율은 약 2.7%에서 23% 사이입니다. 그래서 이 test만으로 실제 미탐률이 1% 이하라고 확신할 수는 없습니다.\n\n" +
    "결과를 받쳐 주는 점검도 있습니다. seed를 바꿔도 test 결과가 같았고(표준편차 0), seed 0 모델을 같은 Mac에서 다시 학습하면 같은 예측이 나옵니다. " +
    "온도 센서 TS1로 점검한 결과 같은 설정 안 등급 간 기름 온도 차이는 중앙값 0.04~0.08 °C였고, 연속 10회 안의 유량 변화는 중앙값 −0.001 L/min으로 등급 간 차이(0.2~0.3 L/min)보다 훨씬 작았고, " +
    "48개 설정 모두에서 누설 운전의 유량이 정상보다 낮았습니다. 그래서 기록 순서가 유량 차이를 설명할 가능성은 낮다고 보지만, 온도의 영향을 완전히 배제하지는 못합니다.");
  const cw = (CW - 0.4) / 3, ch = 3.72, y0 = TOP;
  // ① criteria set after the results: a three-step timeline
  box(s, MX, y0, cw, ch, TINT.amber, { name: "한계 1" });
  T(s, "①  기준은 결과를 본 뒤에 정했다", { x: MX + 0.15, y: y0 + 0.13, w: cw - 0.3, h: 0.34, fontSize: 15, bold: true, color: INK.amber, valign: "middle" });
  const steps = [["2026-11-23", "처음 계획. 연구 질문은 센서 비교였다"], ["실험 후", "test 예측을 저장했다"], ["2026-11-26", "연구 질문을 바꾸고 판단 기준을 정했다"]];
  const lx = MX + 0.34, sy0 = y0 + 0.7, step = 0.8;
  s.addShape(SH.line, { x: lx, y: sy0 + 0.1, w: 0, h: 2 * step, line: { color: INK.amber, width: 1.5 }, objectName: "시간선" });
  steps.forEach(([d, t], i) => {
    const yy = sy0 + i * step;
    s.addShape(SH.ellipse, { x: lx - 0.1, y: yy, w: 0.2, h: 0.2, fill: { color: i === 2 ? INK.amber : "FFFFFF" }, line: { color: INK.amber, width: 1.5 }, objectName: `시점 ${i + 1}` });
    T(s, P([d, { bold: true, fontSize: 13, color: INK.amber, paraSpaceAfter: 1 }], [t, { fontSize: 13.5 }]), { x: lx + 0.27, y: yy - 0.07, w: cw - 0.8, h: step - 0.06 });
  });
  const ny = sy0 + 3 * step - 0.02;
  T(s, "따라서 이 기준은 test 결과를 보기 전에 정한 것이 아니다.", { x: MX + 0.15, y: ny, w: cw - 0.3, h: y0 + ch - 0.12 - ny, fontSize: 14, bold: true });
  // ② baselines also pass
  const x2 = MX + cw + 0.2;
  box(s, x2, y0, cw, ch, TINT.amber, { name: "한계 2" });
  T(s, "②  기준 모델도 기준을 넘었다", { x: x2 + 0.15, y: y0 + 0.13, w: cw - 0.3, h: 0.34, fontSize: 15, bold: true, color: INK.amber, valign: "middle" });
  const t2 = table(s, [
    ["모델 (같은 압력+유량 입력)", "macro-F1", "미탐", "오경보"],
    [{ text: "1D CNN (seed 5개)", options: { bold: true } }, { text: "1.000", options: { bold: true } }, { text: "0", options: { bold: true } }, { text: "0", options: { bold: true } }],
    ["랜덤 포레스트 (seed 5개)", "0.991", "0", "1.0"],
    ["로지스틱 회귀 (1회)", "0.991", "1", "1"],
  ], { x: x2 + 0.15, y: y0 + 0.56, w: cw - 0.3, colW: [1.5, 0.82, 0.55, cw - 0.3 - 2.87], rowH: 0.42, fontSize: 12, headSize: 11.5,
    colOpts: { 1: { align: "center" }, 2: { align: "center" }, 3: { align: "center" } } });
  T(s, "1D CNN은 남은 오류까지 0건이었지만, '충분한 정확도'를 1D CNN만의 결과라고 말하기는 어렵다.",
    { x: x2 + 0.15, y: y0 + 0.56 + t2 + 0.14, w: cw - 0.3, h: ch - (0.56 + t2 + 0.24), fontSize: 13.5 });
  // ③ zero errors is not a zero error rate
  const x3 = MX + 2 * (cw + 0.2);
  box(s, x3, y0, cw, ch, TINT.amber, { name: "한계 3" });
  const n3 = T(s, P(["③  0건이 오류율 0%는 아니다", { bold: true, fontSize: 15, color: INK.amber, paraSpaceAfter: 4 }],
         ["관측 오류가 0건이면 실제 오류율의 95% 상한은 대략 3 ÷ 표본 수다(rule of three).", { fontSize: 13.5 }]),
    { x: x3 + 0.15, y: y0 + 0.13, w: cw - 0.3, h: 1.1 });
  const t3y = y0 + 0.13 + n3 + 0.14;
  const t3 = table(s, [
    ["95% 상한", "운전 단위", "그룹 단위"],
    [["미탐률", "(누설 205회·25그룹)"], "약 1.5%", "약 12%"],
    [["오경보율", "(정상 112회·13그룹)"], "약 2.7%", "약 23%"],
  ], { x: x3 + 0.15, y: t3y, w: cw - 0.3, colW: [1.85, 0.86, cw - 0.3 - 2.71], rowH: 0.38, fontSize: 12, headSize: 11.5,
    colOpts: { 1: { align: "center" }, 2: { align: "center" } } });
  T(s, "실제 불확실성은 두 값 사이다. '실제 미탐률 1% 이하'를 이 test만으로 확신할 수 없다.",
    { x: x3 + 0.15, y: t3y + t3 + 0.14, w: cw - 0.3, h: y0 + ch - (t3y + t3 + 0.22), fontSize: 13.5 });
  // supporting checks
  const by = y0 + ch + 0.17, bw = (CW - 0.2) / 2;
  card(s, MX, by, bw, BOT - by, TINT.green, "받쳐 주는 점검 · seed와 재현",
    "seed 5개의 test 결과가 모두 같았다(표준편차 0). seed 0 모델을 같은 Mac에서 다시 학습하면 같은 예측이 나오고, 저장된 체크포인트로 CPU에서 다시 예측해도 같은 등급이 나온다",
    { titleColor: INK.green, name: "seed와 재현" });
  card(s, MX + bw + 0.2, by, bw, BOT - by, TINT.green, "받쳐 주는 점검 · 온도와 기록 순서",
    "같은 설정 안 등급 간 기름 온도 차이는 중앙값 0.04~0.08 °C. 48개 설정 모두에서 누설 운전의 유량이 정상보다 낮았다. 기록 순서로 설명될 가능성은 낮지만 온도 영향은 완전히 배제하지 못한다",
    { titleColor: INK.green, name: "교란 요인" });
}

// ================================================================ 19. 결론
function slideConclusion() {
  const s = contentSlide(7, "7  결론 및 향후 개선 방향", "결론과 향후 개선 방향",
    "결론입니다. 압력·유량 1D CNN은 학습에 없던 설정 조합에서도 미탐·오경보 없이 세 등급을 구분했고, 판단 기준을 seed 5개 모두에서 넘었으므로 " +
    "이 시험 범위에서는 충분히 정확하다고 판단합니다. 가설은 지지되었습니다.\n\n" +
    "test의 누설 205회 중 미탐은 0건, 정상 112회 중 오경보는 0건이었고, 약한 누설과 심한 누설을 바꿔 말한 오류도 0건이었습니다. " +
    "냉각기·밸브·축압기 조건까지 처음인 운전 83회에서도 오류는 0건이었습니다(test 뒤에 한 점검). " +
    "다만 같은 입력의 요약 특징 모델도 기준을 넘었기 때문에(macro-F1 0.991) 이것을 딥러닝만의 성과라고 말하기는 어렵습니다. " +
    "SDG 9.4 관점에서는 압력 센서 1개와 유량 센서 1개로 상태 기반 정비의 진단이 가능하다는 근거가 되지만, 에너지·비용 절감량은 재지 않았습니다.\n\n" +
    "앞으로는 test 그룹 수를 늘려 불확실성을 줄이고, 다른 장비에 같은 분할·평가 방식을 적용하고, 누설 정도를 연속값으로 추정하고, " +
    "10~20초 구간만으로도 진단되는지 확인하고, 점검·정지 비용으로 미탐·오경보 건수를 환산하려고 합니다. 감사합니다.");
  const LW = 6.1;
  box(s, MX, TOP, LW, 0.72, C.text2, { name: "결론 한 줄" });
  T(s, "이 시험 범위에서는 충분히 정확하다 — 가설 지지", { x: MX + 0.2, y: TOP, w: LW - 0.4, h: 0.72, fontSize: 17, bold: true, color: "FFFFFF", valign: "middle" });
  const items = [
    ["미탐·오경보", "누설 205회 중 미탐 0건, 정상 112회 중 오경보 0건 (seed 5개 모두)"],
    ["세 등급 구분", "약한↔심한 누설 혼동 0건, 등급별 F1 모두 1.000"],
    ["처음 보는 조건", "train에 없던 설정 조합 29개. 냉각기·밸브·축압기 조건까지 처음인 83회도 오류 0건 (test 뒤에 한 점검)"],
    ["기준 모델", "같은 입력의 요약 특징 모델도 기준을 넘었다(macro-F1 0.991). 딥러닝만의 성과라 말하기는 어렵다"],
    ["SDG 9.4", "압력 센서 1개와 유량 센서 1개로 상태 기반 정비의 진단이 가능하다는 근거. 에너지·비용 절감량은 재지 않았다"],
  ];
  const fy = TOP + 0.9;
  const fh = T(s, P(...items.map(([k, v], i) => [[`${i + 1}  ${k}: `, { bold: true, color: C.text2 }], [v, { paraSpaceAfter: 7 }]])),
    { x: MX, y: fy, w: LW, h: 4.2, fontSize: 14 });
  const sy = fy + fh + 0.3;
  box(s, MX, sy, LW, BOT - sy, TINT.gray, { name: "결과의 범위" });
  T(s, P(["결과의 범위", { bold: true, color: C.text2, fontSize: 13.5, paraSpaceAfter: 2 }],
         "같은 시험 장치에서 train에 없던 설정 조합 29개(운전 그룹 38개)로 잰 결과다. 다른 장비나 실제 공장에서는 검증하지 않았다. 누설은 연구자가 정한 3단계이고 실제 마모는 연속으로 진행한다."),
    { x: MX + 0.15, y: sy + 0.12, w: LW - 0.3, h: BOT - sy - 0.2, fontSize: 12.5, color: C.accent6 });
  const RX = MX + LW + 0.35, RW = W - MX - RX;
  T(s, "향후 개선 방향", { x: RX, y: TOP, w: RW, h: 0.4, fontSize: 16, bold: true, color: C.text2, valign: "middle" });
  table(s, [
    ["개선 방향", "구체적인 방법"],
    ["더 큰 test", "같은 장비의 추가 기록이나 다른 장비의 기록으로 test 그룹 수를 늘려 불확실성을 줄인다"],
    ["다른 장비·현장 검증", "다른 유압 장비의 기록에 같은 분할·평가 방식(설정 조합 단위 분할, 판단 기준)을 적용한다"],
    ["누설 정도를 연속값으로", "회귀 또는 순서형 분류로 바꾸고, 중간 단계의 누설 데이터를 확보한다"],
    ["더 짧은 구간으로 진단", "10~20초 구간만 넣어도 판단 기준을 넘는지 확인한다"],
    ["비용 대비 효과", "점검·정지 비용 자료로 미탐·오경보 건수를 비용으로 환산한다"],
  ], { x: RX, y: TOP + 0.48, w: RW, colW: [1.75, RW - 1.75], rowH: 0.42, colOpts: { 0: { bold: true } }, maxBottom: BOT });
}

// ---------------------------------------------------------------- XML repair
// pptxgenjs writes an <a:pPr> before every run of a paragraph; the schema allows one, as the first child, and PowerPoint
// may offer to repair the file. Keep the first and drop the rest. Also give each soft break the size of the run after it,
// so an empty break does not make its line taller than the text.
async function fixParagraphs(file) {
  const JSZip = require(require.resolve("jszip", { paths: [require.resolve("pptxgenjs")] }));
  const zip = await JSZip.loadAsync(fs.readFileSync(file));
  const PPR = /<a:pPr\b[^>]*?(?:\/>|>[\s\S]*?<\/a:pPr>)/g;
  let dropped = 0;
  for (const name of Object.keys(zip.files)) {
    if (!/^ppt\/(slides|slideLayouts|slideMasters)\/[^/]+\.xml$/.test(name)) continue;
    const xml = await zip.file(name).async("string");
    const out = xml.replace(/<a:p>([\s\S]*?)<\/a:p>/g, (_, inner) => {
      let kept = false;
      const body = inner.replace(PPR, (ppr, at) => {
        if (!kept && inner.slice(0, at).trim() === "") { kept = true; return ppr; }
        dropped += 1;
        return "";
      });
      return "<a:p>" + body.replace(/<a:br\/>(?=<a:r><a:rPr\b[^>]*?\bsz="(\d+)")/g, (m, sz) => `<a:br><a:rPr lang="ko-KR" sz="${sz}" dirty="0"/></a:br>`) + "</a:p>";
    });
    if (out !== xml) zip.file(name, out);
  }
  // zip.file() adds folder entries ("ppt/slides/"); they are not parts, so drop them again as apply_theme.js does.
  for (const name of Object.keys(zip.files)) if (zip.files[name].dir) delete zip.files[name];
  fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  return dropped;
}

// ---------------------------------------------------------------- build
async function main() {
  checkNumbers();
  slideCover();
  slideProblem();
  slideMethod();
  slideBackground();
  slideQuestion();
  slideDataset();
  slideCircuit();
  slideRawFiles();
  slideStructure();
  slidePreprocess();
  slideNormalisation();
  slideWhyCnn();
  slideModel();
  slideWalkthrough();
  slideDesign();
  slideSelection();
  slideResults();
  slideReliability();
  slideConclusion();
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  const dropped = await fixParagraphs(OUT);
  console.log(`wrote ${path.relative(ROOT, OUT)} (${(pres.slides || pres._slides).length} slides; removed ${dropped} repeated <a:pPr>)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
