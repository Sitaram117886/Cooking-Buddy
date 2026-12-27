# Cooking Buddy — Shopping List V1.0: Comprehensive Audit Report (Unit 1)

**Status:** Draft for Product Owner Review (Audit & Planning Only — Implementation Not Authorized)  
**Baseline:** Branch `develop` @ `758a4b129c50f936294adc20a3ceeb7b261f0ba5` (`main` untouched @ `f49ba0adbb99341b55e1919d59902d61c41603d8`)  
**Authoritative Reference:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (unmodified)

---

## 1. Executive Summary

This report audits the authoritative Master Blueprint, the current Cooking Buddy V1.0 codebase, the IndexedDB/Dexie persistence layer, the shared UI component library, and the existing automated test suites to assess readiness for promoting an **independent, local-first Shopping List** into V1.0.

Key audit conclusions:

1. **Navigation & Shell Readiness:** `Shopping List` is already one of the five locked primary navigation destinations (`/shopping-list`), rendered on both desktop top navigation (`>=640px`) and mobile fixed bottom navigation (`<640px`). Sub-routes under `/shopping-list/:listId` will automatically retain the active primary tab highlight without modifying navigation components.
2. **Database & Persistence Readiness:** `CookingBuddyDB` (Dexie `4.4.7`, currently `DATABASE_SCHEMA_VERSION = 1` with 16 tables) already implements every required local-first pattern: `generateRecordId(prefix)`, ISO timestamps, optimistic `revision` tracking, Zod schema validation, `CrossTabChangeNotifier` (`BroadcastChannel`), transactional parent-child cascade soft-deletion (`groupId` + `parentDeletedRecordId`), 30-day `recentlyDeleted` recovery, staged JSON backup/restore (`CookingBuddyImportStagingDB`), and transactional `resetAllPersonalData`. No existing table stores shopping list data, so a **Dexie `version(2)` migration adding `shoppingLists` and `shoppingListItems`** is the cleanest, Blueprint-consistent approach.
3. **UI Reuse & One Identified Component Gap:** Nearly every UI primitive required by Shopping List already exists (`Container`, `PageHeader`, `Surface`, `Badge`, `Button`, `Dialog`, `ConfirmDialog`, `FormField`, `EmptyState`, `ErrorState`, `PageSkeleton`, `UnsavedChangesDialog`, `toast` helpers). **One component does not yet exist anywhere in the codebase:** a three-dot overflow menu (`MoreVertical` button + accessible WAI-ARIA `role="menu"` dropdown).
4. **Empirical Deletion Pattern:** Across Cooking Buddy, container/multi-record deletions (Collections, Custom Meals, Clear Meal Planner, Cooking History) require `ConfirmDialog` (`tone="destructive"`) plus an Undo toast, whereas lightweight single-row deletions (removing a recipe from a collection, removing a meal plan entry, deleting a personal note, removing an allergy) perform immediate soft-delete plus an Undo toast (`showUndoToast`, 6s) backed by 30-day Recently Deleted recovery.
5. **Existing Test & Backup Coupling:** Six existing test files explicitly assert the Coming Soon placeholder copy on `/shopping-list`, three database test files assert `16` tables / `11` soft-deletable tables, and `backupSchema.ts` currently pins `schemaVersion: z.literal(DATABASE_SCHEMA_VERSION)` (which must be made backward-compatible with `v1` backups when bumping to `v2`).

---

## 2. Authoritative Master Blueprint Audit

Inspection of `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` identified every section governing Shopping List, data persistence, UX conventions, and release verification:

| Blueprint Section | Current Documented Specification | Relevance / Amendment Impact |
|---|---|---|
| **§2 Scope and Version Strategy** | V1.0 lists `"Shopping List Coming Soon"`; V2 lists `"functional Smart Shopping List"`. | Requires amendment to distinguish V1.0 independent manual Shopping List from V2 Smart Shopping List (recipe/meal-plan/pantry aggregation). |
| **§2.1 Explicit V1.0 Non-Goals** | States `"No Pantry Management; no functional Shopping List (Coming Soon screen only)."` | Requires amendment to permit independent manual Shopping List in V1.0 while keeping Pantry Management, recipe-to-list, meal-planner integration, and external grocery integrations excluded. |
| **§3 Information Architecture** | Navigation table lists `Shopping List` as `"Coming Soon page only; no functional list or integration."` | Requires amendment to document Overview (`/shopping-list`) and List Details (`/shopping-list/:listId`) pages while preserving the 5 locked primary navigation destinations. |
| **§4 Global UX and Design System** | Warm editorial aesthetic (light mode only), cream/ivory/beige gradients, Playfair Display + Inter typography, `1280px` max width, breakpoints (`<640px`, `640–1023px`, `1024–1439px`, `>=1440px`), semantic dialog tones, responsive modals. | Fully applicable as-is; Shopping List must follow all existing §4 design tokens and component standards. |
| **§5.6 Meal Planner** | Explicitly specifies `"No Shopping List integration."` | **Must remain unchanged.** Confirms strict independence boundary. |
| **§5.7 Shopping List** | `"Visible in navigation but only a Coming Soon page in V1.0. No list creation, aggregation, pantry integration, recipe-to-list action or functional workflow."` | Primary feature section requiring replacement with the approved V1.0 independent Shopping List specification and explicit non-integration guardrails. |
| **§10 Technical Architecture** | Feature-based modular architecture (`src/features/shopping-list`), shared components/services, repositories as database boundary, Dexie migrations, lazy-loaded routes. | Fully aligned; no architectural deviation required. |
| **§11 Database Schema — 16 Tables** | Defines 16 normalized IndexedDB tables (none for Shopping List); mandates stable IDs, transactions, and Dexie migrations. | Requires amendment to 18 tables (adding `17. shoppingLists` and `18. shoppingListItems`) under Dexie schema version `2`. |
| **§12 Relationships, Indexes and Integrity** | Defines entity relationships, IndexedDB indexes, and §12.1 uniqueness rules. | Requires adding `shoppingLists → shoppingListItems` (one-to-many), their indexes, and uniqueness rules (duplicate names allowed unless Owner specifies otherwise). |
| **§13 Transactions, Deletion and Recovery** | Mandates atomic parent/dependent deletion & restoration, 30-day `recentlyDeleted`, Undo toasts, staged backup import, and multi-tab concurrency. | Requires adding Shopping List delete/restore rules to §13.2 Deletion and Restoration Rules. |
| **§14 Security and Privacy** | Local-first IndexedDB only, Zod input validation with sensible length limits, plain-text sanitization, unencrypted JSON backup disclosure, no external transmission. | Fully applicable; all Shopping List inputs must be validated via Zod and stored locally. |
| **§15 Testing, Quality and Performance** | Vitest unit/component/integration + Playwright E2E across responsive viewports + WCAG 2.2 AA accessibility. | Requires adding Shopping List user journey to §15 Playwright journeys. |
| **§17 V1.0 Release Criteria** | Lists `"All five primary navigation destinations behave as specified, including Shopping List Coming Soon."` | Requires updating criterion to reflect functional independent Shopping List V1.0. |
| **§18 Deferred Scope and Explicit Guardrails** | Lists `"Functional Shopping List: V2; V1 Coming Soon only."` and `"Meal-plan shopping integration: Not V1."` | Requires revising `"Functional Shopping List"` to `"Smart / Integrated Shopping List (recipe, meal-plan & pantry aggregation): V2"` while keeping `"Meal-plan shopping integration: Not V1"` locked. |

*Note: `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` was read strictly in read-only mode and has not been modified.*

---

## 3. Existing Codebase Audit

### 3.1 Shopping List Placeholder & Routing

| File | Current Implementation | Audit Finding |
|---|---|---|
| `src/features/shopping-list/ShoppingListPage.tsx` | 37-line component rendering `Container` + `EmptyState` (`badge="Coming Soon"`, `ShoppingBag` icon, link back to Explore). | Clean entry point to replace in Unit 2 while preserving `useDocumentTitle('Shopping List')`. |
| `src/constants/routes.ts` | Defines `ROUTES.SHOPPING_LIST: '/shopping-list'` and includes it as destination #5 in `PRIMARY_NAV_DESTINATIONS`. | Needs `ROUTES.SHOPPING_LIST_DETAIL: '/shopping-list/:listId'` and `buildShoppingListDetailPath(listId)` mirroring `ROUTES.COOKBOOK_COLLECTION` + `buildCookbookCollectionPath`. |
| `src/app/router/router.tsx` | Lazy-loads `ShoppingListPage` at path `'shopping-list'` under `RootLayout`. | Needs a sibling lazy route `'shopping-list/:listId'` loading `ShoppingListDetailPage` (mirroring `'cookbook/collections/:collectionId'`). |
| `src/components/navigation/DesktopTopNav.tsx` | Renders `PRIMARY_NAV_DESTINATIONS` using React Router `<NavLink end={destination.path === ROUTES.EXPLORE}>`. | **Zero changes required.** Nested `/shopping-list/:listId` automatically keeps the `Shopping List` tab highlighted. |
| `src/components/navigation/MobileBottomNav.tsx` | Renders `PRIMARY_NAV_DESTINATIONS` with `ShoppingBag` icon and mobile label `'List'` (`navMeta.ts`), also with `end={destination.path === ROUTES.EXPLORE}`. | **Zero changes required.** Nested `/shopping-list/:listId` automatically keeps `List` highlighted. |
| `src/app/layouts/RootLayout.tsx` | Wraps all routes with `SkipLink`, desktop sticky header, `<main>`, `ActiveCookingSessionBar`, `MobileBottomNav`, `OfflineBanner`, and `AppToaster`. | **Zero changes required.** Shopping List pages automatically inherit active-session bar spacing, offline notice, and toast notifications. |

### 3.2 Database, Persistence, Recovery & Backup Audit

| File | Current State | Integration Findings |
|---|---|---|
| `src/database/db.ts` | `CookingBuddyDatabase` extends `Dexie`; defines `SCHEMA_V1_STORES` (16 tables) at `this.version(1)`. Exports `db`, `createDatabase`, `nowIsoTimestamp`, `generateRecordId(prefix)`. | Must retain `this.version(1).stores({ ...SCHEMA_V1_STORES })` untouched and add `this.version(2).stores({ ...SCHEMA_V2_STORES })` adding only the new stores. Dexie automatically upgrades existing v1 IndexedDB instances without touching existing tables or records. |
| `src/database/types.ts` | Defines `DATABASE_NAME = 'CookingBuddyDB'`, `DATABASE_SCHEMA_VERSION = 1`, `RECENTLY_DELETED_RETENTION_DAYS = 30`, `SoftDeletableTableName` (11 tables), `RevisionedTableName` (13 tables), `DatabaseTableName` (16 tables). | Bumping `DATABASE_SCHEMA_VERSION` to `2` and extending `SoftDeletableTableName` / `RevisionedTableName` / `DatabaseTableName` ensures TypeScript exhaustive checks across `recentlyDeleted.ts`, `concurrency.ts`, and `useDataManagement.ts`. |
| `src/database/migrations/index.ts` | `initializeDatabase()` opens DB, creates singleton defaults, and updates `databaseMetadata.schema_version` + `last_migration_at` whenever stored version !== `DATABASE_SCHEMA_VERSION`. | Automatically records the v1 → v2 upgrade in `databaseMetadata` on next launch without custom data transforms, because the two new tables start empty. |
| `src/database/schemas.ts` | Central Zod schemas (`TEXT_LIMITS`, `nonEmptyIdSchema`, `isoTimestampSchema`, `revisionSchema`, `validateOrThrow`, `recentlyDeletedRecordSchema`). | Add length limits (`shoppingListName`, `shoppingListDescription`, `shoppingListItemName`, `shoppingListItemQuantity`) and Zod record schemas; extend `softDeletableTableNameSchema`. |
| `src/database/errors.ts` | Typed error hierarchy: `ValidationError`, `RecordNotFoundError`, `RevisionConflictError`, `ConstraintViolationError`, `StorageQuotaError`, `normalizeDatabaseError`. | Reuse directly with zero modifications. |
| `src/database/concurrency.ts` | `CrossTabChangeNotifier` over `BroadcastChannel('cooking-buddy-db-changes')` + `subscribeLocal` for same-tab updates. Validates incoming messages against `VALID_DATABASE_TABLES` Set. | **Critical:** Must add `'shoppingLists'` and `'shoppingListItems'` to `VALID_DATABASE_TABLES`, otherwise cross-tab change events for Shopping List would be silently rejected by `isDatabaseChangeEvent`. |
| `src/database/recentlyDeleted.ts` | Transactional recovery (`restoreRecentlyDeletedRecord`, `restoreRecentlyDeletedGroup`), bounded expiry purge (`purgeExpiredRecentlyDeleted`), permanent group deletion (`permanentlyDeleteRecentlyDeletedGroup`), and `resetAllPersonalData`. Uses exhaustive `switch (tableName)` over `SoftDeletableTableName`. | Must register `shoppingLists` and `shoppingListItems` in `getRecoveryTransactionTables`, `restoreTypedTableRow`, `purgeTypedTableRow`, parent-dependency restoration checks (so restoring an item whose parent list is still deleted is handled safely, mirroring `collectionRecipes` + `collections`), and `resetAllPersonalData`. |
| `src/database/repositories/collectionsRepository.ts` | Reference implementation for parent-child soft-deletable CRUD: `listActive`, `getById`, `createCollection`, `updateCollection` (optimistic revision check), child list/add/remove, and atomic `softDeleteCollection` cascading to children with shared `groupId` + `parentDeletedRecordId`. | Serves as the exact architectural blueprint for `shoppingListsRepository.ts`. |
| `src/services/backup/backupSchema.ts` & `backupEngine.ts` | Exports 13 user tables to unencrypted JSON; imports via `CookingBuddyImportStagingDB` with Merge/Replace preview and strict integrity checks. **Currently checks `schemaVersion: z.literal(DATABASE_SCHEMA_VERSION)` (line 94) and rejects any mismatch (line 230).** | **Critical compatibility risk:** If `DATABASE_SCHEMA_VERSION` becomes `2`, existing users with `schemaVersion: 1` backup JSON files would be rejected unless `backupSchema.ts` explicitly accepts `schemaVersion: 1 | 2` and defaults missing `shoppingLists`/`shoppingListItems` arrays to `[]` during v1 import! |
| `src/features/settings/hooks/useDataManagement.ts` & `DataManagementPage.tsx` | Renders `TABLE_DISPLAY_LABELS` for `SoftDeletableTableName`, summarizes deleted groups (`snap.name`), triggers `notifySameTabCookbookChange` / `notifySameTabMealPlannerChange` on restore/import/reset, and displays Backup table counts. | Must add `shoppingLists: 'Shopping List'` and `shoppingListItems: 'Shopping List Item'` to `TABLE_DISPLAY_LABELS` and backup labels, and trigger Shopping List same-tab sync (or rely on `dbChangeNotifier.subscribeLocal`) so open Shopping List views refresh after Settings restore/reset. |
| `src/app/providers/DatabaseProvider.tsx` | Runs `initializeDatabase` once per lifecycle and launches non-blocking `purgeExpiredRecentlyDeleted`. | Automatically handles Shopping List DB init and 30-day expiry cleanup with zero changes needed. |

### 3.3 Shared UI Components & Visual Language Audit

#### Existing Reusable Components (Reuse Directly — Do Not Duplicate)

| Component / Utility | Path | Reuse Role in Shopping List |
|---|---|---|
| `Container` | `src/components/ui/Container.tsx` | Shared `1280px` max-width layout wrapper (`px-4 sm:px-6 lg:px-8`). |
| `PageHeader` | `src/components/common/PageHeader.tsx` | Overview page header (`Shopping List`, description, primary `Create List` button) and Detail page header (`backTo="/shopping-list"`, `backLabel="Back to Shopping Lists"`, list title, description, actions). |
| `Surface` | `src/components/ui/Surface.tsx` | Warm beige card gradient (`variant="card"`), elevated detail panel (`variant="elevated"`), consistent border/shadow/radius tokens. |
| `Badge` | `src/components/ui/Badge.tsx` | Item count / purchased count chips (`tone="neutral"`, `tone="green"` when all items are purchased). |
| `Button` | `src/components/ui/Button.tsx` | `primary` (Create List, Add Item, Save), `secondary` (Cancel, Edit), `ghost`, `destructive` (Delete). Enforces `min-h-11` (`44px`) touch targets on `md`. |
| `Dialog` | `src/components/ui/Dialog.tsx` | Accessible portal modal (`size="sm"`) with focus trap, topmost-overlay stacking (`useOverlayBehavior`), `Escape` close, backdrop click, body scroll lock, and `footer` bar. Used for Create/Rename List and Add/Edit Item forms. |
| `ConfirmDialog` | `src/components/ui/ConfirmDialog.tsx` | Semantic destructive confirmation dialog (`tone="destructive"`, `isConfirming` lock preventing premature dismissal). Used for Delete List confirmation. |
| `FormField` & `Input` | `src/components/ui/FormField.tsx` | Accessible labelled inputs with `min-h-11`, `aria-invalid`, `aria-describedby`, inline `role="alert"` error message, and helper text. |
| `EmptyState` | `src/components/common/EmptyState.tsx` | Empty overview ("No shopping lists yet" + Create List CTA) and empty list detail ("No items in this list yet" + Add Item CTA), plus List Not Found state. |
| `ErrorState` | `src/components/common/ErrorState.tsx` | Recoverable IndexedDB load failure display with Retry button. |
| `PageSkeleton` | `src/components/common/Skeleton.tsx` | Consistent loading skeleton while reading IndexedDB. |
| `UnsavedChangesDialog` | `src/components/common/UnsavedChangesDialog.tsx` | Optional dirty-form guard inside Create/Edit modals (matching `CollectionFormDialog.tsx`). |
| `showSuccessToast`, `showErrorToast`, `showUndoToast`, `showWarningToast` | `src/utils/toast.ts` | Standardized Sonner feedback toasts including 6-second Undo action. |
| `useDocumentTitle` | `src/hooks/useDocumentTitle.ts` | Dynamic `<title>` (`Shopping List`, `<List Name> — Shopping List`). |
| `cn` | `src/utils/cn.ts` | Tailwind class merging (`clsx` + `tailwind-merge`). |
| `lucide-react` icons | Installed (`^1.89.0`) | `ShoppingBag`, `Plus`, `MoreVertical`, `Pencil`, `Trash2`, `Check`, `ArrowLeft`. Zero new dependencies required. |

#### Existing Design Tokens to Reuse (`src/styles/tokens.css`)

- **Typography:** `--font-heading` (`Playfair Display`) for page/card titles; `--font-body` (`Inter`) for body, metadata, subtitles, and item rows.
- **Surfaces & Borders:** `--bg-card-gradient`, `--color-surface-elevated` (`#fffdf9`), `--color-border-subtle`, `--color-border-strong`, `--shadow-subtle`, `--shadow-elevated`.
- **Text Hierarchy (all verified WCAG 2.2 AA `>= 4.5:1`):**
  - Primary item name / list title: `--color-text-primary` (`#2d1e17`)
  - Subtitles / quantities / secondary metadata: `--color-text-secondary` (`#5b463b`)
  - Purchased item name & subdued quantity / empty hints: `--color-text-muted` (`#725b4f`)
- **Accents & Status:** `--color-accent-primary` (`#b84a27` terracotta), `--color-accent-secondary` (`#3b6b49` sage green for purchased checkbox/completion state), `--color-status-danger` (`#b42318` for delete actions).
- **Motion:** `--motion-fast` (`150ms`), `--motion-normal` (`240ms`), `--motion-ease-organic`, respecting `motion-reduce:transition-none`.

#### Identified UI Component Gap

- **Three-Dot Overflow Menu (`MoreVertical`):** No dropdown menu component (`role="menu"`) exists anywhere in `src/components/ui/` or features. `CollectionCard.tsx` uses inline Pencil/Trash icon buttons instead.
  - Because Requirement 2.A explicitly specifies *"Each card has a three-dot menu containing Rename and Delete"*, a lightweight, zero-dependency, WAI-ARIA compliant menu component (`ListActionMenu` or shared `ActionMenu`) must be built using native React state, refs, `MoreVertical` icon, keyboard navigation (`ArrowDown`, `ArrowUp`, `Home`, `End`, `Escape`, `Enter`/`Space`), outside-click dismissal, and click propagation isolation so it never triggers card navigation.

### 3.4 Existing Interaction Patterns Audit

#### Stretched Card Link + Independent Card Controls
`CollectionCard.tsx` (`src/features/cookbook/components/CollectionCard.tsx:56-88`) and `RecipeCard.tsx` establish the exact accessible card pattern used across Cooking Buddy:
- The card title contains a `<Link to={detailPath}>` with `after:absolute after:inset-0 after:z-[1] after:rounded-[var(--radius-lg)] after:content-['']` making the entire card surface clickable and keyboard-navigable via a single semantic link (avoiding invalid nested interactive elements).
- Secondary card actions (the three-dot menu button and popover) sit in a `relative z-10` container above the stretched link so clicking or activating them never navigates to the detail page.

#### Deletion Confirmation vs. Immediate Delete + Undo (Requirement 2.F Audit)
Inspection of every destructive action in Cooking Buddy reveals a strict, consistent two-tier convention:

| Deletion Tier | Interaction Pattern | Verified Codebase Precedents |
|---|---|---|
| **Tier 1 — Container / Parent / Multi-record Deletion** | `ConfirmDialog` (`tone="destructive"`) before soft-delete, followed by `showUndoToast` (6s) + 30-day Recently Deleted recovery. | Delete Collection (`CollectionsSection.tsx:158`, `CollectionDetailPage.tsx:337`); Delete Custom Meal (`CustomMealsManagerPanel.tsx:291`); Clear Meal Planner (`MealPlannerPage.tsx:233`); Delete History Entry (`CookingHistorySection.tsx:256`). |
| **Tier 2 — Single Child / Lightweight Item Deletion** | Immediate soft-delete (no blocking modal) + `showUndoToast` (6s) + 30-day Recently Deleted recovery. | Remove Recipe from Collection (`CollectionDetailPage.tsx` + `useCollectionDetail.ts:309`); Remove Meal Plan Entry (`MealPlanEntryRow.tsx:183` + `useMealPlanner.ts:487`); Delete Personal Note (`PersonalNotesSection.tsx:469` + `useCookbookData.ts:488`); Remove Allergy (`useSettingsData.ts:248`). |

**Audit Conclusion for Shopping List:**
- **Deleting a Shopping List** belongs cleanly in **Tier 1**: show `ConfirmDialog` (`tone="destructive"`) naming the list and its item count, then atomically soft-delete the list and all its items with `showUndoToast` + 30-day Recently Deleted recovery.
- **Deleting an individual Shopping List Item** belongs cleanly in **Tier 2**: immediate soft-delete + `showUndoToast` + 30-day Recently Deleted recovery (matching Meal Planner items and Personal Notes without inventing a new convention). *Because Requirement 2.F asks us to inspect and propose rather than assume, this is listed in Unresolved Decisions for explicit Product Owner confirmation.*

#### Checkbox Styling Pattern
Existing checkboxes (`NotificationsSettingsPage.tsx`, `AllergiesSettingsPage.tsx`, `FilterControls.tsx`, `AddRecipesToCollectionPanel.tsx`, `SaveToCookbookPanel.tsx`) use native `<input type="checkbox">` elements (never custom `div` checkboxes) for full screen-reader and keyboard compatibility, wrapped inside generous touch targets (`min-h-11 min-w-11` or padded `<label>`).

---

## 4. Gap Analysis: Existing State vs. Approved Requirements

| Approved Requirement Area | Current State | Gap to Close |
|---|---|---|
| **Overview (`/shopping-list`)** | Static Coming Soon `EmptyState`. | Build responsive compact card grid (`1` col mobile, `2–3` cols tablet/desktop), list name, total & purchased counts, one-line truncated subtitle (description or item preview), card navigation, three-dot menu (`Rename`, `Delete`), separate `Create List` action, empty/loading/error states. |
| **Create / Rename / Delete Lists** | None. | Build Create/Rename `Dialog`, `ConfirmDialog` for list deletion, Zod validation, and repository CRUD with optimistic revision concurrency. |
| **Details Page (`/shopping-list/:listId`)** | Route does not exist. | Add lazy route + `ShoppingListDetailPage` with Back link, list header, item counts, `Add item` button, clean item rows (checkbox, name, quantity, edit, delete), empty/loading/not-found/error states. |
| **Purchased Item Behaviour** | None. | Toggle `isPurchased` in-place while preserving exact `position` order; check checkbox, strikethrough name, muted text colour (`--color-text-muted`), visually subdued quantity; never auto-move rows. |
| **Add / Edit / Delete Items** | None. | Small `Dialog` form collecting item name (required) and quantity (optional free-text), item row edit action, item delete action following Cooking Buddy's Tier 2 Undo convention. |
| **Persistence & Migration** | 16 tables at Dexie `v1`. | Dexie `v2` migration adding `shoppingLists` & `shoppingListItems`, Zod schemas, repository, `recentlyDeleted`, `concurrency`, `resetAllPersonalData`, and backward-compatible `backupSchema`/`backupEngine`. |
| **Existing Automated Tests** | 6 test files assert "Coming Soon" text; 3 DB tests assert `16` tables / `11` soft-deletable tables. | Update obsolete Coming Soon assertions and table-count assertions; keep strict no-integration assertions on Recipe Details (`RecipeDetailsPage.test.tsx`, `recipe-details.spec.ts`); add comprehensive unit, integration, and Playwright E2E Shopping List suites. |

---

## 5. Risks, Conflicts & Mitigations

| Risk / Potential Conflict | Severity | Mitigation Strategy |
|---|---|---|
| **Backup v1 Backward Compatibility Breakage:** `backupSchema.ts` currently enforces `schemaVersion: z.literal(DATABASE_SCHEMA_VERSION)`. Bumping to `v2` without compatibility would reject users' previously exported `v1` JSON backups. | **High** | Support `schemaVersion: z.union([z.literal(1), z.literal(2)])` in `backupSchema.ts`. When importing a `v1` backup, normalize missing `shoppingLists`/`shoppingListItems` to `[]` while exporting fresh backups at `schemaVersion: 2`. Add unit tests covering both `v1` and `v2` imports. |
| **Dexie v1 → v2 Upgrade Data Loss:** Misconfiguring `this.version(1)` or modifying existing store primary keys in `v2` can corrupt existing personal data. | **High** | Keep `this.version(1).stores({ ...SCHEMA_V1_STORES })` completely intact and additive-only in `this.version(2).stores({ ...SCHEMA_V2_STORES })`. Add a dedicated migration test opening a populated `v1` DB, upgrading to `v2`, and verifying all 16 legacy tables retain 100% of records. |
| **Cross-Tab Event Dropping:** `concurrency.ts` filters `BroadcastChannel` events against `VALID_DATABASE_TABLES`. Omitting new tables silently breaks cross-tab sync. | **Medium** | Add `'shoppingLists'` and `'shoppingListItems'` to `VALID_DATABASE_TABLES` and test multi-tab notifications in `concurrency.test.ts`. |
| **Orphaned Items on List Delete or Partial Restore:** Deleting a list without cascading to items—or restoring an individual item while its parent list remains deleted—breaks referential integrity. | **High** | Wrap `softDeleteList` in a single Dexie `'rw'` transaction (`shoppingLists`, `shoppingListItems`, `recentlyDeleted`) using shared `groupId` + `parentDeletedRecordId` (mirroring `collectionsRepository.ts`). In `recentlyDeleted.ts`, verify parent `shoppingLists` record is active before restoring a child `shoppingListItems` row. |
| **Card Click vs. Three-Dot Menu Click Conflict:** Clicking the three-dot menu or menu items could accidentally trigger card navigation. | **Medium** | Use `CollectionCard`'s proven `after:inset-0` stretched-link pattern on the heading `<Link>` and place the three-dot menu in a `relative z-10` container (plus `e.stopPropagation()`). Ensure menu popover z-index sits cleanly above adjacent cards without clipping inside `overflow-hidden`. |
| **Overflow Clipping of Card Dropdown Menu:** `Surface` cards with `overflow-hidden` clip absolutely positioned dropdown menus extending past card edges. | **Medium** | Keep the card wrapper `overflow-visible` (rounding corners via `rounded-[var(--radius-lg)]` on inner layers or `Surface` without `overflow-hidden`) and position the menu with `z-20`, or render the menu via portal/safe alignment so it never clips on short compact cards. |
| **WCAG 2.2 AA Contrast on Purchased Items:** Over-fading purchased text with low opacity can fail the `4.5:1` AA contrast requirement (`axe-core` tests run on `/shopping-list`). | **Medium** | Use the already-verified AA token `--color-text-muted` (`#725b4f`, `>= 4.5:1` on `--cb-ivory-50` / `--cb-beige-100`) combined with `line-through` rather than low opacity, and verify with Playwright `accessibility.spec.ts`. |
| **Regression in Existing E2E/Integration Tests:** Six existing tests assert `"Coming Soon"` copy on `/shopping-list`. | **Low** | Explicitly update only those obsolete Coming Soon assertions while preserving all Recipe Details and Meal Planner non-integration assertions. |
| **Scope Creep Into Recipe / Meal Planner Modules:** Risk of leaking shopping actions into Recipe Details or Meal Planner. | **High** | Enforce strict module isolation: `src/features/shopping-list/` must NOT import recipe catalogue, meal planner, or pantry modules. Retain existing Playwright assertions confirming zero `"Add to Shopping List"` UI in Recipe Details and Meal Planner. |
