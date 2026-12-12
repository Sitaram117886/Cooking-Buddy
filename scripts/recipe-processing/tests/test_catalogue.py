"""Automated integrity, schema, guardrail, and determinism tests for Stage 2 Part 2B."""

from __future__ import annotations

import csv
import hashlib
import json
import sys
import unittest
from pathlib import Path

PROCESSING_DIR = Path(__file__).resolve().parents[1]
if str(PROCESSING_DIR) not in sys.path:
    sys.path.insert(0, str(PROCESSING_DIR))

from clean_data import (  # noqa: E402
    DEFAULT_PROVENANCE_PATH,
    DEFAULT_RAW_CSV_PATH,
    EXPECTED_HEADERS,
    SourceRecord,
    compute_sha256,
)
from curated_tasks_definitions import (  # noqa: E402
    CURATED_MULTI_TASK_RECIPES,
    validate_curated_entry,
)
from generate_catalogue import (  # noqa: E402
    CATALOGUE_VERSION,
    CHUNK_SIZE,
    DEFAULT_RECIPE_DATA_DIR,
    DEFAULT_REPORT_PATH,
    build_catalogue_artifacts,
    load_part_2a_reference_data,
)
from structure_recipes import (  # noqa: E402
    build_immutable_source_layer,
    compute_default_stopwatch_eligibility,
    detect_ingredient_role,
    extract_unambiguous_duration_seconds,
    parse_quantity_and_unit,
    segment_prose_losslessly,
    structure_instructions_and_tasks,
)


class TestStructureRecipesUnitRules(unittest.TestCase):
    def test_quantity_and_unit_parsing(self) -> None:
        qty, qmax, unit, unit_norm, qtype = parse_quantity_and_unit("1-1/2 cups Rice - soaked")
        self.assertEqual((qty, qmax, unit, unit_norm, qtype), (1.5, None, "cups", "cup", "exact"))

        qty, qmax, unit, unit_norm, qtype = parse_quantity_and_unit("2-1 / 2 cups water")
        self.assertEqual((qty, qmax, unit, unit_norm, qtype), (2.5, None, "cups", "cup", "exact"))

        qty, qmax, unit, unit_norm, qtype = parse_quantity_and_unit("1-2 tablespoons Ghee")
        self.assertEqual((qty, qmax, unit, unit_norm, qtype), (1, 2, "tablespoons", "tbsp", "range"))

        qty, qmax, unit, unit_norm, qtype = parse_quantity_and_unit("Salt - to taste")
        self.assertEqual((qty, qmax, unit, unit_norm, qtype), (None, None, None, None, "to_taste"))

        qty, qmax, unit, unit_norm, qtype = parse_quantity_and_unit("Sunflower Oil - as required")
        self.assertEqual(
            (qty, qmax, unit, unit_norm, qtype), (None, None, None, None, "as_required")
        )

        qty, qmax, unit, unit_norm, qtype = parse_quantity_and_unit("1 pinch Asafoetida (hing)")
        self.assertEqual(
            (qty, qmax, unit, unit_norm, qtype), (1, None, "pinch", "pinch", "approximate")
        )

        qty, qmax, unit, unit_norm, qtype = parse_quantity_and_unit("Curry leaves")
        self.assertEqual(
            (qty, qmax, unit, unit_norm, qtype), (None, None, None, None, "unspecified")
        )

    def test_locked_ingredient_role_rules(self) -> None:
        self.assertEqual(detect_ingredient_role("1 Onion - thinly sliced"), "essential")
        self.assertEqual(detect_ingredient_role("2 sprigs Coriander Leaves"), "essential")
        self.assertEqual(
            detect_ingredient_role("2 tablespoons Coriander Leaves - for garnish"), "optional"
        )
        self.assertEqual(
            detect_ingredient_role("1 tablespoon Mint Leaves - to garnish"), "optional"
        )
        self.assertEqual(
            detect_ingredient_role("1 teaspoon Red Chilli flakes (optional)"), "optional"
        )

    def test_step_splitting_and_task_separation_rules(self) -> None:
        # Unnumbered multi-sentence prose is losslessly segmented into readable steps under
        # one default sequential task, with durationSeconds deferred (UX-D2 + UX-D4).
        prose = (
            "Wash and soak the dal for 20 minutes. Pressure cook until soft. "
            "Heat oil and temper for 2 seconds, then serve hot."
        )
        steps, tasks, basis = structure_instructions_and_tasks(prose)
        self.assertEqual(basis, "deterministic_sentence_segmentation")
        self.assertEqual(len(steps), 3)
        self.assertEqual(len(tasks), 1)
        self.assertEqual(tasks[0]["stepId"], "step-1")
        self.assertEqual(tasks[0]["stepIds"], ["step-1", "step-2", "step-3"])
        self.assertEqual(tasks[0]["dependsOn"], [])
        self.assertTrue(tasks[0]["stopwatchEligible"])
        for step in steps:
            self.assertIsNone(step["durationSeconds"])
            self.assertEqual(step["durationSource"], "unspecified")

        # Lossless edge cases: abbreviations, decimals, ellipses, missing space after period,
        # NBSP normalization, short-fragment merge, and continuation ("But ...") merge.
        tricky = (
            "Use 1.5 tsp. of oil and 2 tbsp. ghee\u00a0in a pan.Heat well! "
            "Use cream if desired. But keep it light. Simmer gently... Then serve."
        )
        segs = segment_prose_losslessly(tricky)
        self.assertGreaterEqual(len(segs), 3)
        self.assertTrue(any("1.5 tsp. of oil and 2 tbsp. ghee" in s for s in segs))
        self.assertTrue(any("Use cream if desired. But keep it light." in s for s in segs))
        self.assertEqual(
            "".join("".join(segs).split()),
            "".join(tricky.replace("\u00a0", " ").split()),
        )

        # Explicit newline-separated steps produce sequential tasks and unambiguous per-step durations
        multiline = (
            "Heat oil and add cumin seeds.\n"
            "Simmer the gravy for 10 minutes.\n"
            "Cook on low heat for 5-6 minutes.\n"
            "Rest 5 minutes then boil 2 minutes."
        )
        steps, tasks, basis = structure_instructions_and_tasks(multiline)
        self.assertEqual(basis, "newline_boundaries")
        self.assertEqual(len(steps), 4)
        self.assertEqual(len(tasks), 4)
        self.assertEqual([t["dependsOn"] for t in tasks], [[], ["task-1"], ["task-2"], ["task-3"]])
        self.assertEqual(steps[0]["durationSource"], "unspecified")
        self.assertEqual(steps[1]["durationSeconds"], 600)
        self.assertEqual(steps[1]["durationSource"], "extracted")
        self.assertIsNone(steps[2]["durationSeconds"])
        self.assertEqual(steps[2]["durationSource"], "unspecified")
        self.assertIsNone(steps[3]["durationSeconds"])
        self.assertEqual(steps[3]["durationSource"], "unspecified")

        # Explicit sequential Step numbering
        numbered = "Step 1: Chop onions finely. Step 2: Bake for 25 minutes."
        steps, tasks, basis = structure_instructions_and_tasks(numbered)
        self.assertEqual(basis, "explicit_numbering")
        self.assertEqual(len(steps), 2)
        self.assertEqual(len(tasks), 2)
        self.assertEqual(tasks[1]["dependsOn"], ["task-1"])
        self.assertEqual(tasks[1]["durationSeconds"], 1500)
        self.assertEqual(tasks[1]["durationSource"], "extracted")

        # Action-only whole recipe classification (no cook time and no thermal/resting verbs)
        self.assertFalse(
            compute_default_stopwatch_eligibility(
                0, "Chop onions and mint leaves. Toss with lemon juice and salt and serve."
            )
        )
        self.assertTrue(
            compute_default_stopwatch_eligibility(
                0, "Soak almonds in warm water for 30 minutes, peel, and blend smooth."
            )
        )
        self.assertTrue(
            compute_default_stopwatch_eligibility(10, "Mix everything and serve.")
        )

        # Malformed curated task metadata falls back safely to 1 default sequential task
        bad_curated = {
            "recipeId": "cb-in-test",
            "tasks": [
                {
                    "taskId": "task-a",
                    "title": "A",
                    "order": 1,
                    "dependsOn": ["task-b"],
                    "stopwatchEligible": True,
                    "instructionIndices": [0],
                },
                {
                    "taskId": "task-b",
                    "title": "B",
                    "order": 2,
                    "dependsOn": ["task-a"],
                    "stopwatchEligible": True,
                    "instructionIndices": [1],
                },
            ],
        }
        with self.assertRaises(ValueError):
            validate_curated_entry(bad_curated, 2)
        steps_fb, tasks_fb, _basis_fb = structure_instructions_and_tasks(
            "Step one instruction here. Step two instruction here.",
            curated_entry=bad_curated,
        )
        self.assertEqual(len(steps_fb), 2)
        self.assertEqual(len(tasks_fb), 1)
        self.assertEqual(tasks_fb[0]["taskId"], "task-1")
        self.assertEqual(tasks_fb[0]["stepIds"], ["step-1", "step-2"])

    def test_build_immutable_source_layer_preserves_empty_and_raw_chars(self) -> None:
        raw_rec = SourceRecord(
            srno_raw="42",
            recipe_name="  Raw Name  ",
            translated_recipe_name="Raw Name",
            ingredients="",
            translated_ingredients="1 cup Water",
            prep_time_mins_raw="0",
            cook_time_mins_raw="10",
            total_time_mins_raw="10",
            servings_raw="2",
            cuisine="Gujarati Recipes\ufeff",
            course="Lunch",
            diet="Vegetarian",
            instructions="Line 1.\n",
            translated_instructions="Line 1.\n",
            url="https://example.com/r",
        )
        layer = build_immutable_source_layer(raw_rec)
        self.assertEqual(list(layer.keys()), list(EXPECTED_HEADERS))
        self.assertEqual(layer["Ingredients"], "")
        self.assertEqual(layer["RecipeName"], "  Raw Name  ")
        self.assertEqual(layer["Cuisine"], "Gujarati Recipes\ufeff")
        self.assertEqual(layer["TranslatedInstructions"], "Line 1.\n")
        self.assertTrue(all(isinstance(v, str) for v in layer.values()))

    def test_duration_extractor_rejects_approximate_and_ranges(self) -> None:
        self.assertEqual(extract_unambiguous_duration_seconds("Simmer for 15 minutes."), (900, "extracted"))
        self.assertEqual(extract_unambiguous_duration_seconds("Cook for about 15 minutes."), (None, "unspecified"))
        self.assertEqual(extract_unambiguous_duration_seconds("Cook for 10 to 15 minutes."), (None, "unspecified"))
        self.assertEqual(extract_unambiguous_duration_seconds("Soak for 2 hours."), (7200, "extracted"))


class TestGeneratedCatalogueArtifacts(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.run_a = build_catalogue_artifacts(write_outputs=False)
        cls.run_b = build_catalogue_artifacts(write_outputs=False)
        cls.ref_bundle = load_part_2a_reference_data(DEFAULT_RECIPE_DATA_DIR)

    def test_cross_run_and_on_disk_byte_determinism(self) -> None:
        self.assertEqual(self.run_a["manifest"], self.run_b["manifest"])
        self.assertEqual(self.run_a["chunks"], self.run_b["chunks"])
        self.assertEqual(self.run_a["curatedTasks"], self.run_b["curatedTasks"])
        self.assertEqual(self.run_a["searchIndex"], self.run_b["searchIndex"])
        self.assertEqual(self.run_a["matchingIndex"], self.run_b["matchingIndex"])
        self.assertEqual(self.run_a["reportMarkdown"], self.run_b["reportMarkdown"])

        disk_manifest = json.loads(
            (DEFAULT_RECIPE_DATA_DIR / "manifest.json").read_text(encoding="utf-8")
        )
        self.assertEqual(disk_manifest, self.run_a["manifest"])
        self.assertEqual(disk_manifest["catalogueVersion"], CATALOGUE_VERSION)

        disk_curated_tasks = json.loads(
            (DEFAULT_RECIPE_DATA_DIR / "tasks" / "curated_tasks.json").read_text(encoding="utf-8")
        )
        self.assertEqual(disk_curated_tasks, self.run_a["curatedTasks"])

        disk_search_index = json.loads(
            (DEFAULT_RECIPE_DATA_DIR / "search-index.json").read_text(encoding="utf-8")
        )
        self.assertEqual(disk_search_index, self.run_a["searchIndex"])

        disk_matching_index = json.loads(
            (DEFAULT_RECIPE_DATA_DIR / "matching-index.json").read_text(encoding="utf-8")
        )
        self.assertEqual(disk_matching_index, self.run_a["matchingIndex"])

        disk_report = DEFAULT_REPORT_PATH.read_text(encoding="utf-8")
        self.assertEqual(disk_report, self.run_a["reportMarkdown"])

        for rel_path, expected_chunk in self.run_a["chunks"].items():
            disk_path = DEFAULT_RECIPE_DATA_DIR / rel_path
            self.assertTrue(disk_path.exists(), f"Missing chunk file: {disk_path}")
            on_disk = json.loads(disk_path.read_text(encoding="utf-8"))
            self.assertEqual(on_disk, expected_chunk, f"On-disk drift in {rel_path}")

    def test_curation_counts_chunking_and_exclusions(self) -> None:
        manifest = self.run_a["manifest"]
        counts = manifest["counts"]

        self.assertEqual(counts["sourceTotal"], 6871)
        self.assertEqual(counts["approvedPoolTotal"], 5705)
        self.assertEqual(counts["needsReviewExcluded"], 511)
        self.assertEqual(counts["rejectedExcluded"], 655)
        self.assertEqual(counts["approvedExcludedZeroMapped"], 5)
        self.assertEqual(counts["approvedExcludedPartialOrAmbiguous"], 3106)
        self.assertEqual(counts["selectedCatalogueTotal"], 2594)
        self.assertEqual(counts["curatedMultiTaskTotal"], len(CURATED_MULTI_TASK_RECIPES))
        self.assertEqual(counts["curatedMultiTaskTotal"], 19)
        self.assertEqual(counts["actionOnlyRecipeTotal"], 50)
        self.assertEqual(counts["chunkSize"], CHUNK_SIZE)
        self.assertEqual(counts["chunkCount"], 11)

        # Verify exact chunk distribution: 10 x 250 and 1 x 94
        chunk_counts = [c["recipeCount"] for c in manifest["chunks"]]
        self.assertEqual(chunk_counts, [250] * 10 + [94])

        # Verify zero-mapped records are excluded
        all_recipe_ids = {
            r["recipeId"]
            for chunk in self.run_a["chunks"].values()
            for r in chunk["recipes"]
        }
        self.assertEqual(len(all_recipe_ids), 2594)
        for excluded_id in (
            "cb-in-00118",
            "cb-in-02741",
            "cb-in-04472",
            "cb-in-05368",
            "cb-in-05658",
        ):
            self.assertNotIn(excluded_id, all_recipe_ids)

    def test_manifest_checksums_match_on_disk_files(self) -> None:
        manifest = self.run_a["manifest"]

        search_idx_entry = manifest["searchIndex"]
        search_idx_path = DEFAULT_RECIPE_DATA_DIR / search_idx_entry["path"]
        search_idx_bytes = search_idx_path.read_bytes()
        self.assertEqual(search_idx_entry["recipeCount"], 2594)
        self.assertEqual(len(search_idx_bytes), search_idx_entry["byteSize"])
        self.assertEqual(hashlib.sha256(search_idx_bytes).hexdigest(), search_idx_entry["sha256"])

        matching_idx_entry = manifest["matchingIndex"]
        matching_idx_path = DEFAULT_RECIPE_DATA_DIR / matching_idx_entry["path"]
        matching_idx_bytes = matching_idx_path.read_bytes()
        self.assertEqual(matching_idx_entry["recipeCount"], 2594)
        self.assertEqual(matching_idx_entry["ingredientRowCount"], 28924)
        self.assertEqual(len(matching_idx_bytes), matching_idx_entry["byteSize"])
        self.assertEqual(
            hashlib.sha256(matching_idx_bytes).hexdigest(), matching_idx_entry["sha256"]
        )

        curated_entry = manifest["curatedTasks"]
        curated_path = DEFAULT_RECIPE_DATA_DIR / curated_entry["path"]
        curated_bytes = curated_path.read_bytes()
        self.assertEqual(curated_entry["recipeCount"], 19)
        self.assertEqual(len(curated_bytes), curated_entry["byteSize"])
        self.assertEqual(hashlib.sha256(curated_bytes).hexdigest(), curated_entry["sha256"])

        for ch in manifest["chunks"]:
            disk_path = DEFAULT_RECIPE_DATA_DIR / ch["path"]
            raw_bytes = disk_path.read_bytes()
            self.assertEqual(len(raw_bytes), ch["byteSize"])
            self.assertEqual(hashlib.sha256(raw_bytes).hexdigest(), ch["sha256"])

        for _key, ref_entry in manifest["referenceData"].items():
            disk_path = DEFAULT_RECIPE_DATA_DIR / ref_entry["path"]
            raw_bytes = disk_path.read_bytes()
            self.assertEqual(len(raw_bytes), ref_entry["byteSize"])
            self.assertEqual(hashlib.sha256(raw_bytes).hexdigest(), ref_entry["sha256"])

    def test_search_index_matches_all_2594_chunk_recipes(self) -> None:
        search_index = self.run_a["searchIndex"]
        self.assertEqual(search_index["recipeCount"], 2594)
        self.assertEqual(len(search_index["recipes"]), 2594)

        by_id = {r["recipeId"]: r for r in search_index["recipes"]}
        self.assertEqual(len(by_id), 2594)

        for chunk in self.run_a["chunks"].values():
            chunk_id = chunk["chunkId"]
            for r in chunk["recipes"]:
                entry = by_id[r["recipeId"]]
                self.assertEqual(entry["chunkId"], chunk_id)
                self.assertEqual(entry["name"], r["name"])
                self.assertEqual(entry["cuisineGroup"], r["cuisine"]["topLevelGroup"])
                self.assertEqual(entry["cuisineDisplay"], r["cuisine"]["displayLabel"])
                self.assertEqual(entry["courseDisplay"], r["course"]["displayLabel"])
                self.assertEqual(entry["isDietLikeCourse"], r["course"]["isDietLikeSourceLabel"])
                self.assertEqual(entry["totalTimeMins"], r["totalTimeMins"])
                self.assertEqual(entry["difficulty"], r["difficulty"])
                self.assertEqual(entry["quickEasyBucket"], r["quickEasyBucket"])
                self.assertEqual(entry["placeholderKey"], r["image"]["placeholderKey"])
                self.assertEqual(entry["verifiedAllergenIds"], r["allergenInfo"]["verifiedAllergenIds"])
                self.assertEqual(
                    entry["needsReviewAllergenIds"], r["allergenInfo"]["needsReviewAllergenIds"]
                )
                self.assertEqual(
                    entry["hasUnresolvedOrAmbiguousIngredients"],
                    r["allergenInfo"]["hasUnresolvedOrAmbiguousIngredients"],
                )

    def test_matching_index_preserves_all_28924_rows_roles_and_duplicates(self) -> None:
        matching_index = self.run_a["matchingIndex"]
        self.assertEqual(matching_index["recipeCount"], 2594)
        self.assertEqual(matching_index["ingredientRowCount"], 28924)
        self.assertEqual(len(matching_index["recipes"]), 2594)
        self.assertEqual(
            matching_index["tupleFields"],
            [
                "ingredientId",
                "role",
                "quantity",
                "quantityMax",
                "unit",
                "unitNormalized",
                "quantityType",
            ],
        )

        by_id = {r["recipeId"]: r["ingredients"] for r in matching_index["recipes"]}
        self.assertEqual(len(by_id), 2594)

        total_rows = 0
        optional_rows = 0
        essential_rows = 0
        recipes_with_duplicates = 0
        dict_by_id = self.ref_bundle["dictionaryById"]

        for chunk in self.run_a["chunks"].values():
            for r in chunk["recipes"]:
                expected_tuples = [
                    [
                        ing["ingredientId"],
                        ing["role"],
                        ing["quantity"],
                        ing["quantityMax"],
                        ing["unit"],
                        ing["unitNormalized"],
                        ing["quantityType"],
                    ]
                    for ing in r["ingredients"]
                ]
                actual_tuples = by_id[r["recipeId"]]
                self.assertEqual(actual_tuples, expected_tuples)
                total_rows += len(actual_tuples)

                seen_ids: set[str] = set()
                has_dup = False
                for row in actual_tuples:
                    self.assertIn(row[0], dict_by_id)
                    if row[0] in seen_ids:
                        has_dup = True
                    seen_ids.add(row[0])
                    if row[1] == "optional":
                        optional_rows += 1
                    else:
                        self.assertEqual(row[1], "essential")
                        essential_rows += 1
                if has_dup:
                    recipes_with_duplicates += 1

        self.assertEqual(total_rows, 28924)
        self.assertEqual(essential_rows, 28606)
        self.assertEqual(optional_rows, 318)
        self.assertEqual(recipes_with_duplicates, 677)

    def test_referential_integrity_guardrails_and_traceability(self) -> None:
        dict_by_id = self.ref_bundle["dictionaryById"]
        valid_allergens = {
            a["allergenId"] for a in self.ref_bundle["loaded"]["allergens"]["allergens"]
        }
        valid_cuisines = {
            c["rawLabel"] for c in self.ref_bundle["loaded"]["cuisines"]["rawCuisineMappings"]
        }
        valid_courses = {
            c["rawLabel"] for c in self.ref_bundle["loaded"]["courses"]["courses"]
        }
        coconut_ids = {
            "ing-coconut-fresh",
            "ing-coconut-dry",
            "ing-coconut-milk",
            "ing-coconut-oil",
        }
        tree_nut_ingredient_ids = {
            m["ingredientId"]
            for m in self.ref_bundle["loaded"]["ingredientAllergenMappings"]["mappings"]
            if m["allergenId"] == "alg-tree-nuts"
        }

        seen_ids: set[str] = set()
        seen_srnos: set[int] = set()
        hindi_preserved = 0
        diet_like_course_preserved = 0
        forbidden_top_keys = {"nutrition", "equipment", "publicRating", "popularity"}

        for chunk in self.run_a["chunks"].values():
            ids_in_chunk = [r["recipeId"] for r in chunk["recipes"]]
            self.assertEqual(ids_in_chunk, sorted(ids_in_chunk))
            self.assertEqual(ids_in_chunk[0], chunk["firstRecipeId"])
            self.assertEqual(ids_in_chunk[-1], chunk["lastRecipeId"])

            for r in chunk["recipes"]:
                self.assertNotIn(r["recipeId"], seen_ids)
                seen_ids.add(r["recipeId"])
                srno = r["sourceTraceability"]["sourceSrno"]
                self.assertNotIn(srno, seen_srnos)
                seen_srnos.add(srno)

                # Guardrails & forbidden fields
                self.assertEqual(set(r.keys()) & forbidden_top_keys, set())
                self.assertIsNone(r["description"])
                self.assertEqual(r["image"]["type"], "placeholder")
                self.assertFalse(r["image"]["sourceImageAvailable"])
                self.assertFalse(r["dietProvenance"]["dietaryFilteringEnabled"])
                self.assertFalse(r["dietProvenance"]["isVerifiedClaim"])
                self.assertEqual(r["sourceTraceability"]["qualificationStatus"], "Approved")

                if r["sourceTraceability"]["sourceOrigin"] == "hindi_translated":
                    hindi_preserved += 1
                if r["course"]["isDietLikeSourceLabel"]:
                    diet_like_course_preserved += 1

                # Referential links
                self.assertIn(r["cuisine"]["rawLabel"], valid_cuisines)
                self.assertIn(r["course"]["rawLabel"], valid_courses)
                self.assertIn(r["difficulty"], ("Easy", "Medium", "Hard"))
                self.assertGreater(r["totalTimeMins"], 0)
                self.assertGreater(r["servings"], 0)
                self.assertLessEqual(r["servings"], 20)

                # Ingredients: 100% mapped, valid IDs & categories
                self.assertGreater(len(r["ingredients"]), 0)
                ing_ids_in_recipe: set[str] = set()
                for ing in r["ingredients"]:
                    self.assertEqual(ing["resolutionStatus"], "mapped")
                    self.assertIn(ing["ingredientId"], dict_by_id)
                    self.assertEqual(
                        ing["categoryId"], dict_by_id[ing["ingredientId"]]["categoryId"]
                    )
                    self.assertIn(ing["role"], ("essential", "optional"))
                    ing_ids_in_recipe.add(ing["ingredientId"])

                # Allergen safety guardrails
                ainfo = r["allergenInfo"]
                self.assertFalse(ainfo["canGuaranteeAllergySafety"])
                self.assertFalse(ainfo["hasUnresolvedOrAmbiguousIngredients"])
                verified_set = set(ainfo["verifiedAllergenIds"])
                needs_review_set = set(ainfo["needsReviewAllergenIds"])
                self.assertTrue(verified_set.issubset(valid_allergens))
                self.assertTrue(needs_review_set.issubset(valid_allergens))
                self.assertEqual(verified_set & needs_review_set, set())

                # Coconut must never trigger alg-tree-nuts when no tree-nut ingredient is present
                if (ing_ids_in_recipe & coconut_ids) and not (
                    ing_ids_in_recipe & tree_nut_ingredient_ids
                ):
                    self.assertNotIn("alg-tree-nuts", verified_set)
                    self.assertNotIn("alg-tree-nuts", needs_review_set)

                # Steps and tasks are separate, lossless, and consistent (UX-D2, UX-D4)
                self.assertGreater(len(r["steps"]), 0)
                self.assertGreater(len(r["tasks"]), 0)
                step_ids = [s["stepId"] for s in r["steps"]]
                self.assertEqual(step_ids, [f"step-{idx}" for idx in range(1, len(r["steps"]) + 1)])

                # Lossless non-whitespace character preservation across all 2,594 recipes
                raw_compact = "".join(
                    r["source"]["TranslatedInstructions"].replace("\u00a0", " ").split()
                )
                seg_compact = "".join(
                    "".join(s["text"] for s in r["steps"]).replace("\u00a0", " ").split()
                )
                self.assertEqual(seg_compact, raw_compact, f"Lossy segmentation in {r['recipeId']}")

                # Zero exposed sentence-level countdown durations (UX-D4)
                for step in r["steps"]:
                    self.assertIsNone(step["durationSeconds"])
                    self.assertEqual(step["durationSource"], "unspecified")

                task_ids = [t["taskId"] for t in r["tasks"]]
                self.assertEqual(len(set(task_ids)), len(task_ids))
                covered_step_ids: list[str] = []
                for task in r["tasks"]:
                    self.assertIsNone(task["durationSeconds"])
                    self.assertEqual(task["durationSource"], "unspecified")
                    self.assertIsInstance(task["title"], str)
                    self.assertTrue(task["title"].strip())
                    self.assertIsInstance(task["stopwatchEligible"], bool)
                    self.assertGreater(len(task["stepIds"]), 0)
                    self.assertEqual(task["stepId"], task["stepIds"][0])
                    covered_step_ids.extend(task["stepIds"])
                    for dep in task["dependsOn"]:
                        self.assertIn(dep, task_ids)
                        self.assertNotEqual(dep, task["taskId"])

                self.assertEqual(sorted(covered_step_ids), sorted(step_ids))
                self.assertEqual(len(covered_step_ids), len(step_ids))

        # Confirmed preserved subsets meeting the exact same 100%-mapped criteria
        self.assertEqual(hindi_preserved, 14)
        self.assertEqual(diet_like_course_preserved, 15)

    def test_all_2594_recipes_preserve_15_csv_source_fields_verbatim(self) -> None:
        with DEFAULT_RAW_CSV_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
            reader = csv.DictReader(handle)
            self.assertEqual(tuple(reader.fieldnames or ()), EXPECTED_HEADERS)
            raw_rows_by_srno = {int(row["Srno"]): row for row in reader}

        expected_traceability_keys = {
            "sourceSrno",
            "sourceUrl",
            "sourceOrigin",
            "qualificationStatus",
            "auditFlags",
            "duplicateCanonicalForSrnos",
        }
        removed_traceability_keys = {
            "rawRecipeName",
            "rawTranslatedRecipeName",
            "rawIngredients",
            "rawTranslatedIngredients",
        }
        required_derived_keys = {
            "name",
            "prepTimeMins",
            "cookTimeMins",
            "totalTimeMins",
            "servings",
            "difficulty",
            "cuisine",
            "course",
            "dietProvenance",
            "ingredients",
            "allergenInfo",
            "steps",
            "tasks",
        }

        checked_count = 0
        gujarati_bom_checked = 0
        for chunk in self.run_a["chunks"].values():
            for r in chunk["recipes"]:
                checked_count += 1
                self.assertIn("source", r)
                source_obj = r["source"]

                # Exact 15 CSV headers in exact order, no missing or extra keys
                self.assertEqual(list(source_obj.keys()), list(EXPECTED_HEADERS))

                srno = r["sourceTraceability"]["sourceSrno"]
                self.assertIn(srno, raw_rows_by_srno)
                csv_row = raw_rows_by_srno[srno]

                # Character-for-character equality and strict str type on every CSV field
                for header in EXPECTED_HEADERS:
                    val = source_obj[header]
                    self.assertIsInstance(val, str, f"Non-string source.{header} in {r['recipeId']}")
                    expected_val = csv_row[header] if csv_row[header] is not None else ""
                    self.assertEqual(
                        val,
                        expected_val,
                        f"Source drift in {r['recipeId']} field {header!r}",
                    )

                # Derived layer remains separate and does not overwrite source values
                for derived_key in required_derived_keys:
                    self.assertIn(derived_key, r)
                if source_obj["Cuisine"] == "Gujarati Recipes\ufeff":
                    gujarati_bom_checked += 1
                    self.assertEqual(r["cuisine"]["displayLabel"], "Gujarati Recipes")
                    self.assertEqual(source_obj["Cuisine"], "Gujarati Recipes\ufeff")

                # Removed redundant raw-text copies must not be present
                self.assertNotIn("instructions", r)
                trace_keys = set(r["sourceTraceability"].keys())
                self.assertEqual(trace_keys, expected_traceability_keys)
                self.assertEqual(trace_keys & removed_traceability_keys, set())

        self.assertEqual(checked_count, 2594)
        self.assertEqual(gujarati_bom_checked, 60)

    def test_raw_source_csv_checksum_unchanged(self) -> None:
        provenance = json.loads(DEFAULT_PROVENANCE_PATH.read_text(encoding="utf-8"))
        self.assertEqual(compute_sha256(DEFAULT_RAW_CSV_PATH), provenance["sha256"])


if __name__ == "__main__":
    unittest.main()
