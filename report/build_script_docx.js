// Build the Word version of the presentation script from its markdown source (single source of the text).
// Usage:  NODE_PATH=report/node_modules node report/build_script_docx.js [source.md] [output.docx]
//         (defaults: report/발표대본_유압펌프_내부누설진단.md -> 팀플/01_발표자료/발표대본_유압펌프_내부누설진단.docx
//          when this repo sits in the team folder, else report/발표대본_유압펌프_내부누설진단.docx)
// Markdown subset: # title, ## part, ### 슬라이드 N · title · 약 T, | tables |, --- (page break),
// inline *(screen cue)*, **bold**, `code`.
const fs = require("fs");
const path = require("path");
const D = require("docx");

const DIR = __dirname;
const SRC = path.resolve(process.argv[2] || path.join(DIR, "발표대본_유압펌프_내부누설진단.md"));
const TEAM_OUT_DIR = path.join(DIR, "..", "..", "01_발표자료");   // exists only in the team folder, not in a fresh clone
const OUT = path.resolve(process.argv[3] || path.join(fs.existsSync(TEAM_OUT_DIR) ? TEAM_OUT_DIR : DIR, "발표대본_유압펌프_내부누설진단.docx"));
// Latin text is Arial; Korean text uses the theme's East Asian font ("__KR__" becomes w:eastAsiaTheme on write).
const FONT = { ascii: "Arial", hAnsi: "Arial", eastAsia: "__KR__", cs: "Arial" };
const MONO = { ascii: "Consolas", hAnsi: "Consolas", eastAsia: "__KR__", cs: "Consolas" };
const PAGE = { w: 11906, h: 16838, m: 1440 };          // A4, 1 inch margins (DXA)
const CW = PAGE.w - 2 * PAGE.m;
const NAVY = "1F3A5F", CUE = "7A7873", LINE = "C3C2B7", HEAD = "E7EEF7";
const SAY = 24, CUE_SIZE = 20, TABLE = 19;              // half-points: spoken text 12 pt, cues 10 pt

// ---------- inline: *(cue)*, **bold**, `code`
function inline(text, base = {}) {
  const out = [];
  const re = /\*\(([^)]*)\)\*|\*\*(.+?)\*\*|`([^`]+)`/g;
  let pos = 0, m;
  const plain = (t) => { if (t) out.push(new D.TextRun({ text: t, ...base })); };
  while ((m = re.exec(text))) {
    plain(text.slice(pos, m.index));
    if (m[1] !== undefined) out.push(new D.TextRun({ text: `(${m[1]})`, italics: true, color: CUE, size: CUE_SIZE }));
    else if (m[2] !== undefined) out.push(new D.TextRun({ text: m[2], ...base, bold: true }));
    else out.push(new D.TextRun({ text: m[3], ...base, font: MONO }));
    pos = m.index + m[0].length;
  }
  plain(text.slice(pos));
  return out;
}

// ---------- tables: column widths follow the longest cell, within limits
const vis = (s) => [...s.replace(/\*\*|`|\*/g, "")].reduce((n, c) => n + (c.charCodeAt(0) > 0x2000 ? 2 : 1.1), 0);
function tableOf(rows) {
  const n = rows[0].length;
  const want = [...Array(n).keys()].map((c) => Math.min(Math.max(...rows.map((r) => vis(r[c] || ""))), 60) + 6);
  const total = want.reduce((a, b) => a + b, 0);
  const w = want.map((x) => Math.round((x * CW) / total));
  w[n - 1] += CW - w.reduce((a, b) => a + b, 0);
  const border = { style: D.BorderStyle.SINGLE, size: 4, color: LINE };
  const borders = { top: border, bottom: border, left: border, right: border };
  return new D.Table({
    width: { size: CW, type: D.WidthType.DXA }, columnWidths: w, layout: D.TableLayoutType.FIXED,
    rows: rows.map((r, i) => new D.TableRow({
      tableHeader: i === 0, cantSplit: true,
      children: r.map((t, c) => new D.TableCell({
        width: { size: w[c], type: D.WidthType.DXA }, borders, verticalAlign: D.VerticalAlign.CENTER,
        margins: { top: 60, bottom: 60, left: 100, right: 100 },
        shading: i === 0 ? { type: D.ShadingType.CLEAR, color: "auto", fill: HEAD } : undefined,
        children: [new D.Paragraph({ style: "TableText", keepNext: i < rows.length - 1,
          children: inline(t, { size: TABLE, bold: i === 0 ? true : undefined }) })],
      })),
    })),
  });
}

// ---------- read the markdown
const lines = fs.readFileSync(SRC, "utf8").split("\n");
const body = [];
let title = "발표 대본", i = 0, slides = 0, afterTable = false;
while (i < lines.length) {
  const l = lines[i].trimEnd();
  let m;
  if (!l) { i++; continue; }
  if ((m = l.match(/^# (.+)/))) {
    title = m[1];
    const [head, rest] = m[1].split(/: (.+)/);
    body.push(new D.Paragraph({ heading: D.HeadingLevel.TITLE, children: [new D.TextRun(head)] }));
    if (rest) body.push(new D.Paragraph({ style: "Subtitle", children: [new D.TextRun(rest)] }));
  } else if ((m = l.match(/^### 슬라이드 (\d+) · (.+) · (약 [^·]+)$/))) {
    slides++;
    body.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, children: [
      new D.TextRun(`슬라이드 ${m[1]}  ${m[2]}`),
      new D.TextRun({ text: `   ${m[3]}`, bold: false, color: CUE, size: 20 })] }));
  } else if ((m = l.match(/^## (.+)/))) {
    body.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, children: [new D.TextRun(m[1])] }));
  } else if (l === "---") {
    body.push(new D.Paragraph({ children: [new D.PageBreak()] }));
  } else if (l.startsWith("|")) {
    const rows = [];
    while (i < lines.length && lines[i].startsWith("|")) {
      const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((s) => s.trim());
      if (!cells.every((c) => /^:?-+:?$/.test(c))) rows.push(cells);
      i++;
    }
    rows.forEach((r) => { if (r.length !== rows[0].length) throw new Error("table column mismatch: " + r.join(" | ")); });
    body.push(tableOf(rows));
    afterTable = true;
    continue;
  } else {
    if (afterTable) body.push(new D.Paragraph({ style: "Gap", children: [] }));
    body.push(new D.Paragraph({ style: "Say", children: inline(l, { size: SAY }) }));
  }
  afterTable = false;
  i++;
}
if (slides !== 22) throw new Error(`expected 22 slide sections, found ${slides}`);

const H = (size, before, after, color = NAVY) => ({ run: { font: FONT, size, bold: true, color },
  paragraph: { spacing: { before, after }, keepNext: true, keepLines: true } });
const doc = new D.Document({
  title, description: "인공지능 팀프로젝트 과제설명 영상 발표 대본",
  styles: {
    default: {
      document: { run: { font: FONT, size: SAY, language: { value: "ko-KR", eastAsia: "ko-KR" } }, paragraph: { spacing: { after: 160, line: 360 } } },
      title: H(36, 0, 60), heading1: H(28, 360, 140), heading2: H(24, 280, 100, "22446E"),
    },
    paragraphStyles: [
      { id: "Normal", name: "Normal", quickFormat: true, run: { font: FONT, size: SAY }, paragraph: { spacing: { before: 0, after: 160, line: 360 } } },
      { id: "Subtitle", name: "Subtitle", basedOn: "Normal", run: { size: 26, color: NAVY }, paragraph: { spacing: { before: 0, after: 280, line: 320 } } },
      { id: "Say", name: "Script Text", basedOn: "Normal", quickFormat: true, paragraph: { spacing: { before: 0, after: 160, line: 360 } } },
      { id: "TableText", name: "Table Text", basedOn: "Normal", run: { size: TABLE }, paragraph: { spacing: { before: 0, after: 0, line: 276 } } },
      { id: "Gap", name: "Gap", basedOn: "Normal", run: { size: 8 }, paragraph: { spacing: { before: 0, after: 120, line: 240 } } },
    ],
  },
  sections: [{
    properties: { page: { size: { width: PAGE.w, height: PAGE.h }, margin: { top: PAGE.m, bottom: PAGE.m, left: PAGE.m, right: PAGE.m } } },
    footers: { default: new D.Footer({ children: [new D.Paragraph({ alignment: D.AlignmentType.CENTER, spacing: { after: 0 },
      children: [new D.TextRun({ children: [D.PageNumber.CURRENT, " / ", D.PageNumber.TOTAL_PAGES], size: 18, color: CUE })] })] }) },
    children: body,
  }],
});

// Korean font through the document theme (same method as build_report_docx.js), Normal as default, no folder entries.
D.Packer.toBuffer(doc).then(async (buf) => {
  const JSZip = require("jszip");
  const zip = await JSZip.loadAsync(buf);
  let st = await zip.file("word/styles.xml").async("string");
  if ((st.match(/w:styleId="Normal"/g) || []).length !== 1) throw new Error("Normal style not found once");
  st = st.replace(/<w:style ([^>]*w:styleId="Normal"[^>]*)>/, `<w:style w:type="paragraph" w:default="1" w:styleId="Normal">`);
  zip.file("word/styles.xml", st);
  for (const f of Object.keys(zip.files).filter((k) => /^word\/[^/]+\.xml$/.test(k))) {
    const t = await zip.file(f).async("string");
    if (t.includes("__KR__")) zip.file(f, t.replace(/w:eastAsia="__KR__"/g, 'w:eastAsiaTheme="minorEastAsia"'));
  }
  const font = (tag) => `<a:${tag}><a:latin typeface="Arial"/><a:ea typeface=""/><a:cs typeface=""/><a:font script="Hang" typeface="맑은 고딕"/></a:${tag}>`;
  const clr = [["dk1", "000000"], ["lt1", "FFFFFF"], ["dk2", NAVY], ["lt2", "E7EEF7"], ["accent1", "2A78D6"], ["accent2", "EB6834"],
    ["accent3", "1BAF7A"], ["accent4", "EDA100"], ["accent5", "52514E"], ["accent6", "898781"], ["hlink", "0563C1"], ["folHlink", "954F72"]]
    .map(([k, v]) => `<a:${k}><a:srgbClr val="${v}"/></a:${k}>`).join("");
  const fill = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const ln = `<a:ln w="6350">${fill}</a:ln>`, ef = "<a:effectStyle><a:effectLst/></a:effectStyle>";
  zip.file("word/theme/theme1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Script"><a:themeElements><a:clrScheme name="Script">${clr}</a:clrScheme><a:fontScheme name="Script">${font("majorFont")}${font("minorFont")}</a:fontScheme><a:fmtScheme name="Script"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${ln.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${ef.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
  let rel = await zip.file("word/_rels/document.xml.rels").async("string");
  rel = rel.replace("</Relationships>", '<Relationship Id="rIdTheme1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>');
  zip.file("word/_rels/document.xml.rels", rel);
  let ct = await zip.file("[Content_Types].xml").async("string");
  ct = ct.replace("</Types>", '<Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>');
  zip.file("[Content_Types].xml", ct);
  let se = await zip.file("word/settings.xml").async("string");
  if (!se.includes("themeFontLang")) se = se.replace("</w:settings>", '<w:themeFontLang w:val="en-US" w:eastAsia="ko-KR"/></w:settings>');
  zip.file("word/settings.xml", se);
  Object.keys(zip.files).filter((k) => zip.files[k].dir).forEach((k) => delete zip.files[k]);
  const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  fs.writeFileSync(OUT, out);
  console.log("wrote", path.basename(OUT), out.length, "bytes; slides", slides, "; blocks", body.length);
});
