# Cooking Buddy — Stage 9 Implementation Plan (Meal Planner & Settings / Milestone M8)

- **Document ID:** CB-S9-IP-001
- **Version:** 1.0
- **Status:** Approved — Executing on `feature/stage-9-meal-planner-settings`
- **Date:** 12 December 2026
- **Authority:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, `docs/decisions/STAGE_9_DECISION_LOG.md`

---

## 1. Architecture Overview

Stage 9 preserves `CookingBuddyDB` v1 (zero schema migration) and zero new npm dependencies:

- **Services:**
  - `src/services/meal-planner/weekdays.ts` — Local-timezone Monday–Sunday weekday/date math (`S9-UI-1`), slot definitions, deterministic ordering.
  - `src/services/notifications/timerSoundPreview.ts` — Zero-dependency Web Audio synthesizer (`classic_bell`, `gentle_chime`, `kitchen_buzzer`) + explicit-interaction Notification permission helper.
  - `src/services/backup/backupSchema.ts` & `backupEngine.ts` — Manual JSON backup export (`S9-D4` Blob exclusion + `backupMetadata`) and `D11` staged restore via temporary `CookingBuddyImportStagingDB` (200-record batches, schema/count/FK/XOR/uniqueness verification, `S9-D3` Merge conflict policy, atomic commit, rollback-safe live DB preservation).
- **Database Extensions (Zero Migration):**
  - `src/database/db.ts` — `defaultServings: 1` (`S9-D1`).
  - `src/database/recentlyDeleted.ts` & `src/database/repositories/metadataRepository.ts` — `permanentlyDeleteRecentlyDeletedRecord`, `permanentlyDeleteRecentlyDeletedGroup`, and transactional `resetAllPersonalData`.
  - `src/app/providers/DatabaseProvider.tsx` — Non-blocking launch `purgeExpiredRecentlyDeleted(database, { batchSize: 100, notifier })`.
- **Features:**
  - `src/features/meal-planner/` — Fixed Monday–Sunday planner with weekday + local date (`S9-UI-1`), 4 slots, Add Recipe (`defaultServings` prefill, multi-select, duplicate guard), Custom Meals (`D09`), independent servings, Move Up/Down atomic reorder, Remove + Undo, Clear Planner + Undo, unavailable-recipe resilience.
  - `src/features/settings/` — Full-width single-row horizontal Settings Hub cards (`S9-UI-3`) + 5 vertical subpages (`CookingPreferencesPage`, `AllergiesSettingsPage`, `NotificationsSettingsPage`, `DataManagementPage`, `AboutAppPage`).
  - `src/features/explore/` — Compact read-only `TodaysMealPlanSection` inserted at exact position #2 on `/` (`S9-UI-2`), synchronized via existing repository + same-tab/cross-tab refresh.

---

## 2. Implementation Units & Acceptance Criteria

| Unit | Objective | Key Files | Acceptance Gate |
|---|---|---|---|
| **Unit 1** | Infrastructure, `S9-D1` default `1`, permanent delete, Reset All Data, `D11` backup export & staged restore (`CookingBuddyImportStagingDB`), launch expiry cleanup, local weekday/date util, Web Audio preview | `src/database/db.ts`, `recentlyDeleted.ts`, `metadataRepository.ts`, `DatabaseProvider.tsx`, `src/services/meal-planner/`, `src/services/notifications/`, `src/services/backup/` | Unit & DB integration tests pass for default `1`, weekday/date edge cases, permanent delete, Reset All Data, Merge/Replace/rollback/Blob exclusion |
| **Unit 2** | Meal Planner & Custom Meals (`/meal-planner`) | `src/features/meal-planner/hooks/`, `MealPlannerPage.tsx`, `components/` | Component & hook tests pass for Mon–Sun + local dates, 4 slots, Add Recipe, Custom Meals, servings, Move Up/Down, Undo, Clear Planner, unavailable recipes |
| **Unit 3** | Settings Hub (`S9-UI-3`), Cooking Preferences (`D04`, `S9-D5`), Allergies & Dislikes (`D02`), Notifications & Timers (`D03`, `D10`) | `src/features/settings/SettingsPage.tsx`, `SettingsSubpageLayout.tsx`, `CookingPreferencesPage.tsx`, `AllergiesSettingsPage.tsx`, `NotificationsSettingsPage.tsx`, `components/DislikedIngredientsManager.tsx`, `hooks/` | Component tests verify single-row cards, D02 strict separation, D04/D05 persistence + same-tab refresh, Web Audio preview, explicit-only permission |
| **Unit 4** | Data Management (`D11` Export/Restore, Recently Deleted `D15`, two-step Reset) & About App (Privacy Policy, CC0) | `src/features/settings/DataManagementPage.tsx`, `AboutAppPage.tsx`, `SettingsSubpages.tsx`, `components/Backup*`, `RecentlyDeletedSection.tsx`, `ResetDataCard.tsx` | Component tests verify Export, Merge/Replace preview & errors, Recently Deleted restore/permanent delete, two-step Reset, Privacy Policy |
| **Unit 5** | Explore Homepage (`/`) Today's Meal Plan (`S9-UI-2`) | `src/features/explore/components/TodaysMealPlanSection.tsx`, `src/features/explore/ExplorePage.tsx`, `ExplorePage.test.tsx` | Exact 5-section order on `/`, empty & populated states, recipe/planner navigation, same-tab & cross-tab updates, zero regressions |
| **Unit 6** | Full Playwright E2E (`1440×900`, `768×1024`, `390×844`), full regression (`npm run check`, Python, CSV/chunk SHA-256), `DEVELOPMENT_LOG.md`, clean Stage 9 commits | `tests/e2e/meal-planner.spec.ts`, `tests/e2e/settings.spec.ts`, `docs/DEVELOPMENT_LOG.md` | 100% pass across all suites, zero Stage 7 changes, zero merge/push/tag |

---

## 3. Git Execution Rules

- Work exclusively on `feature/stage-9-meal-planner-settings` inside `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-9`.
- Create clean, logical engineering commits on the Stage 9 feature branch only.
- Do not merge into `develop`, do not modify `main`, do not push or tag, and do not touch the parked Stage 7 worktree.
