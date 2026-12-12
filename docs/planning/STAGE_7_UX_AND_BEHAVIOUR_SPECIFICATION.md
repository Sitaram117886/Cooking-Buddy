# Cooking Buddy — Stage 7 UX & Behaviour Specification (Cooking Studio)

- **Document ID:** CB-S7-UX-001
- **Date:** 12 December 2026
- **Status:** Approved — Authoritative Stage 7 UX Amendment Specification (`S7-UX-D1`–`S7-UX-D5` Approved 12 December 2026)
- **Subordinate to:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, `docs/decisions/STAGE_6_DECISION_LOG.md`, `docs/decisions/STAGE_7_DECISION_LOG.md`

---

## 1. Preserved Elements & Hard Boundaries

### 1.1 Preserved Three Reference Sections (Approved — Do Not Redesign)
- **Ingredients** (`CookingIngredientsPanel`): Dynamic `1–100` scaling from immutable `recipeSnapshot`, measurement units, allergy & D02 dislike cues.
- **Instructions** (`RecipeStepsDrawer`, labelled **`Instructions`**): Full readable recipe instructions with active-step highlight and Hindi/English provenance preserved.
- **Notes** (`SessionNotesDrawer`, labelled **`Notes`**): Strictly session/history-scoped notes (`S7-D4`), never modifying recipe-wide `personalNotes`.
- All three remain accessible in their existing header drawer bar without interrupting running timers or stopwatches.

### 1.2 Removed Concept (Approved)
- **Remove the permanent right-side instruction list (`Instructions Outline`) completely.**
- Remove the redundant `ActiveTasksStrip` top bar once the dedicated Parallel Tasks panel owns active/background parallel task cards (avoids duplicate parallel UI clutter on desktop; on narrow screens the parallel panel adapts cleanly below or as a compact collapsible rail above/below the main task).
- Remove unused `SessionCompletionDialog.tsx` (replaced by `UX-D1` automatic completion + `SessionCompletedView`).

### 1.3 Preserved Approved Stage 7 Architecture
- Task-linked timers only (`S7-D1`, zero standalone timers, zero invented durations).
- `1–100` active-session serving scaling from immutable `recipeSnapshot` (`S7-D2`, `D14`, `S7-D6`).
- Web Audio synthesis (`S7-D3`, `D10`) + explicit-click browser notifications.
- Atomic completion into `cookingHistory` + `sessionNotes` (`S7-D4`), automatic completion with **no Finish Cooking button** (`UX-D1`), and safe final-task Undo (`reopenCompletedSessionForFinalTaskUndo`).
- `D12` cross-tab ownership (Web Locks → `localStorage` → `indexeddb_only` + fencing tokens + cooperative Take Over).
- `D13` monotonic `performance.now()` timing + `~5s` checkpoints + crash recovery in `Paused` state without `Date.now()` deltas.
- `UX-D2` lossless segmentation (`catalogueVersion: 1.1.0`, `19` curated multi-task recipes) and `UX-D5` Recipe Details compact bullet ingredients + numbered instructions.
- Verbatim Blueprint §8.4 browser-close/device-lock notice and active-session offline banner.

---

## 2. Dynamic Main-Task & Parallel-Task Workspace Layout

### 2.1 Desktop (`>= 1024px`) — Approximate 2:1 Ratio
- **When parallel or other workable/background tasks exist:** Two-column workspace using `lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]` (~67% Main Task / ~33% Parallel Tasks panel).
- **When zero parallel/other non-completed tasks exist** (e.g., single-task recipes or when only the final task remains): Main task expands smoothly to occupy the primary workspace width (`S7-UX-D3` Option A — Approved).

### 2.2 Tablet (`640px–1023px`) & Mobile (`< 640px`)
- Single-column stacked layout:
  - **Main Task** occupies full width first for maximum readability while cooking.
  - **Parallel Tasks** renders directly below (or compact sticky/scrollable summary cards when an expired or running parallel timer exists so expiry alerts are immediately visible without hunting) — zero horizontal overflow, all interactive controls `>= 44×44px`.

### 2.3 Main Task Block Contents
- Step / task number (`Task 2 of 4` or step indicator for single-task recipes) & clear Task Name.
- Task status badge (`Active`, `Ready`, `Waiting`, plus prominent `Timer Expired` indicator when any linked timer is `Expired`).
- Full focused instruction text (spacious, legible kitchen typography; with `Previous Instruction` / `Next Instruction` when a task contains multiple segmented steps).
- Live countdown timer(s) and/or eligible task stopwatch (`UX-D3`) with clear status (`Running`, `Paused`, `Expired`) and accessible Pause / Resume / Reset / Add optional countdown controls.
- Primary actions:
  - `Start Task` (when `Ready`)
  - **`Next`** (moves focus to the next workable task without stopping or completing the current task; moves active current task into the parallel panel)
  - **`Complete Task`** (prominent positive action; triggers Early Completion Confirmation if any linked countdown still has remaining time)
  - **`Skip Task`** (triggers explicit Skip Confirmation dialog)
  - `Undo` (only when `Completed`/`Skipped` and no dependent task has started/finished)

### 2.4 Parallel Tasks Panel Contents
- Shows **only** relevant non-focused tasks:
  - **Priority 1:** `Expired` tasks (pinned to top of panel with neon-blue blinking glow).
  - **Priority 2:** Other `Active` tasks (running or paused countdowns/stopwatches).
  - **Priority 3:** Other `Ready` tasks (available to start in parallel).
  - **Declutter rule:** `Completed` and `Skipped` tasks are **excluded** from the active parallel panel (accessible in a collapsed `"Completed (N)"` toggle or via Instructions/Progress summary if Undo is needed — never cluttering active cooking). `Waiting` tasks are shown only as a compact collapsed `"Up Next (Waiting)"` disclosure when desired, never mixed into active parallel cards.
- Each compact parallel task card displays:
  - Step/task number + Task name.
  - Live countdown or elapsed stopwatch time (`tabular-nums`).
  - Status indicator (`Running`, `Paused`, `Ready`, `Expired`).
  - **Switch to Main** click target (entire card header/body promotes task to Main workspace).
  - **Compact inline controls** (`stopPropagation` isolated): Pause / Resume (for running/paused timer or stopwatch), Quick Dismiss / Complete on expired card where appropriate.

### 2.5 Dynamic Task Transitions & Smooth Animations
- **Scenario (Boil Rice → Cut Vegetables → Boil Water):**
  1. Initially `Boil Rice` occupies the Main workspace (countdown running).
  2. User presses **`Next`** or activates `Cut Vegetables`:
     - `Cut Vegetables` promotes into the Main workspace.
     - `Boil Rice` smoothly transitions into the Parallel Tasks panel (its countdown continues uninterrupted).
  3. User advances to `Boil Water`:
     - `Boil Water` becomes the Main task; previously active tasks (`Boil Rice`, `Cut Vegetables`) remain visible in the Parallel panel with independent timers.
  4. Clicking any task in the Parallel panel swaps it smoothly back into the Main workspace and moves the previous active Main task into the Parallel panel.
- **Animation Architecture (Zero New Dependencies):**
  - CSS Grid/Flex width transition (`250ms cubic-bezier(0.22, 1, 0.36, 1)`) + lightweight FLIP (`getBoundingClientRect` transform-only GPU transition) or native `document.startViewTransition` with CSS fallback.
  - **Hard Rule:** Animation is purely visual and **never** controls timer math, tick intervals, or task-state transitions. Under `prefers-reduced-motion: reduce`, transitions resolve instantaneously (`0ms`).

---

## 3. Complete Task & Timer State-Transition Model

### 3.1 Task Lifecycle States
- `Waiting` → `Ready` (when all `dependsOn` tasks reach `Completed` or `Skipped`).
- `Ready` → `Active` (on explicit `Start Task`, or single-root initial auto-start per `UX-D3`, or when starting a timer on a `Ready` task).
- `Ready | Active` → `Completed` (ONLY via explicit user `Complete Task` — plus Early Completion Confirmation if any linked countdown has `remainingSeconds > 0` in `Running`/`Paused` state).
- `Ready | Active` → `Skipped` (ONLY via explicit user `Skip Task` + Skip Confirmation dialog).
- `Completed | Skipped` → `Ready` (via `Undo`, allowed iff zero direct/transitive dependents have started or finished).

### 3.2 Timer Lifecycle States (Per Timer Linked to `taskId`)
- `Idle` → `Running` (creates monotonic `performance.now()` anchor; marks task `startedAt`).
- `Running` → `Paused` (freezes exact monotonic `remainingSeconds`; drops anchor).
- `Paused` → `Running` (re-anchors `performance.now()` from frozen `remainingSeconds`).
- `Running` → `Expired` (when `remainingMs <= 0`: sets `remainingSeconds: 0`, `status: 'Expired'`, triggers neon-blue glow on linked task, repeating Web Audio alert, `TimerAlertStack` card, and optional browser notification — **NEVER completes task or session**).
- `Expired` → `Running` (via isolated `Snooze` using `notificationSettings.snoozeDurationSeconds`; clears neon-blue glow for this timer until snooze expires).
- `Expired` → `Dismissed` (via explicit `Dismiss` OR automatically when the user explicitly completes/skips the owning `taskId`).
- `Running | Paused` → `Dismissed` with `remainingSeconds: 0` (ONLY after user confirms Early Completion or Skip on the owning `taskId`).

### 3.3 Timer & Task Independence Invariants
1. Switching Main task (`focusTask` / `Next`) **never** pauses, resets, or completes any timer or task.
2. Pausing/resuming/snoozing/dismissing timer `T1` **never** affects timer `T2` on another task.
3. Completing/skipping task `A` resolves **only** timers whose `timer.taskId === A`, leaving all timers on parallel task `B` untouched.
4. Timer operation lives in `useCookingSession` refs/engine, completely independent of which task is mounted in `ActiveTaskWorkspace` vs `ParallelTasksPanel`.

---

## 4. Neon-Blue Expiry Glow (Mandatory Specification)

When **any** timer linked to `taskId` has `status === 'Expired'` (and `taskId` is not terminal):
- **Visual effect:** The owning task card (whether in the Main workspace OR the Parallel panel) receives class `cb-task-expired-glow`:
  - Neon-blue border (`#0ea5e9` ↔ `#38bdf8`) + soft-to-bright luminous outer glow (`box-shadow: 0 0 0 2px rgba(14,165,233,0.45), 0 0 18px rgba(56,189,248,0.55)`).
  - Pure CSS `@keyframes cb-neon-blue-pulse` (`1.0s ease-in-out infinite`): `0%` softer blue → `50%` (`0.5s`) brighter neon-blue glow → `100%` (`0.5s`) back to softer blue.
- **Per-Task Independence:** Computed purely per task (`hasExpiredTimer(taskId, timerStates)`). If 2+ tasks expire simultaneously, **every** expired task pulses independently with zero suppression.
- **Lifecycle:** Starts immediately when timer enters `Expired`; stops immediately when all expired timers for that task are `Dismissed`, `Snoozed`, or the task is explicitly `Completed`/`Skipped`.
- **Performance:** Pure CSS animation — **zero** React state re-renders for the blink cycle; animation never drives the timer engine.
- **Reduced Motion & Accessibility:**
  - `@media (prefers-reduced-motion: reduce)`: disables animation and displays a static high-contrast neon-blue border + glow ring.
  - Non-colour cue: crisp `"Timer Finished — Action Needed"` badge + alarm icon + `aria-live="assertive"` announcement naming the task.
- **Visual Separation:** Strictly distinct neon-blue hue (`#0ea5e9` / `#38bdf8`), never overlapping with warm golden progress (`#d99a2b` / `#f0b84b`).

---

## 5. Early Completion, Skip & Exit Confirmations

### 5.1 Early Completion Confirmation (New — Mandatory)
- **Trigger:** User clicks `Complete Task` on `taskId` while `taskId` has `>= 1` linked countdown timer with `status === 'Running' || status === 'Paused'` and `remainingSeconds > 0`.
- **Dialog:** Clear title (`"Complete task early?"`), live remaining time shown (`"Boil Rice still has 18:00 remaining on its timer."`), buttons:
  - `Keep Cooking` (cancels — preserves task & timer state untouched).
  - `Complete Task Early` (confirms — marks task `Completed`, stops & discards remaining countdown (`remainingSeconds: 0, status: 'Dismissed'`), removes task from active parallel panel, updates progress & persistence, then evaluates session completion).
- **No Unnecessary Warning When Expired:** If all linked timers on `taskId` are `Expired` (or `Dismissed`/`Idle`, or task has no timer), `Complete Task` completes immediately without an early-completion warning, resolving the expired timer(s) cleanly.

### 5.2 Skip Task Confirmation (Preserved + Hardened)
- Uses verbatim Blueprint §8.2 warning (`"Are you sure you want to skip this task? This step might be needed for the recipe."`).
- Cancel preserves task & timer state untouched.
- Confirm marks task `Skipped` (never `Completed`), stops/dismisses any linked timers (`remainingSeconds: 0, status: 'Dismissed'`), updates DAG dependents & progress, and preserves `Skipped` distinction in session & history.

### 5.3 Exit Cooking Dialog (Fixes Defect #10)
- `Continue Cooking` (stays in session).
- `Exit & Save` (pauses timers/stopwatches, saves session `Paused`, releases lock, returns to Recipe Details with `?servings=N`).
- `Exit Without Saving` (soft-deletes unfinished session and associated `sessionNotes` via `softDeleteSession`, recoverable for 30 days in Recently Deleted, zero `cookingHistory` entry — `S7-UX-D2` Option A — Approved).

---

## 6. Session Completion Protection & Final Timed-Task Edge Case

### 6.1 Completion Guard Function (`canSessionAutoComplete`)
A pure domain guard in `taskDagEngine.ts` returns `true` **if and only if**:
1. `tasks.length > 0`, AND
2. **Every** task in `tasks` has `status === 'Completed' || status === 'Skipped'`, AND
3. **Zero** timers in `timerStates` have `status === 'Running'`, `'Paused'`, or `'Expired'` on any non-terminal task (and on completing/skipping a task, its own timers are resolved atomically before evaluating completion).
- Any running timer, paused timer, expired unacknowledged timer, `Active`, `Ready`, or `Waiting` task **blocks** session completion!

### 6.2 Final Timed-Task Edge Case (Exact Verified Flow)
Given `Cut Vegetables` (`Completed`), `Prepare Spices` (`Completed`), `Boil Rice` (`Active`, 30:00 timer):
1. `Boil Rice` timer reaches `00:00` → timer status becomes `Expired`, `Boil Rice` card shows neon-blue blinking glow, repeating alert sounds, **`Boil Rice` stays `Active`**, session stays `Active`, **NO completion, NO celebration**.
2. User explicitly clicks **`Complete Task`** on `Boil Rice` (no early-completion dialog since timer already expired):
   - Resolves `Boil Rice` expired timer (`Dismissed`), stops audio, marks `Boil Rice` `Completed`.
   - `canSessionAutoComplete(...)` now evaluates `true`!
   - Triggers `completeCookingSession` **exactly once** (guarded by `completingRef` + `drainSaveQueue`), atomically persisting `cookingSessions` (`Completed`), exactly one `cookingHistory` row, and linked `sessionNotes`.
   - Transitions to `SessionCompletedView` and triggers the **Final Dish Celebration exactly once** for that `historyId`.
3. Same flow if user clicks `Complete Task` early on `Boil Rice` (e.g., at `18:00` remaining) and confirms the Early Completion dialog; if cancelled, session and `18:00` timer stay intact!

---

## 7. Distinctive Chef-Hat Cooking Progress Indicator

- **Component:** `ChefHatProgressBar.tsx` replacing the thin green bar in `CookingStudioHeader.tsx`.
- **Visual Design:**
  - Thicker `h-4` (`16px`) rounded horizontal track (`bg-[var(--cb-beige-200)]` with subtle inner border).
  - Rich warm-golden completed trail (`linear-gradient(90deg, #d99a2b 0%, #eab308 100%)`).
  - Distinct muted trailing segment for skipped tasks alongside the golden completed trail (`S7-UX-D1` Option C — Approved).
  - Custom inline `<svg>` **Chef-Hat Pointer** (`32×32px` crisp warm-editorial chef toque inside a subtle golden-ringed circular badge) smoothly tracking the completed progress frontier (`left: clamp(16px, ${completedPercent}%, calc(100% - 16px))`, `transition-[left] duration-300 ease-out`, `motion-reduce:transition-none`).
- **Honest Progress Calculation:**
  - Never driven by elapsed timer/stopwatch seconds.
  - Never driven by `currentInstructionIndex` (single-task recipes display `Instruction X of Y` separately as a reading cue while task completion progress stays honest at `0%` until the task is completed, reaching `100%` on completion!).
  - Never silently counts `Skipped` tasks as completed (`completedPercent = Math.round((completedCount / totalTasks) * 100)`, displaying `"X of Y completed (Z skipped)"` when skipped > 0 — `S7-UX-D1` Option C — Approved).
- **Accessibility:** `role="progressbar"`, `aria-label="Cooking progress"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={completedPercent}`, `aria-valuetext="${completedCount} of ${totalTasks} tasks completed${skippedCount > 0 ? `, ${skippedCount} skipped` : ''}"`.

---

## 8. Final Dish Celebration

- **Component:** `CompletionCelebration.tsx` rendered inside `SessionCompletedView` (triggered strictly when `phase === 'completed'` with a verified persisted `history.historyId`).
- **Visuals (Zero External Packages):**
  - Full-viewport non-blocking `pointer-events-none` `<canvas>` overlay running a lightweight `~3.2s` burst of colourful confetti pieces and fluttering curved ribbons/streamers in warm Cooking Buddy celebratory tones (saffron, marigold gold, terracotta, sage, sky blue, cream), auto-fading cleanly and cancelling `requestAnimationFrame` on unmount.
  - Warm celebratory completion card header + summary badges + post-completion session rating (`1–5`) & session note form (`S7-D4`) + `Undo Last Task & Return to Cooking` (`UX-D1`).
- **Strict Guards:**
  - Plays **at most once per `history.historyId`** (`celebratedHistoryIds` ref/Set) — enriching rating/notes never replays it.
  - **Never** fires on timer expiry.
  - **Never** blocks or delays IndexedDB persistence (starts only after atomic `completeSession` resolves).
  - Under `prefers-reduced-motion: reduce`: skips canvas motion completely and renders a calm static celebratory ribbon/star emblem.

---

## 9. Acceptance Criteria Summary

1. Ingredients, Instructions, and Notes drawers remain intact and functional without interrupting active timers.
2. Zero permanent right-side instruction list anywhere in Cooking Studio.
3. Desktop 2:1 main/parallel layout with smooth transitions; responsive single-column mobile/tablet layout with `0` horizontal overflow and `>= 44px` touch targets.
4. Main ↔ Parallel transitions keep all timers/stopwatches ticking independently.
5. Neon-blue `~0.5s`/`~0.5s` blinking glow activates independently on every expired task and stops upon resolution; static blue highlight under `prefers-reduced-motion`.
6. Early completion prompts confirmation when remaining time exists; Skip prompts confirmation and records `Skipped` distinct from `Completed`.
7. Final timed-task expiry does not complete the session; explicit completion (or confirmed early completion) finishes the session atomically once and plays the celebration once.
8. Chef-hat golden progress bar reflects honest task completion only.
9. Exit Cooking supports `Continue Cooking`, `Exit & Save`, and `Exit Without Saving` (`S7-UX-D2` Option A — Approved).
10. All existing Stage 1–6, 8, and 9 features pass regression tests with zero console/page errors.
