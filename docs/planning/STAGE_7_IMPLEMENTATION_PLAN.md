# Cooking Buddy — Stage 7 Execution-Ready Implementation Plan (Cooking Studio)

- **Document ID:** CB-S7-IP-001
- **Date:** 12 December 2026
- **Status:** Approved — Implementation Authorized (12 December 2026)
- **Depends On:** `STAGE_7_RECOVERY_AUDIT.md`, `STAGE_7_DEVELOP_INTEGRATION_ANALYSIS.md`, `STAGE_7_UX_AND_BEHAVIOUR_SPECIFICATION.md`, `STAGE_7_DECISION_LOG.md`

---

## 1. Execution Principles & Recovery Procedure

1. **Zero Rebuild of Verified Engines:** Reuse all verified Stage 7 engines (`taskDagEngine`, `timerEngine`, `snapshotBuilder`, `sessionLockManager`, `timerAudioService`, `browserNotifications`, `cookingSessionsRepository`, `structure_recipes.py`, `curated_tasks.json`, and `UX-D5` Recipe Details refinements).
2. **Domain & Timer Safety First:** Resolve `develop` integration, timer/task lifecycle correctness, early-completion/expiry resolution, and session-completion protection **before** building workspace animations, chef-hat progress, and celebration UI.
3. **Zero New Dependencies & Zero Dexie Schema Migration:** Use existing React 19, TypeScript 5, Tailwind CSS v4, Lucide icons, Dexie v1, Zod, and native browser APIs (`CSS keyframes`, `Canvas 2D`, `Web Audio`, `Web Locks`, `BroadcastChannel`).
4. **Isolated Recovery Worktree:** Upon explicit implementation authorization, create `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-7-recovery` on `feature/stage-7-cooking-studio-recovery` from latest `develop` (`a95ef74`). Never touch `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy` until final Stage 7 acceptance.

---

## 2. Bounded Implementation Units (8 Cohesive Units)

### Unit 1 — Isolated Recovery Worktree, Selective Transfer & `develop` Compatibility
- **Objective:** Establish a clean, passing baseline combining latest `develop` (`a95ef74`) with all verified reusable Stage 7 files and resolving all `4` overlapping files + `catalogueVersion: "1.1.0"` compatibility.
- **Reuse:** All `73` verified Stage 7 files (excluding `docs/planning/STAGE_8_READINESS_AUDIT.md` and obsolete `SessionCompletionDialog.tsx`).
- **Expected Modifications:**
  - Create worktree `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-7-recovery` (`feature/stage-7-cooking-studio-recovery` from `a95ef74`).
  - Copy the `5` planning documents from the planning baseline into `docs/planning/`.
  - Reconcile `src/database/index.ts`, `src/database/repositories/sessionNotesRepository.ts` (keep Stage 8 `listAllActiveLinkedToHistory` + Stage 7 `expectedOwner` fencing), `tests/integration/database.test.ts`, and `docs/DEVELOPMENT_LOG.md`.
  - Update `catalogueVersion` fallback/assertions in `AboutAppPage.tsx`, `DataManagementPage.tsx`, `SettingsPages.test.tsx`, `tests/e2e/settings.spec.ts` for `1.1.0`.
  - Wire `notifySameTabCookbookChange()` on session completion/enrichment/reopen and subscribe `useCookingSession` to `dbChangeNotifier` `'notificationSettings'` updates.
  - Add Stage 7 active + completed session round-trip test in `src/services/backup/backupEngine.test.ts`.
- **Acceptance Criteria:** `npm run check` (`tsc`, `eslint`, `prettier`, all Vitest suites including Stage 8/9 + 54 Stage 7 tests, `vite build`) and `32/32` Python catalogue tests pass; original Stage 7 worktree SHA-256 unchanged.
- **Risk:** Low. **Checkpoint Commit:** `chore(stage-7): establish isolated Stage 7 recovery baseline on latest develop`.

### Unit 2 — Task & Timer Lifecycle Hardening (Domain & Hook Layer)
- **Objective:** Eliminate every task/timer lifecycle defect in pure engines and `useCookingSession.ts` before modifying UI components.
- **Reuse:** `src/services/cooking/taskDagEngine.ts`, `src/services/cooking/timerEngine.ts`, `src/hooks/useCookingSession.ts`.
- **Expected Modifications:**
  - `timerEngine.ts`:
    - Add `getRemainingTimersForTask(timers, taskId)` (detects `Running` or `Paused` timers with `remainingSeconds > 0` for early-completion confirmation).
    - Add `hasExpiredTimerForTask(timers, taskId)` (per-task expiry lookup for neon-blue glow).
    - Add `resolveTimersForTask(state, taskId, clock)` (stops running timers, discards remaining countdown to `0`, and transitions `Running | Paused | Expired` timers owned by `taskId` to `Dismissed` while leaving timers on all other tasks untouched).
  - `taskDagEngine.ts`:
    - Add `canSessionAutoComplete(tasks, taskStates, timerStates)` enforcing strict protection against running, paused, or expired timers and any non-terminal required task.
    - Add honest `completedPercent` (`completedCount / totalTasks * 100`) and `skippedPercent` (`skippedCount / totalTasks * 100`) to `SessionProgressSummary` so skipped tasks are never silently counted as completed.
  - `useCookingSession.ts`:
    - Use `resolveTimersForTask` in `completeTaskById` and `skipTaskById`, then evaluate `canSessionAutoComplete` before triggering single-flight `completeCookingSession` (covering the final timed-task expiry → explicit completion edge case and confirmed early completion).
    - Add `exitWithoutSaving()` action (soft-deleting unfinished session via `sessionsRepo.softDeleteSession`, releasing lock, returning Recipe Details URL — per `S7-UX-D2`).
    - Ensure `focusTask` / `Next` moves focus cleanly without interrupting timers or completing tasks.
- **Acceptance Criteria:** All unit & hook tests for early completion, skip, expiry resolution, final timed-task edge case, session completion protection, and `exitWithoutSaving` pass.
- **Risk:** Medium (core state machine). **Checkpoint Commit:** `fix(cooking-studio): harden task/timer resolution, completion guard, and exit-without-saving`.

### Unit 3 — Dynamic 2:1 Main/Parallel Workspace & Smooth Transitions
- **Objective:** Remove the permanent right-side `Instructions Outline` and redundant `ActiveTasksStrip`, replacing them with the dynamic 2:1 desktop / responsive stacked mobile-tablet Main + Parallel workspace with smooth transitions.
- **Reuse:** `CookingIngredientsPanel`, `RecipeStepsDrawer` (label **`Instructions`**), `SessionNotesDrawer` (label **`Notes`**), `PreparationScreen`, `ActiveSessionConflictDialog`, `CrossTabLockBanner`, `TaskTimerControls`.
- **Expected Modifications:**
  - `CookingStudioPage.tsx`:
    - Remove `ActiveTasksStrip` rendering; remove permanent right-side instruction list completely.
    - Dynamic layout: full-width centered Main workspace when zero non-focused parallel/workable tasks exist; smooth 2:1 grid (`lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]`) when parallel/other workable tasks exist (`S7-UX-D3`).
    - Wire `EarlyCompletionDialog` (new `ConfirmDialog` usage) when `getRemainingTimersForTask(timers, taskId).length > 0`; complete immediately with zero early warning when timer is already `Expired` or no timer exists.
    - Add `Exit Without Saving` option to Exit Cooking dialog (`S7-UX-D2`).
    - Keep `Ingredients`, `Instructions`, and `Notes` buttons intact in their existing positions.
  - `ActiveTaskWorkspace.tsx`:
    - Spacious primary task block (Step/Task number, Task name, full instruction, live timer/stopwatch + status, accessible Pause/Resume, **`Next`**, **`Complete Task`**, **`Skip Task`**, Undo when eligible).
    - Receives `hasExpiredTimer` prop to apply `cb-task-expired-glow` when its own timer expires while focused.
  - `ParallelTasksPanel.tsx`:
    - Completely remove the single-task `Instructions Outline` branch.
    - Render compact task cards strictly for non-focused active/expired/ready parallel tasks (pinning `Expired` cards first; hiding `Completed`/`Skipped` from active clutter behind a collapsed summary toggle if needed).
    - Each card displays step/task number, name, live countdown/stopwatch, status badge, click-to-focus swap, and compact Pause/Resume controls (`stopPropagation`).
    - Smooth lightweight CSS/FLIP transition on main ↔ parallel swap (zero impact on timer engine; disabled under `prefers-reduced-motion`).
  - Delete obsolete `ActiveTasksStrip.tsx` and `SessionCompletionDialog.tsx` from `components/index.ts`.
- **Acceptance Criteria:** Zero permanent instruction sidebar; 2:1 desktop split when parallel tasks active; Boil Rice → Cut Vegetables → Boil Water flow works smoothly with uninterrupted timers; mobile/tablet zero overflow.
- **Risk:** Medium. **Checkpoint Commit:** `feat(cooking-studio): implement dynamic 2:1 main and parallel workspace with smooth transitions`.

### Unit 4 — Neon-Blue Expiry Glow, Multi-Expiry Isolation & Early-Completion / Skip Dialogs
- **Objective:** Deliver the exact neon-blue `~0.5s`/`~0.5s` blinking expiry highlight per task with full accessibility and reduced-motion support, paired with `TimerAlertStack` and early-completion/skip confirmations.
- **Reuse:** `TimerAlertStack.tsx`, `SkipTaskDialog.tsx`, `ConfirmDialog.tsx`.
- **Expected Modifications:**
  - `src/styles/globals.css` & `src/styles/tokens.css`: Add `--cb-timer-expired-blue` / `--cb-timer-expired-glow` tokens and pure-CSS `@keyframes cb-neon-blue-pulse` (`1.0s ease-in-out infinite`: `0.5s` brighter neon-blue glow / `0.5s` softer blue) + `@media (prefers-reduced-motion: reduce)` static high-contrast blue highlight.
  - Apply `cb-task-expired-glow` independently to each task card (`ActiveTaskWorkspace` and `ParallelTasksPanel`) whose `hasExpiredTimerForTask(timers, task.taskId)` is `true`.
  - Ensure `TimerAlertStack` remains aligned with neon-blue expiry styling and clearly distinguishes multiple simultaneous expired timers.
- **Acceptance Criteria:** Simultaneous expiries on 2+ tasks each independently blink neon-blue; zero React animation state updates; glow stops immediately on Dismiss, Snooze, Complete, or Skip; static blue ring + text badge + `aria-live` under reduced motion.
- **Risk:** Low. **Checkpoint Commit:** `feat(cooking-studio): add per-task neon-blue expiry glow and early-completion confirmation`.

### Unit 5 — Distinctive Chef-Hat Cooking Progress & Final Dish Celebration
- **Objective:** Replace the generic thin green progress bar with the signature golden Chef-Hat progress indicator and add the one-shot colourful confetti & ribbon celebration on legitimate session completion.
- **Reuse:** `CookingStudioHeader.tsx`, `SessionCompletedView` (in `SessionRecoveryErrorState.tsx`).
- **Expected Modifications:**
  - Create `src/features/cooking-studio/components/ChefHatProgressBar.tsx`: thicker `h-4` track, warm golden completed trail, optional distinct muted skipped segment (`S7-UX-D1`), custom inline `<svg>` chef-hat pointer moving smoothly along the completed frontier, full `role="progressbar"` + `aria-valuetext`.
  - Update `CookingStudioHeader.tsx`: mount `ChefHatProgressBar` with honest task-completion percentages (never driven by elapsed timer seconds or instruction cursor!).
  - Create `src/features/cooking-studio/components/CompletionCelebration.tsx`: lightweight zero-dependency `<canvas>` confetti + curved ribbon/streamer burst (`~3.2s`, auto-cleanup on unmount, `prefers-reduced-motion` static festive emblem fallback).
  - Update `SessionCompletedView`: mount `CompletionCelebration` keyed strictly once per `history.historyId` (never replayed on rating/note save; never triggered on timer expiry).
- **Acceptance Criteria:** Chef-hat tracks honest completed tasks only; celebration plays strictly once per completed session after atomic DB persistence; reduced-motion respected.
- **Risk:** Low. **Checkpoint Commit:** `feat(cooking-studio): add golden chef-hat progress indicator and final dish celebration`.

### Unit 6 — Recipe Details Verification & Cross-Stage Polish
- **Objective:** Verify `UX-D5` Recipe Details compact bullet ingredients, numbered shared instructions, and Stage 8 inline Private Rating coexist seamlessly with zero visual regressions across Desktop/Tablet/Mobile.
- **Expected Modifications:** Focused adjustments only if any visual/a11y gap appears when combining Stage 7's `IngredientsSection`/`InstructionsSection` with Stage 8's `RecipeOverviewSection`.
- **Acceptance Criteria:** `RecipeDetailsPage.test.tsx` and `tests/e2e/recipe-details.spec.ts` pass 100%.

### Unit 7 — Comprehensive Multi-Layer Test Expansion (Per Part 10 Matrix)
- **Objective:** Expand existing Stage 7 test suites and E2E tests to cover 100% of the Part 10 test matrix without duplicating existing assertions.
- **Checkpoint Commit:** `test(cooking-studio): add complete task, timer, expiry, progress, celebration, and E2E coverage`.

### Unit 8 — Full Regression Gate, Integrity Audit & Development Log Closure
- **Objective:** Run complete verification (`npm run format && npm run check`, `npm run test:e2e:chromium` across ALL Stage 1–9 specs, Python `32/32`, CSV + 11-chunk SHA-256, attribution scan, original Stage 7 worktree preservation verification) and update `docs/DEVELOPMENT_LOG.md`.
- **Checkpoint Commit:** `docs(stage-7): record Stage 7 recovery completion and verification results`.

---

## 3. Explicit 5-Layer Test Matrix (Part 10)

| Layer | File | Reused Existing Coverage | New Coverage to Add |
| :--- | :--- | :--- | :--- |
| **1. Domain / State Machine** | `src/services/cooking/taskDagEngine.test.ts` | DAG validation, cycles, `Ready`/`Waiting`/`Active`/`Completed`/`Skipped`, `undoTask` Finding 2 `startedAt`, transitive dependent Undo blocking (`17` tests) | `canSessionAutoComplete` blocking on running/paused/expired timers & unfinished tasks; honest `completedPercent` vs `skippedPercent`; Next focus preserving active state; dependency unlocking on skip vs complete |
| **2. Timer Engine** | `src/services/cooking/timerEngine.test.ts` | Monotonic `performance.now()` countdowns, pause/resume, D13 reload recovery without `Date.now()`, stopwatch tick/pause/recover (`7` tests) | Multiple concurrent countdowns independent progression; `getRemainingTimersForTask`; `hasExpiredTimerForTask`; `resolveTimersForTask` discarding remaining time & dismissing expired alerts without affecting parallel task timers; simultaneous multi-timer expiry & duplicate expiry protection |
| **3. Repository & DB Integration** | `tests/integration/database.test.ts`, `tests/integration/cookingStudio.test.ts`, `src/services/backup/backupEngine.test.ts`, `src/services/cooking/sessionLockManager.test.ts` | D12 Web Locks / `localStorage` / fencing tokens, `SessionOwnershipLostError`, atomic `completeSession` (exactly 1 `cookingHistory` + linked `sessionNotes`), `reopenCompletedSessionForFinalTaskUndo`, `pauseActiveAndStartSession` | Final timed-task atomic completion (no duplicate history rows); post-completion rating & note enrichment; `Exit Without Saving` soft-delete (`0` history rows, recoverable in Recently Deleted); Stage 7 active + completed session round-trip through Stage 9 D11 backup/restore; Cookbook History visibility after completion |
| **4. Component & Hook** | `src/hooks/useCookingSession.test.ts`, `src/features/cooking-studio/CookingStudioPage.test.tsx`, `src/features/recipe-details/RecipeDetailsPage.test.tsx`, `src/features/settings/SettingsPages.test.tsx` | Prep screen, single/multi-task start, instruction cursor, undo, cross-tab read-only banner, Recipe Details `UX-D5`, Settings `AboutAppPage` | Permanent right-side instruction list absent; `Ingredients`/`Instructions`/`Notes` preserved; dynamic 2:1 layout & main ↔ parallel transitions; compact parallel pause/resume controls; early-completion dialog (cancel preserves state, confirm discards remaining timer & completes); skip confirmation; neon-blue expiry class on 1 and 2+ simultaneous expired tasks + reduced-motion; **final timed-task edge case** (expiry keeps session active → explicit complete finishes session once); Chef-hat progress accuracy (zero timer/skip inflation); celebration fires strictly once on completion and never on timer expiry |
| **5. Browser E2E (Chromium)** | `tests/e2e/cooking-studio.spec.ts` + full Stage 1–9 E2E regression (`smoke`, `shell`, `discovery`, `what-can-i-cook`, `recipe-details`, `cookbook`, `meal-planner`, `settings`) | Existing Cooking Studio E2E + all `21` integrated Stage 1–9 tests | Full multi-task Boil/Parallel E2E journey across `1440×900` (2:1 layout), `768×1024`, `390×844` (zero overflow, `>=44px` touch targets); real countdown expiry → neon-blue highlight → explicit completion → celebration → Cookbook History entry verification; early completion confirm & cancel; skip confirm & cancel; reload recovery in Paused state; Exit Without Saving vs Exit & Save; Settings `catalogueVersion: 1.1.0` |

---

## 4. Approved Stage 7 UX Decisions (`S7-UX-D1` – `S7-UX-D5`, Approved 12 December 2026)

All five UX decisions have been formally approved by the Product Owner:

| ID | Decision Topic | Approved Option & Summary | Status |
| :--- | :--- | :--- | :--- |
| **`S7-UX-D1`** | **Chef-Hat Progress** | **Option C:** Golden completed trail = `completedCount / totalTasks`, separate muted trailing segment for skipped tasks, `"X of Y completed (Z skipped)"` label; single-task recipes remain `0%` until completed (`Instruction i of n` shown separately). | **Approved** |
| **`S7-UX-D2`** | **`Exit Without Saving`** | **Option A:** Soft-delete unfinished session and associated `sessionNotes` via `cookingSessionsRepository.softDeleteSession` (30-day recovery in Recently Deleted, zero `cookingHistory` row). | **Approved** |
| **`S7-UX-D3`** | **Empty Parallel Panel** | **Option A:** Main task expands cleanly across available workspace when no parallel tasks exist; smoothly transitions to `2:1` desktop layout when parallel work becomes available. | **Approved** |
| **`S7-UX-D4`** | **`Next` Action** | **Option A:** Moves focus to next `Active` or `Ready` task; active timed task moves into parallel panel without stopping or completing; `Ready` targets retain explicit `Start Task`; `Next` never completes the previous task. | **Approved** |
| **`S7-UX-D5`** | **Preparation Screen & Stopwatches** | **Option A:** Retain 10-second preparation screen (`Skip & Start Cooking`) and elapsed stopwatches strictly for `stopwatchEligible: true` tasks; action-only tasks display zero countdowns or stopwatches. | **Approved** |

*(Non-blocking technical choices that can be executed directly upon authorization: CSS keyframes neon-blue glow, lightweight FLIP/CSS transitions, custom inline SVG chef hat, zero-dependency Canvas 2D confetti/ribbons, `notifySameTabCookbookChange()` wiring, and `catalogueVersion: "1.1.0"` test alignment.)*

---

## 5. Complexity & Effort Estimate

- **Overall Risk:** **Medium** (substantially de-risked because ~80% of the hard D12/D13/D14/catalogue/repository layer is already built and verified).
- **Estimated Scope:** `8` bounded units across ~`22` touched/new files (excluding unchanged Stage 7 transfers), zero new dependencies, zero Dexie migration, expected single-pass implementation + full regression pass once `S7-UX-D1`–`S7-UX-D5` are confirmed.
