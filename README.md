<div align="center">

<img src="public/assets/branding/cooking-buddy-logo-hero.webp" alt="Cooking Buddy" width="240" />

# Cooking Buddy

**A Buddy to Help. A Chef to Discover.**

Cooking Buddy V1.0 is live and publicly accessible at **[cooking-buddy-app.netlify.app](https://cooking-buddy-app.netlify.app/)**.

[Live Website](https://cooking-buddy-app.netlify.app/) | [GitHub Repository](https://github.com/Sitaram117886/Cooking-Buddy)

</div>

## Why Cooking Buddy Exists

Most everyday meals start the same way: you open the kitchen shelves, look at the vegetables, lentils, and spices you actually have on hand, and try to decide what to make. Searching across scattered recipe websites usually leads to dishes missing key ingredients, inconsistent measurements, or cluttered pages that are difficult to follow once your hands are busy cooking.

Cooking Buddy brings that everyday kitchen workflow into one calm, practical workspace. It helps you discover Indian and global recipes, see which dishes match the ingredients already in your kitchen, adjust servings and plan meals for the week, and follow each instruction at your own pace with active cooking timers. Everything runs locally in your browser with no account required.

## Product Screenshots

### Desktop Experience

<div align="center">
  <img src="docs/screenshots/desktop-homepage.png" alt="Cooking Buddy desktop homepage with search, Today's Meal Plan, and Browse by Cuisine" width="880" />
  <br />
  <sub><strong>Homepage and Discovery:</strong> Search bar, quick entry to What Can I Cook?, Today's Meal Plan snapshot, and Browse by Cuisine.</sub>
</div>

<br />

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-search.png" alt="Cooking Buddy desktop recipe search with filters and illustrated recipe cards" width="100%" />
      <br />
      <sub><strong>Recipe Search and Filters:</strong> Instant local search across 2,594 recipes with cuisine, time, and difficulty filters.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-what-can-i-cook.jpg" alt="Cooking Buddy What Can I Cook ingredient discovery in Quick Mode and Detailed Mode" width="100%" />
      <br />
      <sub><strong>What Can I Cook?:</strong> Browse 266 ingredients across 14 categories with Quick Mode and Detailed Mode matching.</sub>
    </td>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-recipe-details.jpg" alt="Cooking Buddy recipe details showing Dalgona Coffee, servings adjuster, rating, and Start Cooking" width="100%" />
      <br />
      <sub><strong>Recipe Details:</strong> Yield scaling, private ratings, cookbook actions, AI-illustration disclosure, and Start Cooking handoff.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/desktop-cooking-studio.jpg" alt="Cooking Buddy Cooking Studio with step-by-step progress bar, instruction ladder, and active timer" width="100%" />
      <br />
      <sub><strong>Cooking Studio:</strong> Step-by-step instruction ladder, Chef-Hat progress bar, and concurrent step-linked countdown timers.</sub>
    </td>
  </tr>
</table>

### Mobile Experience

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/screenshots/mobile-homepage.jpg" alt="Cooking Buddy mobile homepage with search, Today's Meal Plan, and floating bottom navigation" width="260" />
      <br />
      <sub><strong>Mobile Homepage:</strong> Search-first layout, Today's Meal Plan, Welcome Guide button, and floating glass-pill bottom navigation.</sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/screenshots/mobile-search.jpg" alt="Cooking Buddy mobile recipe search with compact two-column recipe cards" width="260" />
      <br />
      <sub><strong>Mobile Recipe Search:</strong> Compact toolbar controls and two-column recipe cards built for comfortable browsing on small screens.</sub>
    </td>
  </tr>
</table>

## Core Features

### Recipe Discovery and Search

- **Explore Homepage:** Branded editorial landing page with expandable search, Today's Meal Plan snapshot, Browse by Cuisine (Indian, Continental, Other), six rule-based Featured Collections, Quick and Easy time buckets, a fresh-session six-second Opening Experience, and an on-demand Guide and About panel.
- **Instant Local Search:** Search all 2,594 curated recipes locally by dish name, ingredient, Hindi or English alias, or regional cuisine. Includes multi-facet filtering, an optional explicit My Preferences filter, Recent Searches for your last four opened recipes, and Browser Back/Forward chunk and scroll restoration.

### Ingredient-Based Discovery (What Can I Cook?)

- **Flexible Ingredient Input:** Search or browse 266 canonical ingredients across 14 categories and 1,096 normalized aliases without assuming salt, oil, or spices are on hand unless selected.
- **Availability, Missing Items, and Substitutions:** Match ingredients in Quick Mode or Detailed Mode to separate Ready-to-Cook recipes from Almost-There suggestions, surfacing available, missing, approved substituted, and quantity-shortage states.

### Recipe Details and Smart Scaling

- **Servings and Scaling:** Displays original yields, lets you adjust servings from 1 to 100, and scales ingredient quantities mathematically while retaining original authored amounts and general guidance for nonlinear seasonings such as salt, spices, chillies, and leaveners.
- **Units, Allergies, and Personal Notes:** Converts displayed units across Metric, Imperial, and Indian conventions where reliable conversions exist, keeps Allergy Information strictly separate from Disliked Ingredients, toggles between English translation and original Hindi source instructions where available, and supports private notes and personal ratings.

### Cooking Studio

- **Focused Step-by-Step Guidance:** Single-instruction workspace paired with a numbered instruction ladder, Finish, Skip, and Undo actions, and completion safeguards that confirm before finishing a step with a running timer or finishing the final step while earlier steps remain incomplete.
- **Concurrent Timers and Recovery:** Run multiple independent step-linked countdown timers with audio and visual alerts, snooze controls, Screen Wake Lock support, on-demand Ingredients, Instructions, and Notes drawers, full reload recovery, and a persistent Active Cooking Session Bar when navigating away mid-cook.

### Meal Planner, Personal Cookbook, and Shopping Lists

- **Weekly Meal Planner:** Plan Breakfast, Lunch, Evening Snacks, and Dinner across Monday through Sunday with independent serving counts per recipe and reusable custom meals.
- **My Cookbook:** Manage Favourites, custom Collections (with automatic 2x2 illustration collages or optional local custom cover images), Cooking History, and **My Recipes** to create, edit, and cook personal recipes directly in Cooking Studio.
- **Shopping List:** Create standalone local shopping lists with optional descriptions, optional free-text quantities, check-off states, quick Undo on deletion, and 30-day recovery.

### Local-First Settings and Data Control

- **Preferences and Alerts:** Configure preferred cuisines, default Meal Planner servings, measurement system, difficulty and cooking-time preferences, allergies, disliked ingredients, and timer alert settings.
- **Capability Recovery and Backup:** View live browser capability and permission status (Notifications, Persistent Storage, Screen Wake Lock, Web Audio, and Backup/Restore), export and import full JSON backups, recover items from 30-day Recently Deleted, or reset everything with two-step Reset All Data.

## Technology Stack

| Layer | Technologies |
| --- | --- |
| Frontend | React 19, TypeScript 5.9, Vite 8, Tailwind CSS v4, React Router v7 |
| Typography and Icons | Self-hosted `@fontsource/playfair-display`, `@fontsource/inter`, `lucide-react` |
| Local Persistence and Validation | Dexie v4 (IndexedDB), Zod v4, Sonner |
| Testing and Quality | Vitest 5, React Testing Library, `fake-indexeddb`, Playwright (Chromium and WebKit), `@axe-core/playwright`, ESLint 9, Prettier 3 |
| Offline Data and Asset Pipeline | Python 3 standard library (`scripts/recipe-processing/`) and `cwebp` (build-time only) |

## Architecture and Local-First Storage

Cooking Buddy runs as a self-contained static single-page application. There is no backend server, no user account system, no cloud synchronization, and no runtime AI, LLM, or ML service.

- **IndexedDB (`CookingBuddyDB`, Dexie v3, 19 tables):** Stores favourites, collections, collection memberships, personal notes, personal ratings, cooking sessions, cooking history, session notes, meal plan entries, custom meals, preferences, allergy preferences, notification settings, recently deleted records, backup metadata, database metadata, shopping lists, shopping list items, and personal recipes locally in the browser.
- **Web Storage (lightweight UI state):** Uses `localStorage` for the first-visit welcome panel flag (`cb_welcome_info_seen_v1`) and recent searches (`cb_recent_searches_v1`), and `sessionStorage` for search scroll restoration (`cb_search_scroll_state_v1`) and test bypass flags (`cb_opening_skip_v1`).
- **Pre-Built Static Catalogue:** Search and matching indexes, reference mappings, and 11 recipe chunks (`v1.1.0`) are built offline, verified by SHA-256 checksums in `recipe-data/manifest.json`, and bundled into `dist/recipe-data/`.

### Repository Overview

| Directory | Responsibility |
| --- | --- |
| `src/` | Application code: routes, shared UI, Dexie v3 database layer, hooks, pure domain engines, and feature modules |
| `public/` | Static assets served directly, including 101 dual-resolution WebP recipe illustrations (`384` and `768`), branding WebPs, culinary background pattern, and favicon |
| `recipe-data/` | Pre-built static JSON catalogue (`2,594` recipes across 11 chunks), search and matching indexes, reference files, and integrity manifest |
| `data/raw/` | Immutable source dataset (`IndianFoodDatasetCSV.csv`) and provenance metadata |
| `scripts/recipe-processing/` | Deterministic offline Python data and asset pipeline scripts plus 34 integrity tests |
| `tests/` | Playwright E2E, accessibility, and performance suites (`tests/e2e/`), integration tests, and shared deterministic fixtures |
| `docs/` | Authoritative V1.0 Master Blueprint, decision logs, implementation plans, screenshots, illustration records, audit reports, and `DEVELOPMENT_LOG.md` |

## Getting Started

### Prerequisites

- **Node.js:** `>=22.22.2` (verified on Node.js `v24.19.0` and npm `11.17.0`).
- **Python 3 and `cwebp`:** Required only if running offline catalogue or illustration verification and regeneration scripts.
- **Environment variables:** None required. Cooking Buddy uses zero API keys or `.env` files.

### Installation and Local Development

```bash
# Install dependencies
npm install

# Start the local Vite development server (http://localhost:5173)
npm run dev
```

## Testing and Production Build

### Quality Gate and Build

```bash
# Run the complete quality gate (typecheck, lint, formatting, unit/integration tests, and build)
npm run check

# Individual checks and local production preview
npm run typecheck
npm run lint
npm run format:check
npm run build
npm run preview
```

### Automated Test Suites

```bash
# Vitest unit and integration suite (70 test files / 315 tests)
npm run test

# Playwright end-to-end suites (Chromium and WebKit)
npx playwright install chromium webkit
npm run test:e2e:chromium
npx playwright test --project=chromium --project=webkit

# Python offline catalogue and illustration integrity tests (34 tests)
python3 -m unittest discover -s scripts/recipe-processing/tests -p "test_*.py" -v
```

## Dataset and Attribution

### Recipe Dataset

The curated catalogue (`2,594` quality-qualified recipes in `recipe-data/`, curated from `6,871` raw rows) is derived from `IndianFoodDatasetCSV.csv`, distributed under the **CC0 1.0 Universal (Public Domain Dedication)** licence. Original source fields are preserved verbatim and attributed in-app.

### AI-Generated Recipe Illustrations

All 101 editorial food illustrations (`food-001` through `food-101`, covering 100% of the 2,594 recipes as local dual-resolution WebP assets) were pre-generated offline using AI-assisted illustration tools and manually reviewed prior to inclusion. No runtime AI image generation or external image hotlinking occurs.

Illustrations visually represent each recipe; the actual dish you prepare may differ in appearance, presentation, or ingredients. In-app disclosures appear on standard recipe cards, Featured Collections, Recipe Details, and the Homepage About panel.

## V1.0 Scope and Limitations

- **Single-browser local storage:** Personal data lives strictly in the local browser profile with no account login or automatic cross-device cloud sync. Use Settings -> Data Management JSON Backup Export and Import to move data manually.
- **Personal recipes (`My Recipes`):** Free-text ingredient quantities do not scale automatically when servings change (communicated inline), personal recipe image uploads are out of scope for V1.0, and personal recipes remain separate from Collections, Favourites, Meal Planner, and recipe-wide Notes or Ratings.
- **Dietary filtering disabled:** Because raw dataset diet labels do not guarantee strict dietary compliance, automated dietary filtering is intentionally disabled in V1.0.
- **Allergen safety and coconut disclosure:** Allergen indicators are based on listed ingredients only and cannot guarantee allergy safety (`canGuaranteeAllergySafety: false`). Coconut ingredients remain unmapped to tree nuts, with visible disclosures in Allergy views and Settings.
- **Safari Private Browsing:** WebKit's in-memory Private Browsing IndexedDB store blocks `Blob` writes for custom collection covers; Cooking Buddy detects this gracefully and falls back to automatic collages.

## Deployment

Cooking Buddy compiles into a self-contained static bundle in `dist/` (including `dist/recipe-data/` copied automatically by `vite.config.ts`) and is deployed using [`netlify.toml`](netlify.toml).

| Setting | Value |
| --- | --- |
| Live Website | [https://cooking-buddy-app.netlify.app/](https://cooking-buddy-app.netlify.app/) |
| Hosting Provider | Netlify |
| Production Branch | `develop` |
| Build Command | `npm run build` |
| Publish Directory | `dist` |
| Node.js Version | `22.22.2` (pinned in `netlify.toml`) |
| Environment Variables | None required |

Client-side routing fallback (`/* -> /index.html`, HTTP `200`) and cache/security headers are configured in [`netlify.toml`](netlify.toml) so direct links and refreshes across routes resolve cleanly.

## Specification and Project Documentation

This README is an orientation document and does not replace the authoritative V1.0 product specification:

- [`docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`](docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx) — Single source of truth for approved V1.0 scope, architecture, and constraints.

Supporting project records in `docs/`:

- `docs/decisions/` — Approved Phase 2, stage, Shopping List, and My Recipes decision logs.
- `docs/planning/` — Approved implementation readiness, stage, background, and UX refinement plans.
- `docs/screenshots/` — Product screenshots used in this README.
- `docs/illustration-production/` — 101-subject illustration catalogue, recipe mapping CSV, prompts, QC rules, and generation tracker.
- `docs/reports/` — Dataset validation reports and Stage 10 release-readiness, accessibility, cross-browser, and performance reports.
- `docs/DEVELOPMENT_LOG.md` — Chronological engineering log of completed milestones.
