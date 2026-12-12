# Cooking Buddy V1.0 — Stage 8 Readiness Audit (My Cookbook / Milestone M7)

- **Document ID:** CB-S8-RA-001
- **Version:** 1.0
- **Status:** Read-Only Readiness Audit — Awaiting Product-Owner Review & Decision Sign-Off
- **Audit Date:** 12 December 2026
- **Applies to:** Cooking Buddy V1.0 — Stage 8 (My Cookbook / Milestone M7: Personal Cookbook)
- **Authoritative Sources Audited:**
  - `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (§3, §4.1–§4.2, §5.4–§5.5, §5.7, §9, §11, §11.1, §12, §12.1, §13.1–§13.5, §14.1–§14.2, §15.5, §16, §17, §18, §19.1)
  - `docs/decisions/PHASE_2_DECISION_LOG.md` (`D01`, `D05`, `D06`, `D08`, `D15`)
  - `docs/decisions/STAGE_6_DECISION_LOG.md` (`S6-D7`, `S6-D8`, `S6-D9`, `S6-D10`)
  - `docs/planning/IMPLEMENTATION_READINESS_PLAN.md` (Stage 8 & Milestone M7)
  - `docs/DEVELOPMENT_LOG.md`
  - Actual repository source code, database layer, UI components, hooks, routes, and test suites.

---

## 1. Executive Summary

Cooking Buddy V1.0 already has a **strong, Blueprint-compliant IndexedDB persistence foundation** for Stage 8 on `develop` (`c18431e`): all 8 relevant normalized Dexie v1 tables (`favourites`, `collections`, `collectionRecipes`, `personalNotes`, `personalRatings`, `cookingSessions`, `cookingHistory`, `sessionNotes`) plus `recentlyDeleted`, Zod validation schemas, optimistic revision tracking (`D05`), atomic cascading soft-deletion, and dependency-aware restoration (`D15`) were built and verified in Stage 2. In addition, Stage 4 delivered `DatabaseProvider`, `useFavourites`, and `FavouriteButton` (with Undo and cross-tab sync), and Stage 6 delivered per-recipe `SaveToCookbookPanel`, `RecipeNotesPanel`, read-only private rating display, and `RecipeUnavailableState`.

However, the **My Cookbook destination (`/cookbook`) itself is still a Stage 1 `RoutePlaceholder`**. Every user-facing personal organization view inside `/cookbook` — Favourites compact list, 3:1 Collection cards grid with 2×2 auto-collage covers (and custom Blob cover management), Collection Detail view, Collection rename/delete, global Personal Notes view, interactive Private Overall Ratings (`1–5`) CRUD, and Cooking History compact list with linked `sessionNotes` — is **missing**.

### Readiness Verdict

| Area | Classification | Key Finding |
|---|---|---|
| 1. Favourites Management | `PARTIALLY IMPLEMENTED` | DB repo, `DatabaseProvider`, `useFavourites`, `FavouriteButton`, Undo, and cross-tab sync exist; `/cookbook` Favourites compact list and unavailable-recipe rows are missing. |
| 2. Personal Collections (Create, Rename, Delete) | `PARTIALLY IMPLEMENTED` | DB repo + atomic cascade soft-delete/restore exist; Stage 6 supports inline creation only. Rename, Delete + Undo UI, 3:1 collection cards, and Collection Detail are missing. |
| 3. Add & Remove Recipes from Collections | `PARTIALLY IMPLEMENTED` | DB repo + Stage 6 Recipe Details drawer exist; Collection Detail membership list, removal from within a collection, and conflict-aware restore handling are missing. |
| 4. Automatic 2×2 Collage Collection Covers (& Custom Blob Covers) | `MISSING` / `REQUIRES PRODUCT DECISION` | DB schema (`coverType`, `customCover: Blob`, 5 MB JPEG/PNG/WebP) exists; zero collage renderer or cover upload UI exists. V1.0 catalogue has zero photographic images (3 SVG placeholder keys only). |
| 5. Personal Recipe Notes | `PARTIALLY IMPLEMENTED` | DB repo (`listAllActive`, per-recipe CRUD) + Stage 6 Recipe Details `RecipeNotesPanel` exist; global My Cookbook Personal Notes view is missing. |
| 6. Personal Recipe Ratings | `PARTIALLY IMPLEMENTED` / `REQUIRES PRODUCT DECISION` | DB repo enforces single active `1–5` rating + `D05` revision, but lacks `listAllActive()`. Stage 6 shows read-only badge only; zero interactive create/update/delete UI exists. |
| 7. Cooking History Interface & Stage 7 Boundaries | `MISSING` (UI) — **Not DB-Blocked** | DB tables & `cookingHistoryRepository` exist on `develop` (Stage 2). Zero History UI exists. Live production of new history rows via Cooking Studio awaits Stage 7 merge, but Stage 8 UI can be implemented and verified cleanly against the locked Dexie v1 contract. |

### Genuine Blockers Before Stage 8 Implementation Begins

1. **Git Branching / Working-Tree Hygiene Blocker (Operational):** The workspace is currently checked out on `feature/stage-7-cooking-studio` with **77 uncommitted Stage 7 files** (Stage 7 is on hold). Stage 8 must **not** be implemented on top of an uncommitted, unreviewed Stage 7 working tree. Before implementation starts, the product owner must decide whether to (a) commit/park Stage 7 safely on its branch and branch `feature/stage-8-my-cookbook` cleanly from `develop` (`c18431e`), or (b) accept and merge Stage 7 into `develop` first.
2. **Product Decisions Required (`S8-D1` through `S8-D7`):** Seven open UX/scope details (documented in §11) require explicit product-owner approval before coding — notably `/cookbook` tab/route architecture, 2×2 collage behavior with SVG placeholders and custom cover upload scope, whether interactive overall rating editing also unlocks on Recipe Details Overview, and branch sequencing relative to Stage 7.
3. **Zero Database Migration Blocker:** Stage 8 requires **zero Dexie schema migrations** (`DATABASE_SCHEMA_VERSION = 1` stays unchanged), needing only three small read-only repository query helpers (`personalRatingsRepository.listAllActive`, `collectionsRepository.listAllActiveMemberships`, and `sessionNotesRepository.listAllActiveByHistoryIds` / `listAllActive`).

---

## 2. Blueprint Requirements and Traceability

| Req ID | Blueprint / Decision Reference | Exact Authoritative Requirement |
|---|---|---|
| `CB-REQ-01` | Blueprint §3, §5.5, §16 | My Cookbook (`/cookbook`) is one of the 5 locked primary navigation destinations covering Favourites, Collections, Personal Notes, Private Overall Ratings, and Cooking History (Milestone M7). |
| `CB-REQ-02` | Blueprint §5.5, §9 | Favourites, collection membership, personal notes, personal ratings, and cooking history are **mutually independent**. Adding a recipe to a collection never auto-favourites it; removing a favourite never alters collection membership; removing a recipe from a collection affects only that relationship. |
| `CB-REQ-03` | Blueprint §5.5, §11, §12.1, §13.1 | **Favourites:** One record per `recipeId`. Re-favouriting a soft-deleted record within the 30-day recovery window restores the existing record rather than creating a duplicate. Rendered in My Cookbook as **compact list rows, not tiles**. |
| `CB-REQ-04` | Blueprint §5.5, §11, §12.1 | **Collections:** Create, rename, and delete. Duplicate collection names are explicitly allowed. Recipe count is derived from active `collectionRecipes` rows. One recipe may belong to multiple collections; prevent duplicate active `(collectionId, recipeId)` pair within one collection (deleted historical relationships may remain). |
| `CB-REQ-05` | Blueprint §5.5, §11, §11.1 | **Collection Covers:** Auto 2×2 collage from the first four recipe images; updates dynamically until a custom cover is selected; once selected, custom cover remains (`cover_type: 'auto' | 'custom'`). Custom cover images must be stored as **`Blob` in IndexedDB, never Base64**. |
| `CB-REQ-06` | Blueprint §5.5 | **Collection Card Layout:** `3:1` horizontal layout (image on left, title and recipe count on right); **two columns on desktop, one column on mobile**. |
| `CB-REQ-07` | Blueprint §13.1, §13.2, `D15` | **Collection Deletion & Restoration:** Soft-deleting a collection atomically soft-deletes the collection and all its active `collectionRecipes` relationships; restoring restores eligible relationships together without deleting recipes or other personal data. Removing a single recipe from a collection soft-deletes only that `collectionRecipes` row. Eligible individual deletions offer Undo and 30-day Recently Deleted retention. |
| `CB-REQ-08` | Blueprint §5.4, §5.5, §9, §11, §13.1, §14.2, `D05` | **Personal Notes:** Multiple plain-text recipe-wide notes per recipe with timestamps (`createdAt`, `updatedAt`), create/edit/delete, global access from My Cookbook and Recipe Details, plain-text rendering only (never HTML/JS execution). Editing updates `updatedAt` only (preserving `createdAt`) and enforces `D05` optimistic revision checks. Strictly separate from `sessionNotes`. |
| `CB-REQ-09` | Blueprint §5.5, §11, §12.1, §13.1, `D05`, `D06` | **Personal Ratings:** Private `1–5` overall personal rating; at most **one active overall rating per recipe**, updateable in place (`expectedRevision` enforced). Strictly private to My Cookbook (never public ratings, never catalogue-wide "Highest Rated" sort per `D06`). Distinct from session-specific `cookingHistory.personalRating`. |
| `CB-REQ-10` | Blueprint §5.5, §9, §11, §12.1, §13.2 | **Cooking History:** Compact list rows (not tiles), ordered **newest first**. Each completed attempt is a separate entry displaying date, session rating, servings, active duration, linked `sessionNotes`, and original recipe link. Deleting a history entry atomically soft-deletes the history row and its linked `sessionNotes`, while leaving `cookingSessions`, recipe-wide `personalNotes`, and `personalRatings` intact. |
| `CB-REQ-11` | Blueprint §4.2, §9, §13.2, `S6-D7` | **Unavailable Recipe Preservation:** If a recipe is absent from the loaded catalogue, preserve all personal records (favourites, collection memberships, personal notes, personal ratings, cooking history) with zero orphan cleanup, display **Recipe Unavailable** clearly, and automatically reconnect if the same stable `recipeId` returns. |
| `CB-REQ-12` | Blueprint §5.5, §5.7, §18 | **Hard V1.0 Boundaries:** Original recipes are immutable (no custom recipe editor); Shopping List remains a Coming Soon placeholder only; no cloud sync, accounts, public reviews/ratings, AI/ML, or dark mode. |
| `CB-REQ-13` | Blueprint §13.4, §13.5, `D05` | **Multi-Tab & Failure Safety:** Detect cross-tab mutations via `BroadcastChannel` (`dbChangeNotifier`), prevent stale writes silently overwriting newer data, show success only after IndexedDB confirmation, and handle `StorageQuotaError` non-destructively (preserving saved data and warning the user). |

---

## 3. Existing Implementation Inventory

### 3.1 What Stage 2 Built (Merged on `develop` at `5b57882`)
- **Database Schema (`src/database/db.ts`, `src/database/types.ts`, `src/database/schemas.ts`):** All 16 Dexie v1 tables, indexes, Zod validators, `TEXT_LIMITS` (`collectionName: 100`, `collectionDescription: 500`, `personalNoteContent: 10_000`, `sessionNoteContent: 10_000`, `maxCoverBlobBytes: 5 * 1024 * 1024`), `ALLOWED_COVER_MIME_TYPES` (`image/jpeg`, `image/png`, `image/webp`).
- **Repositories (`src/database/repositories/`):**
  - `favouritesRepository.ts`: `listActive`, `getByRecipeId`, `addFavourite` (atomic restore-on-re-favourite + cleanup of `recentlyDeleted`), `removeFavourite` (revision-checked soft-delete + `recentlyDeleted`).
  - `collectionsRepository.ts`: `listActive`, `getById`, `createCollection`, `updateCollection` (supports name, description, `coverType`, `customCover`), `listRecipesInCollection`, `listMembershipsByRecipeId` (added in Stage 6), `addRecipeToCollection`, `removeRecipeFromCollection`, `softDeleteCollection` (atomic cascade).
  - `personalNotesRepository.ts`: `listByRecipeId`, `listAllActive`, `createNote`, `updateNote` (preserves `createdAt`, updates `updatedAt` + `revision`), `softDeleteNote`.
  - `personalRatingsRepository.ts`: `getActiveByRecipeId`, `setRating` (enforces 1 active rating per recipe + `D05` revision), `softDeleteRating`.
  - `cookingHistoryRepository.ts`: `listActiveNewestFirst`, `listByRecipeId`, `getById`, `softDeleteHistoryEntry` (atomic cascade to linked `sessionNotes`).
  - `sessionNotesRepository.ts`: `listBySessionId`, `listByHistoryId`, `createNote`, `updateNote`, `softDeleteNote`.
- **Recovery & Concurrency (`src/database/recentlyDeleted.ts`, `src/database/concurrency.ts`, `src/database/errors.ts`):** `restoreRecentlyDeletedRecord`, `restoreRecentlyDeletedGroup`, `purgeExpiredRecentlyDeleted`, `dbChangeNotifier` (`BroadcastChannel`), `RevisionConflictError`, `ConstraintViolationError`, `StorageQuotaError`.

### 3.2 What Stage 4 Built (Merged on `develop` at `e32403c`)
- **`src/app/providers/DatabaseProvider.tsx` & `databaseContext.ts`:** Single-boot `initializeDatabase()`, global `favouritesByRecipeId`, `pendingFavouriteIds`, `toggleFavourite` with Undo toast (`restoreRecentlyDeletedRecord`), cross-tab `BroadcastChannel` refresh for `favourites`, `preferences`, `allergyPreferences`, `recentlyDeleted`.
- **`src/hooks/useFavourites.ts`:** Shared hook wrapping `DatabaseProvider` favourite state/toggle.
- **`src/components/recipe/FavouriteButton.tsx`:** Accessible heart toggle button (`>=44px` touch target) used on Explore, Search, What Can I Cook?, and Recipe Details.
- **`src/services/catalogue/catalogueLoader.ts` & `src/hooks/useCatalogue.ts`:** Cached `loadDiscoveryBundle()` (`search-index.json`, `2,594` `CatalogueRecipeSummary` rows with `recipeId`, `name`, `cuisineDisplay`, `totalTimeMins`, `difficulty`, `placeholderKey`, allergen IDs) — ideal for resolving recipe metadata across all My Cookbook views without loading full recipe chunks!

### 3.3 What Stage 6 Built (Merged on `develop` at `c18431e`)
- **`src/features/recipe-details/hooks/useRecipePersonalData.ts`:** Per-recipe hook managing `collections`, `memberships`, `notes`, read-only `personalRating`, and `resumableSession` with Undo toasts and `D05` `RevisionConflictError` handling.
- **`src/features/recipe-details/components/SaveToCookbookPanel.tsx`:** Drawer on Recipe Details allowing multi-collection toggle (independent from Favourites), Undo on membership removal, and inline collection creation (`name`, `description`).
- **`src/features/recipe-details/components/RecipeNotesPanel.tsx`:** Drawer on Recipe Details providing full per-recipe plain-text note CRUD, `UnsavedChangesDialog` guard, character counter (`10,000`), timestamps, Undo on delete, and `D05` conflict warning.
- **`src/features/recipe-details/components/RecipeOverviewSection.tsx`:** Displays existing private `personalRating` **strictly read-only** (`S6-D9`).
- **`src/features/recipe-details/components/RecipeUnavailableState.tsx`:** Preserves and displays counts of all local personal records when a valid `recipeId` is missing from the loaded catalogue (`S6-D7`).

### 3.4 What Stage 7 Built (Uncommitted on `feature/stage-7-cooking-studio` — NOT on `develop`)
- **Cooking Studio completion pipeline:** Creates `cookingHistory` rows via `cookingSessionsRepository.completeSession` (with optional `personalRating: 1..5 | null`) and links active `sessionNotes` to `historyId`.
- **`cookingHistoryRepository.updatePersonalRating`** (`src/database/repositories/cookingHistoryRepository.ts`): Added for Stage 7 `UX-D1` post-completion enrichment.
- **`sessionNotesRepository` optional `expectedOwner`:** Added to `createNote`, `updateNote`, `softDeleteNote` for D12 active-session fencing (backwards-compatible; omitted when editing/reading completed history notes).
- **`SessionNotesDrawer.tsx` & `SessionCompletedView`:** In-session note CRUD and post-completion summary enrichment.

### 3.5 Current Stage 8 Placeholder
- **`src/features/cookbook/CookbookPage.tsx`:** 13-line `RoutePlaceholder` at `ROUTES.COOKBOOK` (`/cookbook`), already wired in `src/app/router/router.tsx` and both `DesktopTopNav` / `MobileBottomNav`.

---

## 4. Feature-by-Feature Readiness Assessment

### Feature 1 — Favourites Management
- **Classification:** `PARTIALLY IMPLEMENTED`
- **Blueprint Requirement:** §5.5, §9, §11, §12.1, §13.1–§13.2 (compact list rows, not tiles; one record per recipe; re-favourite within 30-day window restores existing record; independent from collections; Undo on removal; preserve unavailable recipes).
- **Existing Implementation:**
  - `src/database/repositories/favouritesRepository.ts` (`listActive`, `getByRecipeId`, `addFavourite`, `removeFavourite`).
  - `src/app/providers/DatabaseProvider.tsx`, `src/hooks/useFavourites.ts`, `src/components/recipe/FavouriteButton.tsx`.
  - `src/components/recipe/RecipeCard.tsx` already has a `variant="compact"` horizontal row layout!
- **Existing Database Support:** Complete (`favourites` table, `recipeId` PK, `deletedAt` index, atomic restore on re-favourite, `recentlyDeleted` cleanup).
- **Missing Functionality:**
  - Favourites view inside `/cookbook` rendering active favourites as compact list rows (`RecipeCard variant="compact"` or dedicated compact list row) with recipe link, cuisine/time/difficulty metadata, allergy indicator (`evaluateCardAllergy`), personal rating cue if present, and Remove Favourite button with Undo toast.
  - Empty state (`EmptyState` with link to Explore).
  - Unavailable-recipe compact row when a favourited `recipeId` is missing from `search-index.json` (showing `Recipe Unavailable` badge, link to `/recipes/:recipeId`, and Remove Favourite action).
  - Cross-tab refresh when favourites change in another tab (already supported by `DatabaseProvider`, just needs consumption in `/cookbook`).
- **Required Changes:** Build My Cookbook Favourites list component consuming `DatabaseProvider.favouritesByRecipeId` + `useCatalogue` (`searchIndex` map by `recipeId`). Verify sort order on re-favourite (`S8-D7`).
- **Dependencies & Risks:** Depends only on Stage 2 + Stage 4 (`develop`). Low risk.
- **Important Edge Cases:**
  - Rapid double-click on Remove/Add (already guarded by `pendingFavouriteIds` in `DatabaseProvider`).
  - Re-favouriting within 30 days restores existing row (`revision` incremented, `recentlyDeleted` entry removed); clicking Undo on an *older* removal toast after manual re-favourite must not error or overwrite (`restoreRecentlyDeletedRecord` throws `RecordNotFoundError` because the `recentlyDeleted` entry was already cleaned up by `addFavourite` — `DatabaseProvider` currently catches and shows an error toast; should handle gracefully!).
  - Unavailable recipe in Favourites (must never crash or hide the entry).
- **Required Tests:** Unit/component tests for compact row rendering, empty state, remove + Undo, re-favourite restoration, cross-tab sync, unavailable recipe row; E2E journey Explore → Favourite → My Cookbook → Unfavourite → Undo → Reload.

---

### Feature 2 — Personal Collections: Create, Rename, and Delete
- **Classification:** `PARTIALLY IMPLEMENTED`
- **Blueprint Requirement:** §5.5, §9, §11, §12.1, §13.1–§13.2, `D05`, `D15` (create, rename, delete; duplicate names allowed; derived recipe counts; 3:1 horizontal cards with image left and title/count right; 2 columns desktop / 1 mobile; atomic cascade soft-delete of collection + memberships with Undo restoration; never deletes recipes or other personal data).
- **Existing Implementation:**
  - `src/database/repositories/collectionsRepository.ts` (`listActive`, `getById`, `createCollection`, `updateCollection`, `softDeleteCollection`).
  - `src/features/recipe-details/components/SaveToCookbookPanel.tsx` (inline creation only, scoped to Recipe Details).
- **Existing Database Support:** Complete for CRUD and atomic cascade soft-delete/restore. Missing one batch helper (`listAllActiveMemberships()`) to avoid N+1 queries when computing counts and first-4 collage recipe IDs for every collection card.
- **Missing Functionality:**
  - Collections section on `/cookbook` displaying **3:1 horizontal collection cards** (`grid-cols-1 md:grid-cols-2` or `lg:grid-cols-2`), image/collage left, title + optional description + derived recipe count right.
  - Standalone **Create Collection** dialog/form (supporting duplicate names, optional description up to 500 chars, name up to 100 chars).
  - **Rename / Edit Collection** dialog (passing `expectedRevision` for `D05`, handling `RevisionConflictError` without silently overwriting, preserving `coverType` and `customCover`).
  - **Delete Collection** confirmation dialog (`ConfirmDialog`) explaining that recipes, favourites, notes, ratings, and history remain unaffected, followed by atomic `softDeleteCollection` and an **Undo toast** invoking `restoreRecentlyDeletedRecord(db, deletedRecordId)` (restoring both collection and eligible memberships together!).
  - Dedicated **Collection Detail** view (e.g., `/cookbook/collections/:collectionId`) with rename, cover settings, delete, and recipe list.
- **Required Changes:** Add `collectionsRepository.listAllActiveMemberships()`, build `useCookbookCollections` hook, `CollectionCard` (3:1 horizontal), `CollectionFormDialog` (Create/Rename), `DeleteCollectionDialog`, and `CollectionDetailView` / route.
- **Dependencies & Risks:** Depends only on Stage 2 + Stage 3 + Stage 4 (`develop`). Medium risk around `D05` revision conflicts during concurrent rename/delete across two tabs.
- **Important Edge Cases:**
  - Two collections with identical names (must distinguish by `collectionId`, never key or deduplicate by `name`).
  - Deleting a collection with 0 recipes vs. 10 recipes (including unavailable recipes) and clicking Undo -> restores collection + all eligible memberships + preserved `customCover` Blob!
  - Stale rename or stale delete across two tabs -> `RevisionConflictError` triggers reload + warning toast.
  - Invalid/deleted `:collectionId` URL -> friendly Not Found / Collection Unavailable state with link back to `/cookbook`.
- **Required Tests:** Integration tests for `listAllActiveMemberships`, duplicate names, rename revision conflict, cascade delete + Undo restoring memberships & Blob cover, independence from favourites/notes/ratings/history; E2E journey Create → Rename → Add recipes → Delete → Undo → Reload.

---

### Feature 3 — Add and Remove Recipes from Collections
- **Classification:** `PARTIALLY IMPLEMENTED`
- **Blueprint Requirement:** §5.5, §9, §11, §12.1, §13.2 (one recipe can belong to multiple collections; prevent duplicate active pair within one collection; deleted historical pairs may remain; removing recipe soft-deletes only the relationship and never deletes favourites, notes, ratings, or history; Undo on removal).
- **Existing Implementation:**
  - `src/database/repositories/collectionsRepository.ts` (`listRecipesInCollection`, `listMembershipsByRecipeId`, `addRecipeToCollection`, `removeRecipeFromCollection`).
  - `src/features/recipe-details/components/SaveToCookbookPanel.tsx` & `useRecipePersonalData.ts` (toggle assignment from Recipe Details).
- **Existing Database Support:** Complete (`collectionRecipes` table, `[collectionId+recipeId]` compound index, atomic parent-active + active-pair uniqueness checks, `checkRestoreConflict` in `recentlyDeleted.ts`).
- **Missing Functionality:**
  - Viewing all recipes inside a collection (`CollectionDetailView`), ordered deterministically (`addedAt`), with unavailable-recipe rows preserved.
  - Removing a recipe directly from inside Collection Detail with an Undo toast that checks `RestoreOperationResult.skippedDependents` (if the user re-added the recipe before clicking Undo, inform cleanly instead of falsely claiming restore).
  - Adding recipes directly from inside Collection Detail (optional picker reusing Stage 4 search index — flagged in `S8-D4`).
- **Required Changes:** Build collection membership list UI, remove-with-Undo flow (inspecting `restored.length` vs `skippedDependents.length`), and optional Add Recipes modal/panel if approved (`S8-D4`).
- **Dependencies & Risks:** Depends on Stage 2 + Stage 4 (`develop`). Low–medium risk.
- **Important Edge Cases:**
  - Removing recipe from Collection A must leave it in Collection B and leave Favourites/Notes/Ratings/History untouched.
  - Remove → Re-add (creates new `colrec_*` row while historical soft-deleted row stays) → Click old Undo toast -> `checkRestoreConflict` rejects duplicate active pair cleanly without corrupting active membership.
  - Removing one of the first 4 recipes in an `auto`-cover collection must immediately recompute the 2×2 collage from the updated first 4 active recipes!
- **Required Tests:** Component/integration tests for multi-collection membership, duplicate-pair rejection, remove + Undo, remove → re-add → stale-Undo conflict handling, auto-collage update on membership change, and unavailable-recipe removal.

---

### Feature 4 — Automatic 2×2 Collage Collection Covers (and Custom Cover Blobs)
- **Classification:** `MISSING` / `REQUIRES PRODUCT DECISION`
- **Blueprint Requirement:** §5.5, §11, §11.1, §13.5 (`coverType: 'auto' | 'custom'`, `customCover: Blob | null`; auto 2×2 collage from first four recipe images; updates until custom cover selected; custom cover remains; stored as `Blob` in IndexedDB, never Base64; handle `StorageQuotaError` gracefully).
- **Existing Implementation:**
  - **Database/Schema only:** `collectionRecordSchema` validates `coverType: 'auto' | 'custom'`, `customCover: Blob | null` (`ALLOWED_COVER_MIME_TYPES`: JPEG/PNG/WebP; `TEXT_LIMITS.maxCoverBlobBytes`: 5 MB), enforcing `custom ⇒ non-null Blob` and `auto ⇒ null`. `collectionsRepository.updateCollection` already accepts `coverType` and `customCover`.
  - **UI:** Zero implementation exists (`CollectionCover` component does not exist).
- **Critical V1.0 Catalogue Reality (Verified Directly):**
  - All `2,594` V1.0 recipes have `image: { type: "placeholder", sourceImageAvailable: false, placeholderKey: "placeholder-indian" | "placeholder-continental" | "placeholder-other" }`.
  - Therefore, an auto 2×2 collage in V1.0 is computed **dynamically in the UI** from the first 4 active recipes' `placeholderKey` + recipe metadata (requiring **0 bytes** of IndexedDB Blob storage!).
  - Because `2,017` of `2,594` recipes (`77.8%`) share `placeholder-indian`, rendering four identical copies of `RecipePlaceholderImage` without visual variation can look repetitive unless a clean warm-editorial 2×2 tile variant (e.g., subtle tonal shifts or dish monogram/cuisine artwork within the approved palette, while remaining ready for future real recipe images) is approved (`S8-D2`).
- **Missing Functionality:**
  - `CollectionCover` component rendering:
    - When `coverType === 'custom'` and `customCover instanceof Blob`: displays object URL (`URL.createObjectURL(blob)`) with strict `useEffect` cleanup (`URL.revokeObjectURL`) and fallback if Blob fails to decode.
    - When `coverType === 'auto'`: dynamic 2×2 grid from the first 4 active recipes (ordered by `addedAt` ascending), gracefully handling `0`, `1`, `2`, `3`, and `4+` recipes (including unavailable recipes).
  - If custom cover upload is approved for Stage 8 (`S8-D2`): file picker accepting `image/jpeg,image/png,image/webp`, client-side validation (`<= 5 MB` + MIME check + safe image decode check), optional client-side downscaling/re-encoding to keep IndexedDB quota healthy, **"Revert to Auto Collage"** action (`coverType: 'auto', customCover: null`), and `StorageQuotaError` handling.
- **Dependencies & Risks:**
  - **Browser Storage Limitations:** Storing multiple 5 MB Blobs can hit Safari/mobile IndexedDB quota limits (`QuotaExceededError`). Must catch `StorageQuotaError`, preserve existing saved data, warn user without auto-deleting records (Blueprint §13.5), and strictly revoke `ObjectURL`s to prevent memory leaks.
  - **Safari / Brave / Firefox Blob Persistence:** IndexedDB `Blob` serialization works in modern Chrome, Safari 15+, Brave, Edge, and Firefox, but must be explicitly verified in E2E/cross-browser tests (storing as native `Blob`, never Base64 per §11.1).
- **Required Tests:** Unit/component tests for 0/1/2/3/4+ recipe auto-collage derivation, dynamic update when recipes are added/removed, custom cover persistence overriding auto updates, revert-to-auto, invalid MIME/oversize (>5 MB) rejection, `URL.revokeObjectURL` cleanup, and `StorageQuotaError` non-destructive handling.

---

### Feature 5 — Personal Recipe Notes
- **Classification:** `PARTIALLY IMPLEMENTED`
- **Blueprint Requirement:** §5.4, §5.5, §9, §11, §13.1, §14.2, `D05` (multiple plain-text recipe-wide notes per recipe; timestamps; create/edit/delete; global access in My Cookbook AND on Recipe Details; editing updates `updatedAt` only; strictly separate from `sessionNotes`; preserved when recipe unavailable).
- **Existing Implementation:**
  - `src/database/repositories/personalNotesRepository.ts` (`listByRecipeId`, `listAllActive`, `createNote`, `updateNote`, `softDeleteNote`).
  - `src/features/recipe-details/components/RecipeNotesPanel.tsx` & `useRecipePersonalData.ts` (full CRUD + Undo + `UnsavedChangesDialog` + `D05` conflict handling on Recipe Details).
- **Existing Database Support:** Complete (`personalNotes` table, `recipeId`/`updatedAt`/`deletedAt` indexes, `listAllActive()` already implemented and sorted newest-first by `updatedAt`!).
- **Missing Functionality:**
  - Global **Personal Notes** view inside `/cookbook` showing all active recipe-wide notes across the user's cookbook, clearly labelled as separate from Cooking Studio session notes.
  - Global Edit, Delete (with Undo toast), and Create Note actions directly from My Cookbook (with recipe link, `UnsavedChangesDialog` guard, `TEXT_LIMITS.personalNoteContent` `10,000`-char validation, plain-text rendering, and `D05` revision conflict resolution).
  - Graceful display for notes attached to unavailable recipes (still editable, deletable, and preserved).
- **Required Changes:** Build `useCookbookNotes` hook and `CookbookNotesSection` UI (potentially sharing note card/editor subcomponents with Stage 6 `RecipeNotesPanel` without breaking Stage 6). Confirm grouping vs. flat list layout (`S8-D5`).
- **Dependencies & Risks:** Depends only on Stage 2 + Stage 3 + Stage 4 (`develop`). Low risk.
- **Important Edge Cases:**
  - Multi-line plain text containing HTML/script characters (`<script>alert(1)</script>`) must render strictly as escaped plain text (`whitespace-pre-wrap`, zero `dangerouslySetInnerHTML`).
  - Editing a note must preserve `createdAt` unchanged while updating `updatedAt` and incrementing `revision`.
  - Editing the same note simultaneously on Recipe Details in Tab 1 and My Cookbook in Tab 2 -> `RevisionConflictError` reloads latest text and warns user without silent overwrite.
- **Required Tests:** Unit/component tests for global note listing, create/edit/delete + Undo, `createdAt` preservation on edit, XSS plain-text rendering, `UnsavedChangesDialog`, `D05` conflict across tabs, unavailable-recipe note access, and strict separation from `sessionNotes`.

---

### Feature 6 — Personal Recipe Ratings
- **Classification:** `PARTIALLY IMPLEMENTED` / `REQUIRES PRODUCT DECISION`
- **Blueprint Requirement:** §5.5, §9, §11, §12.1, §13.1, `D05`, `D06` (private `1–5` overall personal rating; one active overall rating per recipe, updateable; strictly private in My Cookbook, never public ratings or "Highest Rated" sort; distinct from `cookingHistory.personalRating`).
- **Existing Implementation:**
  - `src/database/repositories/personalRatingsRepository.ts` (`getActiveByRecipeId`, `setRating`, `softDeleteRating`).
  - `src/features/recipe-details/components/RecipeOverviewSection.tsx` displays existing `personalRating` **read-only** when present (`S6-D9`).
- **Existing Database Support:** Nearly complete — **missing `personalRatingsRepository.listAllActive()`** (needed to list all privately rated recipes in My Cookbook without scanning 2,594 recipe IDs).
- **Missing Functionality:**
  - `personalRatingsRepository.listAllActive()` sorted by `updatedAt` descending.
  - Accessible `1–5` star/number rating control (`PersonalRatingControl`) with explicit private label, update existing rating (passing `expectedRevision`), and clear/remove rating (soft-delete + Undo toast).
  - My Cookbook **Personal Ratings** view displaying all rated recipes (plus option to rate a recipe or adjust/clear ratings) with unavailable-recipe preservation.
  - **Product Decision (`S8-D3`):** Confirm whether interactive overall personal rating editing should also be wired into Recipe Details Overview (upgrading Stage 6's read-only badge) or remain exclusively inside My Cookbook.
- **Required Changes:** Add `listAllActive()` to `personalRatingsRepository.ts`, build `PersonalRatingControl` and `CookbookRatingsSection` (plus Recipe Details Overview hookup if approved by `S8-D3`).
- **Dependencies & Risks:** Depends on Stage 2 + Stage 4 (`develop`). Ensure `setRating` always passes `expectedRevision` when updating an existing active rating and handles `RevisionConflictError` + `ConstraintViolationError` (if another tab created a rating concurrently!) cleanly.
- **Important Edge Cases:**
  - Concurrent creation of a rating for the same recipe in two tabs -> second tab receives `ConstraintViolationError('unique_active_personal_rating')`, refreshes latest active rating, and notifies user cleanly.
  - Soft-deleting a rating, then creating a new rating, then clicking Undo on the old rating -> `checkRestoreConflict` detects the new active rating and skips restore cleanly without creating 2 active ratings!
  - Changing a recipe's overall `personalRating` must **never** alter any `cookingHistory.personalRating` row (and vice versa).
- **Required Tests:** Integration tests for `listAllActive()`, single-active-rating uniqueness, update with `D05` revision conflict, delete + Undo, stale-Undo conflict after re-rating, and independence from `cookingHistory.personalRating`; E2E rating create/update/clear/reload journey.

---

### Feature 7 — Cooking History Interface and Stage 7 Integration Boundaries
- **Classification:** `MISSING` (UI) — **Partially Coupled to Stage 7 for Live Data Production (Not Blocked for Stage 8 Implementation)**
- **Blueprint Requirement:** §5.5, §9, §11, §12.1, §13.2 (compact list rows, not tiles; newest first by `completedAt`; show date, session rating, servings, active duration, linked `sessionNotes`, and original recipe link; every completed attempt is separate; deleting a history entry soft-deletes the history row and its linked `sessionNotes` atomically while preserving `cookingSessions`, recipe-wide `personalNotes`, and `personalRatings`; preserve entries when recipe unavailable).
- **Existing Implementation:**
  - **Database (already on `develop` from Stage 2):** `cookingHistoryRepository.ts` (`listActiveNewestFirst`, `listByRecipeId`, `getById`, `softDeleteHistoryEntry`) and `sessionNotesRepository.ts` (`listBySessionId`, `listByHistoryId`, `createNote`, `updateNote`, `softDeleteNote`).
  - **UI:** Zero Cooking History UI exists anywhere in the app.
- **Existing Database Support:** Strong — missing only a batch read helper on `sessionNotesRepository` (`listAllActiveByHistoryIds` or `listAllActiveLinkedToHistory`) so My Cookbook can load all session notes for N history rows in 1 IndexedDB query instead of N queries.
- **Missing Functionality:**
  - Cooking History section inside `/cookbook` rendering **compact list rows** ordered newest-first (`completedAt` descending).
  - Each row displays: recipe name (linking to `/recipes/:recipeId`, or `Recipe Unavailable` fallback with `recipeId` preserved), completion date/time, servings cooked, formatted active duration (`activeDurationSeconds`), session-specific `personalRating` (if recorded, clearly distinguished from overall personal rating), expandable/inline list of linked `sessionNotes` (strictly distinct from recipe-wide `personalNotes`), and Delete History Entry action (with confirmation + Undo toast restoring both history row and linked `sessionNotes` atomically!).
  - Empty state explaining that completed Cooking Studio sessions appear here automatically.
- **Stage 7 Integration Boundaries (Critical — detailed further in §7):**
  - While Stage 7 remains unmerged on `feature/stage-7-cooking-studio`, `develop` still has the Stage 1 placeholder for `/recipes/:recipeId/cook`. Users on `develop` cannot create new `cookingHistory` rows through the Cooking Studio UI until Stage 7 merges.
  - **However, the IndexedDB contract (`CookingHistoryRecord`, `SessionNoteRecord`, `cookingHistoryRepository`, `sessionNotesRepository`) is already locked and identical on `develop` and `feature/stage-7-cooking-studio`!**
  - Stage 8 MUST NOT modify `cookingSessions` records, MUST NOT assume `session.recipeSnapshot` is required to render a history row (fallback cleanly to `searchIndex` lookup by `recipeId`, and if absent from catalogue, optional read of `cookingSessions.get(entry.sessionId)?.recipeSnapshot.name` or `Recipe Unavailable`), and MUST keep `cookingHistory.personalRating` and `sessionNotes` strictly separate from `personalRatings` and `personalNotes`.
- **Important Edge Cases:**
  - Same recipe cooked 3 times -> renders 3 separate rows newest-first (never deduplicated or collapsed).
  - Deleting a history entry with 2 linked `sessionNotes` -> soft-deletes history + both `sessionNotes` atomically; clicking Undo restores history + both `sessionNotes` together; recipe-wide `personalNotes`, `personalRatings`, and underlying `cookingSessions` row remain completely untouched!
  - History entry with `personalRating: null` and `0` session notes -> omits rating/notes cleanly without inventing placeholder stars.
  - History entry whose `recipeId` is missing from catalogue -> renders `Recipe Unavailable` (using snapshot recipe name if available, otherwise `recipeId`) while keeping date, servings, duration, session rating, session notes, and Delete + Undo fully functional.
- **Required Tests:** Integration tests for batch `sessionNotes` lookup, multiple attempts per recipe newest-first, cascade delete + Undo restoring linked `sessionNotes`, preservation of `cookingSessions` / `personalNotes` / `personalRatings`; component & E2E tests seeded via IndexedDB verifying full History rendering, delete + Undo, reload persistence, and unavailable-recipe resilience.

---

## 5. Database and Repository Assessment

### 5.1 Schema & Index Audit (`src/database/db.ts` — Dexie v1 on `develop`)

| Table | Primary Key & Indexes (`SCHEMA_V1_STORES`) | Stage 8 Readiness | Notes |
|---|---|---|---|
| `favourites` | `recipeId, deletedAt` | **Ready** | 1 row/recipe; restore-on-re-favourite cleans `recentlyDeleted`. |
| `collections` | `collectionId, name, deletedAt, updatedAt` | **Ready** | Allows duplicate names; `customCover: Blob \| null` (not Base64). |
| `collectionRecipes` | `id, [collectionId+recipeId], collectionId, recipeId, deletedAt` | **Ready** | Atomic active-pair uniqueness via compound index. |
| `personalNotes` | `noteId, recipeId, updatedAt, deletedAt` | **Ready** | Plain-text max `10,000` chars; `listAllActive()` already exists. |
| `personalRatings` | `ratingId, recipeId, deletedAt` | **Ready** | Single active rating per recipe; needs `listAllActive()` helper. |
| `cookingHistory` | `historyId, recipeId, sessionId, completedAt, deletedAt` | **Ready** | `listActiveNewestFirst()` + cascade soft-delete already exist. |
| `sessionNotes` | `noteId, sessionId, historyId, deletedAt` | **Ready** | Needs batch `listAllActiveLinkedToHistory()` helper. |
| `recentlyDeleted` | `deletedRecordId, originalRecordId, expiresAt, originalTable, groupId, parentDeletedRecordId` | **Ready** | Atomic parent+child restore, conflict checks, 30-day purge. |

### 5.2 Exact Repository Gaps (Zero Schema Migration Required)

| Repository | Missing Helper | Why Needed for Stage 8 |
|---|---|---|
| `personalRatingsRepository.ts` | `listAllActive(): Promise<PersonalRatingRecord[]>` | Global My Cookbook Personal Ratings view & showing private rating badges across Favourites/Collections without N+1 queries. |
| `collectionsRepository.ts` | `listAllActiveMemberships(): Promise<CollectionRecipeRecord[]>` | Computing derived recipe counts and first-4 recipe IDs (`addedAt` ascending) for all collection cards on `/cookbook` in 1 query. |
| `sessionNotesRepository.ts` | `listAllActiveLinkedToHistory(): Promise<SessionNoteRecord[]>` | Loading linked `sessionNotes` for all displayed `cookingHistory` rows in 1 query instead of N per-row queries. |

### 5.3 Subtle Repository & Provider Behaviours Verified in Code
1. **`DatabaseProvider.toggleFavourite` Undo Edge Case:** If a user un-favourites a recipe, manually clicks the heart again (which runs `addFavourite`, restoring the row and deleting its `recentlyDeleted` entry), and *then* clicks Undo on the still-visible toast, `restoreRecentlyDeletedRecord` throws `RecordNotFoundError` and `DatabaseProvider` surfaces a generic error toast. Stage 8 should handle `RecordNotFoundError` when the recipe is already active as a benign no-op ("Already in favourites").
2. **`restoreRecentlyDeletedRecord` Partial/Conflict Reporting:** `restoreRecentlyDeletedRecord` returns `{ restored, skippedDependents }` without throwing on uniqueness conflicts (e.g., stale Undo after re-adding a recipe to a collection or re-rating a recipe). Every Stage 8 Undo handler MUST inspect `restored.length` and `skippedDependents` so it never displays a misleading "Restored" toast when `restored.length === 0`.
3. **`collectionsRepository.softDeleteCollection` Blob Handling:** Stores `customCover: null, hasCustomCoverBlob: true` in `recentlyDeleted.recordSnapshot` while leaving the live `Blob` on the soft-deleted `collections` record so `restoreTypedTableRow` restores the Blob losslessly. No Base64 conversion occurs anywhere (compliant with Blueprint §11.1).
4. **Cross-Tab Notifications:** Every mutation across all 6 Stage 8 repositories emits typed `dbChangeNotifier.notify(...)` events after transaction commit (and zero notifications on rollback). Stage 8 hooks should subscribe to `['favourites', 'collections', 'collectionRecipes', 'personalNotes', 'personalRatings', 'cookingHistory', 'sessionNotes', 'recentlyDeleted']`.

---

## 6. UI and Navigation Assessment

### 6.1 Routing & Shell Integration
- `ROUTES.COOKBOOK` (`/cookbook`) is already active in `PRIMARY_NAV_DESTINATIONS`, `DesktopTopNav`, `MobileBottomNav`, and `src/app/router/router.tsx` (lazy-loaded `CookbookPage`).
- **Missing sub-route:** No route currently exists for viewing a single collection (`/cookbook/collections/:collectionId`). Adding a lazy child/sibling route under `appRoutes` (plus `ROUTES.COOKBOOK_COLLECTION = '/cookbook/collections/:collectionId'` and `buildCookbookCollectionPath(collectionId)` in `src/constants/routes.ts`) preserves clean back-button navigation and bookmarkable local URLs.
- **Shopping List Guardrail Confirmed:** `src/features/shopping-list/ShoppingListPage.tsx` verified strictly Coming Soon only — must remain untouched.

### 6.2 Blueprint Visual & Layout Mandates for Stage 8
- **Collection Cards (§5.5):** Must use a **3:1 horizontal layout** (cover left, title + derived recipe count right), arranged in **two columns on desktop, one column on mobile** (`grid-cols-1 md:grid-cols-2` or `lg:grid-cols-2`).
- **Favourites & Cooking History (§5.5):** Must use **compact list rows, not tiles** (`RecipeCard variant="compact"` is already built in Stage 3 and ready for reuse on Favourites; Cooking History needs a dedicated compact list row tailored to date, servings, active duration, session rating, linked session notes, and recipe link).
- **Warm Editorial Visual Direction (`D08`):** Reuse Stage 3 tokens (`tokens.css`), `Surface`, `Badge`, `Button`, `ConfirmDialog`, `Dialog`, `ResponsivePanel`, `FormField`, `EmptyState`, `ErrorState`, `Skeleton`, `UnsavedChangesDialog`, and `PageHeader` with WCAG 2.2 AA contrast and `>=44px` touch targets across `390×844`, `768×1024`, and `1440×900`.
- **Stage 6 Component Reuse Opportunity:** `RecipeNotesPanel.tsx` and `SaveToCookbookPanel.tsx` contain well-tested validation, `UnsavedChangesDialog`, and `D05` conflict patterns that can be reused or extracted into clean shared cookbook utilities without altering Stage 6 behavior.

---

## 7. Stage 7 Integration Dependencies

Because Stage 7 (`feature/stage-7-cooking-studio`) is currently **on hold and uncommitted**, this audit explicitly compared `develop` (`c18431e`) against the Stage 7 working tree:

| Integration Point | State on `develop` (`c18431e`) | State on `feature/stage-7-cooking-studio` | Impact on Stage 8 |
|---|---|---|---|
| `cookingHistory` & `sessionNotes` Dexie tables & indexes | **Present (Stage 2)** | Identical (`DATABASE_SCHEMA_VERSION = 1`) | **Zero conflict / zero migration.** |
| `cookingHistoryRepository` (`listActiveNewestFirst`, `listByRecipeId`, `getById`, `softDeleteHistoryEntry`) | **Present (Stage 2)** | Adds `updatePersonalRating` (Stage 7 `UX-D1`) | **Low merge risk** — Stage 8 does not need to touch `updatePersonalRating`; adding `listAllActive` happens in `personalRatingsRepository`, not `cookingHistoryRepository`. |
| `sessionNotesRepository` (`listBySessionId`, `listByHistoryId`, CRUD) | **Present (Stage 2)** | Adds optional `expectedOwner` param on writes | **Minor merge touchpoint** if Stage 8 adds `listAllActiveLinkedToHistory()` to `sessionNotesRepository.ts` — trivial clean additive merge if placed cleanly after `listByHistoryId`. |
| Live Cooking Studio session completion creating `cookingHistory` rows | **Not present** (`CookingStudioPage` is placeholder) | Implemented (`UX-D1` auto-complete + enrichment) | **Functional UX note only:** While Stage 7 is unmerged, users on `develop` will see My Cookbook's empty Cooking History state unless history rows are created/seeded; once Stage 7 merges into `develop`, completed Cooking Studio runs will populate My Cookbook's Cooking History immediately with zero Stage 8 rework! |
| `cookingSessions` active/paused resume links | Stage 6 `RecipeDetailsPage` already shows Resume CTA | Full Cooking Studio resume | Stage 8 Cooking History should link to `/recipes/:recipeId` (Blueprint §5.5: *"original recipe link"*), NOT directly into `/cook`, keeping Stage 8 completely decoupled from Stage 7 session locking (`D12`). |
| `catalogueVersion` (`1.0.0` on `develop` vs `1.1.0` on Stage 7) | `1.0.0` (`2,594` stable `recipeId`s) | `1.1.0` (exact same `2,594` stable `recipeId`s) | **Zero impact** — stable `recipeId`s and `search-index.json` shape are identical. |

**Bottom Line on Stage 7 Dependency:** Stage 8 is **NOT technically blocked by Stage 7**, provided Stage 8 branches cleanly from `develop` (`c18431e`) after Stage 7's uncommitted working tree is safely preserved, and Stage 8's Cooking History tests seed real Dexie `cookingSessions` + `cookingHistory` + `sessionNotes` records through the Stage 2 repositories.

---

## 8. Data Integrity and Deletion/Recovery Assessment

| Scenario | Verified Database Behaviour | Required Stage 8 UI Behaviour |
|---|---|---|
| **Delete Collection** | `collectionsRepository.softDeleteCollection` atomically soft-deletes the collection and all active `collectionRecipes` under one `groupId`/`parentDeletedRecordId`, preserving `customCover` Blob on the soft-deleted row and emitting post-commit notifications. Recipes, favourites, notes, ratings, and history are untouched. | Show `ConfirmDialog` stating other personal data is unaffected; persist first, update UI after DB confirmation; show Undo toast calling `restoreRecentlyDeletedRecord(db, deletedRecordId)` and verifying restored count. |
| **Remove Recipe from Collection** | `removeRecipeFromCollection` soft-deletes only that `collectionRecipes` row. | Immediately update collection count & auto 2×2 collage; offer Undo toast; inspect `skippedDependents` on restore in case recipe was re-added meanwhile. |
| **Un-favourite & Re-favourite** | `removeFavourite` soft-deletes; `addFavourite` within 30 days restores existing record, increments `revision`, and deletes matching `recentlyDeleted` entry. | Offer Undo toast; handle benign already-active case if user manually re-favourited before clicking Undo. |
| **Personal Note Edit & Delete** | `updateNote` preserves `createdAt`, updates `updatedAt`, increments `revision`, rejects stale `expectedRevision` with `RevisionConflictError`. `softDeleteNote` writes `recentlyDeleted`. | Plain-text rendering only; `UnsavedChangesDialog` on close/navigate with unsaved edits; on `RevisionConflictError`, reload latest text and warn user without overwriting; Undo toast on delete. |
| **Personal Rating Create, Update & Delete** | `setRating` enforces at most 1 active rating per recipe (`ConstraintViolationError` if active exists without `expectedRevision`; `RevisionConflictError` if stale). `softDeleteRating` writes `recentlyDeleted`. | Pass `expectedRevision` on updates; handle concurrent create/update conflicts gracefully; Undo toast on clear/delete inspecting `skippedDependents`. |
| **Delete Cooking History Entry** | `cookingHistoryRepository.softDeleteHistoryEntry` atomically soft-deletes the history row and all linked `sessionNotes` (`parentDeletedRecordId`), retaining `cookingSessions`, `personalNotes`, and `personalRatings`. | Confirm before deleting; show Undo toast calling `restoreRecentlyDeletedRecord` to restore history + linked `sessionNotes` together. |
| **Unavailable Recipe Preservation** | Database stores stable `recipeId` strings with zero automatic cascade/orphan deletion when a recipe is absent from `search-index.json`. | Render explicit `Recipe Unavailable` rows across Favourites, Collections, Notes, Ratings, and History while allowing read/edit/delete of all personal data and linking to `/recipes/:recipeId`. |
| **Storage Quota Full (`StorageQuotaError`)** | Dexie transactions roll back cleanly; `normalizeDatabaseError` maps `QuotaExceededError` to typed `StorageQuotaError`. | Catch `StorageQuotaError` (especially on custom cover Blob saves), keep saved data intact, and display a clear warning suggesting freeing storage or backing up without deleting records. |

---

## 9. Test Coverage Gaps

### Currently Covered (Existing Suites on `develop`)
- **Stage 2 Integration (`tests/integration/database.test.ts`):** Favourite restore-on-re-favourite, collection Blob cover + cascade delete + partial restore conflict, personal notes revisions, single active rating uniqueness, cooking history cascade delete + `sessionNotes` retention, bounded batch expiry.
- **Stage 4 Hook (`src/hooks/useFavourites.test.tsx`):** `DatabaseProvider` favourite persistence, Undo toast, BroadcastChannel cross-tab sync.
- **Stage 6 Unit/Component (`useRecipePersonalData.test.tsx`, `RecipeDetailsPage.test.tsx`):** Per-recipe collections drawer, inline creation, per-recipe notes CRUD + `D05` conflict + `UnsavedChangesDialog`, read-only rating pill, `RecipeUnavailableState`.

### Missing Test Coverage Needed for Stage 8
1. **Repository Unit/Integration Tests:**
   - `personalRatingsRepository.listAllActive()` (active-only, newest-first, ignores soft-deleted).
   - `collectionsRepository.listAllActiveMemberships()` (active-only, deterministic `addedAt` ordering).
   - `sessionNotesRepository.listAllActiveLinkedToHistory()` (excludes unlinked active-session notes and soft-deleted notes).
   - Stale Undo conflict tests for: re-favourited recipe, re-added collection membership, and re-rated recipe.
2. **Collage & Blob Cover Unit/Component Tests:**
   - Auto 2×2 collage derivation for `0`, `1`, `2`, `3`, `4`, and `6` recipes (verifying exact first-4 `addedAt` selection and live update on add/remove).
   - Custom cover `Blob` persistence, `URL.createObjectURL` / `URL.revokeObjectURL` lifecycle, MIME & 5 MB limit rejection, revert to auto collage, and `StorageQuotaError` rollback.
3. **My Cookbook Hooks & Component Tests:**
   - `CookbookPage` tab navigation & URL sync, Favourites compact list, 3:1 Collection cards (2-col desktop / 1-col mobile), Create/Rename/Delete Collection dialogs + Undo, Collection Detail view, Global Personal Notes view (XSS safety, `createdAt` preservation, `D05` conflict, `UnsavedChangesDialog`), Interactive Private Ratings view (uniqueness, `D05` conflict, independence from history rating), Cooking History compact list (newest-first, multiple attempts per recipe, linked `sessionNotes`, Delete + Undo preserving `cookingSessions` / `personalNotes` / `personalRatings`).
   - Unavailable-recipe resilience across all 5 Cookbook views (zero crashes, zero orphan cleanup, personal actions work).
   - Cross-tab `BroadcastChannel` refresh for every Stage 8 table.
4. **Playwright Chromium E2E Suite (`tests/e2e/cookbook.spec.ts`):**
   - Full end-to-end user journeys across desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) with zero console/page errors and zero horizontal overflow:
     - Favourite from Explore → verify compact row in My Cookbook → Remove + Undo → reload persistence.
     - Create collection (including duplicate name test) → Rename → Add recipes → verify 2×2 collage + count → Remove recipe + Undo → Delete collection + Undo → reload persistence.
     - Add/edit/delete Personal Notes globally & verify sync with Recipe Details (and strict separation from `sessionNotes`).
     - Set/update/clear private `1–5` overall rating & verify persistence + privacy (never appears in Search sort).
     - Seed completed cooking history + `sessionNotes` in IndexedDB → verify newest-first compact history rows, recipe link, delete + Undo restoring linked `sessionNotes` while preserving `personalNotes` and `personalRatings`.
     - Verify Shopping List remains strictly Coming Soon and zero V1.0 guardrails regressed.

---

## 10. Recommended Implementation Breakdown (Smallest Sensible Plan)

Assuming clean branch setup (`feature/stage-8-my-cookbook` branched from `develop` at `c18431e` once Stage 7's working tree is safely parked, OR after Stage 7 merges into `develop` per `S8-D6`), implement Stage 8 in **4 clean, bounded units**:

- **Unit 1 — Repository Read Helpers, Route Contract & Collage/Formatting Services (Zero Schema Migration):**
  - Add `personalRatingsRepository.listAllActive()`, `collectionsRepository.listAllActiveMemberships()`, and `sessionNotesRepository.listAllActiveLinkedToHistory()` (plus database integration tests).
  - Add `ROUTES.COOKBOOK_COLLECTION` (`/cookbook/collections/:collectionId`) and `buildCookbookCollectionPath` in `src/constants/routes.ts` + lazy route in `src/app/router/router.tsx`.
  - Add pure helper `src/services/cookbook/collectionCover.ts` (deterministic first-4 recipe selection, custom cover Blob MIME/size validation) + unit tests.
  - Tighten `DatabaseProvider.toggleFavourite` Undo handler so stale Undo after manual re-favourite degrades cleanly.
- **Unit 2 — My Cookbook Data Hooks & Cross-Tab State (`src/features/cookbook/hooks/`):**
  - Implement focused hooks (`useCookbookData` / `useCollectionDetail`) reading `search-index.json` via `useCatalogue` and IndexedDB repositories via `DatabaseProvider` (`database`, `notifier`), subscribing to all 8 Stage 8 tables on `dbChangeNotifier`, enforcing `D05` `RevisionConflictError` recovery, and checking `skippedDependents` on every Undo restore.
- **Unit 3 — My Cookbook Page, Collection Detail & Modular Section Components (`src/features/cookbook/`):**
  - Replace `CookbookPage.tsx` placeholder with tabbed/sectioned My Cookbook shell (`Collections`, `Favourites`, `Notes`, `Ratings`, `History`) synced cleanly via URL query param.
  - Build: `CollectionCover`, `CollectionCard` (3:1 horizontal, 2-col desktop / 1-col mobile), `CollectionFormDialog` (Create/Rename + optional custom cover upload/reset per `S8-D2`), `CollectionDetailPage`, `FavouritesSection` (compact list rows), `PersonalNotesSection` (global plain-text CRUD + `UnsavedChangesDialog`), `PersonalRatingsSection` + `PersonalRatingControl` (private `1–5` CRUD + optional Recipe Details hookup per `S8-D3`), and `CookingHistorySection` (newest-first compact rows with linked `sessionNotes` + cascade Delete/Undo).
  - Ensure `Recipe Unavailable` rows work cleanly across all 5 sections.
- **Unit 4 — Comprehensive Unit, Component, Integration & Playwright E2E Verification + Documentation:**
  - Add co-located unit/component tests, repository integration tests, and `tests/e2e/cookbook.spec.ts` across `1440×900`, `768×1024`, and `390×844`.
  - Run full regression (`npm run check`, `npm run test:e2e:chromium`, Python catalogue suite, raw CSV SHA-256 check) and update `docs/DEVELOPMENT_LOG.md`.

---

## 11. Unresolved Decisions Requiring Product-Owner Approval

Please confirm each of the following 7 decisions before Stage 8 implementation begins (none have been assumed or guessed):

| Decision ID | Topic | Options & Recommendation |
|---|---|---|
| **`S8-D1`** | **My Cookbook (`/cookbook`) Navigation Structure & Default Tab** | **Option A (Recommended):** Single `/cookbook` page with URL-synced accessible tabs (`?tab=collections\|favourites\|notes\|ratings\|history`, defaulting to `collections` — or `favourites` if preferred) plus a dedicated `/cookbook/collections/:collectionId` route for Collection Detail. **Option B:** Stacked overview page with inline expansion for collections. |
| **`S8-D2`** | **2×2 Auto Collage Rendering with V1.0 SVG Placeholders & Custom Cover Upload Scope** | **Option A (Recommended):** Render dynamic 2×2 collages from the first 4 active recipes' `placeholderKey` artwork (with clean 0/1/2/3/4-tile layout and subtle dish-initial/warm tonal variation so 4 Indian recipes look visually distinct, consuming 0 Blob storage) **AND** include custom cover image upload (`Blob` in IndexedDB, JPEG/PNG/WebP `<= 5 MB`, plus **Revert to Auto Collage**) in Stage 8 per Blueprint §5.5 & §11.1. **Option B:** Dynamic 2×2 auto collage only in Stage 8; defer custom cover upload to a follow-up. |
| **`S8-D3`** | **Interactive Overall Personal Rating Location** | **Option A (Recommended):** Enable interactive private `1–5` overall rating create/update/clear in **both** My Cookbook (`Ratings` tab & recipe rows) **and** Recipe Details Overview (upgrading Stage 6's read-only rating badge while staying strictly private per `D06`). **Option B:** Editable inside My Cookbook only; keep Recipe Details Overview read-only. |
| **`S8-D4`** | **Adding Recipes from Inside Collection Detail** | **Option A (Recommended):** Include an **"Add Recipes"** picker panel inside `/cookbook/collections/:collectionId` (reusing Stage 4's zero-dependency `search-index.json` search) in addition to Stage 6's "Save to Cookbook" drawer on Recipe Details. **Option B:** Add recipes to collections only from Recipe Details; Collection Detail supports viewing and removing only. |
| **`S8-D5`** | **Global Personal Notes Layout & Creation in My Cookbook** | **Option A (Recommended):** Group global Personal Notes by recipe (ordered by each recipe's most recently updated note) with inline Edit, Delete + Undo, and "+ Add Note" per recipe group plus a top-level "Add Note" recipe picker. **Option B:** Flat newest-first list of individual note cards (each showing recipe link + Edit/Delete). |
| **`S8-D6`** | **Git Branching Relative to On-Hold Stage 7** | **Option A (Recommended):** Safely preserve Stage 7's 77 uncommitted files on `feature/stage-7-cooking-studio` (via a WIP/checkpoint commit or explicit hold step authorized by the product owner), then create `feature/stage-8-my-cookbook` cleanly from `develop` (`c18431e`) so Stage 8 can be developed, tested, and merged independently without entangling Stage 7. **Option B:** Resume, accept, and merge Stage 7 into `develop` first, then branch `feature/stage-8-my-cookbook` from updated `develop`. |
| **`S8-D7`** | **Favourites List Sort Order on Re-Favourite** | **Option A (Recommended):** Sort Favourites compact list by `updatedAt` descending (so a recipe un-favourited and re-favourited within 30 days rises back to the top as most recently saved, while preserving `createdAt` in DB). **Option B:** Keep current `createdAt` descending sort from `favouritesRepository.listActive()`. |

---

## 12. Explicit Out-of-Scope Items (Must Remain Excluded in Stage 8)

Per Master Blueprint §§2.1, 5.5, 5.7, 18 and Implementation Readiness Plan §4:
- **No custom recipe editor** or mutation of immutable catalogue recipes.
- **No public ratings, public reviews, community counts, or "Highest Rated" catalogue sorting (`D06`).**
- **No Shopping List functionality** — `/shopping-list` remains strictly the Coming Soon placeholder.
- **No Meal Planner UI, Preferences UI, Allergy Settings UI, Notification Settings UI, JSON Backup/Restore UI, or Recently Deleted management page** (all belong to Stage 9).
- **No Cooking Studio modifications** (Stage 7 remains on hold and untouched by Stage 8).
- **No accounts, authentication, cloud sync, backend services, runtime AI/ML, Pantry Management, nutrition, equipment tracking, or dark mode.**
- **No Base64 storage of custom cover images** (`Blob` only in IndexedDB per §11.1).
