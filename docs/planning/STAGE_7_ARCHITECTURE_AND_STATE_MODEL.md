# Cooking Buddy — Revised Stage 7 Architecture & State Model

- **Document ID:** CB-S7-ARCH-001
- **Version:** 2.0 (V1 Instruction-Driven Architecture Amendment)
- **Date:** 12 December 2026
- **Status:** Planning Baseline — Pending Product-Owner Review & Implementation Authorization
- **Reference Baselines Verified:** `develop` @ `a95ef74`, `feature/stage-7-cooking-studio-recovery` @ `a25526c`, original `feature/stage-7-cooking-studio` @ `c18431e` (`78` uncommitted entries, untouched).

---

## 1. Architecture Comparison (Current Recovery Implementation vs. Revised V1 Architecture)

| Dimension | Current Recovery Build (`a25526c`) | Revised V1 Architecture | Impact / Compatibility |
| :--- | :--- | :--- | :--- |
| **Primary execution unit** | `SnapshotTask[]` (`1` task for `2,575` recipes; `19` curated multi-task DAG recipes) with nested `currentInstructionIndex` | `SnapshotStep[]` (`recipe.steps[]`, `1..45` instructions per recipe, median `13`, `2,575` multi-step recipes) | Directly solves `0%` progress & single-unit frustration across `99.27%` of catalogue |
| **Dependency & DAG engine** | `taskDagEngine.ts` (`832` lines: Kahn topological sort, `Waiting`/`Ready` unlocking, dependent-task Undo blocking) | **Replaced** by lightweight `instructionEngine.ts` (`~180` lines: pure step state transitions, instruction progress, zero dependencies, non-blocking Undo) | Dramatically lower complexity; zero DAG cycle or blocked-Undo deadlocks |
| **Parallelism model** | Automatic parallel task cards (`ParallelTasksPanel.tsx`) + `curated_tasks.json` | User-controlled parallel **manual timers** (`ActiveTimersPanel.tsx`) linked to originating `stepId` | Matches real home-cooking mental model; zero fragile NLP/task inference |
| **Timer creation** | Collapsed `"Add optional countdown"` hidden on `stopwatchEligible: false` tasks; blank inputs | Inline `"Need a timer for this step?"` on every instruction; `5m` default, `5/10/15/20/30/45m` presets, editable Min/Sec, optional name, explicit `Start Timer` | Works identically on every instruction of every recipe; zero guessed recipe durations |
| **Per-task automatic stopwatch** | Active `stopwatchElapsedSeconds` + `stopwatchRunning` on `stopwatchEligible: true` tasks (`50` no-cook exceptions) | **Recommended removal** of visible per-task stopwatch UI (`S7-REV-Q1`); retain silent session-level `activeDurationSeconds` for `cookingHistory` | Removes artificial timed-vs-action-only classification while keeping accurate history duration |
| **Progress calculation** | `completedTasks / totalTasks` (single-task recipes stuck at `0%` until finish) | `completedSteps / totalSteps` with separate `skippedSteps / totalSteps` muted segment; Chef-Hat tracks `completedPercent` | Honest, incremental progress on every instruction |
| **Left navigation** | None (only `Instructions` drawer) | Left-side numbered `InstructionLadder` (`1..N`, green / golden / muted / distinct skipped) on desktop; horizontal rail on mobile/tablet | Instant orientation & non-destructive random-access step navigation |
| **Completion flow** | Immediate auto-completion on final task finish (`UX-D1`) with zero confirmation dialog | Explicit `"Are you ready to finish cooking?"` (`Not yet` / `Finish Cooking`) modal restoring Blueprint §8.4 | Eliminates accidental completions while preserving exactly-once atomic history persistence |
| **Database schema (`CookingBuddyDB`)** | Dexie `v1` (`16` tables, `cookingSessions` + `cookingHistory` + `sessionNotes` + `databaseMetadata`) | **100% RETAINED (`v1`, ZERO migration)** — `taskStates` keyed by `stepId`, `timerStates[].taskId = stepId`, optional `timerStates[].label?: string` | Zero migration risk; Stage 8 & Stage 9 & D11 JSON backups remain 100% compatible |
| **Recipe Catalogue (`1.1.0`)** | `2,594` recipes with lossless segmented `recipe.steps[]` + `19` curated `tasks[]` | **100% RETAINED (`1.1.0`, ZERO regeneration)** — `snapshotBuilder.ts` maps `recipe.steps[]` 1:1 into flat zero-dependency execution units | Zero churn across `11` JSON chunks (`~287k` lines); raw CSV untouched |
| **Cross-tab D12, Recovery D13, Audio D10** | `sessionLockManager.ts`, `timerEngine.ts`, `timerAudioService.ts`, `browserNotifications.ts`, `useScreenWakeLock.ts` | **100% REUSED** (only updating alert/notification labels from `"Task X"` to `"Step X"` / timer `label`, and pruning unused stopwatch helpers if `S7-REV-Q1` approved) | Preserves all battle-tested reliability, monotonic clock safety, and fencing tokens |
| **Recipe Details (`/recipes/:recipeId`)** | `IngredientsSection` stacked vertically above `AllergyInformationSection` on desktop | Responsive desktop 2-column grid (`Ingredients` left, `Allergy Information` right; stacked on `< 1024px`) | Resolves desktop whitespace & aligns allergen safety next to ingredients |

---

## 2. Formal State Machines & Transition Guards

### 2.1 Session Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> loading
    loading --> invalid_session: "Invalid/mismatched ?sessionId"
    loading --> recipe_unavailable: "Recipe missing from catalogue"
    loading --> corrupted_snapshot: "Zod snapshot validation fails"
    loading --> storage_unavailable: "IndexedDB unavailable"
    loading --> active_conflict: "Fresh entry + existing Active session"
    loading --> preparing: "Fresh entry + no Active session"
    loading --> ready: "Valid ?sessionId resume (skips prep)"

    preparing --> ready: "10s countdown ends OR Skip & Start Cooking (creates DB row)"
    preparing --> [*]: "Back to Recipe Details (0 DB rows created)"

    active_conflict --> ready: "Resume Existing Session"
    active_conflict --> preparing: "Pause Existing & Start New (atomic rw tx)"

    ready --> ready: "Step Finish/Skip/Undo, Navigate, Timer CRUD, Pause/Resume Session"
    ready --> confirming_finish: "Final step finished OR Finish Cooking clicked"
    confirming_finish --> ready: "Not yet (session & timers stay active)"
    confirming_finish --> completed: "Finish Cooking (atomic completeSession — exactly once)"

    ready --> [*]: "Exit & Save (Paused in DB) OR Exit Without Saving (soft-deleted, 30d recovery)"
    completed --> ready: "Optional Undo & Return to Cooking (atomic reopen)"
```

### 2.2 Per-Instruction State Machine

Each instruction `stepId ∈ snapshot.steps` has a durable status stored in `session.taskStates[stepId]`:

- **`Ready` (UI label: Upcoming / Current):** Not yet completed or skipped (`completedAt: null`, `skippedAt: null`).
- **`Completed` (UI label: Completed):** Explicitly marked done via **`Finish This Step`** (`completedAt: IsoTimestamp`, `skippedAt: null`).
- **`Skipped` (UI label: Skipped):** Explicitly skipped after confirmation via **`Skip This Step`** (`skippedAt: IsoTimestamp`, `completedAt: null`).

*(Note: `Waiting` and `Active` from the legacy DAG enum are never emitted for new sessions; the legacy read adapter normalizes `Waiting` / `Active` cleanly to `Ready`.)*

| Event | Precondition | Next Instruction State | Side Effects |
| :--- | :--- | :--- | :--- |
| **`navigate(targetStepId)`** (Ladder, `Previous`, `Next`, Timer `View Step`) | `targetStepId ∈ snapshot.steps` | **Unchanged** | Updates `currentTaskId = targetStepId`; autosaves cursor if owner; **never** alters any timer or step status |
| **`finishStep(stepId)`** | `isOwner && session.status === 'Active'` | `Completed` (`completedAt = now`, `skippedAt = null`) | Handles step-linked timers per approved `S7-REV-Q3` policy; recalculates Chef-Hat progress; if final completion condition met (`S7-REV-Q2`), opens `"Are you ready to finish cooking?"` dialog; otherwise advances focus to next `Ready` step (if any); autosaves |
| **`skipStep(stepId)`** (after confirmation) | `isOwner && session.status === 'Active'` | `Skipped` (`skippedAt = now`, `completedAt = null`) | Handles step-linked timers per `S7-REV-Q3`; recalculates Chef-Hat progress (`skippedCount++`, `completedPercent` unchanged); advances focus to next `Ready` step (if any); **never** directly completes recipe; autosaves |
| **`undoStep(stepId)`** | `isOwner && session.status === 'Active'` and status is `Completed` or `Skipped` | `Ready` (`completedAt: null`, `skippedAt: null`) | Recalculates Chef-Hat progress; focuses `stepId`; never blocked by dependencies; autosaves |
| **Timer expiry on `stepId`** | Timer reaches `0` | **Unchanged** | Transitions **only** timer to `Expired`; triggers sound/visual/neon-blue alert; **NEVER** marks `stepId` Completed or opens finish confirmation |

### 2.3 Manual Instruction-Linked Timer State Machine

Every timer lives in `session.timerStates[timerId]` with strict `taskId = originatingStepId` and optional `label?: string`:

```mermaid
stateDiagram-v2
    [*] --> Running: "Start Timer (explicit user action, 1s..86400s, linked to stepId)"
    Running --> Paused: "User Pause OR Pause Session OR Exit & Save OR D13 Reload Recovery OR Take Over"
    Paused --> Running: "User Resume (requires session Active + owner)"
    Running --> Expired: "Monotonic remainingMs <= 0"
    Expired --> Running: "Snooze (+snoozeDurationSeconds, snoozeCount++)"
    Expired --> Dismissed: "Explicit Acknowledge / Dismiss"
    Running --> [*]: "Cancel (deleted from timerStates)"
    Paused --> [*]: "Cancel (deleted from timerStates)"
    Expired --> [*]: "Cancel OR Session Finish Cooking"
    Running --> Dismissed: "Session Finish Cooking (or step finish if S7-REV-Q3 Option T1)"
    Paused --> Dismissed: "Session Finish Cooking (or step finish if S7-REV-Q3 Option T1)"
```

### 2.4 Explicit Invalid Transitions & Hard Safeguards

| Invalid Transition / Hazard | Enforcement Safeguard |
| :--- | :--- |
| Creating a timer without a valid `stepId` (standalone timer) | `createStepTimer` validates `validStepIds.has(stepId)` and throws on unknown/empty `stepId`. |
| Creating a `0s`, negative, fractional, `> 59s` seconds field, or `> 24h` timer | Form validation + `createStepTimer` integer range check `1 <= durationSeconds <= 86400`. |
| Preset button silently auto-starting a timer | Clicking `5/10/15/20/30/45m` mutates draft form state only; timer creation occurs exclusively inside explicit `Start Timer` submit handler. |
| Timer expiry auto-completing an instruction or recipe | `tickTimers` exclusively mutates `timerStates`; zero coupling to `finishStep` or `completeCookingSession`. |
| Step navigation mutating completion status or timers | `focusStep` / `goToPreviousStep` / `goToNextStep` mutate `currentTaskId` only; `timerEngineState` and `taskStates` are untouched. |
| Non-owner tab mutating steps, timers, servings, notes, or finishing session | UI disables all mutating controls when `!isOwner` AND persistence layer enforces D12 `(ownerTabId, fencingToken)` + D05 `expectedRevision` atomically inside Dexie `rw` transactions. |
| Completing a recipe twice (double-click / race) | Triple guard: `ConfirmDialog` `isConfirming` lock + `completingRef.current` mutex + atomic Dexie transaction checking `existing.status !== 'Completed'` and `unique_history_per_session`. |
| User trapped after clicking **`Not yet`** on `"Are you ready to finish cooking?"` | Whenever the final step is completed (or all steps are terminal), an explicit **`Finish Cooking`** button becomes visible in the workspace/header to reopen the confirmation dialog on demand. |
| Subtracting wall-clock `Date.now()` after browser restart / crash | D13 `recoverTimersAfterReload` restores exact persisted `remainingSeconds` in `Paused` state with empty monotonic anchors—never computes `Date.now() - lastSavedAt`. |
| `Exit Without Saving` leaving a `cookingHistory` row or orphan active session | Calls existing `cookingSessionsRepository.softDeleteSession` which atomically soft-deletes the unfinished session + active `sessionNotes` into `recentlyDeleted` (30-day recovery) with zero `cookingHistory` writes. |

---

## 3. Component & Module Architecture Matrix

### 3.1 Services & Hooks (`src/services/cooking/`, `src/hooks/`)

| Module | Disposition | Exact Role in Revised Architecture |
| :--- | :--- | :--- |
| `src/services/cooking/instructionEngine.ts` | **CREATE** | Replaces `taskDagEngine.ts` at runtime: `buildInitialInstructionStates`, `finishInstruction`, `skipInstruction`, `undoInstruction`, `computeInstructionProgress`, `getAdjacentStepId`, `getNextPendingStepId`, `normalizeSessionToInstructionModel` (legacy adapter). |
| `src/services/cooking/taskDagEngine.ts` | **RETAIN MINIMAL COMPATIBILITY OR REMOVE** | See §4 Alternative A2: retain minimal `validateTaskDag` shim only if `cookingSessionsRepository.ts` / legacy snapshot tests still call it, OR update `cookingSessionsRepository.ts` to validate `steps.length >= 1` cleanly and remove DAG runtime code entirely (recommended). |
| `src/services/cooking/timerEngine.ts` | **MODIFY (LIGHT)** | Retain 100% of monotonic countdown engine (`createTaskTimer` → add optional `label?: string`, `startTimer`, `tickTimers`, `pauseTimer`, `resumeTimer`, `cancelTimer`, `snoozeTimer`, `dismissTimerAlert`, `recoverTimersAfterReload`, `getRemainingTimersForTask`, `hasExpiredTimerForTask`, `resolveTimersForTask`, `formatTimerDuration`). Remove dead stopwatch helpers if `S7-REV-Q1` approves removing per-task stopwatches. |
| `src/services/cooking/snapshotBuilder.ts` | **MODIFY (LIGHT)** | Map `recipe.steps[]` 1:1 into flat zero-dependency `snapshot.tasks[]` (`taskId: step.stepId`, `dependsOn: []`, `durationSeconds: null`, `durationSource: 'unspecified'`). Preserve all D14 & S7-D6 allergy/ingredient snapshot logic untouched. |
| `src/services/cooking/sessionLockManager.ts` | **RETAIN UNCHANGED** | Complete D12 Web Locks + `localStorage` + IndexedDB fencing token manager. |
| `src/services/cooking/timerAudioService.ts` | **RETAIN UNCHANGED** | Complete D10 Web Audio synthesis (`classic_bell`, `gentle_chime`, `kitchen_buzzer`) + volume + autoplay detection. |
| `src/services/cooking/browserNotifications.ts` | **RETAIN UNCHANGED** | Complete D10 explicit opt-in browser notification helper. |
| `src/hooks/useScreenWakeLock.ts` | **RETAIN UNCHANGED** | Complete Screen Wake Lock management. |
| `src/hooks/useCookingSession.ts` | **MODIFY** | Swap `taskDagEngine` calls for `instructionEngine`; remove auto-complete-on-final-task trigger (`triggerAutoCompleteRef`); expose `finishStepById`, `skipStepById`, `undoStepById`, `focusStep`, `goToPreviousStep`, `goToNextStep`, `createAndStartStepTimer(stepId, durationSeconds, label?)`, `requestFinishConfirmation` / `completeCookingSession`; update expired timer announcements from `"Task X"` to `"Step X"` / timer label; retain 100% of D12 ownership, D13 recovery, autosave retry queue, `exitCooking`, `exitWithoutSaving`, `enrichCompletedHistory`, `notifySameTabCookbookChange`, and live `notificationSettings` sync. |

### 3.2 Cooking Studio UI Components (`src/features/cooking-studio/`)

| Component | Disposition | Exact Role in Revised Architecture |
| :--- | :--- | :--- |
| `CookingStudioPage.tsx` | **MODIFY** | Wire `InstructionLadder` + `InstructionWorkspace` + conditional `ActiveTimersPanel`; add mandatory **`"Are you ready to finish cooking?"`** confirmation dialog (`Not yet` / `Finish Cooking`); keep Exit dialog (`Continue Cooking`, `Exit & Save`, `Exit Without Saving`), Skip dialog, and all drawers. |
| `components/InstructionLadder.tsx` | **CREATE** | Left-edge vertical connected numbered stepper (`>= 1024px`) & horizontal scrollable rail (`< 1024px`) with 4 visual states (green Completed, golden Current, muted Upcoming, dashed muted Skipped) + subtle timer dots + keyboard/ARIA support. |
| `components/InstructionWorkspace.tsx` | **CREATE (REPLACES `ActiveTaskWorkspace.tsx`)** | Clean focused instruction card with exact required control order: (1) `Finish This Step` / `Skip This Step` (or `Undo` when already done), (2) embedded `StepTimerCreator` (`"Need a timer for this step?"`), (3) `Previous` / `Next`. |
| `components/StepTimerCreator.tsx` | **CREATE (REPLACES `TaskTimerControls.tsx`)** | Manual timer creation UI: default `5 min`, quick presets (`5m`, `10m`, `15m`, `20m`, `30m`, `45m`), editable `Minutes` & `Seconds`, optional timer name, explicit `Start Timer` button, inline validation, zero voice UI. |
| `components/ActiveTimersPanel.tsx` | **CREATE (REPLACES `ParallelTasksPanel.tsx`)** | Repurposes the exact right-hand `1fr` slot to render independent cards for all user-created timers (name, originating `Step N` link, total duration, remaining time, status, neon-blue `.cb-task-expired-glow` on expiry, `Pause` / `Resume` / `Cancel` / `Dismiss` / `Snooze`). Returns `null` when `0` timers exist. |
| `components/ActiveTaskWorkspace.tsx` | **REMOVE** | Superseded cleanly by `InstructionWorkspace.tsx`. |
| `components/ParallelTasksPanel.tsx` | **REMOVE** | Superseded cleanly by `ActiveTimersPanel.tsx`. |
| `components/TaskTimerControls.tsx` | **REMOVE** | Superseded cleanly by `StepTimerCreator.tsx`. |
| `components/ChefHatProgressBar.tsx` | **MODIFY (LIGHT)** | Switch to instruction-based progress (`completedSteps / totalSteps` + separate muted `skippedSteps` segment); remove `singleTaskInstructionProgress` prop. |
| `components/CookingStudioHeader.tsx` | **MODIFY (LIGHT)** | Update badge wording (`"1 timer running"` / `"2 timers running"`), pass instruction progress to `ChefHatProgressBar`, optionally surface **`Finish Cooking`** trigger once all steps/final step are completed after `Not yet`. |
| `components/TimerAlertStack.tsx` | **MODIFY (LIGHT)** | Display timer `label` + `"Step N"` (instead of `"Task N"`) and button label `"View Step"` (navigating to originating `stepId`). |
| `components/SkipTaskDialog.tsx` | **MODIFY (LIGHT)** | Accept `stepOrder` (replacing `taskOrder`) and preserve Blueprint §8.2 warning copy (see `S7-REV-Q4`). |
| `components/SessionRecoveryErrorState.tsx` | **MODIFY (LIGHT)** | Compute `SessionCompletedView` summary counts via `computeInstructionProgress` (supporting both new and legacy sessions); keep `CompletionCelebration`, post-cooking rating/note enrichment, and safe recovery link. |
| `components/PreparationScreen.tsx` | **RETAIN (TINY COPY TWEAK)** | Preserve 10-second countdown, `Skip & Start Cooking`, and `Back to Recipe Details`; display instruction count cleanly without task-count jargon. |
| `components/CookingIngredientsPanel.tsx` | **RETAIN UNCHANGED** | Preserved S7-D2 serving scaling (`1–100`) & snapshot allergies. |
| `components/RecipeStepsDrawer.tsx` | **RETAIN UNCHANGED** | Preserved full instructions drawer (highlight `activeStepId`). |
| `components/SessionNotesDrawer.tsx` | **RETAIN UNCHANGED** | Preserved session-scoped notes CRUD. |
| `components/CrossTabLockBanner.tsx` | **RETAIN UNCHANGED** | Preserved D12 read-only & Take Over banner. |
| `components/ActiveSessionConflictDialog.tsx` | **RETAIN UNCHANGED** | Preserved S7-D5 Resume vs Pause & Start New dialog. |
| `components/CompletionCelebration.tsx` + `celebrationRegistry.ts` | **RETAIN UNCHANGED** | Preserved one-shot Canvas 2D confetti + ribbons & reduced-motion emblem. |

### 3.3 Recipe Details UI Components (`src/features/recipe-details/`)

| Component | Disposition | Exact Role |
| :--- | :--- | :--- |
| `RecipeDetailsPage.tsx` | **MODIFY (LIGHT)** | Wrap `IngredientsSection` (`lg:col-span-7`) and `AllergyInformationSection` (`lg:col-span-5`) in responsive side-by-side desktop grid (`grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8`). |
| `components/AllergyInformationSection.tsx` | **MODIFY (LIGHT)** | Refine inner allergen cards grid (`sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2`) to look crisp inside the desktop right column. |
| `components/StickySectionNav.tsx` | **MODIFY (LIGHT)** | Ensure clicking `#allergy-information` on desktop side-by-side layout maintains clean active-tab highlighting without immediate scroll-observer snap-back to `#ingredients`. |
| `components/IngredientsSection.tsx` & `InstructionsSection.tsx` | **RETAIN UNCHANGED** | Preserved UX-D5 compact bullet ingredients & numbered instructions from shared `recipe.steps[]`. |

---

## 4. Technical Alternatives Evaluated & Risks

### Alternative A1 — State Storage Model (`v1` Adapter vs. `v2` Schema Migration)
- **Option P1 (Recommended):** Keep `CookingBuddyDB` at Dexie `v1` (`sessionDataVersion: 1`, `snapshotVersion: 1`); store instruction states in `session.taskStates` keyed by `stepId`, store `currentStepId` in `session.currentTaskId`, store `originatingStepId` in `timerStates[id].taskId`, and add strictly optional `label?: string` to `TimerStateRecord`.
  - *Pros:* Zero Dexie migration, zero Stage 9 backup format bump, zero repository breakage, 100% compatibility with Stages 2C/8/9.
  - *Cons:* Persisted DB field names retain `taskStates` / `currentTaskId` / `taskId` internally (while runtime TypeScript domain APIs use clear `instruction` / `step` naming).
- **Option P2 (Rejected):** Bump Dexie to `v2`, add `instructionStates` & `currentStepId` columns, migrate existing records, update `backupSchema.ts` to `schemaVersion: 2`.
  - *Pros:* Field names on disk say `step` instead of `task`.
  - *Cons:* Violates "do not introduce unnecessary migrations", creates backup incompatibility with Stage 9 exports, and increases regression surface across 16 tables for zero user-facing benefit.

### Alternative A2 — Catalogue `1.1.0` Handling (`Retain` vs. `Regenerate`)
- **Option C1 (Recommended):** Keep `catalogueVersion: "1.1.0"` and all `11` recipe JSON chunks byte-identical (`recipe.steps[]` is already 100% lossless across all `2,594` recipes). `snapshotBuilder.ts` builds flat 1:1 step execution units directly from `recipe.steps[]` and ignores `recipe.tasks[]` / `curated_tasks.json`.
  - *Pros:* Zero catalogue diff (`0` bytes changed across `11` chunks), `32/32` Python tests remain green, zero risk to raw CSV or Settings version assertions.
  - *Cons:* `recipe-data/tasks/curated_tasks.json` (`~15 KB`) remains present on disk as an unused historical artifact unless cleaned up later.
- **Option C2 (Alternative):** Strip `curated_tasks_definitions.py`, regenerate all `11` chunks with 1:1 step-tasks, update `manifest.json` (`1.2.0`) and Settings tests.
  - *Pros:* Removes unused `curated_tasks.json`.
  - *Cons:* Massive ~280,000-line JSON diff across 11 chunks + manifest + Settings tests with zero runtime improvement.

### Key Technical Risks & Mitigations
1. **Desktop Horizontal Width Budget (`1024px`–`1280px`) with 3 Columns (`Ladder + Main + Timers`):**
   - *Risk:* When a timer is active on a `1024px` laptop screen, `64px ladder + main + 280px timer panel` leaves `~620px` for Main—could feel cramped if padding/button rows wrap awkwardly.
   - *Mitigation:* Use `lg:grid-cols-[56px_minmax(0,2fr)_minmax(260px,1fr)]` with compact `gap-4` at `1024px` and `gap-5` at `>= 1280px`; test explicitly at `1024×768`, `1280×800`, and `1440×900` in Playwright with zero horizontal overflow.
2. **Legacy Parallel-Task Sessions in IndexedDB or Imported Backups:**
   - *Risk:* A previously started session from `a25526c` has `taskStates` keyed by `task-1` (covering 8 steps) or `task-cook-pumpkin`, not `step-1..step-8`.
   - *Mitigation:* Dedicated pure `normalizeSessionToInstructionModel()` adapter (detailed in `STAGE_7_MIGRATION_AND_COMPATIBILITY_ANALYSIS.md`) preserves all progress and remaps running/paused timers cleanly to their originating `stepId` without mutating `recipeSnapshot` or losing data.
3. **Long Instruction Ladders (`45` steps max in catalogue):**
   - *Risk:* Rendering 45 vertical nodes could elongate the page past the main card or obscure the active step.
   - *Mitigation:* Cap desktop ladder height with `lg:sticky lg:top-20 lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto` and auto-scroll the active step node into view (`block: 'nearest'`).
4. **D13 Hard-Crash Timer Recovery Limitation (Honest V1 Constraint):**
   - *Cannot be solved perfectly in browser-only V1:* As documented in D13, timers cannot run or ring while a browser tab is closed, killed, or OS-suspended; recovery after a crash restores exact last persisted `remainingSeconds` (autosaved every `~5s` while running) in `Paused` state rather than guessing wall-clock deltas. Communicated permanently via Blueprint §8.4 notice.
