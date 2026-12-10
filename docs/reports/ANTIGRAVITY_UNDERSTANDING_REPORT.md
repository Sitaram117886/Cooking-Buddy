# Cooking Buddy V1.0 — Project Understanding Report

**Document Purpose:** Phase 1 specification understanding report (analysis only; no implementation started).  
**Authoritative Source Verified:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (Version 1.0, Phase 0 Approved, December 2026), cross-checked against `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.txt`, `README.md`, and `AGENTS.md`.  
**Verification Method & Parity:** All 19 sections and Appendices A–B of the authoritative DOCX were extracted directly from `word/document.xml` (plus `word/header1.xml` and `word/footer1.xml`) and compared against the TXT reading aid. Body text is 100% identical (48,974 normalized characters; zero word discrepancies). The DOCX additionally contains running headers/footers and visual table/heading formatting.

---

## Decision Classification Legend

The blueprint defines five decision classifications (*How to Read This Blueprint*):

- **LOCKED / APPROVED:** Phase 0 approved requirement; preserve unless formally revised by the product owner.
- **IMPLEMENTATION GUIDANCE:** Recommended engineering approach; may be refined without altering approved product behaviour.
- **DEFERRED:** Explicitly outside V1.0; must not be implemented as active V1 functionality.
- **VERIFY:** Browser, platform, or dataset behaviour requiring empirical testing before finalization.
- **OPEN DETAIL:** Unsettled requirement or design detail; must be verified or clarified with the product owner, never guessed.

*(Observation: While the blueprint defines these five labels upfront, it does not tag individual paragraphs with inline uppercase badges; classifications below reflect the blueprint's explicit headings and phrasing.)*

---

## 1. Product Understanding (§1)

- **Identity & Tagline (LOCKED / APPROVED):** *Cooking Buddy* — “Your friendly companion in the kitchen.” (§1.1)
- **Vision (LOCKED / APPROVED):** A friendly, intelligent cooking platform that helps people discover recipes, make the most of available ingredients, prepare meals, and cook confidently through clear, practical guidance (§1.1).
- **Audience (LOCKED / APPROVED):** Students, bachelors, beginners, everyday home cooks, families, and experienced home cooks. **Indian-first** while supporting international recipes (§1.2).
- **Core Principles (LOCKED / APPROVED, §1.3):**
  - Recipe discovery and complete cooking guidance carry equal importance.
  - Friendly, practical, approachable, dependable user experience.
  - Never invent recipe facts, quantities, timings, substitutions, ratings, popularity, or allergen assurances.
  - Keep the user in control during cooking: tasks may be skipped after a warning; the app must never force a strict sequence.
  - Preserve personal data if catalogue recipes change or become unavailable.
  - V1.0 is strictly deterministic and rule-based with zero AI/ML dependency.
  - Accessibility, responsiveness, privacy, and recovery are built-in baseline qualities.

---

## 2. V1.0 Scope, Deferred Features & Non-Goals (§2, §5, §18)

| Category | Status | Approved Details |
| :--- | :--- | :--- |
| **V1.0 Active Features** | LOCKED / APPROVED | Responsive web app (light mode only); Explore & Search (§5.1–5.2); What Can I Cook? (§5.3); Recipe Details (§5.4); Cooking Studio (§8); My Cookbook (§5.5, §9); Meal Planner (§5.6, §9); Settings with 5 subpages (§3); local IndexedDB storage (§11); manual JSON backup/restore (§14.1–14.2); 30-day Recently Deleted (§13.2). |
| **Shopping List** | LOCKED / APPROVED (Placeholder Only) | Visible in primary navigation as a **Coming Soon** page only (§2, §3, §5.7). No list creation, aggregation, pantry tie-in, or recipe-to-list actions. |
| **V1.5 Scope** | DEFERRED | PWA capabilities. Full offline reopening is not guaranteed in V1.0 (§2, §8.4, §18). |
| **V2 Scope** | DEFERRED | AI/ML capabilities/assistant, image ingredient recognition (V2 candidate), Pantry Management, functional Smart Shopping List, and advanced intelligent features (§2, §18). |
| **Explicit V1.0 Non-Goals** | DEFERRED / EXCLUDED | No AI/LLM/ML inference, external AI APIs, or chatbots (Claude Code is a dev tool only, §2.1, §16.3); no mandatory accounts, auth, backend DB, or cloud/cross-device sync; no public reviews/ratings/social features; no custom recipe editor; no equipment/utensil tracking, schema, checklist, or UI; no nutrition section in Recipe Details; no dark mode; no meal-plan-to-shopping-list integration; no external transmission of personal data during normal V1.0 operation (§2.1, §18). |

---

## 3. Information Architecture (§3)

- **Primary Navigation (5 destinations, LOCKED / APPROVED):**
  1. **Explore** — Default landing page and recipe discovery (no separate Home tab).
  2. **What Can I Cook?** — Ingredient-based recipe discovery.
  3. **Meal Planner** — Fixed 7-day planner with 4 meal slots per day.
  4. **My Cookbook** — Favourites, collections, notes, ratings, and cooking history.
  5. **Shopping List** — Coming Soon page only.
- **Navigation Shell & Settings:** Desktop uses horizontal top navigation; mobile uses fixed bottom navigation. A top-right profile icon opens **Settings**, which contains five subpages: *Cooking Preferences*, *Allergies & Ingredients to Avoid*, *Notifications & Timers*, *Data Management & Backup*, and *About App* (including Privacy Policy, §14.1). Each subpage provides a back action and per-setting save behaviour (§3).
- **Screen Relationships:** Explore, Search, What Can I Cook?, Cookbook, and Meal Planner link into **Recipe Details** (§5.4), which launches **Cooking Studio** via *Start Cooking* and exposes personal notes, servings scaling, ingredient analysis, and allergy warnings.

---

## 4. Global UX & Design Direction (§4, §15.5)

- **Visual Direction (LOCKED / APPROVED, §4.1):** Warm editorial food-brand aesthetic in light mode only (§2.1). Cream/ivory background gradients, golden-yellow hero/highlight gradients (yellow must not dominate; prefer gradients over flat blocks), soft beige card gradients, terracotta accents, deep-brown typography, natural-green accents; soft rounded corners, subtle shadows/borders, organic transitions; realistic natural-light food photography and occasional illustrations.
- **Typography & Tokens (OPEN DETAIL / IMPLEMENTATION GUIDANCE, §4.1, §19.1):** Elegant serif headings + clean sans-serif body (Playfair Display + Inter proposed, not locked). Tokens guidance: spacing 4–64 px, radii 8–24 px, 4:3 recipe card images, flexible/16:9 hero, square collection images. Exact hex codes and font families are not locked.
- **Responsive Breakpoints (LOCKED / APPROVED, §4.1):** Mobile `< 640 px`, Tablet `640–1023 px`, Laptop `1024–1439 px`, Desktop `≥ 1440 px`. Shared content max-width `1280 px`; suggested margins (`16/24/32 px`, IMPLEMENTATION GUIDANCE). Desktop-first overall, with **Cooking Studio receiving mobile-first attention** (§4.1).
- **Core Components (§4.1):** Recipe cards (Standard/Compact), Buttons (Large/Medium/Small), Search (Global/Compact), Ingredient chips (text-first with quantity/state), responsive Modals/Side Panels/Bottom Sheets, Desktop top / Mobile bottom navigation, consistent Forms, Lucide-like outline icons.
- **Shared States, Feedback & Accessibility (§4.2, §15.5):** Skeleton loaders, contextual empty states, friendly errors with retry and preserved input, Not Found, offline indicator, unsaved-change warnings. Dialog semantics: red destructive, yellow caution/edit, green positive, neutral cancel; **full data reset requires two confirmations**. Bottom-positioned stackable toasts with Undo for eligible actions. **WCAG 2.2 AA** is a release requirement: keyboard navigation, visible focus, screen-reader labels, contrast, non-colour-only cues, touch-friendly targets, and reduced-motion support (§4.2, §15.5).

---

## 5. Recipe Catalogue & Data Processing (§5.1–5.2, §6)

- **Source Dataset (VERIFY, §6.1, §19.1):** User-provided `IndianFoodDatasetCSV.csv` (reported CC0 1.0 public domain; retain attribution). Initial inspection reported **6,871 records** and **15 columns** (`Srno`, `RecipeName`, `TranslatedRecipeName`, `Ingredients`, `TranslatedIngredients`, `PrepTimeInMins`, `CookTimeInMins`, `TotalTimeInMins`, `Servings`, `Cuisine`, `Course`, `Diet`, `Instructions`, `TranslatedInstructions`, `URL`), zero exact duplicate names/URLs, 6 missing ingredient cells, and anomalies requiring validation (prep up to 2,880 min, cook up to 900 min, servings up to 1,000). Re-validation against the actual CSV is mandatory before catalogue generation.
- **Qualification & Curation (LOCKED / APPROVED, §6.2):** Curate up to **3,000** quality-approved recipes (launch fewer rather than lowering standards). Classify as `Approved`, `Needs Review`, or `Rejected`. Required fields: name, identifiable ingredients, instructions, cuisine, course, diet, valid prep/cook/total times, and valid servings. Missing source quantities or step durations must be marked explicitly—never invented. Description is optional; missing images use a Cooking Buddy placeholder (no stock, third-party, or AI-generated images in V1.0, §6.4).
- **Taxonomies & Derived Labels (§5.1, §6.3):**
  - *Cuisine:* Group all 82 distinct source values into `Indian`, `Continental`, and `Other` after inspecting every value; preserve original values.
  - *Course & Diet:* Keep strictly separate and preserve raw source values (e.g., source CSV has diet-like Course values and spellings like `Non Vegeterian`). Dietary filtering/classification is **DEFERRED** pending validation (§5.2, §19.1).
  - *Difficulty (LOCKED / APPROVED):* Derived from total time — `< 20 min` = Easy; `20–45 min` inclusive = Medium; `> 45 min` = Hard.
  - *Explore Sections (§5.1):* Ordered (1) Hero + Search, (2) Browse by Cuisine, (3) Featured Collections (hybrid manual + rule-based, vertical grid, typically 4–6 cards with photo/title/description/verified count), (4) Quick & Easy (`< 15`, `15–30`, `30–45 min`). Popular Recipes and Regional/Seasonal sections were explicitly removed due to lack of reliable data.
  - *Search (§5.2):* Searches recipe names, ingredients, and cuisine with live grouped suggestions, aliases, Hindi/English terms, and fuzzy spelling. Multi-select filters use **OR within category, AND across categories**. Sort options: *Most Relevant*, *Quickest to Cook*, *Highest Rated* (**OPEN DETAIL**: only if a reliable basis exists), and *A–Z* (no Popular or Newest).
- **Three Data Layers (§6.4):**
  1. **Source:** Immutable original CSV values and provenance.
  2. **Cooking Buddy Extensions:** Normalized ingredients, classifications, allergen mappings, approved substitutions, structured steps/tasks.
  3. **Personal Data:** User-created local IndexedDB records linked via stable `recipe_id`.
- **Pipeline & Output Structure (IMPLEMENTATION GUIDANCE, §6.4, §10.2):** Python + Pandas scripts under `scripts/recipe-processing/` (`clean_data.py`, `validate_data.py`, `structure_recipes.py`, `generate_catalogue.py`) producing quality reports and versioned JSON under `recipe-data/` (`manifest.json`, chunked `recipes/recipes-001.json`, ingredients, allergens, metadata).

---

## 6. Ingredient Intelligence (§5.3, §6.4, §7)

- **Central Dictionary & Identity (LOCKED / APPROVED, §6.4, §7.1):** Each dictionary entry has a stable ID, canonical name, aliases, language, and category. Supports English/Hindi/regional aliases, synonyms, singular/plural, fuzzy spelling, and duplicate detection (e.g., *Aloo/Potato*, *Dhaniya/Coriander*, *Shimla mirch/Capsicum*, *Baingan/Eggplant*, *Bhindi/Okra*, *Dahi/Curd/Yogurt*). Synonym normalization **must never merge distinct culinary identities** (e.g., coriander leaves vs. seeds, fresh ginger vs. ginger powder, green chilli vs. red chilli). Unknown manual entries remain selected and are never silently replaced.
- **Ingredient Metadata & Matching Modes (§5.3, §6.4, §7.2):** Recipe ingredients store `ingredient_id`, `original_text`, `display_name`, `normalized_name`, numeric quantity (if known), unit, `quantity_type` (`exact`, `approximate`, `range`, `to taste`, `as required`, `unspecified`, `unknown`), and prep note. `Essential / Optional / Substitutable` is per recipe-ingredient relationship.
  - **Quick Mode (default):** Presence-only matching; ignores quantities.
  - **Detailed Mode:** Optional quantity/unit comparison identifying shortages where conversion is reliable; displays **“Unable to verify quantity”** when units cannot be reliably converted. Never invent conversions. Switching modes preserves selections and quantities.
  - **Never assume staples** (salt, oil, spices) are available unless explicitly selected (§5.3).
- **Scaling (§7.2):** Exact quantities scale mathematically; approximate quantities scale while retaining approximate status; ranges scale both bounds; non-linear ingredients (salt/spices) retain recipe-specific guidance; `to taste` / `as required` / `unspecified` do not scale. Original quantities remain preserved; Recipe Details and Cooking Studio stay synchronized without changing global default servings.
- **Classification & Substitutions (LOCKED / APPROVED, §5.3, §7.3):**
  - *Ready to Cook:* 0 essential ingredients missing/short.
  - *Almost Ready:* 1–3 essential ingredients missing/short.
  - *Explore More:* 4+ essential ingredients missing/short.
  - Each recipe appears in **at most one group** with priority `Ready > Almost > Explore`. Optional/garnish ingredients are excluded from counts. Empty groups hide; groups collapse with *See All*. Ingredient states: `Available`, `Missing`, `Substituted`, `Partial`.
  - **Only approved recipe-specific substitutes** count as covered (with ratio, notes, approval status, §6.4, §7.3).

---

## 7. Cooking Studio (§8, §13.3)

- **Task Model & DAG (LOCKED / APPROVED, §8.1):** Dynamic task-based workspace where **Recipe Steps** (instructions) are distinct from **Cooking Tasks** (executable nodes in a dependency DAG). Four task states: `Ready` (prerequisites completed or skipped), `Waiting` (incomplete prerequisite), `Completed`, and `Skipped` (distinct from Completed). All tasks remain visible; tapping Waiting explains prerequisites. Selecting a task promotes it to main focus while active prior tasks move to a compact parallel area with preserved timers/progress. *Previous Task* reviews completed tasks; *Next Available Task* follows dependencies.
- **Complete, Skip & Undo (§8.2):** Completing a task stops its timer, recalculates dependencies, unlocks ready tasks, and offers Undo. Exact skip warning text (LOCKED): *“Are you sure you want to skip this task? This step might be needed for the recipe.”* Confirming marks it `Skipped` and unlocks dependent tasks. Undoing completion or skip reverts dependents to `Waiting` **only if no dependent task has started**; otherwise warn and never silently erase progress.
- **Timers (§8.3):** Strictly task-linked (no standalone timers in V1.0). Controls: start, pause, resume, restart, adjust, dismiss, snooze 1 min, view task. Independent lifecycles (pausing one does not pause others unless *Pause Session* is triggered). Completion triggers sound (Classic Bell default, adjustable volume) and visual alerts repeating until acknowledged; simultaneous completions get independent alerts. Timer expiry **never auto-completes a task**. Compact top-corner global timer overview lists active timers and navigates to tasks.
- **Session Controls, Persistence, Offline & Recovery (§8.4, §13.3):**
  - Controls: *Pause Session* (freezes all timers/workflow and saves exact remaining times), *Resume Session*, *Exit Cooking* (*Continue Cooking* or *Exit & Save*), and separate *Discard* with confirmation.
  - Persistent notice (LOCKED): *“Closing your browser or locking your phone will pause your cooking progress and timers. Resume when you're ready.”*
  - Frequent autosave + timestamp-based recovery (do not claim guaranteed browser lifecycle detection). Active sessions retain the **recipe version/snapshot** from session start, immune to later catalogue updates/removals (§13.3).
  - Active-session offline banner (LOCKED): *“You're offline — your cooking session is saved locally.”* Tasks, panels, timers, and IndexedDB writes continue during temporary disconnects; hides on reconnect.
  - Always-available Ingredient Panel (desktop side panel / mobile bottom sheet) showing scaled quantities, availability, and allergies; *View Recipe Steps* opens full instructions in-session. Request Screen Wake Lock where supported (release on close/end, reacquire on return; VERIFY platform limits).
- **Completion & History (§8.4, §13.1):** Progress displays `(Completed + Skipped) / total` while showing Completed and Skipped separately (Waiting/pending excluded). Active duration excludes pauses. User confirms completion before a single transaction creates **one** `cookingHistory` entry (with optional rating/notes) and subtle recipe-specific celebration (no points/leaderboards).

---

## 8. Personal Features: Cookbook & Meal Planner (§5.5–5.6, §9)

- **My Cookbook (LOCKED / APPROVED, §5.5, §9):**
  - Favourites, collection membership, personal notes, overall ratings, and cooking history are **mutually independent** (e.g., adding to a collection does not auto-favourite; deleting history preserves recipe and overall rating).
  - *Collections:* Create/rename/delete; duplicate names allowed; many-to-many with recipes (one active pair per collection); auto 2×2 cover collage from first 4 recipe images until replaced by a custom cover (`Blob`, §11.1); 3:1 horizontal cards (2 columns desktop, 1 mobile).
  - *Favourites & History:* Compact list rows (not tiles). History sorted newest first; each completed attempt is a separate row showing date, rating, servings, duration, notes, and original recipe link.
  - *Notes & Ratings:* Multiple plain-text recipe-wide `personalNotes` (separate from `sessionNotes`), accessible on Recipe Details and globally, preserved if recipe becomes unavailable. Private 1–5 overall `personalRatings` (one active per recipe, updateable), distinct from session-specific ratings in history. Official recipes are immutable.
- **Meal Planner (LOCKED / APPROVED, §5.6, §9):**
  - Fixed Monday–Sunday with four optional slots (*Breakfast*, *Lunch*, *Evening Snacks*, *Dinner*). **No calendar dates**, **no automatic weekly reset**, **no copy-between-days**, **no Shopping List integration**.
  - Opens auto-selecting the device's current local weekday without resetting saved data. Desktop top day selector; mobile horizontally scrollable day selector with stacked slots. Empty slot shows *“Nothing planned yet”* + *Add Meal*.
  - Supports multiple recipes per slot with independent servings (defaulting to global `default_servings`) and reusable **Custom Meals** (separate user-entered definitions; removing a planner entry does not delete the custom meal definition).
  - **Invariants:** Each `mealPlanEntries` record references **exactly one** of `recipe_id` OR `custom_meal_id` (never both or neither). Duplicate official recipes in the same `day + meal_slot` are prevented (allowed in other days/slots). Duplicate restriction for custom meals is an **OPEN DETAIL**—do not invent. Clearing planner requires confirmation and soft-deletes active entries for 30 days while retaining custom meal definitions and weekday structure.

---

## 9. Technical Architecture (§10, §16.3)

- **Approved Stack (LOCKED / APPROVED, §10):** React + TypeScript (strict mode, §14.4), Vite, Tailwind CSS, React Router, IndexedDB + Dexie.js, React Hook Form + Zod, Lucide React, Sonner (toasts; timer alerts custom), Vitest, React Testing Library, Playwright, ESLint + Prettier, Python + Pandas (offline catalogue pipeline), Netlify (hosting), GitHub (version control).
- **State Management (IMPLEMENTATION GUIDANCE, §10):** Start with React `useState` + Context; introduce Zustand only if genuinely needed.
- **Architectural Principles (IMPLEMENTATION GUIDANCE, §10.1):** Feature-based modular boundaries separating presentation, deterministic pure business logic (matching, scaling, allergies, task DAG), and data access via repositories/services as the IndexedDB boundary. Use Dexie migrations for schema evolution, route lazy-loading/code-splitting, lazy images, and debounced search; virtualize/memoize only when profiling justifies it.
- **Proposed Folder Structure (IMPLEMENTATION GUIDANCE, §10.2):** `public/`, `recipe-data/`, `scripts/recipe-processing/`, `src/{app,features,components,database,services,hooks,context,utils,types,constants,styles}`, and `tests/{integration,e2e}`.
- **Boundaries (LOCKED / APPROVED):** Zero runtime AI/backend/cloud APIs (§2.1); Claude Code is strictly a development aid outside app runtime (§16.3).

---

## 10. Database Schema — 16 Tables, Indexes & Integrity (§11–12)

All 16 normalized IndexedDB/Dexie tables verified against §11 and §12:

| # | Table | Key / Core Fields | Important Indexes (§12) | Primary Integrity / Uniqueness Rules (§11–12.1) |
| :-: | :--- | :--- | :--- | :--- |
| 1 | `favourites` | `recipe_id` (PK), `created_at`, `updated_at`, `deleted_at` | `recipe_id`, `deleted_at` | 0/1 active record per recipe; re-favouriting before expiry restores existing record. |
| 2 | `collections` | `collection_id` (PK), `name`, `description?`, `cover_type`, `custom_cover` (`Blob?`), timestamps, `deleted_at` | `collection_id`, `name`, `deleted_at`, `updated_at` | Duplicate names allowed; recipe count derived; cover stored as `Blob`, not Base64. |
| 3 | `collectionRecipes` | `id` (PK), `collection_id`, `recipe_id`, `added_at`, `deleted_at` | `id`, `[collection_id+recipe_id]`, `collection_id`, `recipe_id`, `deleted_at` | Many-to-many; one active `(collection_id, recipe_id)` pair; historical deleted rows allowed. |
| 4 | `personalNotes` | `note_id` (PK), `recipe_id`, `content`, timestamps, `deleted_at` | `note_id`, `recipe_id`, `updated_at`, `deleted_at` | Multiple plain-text recipe-wide notes; separate from `sessionNotes`. |
| 5 | `personalRatings` | `rating_id` (PK), `recipe_id`, `rating` (1–5), timestamps, `deleted_at` | `rating_id`, `recipe_id`, `deleted_at` | 0/1 active overall rating per recipe; updates mutate existing active record. |
| 6 | `cookingSessions` | `session_id` (PK), `recipe_id`, `status`, `servings`, timestamps, `active_duration_seconds`, `task_states`, `timer_states`, `current_task_id`, `session_data_version` | `session_id`, `recipe_id`, `status`, `last_updated_at` | 1 active session per recipe; multiple paused/completed allowed; versioned JSON state. *(See §17 Discrepancies re: `deleted_at` & snapshot fields.)* |
| 7 | `cookingHistory` | `history_id` (PK), `session_id`, `recipe_id`, `completed_at`, `servings`, `active_duration_seconds`, `personal_rating?`, timestamps, `deleted_at` | `history_id`, `recipe_id`, `session_id`, `completed_at`, `deleted_at` | Exactly 1 entry per confirmed completed session; attempts remain separate. |
| 8 | `sessionNotes` | `note_id` (PK), `session_id`, `history_id?`, `content`, timestamps, `deleted_at` | `note_id`, `session_id`, `history_id`, `deleted_at` | Multiple plain-text notes per cooking attempt; optional `history_id` link. |
| 9 | `mealPlanEntries` | `entry_id` (PK), `day`, `meal_slot`, `recipe_id?`, `custom_meal_id?`, `servings?`, `position`, timestamps, `deleted_at` | `entry_id`, `[day+meal_slot]`, `recipe_id`, `custom_meal_id`, `position`, `deleted_at` | XOR target (`recipe_id` OR `custom_meal_id`); no duplicate official recipe per `day+slot`. |
| 10 | `customMeals` | `custom_meal_id` (PK), `name`, `description?`, timestamps, `deleted_at` | `custom_meal_id`, `name`, `deleted_at` | Reusable custom meal definitions independent of official catalogue and planner entries. |
| 11 | `preferences` | `preference_id` (PK), `preferred_cuisines[]`, `spice_level`, `default_servings`, `measurement_system`, `preferred_difficulty`, `cooking_time_preference`, timestamps | `preference_id` | Application-enforced global singleton. |
| 12 | `allergyPreferences` | `allergy_id` (PK), `allergen_id`, `severity?`, `notes?`, timestamps, `deleted_at` | `allergy_id`, `allergen_id`, `deleted_at` | Multiple entries referencing central allergen catalogue; `severity` optional. |
| 13 | `notificationSettings` | Timer sound/visual, sound choice, volume, repeat-until-acknowledged, snooze duration, meal reminder, browser permission status | PK only | Application-enforced global singleton; exact keys/types are an **OPEN DETAIL** (§19.1). |
| 14 | `recentlyDeleted` | `deleted_record_id` (PK), `original_table`, `original_record_id`, `record_snapshot`, `deleted_at`, `expires_at` | `deleted_record_id`, `original_record_id`, `expires_at`, `original_table` | Stores snapshots and origin metadata for 30-day recovery and batched expiry cleanup. |
| 15 | `backupMetadata` | `backup_id` (PK), `file_name`, `created_at`, `schema_version`, `app_version`, `record_counts`, `backup_size_bytes` | `backup_id`, `created_at` | Tracks export metadata only; never stores backup file bytes. |
| 16 | `databaseMetadata` | `key` (PK), `value` (JSON/any), `updated_at` | `key` | Internal schema version, migrations, setup status, last export, initialization state. |

**Integrity Enforcement (§12–12.1):** IndexedDB enforces neither relational foreign keys nor partial unique indexes. All relational integrity and conditional uniqueness checks must execute atomically inside Dexie transactions through application repositories/services.

---

## 11. Reliability, Concurrency, Security & Privacy (§13–14)

- **Transaction Rules (LOCKED / APPROVED, §13.1):** Session completion atomically updates status/timestamps/duration and creates one `cookingHistory` row; parent/dependent soft-deletes and restorations execute in one transaction; Meal Planner duplicate checks, edits, and reorders execute transactionally; UI reflects success only after DB confirmation; autosave failures roll back, retain latest in-memory state, warn, and retry; Recently Deleted cleanup batches via `expires_at` index and retries on next launch.
- **Deletion & 30-Day Recovery (§13.2):**
  - *Delete collection:* soft-deletes collection + `collectionRecipes` (restored together); recipes/other personal data untouched.
  - *Remove recipe from collection:* soft-deletes relationship only.
  - *Delete custom meal:* warns if scheduled; soft-deletes custom meal + planner entries (restored together).
  - *Catalogue recipe removed:* preserves all personal references; displays *Recipe Unavailable*; reconnects automatically if same stable `recipe_id` returns.
  - *Delete unfinished/abandoned session:* soft-deletes session + `sessionNotes` together; completed history untouched.
  - *Delete history entry:* soft-deletes history + linked `sessionNotes`; session and recipe-wide notes/ratings remain.
  - *30-day expiry:* permanently deletes expired records and eligible dependents. Full reset requires two confirmations with no ordinary undo guarantee.
- **Backup & Restore Safety (§13.1, §13.5, §14.1–14.2):** Manual JSON export/import only (disclose that exports are unencrypted by default; no custom encryption without justified design). Validate file type, structure, schema version, and Zod types; reject malformed/oversized/unsupported files; never execute imported content. Preview Merge vs. Replace (warn before Replace). Import uses **validate → stage → verify → commit** so interruptions preserve the original database (**OPEN DETAIL** for large-import IndexedDB transaction lifetimes, §19.1).
- **Cross-Tab Concurrency & Failure Recovery (§13.4–13.5):** Detect cross-tab mutations, notify stale tabs, check record versions before write to prevent silent overwrites, and restrict each Cooking Studio session to **one active controlling tab** (**OPEN DETAIL / VERIFY** exact lock/lease mechanism). Failure matrix (§13.5) also mandates: browser crash restores last autosave paused; quota-full stops failed write, warns, never auto-deletes, and requests persistent storage; corrupted records are isolated and preserved without guessed replacements; restarts/clock changes restore paused with clock-safe elapsed time and never auto-complete.
- **Privacy, Permissions & Allergies (§14.1–14.4):** Strictly local storage; zero analytics, ad trackers, behavioural profiling, or external data transmission; Privacy Policy in *Settings → About App*. All inputs validated with Zod and sanitized (no user HTML/JS execution; notes are plain text). Never auto-prompt for notifications (explain and request only on explicit user action; respect denial with in-app visual alerts); **no camera, microphone, or location permissions in V1.0**. Allergy data stays local, displays prominent warnings across cards/details/Cooking Studio, explicitly distinguishes *confirmed conflict*, *incomplete information*, and *no listed conflict detected*, never guarantees safety (cross-contamination cannot be ruled out), keeps peanuts and tree nuts distinct (§6.4), and keeps allergies separate from dislikes (§14.3). Maintain dependency security via official registries, vulnerability audits, TypeScript strict mode, and zero committed secrets (§14.4).

---

## 12. Quality, Testing, Browser & Performance Requirements (§15)

- **Testing Strategy (§15.1–15.3):** Vitest (unit logic/edge cases), React Testing Library (user-facing component interactions, keyboard/a11y, states), Playwright (full E2E journeys, persistence across reloads, failure paths, mobile/desktop layouts), and Python + Pandas (catalogue pipeline validation). Prioritize meaningful business-critical tests over arbitrary 100% coverage; tests must not depend on external services. Cooking Studio reliability tests must use controlled clocks and simulated interruptions (crash, offline, snapshot isolation, exact-once history).
- **Browser Matrix (LOCKED / APPROVED, §15.4):** Current stable **Chrome** (primary), **Safari** (primary), **Brave** (explicitly required), **Edge**, and **Firefox** across all four responsive viewports (360–639 px, 640–1023 px, 1024–1439 px, 1440 px+). **VERIFY** browser-specific storage, notifications, timers, and Wake Lock limits.
- **Performance & Accessibility Targets (§15.5):** Engineering goals (not universal device guarantees): Lighthouse Performance `90+`, Accessibility `95+`, Best Practices `95+`, SEO `90+`; initial load `< 3 s` on typical broadband; local search `< 300 ms`; smooth interactions (~60 FPS); no noticeable scroll lag. **WCAG 2.2 AA** is a mandatory release requirement.

---

## 13. Development Roadmap & Milestones (§16)

All **10 stages** and **9 formal milestones** verified in exact sequence (§16, §16.2):

| Milestone | Stages | Stage Name & Scope | Milestone Deliverable |
| :--- | :---: | :--- | :--- |
| **M1 — Foundation** | 1 | **1 — Project Foundation:** React, TS, Vite, Tailwind, routing, structure, Git, design tokens, base components. | Running project, validated catalogue, and database. |
| *(M1 cont.)* | 2 | **2 — Catalogue & Database:** CSV processing, validation, JSON catalogue, IndexedDB/Dexie, migrations, repositories. | *(Included in M1)* |
| **M2 — Application Shell** | 3 | **3 — Shared UI & Shell:** Navigation, responsive layouts, reusable cards, search, dialogs, toasts, loading/error states. | Responsive layout and reusable component system. |
| **M3 — Discovery** | 4 | **4 — Explore & Search:** Homepage, cuisines, collections, quick recipes, suggestions, filters, sorting. | Functional Explore and Search. |
| **M4 — Ingredient Intelligence** | 5 | **5 — Ingredient Intelligence:** What Can I Cook?, dictionary, aliases, matching, quantities, substitutions, classifications. | Working ingredient-based discovery. |
| **M5 — Recipe Experience** | 6 | **6 — Recipe Details:** Recipe info, ingredient analysis, scaling, allergy info, instructions. | Complete Recipe Details. |
| **M6 — Cooking Experience** | 7 | **7 — Cooking Studio:** Task DAG, timers, sessions, autosave, recovery, active-session offline, history. | Cooking Studio with reliable timers/recovery. |
| **M7 — Personal Cookbook** | 8 | **8 — My Cookbook:** Favourites, collections, notes, ratings, history. | Favourites, collections, notes, ratings, history. |
| **M8 — Meal Planning** | 9 | **9 — Meal Planner & Settings:** 7-day planner, custom meals, preferences, allergies, notifications, backup/restore, Recently Deleted. | Functional planner and Settings. |
| **M9 — V1.0 Readiness** | 10 | **10 — Integration and Release Prep:** Full integration, tests, performance, accessibility, browser checks, responsive polish, prod readiness. | Integrated, tested, production-ready application. |

- **Dependencies & Workflow (§16.1, §16.3):** Shared infra/DB prep may precede feature UI where dependencies require it. Git branches: `main` (production), `develop` (integration), `feature/*` (features); milestone/release tags; no automatic pushes to `main`; no destructive Git operations without approval; maintain a development log; fix milestone-blocking defects before advancing; no arbitrary calendar deadlines.

---

## 14. V1.0 Release Criteria (§17)

All 14 release gates (LOCKED / APPROVED):
1. All 9 milestones completed.
2. All 5 primary navigation destinations behave as specified (including Shopping List Coming Soon).
3. Recipe catalogue validation passes.
4. Major user journeys pass Playwright E2E tests.
5. Cooking Studio timers, autosave, and recovery pass reliability tests.
6. IndexedDB persistence, backup, restore, and Recently Deleted work correctly.
7. Zero unresolved critical or high-severity defects.
8. Responsive design verified across all approved browsers, including Brave.
9. WCAG 2.2 AA evaluated and release-blocking accessibility issues resolved.
10. Performance targets evaluated and documented.
11. Production build passes automated checks.
12. Netlify deployment verified.
13. No V2-only functionality exposed as available.
14. Final E2E regression passes and the product owner explicitly approves release.

---

## 15. Implementation-Critical Constraints

Misinterpreting any of the following locked requirements risks product failure, safety issues, or data corruption:

1. **Zero Fabricated Recipe Facts or Unsupported Claims (§1.3, §5.1–5.2, §6.2–6.3, §7.2, §14.3):** Never invent missing quantities, step durations, unit conversions, popularity rankings, seasonal groups, public ratings, or allergen-free assurances. *Why it matters:* Fabricated culinary or safety claims break user trust and directly violate core safety/accuracy principles.
2. **Stable Recipe IDs & Personal Data Preservation (§1.3, §6.4, §11, §13.2–13.3):** Personal records link exclusively via stable `recipe_id`; catalogue updates or removals must never delete user data (show *Recipe Unavailable* and reconnect if restored) and never mutate active Cooking Studio snapshots. *Why it matters:* Re-generating the JSON catalogue with unstable IDs would orphan every user's favourites, notes, ratings, meal plans, and history.
3. **Ingredient Matching & Substitution Strictness (§5.3, §6.4, §7.1–7.3):** Never assume salt/oil/spices are available; never merge distinct ingredients (e.g., coriander leaves vs. seeds); never silently replace unknown manual entries; count only approved recipe-specific substitutes; emit *“Unable to verify quantity”* rather than guessing unit conversions; place each recipe in strictly one group (`Ready > Almost > Explore`). *Why it matters:* Loose matching produces false “Ready to Cook” promises and broken dishes.
4. **Cooking Studio DAG, Timers & Recovery (§8.1–8.4, §13.1, §13.3–13.5):** Skipped ≠ Completed; skip requires exact warning text; undo must never silently wipe started dependent work; timer completion never auto-completes tasks; simultaneous timers trigger independent alerts; crash/lock/clock changes restore paused without auto-resume; completion creates exactly one history row atomically. *Why it matters:* Kitchen timing bugs or lost mid-cook state cause real-world cooking failures.
5. **IndexedDB Transaction & Deletion Integrity (§11–13.2):** Because IndexedDB lacks native foreign keys and partial unique indexes, conditional uniqueness (one active favourite, rating, collection pair, active session per recipe, official recipe per day+slot) and parent-child soft-deletes/restorations must be enforced atomically inside Dexie transactions, updating UI only after DB confirmation. *Why it matters:* Non-atomic check-then-write causes duplicate active records, orphaned joins, and corrupted restores.
6. **Backup & Restore Atomicity & Security (§13.1, §13.5, §14.1–14.2):** Validate files with Zod, preview Merge/Replace, warn before Replace, stage and verify before committing so interrupted imports preserve existing data, and disclose unencrypted JSON exports. *Why it matters:* Unstaged imports can wipe a user's entire local-only database on mid-import failure.
7. **Cross-Tab Concurrency (§13.4–13.5, §19.1):** Detect cross-tab changes, prevent stale overwrites via version checks, and enforce a single active controller per Cooking Studio session. *Why it matters:* Two open tabs running autosave or timers on the same session will corrupt state and produce duplicate alerts/history.
8. **Allergy Safety & Local Privacy (§6.4, §14.1, §14.3):** Keep peanuts and tree nuts separate; distinguish confirmed conflict, incomplete data, and no listed conflict; never guarantee safety; keep allergy data strictly local with zero external transmission or tracking. *Why it matters:* False allergy assurance poses physical health risks; external transmission violates the core local-first privacy commitment.
9. **Deferred Scope Guardrails (§2, §2.1, §5.7, §18):** Do not build runtime AI, auth/cloud sync, Pantry Management, functional Shopping List, nutrition, equipment tracking, dark mode, custom recipe editing, or PWA guarantees in V1.0. *Why it matters:* Scope creep undermines deterministic reliability and violates Phase 0 product-owner approval.

---

## 16. Open Details & Unresolved Items (Do Not Guess)

### A. Explicitly Listed Blueprint `OPEN DETAIL` Items (§19.1 — 12 Items)

*(These 12 `OPEN DETAIL` items are the items explicitly listed in Blueprint §19.1, distinct from the additional observations identified by this report in Section 17.)*

1. **Highest Rated sort (§5.2, §19.1):** No public ratings exist; personal ratings are private. Omit or obtain an approved defensible basis before enabling.
2. **Dietary filtering (§5.2, §6.3, §19.1):** Source CSV has a `Diet` column, but filtering/classification is deferred until validated and approved.
3. **Exact design tokens (§4.1, §19.1):** Exact hex palette and font families are not locked (preserve warm editorial visual direction).
4. **Custom meal duplicates (§5.6, §12.1, §19.1):** No duplicate restriction approved for custom meals in a slot; do not invent one.
5. **Notification settings schema (§11, §19.1):** Behaviour approved; exact field keys and types must be finalized consistently.
6. **Large backup atomicity (§13.1, §19.1):** Must prove a staging/commit design compatible with IndexedDB transaction lifetimes.
7. **Cross-tab session lock (§13.4, §19.1):** Rule approved; exact lock/lease/communication mechanism requires technical design and crash testing.
8. **Clock-safe timer duration (§13.5, §19.1):** **VERIFY** wall-clock-change handling across all target browsers.
9. **Session recipe snapshot (§13.3, §19.1):** Define exact snapshot fields and migration strategy.
10. **Recently Deleted dependencies (§13.2, §19.1):** Confirm grouping, restore, and expiry rules across parent/child records.
11. **Source CSV validation (§6.1, §19.1):** **VERIFY** by re-running validation on the actual `IndianFoodDatasetCSV.csv` before catalogue generation.
12. **Netlify configuration (§18, §19.1):** **VERIFY** build settings, SPA redirects, environment config, and rollback during release preparation.

### B. Additional `VERIFY` Items Noted in Blueprint

- Browser-specific IndexedDB/persistent storage, notification permissions, background timers, and Screen Wake Lock behaviour across Chrome, Safari, Brave, Edge, and Firefox (§8.4, §15.4).

---

## 17. Accuracy Review, Discrepancies & Specification Gaps

*(Distinguishing documented facts from technical observations; no items have been silently reconciled.)*

1. **DOCX vs. TXT Parity:** Zero text discrepancies between authoritative DOCX and TXT reading aid. Minor editorial difference inside the blueprint itself: the Contents list titles Section 18 *“18. Deferred Scope and Guardrails”* while the heading reads *“18. Deferred Scope and Explicit Guardrails”*.
2. **Structural Counts Verified:** Exactly 19 sections + 2 appendices (A & B); exactly 16 database tables (§11–12); exactly 10 development stages and 9 formal milestones (§16). Observed source Course and Diet counts in §6.3 both sum to exactly 6,871 records.
3. **`cookingSessions` Soft-Delete Column Gap (Schema vs. Behaviour):** Section 13.2 requires soft-deleting unfinished/abandoned sessions (and restoring them with `sessionNotes`), but Table 6 (`cookingSessions`) in §11 and its index list in §12 omit `deleted_at` (unlike all other soft-deletable tables). Needs schema clarification before implementation.
4. **“Ingredients to Avoid / Dislikes” Storage Gap:** Section 3 defines *Settings → Allergies & Ingredients to Avoid* and §14.3 requires keeping allergies separate from dislikes, yet neither `allergyPreferences` (allergen-catalogue linked) nor `preferences` in §11 explicitly defines a dislikes/avoided-ingredients field.
5. **Unspecified `meal reminder` Behaviour:** Table 13 (`notificationSettings`, §11) includes a `meal reminder` field, whereas Meal Planner (§5.6, §9) defines no reminder times, scheduling UI, or trigger behaviour.
6. **Unspecified Preference Effects:** Table 11 (`preferences`, §11) stores `preferred_cuisines[]`, `spice_level`, `preferred_difficulty`, and `cooking_time_preference`, but §5 does not specify how they alter Explore/Search/Recipe Details (and `spice_level` does not exist in the 15 source CSV columns in §6.1).
7. **Cross-Tab Optimistic Locking Field:** Section 13.4 requires checking record versions before saving to prevent stale overwrites, yet §11's table summaries do not specify a revision/version field on personal tables (beyond `updated_at` and `cookingSessions.session_data_version`).
8. **First Launch / Onboarding Ambiguity:** Section 15.2 lists *“first launch/onboarding”* as a Playwright E2E journey and Table 16 (`databaseMetadata`) references `setup status`, but §3 and §5 do not define an onboarding screen (Explore is the default landing page).
9. **Appendix B Sign-Off Blank:** Document Control and `README.md` state Phase 0 is approved, while Appendix B's signature lines (`Product Owner` / `Approval date`) are blank in the document.

---

## 18. Summary Assessment

- **Understood with High Confidence:** Product vision, principles, audience, complete V1.0 vs. V1.5/V2 scope boundaries, 5-item navigation architecture, visual/UX direction, responsive/WCAG 2.2 AA requirements, source dataset/catalogue pipeline and 3-layer separation, ingredient matching/scaling/substitution rules, Cooking Studio DAG/timer/recovery semantics, Cookbook and Meal Planner invariants, approved technical stack, all 16 database tables and transactional integrity rules, security/privacy/allergy guardrails, testing/browser/performance targets, all 10 stages, all 9 milestones, and all 14 release criteria.
- **Unresolved Items Requiring Product-Owner Clarification or Technical Verification:** The 12 `OPEN DETAIL` items explicitly listed in Blueprint §19.1, the browser platform limits marked `VERIFY` in the blueprint, and — distinct from Blueprint §19.1 — the additional observations identified in Section 17 of this report (notably `cookingSessions.deleted_at`, dislikes storage, `meal reminder`, unused preference fields, cross-tab record-versioning field, and whether a first-launch onboarding flow exists).
- **Readiness Statement:** **Yes — the Cooking Buddy V1.0 specification is sufficiently understood so that implementation planning may begin, but unresolved schema and behavioural decisions must be clarified before implementing the affected features.** **No implementation, configuration, package installation, or Git activity has been started.**
