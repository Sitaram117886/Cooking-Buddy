# Cooking Buddy — Stage 7 Integration Analysis Against Latest `develop`

- **Document ID:** CB-S7-IA-001
- **Date:** 12 December 2026
- **Status:** Planning Baseline (Read-Only Analysis — No Integration Performed)
- **Original Stage 7 Base:** `c18431e` (`merge: integrate Stage 6 Recipe Details into develop`)
- **Latest Integrated `develop`:** `a95ef74` (includes Stage 8 `f5da9f0` and Stage 9 `0694939` + log `a95ef74`)

---

## 1. Change Surface Summary

- **Files changed on `develop` (`c18431e..a95ef74`):** `85` files (Stages 8 and 9).
- **Files changed/added in parked Stage 7:** `78` files (`35` modified, `43` untracked).
- **Direct file overlaps:** Only **`4` modified files** + **`1` untracked file** overlap!

---

## 2. Exact File-Level Overlap & Conflict Matrix

| File Path | Stage 7 Change (from `c18431e`) | `develop` Change (Stages 8 & 9) | Conflict Severity & Exact Resolution |
| :--- | :--- | :--- | :--- |
| `src/database/index.ts` | Exports `SessionOwnershipLostError` | Exports Stage 9 recovery helpers (`permanentlyDeleteRecentlyDeletedRecord`, `permanentlyDeleteRecentlyDeletedGroup`, `resetAllPersonalData`) | **Low (Additive):** Keep both export additions cleanly. |
| `src/database/repositories/sessionNotesRepository.ts` | Adds optional `expectedOwner?: ExpectedSessionOwner` fencing check inside `createNote`, `updateNote`, `softDeleteNote` | Stage 8 adds deterministic tie-break sort + `listAllActiveLinkedToHistory()` batch reader | **Low (Non-overlapping methods):** Merge both changes — preserve `listAllActiveLinkedToHistory()` and deterministic sorting alongside Stage 7's optional `expectedOwner` fencing. |
| `tests/integration/database.test.ts` | Appends Stage 7 fencing, ownership, and completion tests | Appends Stage 8 batch-query tests + Stage 9 `S9-D1` / permanent-delete / reset tests | **Low (Additive):** Append Stage 7 integration tests after Stage 9's tests (keeping `defaultServings: 1` assertions intact). |
| `docs/DEVELOPMENT_LOG.md` | Adds Stage 7 section at end (old baseline) | Adds completed Stage 8 (`f5da9f0`) and Stage 9 (`0694939`) sections | **Low (Additive):** Preserve `develop`'s Stage 8 & 9 log entries; add Stage 7 entry when authorized. |
| `docs/planning/STAGE_8_READINESS_AUDIT.md` | Untracked pre-Stage-8 copy in Stage 7 worktree | Already committed & integrated on `develop` in Stage 8 | **Skip on transfer:** Do **NOT** copy from Stage 7 worktree; keep `develop`'s authoritative committed version. |

---

## 3. Deep Cross-Stage Compatibility Audit (Stages 1–6, 8 & 9)

### 3.1 Database Schema & Dexie `v1` (`CookingBuddyDB`)
- **Schema Compatibility:** **100% compatible — zero Dexie migration required.**
- All Stage 7 additions in `src/database/types.ts` and `src/database/schemas.ts` (`'Active'` task status, optional `S7-D6` snapshot metadata, optional `SnapshotTask` fields, optional `TaskStateRecord` fields, and `D12` ownership records stored in `databaseMetadata`) are strictly backwards-compatible with existing `v1` records and Stage 8/9 repositories.
- **Stage 9 `S9-D1` (`defaultServings: 1`):** `src/database/db.ts` was NOT modified in Stage 7; `createDefaultPreferences()` (`defaultServings: 1`) remains completely untouched. Cooking Studio uses `?servings=N` from Recipe Details or `recipe.servings` (never mutates global `defaultServings`).

### 3.2 Stage 9 Backup & Restore Engine (`src/services/backup/`)
- **Schema Validation:** `backupSchema.ts` imports `cookingSessionRecordSchema`, `cookingHistoryRecordSchema`, and `sessionNoteRecordSchema` directly from `@/database`. Stage 7's optional extensions automatically validate inside JSON backups and staged imports (`D11`).
- **Ownership Keys Isolation:** `databaseMetadata` is intentionally excluded from `BACKUP_TABLE_NAMES`, so `cooking_session_owner:${sessionId}` device-local leases never leak into portable JSON backups.
- **Edge Case Verified:** If a user performs a **Replace** backup restore while no Cooking Studio tab is active, any stale `cooking_session_owner:*` entries in `databaseMetadata` expire cleanly or can be cleared as part of Replace / `resetAllPersonalData` (`resetAllPersonalData` already clears `databaseMetadata`). **Recommendation:** During Unit 1 integration, verify backup round-trip with an active/paused Stage 7 session (`Active` task status, `stopwatchElapsedSeconds`, `S7-D6` metadata) and a completed session + linked `sessionNotes`!

### 3.3 Stage 8 My Cookbook (`CookingHistorySection` & `PersonalRatings`)
- **History Compatibility:** Stage 7's `completeSession` creates exact `cookingHistory` rows and atomically links `sessionNotes.historyId`, which Stage 8's `CookingHistorySection` and `sessionNotesRepository.listAllActiveLinkedToHistory()` already read!
- **Rating/Note Separation (`S7-D4` & `S8-D3`):** Stage 7 writes strictly to `cookingHistory.personalRating` and `sessionNotes`; Stage 8's recipe-wide `personalRatings` and `personalNotes` remain completely independent.
- **Same-Tab Refresh Enhancement:** Stage 8 added `src/features/cookbook/hooks/sameTabSync.ts` (`notifySameTabCookbookChange()`). Calling `notifySameTabCookbookChange()` inside `useCookingSession` after `completeCookingSession`, `enrichCompletedHistory`, and `undoFinalTaskCompletion` guarantees instant same-tab History updates if the user navigates straight to My Cookbook → History.

### 3.4 Stage 9 Settings & Timer Notification Settings (`D10`)
- **Persisted Settings Contract:** Stage 7 reads `settingsRepository.getNotificationSettings()` (`timerSoundEnabled`, `visualAlertsEnabled`, `selectedSound`, `volume`, `repeatUntilAcknowledged`, `snoozeDurationSeconds`) and `browser_notification_permission` in `databaseMetadata` — **100% identical** to what Stage 9's `NotificationsSettingsPage` writes!
- **Live Settings Sync Note:** Currently `useCookingSession.ts` reads `notificationSettings` once on initial mount (`line 860`). Subscribing to `dbChangeNotifier` for `'notificationSettings'` ensures changes made in Settings in another tab take effect immediately during an active cooking session!
- **Web Audio Sound Profiles:** Both Stage 7 (`src/services/cooking/timerAudioService.ts`) and Stage 9 (`src/services/notifications/timerSoundPreview.ts`) implement the exact three `NotificationSoundId` profiles (`classic_bell`, `gentle_chime`, `kitchen_buzzer`) with zero naming collision.

### 3.5 Recipe Catalogue Version Bump (`1.0.0` → `1.1.0`) — **CRITICAL COMPATIBILITY CATCH**
- Stage 7 (`UX-D2`) bumps `recipe-data/manifest.json` `catalogueVersion` from `"1.0.0"` to `"1.1.0"` and adds `curatedTasks` (`recipe-data/tasks/curated_tasks.json`).
- **Direct Impact on `develop` (Stage 9 files):**
  1. `src/features/settings/AboutAppPage.tsx:18`: fallback `?? '1.0.0'` → update fallback to `'1.1.0'`.
  2. `src/features/settings/DataManagementPage.tsx:101`: fallback `?? '1.0.0'` → update fallback to `'1.1.0'`.
  3. `src/features/settings/SettingsPages.test.tsx:317`: asserts `expect(screen.getByText('1.0.0'))` against real `manifest.json` → update to `manifestData.catalogueVersion` (`'1.1.0'`).
  4. `tests/e2e/settings.spec.ts:211`: asserts `await expect(page.getByText('1.0.0', { exact: true }))` → update to `'1.1.0'`.
- **Stage 4/5/6/8 Tests:** All synthetic fixtures using `'1.0.0'` remain valid because `catalogueLoader.ts` validates `schemaVersion === '1.0.0'` (unchanged!) and accepts any valid `catalogueVersion` string.

### 3.6 Recipe Details (`IngredientsSection`, `InstructionsSection`, `RecipeOverviewSection`)
- Stage 8 modified `RecipeDetailsPage.tsx`, `RecipeOverviewSection.tsx`, and `useRecipePersonalData.ts` (adding inline private overall rating).
- Stage 7 modified ONLY `IngredientsSection.tsx`, `InstructionsSection.tsx`, `RecipeDetailsPage.test.tsx`, and `tests/e2e/recipe-details.spec.ts` — **ZERO overlapping lines with Stage 8's Recipe Details changes!**

### 3.7 Routing & Application Shell (`RootLayout.tsx`, `router.tsx`)
- `router.tsx` already lazy-loads `CookingStudioPage` at `/recipes/:recipeId/cook` (Stage 1) and was untouched by Stage 7.
- `RootLayout.tsx` was untouched in Stages 8 & 9, so Stage 7's Cooking Studio offline message + hiding `MobileBottomNav` on `/recipes/:recipeId/cook` applies cleanly with zero conflict.

---

## 4. Recommended Integration Strategy (When Authorized)

### Options Compared

| Option | Safety | Preservation of Stage 7 | Conflict Risk | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **A. New Isolated Recovery Worktree from Latest `develop` (`a95ef74`) + Selective Verified Transfer** | **Highest** | Original `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy` stays 100% untouched as an immutable backup until final acceptance | Minimal (`4` cleanly merged files) | **RECOMMENDED** |
| B. Rebase/merge inside original Stage 7 worktree | Low | Destroys untouched backup of 78 uncommitted files if anything goes wrong | Moderate | Reject |
| C. Cherry-pick commits | N/A | Stage 7 has `0` commits beyond `c18431e` (all 78 entries are uncommitted) | N/A | Not applicable |

### Exact Recommended Recovery Procedure (Upon Explicit Implementation Authorization)
1. Create a fresh sibling worktree `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-7-recovery` on a new branch `feature/stage-7-cooking-studio-recovery` branched cleanly from `develop` (`a95ef74`), cloning `node_modules` via APFS copy-on-write (`cp -cR`).
2. Leave `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy` **100% untouched** throughout development as a byte-for-byte safety archive.
3. Transfer the verified non-conflicting Stage 7 files (`31` modified + `42` untracked, **excluding** `docs/planning/STAGE_8_READINESS_AUDIT.md` and obsolete `SessionCompletionDialog.tsx`).
4. Manually reconcile the `4` overlapping files (`src/database/index.ts`, `src/database/repositories/sessionNotesRepository.ts`, `tests/integration/database.test.ts`, `docs/DEVELOPMENT_LOG.md`) preserving 100% of Stages 8 & 9 functionality.
5. Apply the `4` `catalogueVersion: "1.1.0"` compatibility updates in Stage 9 Settings/tests and wire `notifySameTabCookbookChange()` + live `notificationSettings` cross-tab sync.
6. Run `npm run check` + Python `32/32` tests as **Checkpoint 1** before starting the UX/lifecycle upgrades!

---

## 5. Integration Risks & Mitigations

| Risk | Likelihood | Impact | Mitigation |
| :--- | :--- | :--- | :--- |
| Stage 9 Settings tests fail due to `catalogueVersion: "1.1.0"` | Certain if unaddressed | Medium | Explicitly included in Unit 1 compatibility checklist (`AboutAppPage`, `DataManagementPage`, `SettingsPages.test.tsx`, `settings.spec.ts`). |
| Stage 7 `sessionNotesRepository.ts` overwrites Stage 8's `listAllActiveLinkedToHistory()` | High if copied blindly | High (breaks Cookbook History) | Explicit manual merge in Unit 1 + Stage 8 `CookbookPage.test.tsx` & `cookbook.spec.ts` regression gate. |
| Active Stage 7 sessions fail Stage 9 Backup round-trip | Low | High | Add explicit Stage 7 active + completed session backup/restore round-trip test in `backupEngine.test.ts` / `database.test.ts`. |
| Unintended mutation of original Stage 7 worktree | Preventable | Critical | Work strictly inside new sibling recovery worktree; re-verify original Stage 7 SHA-256 at every milestone. |
