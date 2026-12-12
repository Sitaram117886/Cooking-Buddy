# Cooking Buddy — Stage 8 Decision Log (My Cookbook)

- **Document ID:** CB-S8-DL-001
- **Version:** 1.0
- **Status:** Approved — Stage 8 Implementation Baseline
- **Date:** 12 December 2026
- **Approved:** 12 December 2026
- **Applies to:** Cooking Buddy V1.0 — Stage 8 (My Cookbook / Milestone M7: Personal Cookbook)
- **Authority Hierarchy:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` and `docs/decisions/PHASE_2_DECISION_LOG.md`. Does not modify Phase 0 or Phase 2 locked requirements.

---

## 1. Verified Baseline

- **Git baseline:** `develop` at `c18431e` (`merge: integrate Stage 6 Recipe Details into develop`), `main` untouched at `f49ba0a`.
- **Stage 8 isolated worktree:** `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-8` on branch `feature/stage-8-my-cookbook` (created cleanly from `develop` at `c18431e`).
- **Stage 7 isolation:** Existing Stage 7 branch `feature/stage-7-cooking-studio` and all its uncommitted work in `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy` remain completely untouched.
- **Database baseline:** `CookingBuddyDB` Dexie v1 (`DATABASE_SCHEMA_VERSION = 1`, 16 normalized tables); **zero Dexie schema migration required for Stage 8**.
- **Catalogue baseline:** `recipe-data/manifest.json` (`catalogueVersion: "1.0.0"`, `2,594` curated Approved recipes with stable `recipeId`s, `data/raw/IndianFoodDatasetCSV.csv` byte-identical SHA-256 `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`).

---

## 2. Formally Approved Stage 8 Decisions

### S8-D1 — My Cookbook Navigation
- **Status:** APPROVED — Option A
- **Blueprint / Phase 2 refs:** Blueprint §3, §4.2, §5.5, §15.5
- **Decision:**
  - Implement `/cookbook` as a single page with five accessible, URL-synchronized tabs: **Collections**, **Favourites**, **Notes**, **Ratings**, and **History**.
  - Default tab: **Collections**.
  - Query parameter: `?tab=collections|favourites|notes|ratings|history`. Missing or invalid `?tab` values resolve cleanly to `collections`.
  - Provide a dedicated Collection Detail route at `/cookbook/collections/:collectionId` (`ROUTES.COOKBOOK_COLLECTION`).
  - Preserve browser back/forward history and WAI-ARIA `tablist`/`tab`/`tabpanel` keyboard navigation (ArrowLeft/ArrowRight/Home/End).

### S8-D2 — Collection Covers
- **Status:** APPROVED — Option A
- **Blueprint / Phase 2 refs:** Blueprint §4.1, §5.5, §11, §11.1, §13.5
- **Decision:**
  - Render a dynamic 2×2 collage derived from the first four active collection recipes ordered by `addedAt` ascending, handling `0`, `1`, `2`, `3`, and `4+` recipes cleanly and updating automatically whenever membership changes while `coverType === 'auto'`.
  - Use approved V1.0 warm-editorial SVG placeholder artwork with restrained tonal/monogram variation so recipes sharing the same `placeholderKey` remain visually distinct without ever implying photographs.
  - Support custom cover upload for **JPEG, PNG, and WebP** files up to **5 MB** (`ALLOWED_COVER_MIME_TYPES`, `TEXT_LIMITS.maxCoverBlobBytes`), stored strictly as native `Blob` in IndexedDB (never Base64).
  - Once a custom cover is selected (`coverType === 'custom'`), it remains until the user explicitly chooses **Revert to Auto Collage** (`coverType: 'auto'`, `customCover: null`).
  - Reliably revoke created object URLs (`URL.revokeObjectURL`) to prevent memory leaks; handle invalid MIME types, oversize files, image decoding failures, and `StorageQuotaError` non-destructively without losing saved data.
  - Zero Dexie schema migration.

### S8-D3 — Overall Personal Ratings
- **Status:** APPROVED — Option A
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §5.5, §9, §11, §12.1, §13.1; Decisions `D05`, `D06`, `S6-D9`
- **Decision:**
  - Provide an accessible, private `1–5` interactive overall rating control editable in **both** My Cookbook (`Ratings` tab and cookbook rows) **and** Recipe Details Overview (upgrading Stage 6's read-only badge while preserving strict privacy).
  - Enforce at most one active overall rating per recipe (`personalRatings`), passing `D05` `expectedRevision` on updates and handling concurrent create/update conflicts gracefully.
  - Clearing a rating soft-deletes the active record with an Undo toast (inspecting `skippedDependents` on restore).
  - Keep overall `personalRatings` strictly independent of session-specific `cookingHistory.personalRating`.
  - Never expose ratings publicly or introduce Highest Rated catalogue sorting (`D06`).

### S8-D4 — Add Recipes Inside Collection Detail
- **Status:** APPROVED — Option A
- **Blueprint / Phase 2 refs:** Blueprint §5.5, §9, §11, §12.1, §13.2
- **Decision:**
  - Include an **Add Recipes** picker panel inside `/cookbook/collections/:collectionId` reusing Stage 4's local `search-index.json` and zero-dependency search engine.
  - Support selecting and adding multiple recipes in one flow while enforcing one active `(collectionId, recipeId)` pair per collection.
  - Preserve unavailable-recipe rows and stable IDs inside collections.
  - Removing a recipe soft-deletes only the `collectionRecipes` membership row and never alters favourites, personal notes, personal ratings, or cooking history.
  - Undo on membership removal inspects both `restored` and `skippedDependents` and communicates restoration conflicts honestly.

### S8-D5 — Personal Notes
- **Status:** APPROVED — Option A
- **Blueprint / Phase 2 refs:** Blueprint §5.4, §5.5, §9, §11, §13.1, §14.2; Decisions `D05`, `S6-D9`
- **Decision:**
  - In My Cookbook's Notes tab, group recipe-wide personal notes by recipe and order recipe groups by their most recently updated active note (`updatedAt` descending).
  - Provide inline create, edit, delete + Undo per recipe group AND a top-level **Add Note** action with a local recipe picker.
  - Render notes strictly as plain text (zero HTML/JS execution), preserve `createdAt` while updating `updatedAt` on edit, enforce `UnsavedChangesDialog` protection and `D05` optimistic revision safety, and support unavailable recipes.
  - Keep recipe-wide `personalNotes` strictly separate from Cooking Studio `sessionNotes`.

### S8-D6 — Stage 7 Isolation
- **Status:** APPROVED — Option A
- **Blueprint / Phase 2 refs:** Blueprint §16.1, §16.3; `IMPLEMENTATION_READINESS_PLAN.md` §7
- **Decision:**
  - Keep `feature/stage-7-cooking-studio` and all its uncommitted Stage 7 work untouched in `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy`.
  - Execute Stage 8 inside a dedicated sibling Git worktree (`/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-8`) on `feature/stage-8-my-cookbook` branched cleanly from verified `develop` (`c18431e`).
  - Keep Stage 8 independently testable and mergeable without modifying Cooking Studio or requiring Stage 7 to be merged first.

### S8-D7 — Favourite Sorting
- **Status:** APPROVED — Option A
- **Blueprint / Phase 2 refs:** Blueprint §5.5, §11, §12.1
- **Decision:**
  - Sort Favourites compact list rows by `updatedAt` descending (deterministic tie-break by `recipeId`).
  - Re-favouriting a soft-deleted favourite within the 30-day recovery window restores the existing record, preserves its original `createdAt`, updates `updatedAt` to the current timestamp, and moves it to the top of the Favourites list without creating duplicates.

---

## 3. Product-Owner Sign-Off Record

| Decision ID | Topic | Approved Option | Status |
|---|---|---|---|
| `S8-D1` | My Cookbook Navigation | Option A — `/cookbook?tab=...` (Collections default) + `/cookbook/collections/:collectionId` | Approved |
| `S8-D2` | Collection Covers | Option A — Dynamic 2×2 placeholder collage + custom JPEG/PNG/WebP `<=5MB` Blob upload + Revert to Auto | Approved |
| `S8-D3` | Overall Personal Ratings | Option A — Private 1–5 editable in My Cookbook and Recipe Details Overview (`D05`, `D06`) | Approved |
| `S8-D4` | Add Recipes in Collection Detail | Option A — Multi-recipe picker reusing Stage 4 local search + conflict-aware Undo | Approved |
| `S8-D5` | Personal Notes | Option A — Grouped by recipe (latest `updatedAt`), inline CRUD + top-level Add Note picker | Approved |
| `S8-D6` | Stage 7 Isolation | Option A — Separate sibling Git worktree on `feature/stage-8-my-cookbook` from `develop` (`c18431e`) | Approved |
| `S8-D7` | Favourite Sorting | Option A — Sort by `updatedAt` descending; re-favourite restores existing record & preserves `createdAt` | Approved |

- **Reviewed & Approved by:** Product Owner
- **Approval Date:** 12 December 2026
- **Implementation Authorization:** Authorized for complete local implementation and verification inside the isolated Stage 8 worktree (no commit, merge, push, or tag).
