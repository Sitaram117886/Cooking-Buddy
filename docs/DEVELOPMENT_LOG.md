# Cooking Buddy — Development Log

## Git Branch & Commit Policy

- `main`: stable production/release branch (never push automatically; merge only release-ready code after explicit product-owner approval).
- `develop`: integration branch for reviewed, tested features.
- `feature/*`: bounded stage/feature branches created from `develop`.
- Commit convention: Conventional Commits (`chore:`, `feat:`, `fix:`, `test:`, `docs:`).
- Milestone tags (e.g., `M1`) are created only after all included stages satisfy their formal exit gate (`M1` covers Stages 1 and 2).
- Never commit secrets, `.env` files, personal data, or machine-specific artifacts.

---

## Stage 1 — Project Foundation

- **Date:** 11 December 2026
- **Branch:** `feature/stage-1-project-foundation` (branched from `develop` at `f49ba0a`)
- **Status:** Completed and merged into `develop` (`0b35ea2`, synced with `origin/develop`)

### Completed Work

1. **Environment & Peer Compatibility Verification**
   - Verified local runtime: Node.js `v24.19.0`, npm `11.17.0`, Python `3.13.5`.
   - Verified npm registry peer dependencies before locking versions:
     - `react@19.3.1`, `react-dom@19.3.1`, `typescript@~5.9.3`, `vite@^8.4.2`, `@vitejs/plugin-react@^6.3.1`.
     - `tailwindcss@^4.3.5` with `@tailwindcss/vite@^4.3.5`.
     - `react-router@^7.18.7` (client-side data-router mode via `createBrowserRouter` + `RouterProvider`).
     - `lucide-react@^1.89.0`, `clsx@^2.1.1`, `tailwind-merge@^3.7.3`.
     - `vitest@^5.1.2`, `jsdom@^31.1.0`, `@testing-library/react@^16.3.3`, `@testing-library/user-event@^14.6.15`, `@testing-library/jest-dom@^8.0.0`.
     - `@playwright/test@^1.65.2` (configured for Chromium, WebKit, and Firefox; Chromium binary installed).
     - `eslint@^9.39.5`, `@eslint/js@^9.39.5`, `typescript-eslint@^8.75.0`, `eslint-plugin-react-hooks@^7.1.1`, `eslint-plugin-react-refresh@^0.5.8`, `eslint-plugin-jsx-a11y@^6.10.2`, `eslint-config-prettier@^10.2.0`, `prettier@^3.10.2`.
   - Updated `.gitignore` to ignore `coverage/`, `playwright-report/`, and `test-results/`.
2. **Modular Architecture & Client-Side Routing**
   - Established feature-based folder structure under `src/` (`app`, `components/{ui,common}`, `features/*`, `constants`, `hooks`, `styles`, `types`, `utils`) and `tests/{setup.ts,integration,e2e}`.
   - Implemented React Router v7 client-side data router with native lazy route loading (`src/app/router/router.tsx`), direct first launch to Explore (`/` — no onboarding screen), all five primary destinations (including Shopping List as Coming Soon only), Settings and its five subpages, route error fallback, and `*` Not Found page.
3. **Design Token Architecture & Foundational UI Primitives**
   - Added two-tier CSS custom property token architecture (`src/styles/tokens.css` + Tailwind v4 `@theme` bridge in `src/styles/globals.css`) following the warm editorial light-mode direction, Option A typography stack (`Playfair Display` + `Inter`), `1280px` content max-width, `1440px` `desktop` breakpoint, visible `:focus-visible` outlines, and `prefers-reduced-motion` support.
   - Built Stage 1 foundational primitives (`Button`, `Surface`, `Container`, `Badge`, `Input`, `FormField`) and resilience helpers (`ErrorBoundary`, `SkipLink`, `LoadingFallback`, `RoutePlaceholder`).
4. **Automated Verification**
   - Co-located unit and component tests: `src/utils/cn.test.ts`, `src/constants/routes.test.ts`, `src/components/ui/Button.test.tsx`, `src/components/ui/FormField.test.tsx`.
   - Integration test: `tests/integration/router.test.tsx`.
   - E2E smoke test: `tests/e2e/smoke.spec.ts` (verified on Playwright Chromium against `vite preview`).
   - Verified `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test`, `npm run build`, `npm run test:e2e:chromium`, and `npm audit` / `npm audit --omit=dev` (`0 vulnerabilities`).

---

## Stage 2 — Catalogue & Database

- **Date:** 11 December 2026
- **Branch:** `feature/stage-2-recipe-catalogue` (branched from `develop` at `0b35ea2`)
- **Commits:**
  - `16b58a7` — `chore: add Stage 2 source CSV, provenance, validator, and data-quality reports` (Preparation)
  - `ba39b30` — `feat: implement Stage 2 recipe processing and qualification` (Part 1)
  - `1960837` — `feat: implement Stage 2 Part 2A reference data layer` (Part 2A)
  - `548181b` — `feat: implement Stage 2 Part 2B processed recipe catalogue` (Part 2B)
  - `f834a02` — `feat: implement Stage 2 Part 2C database schema and persistence layer` (Part 2C)
- **Status:** Implemented and verified locally — awaiting formal Product Owner acceptance and merge into `develop` (Milestone M1 remains open until Stage 2 acceptance and integration into `develop`)

### Completed Work

1. **Immutable Source Dataset & Qualification (Preparation + Part 1)**
   - Added immutable `data/raw/IndianFoodDatasetCSV.csv` (`6,871` rows, `15` columns, `24,151,935` bytes, SHA-256 `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`) and `data/raw/source-provenance.json` (CC0 1.0 attribution retained).
   - Built deterministic standard-library Python validation, cleaning, duplicate detection, 82-value cuisine mapping, and qualification pipeline under `scripts/recipe-processing/` (`validate_data.py`, `clean_data.py`, `cuisine_mapping.py`, `qualify_recipes.py`).
   - Qualified all `6,871` source rows into `5,705` Approved, `511` Needs Review (including all `49` records with `Servings > 20`, all non-rejected records with remaining Devanagari, `9` course-like cuisine records, and manual-review duplicate groups), and `655` Rejected (`6` missing ingredients, `649` non-canonical URL-slug duplicates). Dietary filtering remains disabled per D07.
   - Produced reproducible Stage 2 validation and review reports under `docs/reports/`.
2. **Reference Data Layer (Part 2A)**
   - Built deterministic reference-data generator (`scripts/recipe-processing/reference_definitions.py`, `build_reference_data.py`) producing `8` versioned JSON files under `recipe-data/{ingredients,allergens,metadata}/`.
   - Established `266` canonical ingredients across `14` primary categories, `1,094` normalized aliases (`828` non-canonical), `14` explicit ambiguous/compound terms, `approvedSubstitutions: []`, `13` allergens, `67` allergen mappings (`51` `verified`, `16` `needs_review`, `0` `unverified`, `0` coconut-to-tree-nut mappings, explicit `runtimeInterpretationRules`), `82` cuisine mappings (`Gujarati Recipes\ufeff` preserved raw and stripped only in display), `20` courses (`7` diet-like flagged), and `diet_provenance.json` (`dietaryFilteringEnabled: false`).
3. **Processed Recipe Catalogue & Manifest (Part 2B)**
   - Implemented `scripts/recipe-processing/structure_recipes.py` and `generate_catalogue.py`, deterministically curating all `2,594` qualifying Approved recipes (`100%` mapped ingredients, `0` ambiguous ingredients, `0` Needs Review or Rejected records, `5` zero-mapped records excluded, no forced padding to 3,000; `14` qualifying Hindi-translated and `15` qualifying diet-like Course records preserved with `Course` and `Diet` kept separate).
   - Emitted `11` deterministic chunks (`recipe-data/recipes/recipes-001.json` through `recipes-011.json`: `10 × 250` + `1 × 94`) and `recipe-data/manifest.json` (`catalogueVersion: "1.0.0"`, `schemaVersion: "1.0.0"`, `catalogueContentSha256: "0962adc1cb138f6b3055e3878f5a30e6b0a4a12c5c85274983384272fe7bfe6e"`).
   - Preserved all `15` original CSV columns verbatim as strings in a dedicated top-level `recipe.source` layer separate from derived fields, explicit ingredient roles/quantities, allergen rollups (`canGuaranteeAllergySafety: false`), Recipe Steps, and separate sequential Cooking Tasks.
4. **Database Schema & Persistence Layer (Part 2C)**
   - Installed `dexie@^4.4.7`, `zod@^4.6.7`, and testing-only `fake-indexeddb@^6.2.9` (`0` npm audit vulnerabilities).
   - Implemented all `16` normalized Dexie/IndexedDB tables (`CookingBuddyDB`, `version(1)`) under `src/database/` (`types.ts`, `errors.ts`, `schemas.ts`, `db.ts`, `migrations/index.ts`, `concurrency.ts`, `recentlyDeleted.ts`, and `10` domain repositories under `src/database/repositories/`).
   - Enforced atomic Dexie read-write transactions, conditional uniqueness, XOR meal-plan targets, D09 custom-meal duplicate rules, D01 session soft deletion (guarding against deleting `Completed` sessions), D02 discriminated disliked ingredients separate from allergies, D03/D10 timer-only notification settings with separate `browser_notification_permission` metadata, D05 optimistic revision checks across all `13` mutable personal tables + `BroadcastChannel` change notifier with structural message guard, D14 immutable `snapshotVersion: 1` cooking-session snapshots, D15 dependency-aware 30-day `recentlyDeleted` restoration (including atomic `restoreRecentlyDeletedGroup` and bounded `batchSize` expiry cleanup), and `StorageQuotaError` preservation without deleting user data.
5. **Automated Validation & Test Results**
   - Python recipe-processing suite: `30/30` tests passed (`test_pipeline.py`, `test_reference_data.py`, `test_catalogue.py`), including byte-for-byte determinism and character-for-character 15-field fidelity across all `2,594` recipes.
   - Source CSV validation (`validate_data.py`): passed (`6,871` rows, `15` columns, `0` ragged rows, `0` time mismatches); raw CSV SHA-256 unchanged.
   - Frontend verification (`npm run check`): `tsc -b --noEmit` (`0` errors), `eslint .` (`0` errors/warnings), `prettier --check .` (clean), `vitest run` (`9/9` files, `37/37` tests passed: `12` Stage 1 + `25` Part 2C), and `vite build` (succeeded).
   - Playwright Chromium E2E smoke test (`npm run test:e2e:chromium`): `1/1` passed.

---

### Pending & Deferred Work (Upcoming Stages)

- **Stage 2 Closure & Milestone M1:** Formal Product Owner acceptance of Stage 2, authorized merge of `feature/stage-2-recipe-catalogue` into `develop`, and formal Milestone M1 exit confirmation (`Stages 1–2`).
- **Stage 3 — Shared UI & Shell:** Full desktop top navigation and mobile fixed bottom navigation, Profile/Settings entry, Standard/Compact Recipe Cards, Search inputs, Ingredient Chips, Modals/Side Panels/Bottom Sheets, Skeleton/Empty/Offline/Unsaved states, `sonner` toast integration, and finalization of provisional D08 design tokens/fonts.
- **Stage 4 — Explore & Search:** Runtime browser catalogue loader/cache for `recipe-data/`, Explore homepage sections, local `<300ms` search, multi-select filters, and approved sorting (`D06`; `D07` dietary filters remain disabled unless separately qualified).
- **Stage 5 — Ingredient Intelligence:** Quick/Detailed matching engine, unit conversion verification, approved substitutions, and D02 disliked-ingredient matching.
- **Stage 6 — Recipe Details:** Recipe Details page, serving scaling, and allergen conflict/incomplete UI.
- **Stage 7 — Cooking Studio:** Task DAG execution UI, independent task timers, exclusive cross-tab session locking via Web Locks + fallback (`D12`), and monotonic clock-safe timer recovery (`D13`).
- **Stage 8 — My Cookbook:** Favourites, collections, auto 2×2 collage covers, notes, private ratings, and history UI.
- **Stage 9 — Meal Planner & Settings:** Seven-day planner UI, D04 preference surfaces, allergy/dislike/timer settings UI, full multi-batch staged JSON Backup/Restore engine (`D11`), and Recently Deleted UI.
- **Stage 10 — Integration & Release Preparation:** Cross-browser real-IndexedDB E2E testing across Chrome, Safari, Brave, Edge, and Firefox (including Safari/WebKit `Blob` cover storage and quota behavior), WCAG 2.2 AA accessibility audit, performance verification, and Netlify deployment configuration (`D17`).

### Known Issues, Limitations & Open Items

1. **Provisional D08 Design Tokens & Font Files:** Exact HEX values and gradient stops in `src/styles/tokens.css` are explicitly marked **PROVISIONAL** pending final Product Owner sign-off (D08). Option A font stacks (`Playfair Display` + `Inter`) are configured in CSS, while bundled self-hosted font files (e.g., `@fontsource/*` or local WOFF2 in `public/fonts/`) are not installed yet pending final font-delivery approval.
2. **ESLint 9 Deprecation Warning:** `eslint@9.39.5` emits an npm deprecation notice on install; it is intentionally pinned to v9 because `eslint-plugin-jsx-a11y@6.10.2` (latest) does not yet declare ESLint 10 peer support. Re-evaluate when `eslint-plugin-jsx-a11y` adds ESLint 10 support.
3. **Playwright WebKit & Firefox Binaries:** `playwright.config.ts` defines `chromium`, `webkit`, and `firefox` projects, with only Chromium installed so far per Product Owner instruction. WebKit and Firefox binaries should be installed before cross-browser E2E testing in later stages (`npx playwright install webkit firefox`).
4. **Cooking Studio Route Shape:** `/recipes/:recipeId/cook` is a Stage 1 placeholder and remains refinable in Stage 6/7 to accommodate session resume identifiers.
5. **In-Browser IndexedDB & Coconut Allergen Policy:** Automated Part 2C database tests run against `fake-indexeddb` in Node 24 (`@vitest-environment node`); real-browser IndexedDB and Safari/WebKit `Blob` persistence remain scheduled for Stage 10 browser-matrix verification. Coconut (`4` canonical ingredients) remains intentionally unmapped to `alg-tree-nuts` with the unresolved allergen classification policy documented in `recipe-data/allergens/ingredient_allergen_mappings.json`.
