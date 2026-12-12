#!/usr/bin/env python3
"""Stage 2 Part 2B — Deterministic Processed Recipe Catalogue Generator.

Builds the versioned V1.0 processed recipe catalogue from the immutable raw CSV,
Part 1 qualification rules, and Part 2A reference data:
- recipe-data/recipes/recipes-001.json .. recipes-011.json (250 recipes/chunk)
- recipe-data/manifest.json
- docs/reports/STAGE_2_PART_2B_CATALOGUE_REPORT.md

Scope boundaries:
- Preserves data/raw/IndianFoodDatasetCSV.csv byte-for-byte (SHA-256 verified).
- Preserves all Part 1 and Part 2A outputs untouched.
- Includes strictly Part 1 Approved records with 100% mapped ingredients and
  zero ambiguous ingredients (never includes Needs Review or Rejected records).
- Does not invent substitutions, descriptions, task dependencies, or durations.
- Keeps dietary filtering disabled per Phase 2 Decision D07.
"""

from __future__ import annotations

import argparse
import hashlib
import json
import sys
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from clean_data import (  # noqa: E402
    DEFAULT_PROVENANCE_PATH,
    DEFAULT_RAW_CSV_PATH,
    REPO_ROOT,
    compute_sha256,
    load_and_normalize_records,
)
from curated_tasks_definitions import (  # noqa: E402
    EXCLUDED_CANDIDATES_AUDIT,
    get_curated_tasks_by_recipe_id,
    validate_curated_entry,
)
from qualify_recipes import qualify_dataset  # noqa: E402
from structure_recipes import structure_recipe_record  # noqa: E402

CATALOGUE_SCHEMA_VERSION = "1.0.0"
CATALOGUE_VERSION = "1.1.0"
CHUNK_SIZE = 250

DEFAULT_RECIPE_DATA_DIR = REPO_ROOT / "recipe-data"
DEFAULT_REPORT_PATH = REPO_ROOT / "docs" / "reports" / "STAGE_2_PART_2B_CATALOGUE_REPORT.md"

PART_2A_REFERENCE_FILES: tuple[tuple[str, str], ...] = (
    ("ingredientDictionary", "ingredients/dictionary.json"),
    ("ingredientNormalization", "ingredients/normalization_mappings.json"),
    ("ingredientSubstitutions", "ingredients/substitutions.json"),
    ("allergens", "allergens/allergens.json"),
    ("ingredientAllergenMappings", "allergens/ingredient_allergen_mappings.json"),
    ("cuisines", "metadata/cuisines.json"),
    ("courses", "metadata/courses.json"),
    ("dietProvenance", "metadata/diet_provenance.json"),
)


def _serialize_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, indent=2, ensure_ascii=False) + "\n"


def _serialize_compact_json(payload: dict[str, Any]) -> str:
    return json.dumps(payload, separators=(",", ":"), ensure_ascii=False) + "\n"


def _sha256_text(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def build_search_index_payload(
    chunk_artifacts: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Build deterministic compact discovery index from the processed recipe chunks."""
    index_records: list[dict[str, Any]] = []
    for rel_path in sorted(chunk_artifacts):
        chunk = chunk_artifacts[rel_path]
        chunk_id = chunk["chunkId"]
        for r in chunk["recipes"]:
            # Preserve unique canonical ingredientIds in recipe order
            seen_ing: set[str] = set()
            ingredient_ids: list[str] = []
            for ing in r["ingredients"]:
                ing_id = ing.get("ingredientId")
                if ing_id and ing_id not in seen_ing:
                    seen_ing.add(ing_id)
                    ingredient_ids.append(ing_id)

            index_records.append(
                {
                    "recipeId": r["recipeId"],
                    "chunkId": chunk_id,
                    "name": r["name"],
                    "cuisineGroup": r["cuisine"]["topLevelGroup"],
                    "cuisineDisplay": r["cuisine"]["displayLabel"],
                    "courseDisplay": r["course"]["displayLabel"],
                    "isDietLikeCourse": r["course"]["isDietLikeSourceLabel"],
                    "totalTimeMins": r["totalTimeMins"],
                    "difficulty": r["difficulty"],
                    "quickEasyBucket": r["quickEasyBucket"],
                    "placeholderKey": r["image"]["placeholderKey"],
                    "ingredientIds": ingredient_ids,
                    "verifiedAllergenIds": list(r["allergenInfo"]["verifiedAllergenIds"]),
                    "needsReviewAllergenIds": list(r["allergenInfo"]["needsReviewAllergenIds"]),
                    "hasUnresolvedOrAmbiguousIngredients": bool(
                        r["allergenInfo"]["hasUnresolvedOrAmbiguousIngredients"]
                    ),
                }
            )

    index_records.sort(key=lambda item: item["recipeId"])
    return {
        "schemaVersion": CATALOGUE_SCHEMA_VERSION,
        "catalogueVersion": CATALOGUE_VERSION,
        "recipeCount": len(index_records),
        "recipes": index_records,
    }


def build_matching_index_payload(
    chunk_artifacts: dict[str, dict[str, Any]],
) -> dict[str, Any]:
    """Build deterministic compact ingredient-matching index (Stage 5 S5-D1).

    Preserves every recipe-ingredient row (including duplicate canonical IDs,
    essential vs. optional roles, numeric quantities/ranges, original and
    normalized units, and quantity types) without duplicating full recipe text.
    """
    index_records: list[dict[str, Any]] = []
    total_rows = 0
    for rel_path in sorted(chunk_artifacts):
        chunk = chunk_artifacts[rel_path]
        for r in chunk["recipes"]:
            rows: list[list[Any]] = []
            for ing in r["ingredients"]:
                rows.append(
                    [
                        ing["ingredientId"],
                        ing["role"],
                        ing["quantity"],
                        ing["quantityMax"],
                        ing["unit"],
                        ing["unitNormalized"],
                        ing["quantityType"],
                    ]
                )
            total_rows += len(rows)
            index_records.append(
                {
                    "recipeId": r["recipeId"],
                    "ingredients": rows,
                }
            )

    index_records.sort(key=lambda item: item["recipeId"])
    return {
        "schemaVersion": CATALOGUE_SCHEMA_VERSION,
        "catalogueVersion": CATALOGUE_VERSION,
        "recipeCount": len(index_records),
        "ingredientRowCount": total_rows,
        "tupleFields": [
            "ingredientId",
            "role",
            "quantity",
            "quantityMax",
            "unit",
            "unitNormalized",
            "quantityType",
        ],
        "recipes": index_records,
    }


def load_part_2a_reference_data(recipe_data_dir: Path) -> dict[str, Any]:
    """Load on-disk Part 2A reference files and record their SHA-256 digests."""
    loaded: dict[str, Any] = {}
    ref_manifest: dict[str, dict[str, Any]] = {}

    for key, rel_path in PART_2A_REFERENCE_FILES:
        file_path = recipe_data_dir / rel_path
        if not file_path.exists():
            raise FileNotFoundError(f"Required Part 2A reference file missing: {file_path}")
        raw_bytes = file_path.read_bytes()
        loaded[key] = json.loads(raw_bytes.decode("utf-8"))
        ref_manifest[key] = {
            "path": rel_path,
            "sha256": hashlib.sha256(raw_bytes).hexdigest(),
            "byteSize": len(raw_bytes),
        }

    # Build lookup tables strictly from the committed Part 2A reference artifacts
    alias_map: dict[str, dict[str, Any]] = {
        entry["normalizedAlias"]: entry
        for entry in loaded["ingredientNormalization"]["aliasToIngredient"]
    }
    ambiguous_map: dict[str, dict[str, Any]] = {
        entry["normalizedTerm"]: entry
        for entry in loaded["ingredientNormalization"]["ambiguousOrCompoundTerms"]
    }
    dictionary_by_id: dict[str, dict[str, Any]] = {
        ing["ingredientId"]: ing for ing in loaded["ingredientDictionary"]["ingredients"]
    }
    allergen_mappings_by_ingredient: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for mapping in loaded["ingredientAllergenMappings"]["mappings"]:
        allergen_mappings_by_ingredient[mapping["ingredientId"]].append(mapping)

    return {
        "loaded": loaded,
        "referenceManifest": ref_manifest,
        "aliasMap": alias_map,
        "ambiguousMap": ambiguous_map,
        "dictionaryById": dictionary_by_id,
        "allergenMappingsByIngredient": dict(allergen_mappings_by_ingredient),
    }


def _render_report(
    manifest: dict[str, Any],
    selected_recipes: list[dict[str, Any]],
    zero_mapped_excluded: list[dict[str, Any]],
) -> str:
    counts = manifest["counts"]
    prov = manifest["provenance"]

    cuisine_group_counts = Counter(r["cuisine"]["topLevelGroup"] for r in selected_recipes)
    difficulty_counts = Counter(r["difficulty"] for r in selected_recipes)
    source_origin_counts = Counter(
        r["sourceTraceability"]["sourceOrigin"] for r in selected_recipes
    )
    diet_like_course_counts = Counter(
        r["course"]["rawLabel"] for r in selected_recipes if r["course"]["isDietLikeSourceLabel"]
    )
    audit_flag_counts = Counter(
        flag for r in selected_recipes for flag in r["sourceTraceability"]["auditFlags"]
    )

    total_ing_mentions = 0
    qty_type_counts: Counter[str] = Counter()
    role_counts: Counter[str] = Counter()
    for r in selected_recipes:
        for ing in r["ingredients"]:
            total_ing_mentions += 1
            qty_type_counts[ing["quantityType"]] += 1
            role_counts[ing["role"]] += 1

    recipes_with_verified_allergens = sum(
        1 for r in selected_recipes if r["allergenInfo"]["verifiedAllergenIds"]
    )
    recipes_with_needs_review_allergens = sum(
        1 for r in selected_recipes if r["allergenInfo"]["needsReviewAllergenIds"]
    )
    recipes_with_no_listed_allergens = sum(
        1
        for r in selected_recipes
        if not r["allergenInfo"]["verifiedAllergenIds"]
        and not r["allergenInfo"]["needsReviewAllergenIds"]
    )

    split_basis_counts = Counter(r["stepSplitBasis"] for r in selected_recipes)
    total_steps = sum(len(r["steps"]) for r in selected_recipes)
    total_tasks = sum(len(r["tasks"]) for r in selected_recipes)
    extracted_duration_steps = sum(
        1 for r in selected_recipes for s in r["steps"] if s["durationSource"] == "extracted"
    )
    unspecified_duration_steps = total_steps - extracted_duration_steps

    lines: list[str] = [
        "# Stage 2 — Part 2B: Processed Recipe Catalogue Report",
        "",
        "## 1. Provenance & Catalogue Identity",
        "",
        f"- **Catalogue version:** `{manifest['catalogueVersion']}`",
        f"- **Schema version:** `{manifest['schemaVersion']}`",
        f"- **Source CSV:** `{prov['sourceFile']}`",
        f"- **Source SHA-256:** `{prov['sourceCsvSha256']}`",
        f"- **Source bytes:** `{prov['sourceCsvByteSize']:,}`",
        f"- **Licence:** {prov['licence']}",
        f"- **Catalogue content SHA-256:** `{manifest['catalogueContentSha256']}`",
        f"- **Dietary filtering (D07):** Disabled (`dietaryFilteringEnabled: false`)",
        f"- **Allergy safety guarantee:** Disabled (`canGuaranteeAllergySafety: false`)",
        f"- **Immutable source layer:** Dedicated top-level `recipe.source` preserving all 15 original CSV columns verbatim as strings, separate from derived fields",
        "",
        "## 2. Qualification & Curation Summary",
        "",
        "| Stage / Bucket | Recipe Count | Policy Disposition |",
        "|---|---:|---|",
        f"| Immutable source CSV records | {counts['sourceTotal']:,} | Preserved byte-for-byte |",
        f"| Part 1 Rejected records | {counts['rejectedExcluded']:,} | Hard-excluded from catalogue |",
        f"| Part 1 Needs Review records | {counts['needsReviewExcluded']:,} | Hard-excluded from catalogue |",
        f"| Part 1 Approved pool | {counts['approvedPoolTotal']:,} | Eligible input pool for Part 2B curation |",
        f"| Approved excluded — zero mapped ingredients | {counts['approvedExcludedZeroMapped']:,} | Excluded per locked curation rule |",
        f"| Approved excluded — partial or ambiguous ingredients | {counts['approvedExcludedPartialOrAmbiguous']:,} | Excluded (below 100% mapped / zero-ambiguous bar) |",
        f"| **Selected V1.0 catalogue recipes** | **{counts['selectedCatalogueTotal']:,}** | **100% mapped ingredients, 0 ambiguous ingredients** |",
        "",
        "Curation adheres strictly to Blueprint §6.2: the catalogue launches with all qualifying "
        f"`{counts['selectedCatalogueTotal']:,}` recipes rather than lowering quality standards to reach 3,000. "
        "Hindi-translated source records and diet-like `Course` labels are preserved whenever they satisfy the "
        "exact same quality criteria, while keeping `Course` and `Diet` strictly separate.",
        "",
        "### Excluded Zero-Mapped Approved Records (5)",
        "",
        "| Recipe ID | Source Srno | Display Name |",
        "|---|---:|---|",
    ]

    for row in zero_mapped_excluded:
        lines.append(f"| `{row['recipeId']}` | {row['sourceSrno']} | {row['name']} |")

    lines.extend(
        [
            "",
            "## 3. Selected Catalogue Composition",
            "",
            "### Cuisine Top-Level Groups",
            "",
            "| Cuisine Group | Count | Share |",
            "|---|---:|---:|",
        ]
    )
    total_sel = counts["selectedCatalogueTotal"]
    for group in ("Indian", "Continental", "Other"):
        cnt = cuisine_group_counts.get(group, 0)
        lines.append(f"| {group} | {cnt:,} | {(cnt / total_sel) * 100:.1f}% |")

    lines.extend(
        [
            "",
            "### Difficulty Distribution (Blueprint §6.3)",
            "",
            "| Difficulty | Rule | Count | Share |",
            "|---|---|---:|---:|",
            f"| Easy | Total time < 20 min | {difficulty_counts.get('Easy', 0):,} | {(difficulty_counts.get('Easy', 0) / total_sel) * 100:.1f}% |",
            f"| Medium | Total time 20–45 min inclusive | {difficulty_counts.get('Medium', 0):,} | {(difficulty_counts.get('Medium', 0) / total_sel) * 100:.1f}% |",
            f"| Hard | Total time > 45 min | {difficulty_counts.get('Hard', 0):,} | {(difficulty_counts.get('Hard', 0) / total_sel) * 100:.1f}% |",
            "",
            "### Source Origin & Preserved Audit Flags",
            "",
            f"- `english_original`: **{source_origin_counts.get('english_original', 0):,}**",
            f"- `hindi_translated`: **{source_origin_counts.get('hindi_translated', 0):,}**",
            f"- Preserved diet-like `Course` records (kept separate from `Diet`): **{sum(diet_like_course_counts.values()):,}**",
            "",
            "| Audit Flag | Selected Recipes |",
            "|---|---:|",
        ]
    )
    for flag, cnt in sorted(audit_flag_counts.items()):
        lines.append(f"| `{flag}` | {cnt:,} |")

    lines.extend(
        [
            "",
            "## 4. Ingredient Structuring, Roles & Allergen Summary",
            "",
            f"- **Total structured ingredient mentions:** `{total_ing_mentions:,}` (100.0% mapped to Part 2A canonical IDs, `0` ambiguous, `0` unresolved)",
            f"- **Role `essential`:** `{role_counts.get('essential', 0):,}`",
            f"- **Role `optional` (explicit optional / explicit garnish wording only):** `{role_counts.get('optional', 0):,}`",
            "",
            "| Quantity Type | Mentions | Share |",
            "|---|---:|---:|",
        ]
    )
    for qtype in ("exact", "approximate", "range", "to_taste", "as_required", "unspecified", "unknown"):
        cnt = qty_type_counts.get(qtype, 0)
        lines.append(f"| `{qtype}` | {cnt:,} | {(cnt / total_ing_mentions) * 100:.2f}% |")

    lines.extend(
        [
            "",
            "### Recipe-Level Allergen Rollup (Part 2A 67-Mapping Baseline)",
            "",
            f"- Recipes with >= 1 `verified` allergen mapping: **{recipes_with_verified_allergens:,}**",
            f"- Recipes with >= 1 `needs_review`-only allergen mapping: **{recipes_with_needs_review_allergens:,}**",
            f"- Recipes with no listed allergen mappings (never guaranteed allergen-free): **{recipes_with_no_listed_allergens:,}**",
            "- Coconut-to-tree-nut mappings: **0** (preserved from Part 2A).",
            "",
            "## 5. Instructions, Steps & Cooking Tasks",
            "",
            f"- Total Recipe Steps: **{total_steps:,}**",
            f"- Total Cooking Tasks (separate from steps, sequential dependencies only): **{total_tasks:,}**",
            f"- Steps with single unambiguous extracted duration (`durationSource: \"extracted\"`): **{extracted_duration_steps:,}**",
            f"- Steps with unspecified/ambiguous/range durations (`durationSource: \"unspecified\"`): **{unspecified_duration_steps:,}**",
            "",
            "| Step Split Basis | Recipes |",
            "|---|---:|",
        ]
    )
    for basis in (
        "deterministic_sentence_segmentation",
        "newline_boundaries",
        "explicit_numbering",
        "single_unsplit_block",
    ):
        lines.append(f"| `{basis}` | {split_basis_counts.get(basis, 0):,} |")

    curated_total = counts.get("curatedMultiTaskTotal", 0)
    action_only_total = counts.get("actionOnlyRecipeTotal", 0)
    lines.extend(
        [
            "",
            f"Note: Catalogue `{manifest['catalogueVersion']}` applies deterministic lossless sentence segmentation across all {counts['selectedCatalogueTotal']:,} recipes (preserving 100% of original wording and order while leaving `recipe.source` byte-identical to the immutable CSV). Per UX-D4, sentence-level duration hints remain deferred (`durationSource: \"unspecified\"`) on segmented prose. Per UX-D2, {curated_total:,} human-validated multi-component Indian recipes carry curated multi-task DAG definitions in `recipe-data/tasks/curated_tasks.json`, and {action_only_total:,} no-cook action-only recipes carry `stopwatchEligible: false`.",
            "",
            "## 6. Generated Catalogue Chunks & Manifest Inventory",
            "",
            f"- **Manifest:** `recipe-data/manifest.json`",
            f"- **Chunk size:** `{counts['chunkSize']}` recipes per chunk (`{counts['chunkCount']}` chunks total)",
            "",
            "| Chunk ID | Path | Recipes | First Recipe ID | Last Recipe ID | Bytes | SHA-256 (prefix) |",
            "|---|---|---:|---|---|---:|---|",
        ]
    )
    for ch in manifest["chunks"]:
        lines.append(
            f"| `{ch['chunkId']}` | `recipe-data/{ch['path']}` | {ch['recipeCount']} | "
            f"`{ch['firstRecipeId']}` | `{ch['lastRecipeId']}` | {ch['byteSize']:,} | `{ch['sha256'][:16]}...` |"
        )

    lines.append("")
    return "\n".join(lines)


def build_catalogue_artifacts(
    csv_path: Path = DEFAULT_RAW_CSV_PATH,
    provenance_path: Path = DEFAULT_PROVENANCE_PATH,
    recipe_data_dir: Path = DEFAULT_RECIPE_DATA_DIR,
    report_path: Path = DEFAULT_REPORT_PATH,
    write_outputs: bool = True,
) -> dict[str, Any]:
    """Deterministically build the Part 2B catalogue chunks, manifest, and report."""
    source_sha_before = compute_sha256(csv_path)
    records, provenance = load_and_normalize_records(csv_path, provenance_path)
    decisions, dup_groups, _summary = qualify_dataset(records)
    decision_by_id = {d.recipe_id: d for d in decisions}

    ref_bundle = load_part_2a_reference_data(recipe_data_dir)
    alias_map = ref_bundle["aliasMap"]
    ambiguous_map = ref_bundle["ambiguousMap"]
    dictionary_by_id = ref_bundle["dictionaryById"]
    allergen_mappings_by_ingredient = ref_bundle["allergenMappingsByIngredient"]

    # Map canonical Srno -> rejected non-canonical counterpart Srnos (high-confidence pairs)
    counterparts_by_canonical_srno: dict[int, list[int]] = defaultdict(list)
    for group in dup_groups:
        if group.category == "high_confidence_url_slug_pair":
            for srno in group.member_srnos:
                if srno != group.canonical_srno:
                    counterparts_by_canonical_srno[group.canonical_srno].append(srno)

    curated_by_recipe_id = get_curated_tasks_by_recipe_id()

    approved_pool_count = 0
    needs_review_count = 0
    rejected_count = 0
    approved_excluded_partial_or_ambig = 0
    zero_mapped_excluded: list[dict[str, Any]] = []
    selected_recipes: list[dict[str, Any]] = []

    for rec in records:
        dec = decision_by_id[rec.derived.recipe_id]
        if dec.status == "Needs Review":
            needs_review_count += 1
            continue
        if dec.status == "Rejected":
            rejected_count += 1
            continue
        if dec.status != "Approved":
            raise AssertionError(f"Unexpected qualification status: {dec.status!r}")

        approved_pool_count += 1

        structured = structure_recipe_record(
            rec=rec,
            decision=dec,
            duplicate_counterpart_srnos=counterparts_by_canonical_srno.get(rec.derived.srno, []),
            alias_map=alias_map,
            ambiguous_map=ambiguous_map,
            dictionary_by_id=dictionary_by_id,
            allergen_mappings_by_ingredient=allergen_mappings_by_ingredient,
            catalogue_version=CATALOGUE_VERSION,
            curated_task_entry=curated_by_recipe_id.get(rec.derived.recipe_id),
        )

        ings = structured["ingredients"]
        mapped_count = sum(1 for ing in ings if ing["resolutionStatus"] == "mapped")
        ambig_count = sum(1 for ing in ings if ing["resolutionStatus"] == "ambiguous")
        unres_count = sum(1 for ing in ings if ing["resolutionStatus"] == "unresolved")

        if mapped_count == 0:
            zero_mapped_excluded.append(
                {
                    "recipeId": structured["recipeId"],
                    "sourceSrno": structured["sourceTraceability"]["sourceSrno"],
                    "name": structured["name"],
                }
            )
            continue

        if ambig_count > 0 or unres_count > 0:
            approved_excluded_partial_or_ambig += 1
            continue

        # Hard invariants on every selected recipe
        assert structured["sourceTraceability"]["qualificationStatus"] == "Approved"
        assert structured["allergenInfo"]["hasUnresolvedOrAmbiguousIngredients"] is False
        assert structured["allergenInfo"]["canGuaranteeAllergySafety"] is False
        assert structured["dietProvenance"]["dietaryFilteringEnabled"] is False
        selected_recipes.append(structured)

    # Deterministic ascending order by stable recipeId
    selected_recipes.sort(key=lambda r: r["recipeId"])
    zero_mapped_excluded.sort(key=lambda r: r["recipeId"])

    # Chunk into deterministic 250-recipe chunks
    chunk_artifacts: dict[str, dict[str, Any]] = {}
    chunk_manifest_entries: list[dict[str, Any]] = []
    total_selected = len(selected_recipes)
    chunk_index = 0
    for start in range(0, total_selected, CHUNK_SIZE):
        chunk_index += 1
        batch = selected_recipes[start : start + CHUNK_SIZE]
        chunk_id = f"recipes-{chunk_index:03d}"
        rel_path = f"recipes/{chunk_id}.json"
        chunk_payload: dict[str, Any] = {
            "schemaVersion": CATALOGUE_SCHEMA_VERSION,
            "catalogueVersion": CATALOGUE_VERSION,
            "chunkIndex": chunk_index,
            "chunkId": chunk_id,
            "recipeCount": len(batch),
            "firstRecipeId": batch[0]["recipeId"],
            "lastRecipeId": batch[-1]["recipeId"],
            "recipes": batch,
        }
        serialized = _serialize_json(chunk_payload)
        chunk_sha = _sha256_text(serialized)
        chunk_artifacts[rel_path] = chunk_payload
        chunk_manifest_entries.append(
            {
                "chunkId": chunk_id,
                "path": rel_path,
                "recipeCount": len(batch),
                "firstRecipeId": batch[0]["recipeId"],
                "lastRecipeId": batch[-1]["recipeId"],
                "sha256": chunk_sha,
                "byteSize": len(serialized.encode("utf-8")),
            }
        )

    # Build deterministic lightweight discovery index (Stage 4 S4-D1)
    search_index_payload = build_search_index_payload(chunk_artifacts)
    search_index_serialized = _serialize_compact_json(search_index_payload)
    search_index_manifest_entry: dict[str, Any] = {
        "path": "search-index.json",
        "recipeCount": search_index_payload["recipeCount"],
        "sha256": _sha256_text(search_index_serialized),
        "byteSize": len(search_index_serialized.encode("utf-8")),
    }

    # Build deterministic compact ingredient-matching index (Stage 5 S5-D1)
    matching_index_payload = build_matching_index_payload(chunk_artifacts)
    matching_index_serialized = _serialize_compact_json(matching_index_payload)
    matching_index_manifest_entry: dict[str, Any] = {
        "path": "matching-index.json",
        "recipeCount": matching_index_payload["recipeCount"],
        "ingredientRowCount": matching_index_payload["ingredientRowCount"],
        "sha256": _sha256_text(matching_index_serialized),
        "byteSize": len(matching_index_serialized.encode("utf-8")),
    }

    # Validate and build deterministic curated multi-task pilot artifact (UX-D2)
    selected_by_id = {r["recipeId"]: r for r in selected_recipes}
    validated_curated_entries: list[dict[str, Any]] = []
    for recipe_id in sorted(curated_by_recipe_id):
        entry = curated_by_recipe_id[recipe_id]
        if recipe_id not in selected_by_id:
            raise RuntimeError(f"Curated recipe {recipe_id!r} is not in the selected catalogue!")
        actual_step_count = len(selected_by_id[recipe_id]["steps"])
        validate_curated_entry(entry, actual_step_count)
        validated_curated_entries.append(
            {
                "recipeId": entry["recipeId"],
                "recipeName": selected_by_id[recipe_id]["name"],
                "stepCount": actual_step_count,
                "curationStatus": "verified",
                "curationNotes": entry["curationNotes"],
                "tasks": entry["tasks"],
            }
        )

    curated_tasks_payload: dict[str, Any] = {
        "schemaVersion": CATALOGUE_SCHEMA_VERSION,
        "catalogueVersion": CATALOGUE_VERSION,
        "recipeCount": len(validated_curated_entries),
        "recipes": validated_curated_entries,
        "excludedCandidatesAudit": [dict(item) for item in EXCLUDED_CANDIDATES_AUDIT],
    }
    curated_tasks_serialized = _serialize_json(curated_tasks_payload)
    curated_tasks_manifest_entry: dict[str, Any] = {
        "path": "tasks/curated_tasks.json",
        "recipeCount": len(validated_curated_entries),
        "sha256": _sha256_text(curated_tasks_serialized),
        "byteSize": len(curated_tasks_serialized.encode("utf-8")),
    }

    action_only_recipe_total = sum(
        1
        for r in selected_recipes
        if len(r["tasks"]) == 1 and r["tasks"][0].get("stopwatchEligible") is False
    )

    # Deterministic content digest across all chunks + curated tasks + linked Part 2A reference files
    hash_inputs = (
        [f"{ch['path']}:{ch['sha256']}" for ch in chunk_manifest_entries]
        + [f"{curated_tasks_manifest_entry['path']}:{curated_tasks_manifest_entry['sha256']}"]
        + [
            f"{entry['path']}:{entry['sha256']}"
            for _k, entry in sorted(ref_bundle["referenceManifest"].items())
        ]
    )
    catalogue_content_sha256 = hashlib.sha256("\n".join(hash_inputs).encode("utf-8")).hexdigest()

    manifest: dict[str, Any] = {
        "schemaVersion": CATALOGUE_SCHEMA_VERSION,
        "catalogueVersion": CATALOGUE_VERSION,
        "catalogueContentSha256": catalogue_content_sha256,
        "provenance": {
            "sourceFile": provenance["relativePath"],
            "sourceCsvSha256": provenance["sha256"],
            "sourceCsvByteSize": provenance["byteSize"],
            "licence": provenance["license"]["name"],
            "attributionNote": provenance["license"]["attributionNote"],
        },
        "curationPolicy": {
            "sourceStatusRequired": "Approved",
            "ingredientMappingThreshold": "100_percent_mapped_zero_ambiguous",
            "preservesImmutable15FieldSourceLayer": True,
            "excludesNeedsReview": True,
            "excludesRejected": True,
            "excludesZeroMapped": True,
            "forcedTargetPadding": False,
            "preservesHindiTranslatedWhenQualified": True,
            "preservesDietLikeCourseWhenQualified": True,
            "keepsCourseAndDietSeparate": True,
            "optionalIngredientRule": "explicit_optional_or_explicit_garnish_only",
            "stepSplittingRule": "deterministic_lossless_sentence_segmentation_with_curated_multi_task_pilot",
            "durationExtractionRule": "deferred_on_segmented_prose_user_set_timers_only",
        },
        "counts": {
            "sourceTotal": len(records),
            "approvedPoolTotal": approved_pool_count,
            "needsReviewExcluded": needs_review_count,
            "rejectedExcluded": rejected_count,
            "approvedExcludedZeroMapped": len(zero_mapped_excluded),
            "approvedExcludedPartialOrAmbiguous": approved_excluded_partial_or_ambig,
            "selectedCatalogueTotal": total_selected,
            "curatedMultiTaskTotal": len(validated_curated_entries),
            "actionOnlyRecipeTotal": action_only_recipe_total,
            "chunkCount": len(chunk_manifest_entries),
            "chunkSize": CHUNK_SIZE,
        },
        "guardrails": {
            "dietaryFilteringEnabled": False,
            "canGuaranteeAllergySafety": False,
            "assumesStaplesAvailable": False,
            "supportsPublicRatings": False,
            "includesNutritionSection": False,
            "includesEquipmentFields": False,
        },
        "searchIndex": search_index_manifest_entry,
        "matchingIndex": matching_index_manifest_entry,
        "curatedTasks": curated_tasks_manifest_entry,
        "chunks": chunk_manifest_entries,
        "referenceData": ref_bundle["referenceManifest"],
    }

    report_markdown = _render_report(manifest, selected_recipes, zero_mapped_excluded)

    if write_outputs:
        recipes_dir = recipe_data_dir / "recipes"
        recipes_dir.mkdir(parents=True, exist_ok=True)
        expected_chunk_names = {Path(rel).name for rel in chunk_artifacts}
        for existing in recipes_dir.glob("recipes-*.json"):
            if existing.name not in expected_chunk_names:
                existing.unlink()

        for rel_path, payload in chunk_artifacts.items():
            out_path = recipe_data_dir / rel_path
            out_path.write_text(_serialize_json(payload), encoding="utf-8")

        tasks_dir = recipe_data_dir / "tasks"
        tasks_dir.mkdir(parents=True, exist_ok=True)
        curated_tasks_path = tasks_dir / "curated_tasks.json"
        curated_tasks_path.write_text(curated_tasks_serialized, encoding="utf-8")

        search_index_path = recipe_data_dir / "search-index.json"
        search_index_path.write_text(search_index_serialized, encoding="utf-8")

        matching_index_path = recipe_data_dir / "matching-index.json"
        matching_index_path.write_text(matching_index_serialized, encoding="utf-8")

        manifest_path = recipe_data_dir / "manifest.json"
        manifest_path.write_text(_serialize_json(manifest), encoding="utf-8")

        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(report_markdown, encoding="utf-8")

    # Verify raw CSV was never touched
    source_sha_after = compute_sha256(csv_path)
    if source_sha_after != source_sha_before:
        raise RuntimeError("Raw CSV SHA-256 changed during catalogue generation!")

    return {
        "manifest": manifest,
        "chunks": chunk_artifacts,
        "curatedTasks": curated_tasks_payload,
        "searchIndex": search_index_payload,
        "matchingIndex": matching_index_payload,
        "reportMarkdown": report_markdown,
        "zeroMappedExcluded": zero_mapped_excluded,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Generate Cooking Buddy Stage 2 Part 2B processed recipe catalogue."
    )
    parser.add_argument("--csv", type=Path, default=DEFAULT_RAW_CSV_PATH)
    parser.add_argument("--provenance", type=Path, default=DEFAULT_PROVENANCE_PATH)
    parser.add_argument("--recipe-data-dir", type=Path, default=DEFAULT_RECIPE_DATA_DIR)
    parser.add_argument("--report", type=Path, default=DEFAULT_REPORT_PATH)
    args = parser.parse_args(argv)

    result = build_catalogue_artifacts(
        csv_path=args.csv,
        provenance_path=args.provenance,
        recipe_data_dir=args.recipe_data_dir,
        report_path=args.report,
        write_outputs=True,
    )
    counts = result["manifest"]["counts"]
    print(
        json.dumps(
            {
                "catalogueVersion": result["manifest"]["catalogueVersion"],
                "catalogueContentSha256": result["manifest"]["catalogueContentSha256"],
                "counts": counts,
            },
            indent=2,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
