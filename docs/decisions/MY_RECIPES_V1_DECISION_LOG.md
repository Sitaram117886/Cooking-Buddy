# Cooking Buddy — My Recipes V1.0 Decision Log

**Status:** Approved by Product Owner (Finalized Decisions MR-D1 through MR-D11)  
**Authoritative Specification:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (amended under Unit 2 authorization)

---

## Finalized Decisions

| ID | Topic | Approved Decision |
|---|---|---|
| **MR-D1** | Edit & Delete | Full create, edit, and soft-delete support, destructive confirmation dialog (`ConfirmDialog`), 6-second Undo toast, and 30-day Recently Deleted recovery. |
| **MR-D2** | Cooking History Name & Deletion Behaviour | Cooking History displays the current personal recipe name with the immediately previous name shown subtly in brackets (`previousName`). Only the most recent previous name is retained. Deleted personal recipes preserve their last known name and display a `My Recipe (Deleted)` badge without losing history or session notes; restoring reconnects automatically. |
| **MR-D3** | Personal Recipe Images | No personal recipe images in V1. |
| **MR-D4** | Ingredient & Step Editing & Reordering | Both ingredients and ordered instructions support adding, editing, removing, and accessible Move Up / Move Down reordering. |
| **MR-D5** | Recipe Duplication | No recipe duplication in V1. |
| **MR-D6** | Quantities & Servings Scaling | Free-text ingredient quantities (optional, max 60 chars). No automatic quantity scaling. Clearly communicate this limitation whenever servings are adjusted in Cooking Studio. |
| **MR-D7** | Cookbook & Meal Planner Boundaries | Personal recipes do not integrate with Collections, Favourites, recipe-wide Notes, recipe-wide Ratings, or Meal Planner. Cooking Studio per-session ratings and session notes remain fully supported. |
| **MR-D8** | Cooking History Badges & Backup/Restore | Display `My Recipe` / `My Recipe (Deleted)` badges in Cooking History and include `personalRecipes` in JSON backup/restore (`schemaVersion: 3`), preserving backward-compatible import of `v1` and `v2` backups. |
| **MR-D9** | My Cookbook Tab Placement | `My Recipes` is the second My Cookbook tab (`Collections`, `My Recipes`, `Favourites`, `Notes`, `Ratings`, `History`). `Collections` remains the default tab. |
| **MR-D10** | Limits & Storage Resilience | No artificial active recipe-count cap. Enforce per-recipe Zod validation bounds and handle `StorageQuotaError` safely without silently discarding user input or existing records. |
| **MR-D11** | Dedicated Full-Page Routes | Dedicated full-page list (`/cookbook?tab=my-recipes`), create (`/cookbook/my-recipes/new`), details (`/cookbook/my-recipes/:recipeId`), and edit (`/cookbook/my-recipes/:recipeId/edit`) routes, with `UnsavedChangesDialog` protection. |

---

## Strict V1.0 Independence Guardrails (Locked)

- Curated recipe catalogue (`IndianFoodDatasetCSV.csv`, 11 recipe chunks, `manifest.json`, reference data) remains strictly immutable.
- Personal recipes use disjoint `myrec_*` IDs and are stored exclusively in the local `personalRecipes` IndexedDB table (`Dexie v3`, 19 tables total).
- Personal recipes never appear in Explore, Search, ingredient-based discovery, What Can I Cook?, or curated recommendations.
- Zero backend services, accounts, cloud sync, runtime AI/ML/LLM, or new external dependencies.
