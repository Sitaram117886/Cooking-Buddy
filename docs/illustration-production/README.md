# Cooking Buddy — Hand-Drawn Recipe Illustration Production Workspace

This workspace governs the preparation, generation, quality control, and local-first integration of **101 distinct hand-drawn food illustrations** (`food-001` through `food-101`) covering all **2,594 curated recipes** in the Cooking Buddy V1.0 catalogue.

> **Current Phase: Complete — 101 / 101 Approved Assets Live (`100%` of 2,594 Recipes Illustrated)**
> - **Approved masters (`101 / 101`):** `food-001` through `food-101` (`1152×864` JPEG) are preserved in `approved/` and encoded into dual-resolution local WebP derivatives (`384×288` & `768×576`, `q=82`, combined `6,775 KB`) under `public/assets/illustrations/`. Byte-identical staging duplicates in `generated/` were removed during pre-release cleanup (`generated/README.md` documents the staging history).
> - **Catalogue expansion honored:** Includes the approved 101st subject (`food-101` — Cappuccino Coffee, artisan latte-art cup) and the `food-098` Masala Chai-only visual rule.
> - **Mapping quality (`2,594 / 2,594`):** **2,534 High (`97.69%`)**, **55 Medium (`2.12%`)**, and **5 accepted Low-confidence exceptions (`0.19%`)** — **99.81% High + Medium combined**, with all `101 / 101` illustrations actively mapped (`0` unused assets).
> - **Website integration complete:** Central resolver (`src/services/illustrations/recipeIllustrations.ts`), standalone 2,594-recipe map (`src/data/recipeIllustrationMap.json`), 101-asset registry (`src/data/illustrationAssets.json`), `RecipeIllustration` component (with AI-generated illustration badges/captions and automatic `RecipePlaceholderImage` fallback), and `build_illustrations.py` pipeline are live across Explore, Search, Recipe Details, What Can I Cook?, Favourites, and My Cookbook.
> - **Immutability preserved:** Raw Kaggle CSV (`data/raw/IndianFoodDatasetCSV.csv`), all 11 recipe chunks (`recipe-data/recipes/recipes-001.json`–`011.json`), `recipe-data/manifest.json`, and the authoritative Master Blueprint remain 100% unmodified.

---

## Workspace Directory Layout

```text
docs/illustration-production/
├── README.md                              # Workspace status and operational reference (this file)
├── 01-project-overview.md                 # Mission, catalogue findings, 50-vs-100 comparison, batch & quota plan
├── 02-visual-style-guide.md               # Approved hand-drawn foreground + real-life blurred kitchen background direction
├── 03-illustration-catalogue.md           # Complete subject catalogue (food-001 to food-101) with coverage & composition
├── 04-asset-specifications.md             # Dimensions, aspect ratio, 80×80 thumbnail clarity, naming & reference checksums
├── 05-recipe-mapping.csv                  # Authoritative 1:1 mapping of all 2,594 curated recipes to food-001..food-101
├── 06-mapping-review.csv                  # Documented Medium (55) and Low (5) assignments reviewed for V1.0
├── 07-image-generation-prompts.md         # Individually authored prompts for food-001 through food-101
├── 08-generation-tracker.csv              # Asset-level production log (all 101 assets Generated, Reviewed & Approved)
├── 09-quality-control.md                  # 4-pillar QC rubric and approval workflow
├── 10-technical-integration-plan.md       # Local-first integration blueprint (zero external hosting, zero runtime AI)
├── 11-blueprint-amendment-proposal.md     # Illustration integration blueprint amendment record
├── reference/                             # 10 pilot illustrations (foreground-only style anchors)
├── generated/                             # Historical staging folder (README only; 101 duplicate JPGs deduplicated into approved/)
└── approved/                              # 101 QC-approved JPEG masters consumed by build_illustrations.py
```

---

## Rebuilding WebP Assets & Mapping JSON

Whenever an approved master in `approved/` or a row in `05-recipe-mapping.csv` is updated, regenerate all derivatives and JSON registries deterministically with:

```bash
python3 scripts/recipe-processing/build_illustrations.py
python3 -m unittest scripts/recipe-processing/tests/test_illustrations.py -v
npx vitest run src/services/illustrations/recipeIllustrations.test.ts
```

---

## Strict Non-Negotiable Rules

- **No reusable or shared backgrounds:** Every illustration features its own natural, heavily blurred sunlit kitchen or café environment.
- **No dark/cinematic kitchens and no plain ivory backgrounds:** Bright, natural ambient daylight blur only.
- **No third-party image scraping or photo copying:** Never use third-party food photographs or stock images as assets or generation inputs.
- **No silent recipe exclusion:** All 2,594 curated recipes remain mapped 1:1 in `05-recipe-mapping.csv`.
