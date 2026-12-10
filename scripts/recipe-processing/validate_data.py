#!/usr/bin/env python3
"""Read-only structural and data-quality validator for the immutable source CSV.

Reads data/raw/IndianFoodDatasetCSV.csv and data/raw/source-provenance.json,
never mutates the source CSV, applies no arbitrary auto-rejection thresholds,
and generates docs/reports/SOURCE_CSV_VALIDATION_REPORT.md.
"""

from __future__ import annotations

import csv
import hashlib
import html
import json
import re
import statistics
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

REPO_ROOT = Path(__file__).resolve().parents[2]
RAW_CSV_PATH = REPO_ROOT / "data" / "raw" / "IndianFoodDatasetCSV.csv"
PROVENANCE_PATH = REPO_ROOT / "data" / "raw" / "source-provenance.json"
REPORT_PATH = REPO_ROOT / "docs" / "reports" / "SOURCE_CSV_VALIDATION_REPORT.md"

EXPECTED_ROW_COUNT = 6871
EXPECTED_HEADERS = [
    "Srno",
    "RecipeName",
    "TranslatedRecipeName",
    "Ingredients",
    "TranslatedIngredients",
    "PrepTimeInMins",
    "CookTimeInMins",
    "TotalTimeInMins",
    "Servings",
    "Cuisine",
    "Course",
    "Diet",
    "Instructions",
    "TranslatedInstructions",
    "URL",
]

NUMERIC_COLUMNS = [
    "Srno",
    "PrepTimeInMins",
    "CookTimeInMins",
    "TotalTimeInMins",
    "Servings",
]

TEXT_COLUMNS = [
    "RecipeName",
    "TranslatedRecipeName",
    "Ingredients",
    "TranslatedIngredients",
    "Cuisine",
    "Course",
    "Diet",
    "Instructions",
    "TranslatedInstructions",
    "URL",
]

HTML_ENTITY_RE = re.compile(r"&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);")
HTML_TAG_RE = re.compile(r"</?[a-zA-Z][^>]*>")
DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
NON_ASCII_RE = re.compile(r"[^\x00-\x7F]")
NON_VEG_TERM_RE = re.compile(
    r"\b(chicken|mutton|lamb|beef|pork|prawn|prawns|shrimp|fish|salmon|tuna|crab|lobster|bacon|ham|turkey|duck)\b",
    re.IGNORECASE,
)
EGG_TERM_RE = re.compile(r"\b(egg|eggs)\b", re.IGNORECASE)
DIET_LIKE_COURSES = {
    "Vegetarian",
    "High Protein Vegetarian",
    "Vegan",
    "Non Vegeterian",
    "Eggetarian",
    "No Onion No Garlic (Sattvic)",
    "Sugar Free Diet",
}


def compute_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def script_family(ch: str) -> str:
    code = ord(ch)
    if code < 128:
        return "ASCII"
    if 0x0900 <= code <= 0x097F:
        return "Devanagari"
    if 0x0980 <= code <= 0x09FF:
        return "Bengali"
    if 0x0A00 <= code <= 0x0A7F:
        return "Gurmukhi"
    if 0x0A80 <= code <= 0x0AFF:
        return "Gujarati"
    if 0x0B80 <= code <= 0x0BFF:
        return "Tamil"
    if 0x0C00 <= code <= 0x0C7F:
        return "Telugu"
    if 0x0C80 <= code <= 0x0CFF:
        return "Kannada"
    if 0x0D00 <= code <= 0x0D7F:
        return "Malayalam"
    name = unicodedata.name(ch, "")
    if "LATIN" in name:
        return "Extended Latin"
    if any(token in name for token in ("QUOTATION", "DASH", "HYPHEN", "ELLIPSIS", "SPACE", "BULLET")):
        return "Unicode Punctuation/Whitespace"
    if "FRACTION" in name or "DEGREE" in name or "VULGAR" in name:
        return "Fractions/Symbols"
    return "Other Unicode"


def normalize_key(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip()).casefold()


def percentile(sorted_values: list[int], pct: float) -> int:
    if not sorted_values:
        return 0
    idx = min(len(sorted_values) - 1, max(0, int(round((pct / 100.0) * (len(sorted_values) - 1)))))
    return sorted_values[idx]


def validate() -> dict[str, Any]:
    provenance = json.loads(PROVENANCE_PATH.read_text(encoding="utf-8"))
    raw_bytes = RAW_CSV_PATH.read_bytes()
    actual_size = len(raw_bytes)
    actual_sha256 = compute_sha256(RAW_CSV_PATH)

    has_utf8_bom = raw_bytes.startswith(b"\xef\xbb\xbf")
    utf8_decode_ok = True
    utf8_error: str | None = None
    try:
        decoded_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        utf8_decode_ok = False
        utf8_error = str(exc)
        decoded_text = raw_bytes.decode("utf-8-sig", errors="replace")

    replacement_char_count = decoded_text.count("\ufffd")
    crlf_count = decoded_text.count("\r\n")
    lf_only_count = decoded_text.count("\n") - crlf_count
    stray_cr_count = decoded_text.count("\r") - crlf_count

    control_char_counter: Counter[str] = Counter()
    for ch in decoded_text:
        if ord(ch) < 32 and ch not in ("\r", "\n", "\t"):
            control_char_counter[f"U+{ord(ch):04X}"] += 1

    rows: list[list[str]] = []
    with RAW_CSV_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.reader(handle)
        headers = next(reader)
        for row in reader:
            rows.append(row)

    ragged_rows = [(idx + 2, len(row)) for idx, row in enumerate(rows) if len(row) != len(EXPECTED_HEADERS)]

    records: list[dict[str, str]] = [
        dict(zip(headers, row, strict=False)) for row in rows if len(row) == len(EXPECTED_HEADERS)
    ]

    # Missing values per column
    missing_by_col: dict[str, list[dict[str, str]]] = defaultdict(list)
    whitespace_only_by_col: dict[str, int] = Counter()
    leading_trailing_ws_by_col: dict[str, int] = Counter()
    html_entity_by_col: dict[str, int] = Counter()
    html_tag_by_col: dict[str, int] = Counter()
    non_ascii_rows_by_col: dict[str, int] = Counter()
    devanagari_rows_by_col: dict[str, int] = Counter()
    script_families_by_col: dict[str, Counter[str]] = defaultdict(Counter)

    # Duplicates
    exact_counts: dict[str, Counter[str]] = {
        col: Counter() for col in ("Srno", "RecipeName", "TranslatedRecipeName", "URL")
    }
    norm_groups: dict[str, dict[str, list[str]]] = {
        col: defaultdict(list) for col in ("RecipeName", "TranslatedRecipeName", "URL")
    }

    # Numerics & times
    numeric_values: dict[str, list[int]] = defaultdict(list)
    non_integer_values: dict[str, list[tuple[str, str]]] = defaultdict(list)
    negative_values: dict[str, list[tuple[str, int]]] = defaultdict(list)
    zero_counts: dict[str, int] = Counter()
    time_mismatches: list[dict[str, Any]] = []
    outliers: dict[str, list[dict[str, Any]]] = defaultdict(list)

    # Taxonomies & derived distributions
    cuisine_counts: Counter[str] = Counter()
    course_counts: Counter[str] = Counter()
    diet_counts: Counter[str] = Counter()
    difficulty_counts: Counter[str] = Counter()
    quick_easy_buckets: Counter[str] = Counter()
    url_domains: Counter[str] = Counter()
    malformed_urls: list[tuple[str, str]] = []
    name_differs_from_translated = 0
    ingredients_differ_from_translated = 0
    instructions_differ_from_translated = 0
    short_instructions: list[dict[str, Any]] = []
    veg_with_meat_term: list[dict[str, Any]] = []
    veg_with_egg_term: list[dict[str, Any]] = []
    vegan_with_dairy_or_egg: list[dict[str, Any]] = []
    dairy_term_re = re.compile(r"\b(milk|ghee|butter|paneer|curd|yogurt|cheese|cream|dahi|khoya|mawa|honey)\b", re.IGNORECASE)

    for rec in records:
        srno = rec.get("Srno", "")
        recipe_name = rec.get("RecipeName", "")

        for col in headers:
            val = rec.get(col, "")
            if val == "":
                missing_by_col[col].append({"Srno": srno, "RecipeName": recipe_name})
            elif val.strip() == "":
                whitespace_only_by_col[col] += 1
                missing_by_col[col].append({"Srno": srno, "RecipeName": recipe_name})
            elif val != val.strip():
                leading_trailing_ws_by_col[col] += 1

            if HTML_ENTITY_RE.search(val):
                # Distinguish real HTML entities from plain ampersands
                if html.unescape(val) != val:
                    html_entity_by_col[col] += 1
            if HTML_TAG_RE.search(val):
                html_tag_by_col[col] += 1
            if NON_ASCII_RE.search(val):
                non_ascii_rows_by_col[col] += 1
                seen_scripts = {script_family(ch) for ch in val if ord(ch) >= 128}
                for sf in seen_scripts:
                    script_families_by_col[col][sf] += 1
            if DEVANAGARI_RE.search(val):
                devanagari_rows_by_col[col] += 1

        for col in exact_counts:
            exact_counts[col][rec[col]] += 1
        for col in norm_groups:
            norm_groups[col][normalize_key(rec[col])].append(f"{srno}: {rec[col]}")

        parsed_nums: dict[str, int] = {}
        for col in NUMERIC_COLUMNS:
            raw_val = rec[col].strip()
            try:
                int_val = int(raw_val)
                parsed_nums[col] = int_val
                numeric_values[col].append(int_val)
                if int_val < 0:
                    negative_values[col].append((srno, int_val))
                if int_val == 0:
                    zero_counts[col] += 1
            except ValueError:
                non_integer_values[col].append((srno, raw_val))

        if all(k in parsed_nums for k in ("PrepTimeInMins", "CookTimeInMins", "TotalTimeInMins")):
            prep = parsed_nums["PrepTimeInMins"]
            cook = parsed_nums["CookTimeInMins"]
            total = parsed_nums["TotalTimeInMins"]
            if prep + cook != total:
                time_mismatches.append(
                    {
                        "Srno": srno,
                        "RecipeName": recipe_name,
                        "prep": prep,
                        "cook": cook,
                        "total": total,
                    }
                )

            if total < 20:
                difficulty_counts["Easy (< 20 min)"] += 1
            elif total <= 45:
                difficulty_counts["Medium (20–45 min)"] += 1
            else:
                difficulty_counts["Hard (> 45 min)"] += 1

            if total < 15:
                quick_easy_buckets["Under 15 min"] += 1
            elif total <= 30:
                quick_easy_buckets["15–30 min"] += 1
            elif total <= 45:
                quick_easy_buckets["30–45 min"] += 1
            else:
                quick_easy_buckets["Over 45 min"] += 1

            if total == 0:
                outliers["total_time_zero"].append({"Srno": srno, "RecipeName": recipe_name, "value": total})
            if prep > 240:
                outliers["prep_over_240m"].append({"Srno": srno, "RecipeName": recipe_name, "value": prep})
            if cook > 240:
                outliers["cook_over_240m"].append({"Srno": srno, "RecipeName": recipe_name, "value": cook})
            if total > 360:
                outliers["total_over_360m"].append({"Srno": srno, "RecipeName": recipe_name, "value": total})

        if "Servings" in parsed_nums:
            servings = parsed_nums["Servings"]
            if servings <= 0:
                outliers["servings_non_positive"].append({"Srno": srno, "RecipeName": recipe_name, "value": servings})
            elif servings > 20:
                outliers["servings_over_20"].append({"Srno": srno, "RecipeName": recipe_name, "value": servings})

        cuisine_counts[rec["Cuisine"]] += 1
        course_counts[rec["Course"]] += 1
        diet_counts[rec["Diet"]] += 1

        parsed_url = urlparse(rec["URL"].strip())
        if parsed_url.scheme in ("http", "https") and parsed_url.netloc:
            url_domains[parsed_url.netloc.lower()] += 1
        else:
            malformed_urls.append((srno, rec["URL"]))

        if rec["RecipeName"] != rec["TranslatedRecipeName"]:
            name_differs_from_translated += 1
        if rec["Ingredients"] != rec["TranslatedIngredients"]:
            ingredients_differ_from_translated += 1
        if rec["Instructions"] != rec["TranslatedInstructions"]:
            instructions_differ_from_translated += 1

        if len(rec["TranslatedInstructions"].strip()) < 100:
            short_instructions.append(
                {
                    "Srno": srno,
                    "RecipeName": recipe_name,
                    "length": len(rec["TranslatedInstructions"].strip()),
                }
            )

        # D07 semantic observation checks (read-only audit; never alters or infers labels)
        diet_val = rec["Diet"].strip()
        ing_text = rec["TranslatedIngredients"]
        if diet_val in ("Vegetarian", "High Protein Vegetarian", "Vegan"):
            meat_matches = sorted({m.group(0).lower() for m in NON_VEG_TERM_RE.finditer(ing_text)})
            if meat_matches:
                veg_with_meat_term.append(
                    {"Srno": srno, "RecipeName": recipe_name, "Diet": diet_val, "terms": meat_matches}
                )
            egg_matches = sorted({m.group(0).lower() for m in EGG_TERM_RE.finditer(ing_text)})
            if egg_matches:
                veg_with_egg_term.append(
                    {"Srno": srno, "RecipeName": recipe_name, "Diet": diet_val, "terms": egg_matches}
                )
        if diet_val == "Vegan":
            dairy_matches = sorted({m.group(0).lower() for m in dairy_term_re.finditer(ing_text)})
            if dairy_matches:
                vegan_with_dairy_or_egg.append(
                    {"Srno": srno, "RecipeName": recipe_name, "Diet": diet_val, "terms": dairy_matches}
                )

    numeric_stats: dict[str, dict[str, Any]] = {}
    for col in NUMERIC_COLUMNS:
        vals = sorted(numeric_values[col])
        numeric_stats[col] = {
            "count": len(vals),
            "min": vals[0] if vals else None,
            "median": statistics.median(vals) if vals else None,
            "p95": percentile(vals, 95),
            "p99": percentile(vals, 99),
            "max": vals[-1] if vals else None,
            "zeroCount": zero_counts[col],
            "negativeCount": len(negative_values[col]),
            "nonIntegerCount": len(non_integer_values[col]),
        }

    exact_dups = {col: {k: v for k, v in cnt.items() if v > 1} for col, cnt in exact_counts.items()}
    norm_dups = {col: {k: v for k, v in grp.items() if len(v) > 1} for col, grp in norm_groups.items()}

    # Sort outliers descending by value for concise sample reporting
    for key in outliers:
        outliers[key].sort(key=lambda item: item["value"], reverse=True)

    return {
        "provenance": provenance,
        "actualSize": actual_size,
        "actualSha256": actual_sha256,
        "sha256Matches": actual_sha256 == provenance["sha256"],
        "sizeMatches": actual_size == provenance["byteSize"],
        "encoding": {
            "hasUtf8Bom": has_utf8_bom,
            "utf8DecodeOk": utf8_decode_ok,
            "utf8Error": utf8_error,
            "replacementCharCount": replacement_char_count,
            "crlfCount": crlf_count,
            "lfOnlyCount": lf_only_count,
            "strayCrCount": stray_cr_count,
            "controlChars": dict(control_char_counter),
        },
        "schema": {
            "headers": headers,
            "headersMatchExpected": headers == EXPECTED_HEADERS,
            "rowCount": len(rows),
            "rowCountMatchesExpected": len(rows) == EXPECTED_ROW_COUNT,
            "raggedRows": ragged_rows,
        },
        "duplicates": {
            "exact": exact_dups,
            "normalized": norm_dups,
        },
        "missingByCol": dict(missing_by_col),
        "whitespaceOnlyByCol": dict(whitespace_only_by_col),
        "leadingTrailingWsByCol": dict(leading_trailing_ws_by_col),
        "htmlEntityByCol": dict(html_entity_by_col),
        "htmlTagByCol": dict(html_tag_by_col),
        "multilingual": {
            "nonAsciiRowsByCol": dict(non_ascii_rows_by_col),
            "devanagariRowsByCol": dict(devanagari_rows_by_col),
            "scriptFamiliesByCol": {col: dict(cnt) for col, cnt in script_families_by_col.items()},
            "nameDiffersFromTranslated": name_differs_from_translated,
            "ingredientsDifferFromTranslated": ingredients_differ_from_translated,
            "instructionsDifferFromTranslated": instructions_differ_from_translated,
        },
        "numericStats": numeric_stats,
        "timeMismatches": time_mismatches,
        "outliers": dict(outliers),
        "taxonomies": {
            "cuisines": cuisine_counts.most_common(),
            "courses": course_counts.most_common(),
            "diets": diet_counts.most_common(),
            "dietLikeCourseRows": sum(count for name, count in course_counts.items() if name in DIET_LIKE_COURSES),
            "difficulty": dict(difficulty_counts),
            "quickEasyBuckets": dict(quick_easy_buckets),
        },
        "urls": {
            "domains": url_domains.most_common(),
            "malformedCount": len(malformed_urls),
            "malformedSamples": malformed_urls[:10],
        },
        "qualityObservations": {
            "shortInstructionsCount": len(short_instructions),
            "shortInstructionsSamples": sorted(short_instructions, key=lambda item: item["length"])[:10],
            "vegWithMeatTermCount": len(veg_with_meat_term),
            "vegWithMeatTermSamples": veg_with_meat_term[:10],
            "vegWithEggTermCount": len(veg_with_egg_term),
            "vegWithEggTermSamples": veg_with_egg_term[:10],
            "veganWithDairyOrHoneyCount": len(vegan_with_dairy_or_egg),
            "veganWithDairyOrHoneySamples": vegan_with_dairy_or_egg[:10],
        },
    }


def render_markdown(summary: dict[str, Any]) -> str:
    prov = summary["provenance"]
    enc = summary["encoding"]
    schema = summary["schema"]
    dups = summary["duplicates"]
    multi = summary["multilingual"]
    tax = summary["taxonomies"]
    qual = summary["qualityObservations"]

    utf8_status = "PASS (zero decode errors)" if enc["utf8DecodeOk"] else f"FAIL ({enc['utf8Error']})"
    time_status = (
        "PASS — 0 mismatches"
        if not summary["timeMismatches"]
        else f"FAIL — {len(summary['timeMismatches'])} mismatches"
    )

    lines: list[str] = [
        "# Cooking Buddy — Source CSV Validation Report",
        "",
        "**Stage:** Stage 2 — Catalogue & Database (Source Validation Only)  ",
        f"**Validated Date:** {prov['copiedDate']}  ",
        f"**Source File:** `{prov['relativePath']}`  ",
        f"**Provenance Manifest:** `data/raw/source-provenance.json`  ",
        "**Validator Script:** `scripts/recipe-processing/validate_data.py`  ",
        "**Mutation Policy:** Read-only validation; original CSV bytes were never modified and no records were discarded or auto-rejected.",
        "",
        "---",
        "",
        "## 1. File Integrity & Provenance Verification",
        "",
        "| Check | Expected | Actual | Status |",
        "| :--- | :--- | :--- | :---: |",
        f"| SHA-256 checksum | `{prov['sha256']}` | `{summary['actualSha256']}` | {'**PASS**' if summary['sha256Matches'] else '**FAIL**'} |",
        f"| Exact byte size | `{prov['byteSize']:,}` bytes (`{prov['byteSize'] / (1024 * 1024):.2f} MiB`) | `{summary['actualSize']:,}` bytes | {'**PASS**' if summary['sizeMatches'] else '**FAIL**'} |",
        f"| Record count | `{EXPECTED_ROW_COUNT:,}` | `{schema['rowCount']:,}` | {'**PASS**' if schema['rowCountMatchesExpected'] else '**FAIL**'} |",
        f"| Column count & exact 15 headers | `15` exact headers | `{len(schema['headers'])}` headers | {'**PASS**' if schema['headersMatchExpected'] else '**FAIL**'} |",
        f"| Ragged/malformed CSV rows | `0` | `{len(schema['raggedRows'])}` | {'**PASS**' if not schema['raggedRows'] else '**FAIL**'} |",
        "",
        f"- **License note:** {prov['license']['name']} — {prov['license']['attributionNote']}",
        f"- **Verified headers (15):** `{', '.join(schema['headers'])}`",
        "",
        "---",
        "",
        "## 2. Encoding & Multilingual Text Integrity",
        "",
        f"- **Strict UTF-8 decoding:** {utf8_status}",
        f"- **UTF-8 BOM (`EF BB BF`) present:** `{'Yes' if enc['hasUtf8Bom'] else 'No'}` (handled via `utf-8-sig` without altering the source file)",
        f"- **Unicode replacement characters (`U+FFFD`):** `{enc['replacementCharCount']}`",
        f"- **Unexpected control characters (excluding CR/LF/TAB):** `{len(enc['controlChars'])}` ({enc['controlChars'] or 'none'})",
        f"- **Line endings:** `{enc['crlfCount']:,}` CRLF, `{enc['lfOnlyCount']:,}` LF-only, `{enc['strayCrCount']:,}` stray CR",
        f"- **Source vs. translated column differences:** `RecipeName` differs in `{multi['nameDiffersFromTranslated']:,}` rows; `Ingredients` differs in `{multi['ingredientsDifferFromTranslated']:,}` rows; `Instructions` differs in `{multi['instructionsDifferFromTranslated']:,}` rows.",
        "",
        "### Non-ASCII & Script Coverage by Column",
        "",
        "| Column | Rows with Non-ASCII | Rows with Devanagari | Script Breakdown (Row Counts) |",
        "| :--- | ---: | ---: | :--- |",
    ]

    for col in TEXT_COLUMNS:
        non_ascii = multi["nonAsciiRowsByCol"].get(col, 0)
        deva = multi["devanagariRowsByCol"].get(col, 0)
        scripts = multi["scriptFamiliesByCol"].get(col, {})
        script_str = ", ".join(f"{k}: {v}" for k, v in sorted(scripts.items(), key=lambda x: -x[1])) or "ASCII only"
        lines.append(f"| `{col}` | {non_ascii:,} | {deva:,} | {script_str} |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 3. Duplicates & Missing Values",
            "",
            "### Uniqueness Checks",
            "",
            "| Column | Exact Duplicate Values | Case/Whitespace-Normalized Duplicate Groups |",
            "| :--- | ---: | ---: |",
            f"| `Srno` | {len(dups['exact']['Srno'])} | — |",
            f"| `RecipeName` | {len(dups['exact']['RecipeName'])} | {len(dups['normalized']['RecipeName'])} |",
            f"| `TranslatedRecipeName` | {len(dups['exact']['TranslatedRecipeName'])} | {len(dups['normalized']['TranslatedRecipeName'])} |",
            f"| `URL` | {len(dups['exact']['URL'])} | {len(dups['normalized']['URL'])} |",
            "",
        ]
    )

    for col in ("RecipeName", "TranslatedRecipeName", "URL"):
        norm_col_dups = dups["normalized"][col]
        if norm_col_dups:
            lines.append(f"**Normalized duplicate groups in `{col}` ({len(norm_col_dups)}):**")
            for entries in list(norm_col_dups.values())[:10]:
                lines.append(f"- {' | '.join(entries)}")
            lines.append("")

    lines.extend(
        [
            "### Missing Values Across All 15 Columns",
            "",
            "| Column | Missing/Empty Rows | Leading/Trailing Whitespace Rows | Decodable HTML Entities | HTML Tag Patterns |",
            "| :--- | ---: | ---: | ---: | ---: |",
        ]
    )
    for col in schema["headers"]:
        miss = len(summary["missingByCol"].get(col, []))
        ws = summary["leadingTrailingWsByCol"].get(col, 0)
        ent = summary["htmlEntityByCol"].get(col, 0)
        tag = summary["htmlTagByCol"].get(col, 0)
        lines.append(f"| `{col}` | {miss:,} | {ws:,} | {ent:,} | {tag:,} |")

    lines.append("")
    for col in ("Ingredients", "TranslatedIngredients"):
        rows_missing = summary["missingByCol"].get(col, [])
        if rows_missing:
            formatted = ", ".join(f"`Srno {r['Srno']}` ({r['RecipeName']})" for r in rows_missing)
            lines.append(f"- **Rows missing `{col}` ({len(rows_missing)}):** {formatted}")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 4. Numeric & Time Consistency + Outlier Review Inventory",
            "",
            f"- **Time consistency (`PrepTimeInMins + CookTimeInMins == TotalTimeInMins`):** `{time_status}`",
            "",
            "| Field | Min | Median | P95 | P99 | Max | Zero Values | Negative | Non-Integer |",
            "| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
        ]
    )

    for col in NUMERIC_COLUMNS:
        st = summary["numericStats"][col]
        lines.append(
            f"| `{col}` | {st['min']} | {st['median']} | {st['p95']} | {st['p99']} | {st['max']} | {st['zeroCount']} | {st['negativeCount']} | {st['nonIntegerCount']} |"
        )

    lines.extend(
        [
            "",
            "### Flagged Outliers (For Record-Level Review — Not Auto-Rejected)",
            "",
            "Per Phase 2 Decision D16, unusual numeric values are flagged for record-level qualification review and are never rejected by arbitrary thresholds:",
            "",
        ]
    )

    outlier_labels = [
        ("total_time_zero", "`TotalTimeInMins == 0`"),
        ("prep_over_240m", "`PrepTimeInMins > 240` (> 4 hours)"),
        ("cook_over_240m", "`CookTimeInMins > 240` (> 4 hours)"),
        ("total_over_360m", "`TotalTimeInMins > 360` (> 6 hours)"),
        ("servings_non_positive", "`Servings <= 0`"),
        ("servings_over_20", "`Servings > 20`"),
    ]
    for key, label in outlier_labels:
        items = summary["outliers"].get(key, [])
        sample_str = ", ".join(f"`Srno {x['Srno']}` ({x['RecipeName']}: {x['value']})" for x in items[:5]) or "none"
        lines.append(f"- **{label}:** `{len(items)}` rows — Top examples: {sample_str}")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 5. Taxonomy Distributions & Data-Quality Observations",
            "",
            f"### Cuisine Distribution (`{len(tax['cuisines'])}` Distinct Values)",
            "",
            "All distinct source `Cuisine` values (raw labels preserved; mapping to `Indian` / `Continental` / `Other` requires Stage 2 review):",
            "",
            "| # | Source Cuisine | Count |",
            "| :-: | :--- | ---: |",
        ]
    )
    for idx, (name, cnt) in enumerate(tax["cuisines"], start=1):
        lines.append(f"| {idx} | {name} | {cnt:,} |")

    lines.extend(
        [
            "",
            f"### Course Distribution (`{len(tax['courses'])}` Distinct Values)",
            "",
            f"- **Diet-like values present in `Course`:** `{tax['dietLikeCourseRows']}` rows across `Vegetarian`, `High Protein Vegetarian`, `Vegan`, `Non Vegeterian`, `Eggetarian`, `No Onion No Garlic (Sattvic)`, and `Sugar Free Diet`. Per Blueprint §6.3, `Course` and `Diet` must remain strictly separate.",
            "",
            "| Source Course | Count | Note |",
            "| :--- | ---: | :--- |",
        ]
    )
    for name, cnt in tax["courses"]:
        note = "Diet-like label in Course column" if name in DIET_LIKE_COURSES else ""
        lines.append(f"| {name} | {cnt:,} | {note} |")

    lines.extend(
        [
            "",
            f"### Diet Distribution (`{len(tax['diets'])}` Distinct Values — D07 Qualification Input)",
            "",
            "| Source Diet Label (Raw) | Count |",
            "| :--- | ---: |",
        ]
    )
    for name, cnt in tax["diets"]:
        lines.append(f"| {name} | {cnt:,} |")

    lines.extend(
        [
            "",
            "### Derived Difficulty & Quick/Easy Time Buckets (Blueprint §5.1, §6.3)",
            "",
            "- **Difficulty (from `TotalTimeInMins`):** "
            + ", ".join(f"{k}: `{v:,}`" for k, v in tax["difficulty"].items()),
            "- **Quick & Easy buckets (from `TotalTimeInMins`):** "
            + ", ".join(f"{k}: `{v:,}`" for k, v in tax["quickEasyBuckets"].items()),
            "",
            "### Additional Data-Quality Observations for Stage 2 Curation & D07 Review",
            "",
            f"- **Source URL domains:** "
            + ", ".join(f"`{dom}` ({cnt:,})" for dom, cnt in summary["urls"]["domains"])
            + f"; malformed URLs: `{summary['urls']['malformedCount']}`.",
            f"- **Very short `TranslatedInstructions` (`< 100` chars):** `{qual['shortInstructionsCount']}` rows (sample: "
            + (
                ", ".join(
                    f"`Srno {x['Srno']}` ({x['RecipeName']}, {x['length']} chars)"
                    for x in qual["shortInstructionsSamples"][:5]
                )
                or "none"
            )
            + ").",
            f"- **D07 semantic consistency signal — `Vegetarian` / `High Protein Vegetarian` / `Vegan` rows whose `TranslatedIngredients` contain meat/seafood terms:** `{qual['vegWithMeatTermCount']}` rows (sample: "
            + (
                ", ".join(
                    f"`Srno {x['Srno']}` ({x['RecipeName']} — {x['Diet']}: {', '.join(x['terms'])})"
                    for x in qual["vegWithMeatTermSamples"][:5]
                )
                or "none"
            )
            + ").",
            f"- **D07 semantic consistency signal — `Vegetarian` / `High Protein Vegetarian` / `Vegan` rows whose `TranslatedIngredients` contain `egg`/`eggs`:** `{qual['vegWithEggTermCount']}` rows (sample: "
            + (
                ", ".join(
                    f"`Srno {x['Srno']}` ({x['RecipeName']} — {x['Diet']}: {', '.join(x['terms'])})"
                    for x in qual["vegWithEggTermSamples"][:5]
                )
                or "none"
            )
            + ").",
            f"- **D07 semantic consistency signal — `Vegan` rows whose `TranslatedIngredients` contain dairy/honey terms (`milk`, `ghee`, `butter`, `paneer`, `curd`, `yogurt`, `cheese`, `cream`, `dahi`, `honey`):** `{qual['veganWithDairyOrHoneyCount']}` rows (sample: "
            + (
                ", ".join(
                    f"`Srno {x['Srno']}` ({x['RecipeName']} — {', '.join(x['terms'])})"
                    for x in qual["veganWithDairyOrHoneySamples"][:5]
                )
                or "none"
            )
            + ").",
            "",
            "*Note: The keyword checks above are diagnostic signals only; per Phase 2 Decision D07, Cooking Buddy never infers dietary classifications from recipe names or ingredients, preserves raw source labels, and keeps dietary filters disabled until formal qualification is approved.*",
            "",
        ]
    )

    return "\n".join(lines)


def main() -> None:
    summary = validate()
    REPORT_PATH.parent.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(render_markdown(summary), encoding="utf-8")

    # Verify source CSV hash remains unchanged after read-only run
    post_sha256 = compute_sha256(RAW_CSV_PATH)
    assert post_sha256 == summary["provenance"]["sha256"], "Source CSV checksum changed unexpectedly!"

    print(
        json.dumps(
            {
                "sha256Matches": summary["sha256Matches"],
                "sizeMatches": summary["sizeMatches"],
                "rowCount": summary["schema"]["rowCount"],
                "headersMatchExpected": summary["schema"]["headersMatchExpected"],
                "raggedRowCount": len(summary["schema"]["raggedRows"]),
                "utf8DecodeOk": summary["encoding"]["utf8DecodeOk"],
                "hasUtf8Bom": summary["encoding"]["hasUtf8Bom"],
                "replacementCharCount": summary["encoding"]["replacementCharCount"],
                "timeMismatchCount": len(summary["timeMismatches"]),
                "distinctCuisines": len(summary["taxonomies"]["cuisines"]),
                "distinctCourses": len(summary["taxonomies"]["courses"]),
                "distinctDiets": len(summary["taxonomies"]["diets"]),
                "reportPath": str(REPORT_PATH.relative_to(REPO_ROOT)),
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    main()
