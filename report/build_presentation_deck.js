// Build the presentation deck (발표, about 20 slides) from the team's outline
// (팀플/03_초안/유압 펌프 내부 누설 진단 딥러닝 모델 프로젝트.pptx, 2026-11-27) and the report.
// The deck was then edited by hand in Keynote: 팀플/01_발표자료/…_중간보고서.key is the final version, not this output.
//
//   NODE_PATH=report/node_modules node report/build_presentation_deck.js      (run from the project root)
//
// Writes report/발표_유압펌프_내부누설진단.pptx. It never touches the other decks in report/ or anything in 팀플/.
// Outline rules from the team (kept here so a rebuild does not drift from them):
//   - 8 parts: 문제 정의, 문제 해결 방법, 주제 설명, 데이터셋, 딥러닝 모델, 실험, 결론 및 향후 개선 방향, 소프트웨어 공학.
//   - The topic is building a deep-learning model that diagnoses internal leakage from pressure and flow time series.
//     No sensor-comparison purpose, no comparison conditions, no summary-feature baselines; only the pressure+flow 1D CNN.
//   - Prior research is not discussed. The model figure is drawn by us in the style of a published 1D CNN figure
//     (Cacciari & Ranfagni 2024, Applied Sciences 14(18) 8500, Fig. 2, CC BY 4.0).
//   - Preprocessing shows the report's steps 1, 3 and 4 only (quality check, group split, per-time-step normalisation);
//     on the slides they are numbered ①②③. The report's column-name tables 1-3 are not shown.
// Every number on a slide comes from the report or the saved results; checkNumbers() stops the build when the result
// files no longer say what the slides say. The raw-file slide reads the first rows of the official files at build time.
"use strict";
const fs = require("fs");
const path = require("path");
const pptxgen = require("pptxgenjs");
const imageSize = require("image-size");
const { applyTheme } = require("./apply_theme.js");

const TEAM = { name: "산공 F4", members: "김주연 · 유부일 · 정재원 · 최승현" };

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(__dirname, "발표_유압펌프_내부누설진단.pptx");
const FIG = (f) => path.join(ROOT, "figures", f);
const DOC = (f) => path.join(ROOT, "figures", "doc", f);
const ASSET = (f) => path.join(__dirname, "assets", f);
const RAW = (f) => path.join(ROOT, "data", "raw", "extracted", f);

// ---------------------------------------------------------------- numbers that come from the saved results
function readCsv(file) {
  const lines = fs.readFileSync(file, "utf8").trim().split(/\r?\n/);
  const head = lines[0].split(",");
  return lines.slice(1).map((l) => {
    // initial_table.csv quotes its list columns; they are not needed here, so split before the first quote.
    const cells = l.split('"')[0].split(",");
    return Object.fromEntries(head.map((h, i) => [h, cells[i]]));
  });
}
function checkNumbers() {
  const j = JSON.parse(fs.readFileSync(path.join(ROOT, "results", "final", "criteria_test.json"), "utf8"));
  const m = j.main, c = j.criteria;
  const runs = JSON.parse(fs.readFileSync(path.join(ROOT, "results", "final", "runs.json"), "utf8"));
  const pf = [0, 1, 2, 3, 4].map((s) => runs[`CNN_PF_seed${s}`]);
  const init = Object.fromEntries(readCsv(path.join(ROOT, "results", "initial", "initial_table.csv")).map((r) => [r.tag, r]));
  const f3 = (v) => Number(v).toFixed(3);
  const val = (tag) => `${f3(init[tag].val_f1_mean)} ± ${f3(init[tag].val_f1_sd)}`;
  const pred = fs.readFileSync(path.join(ROOT, "results", "final", "predictions_all.csv"), "utf8").trim().split(/\r?\n/).slice(1);
  const bySeed = {};
  for (const l of pred) {
    const r = l.split(",");
    if (r[0] !== "CNN_PF" || r[2] !== "test") continue;
    bySeed[r[1]] = bySeed[r[1]] || { n: 0, ok: 0 };
    bySeed[r[1]].n += 1;
    if (r[4] === r[5]) bySeed[r[1]].ok += 1;
  }
  const split = JSON.parse(fs.readFileSync(path.join(ROOT, "results", "split_summary.json"), "utf8"));
  const expect = [
    ["criteria 0.99 / 0.95 / 0.95 x3", c.leak_recall === 0.99 && c.leak_precision === 0.95 && c.f1_normal === 0.95 && c.f1_weak === 0.95 && c.f1_severe === 0.95],
    ["rule: every seed meets every criterion", j.rule === "every seed meets every criterion"],
    ["test 317 = 112 + 102 + 103", j.n_test.total === 317 && j.n_test.normal === 112 && j.n_test.weak === 102 && j.n_test.severe === 103],
    ["CNN_PF: 5 seeds, meets all", m.model === "CNN_PF" && m.n_runs === 5 && m.meets_all === true],
    ["CNN_PF: every metric 1.000 in every seed", ["leak_recall", "leak_precision", "f1_normal", "f1_weak", "f1_severe", "macro_f1"].every((k) => m[k].min === 1)],
    ["CNN_PF: 0 missed / 0 false alarms / 0 confusions", m.missed_leaks.max === 0 && m.false_alarms.max === 0 && m.severity_confusions.max === 0],
    ["CNN_PF: accuracy 317/317 in seeds 0-4", Object.keys(bySeed).length === 5 && Object.values(bySeed).every((s) => s.n === 317 && s.ok === 317)],
    ["CNN_PF: selected epochs 49 56 58 60 56", pf.map((r) => r.best_epoch).join(" ") === "49 56 58 60 56"],
    ["CNN_PF: 88,387 parameters", pf.every((r) => r.n_params === 88387)],
    ["CNN_PF: about 37 s per training run", Math.round(pf.reduce((a, r) => a + r.train_time_s, 0) / 5) === 37],
    ["validation: first model 0.995 ± 0.002", val("E1_PF") === "0.995 ± 0.002"],
    ["validation: per-time-step 1.000 ± 0.000", val("E2_PF") === "1.000 ± 0.000"],
    ["validation: late fusion 0.993 ± 0.003", val("E3_PF_late") === "0.993 ± 0.003"],
    ["validation: augmentation 0.995 ± 0.005", val("E4_PF") === "0.995 ± 0.005"],
    ["validation: 100 epochs 1.000 ± 0.000", val("E5_PF") === "1.000 ± 0.000"],
    ["split: 194 groups, 144 units, 1,582 / 306 / 317", split.n_groups_contiguous === 194 && split.n_setting_units === 144 &&
      split.per_split.train.cycles_total === 1582 && split.per_split.val.cycles_total === 306 && split.per_split.test.cycles_total === 317],
    ["split: no group or setting overlap", Object.values(split.group_overlap_between_splits).every((v) => v === 0) && Object.values(split.setting_overlap_between_splits).every((v) => v === 0)],
  ];
  const bad = expect.filter(([, ok]) => !ok).map(([what]) => what);
  if (bad.length) throw new Error("the saved results no longer match the slides: " + bad.join("; "));
}

// First rows of an official whitespace-separated file, read from the start of the file only (PS1.txt is 91 MB).
function rawRows(file, nRows) {
  const fd = fs.openSync(file, "r");
  const buf = Buffer.alloc(700000);
  const len = fs.readSync(fd, buf, 0, buf.length, 0);
  fs.closeSync(fd);
  const lines = buf.toString("utf8", 0, len).split(/\r?\n/).slice(0, nRows);
  return lines.map((l) => l.trim().split(/\s+/));
}

// ---------------------------------------------------------------- theme and frame
const THEME = {
  name: "Hydraulic Leak Presentation",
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
const MONO = "Courier New";
const TINT = { blue: "E7F1FB", orange: "F9ECE7", green: "E5F4E4", gray: "F0EFEC", amber: "F9EEDA", red: "FBEBEB", line: "D9D8D2",
  teal: "E3EEF0", train: "E1E0D9", val: "CDE2FB", test: "FBD9CA" };
const INK = { blue: "1F5FAE", orange: "B5481F", green: "137A55", red: "B22F23", amber: "8A5A00", faint: "8A8984", onDark: "A9BCC6",
  flag: "F2B84B", teal: "1D5C6B" };
const SDG9 = "FD6925"; // the SDG 9 icon's own orange

const pres = new pptxgen();
pres.layout = "LAYOUT_WIDE"; // 13.333 x 7.5 in
pres.title = "압력·유량 시계열 데이터를 이용한 유압 펌프 내부 누설 진단 딥러닝 프로젝트";
pres.subject = "경희대학교 인공지능 팀 프로젝트 발표";
pres.author = TEAM.name;
pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const C = pres.SchemeColor;
const SH = pres.ShapeType;

const W = 13.333, MX = 0.6, CW = W - 2 * MX; // content width 12.133
const TOP = 1.7, BOT = 6.95;                  // body area of a content slide
const SECTIONS = ["", "문제 정의", "문제 해결 방법", "주제 설명", "데이터셋", "딥러닝 모델", "실험", "결론 및 향후 개선 방향", "소프트웨어 공학"];

// Eight numbered dots at the top right of every content slide: the outline, current part filled.
function outlineDots(current, dark) {
  const d = 0.3, gap = 0.1, n = SECTIONS.length - 1, x0 = W - MX - (n * d + (n - 1) * gap);
  return SECTIONS.slice(1).map((name, i) => {
    const on = i + 1 === current;
    const fill = on ? (dark ? SDG9 : C.text2) : (dark ? "24485A" : TINT.gray);
    const edge = on ? fill : (dark ? "3A6275" : TINT.line);
    return { text: { text: String(i + 1), options: {
      shape: SH.ellipse, x: x0 + i * (d + gap), y: 0.36, w: d, h: d, objectName: `outline ${i + 1} ${name}`,
      fill: { color: fill }, line: { color: edge, width: 0.75 },
      fontFace: FONT, fontSize: 11, bold: on, color: on ? "FFFFFF" : (dark ? INK.onDark : INK.faint), align: "center", valign: "middle", margin: 0 } } };
  });
}
const titleBox = (color) => ({ placeholder: { options: { name: "title", type: "title", x: MX, y: 0.72, w: CW, h: 0.8, fontFace: FONT, lang: "ko-KR",
  fontSize: 30, bold: true, color, align: "left", valign: "middle", margin: 0 }, text: "" } });

pres.defineSlideMaster({
  title: "COVER",
  background: { color: C.text2 },
  objects: [
    { placeholder: { options: { name: "title", type: "title", x: 0.8, y: 1.25, w: 11.6, h: 2.5, fontFace: FONT, lang: "ko-KR",
      fontSize: 42, bold: true, color: C.background1, align: "left", valign: "bottom", margin: 0, lineSpacingMultiple: 1.1 }, text: "" } },
  ],
});
pres.defineSlideMaster({
  title: "TOC",
  background: { color: C.background1 },
  slideNumber: { x: W - MX - 0.7, y: 7.03, w: 0.7, h: 0.3, fontFace: FONT, fontSize: 11, color: INK.faint, align: "right" },
  objects: [titleBox(C.text1)],
});
for (let s = 1; s <= 8; s++) {
  pres.defineSlideMaster({
    title: `SEC${s}`,
    background: { color: C.background1 },
    slideNumber: { x: W - MX - 0.7, y: 7.03, w: 0.7, h: 0.3, fontFace: FONT, fontSize: 11, color: INK.faint, align: "right" },
    objects: [...outlineDots(s, false), titleBox(C.text1)],
  });
}
// Dark variant for the conclusion slide.
pres.defineSlideMaster({
  title: "SEC7D",
  background: { color: C.text2 },
  slideNumber: { x: W - MX - 0.7, y: 7.03, w: 0.7, h: 0.3, fontFace: FONT, fontSize: 11, color: INK.onDark, align: "right" },
  objects: [...outlineDots(7, true), titleBox(C.background1)],
});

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

// ---------------------------------------------------------------- slide frame and drawing helpers
let section = 0;
function contentSlide(sec, kicker, title, notes, o = {}) {
  const name = `${sec} ${SECTIONS[sec]}`;
  if (sec !== section) { pres.addSection({ title: name }); section = sec; }
  const s = pres.addSlide({ masterName: o.master || `SEC${sec}`, sectionTitle: name });
  slideNo += 1;
  T(s, kicker, { x: MX, y: 0.34, w: 8.6, h: 0.34, fontSize: 14, bold: true, color: o.dark ? INK.onDark : C.accent6, valign: "middle", objectName: "kicker" });
  const tw = widthIn(title, 30, true);
  if (tw > CW * 0.96) console.warn(`  title too long on slide ${slideNo}: ${tw.toFixed(2)} in of ${CW.toFixed(2)}`);
  s.addText(title, { placeholder: "title" });
  s.addNotes(notes);
  return s;
}
// Straight line from (x1, y1) to (x2, y2); an arrowhead at the end unless o.arrow === false.
function line(s, x1, y1, x2, y2, o = {}) {
  const opts = { x: Math.min(x1, x2), y: Math.min(y1, y2), w: Math.abs(x2 - x1), h: Math.abs(y2 - y1),
    line: { color: o.color || "8A8984", width: o.width || 1.5 }, objectName: o.name };
  if (x2 < x1) opts.flipH = true;
  if (y2 < y1) opts.flipV = true;
  if (o.dash) opts.line.dashType = o.dash;
  if (o.arrow !== false) opts.line.endArrowType = "triangle";
  s.addShape(SH.line, opts);
}
// Picture scaled to fit inside bw x bh, centred horizontally unless align says otherwise.
function fit(s, file, x, y, bw, bh, alt, align) {
  const d = dims(file), k = Math.min(bw / d.w, bh / d.h), w = d.w * k, h = d.h * k;
  const px = align === "left" ? x : align === "right" ? x + bw - w : x + (bw - w) / 2;
  s.addImage({ path: file, x: px, y, w, h, altText: alt });
  return { x: px, y, w, h };
}
function chip(s, text, x, y, w, h, fill, color, o = {}) {
  s.addText(text, { shape: SH.roundRect, rectRadius: 0.06, x, y, w, h, fill: { color: fill }, line: { color: fill, width: 0.75 },
    fontFace: FONT, lang: "ko-KR", fontSize: o.fontSize || 13, bold: o.bold ?? true, color, align: "center", valign: "middle", margin: 0,
    objectName: o.name || `label ${text}` });
}
function numCircle(s, n, x, y, d, fill, color, size) {
  s.addText(String(n), { shape: SH.ellipse, x, y, w: d, h: d, fill: { color: fill }, line: { color: fill, width: 0.75 },
    fontFace: FONT, fontSize: size || 14, bold: true, color: color || "FFFFFF", align: "center", valign: "middle", margin: 0, objectName: `number ${n}` });
}
// Rounded box with centred text (flow diagrams). text: string or array of lines.
function tbox(s, x, y, w, h, fill, text, o = {}) {
  box(s, x, y, w, h, fill, { border: o.border, name: o.name });
  const pad = o.pad ?? 0.12;
  T(s, text, { x: x + pad, y: y + 0.05, w: w - 2 * pad, h: h - 0.1, fontSize: o.fontSize || 14, align: o.align || "center",
    valign: "middle", color: o.color || C.text1, bold: o.bold });
}
function rarrow(s, x, y, w, h, color) {
  s.addShape(SH.rightArrow, { x, y, w, h, fill: { color: color || "B4B2A9" }, line: { color: color || "B4B2A9", width: 0.5 }, objectName: "arrow" });
}
function sub(s, text, x, y, w, o = {}) {
  T(s, text, { x, y, w, h: o.h || 0.38, fontSize: o.size || 18, bold: true, color: o.color || C.text2, valign: "middle" });
}
// Big number with a label and a line under it.
function stat(s, x, y, w, h, value, label, subText, o = {}) {
  box(s, x, y, w, h, o.fill || TINT.green, { name: `stat ${label}` });
  T(s, value, { x: x + 0.22, y: y + 0.1, w: w - 0.44, h: 0.72, fontSize: o.vsize || 36, bold: true, color: o.vcolor || INK.green, valign: "middle" });
  T(s, label, { x: x + 0.22, y: y + 0.84, w: w - 0.44, h: 0.32, fontSize: 15, bold: true, color: o.lcolor || C.text1 });
  T(s, subText, { x: x + 0.22, y: y + 1.17, w: w - 0.44, h: h - 1.22, fontSize: 12.5, color: o.scolor || C.accent6 });
}
// ---- pieces of the 1D CNN figure, drawn in the style of Cacciari & Ranfagni (2024) Fig. 2:
// a signal is a strip of cells, one strip per channel; a feature map is a stack of such strips.
function cells(s, x, y, w, h, fills, edge, name, vertical) {
  const n = fills.length;
  fills.forEach((f, i) => s.addShape(SH.rect, vertical
    ? { x, y: y + (i * h) / n, w, h: h / n, fill: { color: f }, line: { color: edge, width: 0.5 }, objectName: `${name} ${i + 1}` }
    : { x: x + (i * w) / n, y, w: w / n, h, fill: { color: f }, line: { color: edge, width: 0.5 }, objectName: `${name} ${i + 1}` }));
}
const LAYER = 0.045; // offset between stacked channel strips
function fmap(s, x, y, w, h, layers, pal, nCells, name) {
  for (let i = layers - 1; i >= 1; i--) {
    s.addShape(SH.rect, { x: x + i * LAYER, y: y - i * LAYER, w, h, fill: { color: pal.back[i % pal.back.length] },
      line: { color: pal.edge, width: 0.5 }, objectName: `${name} channel ${i + 1}` });
  }
  const front = Array.from({ length: nCells }, (_, i) => pal.front[(i * 7 + layers) % pal.front.length]);
  cells(s, x, y, w, h, front, pal.edge, `${name} channel 1 cell`);
}
// Gray cells from real values: darker = larger, like the input strip I(i) of the reference figure.
function grayStrip(values, n) {
  const pick = Array.from({ length: n }, (_, i) => Number(values[Math.floor(((i + 0.5) * values.length) / n)]));
  const lo = Math.min(...pick), hi = Math.max(...pick);
  return pick.map((v) => {
    const t = hi > lo ? (v - lo) / (hi - lo) : 0.5;
    const g = Math.round(238 - t * 170).toString(16).padStart(2, "0").toUpperCase();
    return g + g + g;
  });
}

// ================================================================ 1. cover
function slideCover() {
  pres.addSection({ title: "표지" });
  const s = pres.addSlide({ masterName: "COVER", sectionTitle: "표지" });
  s.addText([
    { text: "압력·유량 시계열 데이터를 이용한", options: { breakLine: true } },
    { text: "유압 펌프 내부 누설 진단 딥러닝 프로젝트", options: {} },
  ], { placeholder: "title" });
  T(s, TEAM.name, { x: 0.8, y: 4.25, w: 8, h: 0.6, fontSize: 30, bold: true, color: "FFFFFF" });
  T(s, TEAM.members, { x: 0.8, y: 4.92, w: 10, h: 0.5, fontSize: 20, color: INK.onDark });
  s.addImage({ path: ASSET("web_images/sdg09_icon.png"), x: 0.8, y: 5.75, w: 1.0, h: 1.0, altText: "SDG 9 아이콘: 산업, 혁신, 기반시설" });
  T(s, "SDG 9", { x: 2.0, y: 5.8, w: 3, h: 0.48, fontSize: 24, bold: true, color: "FFFFFF" });
  T(s, "산업, 혁신, 기반시설", { x: 2.0, y: 6.3, w: 4, h: 0.4, fontSize: 15, color: INK.onDark });
  s.addNotes("안녕하세요, 산공 F4입니다. 저희는 압력·유량 시계열 데이터로 유압 펌프의 내부 누설을 진단하는 딥러닝 모델을 만들었습니다. 이 주제는 SDG 9(산업, 혁신, 기반시설)와 이어집니다.");
}

// ================================================================ 2. table of contents
function slideToc() {
  pres.addSection({ title: "목차" });
  const s = pres.addSlide({ masterName: "TOC", sectionTitle: "목차" });
  slideNo += 1;
  s.addText("목차", { placeholder: "title" });
  const items = [
    ["문제 정의", "SDG 9와 우리가 정의한 문제"],
    ["문제 해결 방법", "딥러닝 진단의 의의, 학습·활용 방법, 평가 지표"],
    ["주제 설명", "배경지식과 연구 질문"],
    ["데이터셋", "선정 이유, 파일 구조, 원본 데이터, 전처리"],
    ["딥러닝 모델", "1D CNN 설계 이유, 구조, 학습 설정"],
    ["실험", "실험 설계, validation 결정, test 성능"],
    ["결론 및 향후 개선 방향", "결론, 발견한 문제점과 개선 방안"],
    ["소프트웨어 공학", "문제 정의부터 유지보수까지 7단계"],
  ];
  const gap = 0.3, cw = (CW - 3 * gap) / 4, ch = 2.3;
  items.forEach(([name, desc], i) => {
    const x = MX + (i % 4) * (cw + gap), y = 1.85 + Math.floor(i / 4) * (ch + 0.3);
    box(s, x, y, cw, ch, TINT.gray, { name: `part ${i + 1}` });
    numCircle(s, i + 1, x + 0.22, y + 0.22, 0.58, C.text2, "FFFFFF", 18);
    T(s, name, { x: x + 0.22, y: y + 0.92, w: cw - 0.44, h: 0.78, fontSize: 19, bold: true });
    T(s, desc, { x: x + 0.22, y: y + 1.68, w: cw - 0.44, h: 0.56, fontSize: 13, color: C.accent6 });
  });
  s.addNotes("발표는 여덟 부분입니다. 문제 정의와 해결 방법, 주제 설명을 먼저 하고, 데이터셋과 딥러닝 모델, 실험 결과를 보인 뒤 결론과 소프트웨어 공학 과정으로 마칩니다.");
}

// ================================================================ 3. 문제 정의
function slideProblem() {
  const s = contentSlide(1, "1  문제 정의", "보이지 않는 내부 누설을 제때 찾아 낭비를 줄인다",
    "SDG 9의 세부목표 9.4는 이미 있는 설비를 고쳐 자원을 효율적으로 쓰자는 목표입니다. 유압 펌프의 내부 누설은 기름이 펌프 안에서 새기 때문에 눈으로 볼 수 없습니다. 그래서 언제 점검해야 할지 알기 어렵고, 저희는 압력·유량 센서 데이터로 펌프 상태를 세 등급으로 진단하는 것을 목표로 정했습니다.");
  const LX = MX, LW = 5.1;
  sub(s, "SDG 9란?", LX, TOP, LW);
  s.addImage({ path: ASSET("web_images/sdg09_icon.png"), x: LX, y: TOP + 0.48, w: 1.22, h: 1.22, altText: "SDG 9 아이콘" });
  T(s, P(["UN 지속가능발전목표 9번", { fontSize: 12.5, color: C.accent6, paraSpaceAfter: 2 }],
    ["산업, 혁신, 기반시설", { fontSize: 19, bold: true, paraSpaceAfter: 3 }],
    ["회복력 있는 기반시설을 만들고, 포용적이고 지속가능한 산업화를 촉진하며, 혁신을 장려한다.", { fontSize: 12.5 }]),
  { x: LX + 1.4, y: TOP + 0.42, w: LW - 1.4, h: 1.38 });
  let y = TOP + 1.9;
  y += card(s, LX, y, LW, null, TINT.gray, "세부목표 9.4", "2030년까지 기반시설을 개선하고 산업을 개조(retrofit)해 지속가능하게 만든다. 자원 이용 효율을 높이고 깨끗한 기술과 공정을 더 많이 쓴다.") + 0.14;
  y += card(s, LX, y, LW, null, TINT.orange, "우리 프로젝트와의 관계", "이미 설치된 유압 설비에 센서 진단을 더해, 필요한 때에만 점검·교체하게 돕는다.", { titleColor: INK.orange }) + 0.12;
  caption(s, "SDG 아이콘: UN SDG 웹사이트, 정보 제공 목적으로 사용. The content of this publication has not been approved by the United Nations and does not reflect the views of the United Nations or its officials or Member States.",
    LX, y, LW, BOT - y, { fontSize: 10 });

  const RX = 6.1, RW = W - MX - RX;
  sub(s, "우리가 정의한 문제", RX, TOP, RW);
  T(s, "유압 펌프 안쪽 부품이 닳으면 기름이 펌프 안에서 새는 내부 누설이 생긴다. 기름이 밖으로 새지 않아 눈으로 볼 수 없으므로, 센서 기록만 보고 누설이 있는지와 얼마나 심한지를 판단해야 한다.",
    { x: RX, y: TOP + 0.48, w: RW, h: 1.05, fontSize: 15 });
  const cw2 = (RW - 0.25) / 2;
  card(s, RX, TOP + 1.6, cw2, 1.42, TINT.red, "문제", "내부 누설을 겉으로 볼 수 없어, 언제 점검해야 할지 판단하기 어렵다.", { titleColor: INK.red });
  card(s, RX + cw2 + 0.25, TOP + 1.6, cw2, 1.42, TINT.green, "목표", "압력·유량 센서 데이터로 펌프 상태를 정상 · 약한 누설 · 심한 누설 중 하나로 진단한다.", { titleColor: INK.green });
  const py = TOP + 3.18, ph = 1.55;
  const a = img(s, ASSET("web_images/excavator.jpg"), RX, py, null, ph, "유압으로 팔을 움직이는 굴착기");
  img(s, ASSET("web_images/hydraulic_power_unit.jpg"), RX + a.w + 0.2, py, null, ph, "유압 동력 장치와 유압 실린더");
  caption(s, "유압 설비의 예. 왼쪽: 유압으로 팔을 움직이는 굴착기(Matthew T Rader, CC BY-SA 4.0). 오른쪽: 유압 동력 장치와 실린더(Spielvogel, CC0). 출처: Wikimedia Commons.",
    RX, py + ph + 0.07, RW, BOT - (py + ph + 0.07), { fontSize: 10.5 });
}

// ================================================================ 4. 문제 해결 방법: 의의, 학습·활용
function slideMethod() {
  const s = contentSlide(2, "2  문제 해결 방법", "새 기계 없이, 센서와 소프트웨어만 더해 진단한다",
    "해결 수단은 센서 기록으로 펌프 상태를 판단하는 딥러닝 모델입니다. 새 기계를 들이지 않고 이미 있는 센서와 소프트웨어만 더하므로 비용 효율적입니다. 학습 단계에서는 과거 운전 기록과 정답 등급으로 모델을 학습하고, 활용 단계에서는 새 운전의 60초 기록을 넣어 정상·약한 누설·심한 누설 중 하나를 고릅니다. 담당자는 누설로 판단된 때에만 점검하면 됩니다.");
  box(s, MX, TOP, CW, 1.12, TINT.blue, { name: "significance" });
  chip(s, "의의", MX + 0.25, TOP + 0.31, 0.95, 0.5, C.accent1, "FFFFFF", { fontSize: 16 });
  T(s, "해결 수단은 센서 기록으로 유압 펌프 상태를 판단하는 딥러닝 모델이다. 새 기계를 들이지 않고 설비에 이미 달린 센서와 소프트웨어만 더해 구현하므로, 비용 효율적으로 내부 누설을 진단할 수 있다.",
    { x: MX + 1.45, y: TOP + 0.1, w: CW - 1.7, h: 0.92, fontSize: 16, valign: "middle" });
  sub(s, "딥러닝 모델 학습 및 실제 활용 방법", MX, TOP + 1.38, CW);
  const lane = (y, label, fill, ink, boxes) => {
    chip(s, label, MX, y + 0.31, 1.15, 0.55, ink, "FFFFFF", { fontSize: 15 });
    const x0 = MX + 1.35, aw = 0.42, step = 0.14, bw = (W - MX - x0 - 2 * (aw + 2 * step)) / 3;
    boxes.forEach((t, i) => {
      const x = x0 + i * (bw + aw + 2 * step);
      tbox(s, x, y, bw, 1.17, fill, t, { fontSize: 14 });
      if (i < boxes.length - 1) rarrow(s, x + bw + step, y + 0.41, aw, 0.35);
    });
  };
  lane(TOP + 1.88, "① 학습", TINT.gray, C.text2, [
    ["과거 운전 기록 2,205회", "60초 압력·유량 파형 + 정답 등급"],
    "딥러닝 모델(1D CNN)이 파형과 정답 등급의 관계를 학습한다",
    "학습을 마친 모델을 저장한다",
  ]);
  lane(TOP + 3.28, "② 활용", TINT.orange, C.accent2, [
    "새 운전 60초 동안 압력 센서와 유량 센서가 값을 기록한다",
    "학습된 모델이 정상 · 약한 누설 · 심한 누설 중 하나를 고른다",
    "담당자는 펌프를 직접 열지 않고, 누설일 때만 점검한다",
  ]);
  T(s, [{ text: "효과  ", options: { bold: true, color: INK.green } },
    { text: "필요한 때에만 점검해, 더 효율적인 설비 시스템을 만들 수 있다.", options: {} }],
  { x: MX, y: TOP + 4.68, w: CW, h: 0.45, fontSize: 16 });
}

// ================================================================ 5. 평가 지표
function slideMetrics() {
  const s = contentSlide(2, "2  문제 해결 방법 · 평가 지표", "진단 결과의 네 가지 경우와 평가 지표",
    "진단이 쓸모 있으려면 맞아야 합니다. 누설 있음을 양성, 정상을 음성으로 두면 결과는 네 칸으로 나뉩니다. 누설을 놓치는 미탐(FN)은 큰 고장으로 이어지고, 정상을 누설로 보는 오경보(FP)는 불필요한 정지와 분해 점검을 만듭니다. 미탐은 재현율로, 오경보는 정밀도로 재고, 둘을 함께 F1으로, 세 등급 전체를 macro-F1로 봅니다.");
  const x0 = MX, labW = 1.05, cellW = 2.35, cellH = 1.6, headH = 0.42, gx = 0.1;
  T(s, "모델의 판단", { x: x0 + labW, y: TOP - 0.04, w: 2 * cellW + gx, h: 0.36, fontSize: 14, bold: true, align: "center", color: C.accent6 });
  const cx = [x0 + labW, x0 + labW + cellW + gx];
  const hy = TOP + 0.36, cy = [hy + headH + 0.08, hy + headH + 0.08 + cellH + gx];
  chip(s, "누설 있음 (양성)", cx[0], hy, cellW, headH, C.text2, "FFFFFF", { fontSize: 13.5 });
  chip(s, "정상 (음성)", cx[1], hy, cellW, headH, C.text2, "FFFFFF", { fontSize: 13.5 });
  T(s, ["실제", "누설"], { x: x0, y: cy[0], w: labW - 0.12, h: cellH, fontSize: 14, bold: true, valign: "middle", align: "center" });
  T(s, ["실제", "정상"], { x: x0, y: cy[1], w: labW - 0.12, h: cellH, fontSize: 14, bold: true, valign: "middle", align: "center" });
  const cell = (x, y, fill, ink, head, what, then) => {
    box(s, x, y, cellW, cellH, fill, { name: head });
    T(s, P([head, { bold: true, color: ink, fontSize: 15, paraSpaceAfter: 5 }], [what, { fontSize: 13.5, paraSpaceAfter: 5 }], [then, { fontSize: 12.5, color: C.accent6 }]),
      { x: x + 0.15, y: y + 0.13, w: cellW - 0.3, h: cellH - 0.2 });
  };
  cell(cx[0], cy[0], TINT.green, INK.green, "TP 참 양성", "누설을 누설로 맞혔다", "→ 필요한 점검을 제때 한다");
  cell(cx[1], cy[0], TINT.red, INK.red, "FN 거짓 음성 = 미탐", "누설을 정상으로 놓쳤다", "→ 효율이 떨어진 채 운전, 큰 고장 위험");
  cell(cx[0], cy[1], TINT.amber, INK.amber, "FP 거짓 양성 = 오경보", "정상을 누설로 판단했다", "→ 멀쩡한 설비를 멈추고 분해 점검");
  cell(cx[1], cy[1], TINT.green, INK.green, "TN 참 음성", "정상을 정상으로 맞혔다", "→ 그대로 유압 펌프를 계속 운전한다");
  caption(s, "누설 있음(약한·심한 누설)을 양성, 정상을 음성으로 둔다. 등급이 셋이라 약한 누설과 심한 누설을 바꿔 말하는 ‘등급 혼동’도 따로 센다.",
    x0, cy[1] + cellH + 0.12, labW + 2 * cellW + gx, 0.55, { fontSize: 11.5 });

  const RX = 6.75, RW = W - MX - RX;
  sub(s, "미탐과 오경보를 재는 지표", RX, TOP - 0.04, RW, { size: 17 });
  const th = table(s, [
    ["지표", "계산", "뜻"],
    ["재현율 (recall)", "TP ÷ (TP + FN)", "실제 누설 중 잡은 비율. 미탐이 적을수록 높다"],
    ["정밀도 (precision)", "TP ÷ (TP + FP)", "누설이라 한 것 중 진짜 누설의 비율. 오경보가 적을수록 높다"],
    ["F1", "2 × 정밀도 × 재현율 ÷ (정밀도 + 재현율)", "재현율과 정밀도를 함께 본 값(조화평균)"],
    ["macro-F1", "세 등급 F1의 단순 평균", "수가 적은 누설 등급도 정상과 같은 무게로 본다"],
    ["정확도 (accuracy)", "맞힌 운전 수 ÷ 전체 운전 수", "전체 운전 중 맞힌 비율"],
  ], { x: RX, y: TOP + 0.4, w: RW, colW: [1.6, 2.05, RW - 3.65], fontSize: 13, rowH: 0.52, colOpts: { 0: { bold: true } }, maxBottom: BOT - 0.75 });
  card(s, RX, TOP + 0.4 + th + 0.22, RW, null, TINT.gray, null, [
    [["예  ", { bold: true, fontSize: 14 }], ["누설 운전 100회 중 95회를 잡고 5회를 놓치면", { fontSize: 14 }]],
    [["재현율 = 95 ÷ 100 = 0.95", { fontSize: 14, bold: true, color: INK.blue }]],
  ]);
}

// ================================================================ 6. 배경지식
function slideBackground() {
  const s = contentSlide(3, "3  주제 설명 · 배경지식", "배경지식: 유압 펌프, 내부 누설, 압력과 유량",
    "유압 펌프는 모터의 회전을 기름의 흐름으로 바꿉니다. 기어 펌프는 두 기어가 흡입구의 기름을 토출구로 밀어냅니다. 내부 누설은 고압 쪽 기름이 펌프 안 틈새로 저압 쪽에 되돌아가는 것이라 밖에서 보이지 않습니다. 되돌아간 만큼 펌프가 내보내는 유량이 줄기 때문에, 유량계와 압력 센서의 기록에 누설의 흔적이 남습니다.");
  const gap = 0.35, cw = (CW - 2 * gap) / 3, ih = 1.98, iy = TOP + 0.55, ty = iy + ih + 0.14;
  const cols = [
    { head: "유압 펌프", file: ASSET("web_images/gear_pump_exploded.png"), alt: "외접 기어 펌프 분해도", body: [
      [["유압 펌프", { bold: true }], ["는 모터의 회전을 기름의 흐름으로 바꿔 기계에 힘을 보낸다.", {}]],
      "기어 펌프는 두 기어가 흡입구(Suction port, 저압)의 기름을 토출구(Pressure port, 고압)로 밀어낸다.",
    ] },
    { head: "누설 · 내부 누설", file: ASSET("paper_figures/szwemin2021_fig12.png"), alt: "외접 기어 펌프 안의 누설 흐름(파란 화살표)", body: [
      [["누설", { bold: true }], ["은 기름이 원래 길이 아닌 곳으로 새는 것이다. 밖으로 새면 기름 자국이 보인다.", {}]],
      [["내부 누설", { bold: true }], ["은 고압 쪽 기름이 펌프 안 틈새(파란 화살표)로 저압 쪽에 되돌아가는 것이다. 밖에서 보이지 않는다.", {}]],
    ] },
    { head: "압력 · 유량 · 유량계", file: DOC("r2_sensors.png"), alt: "(가) 산업용 압력 센서, (나) 터빈 유량계 구조", body: [
      [["압력(bar)", { bold: true }], ["은 기름이 누르는 힘이다(1 bar ≈ 대기압).", {}]],
      [["유량(L/min)", { bold: true }], ["은 1분 동안 흐른 기름의 부피다.", {}]],
      [["유량계", { bold: true }], ["는 유량을 재는 센서다(나: 터빈 유량계).", {}]],
    ] },
  ];
  cols.forEach((c, i) => {
    const x = MX + i * (cw + gap);
    chip(s, c.head, x, TOP, cw, 0.42, C.text2, "FFFFFF", { fontSize: 15 });
    fit(s, c.file, x, iy, cw, ih, c.alt);
    T(s, P(...c.body.map((b) => (typeof b === "string" ? [b, { paraSpaceAfter: 4 }] : b.map(([t, o], k) => [t, Object.assign({}, o, k === 0 ? { paraSpaceAfter: 4 } : {})])))),
      { x, y: ty, w: cw, h: 6.0 - ty, fontSize: 13 });
  });
  box(s, MX, 6.04, CW, 0.5, TINT.blue, { name: "key relation" });
  T(s, [{ text: "핵심 관계  ", options: { bold: true, color: INK.blue } },
    { text: "실제 유량 = 이론 유량 − 누설 유량. 내부 누설이 늘면 펌프가 내보내는 유량이 준다(예: 10 L/min − 0.3 L/min = 9.7 L/min).", options: {} }],
  { x: MX + 0.2, y: 6.07, w: CW - 0.4, h: 0.44, fontSize: 14, valign: "middle" });
  caption(s, "그림 출처: 기어 펌프 분해도 Wikimedia Commons(Д.Ильин·Duk·cmglee, CC BY-SA 4.0) · 누설 흐름 Szwemin & Fiebig (2021), Energies 14(15) 4468, Fig. 12(CC BY 4.0) · 압력 센서 Weberman2010(CC BY-SA 4.0), 터빈 유량계 Ruben Castelnuovo(CC BY-SA 3.0), Wikimedia Commons",
    MX, 6.6, CW, 0.38, { fontSize: 10 });
}

// ================================================================ 7. 연구 질문
function slideQuestion() {
  const s = contentSlide(3, "3  주제 설명 · 연구 질문", "연구 질문과 성공 기준",
    "연구 질문은 압력과 유량 시계열 데이터를 바탕으로 누설을 예측하는 딥러닝 모델을 만들 수 있는가입니다. 성공 여부는 세 가지 기준으로 판단합니다. 누설 재현율 0.99 이상, 누설 정밀도 0.95 이상, 등급별 F1 0.95 이상이고, seed를 바꿔 다섯 번 학습한 모델이 모두 넘어야 성공입니다. 이 기준은 test 결과를 본 뒤에 정했다는 한계가 있어 결론에서 다시 말씀드리겠습니다.");
  box(s, MX, TOP, CW, 1.28, C.text2, { name: "question" });
  chip(s, "연구 질문", MX + 0.3, TOP + 0.39, 1.45, 0.5, SDG9, "FFFFFF", { fontSize: 15 });
  T(s, "압력과 유량 시계열 데이터를 바탕으로 누설을 예측할 수 있는 딥러닝 모델을 만들 수 있는가?",
    { x: MX + 2.0, y: TOP + 0.12, w: CW - 2.3, h: 1.04, fontSize: 22, bold: true, color: "FFFFFF", valign: "middle" });
  const LW = 4.45, y0 = TOP + 1.55;
  let y = y0;
  y += card(s, MX, y, LW, null, TINT.green, "가설", "만들 수 있다. seed(학습의 무작위 시작값)를 바꿔 5번 따로 학습한 압력+유량 1D CNN이 모두 오른쪽 성공 기준을 넘을 것이다.", { titleColor: INK.green }) + 0.18;
  card(s, MX, y, LW, null, TINT.gray, "압력과 유량을 함께 쓰는 이유", "내부 누설은 펌프가 내보내는 유량을 직접 줄인다. 압력 파형은 부하에 따른 운전 상태를 보여 준다. 두 신호를 함께 보면 누설의 단서를 운전 상태와 함께 읽을 수 있다.");
  const RX = MX + LW + 0.35, RW = W - MX - RX;
  sub(s, "성공 기준 (5개 모델이 모두 넘어야 성공)", RX, y0, RW, { size: 17 });
  table(s, [
    ["지표", "기준", "재는 것", "이렇게 둔 이유"],
    ["누설 재현율", "0.99 이상", "미탐: 실제 누설 중 누설로 잡은 비율", "미탐은 큰 고장으로 이어져 가장 엄격하게 둔다"],
    ["누설 정밀도", "0.95 이상", "오경보: 누설이라 한 것 중 진짜 누설의 비율", "오경보는 불필요한 점검으로 끝나 조금 느슨하게 둔다"],
    ["등급별 F1", "각각 0.95 이상", "정상 · 약한 누설 · 심한 누설을 맞힌 정도", "점검의 급한 정도를 정하려면 등급도 맞혀야 한다"],
  ], { x: RX, y: y0 + 0.45, w: RW, colW: [1.3, 1.2, 2.3, RW - 4.8], fontSize: 13, rowH: 0.62,
    colOpts: { 0: { bold: true }, 1: { bold: true, color: INK.red } }, maxBottom: BOT - 0.45 });
  caption(s, "기준을 정한 시점: test 결과를 본 뒤에 정했다. 이 한계는 7장 ‘발견한 문제점’에서 다룬다.", RX, BOT - 0.35, RW, 0.35, { fontSize: 11 });
}

// ================================================================ 8. 데이터셋 선정 이유와 파일 구조
function slideDataset() {
  const s = contentSlide(4, "4  데이터셋 · 선정 이유와 파일 구조", "실제 유압 시험 장치에서 잰 공개 데이터를 골랐다",
    "데이터는 UCI의 Condition Monitoring of Hydraulic Systems입니다. 실제 시험 장치에서 펌프 누설 정도를 바꿔 가며 잰 60초 운전 2,205회의 기록입니다. 실제 장치의 값이고, 운전마다 누설 정답이 있고, 압력과 유량을 같은 운전에서 함께 기록했고, 누구나 받을 수 있어서 골랐습니다. ZIP 안에는 센서마다 텍스트 파일이 하나씩 있고, 저희는 PS1과 FS1을 입력으로, profile을 정답으로 썼습니다.");
  T(s, P([["UCI Machine Learning Repository  ", { bold: true, color: C.accent6, fontSize: 15 }], ["Condition Monitoring of Hydraulic Systems", { bold: true, fontSize: 17 }]],
    ["실제 유압 시험 장치에서 펌프 누설 정도를 바꿔 가며 잰 60초 운전 2,205회의 기록", { fontSize: 14, color: C.accent6 }]),
  { x: MX, y: TOP - 0.06, w: CW, h: 0.72 });
  const LW = 5.7;
  let y = TOP + 0.8;
  sub(s, "선정 이유", MX, y, LW, { size: 17 });
  y += 0.46;
  const reasons = [
    ["현실성", "시뮬레이션이 아니라 실제 장치에서 잰 값이다. 다른 부품 3개의 상태도 함께 바뀌어 여러 고장이 섞여 있다."],
    ["정답", "연구자가 펌프 누설 정도를 정해 두고 기록해, 운전마다 0·1·2 정답이 있다."],
    ["주제와 맞음", "압력과 유량을 같은 운전에서 함께 기록해, 두 신호를 한 모델의 입력으로 묶을 수 있다."],
    ["공개·재현", "공식 DOI가 있고 라이선스가 CC BY 4.0이다. 누구나 같은 파일로 다시 실험할 수 있다."],
  ];
  const rh = (BOT - y - 3 * 0.1) / 4;
  reasons.forEach(([k, v]) => {
    box(s, MX, y, LW, rh, TINT.gray, { name: `reason ${k}` });
    chip(s, k, MX + 0.14, y + (rh - 0.42) / 2, 1.28, 0.42, C.text2, "FFFFFF", { fontSize: 13 });
    T(s, v, { x: MX + 1.58, y: y + 0.06, w: LW - 1.72, h: rh - 0.12, fontSize: 13.5, valign: "middle" });
    y += rh + 0.1;
  });
  const RX = MX + LW + 0.4, RW = W - MX - RX;
  sub(s, "파일 구조", RX, TOP + 0.8, RW, { size: 17 });
  T(s, [{ text: "uci_447_hydraulic.zip", options: { fontFace: MONO, bold: true } }, { text: " (76,601,704 바이트) 안의 텍스트 파일", options: {} }],
    { x: RX, y: TOP + 1.24, w: RW, h: 0.3, fontSize: 12.5, color: C.accent6 });
  const use = (t, fill, ink) => ({ text: t, options: { bold: true, color: ink, fill: { color: fill }, align: "center" } });
  const f = (t) => ({ text: t, options: { fontFace: MONO, bold: true } });
  table(s, [
    ["파일", "크기(바이트)", "내용", "사용"],
    [f("PS1.txt"), "91,391,892", "압력 센서 1", use("입력", TINT.blue, INK.blue)],
    [f("PS2~PS6.txt"), "4,670만~8,240만", "압력 센서 2~6", ""],
    [f("EPS1.txt"), "87,411,594", "모터 전력", ""],
    [f("FS1.txt"), "7,581,926", "유량 센서 1", use("입력", TINT.orange, INK.orange)],
    [f("FS2.txt"), "8,271,923", "유량 센서 2", ""],
    [f("TS1~TS4.txt"), "약 91만", "온도 센서 1~4", ""],
    [f("VS1.txt"), "778,499", "진동", ""],
    [f("CE·CP·SE.txt"), "약 78만~91만", "냉각·효율 계산값 3종", ""],
    [f("profile.txt"), "31,196", "부품 상태(운전마다 1행)", use("정답", TINT.red, INK.red)],
    [f("description.txt"), "4,044", "데이터 설명서", ""],
    [f("documentation.txt"), "4,719", "데이터 설명서", ""],
  ], { x: RX, y: TOP + 1.55, w: RW, colW: [1.9, 1.3, RW - 3.88, 0.68], fontSize: 11, rowH: 0.26, margin: [0.02, 0.07, 0.02, 0.07], maxBottom: BOT - 0.08 });
}

// ================================================================ 9. 원본 파일 내용
function slideRawFiles(ps1, fs1, prof) {
  const s = contentSlide(4, "4  데이터셋 · 원본 파일 내용", "원본 파일: 한 행이 60초 운전 1회다",
    "원본 파일 세 개의 앞 5행입니다. 값은 파일에 적힌 그대로입니다. 행 하나가 60초 운전 1회이고, 세 파일의 같은 행 번호는 같은 운전입니다. PS1과 FS1의 열은 측정 시각이라 한 행이 60초 파형 하나입니다. profile의 3열이 정답인 펌프 내부 누설 등급이고, 0은 정상, 1은 약한 누설, 2는 심한 누설입니다.");
  const LW = 7.95;
  const block = (y, title, rows, header, colW) => {
    T(s, title, { x: MX, y, w: LW, h: 0.27, fontSize: 13, bold: true, color: C.text2 });
    return 0.3 + table(s, [header, ...rows], { x: MX, y: y + 0.3, w: colW.reduce((a, b) => a + b, 0), colW, fontSize: 11, headSize: 10,
      rowH: 0.24, margin: [0.02, 0.05, 0.02, 0.05], colOpts: { 0: { bold: true, fill: { color: TINT.gray }, align: "center" } } });
  };
  const valCols = (r, last) => [...r.slice(0, 6), "⋯", r[last]];
  const psRows = ps1.map((r, i) => [`행 ${i + 1}`, ...valCols(r, 5999)]);
  const fsRows = fs1.map((r, i) => [`행 ${i + 1}`, ...valCols(r, 599)]);
  const cw = [0.5, 0.98, 0.98, 0.98, 0.98, 0.98, 0.98, 0.35, 1.22];
  const head = (step, digits, lastCol, lastT) => ["", ...[0, 1, 2, 3, 4, 5].map((k) => `열 ${k + 1} (${(k * step).toFixed(digits)}초)`), "⋯", [`열 ${lastCol}`, `(${lastT}초)`]];
  let y = TOP;
  y += block(y, "PS1.txt · 압력(bar) · 2,205행 × 6,000열 · 열 j = 시작 후 (j − 1) ÷ 100초", psRows, head(0.01, 2, "6,000", "59.99"), cw) + 0.06;
  y += block(y, "FS1.txt · 유량(L/min) · 2,205행 × 600열 · 열 j = 시작 후 (j − 1) ÷ 10초", fsRows, head(0.1, 1, "600", "59.9"), cw) + 0.1;
  box(s, MX, y, LW, BOT - y, TINT.blue, { name: "rows and columns" });
  T(s, P([["행 = 운전 1회(60초)  ", { bold: true, color: INK.blue, paraSpaceAfter: 3 }], ["세 파일에서 같은 행 번호는 같은 운전이다.", {}]],
    [["열 = 측정 시각  ", { bold: true, color: INK.blue }], ["PS1의 한 행은 압력 파형 6,000개 값, FS1의 한 행은 유량 파형 600개 값이다.", {}]]),
  { x: MX + 0.15, y: y + 0.07, w: LW - 0.3, h: BOT - y - 0.12, fontSize: 13, valign: "middle" });

  const RX = MX + LW + 0.35, RW = W - MX - RX;
  T(s, "profile.txt · 부품 상태 · 2,205행 × 5열", { x: RX, y: TOP, w: RW, h: 0.28, fontSize: 13, bold: true, color: C.text2 });
  const hi = { fill: { color: TINT.red }, bold: true, color: INK.red };
  const pRows = prof.map((r, i) => [`행 ${i + 1}`, r[0], r[1], { text: r[2], options: hi }, r[3], r[4]]);
  const ph = table(s, [["", ["열 1", "냉각기 %"], ["열 2", "밸브 %"], { text: ["열 3", "펌프 누설"], options: { fill: { color: INK.red } } }, ["열 4", "축압기 bar"], ["열 5", "안정 플래그"]], ...pRows],
    { x: RX, y: TOP + 0.32, w: RW, colW: [0.55, 0.66, 0.66, 0.68, 0.66, RW - 3.21], fontSize: 11.5, headSize: 10, rowH: 0.25, margin: [0.02, 0.04, 0.02, 0.04],
      colOpts: { 0: { bold: true, fill: { color: TINT.gray }, align: "center" }, 1: { align: "center" }, 2: { align: "center" }, 4: { align: "center" }, 5: { align: "center" } } });
  let y2 = TOP + 0.32 + ph + 0.1;
  T(s, "열 3(펌프 내부 누설 등급)이 정답이다. 나머지 열은 데이터 분할에만 쓰고 모델 입력에는 넣지 않는다.", { x: RX, y: y2, w: RW, h: 0.5, fontSize: 12, color: C.accent6 });
  y2 += 0.58;
  T(s, "정답 0 · 1 · 2의 뜻", { x: RX, y: y2, w: RW, h: 0.3, fontSize: 14, bold: true, color: C.text2 });
  y2 += 0.35;
  const lab = (t, fill, ink) => ({ text: t, options: { bold: true, color: ink, fill: { color: fill } } });
  table(s, [
    ["등급", "운전 수", "점검 판단(예시)"],
    [lab("0 정상", TINT.green, INK.green), "1,221회", "점검 없이 운전한다"],
    [lab("1 약한 누설", TINT.amber, INK.amber), "492회", "정기 점검 때 살핀다"],
    [lab("2 심한 누설", TINT.red, INK.red), "492회", "빨리 점검한다"],
  ], { x: RX, y: y2, w: RW, colW: [1.12, 0.8, RW - 1.92], fontSize: 12.5, rowH: 0.36, maxBottom: BOT - 0.3 });
  caption(s, "점검 판단은 설명을 위한 예시이며 데이터에 있는 값이 아니다.", RX, BOT - 0.28, RW, 0.28, { fontSize: 10.5 });
}

// ================================================================ 10. 그래프로 본 데이터
function slideGraphs() {
  const s = contentSlide(4, "4  데이터셋 · 그래프로 본 데이터", "정상이 2.5배 많고, 원본 파형에서는 누설 차이가 작다",
    "오른쪽 위 그래프는 등급별 운전 수와 train, validation, test 분할입니다. 정상이 1,221회로 약한 누설과 심한 누설보다 약 2.5배 많습니다. 왼쪽은 다른 설정이 모두 같고 펌프 상태만 다른 실제 운전 3건입니다. 원본 파형은 거의 겹치고, 유량을 확대해야 약 0.2~0.3 L/min 차이가 보입니다. 그래서 이 작은 차이를 드러내는 전처리가 필요합니다.");
  const f16 = img(s, FIG("fig02_sample_cycles.png"), MX, TOP, null, 4.5, "같은 설정에서 펌프 상태만 다른 실제 운전 3건의 압력·유량 파형");
  caption(s, "같은 냉각기·밸브·축압기 설정에서 펌프 상태만 다른 실제 운전 3건(ID 1790 정상, 1750 약한 누설, 1710 심한 누설). 압력(위)과 유량(아래)은 같은 시간축이다.",
    MX, TOP + 4.56, f16.w, BOT - (TOP + 4.56), { fontSize: 11 });
  const RX = MX + f16.w + 0.35, RW = W - MX - RX;
  // Report figure 15 redrawn with shapes from the same numbers (results/split_summary.json), so it stays legible.
  // Shapes, not a chart object: Keynote showed the pptxgenjs chart as an empty frame.
  const segFill = ["B4B2A9", "6FA8DC", "F0A07A"];
  ["train", "validation", "test"].forEach((n, i) => {
    const lx = RX + 1.5 + i * 1.3;
    s.addShape(SH.rect, { x: lx, y: TOP + 0.07, w: 0.18, h: 0.18, fill: { color: segFill[i] }, line: { color: segFill[i], width: 0.5 }, objectName: `legend ${n}` });
    T(s, n, { x: lx + 0.25, y: TOP, w: 1.0, h: 0.32, fontSize: 11.5, valign: "middle" });
  });
  const bx0 = RX + 1.5, scale = (RW - 1.5) / 1221;
  [["정상 (0)", "1,221회", [1008, 101, 112]], ["약한 누설 (1)", "492회", [287, 103, 102]], ["심한 누설 (2)", "492회", [287, 102, 103]]]
    .forEach(([name, total, vals], r) => {
      const yy = TOP + 0.45 + r * 0.56;
      T(s, P([name, { bold: true, fontSize: 12.5 }], [total, { fontSize: 11, color: C.accent6 }]), { x: RX, y: yy - 0.06, w: 1.42, h: 0.54, valign: "middle" });
      let xx = bx0;
      vals.forEach((v, k) => {
        const w = v * scale;
        s.addText(String(v).replace(/(\d)(\d{3})$/, "$1,$2"), { shape: SH.rect, x: xx, y: yy, w, h: 0.42, fill: { color: segFill[k] }, line: { color: "FFFFFF", width: 1 },
          fontFace: FONT, fontSize: 10.5, bold: true, color: C.text1, align: "center", valign: "middle", margin: 0, objectName: `count ${name} ${k}` });
        xx += w;
      });
    });
  const chH = 0.45 + 2 * 0.56 + 0.42;
  caption(s, "등급별 운전 수와 train · validation · test 분할(전처리 ②에서 나눔)", RX, TOP + chH + 0.08, RW, 0.3, { fontSize: 11 });
  let y = TOP + chH + 0.55;
  y += card(s, RX, y, RW, null, TINT.gray, "① 등급 불균형", "정상 1,221회, 약한 누설 492회, 심한 누설 492회. 정상이 약 2.5배 많아 학습 손실에 등급 가중치를 준다.") + 0.15;
  card(s, RX, y, RW, null, TINT.orange, "② 작은 누설 차이", "원본 파형은 세 운전이 거의 겹친다. 유량을 확대(20~28초)해야 약 0.2~0.3 L/min 차이가 보인다. 이 작은 차이를 드러내는 전처리가 필요하다.", { titleColor: INK.orange });
}

// ================================================================ 11. 전처리 ①·②
function slidePreprocess() {
  const s = contentSlide(4, "4  데이터셋 · 전처리", "전처리 ①·②: 믿을 수 있는 데이터, 겹치지 않는 분할",
    "전처리는 세 단계입니다. 먼저 품질 검사로 세 파일의 행이 맞는지, 빈 값이나 이상한 값이 없는지 확인했고 고칠 값은 없었습니다. 다음으로 그룹 단위 분할을 했습니다. 같은 설정의 연속 운전은 파형이 거의 같아서 무작위로 나누면 test 점수가 부풀 수 있습니다. 그래서 설정이 같은 연속 운전을 한 그룹으로 묶고, 같은 설정 조합은 한쪽 묶음에만 들어가게 나눴습니다.");
  const steps = [
    ["① 품질 검사", "세 파일이 같은 운전을 같은 행 번호로 기록했는지, 빈 값·이상한 값이 없는지 모르고 학습하면 결과를 믿을 수 없다."],
    ["② 그룹 단위 분할", "같은 설정의 연속 운전은 파형이 거의 같다. 무작위로 나누면 train과 거의 같은 운전이 test에 들어가 점수가 부풀 수 있다."],
    ["③ 시점별 정규화", "모든 운전이 같은 60초 부하 순서를 반복해서, 부하 변화(압력 약 145~191 bar)에 누설 차이(약 0.3~0.8 bar)가 묻힌다."],
  ];
  T(s, "각 단계가 필요한 이유", { x: MX, y: TOP - 0.06, w: 5, h: 0.3, fontSize: 13, bold: true, color: C.accent6 });
  const gap = 0.45, sw = (CW - 2 * gap) / 3, sh = 1.45, sy = TOP + 0.3;
  steps.forEach(([k, why], i) => {
    const x = MX + i * (sw + gap);
    box(s, x, sy, sw, sh, i < 2 ? TINT.blue : TINT.gray, { name: k });
    T(s, P([k, { bold: true, fontSize: 15, color: i < 2 ? INK.blue : C.accent6, paraSpaceAfter: 3 }], [why, { fontSize: 12.5 }]),
      { x: x + 0.15, y: sy + 0.1, w: sw - 0.3, h: sh - 0.16 });
    if (i < 2) rarrow(s, x + sw + 0.08, sy + sh / 2 - 0.15, gap - 0.16, 0.3);
  });
  const by = sy + sh + 0.25, LW = 5.4;
  sub(s, "① 품질 검사 · 방법", MX, by, LW, { size: 16 });
  T(s, "src/prepare_data.py가 세 파일을 검사해 results/data_audit.json에 저장했다. 고칠 값은 없었다.", { x: MX, y: by + 0.4, w: LW, h: 0.5, fontSize: 12.5, color: C.accent6 });
  table(s, [
    ["검사 항목", "결과"],
    ["세 파일의 행 수", "모두 2,205행 → 행 번호로 연결"],
    ["결측값 · 무한대", "0개"],
    ["똑같은 행(중복 운전)", "0개"],
    ["음수 값 · 평탄한(분산 0) 운전", "0개"],
    ["평균이 4 표준편차 넘게 벗어난 운전", "PS1 11회, FS1 4회 → 측정 오류 흔적이 없어 지우지 않음"],
  ], { x: MX, y: by + 0.95, w: LW, colW: [2.4, LW - 2.4], fontSize: 12.5, rowH: 0.33, colOpts: { 0: { bold: true } }, maxBottom: BOT });

  const RX = MX + LW + 0.45, RW = W - MX - RX;
  sub(s, "② 그룹 단위 분할 · 방법", RX, by, RW, { size: 16 });
  // Concept: the same 6 groups, split at random vs. as whole groups (drawn here, after report figure 19).
  const groupFill = ["CDE2FB", "F9E0B0", "CDEFD9", "E2D9F5", "F9D5D0", "D3EDF0"];
  const nPer = 4, cellH = 0.3, gx0 = RX + 1.35, cellW = (W - MX - gx0) / 24;
  const rowsDef = [
    ["무작위 분할", "학학시학" + "학시학학" + "시학학학" + "학학학시" + "학시학학" + "학학시학", INK.red, "같은 그룹이 train과 test에 함께 → 점수가 부풀 수 있다"],
    ["그룹 단위 분할", "학학학학" + "시시시시" + "학학학학" + "학학학학" + "시시시시" + "학학학학", INK.green, "그룹 전체가 한쪽에만 들어간다"],
  ];
  rowsDef.forEach(([name, marks, ink, note], r) => {
    const yy = by + 0.46 + r * 0.66;
    T(s, name, { x: RX, y: yy, w: 1.3, h: cellH, fontSize: 12.5, bold: true, valign: "middle" });
    [...marks].forEach((m, i) => {
      s.addText(m, { shape: SH.rect, x: gx0 + i * cellW, y: yy, w: cellW, h: cellH, fill: { color: groupFill[Math.floor(i / nPer)] },
        line: { color: "FFFFFF", width: 1 }, fontFace: FONT, fontSize: 9.5, bold: m === "시", color: m === "시" ? INK.red : C.text1,
        align: "center", valign: "middle", margin: 0, objectName: `${name} run ${i + 1}` });
    });
    T(s, note, { x: gx0, y: yy + cellH + 0.03, w: W - MX - gx0, h: 0.28, fontSize: 11, color: ink });
  });
  T(s, "칸 하나 = 운전 1회, 같은 색 = 같은 설정이 이어진 그룹(파형이 거의 같음). 학 = train, 시 = test", { x: RX, y: by + 1.78, w: RW, h: 0.28, fontSize: 10.5, color: C.accent6 });
  T(s, P(
    [["1  ", { bold: true, color: INK.blue, paraSpaceAfter: 3 }], ["설정이 같은 연속 운전을 묶는다 → 그룹 194개", {}]],
    [["2  ", { bold: true, color: INK.blue, paraSpaceAfter: 3 }], ["같은 설정 조합의 그룹을 묶는다 → 설정 단위 144개", {}]],
    [["3  ", { bold: true, color: INK.blue, paraSpaceAfter: 3 }], ["설정 단위째 train · validation · test에 배정(등급별 60:20:20, seed 2026)", {}]],
    [["→  ", { bold: true, color: INK.green }], ["겹치는 그룹·설정 조합 0개: test에는 학습에 없던 설정 조합만 있다", { bold: true }]],
  ), { x: RX, y: by + 2.12, w: RW, h: BOT - (by + 2.12), fontSize: 12.5 });
}

// ================================================================ 12. 전처리 ③ 시점별 정규화
function slideNormalisation() {
  const s = contentSlide(4, "4  데이터셋 · 전처리", "전처리 ③: 공통 부하를 빼서 작은 누설 차이를 드러낸다",
    "모든 운전은 같은 60초 부하 순서를 반복합니다. 그래서 원본에서는 부하 변화가 누설 차이보다 훨씬 큽니다. 시점별 정규화는 각 시각마다 train 운전의 평균을 빼고 표준편차로 나눠, 모든 운전에 공통인 부하를 지웁니다. 오른쪽 그림처럼 정규화 뒤에는 유량 10~19초 구간에서 세 등급이 뚜렷이 나뉩니다. 평균과 표준편차는 train에서만 구해 test 정보가 섞이지 않게 했습니다.");
  const LW = 5.55;
  let y = TOP;
  y += card(s, MX, y, LW, null, TINT.gray, "왜 필요한가", "모든 운전이 같은 60초 부하 순서를 반복한다. 그래서 원본에서는 부하 변화(압력 약 145~191 bar)가 누설 차이(약 0.3~0.8 bar)보다 훨씬 크다.") + 0.18;
  sub(s, "방법", MX, y, LW, { size: 16 });
  y += 0.42;
  box(s, MX, y, LW, 1.02, TINT.blue, { name: "formula" });
  T(s, P(["정규화된 값 =", { fontSize: 13.5, color: INK.blue, bold: true, paraSpaceAfter: 1 }],
    ["(원본 값 − 같은 시각의 train 평균)", { fontSize: 15, bold: true, paraSpaceAfter: 1 }],
    ["÷ 같은 시각의 train 표준편차", { fontSize: 15, bold: true }]),
  { x: MX + 0.18, y: y + 0.06, w: LW - 0.36, h: 0.9, valign: "middle" });
  y += 1.14;
  T(s, P(
    [["•  ", { bold: true, paraSpaceAfter: 5 }], ["시각마다 따로 계산한다: PS1은 6,000개 시각, FS1은 600개 시각.", {}]],
    [["•  ", { bold: true }], ["평균·표준편차는 train 운전만으로 구하고, validation·test에도 같은 값을 쓴다. 그래서 test 정보가 입력 변환에 섞이지 않는다.", {}]],
  ), { x: MX, y, w: LW, h: 1.25, fontSize: 13.5 });
  y += 1.3;
  card(s, MX, y, LW, null, TINT.green, "validation에서 확인", "센서마다 평균·표준편차 하나로 정규화하던 첫 모델보다, 시점별 정규화에서 압력+유량 모델의 validation macro-F1이 0.995 → 1.000으로 올랐다(seed 3개 평균).", { titleColor: INK.green, bodySize: 13 });
  const RX = MX + LW + 0.35, RW = W - MX - RX;
  const f = fit(s, DOC("doc_normalisation.png"), RX, TOP, RW, 4.55, "정규화 전후의 압력·유량 파형 비교");
  caption(s, "앞 장과 같은 운전 3건. 왼쪽은 원본 값, 오른쪽은 정규화 후(세로축 = train 표준편차 1인 크기). 유량 10~19초 구간이 정상 약 +1, 약한 누설 약 −0.3, 심한 누설 약 −0.9로 나뉜다.",
    f.x, TOP + f.h + 0.08, f.w, BOT - (TOP + f.h + 0.08), { fontSize: 11 });
}

// ================================================================ 13. 왜 1D CNN인가
function slideWhyCnn() {
  const s = contentSlide(5, "5  딥러닝 모델 · 선정 이유와 설계 이유", "데이터의 성질에 맞춰 작은 1D CNN을 설계했다",
    "모델은 운전 1회의 파형을 통째로 받는 작은 1D CNN입니다. 왼쪽 표처럼 4장에서 확인한 데이터의 성질마다 설계를 하나씩 맞췄습니다. 1D CNN은 kernel이 시간축을 따라 미끄러지며 이웃한 시각의 값을 함께 보고, 같은 kernel을 모든 시각에 다시 써서 파라미터가 적습니다. MLP, RNN, Transformer를 고르지 않은 이유는 판단 근거이며, 실험으로 비교하지는 않았습니다.");
  const LW = 8.05;
  table(s, [
    ["데이터의 성질 (4장에서 확인)", "그래서 이렇게 설계했다"],
    ["표본 하나가 길이가 정해진 60초 파형이다", "운전 1회를 통째로 받아 3등급 중 하나를 고르는 분류 모델"],
    ["누설 차이는 10초 이후 거의 일정한 작은 차이다", "1D convolution으로 파형의 모양을 읽고, 시간 평균(GAP)으로 파형 전체를 요약"],
    ["압력은 100 Hz(6,000개), 유량은 10 Hz(600개)다", "센서마다 입구(stem)를 두고, 압력은 MaxPool로 길이를 1/10로 줄여 유량과 맞춤"],
    ["압력과 유량은 같은 시각에 함께 기록된다", "두 입구의 출력을 같은 시각끼리 이어 붙여(중간 결합), 다음 층이 같은 순간의 압력·유량 조합을 봄"],
    ["train이 1,582회로 작다", "파라미터 88,387개의 작은 모델"],
    ["정상이 누설 등급보다 약 3.5배 많다(train 1,008회 대 287회)", "등급 빈도의 역수로 손실에 가중치"],
  ], { x: MX, y: TOP, w: LW, colW: [3.7, LW - 3.7], fontSize: 13.5, rowH: 0.6, maxBottom: BOT });
  const RX = MX + LW + 0.35, RW = W - MX - RX;
  let y = TOP;
  y += card(s, RX, y, RW, null, TINT.blue, "왜 1D CNN인가", "kernel이 시간축을 따라 미끄러지며 이웃한 시각의 값을 함께 본다. 같은 kernel을 모든 시각에 다시 써서 파라미터가 적다.", { titleColor: INK.blue }) + 0.18;
  y += card(s, RX, y, RW, null, TINT.gray, "다른 모델을 고르지 않은 이유", [
    [["MLP  ", { bold: true, fontSize: 13, paraSpaceAfter: 4 }], ["6,600개 값을 모두 연결하면 파라미터가 많고, 이웃 시각의 관계를 따로 다루지 못한다.", { fontSize: 13 }]],
    [["RNN(LSTM)  ", { bold: true, fontSize: 13, paraSpaceAfter: 4 }], ["6,000단계를 차례로 처리해 학습이 느리다.", { fontSize: 13 }]],
    [["Transformer  ", { bold: true, fontSize: 13 }], ["1,582회 데이터에는 모델이 크다.", { fontSize: 13 }]],
  ]) + 0.1;
  caption(s, "다른 모델에 대한 내용은 판단 근거이며, 실험으로 비교하지는 않았다.", RX, y, RW, 0.5, { fontSize: 11 });
}

// ================================================================ 14. 모델 구조 (1D CNN figure)
function slideModel(ps1Row, fs1Row) {
  const s = contentSlide(5, "5  딥러닝 모델 · 구조", "모델 구조: 두 입구 → 공통 몸통 → 3등급 확률",
    "그림은 위에서 아래로 읽습니다. 칸 하나가 한 시각의 값이고, 겹친 줄 하나가 kernel 하나가 만든 feature map입니다. 압력은 kernel 16개로 6,000칸 파형을 읽은 뒤 MaxPool로 600칸으로 줄여 유량과 같은 0.1초 간격으로 맞춥니다. 유량도 kernel로 읽어 32줄을 만들고, 두 입구의 출력을 같은 시각끼리 이어 붙여 64줄이 됩니다. 공통 몸통은 convolution과 pooling으로 길이를 150칸까지 줄이고, 시간축 평균(GAP)으로 128개 값을 만든 뒤 완전연결층과 softmax로 세 등급의 확률을 냅니다.");
  const BLUE = { edge: "7FA9DA", back: ["CFE1F6", "B5D0F0", "DDEAF8"], front: ["E7F1FB", "9CC3EE", "5E9BE0", "2A78D6", "BBD6F4", "79AEE7", "DCEBFA", "4F8FDB", "A9CBF1"] };
  const ORANGE = { edge: "E7A487", back: ["F7D5C6", "F3C0AA", "FAE3D9"], front: ["F9ECE7", "F2B49A", "EB6834", "F6CDBB", "EE8B63", "FBE6DC", "E9784A", "F4BFA8", "EF9A78"] };
  const TEAL = { edge: "86B8AA", back: ["CDE8DF", "B7DDD0", "DDF0E9"], front: ["E5F4E4", "9FD8C0", "1BAF7A", "C6E8DA", "5CC49C", "E1F3EC", "3DB98A", "B0DFCB", "7FCFB0"] };
  const MIX = { edge: "9A9A95", back: ["CFE1F6", "F7D5C6"], front: ["9CC3EE", "F2B49A", "5E9BE0", "EE8B63", "DCEBFA", "F6CDBB", "2A78D6", "EB6834", "BBD6F4"] };
  const SH_H = 0.3;                                  // strip height
  const top = (yc) => yc - SH_H / 2;
  const dim = (t, x, w, yc, o = {}) => T(s, t, { x: x - 0.15, y: yc + SH_H / 2 + 0.05, w: w + 0.3, h: 0.26, fontSize: 11.5, bold: true, align: "center", color: o.color || C.text1 });
  const op = (title, detail, x1, x2, yc) => {
    line(s, x1, yc, x2, yc, { color: "6B6A65", width: 1.25 });
    T(s, title, { x: x1 - 0.12, y: yc - 0.46, w: x2 - x1 + 0.24, h: 0.4, fontSize: 11.5, bold: true, align: "center", valign: "bottom" });
    if (detail) T(s, detail, { x: x1 - 0.12, y: yc + 0.06, w: x2 - x1 + 0.24, h: 0.42, fontSize: 10.5, align: "center", color: C.accent6 });
  };
  // ---- pressure stem
  const yP = 2.42, yF = 3.84, yC = (yP + yF) / 2, yT = 5.62;
  T(s, "압력 입구(stem) · PS1, 100 Hz", { x: MX, y: 1.66, w: 4.2, h: 0.3, fontSize: 13, bold: true, color: INK.blue });
  cells(s, 0.65, top(yP), 2.0, SH_H, grayStrip(ps1Row, 16), "9A9A95", "pressure input");
  dim("입력 1 × 6,000", 0.65, 2.0, yP);
  op("Conv C1", "16개 · h = 11", 2.78, 3.85, yP);
  fmap(s, 3.95, top(yP), 2.0, SH_H, 4, BLUE, 16, "pressure C1");
  dim("16 × 6,000", 3.95, 2.0, yP);
  op("MaxPool S2", "÷10", 6.22, 7.02, yP);
  fmap(s, 7.12, top(yP), 1.0, SH_H, 4, BLUE, 8, "pressure S2");
  dim("16 × 600", 7.12, 1.0, yP);
  op("Conv C3", "32개 · h = 5", 8.4, 9.2, yP);
  fmap(s, 9.3, top(yP), 1.0, SH_H, 6, BLUE, 8, "pressure C3");
  dim("32 × 600", 9.3, 1.0, yP);
  // ---- flow stem
  T(s, "유량 입구(stem) · FS1, 10 Hz", { x: 3.95, y: yF - 0.78, w: 4.2, h: 0.3, fontSize: 13, bold: true, color: INK.orange });
  cells(s, 3.95, top(yF), 1.0, SH_H, grayStrip(fs1Row, 8), "9A9A95", "flow input");
  dim("입력 1 × 600", 3.95, 1.0, yF);
  op("Conv C1", "16개 · h = 5", 5.1, 7.02, yF);
  fmap(s, 7.12, top(yF), 1.0, SH_H, 4, ORANGE, 8, "flow C1");
  dim("16 × 600", 7.12, 1.0, yF);
  op("Conv C2", "32개 · h = 5", 8.4, 9.2, yF);
  fmap(s, 9.3, top(yF), 1.0, SH_H, 6, ORANGE, 8, "flow C2");
  dim("32 × 600", 9.3, 1.0, yF);
  box(s, 0.65, yF - 0.62, 3.0, 1.12, TINT.gray, { name: "length note" });
  T(s, "압력(100 Hz)은 MaxPool로 길이를 1/10로 줄여, 유량(10 Hz)과 같은 0.1초 간격 600칸으로 맞춘다.",
    { x: 0.8, y: yF - 0.55, w: 2.7, h: 0.98, fontSize: 12, valign: "middle" });
  // ---- concatenation
  line(s, 10.6, yP, 11.12, yC - 0.06, { color: "6B6A65", width: 1.25 });
  line(s, 10.6, yF, 11.12, yC + 0.06, { color: "6B6A65", width: 1.25 });
  fmap(s, 11.2, top(yC), 1.0, SH_H, 8, MIX, 8, "concat");
  T(s, ["결합(concat)", "64 × 600"], { x: 11.05, y: yC + SH_H / 2 + 0.04, w: 1.68, h: 0.46, fontSize: 11.5, bold: true, align: "center" });
  T(s, "같은 시각끼리 채널 방향으로 이어 붙임", { x: 11.05, y: yC + SH_H / 2 + 0.5, w: 1.68, h: 0.42, fontSize: 10.5, align: "center", color: C.accent6 });
  // ---- snake connector to the trunk row
  const yRun = 4.52;
  line(s, 11.9, yC + 1.08, 11.9, yRun, { color: "6B6A65", width: 1.25, arrow: false });
  line(s, 11.9, yRun, 0.85, yRun, { color: "6B6A65", width: 1.25, arrow: false });
  line(s, 0.85, yRun, 0.85, yT, { color: "6B6A65", width: 1.25, arrow: false });
  T(s, "공통 몸통(trunk)과 출력", { x: 1.0, y: yRun + 0.06, w: 4.2, h: 0.3, fontSize: 13, bold: true, color: INK.teal });
  // ---- trunk
  op("C4 → S5", ["Conv 64개", "MaxPool ÷2"], 0.85, 2.0, yT);
  fmap(s, 2.1, top(yT), 0.95, SH_H, 8, TEAL, 6, "trunk S5");
  dim("64 × 300", 2.1, 0.95, yT);
  op("C6 → S7", ["Conv 64개", "MaxPool ÷2"], 3.5, 4.55, yT);
  fmap(s, 4.65, top(yT), 0.7, SH_H, 8, TEAL, 5, "trunk S7");
  dim("64 × 150", 4.65, 0.7, yT);
  op("C8", "Conv 128개", 5.85, 6.6, yT);
  fmap(s, 6.7, top(yT), 0.7, SH_H, 10, TEAL, 5, "trunk C8");
  dim("128 × 150", 6.7, 0.7, yT);
  op("GAP", "시간축 평균", 7.95, 8.75, yT);
  cells(s, 8.85, yT - 0.45, 0.26, 0.9, ["E5F4E4", "9FD8C0", "1BAF7A", "C6E8DA", "5CC49C", "E1F3EC", "3DB98A", "B0DFCB"], TEAL.edge, "GAP vector", true);
  T(s, "128", { x: 8.65, y: yT + 0.5, w: 0.66, h: 0.26, fontSize: 11.5, bold: true, align: "center" });
  op("FC", "Dropout 0.3", 9.2, 9.95, yT);
  cells(s, 10.05, yT - 0.3, 0.26, 0.6, ["C6E8DA", "1BAF7A", "E1F3EC"], TEAL.edge, "FC output", true);
  T(s, "3", { x: 9.85, y: yT + 0.35, w: 0.66, h: 0.26, fontSize: 11.5, bold: true, align: "center" });
  op("softmax", "", 10.4, 10.98, yT);
  T(s, "3등급 확률", { x: 11.05, y: yT - 0.86, w: 1.68, h: 0.28, fontSize: 11.5, bold: true, align: "center" });
  [["정상", TINT.green, INK.green], ["약한 누설", TINT.amber, INK.amber], ["심한 누설", TINT.red, INK.red]].forEach(([t, fill, ink], i) =>
    chip(s, t, 11.05, yT - 0.54 + i * 0.37, 1.68, 0.31, fill, ink, { fontSize: 12 }));
  // ---- legend and credit
  const ly = 6.32;
  cells(s, MX, ly + 0.06, 0.5, 0.2, ["EEEEEE", "9A9A9A", "5A5A5A", "C8C8C8"], "9A9A95", "legend cells");
  T(s, "칸 = 한 시각의 값(입력은 진할수록 큰 값)", { x: MX + 0.6, y: ly, w: 3.6, h: 0.32, fontSize: 11, valign: "middle" });
  fmap(s, 4.65, ly + 0.12, 0.45, 0.16, 3, BLUE, 3, "legend stack");
  T(s, "겹친 줄 = 채널(kernel 하나가 만든 feature map)", { x: 5.3, y: ly, w: 3.9, h: 0.32, fontSize: 11, valign: "middle" });
  T(s, "Conv마다 BatchNorm·ReLU · 파라미터 88,387개", { x: 9.05, y: ly, w: 3.68, h: 0.32, fontSize: 11, valign: "middle", bold: true });
  caption(s, "그림 양식: Cacciari & Ranfagni (2024), Applied Sciences 14(18) 8500, Fig. 2(1D convolution 그림, CC BY 4.0)를 바탕으로 우리 모델을 직접 그림. 입력 칸의 색은 운전 1의 실제 값이다.",
    MX, ly + 0.36, CW, 0.3, { fontSize: 10 });
}

// ================================================================ 15. 표기와 계산 규칙
function slideNotation() {
  const s = contentSlide(5, "5  딥러닝 모델 · 표기와 계산 규칙", "표기와 계산 규칙: 출력 길이와 가중치 수",
    "1D convolution은 kernel이 입력 위를 한 칸씩 미끄러지며, 겹친 칸끼리 곱해 더한 값을 출력의 한 칸으로 씁니다. kernel이 여러 개면 kernel마다 출력이 한 줄씩 생겨 채널이 됩니다. 출력 길이는 w′ = ⌊(w + 2p − h) ÷ s⌋ + 1로 계산합니다. 예를 들어 압력 C1은 padding 5로 길이 6,000을 유지하고, MaxPool S2는 stride 10으로 600으로 줄입니다. 가중치 수는 k × h × c이고, 모델 전체는 88,387개입니다.");
  const LW = 5.85;
  sub(s, "1D convolution은 이렇게 계산한다", MX, TOP, LW, { size: 16 });
  const f = img(s, ASSET("paper_figures/cacciari2024_fig2_conv1d.png"), MX, TOP + 0.46, LW, null, "1D convolution 그림: 입력 I에 kernel K를 적용해 출력 C를 만든다");
  let y = TOP + 0.46 + f.h + 0.06;
  caption(s, "(a) kernel K가 입력 I 위를 한 칸씩 미끄러지며, 겹친 칸끼리 곱해 더한 값이 출력 C의 한 칸이 된다. (b) kernel이 여러 개면 kernel마다 출력이 한 줄(채널)씩 생긴다. 출처: Cacciari & Ranfagni (2024), Applied Sciences 14(18), 8500, Fig. 2, CC BY 4.0.",
    MX, y, LW, 0.85, { fontSize: 11 });
  y += 0.95;
  card(s, MX, y, LW, null, TINT.gray, "작은 예 (h = 3, p = 0, s = 1)", [
    "입력 [1, 3, 2, 0, 4], kernel [1, 0, −1]",
    "첫 칸: 1×1 + 3×0 + 2×(−1) = −1 → 출력 [−1, 3, −2]",
    "출력 길이: 5 − 3 + 1 = 3",
  ], { bodySize: 13.5, gap: 2 });
  const RX = MX + LW + 0.4, RW = W - MX - RX;
  sub(s, "표기 (강의 자료 AI_04_CNN과 같음)", RX, TOP, RW, { size: 16 });
  const sym = { bold: true, align: "center", fill: { color: TINT.gray } };
  const th = table(s, [
    [{ text: "w", options: sym }, "입력 feature map 길이", { text: "c", options: sym }, "입력 채널 수"],
    [{ text: "h", options: sym }, "kernel 크기(칸 수)", { text: "k", options: sym }, "kernel 개수 = 출력 채널 수"],
    [{ text: "p", options: sym }, "padding(덧붙인 칸 수)", { text: "s", options: sym }, "stride(옮기는 칸 수)"],
  ], { x: RX, y: TOP + 0.46, w: RW, colW: [0.42, 2.25, 0.42, RW - 3.09], fontSize: 12.5, rowH: 0.36, header: false });
  let y2 = TOP + 0.46 + th + 0.16;
  box(s, RX, y2, RW, 0.6, TINT.blue, { name: "length rule" });
  T(s, [{ text: "출력 길이   ", options: { bold: true, color: INK.blue, fontSize: 14 } }, { text: "w′ = ⌊(w + 2p − h) ÷ s⌋ + 1", options: { bold: true, fontSize: 18 } }],
    { x: RX + 0.2, y: y2 + 0.07, w: RW - 0.4, h: 0.46, valign: "middle" });
  y2 += 0.74;
  const eh = table(s, [
    ["층", "값과 계산"],
    ["압력 C1 (Conv)", ["w = 6,000, h = 11, p = 5, s = 1", "→ (6,000 + 10 − 11) ÷ 1 + 1 = 6,000"]],
    ["압력 S2 (MaxPool)", ["w = 6,000, h = 10, p = 0, s = 10", "→ ⌊(6,000 − 10) ÷ 10⌋ + 1 = 600"]],
  ], { x: RX, y: y2, w: RW, colW: [1.65, RW - 1.65], fontSize: 12.5, rowH: 0.36, colOpts: { 0: { bold: true } } });
  y2 += eh + 0.16;
  card(s, RX, y2, RW, BOT - y2, TINT.amber, "가중치 수 = k × h × c", [
    "예: 압력 C1 = 16 × 11 × 1 = 176개(bias 대신 뒤의 BatchNorm이 채널마다 값 2개를 학습). 모델 전체는 88,387개다.",
  ], { titleColor: INK.amber, bodySize: 13, gap: 3 });
}

// ================================================================ 16. 학습 설정
function slideTraining() {
  const s = contentSlide(5, "5  딥러닝 모델 · 학습 설정", "학습 설정과 학습 한 번의 흐름",
    "학습 설정은 표와 같습니다. 수가 적은 누설 등급을 무시하지 않도록 등급 빈도의 역수로 손실에 가중치를 줬고, AdamW와 OneCycleLR로 60 epoch 학습했습니다. 오른쪽은 학습 한 번의 흐름입니다. batch 64개의 파형으로 확률을 계산하고, 정답과 비교한 손실을 역전파해 가중치를 고칩니다. epoch가 끝날 때마다 validation macro-F1을 재고, 가장 높았던 epoch의 가중치를 최종 모델로 씁니다.");
  const LW = 7.15;
  table(s, [
    ["항목", "값", "이유"],
    ["손실 함수", "등급 가중 cross-entropy (train 등급 빈도의 역수)", "수가 적은 누설 등급을 무시하지 않게"],
    ["optimizer", "AdamW, 학습률 0.001, weight decay 0.0001", "널리 쓰는 기본값"],
    ["학습률 일정", "OneCycleLR (전체의 20% 동안 올렸다가 내림)", "짧은 학습에서 안정적으로 수렴"],
    ["학습 길이", "60 epoch, batch 64", "100 epoch와 차이가 없었다(validation)"],
    ["Dropout", "0.3 (출력층 앞)", "과적합 완화"],
    ["데이터 증강", "없음", "validation에서 개선이 없었다"],
    ["최종 가중치", "validation macro-F1이 가장 높은 epoch", "test는 쓰지 않는다"],
    ["반복", "seed 0~4로 5번 따로 학습", "무작위 시작값에 따른 차이 확인"],
    ["학습 시간", "1회 약 37초 (Apple MPS)", "-"],
  ], { x: MX, y: TOP, w: LW, colW: [1.35, 3.25, LW - 4.6], fontSize: 12.5, rowH: 0.44, colOpts: { 0: { bold: true } }, maxBottom: BOT });
  const RX = MX + LW + 0.45, RW = W - MX - RX, bw = RW - 0.85;
  sub(s, "학습 한 번(1 step)의 흐름", RX, TOP - 0.04, RW, { size: 16 });
  const steps = [
    [TINT.gray, "① train 운전 64개(batch): 압력·유량 파형과 정답 등급"],
    [TINT.blue, "② 1D CNN이 3등급 확률을 계산한다"],
    [TINT.amber, "③ 등급 가중 cross-entropy로 정답과 비교해 loss를 구한다"],
    [TINT.green, "④ 역전파로 기울기를 구하고 AdamW가 가중치를 고친다"],
  ];
  const bh = 0.66, g = 0.26;
  let y = TOP + 0.45;
  const ys = [];
  steps.forEach(([fill, t], i) => {
    tbox(s, RX, y, bw, bh, fill, t, { fontSize: 12.5, align: "left", pad: 0.15 });
    ys.push(y);
    if (i < steps.length - 1) line(s, RX + bw / 2, y + bh, RX + bw / 2, y + bh + g, { color: "6B6A65", width: 1.25 });
    y += bh + g;
  });
  // loop back from ④ to ②
  const lx = RX + bw + 0.28;
  line(s, RX + bw, ys[3] + bh / 2, lx, ys[3] + bh / 2, { color: INK.green, width: 1.5, arrow: false });
  line(s, lx, ys[3] + bh / 2, lx, ys[1] + bh / 2, { color: INK.green, width: 1.5, arrow: false });
  line(s, lx, ys[1] + bh / 2, RX + bw, ys[1] + bh / 2, { color: INK.green, width: 1.5 });
  T(s, ["다음", "batch"], { x: lx + 0.05, y: ys[2] - 0.05, w: 0.52, h: 0.6, fontSize: 10.5, color: INK.green, bold: true });
  line(s, RX + bw / 2, ys[3] + bh, RX + bw / 2, ys[3] + bh + g + 0.08, { color: "6B6A65", width: 1.25 });
  T(s, "train 1,582회를 다 돌면 1 epoch", { x: RX + bw / 2 + 0.1, y: ys[3] + bh + 0.02, w: W - MX - (RX + bw / 2 + 0.1), h: 0.28, fontSize: 10.5, color: C.accent6 });
  tbox(s, RX, ys[3] + bh + g + 0.1, RW, 0.7, TINT.teal, "epoch 끝: validation macro-F1을 재고, 가장 높았던 epoch의 가중치를 최종 모델로 쓴다",
    { fontSize: 12.5, align: "left", pad: 0.15, color: INK.teal, bold: true });
  caption(s, "흐름 참고: Cacciari & Ranfagni (2024) Fig. 5, CC BY 4.0", RX, BOT - 0.28, RW, 0.28, { fontSize: 10 });
}

// ================================================================ 17. 실험 설계
function slideDesign() {
  const s = contentSlide(6, "6  실험 · 실험 설계", "validation으로 설정을 고르고, test로 한 번 판단한다",
    "실험의 목적은 압력+유량 1D CNN이 성공 기준을 넘는지 확인하는 것입니다. 데이터는 세 묶음으로 나눴습니다. train으로 가중치를 학습하고, validation으로 설정과 epoch를 고르고, test는 설정을 고정한 뒤 마지막에 한 번만 예측합니다. 설정을 고를 때 쓴 데이터로 성능을 재면 점수가 실제보다 높게 나오기 때문에 둘을 나눴습니다.");
  box(s, MX, TOP, CW, 0.62, TINT.green, { name: "purpose" });
  T(s, [{ text: "목적  ", options: { bold: true, color: INK.green } },
    { text: "압력과 유량 시계열로 내부 누설을 진단하는 1D CNN이 성공 기준(누설 재현율 0.99, 누설 정밀도 0.95, 등급별 F1 0.95 이상)을 넘는지 확인한다.", options: {} }],
  { x: MX + 0.2, y: TOP + 0.05, w: CW - 0.4, h: 0.52, fontSize: 14.5, valign: "middle" });
  const sets = [
    ["train", "1,582회", "모델 가중치를 학습한다", TINT.train, C.accent6, 1582],
    ["validation", "306회", "설정과 epoch를 고른다", TINT.val, INK.blue, 306],
    ["test", "317회", "설정을 고정한 뒤 1번만 예측해 최종 판단", TINT.test, INK.orange, 317],
  ];
  const y1 = TOP + 0.82, gap = 0.25, bw = (CW - 2 * gap) / 3;
  sets.forEach(([name, n, role, fill, ink], i) => {
    const x = MX + i * (bw + gap);
    box(s, x, y1, bw, 1.22, fill, { name });
    T(s, [{ text: name + "  ", options: { bold: true, color: ink, fontSize: 17 } }, { text: n, options: { bold: true, fontSize: 24 } }],
      { x: x + 0.2, y: y1 + 0.1, w: bw - 0.4, h: 0.55, valign: "middle" });
    T(s, role, { x: x + 0.2, y: y1 + 0.68, w: bw - 0.4, h: 0.46, fontSize: 14 });
  });
  // proportional bar of the three sets (2,205 runs)
  const by = y1 + 1.36, total = 2205;
  let bx = MX;
  sets.forEach(([name, n, , fill, ink, k]) => {
    const w = (CW * k) / total;
    s.addText(`${name} ${n}`, { shape: SH.rect, x: bx, y: by, w, h: 0.32, fill: { color: fill }, line: { color: "FFFFFF", width: 1 },
      fontFace: FONT, fontSize: 11, bold: true, color: ink, align: "center", valign: "middle", margin: 0, objectName: `bar ${name}` });
    bx += w;
  });
  T(s, "운전 2,205회를 설정 조합 단위로 나눴다. test에는 학습에 없던 설정 조합 29개(운전 그룹 38개)만 있다.", { x: MX, y: by + 0.36, w: CW, h: 0.3, fontSize: 11.5, color: C.accent6 });
  const y2 = by + 0.82, sw = 5.55, sh = 1.78;
  const stage = (x, title, ink, fill, lines) => {
    box(s, x, y2, sw, sh, fill, { border: ink, name: title });
    T(s, P([title, { bold: true, color: ink, fontSize: 15, paraSpaceAfter: 5 }], ...lines.map((l) => ["· " + l, { fontSize: 13.5, paraSpaceAfter: 3 }])),
      { x: x + 0.2, y: y2 + 0.12, w: sw - 0.4, h: sh - 0.2 });
  };
  stage(MX, "단계 A · validation으로 설정 고르기", INK.blue, "FFFFFF", [
    "seed 100 · 101 · 102로 세 번씩 학습",
    "정규화 · 결합 위치 · 증강 · 학습 길이를 하나씩 바꿔 validation macro-F1 비교",
    "가장 좋은 설정을 고정",
  ]);
  const ax = MX + sw + 0.12;
  rarrow(s, ax, y2 + 0.75, W - 2 * MX - 2 * sw - 0.24, 0.42, C.accent6);
  T(s, "설정 고정", { x: ax - 0.1, y: y2 + 0.3, w: W - 2 * MX - 2 * sw + 0.2 - 0.04, h: 0.4, fontSize: 11.5, bold: true, align: "center", color: C.accent6 });
  stage(W - MX - sw, "단계 B · test로 최종 판단", INK.orange, "FFFFFF", [
    "고정한 설정으로 seed 0~4를 다시 학습(epoch는 validation으로 선택)",
    "test 317회를 1번만 예측",
    "성공 기준과 비교해 판단",
  ]);
}

// ================================================================ 18. validation에서 결정한 것
function slideSelection() {
  const s = contentSlide(6, "6  실험 · 실험 성능 ①", "validation에서 고른 설정",
    "validation에서는 한 번에 하나씩만 바꿔 macro-F1을 비교했습니다. 첫 모델은 0.995였고, 시점별 정규화로 바꾸자 1.000이 되어 채택했습니다. 끝에서 결합하는 방식은 0.993, 데이터 증강은 0.995로 낮아 기각했고, 100 epoch는 1.000으로 차이가 없어 60 epoch를 유지했습니다. 오른쪽은 고른 설정으로 다시 학습한 곡선이고, 점은 validation macro-F1이 가장 높아 선택된 epoch입니다.");
  const LW = 7.0;
  const ok = { fill: { color: TINT.green }, bold: true, color: INK.green };
  const no = { color: INK.red };
  table(s, [
    ["실험", "앞 실험에서 바꾼 것", "validation macro-F1", "결정"],
    ["첫 모델", "센서마다 평균·표준편차 하나로 정규화, 중간 결합, 60 epoch", "0.995 ± 0.002", "출발점"],
    [{ text: "정규화 방식", options: ok }, { text: "시점별 정규화로", options: ok }, { text: "1.000 ± 0.000", options: ok }, { text: "채택", options: ok }],
    ["결합 위치", "끝에서 결합(late fusion)으로", "0.993 ± 0.003", { text: "기각: 중간 결합보다 낮다", options: no }],
    ["데이터 증강", "진폭 ±5%, 잡음(표준편차 0.05) 추가", "0.995 ± 0.005", { text: "기각: 개선이 없다", options: no }],
    ["학습 길이", "60 → 100 epoch", "1.000 ± 0.000", { text: "기각: 차이가 없다", options: no }],
  ], { x: MX, y: TOP, w: LW, colW: [1.25, 2.6, 1.7, LW - 5.55], fontSize: 13, rowH: 0.55, colOpts: { 0: { bold: true }, 2: { align: "center" } }, maxBottom: BOT - 1.4 });
  caption(s, "압력+유량 1D CNN을 seed 100 · 101 · 102로 세 번 학습한 값의 평균 ± 표준편차. 앞 실험에서 한 가지만 바꿨다.", MX, TOP + 3.55, LW, 0.45, { fontSize: 11 });
  card(s, MX, TOP + 4.1, LW, BOT - (TOP + 4.1), TINT.blue, "고른 설정", "시점별 정규화 · 중간 결합 · 증강 없음 · 60 epoch. 각 학습에서는 validation macro-F1이 가장 높은 epoch의 가중치를 쓴다.", { titleColor: INK.blue, bodySize: 14 });
  const RX = MX + LW + 0.4, RW = W - MX - RX;
  sub(s, "epoch 선택: 고른 설정으로 다시 학습", RX, TOP - 0.04, RW, { size: 16 });
  // Right panel of report figure 29 only (validation macro-F1 per epoch), so its labels stay legible.
  const f = imgCrop(s, DOC("r2_learning_pf.png"), [650, 0, 1244, 543], RX + 0.3, TOP + 0.45, RW - 0.6, "압력+유량 1D CNN의 epoch별 validation macro-F1(seed 0~4)");
  caption(s, "고른 설정으로 seed 0~4를 다시 학습할 때 epoch마다 잰 validation macro-F1(선 하나 = seed 하나). 점 = 가장 높아 선택된 epoch(49 · 56 · 58 · 60 · 56). 약 30 epoch 이후 1.000 근처에서 안정되었다.",
    RX, TOP + 0.45 + f.h + 0.08, RW, BOT - (TOP + 0.45 + f.h + 0.08), { fontSize: 11 });
}

// ================================================================ 19. test 결과
function slideResults() {
  const s = contentSlide(6, "6  실험 · 실험 성능 ②", "test 317회: 미탐 0건, 오경보 0건, 등급 혼동 0건",
    "설정을 고정한 뒤 test 317회를 한 번 예측했습니다. seed 다섯 개 모델 모두 같은 결과였습니다. 누설 205회 중 정상으로 놓친 미탐은 0건, 정상 112회 중 누설로 본 오경보는 0건이라 누설 재현율과 정밀도가 1.000입니다. 약한 누설과 심한 누설을 바꿔 말한 등급 혼동도 0건이어서 등급별 F1, macro-F1, 정확도가 모두 1.000이고, 성공 기준을 모두 넘었습니다.");
  const gap = 0.25, sw = (CW - 3 * gap) / 4;
  [["1.000", "누설 재현율", "미탐 0건 / 누설 205회"], ["1.000", "누설 정밀도", "오경보 0건 / 누설 판단 205회"],
    ["1.000", "macro-F1", "정상 · 약한 · 심한 F1 모두 1.000"], ["1.000", "정확도", "317회 중 317회를 맞혔다"]]
    .forEach(([v, l, t], i) => stat(s, MX + i * (sw + gap), TOP, sw, 1.5, v, l, t));
  // confusion matrix (identical for seeds 0-4)
  const y0 = TOP + 1.78, lab = 1.2, cw = 1.3, ch = 0.66, hh = 0.42;
  T(s, "혼동 행렬 (행 = 실제 등급, 열 = 모델의 판단)", { x: MX, y: y0, w: 5.6, h: 0.3, fontSize: 13, bold: true, color: C.text2 });
  const names = ["정상", "약한 누설", "심한 누설"], n = [112, 102, 103];
  names.forEach((nm, j) => chip(s, `판단: ${nm}`, MX + lab + j * cw + 0.03, y0 + 0.38, cw - 0.06, hh, C.text2, "FFFFFF", { fontSize: 11.5 }));
  const kind = (i, j) => (i === j ? "" : i === 0 ? "오경보" : j === 0 ? "미탐" : "등급 혼동");
  names.forEach((nm, i) => {
    const yy = y0 + 0.38 + hh + 0.06 + i * ch;
    T(s, `실제: ${nm}`, { x: MX, y: yy, w: lab - 0.08, h: ch, fontSize: 12, bold: true, valign: "middle", align: "right" });
    names.forEach((_, j) => {
      const x = MX + lab + j * cw;
      const diag = i === j;
      s.addText(diag ? [{ text: String(n[i]), options: { fontSize: 20, bold: true, color: "FFFFFF" } }]
        : [{ text: "0", options: { fontSize: 17, bold: true, color: C.text1, breakLine: true } }, { text: kind(i, j), options: { fontSize: 9.5, color: INK.faint } }],
      { shape: SH.rect, x: x + 0.03, y: yy + 0.03, w: cw - 0.06, h: ch - 0.06, fill: { color: diag ? C.accent1 : "FFFFFF" },
        line: { color: diag ? C.accent1 : TINT.line, width: 0.75 }, fontFace: FONT, align: "center", valign: "middle", margin: 0, objectName: `cm ${i}${j}` });
    });
  });
  caption(s, "seed 0~4 다섯 모델의 혼동 행렬이 모두 같다(운전 수).", MX, y0 + 0.38 + hh + 0.1 + 3 * ch, lab + 3 * cw, 0.3, { fontSize: 11 });
  const RX = MX + lab + 3 * cw + 0.5, RW = W - MX - RX;
  T(s, "성공 기준 확인", { x: RX, y: y0, w: RW, h: 0.3, fontSize: 13, bold: true, color: C.text2 });
  const pass = { text: "충족", options: { bold: true, color: INK.green, fill: { color: TINT.green }, align: "center" } };
  table(s, [
    ["지표", "성공 기준", "seed 5개 중 가장 낮은 값", "판정"],
    ["누설 재현율", "0.99 이상", "1.000", pass],
    ["누설 정밀도", "0.95 이상", "1.000", pass],
    ["정상 F1", "0.95 이상", "1.000", pass],
    ["약한 누설 F1", "0.95 이상", "1.000", pass],
    ["심한 누설 F1", "0.95 이상", "1.000", pass],
  ], { x: RX, y: y0 + 0.38, w: RW, colW: [1.6, 1.25, RW - 3.75, 0.9], fontSize: 13, rowH: 0.42, colOpts: { 0: { bold: true }, 2: { align: "center" } }, maxBottom: BOT });
  caption(s, "test: 정상 112회, 약한 누설 102회, 심한 누설 103회.", RX, BOT - 0.3, RW, 0.3, { fontSize: 11 });
}

// ================================================================ 20. 결론 (dark)
function slideConclusion() {
  const s = contentSlide(7, "7  결론 및 향후 개선 방향", "결론: 압력·유량으로 내부 누설을 진단할 수 있다",
    "연구 질문의 답은 '만들 수 있다'입니다. 압력+유량 1D CNN은 학습에 없던 설정 조합으로 이루어진 test 317회를 오류 없이 진단했고, seed 다섯 개 모델 모두 성공 기준을 넘었습니다. SDG 9.4 관점에서는 압력 센서 하나와 유량 센서 하나, 소프트웨어만으로 상태 기반 정비의 진단이 가능하다는 근거입니다. 다만 에너지나 비용을 얼마나 줄이는지는 재지 않았습니다.",
    { master: "SEC7D", dark: true });
  const PANEL = "1E4456";
  box(s, MX, TOP, CW, 1.25, PANEL, { name: "answer" });
  chip(s, "연구 질문의 답", MX + 0.3, TOP + 0.37, 1.85, 0.5, SDG9, "FFFFFF", { fontSize: 15 });
  T(s, "만들 수 있다. 압력+유량 1D CNN은 학습에 없던 설정 조합의 test 317회를 오류 없이 진단했고, seed 5개 모델 모두 성공 기준을 넘었다.",
    { x: MX + 2.4, y: TOP + 0.12, w: CW - 2.65, h: 1.01, fontSize: 18, bold: true, color: "FFFFFF", valign: "middle" });
  const gap = 0.3, tw = (CW - 2 * gap) / 3, ty = TOP + 1.5;
  [["0 / 205", "미탐(FN)", "누설을 정상으로 놓친 운전"], ["0 / 112", "오경보(FP)", "정상을 누설로 판단한 운전"], ["0 / 205", "등급 혼동", "약한 누설과 심한 누설을 바꿔 말한 운전"]]
    .forEach(([v, l, t], i) => stat(s, MX + i * (tw + gap), ty, tw, 1.65, v, l, t,
      { fill: PANEL, vcolor: "FFFFFF", lcolor: INK.flag, scolor: INK.onDark, vsize: 38 }));
  const cy = ty + 1.9;
  box(s, MX, cy, CW, 1.45, PANEL, { name: "sdg" });
  T(s, P([["SDG 9.4 관점  ", { bold: true, color: SDG9, fontSize: 16, paraSpaceAfter: 6 }], ["설비를 고쳐 쓰며 자원 이용 효율을 높인다", { bold: true, color: "FFFFFF", fontSize: 16 }]],
    ["압력 센서 1개, 유량 센서 1개와 소프트웨어만으로 상태 기반 정비의 진단이 가능하다는 근거다. 누설일 때만 점검하면 불필요한 정지·분해(오경보)와 늦은 대응(미탐)을 줄일 수 있다. 다만 에너지·비용 절감량은 재지 않았다.", { fontSize: 14, color: INK.onDark }]),
  { x: MX + 0.3, y: cy + 0.15, w: CW - 0.6, h: BOT - cy - 0.35 });
}

// ================================================================ 21. 발견한 문제점과 향후 개선 방안
function slideImprove() {
  const s = contentSlide(7, "7  결론 및 향후 개선 방향", "발견한 문제점과 향후 개선 방안",
    "결과를 어디까지 믿을 수 있는지도 점검했습니다. 가장 큰 한계는 test가 작다는 점입니다. 오류가 0건이어도 실제 오류율이 0이라는 뜻은 아닙니다. 또 한 시험 장치의 결과이고, 성공 기준을 test 결과를 본 뒤에 정했습니다. 앞으로는 기준을 먼저 정하고 더 큰 test와 다른 장비의 데이터로 다시 확인하고, 누설 정도를 연속값으로 추정하거나 더 짧은 구간으로 진단하는 방향으로 개선하겠습니다.");
  table(s, [
    ["발견한 문제점", "왜 문제인가", "향후 개선 방안"],
    ["test가 작다", "오류 0건이어도 실제 오류율이 0은 아니다. 미탐률의 95% 상한은 약 1.5~12%다(운전 205회 ~ 그룹 25개 기준)", "같은 장비의 추가 기록이나 다른 장비의 기록으로 test 그룹 수를 늘린다"],
    ["한 시험 장치의 결과다", "다른 장비나 실제 공장에서는 검증하지 않았다", "다른 유압 장비의 기록에 같은 분할·평가 방식을 적용한다"],
    ["성공 기준을 test 결과를 본 뒤 정했다", "기준이 결과에 맞춰졌을 가능성을 배제할 수 없다", "다음 실험은 기준을 먼저 정하고(사전 등록) 새 test로 확인한다"],
    ["누설이 3단계뿐이다", "연구자가 정한 3등급이다. 실제 마모는 연속으로 진행한다", "회귀나 순서형 분류로 바꾸고, 중간 단계의 누설 데이터를 확보한다"],
    ["60초 운전 전체가 필요하다", "진단하려면 한 운전이 끝날 때까지 기다려야 한다", "10~20초 구간만 넣어도 성공 기준을 넘는지 확인한다"],
    ["비용 효과를 재지 않았다", "SDG 9.4의 효과를 수치로 말할 수 없다", "점검·정지 비용 자료로 미탐·오경보 건수를 비용으로 환산한다"],
  ], { x: MX, y: TOP, w: CW, colW: [3.0, 4.85, CW - 7.85], fontSize: 13.5, rowH: 0.68, colOpts: { 0: { bold: true } }, maxBottom: BOT });
}

// ================================================================ 22. 소프트웨어 공학
function slideSoftware(nModules, nTests) {
  const s = contentSlide(8, "8  소프트웨어 공학", "소프트웨어 공학 7단계를 따라 개발했다",
    `개발은 문제 정의부터 유지보수까지 일곱 단계를 따랐습니다. 요구사항을 R1부터 R6까지 정하고, 요구사항마다 회귀 테스트를 두어 모두 ${nTests}개를 만들었습니다. 명령 한 줄로 데이터 준비부터 학습, 그림, 보고서와 PPT 생성, 테스트까지 다시 실행할 수 있고, 결정과 정정 내역은 실험 기록과 git 이력으로 남겼습니다.`);
  const phases = ["문제 정의", "요구사항 분석", "설계", "개발", "테스트", "배포", "유지보수"];
  const fills = [C.text2, C.text2, INK.green, INK.green, INK.orange, INK.orange, INK.orange];
  const step = CW / 7, chW = step + 0.08;
  phases.forEach((p, i) => {
    s.addText(`${i + 1} ${p}`, { shape: SH.chevron, x: MX + i * step, y: TOP, w: chW, h: 0.62, fill: { color: fills[i] }, line: { color: "FFFFFF", width: 1 },
      fontFace: FONT, fontSize: 12.5, bold: true, color: "FFFFFF", align: "center", valign: "middle", margin: 0, objectName: `phase ${i + 1}` });
  });
  T(s, "유지보수에서 나온 오류·변경 요청은 요구사항 분석으로 되돌아간다.", { x: MX, y: TOP + 0.68, w: CW, h: 0.28, fontSize: 11, color: C.accent6 });
  const tag = (i) => ({ text: `${i + 1} ${phases[i]}`, options: { bold: true, color: "FFFFFF", fill: { color: fills[i] } } });
  const code = (t) => ({ text: t, options: { fontFace: MONO, fontSize: 11.5 } });
  table(s, [
    ["단계", "한 일", "산출물"],
    [tag(0), "내부 누설 진단 문제를 SDG 9.4와 연결하고, 연구 질문과 성공 기준을 정했다", "보고서 1~3장"],
    [tag(1), "데이터 정합성, 입력 제한(압력·유량만), 정보 누출 방지, 재현성, 보고 수치 일치 등 요구사항 6개(R1~R6)를 정했다", "README ‘요구사항과 검증’"],
    [tag(2), "설정 조합 단위 분할, 두 입구 1D CNN, validation 선택과 test 평가의 분리를 설계했다", "README ‘설계’, 실험 기록"],
    [tag(3), "데이터 준비 · 분할 · 학습 · 분석 · 그림 코드를 작성했다", code(`src/ (Python 모듈 ${nModules}개)`)],
    [tag(4), "요구사항마다 회귀 테스트를 두고, 전체 실행의 마지막에 자동으로 돌린다", code(`tests/ (테스트 ${nTests}개, unittest)`)],
    [tag(5), "패키지 설치 설정, 명령 한 줄로 전체 재실행, 보고서·PPT 자동 생성", code("pyproject.toml · run_all.sh")],
    [tag(6), "결정과 정정 내역을 기록하고, git 커밋 이력과 버전 태그로 관리한다", code("notes/experiment_log.md · git v1.0.0")],
  ], { x: MX, y: TOP + 1.0, w: CW, colW: [1.75, 6.55, CW - 8.3], fontSize: 12.5, rowH: 0.48, maxBottom: BOT });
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
  const ps1 = rawRows(RAW("PS1.txt"), 5), fs1 = rawRows(RAW("FS1.txt"), 5), prof = rawRows(RAW("profile.txt"), 5);
  if (ps1.some((r) => r.length !== 6000) || fs1.some((r) => r.length !== 600) || prof.some((r) => r.length !== 5)) {
    throw new Error("the raw files no longer have 6,000 / 600 / 5 columns per row");
  }
  const nModules = fs.readdirSync(path.join(ROOT, "src")).filter((f) => f.endsWith(".py")).length;
  const nTests = fs.readdirSync(path.join(ROOT, "tests")).filter((f) => /^test_.*\.py$/.test(f))
    .reduce((a, f) => a + (fs.readFileSync(path.join(ROOT, "tests", f), "utf8").match(/^\s*def test_/gm) || []).length, 0);
  slideCover();
  slideToc();
  slideProblem();
  slideMethod();
  slideMetrics();
  slideBackground();
  slideQuestion();
  slideDataset();
  slideRawFiles(ps1, fs1, prof);
  slideGraphs();
  slidePreprocess();
  slideNormalisation();
  slideWhyCnn();
  slideModel(ps1[0], fs1[0]);
  slideNotation();
  slideTraining();
  slideDesign();
  slideSelection();
  slideResults();
  slideConclusion();
  slideImprove();
  slideSoftware(nModules, nTests);
  await pres.writeFile({ fileName: OUT });
  await applyTheme(OUT, THEME);
  const dropped = await fixParagraphs(OUT);
  console.log(`wrote ${path.relative(ROOT, OUT)} (${(pres.slides || pres._slides).length} slides; ${nModules} modules, ${nTests} tests; removed ${dropped} repeated <a:pPr>)`);
}
main().catch((e) => { console.error(e); process.exit(1); });
