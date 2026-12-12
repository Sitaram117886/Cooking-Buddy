# Cooking Buddy — Revised Stage 7 Decision Log (Cooking Studio)

- **Document ID:** CB-S7-DL-002
- **Version:** 2.0 (Preserves prior CB-S7-DL-001 v1.1 decisions as historical record and records the Product Owner's explicit V1 Instruction-Driven Architecture Amendment)
- **Date:** 12 December 2026
- **Status:** Approved & Implemented Locally on `feature/stage-7-cooking-studio-v2` (Awaiting Manual Review & Merge Authorization)
- **Applies to:** Cooking Buddy V1.0 — Stage 7 (Cooking Studio / Milestone M6) + Recipe Details Desktop Layout Correction
- **Authority Hierarchy:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, and `docs/decisions/STAGE_6_DECISION_LOG.md`. Explicitly documents every V1 amendment to Blueprint §8 without rewriting history.

---

## 1. Historical Decision Baseline (Preserved for Audit Trail)

All prior Stage 7 decision records remain preserved as historical evidence on `feature/stage-7-cooking-studio-recovery` (`a25526c`) and in `docs/planning/STAGE_7_RECOVERY_AUDIT.md`:

- **Still Active & Unchanged:**
  - `D01` (30-day Soft Deletion / Recently Deleted), `D02` (Allergy vs Dislike separation), `D03`/`D10` (Timer-only notifications, Web Audio synthesis, explicit notification opt-in), `D04` (Servings `1–100` & measurement units), `D05` (Revision concurrency), `D11` (Staged JSON Backup/Restore), `D12` (Cross-Tab Exclusive Session Control & fencing tokens), `D13` (Monotonic clock-safe timer recovery), `D14` (Immutable `recipeSnapshot`), `D15` (Dependency-grouped soft deletion).
  - `S7-D2` (Active-session serving adjustment `1–100` from immutable snapshot), `S7-D3` (Web Audio timer sound delivery + visual fallback), `S7-D4` (Session-scoped completion rating & notes, Stage 8 boundary), `S7-D5` (Existing session conflict choice & read-only/Take Over protocol), `S7-D6` (Optional v1 snapshot metadata, zero Dexie migration).
  - `UX-D2` lossless segmented `recipe.steps[]` in `catalogueVersion: "1.1.0"` (retaining the `2,594` recipes' clean step segmentation), `UX-D3` 10-second Preparation Screen (`Skip & Start Cooking`, zero orphan DB row on cancel, bypassed on resume), `UX-D4` (no automatic/invented prose duration extraction), `UX-D5` (compact bullet ingredients & shared `recipe.steps[]` numbered instructions on Recipe Details).
  - `S7-UX-D2` Option A (`Exit Without Saving` soft-deletes unfinished session & notes with 30-day Recently Deleted recovery), `S7-UX-D3` Option A (expand Main workspace cleanly when right panel is empty; transition smoothly to `2:1` when right panel has content).
- **Explicitly Superseded by Section 2 (V1 Architecture Amendment):**
  - Automatic parallel-task DAG engine, dependency inference, `Waiting`/`Ready` unlocking, and curated parallel task execution (`Blueprint §8.1–§8.2` task DAG & `UX-D2` runtime use of `curated_tasks.json`).
  - Immediate auto-completion without confirmation (`UX-D1`) — replaced by restored Blueprint §8.4 explicit confirmation (*"Are you ready to finish cooking?"*).
  - Task-based `0%` progress on single-task recipes (`S7-UX-D1` single-task caveat) — upgraded to instruction-based progress (`completedSteps / totalSteps` with separate muted `skippedSteps` segment).
  - `S7-UX-D4` (`Next` transferring active tasks into parallel panel) — simplified to pure instruction navigation (`Previous` / `Next`) while user-created timers live independently in the repurposed right-hand timer panel.

---

## 2. Formally Approved V1 Architecture Amendment Decisions (`S7-REV-D1` – `S7-REV-D9`)

These nine decisions were explicitly specified by the Product Owner on 12 December 2026 as the revised V1 Stage 7 scope:

| Decision ID | Topic | Approved V1 Rule | Blueprint Relation |
| :--- | :--- | :--- | :--- |
| **`S7-REV-D1`** | Instruction-driven execution (retire automatic parallel-task DAG) | Replace automatic task segmentation, task DAG, dependency inference, and auto-generated parallel cooking tasks with direct instruction-based execution over `recipe.steps[]`. | **Explicit V1 Amendment** to Blueprint §8.1–§8.2 |
| **`S7-REV-D2`** | Manual instruction-linked timers | Users manually create countdown timers linked to individual instructions. Default picker value: **`5 min`**. Quick presets: **`5, 10, 15, 20, 30, 45 min`**. Editable custom minutes & seconds before starting. Explicit user action required to start. Full lifecycle: Start, Pause, Resume, Cancel, Expiry notification, Explicit acknowledgement (+ existing D10 Snooze). Independent of navigation; multiple simultaneous timers supported; expiry never auto-completes a step or recipe; no automatic prose duration extraction. | Extends `S7-D1` & Blueprint §8.3; preserves D10, D13 |
| **`S7-REV-D3`** | Main instruction workspace control order | Preserve general Cooking Studio layout. Inside Main Instruction Workspace, arrange strictly: Row 1 left-to-right **`Finish This Step`** \| **`Skip This Step`**; Row 2 below: **`"Need a timer for this step?"`** manual timer creator; Row 3 below: **`Previous`** \| **`Next`**. Neither `Finish This Step` nor `Skip This Step` may directly complete the entire recipe. | New V1 UX layout lock |
| **`S7-REV-D4`** | Instruction-based Chef-Hat progress | Progress equals `completedInstructions / totalInstructions`. Skipped instructions never count as completed and render distinctly (muted segment + separate skipped count). Persists across refreshes and session recovery. | Refines `S7-UX-D1` & Blueprint §8.4 |
| **`S7-REV-D5`** | Left-side numbered instruction ladder | Add a numbered instruction navigation rail on the left edge of the workspace (`>= 1024px` vertical connected stepper; `< 1024px` horizontal scrollable rail) with 4 visual states: **Green** (Completed), **Highlighted/Golden** (Current), **Muted** (Upcoming), and **Distinct Muted** (Skipped). Navigating via ladder never mutates completion status or interrupts timers. | New V1 UX navigation lock |
| **`S7-REV-D6`** | Repurpose parallel-task area for user-created timers | Repurpose the existing right-hand `1fr` parallel-task slot to display user-created timer cards (name, originating instruction link, total duration, remaining time, status, controls, independent neon-blue expiry glow). Collapse cleanly when `0` timers exist. Zero new permanent panels and zero automatic task cards. | Preserves `S7-UX-D3` layout footprint |
| **`S7-REV-D7`** | Mandatory final recipe completion confirmation | Completing the final instruction opens **`"Are you ready to finish cooking?"`** with **`Not yet`** (return to active Cooking Studio) and **`Finish Cooking`** (execute atomic `completeSession` pipeline exactly once: persist `cookingHistory`, link `sessionNotes`, trigger one-shot `CompletionCelebration`, enable post-cooking ratings/notes). Timer expiry never triggers this dialog. | **Restores Blueprint §8.4** explicit completion confirmation |
| **`S7-REV-D8`** | Recipe Details desktop layout correction | On desktop (`>= 1024px`), place **Ingredients** on the left and **Allergy Information** on the right side-by-side without unnecessary vertical empty space; stack vertically on smaller screens while preserving all content and functionality. | Refines `S6-D1` / `UX-D5` |
| **`S7-REV-D9`** | Voice-assisted timers deferred to V2 | Explicitly defer voice-assisted timer creation to **V2**. Zero microphone controls, zero speech recognition APIs, zero voice permissions, and zero voice settings in V1. | Explicit V1 Non-Goal / V2 Deferral |

---

## 3. Final Approved Resolutions (`S7-REV-Q1` – `S7-REV-Q4`, Approved 13 December 2026)

| Decision ID | Topic | Final Approved Resolution | Status |
| :--- | :--- | :--- | :--- |
| **`S7-REV-Q1`** | Per-instruction automatic stopwatch | **Removed:** Visible per-instruction stopwatch UI and `stopwatchEligible` behaviour retired completely. Silent session-level `activeDurationSeconds` (excluding pauses) retained for `cookingHistory`. | **Approved & Implemented** |
| **`S7-REV-Q2`** | `"Are you ready to finish cooking?"` trigger & all-skipped guard | **Trigger strictly when ALL instructions are terminal (`Completed` or `Skipped`) AND at least one instruction is `Completed` (`allTerminal && completedCount >= 1`).** Navigating to the last instruction never triggers confirmation. If every instruction is skipped (`completedCount === 0`), never finalize — keep the session active. **`Not Yet`** returns to active Cooking Studio with full review, `Undo completion`, `Undo skip`, and a `Finish Cooking` action; post-finalization Undo is removed so finalized history cannot be corrupted. | **Approved & Implemented** |
| **`S7-REV-Q3`** | Running timer behaviour when finishing/skipping an instruction | **Fully Independent Timers:** Finishing or skipping an instruction never silently stops or cancels its linked timer. Timers remain independently manageable in the Active Timers panel until paused, cancelled, acknowledged, or until the user confirms `Finish Cooking` on the entire recipe. | **Approved & Implemented** |
| **`S7-REV-Q4`** | Skip confirmation copy & isolated V2 branch | Skip warning updated to `"Are you sure you want to skip this step? This step might be needed for the recipe."`. Implementation executed in isolated sibling worktree `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy-stage-7-v2` on `feature/stage-7-cooking-studio-v2` branched from clean `feature/stage-7-cooking-studio-recovery` (`a25526c`), preserving both `a25526c` and original `feature/stage-7-cooking-studio` (`c18431e`, `78` entries) completely untouched. | **Approved & Implemented** |
