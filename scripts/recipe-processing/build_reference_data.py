#!/usr/bin/env python3
"""Stage 2 Part 2A — Deterministic Reference-Data Generator.

Generates the approved reference-data layer under recipe-data/{ingredients,allergens,metadata}/
and a reproducible review report under docs/reports/STAGE_2_PART_2A_REFERENCE_DATA_REPORT.md.

Scope boundaries:
- Does NOT generate recipe-data/manifest.json or recipe-data/recipes/*.json (Part 2B).
- Does NOT modify data/raw/IndianFoodDatasetCSV.csv (SHA-256 verified before and after).
- Keeps dietary filtering disabled per Phase 2 Decision D07.
- Preserves raw source labels and records ambiguous/unmapped terms explicitly for review.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from clean_data import (  # noqa: E402
    DEFAULT_PROVENANCE_PATH,
    DEFAULT_RAW_CSV_PATH,
    DIET_LIKE_COURSES,
    REPO_ROOT,
    compute_sha256,
    load_and_normalize_records,
)
from cuisine_mapping import APPROVED_CUISINE_MAPPING  # noqa: E402
from qualify_recipes import qualify_dataset  # noqa: E402
from reference_definitions import (  # noqa: E402
    ALLERGEN_RUNTIME_INTERPRETATION_RULES,
    ALLERGENS,
    ALLERGY_SAFETY_DISCLAIMER,
    AMBIGUOUS_OR_COMPOUND_TERMS,
    CANONICAL_INGREDIENTS,
    INGREDIENT_ALLERGEN_MAPPINGS,
    INGREDIENT_CATEGORIES,
    UNRESOLVED_ALLERGEN_POLICY_NOTES,
)

REFERENCE_DATA_SCHEMA_VERSION = "1.0.0"

DEFAULT_RECIPE_DATA_DIR = REPO_ROOT / "recipe-data"
DEFAULT_REPORT_PATH = REPO_ROOT / "docs" / "reports" / "STAGE_2_PART_2A_REFERENCE_DATA_REPORT.md"

QTY_UNIT_PREFIX_RE = re.compile(
    r"^[\d\s/.\-–—¼½¾⅓⅔⅛⅜⅝⅞]+(?:cups?|tbsp|tablespoons?|tsp|teaspoons?|grams?|gms?|gm|g|kg|ml|litres?|liters?|l|oz|ounces?|lbs?|pounds?|pinch(?:es)?|cloves?|sprigs?|stalks?|stems?|leaves|leaf|slices?|pieces?|inch(?:es)?|small|medium|large|handfuls?|bunches?|cans?|packets?|drops?|dashes?|nos?\.?|whole)?\b\s*(?:of\s+)?",
    re.IGNORECASE,
)


def normalize_lookup_key(text: str) -> str:
    """Deterministic lookup key normalization (lowercase, stripped, collapsed spaces)."""
    cleaned = text.replace("\ufeff", "").replace("\u00a0", " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip().casefold()
    return cleaned


def extract_candidate_ingredient_phrase(raw_segment: str) -> str:
    """Extract normalized base phrase from one comma-separated source ingredient segment."""
    head = raw_segment.split(" - ")[0].strip()
    head = re.sub(r"\([^)]*\)", " ", head).strip()
    head = QTY_UNIT_PREFIX_RE.sub("", head).strip()
    head = re.sub(r"^of\s+", "", head, flags=re.IGNORECASE).strip()
    return normalize_lookup_key(head)


def build_alias_lookup() -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    """Build deterministic alias -> ingredient_id map and verify zero collisions."""
    alias_map: dict[str, dict[str, Any]] = {}
    ambiguous_map: dict[str, dict[str, Any]] = {}

    for amb in AMBIGUOUS_OR_COMPOUND_TERMS:
        key = normalize_lookup_key(amb.term)
        if key in ambiguous_map:
            raise ValueError(f"Duplicate ambiguous term definition: {key!r}")
        ambiguous_map[key] = {
            "term": amb.term,
            "normalizedTerm": key,
            "reason": amb.reason,
            "candidateIngredientIds": list(amb.candidate_ingredient_ids),
            "handlingPolicy": amb.handling_policy,
        }

    for ing in CANONICAL_INGREDIENTS:
        entries: list[tuple[str, str, bool]] = [(ing.canonical_name, "en", True)]
        for a in ing.aliases:
            entries.append((a.alias, a.language, False))

        for raw_alias, lang, is_canonical in entries:
            key = normalize_lookup_key(raw_alias)
            if not key:
                raise ValueError(f"Empty alias on {ing.ingredient_id}")
            if key in ambiguous_map:
                raise ValueError(
                    f"Alias {key!r} on {ing.ingredient_id} conflicts with explicit ambiguous term!"
                )
            if key in alias_map and alias_map[key]["ingredientId"] != ing.ingredient_id:
                raise ValueError(
                    f"Alias collision on {key!r}: {alias_map[key]['ingredientId']} vs {ing.ingredient_id}"
                )
            alias_map[key] = {
                "normalizedAlias": key,
                "displayAlias": raw_alias,
                "ingredientId": ing.ingredient_id,
                "canonicalName": ing.canonical_name,
                "language": lang,
                "isCanonical": is_canonical,
            }

    return alias_map, ambiguous_map


def validate_reference_definitions() -> None:
    """Assert internal referential integrity and Blueprint safety constraints."""
    category_ids = {c.category_id for c in INGREDIENT_CATEGORIES}
    if len(category_ids) != len(INGREDIENT_CATEGORIES):
        raise ValueError("Duplicate category_id in INGREDIENT_CATEGORIES")

    ingredient_ids = {i.ingredient_id for i in CANONICAL_INGREDIENTS}
    if len(ingredient_ids) != len(CANONICAL_INGREDIENTS):
        raise ValueError("Duplicate ingredient_id in CANONICAL_INGREDIENTS")

    canonical_names = {normalize_lookup_key(i.canonical_name) for i in CANONICAL_INGREDIENTS}
    if len(canonical_names) != len(CANONICAL_INGREDIENTS):
        raise ValueError("Duplicate canonical_name in CANONICAL_INGREDIENTS")

    for ing in CANONICAL_INGREDIENTS:
        if ing.category_id not in category_ids:
            raise ValueError(f"Unknown category_id {ing.category_id!r} on {ing.ingredient_id}")
        for other_id in ing.distinct_from:
            if other_id not in ingredient_ids:
                raise ValueError(f"Unknown distinct_from target {other_id!r} on {ing.ingredient_id}")
            if other_id == ing.ingredient_id:
                raise ValueError(f"Self-referential distinct_from on {ing.ingredient_id}")

    allergen_ids = {a.allergen_id for a in ALLERGENS}
    if len(allergen_ids) != len(ALLERGENS):
        raise ValueError("Duplicate allergen_id in ALLERGENS")
    if "alg-peanuts" not in allergen_ids or "alg-tree-nuts" not in allergen_ids:
        raise ValueError("Peanuts and Tree Nuts must both exist as distinct allergens")

    for amb in AMBIGUOUS_OR_COMPOUND_TERMS:
        for cid in amb.candidate_ingredient_ids:
            if cid not in ingredient_ids:
                raise ValueError(f"Unknown candidate_ingredient_id {cid!r} in ambiguous term {amb.term!r}")

    seen_pairs: set[tuple[str, str]] = set()
    for mapping in INGREDIENT_ALLERGEN_MAPPINGS:
        if mapping.ingredient_id not in ingredient_ids:
            raise ValueError(f"Unknown ingredient_id {mapping.ingredient_id!r} in allergen mapping")
        if mapping.allergen_id not in allergen_ids:
            raise ValueError(f"Unknown allergen_id {mapping.allergen_id!r} in allergen mapping")
        pair = (mapping.ingredient_id, mapping.allergen_id)
        if pair in seen_pairs:
            raise ValueError(f"Duplicate allergen mapping pair {pair}")
        seen_pairs.add(pair)

    # Blueprint §6.4 / §14.3: Peanuts must never be mapped as tree nuts and vice versa.
    if ("ing-peanut", "alg-tree-nuts") in seen_pairs or ("ing-peanut-butter", "alg-tree-nuts") in seen_pairs:
        raise ValueError("Peanuts must never map to alg-tree-nuts")
    for nut_id in ("ing-almond", "ing-almond-meal", "ing-cashew", "ing-pistachio", "ing-walnut"):
        if (nut_id, "alg-peanuts") in seen_pairs:
            raise ValueError(f"Tree nut {nut_id} must never map to alg-peanuts")
    # Approved Part 2A policy: Coconut must not be classified as a tree nut.
    for coconut_id in (
        "ing-coconut-fresh",
        "ing-coconut-dry",
        "ing-coconut-milk",
        "ing-coconut-oil",
    ):
        if (coconut_id, "alg-tree-nuts") in seen_pairs:
            raise ValueError(f"Coconut ingredient {coconut_id} must not map to alg-tree-nuts")


def build_reference_artifacts(
    csv_path: Path = DEFAULT_RAW_CSV_PATH,
    provenance_path: Path = DEFAULT_PROVENANCE_PATH,
    output_dir: Path = DEFAULT_RECIPE_DATA_DIR,
    report_path: Path = DEFAULT_REPORT_PATH,
    write_outputs: bool = True,
) -> dict[str, Any]:
    """Deterministically build all Part 2A reference-data payloads and optionally write them."""
    validate_reference_definitions()
    alias_map, ambiguous_map = build_alias_lookup()

    records, provenance = load_and_normalize_records(
        csv_path=csv_path, provenance_path=provenance_path
    )
    decisions, _, qual_summary = qualify_dataset(records)
    approved_srnos = {d.source_srno for d in decisions if d.status == "Approved"}

    # Evaluate observed ingredient strings across the 5,705 Approved candidate pool
    total_mentions = 0
    mapped_mentions = 0
    ambiguous_mentions = 0
    unresolved_mentions = 0
    mapped_phrase_counts: Counter[str] = Counter()
    ambiguous_phrase_counts: Counter[str] = Counter()
    unresolved_phrase_counts: Counter[str] = Counter()
    ingredient_occurrence_counts: Counter[str] = Counter()

    for rec in records:
        if rec.derived.srno not in approved_srnos:
            continue
        for segment in rec.source.translated_ingredients.split(","):
            raw_seg = segment.strip()
            if not raw_seg:
                continue
            phrase = extract_candidate_ingredient_phrase(raw_seg)
            if not phrase:
                continue
            total_mentions += 1
            if phrase in alias_map:
                mapped_mentions += 1
                mapped_phrase_counts[phrase] += 1
                ingredient_occurrence_counts[alias_map[phrase]["ingredientId"]] += 1
            elif phrase in ambiguous_map:
                ambiguous_mentions += 1
                ambiguous_phrase_counts[phrase] += 1
            else:
                unresolved_mentions += 1
                unresolved_phrase_counts[phrase] += 1

    # Observed taxonomy counts (full source dataset + Approved candidate pool)
    cuisine_all_counts = Counter(r.source.cuisine for r in records)
    cuisine_approved_counts = Counter(
        r.source.cuisine for r in records if r.derived.srno in approved_srnos
    )
    course_all_counts = Counter(r.source.course for r in records)
    course_approved_counts = Counter(
        r.source.course for r in records if r.derived.srno in approved_srnos
    )
    diet_all_counts = Counter(r.source.diet for r in records)
    diet_approved_counts = Counter(
        r.source.diet for r in records if r.derived.srno in approved_srnos
    )

    provenance_header = {
        "sourceFilename": provenance["sourceFilename"],
        "sourceSha256": provenance["sha256"],
        "sourceByteSize": provenance["byteSize"],
    }

    # 1. recipe-data/ingredients/dictionary.json
    dictionary_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "assumesStaplesAvailable": False,
        "categories": [
            {
                "categoryId": c.category_id,
                "displayName": c.display_name,
                "description": c.description,
            }
            for c in INGREDIENT_CATEGORIES
        ],
        "ingredients": [
            {
                "ingredientId": ing.ingredient_id,
                "canonicalName": ing.canonical_name,
                "normalizedName": normalize_lookup_key(ing.canonical_name),
                "categoryId": ing.category_id,
                "primaryLanguage": "en",
                "aliases": [
                    {
                        "alias": a.alias,
                        "normalized": normalize_lookup_key(a.alias),
                        "language": a.language,
                    }
                    for a in ing.aliases
                ],
                "distinctFrom": list(ing.distinct_from),
                "approvedPoolMentions": ingredient_occurrence_counts.get(ing.ingredient_id, 0),
                **({"notes": ing.notes} if ing.notes else {}),
            }
            for ing in sorted(CANONICAL_INGREDIENTS, key=lambda x: x.ingredient_id)
        ],
    }

    # 2. recipe-data/ingredients/normalization_mappings.json
    normalization_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "normalizationPolicy": {
            "exactAliasLookupOnly": True,
            "silentMergingDisallowed": True,
            "unknownManualEntriesPreserved": True,
        },
        "aliasToIngredient": [
            alias_map[k] for k in sorted(alias_map.keys())
        ],
        "ambiguousOrCompoundTerms": [
            {
                **ambiguous_map[k],
                "approvedPoolMentions": ambiguous_phrase_counts.get(k, 0),
            }
            for k in sorted(ambiguous_map.keys())
        ],
        "unresolvedApprovedPoolSummary": {
            "approvedRecipeCount": len(approved_srnos),
            "totalIngredientMentions": total_mentions,
            "mappedMentions": mapped_mentions,
            "ambiguousMentions": ambiguous_mentions,
            "unresolvedMentions": unresolved_mentions,
            "mappedUniquePhrases": len(mapped_phrase_counts),
            "ambiguousUniquePhrases": len(ambiguous_phrase_counts),
            "unresolvedUniquePhrases": len(unresolved_phrase_counts),
            "topUnresolvedPhrasesForReview": [
                {"phrase": phrase, "approvedPoolMentions": count}
                for phrase, count in sorted(
                    unresolved_phrase_counts.items(), key=lambda x: (-x[1], x[0])
                )[:50]
            ],
        },
    }

    # 3. recipe-data/ingredients/substitutions.json
    substitutions_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "policy": (
            "Per Master Blueprint §1.3, §6.4, and §7.3, only explicitly approved "
            "recipe-specific substitutions count as covered. Zero unapproved or "
            "generic substitutions are fabricated in Part 2A."
        ),
        "entrySchema": {
            "requiredFields": [
                "substitutionId",
                "recipeId",
                "originalIngredientId",
                "substituteIngredientId",
                "ratio",
                "notes",
                "approvalStatus",
            ],
            "allowedApprovalStatuses": ["approved", "pending_review", "rejected"],
        },
        "approvedSubstitutions": [],
    }

    # 4. recipe-data/allergens/allergens.json
    allergens_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "safetyDisclaimer": ALLERGY_SAFETY_DISCLAIMER,
        "databaseRelationship": "Referenced locally by IndexedDB Table 12 (allergyPreferences.allergen_id).",
        "allergens": [
            {
                "allergenId": a.allergen_id,
                "displayName": a.display_name,
                "description": a.description,
                "commonIndianSources": list(a.common_indian_sources),
                "distinctFrom": list(a.distinct_from),
            }
            for a in sorted(ALLERGENS, key=lambda x: x.allergen_id)
        ],
    }

    # 5. recipe-data/allergens/ingredient_allergen_mappings.json
    allergen_mappings_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "safetyDisclaimer": ALLERGY_SAFETY_DISCLAIMER,
        "verificationStatusVocabulary": ["verified", "needs_review", "unverified"],
        "runtimeInterpretationRules": ALLERGEN_RUNTIME_INTERPRETATION_RULES,
        "unresolvedAllergenPolicyNotes": list(UNRESOLVED_ALLERGEN_POLICY_NOTES),
        "mappings": [
            {
                "ingredientId": m.ingredient_id,
                "allergenId": m.allergen_id,
                "verificationStatus": m.verification_status,
                "basis": m.basis,
                "evidenceNote": m.evidence_note,
            }
            for m in sorted(
                INGREDIENT_ALLERGEN_MAPPINGS,
                key=lambda x: (x.ingredient_id, x.allergen_id),
            )
        ],
    }

    # 6. recipe-data/metadata/cuisines.json
    cuisine_group_totals: Counter[str] = Counter()
    cuisine_group_approved_totals: Counter[str] = Counter()
    for raw_label, entry in APPROVED_CUISINE_MAPPING.items():
        cuisine_group_totals[entry.top_level_group] += cuisine_all_counts.get(raw_label, 0)
        cuisine_group_approved_totals[entry.top_level_group] += cuisine_approved_counts.get(
            raw_label, 0
        )

    cuisines_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "topLevelGroups": [
            {
                "groupId": f"cuisine-group-{grp.lower()}",
                "name": grp,
                "sourceRowCount": cuisine_group_totals[grp],
                "approvedPoolRowCount": cuisine_group_approved_totals[grp],
            }
            for grp in ("Indian", "Continental", "Other")
        ],
        "rawCuisineMappings": [
            {
                "rawLabel": entry.raw_label,
                "normalizedDisplay": entry.normalized_display,
                "topLevelGroup": entry.top_level_group,
                "reviewFlag": entry.review_flag,
                "rationale": entry.rationale,
                "sourceRowCount": cuisine_all_counts.get(raw_label, 0),
                "approvedPoolRowCount": cuisine_approved_counts.get(raw_label, 0),
            }
            for raw_label, entry in sorted(
                APPROVED_CUISINE_MAPPING.items(),
                key=lambda item: (-cuisine_all_counts.get(item[0], 0), item[0]),
            )
        ],
    }

    # 7. recipe-data/metadata/courses.json
    courses_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "policy": (
            "Per Master Blueprint §6.3, Course and Diet remain strictly separate. "
            "Diet-like labels appearing in the raw Course column are preserved untouched and flagged."
        ),
        "courses": [
            {
                "rawLabel": raw_course,
                "courseId": f"course-{re.sub(r'[^a-z0-9]+', '-', raw_course.lower()).strip('-')}",
                "isDietLikeSourceLabel": raw_course in DIET_LIKE_COURSES,
                "sourceRowCount": count,
                "approvedPoolRowCount": course_approved_counts.get(raw_course, 0),
            }
            for raw_course, count in sorted(
                course_all_counts.items(), key=lambda x: (-x[1], x[0])
            )
        ],
    }

    # 8. recipe-data/metadata/diet_provenance.json
    diet_provenance_payload = {
        "schemaVersion": REFERENCE_DATA_SCHEMA_VERSION,
        "provenance": provenance_header,
        "dietaryFilteringEnabled": False,
        "unverifiedSourceMetadata": True,
        "policy": (
            "Per Phase 2 Decision D07, V1.0 dietary filters are disabled. Raw Diet "
            "labels are preserved strictly as unverified source metadata and must never "
            "be presented as medical, nutritional, or allergy guarantees."
        ),
        "rawDietLabels": [
            {
                "rawLabel": raw_diet,
                "sourceRowCount": count,
                "approvedPoolRowCount": diet_approved_counts.get(raw_diet, 0),
            }
            for raw_diet, count in sorted(diet_all_counts.items(), key=lambda x: (-x[1], x[0]))
        ],
    }

    artifacts = {
        "ingredients/dictionary.json": dictionary_payload,
        "ingredients/normalization_mappings.json": normalization_payload,
        "ingredients/substitutions.json": substitutions_payload,
        "allergens/allergens.json": allergens_payload,
        "allergens/ingredient_allergen_mappings.json": allergen_mappings_payload,
        "metadata/cuisines.json": cuisines_payload,
        "metadata/courses.json": courses_payload,
        "metadata/diet_provenance.json": diet_provenance_payload,
    }

    report_md = render_reference_report(
        provenance=provenance,
        artifacts=artifacts,
        qual_summary=qual_summary,
    )

    if write_outputs:
        for rel_path, payload in artifacts.items():
            target = output_dir / rel_path
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(
                json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
            )
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(report_md, encoding="utf-8")

    post_sha256 = compute_sha256(csv_path)
    if post_sha256 != provenance["sha256"]:
        raise RuntimeError("Source CSV checksum changed during reference-data generation!")

    return {
        "artifacts": artifacts,
        "reportMarkdown": report_md,
        "stats": {
            "categories": len(INGREDIENT_CATEGORIES),
            "canonicalIngredients": len(CANONICAL_INGREDIENTS),
            "totalNormalizedAliases": len(alias_map),
            "nonCanonicalAliases": sum(len(i.aliases) for i in CANONICAL_INGREDIENTS),
            "ambiguousOrCompoundTerms": len(ambiguous_map),
            "allergens": len(ALLERGENS),
            "allergenMappingsTotal": len(INGREDIENT_ALLERGEN_MAPPINGS),
            "allergenMappingsVerified": sum(
                1 for m in INGREDIENT_ALLERGEN_MAPPINGS if m.verification_status == "verified"
            ),
            "allergenMappingsNeedsReview": sum(
                1 for m in INGREDIENT_ALLERGEN_MAPPINGS if m.verification_status == "needs_review"
            ),
            "cuisines": len(APPROVED_CUISINE_MAPPING),
            "courses": len(course_all_counts),
            "rawDietLabels": len(diet_all_counts),
            "approvedPoolMentions": total_mentions,
            "mappedMentions": mapped_mentions,
            "mappedMentionPct": round(mapped_mentions / total_mentions * 100.0, 2)
            if total_mentions
            else 0.0,
            "ambiguousMentions": ambiguous_mentions,
            "unresolvedMentions": unresolved_mentions,
            "unresolvedUniquePhrases": len(unresolved_phrase_counts),
        },
    }


def render_reference_report(
    provenance: dict[str, Any],
    artifacts: dict[str, Any],
    qual_summary: dict[str, Any],
) -> str:
    dict_data = artifacts["ingredients/dictionary.json"]
    norm_data = artifacts["ingredients/normalization_mappings.json"]
    alg_data = artifacts["allergens/allergens.json"]
    alg_map_data = artifacts["allergens/ingredient_allergen_mappings.json"]
    cuisine_data = artifacts["metadata/cuisines.json"]
    course_data = artifacts["metadata/courses.json"]
    diet_data = artifacts["metadata/diet_provenance.json"]

    u_sum = norm_data["unresolvedApprovedPoolSummary"]
    total_mentions = u_sum["totalIngredientMentions"]
    mapped_pct = (u_sum["mappedMentions"] / total_mentions * 100.0) if total_mentions else 0.0
    amb_pct = (u_sum["ambiguousMentions"] / total_mentions * 100.0) if total_mentions else 0.0
    unres_pct = (u_sum["unresolvedMentions"] / total_mentions * 100.0) if total_mentions else 0.0

    verified_alg = sum(1 for m in alg_map_data["mappings"] if m["verificationStatus"] == "verified")
    review_alg = sum(1 for m in alg_map_data["mappings"] if m["verificationStatus"] == "needs_review")
    non_canon_aliases = sum(len(i["aliases"]) for i in dict_data["ingredients"])

    lines: list[str] = [
        "# Cooking Buddy — Stage 2 Part 2A Reference Data Report",
        "",
        "- **Stage:** Stage 2 — Part 2A (Reference Data Layer)",
        f"- **Schema Version:** `{REFERENCE_DATA_SCHEMA_VERSION}`",
        f"- **Source CSV:** `{provenance['relativePath']}` (`{qual_summary['totalSourceRecords']:,}` immutable rows)",
        f"- **Verified Source SHA-256:** `{provenance['sha256']}`",
        "- **Dietary Filtering (D07):** `Disabled` (`dietaryFilteringEnabled = false`)",
        "- **Final Processed Recipe Catalogue (Part 2B):** Not generated yet (`recipe-data/manifest.json` and `recipe-data/recipes/` deferred to Part 2B).",
        "",
        "---",
        "",
        "## 1. Reference-Data Inventory",
        "",
        "| Output File | Contents | Record Count |",
        "| :--- | :--- | ---: |",
        f"| `recipe-data/ingredients/dictionary.json` | Categories (`{len(dict_data['categories'])}`) + canonical ingredients | {len(dict_data['ingredients']):,} ingredients |",
        f"| `recipe-data/ingredients/normalization_mappings.json` | Exact alias lookup (`{len(norm_data['aliasToIngredient'])}` keys; `{non_canon_aliases}` non-canonical aliases) + ambiguous/compound review list (`{len(norm_data['ambiguousOrCompoundTerms'])}`) | {len(norm_data['aliasToIngredient']):,} lookup keys |",
        "| `recipe-data/ingredients/substitutions.json` | Approved recipe-specific substitution schema (zero fabricated substitutes) | 0 approved entries |",
        f"| `recipe-data/allergens/allergens.json` | Central allergen catalogue (peanuts strictly separate from tree nuts) | {len(alg_data['allergens']):,} allergens |",
        f"| `recipe-data/allergens/ingredient_allergen_mappings.json` | Ingredient-to-allergen mappings (`{verified_alg}` verified, `{review_alg}` needs_review) | {len(alg_map_data['mappings']):,} mappings |",
        f"| `recipe-data/metadata/cuisines.json` | Approved 82-value raw Cuisine mapping (`Indian`, `Continental`, `Other`) | {len(cuisine_data['rawCuisineMappings']):,} raw cuisines |",
        f"| `recipe-data/metadata/courses.json` | Raw Course reference metadata (separate from Diet; 7 diet-like labels flagged) | {len(course_data['courses']):,} raw courses |",
        f"| `recipe-data/metadata/diet_provenance.json` | Raw Diet provenance metadata (`dietaryFilteringEnabled: false` per D07) | {len(diet_data['rawDietLabels']):,} raw diet labels |",
        "",
        "---",
        "",
        "## 2. Empirical Coverage Against the `5,705` Approved Candidate Pool",
        "",
        "Every ingredient mention across the `5,705` Part 1 `Approved` recipes was evaluated using strict exact-alias lookup (zero fuzzy guessing):",
        "",
        "| Metric | Mentions | Share | Unique Stripped Phrases |",
        "| :--- | ---: | ---: | ---: |",
        f"| Mapped to canonical `ingredientId` | {u_sum['mappedMentions']:,} | {mapped_pct:.2f}% | {u_sum['mappedUniquePhrases']:,} |",
        f"| Flagged as ambiguous / compound (not silently guessed) | {u_sum['ambiguousMentions']:,} | {amb_pct:.2f}% | {u_sum['ambiguousUniquePhrases']:,} |",
        f"| Unresolved / unmapped (preserved as original text for iterative expansion) | {u_sum['unresolvedMentions']:,} | {unres_pct:.2f}% | {u_sum['unresolvedUniquePhrases']:,} |",
        f"| **Total Approved-Pool Ingredient Mentions** | **{total_mentions:,}** | **100.00%** | **{u_sum['mappedUniquePhrases'] + u_sum['ambiguousUniquePhrases'] + u_sum['unresolvedUniquePhrases']:,}** |",
        "",
        "---",
        "",
        "## 3. Ambiguous / Compound Terms & `needs_review` Allergen Mappings",
        "",
        "### Ambiguous or Compound Source Terms (Preserved Without Silent Merging)",
        "",
        "| Term | Approved-Pool Mentions | Candidate IDs | Handling Policy |",
        "| :--- | ---: | :--- | :--- |",
    ]

    for amb in norm_data["ambiguousOrCompoundTerms"]:
        cands = ", ".join(f"`{cid}`" for cid in amb["candidateIngredientIds"])
        lines.append(
            f"| `{amb['term']}` | {amb['approvedPoolMentions']:,} | {cands} | `{amb['handlingPolicy']}` |"
        )

    lines.extend(
        [
            "",
            "### Allergen Mappings Flagged `needs_review` (Requires Policy Confirmation or Product-Label Warning)",
            "",
            "| Ingredient ID | Allergen ID | Basis | Evidence Note |",
            "| :--- | :--- | :--- | :--- |",
        ]
    )
    for m in alg_map_data["mappings"]:
        if m["verificationStatus"] == "needs_review":
            lines.append(
                f"| `{m['ingredientId']}` | `{m['allergenId']}` | `{m['basis']}` | {m['evidenceNote']} |"
            )

    lines.extend(
        [
            "",
            "### Unresolved Allergen Policy Notes (Not Mapped as Allergens)",
            "",
            "- **Coconut (`ing-coconut-fresh`, `ing-coconut-dry`, `ing-coconut-milk`, `ing-coconut-oil`):** Removed from `alg-tree-nuts` per Product Owner decision. Coconut is not classified as a tree nut, all four distinct coconut ingredient identities are preserved, and no unapproved allergen category was added.",
            "",
            "### Top 25 Unresolved Ingredient Phrases in Approved Pool (Full Top-50 Proposals in `STAGE_2_TOP_50_UNRESOLVED_INGREDIENTS_REVIEW.md`)",
            "",
            "| # | Stripped Source Phrase | Approved-Pool Mentions |",
            "| :-: | :--- | ---: |",
        ]
    )
    for idx, item in enumerate(u_sum["topUnresolvedPhrasesForReview"][:25], start=1):
        lines.append(f"| {idx} | `{item['phrase']}` | {item['approvedPoolMentions']:,} |")

    lines.append("")
    return "\n".join(lines)


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Build deterministic Stage 2 Part 2A reference-data files under recipe-data/."
    )
    parser.add_argument("--dry-run", action="store_true", help="Validate without writing files.")
    args = parser.parse_args()

    result = build_reference_artifacts(write_outputs=not args.dry_run)
    print(json.dumps(result["stats"], indent=2))


if __name__ == "__main__":
    main()
