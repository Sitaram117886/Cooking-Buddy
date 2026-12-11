# Cooking Buddy — Stage 6 Decision Log (Recipe Details)

- **Document ID:** CB-S6-DL-001
- **Version:** 1.0
- **Status:** Approved — Stage 6 Planning Baseline (Pending Implementation Authorization)
- **Date:** 11 December 2026
- **Approved:** 11 December 2026
- **Applies to:** Cooking Buddy V1.0 — Stage 6 (Recipe Details / Milestone M5: Recipe Experience)
- **Authority Hierarchy:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` and `docs/decisions/PHASE_2_DECISION_LOG.md`. Does not modify Phase 0 or Phase 2 locked requirements.

---

## 1. Verified Baseline

- **Git baseline:** `develop` at `e1da6ca` (`merge: integrate Stage 5 Ingredient Intelligence into develop`), working tree clean prior to Stage 6 planning docs, `main` untouched at `f49ba0a`.
- **Planned implementation branch (not yet created):** `feature/stage-6-recipe-details` from clean local `develop` (`e1da6ca`), created only upon explicit implementation authorization.
- **Source dataset:** `data/raw/IndianFoodDatasetCSV.csv` preserved byte-for-byte (SHA-256 `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`).
- **Curated recipe catalogue:** `recipe-data/manifest.json` (`catalogueVersion: "1.0.0"`, `schemaVersion: "1.0.0"`, `2,594` curated Approved recipes across `11` chunks, `28,924` ingredient rows, `14` Hindi-translated recipes, `67` allergen mappings: `51` `verified`, `16` `needs_review`, `0` `unverified`, `0` coconut-to-tree-nut mappings).
- **Database baseline:** `CookingBuddyDB` Dexie v1 (`16` normalized tables, existing indexes and repositories); **zero schema migration required for Stage 6**.

---

## 2. Formally Approved Stage 6 Decisions

### S6-D1 — Layout and Navigation

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §4.1, §5.4, §15.5; Decision D08
- **Decision:**
  - Implement Recipe Details (`/recipes/:recipeId`) as a single scrolling page with four sticky-navigation sections in exact Blueprint order:
    1. `Overview` (`#overview`)
    2. `Ingredients` (`#ingredients`, preceded immediately by Ingredient Analysis)
    3. `Allergy Information` (`#allergy-information`)
    4. `Instructions` (`#instructions`)
  - Desktop breakpoint is `1024px` (`lg`):
    - **Desktop (`>=1024px`):** Recipe artwork placeholder and overview metadata/actions sit side-by-side.
    - **Tablet (`640px`–`1023px`) and Mobile (`<640px`):** Stacked vertical layout with image first.
  - Sticky section navigation scrolls horizontally on narrow screens, highlights the active section as the user scrolls, applies appropriate anchor scroll offsets beneath the sticky application header, maintains `>=44px` touch targets, and respects `prefers-reduced-motion`.

### S6-D2 — Servings

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §7.2; Decision D04; `servingsSchema` (`1..100`)
- **Decision:**
  - Initialize Recipe Details servings from a valid `?servings=N` URL query parameter when present; otherwise default to `recipe.servings` (curated catalogue range `1`–`20`).
  - Allow integer serving adjustments from **`1` to `100`**, matching `servingsSchema` in `src/database/schemas.ts`.
  - Invalid, non-integer, out-of-range, or malformed `?servings` URL values fall back safely to `recipe.servings`.
  - Provide a clear reset action to return to `recipe.servings` whenever adjusted.
  - Changing servings on Recipe Details **never** modifies global `preferences.defaultServings` (which governs Meal Planner prefilling per D04).

### S6-D3 — Quantity Scaling

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §6.4, §7.2; Decisions S5-D2, S5-D5
- **Decision:**
  - Implement deterministic scaling in `src/services/ingredients/quantityScaler.ts`:
    - **`exact`:** Scale mathematically (`quantity * (selectedServings / recipe.servings)`).
    - **`approximate` (numeric):** Scale mathematically while explicitly retaining `approximate` status (241 catalogue rows, e.g., `1 pinch`).
    - **`range`:** Scale both `quantity` and `quantityMax` endpoints while preserving range semantics (111 catalogue rows).
    - **Non-numeric `approximate` (382 rows), `to_taste` (1,912 rows), `as_required` (571 rows), `unspecified` (1,089 rows), and `unknown` (0 rows):** Never scale mathematically; preserve original semantics verbatim.
  - **Nonlinear ingredients (e.g., salt, spices/masalas, leavening agents, concentrated baking extracts, hot chillies):**
    - **Retain their original authored quantities rather than automatically scaling them** when `selectedServings !== recipe.servings`.
    - Display clearly labelled **generic cooking guidance** such as `Adjust to taste` (salt/spices/chillies) or `Scale cautiously` (leaveners/extracts).
    - **Never** present generic guidance as recipe-author guidance or invent unverified nonlinear scaling curves.
  - Always preserve original authored quantities without mutating catalogue data.

### S6-D4 — Measurement Systems

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §7.2; Decisions D04, S5-D2
- **Decision:**
  - Respect the user's saved `preferences.measurementSystem` (`metric` | `imperial` | `indian`) strictly using existing Stage 5 same-dimension conversion constants (`src/services/ingredients/unitConverter.ts`):
    - **`metric`:** Convert supported imperial mass units (`oz`, `lb`) to `g` / `kg`; retain suitable culinary spoon/cup units (`tsp`, `tbsp`, `cup`) as authored.
    - **`imperial`:** Convert supported metric mass (`g`, `kg`) to `oz` / `lb` and metric volume (`ml`, `L`) to culinary `tsp` / `tbsp` / `cup`.
    - **`indian`:** Preserve authored units.
  - Apply sensible cooking-friendly rounding (clean kitchen fractions for spoons/cups/counts; practical decimals/whole units for metric weights/volumes).
  - **Never** infer volume-to-mass conversions, density tables, or unsupported unit conversions.
  - Always preserve original authored values and units as secondary reference when converted.

### S6-D5 — Allergy Information

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §6.4, §14.3; Decision D02; `recipe-data/allergens/ingredient_allergen_mappings.json`
- **Decision:**
  - Lazily load `recipe-data/allergens/ingredient_allergen_mappings.json` (`67` mappings: `51` `verified`, `16` `needs_review`, `0` `unverified`) and evaluate per-ingredient allergen relationships alongside `allergens.json` and `allergyPreferences`.
  - **Verified allergen conflicts (`verificationStatus === 'verified'`):** Display prominent, clear conflict warnings in Overview and the Allergy Information section, naming matched allergens, affected recipe ingredients, user severity/notes (if recorded), and `evidenceNote`.
  - **`needs_review` and incomplete mappings:** Must **never** be treated as confirmed conflicts; display clear uncertainty / verify-product-label warnings.
  - **Always display** the Allergy Information section and persistent cross-contamination disclaimer (`canGuaranteeSafety: false`; cross-contamination during farming, processing, packaging, or kitchen preparation cannot be ruled out).
  - When no user allergies are configured, clearly explain this, link to `/settings/allergies`, and still transparently list the recipe's mapped allergens.
  - Surface the documented V1.0 coconut policy note on coconut-containing recipes (`529` recipes) without classifying coconut as a tree nut (`alg-tree-nuts`).
  - Keep D02 disliked ingredients strictly separate from Allergy Information and allergy styling.
  - **Never** claim a recipe is allergy-safe or allergen-free.

### S6-D6 — Instructions and Provenance

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §6.1–§6.4; Decision D07
- **Decision:**
  - Display a single clean instruction block when no structured steps exist (`stepSplitBasis: 'single_unsplit_block'`, currently all `2,594` recipes in catalogue `1.0.0`), without artificially splitting sentences into invented steps.
  - Keep rendering extensible so multi-step recipes, step durations, ingredient references, tips, and warnings render automatically whenever present in future catalogue revisions or test fixtures.
  - Omit missing `description`, tips, warnings, and durations cleanly without fabricating placeholder copy.
  - Provide an inline **English Translation / Original Source (Hindi)** toggle whenever `source.Instructions.trim() !== source.TranslatedInstructions.trim()` (verified `14` genuinely Hindi-translated recipes), defaulting to English and preserving verbatim original text (with `Noto Sans Devanagari` font fallback).
  - Include a compact, collapsible **Source & Provenance** disclosure identifying the source dataset (`IndianFoodDatasetCSV.csv`, `Srno`, source URL) and CC0 1.0 public-domain attribution, and explicitly labelling the source-provided `Diet` value as **unverified** (D07; not a dietary filter or allergy guarantee).

### S6-D7 — Unavailable Recipes

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §4.2, §13.2
- **Decision:**
  - **Invalid or malformed recipe IDs** (not matching valid catalogue recipe ID format `^cb-in-\d{5,}$` and having no local personal records) display **Not Found** with recovery navigation to Explore and Search.
  - **Valid recipe IDs missing from the current catalogue** (matching `^cb-in-\d{5,}$`, or any ID referenced by local personal records) display **Recipe Unavailable**.
  - Preserve **all** associated local personal records without alteration: favourites, collection assignments, personal notes, personal ratings, cooking history, and active/paused cooking sessions — including historical and soft-deleted records wherever the existing IndexedDB model supports them.
  - **Zero automatic orphan cleanup.** If the recipe returns in a future catalogue update under the same stable `recipeId`, personal records reconnect automatically.

### S6-D8 — Save to Cookbook

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §5.5, §9, §11, §12.1, §13.2
- **Decision:**
  - Favourites and collection assignments remain strictly independent: adding a recipe to a collection **never** auto-favourites it, and removing a favourite never alters collection memberships.
  - Reuse Stage 4's `useFavourites()` (Undo + cross-tab sync) for the Favourite control.
  - Provide a Save to Cookbook / Collections `ResponsivePanel` backed by Stage 2's `collectionsRepository`:
    - Assign or remove the recipe across multiple existing active collections (with Undo toast on relationship removal via `restoreRecentlyDeletedRecord`).
    - Support inline creation of a new collection using existing validation and length limits (`TEXT_LIMITS.collectionName`: 100 chars, `TEXT_LIMITS.collectionDescription`: 500 chars; duplicate names permitted per Blueprint §5.5/§12.1).
  - Do **not** implement the full Stage 8 My Cookbook experience (collection renaming/deletion, cover uploads, 2×2 collage cards, or full history browsing).

### S6-D9 — Personal Notes and Ratings

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §5.5, §6.3, §11, §13.1, §14.2; Decisions D05, D06
- **Decision:**
  - Provide a `ResponsivePanel` (`RecipeNotesPanel`) for recipe-wide plain-text personal notes stored in local IndexedDB via `personalNotesRepository`:
    - Multiple notes per recipe, ordered newest-first with timestamps.
    - Full create, edit (preserving `createdAt`, updating `updatedAt`), soft-delete with Undo (`restoreRecentlyDeletedRecord`), `TEXT_LIMITS.personalNoteContent` (`10,000` chars) validation, plain-text rendering only (never executing HTML/JS), unsaved-change protection (`UnsavedChangesDialog`), and D05 optimistic revision conflict handling.
    - Strictly separate from Cooking Studio `sessionNotes`.
  - Display an existing private overall personal rating (`personalRatingsRepository.getActiveByRecipeId`) **read-only** in Overview when present (clearly labelled as private).
  - Rating creation and management remain in Stage 8 (My Cookbook) and Stage 7 (Cooking Studio completion). Zero public reviews or ratings (D06).

### S6-D10 — Cooking Studio Handoff

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §7.2, §8.4, §12.1, §13.3; Decision D14
- **Decision:**
  - **New session handoff:** Primary **Start Cooking** CTA navigates to `/recipes/:recipeId/cook?servings=N` using the user's currently selected integer serving count (`1`–`100`).
  - **Resume handoff:** When a non-deleted `Active` or `Paused` session already exists for `recipeId` (checked via `cookingSessionsRepository`), offer a **Resume Cooking** handoff to `/recipes/:recipeId/cook?sessionId=...` (plus an option to start fresh only if no `Active` session blocks §12.1 uniqueness), defining the contract for Stage 7 to restore existing session state.
  - Define and test graceful handling for invalid or unavailable `sessionId` / `servings` handoff query parameters via pure shared route-contract parsing helpers.
  - **Strict Stage 7 boundary:** Test the complete handoff contract (URL construction, parameter parsing, invalid/unavailable session fallback behavior, component link targets, and Playwright navigation URL assertions) **without modifying `src/features/cooking-studio/CookingStudioPage.tsx` or prematurely implementing Stage 7 Cooking Studio functionality**.

### S6-D11 — Ingredient Row Presentation

- **Status:** APPROVED
- **Blueprint / Phase 2 refs:** Blueprint §5.3, §5.4, §6.4, §7.2, §14.3, §15.5; Decisions D02, S5-D3, S6-D3, S6-D4
- **Decision:**
  - Display the adjusted quantity prominently on each ingredient row.
  - Whenever serving scaling or measurement-system conversion changes the displayed quantity/unit, display the original authored quantity as clear secondary information.
  - Preserve original quantity and verbatim `originalText` (accessible without truncating regional parentheticals or source phrasing).
  - Display ingredient canonical `displayName`, available `prepNote` (`10,052` rows), `Optional` badge (`318` rows), Stage 5 matching status (`available`, `missing`, `substituted`, `shortage`, and exact `Unable to verify quantity` notice when active), and per-ingredient allergy cues when supported.
  - Keep D02 disliked-ingredient indicators strictly separate from allergy indicators and styling.
  - Never invent missing ingredient quantities, preparation notes, substitutions, or metadata.

---

## 3. Authoritative Cross-Check Matrix

| Check Area | Blueprint / Phase 2 Authority | Stage 6 Decision Alignment |
|---|---|---|
| Page layout, sticky nav & 4 sections | Blueprint §5.4, §4.1 | **Aligned** (`S6-D1`, `1024px` desktop breakpoint) |
| Serving adjustment & default independence | Blueprint §7.2, D04, `servingsSchema` | **Aligned** (`S6-D2`, `1`–`100` bounds, `?servings=N` init, never edits `defaultServings`) |
| Quantity scaling & nonlinear handling | Blueprint §7.2, S5-D2, S5-D5 | **Aligned** (`S6-D3`, nonlinear retains original + generic guidance never attributed to author) |
| Measurement system display conversions | Blueprint §7.2, D04, S5-D2 | **Aligned** (`S6-D4`, same-dimension only, zero density tables, originals preserved) |
| Ingredient Analysis & Stage 5 reuse | Blueprint §5.4, §7.2–§7.3, S5-D3, S5-D6 | **Aligned** (reuses `matchingEngine.ts` + `unitConverter.ts` + `useWhatCanICook.ts` session state) |
| Allergy information & safety discipline | Blueprint §5.4, §14.3, D02 | **Aligned** (`S6-D5`, `verified` vs `needs_review` vs `none`, disclaimer always shown, dislikes separate) |
| Instructions, translations & provenance | Blueprint §5.4, §6.1–§6.4, D07 | **Aligned** (`S6-D6`, 14 Hindi toggles, single-block + extensible steps, unverified `Diet` label) |
| Unavailable vs. Not Found preservation | Blueprint §4.2, §13.2 | **Aligned** (`S6-D7`, preserves active + historical/soft-deleted records, zero orphan cleanup) |
| Save to Cookbook independence | Blueprint §5.4, §5.5, §9, §12.1 | **Aligned** (`S6-D8`, independent Favourite + Collections + inline create) |
| Personal Notes & private rating boundary | Blueprint §5.4, §5.5, §13.1, §14.2, D05, D06 | **Aligned** (`S6-D9`, plain-text CRUD + Undo + revision safety; read-only private rating) |
| Cooking Studio handoff boundary | Blueprint §5.4, §7.2, §8.4, D14 | **Aligned** (`S6-D10`, `?servings=N` / `?sessionId=...`, Stage 7 placeholder untouched) |
| Explicit V1.0 non-goals | Blueprint §2.1, §18, Readiness Plan §4 | **Aligned** (zero nutrition, zero equipment, zero shopping list, zero photos, zero AI/backend) |
