# Cooking Buddy — My Recipes V1.0: Technical Implementation Plan (Unit 1)

**Status:** Draft for Product Owner Review (Planning Only — Implementation Not Authorized)  
**Authoritative Reference:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (unmodified)  
**Companion Audit:** `docs/planning/my-recipes/01-AUDIT_REPORT.md`

---

## 1. Architecture Comparison & Key Design Choices

### 1.1 Personal Recipe Storage Architecture

| Option | Summary | Advantages | Disadvantages | Recommendation |
|---|---|---|---|---|
| **Option A (Recommended): Dedicated `personalRecipes` table in `CookingBuddyDB` (Dexie `v3`, 19 tables) with structured `ingredients[]` and `steps[]`** | Single new personal-data table using disjoint `myrec_<uuid>` PKs; ingredients and ordered steps stored as validated typed arrays on the recipe document. | Cohesive single-row atomic saves (matching the recipe editor form); zero N+1 queries; zero orphan-ingredient or orphan-step risk; atomic single-record 30-day Recently Deleted snapshot & restore; clean single-table JSON backup/restore; guaranteed isolation from curated catalogue. | Cannot independently soft-delete one ingredient via `recentlyDeleted` (unneeded because ingredients/steps are edited inside the recipe form). | **Recommended** |
| **Option B: Three new tables (`personalRecipes`, `personalRecipeIngredients`, `personalRecipeSteps` — 21 tables)** | Split ingredients and steps into child Dexie tables. | Strictly relational per-row storage. | 3× boilerplate across `recentlyDeleted`, `backupSchema`, `backupEngine`, and multi-table transactions for a form saved as one unit; no functional benefit over Option A. | Not recommended |
| **Option C: Reuse `customMeals` or inject into curated catalogue JSON** | Overload `customMeals` or add a flag to curated recipes. | Avoids adding a table. | Violates strict architectural separation (`customMeals` is strictly Meal Planner; curated catalogue is immutable and powers Explore/Search/What Can I Cook?). | **Rejected** |

### 1.2 Personal Recipe Editor & Detail UI Surface

| Option | Summary | Advantages | Disadvantages | Recommendation |
|---|---|---|---|---|
| **Option A (Recommended): Dedicated full-page Detail & Editor routes (`/cookbook/my-recipes/:recipeId`, `/cookbook/my-recipes/new`, `/cookbook/my-recipes/:recipeId/edit`)** | Full-page reading view (with `Start Cooking`, Edit, Delete) and full-page form editor with `UnsavedChangesDialog` guard. | Comfortable room for dynamic ingredients and ordered instructions on both mobile (`390px`) and desktop (`1440px`); natural back-navigation target when exiting or completing Cooking Studio; mirrors `/cookbook/collections/:collectionId`. | Adds 3 child routes under `/cookbook/my-recipes/*`. | **Recommended** |
| **Option B: Large `Dialog size="lg"` modal directly inside `CookbookPage`** | Edit/view inside an overlay modal. | Fewer routes. | Cramped on mobile for multi-ingredient, multi-step recipes; awkward return target from Cooking Studio (`Back to My Recipe` cannot deep-link cleanly to an open modal). | Not recommended |

### 1.3 Cooking History Preservation Strategy

| Option | Summary | Advantages | Disadvantages | Recommendation |
|---|---|---|---|---|
| **Option A (Recommended): Stable `myrec_*` ID + Optional `recipeNameSnapshot` on `CookingHistoryRecord` + Fallback to `cookingSessions.recipeSnapshot.name`** | Never delete/mutate `cookingHistory` or completed `cookingSessions` when a personal recipe is edited or deleted. Resolve title from active `personalRecipes` → `history.recipeNameSnapshot` → `session.recipeSnapshot.name`. | 100% lossless history display even after personal recipe deletion or 30-day purge; automatic reconnection if restored from Recently Deleted; zero migration rewrite needed for existing history rows (`recipeNameSnapshot` is optional). | Requires loading either `recipeNameSnapshot` or linked session snapshot names in `useCookbookData`. | **Recommended** |
| **Option B: Cascade-delete `cookingHistory` when deleting a personal recipe** | Wipe history on recipe delete. | Simpler lookup. | Directly violates Requirement 1.E (*"Deleting or editing a personal recipe must not silently destroy historical cooking-session records"*) and Blueprint §13.2. | **Rejected** |

---

## 2. Proposed Personal Recipe Data Model

### 2.1 Stable Disjoint Identifiers (`src/constants/routes.ts`)

- Curated catalogue IDs (existing): `CATALOGUE_RECIPE_ID_PATTERN = /^cb-in-\d{5,}$/`
- Personal recipe IDs (new): `PERSONAL_RECIPE_ID_PATTERN = /^myrec_[a-zA-Z0-9_-]+$/` (generated via `generateRecordId('myrec')`)
- Predicates & route resolver:
  - `isPersonalRecipeId(recipeId: string): boolean`
  - `buildMyRecipeDetailPath(recipeId: string, options?: { servings?: number }): string`
  - `resolveRecipeDetailPath(recipeId: string, options?: { servings?: number }): string` — routes `myrec_*` to `/cookbook/my-recipes/:recipeId` and `cb-in-*` to `/recipes/:recipeId`.

### 2.2 TypeScript Interfaces (`src/database/types.ts`)

```ts
export interface PersonalRecipeIngredient {
  ingredientRowId: string;   // Stable row ID: generateRecordId('ping')
  position: number;          // 0-based order index
  name: string;              // Required, trimmed, 1..120 chars
  quantity: string | null;   // Optional free-text (e.g., "2 cups", "1/2 tsp", "to taste"), max 60 chars
}

export interface PersonalRecipeStep {
  stepId: string;            // Stable step ID: generateRecordId('pstep')
  order: number;             // 1-based sequential order (1..N)
  text: string;              // Required, trimmed, 1..2000 chars
}

/** 19. personalRecipes (strictly independent of curated catalogue) */
export interface PersonalRecipeRecord {
  recipeId: string;          // PK: generateRecordId('myrec')
  name: string;              // Required, trimmed, 1..120 chars
  description: string | null;// Optional, trimmed, max 500 chars
  prepTimeMins: number;      // Integer 0..1440
  cookTimeMins: number;      // Integer 0..1440 (totalTimeMins = prepTimeMins + cookTimeMins)
  servings: number;          // Integer 1..100 (matches servingsSchema)
  ingredients: PersonalRecipeIngredient[]; // Min 1, Max 100
  steps: PersonalRecipeStep[];             // Min 1, Max 100
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;          // Optimistic concurrency counter >= 1
}
```

*Fields deliberately excluded from V1:* Nutrition (Blueprint §2.1 excluded), equipment/utensils (Blueprint §2.1 excluded), cuisine/course/difficulty taxonomies (not requested; avoids unnecessary form friction), and personal image uploads (recommended excluded in V1 per **MR-D3** due to S9-D4 JSON backup Blob exclusion and WebKit Private Browsing Blob storage limits).

### 2.3 Validation Bounds (`src/database/schemas.ts`)

Add to `TEXT_LIMITS`:
- `personalRecipeName: 120`
- `personalRecipeDescription: 500`
- `personalRecipeIngredientName: 120`
- `personalRecipeIngredientQuantity: 60`
- `personalRecipeStepText: 2000`
- `maxPersonalRecipeIngredients: 100`
- `maxPersonalRecipeSteps: 100`
- `maxPersonalRecipeMinutes: 1440` (24 hours)

Zod enforces non-empty trimmed names, `ingredients.min(1)`, `steps.min(1)`, `servings` integer `1..100`, `prepTimeMins` / `cookTimeMins` integer `0..1440`, and `recipeId` matching `PERSONAL_RECIPE_ID_PATTERN` (preventing accidental insertion of `cb-in-*` IDs into `personalRecipes`).

---

## 3. Database & Dexie `v2 → v3` Migration Strategy

- Bump `DATABASE_SCHEMA_VERSION` from `2` to `3`.
- Preserve `this.version(1).stores({ ...SCHEMA_V1_STORES })` and `this.version(2).stores({ ...SCHEMA_V2_STORES })` completely intact in `src/database/db.ts`.
- Add `SCHEMA_V3_STORES`:
  ```ts
  export const SCHEMA_V3_STORES = {
    ...SCHEMA_V2_STORES,
    personalRecipes: 'recipeId, name, deletedAt, updatedAt',
  } as const;
  ```
- Register `this.version(DATABASE_SCHEMA_VERSION).stores({ ...SCHEMA_V3_STORES })`.
- Additive-only upgrade requires zero data transformation across existing 18 tables; `initializeDatabase()` automatically updates `databaseMetadata.schema_version = 3` and `last_migration_at`.
- Add `'personalRecipes'` to:
  - `SoftDeletableTableName`, `RevisionedTableName`, `DatabaseTableName` (`types.ts`)
  - `softDeletableTableNameSchema`, `revisionedTableNameSchema` (`schemas.ts`)
  - `VALID_DATABASE_TABLES` (`concurrency.ts`)
  - `getRecoveryTransactionTables`, `restoreTypedTableRow`, `purgeTypedTableRowIfSoftDeleted`, `checkRestoreConflict`, and `resetAllPersonalData` (`recentlyDeleted.ts`)
  - `TABLE_DISPLAY_LABELS` (`useDataManagement.ts` → `'Personal Recipe'`)

---

## 4. Repository & Service Design

### 4.1 `src/database/repositories/personalRecipesRepository.ts`

Factory `createPersonalRecipesRepository(database = db, notifier = dbChangeNotifier)` exposing:
- `listActive(): Promise<PersonalRecipeRecord[]>` — active records sorted by `updatedAt` descending (`createdAt` desc, `recipeId` asc tie-breaker).
- `getById(recipeId: string): Promise<PersonalRecipeRecord | undefined>` — active personal recipe lookup.
- `createRecipe(input: CreatePersonalRecipeInput, options?)` — generates `myrec_*` ID, assigns normalized sequential ingredient `position` (`0..N-1`) and step `order` (`1..N`), validates with Zod, writes atomically, notifies `personalRecipes`.
- `updateRecipe(recipeId, expectedRevision, input: UpdatePersonalRecipeInput, options?)` — atomic `'rw'` transaction verifying active existence + `assertExpectedRevision`, re-indexing `position`/`order` cleanly, incrementing `revision`, updating `updatedAt`.
- `softDeleteRecipe(recipeId, expectedRevision, options?)` — atomic `'rw'` transaction soft-deleting ONLY the `personalRecipes` row and writing a 30-day `recentlyDeleted` record. **Explicitly leaves all `cookingHistory`, `cookingSessions`, and `sessionNotes` records completely intact.**
- *(Optional, pending MR-D5)* `duplicateRecipe(recipeId, options?)` — clones an active recipe with a fresh `myrec_*` ID and `"<Name> (Copy)"`.

### 4.2 Cooking Studio Snapshot Adapter (`src/services/cooking/snapshotBuilder.ts`)

Add pure function `buildPersonalRecipeSnapshot(params: { recipe: PersonalRecipeRecord; selectedServings: number }): CookingSessionRecipeSnapshot`:
- Sets `snapshotVersion: 1`, `catalogueVersion: 'personal-v1'`, `recipeId: recipe.recipeId`, `name: recipe.name`, `description: recipe.description`, `cuisineDisplay: 'Personal Recipe'`, `courseDisplay: 'My Recipes'`, `baseServings: recipe.servings`, `selectedServings`.
- Maps `recipe.ingredients` → `SnapshotIngredient[]` (`ingredientId: null`, `displayName: ing.name`, `originalText: ing.quantity ? \`${ing.quantity} ${ing.name}\` : ing.name`, quantity fields populated according to Product Owner's decision on **MR-D6**).
- Sets `allergenInfo: { verifiedAllergenIds: [], needsReviewAllergenIds: [], hasUnresolvedOrAmbiguousIngredients: true, canGuaranteeAllergySafety: false }` (honest disclosure: custom free-text ingredients are not scanned against the curated allergen catalogue).
- Maps `recipe.steps` → `SnapshotStep[]` (`durationSeconds: null`, `durationSource: 'unspecified'`) and 1:1 flat zero-dependency `SnapshotTask[]` (`dependsOn: []`). Users can create unlimited manual step-linked timers in Cooking Studio exactly as with curated recipes!
- Sets `sourceInstructions: { rawOriginal: joinedSteps, rawTranslated: joinedSteps }`.

---

## 5. Cooking Studio & Cooking History Integration

### 5.1 Cooking Studio (`useCookingSession.ts`, `CookingStudioPage.tsx`, `SessionRecoveryErrorState.tsx`)

1. **`buildSnapshotForRecipeId` in `useCookingSession.ts`:**
   - If `isPersonalRecipeId(targetRecipeId)`: load via `personalRecipesRepo.getById(targetRecipeId)` and build via `buildPersonalRecipeSnapshot(...)` (zero network/catalogue fetch). If missing/deleted, phase transitions cleanly to `'recipe_unavailable'`.
   - Else: existing curated catalogue path unchanged.
2. **Return Navigation:**
   - Replace hardcoded `buildRecipeDetailsPath(recipeId, ...)` calls in `CookingStudioPage.tsx`, `useCookingSession.ts`, `SessionRecoveryErrorState.tsx`, and `SessionCompletedView` with `resolveRecipeDetailPath(recipeId, ...)`.
   - Update link copy when `isPersonalRecipeId(recipeId)`: `"Back to My Recipe"` (or `"Back to My Recipes"` if recipe is unavailable) alongside `"Go to My Cookbook"`.
3. **Active Session Continuity:**
   - Pause/resume, timers, reload recovery, cross-tab `SessionLockManager`, `ActiveCookingSessionBar`, `SessionNotesDrawer`, `Finish Cooking` confirmation, and `CompletionCelebration` all work identically with zero branching!

### 5.2 Cooking History (`CookingHistorySection.tsx`, `useCookbookData.ts`, `cookingSessionsRepository.ts`)

1. **Snapshot Name Preservation:**
   - Add optional `recipeNameSnapshot?: string` to `CookingHistoryRecord` (populated automatically inside `cookingSessionsRepository.completeSession()` from `session.recipeSnapshot.name` for both curated and personal recipes; optional so all legacy v1/v2 records remain valid without migration rewrites!).
   - In `useCookbookData.ts`, load active `personalRecipes` into `personalRecipeById` (and fall back to `entry.recipeNameSnapshot` or linked `cookingSessions.recipeSnapshot.name` for deleted personal recipes).
2. **Rendering in `CookingHistorySection.tsx`:**
   - If `isPersonalRecipeId(entry.recipeId)`:
     - Active recipe found: render title linked to `/cookbook/my-recipes/:recipeId` + subtle `<Badge tone="neutral">My Recipe</Badge>`.
     - Deleted/purged recipe: render historical name (plain text, non-broken) + `<Badge tone="warning">My Recipe (Deleted)</Badge>` while keeping completed date, servings, duration, session rating, and expandable session notes 100% readable and deletable!
   - If curated `cb-in-*`: existing rendering 100% untouched.

---

## 6. My Cookbook UI & Component Plan

### 6.1 My Cookbook Integration

- Add `My Recipes` tab (`id: 'my-recipes'`, `?tab=my-recipes`, `ChefHat` or `BookOpen` icon) to `CookbookPage.tsx` (exact tab order pending **MR-D9**).
- Clear visual distinction from Saved/Curated recipes:
  - Dedicated `My Recipes` tab panel (`MyRecipesSection.tsx`) with `Create Recipe` button and compact responsive cards (`1` col mobile, `2` cols tablet/desktop) showing recipe name, `"My Recipe"` badge, optional description (clamped cleanly), prep/cook/total time, servings, ingredient & step counts, direct `Start Cooking` quick action (or card tap → Detail view), and card actions (`Edit`, `Delete` via `ConfirmDialog` + 6s Undo).
- **User-Facing Clarification Notice (Requirement 1.F):**
  - Exact approved sentence:
    > *"Your personal recipe stays in My Recipes. It won't appear in Explore, search results, or Cooking Buddy's recipe recommendations."*
  - Rendered with subtle editorial styling (`rounded-[var(--radius-md)] border border-[var(--color-border-subtle)] bg-[var(--cb-beige-100)] px-3.5 py-2.5 text-xs text-[var(--color-text-secondary)]` with `Info` icon) directly inside the **Create / Edit Recipe** form header AND unobtrusively beneath the `My Recipes` section header.

### 6.2 New Feature Module Structure

```text
src/features/cookbook/
├── MyRecipeDetailPage.tsx           # Full-page view (/cookbook/my-recipes/:recipeId): overview, ingredients, steps, Start Cooking, Edit, Delete
├── MyRecipeEditorPage.tsx           # Full-page create/edit form (/cookbook/my-recipes/new & /:recipeId/edit) with UnsavedChangesDialog
├── components/
│   ├── MyRecipesSection.tsx         # My Recipes tab panel inside CookbookPage
│   ├── MyRecipeCard.tsx             # Personal recipe card with distinct My Recipe badge & actions
│   └── PersonalRecipeForm.tsx       # Reusable form: name, description, prep/cook times, servings, dynamic ingredients & ordered steps (Move Up/Down, Add, Remove)
└── hooks/
    └── usePersonalRecipes.ts        # CRUD, optimistic concurrency, Undo toasts, cross/same-tab sync
```

---

## 7. Backup & Recovery Strategy

- **JSON Backup Format (`src/services/backup/backupSchema.ts` & `backupEngine.ts`):**
  - Bump export `schemaVersion` to `3` and add `personalRecipes` to `BACKUP_TABLE_NAMES` (`16` user tables).
  - Support importing `schemaVersion: 1 | 2 | 3`:
    - `v1` backups default omitted `shoppingLists`, `shoppingListItems`, `personalRecipes` to `[]`.
    - `v2` backups default omitted `personalRecipes` to `[]`.
    - `v3` backups strictly require `personalRecipes` in both `recordCounts` and `data`.
  - Validate PK uniqueness (`recipeId`) and `PERSONAL_RECIPE_ID_PATTERN` on `personalRecipes` rows.
  - Merge mode preserves existing local personal recipes on `recipeId` conflict and imports non-conflicting personal recipes cleanly.
- **Recently Deleted & Reset All Data:**
  - Deleting a personal recipe requires destructive `ConfirmDialog`, soft-deletes into 30-day `recentlyDeleted`, and fires a 6-second `showUndoToast`.
  - `resetAllPersonalData` clears all 19 tables atomically and notifies `'personalRecipes'`.

---

## 8. Accessibility, Responsive & Error-Handling Considerations

- **Responsive:** Mobile (`<640px`): single-column cards, stacked time/servings inputs, stacked ingredient name/quantity rows, `>= 44×44px` touch targets, horizontally scrollable Cookbook tab bar. Tablet (`640–1023px`) & Desktop (`>=1024px`): 2-column cards, side-by-side form grid inside `1280px` `Container`.
- **Accessibility:** Semantic `<label>` / `FormField` wiring, `role="alert"` inline validation errors, `aria-live="polite"` status announcements when adding/reordering/removing rows, `UnsavedChangesDialog` on dirty navigation, WCAG 2.2 AA contrast using finalized D08 tokens, `axe-core` E2E verification.
- **Error & Edge States:** Loading (`PageSkeleton`), empty (`EmptyState` + `Create Recipe` CTA), not-found (`Personal recipe not found` + `Back to My Recipes`), `RevisionConflictError` refresh + warning toast, `StorageQuotaError` friendly backup suggestion, and graceful handling of active-session recipe deletion/editing.

---

## 9. Testing Strategy & Implementation Sequence (For Unit 2 — Not Yet Authorized)

### Implementation Sequence
1. **Unit 2A — Blueprint Amendment & Decision Log:** Apply approved amendment to `Cooking_Buddy_Master_Blueprint_v1.0.docx` and record `MY_RECIPES_V1_DECISION_LOG.md`.
2. **Unit 2B — Database v3, Migration, Recovery & Backup:** Implement `personalRecipes` store (`v3`), Zod schemas, `personalRecipesRepository`, `recentlyDeleted`, `concurrency`, `useDataManagement`, and `v1`/`v2`/`v3` backup compatibility + unit/migration/backup tests.
3. **Unit 2C — Cooking Studio & History Integration:** Add `buildPersonalRecipeSnapshot`, `resolveRecipeDetailPath`, Cooking Studio loader branch, and Cooking History personal-recipe resolution (active + edited + deleted + restored) + integration tests.
4. **Unit 2D — My Recipes UI inside My Cookbook:** Add `My Recipes` tab, `MyRecipeCard`, `MyRecipeDetailPage`, `MyRecipeEditorPage`, `PersonalRecipeForm`, clarification notice, and full component tests.
5. **Unit 2E — Regression & End-to-End Verification:** Update exact table/tab count assertions, add `tests/e2e/my-recipes.spec.ts` (Desktop, Tablet, Mobile: create → edit → reorder → cook in Cooking Studio → complete → verify History → delete recipe → verify History preserved → Undo/Recently Deleted restore → verify Explore/Search/What Can I Cook? exclusion → Backup/Restore round-trip), and run full `npm run check`, Python tests, and Playwright Chromium + Axe suites.
