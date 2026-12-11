"""Stage 2 Part 2B — Deterministic Recipe Structuring Module.

Transforms qualified source recipe records and Part 2A reference data into
structured V1.0 catalogue entries without modifying immutable source values or
inventing ingredients, quantities, substitutions, descriptions, task
dependencies, or cooking durations.
"""

from __future__ import annotations

import re
from fractions import Fraction
from typing import Any, Literal

from build_reference_data import extract_candidate_ingredient_phrase, normalize_lookup_key
from clean_data import NormalizedRecipeRecord, SourceRecord
from qualify_recipes import QualificationDecision

QuantityType = Literal[
    "exact",
    "approximate",
    "range",
    "to_taste",
    "as_required",
    "unspecified",
    "unknown",
]
IngredientRole = Literal["essential", "optional"]
DurationSource = Literal["extracted", "unspecified"]
StepSplitBasis = Literal["newline_boundaries", "explicit_numbering", "single_unsplit_block"]

UNICODE_FRACTION_MAP: dict[str, str] = {
    "¼": "1/4",
    "½": "1/2",
    "¾": "3/4",
    "⅓": "1/3",
    "⅔": "2/3",
    "⅛": "1/8",
    "⅜": "3/8",
    "⅝": "5/8",
    "⅞": "7/8",
}

UNIT_NORMALIZATION_MAP: dict[str, str] = {
    "cup": "cup",
    "cups": "cup",
    "tbsp": "tbsp",
    "tbsps": "tbsp",
    "tablespoon": "tbsp",
    "tablespoons": "tbsp",
    "tsp": "tsp",
    "tsps": "tsp",
    "teaspoon": "tsp",
    "teaspoons": "tsp",
    "g": "g",
    "gm": "g",
    "gms": "g",
    "gram": "g",
    "grams": "g",
    "kg": "kg",
    "kgs": "kg",
    "kilogram": "kg",
    "kilograms": "kg",
    "ml": "ml",
    "l": "l",
    "liter": "l",
    "liters": "l",
    "litre": "l",
    "litres": "l",
    "oz": "oz",
    "ounce": "oz",
    "ounces": "oz",
    "lb": "lb",
    "lbs": "lb",
    "pound": "lb",
    "pounds": "lb",
    "pinch": "pinch",
    "pinches": "pinch",
    "clove": "clove",
    "cloves": "clove",
    "sprig": "sprig",
    "sprigs": "sprig",
    "stalk": "stalk",
    "stalks": "stalk",
    "stem": "stem",
    "stems": "stem",
    "leaf": "leaf",
    "leaves": "leaf",
    "slice": "slice",
    "slices": "slice",
    "piece": "piece",
    "pieces": "piece",
    "inch": "inch",
    "inches": "inch",
    "small": "small",
    "medium": "medium",
    "large": "large",
    "handful": "handful",
    "handfuls": "handful",
    "bunch": "bunch",
    "bunches": "bunch",
    "can": "can",
    "cans": "can",
    "packet": "packet",
    "packets": "packet",
    "drop": "drop",
    "drops": "drop",
    "dash": "dash",
    "dashes": "dash",
    "no": "whole",
    "nos": "whole",
    "whole": "whole",
}

UNIT_TOKENS_PATTERN = "|".join(
    sorted((re.escape(k) for k in UNIT_NORMALIZATION_MAP), key=len, reverse=True)
)

# Explicit role matchers (locked Part 2B policy: never infer optionality)
EXPLICIT_OPTIONAL_RE = re.compile(r"\boptional\b", re.IGNORECASE)
EXPLICIT_GARNISH_RE = re.compile(r"\b(?:for|to)\s+garnish(?:ing)?\b", re.IGNORECASE)

# Explicit non-numeric quantity markers
TO_TASTE_RE = re.compile(r"\b(?:to\s+taste|as\s+per\s+taste|for\s+taste)\b", re.IGNORECASE)
AS_REQUIRED_RE = re.compile(
    r"\b(?:as\s+required|as\s+needed|as\s+per\s+need|as\s+per\s+requirement)\b",
    re.IGNORECASE,
)
APPROXIMATE_WORD_RE = re.compile(
    r"\b(?:approx(?:imately)?|about|around|roughly|a\s+few|few|pinch(?:es)?|handful(?:s)?|dash(?:es)?|drop(?:s)?|some)\b",
    re.IGNORECASE,
)

# Leading quantity patterns (checked in strict order: mixed fraction -> range -> fraction -> decimal/int)
MIXED_FRACTION_RE = re.compile(
    r"^(?P<whole>\d+)\s*(?:-\s*|\s+)(?P<num>\d+)\s*/\s*(?P<den>\d+)\b"
)
RANGE_NUMBER_TOKEN = r"(?:\d+\s*/\s*\d+|\d+(?:\.\d+)?)"
RANGE_RE = re.compile(
    rf"^(?P<low>{RANGE_NUMBER_TOKEN})\s*(?:-|–|—|\bto\b)\s*(?P<high>{RANGE_NUMBER_TOKEN})\b",
    re.IGNORECASE,
)
SIMPLE_FRACTION_RE = re.compile(r"^(?P<num>\d+)\s*/\s*(?P<den>\d+)\b")
DECIMAL_OR_INT_RE = re.compile(r"^(?P<val>\d+(?:\.\d+)?)\b")
LEADING_UNIT_RE = re.compile(rf"^(?P<unit>{UNIT_TOKENS_PATTERN})\.?\b", re.IGNORECASE)
LEADING_NUMERIC_NOISE_RE = re.compile(r"^[\d/.\-–—]+")

# Explicit numbering step splitters (locked policy: never split sentences merely to manufacture steps)
EXPLICIT_STEP_LABEL_RE = re.compile(r"(?:^|\s)Step\s+(\d+)\s*[:.)-]\s+", re.IGNORECASE)
EXPLICIT_NUMBERED_LIST_RE = re.compile(r"(?:^|\n)\s*(\d+)\s*[.)]\s+")

# Duration extraction (locked policy: extract ONLY a single unambiguous explicit duration)
DURATION_UNIT_RE = r"(?:hours?|hrs?|hr|minutes?|mins?|min|seconds?|secs?|sec)"
DURATION_EXPR_RE = re.compile(
    rf"(?P<approx>\b(?:about|around|approx(?:imately)?|nearly|almost)\s+)?"
    rf"(?P<val1>\d+(?:\.\d+)?|\d+\s*/\s*\d+)"
    rf"(?:\s*(?P<range_sep>-|–|—|\bto\b|\bor\b)\s*(?P<val2>\d+(?:\.\d+)?|\d+\s*/\s*\d+))?"
    rf"\s*(?P<unit>{DURATION_UNIT_RE})\b",
    re.IGNORECASE,
)

DURATION_UNIT_SECONDS: dict[str, int] = {
    "hour": 3600,
    "hours": 3600,
    "hr": 3600,
    "hrs": 3600,
    "minute": 60,
    "minutes": 60,
    "min": 60,
    "mins": 60,
    "second": 1,
    "seconds": 1,
    "sec": 1,
    "secs": 1,
}

PURE_QTY_SUFFIX_RE = re.compile(
    r"^(?:to\s+taste|as\s+per\s+taste|for\s+taste|as\s+required|as\s+needed|as\s+per\s+need)$",
    re.IGNORECASE,
)


def _replace_unicode_fractions(text: str) -> str:
    result = text
    for char, replacement in UNICODE_FRACTION_MAP.items():
        if char in result:
            result = re.sub(rf"(\d)\s*{re.escape(char)}", rf"\1 {replacement}", result)
            result = result.replace(char, replacement)
    return result


def _parse_numeric_token(token: str) -> float | None:
    cleaned = token.strip()
    if "/" in cleaned:
        parts = cleaned.split("/")
        if len(parts) != 2:
            return None
        try:
            den = int(parts[1].strip())
            if den == 0:
                return None
            return float(Fraction(int(parts[0].strip()), den))
        except ValueError:
            return None
    try:
        return float(cleaned)
    except ValueError:
        return None


def _clean_number(value: float | None) -> int | float | None:
    if value is None:
        return None
    rounded = round(value, 4)
    if float(rounded).is_integer():
        return int(rounded)
    return rounded


def detect_ingredient_role(raw_segment: str) -> IngredientRole:
    """Apply locked role rule: essential by default; optional only on explicit wording."""
    if EXPLICIT_OPTIONAL_RE.search(raw_segment) or EXPLICIT_GARNISH_RE.search(raw_segment):
        return "optional"
    return "essential"


def parse_quantity_and_unit(
    raw_segment: str,
) -> tuple[int | float | None, int | float | None, str | None, str | None, QuantityType]:
    """Parse leading quantity/unit conservatively without inventing values."""
    head = raw_segment.split(" - ")[0].strip()
    normalized_head = _replace_unicode_fractions(head).strip()

    quantity: float | None = None
    quantity_max: float | None = None
    unit_raw: str | None = None
    unit_normalized: str | None = None
    quantity_type: QuantityType = "unspecified"
    remainder = normalized_head

    mixed_match = MIXED_FRACTION_RE.match(normalized_head)
    if mixed_match:
        den = int(mixed_match.group("den"))
        if den != 0:
            quantity = int(mixed_match.group("whole")) + float(
                Fraction(int(mixed_match.group("num")), den)
            )
            quantity_type = "exact"
            remainder = normalized_head[mixed_match.end() :].strip()
        else:
            quantity_type = "unknown"
    else:
        range_match = RANGE_RE.match(normalized_head)
        if range_match:
            low = _parse_numeric_token(range_match.group("low"))
            high = _parse_numeric_token(range_match.group("high"))
            if low is not None and high is not None and high >= low:
                quantity = low
                quantity_max = high
                quantity_type = "range"
                remainder = normalized_head[range_match.end() :].strip()
            else:
                quantity_type = "unknown"
        else:
            frac_match = SIMPLE_FRACTION_RE.match(normalized_head)
            if frac_match:
                den = int(frac_match.group("den"))
                if den != 0:
                    quantity = float(Fraction(int(frac_match.group("num")), den))
                    quantity_type = "exact"
                    remainder = normalized_head[frac_match.end() :].strip()
                else:
                    quantity_type = "unknown"
            else:
                dec_match = DECIMAL_OR_INT_RE.match(normalized_head)
                if dec_match:
                    val = _parse_numeric_token(dec_match.group("val"))
                    if val is not None:
                        quantity = val
                        quantity_type = "exact"
                        remainder = normalized_head[dec_match.end() :].strip()
                    else:
                        quantity_type = "unknown"
                elif LEADING_NUMERIC_NOISE_RE.match(normalized_head):
                    quantity_type = "unknown"

    unit_match = LEADING_UNIT_RE.match(remainder)
    if unit_match:
        unit_raw = unit_match.group("unit")
        unit_normalized = UNIT_NORMALIZATION_MAP.get(unit_raw.casefold())

    # Refine quantityType for approximate / to_taste / as_required cases
    if quantity_type == "exact":
        if unit_normalized in ("pinch", "handful", "dash", "drop") or APPROXIMATE_WORD_RE.search(
            head
        ):
            quantity_type = "approximate"
    elif quantity_type == "unspecified":
        if TO_TASTE_RE.search(raw_segment):
            quantity_type = "to_taste"
        elif AS_REQUIRED_RE.search(raw_segment):
            quantity_type = "as_required"
        elif unit_normalized in ("pinch", "handful", "dash", "drop") or APPROXIMATE_WORD_RE.search(
            raw_segment
        ):
            quantity_type = "approximate"

    return (
        _clean_number(quantity),
        _clean_number(quantity_max),
        unit_raw,
        unit_normalized,
        quantity_type,
    )


def extract_prep_note(raw_segment: str) -> str | None:
    """Extract explicit prep/usage note following ' - ' without duplicating pure quantity tags."""
    parts = [p.strip() for p in raw_segment.split(" - ") if p.strip()]
    if len(parts) <= 1:
        return None
    note_parts = [p for p in parts[1:] if not PURE_QTY_SUFFIX_RE.match(p)]
    if not note_parts:
        return None
    return " - ".join(note_parts)


def parse_ingredient_segment(
    raw_segment: str,
    position: int,
    alias_map: dict[str, dict[str, Any]],
    ambiguous_map: dict[str, dict[str, Any]],
    dictionary_by_id: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Structure a single comma-separated source ingredient segment."""
    trimmed = raw_segment.strip()
    phrase = extract_candidate_ingredient_phrase(trimmed)
    qty, qty_max, unit_raw, unit_norm, qty_type = parse_quantity_and_unit(trimmed)
    prep_note = extract_prep_note(trimmed)
    role = detect_ingredient_role(trimmed)

    if phrase in alias_map:
        entry = alias_map[phrase]
        ing_id = entry["ingredientId"]
        dict_entry = dictionary_by_id[ing_id]
        return {
            "position": position,
            "ingredientId": ing_id,
            "categoryId": dict_entry["categoryId"],
            "resolutionStatus": "mapped",
            "originalText": trimmed,
            "displayName": dict_entry["canonicalName"],
            "normalizedName": normalize_lookup_key(dict_entry["canonicalName"]),
            "quantity": qty,
            "quantityMax": qty_max,
            "unit": unit_raw,
            "unitNormalized": unit_norm,
            "quantityType": qty_type,
            "prepNote": prep_note,
            "role": role,
        }

    if phrase in ambiguous_map:
        amb = ambiguous_map[phrase]
        return {
            "position": position,
            "ingredientId": None,
            "categoryId": None,
            "resolutionStatus": "ambiguous",
            "candidateIngredientIds": list(amb["candidateIngredientIds"]),
            "originalText": trimmed,
            "displayName": phrase,
            "normalizedName": phrase,
            "quantity": qty,
            "quantityMax": qty_max,
            "unit": unit_raw,
            "unitNormalized": unit_norm,
            "quantityType": qty_type,
            "prepNote": prep_note,
            "role": role,
        }

    return {
        "position": position,
        "ingredientId": None,
        "categoryId": None,
        "resolutionStatus": "unresolved",
        "originalText": trimmed,
        "displayName": phrase,
        "normalizedName": phrase,
        "quantity": qty,
        "quantityMax": qty_max,
        "unit": unit_raw,
        "unitNormalized": unit_norm,
        "quantityType": qty_type,
        "prepNote": prep_note,
        "role": role,
    }


def extract_unambiguous_duration_seconds(
    step_text: str,
    split_basis: StepSplitBasis = "explicit_numbering",
) -> tuple[int | None, DurationSource]:
    """Extract duration in seconds ONLY when one single unambiguous duration is stated.

    For an unsplit multi-sentence recipe paragraph (`single_unsplit_block`), a duration
    embedded inside one sub-clause (e.g., soaking or 2-second tempering) does not
    represent an unambiguous timer for the entire recipe and is left unspecified.
    """
    if split_basis == "single_unsplit_block":
        sentences = [s.strip() for s in re.split(r"[.!?]+", step_text) if s.strip()]
        if len(sentences) > 1:
            return None, "unspecified"

    matches = list(DURATION_EXPR_RE.finditer(step_text))
    if len(matches) != 1:
        return None, "unspecified"

    match = matches[0]
    # Reject ranges (e.g., "5-6 minutes", "10 to 20 seconds") or approximate phrasing
    if match.group("range_sep") is not None:
        return None, "unspecified"
    if match.group("approx") is not None:
        return None, "unspecified"

    val = _parse_numeric_token(match.group("val1"))
    unit_key = match.group("unit").casefold()
    multiplier = DURATION_UNIT_SECONDS.get(unit_key)
    if val is None or multiplier is None or val <= 0:
        return None, "unspecified"

    seconds = int(round(val * multiplier))
    if seconds <= 0:
        return None, "unspecified"
    return seconds, "extracted"


def split_instruction_steps(raw_translated: str) -> tuple[list[str], StepSplitBasis]:
    """Split instructions ONLY on reliable newline boundaries or explicit sequential numbering.

    Never splits sentences merely to manufacture artificial steps.
    """
    trimmed = raw_translated.strip()
    if not trimmed:
        return [], "single_unsplit_block"

    # 1. Reliable newline-separated step boundaries (2+ non-empty lines)
    lines = [line.strip() for line in re.split(r"\r?\n+", trimmed) if line.strip()]
    if len(lines) >= 2:
        return lines, "newline_boundaries"

    # 2. Reliable explicit "Step 1: ... Step 2: ..." sequential numbering
    step_matches = list(EXPLICIT_STEP_LABEL_RE.finditer(trimmed))
    if len(step_matches) >= 2:
        nums = [int(m.group(1)) for m in step_matches]
        if nums == list(range(1, len(nums) + 1)):
            segments: list[str] = []
            for idx, match in enumerate(step_matches):
                start = match.end()
                end = step_matches[idx + 1].start() if idx + 1 < len(step_matches) else len(trimmed)
                seg = trimmed[start:end].strip()
                if seg:
                    segments.append(seg)
            if len(segments) >= 2:
                return segments, "explicit_numbering"

    # 3. Reliable explicit "1. ... 2. ..." sequential numbering at line/block starts
    num_matches = list(EXPLICIT_NUMBERED_LIST_RE.finditer(trimmed))
    if len(num_matches) >= 2:
        nums = [int(m.group(1)) for m in num_matches]
        if nums == list(range(1, len(nums) + 1)):
            segments = []
            for idx, match in enumerate(num_matches):
                start = match.end()
                end = num_matches[idx + 1].start() if idx + 1 < len(num_matches) else len(trimmed)
                seg = trimmed[start:end].strip()
                if seg:
                    segments.append(seg)
            if len(segments) >= 2:
                return segments, "explicit_numbering"

    # 4. Preserve single unnumbered prose block verbatim (never invent splits)
    return [trimmed], "single_unsplit_block"


def build_immutable_source_layer(source: SourceRecord) -> dict[str, str]:
    """Build the dedicated 15-field immutable source layer verbatim as read from CSV."""
    return {
        "Srno": source.srno_raw,
        "RecipeName": source.recipe_name,
        "TranslatedRecipeName": source.translated_recipe_name,
        "Ingredients": source.ingredients,
        "TranslatedIngredients": source.translated_ingredients,
        "PrepTimeInMins": source.prep_time_mins_raw,
        "CookTimeInMins": source.cook_time_mins_raw,
        "TotalTimeInMins": source.total_time_mins_raw,
        "Servings": source.servings_raw,
        "Cuisine": source.cuisine,
        "Course": source.course,
        "Diet": source.diet,
        "Instructions": source.instructions,
        "TranslatedInstructions": source.translated_instructions,
        "URL": source.url,
    }


def structure_instructions_and_tasks(
    raw_translated: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], StepSplitBasis]:
    """Build structured Recipe Steps and separate sequential Cooking Tasks from translated text."""
    step_texts, split_basis = split_instruction_steps(raw_translated)

    steps: list[dict[str, Any]] = []
    tasks: list[dict[str, Any]] = []
    for order, text in enumerate(step_texts, start=1):
        step_id = f"step-{order}"
        task_id = f"task-{order}"
        duration_seconds, duration_source = extract_unambiguous_duration_seconds(
            text, split_basis=split_basis
        )

        steps.append(
            {
                "stepId": step_id,
                "order": order,
                "text": text,
                "durationSeconds": duration_seconds,
                "durationSource": duration_source,
            }
        )
        tasks.append(
            {
                "taskId": task_id,
                "stepId": step_id,
                "order": order,
                "dependsOn": [f"task-{order - 1}"] if order > 1 else [],
                "durationSeconds": duration_seconds,
                "durationSource": duration_source,
            }
        )

    return steps, tasks, split_basis


def build_allergen_summary(
    structured_ingredients: list[dict[str, Any]],
    allergen_mappings_by_ingredient: dict[str, list[dict[str, Any]]],
) -> dict[str, Any]:
    """Derive allergen summary while preserving verified vs needs_review safety separation."""
    verified_ids: set[str] = set()
    needs_review_ids: set[str] = set()
    has_unresolved_or_ambiguous = False

    for ing in structured_ingredients:
        if ing["resolutionStatus"] != "mapped" or ing["ingredientId"] is None:
            has_unresolved_or_ambiguous = True
            continue
        for mapping in allergen_mappings_by_ingredient.get(ing["ingredientId"], ()):
            status = mapping["verificationStatus"]
            if status == "verified":
                verified_ids.add(mapping["allergenId"])
            elif status == "needs_review":
                needs_review_ids.add(mapping["allergenId"])

    # If an allergen is already verified via another ingredient in the same recipe,
    # keep it in verifiedAllergenIds and avoid duplicating it in needsReviewAllergenIds.
    needs_review_only = sorted(needs_review_ids - verified_ids)

    return {
        "verifiedAllergenIds": sorted(verified_ids),
        "needsReviewAllergenIds": needs_review_only,
        "hasUnresolvedOrAmbiguousIngredients": has_unresolved_or_ambiguous,
        "canGuaranteeAllergySafety": False,
    }


def _placeholder_key_for_cuisine_group(top_level_group: str) -> str:
    mapping = {
        "Indian": "placeholder-indian",
        "Continental": "placeholder-continental",
        "Other": "placeholder-other",
    }
    return mapping.get(top_level_group, "placeholder-other")


def structure_recipe_record(
    rec: NormalizedRecipeRecord,
    decision: QualificationDecision,
    duplicate_counterpart_srnos: list[int],
    alias_map: dict[str, dict[str, Any]],
    ambiguous_map: dict[str, dict[str, Any]],
    dictionary_by_id: dict[str, dict[str, Any]],
    allergen_mappings_by_ingredient: dict[str, list[dict[str, Any]]],
    catalogue_version: str,
) -> dict[str, Any]:
    """Construct a Blueprint-compliant V1.0 processed recipe record."""
    if decision.status != "Approved":
        raise ValueError(
            f"Refusing to structure non-Approved recipe {decision.recipe_id} "
            f"(status={decision.status!r})"
        )

    raw_segments = [
        seg.strip() for seg in rec.source.translated_ingredients.split(",") if seg.strip()
    ]
    ingredients = [
        parse_ingredient_segment(seg, idx, alias_map, ambiguous_map, dictionary_by_id)
        for idx, seg in enumerate(raw_segments, start=1)
    ]

    steps, tasks, step_split_basis = structure_instructions_and_tasks(
        rec.source.translated_instructions,
    )
    allergen_info = build_allergen_summary(ingredients, allergen_mappings_by_ingredient)

    return {
        "recipeId": rec.derived.recipe_id,
        "catalogueVersion": catalogue_version,
        "source": build_immutable_source_layer(rec.source),
        "name": rec.derived.display_name,
        "description": None,
        "prepTimeMins": rec.derived.prep_time_mins,
        "cookTimeMins": rec.derived.cook_time_mins,
        "totalTimeMins": rec.derived.total_time_mins,
        "servings": rec.derived.servings,
        "difficulty": rec.derived.difficulty,
        "quickEasyBucket": rec.derived.quick_easy_bucket,
        "image": {
            "type": "placeholder",
            "sourceImageAvailable": False,
            "placeholderKey": _placeholder_key_for_cuisine_group(
                rec.derived.cuisine_mapping.top_level_group
            ),
        },
        "cuisine": {
            "rawLabel": rec.source.cuisine,
            "displayLabel": rec.derived.cuisine_mapping.normalized_display,
            "topLevelGroup": rec.derived.cuisine_mapping.top_level_group,
            "reviewFlag": rec.derived.cuisine_mapping.review_flag,
        },
        "course": {
            "rawLabel": rec.source.course,
            "displayLabel": rec.derived.course_display,
            "isDietLikeSourceLabel": rec.derived.course_is_diet_like,
        },
        "dietProvenance": {
            "rawLabel": rec.source.diet,
            "dietaryFilteringEnabled": False,
            "isVerifiedClaim": False,
        },
        "ingredients": ingredients,
        "allergenInfo": allergen_info,
        "stepSplitBasis": step_split_basis,
        "steps": steps,
        "tasks": tasks,
        "sourceTraceability": {
            "sourceSrno": rec.derived.srno,
            "sourceUrl": rec.source.url,
            "sourceOrigin": rec.derived.source_origin,
            "qualificationStatus": decision.status,
            "auditFlags": list(decision.audit_flags),
            "duplicateCanonicalForSrnos": sorted(duplicate_counterpart_srnos),
        },
    }
