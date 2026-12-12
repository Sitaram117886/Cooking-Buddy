# Cooking Buddy — Stage 7 Decision Log (Cooking Studio)

- **Document ID:** CB-S7-DL-001
- **Version:** 1.1
- **Status:** Approved — Stage 7 Planning Baseline (Pending Implementation Authorization)
- **Date:** 12 December 2026
- **Approved:** 12 December 2026
- **Applies to:** Cooking Buddy V1.0 — Stage 7 (Cooking Studio / Milestone M6: Cooking Experience)
- **Authority Hierarchy:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, and `docs/decisions/STAGE_6_DECISION_LOG.md`. Does not modify Phase 0, Phase 2, or Stage 1–6 locked requirements.

---

## 1. Verified Repository & Data Baseline

- **Git baseline:** `develop` at `c18431e` (`merge: integrate Stage 6 Recipe Details into develop`), working tree clean prior to Stage 7 planning documents, `feature/stage-6-recipe-details` retained at `92a38fa`, `main` untouched at `f49ba0a`.
- **Planned implementation branch (not yet created):** `feature/stage-7-cooking-studio` from clean local `develop` (`c18431e`), to be created only upon explicit product-owner implementation authorization.
- **Source dataset:** `data/raw/IndianFoodDatasetCSV.csv` preserved byte-for-byte (SHA-256 `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`).
- **Curated recipe catalogue:** `recipe-data/manifest.json` (`catalogueVersion: "1.0.0"`, `schemaVersion: "1.0.0"`, `2,594` curated Approved recipes across `11` chunks).
  - **Verified catalogue structure fact:** Across all `2,594` curated recipes in catalogue `1.0.0`, `steps.length === 1` (`stepSplitBasis: "single_unsplit_block"`) and `tasks.length === 1` (`taskId: "task-1"`, `dependsOn: []`, `durationSeconds: null`, `durationSource: "unspecified"`). Multi-step, multi-task, parallel DAG, and timed recipes must be verified strictly using dedicated synthetic test fixtures under tests — never by modifying the real recipe catalogue.
- **Database baseline:** `CookingBuddyDB` Dexie v1 (`16` normalized tables; `cookingSessions`, `cookingHistory`, `sessionNotes`, `preferences`, `allergyPreferences`, `notificationSettings`, `databaseMetadata` already defined with D01 soft deletion, D05 revisions, D10 timer-only notification settings, and D14 `recipeSnapshot`). **Zero Dexie schema migration is required for Stage 7.**
- **Dependencies baseline:** Zero new npm dependencies are required for Stage 7.

---

## 2. Already-Locked Requirements (Preserved Without Reopening)

The following Stage 7 requirements are locked in the Master Blueprint and Phase 2 / Stage 6 Decision Logs:

- **Blueprint §8.1–§8.4:** Task-based execution (separate from Recipe Steps), DAG dependencies, `Ready`/`Waiting`/`Completed`/`Skipped` states, parallel tasks, Previous/Next Available navigation, Complete/Skip (exact warning: `"Are you sure you want to skip this task? This step might be needed for the recipe."`), Undo prevented when dependent tasks have started or been completed, independent task-linked timers (zero standalone timers), simultaneous independent timer alerts, snooze/dismiss isolation, Pause/Resume/Exit Cooking, autosave to IndexedDB, Screen Wake Lock, progress indicator, completion confirmation, exactly-one `cookingHistory` entry per completed session, exact browser-close/device-lock notice (`"Closing your browser or locking your phone will pause your cooking progress and timers. Resume when you're ready."`), and exact active-session offline banner (`"You're offline — your cooking session is saved locally."`).
- **D05 (Revision Concurrency):** Optimistic concurrency using monotonically increasing `revision` verified inside atomic Dexie `rw` transactions.
- **D10 (Timer-Only Notifications):** Default sound `classic_bell`, selectable sounds (`classic_bell`, `gentle_chime`, `kitchen_buzzer`), adjustable volume (`0`–`100`), `repeatUntilAcknowledged: true`, `snoozeDurationSeconds: 60`, visual alerts enabled, explicit user opt-in only for optional browser notifications (`browser_notification_permission` stored separately in `databaseMetadata`), never requesting permission automatically (§14.3).
- **D12 (Cross-Tab Exclusive Session Control):** Active cooking session ownership must be enforced across browser tabs with persistence-boundary fencing, stale-owner recovery, and explicit handoff.
- **D13 (Monotonic Clock-Safe Timer Recovery):** Active countdown uses monotonic `performance.now()` anchors rather than `Date.now()` deltas; recovery restores the last persisted `remainingSeconds` in `Paused` state without subtracting wall-clock elapsed time.
- **D14 (Immutable Session Recipe Snapshot):** Active/paused sessions capture an immutable `recipeSnapshot` at session start and never silently mutate when the catalogue changes later.
- **S6-D10 (Cooking Studio Handoff Contract):** `/recipes/:recipeId/cook?servings=N` for new sessions and `/recipes/:recipeId/cook?sessionId=...` for resuming existing sessions, with graceful handling of invalid/unavailable session IDs.

---

## 3. Formally Approved Stage 7 Decisions

### S7-D1 — User-Set Task-Linked Timers

- **Status:** APPROVED (Option A)
- **Blueprint / Phase 2 refs:** Blueprint §2.1, §8.1, §8.2, §18; Decisions D10, D13
- **Decision:**
  - Users may create and run timers linked to individual tasks, even when the recipe task has no authored duration (`durationSeconds: null`).
  - Cooking Buddy must **never** invent, infer, or pre-fill a default recipe duration when no authored duration exists; user-set durations must be explicitly entered by the cook and clearly distinguished from recipe-authored durations.
  - **No standalone timers:** every timer must remain strictly bound to a specific `taskId` inside `session.timerStates`.
  - Preserve full support for recipe-authored task durations wherever `task.durationSeconds !== null` (pre-filling authored duration for one-tap start).

---

### S7-D2 — Active-Session Serving Adjustment

- **Status:** APPROVED (Option A)
- **Blueprint / Phase 2 refs:** Blueprint §7.2, §8.1, §8.3; Decisions D04, D14, S6-D2, S6-D3, S6-D10
- **Decision:**
  - Allow integer serving adjustments from **`1` to `100`** during an active Cooking Studio session (inside the Ingredient Panel).
  - Always recalculate displayed ingredient quantities from the **immutable original snapshot quantities** (`recipeSnapshot.baseServings` and `recipeSnapshot.ingredients`) via Stage 6's `quantityScaler.ts` — **never** cumulatively from previously scaled values.
  - Preserve original authored quantities and keep `recipeSnapshot` completely immutable (`D14`).
  - Persist the updated `session.servings` consistently via atomic `autosaveSession`, synchronize `?servings=<session.servings>` when returning to Recipe Details (§7.2), and never modify global `preferences.defaultServings` (`D04`).

---

### S7-D3 — Timer Sound Delivery

- **Status:** APPROVED (Option A)
- **Blueprint / Phase 2 refs:** Blueprint §8.2, §10, §15.5; Decision D10
- **Decision:**
  - Deliver timer alert sounds via deterministic **Web Audio API synthesis** (`AudioContext` + `GainNode` scaled to `notificationSettings.volume / 100`).
  - Support all three approved sound profiles: `classic_bell` (default), `gentle_chime`, and `kitchen_buzzer`, repeating until all expired alerts are acknowledged when `repeatUntilAcknowledged === true`.
  - Include **no bundled binary audio files** and **no external dependencies**.
  - Provide a prominent **visual fallback** (plus explicit user-gesture audio unlock action) whenever Web Audio is unavailable or blocked by browser autoplay policy.
  - Timer expiry must **never** automatically complete a task.

---

### S7-D4 — Completion Ratings and Notes

- **Status:** APPROVED (Option A)
- **Blueprint / Phase 2 refs:** Blueprint §5.5, §8.4, §11; Stage 6 Decision `S6-D9`; Implementation Readiness Plan Stage 7 ↔ Stage 8 boundary
- **Decision:**
  - Optional completion ratings (`1`–`5`) belong strictly to individual completed cooking-history entries (`cookingHistory.personalRating`), persisted atomically via `cookingSessionsRepository.completeSession`.
  - Optional cooking notes remain strictly session/history-scoped (`sessionNotes` records linked to `sessionId`, and atomically linked to `historyId` upon session completion).
  - Stage 7 must **never** modify recipe-wide `personalRatings` or `personalNotes`.
  - Preserve the Stage 8 Cookbook boundary cleanly; full Cookbook browsing, rating management, and Cooking History views remain in Stage 8.

---

### S7-D5 — Existing Sessions and Cross-Tab Ownership

- **Status:** APPROVED (Option A)
- **Blueprint / Phase 2 refs:** Blueprint §8.4, §12.1, §13.1; Decisions D05, D12, S6-D10
- **Decision:**
  - **Existing active session on fresh entry:** When a recipe already has an `Active` session and the user opens `/recipes/:recipeId/cook` without `?sessionId`, present an explicit non-destructive choice: **Resume Existing Session** (primary) or **Pause Existing Session and Start New** (executing atomically inside one Dexie `rw` transaction so `unique_active_session_per_recipe` is never violated).
  - **Read-only non-owner tab:** Any browser tab that does not hold current ownership for a session must remain strictly **read-only** (all task, timer, serving, note, pause, and completion mutations disabled), display a clear ownership notice, and offer an explicit **Take Over** action.
  - **Cooperative Take Over protocol:** On explicit Take Over, the previous owner must pause running timers, save its latest state, and release control before ownership transfers. The new owner must acquire a new monotonic fencing token and **reload the latest persisted session state from IndexedDB** before becoming editable.
  - **No silent lock stealing or automatic takeover.** Unresponsive or crashed previous owners are handled under the explicit D12 safe-failure and stale-lease rules recorded in Section 4 and `STAGE_7_IMPLEMENTATION_PLAN.md §3.A`.

---

### S7-D6 — Snapshot Metadata

- **Status:** APPROVED (Option A)
- **Blueprint / Phase 2 refs:** Blueprint §7.2, §8.1, §8.3; Decisions D14, S6-D3, S6-D5, S6-D6
- **Decision:**
  - Add the following five **optional** metadata fields to `snapshotVersion: 1` (zero Dexie schema migration):
    - `SnapshotIngredient.categoryId?: string | null`
    - `SnapshotIngredient.normalizedName?: string`
    - `SnapshotIngredient.allergenMatches?: SnapshotIngredientAllergenMatch[]`
    - `CookingSessionRecipeSnapshot.originalRecipeName?: string | null`
    - `CookingSessionRecipeSnapshot.hasCoconutIngredient?: boolean`
  - Existing `snapshotVersion: 1` records without these optional fields must remain completely valid under Zod validation and render safely with graceful fallbacks.
  - Perform **no Dexie schema migration** solely for these optional fields.
  - Validate both legacy (without optional fields) and enhanced (with optional fields) snapshot forms on session load and creation.
  - Never depend on live catalogue files to recover these snapshot fields during active or resumed cooking sessions.

---

## 4. Technical Architecture Clarifications (D12 & D13)

### D12 — Persistence-Boundary Ownership, Fencing Tokens & Explicit Limitations

- **Authoritative ownership representation:** Stored in existing IndexedDB table `databaseMetadata` under key `cooking_session_owner:${sessionId}` (`{ sessionId, ownerTabId, fencingToken, acquiredAt, heartbeatAt, leaseExpiresAt, lockMode }`) — zero Dexie migration required.
- **Monotonic fencing token:** Every successful ownership claim or takeover increments `fencingToken` (`1, 2, 3, ...`) inside a serializable IndexedDB `rw` transaction.
- **Persistence-boundary verification:** Every session write (`autosaveSession`, `completeSession`, and active-session note writes) executes inside an atomic Dexie `rw` transaction covering `databaseMetadata` and `cookingSessions` and verifies **both** `(ownerTabId, fencingToken)` and D05 `expectedRevision`. Any stale tab attempting to persist after takeover is atomically rejected with `SessionOwnershipLostError`, rolls back, and demotes immediately to read-only mode.
- **Mechanism guarantees and explicit limitations:**
  - **Web Locks API (primary):** Provides browser-enforced single live holder and instant crash release; combined with IndexedDB fencing tokens, guarantees single-writer persistence.
  - **`localStorage` lease fallback (when Web Locks unavailable):** Non-atomic as an upfront advisory check; two tabs may briefly race before entering IndexedDB, and if a frozen tab misses heartbeats past lease expiry (`12s`), its UI may briefly appear editable until its next heartbeat/save/BroadcastChannel check. **Safe failure mode:** Authoritative IndexedDB `rw` claim serialization resolves initial acquisition races before editability, and `(ownerTabId, fencingToken)` + `expectedRevision` verification inside every write transaction prevents any stale tab from persisting data.
  - **No Web Locks and no `localStorage`:** Degrades cleanly to `indexeddb_only` lease arbitration using `databaseMetadata` transactions. If IndexedDB itself is unavailable, Cooking Studio fails safely to a non-editable storage-unavailable error state.
  - **Unresponsive previous owner:** Never silently permits two concurrent writers (see `STAGE_7_IMPLEMENTATION_PLAN.md §3.A` for exact responsive vs. crashed vs. frozen-tab state transitions).

### D13 — Monotonic Timer Recovery Guarantees & Explicit Limitations

- **Normal in-session accuracy:** Active timers compute remaining time from monotonic `performance.now()` anchors (`remainingMs = Math.max(0, anchorRemainingMs - Math.max(0, monotonicNow - anchorMonotonicMs))`), immune to interval drift and `Date.now()` clock jumps.
- **Explicit pause & lifecycle saves:** Explicit Pause persists exact monotonic `remainingSeconds` immediately; `visibilitychange` (`hidden`) and `pagehide` trigger best-effort immediate monotonic save + pause.
- **Periodic checkpoints:** Active sessions with running timers autosave checkpoints every `~5s`.
- **Hard-crash recovery limitation (explicitly accepted under D13):** Because a hard crash or abrupt termination can occur between periodic checkpoints and a monotonic `performance.now()` timestamp cannot be carried across a page reload to reconstruct exact elapsed time, recovery **must** restore the last successfully persisted `remainingSeconds` and place the timer in **`Paused`** state. This can leave a timer with **up to approximately one checkpoint interval (`~5s`) of extra remaining time, plus any persistence delay or transient write failure**. Cooking Buddy must **never** use `Date.now()` deltas to compensate for this gap.
- **Suspension & offline limitations:** Timers cannot run accurately or trigger alerts while the browser is closed, terminated, or deeply suspended by the OS; this is communicated persistently via the locked Blueprint §8.4 notice.

---

## 5. Product-Owner Sign-Off Record

| Decision ID | Topic | Approved Option | Status |
|---|---|---|---|
| `S7-D1` | User-set task-linked timers | Option A — Explicit user-set task-linked timers; no invented/default durations; no standalone timers | Approved |
| `S7-D2` | Active-session serving adjustment | Option A — Dynamic `1–100` scaling from immutable original snapshot; persist `session.servings` | Approved |
| `S7-D3` | Timer sound delivery | Option A — Web Audio synthesis (`classic_bell`, `gentle_chime`, `kitchen_buzzer`) + visual fallback | Approved |
| `S7-D4` | Completion ratings and notes | Option A — Strictly `cookingHistory.personalRating` + `sessionNotes`; preserve Stage 8 boundary | Approved |
| `S7-D5` | Existing sessions & cross-tab ownership | Option A — Resume / Pause & Start New; read-only non-owners; cooperative Take Over + reload | Approved |
| `S7-D6` | Snapshot metadata | Option A — Optional v1 metadata fields (`categoryId`, `normalizedName`, `allergenMatches`, `originalRecipeName`, `hasCoconutIngredient`); zero Dexie migration | Approved |

- **Reviewed & Approved by:** Product Owner
- **Approval Date:** 12 December 2026
- **Implementation Authorization:** Authorized and implemented locally on `feature/stage-7-cooking-studio` (uncommitted, pending final acceptance)

---

## 6. Stage 7 UX Correction Decisions (`UX-D1` – `UX-D5`, Approved 12 December 2026)

Following manual product-owner testing of Cooking Studio and Recipe Details (notably Instant Coffee `cb-in-04100`) and the recipe task-structure investigation recorded in `docs/planning/STAGE_7_UX_AND_TASK_STRUCTURE_REASSESSMENT.md`, the product owner approved five UX and data-structuring decisions:

| Decision ID | Topic | Approved Option & Rules | Status |
|---|---|---|---|
| `UX-D1` | Immediate automatic session completion & safe final-task Undo | When the final remaining task is Completed or Skipped (zero remaining eligible work), execute atomic `completeSession` immediately with **no Finish Cooking button** and **no extra completion confirmation dialog**, creating **exactly one** `cookingHistory` row and opening the Completion Summary immediately. Offer optional post-completion `1–5` rating & session note enrichment updating that existing `historyId` (never creating a duplicate history row or touching recipe-wide `personalRatings`/`personalNotes`), plus atomic **"Undo Last Task & Return to Cooking"** (`reopenCompletedSessionForFinalTaskUndo`) to recover cleanly from accidental final-task taps without losing notes or duplicating history. **Transparent Blueprint Amendment:** Amends Blueprint §8.4's manual completion confirmation dialog strictly for this automatic completion trigger while preserving §8.4's atomic single-history persistence, exit confirmation (`Continue Cooking` / `Exit & Save`), browser-close notice, and offline message verbatim. | Approved |
| `UX-D2` | Hybrid lossless instruction segmentation & curated multi-task pilot (`catalogueVersion: 1.1.0`) | Apply deterministic, 100% lossless instruction segmentation across all `2,594` curated recipes (fixing missing-space period joins and NBSPs, protecting abbreviations/decimals/ellipses/Devanagari dandas, merging short trailing fragments and `But/And/Or` continuations, preserving `recipe.source` verbatim and `data/raw/IndianFoodDatasetCSV.csv` byte-identical). Default `1` sequential task (`task-1`) covering all segmented `stepIds`. Overlay `19` human-validated multi-component Indian recipes emitted in `recipe-data/tasks/curated_tasks.json` (with `7` audited exclusions documented) and registered in `recipe-data/manifest.json`, with safe fallback to `1` sequential task if curated metadata is invalid. | Approved |
| `UX-D3` | Preparation screen, task starting, action-only tasks & monotonic stopwatches | Show a calm `10s` preparation countdown screen (with `Skip & Start Cooking` and `Back to Recipe Details`) before new sessions; create **zero** IndexedDB session records until countdown ends or Skip is clicked; bypass completely on resume. Auto-start **only** when a single initial root task exists; keep multiple independent root tasks `Ready` for explicit choice; never auto-start unlocked dependent tasks. Tasks with `stopwatchEligible: false` (e.g., `50` no-cook action-only whole recipes plus action-only curated subtasks) show **no stopwatch** and **no empty timer**, only instruction guidance + prominent **`Finish Task`**. Tasks with `stopwatchEligible: true` start an independent `performance.now()` monotonic stopwatch automatically upon entering `Active` (continuing across task switches, pausing on Pause Session, resuming on Resume Session, and recovering `Paused` at last persisted `stopwatchElapsedSeconds` after hard reload per `D13`). | Approved |
| `UX-D4` | Defer sentence-extracted countdown suggestions | Keep `durationSeconds: null` / `durationSource: "unspecified"` on segmented prose. Do **not** expose unverified sentence-level duration hints as countdown suggestions. Optional countdown timers remain strictly user-configured (collapsed quietly behind **`Add optional countdown`**), independent of task stopwatches, and never auto-complete tasks on expiry. | Approved |
| `UX-D5` | Recipe Details presentation refinement | Render Recipe Details Ingredients as a compact bullet list with **no individual ingredient cards** and **no horizontal divider lines**, tightening vertical spacing while preserving scaling, units, prep notes, `Optional`, Stage 5 matching cues, allergy cues, and D02 dislikes. Render Recipe Details Instructions as a clear numbered list reading directly from the **same shared `recipe.steps[]`** segmented data used by Cooking Studio (zero duplicate segmentation pipelines), preserving the English/Hindi toggle and Source & Provenance disclosure. | Approved |

### Additional Engine Defects Resolved Alongside UX Corrections
- **Finding 1 (Blueprint §8.2 timer stop on task finish):** `completeTaskById` and `skipTaskById` now stop all running countdown timers linked to that `taskId` (`stopTimersForTask`) while leaving timers on parallel tasks unaffected.
- **Finding 2 (Sequential Undo `startedAt` rollback):** `undoTask` now preserves `startedAt` whenever any linked timer exists or `stopwatchElapsedSeconds > 0`, while clearing stale `startedAt` when an undone task had zero timer/stopwatch work so undoing a dependent task does not permanently block undoing its prerequisite.
- **Autosave–Completion Queue Synchronization:** `drainSaveQueue` now awaits any in-flight save promise before `completeCookingSession` reads `expectedRevision`, eliminating rapid-tap revision races during immediate automatic completion.

---

## 7. Stage 7 Recovery & Final UX Amendment Decisions (`S7-UX-D1` – `S7-UX-D5`, Approved 12 December 2026)

Following the Stage 7 Recovery Audit (`STAGE_7_RECOVERY_AUDIT.md`) and `develop` integration analysis (`STAGE_7_DEVELOP_INTEGRATION_ANALYSIS.md`), the Product Owner formally approved five UX amendment decisions governing the final Cooking Studio experience and explicitly authorized Stage 7 implementation in an isolated recovery worktree branched from `develop` (`a95ef74`):

| Decision ID | Topic | Approved Option & Rules | Status |
|---|---|---|---|
| `S7-UX-D1` | Chef-Hat cooking progress calculation | **Option C:** Golden trail represents successfully completed tasks (`completedCount / totalTasks`); skipped tasks render as a separate muted trailing segment; progress text displays `"X of Y completed (Z skipped)"` when skipped > 0; single-task recipes remain at `0%` until successfully completed (`Instruction i of n` displayed separately). | **Approved** |
| `S7-UX-D2` | `Exit Without Saving` semantics | **Option A:** Soft-delete the unfinished cooking session and associated `sessionNotes` via `cookingSessionsRepository.softDeleteSession`; create zero `cookingHistory` entries; preserve 30-day recovery through Settings → Recently Deleted (`D01`). | **Approved** |
| `S7-UX-D3` | Empty parallel panel layout | **Option A:** When no parallel/other workable tasks exist, expand the main task cleanly across the available workspace width; transition smoothly to the `2:1` desktop main/parallel layout as soon as parallel work becomes available. | **Approved** |
| `S7-UX-D4` | `Next` task action behavior | **Option A:** `Next` moves main focus to the next `Active` or `Ready` task; an active timed task moves into the parallel panel without stopping or completing; `Ready` targets retain explicit `Start Task` behaviour (`UX-D3`); `Next` never completes the previous task. | **Approved** |
| `S7-UX-D5` | Preparation screen & stopwatch eligibility | **Option A:** Retain the 10-second preparation screen (`Skip & Start Cooking` + `Back to Recipe Details`) and retain elapsed stopwatches strictly for tasks marked `stopwatchEligible: true`. Action-only tasks (`stopwatchEligible: false`) must not display countdowns or stopwatches. | **Approved** |

- **Reviewed & Approved by:** Product Owner
- **Approval Date:** 12 December 2026
- **Implementation Authorization:** Explicitly authorized on `feature/stage-7-cooking-studio-recovery` (branched from `develop` at `a95ef74`; original Stage 7 worktree preserved untouched).
