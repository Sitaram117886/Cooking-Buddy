# Cooking Buddy — Revised Stage 7 UX & Behaviour Specification (V1 Instruction-Driven Architecture Amendment)

- **Document ID:** CB-S7-UX-002
- **Version:** 2.0 (Supersedes CB-S7-UX-001 v1.1 parallel-task UX sections as an explicit V1 scope amendment; prior recovery audit `STAGE_7_RECOVERY_AUDIT.md` is retained verbatim as historical evidence)
- **Date:** 12 December 2026
- **Status:** Planning Baseline — Pending Product-Owner Review & Implementation Authorization
- **Scope:** Stage 7 — Cooking Studio (Milestone M6) + Recipe Details Desktop Layout Correction
- **Authority:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` and `docs/decisions/PHASE_2_DECISION_LOG.md`, recording the Product Owner's explicit V1 architectural amendment replacing the automatic parallel-task DAG engine with an instruction-driven cooking experience and manual user-controlled timers.

---

## 1. Purpose & Scope of the V1 Architectural Revision

Following hands-on evaluation of the Stage 7 Cooking Studio recovery implementation (`feature/stage-7-cooking-studio-recovery` @ `a25526c`), the Product Owner formally revised the V1 Cooking Studio model to eliminate the complexity and unpredictability of automatic task segmentation, dependency-graph inference, and auto-generated parallel tasks.

### Core V1 Product Principles
1. **Recipe instructions (`recipe.steps[]`) are the primary units of cooking.** Every instruction in a recipe (`1..N`, median `13` steps across `2,594` curated recipes) is directly navigable, completable, and skippable.
2. **Timers are strictly manual, user-created, and linked to their originating instruction.** No automatic duration extraction from recipe prose, no invented recipe durations, and no standalone timers.
3. **Timers run completely independently of instruction navigation.** Moving to another instruction never pauses, cancels, or completes an active timer.
4. **The existing Cooking Studio layout and warm-editorial visual system are preserved.** The existing right-hand parallel-task area is repurposed to display active user-created timers—no new permanent panel and no full-page redesign.
5. **Final recipe completion always requires explicit user confirmation** via *"Are you ready to finish cooking?"* (`Not yet` / `Finish Cooking`). Neither finishing a step, skipping a step, nor timer expiry may silently finish the recipe.
6. **Voice-assisted timers are explicitly deferred to V2.** Zero microphone UI, zero Web Speech API code, zero voice permissions, and zero voice settings in V1.

---

## 2. Preserved Shell, Header, Preparation Screen & Drawers

The following Stage 7 components and Blueprint §8.4 guarantees remain **intact**:

1. **Preparation Screen (`PreparationScreen.tsx`):**
   - Displayed only when starting a **new** session (`/recipes/:recipeId/cook?servings=N`).
   - 10-second calm countdown with **`Skip & Start Cooking`** and **`Back to Recipe Details`**.
   - Creates **zero** IndexedDB session records until the countdown completes or `Skip & Start Cooking` is clicked.
   - Bypassed completely when resuming an existing session (`?sessionId=...`).
2. **Cooking Studio Header (`CookingStudioHeader.tsx`):**
   - Recipe title (and original Hindi title where present), `Cooking` / `Paused` status badge, current serving count badge, active running timers badge (when `> 0` timers running), `Screen awake` badge (when Screen Wake Lock is active), local save indicator (`Saved locally` / `Saving…` / error retry banner).
   - Controls: `Pause Session` / `Resume Session`, `Exit Cooking`.
   - **Chef-Hat Instruction Progress Bar** (updated from task-based to instruction-based — see §3).
   - Preserved on-demand drawer triggers: **`Ingredients`**, **`Instructions`**, **`Notes (N)`** — opening or using any drawer never pauses or interrupts running timers.
   - Persistent verbatim Blueprint §8.4 notice:
     > *"Closing your browser or locking your phone will pause your cooking progress and timers. Resume when you're ready."*
3. **Active-Session Offline Banner (`RootLayout.tsx`):**
   - Exact verbatim Blueprint §8.4 banner when `navigator.onLine === false`:
     > *"You're offline — your cooking session is saved locally."*
4. **Exit Cooking Dialog (`CookingStudioPage.tsx`):**
   - Three explicit actions preserved (`S7-UX-D2` Option A):
     - **`Continue Cooking`** (closes dialog, stays active)
     - **`Exit & Save`** (pauses timers & session, saves to IndexedDB, navigates to Recipe Details with `?servings=N`, shows `Resume Cooking`)
     - **`Exit Without Saving`** (soft-deletes unfinished session and associated `sessionNotes`, creates zero `cookingHistory` row, preserves 30-day recovery in Settings → Data Management → Recently Deleted)
5. **Cross-Tab Ownership (`CrossTabLockBanner.tsx` / D12):**
   - Second tab opens strictly read-only with explicit **`Take Over`** button; cooperative pause/save/fencing-token handoff preserved verbatim.
6. **Simultaneous Expired Timer Alerts (`TimerAlertStack.tsx` / D10):**
   - Dedicated alert stack strictly separate from Sonner `AppToaster`, Web Audio synthesis (`classic_bell`, `gentle_chime`, `kitchen_buzzer`) respecting Stage 9 `notificationSettings`, visual autoplay fallback, and independent per-timer `View Step`, `Snooze`, and `Dismiss` actions.

---

## 3. Instruction-Based Chef-Hat Progress Indicator

Replaces the previous task-based calculation (which caused single-task recipes to sit at `0%` across 8–15 instructions).

### Formula & Display Rules
For a recipe with `totalSteps = snapshot.steps.length`:
- `completedCount` = count of instructions with `status === 'Completed'`.
- `skippedCount` = count of instructions with `status === 'Skipped'`.
- `completedPercent = totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0`.
- `skippedPercent = totalSteps > 0 ? Math.round((skippedCount / totalSteps) * 100) : 0` (clamped so `completedPercent + skippedPercent <= 100`).
- **Skipped instructions NEVER count toward `completedPercent`.**
- **Elapsed or remaining timer time NEVER drives progress.**

### Visual & Accessibility Specification
- Preserves the substantial `h-4` rounded track, warm golden gradient completed trail (`--cb-progress-gold-start` → `--cb-progress-gold-end`), separate muted diagonal-striped trailing segment for `skippedPercent`, and custom inline SVG chef-hat pointer positioned cleanly at the golden completed frontier.
- Primary label:
  - When `skippedCount === 0`: `"X of Y completed"` (e.g., `"4 of 10 completed"`).
  - When `skippedCount > 0`: `"X of Y completed (Z skipped)"` (e.g., `"4 of 10 completed (1 skipped)"`).
- Right-aligned percentage: `"{completedPercent}%"` (strictly completed-only percentage).
- Removes the redundant `singleTaskInstructionProgress` workaround badge because every instruction now directly advances the progress bar.
- Full `role="progressbar"`, `aria-valuemin={0}`, `aria-valuemax={100}`, `aria-valuenow={completedPercent}`, and descriptive `aria-valuetext`.
- Persists seamlessly across browser refresh, Pause/Resume, and cross-tab Take Over via `session.taskStates` in IndexedDB.

---

## 4. Workspace Layout & Left-Side Numbered Instruction Ladder

### Responsive Grid Structure (Preserving Existing Layout)

```
Desktop (>= 1024px) — When ZERO active/paused/expired timers exist:
+------+---------------------------------------------------------------+
| [1]✓ |  MAIN INSTRUCTION WORKSPACE (expands cleanly across width)    |
|  |   |  Step 3 of 10  [Current]                                      |
| [2]✓ |  Instruction text card (large legible warm-editorial type)    |
|  |   |  [ Finish This Step ]   [ Skip This Step ]                    |
| (3)★ |  -----------------------------------------------------------  |
|  |   |  Need a timer for this step?                                  |
| [4]  |  Presets: [5m*] [10m] [15m] [20m] [30m] [45m]                 |
|  |   |  Min [ 5 ]  Sec [ 0 ]  Label [ Step 3 Timer ]  [Start Timer]  |
| [5]⊘ |  -----------------------------------------------------------  |
| ...  |  [ ← Previous ]                                   [ Next → ]  |
+------+---------------------------------------------------------------+

Desktop (>= 1024px) — When >= 1 user-created timer exists (existing 2:1 slot repurposed):
+------+----------------------------------------+----------------------+
| [1]✓ |  MAIN INSTRUCTION WORKSPACE (2fr)      | ACTIVE TIMERS (1fr)  |
|  |   |  Step 3 of 10                          | +------------------+ |
| [2]✓ |  Instruction text                      | | Step 2 Timer     | |
|  |   |  [ Finish This Step ] [ Skip This Step]| | 04:12  Running   | |
| (3)★ |  Need a timer for this step?           | | [Pause] [Cancel] | |
|  |   |  [5m*][10m][15m][20m][30m][45m]        | +------------------+ |
| [4]  |  Min [5] Sec [0] [Start Timer]         | | Step 1 Timer ⚡  | |
|  |   |  [ ← Previous ]            [ Next → ]  | | 00:00  Expired   | |
| ...  |                                        | | [Dismiss][Snooze]| |
+------+----------------------------------------+----------------------+

Tablet & Mobile (< 1024px):
+----------------------------------------------------------------------+
| Horizontal scrollable numbered step rail: (1)✓--(2)✓--(3)★--(4)--(5) |
+----------------------------------------------------------------------+
| MAIN INSTRUCTION WORKSPACE                                           |
+----------------------------------------------------------------------+
| ACTIVE TIMERS PANEL (only rendered when >= 1 user-created timer)     |
+----------------------------------------------------------------------+
```

### Left-Side Numbered Instruction Ladder (`InstructionLadder.tsx`)
Inspired by a clean vertical connected-step navigation rail (GeeksforGeeks-style numbered stepper) styled natively in Cooking Buddy's warm editorial tokens:

| Instruction State | Visual Treatment (Color + Non-Color Cue) | Connecting Line | ARIA / Accessibility |
| :--- | :--- | :--- | :--- |
| **Completed** | Solid sage green circle (`--cb-sage-600`), crisp white step number (with subtle check indicator badge or tooltip), solid border | Solid sage green segment (`--cb-sage-500`) | `aria-label="Step 2, completed"` |
| **Current** | Highlighted warm golden/saffron circle (`--cb-progress-gold-start` fill + `--cb-terracotta-600` outer ring + subtle elevated shadow), bold numeral | Warm golden transition | `aria-current="step"`, `aria-label="Step 3, current step"` (or `"Step 3, current step, completed"` if revisiting a completed step!) |
| **Upcoming (Pending)** | Muted warm beige circle (`--cb-beige-200`), subtle border (`--color-border-strong`), muted secondary numeral | Muted neutral hairline (`--cb-beige-300`) | `aria-label="Step 4, upcoming"` |
| **Skipped** | Distinct muted stone/cream circle with **dashed border** (`border-dashed border-[var(--color-text-muted)]`) and diagonal slash/skip micro-indicator so it is unmistakably different from both Completed (green) and Upcoming (solid muted) | Dashed muted hairline | `aria-label="Step 5, skipped"` |

#### Ladder Behaviour Rules
- **Direct Navigation:** Clicking or activating (Enter/Space) any numbered node jumps the Main Instruction Workspace directly to that step (`focusStep(stepId)`).
- **Non-Destructive Navigation:** Navigating via the ladder **NEVER** marks any step Completed or Skipped and **NEVER** pauses or modifies any running timer.
- **Timer Presence Indicator:** If a step currently has at least one `Running` or `Paused` timer, a small subtle terracotta dot appears on the corner of its node; if it has an `Expired` timer, a crisp neon-blue dot (`--cb-timer-expired-blue`) highlights that node.
- **Long Recipes (up to `45` steps in Catalogue `1.1.0`):**
  - On desktop (`>= 1024px`), the vertical rail sits sticky relative to the viewport with `max-h-[calc(100vh-140px)] overflow-y-auto` so the cook can smoothly scroll through all steps without stretching page height; the active step automatically scrolls into view (`scrollIntoView({ block: 'nearest', behavior: reducedMotion ? 'auto' : 'smooth' })`).
  - On `< 1024px`, the rail renders as a single-row horizontally scrollable strip with `>= 44×44px` touch targets and zero page-level horizontal overflow.
- **Single-Step Recipes (`19` recipes with `steps.length === 1`):** Renders a clean single node (`1`) without trailing connector lines.

---

## 5. Main Instruction Workspace Control Order & Semantics

Inside `InstructionWorkspace.tsx` (replacing `ActiveTaskWorkspace.tsx`), controls are arranged in the **exact top-to-bottom and left-to-right order** approved by the Product Owner:

1. **Header Metadata:** `Step X of N` + current instruction status badge (`Current` / `Completed` / `Skipped`) + neon-blue `"Timer Finished — Action Needed"` badge whenever any timer linked to the currently viewed step is `Expired`.
2. **Instruction Body:** Large, readable warm-editorial instruction text (`snapshot.steps[idx].text`), plus any authored `warnings` or `tips` when present.
3. **Row 1 — Step Status Controls (Left to Right):**
   - **`Finish This Step`** (left, primary/positive button):
     - Marks **ONLY** the current instruction as `Completed` (`completedAt = now`).
     - **Never directly completes the entire recipe.**
     - If this step is NOT the final trigger for completion confirmation, advances focus smoothly to the next upcoming instruction (if one exists) or stays cleanly positioned if reviewing earlier steps.
     - If the current step is already `Completed`, replaces `Finish This Step` with a clear **`Undo Completed`** button (reverts step back to `Ready`/`Upcoming`).
     - If the current step is already `Skipped`, shows **`Finish This Step`** (allows upgrading a skipped step to completed) and **`Undo Skipped`**.
   - **`Skip This Step`** (right, caution button):
     - Opens the skip confirmation dialog displaying the Blueprint §8.2 warning.
     - Upon confirmation, marks **ONLY** the current instruction as `Skipped` (`skippedAt = now`).
     - **Never directly completes the entire recipe.**
     - Advances focus to the next upcoming instruction (if one exists).
   - **When all steps are already resolved after declining `"Not yet"`:** Displays a clear secondary **`Finish Cooking`** call-to-action button (re-opening `"Are you ready to finish cooking?"`) so the user is never stranded after choosing `Not yet`.
4. **Row 2 — Manual Timer Creation Section (Below Step Status Controls):**
   - Section prompt: **`"Need a timer for this step?"`**
   - **Quick Preset Pills:** `5 min` (selected by default), `10 min`, `15 min`, `20 min`, `30 min`, `45 min`.
     - Clicking any preset sets the editable `Minutes` input to that preset (`5`, `10`, `15`, `20`, `30`, or `45`) and `Seconds` to `0`.
     - **Explicit User Action Rule:** Clicking a preset NEVER auto-starts a timer—it only populates the editable duration fields until the user clicks **`Start Timer`**.
   - **Custom Editable Duration Inputs:**
     - `Minutes` (`0`–`1440`, default `5`) and `Seconds` (`0`–`59`, default `0`).
     - Optional concise timer name input (placeholder `"Step X Timer"`, pre-blank so empty uses the derived instruction name `"Step X Timer"` plus excerpt).
     - Validation: rejects `00:00`, negative values, non-integers, `seconds > 59`, and durations exceeding 24 hours (`86,400s`), with an accessible inline `role="alert"` message.
   - **Primary Action:** **`Start Timer`** button — explicitly creates and starts the timer linked to the current `stepId`, unlocks Web Audio on the user gesture, immediately places the new timer card into the repurposed right-hand **Timers Panel**, and resets the form back to the `5:00` default for creating additional timers if desired.
   - **Disabled when:** session is `Paused` or current tab is `read_only` (D12).
5. **Row 3 — Sequential Instruction Navigation (Below Timer Section, Left to Right):**
   - **`Previous`** (left): Moves view to `step index - 1` (disabled on Step 1). Never changes completion status; never interrupts timers.
   - **`Next`** (right): Moves view to `step index + 1` (disabled on Step `N`). Never changes completion status; never interrupts timers.

---

## 6. Repurposed Right-Hand Active Timers Panel (`ActiveTimersPanel.tsx`)

Replaces `ParallelTasksPanel.tsx` in the **exact existing right-column `1fr` workspace slot** (zero layout redesign, zero extra permanent panels):

- **Visibility Rule (`S7-UX-D3` preserved):**
  - When `0` active/paused/expired user-created timers exist → panel returns `null`, and the Main Instruction Workspace expands smoothly across the available width.
  - When `>= 1` non-dismissed user-created timers exist → workspace smoothly enters the `2:1` desktop grid (`lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]`) and renders `ActiveTimersPanel`.
- **Card Ordering:** Deterministic priority:
  1. `Expired` timers pinned at top (sorted by expiry `lastSavedAt` ascending, then `timerId`).
  2. `Running` timers (sorted by shortest `remainingSeconds` ascending, then `timerId`).
  3. `Paused` timers (sorted by `lastSavedAt` descending, then `timerId`).
  - `Dismissed` timers are removed from the active list (never cluttering the panel).
- **Per-Timer Card Contents:**
  - **Name:** User-entered label if provided, otherwise `"Step N Timer"` with a truncated one-line instruction excerpt.
  - **Originating Step Link:** Clickable `"Step N"` chip/button that navigates Main Workspace directly to that instruction without interrupting any timer.
  - **Duration & Live Countdown:** Prominent tabular `MM:SS` (or `HH:MM:SS`) remaining time + original duration caption (`"of 05:00"`).
  - **Status Badge:** `Running` (sage green), `Paused` (warning amber), or `Expired` (neon-blue pill).
  - **Neon-Blue Expiry Highlight:** Every `Expired` timer card receives `.cb-task-expired-glow` (`1.0s` alternating neon-blue pulse; static high-contrast neon-blue border under `prefers-reduced-motion: reduce`), operating independently when 2+ timers expire simultaneously.
  - **Timer Controls (all `stopPropagation` so clicking controls never navigates unexpectedly):**
    - When `Running`: **`Pause`**, **`Cancel`**
    - When `Paused`: **`Resume`**, **`Cancel`**
    - When `Expired`: **`Acknowledge / Dismiss`**, **`Snooze +Xm`** (using `notificationSettings.snoozeDurationSeconds`)
    - All mutation buttons disabled when `read_only` (D12); `Resume` disabled when session is `Paused`.

---

## 7. Final Recipe Completion Confirmation

**Mandatory Rule (Restoring Blueprint §8.4 Explicit Confirmation):**

- **Trigger:** When the user explicitly clicks **`Finish This Step`** on the final instruction (or finishes the last remaining unfinished instruction — see Open Decision `S7-REV-Q2` for exact unfinished-step policy), Cooking Buddy marks that instruction `Completed` and immediately opens the explicit confirmation dialog:
  - **Dialog Title:** **`"Are you ready to finish cooking?"`**
  - **Body Summary:** Displays completed count (`X of Y instructions completed`), skipped count (if any), and—if any earlier instructions remain unfinished or any user timers are still running/expired—a clear honest notice that unfinished steps will stay uncompleted and remaining timers will be stopped upon finishing.
  - **Actions:**
    - **`Not yet`** (secondary button): Closes the dialog and returns directly to the active Cooking Studio session. The completed step stays marked `Completed`, running timers continue uninterrupted, zero `cookingHistory` row is created, and zero celebration runs. A clear **`Finish Cooking`** action remains available so the user can finish whenever they are ready.
    - **`Finish Cooking`** (primary/positive button, locked with `isConfirming` while saving): Executes the existing atomic `completeCookingSession` pipeline **exactly once**:
      1. Stops/dismisses any remaining running/paused/expired timers cleanly.
      2. Transitions `cookingSessions` to `Completed` (D05 `expectedRevision` + D12 `(ownerTabId, fencingToken)` verified atomically).
      3. Inserts **exactly one** `cookingHistory` row.
      4. Links all active `sessionNotes` to `historyId`.
      5. Releases D12 session ownership.
      6. Fires `notifySameTabCookbookChange()` so Stage 8 My Cookbook History updates immediately.
      7. Renders `SessionCompletedView` with the one-shot `CompletionCelebration` confetti/ribbon burst (keyed strictly by `historyId`) and optional post-cooking `1–5` session rating & session note enrichment.
- **Strict Guards:**
  - **Timer expiry NEVER opens `"Are you ready to finish cooking?"`** and NEVER completes any instruction or session.
  - **Double-clicking or keyboard-mashing `Finish Cooking` NEVER creates duplicate history entries** (protected simultaneously by UI `isConfirming` lock, `completingRef` mutex, and atomic Dexie `unique_history_per_session` transaction).

---

## 8. Recipe Details Desktop Layout Correction

Fixes the previously unresolved desktop layout issue on `/recipes/:recipeId` (`RecipeDetailsPage.tsx`):

- **Desktop (`>= 1024px` / `lg`):**
  - `Ingredients` (`#ingredients`) rendered on the **left** (`lg:col-span-7`) and `Allergy Information` (`#allergy-information`) rendered on the **right** (`lg:col-span-5`), aligned top-to-top (`lg:items-start`) in a single cohesive 2-column grid (`grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8`).
  - Eliminates dead vertical empty space below shorter ingredient lists and brings allergen safety visibility directly alongside ingredients.
  - Inside `AllergyInformationSection.tsx`, the mapped allergen sub-grid adjusts to `grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2` so cards remain readable and balanced inside the right column.
- **Tablet & Mobile (`< 1024px`):**
  - Stacks vertically (`grid-cols-1`): `Ingredients` first, followed by `Allergy Information`.
- **Sticky Navigation Compatibility (`StickySectionNav.tsx`):**
  - All four anchor links (`Overview`, `Ingredients`, `Allergy Information`, `Instructions`) remain present and functional; clicking `Allergy Information` on desktop scrolls to the shared row and retains active highlight cleanly.
- **Zero Data/Feature Loss:** Preserves quantity scaling, nonlinear retention guidance, Stage 5 Ingredient Analysis cues, `Optional` badges, D02 dislikes separation, verified vs `needs_review` allergen distinction, coconut policy note, and cross-contamination safety disclaimer verbatim.

---

## 9. Explicit V2 Deferral — Voice-Assisted Timers

Voice-assisted timer creation is **strictly deferred to V2** and is **out of scope for V1**:
- No microphone icon or voice trigger button in Cooking Studio or Settings.
- No Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) integration or feature probes.
- No microphone permission prompts or browser audio-input handling.
- No voice-command settings in Stage 9 Settings pages.
