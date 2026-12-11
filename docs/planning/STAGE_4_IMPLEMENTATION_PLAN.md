# Cooking Buddy — Stage 4 Implementation Authorization Plan (Explore & Search)

**Document ID:** CB-S4-IP-001  
**Version:** 1.0  
**Status:** Ready for Implementation Authorization (Not Yet Authorized)  
**Date:** 11 December 2026  
**Milestone:** M3 — Discovery (Stage 4: Explore & Search)  
**Governing Authorities:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, `docs/decisions/STAGE_4_DECISION_LOG.md`, `docs/planning/IMPLEMENTATION_READINESS_PLAN.md`

---

## 1. Scope & Non-Negotiable Boundaries

- **In scope:** Runtime catalogue delivery & lightweight discovery index, local deterministic search engine (names/ingredients/cuisines, aliases, Hindi/English terms, fuzzy spelling), live grouped suggestions, multi-select OR/AND filtering, approved 3-option sorting, Featured Collections, Quick & Easy time buckets, D04 preference integration, card-level allergy indicators, IndexedDB-backed card favourite toggle with Undo, and responsive Explore (`/`) and Search (`/search`) pages.
- **Explicitly out of scope:** Runtime AI/ML/LLM, backend/auth/cloud sync, Pantry Management, functional Shopping List, My Cookbook pages/collections/notes/ratings UI (Stage 8), Ingredient Intelligence / What Can I Cook? (Stage 5), Recipe Details page implementation (Stage 6), Cooking Studio (Stage 7), Settings UI (Stage 9), dietary filters (D07 disabled), Popular/Newest/Highest Rated sorting (D06), and recipe photography.
- **Dependencies:** Zero new npm dependencies required.
- **Planned branch (upon authorization):** `feature/stage-4-explore-search` from clean `develop` (`d970651`).

---

## 2. Four-Unit Implementation Breakdown

### Unit 1 — Catalogue Delivery, Discovery Index, Runtime Loader & Card Allergy Evaluation

- **Objective:** Make the Stage 2 processed catalogue reliably accessible to the browser with minimal initial payload, deterministic checksum verification, typed caching, and card-level allergy status evaluation.
- **Blueprint & Decision References:** Blueprint §6.2–§6.4, §10.2, §14.3, §15.5; Decisions S4-D1, D07.
- **Scope & Deliverables:**
  1. Extend `scripts/recipe-processing/generate_catalogue.py` to emit deterministic `recipe-data/search-index.json` (~1.52 MB raw / ~157 KB gzipped) containing compact per-recipe discovery records (`recipeId`, `chunkId`, `name`, `cuisineGroup`, `cuisineDisplay`, `courseDisplay`, `isDietLikeCourse`, `totalTimeMins`, `difficulty`, `quickEasyBucket`, `placeholderKey`, unique `ingredientIds[]`, `verifiedAllergenIds[]`, `needsReviewAllergenIds[]`, `hasUnresolvedOrAmbiguousIngredients`) and register its `path`, `byteSize`, and `sha256` inside `recipe-data/manifest.json` without changing the raw CSV or any of `recipes-001.json`..`recipes-011.json`.
  2. Add a lightweight Vite plugin in `vite.config.ts` to serve root `recipe-data/` at `/recipe-data/*` during `vite` dev and `vite preview`, and copy `recipe-data/` into `dist/recipe-data/` during `vite build`.
  3. Define strict TypeScript catalogue types in `src/types/catalogue.ts`.
  4. Implement `src/services/catalogue/catalogueLoader.ts` with singleton in-memory caching, in-flight request deduplication, Zod or strict structural validation, retryable failure recovery (failed promises are evicted from cache so retry works cleanly), and lazy chunk lookup helper `loadRecipeChunk(chunkId)` ready for Stages 5–7.
  5. Implement pure `src/services/allergy/evaluateCardAllergy.ts` comparing recipe `verifiedAllergenIds` / `needsReviewAllergenIds` / `hasUnresolvedOrAmbiguousIngredients` against user active `AllergyPreferenceRecord[]`, producing `'conflict' | 'incomplete' | 'none'` plus clear non-guarantee labels (Blueprint §14.3).
- **Files Expected to Create / Modify:**
  - Modify: `scripts/recipe-processing/generate_catalogue.py`, `scripts/recipe-processing/tests/test_catalogue.py`, `recipe-data/manifest.json`, `vite.config.ts`.
  - Create: `recipe-data/search-index.json`, `src/types/catalogue.ts`, `src/services/catalogue/{catalogueLoader.ts,catalogueLoader.test.ts,index.ts}`, `src/services/allergy/{evaluateCardAllergy.ts,evaluateCardAllergy.test.ts,index.ts}`.
- **Dependencies:** Stage 2 catalogue artifacts and Stage 3 build config.
- **Important Technical Decisions:** Keep `recipes-001.json`..`recipes-011.json` byte-identical; use deterministic sorted JSON serialization for `search-index.json`; never cache rejected fetches. In-memory caching allows an already-loaded browser session to continue browsing and searching while offline, but V1.0 does **not** guarantee offline loading after a page reload and does **not** introduce service workers or PWA offline caching (deferred to V1.5).
- **Unit-Specific Tests:**
  - Python: `search-index.json` count (`2,594`), manifest SHA-256 verification, cross-run byte determinism, and assertion that raw CSV and all 11 recipe chunk SHA-256s remain unchanged.
  - Vitest: loader caching, parallel deduplication, malformed JSON / HTTP error handling + retry success, and `evaluateCardAllergy` across `conflict`, `incomplete`, `none`, empty user allergies, and combined conflict+incomplete priority (`conflict` takes visual precedence).
- **Acceptance Criteria:** `/recipe-data/manifest.json` and `/recipe-data/search-index.json` load cleanly in dev, preview, and production build; Python tests and Unit 1 Vitest tests pass; zero changes to raw CSV or existing recipe chunks.
- **Risks & Mitigation:** Risk of Vite preview not serving custom dev middleware → ensure the Vite plugin implements both `configureServer` and `configurePreviewServer` plus `closeBundle` copy to `dist/recipe-data/`.

---

### Unit 2 — Pure Search, Alias/Fuzzy Matching, Filtering, Sorting, Suggestions & Featured Collections Engine

- **Objective:** Implement all Stage 4 discovery logic as pure, deterministic, zero-dependency TypeScript functions testable independently of React and the browser.
- **Blueprint & Decision References:** Blueprint §5.1, §5.2, §15.1, §15.5; Decisions D04, D06, D07, S4-D2, S4-D3, S4-D4, S4-D5.
- **Scope & Deliverables:**
  1. `normalizeQuery.ts`: Case-folding, diacritic/punctuation normalization, token splitting, and bounded Damerau-Levenshtein distance (`<=1` for length 4–6, `<=2` for length >=7; exact/prefix only for length <=3 to prevent false positives).
  2. `searchEngine.ts`: Builds an in-memory search index from `search-index.json` + `normalization_mappings.json` + `dictionary.json` + `cuisines.json`. Scores matches across recipe name (exact > prefix > token > fuzzy), canonical/alias ingredients (resolving Hindi/English/regional aliases to exact `ingredientId`s without merging distinct ingredients), and cuisine (`displayLabel` / `topLevelGroup`).
  3. `suggestions.ts`: Produces debounced/live grouped suggestions capped per group: **Recipes** (top 5), **Ingredients** (top 4, showing canonical name + matched alias if Hindi/regional), and **Cuisines** (top 3 with verified recipe counts).
  4. `filters.ts`: Implements multi-select filtering across the 5 approved categories (`cuisineGroups`, `cuisines`, `timeBuckets`, `difficulties`, `courses`) with **OR within category** and **AND across categories**; exposes verified facet option lists excluding `isDietLikeSourceLabel: true` from Course options; implements exact 3 approved sort orders (`relevance`, `quickest`, `az`); computes real catalogue-backed no-results recovery suggestions (e.g., removing one active filter, nearest matching cuisine/ingredient, or top quick recipes — never fabricating cards).
  5. `featuredCollections.ts` & `exploreSelectors.ts`: Implements the 6 approved Featured Collections with exact verified rules (`North Indian Classics` 373, `South Indian Kitchen` 706, `30-Minute Meals` 261, `Snacks & Appetizers` 587, `Continental Table` 413, `Desserts` 257), Browse by Cuisine summaries (prioritized by `preferences.preferredCuisines` per D04 without hiding any group), and Quick & Easy time-bucket selectors (`under_15`, `15_to_30`, `30_to_45`).
- **Files Expected to Create / Modify:**
  - Create: `src/services/search/{normalizeQuery.ts,searchEngine.ts,suggestions.ts,filters.ts,searchEngine.test.ts,index.ts}`, `src/services/explore/{featuredCollections.ts,exploreSelectors.ts,exploreSelectors.test.ts,index.ts}`.
- **Dependencies:** Unit 1 types and reference-data structures.
- **Important Technical Decisions:** Zero third-party search packages (S4-D2); explicit exact-alias lookup before bounded fuzzy fallback; deterministic tie-breaking (`recipeId` ascending) so results never jitter.
- **Unit-Specific Tests:**
  - Search accuracy: recipe names, Hindi/English/regional aliases (`aloo`, `dhaniya`, `dahi`, `shimla mirch`, `baingan`, `bhindi`), cuisine search, bounded fuzzy typos (`paner` → `paneer`, `biriyani` → `biryani`), and distinct-ingredient non-merging (`coriander leaves` vs. `coriander seeds`, `green chilli` vs. `red chilli`, `fresh ginger` vs. `ginger powder`).
  - Performance benchmark test executing full search + filter + sort over the real 2,594-recipe discovery index in `<300ms` (targeting `<50ms`).
  - Filter OR/AND truth table, Course filter exclusion of all 6 diet-like labels while preserving those 15 recipes in search/other filters, 3-sort verification, D04 Explore prioritization without hiding, and exact membership/count assertions for all 6 Featured Collections against real catalogue data.
- **Acceptance Criteria:** All pure engine unit tests pass; `<300ms` benchmark verified across all `2,594` recipes; zero unapproved sorts or dietary filters.
- **Risks & Mitigation:** Risk of fuzzy search conflating short unrelated words or distinct ingredients → enforce minimum token length `>=4` for edit distance and map exact aliases to canonical `ingredientId` before applying fuzzy scoring.

---

### Unit 3 — Shared Discovery UI, Hooks, URL-Synced Controls & Favourite Integration

- **Objective:** Connect Units 1–2 and Stage 2 IndexedDB repositories to reusable discovery UI controls built strictly on Stage 3 primitives.
- **Blueprint & Decision References:** Blueprint §4.1, §4.2, §5.2, §12.1, §13.2, §14.3, §15.5; Decisions D04, D06, D07, S4-D4, S4-D5, S4-D6.
- **Scope & Deliverables:**
  1. `src/app/providers/DatabaseProvider.tsx` (mounted once inside `AppProviders.tsx`): Bootstraps `initializeDatabase()` exactly once per application lifecycle via a single shared initialization promise, avoiding redundant independent calls from mounted hooks, and provides shared database readiness plus shared same-tab state for favourites/preferences/allergies synchronized with cross-tab `dbChangeNotifier` events (`BroadcastChannel('cooking-buddy-db-changes')`, gracefully degrading when `BroadcastChannel` is unavailable).
  2. `src/hooks/useCatalogue.ts`: Loads and exposes discovery index + reference data with `{ status: 'loading' | 'ready' | 'error', data, error, retry }`.
  3. `src/hooks/useDiscoveryContext.ts`: Consumes the single app-level initialized database state to expose `preferences` (`settingsRepository.getPreferences()`) and `allergies` (`settingsRepository.listActiveAllergies()`), refreshing on cross-tab `dbChangeNotifier` events for `preferences` / `allergyPreferences`.
  4. `src/hooks/useFavourites.ts`: Consumes shared favourite state backed by `favouritesRepository.listActive()`, exposes `isFavourite(recipeId)` and `toggleFavourite(recipeId)` with DB-confirmed writes, `showSuccessToast` on add, `showUndoToast` calling `restoreRecentlyDeletedRecord(deletedRecordId)` on remove, `showErrorToast` on failure, same-tab reactivity through the shared provider, and cross-tab sync via `dbChangeNotifier` (which receives post-commit `create`, `soft_delete`, and `restore` events from `favouritesRepository` and `restoreRecentlyDeletedRecord` with zero changes needed to Stage 2 database code).
  5. `src/features/search/urlState.ts`: Pure serializer/parser mapping filter/sort/query/collection state to URL search params (`q`, `cuisineGroup`, `cuisine`, `time`, `difficulty`, `course`, `collection`, `sort`) so reloads, shareable deep links, and browser back/forward preserve exact discovery state.
  6. `src/features/search/components/LiveSearchBox.tsx`: Accessible combobox wrapper around Stage 3's `SearchInput` with live grouped suggestions (Recipes / Ingredients / Cuisines), `ArrowDown`/`ArrowUp`/`Home`/`End`/`Enter`/`Escape` keyboard support, click-outside dismissal, and `Escape` closing the suggestion popover before clearing input.
  7. `src/features/search/components/FilterControls.tsx`, `ActiveFilterChips.tsx`, `SortSelect.tsx`, and `src/components/recipe/FavouriteButton.tsx`: Desktop inline filter panel + mobile `ResponsivePanel` (`BottomSheet`) filter drawer, removable active filter chips + `Clear All`, explicit **"My preferences"** toggle button (visible when user has saved `preferredCuisines`, `preferredDifficulty`, or `cookingTimePreference`, applying visible removable chips per S4-D5), 3-option sort select, and accessible 44×44px favourite heart toggle for `RecipeCard`'s `action` slot.
- **Files Expected to Create / Modify:**
  - Modify: `src/app/providers/AppProviders.tsx`, `src/components/recipe/index.ts`.
  - Create: `src/app/providers/DatabaseProvider.tsx`, `src/hooks/{useCatalogue.ts,useDiscoveryContext.ts,useFavourites.ts}`, `src/components/recipe/FavouriteButton.tsx`, `src/features/search/urlState.ts`, `src/features/search/components/{LiveSearchBox.tsx,FilterControls.tsx,ActiveFilterChips.tsx,SortSelect.tsx}`, and co-located tests (`LiveSearchBox.test.tsx`, `FilterControls.test.tsx`, `useFavourites.test.tsx`, `urlState.test.ts`).
- **Dependencies:** Units 1–2, Stage 2 `src/database/`, Stage 3 `AppProviders`, `SearchInput`, `ResponsivePanel`, `Button`, `Badge`, `toast`.
- **Important Technical Decisions:** No new global state library (a single lightweight `DatabaseProvider` + standard React hooks + URL search params for Search state); `initializeDatabase()` runs once at app startup rather than per mounted hook; Favourite writes strictly through `favouritesRepository` with revision-aware removal and Undo restoration; cross-tab updates flow through existing `dbChangeNotifier` (`BroadcastChannel`) while same-tab sibling updates flow through the shared provider (no changes required to `src/database/concurrency.ts` or `favouritesRepository.ts`).
- **Unit-Specific Tests:**
  - `LiveSearchBox`: grouped suggestion rendering, keyboard arrow navigation, Enter submitting to `/search`, Escape closing suggestions without clearing text on first press, selecting a recipe/ingredient/cuisine suggestion.
  - `FilterControls` & `ActiveFilterChips`: OR/AND toggling, Clear All, explicit "My preferences" chip application (never silent), absence of dietary/spice filters, exact 3 sort options.
  - `useFavourites` (with `fake-indexeddb`): add favourite, remove favourite + click Undo toast restoring the exact record, error toast on DB failure.
  - `urlState`: round-trip serialization, sanitization of invalid/unsupported sort or diet-like course query params.
- **Acceptance Criteria:** All Unit 3 tests pass; zero direct Dexie calls outside `src/database/` repositories; full WCAG 2.2 AA keyboard semantics.
- **Risks & Mitigation:** Risk of double-clicking Favourite toggle causing stale `RevisionConflictError` → track per-recipe `pendingIds` set and disable concurrent toggle clicks while a transaction is in flight.

---

### Unit 4 — Explore Page (`/`), Search Results Page (`/search`) & End-to-End Verification

- **Objective:** Deliver the complete Explore and Search user experiences, responsive across mobile, tablet, and desktop, and verify all M3 exit criteria end to end.
- **Blueprint & Decision References:** Blueprint §5.1, §5.2, §15.2, §15.5, §16 (M3); Decisions D04, D06, D07, S4-D1–S4-D6.
- **Scope & Deliverables:**
  1. **Explore Page ([ExplorePage.tsx](file:///Users/sitaramraoannam/Documents/Codes/Cooking-Buddy/src/features/explore/ExplorePage.tsx)):** Exact four Blueprint §5.1 sections in order:
     - **Section 1 — Hero + Search:** Warm editorial hero surface (`Surface variant="hero"`), heading preserving `Cooking Buddy` identity, tagline, prominent `LiveSearchBox` (`variant="global"`), and clear secondary shortcut to *What Can I Cook?*.
     - **Section 2 — Browse by Cuisine:** Cards for **Indian** (`2,017`), **Continental** (`413`), and **Other** (`164`), prioritized by `preferredCuisines` when set (D04, never hiding any group), linking to `/search?cuisineGroup=...`.
     - **Section 3 — Featured Collections:** Vertical responsive grid (1 col mobile, 2 cols tablet, 3 cols desktop — **not a carousel**) displaying all 6 approved collections with SVG placeholder artwork, title, short factual description, and verified recipe count, linking to `/search?collection=...`.
     - **Section 4 — Quick & Easy Recipes:** Accessible tab/segment switcher for **Under 15 mins** (`63`), **15–30 mins** (`781`), and **30–45 mins** (`811`), displaying a curated slice of `RecipeCard`s (with favourite toggle, allergy badge, link to `/recipes/:recipeId`) plus a "See all in Search" link to `/search?time=...`.
     - Loading (`PageSkeleton`), retryable error (`ErrorState`), and in-session offline continuity (an already-loaded session can continue browsing/searching its in-memory cached discovery index while offline; no service worker/PWA or post-reload offline guarantee in V1.0).
  2. **Search Results Page ([SearchPage.tsx](file:///Users/sitaramraoannam/Documents/Codes/Cooking-Buddy/src/features/search/SearchPage.tsx)):**
     - `PageHeader` with `LiveSearchBox` (`variant="global"`), result count summary (`Showing X of Y recipes`), sort control (`Most Relevant`, `Quickest to Cook`, `A–Z`), mobile "Filters" trigger opening `ResponsivePanel` (`BottomSheet`), desktop sidebar/bar `FilterControls`, explicit **"My preferences"** button (when configured), and `ActiveFilterChips` with `Clear All`.
     - Responsive `RecipeCard` grid with incremental pagination (**24 recipes per batch** + accessible **"Load more recipes"** button to guarantee smooth scrolling without scroll lag across `2,594` recipes).
     - Friendly **No-results `EmptyState`** offering real catalogue-backed recovery buttons (remove individual filter, clear all filters, or jump to suggested real cuisines/ingredients from the catalogue — never fabricated cards).
     - Loading (`PageSkeleton`) and retryable `ErrorState` preserving the user's current search text and filters.
  3. **End-to-End Playwright Coverage (`tests/e2e/discovery.spec.ts`):**
     - Full discovery journeys at **Desktop (`1440×900`)**, **Tablet (`768×1024`)**, and **Mobile (`390×844`)**.
- **Files Expected to Create / Modify:**
  - Modify: `src/features/explore/ExplorePage.tsx`, `src/features/search/SearchPage.tsx` (and check Stage 1 `tests/integration/router.test.tsx` / `tests/e2e/smoke.spec.ts` compatibility — preserve `Cooking Buddy` heading on `/` so Stage 1 tests continue passing without weakening).
  - Create: `src/features/explore/ExplorePage.test.tsx`, `src/features/search/SearchPage.test.tsx`, `tests/e2e/discovery.spec.ts`.
- **Dependencies:** Units 1–3, Stage 3 shared UI & shell.
- **Unit-Specific Tests:**
  - `ExplorePage.test.tsx`: exact 4-section DOM order, verified counts for 3 cuisine groups and 6 collections, Quick & Easy tab switching (`Under 15`, `15–30`, `30–45`), D04 cuisine prioritization without hiding, loading/error/retry states, zero Popular/Seasonal sections.
  - `SearchPage.test.tsx`: query + multi-select OR/AND filtering, active chips + Clear All, 3 sort orders, pagination "Load more", no-results real alternatives, explicit "My preferences" filter chip behavior, Favourite toggle + Undo toast, allergy conflict/incomplete card badges.
  - `tests/e2e/discovery.spec.ts`: Explore → Browse by Cuisine → Filter/Sort → Search alias (`aloo` / `paneer`) → Favourite toggle + reload IndexedDB persistence → Click card to `/recipes/:recipeId` across `1440×900`, `768×1024`, and `390×844` with zero console/page errors and zero horizontal overflow.
- **Acceptance Criteria:** All M3 exit criteria satisfied; all frontend, Playwright E2E, Python, and CSV integrity checks pass.
- **Risks & Mitigation:** Risk of Stage 1 `smoke.spec.ts` or `Navigation.test.tsx` breaking if Explore `/` renders a loading skeleton before `Cooking Buddy` heading appears → render the Hero heading immediately on `/` (and show skeletons inside the data-dependent sections below), which also improves perceived first-paint UX and preserves 100% compatibility with Stage 1 tests.

---

## 3. Comprehensive Stage 4 Verification Checklist

| # | Verification Requirement | Test Layer | Expected Outcome |
|---|---|---|---|
| 1 | Catalogue loader caching, deduplication, validation, error + retry | Vitest (`catalogueLoader.test.ts`) | Single network fetch per session; failed fetch retries cleanly |
| 2 | Allergy card states (`conflict`, `incomplete`, `none`) | Vitest (`evaluateCardAllergy.test.ts`, `SearchPage.test.tsx`) | Distinct badges shown; safety never guaranteed |
| 3 | Search accuracy: names, ingredients, cuisines, Hindi/English aliases, bounded fuzzy spelling, distinct ingredients | Vitest (`searchEngine.test.ts`) | Aliases resolve accurately; distinct ingredients never merged |
| 4 | Local search latency across all `2,594` recipes | Vitest benchmark (`searchEngine.test.ts`) | Consistently `<300ms` |
| 5 | Multi-select OR within category, AND across categories, active chips, Clear All | Vitest (`searchEngine.test.ts`, `SearchPage.test.tsx`) | Exact set-algebra match; URL synced |
| 6 | Approved sorting only (`Most Relevant`, `Quickest to Cook`, `A–Z`) | Vitest + Playwright | Zero Popular, Newest, or Highest Rated options |
| 7 | D04 preferences & D07 dietary filter exclusion | Vitest (`exploreSelectors.test.ts`, `SearchPage.test.tsx`) | Explore prioritizes without hiding; Search never silently filters; `spiceLevel` excluded; 6 diet-like Course labels excluded from Course filter while preserving all 15 recipes |
| 8 | All 6 Featured Collections rules, counts, and membership | Vitest (`exploreSelectors.test.ts`) | Exact verified counts: `373`, `706`, `261`, `587`, `413`, `257`; zero intra-collection duplicates |
| 9 | Explore section order & Quick & Easy buckets | Vitest + Playwright | Exact order (Hero+Search → Cuisine → Featured Collections → Quick & Easy); buckets `63`, `781`, `811` |
| 10 | Keyboard-accessible live grouped suggestions | Vitest (`LiveSearchBox.test.tsx`) | Arrow keys, Enter, Escape-to-close-then-clear, ARIA combobox attributes |
| 11 | IndexedDB favourites + Undo restoration | Vitest (`useFavourites.test.tsx`) + Playwright reload | Persists across reload; Undo restores soft-deleted favourite cleanly |
| 12 | Responsive E2E across `1440×900`, `768×1024`, `390×844` | Playwright Chromium (`shell.spec.ts`, `smoke.spec.ts`, `discovery.spec.ts`) | `0` console errors, `0` page errors, `0` horizontal overflow |
| 13 | Full regression, Python tests, CSV SHA-256 & production build | `npm run check`, `npm run test:e2e:chromium`, Python unittest, `shasum -a 256` | `0` TS/lint/format errors, all Vitest + Playwright + Python (`30+`) tests pass, raw CSV SHA-256 unchanged, clean `dist/` including `dist/recipe-data/` |
