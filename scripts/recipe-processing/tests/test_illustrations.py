import csv
import json
import pathlib
import unittest

REPO_ROOT = pathlib.Path(__file__).resolve().parents[3]
RECIPES_DIR = REPO_ROOT / "recipe-data" / "recipes"
PUBLIC_ILLUST_DIR = REPO_ROOT / "public" / "assets" / "illustrations"
SRC_DATA_DIR = REPO_ROOT / "src" / "data"
PROD_DIR = REPO_ROOT / "docs" / "illustration-production"


class TestIllustrationIntegrity(unittest.TestCase):
    def test_all_2594_catalogue_recipes_mapped_1_to_1(self) -> None:
        chunk_files = sorted(RECIPES_DIR.glob("recipes-*.json"))
        self.assertEqual(len(chunk_files), 11)
        catalogue_ids = set()
        for p in chunk_files:
            for recipe in json.loads(p.read_text(encoding="utf-8"))["recipes"]:
                catalogue_ids.add(recipe["recipeId"])
        self.assertEqual(len(catalogue_ids), 2594)

        recipe_map = json.loads((SRC_DATA_DIR / "recipeIllustrationMap.json").read_text(encoding="utf-8"))
        self.assertEqual(len(recipe_map), 2594)
        self.assertEqual(set(recipe_map.keys()), catalogue_ids)

        with (PROD_DIR / "05-recipe-mapping.csv").open(encoding="utf-8") as f:
            csv_map = {row["recipe_id"]: row["asset_id"] for row in csv.DictReader(f)}
        self.assertEqual(recipe_map, csv_map)

    def test_101_registered_assets_and_local_webp_files_exist(self) -> None:
        assets = json.loads((SRC_DATA_DIR / "illustrationAssets.json").read_text(encoding="utf-8"))
        self.assertEqual(len(assets), 101)
        expected_ids = [f"food-{i:03d}" for i in range(1, 102)]
        self.assertEqual([a["assetId"] for a in assets], expected_ids)

        available = [a for a in assets if a["available"]]
        self.assertGreaterEqual(len(available), 9)
        for asset in available:
            aid = asset["assetId"]
            w384 = PUBLIC_ILLUST_DIR / "384" / f"{aid}.webp"
            w768 = PUBLIC_ILLUST_DIR / "768" / f"{aid}.webp"
            self.assertTrue(w384.is_file(), f"Missing {w384}")
            self.assertTrue(w768.is_file(), f"Missing {w768}")
            self.assertEqual(w384.stat().st_size, asset["bytes"]["w384"])
            self.assertEqual(w768.stat().st_size, asset["bytes"]["w768"])


if __name__ == "__main__":
    unittest.main()
