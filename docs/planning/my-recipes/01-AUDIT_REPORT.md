# Cooking Buddy — My Recipes V1.0: Comprehensive Codebase Audit Report (Unit 1)

**Status:** Draft for Product Owner Review (Audit & Planning Only — Implementation Not Authorized)  
**Baseline:** Branch `develop` @ `79db796037908bda6fc803b7f2e4438f79c3a840` (`main` untouched @ `f49ba0adbb99341b55e1919d59902d61c41603d8`)  
**Authoritative Specification:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (read-only; unmodified)

---

## 1. Executive Summary

This audit inspects the existing Cooking Buddy codebase, authoritative Master Blueprint, My Cookbook architecture, curated recipe catalogue pipeline, Cooking Studio engine, Cooking Sessions & History persistence, Dexie IndexedDB schema, backup/recovery system, and automated test suites to design a clean, independent **My Recipes** feature inside My Cookbook.

Six decisive findings shape the technical plan:

1. **Cooking Studio Is Already Snapshot-Driven:** Once a session starts, Cooking Studio (`CookingStudioPage.tsx`, `useCookingSession.ts`, `CookingIngredientsPanel.tsx`, `InstructionWorkspace.tsx`, `ActiveTimersPanel.tsx`, `ActiveCookingSessionBar.tsx`, `SessionCompletedView.tsx`, and `SessionLockManager`) operates exclusively on `session.recipeSnapshot` (`CookingSessionRecipeSnapshot`) and never queries the curated catalogue mid-session. Adding a `buildPersonalRecipeSnapshot()` adapter and a source-aware recipe loader inside `useCookingSession.ts` enables the **full, identical Cooking Studio experience** for personal recipes with zero feature duplication.
2. **Disjoint Recipe IDs Guarantee Zero Collisions:** Curated catalogue recipes strictly match `/^cb-in-\d{5,}$/` (`src/constants/routes.ts`). Personal recipes using `generateRecordId('myrec')` (`/^myrec_[a-zA-Z0-9_-]+$/`) are mathematically disjoint from curated IDs, while remaining 100% compatible with `nonEmptyIdSchema` across `cookingSessions`, `cookingHistory`, `sessionNotes`, `personalNotes`, and `personalRatings`.
3. **Return-Route Coupling in Cooking Studio:** `CookingStudioPage.tsx`, `useCookingSession.ts`, and `SessionRecoveryErrorState.tsx` currently hardcode `buildRecipeDetailsPath(recipeId)` (`/recipes/:recipeId`). Because `/recipes/:recipeId` (`useRecipeDetails.ts`) strictly validates `isValidCatalogueRecipeId`, personal recipes require a dedicated route (`/cookbook/my-recipes/:recipeId`) and a shared `resolveRecipeDetailPath(recipeId, options?)` dispatcher.
4. **Cooking History Preservation Gap on Deletion/Editing:** `CookingHistoryRecord` currently stores `recipeId` and `sessionId` (not the recipe name directly), and `CookingHistorySection.tsx` resolves titles strictly from `recipeById` (the curated catalogue search index). Without updating history lookup to resolve personal recipes—and falling back to the completed session's immutable `recipeSnapshot.name` (or an optional `recipeNameSnapshot` field) when a personal recipe is deleted—personal cooks would erroneously render as `"Recipe Unavailable"` linking to `/recipes/myrec_...`.
5. **Explicit Blueprint Scope Conflict Identified:** The Master Blueprint currently prohibits a custom recipe editor in V1.0 (§2.1: *"No public reviews, public ratings, social features or custom recipe editor"*, §5.5: *"Original recipes immutable; no custom recipe editor V1"*, §18: *"Custom recipe editor — Not V1"*). Introducing **My Recipes** requires a controlled Blueprint amendment (proposed in Deliverable 3) while keeping curated catalogue recipes strictly immutable.
6. **Zero Cross-Contamination Guarantee:** Curated recipe discovery (`ExplorePage`, `SearchPage`, `WhatCanICookPage`, `catalogueLoader.ts`, `searchEngine.ts`, `matchingEngine.ts`, `recipe-data/`, `data/raw/IndianFoodDatasetCSV.csv`, `scripts/recipe-processing/`) reads exclusively from bundled static JSON artifacts and never reads IndexedDB recipe tables. Storing personal recipes in a dedicated IndexedDB store (`personalRecipes`, Dexie `v3`, 19 tables total) makes accidental leakage into Explore, Search, What Can I Cook?, or curated recommendations structurally impossible.

---

## 2. Authoritative Master Blueprint Audit

Inspection of `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (currently 874 paragraphs following the approved Shopping List V1.0 amendment) identified every section intersecting **My Recipes**:

| Section | Current Documented Specification | Audit Finding / Conflict |
|---|---|---|
| **§2 Scope and Version Strategy** | V1.0 lists My Cookbook, Cooking Studio, local IndexedDB, backup/restore, independent Shopping List. | Needs explicit addition of personal recipes (`My Recipes`) inside My Cookbook, scoped strictly independent of curated discovery. |
| **§2.1 Explicit V1.0 Non-Goals** | States `"No public reviews, public ratings, social features or custom recipe editor."` | **Direct conflict:** Must be amended to exclude editing *curated catalogue recipes* while permitting independent user-created personal recipes inside `My Recipes`. |
| **§3 Information Architecture** | `My Cookbook`: `"Favourites, collections, notes, ratings and cooking history."` | Needs addition of `My Recipes` section and `/cookbook/my-recipes/:recipeId` detail/editor routes. |
| **§5.5 My Cookbook** | States `"Original recipes immutable; no custom recipe editor V1."` | **Direct conflict:** Preserve `"Original recipes immutable"` verbatim and replace `"no custom recipe editor V1"` with the approved `My Recipes` specification. |
| **§8 Cooking Studio** | Instruction-driven cooking workspace with snapshots, manual timers, autosave, recovery, and completion history. | Clarify that Cooking Studio accepts both curated catalogue recipes and personal recipes via immutable session snapshots. |
| **§9 Cookbook and Meal Planner** | Cooking History is newest first; each attempt separate; notes remain when recipe is unavailable. | Document Cooking History resolution for personal recipes (active, edited, soft-deleted, or purged). |
| **§11 Database Schema — 18 Tables** | 18 normalized IndexedDB tables (Dexie v2). | Amend to **19 Tables** (Dexie v3) adding `19. personalRecipes`. |
| **§12 & §12.1 Relationships & Indexes** | Defines indexes and uniqueness across 18 tables. | Add `personalRecipes` indexes (`recipeId`, `name`, `deletedAt`, `updatedAt`), disjoint ID namespace (`myrec_*`), and `personalRecipes → cookingSessions / cookingHistory` preservation rules. |
| **§13.2 Deletion and Restoration Rules** | Covers Collections, Sessions, History, Meal Planner, Shopping List, and 30-day expiry. | Add `Delete personal recipe` rule: confirm via dialog, soft-delete into 30-day Recently Deleted, preserve completed `cookingHistory` and `cookingSessions` snapshots untouched. |
| **§15 Testing, Quality and Performance** | Playwright journeys cover Cookbook, Cooking Studio, Shopping List, Settings, Backup/Import, Recently Deleted. | Add `My Recipes` creation, Cooking Studio execution, and Cooking History preservation checks. |
| **§18 Deferred Scope and Explicit Guardrails** | Lists `"Custom recipe editor | Not V1."` | Revise to `"Curated recipe editing / community recipe publishing | Not V1 (personal local-only recipes permitted in My Recipes)"`. |

---

## 3. Existing Codebase Architecture Audit

### 3.1 My Cookbook Architecture

| File | Current Behaviour | Reuse / Extension Findings |
|---|---|---|
| `src/features/cookbook/CookbookPage.tsx` | Single personal library hub with 5 accessible URL-synchronized WAI-ARIA tabs (`?tab=`): `Collections` (default), `Favourites`, `Notes`, `Ratings`, `History`. Roving `ArrowLeft`/`ArrowRight`/`Home`/`End` keyboard navigation and horizontal `overflow-x-auto` tab bar. | Naturally supports adding a 6th tab `My Recipes` (`?tab=my-recipes`) with badge count and zero breaking changes to existing tabs. |
| `src/constants/routes.ts` | Defines `COOKBOOK_TAB_IDS` (`['collections', 'favourites', 'notes', 'ratings', 'history']`), `parseCookbookTabParam`, `buildCookbookPath`, `buildCookbookCollectionPath`, `CATALOGUE_RECIPE_ID_PATTERN = /^cb-in-\d{5,}$/`. | Extend `COOKBOOK_TAB_IDS` with `'my-recipes'`; add `PERSONAL_RECIPE_ID_PATTERN`, `isPersonalRecipeId`, `ROUTES.MY_RECIPE_NEW`, `ROUTES.MY_RECIPE_DETAIL`, `ROUTES.MY_RECIPE_EDIT`, `buildMyRecipeDetailPath`, and `resolveRecipeDetailPath`. |
| `src/features/cookbook/hooks/useCookbookData.ts` | Loads collections, memberships, notes, ratings, history, and linked session notes in one parallel batch (`Promise.all`), handles optimistic revisions, Undo toasts, and cross-tab/same-tab sync. | Extend to load active `personalRecipes` (and completed session snapshot names for deleted personal-recipe history fallback), or add a dedicated `usePersonalRecipes` hook integrated cleanly with `CookbookPage`. |
| `src/features/cookbook/components/CookingHistorySection.tsx` | Renders completed cooks newest first. Currently looks up `recipeById.get(entry.recipeId)` (curated catalogue only) and links unconditionally to `buildRecipeDetailsPath(entry.recipeId)`. | Must resolve personal recipes via `personalRecipeById` (linking to `/cookbook/my-recipes/:recipeId` with a `"My Recipe"` badge) and fall back to session snapshot title + `"My Recipe (Deleted)"` when deleted — never showing a broken `/recipes/myrec_...` link. |
| `src/features/cookbook/components/PersonalNotesSection.tsx` & `PersonalRatingsSection.tsx` | Both currently resolve titles via `recipeById` and offer `RecipePickerDialog` searching only the curated `DiscoverySearchEngine`. | Untouched unless Product Owner opts into recipe-wide notes/ratings for personal recipes (open decision **MR-D7**). |
| `src/features/cookbook/components/FavouritesSection.tsx` & `CollectionsSection.tsx` | Saved catalogue recipes and user collections. | Must remain completely intact and unaffected. |

### 3.2 Curated Recipe Catalogue & Discovery Independence Audit

| Module / Path | Data Source | Independence Verification |
|---|---|---|
| `data/raw/IndianFoodDatasetCSV.csv` & `recipe-data/**` | Immutable bundled CSV + 11 recipe chunks + search/matching indexes + reference data. | **100% Untouched.** |
| `src/services/catalogue/catalogueLoader.ts` | Loads static JSON chunks & discovery bundle over `BASE_URL`. | **100% Untouched.** |
| `src/services/search/searchEngine.ts` & `src/features/search/SearchPage.tsx` | Indexes only `search-index.json` (2,594 curated recipes). | **100% Untouched** — personal recipes can never appear in Search. |
| `src/features/explore/ExplorePage.tsx` & `src/services/explore/*` | Reads only `search-index.json` and featured collection rules. | **100% Untouched** — personal recipes can never appear in Explore or recommendations. |
| `src/features/what-can-i-cook/WhatCanICookPage.tsx` & `src/services/ingredients/matchingEngine.ts` | Reads only `matching-index.json` (28,924 curated ingredient rows). | **100% Untouched** — personal recipes can never appear in What Can I Cook?. |
| `src/features/recipe-details/RecipeDetailsPage.tsx` & `useRecipeDetails.ts` | Strictly validates `isValidCatalogueRecipeId(recipeId)` (`/^cb-in-\d{5,}$/`). | **100% Untouched** — curated Recipe Details stays strictly isolated. |
| `src/features/meal-planner/**` | Uses curated catalogue + `customMeals` (lightweight meal labels). | **100% Untouched** (unless future scope changes). |

### 3.3 Cooking Studio & Sessions Architecture Audit

| File | Audit Finding | Required Integration Touchpoint |
|---|---|---|
| `src/hooks/useCookingSession.ts` (`buildSnapshotForRecipeId`, lines 590–615) | Loads recipe via `loadRecipeById(targetRecipeId)` + discovery bundle, then calls `buildRecipeSnapshot(...)`. On `exitCooking` / `exitWithoutSaving`, returns `buildRecipeDetailsPath(recipeId, { servings })`. | Branch on `isPersonalRecipeId(targetRecipeId)`: load from `personalRecipesRepository.getById(targetRecipeId)` and build snapshot via `buildPersonalRecipeSnapshot(...)`. Use `resolveRecipeDetailPath(recipeId, { servings })` for exit URLs. |
| `src/services/cooking/snapshotBuilder.ts` | `buildRecipeSnapshot` maps `FullCatalogueRecipe` → `CookingSessionRecipeSnapshot` (`snapshotVersion: 1`). Flat 1:1 zero-dependency `tasks` mirroring `steps`. | Add pure `buildPersonalRecipeSnapshot(personalRecipe, selectedServings)` producing an exact schema-valid `CookingSessionRecipeSnapshot` (`catalogueVersion: 'personal-v1'`, `allergenInfo.canGuaranteeAllergySafety: false`, `hasUnresolvedOrAmbiguousIngredients: true`). |
| `src/features/cooking-studio/CookingStudioPage.tsx` | Calls `buildRecipeDetailsPath(recipeId)` on `PreparationScreen` cancel and `ActiveSessionConflictDialog` back button (lines 140, 152). | Replace with `resolveRecipeDetailPath(recipeId, ...)`. |
| `src/features/cooking-studio/components/SessionRecoveryErrorState.tsx` | Both `SessionRecoveryErrorState` (line 30) and `SessionCompletedView` (line 272) link to `buildRecipeDetailsPath(recipeId)` ("Back to Recipe Details"). | Use `resolveRecipeDetailPath(recipeId, ...)` and adapt button copy cleanly ("Back to My Recipe" / "Back to My Recipes" when personal). |
| `src/features/cooking-studio/components/CookingIngredientsPanel.tsx` | Renders `snapshot.ingredients` via `scaleRecipeIngredients` and evaluates allergies via `evaluateSnapshotAllergies(snapshot, activeUserAllergies)`. | Works out of the box! When `ingredientId: null` and `quantityType: 'unspecified'`, `scaleRecipeIngredients` preserves original text without inventing math; allergy panel honestly displays *"Incomplete allergy information"* + safety disclaimer for free-text custom ingredients. (Exact scaling behavior depends on **MR-D6**.) |
| `src/hooks/useActiveCookingSession.ts` & `ActiveCookingSessionBar.tsx` | Derives `recipeName` from `session.recipeSnapshot.name` and `resumePath` from `buildCookingStudioPath(session.recipeId, { sessionId })`. | **Works automatically with zero changes!** |
| `src/database/repositories/cookingSessionsRepository.ts` & `cookingHistoryRepository.ts` | Both use `nonEmptyIdSchema` for `recipeId` (no `cb-in-` restriction). `completeSession()` atomically marks session `Completed` and inserts one `cookingHistory` row. | Works natively with `myrec_*` IDs! Optionally persist `recipeNameSnapshot` on `CookingHistoryRecord` (or read linked `cookingSessions.recipeSnapshot.name`) for resilient history display after deletion. |

### 3.4 Database, Concurrency, Recovery & Backup Audit

| File | Current State | Impact of Adding `personalRecipes` |
|---|---|---|
| `src/database/types.ts` | `DATABASE_SCHEMA_VERSION = 2` (18 tables, 13 soft-deletable). | Bump to `DATABASE_SCHEMA_VERSION = 3` (19 tables, 14 soft-deletable); add `PersonalRecipeRecord`, `PersonalRecipeIngredient`, `PersonalRecipeStep`. |
| `src/database/db.ts` | Declares `version(1)` (`SCHEMA_V1_STORES`) and `version(2)` (`SCHEMA_V2_STORES`). | Preserve `version(1)` and `version(2)` intact; add `version(3)` (`SCHEMA_V3_STORES` appending `personalRecipes: 'recipeId, name, deletedAt, updatedAt'`). |
| `src/database/schemas.ts` | Zod schemas & `TEXT_LIMITS`. | Add `personalRecipe*` text limits, `personalRecipeIngredientSchema`, `personalRecipeStepSchema`, `personalRecipeRecordSchema`; extend `softDeletableTableNameSchema` & `revisionedTableNameSchema`. |
| `src/database/concurrency.ts` | `VALID_DATABASE_TABLES` Set (18 tables). | Add `'personalRecipes'` so `BroadcastChannel` cross-tab notifications are accepted. |
| `src/database/recentlyDeleted.ts` | Exhaustive switches across `SoftDeletableTableName` + `resetAllPersonalData`. | Register `personalRecipes` in recovery tables, restore, purge, conflict check, and `resetAllPersonalData` (all 19 tables). |
| `src/services/backup/backupSchema.ts` & `backupEngine.ts` | Currently exports `schemaVersion: 2` (15 user tables) and supports importing `schemaVersion: 1 | 2`. | Export `schemaVersion: 3` (16 user tables including `personalRecipes`); support importing **`schemaVersion: 1 | 2 | 3`** with omitted `personalRecipes` defaulting to `[]` for `v1`/`v2` backups! |
| `src/features/settings/hooks/useDataManagement.ts` | Maps `SoftDeletableTableName` → `TABLE_DISPLAY_LABELS`. | Add `personalRecipes: 'Personal Recipe'`. |

### 3.5 Reusable UI Components & Existing Patterns

All visual primitives required by **My Recipes** already exist — **zero new npm dependencies are needed**:
- Layout & Headers: `Container`, `PageHeader` (with `backTo` & `actions`), `Surface`, `Badge`.
- Forms & Controls: `FormField`, `Input`, `Button`, `UnsavedChangesDialog`, `ConfirmDialog`.
- States & Feedback: `EmptyState`, `ErrorState`, `PageSkeleton`, `showSuccessToast`, `showErrorToast`, `showWarningToast`, `showUndoToast`.
- Card Menu & Reordering Patterns: `ListCardMenu` (proven accessible WAI-ARIA `role="menu"` three-dot menu from Shopping List) and accessible `ArrowUp`/`ArrowDown` row reordering buttons from `MealPlanEntryRow.tsx`.
- Styling Tokens: `src/styles/tokens.css` (Playfair Display headings, Inter body, warm ivory/beige card gradients, terracotta accents, sage secondary accents, WCAG 2.2 AA verified contrast).

---

## 4. Risks, Constraints & Technical Gaps

| Risk / Gap | Severity | Mitigation |
|---|---|---|
| **Broken Cooking History links after personal recipe deletion:** `CookingHistorySection` currently resolves titles only from `recipeById` (curated catalogue) and links to `/recipes/:recipeId`. | **High** | Resolve personal recipe titles via active `personalRecipes` first, then fall back to `cookingSessions.recipeSnapshot.name` (and optional `recipeNameSnapshot` on `CookingHistoryRecord`). Render deleted personal recipes with a non-clickable `Personal Recipe (Deleted)` badge; restoring the recipe from Recently Deleted reconnects the live link automatically. |
| **Broken Cooking Studio exit/completion links:** `CookingStudioPage`, `useCookingSession`, and `SessionCompletedView` currently hardcode `/recipes/:recipeId`. | **High** | Introduce `resolveRecipeDetailPath(recipeId, options?)` routing `myrec_*` to `/cookbook/my-recipes/:recipeId` and `cb-in-*` to `/recipes/:recipeId`. |
| **Editing a personal recipe while an active Cooking Studio session exists:** Could create inconsistency between live editor and running session. | **Medium** | Preserve Blueprint §13.3 invariant: active sessions keep their immutable start-time `recipeSnapshot`; edits apply only to future sessions (never overwriting an in-progress cook). |
| **Legacy `v1` and `v2` JSON Backup Compatibility:** Bumping `DATABASE_SCHEMA_VERSION` to `3` must not break existing backups. | **High** | Support `schemaVersion: 1 | 2 | 3` in `backupSchema.ts`, defaulting missing `personalRecipes` to `[]` for `v1`/`v2` files while requiring it strictly on `v3` files. Test all three backup versions in `backupEngine.test.ts`. |
| **Dexie `v1 → v2 → v3` Upgrade Data Loss:** Incorrect Dexie version definitions could corrupt existing stores. | **High** | Keep `version(1)` and `version(2)` completely intact and additive-only in `version(3)`. Add automated `v2 → v3` (and `v1 → v3`) upgrade tests in `db.test.ts`. |
| **Free-Text Ingredient Scaling Ambiguity:** User-entered quantities like `"a pinch"`, `"2 medium"`, or `"1/2 cup"` cannot always be reliably converted without guessing. | **Medium** | Keep quantities lossless; never fabricate parsed numbers (Blueprint §1.3). Resolve exact scaling behavior with Product Owner in **MR-D6**. |
| **User-Facing Clarification Copy & Terminology:** Proposed sentence references `"recipe recommendations"` while Cooking Buddy's UI labels are Explore, Search, and What Can I Cook?. | **Low** | Proposed wording is clear, friendly, and accurate; recommend keeping verbatim (or noting optional `"What Can I Cook?"` alignment if preferred). Place as a subtle info notice in both the editor form and My Recipes header. |
| **Existing Test Count Assertions:** `db.test.ts` asserts `18` tables, `schemas.test.ts` asserts `13` soft-deletable tables, and `tests/e2e/cookbook.spec.ts` asserts `5` My Cookbook tabs. | **Low** | Update only those exact count assertions in Unit 2 while adding comprehensive My Recipes unit, migration, backup, component, and Playwright E2E suites. |

---

## 5. Existing Functionality That Must Remain Untouched

- `data/raw/IndianFoodDatasetCSV.csv` and `data/raw/source-provenance.json`
- `recipe-data/**` (manifest, 11 recipe chunks, search/matching indexes, reference data)
- `scripts/recipe-processing/**`
- `public/assets/illustrations/**` and `src/data/*Illustration*.json`
- `src/features/explore/**`, `src/features/search/**`, `src/features/what-can-i-cook/**`, `src/features/recipe-details/**`, `src/features/meal-planner/**`, `src/features/shopping-list/**`
- `src/services/catalogue/**`, `src/services/search/**`, `src/services/explore/**`, `src/services/ingredients/matchingEngine.ts`
- `src/components/navigation/DesktopTopNav.tsx` and `MobileBottomNav.tsx` (5 locked primary nav destinations)
- `package.json` and `package-lock.json` (zero new dependencies)
