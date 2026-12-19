# Cooking Buddy — My Recipes V1.0: Blueprint Amendment Proposal (Unit 1)

**Status:** PROPOSAL ONLY — Awaiting Explicit Product Owner Approval  
**Target Document (Unmodified):** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`  
**Safeguard:** The authoritative Master Blueprint has NOT been modified during Unit 1. This proposal documents the exact controlled amendments required if the Product Owner formally approves promoting **My Recipes** into V1.0.

---

## 1. Why a Controlled Blueprint Amendment Is Required

The authoritative Master Blueprint currently explicitly prohibits a custom recipe editor in V1.0:
- **§2.1 Explicit V1.0 Non-Goals:** *"No public reviews, public ratings, social features or custom recipe editor."*
- **§5.5 My Cookbook:** *"Original recipes immutable; no custom recipe editor V1."*
- **§18 Deferred Scope and Explicit Guardrails:** *"Custom recipe editor | Not V1."*

To introduce **My Recipes** cleanly without violating document authority or undermining curated catalogue immutability, the sections below must be amended while explicitly preserving every unrelated V1.0 decision.

---

## 2. Exact Sections Requiring Amendment

### Amendment 1 — §2 Scope and Version Strategy
- **Current:** *"Responsive web app; Explore/Search; What Can I Cook?; Recipe Details; Cooking Studio; My Cookbook; Meal Planner; independent Shopping List; Settings; local IndexedDB; manual JSON backup/restore."*
- **Proposed:** Clarify that My Cookbook includes independent user-created personal recipes (**My Recipes**) stored strictly in local IndexedDB, never mixed into Explore, Search, or What Can I Cook?.

### Amendment 2 — §2.1 Explicit V1.0 Non-Goals
- **Current:** *"No public reviews, public ratings, social features or custom recipe editor."*
- **Proposed:** *"No public reviews, public ratings, social features, curated-catalogue recipe editing, or community recipe publishing (independent local-only personal recipes are permitted exclusively inside My Cookbook → My Recipes)."*

### Amendment 3 — §3 Information Architecture
- **Current (`My Cookbook` row):** *"Favourites, collections, notes, ratings and cooking history."*
- **Proposed (`My Cookbook` row):** *"My Recipes (independent personal recipes), favourites, collections, notes, ratings and cooking history (plus dedicated personal recipe detail/editor routes under `/cookbook/my-recipes/*`)."*

### Amendment 4 — §5.5 My Cookbook
- **Current:** *"Original recipes immutable; no custom recipe editor V1."*
- **Proposed:** Preserve *"Original curated catalogue recipes remain strictly immutable."* Add **My Recipes** subsection specifying:
  - Dedicated `My Recipes` section inside My Cookbook clearly distinguished from saved curated recipes.
  - Users create personal recipes with required name, optional description, ingredients (names & quantities), ordered cooking instructions/steps, prep time, cook time, and servings.
  - Strictly independent from curated catalogue: never appears in Explore, Search, What Can I Cook?, or curated recommendations; never modifies source CSV or processed chunks.
  - Displays the unobtrusive user-facing clarification near creation: *"Your personal recipe stays in My Recipes. It won't appear in Explore, search results, or Cooking Buddy's recipe recommendations."*
  - Full Cooking Studio execution and normal Cooking History recording.
  - *(Finalized behavior for editing, deletion, images, reordering, duplication, scaling, and personal notes/ratings to be filled in after Product Owner resolves MR-D1 through MR-D11.)*

### Amendment 5 — §8 Cooking Studio
- **Addition:** Clarify that Cooking Studio accepts both curated catalogue recipes (`cb-in-*`) and personal recipes (`myrec_*`) via immutable start-time `CookingSessionRecipeSnapshot` records, providing the identical step-by-step workspace, manual step-linked timers, autosave, pause/resume, cross-tab ownership, and completion history. Free-text custom ingredients display honest incomplete-allergen disclosure without guaranteeing allergy safety.

### Amendment 6 — §9 Cookbook and Meal Planner
- **Addition:** Specify that Cooking History resolves both curated (`cb-in-*`) and personal (`myrec_*`) recipe cooks, displays a clear `"My Recipe"` distinction, preserves historical recipe name and session data if a personal recipe is edited or deleted (`"My Recipe (Deleted)"`), and automatically reconnects if restored from Recently Deleted.

### Amendment 7 — §11 Database Schema (18 Tables → 19 Tables)
- **Current:** *"11. Database Schema — 18 Tables"* (Dexie v2).
- **Proposed:** *"11. Database Schema — 19 Tables"* (Dexie v3, preserving v1 and v2 migrations).
- Add **19. `personalRecipes`**:
  - Fields: `recipe_id` (`recipeId`) PK (`myrec_*`); `name`; `description?`; `prep_time_mins`; `cook_time_mins`; `servings`; `ingredients[]`; `steps[]`; `created_at`; `updated_at`; `deleted_at`; `revision`.
  - Rules: Strictly disjoint `myrec_*` ID namespace; stored locally in IndexedDB only; independent of curated catalogue and `customMeals`; included in JSON backup/restore (with `v1`/`v2` backward-compatible import), 30-day Recently Deleted, and Reset All Data.

### Amendment 8 — §12 & §12.1 Relationships, Indexes and Integrity
- Add relationship: `personalRecipes → cookingSessions / cookingHistory` (one-to-many via stable disjoint `myrec_*` `recipeId`; historical records preserved independently of personal recipe edits/deletions).
- Add index entry: `personalRecipes`: `PK recipe_id; name; deleted_at; updated_at`.
- Add §12.1 rule: Personal recipe IDs use the `myrec_*` prefix disjoint from curated `cb-in-*` IDs; duplicate personal recipe names allowed.

### Amendment 9 — §13.2 Deletion and Restoration Rules
- Add row **Delete personal recipe**:
  - *"Confirm via dialog; soft-delete `personalRecipes` record into 30-day Recently Deleted with 6-second Undo toast. Preserve all existing `cookingHistory`, completed `cookingSessions`, and `sessionNotes` untouched (displaying historical snapshot title if deleted; reconnecting live link if restored). Active in-progress sessions retain their immutable start-time snapshot."*

### Amendment 10 — §15 Testing, Quality and Performance & §18 Deferred Scope
- **§15:** Add `My Recipes` end-to-end Playwright coverage (creation, Cooking Studio execution, Cooking History preservation on edit/delete, strict discovery exclusion, backup/restore).
- **§18:** Revise `"Custom recipe editor | Not V1."` to `"Curated recipe editing & community/cloud recipe publishing | Not V1 (local-only personal recipes permitted in My Cookbook → My Recipes)."`.

---

## 3. Explicitly Preserved Existing Blueprint Requirements

The following remain **100% unchanged and locked**:
- Curated catalogue immutability (`IndianFoodDatasetCSV.csv`, 11 processed recipe chunks, `manifest.json`, reference data).
- Zero personal recipes in Explore, Search, ingredient discovery, What Can I Cook?, or curated recommendations.
- Zero nutrition section, zero equipment/utensil tracking, light mode only.
- Zero backend services, accounts, cloud synchronization, public reviews/ratings, or runtime AI/ML/LLM.
- Meal Planner independence (`customMeals` remains separate; Shopping List remains standalone).
- Existing five primary navigation destinations (`Explore`, `What Can I Cook?`, `Meal Planner`, `My Cookbook`, `Shopping List`).
