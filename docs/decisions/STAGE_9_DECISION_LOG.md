# Cooking Buddy — Stage 9 Decision Log (Meal Planner & Settings)

- **Document ID:** CB-S9-DL-001
- **Version:** 1.0
- **Status:** Approved — Stage 9 Implementation Baseline
- **Date:** 12 December 2026
- **Approved:** 12 December 2026
- **Applies to:** Cooking Buddy V1.0 — Stage 9 (Meal Planner & Settings / Milestone M8: Meal Planning)
- **Authority Hierarchy:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` and `docs/decisions/PHASE_2_DECISION_LOG.md`, except where explicit product-owner UI amendments are recorded below (`S9-UI-1`, `S9-UI-2`, `S9-UI-3`).

---

## 1. Verified Baseline

- **Git baseline:** `develop` at `f5da9f02e755337ab2dd1f634bf4582cf679c5cb` (`merge: integrate Stage 8 My Cookbook into develop`); `main` untouched at `f49ba0a`.
- **Stage 9 isolated worktree:** `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-9` on branch `feature/stage-9-meal-planner-settings`.
- **Stage 7 isolation:** Original worktree `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy` (`feature/stage-7-cooking-studio`, `HEAD c18431e`, `78` uncommitted entries) remains strictly untouched.
- **Database baseline:** `CookingBuddyDB` Dexie v1 (`DATABASE_SCHEMA_VERSION = 1`, 16 normalized tables); **zero Dexie schema migration on `CookingBuddyDB`**.
- **Catalogue baseline:** `recipe-data/manifest.json` (`catalogueVersion: "1.0.0"`, `2,594` curated recipes; `data/raw/IndianFoodDatasetCSV.csv` SHA-256 `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`).

---

## 2. Approved Product & Technical Decisions (`S9-D1`–`S9-D5`)

### S9-D1 — Default Servings Initial Value: `1`
- **Status:** APPROVED
- **Refs:** Blueprint §5.6, §11 (`preferences`), `D04`
- **Decision:**
  - Set the factory default `preferences.defaultServings` to **`1`** in `createDefaultPreferences()` and affected tests/fixtures.
  - New database initializations and **Reset All Data** initialize `defaultServings` to `1`.
  - Existing saved user preferences are never silently overwritten.
  - Adding a recipe to Meal Planner prefills entry servings with the saved global `defaultServings` (`1–100`); individual meal entries remain independently adjustable without modifying the global default.

### S9-D2 — No Veg/Non-Veg Preference Toggle
- **Status:** APPROVED
- **Refs:** Blueprint §5.2, §6.3, §11 (`preferences`); Decisions `D04`, `D07`
- **Decision:**
  - Do not add a Veg/Non-Veg preference toggle in V1.0.
  - Preserve `D07` (`dietaryFilteringEnabled: false`) and the 7-field `preferences` schema without adding unverified dietary filters.

### S9-D3 — Backup Import Merge Conflict Policy (`D11`)
- **Status:** APPROVED
- **Refs:** Blueprint §12.1, §13.1, §13.5, §14.2; Decision `D11`
- **Decision:**
  - **Merge mode** preserves existing local records on any primary-key collision, singleton collision (`preferences`, `notificationSettings`), or §12.1 active uniqueness conflict (e.g., active `personalRating` per `recipeId`, active `allergyPreference` per `allergenId`, active `collectionRecipes` `(collectionId, recipeId)`, active `mealPlanEntries` recipe/custom-meal within same `day + mealSlot`, active `cookingSessions` per `recipeId`, or active `cookingHistory` per `sessionId`).
  - Conflicting imported records are skipped cleanly; non-conflicting valid records are imported.
  - Both the pre-import preview and post-import summary report exact counts of `toImport` / `imported` and `skippedConflicts` (with per-table breakdown and reasons).
  - **Replace mode** remains a separate explicit operation requiring clear warning and confirmation, replacing live personal tables atomically only after full staged validation and verification pass.

### S9-D4 — Custom Collection Cover Images in JSON Backups
- **Status:** APPROVED
- **Refs:** Blueprint §11.1, §13.5, §14.2; Decisions `S8-D2`, `D11`
- **Decision:**
  - Exclude binary custom cover `Blob` images from manual JSON backups. Never encode cover `Blob`s as Base64.
  - Preserve collection records in exports, setting `coverType: 'auto'`, `customCover: null`, and an explicit boolean marker `customCoverExcluded: true` (plus top-level `excludedCustomCoverCount`) whenever a collection had a custom cover `Blob`.
  - On restore, imported collections render automatic 2×2 warm-editorial collages.
  - Inform users clearly during export and restore preview that custom cover images are device-local and excluded from JSON backups.

### S9-D5 — Preferred Cuisines Selection Granularity
- **Status:** APPROVED
- **Refs:** Blueprint §5.1, §5.2, §6.3, §11 (`preferences`); Decision `D04`
- **Decision:**
  - Present the 3 top-level cuisine groups (`Indian`, `Continental`, `Other`) prominently alongside an expandable, searchable list of the 82 normalized regional cuisines from `recipe-data/metadata/cuisines.json`.
  - Never fabricate or silently remap source cuisine values.

---

## 3. Approved UI Amendments & Specifications (`S9-UI-1`–`S9-UI-3`)

### S9-UI-1 — Meal Planner Shows Weekday AND Actual Local Calendar Date
- **Status:** APPROVED — Explicit Product-Owner Amendment to Blueprint §5.6
- **Refs:** Blueprint §5.6, §9
- **Decision:**
  - Revise Blueprint §5.6's "No dates displayed" display rule: Meal Planner displays **both** the weekday name and the corresponding device-local calendar date within the current Monday–Sunday week (e.g., `Wednesday` / `12 December 2026`).
  - Opening Meal Planner automatically selects the device's actual local weekday and shows its local date; selecting another weekday displays that weekday's local date in the current Monday–Sunday week using consistent local-timezone Monday–Sunday arithmetic (never UTC-shifted).
  - **Display-only enhancement:** Underlying storage remains fixed Monday–Sunday (`MealPlanDay`), with no date-based meal storage, no calendar/week navigation, no multi-week planning, no automatic week resets, and no copy-between-days.

### S9-UI-2 — Compact "Today's Meal Plan" on Existing Explore Homepage (`/`)
- **Status:** APPROVED — Explicit Product-Owner Amendment to Blueprint §5.1
- **Refs:** Blueprint §3, §5.1, §5.6
- **Decision:**
  - `/` (Explore) remains the sole landing homepage; no separate Home route or navigation tab is created.
  - Insert a compact, read-only **Today's Meal Plan** section directly on `ExplorePage` in exact position #2:
    1. Hero + Search
    2. **Today's Meal Plan** (NEW)
    3. Browse by Cuisine
    4. Featured Collections
    5. Quick & Easy Recipes
  - Displays today's device-local weekday and date, planned slots and entries (recipe/custom meal names and servings where applicable), links official recipes to `/recipes/:recipeId?servings=N` (or `/recipes/:recipeId`), provides a compact `"View full meal plan"` link to `/meal-planner`, and shows a compact empty state (`"Nothing planned for today yet"`) with a link to plan meals.
  - Reads exclusively from the existing `mealPlannerRepository` (single source of truth) and refreshes live across same-tab and cross-tab updates.

### S9-UI-3 — Settings Hub Full-Width Horizontal Cards
- **Status:** APPROVED
- **Refs:** Blueprint §3, §4.1, §4.2
- **Decision:**
  - `/settings` renders 5 full-width horizontal single-row navigation cards (1 card per row on desktop, tablet, and mobile — no multi-column grid): icon left, title and concise description middle, navigation chevron right.
  - Exact 5 cards in order:
    1. `Cooking Preferences` (`/settings/preferences`)
    2. `Allergies & Ingredients to Avoid` (`/settings/allergies`)
    3. `Notifications & Timers` (`/settings/notifications`)
    4. `Data Management & Backup` (`/settings/data`)
    5. `About Cooking Buddy` (`/settings/about`)
  - Settings subpages also use clean, readable vertical section layouts rather than unnecessary multi-column grids.

---

## 4. Product-Owner Sign-Off Summary

| Decision ID | Topic | Approved Direction |
|---|---|---|
| `S9-D1` | Default servings | `1` for new DB initialization & Reset All Data; preserve existing saved preferences |
| `S9-D2` | Veg/Non-Veg toggle | Excluded in V1.0 (preserve `D07`) |
| `S9-D3` | Backup Merge conflicts | Preserve local records, skip conflicting imported records, report counts cleanly; explicit Replace |
| `S9-D4` | Collection cover Blobs in backups | Excluded from JSON backups (never Base64); clear disclosure & auto-collage on restore |
| `S9-D5` | Preferred cuisines granularity | 3 top-level groups + expandable searchable 82 regional cuisines from `cuisines.json` |
| `S9-UI-1` | Meal Planner weekday + date | Display both weekday and actual local date in current Mon–Sun week (display-only amendment to §5.6) |
| `S9-UI-2` | Today's Meal Plan on Explore (`/`) | Compact read-only section at Explore position #2 after Hero + Search (no new Home tab/route) |
| `S9-UI-3` | Settings Hub layout | Full-width single-row horizontal cards across all viewports (no multi-column grid) |
