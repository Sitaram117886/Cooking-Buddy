# Cooking Buddy — Hand-Drawn Recipe Illustration Production Workspace

This workspace governs the end-to-end preparation, generation, quality control, and planned integration of **100 distinct hand-drawn food illustrations** (`food-001` through `food-100`) covering all **2,594 curated recipes** in the Cooking Buddy V1.0 catalogue.

> **Current Phase: Active Integration Complete (9 / 100 Assets Live; 91 / 100 Queued for Post-Quota Batches)**
> - **Approved masters (`9 / 100`):** `food-001` through `food-009` are approved in `approved/` and encoded into dual-resolution local WebP (`384×288` & `768×576`, `q=82`) under `public/assets/illustrations/`.
> - **Website integration complete:** Central resolver (`src/services/illustrations/recipeIllustrations.ts`), standalone 2,594-recipe mapping (`src/data/recipeIllustrationMap.json`), 100-asset registry (`src/data/illustrationAssets.json`), and `RecipeIllustration` component (with automatic `RecipePlaceholderImage` fallback) are live across Explore, Search, Recipe Details, What Can I Cook?, Favourites, and My Cookbook (including 2×2 `CollectionCover` collages).
> - **Remaining generation (`91 / 100`):** `food-010` through `food-100` are queued pending the Nano Banana 5-hour rolling quota reset; prompts in `07-image-generation-prompts.md` are locked to the foreground-only pilot anchor with varied real-life kitchen rooms and single-attempt execution.
> - **Drop-in scaling:** After each future batch is approved into `approved/` and marked `Approved` in `08-generation-tracker.csv`, running `python3 scripts/recipe-processing/build_illustrations.py` encodes the WebPs and activates them across the entire app with zero component changes.
> - **Immutability preserved:** Raw Kaggle CSV (`IndianFoodDatasetCSV.csv`), all 11 recipe chunks (`recipes-001.json`–`011.json`), `recipe-data/manifest.json`, and the authoritative Master Blueprint remain 100% unmodified.

---

## Workspace Directory Layout

```text
docs/illustration-production/
├── README.md                              # Workspace navigation and operational rules (this file)
├── 01-project-overview.md                 # Mission, catalogue findings, 50-vs-100 comparison, batch & quota plan
├── 02-visual-style-guide.md               # Approved hand-drawn foreground + real-life blurred kitchen background direction + 2 test prompts
├── 03-illustration-catalogue.md           # Complete 100-subject catalogue (food-001 to food-100) with coverage & composition
├── 04-asset-specifications.md             # Dimensions, aspect ratio, 80×80 thumbnail clarity, naming, provenance & reference checksums
├── 05-recipe-mapping.csv                  # Mandatory 1:1 mapping of all 2,594 curated recipes to food-001..food-100
├── 06-mapping-review.csv                  # All 60 Medium (55) and Low (5) assignments requiring review
├── 07-image-generation-prompts.md         # Two unexecuted test prompts + 100 individually authored dish prompts
├── 08-generation-tracker.csv              # Asset-level production tracker (all 100 assets currently Pending)
├── 09-quality-control.md                  # 4-pillar QC rubric and approval workflow
├── 10-technical-integration-plan.md       # Local-first integration blueprint (zero external hosting, zero runtime generation)
├── 11-blueprint-amendment-proposal.md     # Draft Master Blueprint scope amendment proposal (PROPOSAL ONLY)
├── reference/                             # 10 verified pilot illustrations (foreground style references only)
├── generated/                             # Empty — future raw unreviewed outputs from generation batches
└── approved/                              # Empty — future QC-passed masters ready for optimization & integration
```

---

## Operational Workflow (When Generation Is Authorized)

1. **Approval Gate 1 — Preparation Review:** Product Owner reviews the 100-subject catalogue (`03`), recipe mapping (`05`), review exceptions (`06`), visual style guide (`02`), and draft blueprint amendment (`11`).
2. **Approval Gate 2 — Two-Image Background Test:** Execute only the two revised test prompts (`food-001` Yellow Tadka Dal and `food-002` Paneer in Rich Tomato-Orange Gravy) into `generated/` to validate the blend of hand-drawn food foreground with a natural, realistic, heavily blurred kitchen background.
3. **Controlled Production Batches:** Upon test approval, generate remaining assets in monitored batches of **8–10 images** (checking Antigravity UI quota after every batch), logging every attempt, dimensions, file size, and retry count in `08-generation-tracker.csv`.
4. **Quality Control:** Inspect every generated image against all four pillars in `09-quality-control.md`. Never auto-approve. Move only explicitly approved masters into `approved/`.
5. **Formal Blueprint Amendment & Technical Integration:** Only after Product Owner approval of `11-blueprint-amendment-proposal.md`, execute the local-first integration sequence in `10-technical-integration-plan.md` on a dedicated feature branch.

---

## Strict Non-Negotiable Rules

- **No reusable or shared backgrounds:** Every illustration generates its own natural, heavily blurred kitchen environment.
- **No dark/cinematic kitchens and no plain ivory backgrounds:** Bright, natural ambient daylight kitchen blur only.
- **No third-party image scraping or photo copying:** Never use Archana's Kitchen photographs or stock images as assets or generation inputs.
- **No silent recipe exclusion:** All 2,594 curated recipes must remain mapped 1:1 in `05-recipe-mapping.csv`.
