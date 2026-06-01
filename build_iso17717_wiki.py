from __future__ import annotations

import re
import shutil
from dataclasses import dataclass
from pathlib import Path


SOURCE = Path("clean__ISO 17717_2024-04-00_EN_3540764__c939c1a5a8ca__64d6d393e7da.md")
OUT = Path("wiki_iso17717_2024")

STANDARD = "ISO 17717:2024"
SOURCE_ID = "64d6d393e7da"
BOOK_ID = "ISO 17717_2024-04-00_EN_3540764"
BOOK_KEY = "ISO 17717_2024-04-00_EN_3540764__c939c1a5a8ca"


@dataclass(frozen=True)
class Page:
    number: int
    meta: dict[str, str]
    raw: str
    clean_lines: list[str]


@dataclass(frozen=True)
class WikiPage:
    path: str
    title: str
    page_id: str
    source_pages: list[int]
    tags: list[str]
    content: str


def normalize_text(text: str) -> str:
    return (
        text.replace("\u00a0", " ")
        .replace("\u200b", "")
        .replace("\ufeff", "")
        .replace("\xad", "")
        .replace("\x08", "")
        .replace("\t", " ")
    )


def squish(text: str) -> str:
    return re.sub(r"\s+", " ", normalize_text(text)).strip()


def slugify(text: str) -> str:
    text = normalize_text(text).lower()
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")


def parse_pages(source_text: str) -> list[Page]:
    pattern = re.compile(
        r"----- SOURCE BEGIN -----\n(?P<meta>.*?)\n----- SOURCE END -----\n(?P<body>.*?)(?=\n----- SOURCE BEGIN -----|\Z)",
        re.S,
    )
    pages: list[Page] = []
    for match in pattern.finditer(source_text):
        meta: dict[str, str] = {}
        for line in match.group("meta").splitlines():
            if ":" in line:
                key, value = line.split(":", 1)
                meta[key.strip()] = value.strip()
        number = int(meta["PAGE"])
        raw = match.group("body").strip("\n")
        pages.append(Page(number=number, meta=meta, raw=raw, clean_lines=clean_page(raw)))
    return pages


def clean_page(body: str) -> list[str]:
    lines = [normalize_text(line).rstrip() for line in body.splitlines()]

    cleaned: list[str] = []
    for line in lines:
        stripped = line.strip()
        if stripped == "ISO 17717:2024(en)":
            continue
        cleaned.append(line)

    while cleaned and not cleaned[-1].strip():
        cleaned.pop()
    if cleaned and re.fullmatch(r"(?:[ivxlcdm]+|\d+)", cleaned[-1].strip(), re.I):
        cleaned.pop()
    while cleaned and not cleaned[-1].strip():
        cleaned.pop()
    if cleaned and cleaned[-1].strip() == "© ISO 2024 – All rights reserved":
        cleaned.pop()
    while cleaned and not cleaned[-1].strip():
        cleaned.pop()

    return cleaned


def yaml_list(values: list[str] | list[int]) -> str:
    if not values:
        return "[]"
    return "[" + ", ".join(str(v) if isinstance(v, int) else f'"{v}"' for v in values) + "]"


def page_frontmatter(title: str, page_id: str, source_pages: list[int], tags: list[str]) -> str:
    return "\n".join(
        [
            "---",
            f'title: "{title}"',
            f'standard: "{STANDARD}"',
            f'source_id: "{SOURCE_ID}"',
            f'book_id: "{BOOK_ID}"',
            f'book_key: "{BOOK_KEY}"',
            f'page_id: "{page_id}"',
            f"source_pages: {yaml_list(source_pages)}",
            f"tags: {yaml_list(tags)}",
            "---",
            "",
        ]
    )


def collapse_paragraph_lines(lines: list[str]) -> list[str]:
    blocks: list[str] = []
    paragraph: list[str] = []

    def flush() -> None:
        nonlocal paragraph
        if paragraph:
            blocks.append(" ".join(paragraph))
            paragraph = []

    for raw in lines:
        line = normalize_text(raw).strip()
        if not line:
            flush()
            continue

        if is_heading_candidate(line) or line.startswith("| ") or line.startswith("- "):
            flush()
            blocks.append(line)
            continue

        if re.match(r"^[a-z]\)\s+", line):
            flush()
            blocks.append("- " + line[3:].strip())
            continue
        if line.startswith("—"):
            flush()
            blocks.append("- " + line.lstrip("— ").strip())
            continue

        paragraph.append(line)

    flush()
    return blocks


def is_heading_candidate(line: str) -> bool:
    if re.fullmatch(r"\d+\.\d+(?:\.\d+)*", line):
        return True
    if re.match(r"^\d+\.\d+(?:\.\d+)*\s+\S", line):
        return True
    if re.match(
        r"^[1-6]\s+(Scope|Normative references|Terms and definitions|Requirements|Sampling|Packing, marking, transport and storage)\b",
        line,
        re.I,
    ):
        return True
    if re.fullmatch(r"[A-F]\.\d+(?:\.\d+)*", line):
        return True
    if re.match(r"^[A-F]\.\d+(?:\.\d+)*\s+\S", line):
        return True
    if re.fullmatch(r"Annex [A-F]", line):
        return True
    if line in {"Foreword", "Bibliography"}:
        return True
    return False


def format_section_lines(lines: list[str], section_title: str, page_id: str) -> str:
    lines = [normalize_text(line).rstrip() for line in lines]
    out: list[str] = []
    i = 0

    def append_heading(text: str) -> None:
        if out and out[-1] != "":
            out.append("")
        out.append(text)
        out.append("")

    while i < len(lines):
        line = lines[i].strip()
        if not line:
            i += 1
            continue

        if i == 0 and squish(line).lower() == squish(section_title).lower():
            i += 1
            continue

        annex = re.fullmatch(r"Annex ([A-F])", line)
        if annex:
            j = i + 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            kind = lines[j].strip().strip("()") if j < len(lines) else ""
            j += 1
            while j < len(lines) and not lines[j].strip():
                j += 1
            title = lines[j].strip() if j < len(lines) else ""
            append_heading(f"## Annex {annex.group(1)}: {title}")
            out.append(f"`annex_type`: `{kind}`")
            out.append("")
            i = j + 1
            continue

        m = re.match(r"^(\d+(?:\.\d+)*)\s+(.+)$", line)
        if m and is_numbered_heading(m.group(1), m.group(2)):
            level = 2 + m.group(1).count(".")
            append_heading(f"{'#' * level} {m.group(1)} {m.group(2).strip()}")
            i += 1
            continue

        m = re.match(r"^([A-F]\.\d+(?:\.\d+)*)\s+(.+)$", line)
        if m:
            level = 2 + m.group(1).count(".")
            append_heading(f"{'#' * level} {m.group(1)} {m.group(2).strip()}")
            i += 1
            continue

        if re.fullmatch(r"\d+\.\d+(?:\.\d+)*", line) and i + 1 < len(lines):
            num = line
            title = lines[i + 1].strip()
            if title:
                level = 2 + num.count(".")
                append_heading(f"{'#' * level} {num} {title}")
                i += 2
                continue

        if re.fullmatch(r"[A-F]\.\d+(?:\.\d+)*", line) and i + 1 < len(lines):
            num = line
            title = lines[i + 1].strip()
            if title:
                level = 2 + num.count(".")
                append_heading(f"{'#' * level} {num} {title}")
                i += 2
                continue

        if line.startswith("Table "):
            if "continued" in line.lower():
                i += 1
                while i < len(lines):
                    nxt = lines[i].strip()
                    if nxt.startswith("Table ") or is_heading_candidate(nxt) or re.fullmatch(r"Annex [A-F]", nxt) or nxt == "Bibliography":
                        break
                    i += 1
                continue
            append_heading(f"### {line}")
            link = table_link_for_caption(line)
            if link:
                out.append(f"Normalized table: [{link}]({link})")
                out.append("")
            i += 1
            while i < len(lines):
                nxt = lines[i].strip()
                if nxt.startswith("Table ") or is_heading_candidate(nxt) or re.fullmatch(r"Annex [A-F]", nxt) or nxt == "Bibliography":
                    break
                i += 1
            continue

        if line.startswith("Figure "):
            append_heading(f"### {line}")
            i += 1
            continue

        if re.match(r"^[a-z]\)\s*$", line) and i + 1 < len(lines):
            item_text = lines[i + 1].strip()
            out.append(f"- {item_text}")
            i += 2
            continue

        if re.match(r"^[a-z]\)\s+", line):
            out.append("- " + line[3:].strip())
            i += 1
            continue

        if line.startswith("—"):
            out.append("- " + line.lstrip("— ").strip())
            i += 1
            continue

        paragraph = [line]
        i += 1
        while i < len(lines):
            nxt = lines[i].strip()
            if not nxt:
                i += 1
                break
            if is_heading_candidate(nxt) or nxt.startswith("Table ") or nxt.startswith("Figure "):
                break
            if re.match(r"^[a-z]\)\s*", nxt) or nxt.startswith("—"):
                break
            paragraph.append(nxt)
            i += 1
        out.append(" ".join(paragraph))
        out.append("")

    return "\n".join(out).strip() + "\n"


def is_numbered_heading(number: str, title: str) -> bool:
    if "." in number:
        return True
    expected = {
        "1": "scope",
        "2": "normative references",
        "3": "terms and definitions",
        "4": "requirements",
        "5": "sampling",
        "6": "packing, marking, transport and storage",
    }
    return expected.get(number) == squish(title).lower()


def table_link_for_caption(caption: str) -> str:
    normalized = squish(caption).lower()
    table_links = [
        ("table 1", "tables/table-01-appearance.md"),
        ("table 2", "tables/table-02-type-1-size-mass-dimensions.md"),
        ("table 3", "tables/table-03-type-2-size-mass-dimensions.md"),
        ("table 4", "tables/table-04-tensile-properties.md"),
        ("table 5", "tables/table-05-type-1-bursting-diameters.md"),
        ("table 6", "tables/table-06-type-2-bursting-diameters.md"),
        ("table 7", "tables/table-07-ozone-resistance.md"),
        ("table 8", "tables/table-08-inspection-levels-aql.md"),
        ("table b.1", "tables/table-b-01-type-1-inflatable-inspection-diameter.md"),
        ("table b.2", "tables/table-b-02-type-2-inflatable-inspection-diameter.md"),
    ]
    for prefix, link in table_links:
        if normalized.startswith(prefix):
            return link
    return ""


def collect_global_lines(pages: list[Page]) -> list[tuple[int, str]]:
    lines: list[tuple[int, str]] = []
    for page in pages:
        for line in page.clean_lines:
            lines.append((page.number, line))
    return lines


def find_start(lines: list[tuple[int, str]], target: str, start: int = 0) -> int:
    target_norm = squish(target)
    for i in range(start, len(lines)):
        if squish(lines[i][1]) == target_norm:
            return i
    raise ValueError(f"Could not find section start: {target}")


def slice_sections(pages: list[Page]) -> dict[str, tuple[list[int], list[str]]]:
    global_lines = collect_global_lines(pages)
    starts_spec = [
        ("foreword", "Foreword"),
        ("scope", "1 Scope"),
        ("normative-references", "2 Normative references"),
        ("terms-and-definitions", "3 Terms and definitions"),
        ("requirements", "4 Requirements"),
        ("sampling", "5 Sampling"),
        ("packing-marking-transport-storage", "6 Packing, marking, transport and storage"),
        ("annex-a-visual-inspection", "Annex A"),
        ("annex-b-inflatable-inspection", "Annex B"),
        ("annex-c-mass-measurement", "Annex C"),
        ("annex-d-dimension-measurement", "Annex D"),
        ("annex-e-burst-test", "Annex E"),
        ("annex-f-ozone-ageing", "Annex F"),
        ("bibliography", "Bibliography"),
    ]

    starts: list[tuple[str, int]] = []
    cursor = 0
    for key, target in starts_spec:
        idx = find_start(global_lines, target, cursor)
        starts.append((key, idx))
        cursor = idx + 1

    sections: dict[str, tuple[list[int], list[str]]] = {}
    for pos, (key, idx) in enumerate(starts):
        end = starts[pos + 1][1] if pos + 1 < len(starts) else len(global_lines)
        block = global_lines[idx:end]
        page_numbers = sorted({page for page, _ in block})
        section_lines = [line for _, line in block]
        sections[key] = (page_numbers, section_lines)

    foreword_start = starts[0][1]
    front_block = global_lines[:foreword_start]
    sections["cover-copyright-contents"] = (
        sorted({page for page, _ in front_block}),
        [line for _, line in front_block],
    )
    return sections


def md_table(headers: list[str], rows: list[list[str]]) -> str:
    escaped_rows = [[cell.replace("\n", "<br>") for cell in row] for row in rows]
    out = ["| " + " | ".join(headers) + " |", "| " + " | ".join(["---"] * len(headers)) + " |"]
    out.extend("| " + " | ".join(row) + " |" for row in escaped_rows)
    return "\n".join(out) + "\n"


def md_link(label: str, target: str) -> str:
    return f"[{label}]({target})"


def table_page(title: str, page_id: str, source_pages: list[int], tags: list[str], body: str) -> str:
    return page_frontmatter(title, page_id, source_pages, ["table", *tags]) + f"# {title}\n\n{body.strip()}\n"


SIZE_DIM_HEADERS = [
    "size_g",
    "mass_g",
    "body_length_mm",
    "body_thickness_mm",
    "neck_diameter_mm",
    "neck_length_mm",
    "neck_thickness_mm",
]

TABLE2 = [
    ["10", "10 ± 4", "200 to 300", "0,05 to 0,3", "18 to 26", "40 to 80", "0,5 to 0,9"],
    ["20", "20 ± 4", "245 to 355", "0,05 to 0,3", "20 to 28", "40 to 80", "0,5 to 0,9"],
    ["30", "30 ± 4", "340 to 460", "0,05 to 0,3", "24 to 32", "60 to 100", "0,5 to 0,9"],
    ["50", "50 ± 5", "520 to 680", "0,05 to 0,3", "25 to 33", "60 to 100", "0,5 to 0,9"],
    ["70", "70 ± 5", "540 to 740", "0,05 to 0,3", "25 to 35", "60 to 100", "0,6 to 1,0"],
    ["100", "100 ± 10", "560 to 800", "0,05 to 0,3", "26 to 40", "70 to 110", "0,8 to 1,2"],
    ["200", "200 ± 20", "950 to 1 250", "0,05 to 0,3", "28 to 54", "70 to 110", "0,8 to 1,2"],
    ["300", "300 ± 30", "1 300 to 1 700", "0,05 to 0,3", "38 to 65", "100 to 160", "0,8 to 1,2"],
    ["350", "350 ± 30", "1 450 to 1 850", "0,05 to 0,3", "39 to 65", "100 to 160", "0,8 to 1,2"],
    ["400", "400 ± 35", "1 500 to 1 900", "0,05 to 0,3", "40 to 65", "100 to 160", "0,8 to 1,2"],
    ["500", "500 ± 40", "1 800 to 2 200", "0,05 to 0,3", "46 to 70", "100 to 160", "0,8 to 1,2"],
    ["600", "600 ± 50", "2 000 to 2 400", "0,05 to 0,3", "49 to 75", "100 to 190", "0,8 to 1,2"],
    ["700", "700 ± 50", "2 100 to 2 500", "0,05 to 0,3", "49 to 75", "100 to 190", "0,8 to 1,2"],
    ["800", "800 ± 60", "2 100 to 2 500", "0,05 to 0,3", "51 to 80", "100 to 190", "1,0 to 1,4"],
    ["1 000", "1 000 ± 70", "2 100 to 2 500", "0,05 to 0,3", "51 to 86", "100 to 190", "1,1 to 1,7"],
    ["1 200", "1 200 ± 100", "2 700 to 3 300", "0,05 to 0,3", "55 to 86", "100 to 210", "1,1 to 1,7"],
    ["1 600", "1 600 ± 150", "2 900 to 3 700", "0,05 to 0,3", "73 to 90", "100 to 210", "1,1 to 1,7"],
    ["2 000", "2 000 ± 150", "2 900 to 3 700", "0,05 to 0,3", "74 to 90", "100 to 210", "1,1 to 1,7"],
    ["3 000", "3 000 ± 200", "2 900 to 3 700", "0,05 to 0,3", "75 to 90", "100 to 210", "2,1 to 2,7"],
]

TABLE3 = [
    ["10", "10 ± 4", "200 to 300", "0,15 ± 0,05", "12 to 18", "70 to 100", "1,1 ± 0,5"],
    ["20", "20 ± 4", "250 to 380", "0,15 ± 0,05", "12 to 18", "70 to 100", "1,1 ± 0,5"],
    ["30", "30 ± 4", "300 to 420", "0,15 ± 0,05", "12 to 18", "70 to 100", "1,1 ± 0,5"],
    ["50", "50 ± 4", "360 to 560", "0,15 ± 0,05", "12 to 18", "70 to 100", "1,1 ± 0,5"],
    ["70", "70 ± 5", "550 to 750", "0,15 ± 0,05", "12 to 18", "70 to 100", "1,1 ± 0,5"],
    ["100", "100 ± 10", "600 to 800", "0,15 ± 0,05", "12 to 18", "70 to 100", "1,1 ± 0,5"],
    ["200", "200 ± 12", "850 to 1 050", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["300", "300 ± 15", "950 to 1 150", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["350", "350 ± 20", "1 100 to 1 350", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["400", "400 ± 22", "1 150 to 1 400", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["500", "500 ± 25", "1 400 to 1 700", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["600", "600 ± 27", "1 600 to 1 900", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["700", "700 ± 28", "1 700 to 1 950", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["800", "800 ± 30", "1 800 to 2 050", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["1 000", "1 000 ± 35", "1 950 to 2 150", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["1 200", "1 200 ± 40", "2 200 to 2 500", "0,15 ± 0,05", "25 to 35", "100 to 140", "1,5 ± 0,5"],
    ["1 500", "1 500 ± 45", "2 300 to 2 600", "0,15 ± 0,05", "25 to 35", "120 to 160", "2,15 ± 0,55"],
    ["1 600", "1 600 ± 50", "2 300 to 2 700", "0,15 ± 0,05", "25 to 35", "120 to 160", "2,15 ± 0,55"],
    ["2 000", "2 000 ± 80", "2 800 to 3 300", "0,15 ± 0,05", "40 to 60", "160 to 200", "2,15 ± 0,55"],
    ["3 000", "3 000 ± 110", "3 200 to 3 800", "0,15 ± 0,05", "40 to 60", "160 to 200", "2,15 ± 0,55"],
]

TABLE5 = [
    ["10", "≥ 0,4"], ["20", "≥ 0,9"], ["30", "≥ 1,1"], ["50", "≥ 1,3"],
    ["70", "≥ 1,5"], ["100", "≥ 1,6"], ["200", "≥ 2,9"], ["300", "≥ 3,7"],
    ["350", "≥ 4,1"], ["400", "≥ 4,4"], ["500", "≥ 4,9"], ["600", "≥ 5,8"],
    ["700", "≥ 6,1"], ["800", "≥ 6,6"], ["1 000", "≥ 7,6"], ["1 200", "≥ 8,0"],
    ["1 600", "≥ 9,2"], ["2 000", "≥ 10,0"], ["3 000", "≥ 12,0"],
]

TABLE6 = [
    ["10", "≥ 0,4"], ["20", "≥ 0,9"], ["30", "≥ 1,2"], ["50", "≥ 1,4"],
    ["70", "≥ 1,6"], ["100", "≥ 1,8"], ["200", "≥ 3,5"], ["300", "≥ 4,3"],
    ["350", "≥ 4,8"], ["400", "≥ 5,2"], ["500", "≥ 5,7"], ["600", "≥ 6,8"],
    ["700", "≥ 6,9"], ["800", "≥ 7,4"], ["1 000", "≥ 8,2"], ["1 200", "≥ 8,9"],
    ["1 500", "≥ 10,0"], ["1 600", "≥ 10,5"], ["2 000", "≥ 11,3"], ["3 000", "≥ 13,5"],
]

TABLE_B1 = [
    ["10", "≥ 330"], ["20", "≥ 480"], ["30", "≥ 640"], ["50", "≥ 900"],
    ["70", "≥ 1 000"], ["100", "≥ 1 220"], ["200", "≥ 1 650"], ["300", "≥ 2 600"],
    ["350", "≥ 2 700"], ["400", "≥ 2 800"], ["500", "≥ 3 800"], ["600", "≥ 4 000"],
    ["700", "≥ 4 400"], ["800", "≥ 4 700"], ["1 000", "≥ 5 000"], ["1 200", "≥ 5 500"],
    ["1 600", "≥ 6 000"], ["2 000", "≥ 6 500"], ["3 000", "≥ 7 000"],
]

TABLE_B2 = [
    ["10", "≥ 330"], ["20", "≥ 800"], ["30", "≥ 900"], ["50", "≥ 1 000"],
    ["70", "≥ 1 150"], ["100", "≥ 1 300"], ["200", "≥ 2 100"], ["300", "≥ 2 900"],
    ["350", "≥ 3 200"], ["400", "≥ 3 500"], ["500", "≥ 3 800"], ["600", "≥ 4 200"],
    ["700", "≥ 4 400"], ["800", "≥ 4 900"], ["1 000", "≥ 5 300"], ["1 200", "≥ 5 800"],
    ["1 500", "≥ 6 300"], ["1 600", "≥ 6 800"], ["2 000", "≥ 7 300"], ["3 000", "≥ 9 000"],
]


def build_table_pages() -> dict[str, str]:
    note_sizes = (
        "\n\nNote: The source note says other sizes are also available for customers with special requirements."
    )
    pages: dict[str, str] = {}
    pages["tables/table-01-appearance.md"] = table_page(
        "Table 1 - Appearance",
        "iso-17717-2024-table-1",
        [6],
        ["appearance", "defects"],
        md_table(
            ["defect_class", "defect", "requirement"],
            [
                ["serious defects", "hole, cracking", "Non-existent"],
                ["serious defects", "grease mark", "Non-existent"],
                ["serious defects", "permanent creases with adhesion of the film", "Non-existent"],
                [
                    "light defects",
                    "air bubble, latex coagulum",
                    "Allowed if not concentrated, obviously thin, not more than 5 mm in diameter, and does not affect balloon film stretching.",
                ],
                [
                    "light defects",
                    "thin spot",
                    "Allowed if not concentrated, not obvious, does not affect balloon film stretching, length is not more than 10 mm, and double layer thickness is not more than 0,12 mm.",
                ],
            ],
        ),
    )
    pages["tables/table-02-type-1-size-mass-dimensions.md"] = table_page(
        "Table 2 - Size, Mass and Dimensions of Type 1 Meteorological Balloons",
        "iso-17717-2024-table-2",
        [7],
        ["type-1", "dimensions"],
        md_table(SIZE_DIM_HEADERS, TABLE2) + note_sizes,
    )
    pages["tables/table-03-type-2-size-mass-dimensions.md"] = table_page(
        "Table 3 - Size, Mass and Dimensions of Type 2 Meteorological Balloons",
        "iso-17717-2024-table-3",
        [7, 8],
        ["type-2", "dimensions"],
        md_table(SIZE_DIM_HEADERS, TABLE3) + note_sizes,
    )
    pages["tables/table-04-tensile-properties.md"] = table_page(
        "Table 4 - Tensile Properties",
        "iso-17717-2024-table-4",
        [8],
        ["tensile-property"],
        md_table(
            ["property", "requirement"],
            [
                ["tensile_strength_before_accelerated_ageing_mpa", "≥ 17,0"],
                ["elongation_at_break_before_accelerated_ageing_percent", "≥ 600"],
                [
                    "tensile_strength_after_accelerated_ageing_mpa",
                    "≥ 16,0; ageing condition: (8 ± 0,25) h at (100 ± 1) °C or (168 ± 1) h at (70 ± 1) °C",
                ],
                [
                    "elongation_at_break_after_accelerated_ageing_percent",
                    "≥ 600; ageing condition: (8 ± 0,25) h at (100 ± 1) °C or (168 ± 1) h at (70 ± 1) °C",
                ],
            ],
        ),
    )
    pages["tables/table-05-type-1-bursting-diameters.md"] = table_page(
        "Table 5 - Bursting Diameters of Type 1 Meteorological Balloons",
        "iso-17717-2024-table-5",
        [9],
        ["type-1", "bursting-diameter"],
        md_table(["size_g", "bursting_diameter_m_min"], TABLE5),
    )
    pages["tables/table-06-type-2-bursting-diameters.md"] = table_page(
        "Table 6 - Bursting Diameters of Type 2 Meteorological Balloons",
        "iso-17717-2024-table-6",
        [9],
        ["type-2", "bursting-diameter"],
        md_table(["size_g", "bursting_diameter_m_min"], TABLE6),
    )
    pages["tables/table-07-ozone-resistance.md"] = table_page(
        "Table 7 - Ozone Resistance",
        "iso-17717-2024-table-7",
        [9],
        ["ozone-resistance"],
        md_table(
            ["size_g", "ozone_resistance_time_h"],
            [[s, "2"] for s in ["300", "350", "400", "500", "600", "700", "800", "1 000", "1 200"]]
            + [[s, "3"] for s in ["1 600", "2 000", "3 000"]],
        ),
    )
    sample_text = "Number of samples: size < 300: 5 samples; 300 <= size < 1 200: 3 samples; 1 200 <= size: 1 sample."
    acceptance_text = (
        "size < 300: 4 samples shall conform to the requirement; "
        "300 <= size < 1 200: 1 sample shall conform to the requirement; "
        "1 200 <= size: 1 sample shall conform to the requirement."
    )
    pages["tables/table-08-inspection-levels-aql.md"] = table_page(
        "Table 8 - Inspection Levels and Acceptance Quality Limits",
        "iso-17717-2024-table-8",
        [9],
        ["sampling", "aql"],
        md_table(
            ["characteristic", "subcharacteristic", "inspection_level_or_sampling", "aql_or_acceptance_criterion"],
            [
                ["appearance", "serious defects", "Special Inspection Level S-2 but at least code letter D", "4,0"],
                ["appearance", "light defects", "Special Inspection Level S-2 but at least code letter D", "6,5"],
                ["size and dimensions", "", "Special Inspection Level S-2 but at least code letter D", "6,5"],
                ["bursting diameter", "", sample_text, acceptance_text],
                ["tensile property", "", sample_text, acceptance_text],
                ["ozone resistance", "", sample_text, acceptance_text],
            ],
        ),
    )
    pages["tables/table-b-01-type-1-inflatable-inspection-diameter.md"] = table_page(
        "Table B.1 - Diameter of Inflatable Inspection of Type 1 Meteorological Balloons",
        "iso-17717-2024-table-b-1",
        [15],
        ["annex-b", "type-1", "inflatable-inspection"],
        md_table(["size_g", "inflatable_inspection_diameter_mm_min"], TABLE_B1),
    )
    pages["tables/table-b-02-type-2-inflatable-inspection-diameter.md"] = table_page(
        "Table B.2 - Diameter of Inflatable Inspection of Type 2 Meteorological Balloons",
        "iso-17717-2024-table-b-2",
        [15],
        ["annex-b", "type-2", "inflatable-inspection"],
        md_table(["size_g", "inflatable_inspection_diameter_mm_min"], TABLE_B2),
    )
    return pages


TERMS = [
    ("3.1", "air bubble", "thin portion with definite edge, concave or convex, which is created by air in the balloon film"),
    ("3.2", "body thickness", "single-walled thickness of a meteorological balloon"),
    ("3.3", "cracking", "localized cracks in the balloon film"),
    ("3.4", "grease mark", "stains on the balloon film due to machine grease or oil"),
    ("3.5", "hole", "opening due to a ruptured air bubble, foreign body impurities or other external factors"),
    ("3.6", "latex coagulum", "gel adhered to inside and outside of the balloon film"),
    (
        "3.7",
        "permanent creases with adhesion of the film",
        "localized occurrence of the balloon film folding over and sticking to itself",
    ),
    (
        "3.8",
        "thin spot",
        "portion of the balloon which has no defined edge and has a film thickness which is less than that of the average thickness of the balloon film",
    ),
]


def build_terms_index() -> str:
    rows = [
        [num, term, definition, md_link("section", f"../03-terms-and-definitions.md#{slugify(num + ' ' + term)}")]
        for num, term, definition in TERMS
    ]
    return (
        page_frontmatter(
            "Terms Index",
            "iso-17717-2024-index-terms",
            [5, 6],
            ["index", "terms"],
        )
        + "# Terms Index\n\n"
        + md_table(["term_id", "term", "definition", "section_link"], rows)
    )


TABLE_INDEX = [
    ("Table 1", "Appearance", "../tables/table-01-appearance.md", "6"),
    ("Table 2", "Size, mass and dimensions of type 1 meteorological balloons", "../tables/table-02-type-1-size-mass-dimensions.md", "7"),
    ("Table 3", "Size, mass and dimensions of type 2 meteorological balloons", "../tables/table-03-type-2-size-mass-dimensions.md", "7-8"),
    ("Table 4", "Tensile properties", "../tables/table-04-tensile-properties.md", "8"),
    ("Table 5", "Bursting diameters of type 1 meteorological balloons", "../tables/table-05-type-1-bursting-diameters.md", "9"),
    ("Table 6", "Bursting diameters of type 2 meteorological balloons", "../tables/table-06-type-2-bursting-diameters.md", "9"),
    ("Table 7", "Ozone resistance", "../tables/table-07-ozone-resistance.md", "9"),
    ("Table 8", "Inspection levels and acceptance quality limits", "../tables/table-08-inspection-levels-aql.md", "9"),
    ("Table B.1", "Diameter of inflatable inspection of type 1 meteorological balloons", "../tables/table-b-01-type-1-inflatable-inspection-diameter.md", "15"),
    ("Table B.2", "Diameter of inflatable inspection of type 2 meteorological balloons", "../tables/table-b-02-type-2-inflatable-inspection-diameter.md", "15"),
]


def build_tables_index() -> str:
    rows = [[label, title, md_link(link.removeprefix("../"), link), pages] for label, title, link, pages in TABLE_INDEX]
    return (
        page_frontmatter(
            "Tables Index",
            "iso-17717-2024-index-tables",
            [6, 7, 8, 9, 15],
            ["index", "tables"],
        )
        + "# Tables Index\n\n"
        + md_table(["table_id", "title", "link", "source_pages"], rows)
    )


def build_figures_index(all_text: str) -> str:
    figures = []
    for line in all_text.splitlines():
        clean = squish(line)
        if re.match(r"^Figure [A-Z]\.\d+ — ", clean):
            figures.append(clean)
    rows = []
    for fig in figures:
        anchor = slugify(fig)
        target = ""
        if fig.startswith("Figure B.1"):
            target = f"../annex-b-inflatable-inspection.md#{anchor}"
        elif fig.startswith("Figure D.1"):
            target = f"../annex-d-dimension-measurement.md#{anchor}"
        elif fig.startswith("Figure E.1"):
            target = f"../annex-e-burst-test.md#{anchor}"
        rows.append([fig.split(" ")[1], fig, md_link("section", target) if target else ""])
    return (
        page_frontmatter(
            "Figures Index",
            "iso-17717-2024-index-figures",
            [14, 18, 21],
            ["index", "figures"],
        )
        + "# Figures Index\n\n"
        + md_table(["figure_id", "caption", "section_link"], rows)
    )


def sentence_split(text: str) -> list[str]:
    flat = re.sub(r"\s+", " ", text)
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9])", flat) if s.strip()]


def build_requirements_index(sections: dict[str, tuple[list[int], list[str]]]) -> str:
    rows: list[list[str]] = []
    for key, (pages, lines) in sections.items():
        if key in {"cover-copyright-contents"}:
            continue
        text = " ".join(squish(line) for line in lines)
        for sentence in sentence_split(text):
            if re.search(r"\bshall\b", sentence, re.I):
                rows.append([key, ", ".join(map(str, pages)), sentence])
    return (
        page_frontmatter(
            "Requirements Index",
            "iso-17717-2024-index-requirements",
            sorted({p for key, (pages, _) in sections.items() if key != "cover-copyright-contents" for p in pages}),
            ["index", "requirements", "shall"],
        )
        + "# Requirements Index\n\n"
        + "Extracted sentences containing `shall` for quick audit and search.\n\n"
        + md_table(["section_file_key", "source_pages", "requirement_sentence"], rows)
    )


def build_search_index() -> str:
    raw_rows = [
        ["appearance", "visual defects, serious defects, light defects", "../04-requirements.md#42-appearance"],
        ["air bubble", "term, defect, inflatable inspection", "../03-terms-and-definitions.md#31-air-bubble"],
        ["bursting diameter", "burst test, type 1/type 2 minimum diameter", "../04-requirements.md#45-bursting-diameters"],
        ["colour", "natural colour requirement", "../04-requirements.md#41-colour"],
        ["dimensions", "body length, body thickness, neck diameter, neck length, neck thickness", "../04-requirements.md#43-size-mass-and-dimensions"],
        ["inflatable inspection", "Annex B, inspection diameter, inflator", "../annex-b-inflatable-inspection.md"],
        ["mass measurement", "Annex C, balance, test procedure", "../annex-c-mass-measurement.md"],
        ["ozone resistance", "ozone ageing, crack, split, holes, test time", "../04-requirements.md#46-ozone-resistance"],
        ["packing", "paper box, container, certification of proof", "../06-packing-marking-transport-storage.md#61-packing"],
        ["sampling", "inspection level, AQL, samples, lot size", "../05-sampling.md"],
        ["storage", "temperature, humidity, shelf life", "../06-packing-marking-transport-storage.md#63-transport-and-storage"],
        ["tensile property", "ISO 37, ageing, tensile strength, elongation", "../04-requirements.md#44-tensile-property"],
        ["type 1", "dipping process, size table, burst table, inflatable table", "../tables/table-02-type-1-size-mass-dimensions.md"],
        ["type 2", "moulding process, size table, burst table, inflatable table", "../tables/table-03-type-2-size-mass-dimensions.md"],
        ["visual inspection", "Annex A, defect inspection report", "../annex-a-visual-inspection.md"],
    ]
    rows = [[keyword, related, md_link("primary", link)] for keyword, related, link in raw_rows]
    return (
        page_frontmatter(
            "Search Index",
            "iso-17717-2024-index-search",
            list(range(1, 29)),
            ["index", "search"],
        )
        + "# Search Index\n\n"
        + md_table(["keyword", "synonyms_or_related_terms", "primary_link"], rows)
    )


def build_source_metadata(pages: list[Page]) -> str:
    first_meta = pages[0].meta
    rows = [[key, value] for key, value in first_meta.items() if key != "PAGE"]
    page_rows = [[str(page.number), page.meta.get("REL_PATH", ""), page.meta.get("MTIME_UTC", ""), page.meta.get("BYTES", "")] for page in pages]
    return (
        page_frontmatter(
            "Source Metadata",
            "iso-17717-2024-source-metadata",
            list(range(1, 29)),
            ["metadata", "source"],
        )
        + "# Source Metadata\n\n"
        + "## Document Source\n\n"
        + md_table(["field", "value"], rows)
        + "\n## Page Metadata\n\n"
        + md_table(["page", "rel_path", "mtime_utc", "bytes"], page_rows)
    )


def build_complete_transcript(pages: list[Page]) -> str:
    chunks = [
        page_frontmatter(
            "Complete Cleaned Page Transcript",
            "iso-17717-2024-complete-transcript",
            [page.number for page in pages],
            ["transcript", "source-pages"],
        ),
        "# Complete Cleaned Page Transcript\n\n",
        "This page keeps the complete document content from the transcription, organized by source page. Scraper metadata is in `00-source-metadata.md`.\n\n",
    ]
    for page in pages:
        chunks.append(f"## Source Page {page.number}\n\n")
        body = "\n".join(page.clean_lines).strip()
        chunks.append("```text\n" + body + "\n```\n\n")
    return "".join(chunks)


def build_readme() -> str:
    nav_rows = [
        ["Source metadata", "00-source-metadata.md", "source fields and page traceability"],
        ["Cover, copyright, contents", "00-cover-copyright-contents.md", "front matter before the foreword"],
        ["Foreword", "00-foreword.md", "revision context and change list"],
        ["1 Scope", "01-scope.md", "document scope and balloon types"],
        ["2 Normative references", "02-normative-references.md", "referenced ISO documents"],
        ["3 Terms and definitions", "03-terms-and-definitions.md", "term definitions"],
        ["4 Requirements", "04-requirements.md", "requirements, property tables, ozone resistance"],
        ["5 Sampling", "05-sampling.md", "lot sampling and AQL"],
        ["6 Packing, marking, transport and storage", "06-packing-marking-transport-storage.md", "packing, marking, storage"],
        ["Annex A", "annex-a-visual-inspection.md", "visual inspection method"],
        ["Annex B", "annex-b-inflatable-inspection.md", "inflatable inspection method"],
        ["Annex C", "annex-c-mass-measurement.md", "mass measurement method"],
        ["Annex D", "annex-d-dimension-measurement.md", "dimension measurement method"],
        ["Annex E", "annex-e-burst-test.md", "burst test method"],
        ["Annex F", "annex-f-ozone-ageing.md", "ozone ageing method"],
        ["Bibliography", "bibliography.md", "bibliographic reference"],
        ["Complete transcript", "indexes/complete-transcript.md", "complete cleaned source by page"],
    ]
    nav_rows = [[entry, md_link(file, file), purpose] for entry, file, purpose in nav_rows]
    index_rows = [
        ["Search index", "indexes/search-index.md", "keywords and synonyms"],
        ["Terms index", "indexes/terms-index.md", "term table with section links"],
        ["Tables index", "indexes/tables-index.md", "all normalized table pages"],
        ["Figures index", "indexes/figures-index.md", "figure captions and links"],
        ["Requirements index", "indexes/requirements-index.md", "`shall` sentence extraction"],
    ]
    index_rows = [[entry, md_link(file, file), purpose] for entry, file, purpose in index_rows]
    return (
        page_frontmatter(
            "ISO 17717:2024 Machine-Readable Wiki",
            "iso-17717-2024-wiki-home",
            list(range(1, 29)),
            ["home", "wiki", "iso-17717"],
        )
        + "# ISO 17717:2024 Machine-Readable Wiki\n\n"
        + "This local Markdown wiki was generated from the supplied transcription. Source text remains in English; navigation and metadata are structured for search, linking, and downstream parsing.\n\n"
        + "## Structure\n\n"
        + md_table(["entry", "file", "purpose"], nav_rows)
        + "\n## Indexes\n\n"
        + md_table(["index", "file", "purpose"], index_rows)
        + "\n## Normalized Tables\n\n"
        + "All numbered tables are available under `tables/` with stable machine-oriented column names.\n\n"
        + md_table(
            ["table_id", "title", "link", "source_pages"],
            [[a, b, md_link(c.removeprefix("../"), c.removeprefix("../")), d] for a, b, c, d in TABLE_INDEX],
        )
        + "\n## Completeness\n\n"
        + "Use `indexes/complete-transcript.md` to audit completeness against the page-by-page transcription. Use `00-source-metadata.md` for the original source identifiers and PDF path.\n"
    )


def build_section_pages(sections: dict[str, tuple[list[int], list[str]]]) -> dict[str, str]:
    specs = [
        ("00-cover-copyright-contents.md", "Cover, Copyright and Contents", "iso-17717-2024-front-matter", "cover-copyright-contents", ["front-matter"]),
        ("00-foreword.md", "Foreword", "iso-17717-2024-foreword", "foreword", ["foreword"]),
        ("01-scope.md", "1 Scope", "iso-17717-2024-section-1", "scope", ["scope"]),
        ("02-normative-references.md", "2 Normative References", "iso-17717-2024-section-2", "normative-references", ["normative-references"]),
        ("03-terms-and-definitions.md", "3 Terms and Definitions", "iso-17717-2024-section-3", "terms-and-definitions", ["terms"]),
        ("04-requirements.md", "4 Requirements", "iso-17717-2024-section-4", "requirements", ["requirements"]),
        ("05-sampling.md", "5 Sampling", "iso-17717-2024-section-5", "sampling", ["sampling"]),
        (
            "06-packing-marking-transport-storage.md",
            "6 Packing, Marking, Transport and Storage",
            "iso-17717-2024-section-6",
            "packing-marking-transport-storage",
            ["packing", "marking", "storage"],
        ),
        ("annex-a-visual-inspection.md", "Annex A - Visual Inspection of Meteorological Balloons", "iso-17717-2024-annex-a", "annex-a-visual-inspection", ["annex-a", "visual-inspection"]),
        ("annex-b-inflatable-inspection.md", "Annex B - Inflatable Inspection of Meteorological Balloons", "iso-17717-2024-annex-b", "annex-b-inflatable-inspection", ["annex-b", "inflatable-inspection"]),
        ("annex-c-mass-measurement.md", "Annex C - Mass Measurement", "iso-17717-2024-annex-c", "annex-c-mass-measurement", ["annex-c", "mass-measurement"]),
        ("annex-d-dimension-measurement.md", "Annex D - Dimension Measurement", "iso-17717-2024-annex-d", "annex-d-dimension-measurement", ["annex-d", "dimension-measurement"]),
        ("annex-e-burst-test.md", "Annex E - Burst Test of Meteorological Balloons", "iso-17717-2024-annex-e", "annex-e-burst-test", ["annex-e", "burst-test"]),
        ("annex-f-ozone-ageing.md", "Annex F - Test Method of Ozone Ageing of Meteorological Balloons", "iso-17717-2024-annex-f", "annex-f-ozone-ageing", ["annex-f", "ozone-ageing"]),
        ("bibliography.md", "Bibliography", "iso-17717-2024-bibliography", "bibliography", ["bibliography"]),
    ]
    pages: dict[str, str] = {}
    for path, title, page_id, key, tags in specs:
        source_pages, lines = sections[key]
        body = format_section_lines(lines, title, page_id)
        table_links = section_table_links(key)
        if table_links:
            body += "\n## Normalized Tables\n\n" + md_table(
                ["table", "link"],
                [[label, md_link(link, link)] for label, link in table_links],
            )
        pages[path] = page_frontmatter(title, page_id, source_pages, tags) + f"# {title}\n\n" + body
    return pages


def section_table_links(key: str) -> list[list[str]]:
    mapping = {
        "requirements": [
            ["Table 1 - Appearance", "tables/table-01-appearance.md"],
            ["Table 2 - Type 1 size, mass and dimensions", "tables/table-02-type-1-size-mass-dimensions.md"],
            ["Table 3 - Type 2 size, mass and dimensions", "tables/table-03-type-2-size-mass-dimensions.md"],
            ["Table 4 - Tensile properties", "tables/table-04-tensile-properties.md"],
            ["Table 5 - Type 1 bursting diameters", "tables/table-05-type-1-bursting-diameters.md"],
            ["Table 6 - Type 2 bursting diameters", "tables/table-06-type-2-bursting-diameters.md"],
            ["Table 7 - Ozone resistance", "tables/table-07-ozone-resistance.md"],
        ],
        "sampling": [["Table 8 - Inspection levels and AQL", "tables/table-08-inspection-levels-aql.md"]],
        "annex-b-inflatable-inspection": [
            ["Table B.1 - Type 1 inflatable inspection diameter", "tables/table-b-01-type-1-inflatable-inspection-diameter.md"],
            ["Table B.2 - Type 2 inflatable inspection diameter", "tables/table-b-02-type-2-inflatable-inspection-diameter.md"],
        ],
    }
    return mapping.get(key, [])


def write_files(files: dict[str, str]) -> None:
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    for rel, content in files.items():
        path = OUT / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content.rstrip() + "\n", encoding="utf-8", newline="\n")


def verify_wiki(files: dict[str, str], pages: list[Page]) -> None:
    expected = {
        "README.md",
        "00-source-metadata.md",
        "indexes/complete-transcript.md",
        "indexes/search-index.md",
        "indexes/terms-index.md",
        "indexes/tables-index.md",
        "indexes/requirements-index.md",
    }
    missing = [path for path in expected if path not in files]
    if missing:
        raise RuntimeError(f"Missing required wiki files: {missing}")

    transcript = files["indexes/complete-transcript.md"]
    for page in pages:
        marker = f"## Source Page {page.number}"
        if marker not in transcript:
            raise RuntimeError(f"Missing transcript marker: {marker}")
        body = "\n".join(page.clean_lines).strip()
        if body and body not in transcript:
            raise RuntimeError(f"Transcript body mismatch for page {page.number}")

    for rel in [
        "tables/table-01-appearance.md",
        "tables/table-02-type-1-size-mass-dimensions.md",
        "tables/table-03-type-2-size-mass-dimensions.md",
        "tables/table-08-inspection-levels-aql.md",
        "tables/table-b-02-type-2-inflatable-inspection-diameter.md",
    ]:
        if rel not in files:
            raise RuntimeError(f"Missing normalized table file: {rel}")


def main() -> None:
    source_text = SOURCE.read_text(encoding="utf-8")
    pages = parse_pages(source_text)
    sections = slice_sections(pages)

    all_text = "\n".join(line for _, line in collect_global_lines(pages))
    files: dict[str, str] = {}
    files["README.md"] = build_readme()
    files["00-source-metadata.md"] = build_source_metadata(pages)
    files.update(build_section_pages(sections))
    files.update(build_table_pages())
    files["indexes/terms-index.md"] = build_terms_index()
    files["indexes/tables-index.md"] = build_tables_index()
    files["indexes/figures-index.md"] = build_figures_index(all_text)
    files["indexes/requirements-index.md"] = build_requirements_index(sections)
    files["indexes/search-index.md"] = build_search_index()
    files["indexes/complete-transcript.md"] = build_complete_transcript(pages)

    verify_wiki(files, pages)
    write_files(files)
    print(f"Generated {len(files)} Markdown files in {OUT}")


if __name__ == "__main__":
    main()
