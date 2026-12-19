"""Deterministic local illustration builder for Cooking Buddy.

Reads approved master illustrations from `docs/illustration-production/approved/`
and the authoritative 2,594-recipe mapping from `docs/illustration-production/05-recipe-mapping.csv`,
encodes responsive 4:3 WebP derivatives (384x288 and 768x576, q=82) into
`public/assets/illustrations/`, and emits:
  - `src/data/illustrationAssets.json` (100-asset registry with availability flags)
  - `src/data/recipeIllustrationMap.json` (standalone 2,594 recipeId -> assetId lookup)

Preserves all raw masters, the immutable Kaggle CSV, and all 11 recipe chunks untouched.
"""

from __future__ import annotations

import csv
import json
import pathlib
import re
import subprocess
import sys

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]
PROD_DIR = REPO_ROOT / "docs" / "illustration-production"
APPROVED_DIR = PROD_DIR / "approved"
MAPPING_CSV = PROD_DIR / "05-recipe-mapping.csv"
TRACKER_CSV = PROD_DIR / "08-generation-tracker.csv"
PUBLIC_ILLUST_DIR = REPO_ROOT / "public" / "assets" / "illustrations"
SRC_DATA_DIR = REPO_ROOT / "src" / "data"

WEBP_QUALITY = 82
VARIANTS = (
    ("384", 384, 288),
    ("768", 768, 576),
)


def encode_webp(src_path: pathlib.Path, dst_path: pathlib.Path, width: int, height: int) -> int:
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    subprocess.check_call(
        [
            "cwebp",
            "-quiet",
            "-q",
            str(WEBP_QUALITY),
            "-m",
            "6",
            "-resize",
            str(width),
            str(height),
            str(src_path),
            "-o",
            str(dst_path),
        ]
    )
    return dst_path.stat().st_size


def main() -> int:
    # 1. Index approved master files by stable asset ID (food-001..food-100)
    approved_by_id: dict[str, pathlib.Path] = {}
    for p in sorted(APPROVED_DIR.glob("food-*.jpg")):
        m = re.match(r"^(food-\d{3})-", p.name)
        if m:
            approved_by_id[m.group(1)] = p

    # 2. Load 100-asset tracker metadata (source of truth for stable asset IDs & names)
    with TRACKER_CSV.open(encoding="utf-8") as f:
        tracker_rows = list(csv.DictReader(f))
    if len(tracker_rows) != 100:
        raise ValueError(f"Expected 100 assets in tracker, found {len(tracker_rows)}")

    # 3. Encode every approved master into 384w and 768w WebP derivatives
    registry: list[dict[str, object]] = []
    total_384 = 0
    total_768 = 0
    available_count = 0

    for row in tracker_rows:
        aid = row["asset_id"].strip()
        aname = row["asset_name"].strip()
        master = approved_by_id.get(aid)
        is_available = master is not None and row["approval_status"].strip() == "Approved"

        sizes: dict[str, int] = {}
        if is_available and master is not None:
            available_count += 1
            for label, w, h in VARIANTS:
                out_path = PUBLIC_ILLUST_DIR / label / f"{aid}.webp"
                byte_size = encode_webp(master, out_path, w, h)
                sizes[f"w{label}"] = byte_size
            total_384 += sizes["w384"]
            total_768 += sizes["w768"]
        else:
            # Ensure no stale unapproved derivative lingers in public/
            for label, _, _ in VARIANTS:
                stale = PUBLIC_ILLUST_DIR / label / f"{aid}.webp"
                if stale.exists():
                    stale.unlink()

        registry.append(
            {
                "assetId": aid,
                "name": aname,
                "altText": f"Hand-drawn illustration of {aname}",
                "available": is_available,
                "aspectRatio": "4/3",
                "width": 768,
                "height": 576,
                "format": "webp",
                "bytes": sizes if is_available else None,
            }
        )

    # 4. Load and validate standalone 2,594-recipe mapping (no mutation of recipe chunks/CSV)
    with MAPPING_CSV.open(encoding="utf-8") as f:
        mapping_rows = list(csv.DictReader(f))

    valid_aids = {item["assetId"] for item in registry}
    recipe_map: dict[str, str] = {}
    for row in mapping_rows:
        rid = row["recipe_id"].strip()
        aid = row["asset_id"].strip()
        if rid in recipe_map:
            raise ValueError(f"Duplicate recipe_id in mapping CSV: {rid}")
        if aid not in valid_aids:
            raise ValueError(f"Unknown asset_id '{aid}' for recipe '{rid}'")
        recipe_map[rid] = aid

    if len(recipe_map) != 2594:
        raise ValueError(f"Expected 2,594 mapped recipes, found {len(recipe_map)}")

    # Sort deterministically by recipe_id
    sorted_recipe_map = dict(sorted(recipe_map.items()))

    SRC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    assets_json_path = SRC_DATA_DIR / "illustrationAssets.json"
    map_json_path = SRC_DATA_DIR / "recipeIllustrationMap.json"

    assets_json_path.write_text(
        json.dumps(registry, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )
    map_json_path.write_text(
        json.dumps(sorted_recipe_map, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
    )

    print(
        f"Built {available_count}/100 approved WebP assets "
        f"(384w total: {total_384/1024:.1f} KB, 768w total: {total_768/1024:.1f} KB, "
        f"combined: {(total_384+total_768)/1024:.1f} KB)."
    )
    print(f"Emitted {assets_json_path.relative_to(REPO_ROOT)} ({len(registry)} assets)")
    print(f"Emitted {map_json_path.relative_to(REPO_ROOT)} ({len(sorted_recipe_map)} recipes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
