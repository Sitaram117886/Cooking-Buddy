# Cooking Buddy — Stage 4 Decision Log (Explore & Search)

**Document ID:** CB-S4-DL-001  
**Version:** 1.0  
**Status:** Approved — Stage 4 Planning Baseline (Pending Implementation Authorization)  
**Date:** 11 December 2026  
**Applies to:** Cooking Buddy V1.0 — Stage 4 (Explore & Search / Milestone M3: Discovery)  
**Authority Hierarchy:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` and `docs/decisions/PHASE_2_DECISION_LOG.md`. Does not modify Phase 0 or Phase 2 locked requirements.

---

## 1. Verified Baseline

- **Git baseline:** `develop` at `d970651` (`merge: integrate Stage 3 shared UI and application shell into develop`), working tree clean, `main` untouched at `f49ba0a`.
- **Catalogue baseline:** `recipe-data/manifest.json` (`catalogueVersion: "1.0.0"`, `schemaVersion: "1.0.0"`, `2,594` curated Approved recipes across `11` chunks, raw CSV SHA-256 `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`).
- **Planned feature branch (not yet created):** `feature/stage-4-explore-search` from clean `develop` (`d970651`), created only upon explicit implementation authorization.

---

## 2. Formally Recorded Stage 4 Decisions

### S4-D1 — Catalogue Delivery & Deterministic Discovery Index

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §6.2–§6.4, §10.2, §15.5
- **Decision:**
  - Generate a deterministic, lightweight discovery index (`recipe-data/search-index.json`) from the existing `2,594` curated recipes in `scripts/recipe-processing/generate_catalogue.py` and record its path, byte size, and SHA-256 digest in `recipe-data/manifest.json`.
  - Serve `recipe-data/` at `/recipe-data/*` via a lightweight Vite plugin during development/preview and copy `recipe-data/` into `dist/recipe-data/` during production builds, avoiding duplicating 33 MB of catalogue files into `public/`.
  - Never modify the immutable original CSV (`data/raw/IndianFoodDatasetCSV.csv`) or alter any of the 11 existing full recipe chunks (`recipes-001.json` through `recipes-011.json`).
- **Rationale:** Full chunks total `33,078,175` bytes (`31.55 MB` uncompressed) due to verbatim 15-field source payloads, steps, and tasks. The discovery index carries only card, search, filter, and allergen summary fields (`~1.52 MB` raw / `~157 KB` gzipped), enabling fast startup and `<300ms` local search while keeping full chunks lazy-loaded by `chunkId` in Stages 5–7.

### S4-D2 — Zero-Dependency Deterministic Search Engine

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.2, §6.2, §10.1, §15.5
- **Decision:**
  - Implement a zero-dependency, deterministic TypeScript search engine under `src/services/search/`.
  - Do not introduce `minisearch`, `fuse.js`, or any other third-party search dependency.
  - Search across **recipe names**, **ingredients** (canonical names + normalized English/Hindi/regional aliases from `recipe-data/ingredients/normalization_mappings.json`), and **cuisines** (`displayLabel` and `topLevelGroup`).
  - Support live grouped suggestions (Recipes, Ingredients, Cuisines), Enter-to-results navigation, Hindi/English/regional aliases, and bounded fuzzy spelling tolerance.
  - Never merge distinct ingredients merely because their names are similar (e.g., preserve distinct identities for coriander leaves vs. coriander seeds, fresh ginger vs. ginger powder, green chilli vs. red chilli, peanuts vs. tree nuts).

### S4-D3 — Featured Collections (Six Verified Rule-Based Collections)

- **Status:** APPROVED (Catalogue-verified across all `2,594` curated recipes)
- **Blueprint / Phase 2 refs:** Blueprint §5.1, §6.2
- **Decision:**
  - Render six deterministic, rule-based Featured Collections on Explore in a **vertical grid (not a carousel)**, each showing a warm editorial SVG placeholder (no photos), title, short factual description, and verified recipe count computed directly from the loaded catalogue.
  - Every collection rule maps cleanly onto Search filter criteria when clicked, with zero fabricated popularity, seasonal, or dietary claims.

#### Verified Collection Definitions & Catalogue Audit (`2,594` recipes)

| # | Collection ID | Title | Exact Inclusion Rule | Verified Count | Time Range | Cuisine Group Breakdown |
|---|---|---|---|---:|---|---|
| 1 | `north-indian-classics` | North Indian Classics | `cuisine.displayLabel === 'North Indian Recipes'` | **373** | 5–630 min | Indian: 373 |
| 2 | `south-indian-kitchen` | South Indian Kitchen | `cuisine.displayLabel` in the 14 curated South Indian labels (listed below) | **706** | 5–730 min | Indian: 706 |
| 3 | `30-minute-meals` | 30-Minute Meals | `totalTimeMins > 0 && totalTimeMins <= 30 && course.displayLabel in ['Lunch', 'Dinner', 'Main Course', 'One Pot Dish']` | **261** | 10–30 min | Indian: 219, Continental: 23, Other: 19 |
| 4 | `snacks-and-appetizers` | Snacks & Appetizers | `course.displayLabel in ['Snack', 'Appetizer']` | **587** | 5–830 min | Indian: 381, Continental: 150, Other: 56 |
| 5 | `continental-table` | Continental Table | `cuisine.topLevelGroup === 'Continental'` (all 8 Continental labels) | **413** | 5–1440 min | Continental: 413 |
| 6 | `desserts` | Desserts | `course.displayLabel === 'Dessert'` (all cuisines; not Indian-only) | **257** | 7–920 min | Indian: 152, Continental: 89, Other: 16 |

**Exact 14 South Indian Kitchen `cuisine.displayLabel` values verified in the 2,594-recipe catalogue (`706` total):**

| # | `cuisine.displayLabel` | Curated Recipe Count | Running Sum |
|---|---|---:|---:|
| 1 | `South Indian Recipes` | 305 | 305 |
| 2 | `Karnataka` | 85 | 390 |
| 3 | `Tamil Nadu` | 74 | 464 |
| 4 | `Andhra` | 72 | 536 |
| 5 | `Kerala Recipes` | 72 | 608 |
| 6 | `Mangalorean` | 31 | 639 |
| 7 | `Chettinad` | 20 | 659 |
| 8 | `Coorg` | 8 | 667 |
| 9 | `Hyderabadi` | 8 | 675 |
| 10 | `Udupi` | 7 | 682 |
| 11 | `North Karnataka` | 7 | 689 |
| 12 | `Malabar` | 6 | 695 |
| 13 | `Coastal Karnataka` | 6 | 701 |
| 14 | `South Karnataka` | 5 | **706** |
| | **Total Unique Recipes** | **706** | **706** |

**Exact 8 Continental Table `cuisine.displayLabel` values verified in the catalogue (`413` total):**
`Continental` (321), `Italian Recipes` (53), `French` (15), `Mediterranean` (9), `European` (8), `Greek` (4), `American` (2), `British` (1).

**Exact 30-Minute Meals `course.displayLabel` breakdown (`261` total):**
`Lunch` (182), `Dinner` (53), `Main Course` (23), `One Pot Dish` (3). Zero records have `totalTimeMins === 0` or `totalTimeMins > 30`.

**Membership, Duplicate & Overlap Audit:**
- **Intra-collection uniqueness:** Verified `0` duplicate `recipeId` entries inside every collection.
- **Disjointness within dimensions:**
  - Cuisine collections (`North Indian Classics`, `South Indian Kitchen`, `Continental Table`) have **`0` overlap** with one another.
  - Course/time collections (`30-Minute Meals`, `Snacks & Appetizers`, `Desserts`) have **`0` overlap** with one another.
- **Expected cross-dimensional overlaps (verified):**
  - `north-indian-classics ∩ 30-minute-meals` = 32
  - `north-indian-classics ∩ snacks-and-appetizers` = 68
  - `north-indian-classics ∩ desserts` = 25
  - `south-indian-kitchen ∩ 30-minute-meals` = 83
  - `south-indian-kitchen ∩ snacks-and-appetizers` = 85
  - `south-indian-kitchen ∩ desserts` = 39
  - `30-minute-meals ∩ continental-table` = 23
  - `snacks-and-appetizers ∩ continental-table` = 150
  - `continental-table ∩ desserts` = 89
- **Combined catalogue reach:** `2,003 / 2,594` unique recipes (`77.2%`) belong to at least one Featured Collection.
- **Documented edge cases:**
  - *North Indian sub-cuisines:* Distinct state/regional labels (`Punjabi`: 21, `Rajasthani`: 46, `Awadhi`: 16, `Kashmiri`: 13, `Mughlai`: 11, `Uttar Pradesh`: 6, `Himachal`: 6, `Lucknowi`: 4, `Uttarakhand-North Kumaon`: 3, `Haryana`: 1) are not silently merged into `North Indian Classics` so the rule stays strictly bound to `North Indian Recipes` (`373`); all remain directly filterable via Specific Cuisine.
  - *South Indian Kitchen boundaries:* `Konkan` (21) and `Goan Recipes` (39) are Western/Konkan coastal cuisines and are excluded. `10` recipes with `course.displayLabel === 'South Indian Breakfast'` carry non-South-Indian cuisines (`Indian`: 3, `Konkan`: 3, `Goan Recipes`: 2, `Fusion`: 1, `Sri Lankan`: 1) and are excluded from the cuisine-based `South Indian Kitchen` rule so Goan/Sri Lankan/Fusion recipes are not misclassified. `Hyderabadi` (8 recipes, Telangana) is included; two entries have Mughlai/Deccan heritage (*Baingan Musallam*, *Hyderabadi Shahi Mixed Vegetable Curry*). `Kongunadu` has `0` recipes in the 2,594 curated set and is therefore not in the active 14-label list.
  - *Desserts:* Uses `course.displayLabel === 'Dessert'` directly across all cuisines (`152` Indian, `89` Continental, `16` Other), matching the approved title **Desserts** rather than an Indian-only label.

### S4-D4 — Search Filters & Excluded Diet-Like Raw Course Labels

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.2, §6.3; Decisions D04, D06, D07
- **Decision:**
  - Expose five multi-select filter categories in Search:
    1. **Cuisine Group** (`Indian`: 2,017, `Continental`: 413, `Other`: 164)
    2. **Specific Cuisine** (`69` normalized `cuisine.displayLabel` values present in the 2,594 curated set)
    3. **Cooking Time** (`Under 15 mins`: 63, `15–30 mins`: 781, `30–45 mins`: 811, `Over 45 mins`: 939)
    4. **Difficulty** (`Easy`: 163, `Medium`: 1,492, `Hard`: 939)
    5. **Course** (`13` true culinary courses listed below, `2,579` records)
  - Filter algebra: **OR within each filter category**, **AND across different categories**.
  - Support removable **active filter chips** and a **Clear All** control.
  - Support only the **three approved sort options**: **Most Relevant** (`relevance`), **Quickest to Cook** (`quickest`), and **A–Z** (`az`). Exclude Popular, Newest, and Highest Rated (Blueprint §5.2, D06).
  - Keep **dietary filters disabled** in V1.0 (D07) and preserve raw source `Diet` and `Course` values untouched.
  - Exclude all `isDietLikeSourceLabel: true` labels from the Search **Course** filter UI without removing those `15` recipes from the catalogue, search results, or other filters.

#### Verified Excluded Diet-Like Course Labels (`isDietLikeSourceLabel: true`)

| Raw Course Label | `courseId` | Curated Catalogue Count (`2,594` set) | Source CSV Count (`6,871` set) |
|---|---|---:|---:|
| `Vegetarian` | `course-vegetarian` | 10 | 47 |
| `Eggetarian` | `course-eggetarian` | 1 | 1 |
| `No Onion No Garlic (Sattvic)` | `course-no-onion-no-garlic-sattvic` | 1 | 1 |
| `High Protein Vegetarian` | `course-high-protein-vegetarian` | 1 | 7 |
| `Vegan` | `course-vegan` | 1 | 3 |
| `Sugar Free Diet` | `course-sugar-free-diet` | 1 | 1 |
| `Non Vegeterian` *(in `courses.json`, 0 in curated set)* | `course-non-vegeterian` | 0 | 2 |
| **Total Excluded from Course Filter UI** | | **15** | **62** |

#### Verified Included Culinary Course Filter Labels (`13` labels, `2,579` curated records)

`Lunch` (666), `Side Dish` (438), `Snack` (406), `Dessert` (257), `Dinner` (197), `Appetizer` (181), `South Indian Breakfast` (120), `Main Course` (90), `World Breakfast` (80), `North Indian Breakfast` (76), `Indian Breakfast` (54), `One Pot Dish` (12), `Brunch` (2).

*(Note: Two curated recipes, `cb-in-03302` and `cb-in-09125`, have `cuisine.displayLabel === 'World Breakfast'` under `Other` per the approved Stage 2 82-value cuisine mapping and `isDietLikeSourceLabel: true` raw courses. Both remain preserved verbatim and discoverable via search, Cuisine Group `Other`, Cooking Time, and Difficulty.)*

### S4-D5 — Explicit Stored Preference Application (D04 Compliance)

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.1, §5.2, §11 (`preferences`); Decision D04
- **Decision:**
  - Read global preferences via `settingsRepository.getPreferences()`.
  - On **Explore**, `preferredCuisines` prioritizes matching cuisines in Explore ordering (e.g., Browse by Cuisine ordering and Quick & Easy tie-breaking/ordering) **without hiding** any other recipes.
  - On **Search**, stored preferences **must never silently filter** results.
  - Provide an explicit **"My preferences"** action when the user has configured non-default `preferredCuisines`, `preferredDifficulty`, or `cookingTimePreference`; activating it applies those preferences as standard, **visible, removable active filter chips**.
  - `spiceLevel` remains stored-only and is never exposed as a filter.

### S4-D6 — Stage 4 Favourite Action Wiring & Branch Baseline

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.2, §11 (`favourites`, `recentlyDeleted`), §12.1, §13.2
- **Decision:**
  - Wire the `RecipeCard` favourite toggle on Explore and Search cards directly to Stage 2's `favouritesRepository` (`listActive`, `addFavourite`, `removeFavourite`) and `restoreRecentlyDeletedRecord` for Undo feedback via Stage 3's `showSuccessToast` / `showUndoToast` / `showErrorToast`.
  - Cross-tab synchronization is backed by Stage 2's `dbChangeNotifier` (`BroadcastChannel('cooking-buddy-db-changes')`), which is emitted post-commit by `favouritesRepository.addFavourite`, `favouritesRepository.removeFavourite`, and `restoreRecentlyDeletedRecord` (verified in `src/database/concurrency.ts`, `src/database/repositories/favouritesRepository.ts`, and `src/database/recentlyDeleted.ts`). Because `BroadcastChannel` delivers only to other tabs, same-tab synchronization across mounted components is handled via a single shared application-level context/store without modifying `dbChangeNotifier` or `favouritesRepository`.
  - Do not introduce any separate persistence mechanism and do not implement any Stage 8 My Cookbook views, collections UI, notes UI, or ratings UI.
  - Planned implementation branch (to be created only after explicit implementation authorization): `feature/stage-4-explore-search` branched from clean `develop` at `d970651`.

---

## 3. Authoritative Cross-Check Matrix

| Check Area | Blueprint / Phase 2 Authority | Stage 4 Decision Alignment |
|---|---|---|
| Explore 4 sections & exact order | Blueprint §5.1 (Hero+Search, Browse by Cuisine, Featured Collections, Quick & Easy) | **Aligned** (no Popular or Regional & Seasonal sections) |
| Cuisine groups & 82-value preservation | Blueprint §5.1, §6.2; Stage 2 approved mapping | **Aligned** (Indian / Continental / Other + original normalized labels preserved) |
| Featured Collections grid & metadata | Blueprint §5.1 (4–6 hybrid/rule-based, vertical grid, no carousel, verified count) | **Aligned** (6 verified rule-based collections, SVG placeholders, exact counts) |
| Quick & Easy buckets | Blueprint §5.1 (Under 15, 15–30, 30–45 mins) | **Aligned** (`63`, `781`, `811` verified) |
| Search fields, aliases, fuzzy, suggestions | Blueprint §5.2 (name/ingredient/cuisine, Hindi/English aliases, fuzzy, live grouped suggestions, Enter) | **Aligned** (S4-D2 zero-dependency engine using `normalization_mappings.json`) |
| Filter OR/AND & active chips | Blueprint §5.2 | **Aligned** (S4-D4) |
| Approved sort options only | Blueprint §5.2 + D06 (Most Relevant, Quickest, A–Z; no Popular/Newest/Highest Rated) | **Aligned** (S4-D4) |
| Dietary filtering disabled | D07 | **Aligned** (S4-D4 excludes diet-like raw Course labels from Course filter UI) |
| Preferences behavior | D04 | **Aligned** (S4-D5 Explore prioritization + explicit Search "My preferences" chips; spiceLevel stored-only) |
| Allergy card indicators & safety | Blueprint §14.3, §6.3 (conflict / incomplete / no listed conflict; never guarantee safety) | **Aligned** (evaluated from `allergenInfo` + `settingsRepository.listActiveAllergies()`) |
| Favourites persistence & Undo | Blueprint §5.2, §12.1, §13.2 | **Aligned** (S4-D6 reuses `favouritesRepository` + `restoreRecentlyDeletedRecord`) |
| Zero runtime AI / backend / photos / V2 scope | Readiness Plan §4; Execution Instructions §4 | **Aligned** |
