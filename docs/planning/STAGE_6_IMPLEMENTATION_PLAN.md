# Cooking Buddy — Stage 6 Implementation Authorization Plan (Recipe Details)

- **Document ID:** CB-S6-IP-001
- **Version:** 1.0
- **Status:** Ready for Implementation Authorization (Not Yet Authorized)
- **Date:** 11 December 2026
- **Milestone:** M5 — Recipe Experience (Stage 6: Recipe Details)
- **Governing Authorities:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, `docs/decisions/STAGE_6_DECISION_LOG.md`, `docs/planning/IMPLEMENTATION_READINESS_PLAN.md`

---

## 1. Scope & Non-Negotiable Boundaries

### In Scope (Stage 6 — Recipe Details / Milestone M5)
- Complete responsive **Recipe Details** page at `/recipes/:recipeId` with sticky 4-section navigation (`Overview | Ingredients | Allergy Information | Instructions`), `>=1024px` side-by-side overview, and `<1024px` stacked image-first layout (`S6-D1`).
- Lazy per-recipe loading from existing curated chunks (`recipe-data/recipes/recipes-001.json`–`recipes-011.json`), strict full-recipe Zod validation, and lazy reference loaders for `ingredient_allergen_mappings.json` and `substitutions.json` without downloading `matching-index.json`.
- Deterministic **Quantity Scaling & Measurement System** service (`src/services/ingredients/quantityScaler.ts`) covering all `7` `QuantityType` values, `1`–`100` serving adjustment initialized from `?servings=N` or `recipe.servings`, original-quantity retention for nonlinear ingredients with clearly labelled generic guidance, D04 same-dimension unit display conversions (`metric`, `imperial`, `indian`), and full original-value preservation (`S6-D2`, `S6-D3`, `S6-D4`, `S6-D11`).
- **Ingredient Analysis** positioned immediately after Overview, reusing Stage 5's `matchingEngine.ts`, `unitConverter.ts`, and read-only in-memory session state from `useWhatCanICook.ts` to render `available`, `missing`, `substituted`, `shortage`, and exact `Unable to verify quantity` states (with a helpful What Can I Cook? prompt when no ingredients are selected).
- Detailed per-ingredient **Allergy Information** evaluation (`src/services/allergy/evaluateRecipeAllergies.ts`) distinguishing `verified` conflicts, `needs_review`/incomplete uncertainty warnings, `no listed conflict detected`, and zero-configured-allergies states, always showing the persistent cross-contamination disclaimer (`canGuaranteeSafety: false`), surfacing the V1.0 coconut policy note where applicable, and keeping D02 disliked ingredients strictly separate (`S6-D5`).
- Verbatim **Instructions & Provenance** rendering with single-block display (extensible for future structured steps/durations/tips/warnings/ingredient references), inline English/Hindi toggle for the `14` genuinely translated recipes, omission of missing fields, and compact Source & Provenance disclosure citing CC0 1.0 and marking raw `Diet` as unverified (`S6-D6`).
- **Not Found** vs. **Recipe Unavailable** differentiation preserving all active, historical, and soft-deleted personal records with zero automatic orphan cleanup (`S6-D7`).
- **Save to Cookbook** (`FavouriteButton` via `useFavourites()` + independent multi-collection `SaveToCookbookPanel` with inline collection creation and Undo) and **Personal Notes** (`RecipeNotesPanel` with plain-text CRUD, Undo, unsaved-change warning, and D05 revision safety, plus read-only display of an existing private personal rating) (`S6-D8`, `S6-D9`).
- **Cooking Studio Handoff Contract** (`?servings=N` for new sessions, `?sessionId=...` for resuming existing active/paused sessions, graceful invalid/unavailable session parameter handling) tested thoroughly **without modifying `src/features/cooking-studio/CookingStudioPage.tsx`** (`S6-D10`).

### Explicitly Out of Scope (Non-Goals & Later Stages)
- **Stage 7 (Cooking Studio):** Modifying `CookingStudioPage.tsx`, task DAG execution, timers, Web Locks (`D12`), clock-safe timer recovery (`D13`), session creation/autosave/completion, or `sessionNotes` editing.
- **Stage 8 (My Cookbook):** Full Cookbook browsing page, collection renaming/deletion, 2×2 collage cover generation, custom cover `Blob` upload, rating creation/editing/deletion UI, or Cooking History page.
- **Stage 9 (Meal Planner & Settings):** Meal Planner entry creation/editing, Settings forms for allergies/dislikes/preferences/measurement system/notifications, JSON backup/restore (`D11`), or Recently Deleted management page.
- **Explicit V1.0 Exclusions (Blueprint §2.1, §18):** Nutrition section, Equipment/utensil tracking, functional Shopping List or recipe-to-list action, public ratings/reviews/popularity, dietary filter badges (`D07` disabled), custom recipe editor, recipe photography (stock/third-party/AI), dark mode, PWA offline-reopening guarantees (V1.5), runtime AI/LLM/ML, accounts, authentication, backend services, and cloud sync.
- **Dependencies:** Zero new npm dependencies required.
- **Catalogue / Raw Data:** Zero modifications to `data/raw/IndianFoodDatasetCSV.csv`, `recipe-data/*`, or `scripts/recipe-processing/*`.

---

## 2. Database & Schema Impact Assessment

- **Migration required:** **None.** `CookingBuddyDB` remains at `DATABASE_SCHEMA_VERSION = 1` with all `16` existing tables and indexes completely unchanged.
- **Verified existing indexes reused by Stage 6:**
  - `collectionRecipes`: already indexed on `recipeId` and `[collectionId+recipeId]`.
  - `personalNotes`: already indexed on `recipeId`, `updatedAt`, `deletedAt`.
  - `personalRatings`: already indexed on `recipeId`, `deletedAt`.
  - `cookingSessions`: already indexed on `recipeId`, `status`, `lastUpdatedAt`, `deletedAt`.
  - `cookingHistory`: already indexed on `recipeId`, `completedAt`, `deletedAt`.
  - `favourites`: primary key `recipeId`, indexed on `deletedAt`.
- **Additive read-only repository helpers (zero write-path or schema changes):**
  1. `collectionsRepository.listMembershipsByRecipeId(recipeId)` — active `collectionRecipes` rows for a recipe.
  2. `cookingSessionsRepository.listActiveOrPausedByRecipeId(recipeId)` — active/paused non-deleted sessions ordered with `Active` first, then `lastUpdatedAt` descending.
  3. `cookingSessionsRepository.getResumableSession(sessionId, recipeId)` (or pure validation helper over `getById`) — validates whether a requested `sessionId` exists, is non-deleted, belongs to `recipeId`, and is resumable (`Active` or `Paused`).
  4. `hasAnyLocalPersonalDataForRecipe(database, recipeId)` — read-only check across `favourites`, `collectionRecipes`, `personalNotes`, `personalRatings`, `cookingHistory`, and `cookingSessions` (including soft-deleted records where supported) to support `S6-D7` without deleting or mutating any record.

---

## 3. Reconciled Requirements Traceability Matrix

All Stage 6 requirements are resolved against Blueprint v1.0, Phase 2 Decision Log, and approved `S6-D1`–`S6-D11` (zero unresolved product decisions remain):

| ID | Requirement & Authority | Status | Existing Reusable Assets | Stage 6 Deliverable |
|---|---|---|---|---|
| R01 | Single scrolling page, sticky 4-section nav (`Overview \| Ingredients \| Allergy Information \| Instructions`), `1024px` desktop breakpoint (`§5.4`, `S6-D1`) | New UI | `Container`, `Surface`, `RecipePlaceholderImage`, `tokens.css` | `RecipeDetailsPage`, `StickySectionNav`, `RecipeOverviewSection` |
| R02 | Lazy full-recipe loading + strict Zod validation + allergen mappings & substitutions loaders (`§6.4`, `§14.2`) | Extend | `catalogueLoader.ts` (`loadDiscoveryBundle`, `loadRecipeChunk`) | `loadRecipeById`, `fullRecipeSchema`, `loadAllergenMappings`, `loadSubstitutions` |
| R03 | Serving adjuster `1`–`100`, `?servings=N` init, invalid fallback, reset, never alters `defaultServings` (`§7.2`, `D04`, `S6-D2`) | New Logic + UI | `servingsSchema` (`1..100`) | `parseServingsParam`, `ServingsControl` |
| R04 | Deterministic scaling (`exact`, numeric `approximate`, `range`, non-scalable types, nonlinear retains original + generic guidance) (`§7.2`, `S5-D5`, `S6-D3`) | New Service | `unitConverter.ts` (`S5-D2`) | `src/services/ingredients/quantityScaler.ts` |
| R05 | D04 `measurementSystem` display conversion (`metric`, `imperial`, `indian`), same-dimension only, cooking-friendly rounding, originals preserved (`§7.2`, `D04`, `S6-D4`) | New Service | `unitConverter.ts` (`convertQuantity`, `UNIT_DEFINITIONS`) | `quantityScaler.ts` measurement formatter |
| R06 | Ingredient Analysis immediately after Overview reusing Stage 5 matching (`available`, `missing`, `substituted`, `shortage`, `Unable to verify quantity`) (`§5.4`, `§7.2`–`§7.3`, `S5-D3`, `S5-D6`) | Extend + New UI | `matchingEngine.ts`, `unitConverter.ts`, `useWhatCanICook.ts`, `IngredientChip` | `analyzeRecipeIngredients`, `getWhatCanICookSessionState()`, `IngredientAnalysisSummary`, `IngredientsSection` |
| R07 | Ingredient row display: adjusted prominent, original secondary when changed, `originalText`, `prepNote`, `Optional` badge, match/allergy cues, separate D02 dislikes (`§5.4`, `§6.4`, `D02`, `S6-D11`) | New UI | `IngredientChip`, `Badge`, `evaluateRecipeDislikes` | `IngredientsSection` |
| R08 | Detailed Allergy Information: `verified` conflict vs `needs_review` uncertainty vs `no listed conflict` vs zero-allergies + Settings link, persistent disclaimer, coconut note, dislikes separate (`§5.4`, `§14.3`, `D02`, `S6-D5`) | Extend + New UI | `evaluateCardAllergy.ts`, `allergens.json`, `DatabaseProvider.allergies` | `evaluateRecipeAllergies.ts`, `AllergyInformationSection`, Overview allergy banner |
| R09 | Instructions & Provenance: single block + extensible structured steps, 14 Hindi/English toggles, omit missing fields, CC0 1.0 & unverified `Diet` disclosure (`§5.4`, `§6.1`–`§6.4`, `D07`, `S6-D6`) | New UI | `FullCatalogueRecipe.source` (15 verbatim CSV fields) | `InstructionsSection` |
| R10 | Invalid/malformed ID → Not Found; valid missing ID → Recipe Unavailable preserving active + historical/soft-deleted personal records, zero orphan cleanup (`§4.2`, `§13.2`, `S6-D7`) | New Logic + UI | `NotFoundPage`, `EmptyState`, Stage 2 repositories | `isValidCatalogueRecipeId`, `hasAnyLocalPersonalDataForRecipe`, `RecipeUnavailableState` |
| R11 | Save to Cookbook: independent Favourite + multi-collection picker + inline collection creation + Undo (`§5.4`, `§5.5`, `§9`, `S6-D8`) | Extend Repo + New UI | `useFavourites`, `FavouriteButton`, `collectionsRepository`, `ResponsivePanel`, `restoreRecentlyDeletedRecord` | `listMembershipsByRecipeId`, `SaveToCookbookPanel` |
| R12 | Personal Notes CRUD (plain-text, timestamps, Undo, unsaved-change guard, D05 revision safety) + read-only private rating display (`§5.4`, `§5.5`, `§13.1`, `§14.2`, `D05`, `D06`, `S6-D9`) | Reuse Repo + New UI | `personalNotesRepository`, `personalRatingsRepository`, `ResponsivePanel`, `UnsavedChangesDialog` | `useRecipePersonalData`, `RecipeNotesPanel`, Overview private rating badge |
| R13 | Cooking Studio handoff (`?servings=N` / `?sessionId=...`), graceful invalid/unavailable session handling, without modifying Stage 7 placeholder (`§5.4`, `§7.2`, `§8.4`, `S6-D10`) | Extend Route + Repo | `routes.ts`, `cookingSessionsRepository` | `buildCookingStudioPath`, `parseCookingStudioHandoffParams`, `listActiveOrPausedByRecipeId`, `getResumableSession` |
| R14 | Loading, retryable error, in-session offline continuity, WCAG 2.2 AA accessibility (`§4.2`, `§15.5`) | Reuse + New UI | `Skeleton`, `ErrorState`, `OfflineBanner`, `useOverlayBehavior`, `toast.ts` | `RecipeDetailsPage` states & E2E checks |

---

## 4. Architecture & Data Flow

```text
/recipes/:recipeId?servings=N
        │
        ▼
RecipeDetailsPage
 ├── useRecipeDetails(recipeId)
 │    ├── loadDiscoveryBundle() ──► searchIndex (recipeId → chunkId), dictionary, normalization, allergens
 │    ├── loadRecipeById(recipeId) ──► lazy single chunk load (~3 MB cached in chunkCache, validated via fullRecipeSchema)
 │    ├── loadAllergenMappings() ──► lazy ingredient_allergen_mappings.json (18 KB cached)
 │    ├── loadSubstitutions() ──► lazy substitutions.json (766 B cached; never downloads matching-index.json)
 │    └── If recipe === null:
 │         ├── Valid ID format (^cb-in-\d{5,}$) OR local personal data exists ──► RecipeUnavailableState
 │         └── Otherwise ──► Recipe Not Found state
 │
 ├── useDiscoveryContext() + useFavourites()  (existing DatabaseProvider + BroadcastChannel)
 │    └── preferences (measurementSystem, dislikedIngredients), allergies, favourites
 │
 ├── useRecipePersonalData(recipeId)  (subscribed to dbChangeNotifier)
 │    ├── collectionsRepository (listActive, listMembershipsByRecipeId, add/remove + Undo, createCollection)
 │    ├── personalNotesRepository (listByRecipeId, create, update w/ expectedRevision, softDelete + Undo)
 │    ├── personalRatingsRepository (getActiveByRecipeId — read-only display)
 │    └── cookingSessionsRepository (listActiveOrPausedByRecipeId — Start vs Resume CTA contract)
 │
 └── Pure Deterministic Services (zero side effects, 100% unit-testable)
      ├── quantityScaler.ts ──► scaled/converted/retained ingredient quantities + nonlinear generic guidance
      ├── matchingEngine.ts (analyzeRecipeIngredients) + getWhatCanICookSessionState()
      ├── evaluateRecipeDislikes() ──► neutral D02 notice (strictly outside Allergy Information)
      └── evaluateRecipeAllergies.ts ──► verified conflicts, needs_review uncertainty, coconut note, disclaimer
```

---

## 5. Four-Unit Implementation Breakdown (Exact Order)

### Unit 1 — Loaders, Strict Types, Pure Scaling / Matching / Allergy Engines & Repo Read Helpers
- **Objective:** Establish all deterministic business logic, strict full-recipe validation, lazy reference loaders, and additive read-only repository helpers with comprehensive unit tests.
- **Files to Modify:**
  - `src/types/catalogue.ts` — Strongly type `FullCatalogueRecipeStep`, `FullCatalogueRecipeTask`, `CatalogueAllergenMappingEntry`, `CatalogueAllergenMappingsFile`, `UnresolvedAllergenPolicyNote`.
  - `src/services/catalogue/catalogueLoader.ts` — Add `fullRecipeSchema`, `loadRecipeById(recipeId)`, `loadAllergenMappings()`, `loadSubstitutions()`, cache accessors, and reset hooks.
  - `src/services/ingredients/matchingEngine.ts` — Extract and export single-recipe `analyzeRecipeIngredients(...)` reusing exact Stage 5 deduplication, substitution, and `compareAvailableToRequirements` semantics without changing `matchRecipesByIngredients`.
  - `src/services/ingredients/index.ts` — Re-export `quantityScaler` and `analyzeRecipeIngredients`.
  - `src/services/allergy/index.ts` — Re-export `evaluateRecipeAllergies`.
  - `src/hooks/useWhatCanICook.ts` — Export read-only `getWhatCanICookSessionState()`.
  - `src/database/repositories/collectionsRepository.ts` — Add `listMembershipsByRecipeId(recipeId)`.
  - `src/database/repositories/cookingSessionsRepository.ts` — Add `listActiveOrPausedByRecipeId(recipeId)` and `getResumableSession(sessionId, recipeId)`.
- **Files to Create:**
  - `src/services/ingredients/quantityScaler.ts` + `src/services/ingredients/quantityScaler.test.ts`
  - `src/services/allergy/evaluateRecipeAllergies.ts` + `src/services/allergy/evaluateRecipeAllergies.test.ts`
- **Tests to Update:**
  - `src/services/catalogue/catalogueLoader.test.ts`
  - `src/services/ingredients/matchingEngine.test.ts`
  - `tests/integration/database.test.ts`
- **Dependencies:** Existing Stage 2 repositories, Stage 4 `catalogueLoader.ts`, Stage 5 `unitConverter.ts` and `matchingEngine.ts`.
- **Gate:** `npm run typecheck && npm run test` passes with all Stage 1–5 tests untouched and green.

---

### Unit 2 — Route Handoff Contract & Recipe Details Data / Personal-State Hooks
- **Objective:** Implement the Cooking Studio handoff URL contract (without modifying `CookingStudioPage.tsx`), recipe availability/unavailable resolution, and IndexedDB personal-data hooks with D05 revision conflict safety and cross-tab refresh.
- **Files to Modify:**
  - `src/constants/routes.ts` — Extend `buildCookingStudioPath(recipeId, options?: { servings?: number; sessionId?: string })`, add `parseServingsParam(raw)`, `parseCookingStudioHandoffParams(search)`, and `isValidCatalogueRecipeId(recipeId)`.
  - `src/constants/routes.test.ts` — Unit test all valid/invalid/malformed `?servings` and `?sessionId` handoff contracts.
- **Files to Create:**
  - `src/features/recipe-details/hooks/useRecipeDetails.ts` (and `useRecipeDetails.test.tsx`)
  - `src/features/recipe-details/hooks/useRecipePersonalData.ts` (and `useRecipePersonalData.test.tsx`)
- **Explicit Boundary:** `src/features/cooking-studio/CookingStudioPage.tsx` is **NOT** modified (`S6-D10`).
- **Dependencies:** Unit 1.
- **Gate:** All hook & route contract tests pass against `fake-indexeddb` with D05 stale-revision conflict and Undo restoration verified.

---

### Unit 3 — Recipe Details Page & Responsive Accessible Section Components
- **Objective:** Replace the `RecipeDetailsPage.tsx` Stage 1 placeholder with the complete, accessible, responsive 4-section Recipe Details UI and personal-data overlays.
- **Files to Modify:**
  - `src/features/recipe-details/RecipeDetailsPage.tsx`
- **Files to Create:**
  - `src/features/recipe-details/components/StickySectionNav.tsx`
  - `src/features/recipe-details/components/ServingsControl.tsx`
  - `src/features/recipe-details/components/RecipeOverviewSection.tsx`
  - `src/features/recipe-details/components/IngredientAnalysisSummary.tsx`
  - `src/features/recipe-details/components/IngredientsSection.tsx`
  - `src/features/recipe-details/components/AllergyInformationSection.tsx`
  - `src/features/recipe-details/components/InstructionsSection.tsx`
  - `src/features/recipe-details/components/SaveToCookbookPanel.tsx`
  - `src/features/recipe-details/components/RecipeNotesPanel.tsx`
  - `src/features/recipe-details/components/RecipeUnavailableState.tsx`
- **Dependencies:** Units 1–2, Stage 3 shared UI & overlays (`ResponsivePanel`, `IngredientChip`, `UnsavedChangesDialog`, `Skeleton`, `ErrorState`, `EmptyState`, `RecipePlaceholderImage`, `FavouriteButton`, `toast.ts`).
- **Gate:** `npm run typecheck && npm run lint && npm run format:check` passes cleanly.

---

### Unit 4 — Component Tests, Playwright Chromium E2E, Full Regression & Documentation
- **Objective:** Verify every functional, responsive, accessibility, persistence, and Stage 5 regression requirement end-to-end.
- **Files to Create:**
  - `src/features/recipe-details/RecipeDetailsPage.test.tsx`
  - `tests/e2e/recipe-details.spec.ts`
- **Files to Update (at Stage 6 closure):**
  - `docs/DEVELOPMENT_LOG.md` (record Stage 6 implementation & verification summary).
- **Gate:** Complete verification matrix passes (`npm run check`, `npm run test:e2e:chromium`, Python `32/32`, CSV + chunk SHA-256 checks).

---

## 6. Existing Services & Repositories to Reuse (Zero Duplication)

- **Services:** `catalogueLoader.ts`, `unitConverter.ts` (`S5-D2`), `matchingEngine.ts` (`S5-D3`/`S5-D4`/`S5-D6`), `evaluateCardAllergy.ts` (parity check), `toast.ts`.
- **Hooks & Providers:** `DatabaseProvider` / `useDatabaseContext`, `useDiscoveryContext`, `useFavourites`, `useCatalogue`, `useWhatCanICook` (session state reader), `useDocumentTitle`, `useMediaQuery`, `useUnsavedChangesWarning`.
- **Repositories:** `favouritesRepository`, `collectionsRepository`, `personalNotesRepository`, `personalRatingsRepository`, `cookingSessionsRepository`, `cookingHistoryRepository`, `settingsRepository`, `restoreRecentlyDeletedRecord`, `dbChangeNotifier`.
- **Components:** `Container`, `Surface`, `Badge`, `Button`, `Input`, `FormField`, `IngredientChip`, `ResponsivePanel`, `Dialog`, `ConfirmDialog`, `UnsavedChangesDialog`, `RecipePlaceholderImage`, `FavouriteButton`, `Skeleton`, `EmptyState`, `ErrorState`, `OfflineBanner`.

---

## 7. Remaining Technical Uncertainties to Verify Before / At Unit Start

All product decisions (`S6-D1`–`S6-D11`) are settled. Six narrow technical implementation details should be confirmed cleanly during Unit 1 / Unit 3 without altering product behavior:

1. **Detailed Mode Quantity Verification for Unscaled Nonlinear Ingredients:** Under `S6-D3`, nonlinear ingredients retain their original authored quantity when servings change (with generic guidance such as `Adjust to taste` / `Scale cautiously`). When a user in Detailed Mode changes servings (`selectedServings !== recipe.servings`), confirm whether Detailed Mode compares against the retained authored quantity (with the nonlinear guidance cue visible) or flags scaled nonlinear rows as `Unable to verify quantity` (since actual needed amount is user-discretionary). *Technical default to verify:* compare against the retained authored quantity when `selectedServings === recipe.servings`, and display `Unable to verify quantity` alongside the generic guidance when `selectedServings !== recipe.servings` so Detailed Mode never falsely asserts an exact shortage or sufficiency for a user-adjusted seasoning.
2. **Exact Canonical List for Nonlinear Ingredients:** Confirm the exact deterministic classifier over the `266`-ingredient dictionary: all `categoryId === 'cat-spices'` (`10,005` rows including salts, spice powders, whole spices, asafoetida), baking leaveners & concentrated extracts (`ing-baking-powder`, `ing-baking-soda`, `ing-active-dry-yeast`, `ing-fruit-salt`, `ing-vanilla-extract`, `ing-rose-water`), and hot chillies (`ing-green-chilli`, `ing-red-chilli-fresh`, `ing-red-chilli-dry`). Confirm standard main-body ingredients (`cat-baking` cocoa/chocolate, `cat-oils`, `cat-sweeteners`, `cat-condiments-sauces`) scale normally unless they are `to_taste`/`as_required`.
3. **Imperial Volume Unit-Selection Thresholds (`S6-D4`):** When converting `ml`/`L` to imperial culinary spoons/cups using `S5-D2` factors (`1 tsp = 5 ml`, `1 tbsp = 15 ml`, `1 cup = 240 ml`), confirm crisp threshold boundaries (`<15 ml → tsp`, `15–59 ml → tbsp`, `>=60 ml → cup`) and clean kitchen fraction snapping tolerance (`±0.02`).
4. **Responsive Sticky Header Height Offset (`S6-D1`):** Because `RootLayout.tsx` wraps its navigation bar on tablet widths (`640px`–`1023px`), confirm whether measuring `<header>` height via a lightweight `ResizeObserver` into a local CSS custom property (with safe CSS fallback) cleanly prevents sticky nav overlap and anchor heading clipping across `390px`, `640px`, `768px`, `1024px`, and `1440px`.
5. **Soft-Deleted Record Lookup for `S6-D7`:** Confirm that `hasAnyLocalPersonalDataForRecipe` inspects active AND soft-deleted records (via `database.<tableName>.where('recipeId').equals(recipeId).count()` plus `recentlyDeleted` snapshots where relevant) while presenting active records cleanly in `RecipeUnavailableState` and noting that recoverable records remain intact in local storage.
6. **Multiple Paused Sessions Selection (`S6-D10`):** Since §12.1 allows at most one `Active` session per recipe but permits multiple `Paused` sessions, `listActiveOrPausedByRecipeId` selects the `Active` session first and otherwise the most recently updated `Paused` session (`lastUpdatedAt` descending).

---

## 8. Testing, Stage 5 Regression & QA Plan

### Unit Tests (Vitest)
- `quantityScaler.test.ts`:
  - `exact`, numeric `approximate`, non-numeric `approximate`, `range`, `to_taste`, `as_required`, `unspecified`, `unknown`.
  - Nonlinear ingredients retain original authored quantity when scaled and emit clearly labelled generic guidance (`Adjust to taste` / `Scale cautiously`) with zero recipe-author attribution.
  - `metric`, `imperial`, `indian` measurement conversions strictly same-dimension (`S5-D2`), cooking-friendly rounding, zero volume↔mass conversions, original values preserved.
  - Boundary servings (`1`, `recipe.servings`, `100`, non-integer scale factors).
- `evaluateRecipeAllergies.test.ts`:
  - `verified` conflict with ingredient attribution, severity/notes, `evidenceNote`.
  - `needs_review` never elevated to confirmed conflict; emits uncertainty warning.
  - Combined `verified` + `needs_review` on the same recipe preserves both accurately.
  - `no listed conflict detected` (`canGuaranteeSafety === false`, disclaimer present).
  - Zero configured allergies explains state + Settings link + still lists recipe's mapped allergens.
  - Coconut policy note on all 4 coconut IDs (`0` tree-nut conflicts); D02 dislikes never included.
- `catalogueLoader.test.ts` (extended):
  - `loadRecipeById` single-chunk lazy fetch, caching, retry eviction on network/HTTP/schema failure, `null` for absent ID.
  - `loadAllergenMappings` and `loadSubstitutions` independent caching without fetching `matching-index.json`.
- `routes.test.ts` (extended):
  - `parseServingsParam` (`1..100` valid; `0`, `101`, `-3`, `2.5`, `abc`, empty fall back to `recipe.servings`).
  - `buildCookingStudioPath` (`?servings=N`, `?sessionId=...`) and `parseCookingStudioHandoffParams` (including invalid/malformed session ID fallback).
  - `isValidCatalogueRecipeId` (`cb-in-00001` valid; `not-a-recipe`, `../x`, empty invalid).

### Component & Integration Tests (React Testing Library + `fake-indexeddb`)
- `RecipeDetailsPage.test.tsx`, `useRecipeDetails.test.tsx`, `useRecipePersonalData.test.tsx`, `tests/integration/database.test.ts`:
  - All 4 sections + sticky nav + absence of Nutrition/Equipment/Shopping List UI.
  - Servings `1`–`100` stepper + `?servings=N` init + invalid URL fallback + reset + `preferences.defaultServings` untouched.
  - Ingredient Analysis immediately after Overview for active Quick Mode, Detailed Mode (including shortages & `Unable to verify quantity`), approved recipe-specific substitutions (via fixture), and empty selection prompt.
  - Hindi-translated recipe (`cb-in-00148`) English/Hindi toggle vs English-original recipe without toggle; Source & Provenance CC0 1.0 + unverified `Diet` label.
  - Invalid ID → Not Found; valid missing ID (with and without personal data) → Recipe Unavailable preserving favourites, collections, notes, ratings, history, and soft-deleted records with zero orphan cleanup.
  - Save to Cookbook: multi-collection assignment, inline collection creation with `TEXT_LIMITS` validation, Undo removal, zero auto-favouriting.
  - Personal Notes: create, edit, soft-delete + Undo, plain-text XSS safety, `UnsavedChangesDialog` on dirty close, D05 stale-revision conflict recovery; read-only private rating display when present.
  - Cooking Studio handoff links (`/recipes/:recipeId/cook?servings=N` and `?sessionId=...`) + invalid/unavailable session handling — asserting `CookingStudioPage.tsx` remains untouched.

### End-to-End Tests (Playwright Chromium — `tests/e2e/recipe-details.spec.ts`)
- Executed across **Desktop (`1440×900`)**, **Tablet (`768×1024`)**, and **Mobile (`390×844`)** with `0` console/page errors and `0` horizontal overflow:
  1. Explore → RecipeCard → Recipe Details lazy load, 4 sections, sticky nav jump & horizontal scroll on mobile.
  2. Servings scaling (`1`–`100`, nonlinear original retention + generic guidance, secondary original quantity) + Start Cooking navigation asserting exact `page.url()` (`?servings=N`) on untouched Stage 7 placeholder.
  3. Resume Cooking navigation (`?sessionId=...`) with seeded active/paused session in real IndexedDB.
  4. What Can I Cook? → Recipe Details Ingredient Analysis (Quick & Detailed Mode) → browser Back preserving selection.
  5. Save to Cookbook (inline collection creation + multi-collection toggle + independent Favourite + Undo) & Personal Notes persistence across full page reload in real IndexedDB.
  6. Allergy warnings (`verified` conflict, `needs_review` uncertainty, zero allergies → Settings link, coconut note, disclaimer) & separate D02 dislike badge.
  7. Hindi-translated recipe toggle (`cb-in-00148`), invalid ID Not Found, and valid missing ID Recipe Unavailable preserving seeded personal records.

### Mandatory Stage 5 & Full-Repository Regression Requirements
- All existing Stage 5 unit/component tests (`ingredientRecognizer.test.ts`, `unitConverter.test.ts`, `matchingEngine.test.ts`, `useWhatCanICook.test.tsx`, `WhatCanICookPage.test.tsx`) and `tests/e2e/what-can-i-cook.spec.ts` must continue passing with **zero weakened assertions** and **zero behavioural regression** on Quick/Detailed mode, duplicate-row aggregation, `AUD-03` `Quantity unverified`, D02 dislikes, and in-memory Back preservation.
- All Stage 1–4 Vitest tests, Playwright E2E specs (`smoke.spec.ts`, `shell.spec.ts`, `discovery.spec.ts`), Python `32/32` catalogue tests, and SHA-256 checks on `data/raw/IndianFoodDatasetCSV.csv` and all `11` recipe chunks must pass unchanged.

---

## 9. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Sticky section nav colliding with wrapped tablet header (`640–1023px`) | Calibrate top offset and `scroll-margin-top` dynamically/responsively and verify in Playwright at `390×844`, `768×1024`, and `1440×900`. |
| First-open ~3 MB chunk fetch delay or offline uncached chunk failure | Immediate structured skeleton; singleton `chunkCache`; evict rejected promise on failure with retryable `ErrorState`; never load `matching-index.json` on Recipe Details. |
| Stage 5 matching drift if logic is copied into Stage 6 | Share a single extracted `analyzeRecipeIngredients` implementation inside `matchingEngine.ts`. |
| Misrepresenting generic nonlinear guidance as author instruction | Explicitly label generic guidance (`Cooking guidance: Adjust to taste` / `Scale cautiously`) and retain original authored quantity untouched (`S6-D3`). |
| Cross-tab stale writes on Personal Notes (`D05`) | Enforce `expectedRevision` on all updates/deletes, subscribe to `dbChangeNotifier`, and surface non-destructive refresh guidance on `StaleRevisionError`. |
| Prematurely leaking Stage 7/8/9 scope | Keep `CookingStudioPage.tsx` untouched, keep personal rating read-only, omit Cookbook/Settings management UI, and enforce V1.0 guardrails in tests. |

---

## 10. Definition of Done (Milestone M5 Exit Gate)

1. All 11 approved decisions (`S6-D1`–`S6-D11`) are implemented faithfully with zero Blueprint contradictions.
2. Sticky 4-section navigation (`Overview | Ingredients | Allergy Information | Instructions`) and responsive layouts (`>=1024px` side-by-side; `<1024px` stacked image-first) pass desktop, tablet, and mobile verification with zero horizontal overflow.
3. Scaling (`1`–`100`, `?servings=N`, nonlinear original retention + generic guidance) and D04 measurement conversions (`metric` / `imperial` / `indian`) pass all unit tests while preserving original quantities and never altering `defaultServings`.
4. Ingredient Analysis reuses Stage 5 logic with zero Stage 5 regressions.
5. Allergy Information distinguishes `verified` conflicts, `needs_review` uncertainty, `no listed conflict`, and zero-configured states, always displays the cross-contamination disclaimer (`canGuaranteeSafety: false`), keeps D02 dislikes separate, and includes the V1.0 coconut note where applicable.
6. Instructions display single-block cleanly (extensible for structured steps), offer the Hindi/English toggle on the `14` translated recipes, omit missing fields, and disclose CC0 1.0 provenance + unverified `Diet`.
7. Not Found vs. Recipe Unavailable preserves all active, historical, and soft-deleted personal records with zero orphan cleanup.
8. Save to Cookbook (independent Favourite + multi-collection + inline creation) and Personal Notes (plain-text CRUD + Undo + revision safety + read-only rating) work end-to-end in real IndexedDB.
9. Cooking Studio handoff (`?servings=N` / `?sessionId=...`) is verified by unit, component, and E2E tests without modifying `CookingStudioPage.tsx`.
10. Zero Nutrition/Equipment/Shopping List/public-rating/photo/AI/backend additions; zero new npm packages; zero Dexie migrations; zero CSV/chunk changes.
11. `npm run check`, `npm run test:e2e:chromium`, Python `32/32` catalogue tests, and raw CSV + chunk SHA-256 checks all pass cleanly.

---

## 11. Git Execution & Verification Plan (For Future Authorized Execution Only)

*No Git operations are performed during planning. Upon explicit Product Owner authorization:*

1. **Preflight:** Confirm active branch `develop` at `e1da6ca` (`main` untouched at `f49ba0a`), inspect working tree, and create `feature/stage-6-recipe-details` from clean local `develop`.
2. **Implementation:** Execute Units 1 → 2 → 3 → 4 sequentially on `feature/stage-6-recipe-details`, validating each unit before proceeding.
3. **Verification Commands:**
   - `npm run check` (`typecheck`, `lint`, `format:check`, `vitest run`, `vite build`)
   - `npm run test:e2e:chromium` (all Stage 1–6 Playwright E2E specs)
   - `python3 -m unittest discover -s scripts/recipe-processing/tests -v` (`32/32` expected)
   - `shasum -a 256 data/raw/IndianFoodDatasetCSV.csv recipe-data/recipes/recipes-*.json` (confirm byte-identity)
   - `git diff --check`
4. **Review Gate:** Stop uncommitted on `feature/stage-6-recipe-details` with a complete Stage 6 implementation report for independent audit and Product Owner review before any commit, merge to `develop`, push, or Milestone M5 closure. Never touch `main`.
