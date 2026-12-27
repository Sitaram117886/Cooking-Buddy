# Cooking Buddy — Shopping List V1.0: Blueprint Amendment Proposal (Unit 1)

**Status:** PROPOSAL ONLY — Awaiting Explicit Product Owner Approval  
**Target Document (Unmodified):** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`  
**Important Safeguard:** The authoritative Master Blueprint has NOT been modified. This document defines the exact proposed amendments required if the Product Owner formally approves promoting the independent Shopping List feature into V1.0.

---

## 1. Purpose & Scope of Amendment

The Phase 0 Master Blueprint deferred all functional Shopping List capabilities to V2, restricting V1.0 to a static Coming Soon screen. The Product Owner has approved promoting a **standalone, manual, local-first Shopping List** into V1.0 while keeping **all smart/integrated shopping capabilities** (recipe-to-list, meal-planner aggregation, pantry integration, and external grocery services) strictly deferred to V2.

---

## 2. Exact Blueprint Sections Requiring Amendment

### Amendment 1 — §2 Scope and Version Strategy

- **Current Documented Behaviour:**
  - **V1.0:** *"Responsive web app; Explore/Search; What Can I Cook?; Recipe Details; Cooking Studio; My Cookbook; Meal Planner; Settings; local IndexedDB; manual JSON backup/restore; Shopping List Coming Soon."*
  - **V2:** *"AI/ML capabilities, Pantry Management, functional Smart Shopping List and advanced intelligent features. Detailed AI architecture is deferred."*
- **Proposed Replacement Behaviour:**
  - **V1.0:** *"Responsive web app; Explore/Search; What Can I Cook?; Recipe Details; Cooking Studio; My Cookbook; Meal Planner; independent Shopping List; Settings; local IndexedDB; manual JSON backup/restore."*
  - **V2:** *"AI/ML capabilities, Pantry Management, Smart Shopping List integrations (recipe-to-list, meal-plan aggregation, automatic ingredient merging) and advanced intelligent features. Detailed AI architecture is deferred."*

### Amendment 2 — §2.1 Explicit V1.0 Non-Goals

- **Current Documented Behaviour:**
  - *"No Pantry Management; no functional Shopping List (Coming Soon screen only)."*
- **Proposed Replacement Behaviour:**
  - *"No Pantry Management; no recipe-to-shopping-list integration, Meal Planner shopping integration, automatic ingredient aggregation, pantry syncing, or external grocery-store integration (V1.0 Shopping List is strictly standalone and manual)."*

### Amendment 3 — §3 Information Architecture

- **Current Documented Behaviour:**
  - Primary navigation row **Shopping List**: *"Coming Soon page only; no functional list or integration."*
- **Proposed Replacement Behaviour:**
  - Primary navigation row **Shopping List**: *"Independent local-first shopping lists overview (`/shopping-list`) and dedicated full-page list details (`/shopping-list/:listId`) with manual list and item management; no integration with recipes, Meal Planner, or pantry."*

### Amendment 4 — §5.7 Shopping List

- **Current Documented Behaviour:**
  - *"Visible in navigation but only a Coming Soon page in V1.0. No list creation, aggregation, pantry integration, recipe-to-list action or functional workflow."*
- **Proposed Replacement Behaviour:**
  - **Overview (`/shopping-list`):**
    - Users may create and manage multiple independent shopping lists stored locally in IndexedDB.
    - Responsive compact card layout: multi-column card grid on tablet/desktop, single-column compact card stack on mobile.
    - Each card displays: list name, total item count, purchased item count, and a single-line truncated subtitle (showing the optional description if present, otherwise a one-line preview of list items; never wrapping to multiple lines).
    - Tapping a card opens its dedicated full-page list details view (`/shopping-list/:listId`).
    - Each card includes a three-dot overflow menu with **Rename** and **Delete** actions; a separate **Create List** action creates new lists.
    - Deleting a list requires confirmation via `ConfirmDialog` (`tone="destructive"`).
  - **List Details (`/shopping-list/:listId`):**
    - Displays clean item rows with checkbox, item name, and quantity.
    - Supports adding items via an **Add item** button opening a small modal form (item name + quantity), editing item name/quantity, deleting items, and toggling purchased/unpurchased state.
    - Purchased items remain in their **exact original position** (never auto-moved to another section) with checked checkbox, strikethrough item name, muted text colour, and visually subdued quantity.
  - **Strict V1.0 Independence Boundary:**
    - Zero recipe-to-shopping-list integration, zero Meal Planner integration, zero automatic ingredient aggregation, zero pantry integration, and zero external grocery-store integration.

### Amendment 5 — §11 Database Schema (16 Tables → 18 Tables)

- **Current Documented Behaviour:**
  - Title: *"11. Database Schema — 16 Tables"* (lists tables 1 through 16; Dexie schema version `1`).
- **Proposed Replacement Behaviour:**
  - Title: *"11. Database Schema — 18 Tables"* (Dexie schema version `2`, preserving v1 migration path).
  - Add two normalized personal-data tables:
    - **17. `shoppingLists`:** `list_id` (`listId`) PK; `name`; `description?`; `created_at`; `updated_at`; `deleted_at`; `revision`.
      - *Rules:* Multiple independent lists; list name required, description optional; duplicate names permitted (pending SL-D7 confirmation); counts derived from active `shoppingListItems`.
    - **18. `shoppingListItems`:** `item_id` (`itemId`) PK; `list_id` (`listId`); `name`; `quantity?`; `is_purchased` (`isPurchased`); `position`; `created_at`; `updated_at`; `deleted_at`; `revision`.
      - *Rules:* Ordered strictly by `position`; toggling `isPurchased` never mutates `position`; no foreign keys to recipe catalogue or meal planner.

### Amendment 6 — §12 Relationships, Indexes and Integrity

- **Current Documented Behaviour:**
  - Lists relationships and indexes for the 16 existing tables.
- **Proposed Replacement Behaviour:**
  - Add Relationship: `shoppingLists → shoppingListItems` — One-to-many (enforced transactionally by repository).
  - Add Indexes:
    - `shoppingLists`: PK `listId`; `name`; `deletedAt`; `updatedAt`
    - `shoppingListItems`: PK `itemId`; `listId`; `[listId+position]`; `deletedAt`
  - Add §12.1 Uniqueness Rule:
    - Shopping lists and shopping list items allow duplicate names; `position` ordering is maintained per list inside transactions.

### Amendment 7 — §13.2 Deletion and Restoration Rules

- **Current Documented Behaviour:**
  - Covers Collections, Collection Recipes, Custom Meals, Catalogue Recipes, Cooking Sessions, History, Clear Meal Planner, and 30-day expiry.
- **Proposed Replacement Behaviour:**
  - Add two rows to §13.2:
    - **Delete shopping list:** Require destructive confirmation popup; atomically soft-delete the shopping list and all its active `shoppingListItems` in a single transaction with shared `groupId` / `parentDeletedRecordId`; offer Undo toast and 30-day Recently Deleted recovery restoring list and eligible items together.
    - **Delete shopping list item:** Soft-delete only the item record without altering other items' order; offer Undo toast and 30-day Recently Deleted recovery (restorable while parent list is active).

### Amendment 8 — §15 Testing, Quality and Performance

- **Current Documented Behaviour:**
  - Lists Playwright E2E journeys for Explore/Search, What Can I Cook?, Recipe Details, Cooking Studio, Cookbook, Meal Planner, Settings, Backup/Import, and Recently Deleted.
- **Proposed Replacement Behaviour:**
  - Add **Shopping List** journey to §15 Playwright E2E coverage (create/rename/delete lists, add/edit/delete items, in-place purchase toggling, reload persistence, Undo/recovery, responsive desktop/tablet/mobile layout, WCAG 2.2 AA accessibility).

### Amendment 9 — §17 V1.0 Release Criteria

- **Current Documented Behaviour:**
  - *"All five primary navigation destinations behave as specified, including Shopping List Coming Soon."*
- **Proposed Replacement Behaviour:**
  - *"All five primary navigation destinations behave as specified, including the independent local-first Shopping List."*

### Amendment 10 — §18 Deferred Scope and Explicit Guardrails

- **Current Documented Behaviour:**
  - `Functional Shopping List` | `V2; V1 Coming Soon only.`
  - `Meal-plan shopping integration` | `Not V1.`
- **Proposed Replacement Behaviour:**
  - `Smart / Integrated Shopping List (recipe-to-list, automatic aggregation, pantry sync, grocery services)` | `V2; V1.0 Shopping List is strictly standalone and manual.`
  - `Meal-plan shopping integration` | `Not V1.` *(Unchanged — remains locked)*

*(Note: §5.6 Meal Planner's `"No Shopping List integration."` rule remains untouched and explicitly preserved.)*

---

## 3. Proposed New V1.0 Acceptance Criteria for Shopping List

1. Users can create multiple independent shopping lists with a required name and optional description, persisted locally in IndexedDB (`CookingBuddyDB` v2).
2. The `/shopping-list` overview renders responsive compact cards (multi-column grid on tablet/desktop, single-column stack on mobile) displaying list name, total item count, purchased item count, and a strictly single-line truncated subtitle (optional description when present; otherwise one-line preview of item names).
3. Each overview card provides a keyboard-accessible three-dot overflow menu (`Rename`, `Delete`) isolated from full-card tap navigation; a separate `Create List` button creates new lists.
4. Deleting a shopping list displays a destructive confirmation popup (`ConfirmDialog`) and atomically soft-deletes the list and its items with Undo and 30-day Recently Deleted recovery.
5. Tapping a card navigates to a dedicated full-page details view (`/shopping-list/:listId`) keeping the `Shopping List` primary navigation item active on desktop and mobile.
6. The details view displays clean item rows (checkbox, item name, quantity) and supports adding items via an `Add item` button + small modal form, editing item name/quantity, deleting individual items, and toggling purchased/unpurchased state.
7. Marking an item as purchased checks its checkbox, applies strikethrough and muted WCAG-AA-compliant styling to its name, visually subdues its quantity, and keeps the item in its exact original position without moving it to another section.
8. Upgrading an existing `CookingBuddyDB` v1 instance to v2 preserves 100% of existing personal data across all 16 legacy tables, and legacy `v1` JSON backups remain importable alongside `v2` JSON backups.
9. All Shopping List routes pass automated TypeScript, ESLint, Prettier, Vitest, Playwright Chromium (desktop, tablet, mobile), and WCAG 2.2 AA (`axe-core`) checks with zero console/page errors or horizontal overflow.
10. Zero recipe-to-shopping-list, Meal Planner, pantry, automatic aggregation, or external grocery integrations exist anywhere in V1.0.

---

## 4. Explicit Out-of-Scope Boundaries (Locked for V1.0)

The following remain strictly **OUT OF SCOPE** for V1.0 even after this amendment:
- Recipe Details → "Add to Shopping List" or ingredient export.
- Meal Planner → "Generate Shopping List" or schedule-based list population.
- Automatic ingredient merging, deduplication, or unit aggregation.
- Pantry / inventory tracking or stock deduction.
- Grocery-store APIs, online ordering, pricing, or delivery integrations.
- Cloud sync, multi-device accounts, or shared collaborative lists.
- Aisle auto-categorization, AI suggestions, or automatic sorting of purchased items into a separate section.
