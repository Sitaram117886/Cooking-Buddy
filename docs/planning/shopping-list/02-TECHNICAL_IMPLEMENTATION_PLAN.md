# Cooking Buddy — Shopping List V1.0: Technical Implementation Plan (Unit 1)

**Status:** Draft for Product Owner Review (Planning Only — Implementation Not Authorized)  
**Authoritative Reference:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (unmodified)  
**Companion Audit:** `docs/planning/shopping-list/01-AUDIT_REPORT.md`

---

## 1. Architectural Approach & Design Comparisons

### 1.1 Storage Architecture Comparison

| Approach | Summary | Advantages | Disadvantages | Verdict |
|---|---|---|---|---|
| **Option A (Recommended): Dexie `version(2)` adding `shoppingLists` + `shoppingListItems` to `CookingBuddyDB`** | Two normalized IndexedDB stores inside the existing `CookingBuddyDB`, following exact `collections` + `collectionRecipes` conventions. | Native to Cooking Buddy's normalized schema (§11); atomic item toggle/edit without rewriting whole list; clean parent-child cascade soft-delete + 30-day recovery; clean participation in JSON backup/restore & `resetAllPersonalData`; zero new dependencies. | Requires additive Dexie `v1 → v2` migration, backward-compatible `v1` backup import support, and updating table-count assertions in DB tests. | **Recommended** |
| **Option B: Single `shoppingLists` table with embedded `items[]` JSON array** | One new store where items live inside a JSON array on each list record. | Only 17 tables; simpler single-row fetch. | Violates §11 normalized model; no clean individual-item Undo/Recently Deleted parity; coarse optimistic-locking conflicts when two items are edited concurrently; harder backup conflict merging. | Not recommended |
| **Option C: Separate IndexedDB database (`CookingBuddyShoppingDB`)** | Keep `CookingBuddyDB` frozen at `v1`; store lists in a second DB. | Avoids `v2` upgrade on `CookingBuddyDB`. | Cannot participate in atomic transactions with `recentlyDeleted` or `resetAllPersonalData`; fragments backup/restore and `CookingBuddyImportStagingDB`; violates single-DB architecture. | Not recommended |
| **Option D: `localStorage` or `databaseMetadata` key** | Serialize JSON into `localStorage` or `databaseMetadata`. | Zero schema change. | Violates Blueprint §11, §13, §14; no transactions, no backup/recovery, storage limits, inconsistent with all personal data. | Rejected |

### 1.2 Three-Dot Overflow Menu Comparison

| Approach | Summary | Advantages | Disadvantages | Verdict |
|---|---|---|---|---|
| **Option A (Recommended): Lightweight zero-dependency `ListCardMenu` (WAI-ARIA Menu Button)** | Small accessible menu component using `MoreVertical` (`lucide-react`), React state/refs, click-outside & `Escape` dismissal, and `ArrowUp`/`ArrowDown`/`Home`/`End` keyboard navigation. | Zero new npm dependencies; matches Cooking Buddy's zero-UI-library architecture; tiny footprint (~120 LOC); easy to unit-test with React Testing Library. | Requires careful focus/keyboard and overflow-clipping handling (well-understood and straightforward to test). | **Recommended** |
| **Option B: Add external library (`@radix-ui/react-dropdown-menu` or `@floating-ui/react`)** | Install a third-party menu primitive. | Built-in portal positioning. | Violates project guardrail against unnecessary dependencies for a single two-option menu (`Rename`, `Delete`). | Rejected |

### 1.3 Add/Edit Form Surface Comparison

| Approach | Summary | Advantages | Disadvantages | Verdict |
|---|---|---|---|---|
| **Option A (Recommended): Existing `Dialog` (`size="sm"`) with `FormField` inputs** | Reuse `src/components/ui/Dialog.tsx` + `FormField.tsx` for Create/Rename List and Add/Edit Item. | 100% consistent with `CollectionFormDialog.tsx`; automatic focus trap, topmost overlay stacking, `Escape` handling, mobile/desktop fit, and zero new overlay code. | Slightly more modal chrome than an inline expanding strip. | **Recommended** |
| **Option B: `ResponsivePanel` (SidePanel on desktop / BottomSheet on mobile)** | Reuse `ResponsivePanel.tsx`. | Good for multi-step pickers (`AddMealPanel`, `AddRecipesToCollectionPanel`). | Overly heavy for a 2-field form (`name` + `quantity` or `name` + `description`). | Not recommended |

---

## 2. Proposed Data Model & IndexedDB Storage Design

### 2.1 TypeScript Record Interfaces (`src/database/types.ts`)

```ts
/** 17. shoppingLists */
export interface ShoppingListRecord {
  listId: string;               // Stable ID: generateRecordId('slist')
  name: string;                 // Required, trimmed, 1..100 chars
  description: string | null;   // Optional, trimmed, max 300 chars (null when empty)
  createdAt: IsoTimestamp;      // ISO-8601 UTC timestamp
  updatedAt: IsoTimestamp;      // Updated on list rename/edit or item mutations
  deletedAt: IsoTimestamp | null;
  revision: number;             // Integer >= 1, optimistic concurrency counter
}

/** 18. shoppingListItems */
export interface ShoppingListItemRecord {
  itemId: string;               // Stable ID: generateRecordId('sitem')
  listId: string;               // Foreign key -> shoppingLists.listId
  name: string;                 // Required, trimmed, 1..120 chars
  quantity: string | null;      // Optional free-text (e.g. "2 kg", "1 dozen"), max 60 chars
  isPurchased: boolean;         // Default false
  position: number;             // Non-negative integer preserving exact original order
  createdAt: IsoTimestamp;
  updatedAt: IsoTimestamp;
  deletedAt: IsoTimestamp | null;
  revision: number;             // Integer >= 1
}
```

### 2.2 Dexie Schema & Migration Design (`src/database/db.ts`)

- Preserve `SCHEMA_V1_STORES` and `this.version(1).stores({ ...SCHEMA_V1_STORES })` completely intact.
- Bump `DATABASE_SCHEMA_VERSION` from `1` to `2`.
- Define `SCHEMA_V2_STORES`:
  ```ts
  export const SCHEMA_V2_STORES = {
    ...SCHEMA_V1_STORES,
    shoppingLists: 'listId, name, deletedAt, updatedAt',
    shoppingListItems: 'itemId, listId, [listId+position], deletedAt',
  } as const;
  ```
- Register in `CookingBuddyDatabase` constructor:
  ```ts
  this.version(1).stores({ ...SCHEMA_V1_STORES });
  this.version(2).stores({ ...SCHEMA_V2_STORES });
  ```
- **Migration safety:** No `.upgrade()` data rewrite is required because the 16 existing tables keep identical primary keys and indexes while the 2 new stores initialize empty. `initializeDatabase()` in `src/database/migrations/index.ts` will automatically update `databaseMetadata.schema_version = 2` and `last_migration_at`.

### 2.3 Validation Limits & Rules (`src/database/schemas.ts`)

Add to `TEXT_LIMITS`:
- `shoppingListName: 100` (matching `collectionName`)
- `shoppingListDescription: 300` (compact card subtitle ceiling)
- `shoppingListItemName: 120` (matching `customMealName`)
- `shoppingListItemQuantity: 60` (e.g. `"2 packets (500g each)"`)

Zod rules:
- `name`: trimmed string, `min(1)` and `max(limit)` (rejects whitespace-only input).
- `description` / `quantity`: trimmed string or `null` (blank/whitespace-only inputs normalized to `null` at service/repository boundary).
- `position`: `z.number().int().min(0)`.
- `isPurchased`: `z.boolean()`.
- Duplicate list names and duplicate item names allowed (consistent with `collections` per Blueprint §12.1; pending Owner confirmation in SL-D7).

### 2.4 Data Integrity, Concurrency, Recovery & Backup Integration

1. **Parent-Child Integrity (`shoppingListsRepository.ts`):**
   - `addItem` verifies parent `shoppingLists` record exists and `deletedAt === null` inside the same `'rw'` transaction; assigns `position = maxExistingPosition + 1` (across active items in that list, or `0` if empty) so original insertion order is strictly monotonic and never disturbed by purchased toggles or deletions.
   - `softDeleteList(listId, expectedRevision)` runs in a single `'rw'` transaction across `shoppingLists`, `shoppingListItems`, and `recentlyDeleted`:
     - Verifies active parent + `assertExpectedRevision`.
     - Soft-deletes parent list and writes root `recentlyDeleted` entry (`parentDeletedRecordId: null`, shared `groupId`).
     - Soft-deletes all active child items in that list and writes dependent `recentlyDeleted` entries (`parentDeletedRecordId: parentDeleted.deletedRecordId`, same `groupId`).
     - Emits `notifier.notify(...)` after transaction commit.
   - `softDeleteItem(itemId, expectedRevision)` runs in a single `'rw'` transaction across `shoppingListItems` and `recentlyDeleted`:
     - Soft-deletes only that item (does not disturb other items' `position` values) and emits `notifier.notify`.
2. **30-Day Recently Deleted Recovery (`src/database/recentlyDeleted.ts`):**
   - Restoring a deleted `shoppingLists` group atomically restores the list and its eligible cascade-deleted items.
   - Restoring an individual `shoppingListItems` record checks that its parent `shoppingLists` record is active; if the parent list is still deleted, reports a `skippedDependents` entry cleanly (mirroring `collectionRecipes`).
   - `purgeExpiredRecentlyDeleted` and `permanentlyDeleteRecentlyDeletedGroup` permanently delete expired/purged `shoppingLists` and `shoppingListItems` rows.
   - `resetAllPersonalData` clears all 18 tables atomically and notifies all 18 tables.
3. **Cross-Tab & Same-Tab Reactivity:**
   - Add `'shoppingLists'` and `'shoppingListItems'` to `VALID_DATABASE_TABLES` in `src/database/concurrency.ts`.
   - Subscribe via both `dbChangeNotifier.subscribe(...)` (cross-tab) and `dbChangeNotifier.subscribeLocal(...)` (same-tab, so Undo after navigating from Detail back to Overview, or Restore/Reset in Settings, refreshes mounted Shopping List hooks immediately without needing a separate custom event bus).
4. **Manual JSON Backup & Restore (`src/services/backup/`):**
   - Add `shoppingLists` and `shoppingListItems` to `BACKUP_TABLE_NAMES` and `BackupStagingDatabase` (using `SCHEMA_V2_STORES`).
   - Accept `schemaVersion: 1 | 2` in `backupFilePayloadSchema` and `validateBackupJsonText`:
     - Exports always emit `schemaVersion: 2` with all 15 user tables.
     - Importing a legacy `v1` backup treats omitted `shoppingLists` and `shoppingListItems` as `[]`, preserving 100% backward compatibility with existing backups.
   - Enforce FK check during backup validation: every `shoppingListItems.listId` must reference a `shoppingLists.listId` present in the backup (and verify no duplicate PKs).

---

## 3. Service / Repository & Hook Architecture

### 3.1 Repository Layer (`src/database/repositories/shoppingListsRepository.ts`)

Factory function `createShoppingListsRepository(database = db, notifier = dbChangeNotifier)` exporting:
- **List Reads:**
  - `listActiveLists(): Promise<ShoppingListRecord[]>` — active lists sorted by `updatedAt` desc (tie-breaker `createdAt` desc, `listId` asc).
  - `listAllActiveItems(): Promise<ShoppingListItemRecord[]>` — single read for overview card counts & item-preview subtitles (avoids N+1 IndexedDB queries, mirroring `collectionsRepository.listAllActiveMemberships()`).
  - `getListById(listId: string): Promise<ShoppingListRecord | undefined>` — active list lookup.
  - `listItemsByListId(listId: string): Promise<ShoppingListItemRecord[]>` — active items sorted strictly by `position` asc, then `createdAt` asc, `itemId` asc.
- **List Writes:**
  - `createList(input: CreateShoppingListInput, options?)`
  - `updateList(listId, expectedRevision, input: UpdateShoppingListInput, options?)`
  - `softDeleteList(listId, expectedRevision, options?)`
- **Item Writes:**
  - `addItem(listId, input: CreateShoppingListItemInput, options?)` — also touches parent list's `updatedAt` so active lists float appropriately (without breaking item order).
  - `updateItem(itemId, expectedRevision, input: UpdateShoppingListItemInput, options?)` — edits `name`, `quantity`, and/or `isPurchased`; preserves `position`.
  - `toggleItemPurchased(itemId, expectedRevision, options?)` — convenience transactional wrapper flipping `isPurchased` while keeping `position` unchanged.
  - `softDeleteItem(itemId, expectedRevision, options?)`

### 3.2 Pure Presentation Helpers (`src/services/shopping-list/shoppingListHelpers.ts`)

Deterministic, easily unit-tested pure functions (zero DB dependency):
- `buildShoppingListSummary(list, items)` → computes `{ totalCount, purchasedCount, subtitle, subtitleSource: 'description' | 'items' | 'empty' }`.
  - Subtitle rule:
    1. If `list.description?.trim()` exists → return trimmed description.
    2. Else if active `items.length > 0` → return item names in exact `position` order joined by `', '` (e.g., `"Milk, Eggs, Spinach, Paneer"`).
    3. Else → return `"No items yet"`.
- `formatItemCountSummary(totalCount, purchasedCount)` → readable counts (e.g., `"0 items"`, `"3 of 8 purchased"`, or separate concise stat badges `"8 items"` and `"3 purchased"`).
- `normalizeOptionalText(raw: string): string | null` → trims and collapses empty string to `null`.

### 3.3 React Hooks (`src/features/shopping-list/hooks/`)

1. **`useShoppingLists.ts`** (Overview page hook):
   - Loads `listActiveLists()` + `listAllActiveItems()` in parallel, groups items by `listId` in a `Map`.
   - Exposes `{ status: 'loading' | 'ready' | 'error', lists, itemsByListId, error, refresh, createList, updateList, deleteList }`.
   - Subscribes to `dbChangeNotifier.subscribe` and `dbChangeNotifier.subscribeLocal` for `shoppingLists`, `shoppingListItems`, and `recentlyDeleted`.
   - On `deleteList`: calls `softDeleteList`, then fires `showUndoToast('Deleted "<name>"', { onUndo: () => restoreRecentlyDeletedRecord(database, deletedRecordId) })`.
   - On `RevisionConflictError`: refreshes data and shows a clear warning toast (`showWarningToast`) asking the user to retry with the latest version.
   - On `StorageQuotaError`: surfaces a friendly non-destructive error toast suggesting freeing storage / exporting a backup (Blueprint §13.5).
2. **`useShoppingListDetail.ts`** (Detail page hook):
   - Loads `getListById(listId)` + `listItemsByListId(listId)`.
   - Exposes `{ status: 'loading' | 'ready' | 'not_found' | 'error', list, items, error, refresh, updateList, deleteList, addItem, updateItem, toggleItemPurchased, deleteItem }`.
   - Handles Undo toasts for both `deleteItem` (restores single item in-place at its original `position`) and `deleteList` (navigates back to `/shopping-list` and restores list + items if Undo is clicked).

---

## 4. Page, Navigation & Component Hierarchy

### 4.1 Routes (`src/constants/routes.ts` & `src/app/router/router.tsx`)

- `ROUTES.SHOPPING_LIST = '/shopping-list'` → `ShoppingListPage` (Overview)
- `ROUTES.SHOPPING_LIST_DETAIL = '/shopping-list/:listId'` → `ShoppingListDetailPage` (Full-page Details)
- Helper: `buildShoppingListDetailPath(listId: string): string` → `/shopping-list/${encodeURIComponent(listId)}`

### 4.2 Component Hierarchy

```text
src/features/shopping-list/
├── ShoppingListPage.tsx                     # Overview page (/shopping-list)
├── ShoppingListDetailPage.tsx               # Dedicated full-page details (/shopping-list/:listId)
├── hooks/
│   ├── useShoppingLists.ts                  # Overview state + CRUD + cross/same-tab sync
│   └── useShoppingListDetail.ts             # Detail state + item CRUD + purchase toggle + sync
└── components/
    ├── index.ts
    ├── ShoppingListCard.tsx                 # Compact overview card (stretched Link + counts + 1-line subtitle + 3-dot menu)
    ├── ListCardMenu.tsx                     # Accessible 3-dot (MoreVertical) overflow menu: Rename & Delete
    ├── ShoppingListFormDialog.tsx           # Create / Rename list Dialog (required Name, optional Description)
    ├── ShoppingListItemRow.tsx              # Clean item row (checkbox, name, quantity, Edit, Delete; in-place purchased styling)
    └── ShoppingListItemFormDialog.tsx       # Small Add / Edit item Dialog (required Item Name, optional Quantity)
```

---

## 5. Detailed UX & Responsive Behaviour Specification

### 5.1 Shopping List Overview (`/shopping-list`)

- **Header:** `PageHeader` with `title="Shopping List"`, concise subtitle (e.g., `"Keep simple, independent shopping lists saved locally on this device."`), and a primary `Button` (`+ Create List`) in `actions`.
- **Responsive Card Grid:**
  - Mobile (`<640px`): `grid-cols-1 gap-3` — compact single-column stacked cards.
  - Tablet (`640–1023px`): `sm:grid-cols-2 gap-4`.
  - Laptop / Desktop (`>=1024px`): `lg:grid-cols-3 gap-4` (compact multi-column grid within `1280px` `Container`).
- **Compact Card Layout (`ShoppingListCard`):**
  - Uses `Surface` (`variant="card"`, `padding="sm"`, `radius="lg"`, without `overflow-hidden` so the three-dot menu never clips), subtle lift on hover matching `CollectionCard` (`hover:-translate-y-0.5 hover:border-[var(--color-border-strong)] hover:shadow-[var(--shadow-elevated)] motion-reduce:hover:translate-y-0`).
  - **Row 1:** List Name (`<h3>` with stretched `<Link to={buildShoppingListDetailPath(list.listId)}>` truncated cleanly) + right-aligned `ListCardMenu` (`MoreVertical`, `44×44px` touch target, `relative z-10`).
  - **Row 2 (Subtitle):** Exactly ONE line using CSS `truncate` (`block truncate text-sm text-[var(--color-text-secondary)]`, or `text-[var(--color-text-muted)]` when `"No items yet"`). Never wraps onto two lines.
  - **Row 3 (Counts):** Compact metadata footer showing total item count and purchased item count (e.g., `<Badge tone="neutral">{totalCount} items</Badge>` and `<Badge tone={allPurchased ? 'green' : 'neutral'}>{purchasedCount} purchased</Badge>`).
- **Three-Dot Menu (`ListCardMenu`):**
  - Trigger: `aria-label="Actions for <list.name>"`, `aria-haspopup="menu"`, `aria-expanded={open}`.
  - Menu (`role="menu"`): exactly two options — **Rename** (`Pencil` icon) and **Delete** (`Trash2` icon, danger text colour).
  - Keyboard: `Enter`/`Space`/`ArrowDown` opens and focuses first item; `ArrowUp`/`ArrowDown`/`Home`/`End` navigates; `Escape` or `Tab` closes and restores focus to trigger; outside pointerdown closes cleanly.

### 5.2 Shopping List Details Page (`/shopping-list/:listId`)

- **Header:** `PageHeader` with `backTo={ROUTES.SHOPPING_LIST}` and `backLabel="Back to Shopping Lists"`, list title (`<h1>`), optional description, live count badges (`total` items, `purchased` purchased), and actions: primary **`+ Add item`** button (plus secondary Rename / Delete list actions or overflow menu — pending SL-D8 confirmation).
- **Item List (`<ul>`):**
  - Clean vertical list of `ShoppingListItemRow` items inside a `Surface` (`variant="elevated"`, `padding="none"`) with subtle row dividers (`divide-y divide-[var(--color-border-subtle)]`), keeping the list compact and effortless to scan on both desktop and mobile.
  - Each row (`<li>`) contains:
    1. **Checkbox:** Native `<input type="checkbox">` inside a `min-h-11 min-w-11` (`44×44px`) hit container, `aria-label="Mark <item.name> as purchased"` / `"Mark <item.name> as unpurchased"`.
    2. **Item Name & Quantity:**
       - Unpurchased: Item name in `text-sm sm:text-base font-medium text-[var(--color-text-primary)]`; Quantity (when present) in `text-sm text-[var(--color-text-secondary)]` aligned neatly beside or beneath on narrow screens without wrapping overflow.
       - Purchased (`item.isPurchased === true`): Checkbox checked; item stays in **exact original `position`**; item name rendered with `line-through text-[var(--color-text-muted)]`; quantity rendered with subdued styling (`text-[var(--color-text-muted)] line-through` or muted non-bold text) maintaining WCAG 2.2 AA `>= 4.5:1` contrast.
    3. **Row Actions:** Compact `44×44px` icon buttons for **Edit** (`Pencil`, `aria-label="Edit <item.name>"`) and **Delete** (`Trash2`, `aria-label="Delete <item.name>"`, danger hover tint).
- **Loading, Empty, Not Found & Error States:**
  - Loading: `<PageSkeleton />`
  - Error: `<ErrorState title="Could not load shopping list" message={...} onRetry={refresh} />`
  - Invalid / deleted `:listId`: `<EmptyState title="Shopping list not found" description="This list may have been deleted or the link is no longer valid." action={<Link to={ROUTES.SHOPPING_LIST}>Back to Shopping Lists</Link>} />`
  - Empty list (`0` items): `<EmptyState title="No items yet" description="Add your first item to start building this shopping list." action={<Button onClick={openAddItem}>Add item</Button>} />`

### 5.3 Create / Rename List & Add / Edit Item Dialogs

- **Create / Rename List (`ShoppingListFormDialog`):**
  - `Dialog` (`size="sm"`), title `"Create shopping list"` or `"Rename shopping list"`.
  - Fields:
    - `List name` (`FormField`, required, `maxLength={100}`, auto-focused, inline validation error if empty/whitespace).
    - `Description (optional)` (`FormField` or labelled `<textarea rows={2}>`, `maxLength={300}`, helper text `"Shown on the card instead of the item preview."`). *(Included on Create; inclusion on Rename subject to Owner confirmation in SL-D5.)*
  - Footer: `Cancel` (`secondary`) + `Create List` / `Save Changes` (`primary`, `isLoading={isSaving}`).
  - Dirty close protection via `UnsavedChangesDialog` (matching `CollectionFormDialog.tsx`).
- **Add / Edit Item (`ShoppingListItemFormDialog`):**
  - `Dialog` (`size="sm"`), title `"Add item"` or `"Edit item"`.
  - Fields:
    - `Item name` (`FormField`, required, `maxLength={120}`, placeholder `"e.g., Fresh coriander"`, auto-focused).
    - `Quantity (optional)` (`FormField`, optional, `maxLength={60}`, placeholder `"e.g., 2 bunches, 500 g"`). *(Subject to Owner confirmation in SL-D4.)*
  - Submit on Enter key; closes cleanly on success.
- **Delete List Confirmation:**
  - `ConfirmDialog` (`tone="destructive"`):
    - Title: `Delete "${list.name}"?`
    - Description: Dynamic message noting item count (e.g., `"This will delete this shopping list and its 5 items. You can undo right away or recover it from Recently Deleted for 30 days."`).
    - Confirm label: `"Delete List"`.
- **Delete Item Behaviour (recommended — confirm in SL-D2):**
  - Immediate soft-delete + `showUndoToast('Removed "<item.name>"', { onUndo })` + 30-day Recently Deleted recovery (matching Meal Planner entries and Personal Notes).

---

## 6. Recommended Implementation Sequence (For Unit 2 — Not Yet Authorized)

1. **Phase A — Database, Migration, Recovery & Backup Foundation:**
   - Extend `types.ts`, `db.ts` (`SCHEMA_V2_STORES`, `this.version(2)`), `schemas.ts`, `concurrency.ts`, `recentlyDeleted.ts`, and `src/database/index.ts`.
   - Implement `src/database/repositories/shoppingListsRepository.ts` and export from `repositories/index.ts`.
   - Update `backupSchema.ts` + `backupEngine.ts` (v2 export + backward-compatible v1 import) and `useDataManagement.ts` (`TABLE_DISPLAY_LABELS`, backup labels).
   - Write & pass DB migration (`v1 → v2`), repository CRUD, cascade soft-delete/restore, concurrency, and v1/v2 backup tests.
2. **Phase B — Pure Helpers, Routes & Hooks:**
   - Add `ROUTES.SHOPPING_LIST_DETAIL` + `buildShoppingListDetailPath` in `src/constants/routes.ts` and lazy route in `src/app/router/router.tsx`.
   - Implement `src/services/shopping-list/shoppingListHelpers.ts` + unit tests.
   - Implement `useShoppingLists.ts` and `useShoppingListDetail.ts` + hook tests.
3. **Phase C — Shopping List UI Components & Pages:**
   - Build `ListCardMenu.tsx`, `ShoppingListFormDialog.tsx`, `ShoppingListCard.tsx`, `ShoppingListItemFormDialog.tsx`, `ShoppingListItemRow.tsx`.
   - Replace placeholder `ShoppingListPage.tsx` and build `ShoppingListDetailPage.tsx`.
   - Write component & page tests covering accessibility, keyboard menu navigation, truncation, purchase toggling in-place, forms, and error/empty states.
4. **Phase D — Regression Updates, Playwright E2E & Accessibility Verification:**
   - Update the 6 obsolete Coming Soon assertions in existing tests while retaining all Recipe Details / Meal Planner non-integration assertions.
   - Add dedicated `tests/e2e/shopping-list.spec.ts` covering desktop (`1440×900`), tablet (`768×1024`), and mobile (`390×844`) end-to-end journeys, reload persistence, Undo, Recently Deleted recovery, and Backup/Restore round-trip.
   - Run full verification suite: `npm run check`, `npm run format:check`, Python catalogue tests, and `npm run test:e2e:chromium` (including Axe WCAG 2.2 AA scans on `/shopping-list` and `/shopping-list/:listId`).

---

## 7. Complete File-Level Change Plan (Proposed for Unit 2)

### New Files (`15`)
1. `src/database/repositories/shoppingListsRepository.ts`
2. `src/services/shopping-list/shoppingListHelpers.ts`
3. `src/services/shopping-list/shoppingListHelpers.test.ts`
4. `src/services/shopping-list/index.ts`
5. `src/features/shopping-list/ShoppingListDetailPage.tsx`
6. `src/features/shopping-list/hooks/useShoppingLists.ts`
7. `src/features/shopping-list/hooks/useShoppingListDetail.ts`
8. `src/features/shopping-list/components/index.ts`
9. `src/features/shopping-list/components/ListCardMenu.tsx`
10. `src/features/shopping-list/components/ShoppingListCard.tsx`
11. `src/features/shopping-list/components/ShoppingListFormDialog.tsx`
12. `src/features/shopping-list/components/ShoppingListItemRow.tsx`
13. `src/features/shopping-list/components/ShoppingListItemFormDialog.tsx`
14. `src/features/shopping-list/ShoppingListPage.test.tsx`
15. `tests/e2e/shopping-list.spec.ts`

### Modified Files (`21`)
- **Database & Concurrency (`8`):**
  - `src/database/types.ts`
  - `src/database/db.ts`
  - `src/database/schemas.ts`
  - `src/database/concurrency.ts`
  - `src/database/recentlyDeleted.ts`
  - `src/database/repositories/index.ts`
  - `src/database/index.ts`
  - `src/features/settings/hooks/useDataManagement.ts`
- **Backup & Restore (`2`):**
  - `src/services/backup/backupSchema.ts`
  - `src/services/backup/backupEngine.ts`
- **Routing & Feature Entry (`3`):**
  - `src/constants/routes.ts`
  - `src/app/router/router.tsx`
  - `src/features/shopping-list/ShoppingListPage.tsx`
- **Existing Tests Requiring Assertion Updates (`8`):**
  - `src/database/db.test.ts` (16 → 18 tables + `v1 → v2` migration test)
  - `src/database/schemas.test.ts` (11 → 13 soft-deletable tables + new schemas)
  - `src/services/backup/backupEngine.test.ts` (v2 export + v1 backward-compatible import + shopping list round-trip)
  - `tests/integration/database.test.ts` (all 18 tables + shopping list cascade recovery)
  - `tests/integration/router.test.tsx` (update Coming Soon assertion + add `/shopping-list/:listId`)
  - `tests/e2e/smoke.spec.ts`, `tests/e2e/shell.spec.ts`, `tests/e2e/cookbook.spec.ts`, `tests/e2e/settings.spec.ts` *(4 E2E files — update obsolete Coming Soon text checks; counts as 4 files → 24 modified total if counted individually)*

### Explicitly Untouched Files & Modules
- `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (separate formal amendment only after Owner approval)
- `data/raw/IndianFoodDatasetCSV.csv`, `recipe-data/**`, `public/assets/illustrations/**`
- `src/features/recipe-details/**`, `src/features/meal-planner/**`, `src/features/explore/**`, `src/features/search/**`, `src/features/what-can-i-cook/**`, `src/features/cooking-studio/**`
- `src/components/navigation/DesktopTopNav.tsx`, `MobileBottomNav.tsx`
- `package.json`, `package-lock.json` (zero new dependencies)

---

## 8. Testing Strategy

1. **Unit Tests (Vitest):**
   - `shoppingListHelpers.test.ts`: subtitle precedence (description over item preview), empty list fallback, single-line string output, count calculations.
   - `schemas.test.ts`: valid/invalid list & item payloads, whitespace trimming, max length enforcement, `softDeletableTableNameSchema`.
   - `db.test.ts`: 18-table store/index check, **`v1 → v2` live upgrade test** confirming zero data loss across all 16 legacy tables.
   - `backupEngine.test.ts`: `v2` export/import round-trip with lists & items, **`v1` legacy backup import compatibility**, FK integrity rejection of orphaned items in malformed backup files.
2. **Integration & Component Tests (Vitest + Testing Library + fake-indexeddb):**
   - `tests/integration/database.test.ts`: full Shopping List repository CRUD, monotonic item `position`, purchase toggle preserving order, optimistic `RevisionConflictError`, atomic `softDeleteList` cascade + `restoreRecentlyDeletedRecord` restoring list & items together, item restore guard when parent is deleted, `resetAllPersonalData` clearing lists/items.
   - `ShoppingListPage.test.tsx`: Overview card grid, 1-line subtitle logic, `ListCardMenu` keyboard navigation (`ArrowDown`/`ArrowUp`/`Escape`) & isolation from card link, Create/Rename dialogs, Delete `ConfirmDialog` + Undo, Detail page item add/edit/delete/purchase toggle in-place, not-found/empty/error states.
   - `tests/integration/router.test.tsx`: `/shopping-list` and `/shopping-list/:listId` routing and active nav state.
3. **End-to-End & Accessibility Tests (Playwright Chromium + `@axe-core/playwright`):**
   - `tests/e2e/shopping-list.spec.ts`: Full journey across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`): create multiple lists → verify compact cards, counts, and truncated subtitles → rename via three-dot menu → open full-page details → add items → edit item → toggle purchased and verify exact in-place ordering + strikethrough + muted text/quantity → reload page and confirm IndexedDB persistence → delete item + Undo → delete list via confirmation popup + Undo → verify zero horizontal overflow and zero console/page errors.
   - `tests/e2e/accessibility.spec.ts`: Verify WCAG 2.2 AA compliance (including purchased-item contrast) on `/shopping-list` and `/shopping-list/:listId`.
   - Existing `tests/e2e/recipe-details.spec.ts` & `tests/e2e/meal-planner.spec.ts`: Confirm zero shopping-list cross-integration leakage.
