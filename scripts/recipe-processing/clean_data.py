"""Deterministic source CSV loader, derived-field normalizer, and duplicate detector.

Reads data/raw/IndianFoodDatasetCSV.csv in strict read-only mode after verifying
its SHA-256 checksum and byte size against data/raw/source-provenance.json.
Never modifies raw source data, never translates text, and never invents values.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal
from urllib.parse import urlparse

from cuisine_mapping import CuisineMappingEntry, map_cuisine

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_RAW_CSV_PATH = REPO_ROOT / "data" / "raw" / "IndianFoodDatasetCSV.csv"
DEFAULT_PROVENANCE_PATH = REPO_ROOT / "data" / "raw" / "source-provenance.json"

EXPECTED_HEADERS = (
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
)

DIET_LIKE_COURSES: frozenset[str] = frozenset(
    {
        "Vegetarian",
        "High Protein Vegetarian",
        "Vegan",
        "Non Vegeterian",
        "Eggetarian",
        "No Onion No Garlic (Sattvic)",
        "Sugar Free Diet",
    }
)

DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
OTHER_INDIC_RE = re.compile(r"[\u0980-\u0D7F]")

DifficultyLevel = Literal["Easy", "Medium", "Hard"] | None
QuickEasyBucket = Literal["under_15", "15_to_30", "30_to_45", "over_45", "unspecified"]
SourceOrigin = Literal["english_original", "hindi_translated"]
DuplicateGroupCategory = Literal[
    "high_confidence_url_slug_pair",
    "multi_member_manual_review",
    "distinct_url_manual_review",
    "hindi_pair_manual_review",
]


@dataclass(frozen=True)
class SourceRecord:
    """Immutable verbatim source layer preserved from the original CSV row."""

    srno_raw: str
    recipe_name: str
    translated_recipe_name: str
    ingredients: str
    translated_ingredients: str
    prep_time_mins_raw: str
    cook_time_mins_raw: str
    total_time_mins_raw: str
    servings_raw: str
    cuisine: str
    course: str
    diet: str
    instructions: str
    translated_instructions: str
    url: str


@dataclass(frozen=True)
class DerivedFields:
    """Deterministic derived metadata layer; never mutates or invents recipe content."""

    recipe_id: str
    srno: int
    display_name: str
    raw_name_normalized: str
    prep_time_mins: int | None
    cook_time_mins: int | None
    total_time_mins: int | None
    servings: int | None
    time_consistent: bool
    difficulty: DifficultyLevel
    quick_easy_bucket: QuickEasyBucket
    cuisine_mapping: CuisineMappingEntry
    course_display: str
    course_is_diet_like: bool
    diet_raw: str
    dietary_filtering_enabled: bool
    source_origin: SourceOrigin
    devanagari_name_chars: int
    devanagari_ingredients_chars: int
    devanagari_instructions_chars: int
    other_indic_translated_chars: int
    has_required_ingredients: bool
    has_required_instructions: bool

    @property
    def total_devanagari_translated_chars(self) -> int:
        return (
            self.devanagari_name_chars
            + self.devanagari_ingredients_chars
            + self.devanagari_instructions_chars
        )

    @property
    def is_english_ready(self) -> bool:
        return (
            self.total_devanagari_translated_chars == 0
            and self.other_indic_translated_chars == 0
            and self.has_required_ingredients
            and self.has_required_instructions
        )


@dataclass(frozen=True)
class NormalizedRecipeRecord:
    source: SourceRecord
    derived: DerivedFields


@dataclass(frozen=True)
class DuplicateGroup:
    group_id: str
    category: DuplicateGroupCategory
    group_type: Literal["English/Hindi", "Hindi/Hindi", "English/English"]
    match_signals: tuple[str, ...]
    member_srnos: tuple[int, ...]
    canonical_srno: int
    canonical_recipe_id: str
    canonical_rationale: str


def compute_sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def verify_source_integrity(
    csv_path: Path = DEFAULT_RAW_CSV_PATH,
    provenance_path: Path = DEFAULT_PROVENANCE_PATH,
) -> dict[str, Any]:
    """Fail fast if the immutable source CSV checksum or byte size deviates from provenance."""
    provenance: dict[str, Any] = json.loads(provenance_path.read_text(encoding="utf-8"))
    actual_size = csv_path.stat().st_size
    actual_sha256 = compute_sha256(csv_path)

    if actual_size != provenance["byteSize"]:
        raise ValueError(
            f"Source CSV byte size mismatch: expected {provenance['byteSize']}, got {actual_size}"
        )
    if actual_sha256 != provenance["sha256"]:
        raise ValueError(
            f"Source CSV SHA-256 mismatch: expected {provenance['sha256']}, got {actual_sha256}"
        )
    return provenance


def build_stable_recipe_id(srno: int) -> str:
    """Deterministic, stable recipe identifier anchored to immutable source Srno."""
    if srno <= 0:
        raise ValueError(f"Invalid positive Srno required for recipe_id, got {srno}")
    return f"cb-in-{srno:05d}"


def normalize_display_text(value: str) -> str:
    """Trim whitespace and normalize NBSP/BOM only; never rewrites or translates prose."""
    cleaned = value.replace("\ufeff", "").replace("\u00a0", " ")
    return re.sub(r"[ \t]+", " ", cleaned).strip()


def derive_difficulty(total_time_mins: int | None) -> DifficultyLevel:
    """Master Blueprint §6.3 difficulty classification from TotalTimeInMins."""
    if total_time_mins is None or total_time_mins <= 0:
        return None
    if total_time_mins < 20:
        return "Easy"
    if total_time_mins <= 45:
        return "Medium"
    return "Hard"


def derive_quick_easy_bucket(total_time_mins: int | None) -> QuickEasyBucket:
    """Master Blueprint §5.1 Quick & Easy time groups."""
    if total_time_mins is None or total_time_mins <= 0:
        return "unspecified"
    if total_time_mins < 15:
        return "under_15"
    if total_time_mins <= 30:
        return "15_to_30"
    if total_time_mins <= 45:
        return "30_to_45"
    return "over_45"


def detect_source_origin(source: SourceRecord) -> SourceOrigin:
    url_lower = source.url.lower()
    if (
        DEVANAGARI_RE.search(source.recipe_name)
        or "-in-hindi" in url_lower
        or "recipe in hindi" in source.recipe_name.lower()
        or "recipe in hindi" in source.translated_recipe_name.lower()
    ):
        return "hindi_translated"
    return "english_original"


def _parse_int(raw_value: str) -> int | None:
    try:
        return int(raw_value.strip())
    except ValueError:
        return None


def normalize_record(row: dict[str, str]) -> NormalizedRecipeRecord:
    """Construct immutable source + deterministic derived layers for one CSV row."""
    source = SourceRecord(
        srno_raw=row["Srno"],
        recipe_name=row["RecipeName"],
        translated_recipe_name=row["TranslatedRecipeName"],
        ingredients=row["Ingredients"],
        translated_ingredients=row["TranslatedIngredients"],
        prep_time_mins_raw=row["PrepTimeInMins"],
        cook_time_mins_raw=row["CookTimeInMins"],
        total_time_mins_raw=row["TotalTimeInMins"],
        servings_raw=row["Servings"],
        cuisine=row["Cuisine"],
        course=row["Course"],
        diet=row["Diet"],
        instructions=row["Instructions"],
        translated_instructions=row["TranslatedInstructions"],
        url=row["URL"],
    )

    srno = _parse_int(source.srno_raw)
    if srno is None or srno <= 0:
        raise ValueError(f"Invalid Srno value in source row: {source.srno_raw!r}")

    prep = _parse_int(source.prep_time_mins_raw)
    cook = _parse_int(source.cook_time_mins_raw)
    total = _parse_int(source.total_time_mins_raw)
    servings = _parse_int(source.servings_raw)

    time_consistent = (
        prep is not None
        and cook is not None
        and total is not None
        and prep >= 0
        and cook >= 0
        and total >= 0
        and (prep + cook == total)
    )

    cuisine_entry = map_cuisine(source.cuisine)
    course_display = normalize_display_text(source.course)

    d_name = len(DEVANAGARI_RE.findall(source.translated_recipe_name))
    d_ing = len(DEVANAGARI_RE.findall(source.translated_ingredients))
    d_ins = len(DEVANAGARI_RE.findall(source.translated_instructions))
    other_indic = (
        len(OTHER_INDIC_RE.findall(source.translated_recipe_name))
        + len(OTHER_INDIC_RE.findall(source.translated_ingredients))
        + len(OTHER_INDIC_RE.findall(source.translated_instructions))
    )

    derived = DerivedFields(
        recipe_id=build_stable_recipe_id(srno),
        srno=srno,
        display_name=normalize_display_text(source.translated_recipe_name),
        raw_name_normalized=normalize_display_text(source.recipe_name),
        prep_time_mins=prep,
        cook_time_mins=cook,
        total_time_mins=total,
        servings=servings,
        time_consistent=time_consistent,
        difficulty=derive_difficulty(total),
        quick_easy_bucket=derive_quick_easy_bucket(total),
        cuisine_mapping=cuisine_entry,
        course_display=course_display,
        course_is_diet_like=course_display in DIET_LIKE_COURSES,
        diet_raw=source.diet,
        # Phase 2 Decision D07: dietary filtering remains disabled in V1.0.
        dietary_filtering_enabled=False,
        source_origin=detect_source_origin(source),
        devanagari_name_chars=d_name,
        devanagari_ingredients_chars=d_ing,
        devanagari_instructions_chars=d_ins,
        other_indic_translated_chars=other_indic,
        has_required_ingredients=bool(source.ingredients.strip())
        and bool(source.translated_ingredients.strip()),
        has_required_instructions=bool(source.instructions.strip())
        and bool(source.translated_instructions.strip()),
    )

    return NormalizedRecipeRecord(source=source, derived=derived)


def load_and_normalize_records(
    csv_path: Path = DEFAULT_RAW_CSV_PATH,
    provenance_path: Path = DEFAULT_PROVENANCE_PATH,
) -> tuple[list[NormalizedRecipeRecord], dict[str, Any]]:
    """Verify integrity, load immutable CSV read-only, and return normalized records sorted by Srno."""
    provenance = verify_source_integrity(csv_path=csv_path, provenance_path=provenance_path)

    records: list[NormalizedRecipeRecord] = []
    with csv_path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        if reader.fieldnames is None or tuple(reader.fieldnames) != EXPECTED_HEADERS:
            raise ValueError(
                f"Unexpected CSV headers: expected {EXPECTED_HEADERS}, got {reader.fieldnames}"
            )
        for row in reader:
            records.append(normalize_record(row))

    records.sort(key=lambda rec: rec.derived.srno)
    return records, provenance


def _norm_key(value: str) -> str:
    return re.sub(r"[\s\u00a0\ufeff]+", " ", value.strip()).casefold()


def _clean_title_key(value: str) -> str:
    cleaned = _norm_key(value)
    cleaned = re.sub(r"\(\s*recipe\s+in\s+hindi\s*\)", " ", cleaned)
    cleaned = re.sub(r"\brecipe\s+in\s+hindi\b", " ", cleaned)
    cleaned = re.sub(r"\(\s*in\s+hindi\s*\)", " ", cleaned)
    cleaned = re.sub(r"\bin\s+hindi\b", " ", cleaned)
    cleaned = re.sub(r"[^a-z0-9\s]", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return re.sub(r"\s+recipe$", "", cleaned).strip()


def _raw_url_slug(url: str) -> str:
    return urlparse(url.strip()).path.strip("/").split("/")[-1].lower()


def _clean_url_slug(url: str) -> str:
    slug = _raw_url_slug(url)
    slug = re.sub(r"-recipe-in-hindi(-\d+)?$", "", slug)
    slug = re.sub(r"-in-hindi(-in-hindi)?(-\d+)?$", "", slug)
    return re.sub(r"-recipe(-\d+)?$", "", slug)


def _canonical_sort_key(rec: NormalizedRecipeRecord) -> tuple[int, int, int, int, int, int, int]:
    d = rec.derived
    s = rec.source
    slug = _raw_url_slug(s.url)
    clean_url_flag = 0 if ("-in-hindi" in slug or "weekly-lunch-box" in slug) else 1
    clean_title_flag = (
        1
        if s.translated_recipe_name == s.translated_recipe_name.strip()
        and "\u00a0" not in s.recipe_name
        and "(recipe in hindi)" not in s.translated_recipe_name.lower()
        else 0
    )
    return (
        1 if d.is_english_ready else 0,
        1 if d.source_origin == "english_original" else 0,
        1 if d.has_required_ingredients else 0,
        -d.total_devanagari_translated_chars,
        clean_url_flag,
        clean_title_flag,
        -d.srno,
    )


def _canonical_rationale(
    canon: NormalizedRecipeRecord, others: list[NormalizedRecipeRecord]
) -> str:
    reasons: list[str] = []
    if canon.derived.is_english_ready and any(not o.derived.is_english_ready for o in others):
        reasons.append("English-ready translated fields")
    if canon.derived.source_origin == "english_original" and any(
        o.derived.source_origin == "hindi_translated" for o in others
    ):
        reasons.append("original English source page")
    if "\u00a0" not in canon.source.recipe_name and any(
        "\u00a0" in o.source.recipe_name for o in others
    ):
        reasons.append("clean title spacing and canonical recipe URL")
    if not reasons:
        reasons.append("lowest Srno deterministic tie-breaker among comparable records")
    return "; ".join(reasons)


def detect_duplicate_groups(
    records: list[NormalizedRecipeRecord],
) -> tuple[list[DuplicateGroup], dict[int, DuplicateGroup]]:
    """Deterministically group duplicate candidates and apply approved category rules."""
    by_norm_rn: dict[str, list[NormalizedRecipeRecord]] = defaultdict(list)
    by_norm_trn: dict[str, list[NormalizedRecipeRecord]] = defaultdict(list)
    by_clean_title: dict[str, list[NormalizedRecipeRecord]] = defaultdict(list)
    by_clean_slug: dict[str, list[NormalizedRecipeRecord]] = defaultdict(list)

    for rec in records:
        by_norm_rn[_norm_key(rec.source.recipe_name)].append(rec)
        by_norm_trn[_norm_key(rec.source.translated_recipe_name)].append(rec)
        ct = _clean_title_key(rec.source.translated_recipe_name)
        if ct:
            by_clean_title[ct].append(rec)
        cs = _clean_url_slug(rec.source.url)
        if cs:
            by_clean_slug[cs].append(rec)

    parent: dict[int, int] = {rec.derived.srno: rec.derived.srno for rec in records}

    def find(node: int) -> int:
        while parent[node] != node:
            parent[node] = parent[parent[node]]
            node = parent[node]
        return node

    def union(a: int, b: int) -> None:
        ra, rb = find(a), find(b)
        if ra != rb:
            if ra < rb:
                parent[rb] = ra
            else:
                parent[ra] = rb

    for bucket in (by_norm_rn, by_norm_trn, by_clean_title, by_clean_slug):
        for group_members in bucket.values():
            if len(group_members) > 1:
                anchor = group_members[0].derived.srno
                for item in group_members[1:]:
                    union(anchor, item.derived.srno)

    components: dict[int, list[NormalizedRecipeRecord]] = defaultdict(list)
    for rec in records:
        components[find(rec.derived.srno)].append(rec)

    raw_groups = [
        sorted(members, key=lambda r: r.derived.srno)
        for members in components.values()
        if len(members) > 1
    ]
    raw_groups.sort(key=lambda members: members[0].derived.srno)

    groups: list[DuplicateGroup] = []
    srno_to_group: dict[int, DuplicateGroup] = {}

    for idx, members in enumerate(raw_groups, start=1):
        group_id = f"DUP-{idx:03d}"
        hi_flags = [m.derived.source_origin == "hindi_translated" for m in members]
        if any(hi_flags) and not all(hi_flags):
            group_type: Literal["English/Hindi", "Hindi/Hindi", "English/English"] = "English/Hindi"
        elif all(hi_flags):
            group_type = "Hindi/Hindi"
        else:
            group_type = "English/English"

        signals: list[str] = []
        if len({_norm_key(m.source.recipe_name) for m in members}) < len(members):
            signals.append("normalized_recipe_name")
        if len({m.source.translated_recipe_name for m in members}) < len(members):
            signals.append("exact_translated_recipe_name")
        elif len({_norm_key(m.source.translated_recipe_name) for m in members}) < len(members):
            signals.append("normalized_translated_recipe_name")
        elif len({_clean_title_key(m.source.translated_recipe_name) for m in members}) < len(members):
            signals.append("cleaned_title")

        slug_shared = len({_clean_url_slug(m.source.url) for m in members}) < len(members)
        if slug_shared:
            signals.append("clean_url_slug")

        canon = max(members, key=_canonical_sort_key)
        others = [m for m in members if m.derived.srno != canon.derived.srno]

        # Approved Stage 2 duplicate categorization:
        # - Multi-member (3+ records) -> manual review
        # - Hindi/Hindi pairs -> manual review
        # - Distinct URL slug title matches -> manual review
        # - 2-member English/Hindi URL-slug pairs -> approved canonical English selection
        if len(members) > 2:
            category: DuplicateGroupCategory = "multi_member_manual_review"
        elif group_type == "Hindi/Hindi":
            category = "hindi_pair_manual_review"
        elif not slug_shared:
            category = "distinct_url_manual_review"
        else:
            category = "high_confidence_url_slug_pair"

        dup_group = DuplicateGroup(
            group_id=group_id,
            category=category,
            group_type=group_type,
            match_signals=tuple(signals),
            member_srnos=tuple(m.derived.srno for m in members),
            canonical_srno=canon.derived.srno,
            canonical_recipe_id=canon.derived.recipe_id,
            canonical_rationale=_canonical_rationale(canon, others),
        )
        groups.append(dup_group)
        for member in members:
            srno_to_group[member.derived.srno] = dup_group

    return groups, srno_to_group
