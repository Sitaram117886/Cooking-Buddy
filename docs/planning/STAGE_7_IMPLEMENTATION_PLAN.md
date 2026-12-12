# Cooking Buddy — Revised Stage 7 Implementation Plan (V1 Instruction-Driven Architecture)

- **Document ID:** CB-S7-IP-002
- **Version:** 2.0 (Supersedes CB-S7-IP-001 v1.2 execution sequence following the Product Owner's V1 instruction-driven architecture amendment)
- **Date:** 12 December 2026
- **Status:** Planning Baseline — **IMPLEMENTATION NOT YET AUTHORIZED**
- **Recommended Branch Strategy (upon authorization):** Create a fresh isolated sibling worktree & branch (e.g. `feature/stage-7-cooking-studio-v2` branched from clean `feature/stage-7-cooking-studio-recovery` @ `a25526c` — preserving `a25526c` as an intact rollback/reference branch and keeping original `feature/stage-7-cooking-studio` @ `c18431e` completely untouched — OR branch from `develop` @ `a95ef74` and cherry-pick/apply; branching from `a25526c` avoids re-transferring `89` already-reconciled Stage 7/8/9 files and keeps `a25526c` preserved as a clean ref!).

---

## 1. Execution Sequence Overview

The plan strictly follows a **data/state-first, UI-second, regression-last** sequence so no UI component is ever built on an unstable state model:

```mermaid
flowchart LR
    U1["Unit 1: Schema, Snapshot & Instruction/Timer Engines"]
    U2["Unit 2: Session Hook, Recovery & Completion Pipeline"]
    U3["Unit 3: Instruction Ladder, Workspace & Manual Timer UI"]
    U4["Unit 4: Active Timers Panel, Progress & Completion Confirmation"]
    U5["Unit 5: Recipe Details Desktop Side-by-Side Layout"]
    U6["Unit 6: Full Regression, E2E Suite & Documentation"]
    U1 --> U2 --> U3 --> U4 --> U5 --> U6
```

**Hard Global Constraints Across Every Unit:**
- Zero new npm dependencies (`package.json` / `package-lock.json` unchanged).
- Zero Dexie schema migration (`CookingBuddyDB` remains `v1`).
- Zero modification to `data/raw/IndianFoodDatasetCSV.csv` or existing `11` recipe chunks (`catalogueVersion: "1.1.0"`).
- Zero voice-assisted timer code, microphone UI, or speech API usage (deferred to V2).
- Zero AI attribution in source code, comments, UI, docs, or commit messages.
- Original Stage 7 worktree (`/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy`) and `feature/stage-7-cooking-studio-recovery` (`a25526c`) remain untouched.

---

## 2. Bounded Implementation Units

### Unit 1 — Optional Timer Label Schema, 1:1 Step Snapshot Builder, Instruction Engine & Timer Engine Updates

- **Objective:** Establish the complete, pure, deterministic TypeScript state layer for instruction-driven execution, legacy parallel-task session normalization, and manual instruction-linked timers before touching any React component.
- **Dependencies:** Approved decisions `S7-REV-Q1` through `S7-REV-Q4` + explicit implementation authorization.
- **Exact Files Expected to Change:**
  - `src/database/types.ts` — add optional `label?: string` to `TimerStateRecord`.
  - `src/database/schemas.ts` — add `label: z.string().trim().min(1).max(80).optional()` to `timerStateRecordSchema`.
  - `src/database/repositories/cookingSessionsRepository.ts` — remove hard dependency on DAG cycle checking for flat step snapshots (validate `steps.length >= 1` and non-empty `tasks` while remaining compatible with legacy snapshots).
  - `src/services/cooking/instructionEngine.ts` (**CREATE**) — pure functions:
    - `buildInitialInstructionStates(steps)`
    - `finishInstruction(steps, states, stepId, nowIso)`
    - `skipInstruction(steps, states, stepId, nowIso)`
    - `undoInstruction(steps, states, stepId)`
    - `computeInstructionProgress(steps, states)` (`totalSteps`, `completedCount`, `skippedCount`, `remainingCount`, `completedPercent`, `skippedPercent`, `allDone`)
    - `getPreviousStepId(steps, currentStepId)` / `getNextStepId(steps, currentStepId)` / `getNextPendingStepId(steps, states, afterStepId)`
    - `normalizeSessionToInstructionModel(session)` (safe, non-destructive legacy parallel-task compatibility adapter)
  - `src/services/cooking/snapshotBuilder.ts` — build 1:1 step-backed flat execution units from `recipe.steps[]` (`taskId: step.stepId`, `dependsOn: []`, `durationSeconds: null`, `durationSource: 'unspecified'`); retain all D14 / S7-D6 allergy & ingredient metadata untouched.
  - `src/services/cooking/timerEngine.ts` — add optional `label?: string` parameter to `createTaskTimer` (alias `createStepTimer`); add `getTimerDisplayLabel(timer, steps)` fallback (`"Step N Timer"`); prune unused per-task stopwatch code if `S7-REV-Q1` Option A is approved.
  - `src/services/cooking/index.ts` — export `instructionEngine` APIs and updated `timerEngine` helpers.
  - `src/services/cooking/taskDagEngine.ts` — remove (or deprecate cleanly once all callers switch to `instructionEngine.ts`).
- **Tests Required:**
  - `src/services/cooking/instructionEngine.test.ts` (**CREATE**) — instruction progress math (completed vs skipped), 1-step & 45-step recipes, finish/skip/undo transitions, non-mutating navigation, legacy parallel-task & single-task session normalization (including active timer remapping).
  - Update `src/services/cooking/timerEngine.test.ts`, `src/services/cooking/snapshotBuilder.test.ts`, `src/services/backup/backupEngine.test.ts` (verify optional `timer.label` export/import round-trip + legacy backup import without `label`).
- **Acceptance Criteria:**
  - `npm run typecheck` passes on service/database layer (ignoring only Unit 2–4 UI callers until migrated, or verified via targeted Vitest runs).
  - All new & updated Unit 1 Vitest suites pass 100%; zero Dexie version bump.
- **Checkpoint & Rollback:** Commit or checkpoint Unit 1 cleanly once service tests pass; rollback requires zero DB or catalogue changes.

---

### Unit 2 — Session Hook (`useCookingSession.ts`) Refactor & Exactly-Once Completion Pipeline

- **Objective:** Rewire `useCookingSession.ts` onto `instructionEngine.ts` and manual instruction-linked timers, eliminating automatic completion triggers while preserving D12 ownership, D13 reload recovery, autosave retry queue, `Exit & Save`, `Exit Without Saving`, Stage 8 Cookbook sync, and Stage 9 `notificationSettings` live sync.
- **Dependencies:** Unit 1 complete and green.
- **Exact Files Expected to Change:**
  - `src/hooks/useCookingSession.ts`:
    - Normalize loaded/resumed sessions via `normalizeSessionToInstructionModel` on `activateSessionRecord` and `reloadReadOnlyFromDb` (preserving D14 immutable `recipeSnapshot`).
    - Replace task actions with instruction actions: `focusStep`, `goToPreviousStep`, `goToNextStep`, `finishStepById`, `skipStepById`, `undoStepById`.
    - Remove `triggerAutoCompleteRef` automatic completion on final step; expose `shouldPromptFinishCooking` / explicit `confirmFinishCooking()` delegating to existing atomic `completeCookingSession` (guarded by `completingRef` mutex).
    - Expose `createAndStartStepTimer(stepId, durationSeconds, label?)` without altering instruction completion status.
    - Keep `pauseStepTimer`, `resumeStepTimer`, `cancelStepTimer`, `snoozeExpiredTimer`, `dismissExpiredTimer`.
    - Update expired-timer screen-reader announcements & browser notifications to cite timer `label` / `"Step N"`.
    - Preserve `skipPreparation`, `resumeExistingActiveSession`, `pauseExistingAndStartNewSession`, `takeOverOwnership`, `adjustServings`, `pauseSession`, `resumeSession`, `exitCooking`, `exitWithoutSaving`, `enrichCompletedHistory`, `undoFinalTaskCompletion` (renamed/aliased cleanly), and `sessionNotes` CRUD.
- **Tests Required:**
  - Rewrite & expand `src/hooks/useCookingSession.test.ts`:
    - Finishing step 1..N advances instruction progress incrementally; finishing final step NEVER auto-completes without explicit confirmation.
    - Skipping a step updates `skippedCount` only and NEVER auto-completes.
    - Creating multiple timers across different steps and navigating freely keeps all timers ticking independently.
    - Timer expiry NEVER completes an instruction or opens completion confirmation.
    - Explicit `confirmFinishCooking()` executes `completeSession` strictly once (idempotent under concurrent calls) and stops/dismisses remaining timers.
    - D13 reload recovery restores running timers in `Paused` state at exact persisted `remainingSeconds`.
    - `exitWithoutSaving()` soft-deletes session + notes with zero history row.
    - Legacy parallel-task session loads and resumes with preserved progress and timers.
  - Update `tests/integration/cookingStudio.test.ts` and `tests/integration/database.test.ts`.
- **Acceptance Criteria:**
  - All hook and IndexedDB integration tests pass (`0` warnings, `0` unhandled rejections).
- **Checkpoint & Rollback:** Verify hook + DB integration green before starting UI units.

---

### Unit 3 — Left-Side Numbered Instruction Ladder, Main Instruction Workspace & Manual Timer Creator

- **Objective:** Build the three new core Cooking Studio UI components following the exact approved control order and visual states, and remove superseded task-DAG UI components.
- **Dependencies:** Unit 2 complete and green.
- **Exact Files Expected to Change:**
  - `src/features/cooking-studio/components/InstructionLadder.tsx` (**CREATE**) — vertical connected numbered rail (`>= 1024px`) + horizontal scrollable strip (`< 1024px`), 4 visual states (Completed green, Current golden, Upcoming muted, Skipped distinct dashed muted), timer presence dots, auto-scroll active node into view, full keyboard & ARIA semantics.
  - `src/features/cooking-studio/components/InstructionWorkspace.tsx` (**CREATE**) — exact vertical layout:
    1. Step header (`Step X of N`, status badge, neon-blue expired badge if linked timer expired) + legible instruction card + authored warnings/tips.
    2. Left-to-right **`Finish This Step`** | **`Skip This Step`** (or `Undo Completed` / `Undo Skipped` when already done) + optional **`Finish Cooking`** trigger once eligible after `Not yet`.
    3. Below: embedded **`StepTimerCreator`** (`"Need a timer for this step?"`).
    4. Below timer section: left-to-right **`Previous`** | **`Next`**.
  - `src/features/cooking-studio/components/StepTimerCreator.tsx` (**CREATE**) — default `5m` (`05:00`), quick presets `5m / 10m / 15m / 20m / 30m / 45m` (populate only, never auto-start), editable `Minutes` & `Seconds`, optional timer name input, explicit **`Start Timer`** button, inline validation, zero voice UI.
  - **REMOVE** `src/features/cooking-studio/components/ActiveTaskWorkspace.tsx` and `TaskTimerControls.tsx`.
- **Tests Required:**
  - Component tests in `src/features/cooking-studio/CookingStudioPage.test.tsx` (or focused `InstructionLadder.test.tsx` + `StepTimerCreator.test.tsx`):
    - Exact DOM control order in `InstructionWorkspace` (`Finish This Step`, `Skip This Step` → `"Need a timer for this step?"` → `Previous`, `Next`).
    - All 4 visual & ARIA states on `InstructionLadder`; clicking nodes navigates without altering status.
    - `StepTimerCreator` defaults to `5` min `0` sec; clicking each of the 6 presets updates draft without calling `onCreateAndStartTimer`; editing custom minutes/seconds + clicking `Start Timer` calls handler with exact seconds & optional label; invalid inputs show `role="alert"`.
- **Acceptance Criteria:**
  - All new component tests pass; WCAG 2.2 AA touch targets (`>= 44px`), labels, and reduced-motion rules verified.

---

### Unit 4 — Repurposed Active Timers Panel, Instruction Chef-Hat Progress, Final Completion Confirmation & Page Integration

- **Objective:** Complete the Cooking Studio page assembly by repurposing the right-hand slot into `ActiveTimersPanel`, updating `ChefHatProgressBar`, `CookingStudioHeader`, `TimerAlertStack`, `SkipTaskDialog`, and `SessionRecoveryErrorState`, and wiring the mandatory `"Are you ready to finish cooking?"` confirmation flow.
- **Dependencies:** Unit 3 complete and green.
- **Exact Files Expected to Change:**
  - `src/features/cooking-studio/components/ActiveTimersPanel.tsx` (**CREATE**) — replaces `ParallelTasksPanel.tsx` in the exact right-hand `1fr` slot; renders independent timer cards (name, `Step N` origin jump link, total duration, live remaining time, status badge, `.cb-task-expired-glow` on expiry, `Pause` / `Resume` / `Cancel` / `Dismiss` / `Snooze`); returns `null` when `0` timers exist.
  - **REMOVE** `src/features/cooking-studio/components/ParallelTasksPanel.tsx`.
  - `src/features/cooking-studio/components/ChefHatProgressBar.tsx` — instruction-based completed/skipped progress (removes `singleTaskInstructionProgress` workaround).
  - `src/features/cooking-studio/components/CookingStudioHeader.tsx` — timer count badge (`"N timers running"`), updated progress props, preserved `Ingredients` / `Instructions` / `Notes` drawers.
  - `src/features/cooking-studio/components/TimerAlertStack.tsx` — display timer label + `"Step N"` and `"View Step"` action.
  - `src/features/cooking-studio/components/SkipTaskDialog.tsx` — update prop/label for step context while preserving approved warning copy.
  - `src/features/cooking-studio/components/PreparationScreen.tsx` — display instruction count cleanly.
  - `src/features/cooking-studio/components/SessionRecoveryErrorState.tsx` — use `computeInstructionProgress` in `SessionCompletedView`.
  - `src/features/cooking-studio/components/index.ts` — update barrel exports.
  - `src/features/cooking-studio/CookingStudioPage.tsx` — integrate `InstructionLadder` + `InstructionWorkspace` + conditional `ActiveTimersPanel`, wire `"Are you ready to finish cooking?"` `ConfirmDialog` (`Not yet` / `Finish Cooking` with `isConfirming={studio.isCompleting}`), wire optional early-step-completion prompt per `S7-REV-Q3`, preserve Exit dialog & all drawers.
- **Tests Required:**
  - Complete `src/features/cooking-studio/CookingStudioPage.test.tsx` covering `ActiveTimersPanel` (empty collapse, simultaneous running & expired timers, `View Step`, Pause/Resume/Cancel/Dismiss/Snooze), `ChefHatProgressBar` instruction math, `"Are you ready to finish cooking?"` (`Not yet` vs `Finish Cooking` idempotency), `SessionCompletedView` + one-shot `CompletionCelebration`, and offline banner.
- **Acceptance Criteria:**
  - Full `npm run typecheck && npm run lint && npm run test` passes across all unit & component tests.

---

### Unit 5 — Recipe Details Desktop Side-by-Side Layout Correction

- **Objective:** Fix the desktop layout on `/recipes/:recipeId` so `Ingredients` sits on the left and `Allergy Information` sits on the right without wasted vertical whitespace, while stacking cleanly on `< 1024px`.
- **Dependencies:** Independent of Units 1–4, executed cleanly before final E2E verification.
- **Exact Files Expected to Change:**
  - `src/features/recipe-details/RecipeDetailsPage.tsx` — wrap `IngredientsSection` (`lg:col-span-7`) and `AllergyInformationSection` (`lg:col-span-5`) in responsive `grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8` (`data-testid="ingredients-allergy-grid"`).
  - `src/features/recipe-details/components/AllergyInformationSection.tsx` — adjust inner mapped allergens list to `grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2`.
  - `src/features/recipe-details/components/StickySectionNav.tsx` — preserve clean active-section highlighting when `#ingredients` and `#allergy-information` share the same desktop vertical band.
- **Tests Required:**
  - Update `src/features/recipe-details/RecipeDetailsPage.test.tsx` and `tests/e2e/recipe-details.spec.ts` to verify bounding-box geometry on desktop (`1440×900`: `Allergy Information` starts to the right of `Ingredients`, aligned vertically) and stacked geometry on mobile (`390×844`: `Allergy Information` below `Ingredients`), with zero horizontal overflow and all existing content intact.
- **Acceptance Criteria:**
  - All Recipe Details unit & Chromium E2E tests pass across `1440×900`, `768×1024`, and `390×844`.

---

### Unit 6 — Comprehensive E2E Suite, Full Stage 1–9 Regression & Documentation Closure

- **Objective:** Verify every functional, visual, accessibility, persistence, cross-tab, offline, and cross-stage requirement in real Chromium and close out development documentation cleanly.
- **Dependencies:** Units 1–5 complete and green.
- **Exact Files Expected to Change:**
  - `tests/e2e/cooking-studio.spec.ts` — rewrite & expand for the complete revised V1 test matrix (see `STAGE_7_ACCEPTANCE_CRITERIA_AND_TEST_MATRIX.md`).
  - `docs/DEVELOPMENT_LOG.md` & `docs/planning/STAGE_7_HANDOFF.md` — record revised Stage 7 implementation, exact verification counts, and commit hashes.
- **Verification Gate (ALL must pass with 0 errors / 0 warnings):**
  1. `npm run format:check`
  2. `npm run typecheck`
  3. `npm run lint`
  4. `npm run test` (all Vitest unit, hook, component, backup, and IndexedDB integration suites)
  5. `npm run build`
  6. `npm run test:e2e:chromium` (ALL Stage 1–9 E2E specs!)
  7. `PYTHONDONTWRITEBYTECODE=1 python3 -B -m unittest discover -s scripts/recipe-processing/tests -v` (`32/32`)
  8. Raw CSV SHA-256 (`273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`) & all `11/11` recipe chunk SHA-256 checksums
  9. AI attribution scan (`0` hits) & `git diff --check`
  10. Preservation audit confirming original Stage 7 worktree (`c18431e`, `78` entries), `feature/stage-7-cooking-studio-recovery` (`a25526c`), `develop` (`a95ef74`), `main` (`f49ba0a`), Stage 8 (`0ad0fc4`), and Stage 9 (`4a4bcd2`) remain untouched.
