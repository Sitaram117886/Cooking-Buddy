# Cooking Buddy — Shopping List V1.0 Decision Log

**Status:** Approved by Product Owner (Finalized Decisions SL-D1 through SL-D9)  
**Authoritative Specification:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (amended per Unit 1 proposal & Product Owner approval)

---

## Finalized Decisions

| ID | Topic | Approved Decision |
|---|---|---|
| **SL-D1** | Database Storage | Use two normalized Dexie tables, `shoppingLists` and `shoppingListItems`, inside `CookingBuddyDB` with Dexie schema version `2` (18 tables total). |
| **SL-D2** | Item Deletion Confirmation | Require a destructive confirmation dialog (`ConfirmDialog`) before deleting an individual shopping list item, followed by soft deletion, a 6-second Undo toast, and 30-day Recently Deleted recovery. |
| **SL-D3** | Backup, Restore & Recovery | Include `shoppingLists` and `shoppingListItems` in manual JSON Backup & Restore, preserve backward-compatible import of legacy `v1` backups, and integrate fully with 30-day Recently Deleted and Reset All Data. |
| **SL-D4** | Item Quantity Field | Optional free-text field with a maximum length of 60 characters; blank values are permitted and stored as `null`. |
| **SL-D5** | Rename List Form | Reuse the same form dialog as Create List, allowing both required list name (max 100 chars) and optional description (max 300 chars) to be edited. |
| **SL-D6** | Overview Sorting & Subtitle Preview | Sort active lists by `updatedAt` descending. Card subtitle shows the optional description when present; otherwise shows active item names in original `position` order joined by `", "`; empty lists display `No items yet`. Subtitle strictly remains one line and truncates with ellipsis. Any item add, edit, delete, purchase, or unpurchase mutation updates the parent list's `updatedAt`. |
| **SL-D7** | Duplicate Names | Duplicate shopping list names and duplicate item names are permitted. |
| **SL-D8** | List Management Actions | Rename and Delete are available exclusively through the three-dot menu on overview cards. The list details page (`/shopping-list/:listId`) must not duplicate Rename or Delete list actions. |
| **SL-D9** | Maximum Active Lists | Enforce a maximum of 6 active shopping lists per user (`MAX_ACTIVE_SHOPPING_LISTS = 6`). Deleted lists do not count; deleting frees a slot immediately. Enforce atomically in repository/database transactions across creation, Recently Deleted restoration, and JSON backup import/merge — not only in the UI. |

---

## Strict V1.0 Independence Guardrails (Locked)

- No recipe-to-shopping-list integration.
- No Meal Planner integration.
- No automatic ingredient aggregation.
- No pantry integration.
- No grocery-store or external shopping integration.
- No automatic list population from other modules.
- No runtime AI/ML/LLM, backend, accounts, or cloud synchronization.
