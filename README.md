# Cooking Buddy

**A Buddy to Help. A Chef to Discover.**

Cooking Buddy is a local-first, Indian-first, responsive web application that helps home cooks discover recipes, match ingredients they already have, plan meals, manage shopping lists, store personal recipes, and cook step-by-step with practical, distraction-free guidance. Alongside its deep Indian culinary foundation, Cooking Buddy also supports Continental and global recipes.

> **Deployment Status:** Cooking Buddy V1.0 is currently in pre-release preparation on `develop` and is **not yet publicly deployed**.

---

## Core V1.0 Features

- **Explore Homepage (`/`):** Branded editorial entry with expandable search, Today's Meal Plan snapshot, Browse by Cuisine (Indian, Continental, Other), six rule-based Featured Collections, Quick & Easy time buckets (`Under 15`, `15–30`, `30–45 mins`), a fresh-session six-second Opening Experience, and an on-demand two-page Homepage Guide & About parchment panel (`ⓘ`).
- **Search & Discovery (`/search`):** Instant local search across all **2,594 curated recipes** by dish name, ingredient, Hindi/English alias, or regional cuisine; multi-facet filters (Cuisine Group, Cuisine, Cooking Time, Difficulty, Course, Collection) with `OR` within categories and `AND` across categories; optional explicit **My Preferences** application; native **Recent Searches** (up to 4 selected recipes); Browser Back/Forward chunk & exact scroll restoration; and smooth directional recipe-card scroll animations.
- **What Can I Cook? (`/what-can-i-cook`):** Local ingredient-matching engine backed by `266` canonical ingredients across `14` browsable categories and `1,094` normalized aliases, separating Ready-to-Cook and Almost-There matches with missing-ingredient counts.
- **Recipe Details (`/recipes/:recipeId`):** Full recipe overview, scalable servings and metric/US unit conversion on curated recipes, allergy conflict and incomplete-info banners, Hindi/English toggle on translated recipes, personal notes and ratings, and CC0 source provenance + AI-generated illustration disclosure.
- **Cooking Studio (`/recipes/:recipeId/cook`):** Instruction-driven guided cooking mode with sequential/parallel task steps, multiple concurrent countdown timers with audio alerts and expiry cues, Screen Wake Lock support, session ratings/notes, full reload recovery, and a persistent **Active Cooking Session Bar** when navigating to other routes mid-cook.
- **Weekly Meal Planner (`/meal-planner`):** Local Monday–Sunday planner supporting Breakfast, Lunch, Dinner, and Snacks with curated recipes or custom meal text entries.
- **My Cookbook (`/cookbook`):** Favourites, custom Collections (with auto 2×2 illustration collages or optional local custom cover images), **My Recipes** (create, edit, reorder ingredients/steps, soft-delete, and cook personal recipes directly in Cooking Studio), and Cooking History.
- **Shopping List (`/shopping-list`):** Standalone local shopping lists with optional descriptions, optional free-text quantities (up to 60 characters), check-off states, soft deletion with 6-second Undo toast, and 30-day Recently Deleted recovery.
- **Settings & Local Data Management (`/settings`):** Cooking Preferences, Allergies & Disliked Ingredients, Timer Notification Settings, browser capability & permission status/recovery panels (Notifications, Persistent Storage, Screen Wake Lock, Web Audio, Backup/Restore), JSON Backup Export & Import (supporting V1/V2/V3 payloads), 30-day Recently Deleted recovery, and Reset All Data.

---

## Project Status

- **Application version:** `1.0.0` (V1.0 pre-release on `develop`)
- **Catalogue version:** `1.1.0` (`2,594` quality-qualified recipes curated from `IndianFoodDatasetCSV.csv`, CC0 1.0)
- **Illustration library:** `101 / 101` hand-drawn illustrations complete (`2,594 / 2,594` recipes = `100%` illustrated; `97.69%` High confidence, `99.81%` High + Medium confidence)
- **Local database schema:** `CookingBuddyDB` (Dexie / IndexedDB `v3`, `19` normalized tables)
- **Hosting target:** Netlify static SPA (configuration & deployment pending final A-to-Z pre-release audit and explicit release authorization)

---

## Technology Stack

- **Frontend:** React `19`, TypeScript `5.9`, Vite `8`, Tailwind CSS `v4`, React Router `v7` (`createBrowserRouter` client-side data router)
- **Typography & Icons:** Self-hosted `@fontsource/playfair-display` and `@fontsource/inter`, `lucide-react`
- **Local Persistence & Validation:** `dexie` `v4` (IndexedDB), `zod` `v4`, `sonner` (toasts)
- **Testing & Quality:** Vitest `5`, React Testing Library, `fake-indexeddb`, Playwright (`Chromium` & `WebKit`), `@axe-core/playwright`, ESLint `9` (`jsx-a11y`, `react-hooks`), Prettier `3`
- **Offline Data & Asset Pipeline:** Python `3` standard library (`scripts/recipe-processing/`) and `cwebp` (offline build-time only; never executed at runtime)

---

## Project Structure

```text
Cooking-Buddy/
├── data/
│   └── raw/                          # Immutable source dataset (IndianFoodDatasetCSV.csv + provenance JSON)
├── docs/
│   ├── blueprint/                    # Authoritative V1.0 Master Blueprint (.docx)
│   ├── decisions/                    # Approved Phase 2 & stage decision logs
│   ├── design-assets/                # Archived master artwork (logo, mascot, culinary wallpaper)
│   ├── illustration-production/      # 101-asset catalogue, mapping CSV, prompts, tracker & masters
│   ├── planning/                     # Approved implementation & UX refinement plans
│   ├── reports/                      # Stage 2 & Stage 10 audit/verification reports
│   └── DEVELOPMENT_LOG.md            # Chronological engineering log
├── public/
│   ├── assets/
│   │   ├── backgrounds/              # Seamless culinary wallpaper (culinary-pattern.webp)
│   │   ├── branding/                 # Official Cooking Buddy logo & opening mascot WebPs
│   │   └── illustrations/{384,768}/  # 101 dual-resolution local recipe WebPs (202 files)
│   ├── icons/                        # Local SVG favicon
│   └── robots.txt
├── recipe-data/                      # Pre-built static JSON catalogue (copied into dist/recipe-data/ on build)
│   ├── allergens/                    # Allergen definitions & ingredient allergen mappings
│   ├── ingredients/                  # 266 canonical ingredients & 1,094 normalized aliases
│   ├── metadata/                     # Cuisines, courses, and diet provenance
│   ├── recipes/                      # 11 deterministic recipe chunks (recipes-001.json..011.json)
│   ├── tasks/                        # Curated cooking-task structures
│   ├── manifest.json                 # Catalogue version & SHA-256 integrity manifest
│   ├── matching-index.json           # Pre-built ingredient matching index
│   └── search-index.json             # Pre-built local search index
├── scripts/
│   └── recipe-processing/            # Deterministic Python data/asset build scripts + 34 integrity tests
├── src/
│   ├── app/                          # AppProviders, RootLayout, React Router config, Error/404 pages
│   ├── components/                   # Shared UI primitives, navigation, recipe cards, opening, welcome panel
│   ├── constants/                    # App metadata, routes, storage keys
│   ├── data/                         # Generated 101-asset registry & 2,594-recipe illustration map
│   ├── database/                     # Dexie v3 CookingBuddyDB, Zod schemas, repositories, backup/reset
│   ├── features/                     # Explore, Search, What Can I Cook, Recipe Details, Cooking Studio,
│   │                                 # Meal Planner, My Cookbook (+ My Recipes), Shopping List, Settings
│   ├── hooks/                        # Catalogue, cooking session, favourites, scroll reveal, Wake Lock, etc.
│   ├── services/                     # Pure domain engines (search, matching, allergy, backup, timers, etc.)
│   ├── styles/                       # Two-tier design tokens (tokens.css) & global styles (globals.css)
│   ├── types/                        # Shared TypeScript domain contracts
│   └── utils/                        # Local/session storage helpers, classnames, toast utilities
└── tests/
    ├── e2e/                          # Playwright end-to-end, accessibility & performance suites
    ├── fixtures/                     # Shared deterministic test fixtures
    ├── integration/                  # Database, router & design-token integration tests
    └── setup.ts                      # Vitest jsdom + fake-indexeddb setup
```

---

## Local Development, Testing, and Build

### Prerequisites

- **Node.js:** `>=22.22.2` (verified on Node.js `v24.19.0` and npm `11.17.0`)
- **Python 3:** Required only if running offline catalogue/illustration verification or regeneration scripts (`scripts/recipe-processing/`); `cwebp` is required only if re-encoding WebP illustration derivatives.
- **Environment variables:** **None required.** Cooking Buddy runs 100% locally with zero API keys, external backends, or `.env` configuration.

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Start local Vite development server (http://localhost:5173)
npm run dev

# 3. Run full quality gate (typecheck, lint, formatting, unit/integration tests, production build)
npm run check

# 4. Individual development & verification commands
npm run typecheck         # TypeScript project build check (tsc -b --noEmit)
npm run lint              # ESLint 9 with jsx-a11y and react-hooks
npm run format:check      # Prettier formatting verification
npm run test              # Vitest unit & integration suite (69 files / 307 tests)
npm run build             # Type-check + Vite production build into dist/ (copies recipe-data/)
npm run preview           # Preview the self-contained production build locally

# 5. Playwright end-to-end suites (Chromium & WebKit)
npx playwright install chromium webkit
npm run test:e2e:chromium
npx playwright test --project=chromium --project=webkit

# 6. Python offline catalogue & illustration integrity tests (34 tests)
python3 -m unittest discover -s scripts/recipe-processing/tests -p "test_*.py" -v
```

---

## Local-First Architecture & Data Storage

Cooking Buddy has **no backend server, no user accounts, no cloud synchronization, and no runtime AI/LLM/ML services**.

- **IndexedDB (`CookingBuddyDB`, Dexie `v3`, 19 tables):** Stores all personal data locally in the user's browser — `favourites`, `collections`, `collectionRecipes`, `personalNotes`, `personalRatings`, `cookingSessions`, `cookingHistory`, `sessionNotes`, `mealPlanEntries`, `customMeals`, `preferences`, `allergyPreferences`, `notificationSettings`, `recentlyDeleted`, `backupMetadata`, `databaseMetadata`, `shoppingLists`, `shoppingListItems`, and `personalRecipes`.
- **Browser Web Storage (lightweight UI state only):**
  - `localStorage`: `cb_welcome_info_seen_v1` (first-visit welcome panel flag), `cb_recent_searches_v1` (up to 4 recently opened search recipes).
  - `sessionStorage`: `cb_search_scroll_state_v1` (per-history-entry search chunk & scroll restoration, capped at 20 entries), `cb_opening_skip_v1` (optional test bypass flag).
- **Data Control & Recovery:** Settings provides JSON Backup Export & Import, 30-day Recently Deleted restoration, and **Reset All Data** (which clears all 19 IndexedDB tables plus `cb_welcome_info_seen_v1`, `cb_recent_searches_v1`, and `cb_search_scroll_state_v1`).

---

## Current V1.0 Limitations

- **Single-browser local storage:** Personal data lives strictly in the local browser profile; there is no user account system or automatic cross-device cloud sync in V1.0 (use Settings → Backup & Restore JSON export/import to move data manually).
- **Personal recipes (`My Recipes`):** Free-text ingredient quantities do not auto-scale when servings change (communicated inline in the UI), personal recipe image uploads are out of scope for V1.0, and personal recipes remain separate from Collections, Favourites, Meal Planner, and recipe-wide Notes/Ratings (Cooking Studio session history, notes, and ratings remain supported).
- **Dietary filtering disabled (`D07`):** Because the source dataset's `Diet` labels do not guarantee strict dietary compliance, automated dietary filtering is intentionally disabled in V1.0.
- **Allergen safety & coconut disclosure (`D6`):** Curated allergen indicators cannot guarantee complete allergen safety (`canGuaranteeAllergySafety: false`). The four canonical coconut ingredients remain unmapped to tree nuts, with visible disclosure in Settings and Allergy views.
- **Safari Private Browsing:** WebKit's in-memory Private Browsing IndexedDB store blocks `Blob` writes for custom collection cover images; Cooking Buddy detects this gracefully and offers fallback to auto collages.

---

## Dataset & Illustration Attribution

- **Recipe Dataset:** Curated from `IndianFoodDatasetCSV.csv` (`6,871` raw rows → `2,594` quality-qualified recipes in `recipe-data/`), distributed under **CC0 1.0 Universal (Public Domain Dedication)**. Original source fields are preserved verbatim in `recipe.source`, and attribution is retained in-app per Master Blueprint §6.1.
- **Recipe Illustrations:** All `101` hand-drawn editorial food illustrations (`food-001` through `food-101`, encoded as local dual-resolution WebPs in `public/assets/illustrations/`) were pre-generated offline using AI-assisted illustration tooling and manually reviewed before inclusion. **Zero runtime AI generation or external image hotlinking occurs.** Standard recipe cards, Featured Collections, and Recipe Details display explicit AI-generated illustration disclosures.

---

## Deployment Prerequisites (Netlify Static SPA)

Cooking Buddy compiles into a fully self-contained static bundle in `dist/` (including `dist/recipe-data/` copied automatically by `vite.config.ts`). Static hosting settings are prepared in [`netlify.toml`](netlify.toml) (the application is **not yet publicly deployed**):

- **Build command:** `npm run build`
- **Publish directory:** `dist`
- **Node.js version:** `22.22.2` (pinned in `netlify.toml`, matching `package.json` `engines.node >=22.22.2`)
- **Environment variables:** None required (`0` runtime secrets or API keys)
- **SPA client-side routing fallback:** `/* -> /index.html` (`200`) configured in `netlify.toml` so deep links and page refreshes on routes such as `/search`, `/recipes/:recipeId`, or `/cookbook` resolve cleanly while static assets (`/assets/*`, `/recipe-data/*`, `/icons/*`) are served directly.

---

## Authoritative Specification & Documentation

The single source of truth for approved V1.0 scope, behaviour, architecture, and constraints is:

- [`docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`](docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx)

Supporting project records (must not override the authoritative blueprint):

- `docs/decisions/` — Approved Phase 2, stage, Shopping List, and My Recipes decision logs
- `docs/planning/` — Approved implementation readiness, stage, feature, background, and UX refinement plans
- `docs/illustration-production/` — 101-asset catalogue, recipe mapping CSV, prompts, QC rules, and generation tracker
- `docs/reports/` — Stage 2 dataset validation reports and Stage 10 release-readiness, accessibility, cross-browser, and performance/security reports
- `docs/DEVELOPMENT_LOG.md` — Chronological engineering log of completed milestones
