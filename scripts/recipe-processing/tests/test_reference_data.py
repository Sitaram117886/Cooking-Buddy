"""Automated integrity, uniqueness, relationship, normalization, and determinism tests for Part 2A."""

from __future__ import annotations

import json
import sys
import unittest
from pathlib import Path

PROCESSING_DIR = Path(__file__).resolve().parents[1]
if str(PROCESSING_DIR) not in sys.path:
    sys.path.insert(0, str(PROCESSING_DIR))

from build_reference_data import (  # noqa: E402
    DEFAULT_RECIPE_DATA_DIR,
    build_alias_lookup,
    build_reference_artifacts,
    validate_reference_definitions,
)
from clean_data import (  # noqa: E402
    DEFAULT_PROVENANCE_PATH,
    DEFAULT_RAW_CSV_PATH,
    compute_sha256,
)


class TestReferenceDefinitionsAndNormalization(unittest.TestCase):
    def test_internal_definition_integrity_and_zero_collisions(self) -> None:
        validate_reference_definitions()
        alias_map, ambiguous_map = build_alias_lookup()
        self.assertGreaterEqual(len(alias_map), 1000)
        self.assertEqual(len(ambiguous_map), 15)
        self.assertEqual(set(alias_map.keys()) & set(ambiguous_map.keys()), set())

        # Option 1 alias, ambiguous terms, and kept-unresolved brand/alternative phrases
        self.assertEqual(alias_map["lemon grass"]["ingredientId"], "ing-lemongrass")
        self.assertEqual(alias_map["sabudana"]["ingredientId"], "ing-sabudana")
        self.assertEqual(alias_map["phool makhana"]["ingredientId"], "ing-makhana")
        self.assertEqual(alias_map["tahini"]["ingredientId"], "ing-tahini")
        self.assertEqual(alias_map["fish sauce"]["ingredientId"], "ing-fish-sauce")
        self.assertIn("red yellow or green bell pepper", ambiguous_map)
        self.assertIn("mixed dry fruits", ambiguous_map)
        for unresolved_phrase in (
            "rolled oats or instant oats",
            "britannia cheese block",
            "nutralite classic spread",
            "nutralite garlic & oregano spread",
        ):
            self.assertNotIn(unresolved_phrase, alias_map)
            self.assertNotIn(unresolved_phrase, ambiguous_map)

    def test_blueprint_required_aliases_and_distinct_identities(self) -> None:
        alias_map, ambiguous_map = build_alias_lookup()

        # Blueprint §5.3 & §7.1 required alias examples
        self.assertEqual(alias_map["aloo"]["ingredientId"], "ing-potato")
        self.assertEqual(alias_map["potato"]["ingredientId"], "ing-potato")
        self.assertEqual(alias_map["shimla mirch"]["ingredientId"], "ing-capsicum-green")
        self.assertEqual(alias_map["capsicum"]["ingredientId"], "ing-capsicum-green")
        self.assertEqual(alias_map["baingan"]["ingredientId"], "ing-eggplant")
        self.assertEqual(alias_map["eggplant"]["ingredientId"], "ing-eggplant")
        self.assertEqual(alias_map["bhindi"]["ingredientId"], "ing-okra")
        self.assertEqual(alias_map["okra"]["ingredientId"], "ing-okra")
        self.assertEqual(alias_map["dahi"]["ingredientId"], "ing-curd")
        self.assertEqual(alias_map["curd"]["ingredientId"], "ing-curd")
        self.assertEqual(alias_map["yogurt"]["ingredientId"], "ing-curd")

        # Distinct identities preserved (never merged)
        self.assertNotEqual(
            alias_map["coriander leaves"]["ingredientId"],
            alias_map["coriander seeds"]["ingredientId"],
        )
        self.assertNotEqual(
            alias_map["coriander seeds"]["ingredientId"],
            alias_map["coriander powder"]["ingredientId"],
        )
        self.assertNotEqual(
            alias_map["fresh ginger"]["ingredientId"],
            alias_map["ginger powder"]["ingredientId"],
        )
        self.assertNotEqual(
            alias_map["green chilli"]["ingredientId"],
            alias_map["dry red chilli"]["ingredientId"],
        )
        self.assertNotEqual(
            alias_map["peanuts"]["ingredientId"],
            alias_map["almonds"]["ingredientId"],
        )
        self.assertNotEqual(
            alias_map["drumstick leaves"]["ingredientId"],
            alias_map["drumstick"]["ingredientId"],
        )
        self.assertNotEqual(
            alias_map["egg yolks"]["ingredientId"],
            alias_map["egg whites"]["ingredientId"],
        )
        self.assertNotEqual(
            alias_map["egg yolks"]["ingredientId"],
            alias_map["egg"]["ingredientId"],
        )

        # Bare ambiguous coriander / dhaniya and lal mirch must be flagged rather than guessed
        for bare in ("coriander", "dhaniya", "dhania", "lal mirch"):
            self.assertIn(bare, ambiguous_map)
            self.assertNotIn(bare, alias_map)

        # S5-D6 US spelling variants for fresh red chilli and lal mirch candidates
        self.assertEqual(alias_map["red chili"]["ingredientId"], "ing-red-chilli-fresh")
        self.assertEqual(alias_map["red chilies"]["ingredientId"], "ing-red-chilli-fresh")
        self.assertEqual(
            ambiguous_map["lal mirch"]["candidateIngredientIds"],
            ["ing-red-chilli-fresh", "ing-red-chilli-dry", "ing-red-chilli-powder"],
        )


class TestGeneratedReferenceArtifacts(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.run_a = build_reference_artifacts(write_outputs=False)
        cls.run_b = build_reference_artifacts(write_outputs=False)

    def test_cross_run_and_on_disk_determinism(self) -> None:
        self.assertEqual(self.run_a["artifacts"], self.run_b["artifacts"])
        self.assertEqual(self.run_a["reportMarkdown"], self.run_b["reportMarkdown"])

        for rel_path, expected_payload in self.run_a["artifacts"].items():
            disk_path = DEFAULT_RECIPE_DATA_DIR / rel_path
            self.assertTrue(disk_path.exists(), f"Missing generated file: {disk_path}")
            on_disk = json.loads(disk_path.read_text(encoding="utf-8"))
            self.assertEqual(on_disk, expected_payload, f"On-disk drift in {rel_path}")

    def test_part_2a_generator_does_not_emit_part_2b_catalogue_files(self) -> None:
        artifact_keys = set(self.run_a["artifacts"].keys())
        self.assertNotIn("manifest.json", artifact_keys)
        self.assertFalse(any(key.startswith("recipes/") for key in artifact_keys))

    def test_allergen_catalogue_and_mappings_rules(self) -> None:
        allergens_data = self.run_a["artifacts"]["allergens/allergens.json"]
        mappings_data = self.run_a["artifacts"]["allergens/ingredient_allergen_mappings.json"]
        dict_data = self.run_a["artifacts"]["ingredients/dictionary.json"]

        self.assertIn("cannot guarantee allergy safety", allergens_data["safetyDisclaimer"].lower())
        self.assertIn("cross-contamination", allergens_data["safetyDisclaimer"].lower())

        allergens_by_id = {a["allergenId"]: a for a in allergens_data["allergens"]}
        self.assertEqual(len(allergens_by_id), 13)
        self.assertIn("alg-peanuts", allergens_by_id)
        self.assertIn("alg-tree-nuts", allergens_by_id)
        self.assertIn("alg-tree-nuts", allergens_by_id["alg-peanuts"]["distinctFrom"])
        self.assertIn("alg-peanuts", allergens_by_id["alg-tree-nuts"]["distinctFrom"])

        # Runtime interpretation guardrails must preserve verified vs needs_review vs unverified
        rules = mappings_data["runtimeInterpretationRules"]
        self.assertIn("verified", rules)
        self.assertIn("needs_review", rules)
        self.assertIn("unverified", rules)
        self.assertIn("absentMapping", rules)
        self.assertIn("must not be interpreted as a verified safety guarantee", rules["needs_review"].lower())

        # Unresolved coconut policy note must be documented without mapping coconut as a tree nut
        coconut_notes = [
            n
            for n in mappings_data["unresolvedAllergenPolicyNotes"]
            if n["topic"] == "coconut_allergen_classification"
        ]
        self.assertEqual(len(coconut_notes), 1)

        ingredient_ids = {i["ingredientId"] for i in dict_data["ingredients"]}
        self.assertEqual(len(ingredient_ids), 266)
        categories_by_id = {c["categoryId"]: c for c in dict_data["categories"]}
        self.assertEqual(len(categories_by_id), 14)
        used_categories: set[str] = set()
        for ing in dict_data["ingredients"]:
            self.assertIsInstance(ing["categoryId"], str)
            self.assertIn(ing["categoryId"], categories_by_id)
            used_categories.add(ing["categoryId"])
        self.assertEqual(used_categories, set(categories_by_id.keys()))

        pairs: set[tuple[str, str]] = set()
        status_counts = {"verified": 0, "needs_review": 0, "unverified": 0}
        for m in mappings_data["mappings"]:
            self.assertIn(m["ingredientId"], ingredient_ids)
            self.assertIn(m["allergenId"], allergens_by_id)
            self.assertIn(m["verificationStatus"], ("verified", "needs_review", "unverified"))
            status_counts[m["verificationStatus"]] += 1
            self.assertTrue(m["evidenceNote"].strip())
            pair = (m["ingredientId"], m["allergenId"])
            self.assertNotIn(pair, pairs)
            pairs.add(pair)

        self.assertEqual(len(pairs), 67)
        self.assertEqual(status_counts["verified"], 51)
        self.assertEqual(status_counts["needs_review"], 16)
        self.assertEqual(status_counts["unverified"], 0)

        # Verify all 13 explicitly approved Option 1 allergen mappings and their exact statuses
        status_by_pair = {
            (m["ingredientId"], m["allergenId"]): m["verificationStatus"]
            for m in mappings_data["mappings"]
        }
        expected_option1_mappings = {
            ("ing-egg-yolk", "alg-eggs"): "verified",
            ("ing-egg-white", "alg-eggs"): "verified",
            ("ing-tahini", "alg-sesame"): "verified",
            ("ing-ricotta-cheese", "alg-dairy"): "verified",
            ("ing-fish-sauce", "alg-fish"): "verified",
            ("ing-burger-buns", "alg-gluten"): "verified",
            ("ing-hakka-noodles", "alg-gluten"): "verified",
            ("ing-burger-buns", "alg-sesame"): "needs_review",
            ("ing-hakka-noodles", "alg-eggs"): "needs_review",
            ("ing-oats-flour", "alg-gluten"): "needs_review",
            ("ing-vermicelli", "alg-gluten"): "needs_review",
            ("ing-chicken-stock", "alg-celery"): "needs_review",
            ("ing-dried-figs", "alg-sulfites"): "needs_review",
        }
        for pair, expected_status in expected_option1_mappings.items():
            self.assertEqual(status_by_pair.get(pair), expected_status)

        self.assertIn(("ing-peanut", "alg-peanuts"), pairs)
        self.assertNotIn(("ing-peanut", "alg-tree-nuts"), pairs)
        self.assertIn(("ing-almond", "alg-tree-nuts"), pairs)
        self.assertNotIn(("ing-almond", "alg-peanuts"), pairs)

        # All 4 distinct coconut ingredients exist, and none are mapped to alg-tree-nuts
        for coconut_id in (
            "ing-coconut-fresh",
            "ing-coconut-dry",
            "ing-coconut-milk",
            "ing-coconut-oil",
        ):
            self.assertIn(coconut_id, ingredient_ids)
            self.assertNotIn((coconut_id, "alg-tree-nuts"), pairs)

    def test_metadata_cuisines_courses_and_d07_diet_policy(self) -> None:
        cuisines = self.run_a["artifacts"]["metadata/cuisines.json"]
        courses = self.run_a["artifacts"]["metadata/courses.json"]
        diet = self.run_a["artifacts"]["metadata/diet_provenance.json"]
        substitutions = self.run_a["artifacts"]["ingredients/substitutions.json"]
        dictionary = self.run_a["artifacts"]["ingredients/dictionary.json"]

        self.assertFalse(dictionary["assumesStaplesAvailable"])
        self.assertEqual(substitutions["approvedSubstitutions"], [])

        # Cuisines: all 82 preserved, Gujarati BOM preserved raw and stripped in display
        self.assertEqual(len(cuisines["rawCuisineMappings"]), 82)
        self.assertEqual(sum(c["sourceRowCount"] for c in cuisines["rawCuisineMappings"]), 6871)
        self.assertEqual(
            sum(c["approvedPoolRowCount"] for c in cuisines["rawCuisineMappings"]), 5705
        )
        guj = next(
            c for c in cuisines["rawCuisineMappings"] if c["rawLabel"] == "Gujarati Recipes\ufeff"
        )
        self.assertEqual(guj["normalizedDisplay"], "Gujarati Recipes")
        self.assertEqual(guj["topLevelGroup"], "Indian")

        # Courses: 20 raw labels, 7 diet-like flagged, sums to 6,871
        self.assertEqual(len(courses["courses"]), 20)
        self.assertEqual(sum(c["sourceRowCount"] for c in courses["courses"]), 6871)
        self.assertEqual(sum(1 for c in courses["courses"] if c["isDietLikeSourceLabel"]), 7)

        # Diet provenance: D07 disabled, 10 raw labels summing to 6,871
        self.assertFalse(diet["dietaryFilteringEnabled"])
        self.assertTrue(diet["unverifiedSourceMetadata"])
        self.assertEqual(len(diet["rawDietLabels"]), 10)
        self.assertEqual(sum(d["sourceRowCount"] for d in diet["rawDietLabels"]), 6871)

    def test_source_csv_remains_byte_identical(self) -> None:
        provenance = json.loads(DEFAULT_PROVENANCE_PATH.read_text(encoding="utf-8"))
        self.assertEqual(compute_sha256(DEFAULT_RAW_CSV_PATH), provenance["sha256"])


if __name__ == "__main__":
    unittest.main()
