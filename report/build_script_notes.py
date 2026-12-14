"""Put the presentation script into the speaker notes of a copy of the team deck.

Usage:  .venv/bin/python report/build_script_notes.py
Source text: report/발표대본_유압펌프_내부누설진단.md (the same source as build_script_docx.js)
Source deck: 팀플/01_발표자료/유압 펌프 내부 누설 진단 딥러닝 프로젝트_중간보고서.pptx (read only, never written)
Output deck: 팀플/01_발표자료/유압 펌프 내부 누설 진단 딥러닝 프로젝트_중간보고서_대본노트.pptx
"""
import re
import sys
from pathlib import Path

from pptx import Presentation

REPORT = Path(__file__).resolve().parent
SCRIPT_MD = REPORT / "발표대본_유압펌프_내부누설진단.md"
DELIVERABLES = REPORT.parents[1] / "01_발표자료"  # 팀플/01_발표자료 (report -> 04_코드_claude -> 팀플)
SOURCE_DECK = DELIVERABLES / "유압 펌프 내부 누설 진단 딥러닝 프로젝트_중간보고서.pptx"
OUTPUT_DECK = DELIVERABLES / "유압 펌프 내부 누설 진단 딥러닝 프로젝트_중간보고서_대본노트.pptx"

HEADING = re.compile(r"^### 슬라이드 (\d+) · (.+) · (약 [^·]+)$")
CUE = re.compile(r"\*\(([^)]*)\)\*")


def split_segments(paragraph):
    """'*(왼쪽 표)* 문장 ...' -> [('cue', '왼쪽 표'), ('say', '문장 ...')]."""
    segments, pos = [], 0
    for m in CUE.finditer(paragraph):
        said = paragraph[pos:m.start()].strip()
        if said:
            segments.append(("say", said))
        segments.append(("cue", m.group(1)))
        pos = m.end()
    said = paragraph[pos:].strip()
    if said:
        segments.append(("say", said))
    return segments


def parse_script(text):
    """Return one dict per slide: number, title, time label, and paragraphs (each a list of segments)."""
    slides, current = [], None
    for line in text.splitlines():
        line = line.rstrip()
        m = HEADING.match(line)
        if m:
            current = {"number": int(m[1]), "title": m[2], "time": m[3], "paragraphs": []}
            slides.append(current)
        elif line.startswith("#") or line == "---":
            current = None  # a part heading or the end matter closes the slide section
        elif current is not None and line:
            current["paragraphs"].append(split_segments(line))
    return slides


def format_note(slide):
    """Turn one parsed slide into its speaker-notes text. Each '\\n' becomes one notes paragraph.

    First line: the time budget, e.g. '[약 30초]'. Then every screen cue starts a new line in brackets,
    followed by the sentences said while pointing there: '[왼쪽 그림] 유압 펌프는 ...'.
    """
    lines = [f"[{slide['time']}]"]
    for paragraph in slide["paragraphs"]:
        line = ""
        for kind, text in paragraph:
            if kind == "cue":
                if line:
                    lines.append(line)
                line = f"[{text}]"
            else:
                line = f"{line} {text}".strip()
        if line:
            lines.append(line)
    return "\n".join(lines)


def main():
    slides = parse_script(SCRIPT_MD.read_text(encoding="utf-8"))
    deck = Presentation(str(SOURCE_DECK))
    numbers = [s["number"] for s in slides]
    if numbers != list(range(1, len(deck.slides) + 1)):
        sys.exit(f"script slides {numbers} do not match the deck's {len(deck.slides)} slides")
    for slide, info in zip(deck.slides, slides):
        frame = slide.notes_slide.notes_text_frame
        if frame is None:
            sys.exit(f"slide {info['number']}: the notes page has no text placeholder")
        frame.text = format_note(info)
    deck.save(str(OUTPUT_DECK))
    print(f"wrote {OUTPUT_DECK.name}: notes on {len(slides)} slides")


if __name__ == "__main__":
    main()
