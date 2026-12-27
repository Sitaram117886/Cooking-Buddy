# Cooking Buddy — Stage 8 Implementation Plan (My Cookbook / Milestone M7)

- **Document ID:** CB-S8-IP-001
- **Version:** 1.0
- **Status:** Implemented and Verified Locally on `feature/stage-8-my-cookbook` (Isolated Worktree — Uncommitted, Awaiting Product Owner Review)
- **Date:** 12 December 2026
- **Authority:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, `docs/decisions/STAGE_8_DECISION_LOG.md`

---

## 1. Architecture & Component Boundaries

Stage 8 follows Cooking Buddy's feature-based modular architecture with strict separation between IndexedDB persistence (`src/database/`), pure domain services (`src/services/cookbook/`), reactive hooks (`src/features/cookbook/hooks/`), and presentational/interactive UI (`src/features/cookbook/components/`):

- **Zero Dexie Schema Migration:** `DATABASE_SCHEMA_VERSION = 1` stays unchanged. Stage 8 reuses all 8 existing Stage 2 tables (`favourites`, `collections`, `collectionRecipes`, `personalNotes`, `personalRatings`, `cookingSessions`, `cookingHistory`, `sessionNotes`) and `recentlyDeleted`.
- **Single Catalogue Lookup Source:** Reuses `useCatalogue()` (`search-index.json`, `2,594` `CatalogueRecipeSummary` rows) to resolve recipe names, cuisines, timings, difficulty, `placeholderKey`, and allergy flags in `O(1)` via a memoized `Map<string, CatalogueRecipeSummary>` without loading full recipe chunks.
- **Stage 7 Decoupling:** Cooking History reads strictly from `cookingHistory` and `sessionNotes` without modifying `cookingSessions` or requiring `recipeSnapshot`. Unavailable recipes degrade cleanly to explicit `Recipe Unavailable` rows linking to `/recipes/:recipeId`.
- **Recipe Details Integration (`S8-D3`):** Extracts a shared `PersonalRatingControl` component used both inside My Cookbook (`Ratings` tab) and inside Stage 6's `RecipeOverviewSection` via `useRecipePersonalData` (upgrading the read-only private badge into an interactive private 1–5 control without altering Stage 6's other sections).

---

## 2. Repository Helpers & Data-Loading Contracts

### New Read-Only Repository Helpers (Unit 1)
1. **`personalRatingsRepository.listAllActive()`** (`src/database/repositories/personalRatingsRepository.ts`):
   - Returns active (`deletedAt === null`) `PersonalRatingRecord[]` sorted by `updatedAt` descending, tie-breaking deterministically by `ratingId`.
2. **`collectionsRepository.listAllActiveMemberships()`** (`src/database/repositories/collectionsRepository.ts`):
   - Returns active (`deletedAt === null`) `CollectionRecipeRecord[]` sorted by `addedAt` ascending, tie-breaking deterministically by `id`. Eliminates N+1 queries on `/cookbook` when deriving counts and first-4 collage recipe IDs for every collection.
3. **`sessionNotesRepository.listAllActiveLinkedToHistory()`** (`src/database/repositories/sessionNotesRepository.ts`):
   - Returns active (`deletedAt === null && historyId !== null`) `SessionNoteRecord[]` sorted by `createdAt` ascending, tie-breaking by `noteId`. Excludes unlinked active-session notes and soft-deleted notes, eliminating N+1 queries on the History tab.
4. **`favouritesRepository.listActive()` update (`S8-D7`):**
   - Sort active favourites by `updatedAt` descending (tie-break by `recipeId`) so re-favouriting a soft-deleted record within 30 days restores the existing row, preserves `createdAt`, and places it at the top.
5. **Stale Favourite Undo Guard (`src/app/providers/DatabaseProvider.tsx`):**
   - When an older Undo toast fires after the user manually re-favourited the same recipe (which already removed the `recentlyDeleted` entry), catch `RecordNotFoundError` and verify if the favourite is already active — treating it as a benign no-op instead of surfacing an error toast.

---

## 3. Routes & URL Synchronization (`S8-D1`)

- **`ROUTES.COOKBOOK`** (`/cookbook`):
  - Query param `?tab=collections|favourites|notes|ratings|history`.
  - Pure parser `parseCookbookTabParam(value)` normalizes invalid/missing values to `'collections'`.
  - Tab switching updates `?tab=...` cleanly so browser Back/Forward and deep links work predictably.
- **`ROUTES.COOKBOOK_COLLECTION`** (`/cookbook/collections/:collectionId`):
  - Helper `buildCookbookCollectionPath(collectionId)`.
  - Lazy route in `src/app/router/router.tsx` loading `CollectionDetailPage`.
  - Missing/soft-deleted `collectionId` displays a friendly "Collection unavailable" recovery state linking back to `/cookbook?tab=collections`.

---

## 4. Collection Cover Lifecycle (`S8-D2`)

- **Pure Service (`src/services/cookbook/collectionCover.ts`):**
  - `deriveAutoCollageSlots(memberships, recipeById)`: takes active memberships for one collection sorted by `addedAt` ascending, slices the first 4, and returns structured slot metadata (`recipeId`, `name`, `placeholderKey`, `isUnavailable`, `monogram`, `tone`). Handles `0`, `1`, `2`, `3`, and `4+` recipes deterministically.
  - `validateCustomCoverBlob(file)`: checks `Blob`/`File`, MIME in `ALLOWED_COVER_MIME_TYPES` (`image/jpeg`, `image/png`, `image/webp`), and `0 < size <= TEXT_LIMITS.maxCoverBlobBytes` (`5 MB`). Never converts to Base64.
- **UI Component (`CollectionCover.tsx`):**
  - If `coverType === 'custom' && customCover instanceof Blob`: creates an object URL inside `useEffect`, renders `<img>` with `onError` decode-failure fallback to auto collage + warning message, and **always revokes** via `URL.revokeObjectURL` on change or unmount.
  - If `coverType === 'auto'`: renders a crisp 2×2 warm-editorial collage grid using approved V1.0 SVG placeholder artwork with subtle tonal/monogram distinction (0 items = calm empty collection artwork; 1 item = full frame; 2 items = 2-column split; 3 items = 2+1 balanced 2×2; 4+ items = 2×2 grid).
  - Never uses stock or AI photographs and never implies placeholders are real photos.

---

## 5. Cross-Tab Sync, D05 Conflict Handling & Undo Recovery

- **Cross-Tab & Same-Tab Subscription:** `useCookbookData` and `useCollectionDetail` subscribe to `dbChangeNotifier` for `['collections', 'collectionRecipes', 'personalNotes', 'personalRatings', 'cookingHistory', 'sessionNotes', 'recentlyDeleted']` (favourites stay live via `DatabaseProvider`) plus a lightweight same-tab refresh bus (`sameTabSync.ts`) so Undo actions triggered after route transitions refresh active views immediately in the same tab.
- **Optimistic Revision Safety (`D05`):**
  - Collection rename/edit, collection delete, note edit/delete, rating update/delete, membership removal, and history delete all pass `expectedRevision`.
  - On `RevisionConflictError` or concurrent `ConstraintViolationError('unique_active_personal_rating')`, reload latest persisted state immediately and display a clear `showWarningToast` without silently overwriting user data.
- **Honest Undo Restoration:**
  - Every Undo callback inspects `{ restored, skippedDependents }` returned by `restoreRecentlyDeletedRecord(database, deletedRecordId, { notifier })`.
  - If `restored.length === 0 && skippedDependents.length > 0`, show a clear warning toast explaining why restoration was skipped (e.g., recipe was already re-added to the collection or already re-rated) rather than falsely claiming success.
- **Persistence-First UI & Quota Safety:**
  - Success toasts and UI updates occur only after IndexedDB commits.
  - Catch `StorageQuotaError` non-destructively (especially on custom cover Blob saves), preserving existing saved data and displaying a helpful storage warning.

---

## 6. Responsive Layout & Accessibility Design

- **3:1 Horizontal Collection Cards (§5.5):** `grid-cols-1 lg:grid-cols-2` (`md:grid-cols-2` where width permits without crowding) with 3:1 horizontal proportions (`aspect-[3/1]` or fixed-ratio left cover + right title/description/count + overflow/action buttons).
- **Compact List Rows (§5.5):** Favourites (`RecipeCard variant="compact"` + `FavouriteButton`) and Cooking History (compact horizontal row with date, servings, active duration, session rating, expandable session notes, recipe link, delete button).
- **Viewports Verified:** Desktop (`1440×900`), Tablet (`768×1024`), Mobile (`390×844`) — zero horizontal overflow, `>=44px` interactive touch targets, WCAG 2.2 AA contrast, full keyboard access (`tablist` roving focus, Dialog/ResponsivePanel focus traps & Escape restoration).

---

## 7. Implementation Units & Acceptance Criteria

| Unit | Deliverables | Acceptance Gate |
|---|---|---|
| **Unit 1** | 3 repository read helpers, `favouritesRepository` `updatedAt` sort (`S8-D7`), `DatabaseProvider` stale-Undo fix, `ROUTES.COOKBOOK_COLLECTION` + lazy route, `src/services/cookbook/collectionCover.ts`, unit & DB integration tests | All existing + new DB integration & cover service unit tests pass; zero Dexie migration |
| **Unit 2** | `useCookbookData`, `useCollectionDetail`, and `useRecipePersonalData` interactive rating methods (`setPersonalRating`, `clearPersonalRating`) with cross-tab sync, `D05` conflicts, `skippedDependents` checks, `StorageQuotaError` handling + hook tests | Hook tests prove zero N+1 reads, cross-tab sync, conflict safety, and honest Undo |
| **Unit 3** | `CookbookPage` (5 URL-synced tabs), `CollectionCover`, `CollectionCard` (3:1), `CollectionFormDialog` (Create/Rename + custom Blob cover upload/revert), `CollectionDetailPage` + `AddRecipesToCollectionPanel`, `FavouritesSection`, `PersonalNotesSection` (grouped + Add Note picker), `PersonalRatingControl` + `PersonalRatingsSection` + Recipe Details Overview interactive upgrade, `CookingHistorySection` | All 5 tabs + Collection Detail + Recipe Details rating work across desktop/tablet/mobile with unavailable-recipe resilience |
| **Unit 4** | Co-located component tests, expanded DB integration tests, `tests/e2e/cookbook.spec.ts` (all 7 user journeys at `1440×900`, `768×1024`, `390×844`), `npm run check`, `npm run test:e2e:chromium`, Python catalogue tests, CSV/chunk SHA-256 checks, `docs/DEVELOPMENT_LOG.md` update | 100% pass across Vitest, Playwright, Python, typecheck, lint, Prettier, build; zero Stage 7 files modified; zero commits/pushes |
