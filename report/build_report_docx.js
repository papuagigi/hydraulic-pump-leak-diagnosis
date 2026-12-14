// Build a Word report from a markdown source (single source of the text).
// Usage:  NODE_PATH=report/node_modules node report/build_report_docx.js [source.md] [output.docx]
//         (defaults: report/보고서_재작성.md -> report/보고서_재작성_유압펌프_내부누설진단.docx;
//          run_all.sh then copies it to 팀플/02_보고서/ when this repo sits in the team folder;
//          the earlier 보고서_교정본.md and its Word file are in report/archive/)
// Markdown subset: # title, ##/###/#### headings, > box, | tables |, - and 1. lists, ```text code```,
// ![alt|w=50](picture.png|jpg|gif) with an optional width in % of the text width, "그림 N." captions.
const fs = require("fs");
const path = require("path");
const D = require("docx");

const DIR = __dirname;
const SRC = path.resolve(process.argv[2] || path.join(DIR, "보고서_재작성.md"));
const OUT = path.resolve(process.argv[3] || path.join(DIR, "보고서_재작성_유압펌프_내부누설진단.docx"));
const SRC_DIR = path.dirname(SRC);
// Latin text is Arial. Korean text uses the theme's East Asian font (Malgun Gothic on Windows, the system sans on a Mac);
// "__KR__" is turned into w:eastAsiaTheme when the file is written.
const FONT = { ascii: "Arial", hAnsi: "Arial", eastAsia: "__KR__", cs: "Arial" };
const MONO = { ascii: "Consolas", hAnsi: "Consolas", eastAsia: "__KR__", cs: "Consolas" };
const PAGE = { w: 11906, h: 16838, m: 1440 };
const CW = PAGE.w - 2 * PAGE.m;                       // content width (DXA)
const NAVY = "1F3A5F", INK2 = "52514E", LINE = "C3C2B7", HEAD = "E7EEF7", BOX = "F1F6FC";
const MAXH_PX = 640;                                  // tallest picture on a page (96 dpi px)

// ---------- inline markdown: **bold**, `code`, [text](url)
function inline(text, base = {}) {
  const out = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`|\[([^\]]+)\]\((https?:[^)]+)\)/g;
  let pos = 0, m;
  const plain = (t) => { if (t) out.push(new D.TextRun({ text: t, ...base })); };
  while ((m = re.exec(text))) {
    plain(text.slice(pos, m.index));
    if (m[1] !== undefined) out.push(new D.TextRun({ text: m[1], ...base, bold: true }));
    else if (m[2] !== undefined) out.push(new D.TextRun({ text: m[2], ...base, font: MONO }));
    else out.push(new D.ExternalHyperlink({ link: m[4], children: [new D.TextRun({ text: m[3], ...base, style: "Hyperlink" })] }));
    pos = m.index + m[0].length;
  }
  plain(text.slice(pos));
  return out;
}

// ---------- tables
const vis = (s) => [...s.replace(/\*\*|`/g, "")].reduce((n, c) => n + (c.charCodeAt(0) > 0x2000 ? 2 : /[A-Z%~]/.test(c) ? 1.4 : 1.1), 0);
function tableOf(rows) {
  const n = rows[0].length, size = n >= 5 ? 17 : 18, unit = size * 5.2;   // half-width character ≈ 0.52 em
  const minW = [], want = [];
  for (let c = 0; c < n; c++) {
    const cells = rows.map((r) => r[c] || "");
    const cap = n >= 6 ? 11 : c === 0 && n <= 4 ? 25 : 15;                       // short labels stay on one line
    const tok = Math.max(...cells.map((s) => (vis(s) <= cap ? vis(s) : Math.max(...s.split(/\s+/).map((t) => Math.min(vis(t), 16))))));
    const lens = cells.map(vis);
    minW.push(tok * unit + 220);
    want.push(Math.max(tok * unit + 220, Math.sqrt(Math.max(...lens) * (lens.reduce((a, b) => a + b, 0) / lens.length)) * unit));
  }
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  let w;
  if (sum(minW) >= CW) w = minW.map((x) => (x * CW) / sum(minW));
  else {
    const extra = want.map((x, i) => Math.max(0, x - minW[i])), room = CW - sum(minW), es = sum(extra) || 1;
    w = minW.map((x, i) => x + (extra[i] / es) * room);
    if (sum(extra) === 0) w = minW.map((x) => x + room / n);
  }
  w = w.map(Math.round);
  w[n - 1] += CW - sum(w);
  const border = { style: D.BorderStyle.SINGLE, size: 4, color: LINE };
  const borders = { top: border, bottom: border, left: border, right: border };
  return new D.Table({
    width: { size: CW, type: D.WidthType.DXA }, columnWidths: w, layout: D.TableLayoutType.FIXED,
    rows: rows.map((r, i) => new D.TableRow({
      tableHeader: i === 0, cantSplit: true,
      children: r.map((t, c) => new D.TableCell({
        width: { size: w[c], type: D.WidthType.DXA }, borders, verticalAlign: D.VerticalAlign.CENTER,
        margins: { top: 50, bottom: 50, left: 90, right: 90 },
        shading: i === 0 ? { type: D.ShadingType.CLEAR, color: "auto", fill: HEAD } : undefined,
        children: [new D.Paragraph({ style: "TableText", keepNext: i === 0 || (rows.length <= 9 && i < rows.length - 1), children: inline(t, { size, bold: i === 0 ? true : undefined }) })],
      })),
    })),
  });
}

// ---------- pictures
function imageInfo(f) {                                // [width, height, docx type] for png / jpeg / gif
  const b = fs.readFileSync(f);
  if (b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20), "png", b];
  if (b.toString("ascii", 0, 3) === "GIF") return [b.readUInt16LE(6), b.readUInt16LE(8), "gif", b];
  if (b[0] === 0xff && b[1] === 0xd8) {
    for (let o = 2; o < b.length;) {
      const marker = b[o + 1], len = b.readUInt16BE(o + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return [b.readUInt16BE(o + 7), b.readUInt16BE(o + 5), "jpg", b];
      o += 2 + len;
    }
  }
  throw new Error("unsupported image: " + f);
}
function picture(rel, altRaw) {
  const [alt, wTag] = altRaw.split("|w=");
  const f = path.resolve(SRC_DIR, rel), [pw, ph, type, data] = imageInfo(f);
  let w = (CW / 1440) * 96 * (wTag ? Number(wTag) / 100 : 1), h = (w * ph) / pw;
  if (!wTag && /leak_concept/.test(rel)) { h *= 500 / w; w = 500; }
  const tall = /architecture/.test(rel) ? 620 : MAXH_PX;
  if (h > tall) { w = (w * tall) / h; h = tall; }
  return new D.Paragraph({
    style: "Normal", alignment: D.AlignmentType.CENTER, keepNext: true, spacing: { before: 160, after: 60 },
    children: [new D.ImageRun({ type, data, transformation: { width: Math.round(w), height: Math.round(h) },
      altText: { title: alt, description: alt, name: alt } })],
  });
}
const codePara = (t, first, last) => new D.Paragraph({
  style: "CodeBlock", keepNext: !last, keepLines: true,
  shading: { type: D.ShadingType.CLEAR, color: "auto", fill: "F4F4F1" }, indent: { left: 120, right: 120 },
  spacing: { before: first ? 120 : 0, after: last ? 200 : 0 },
  children: [new D.TextRun({ text: t.replace(/\t/g, "    ").replace(/ /g, "\u00a0") || "\u00a0", font: MONO, size: 16 })],
});

// ---------- block parser
const lines = fs.readFileSync(SRC, "utf8").split("\n");
const body = [];
let olInst = 0, i = 0, firstChapter = true, TITLE = "보고서";
const boxPara = (t, last, first) => new D.Paragraph({
  style: "SummaryBox",
  shading: { type: D.ShadingType.CLEAR, color: "auto", fill: BOX }, indent: { left: 170, right: 170 },
  border: { left: { style: D.BorderStyle.SINGLE, size: 18, color: NAVY, space: 8 } },
  spacing: { before: first ? 160 : 0, after: last ? 200 : 80, line: 300 }, keepLines: true, children: inline(t),
});
const chapterId = (t) => { const m = t.match(/^(\d)\./); return m ? `ch${m[1]}` : undefined; };

while (i < lines.length) {
  const l = lines[i];
  if (!l.trim()) { i++; continue; }
  let m;
  if ((m = l.match(/^# (.*)/))) {
    TITLE = m[1];
    body.push(new D.Paragraph({ heading: D.HeadingLevel.TITLE, children: m[1].split(/(?<=이용한) /).map((t, k) => new D.TextRun({ text: t, break: k ? 1 : 0 })) }));
  } else if (/^\d{4}-\d{2}-\d{2}/.test(l)) {
    body.push(new D.Paragraph({ style: "Normal", spacing: { after: 60 }, children: [new D.TextRun({ text: "SDG 9 · 인공지능 팀프로젝트 · " + l.slice(0, 10), color: INK2 })] }));
    body.push(new D.Paragraph({ style: "Normal", spacing: { after: 240, line: 260 }, children: [new D.TextRun({ text: "[팀 이름] · [팀원 이름]", shading: { type: D.ShadingType.CLEAR, color: "auto", fill: "FFF2A8" } })] }));
  } else if ((m = l.match(/^## (.*)/))) {
    const id = chapterId(m[1]);
    const kids = inline(m[1]);
    body.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_1, pageBreakBefore: false,
      children: id ? [new D.Bookmark({ id, children: kids })] : kids }));
    if (id) firstChapter = false;
  } else if ((m = l.match(/^#### (.*)/))) {
    body.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_3, children: inline(m[1]) }));
  } else if ((m = l.match(/^### (.*)/))) {
    body.push(new D.Paragraph({ heading: D.HeadingLevel.HEADING_2, children: inline(m[1]) }));
  } else if (l.startsWith("```")) {
    const code = [];
    i++;
    while (i < lines.length && !lines[i].startsWith("```")) code.push(lines[i++]);
    code.forEach((t, k) => body.push(codePara(t, k === 0, k === code.length - 1)));
  } else if (l.startsWith(">")) {
    const q = [];
    while (i < lines.length && lines[i].startsWith(">")) { const t = lines[i].replace(/^>\s?/, ""); if (t.trim()) q.push(t); i++; }
    q.forEach((t, k) => body.push(boxPara(t, k === q.length - 1, k === 0)));
    continue;
  } else if (l.startsWith("|")) {
    const rows = [];
    while (i < lines.length && lines[i].startsWith("|")) {
      if (!/^\|\s*---/.test(lines[i])) rows.push(lines[i].replace(/^\||\|\s*$/g, "").split("|").map((s) => s.trim()));
      i++;
    }
    const n = rows[0].length;
    rows.forEach((r) => { if (r.length !== n) throw new Error("table column mismatch: " + r.join(" | ")); });
    body.push(tableOf(rows));
    body.push(new D.Paragraph({ style: "Normal", spacing: { before: 0, after: 0, line: 160, lineRule: D.LineRuleType.EXACT }, children: [] }));
    continue;
  } else if ((m = l.match(/^!\[([^\]]*)\]\(([^)]+)\)/))) {
    body.push(picture(m[2], m[1]));
  } else if (/^그림 \d+\. /.test(l)) {
    body.push(new D.Paragraph({ style: "FigCaption", keepLines: true, children: inline(l) }));
  } else if (/^\d+\. /.test(l)) {
    olInst++;
    while (i < lines.length && /^\d+\. /.test(lines[i])) {
      body.push(new D.Paragraph({ style: "ReportList", numbering: { reference: "ol", level: 0, instance: olInst },
        children: inline(lines[i].replace(/^\d+\. /, "")) }));
      i++;
    }
    continue;
  } else if (l.startsWith("- ")) {
    while (i < lines.length && lines[i].startsWith("- ")) {
      body.push(new D.Paragraph({ style: "ReportList", numbering: { reference: "ul", level: 0 }, children: inline(lines[i].slice(2)) }));
      i++;
    }
    continue;
  } else if (l.startsWith("흐름: ")) {
    const kids = [new D.TextRun({ text: "흐름: ", bold: true })];
    l.slice(4).split(" → ").forEach((t, k) => {
      if (k) kids.push(new D.TextRun(" → "));
      kids.push(new D.InternalHyperlink({ anchor: `ch${t[0]}`, children: [new D.TextRun({ text: t, style: "Hyperlink" })] }));
    });
    body.push(new D.Paragraph({ style: "Normal", spacing: { before: 60, after: 160, line: 300 }, children: kids }));
  } else {
    body.push(new D.Paragraph({ style: "Normal", children: inline(l), keepNext: /^\*\*[^*]+\*\*$/.test(l) }));
  }
  i++;
}

const H = (size, before, after, color = NAVY) => ({ run: { font: FONT, size, bold: true, color }, paragraph: { spacing: { before, after }, keepNext: true, keepLines: true } });
const doc = new D.Document({
  title: TITLE, description: "인공지능 팀프로젝트 보고서",
  styles: {
    default: {
      document: { run: { font: FONT, size: 22, language: { value: "ko-KR", eastAsia: "ko-KR" } }, paragraph: { spacing: { after: 140, line: 312 } } },
      title: H(44, 0, 120), heading1: H(32, 420, 160), heading2: H(25, 300, 120, "22446E"), heading3: H(23, 220, 100, "22446E"),
    },
    paragraphStyles: [
      { id: "Normal", name: "Normal", quickFormat: true, run: { font: FONT, size: 22 }, paragraph: { spacing: { before: 0, after: 140, line: 312 } } },
      { id: "ReportList", name: "Report List", basedOn: "Normal", paragraph: { spacing: { before: 0, after: 80, line: 300 } } },
      { id: "TableText", name: "Table Text", basedOn: "Normal", run: { size: 18 }, paragraph: { spacing: { before: 0, after: 0, line: 264 } } },
      { id: "SummaryBox", name: "Summary Box", basedOn: "Normal", paragraph: { spacing: { before: 0, after: 0, line: 300 } } },
      { id: "CodeBlock", name: "Code Block", basedOn: "Normal", run: { font: MONO, size: 16 }, paragraph: { spacing: { before: 0, after: 0, line: 252 } } },
      { id: "FigCaption", name: "Figure Caption", basedOn: "Normal", next: "Normal", quickFormat: true,
      run: { size: 19, color: INK2 }, paragraph: { spacing: { before: 0, after: 220, line: 280 } } },
    ],
  },
  numbering: { config: [
    { reference: "ul", levels: [{ level: 0, format: D.LevelFormat.BULLET, text: "•", alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 420, hanging: 260 } } } }] },
    { reference: "ol", levels: [{ level: 0, format: D.LevelFormat.DECIMAL, text: "%1.", alignment: D.AlignmentType.LEFT, style: { paragraph: { indent: { left: 460, hanging: 360 } } } }] },
  ] },
  sections: [{
    properties: { page: { size: { width: PAGE.w, height: PAGE.h }, margin: { top: PAGE.m, bottom: PAGE.m, left: PAGE.m, right: PAGE.m } } },
    footers: { default: new D.Footer({ children: [new D.Paragraph({ style: "Normal", alignment: D.AlignmentType.CENTER, spacing: { after: 0 },
      children: [new D.TextRun({ children: [D.PageNumber.CURRENT, " / ", D.PageNumber.TOTAL_PAGES], size: 18, color: INK2 })] })] }) },
    children: body,
  }],
});
// docx writes every bookmark with id 1; renumber start/end pairs, and drop folder entries from the ZIP.
D.Packer.toBuffer(doc).then(async (buf) => {
  const JSZip = require("jszip");
  const zip = await JSZip.loadAsync(buf);
  let xml = await zip.file("word/document.xml").async("string"), n = 0, e = 0;
  xml = xml.replace(/<w:bookmarkStart\b[^>]*>/g, (t) => t.replace(/w:id="[^"]*"/, `w:id="${++n}"`));
  xml = xml.replace(/<w:bookmarkEnd\b[^>]*>/g, (t) => t.replace(/w:id="[^"]*"/, `w:id="${++e}"`));
  if (n !== e) throw new Error("bookmark start/end mismatch");
  zip.file("word/document.xml", xml);
  // Mark Normal as the default paragraph style.
  let st = await zip.file("word/styles.xml").async("string");
  if ((st.match(/w:styleId="Normal"/g) || []).length !== 1) throw new Error("Normal style not found once");
  st = st.replace(/<w:style ([^>]*w:styleId="Normal"[^>]*)>/, `<w:style w:type="paragraph" w:default="1" w:styleId="Normal">`);
  zip.file("word/styles.xml", st);
  // Korean font through the document theme.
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
  zip.file("word/theme/theme1.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Report"><a:themeElements><a:clrScheme name="Report">${clr}</a:clrScheme><a:fontScheme name="Report">${font("majorFont")}${font("minorFont")}</a:fontScheme><a:fmtScheme name="Report"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${ln.repeat(3)}</a:lnStyleLst><a:effectStyleLst>${ef.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`);
  let rel = await zip.file("word/_rels/document.xml.rels").async("string");
  rel = rel.replace("</Relationships>", '<Relationship Id="rIdTheme1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/></Relationships>');
  zip.file("word/_rels/document.xml.rels", rel);
  let ct = await zip.file("[Content_Types].xml").async("string");
  ct = ct.replace("</Types>", '<Override PartName="/word/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/></Types>');
  zip.file("[Content_Types].xml", ct);
  // Tell Word which theme font script to use for East Asian text.
  let se = await zip.file("word/settings.xml").async("string");
  if (!se.includes("themeFontLang")) se = se.replace("</w:settings>", '<w:themeFontLang w:val="en-US" w:eastAsia="ko-KR"/></w:settings>');
  zip.file("word/settings.xml", se);
  Object.keys(zip.files).filter((k) => zip.files[k].dir).forEach((k) => delete zip.files[k]);
  const out = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
  fs.writeFileSync(OUT, out);
  console.log("wrote", path.basename(OUT), out.length, "bytes; blocks", body.length, "; bookmarks", n);
});
