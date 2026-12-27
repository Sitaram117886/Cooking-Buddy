"""Automated unit, rule, and determinism tests for Stage 2 Part 1 pipeline."""

from __future__ import annotations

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
    build_stable_recipe_id,
    compute_sha256,
    derive_difficulty,
    derive_quick_easy_bucket,
    normalize_record,
)
from cuisine_mapping import (  # noqa: E402
    AMBIGUOUS_CUISINES,
    APPROVED_CUISINE_MAPPING,
    COURSE_LIKE_CUISINES,
    map_cuisine,
)
from qualify_recipes import qualify_dataset, run_pipeline  # noqa: E402


def make_row(**overrides: str) -> dict[str, str]:
    base = {
        "Srno": "101",
        "RecipeName": "Dal Tadka Recipe",
        "TranslatedRecipeName": "Dal Tadka Recipe",
        "Ingredients": "1 cup toor dal, 1 teaspoon cumin seeds, salt to taste",
        "TranslatedIngredients": "1 cup toor dal, 1 teaspoon cumin seeds, salt to taste",
        "PrepTimeInMins": "10",
        "CookTimeInMins": "20",
        "TotalTimeInMins": "30",
        "Servings": "4",
        "Cuisine": "North Indian Recipes",
        "Course": "Lunch",
        "Diet": "Vegetarian",
        "Instructions": "Wash dal and pressure cook until soft. Prepare cumin tempering and pour over dal.",
        "TranslatedInstructions": "Wash dal and pressure cook until soft. Prepare cumin tempering and pour over dal.",
        "URL": "https://www.archanaskitchen.com/dal-tadka-recipe",
    }
    base.update(overrides)
    return base


class TestCuisineMapping(unittest.TestCase):
    def test_approved_table_counts_match_locked_82_values(self) -> None:
        self.assertEqual(len(APPROVED_CUISINE_MAPPING), 82)
        groups = [entry.top_level_group for entry in APPROVED_CUISINE_MAPPING.values()]
        self.assertEqual(groups.count("Indian"), 42)
        self.assertEqual(groups.count("Continental"), 8)
        self.assertEqual(groups.count("Other"), 32)
        self.assertEqual(len(AMBIGUOUS_CUISINES), 13)
        self.assertEqual(len(COURSE_LIKE_CUISINES), 7)

    def test_gujarati_bom_stripped_in_display_only_and_raw_preserved(self) -> None:
        entry = map_cuisine("Gujarati Recipes\ufeff")
        self.assertEqual(entry.raw_label, "Gujarati Recipes\ufeff")
        self.assertEqual(entry.normalized_display, "Gujarati Recipes")
        self.assertEqual(entry.top_level_group, "Indian")
        self.assertEqual(entry.review_flag, "encoding_bom")

    def test_unknown_cuisine_raises_key_error(self) -> None:
        with self.assertRaises(KeyError):
            map_cuisine("Invented Cuisine")


class TestNormalizationAndDerivedFields(unittest.TestCase):
    def test_stable_recipe_id_format_and_validation(self) -> None:
        self.assertEqual(build_stable_recipe_id(1), "cb-in-00001")
        self.assertEqual(build_stable_recipe_id(14211), "cb-in-14211")
        with self.assertRaises(ValueError):
            build_stable_recipe_id(0)

    def test_difficulty_and_quick_easy_boundaries(self) -> None:
        self.assertIsNone(derive_difficulty(0))
        self.assertEqual(derive_difficulty(19), "Easy")
        self.assertEqual(derive_difficulty(20), "Medium")
        self.assertEqual(derive_difficulty(45), "Medium")
        self.assertEqual(derive_difficulty(46), "Hard")

        self.assertEqual(derive_quick_easy_bucket(0), "unspecified")
        self.assertEqual(derive_quick_easy_bucket(14), "under_15")
        self.assertEqual(derive_quick_easy_bucket(15), "15_to_30")
        self.assertEqual(derive_quick_easy_bucket(30), "15_to_30")
        self.assertEqual(derive_quick_easy_bucket(31), "30_to_45")
        self.assertEqual(derive_quick_easy_bucket(45), "30_to_45")
        self.assertEqual(derive_quick_easy_bucket(46), "over_45")

    def test_raw_fields_preserved_and_dietary_filters_disabled(self) -> None:
        raw = make_row(
            TranslatedRecipeName="  Dal Tadka Recipe  ",
            Cuisine="Gujarati Recipes\ufeff",
            Course="Vegetarian",
            Diet="High Protein Vegetarian",
        )
        rec = normalize_record(raw)
        self.assertEqual(rec.source.translated_recipe_name, "  Dal Tadka Recipe  ")
        self.assertEqual(rec.derived.display_name, "Dal Tadka Recipe")
        self.assertEqual(rec.source.cuisine, "Gujarati Recipes\ufeff")
        self.assertEqual(rec.derived.cuisine_mapping.normalized_display, "Gujarati Recipes")
        self.assertEqual(rec.source.course, "Vegetarian")
        self.assertTrue(rec.derived.course_is_diet_like)
        self.assertEqual(rec.derived.diet_raw, "High Protein Vegetarian")
        self.assertFalse(rec.derived.dietary_filtering_enabled)


class TestQualificationRules(unittest.TestCase):
    def test_missing_ingredients_rejected(self) -> None:
        rec = normalize_record(make_row(Srno="306", Ingredients="", TranslatedIngredients=""))
        decisions, _, _ = qualify_dataset([rec])
        self.assertEqual(decisions[0].status, "Rejected")
        self.assertIn("missing_required_ingredients", decisions[0].reasons)

    def test_high_confidence_english_hindi_url_slug_pair(self) -> None:
        en = normalize_record(
            make_row(
                Srno="1",
                RecipeName="Masala Karela Recipe",
                TranslatedRecipeName="Masala Karela Recipe",
                URL="https://www.archanaskitchen.com/masala-karela-recipe",
            )
        )
        hi = normalize_record(
            make_row(
                Srno="1578",
                RecipeName="मसाला करेला रेसिपी - Masala Karela (Recipe In Hindi)",
                TranslatedRecipeName="Masala Karela Recipe - Masala Karela",
                TranslatedInstructions="मसाला करेला बनाने के लिए सबसे पहले करेला काटें।",
                URL="http://www.archanaskitchen.com/masala-karela-recipe-in-hindi",
            )
        )
        decisions, groups, _ = qualify_dataset([en, hi])
        by_srno = {d.source_srno: d for d in decisions}

        self.assertEqual(len(groups), 1)
        self.assertEqual(groups[0].category, "high_confidence_url_slug_pair")
        self.assertEqual(by_srno[1].status, "Approved")
        self.assertIn("duplicate_canonical_selected", by_srno[1].audit_flags)
        self.assertEqual(by_srno[1578].status, "Rejected")
        self.assertIn("duplicate_non_canonical_url_slug", by_srno[1578].reasons)
        self.assertIn("remaining_devanagari_in_translated_fields", by_srno[1578].reasons)
        self.assertEqual(by_srno[1578].canonical_srno, 1)
        self.assertEqual(by_srno[1578].canonical_recipe_id, "cb-in-00001")

    def test_multi_member_distinct_url_and_hindi_pairs_held_for_manual_review(self) -> None:
        # 3-member group -> multi_member_manual_review
        m1 = normalize_record(make_row(Srno="10", TranslatedRecipeName="Chole Pindi Recipe", URL="https://www.archanaskitchen.com/chole-pindi-recipe"))
        m2 = normalize_record(make_row(Srno="11", RecipeName="छोले पिंडी", TranslatedRecipeName="Chole Pindi Recipe", URL="https://www.archanaskitchen.com/chole-pindi-recipe-in-hindi"))
        m3 = normalize_record(make_row(Srno="12", RecipeName="छोले पिंडी 2", TranslatedRecipeName="Chole Pindi Recipe", URL="https://www.archanaskitchen.com/chole-pindi-spicy-recipe-in-hindi"))

        # Distinct URL title match -> distinct_url_manual_review
        d1 = normalize_record(make_row(Srno="20", RecipeName="Mustard Curry Recipe", TranslatedRecipeName="Mustard Curry Recipe", URL="https://www.archanaskitchen.com/mustard-curry-chef-recipe"))
        d2 = normalize_record(make_row(Srno="21", RecipeName="सरसों करी", TranslatedRecipeName="Mustard Curry Recipe", URL="https://www.archanaskitchen.com/mustard-curry-recipe-in-hindi"))

        # Hindi/Hindi URL-slug pair -> hindi_pair_manual_review
        h1 = normalize_record(make_row(Srno="30", RecipeName="आलू पालक", TranslatedRecipeName="Aloo Palak Recipe", URL="https://www.archanaskitchen.com/aloo-palak-recipe-in-hindi"))
        h2 = normalize_record(make_row(Srno="31", RecipeName="आलू पालक 2", TranslatedRecipeName="Aloo Palak Recipe", URL="https://www.archanaskitchen.com/aloo-palak-recipe-in-hindi-2"))

        decisions, _, _ = qualify_dataset([m1, m2, m3, d1, d2, h1, h2])
        by_srno = {d.source_srno: d for d in decisions}

        for srno in (10, 11, 12):
            self.assertEqual(by_srno[srno].status, "Needs Review")
            self.assertIn("duplicate_multi_member_manual_review", by_srno[srno].reasons)
        for srno in (20, 21):
            self.assertEqual(by_srno[srno].status, "Needs Review")
            self.assertIn("duplicate_distinct_url_manual_review", by_srno[srno].reasons)
        for srno in (30, 31):
            self.assertEqual(by_srno[srno].status, "Needs Review")
            self.assertIn("duplicate_hindi_pair_manual_review", by_srno[srno].reasons)

    def test_minor_devanagari_course_like_cuisine_zero_time_and_outliers(self) -> None:
        minor_deva = normalize_record(
            make_row(
                Srno="40",
                RecipeName="Ellu Sadam Recipe",
                TranslatedRecipeName="Ellu Sadam Recipe",
                TranslatedIngredients="1 cup sesame seeds, 1 चम्मच तेल",
                URL="https://www.archanaskitchen.com/ellu-sadam-recipe",
            )
        )
        course_cuisine = normalize_record(
            make_row(
                Srno="41",
                RecipeName="Spinach Bites Recipe",
                TranslatedRecipeName="Spinach Bites Recipe",
                Cuisine="Snack",
                URL="https://www.archanaskitchen.com/spinach-bites-recipe",
            )
        )
        zero_time = normalize_record(
            make_row(
                Srno="42",
                RecipeName="Homemade Ghee Recipe",
                TranslatedRecipeName="Homemade Ghee Recipe",
                PrepTimeInMins="0",
                CookTimeInMins="0",
                TotalTimeInMins="0",
                URL="https://www.archanaskitchen.com/homemade-ghee-recipe",
            )
        )
        high_servings = normalize_record(
            make_row(
                Srno="43",
                RecipeName="Dosa Batter Recipe",
                TranslatedRecipeName="Dosa Batter Recipe",
                Servings="600",
                URL="https://www.archanaskitchen.com/dosa-batter-recipe",
            )
        )
        long_soak = normalize_record(
            make_row(
                Srno="44",
                RecipeName="Soaked Beans Soup Recipe",
                TranslatedRecipeName="Soaked Beans Soup Recipe",
                PrepTimeInMins="480",
                CookTimeInMins="30",
                TotalTimeInMins="510",
                URL="https://www.archanaskitchen.com/soaked-beans-soup-recipe",
            )
        )

        decisions, _, _ = qualify_dataset(
            [minor_deva, course_cuisine, zero_time, high_servings, long_soak]
        )
        by_srno = {d.source_srno: d for d in decisions}

        self.assertEqual(by_srno[40].status, "Needs Review")
        self.assertIn("remaining_devanagari_in_translated_fields", by_srno[40].reasons)

        self.assertEqual(by_srno[41].status, "Needs Review")
        self.assertEqual(by_srno[41].cuisine_group, "Other")
        self.assertIn("course_like_cuisine_manual_review", by_srno[41].reasons)

        self.assertEqual(by_srno[42].status, "Needs Review")
        self.assertIsNone(by_srno[42].difficulty)
        self.assertIn("zero_total_time_manual_review", by_srno[42].reasons)

        self.assertEqual(by_srno[43].status, "Needs Review")
        self.assertIn("extreme_servings_manual_review", by_srno[43].reasons)

        self.assertEqual(by_srno[44].status, "Approved")
        self.assertIn("long_prep_time_over_240m", by_srno[44].audit_flags)

    def test_extreme_servings_overrides_duplicate_rejection_and_preserves_traceability(
        self,
    ) -> None:
        en = normalize_record(
            make_row(
                Srno="7167",
                RecipeName="Moong Dal Idli & Dosa Batter Recipe",
                TranslatedRecipeName="Moong Dal Idli & Dosa Batter Recipe",
                Servings="700",
                URL="https://www.archanaskitchen.com/moong-dal-idli-dosa-batter-recipe",
            )
        )
        hi = normalize_record(
            make_row(
                Srno="6372",
                RecipeName="मूंग दाल इडली डोसा बैटर रेसिपी",
                TranslatedRecipeName="Moong Dal Idli & Dosa Batter Recipe",
                TranslatedIngredients="1 कप मूंग दाल",
                Servings="700",
                URL="https://www.archanaskitchen.com/moong-dal-idli-dosa-batter-recipe-in-hindi",
            )
        )
        decisions, _, _ = qualify_dataset([en, hi])
        by_srno = {d.source_srno: d for d in decisions}

        self.assertEqual(by_srno[7167].status, "Needs Review")
        self.assertIn("extreme_servings_manual_review", by_srno[7167].reasons)

        self.assertEqual(by_srno[6372].status, "Needs Review")
        self.assertIn("extreme_servings_manual_review", by_srno[6372].reasons)
        self.assertIn("duplicate_non_canonical_url_slug", by_srno[6372].reasons)
        self.assertIn("remaining_devanagari_in_translated_fields", by_srno[6372].reasons)
        self.assertEqual(by_srno[6372].canonical_srno, 7167)
        self.assertEqual(by_srno[6372].canonical_recipe_id, "cb-in-07167")


class TestEndToEndPipeline(unittest.TestCase):
    def test_pipeline_is_deterministic_complete_and_preserves_raw_csv(self) -> None:
        provenance = json.loads(DEFAULT_PROVENANCE_PATH.read_text(encoding="utf-8"))
        pre_hash = compute_sha256(DEFAULT_RAW_CSV_PATH)
        self.assertEqual(pre_hash, provenance["sha256"])

        run_a = run_pipeline(write_outputs=False)
        run_b = run_pipeline(write_outputs=False)

        self.assertEqual(run_a, run_b)

        summary = run_a["summary"]
        counts = summary["statusCounts"]
        self.assertEqual(summary["totalSourceRecords"], 6871)
        self.assertEqual(counts["Approved"] + counts["Needs Review"] + counts["Rejected"], 6871)
        self.assertFalse(summary["dietaryFilteringEnabled"])

        decisions = run_a["decisions"]
        self.assertEqual(len(decisions), 6871)
        self.assertEqual(len({d["recipeId"] for d in decisions}), 6871)
        self.assertTrue(all(d["dietaryFilteringEnabled"] is False for d in decisions))

        self.assertEqual(summary["rejectionReasonCounts"]["missing_required_ingredients"], 6)
        self.assertEqual(summary["reviewReasonCounts"]["course_like_cuisine_manual_review"], 9)
        self.assertEqual(summary["reviewReasonCounts"]["zero_total_time_manual_review"], 3)
        self.assertEqual(counts["Approved"], 5705)
        self.assertEqual(counts["Needs Review"], 511)
        self.assertEqual(counts["Rejected"], 655)
        self.assertEqual(summary["duplicateGroupCounts"]["totalGroups"], 697)
        self.assertEqual(summary["duplicateGroupCounts"]["high_confidence_url_slug_pair"], 650)
        self.assertEqual(summary["duplicateGroupCounts"]["hindi_pair_manual_review"], 6)
        self.assertEqual(summary["duplicateGroupCounts"]["distinct_url_manual_review"], 26)
        self.assertEqual(summary["duplicateGroupCounts"]["multi_member_manual_review"], 15)
        self.assertEqual(
            sum(len(g["memberSrnos"]) for g in run_a["duplicateGroups"]),
            1411,
        )
        # Ensure EVERY Servings > 20 record (all 49) is classified Needs Review (never Approved or Rejected).
        extreme_servings_decisions = [
            d for d in decisions if "extreme_servings_manual_review" in d["reasons"]
        ]
        self.assertEqual(len(extreme_servings_decisions), 49)
        self.assertTrue(all(d["status"] == "Needs Review" for d in extreme_servings_decisions))

        srno_6372 = next(d for d in decisions if d["sourceSrno"] == 6372)
        self.assertEqual(srno_6372["status"], "Needs Review")
        self.assertIn("extreme_servings_manual_review", srno_6372["reasons"])
        self.assertIn("duplicate_non_canonical_url_slug", srno_6372["reasons"])
        self.assertEqual(srno_6372["canonicalSrno"], 7167)
        self.assertEqual(srno_6372["canonicalRecipeId"], "cb-in-07167")

        post_hash = compute_sha256(DEFAULT_RAW_CSV_PATH)
        self.assertEqual(post_hash, provenance["sha256"])


if __name__ == "__main__":
    unittest.main()
