# Cooking Buddy — Stage 7 UX Reassessment & Recipe Task-Structure Investigation

- **Document ID:** CB-S7-REASSESS-001
- **Version:** 1.0
- **Status:** Read-Only Analysis & Proposal — Awaiting Product Owner Decisions (Not Authorized for Implementation)
- **Date:** 12 December 2026
- **Branch Verified:** `feature/stage-7-cooking-studio` (HEAD `c18431e`, Stage 7 implementation uncommitted; `develop` at `c18431e`, `main` at `f49ba0a`, `feature/stage-6-recipe-details` at `92a38fa`)
- **Governing Authorities:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`, `docs/decisions/PHASE_2_DECISION_LOG.md`, `docs/decisions/STAGE_7_DECISION_LOG.md`, `docs/planning/STAGE_7_IMPLEMENTATION_PLAN.md`, `docs/DEVELOPMENT_LOG.md`

---

## 1. Executive Summary

Product-owner testing of Stage 7 Cooking Studio on a real curated recipe — **`cb-in-04100` (`Coffee Recipe With Instant Coffee Powder`)** — revealed a fundamental gap between technical correctness and guided cooking usability:

1. **Root cause of the "huge paragraph" problem (verified directly in the source data):** Across **all `6,871` rows** of `data/raw/IndianFoodDatasetCSV.csv` and **all `2,594` curated recipes** in `recipe-data/recipes/recipes-001.json`–`recipes-011.json`, there are **zero internal newlines (`0 / 2,594`)** and **zero multi-paragraph breaks**. The upstream dataset concatenated HTML `<p>`/`<li>` blocks directly without inserting spaces or line breaks, leaving **`2,553 / 2,594` (`98.4%`)** curated recipes with missing spaces immediately after periods (e.g., `used.Pour`, `sugar.Microwave`, `minute.Take`). Because Stage 2 Part 2B's `split_instruction_steps()` (`scripts/recipe-processing/structure_recipes.py`) intentionally split only on internal `\n+` or explicit numbering, **100% (`2,594 / 2,594`) of curated recipes collapsed into `stepSplitBasis: "single_unsplit_block"` (`1` step, `1` task, `durationSeconds: null`)**.
2. **Guided UX gaps observed and audited:**
   - Users see an entire 241–4,353 character recipe paragraph (`median 1,079 chars`, `median 13 sentences`) inside one task card rather than one readable instruction at a time with Previous/Next controls.
   - New sessions drop directly into the workspace without the newly requested 10-second preparation countdown (with Skip, bypassed on resume).
   - Tasks currently require manually creating countdown timers rather than running automatic, monotonic, task-linked stopwatches when a task is started (with optional countdown timers kept separate).
   - Current Stage 7 requires clicking an explicit **Finish Cooking** button even after all tasks are finished, and has specific audit findings in task-completion timer stopping, Undo after a prior Undo (`startedAt` persistence edge case), global active-timer visibility, and Exit & Save confirmation.
3. **Recommended path (Hybrid Approach A + Curated Approach C):**
   - **Universal Instruction Segmentation (Approach A across all `2,594` recipes):** Deterministically segment prose into individual readable instructions (preserving 100% verbatim wording and exact sequence, protecting abbreviations/decimals/ellipses/Devanagari dandas, and merging tiny trailing fragments like `"Mix well."` / `"Keep aside."`) while keeping a safe **1 sequential task** default whenever genuine multi-task parallelism is not verified.
   - **Selective Human-Curated Multi-Task Sidecar (Approach B candidate detection + Approach C validated overlay):** Never auto-publish heuristic parallel DAGs (real dataset inspection proved naive concurrency regexes produce severe false positives, including idioms like `"at the same time"` and `"In the same kadai"` single-vessel steps). Instead, support a versioned, human-verified sidecar (`recipe-data/tasks/curated_tasks.json`) starting with high-value flagship multi-component Indian recipes (e.g., `cb-in-00052`, `cb-in-00725`, `cb-in-00034`, `cb-in-00078`, `cb-in-00821`) that maps exact instruction spans into named parallel/dependent Tasks while falling back cleanly to 1 sequential task for all uncurated recipes.

---

## 2. Exact Current Implementation & Data-Flow Findings

Traced directly from live repository files:

1. **Raw Source Ingestion (`scripts/recipe-processing/clean_data.py` & `data/raw/IndianFoodDatasetCSV.csv`):**
   - `6,871` rows; `0` empty `TranslatedInstructions`; `2,808` rows contain `\n`, **all `2,808` of which are trailing newline characters only** (`0` internal newlines across the entire CSV).
2. **Catalogue Structuring (`scripts/recipe-processing/structure_recipes.py` & `generate_catalogue.py`):**
   - `split_instruction_steps(raw_translated)` (lines 439–485) splits ONLY on internal `\r?\n+`, sequential `Step 1: ... Step 2: ...`, or sequential `1. ... 2. ...` at line starts. Because `0 / 2,594` curated recipes satisfy these patterns, every curated recipe emits `stepSplitBasis: "single_unsplit_block"`, `steps: [{ stepId: "step-1", order: 1, text: <entire paragraph>, durationSeconds: null, durationSource: "unspecified" }]`, and `tasks: [{ taskId: "task-1", stepId: "step-1", order: 1, dependsOn: [], durationSeconds: null, durationSource: "unspecified" }]`.
   - `extract_unambiguous_duration_seconds()` (lines 401–436) intentionally returns `(None, "unspecified")` for multi-sentence `single_unsplit_block` paragraphs so an embedded sub-clause duration (e.g., `"30 seconds"`) does not misrepresent the entire recipe.
3. **Database Types & Schema (`src/database/types.ts`, `src/database/schemas.ts`, `src/database/db.ts`):**
   - `CookingBuddyDB` is at `DATABASE_SCHEMA_VERSION = 1` (`16` tables).
   - `CookingTaskStatus` is `'Ready' | 'Waiting' | 'Completed' | 'Skipped'` (`src/database/schemas.ts:53`).
   - `TaskStateRecord` (`src/database/types.ts:144-155`) stores `{ taskId, status, completedAt, skippedAt, startedAt? }` inside the unindexed JSON column `cookingSessions.taskStates`.
   - `SnapshotStep` (`{ stepId, order, text, durationSeconds, durationSource }`) and `SnapshotTask` (`{ taskId, stepId, order, dependsOn, durationSeconds, durationSource }`) assume a 1:1 `task.stepId -> step.stepId` link rather than a `1:N` `Task -> Instruction[]` ordered instruction list.
   - `cookingSessionsRepository.ts` provides atomic `startSession`, `pauseActiveAndStartSession`, `claimSessionOwnership` / `renewSessionOwnership` / `releaseSessionOwnership` (`databaseMetadata` monotonic `fencingToken`), `autosaveSession` (D12 ownership + D05 revision + D14 immutable snapshot), and `completeSession` (4-table atomic `rw` transaction over `[databaseMetadata, cookingSessions, cookingHistory, sessionNotes]` enforcing `unique_history_per_session`).
4. **Stage 7 Services, Hook & UI:**
   - `src/services/cooking/taskDagEngine.ts`: validates DAG acyclicity (`validateTaskDag`), computes `Ready`/`Waiting`/`Completed`/`Skipped`, provides `completeTask`, `skipTask`, `undoTask`, `assessTaskStarted`, `markTaskStarted`, `getPreviousTaskId`, `getNextAvailableTaskId`, and `computeSessionProgress`.
   - `src/services/cooking/snapshotBuilder.ts`: builds deep-cloned `snapshotVersion: 1` records with the 5 `S7-D6` optional metadata fields and validates legacy + enhanced v1 snapshots.
   - `src/services/cooking/timerEngine.ts`: implements monotonic `performance.now()` countdown timers (`createTaskTimer`, `startTimer`, `tickTimers`, `pauseTimer`, `pauseAllRunningTimers`, `resumeTimer`, `resetTimer`, `cancelTimer`, `snoozeTimer`, `dismissTimerAlert`, `recoverTimersAfterReload`). No automatic stopwatch state exists yet.
   - `src/hooks/useCookingSession.ts`: enters directly into `'ready'` (no preparation screen); single-flight serialized autosave + `~5s` periodic checkpoints; `completeTaskById` does **not** currently stop running countdown timers linked to the completed task (audit finding against Blueprint §8.2); session completion requires explicitly opening `SessionCompletionDialog`.
   - `src/features/cooking-studio/CookingStudioPage.tsx` & `components/`: renders `ActiveTaskWorkspace` displaying the entire `step.text` block at once, `TaskTimerControls`, `ParallelTasksPanel`, `TimerAlertStack`, `CookingIngredientsPanel`, `RecipeStepsDrawer`, `SessionNotesDrawer`, `SkipTaskDialog`, and `SessionCompletionDialog`.
   - `tests/fixtures/cookingStudioFixtures.ts`: contains synthetic multi-task/parallel/diamond DAG fixtures (`buildDiamondDagTasks`, `buildMultiRootParallelTasks`, `buildSyntheticFullRecipe`, `buildLegacyV1Snapshot`) isolated from real catalogue files.

---

## 3. Actual Recipe-Source Structure Analysis

### Verbatim Case Study: Instant Coffee (`cb-in-04100`)

Observed directly in `recipe-data/recipes/`:

- **Recipe ID / Name:** `cb-in-04100` — `Coffee Recipe With Instant Coffee Powder`
- **Current catalogue structure:** `stepSplitBasis: "single_unsplit_block"`, `1` step, `1` task (`dependsOn: []`, `durationSeconds: null`).
- **Verbatim `source.TranslatedInstructions` (`789` chars, trailing `\n` only):**
  > `To begin making Coffee Recipe With Instant Coffee Powder, get all the ingredients ready. Use of cream is optional. But adds a definite creamy taste and texture to the coffee if used.Pour milk into two microwave safe serving cups, and add sugar.Microwave on full powder for a minute.Take the cups out, stir well and microwave again for a blast of 30 seconds if you find the coffee is still colder.Once it is hot, remove the cups from the microwave and add the instant coffee powder and give a nice stir till it dissolves.Once done, top it up with cream and give a stir to combine.Serve Coffee Recipe With Instant Coffee Powder along with healthy coffee time snacks like Methi Khakra Recipe (Gujarati Savory Crispy Flat Bread), Indian Spicy Masala Cookie Recipe (Khara Biscuit), Phool Makhana (Healthy Roasted Lotus Seeds Snack) or more.`
- **Structural observations:**
  - Notice `used.Pour`, `sugar.Microwave`, `minute.Take`, `colder.Once`, `dissolves.Once`, `combine.Serve`: **6 sentence/step boundaries lost their separator space** when upstream HTML tags were stripped.
  - Notice sentence 2 + 3 (`"Use of cream is optional. But adds a definite creamy taste and texture to the coffee if used."`): sentence 3 begins with coordinating conjunction `"But"` continuing sentence 2.
  - Notice the recipe is **100% sequential** — zero independent parallel tasks exist.

### Structural Patterns Observed Across All `2,594` Curated Recipes

- **Zero internal paragraph/newline breaks (`0 / 2,594`):** `1,051 / 2,594` end with a trailing `\n`; `0` contain an internal `\n`.
- **Pervasive HTML-stripping artifacts:**
  - `2,553 / 2,594` (`98.4%`) contain missing-space sentence joins (`[a-z].[A-Z]`, e.g., `aside.Heat`, `sizzle.Once`, `mix.Pour`).
  - `2,419 / 2,594` (`93.3%`) contain Unicode non-breaking spaces (`\u00A0`).
  - `301 / 2,594` (`11.6%`) contain unspaced camelCase merges left behind when HTML headings (`<h3>`/`<strong>`) or list items were stripped without punctuation (e.g., `cb-in-00078`: `To make the Dumpling / Kandeshi VadeMix besan flour`; `cb-in-00517`: `For the fried onionsIn a kadai`; `cb-in-00821`: `give it a good mixPour the Green Chutney Rava Dhokla batter`).
- **Explicit numbering is effectively absent:**
  - `0 / 2,594` have bullet lists.
  - `1 / 2,594` matches `Step N` (`cb-in-00959` has a single prose back-reference `"step 1 )"` — not a numbered step list).
  - `3 / 2,594` match inline `\d+. [A-Z]` — **all 3 are false positives** (numbers ending a sentence: `180.\xa0M` in `cb-in-00956`, `2.\xa0C` in `cb-in-01292`, `4. D` in `cb-in-08481`).
- **Bilingual Hindi recipes (`14 / 2,594`):** All `14` recipes where `source.Instructions !== source.TranslatedInstructions` (e.g., `cb-in-00148`, `cb-in-00242`, `cb-in-00412`, `cb-in-00476`) have clean English `TranslatedInstructions` and use Devanagari danda (`।`) as sentence terminator in `source.Instructions` (`14 / 14`).

---

## 4. Quantitative Task-Extraction Feasibility Analysis

Executed via deterministic read-only inspection over **all `6,871` raw CSV rows** and **all `2,594` curated recipes** (zero estimated or fabricated figures):

| Metric / Classification Category | Exact Count | Share of `2,594` Curated | Classification Criterion |
|---|---|---|---|
| Total raw CSV rows examined | `6,871` | — | `data/raw/IndianFoodDatasetCSV.csv` |
| Total curated recipes examined | `2,594` | `100.0%` | `recipe-data/recipes/recipes-001.json`–`011.json` |
| Recipes with usable non-empty instruction text | `2,594` | `100.0%` | Non-empty `TranslatedInstructions` (`min 241` chars, `median 1,079`, `max 4,353`) |
| Recipes with `< 100` chars or empty instructions | `0` | `0.0%` | Length check on trimmed `TranslatedInstructions` |
| Recipes with explicit internal newlines / multi-paragraphs | `0` | `0.0%` | `\n` inside trimmed text (`1,051` have trailing `\n` only) |
| Recipes with true explicit numbered or bulleted steps | `0` | `0.0%` | Verified after inspecting all `4` regex hits (`1` back-ref + `3` numeric sentence-end false positives) |
| Total segmented sentences across curated catalogue | `36,320` | — | Abbreviation/decimal/ellipsis-protected split (`min 2`, `median 13`, `mean 14.00`, `p90 22`, `max 45` per recipe) |
| Recipes with `>= 2` clearly separable readable instructions (no camelCase/ellipsis/malformed-dot ambiguity) | `2,262` | `87.2%` | Protected sentence split + `<4`-word trailing fragment merge, excluding camelCase/ellipsis/malformed-dot flags |
| Recipes containing residual segmentation edge-case markers | `332` | `12.8%` | Union of camelCase merged headings (`301`), ellipses (`19`), or lowercase-after-dot anomalies; still cleanly readable without data loss |
| Recipes with abbreviations (`min.`, `mins.`, `tsp.`, etc.) | `30` | `1.2%` | Protected before splitting (e.g., `cb-in-00375`, `cb-in-00440`, `cb-in-00929`) |
| Recipes with decimal numbers (`1.5`, `2.5`, etc.) | `19` | `0.7%` | Protected before splitting |
| Recipes with short `<4`-word standalone sentences (`"Mix well."`, `"Keep aside."`, `"Set it aside."`) | `542` | `20.9%` | Candidates for deterministic merge into preceding instruction (e.g., `cb-in-00001`, `cb-in-00049`, `cb-in-00065`, `cb-in-00078`) |
| Recipes with `>= 1` single unambiguous duration inside an individual segmented sentence | `994` (`1,553` sentences) | `38.3%` | Exact `DURATION_EXPR_RE` match without range/approx qualifier per individual sentence (currently `0` because paragraphs are unsplit) |
| Recipes with `2+` explicit sub-component intro headers (`To make the X`, `For the Y`) | `14` | `0.5%` | Multi-component sub-heading regex (e.g., `cb-in-00034`, `cb-in-00078`, `cb-in-00517`, `cb-in-00725`, `cb-in-00821`) |
| Recipes with explicit concurrency phrasing | `301` | `11.6%` | `meanwhile` (`186`), `while X is cooking/resting` (`77`), `in the meantime` (`28`), `at the same time` (`11`), `simultaneously` (`6`) — includes verified false positives |
| Recipes mentioning a separate vessel (`in another pan/bowl/pot`) | `98` | `3.8%` | Separate vessel regex |
| Recipes with BOTH `2+` sub-component intros AND concurrency phrasing | `1` | `0.04%` | `cb-in-00725` (`Vrat Ki Kachori Recipe`) |
| Recipes that must remain `1` sequential task under pure deterministic extraction | `2,594` (safe baseline) | `100.0%` | Zero recipes contain machine-provable branch-end join markers without human review |

### Epistemic Boundary: Source vs. Rules vs. Human Interpretation

| Category | What Can Be Established | Representative Real Recipe Evidence |
|---|---|---|
| **Explicitly stated by source** | Exact sentence sequence, verbatim English & Hindi wording, sub-heading phrases (`"For the fried onions"`), vessel constraints (`"In the same kadai"`), explicit wait/overlap phrases (`"Meanwhile when the tomatoes are boiling, take another pan"`). | `cb-in-04100` (sequential microwave coffee), `cb-in-00052` (tomato boiling + separate-pan tempering), `cb-in-00517` (same-kadai sequential components). |
| **Deterministically extractable** | Individual readable instructions (protecting abbreviations/decimals/ellipses, fixing missing-space joins on display, merging `<4`-word trailing fragments), single unambiguous per-instruction durations (`1,553` sentences across `994` recipes), and candidate lists for human task curation. | `cb-in-04100` cleanly yields `8–9` readable sequential instructions without altering a single word. |
| **Requires human interpretation** | Exact Task grouping boundaries, whether `"Meanwhile"` represents genuine concurrent cooking vs. trivial prep, **exact join-point sentence** where two parallel branches merge back together, and verifying that shared equipment (`"In the same kadai"` in `cb-in-00517`) or idioms (`"at the same time"` in `cb-in-00048`) do not create false parallelism. | `cb-in-00048` (`"coat the back of the spoon, but at the same time it should be runny"` = idiom, NOT parallel); `cb-in-00517` (`"For the roasted potatoes In the same kadai"` = sequential, NOT parallel); `cb-in-00052` (genuine parallel boil + temper/grind joining at `"Add the ground masala..."`). |
| **Cannot be established from source** | Missing cooking durations where prose gives ranges (`"5-6 minutes"`) or visual cues (`"until oil separates"`), unwritten parallel shortcuts not described by the author, or unmentioned equipment duplication. | `1,600 / 2,594` recipes have zero single unambiguous sentence durations; must remain duration-unspecified (`S7-D1`). |

---

## 5. Comparison of Approaches A, B, and C

| Dimension | Approach A — Instruction Segmentation Only | Approach B — Offline Deterministic Task Extraction | Approach C — Curated Structured Task Metadata (or Hybrid A + C) |
|---|---|---|---|
| **Accuracy & reliability** | **Very High** (`87.2%` clean; `12.8%` minor edge cases still readable verbatim without altering meaning). | **Low–Moderate for DAGs:** High false-positive risk on idioms (`cb-in-00048`), shared-vessel constraints (`cb-in-00517`), and branch-end join detection. | **Very High:** Human validation guarantees accurate task boundaries, names, and true DAG edges; Hybrid A+C gives safe fallback on all other recipes. |
| **Risk of altering recipe meaning** | **Near Zero** (exact wording & order preserved). | **High** if wrong parallel edges tell a cook to perform a dependent step too early or use an occupied pan. | **Near Zero** (verbatim source instruction indices preserved; zero prose rewriting). |
| **Supports real parallel cooking** | **No** (always 1 sequential task). | **Unreliably** (guesses join points). | **Yes** — genuine, verified parallel DAGs on curated multi-component Indian recipes (biryani, dhokla + chutney, kachori + filling, pachadi, etc.). |
| **Development effort** | **Low** (1–2 days: deterministic segmenter + UI + tests). | **High** (fragile NLP heuristics + extensive false-positive suppression, still imperfect). | **Moderate & Incremental** (A's segmenter + sidecar schema + offline candidate helper + initial curated set of e.g. `15–30` flagship recipes; expandable anytime). |
| **Maintenance cost** | **Very Low** (deterministic, zero ongoing curation). | **High** (brittle regex maintenance). | **Low–Moderate** (curated JSON sidecar validated by automated Python & Zod DAG tests; grows incrementally at product owner's pace). |
| **Compatibility with existing pipeline & Stage 7 DAG** | Compatible with existing `tasks[]` (1 task), needs `Task -> instructions[]` model. | Same schema needs, but risks invalid/misleading DAG edges. | **100% compatible** with existing `taskDagEngine.ts` (diamond/parallel/multi-root DAG already implemented & tested!). |
| **Compatibility with V1.0 scope** | **100% V1.0 compliant** (deterministic, offline, zero AI/ML). | **V1.0 compliant**, but violates Blueprint reliability & non-invention discipline if heuristics guess dependencies. | **100% V1.0 compliant** (offline curated data layer, immutable CSV preserved, zero runtime AI/ML). |
| **Schema / catalogue version impact** | Minor additive: `catalogueVersion: "1.1.0"` OR deterministic snapshot-time segmentation (zero Dexie migration). | Requires `catalogueVersion: "1.1.0"` + pipeline changes. | Additive sidecar (`recipe-data/tasks/curated_tasks.json`) registered in `manifest.json` (`catalogueVersion: "1.1.0"`); **zero Dexie migration**. |
| **Preserves existing recipes & personal data** | **Yes** (`recipeId`s unchanged; legacy v1 snapshots remain valid). | **Yes** (if `recipeId`s preserved). | **Yes** (`recipeId`s & raw CSV byte-identical; legacy v1 snapshots unaffected). |

---

## 6. Recommended Instruction Segmentation Strategy

Implement a single, shared, deterministic, **lossless** instruction segmenter (preserving 100% original wording and exact order — never summarizing, paraphrasing, or dropping text):

1. **Protect non-boundary periods first:**
   - Decimals (`1.5`, `2.5`), ellipses (`...`, `…`), and verified dataset abbreviations (`tsp.`, `tbsp.`, `min.`, `mins.`, `hr.`, `hrs.`, `sec.`, `secs.`, `approx.`, `etc.`, `e.g.`, `i.e.`, `no.`, `nos.`, `gm.`, `gms.`, `oz.`, `lb.`, `deg.`, `st.`, `dr.`).
2. **Split on reliable sentence boundaries (including HTML-concatenated joins):**
   - Internal newlines (`\r?\n+`), standard sentence-ending punctuation followed by whitespace (`(?<=[.!?।])\s+`), and HTML-stripped missing-space sentence joins (`(?<=[a-z][.!?])(?=[A-Z])` — fixing `2,553 / 2,594` recipes like `used.Pour` and `sugar.Microwave` cleanly on display without mutating `source.TranslatedInstructions`!).
   - Normalize `\u00A0` (non-breaking space) to regular space in derived display instructions only (preserving `source.TranslatedInstructions` verbatim).
3. **Conservative fragment merging (prevents useless 2-word instruction cards):**
   - Merge any trailing short fragment (`< 4` words, e.g., `"Mix well."`, `"Keep aside."`, `"Set it aside."` — observed in `542` recipes) onto the preceding instruction separated by a single space.
   - Merge leading-conjunction continuations (`^(?:But|And|Or)\s+`, e.g., Instant Coffee's `"But adds a definite creamy taste..."`) onto the preceding instruction so guidance stays coherent.
4. **Safe handling of `301` camelCase heading merges:**
   - Do **not** blindly split all `[a-z][A-Z]` occurrences (to avoid splitting brand/proper names); only split when a verified heading prefix (`For the ...`, `To make the ...`) precedes a capitalized imperative cooking verb, or leave unsplit verbatim if ambiguous.
5. **Bilingual Hindi (`14` recipes):**
   - Primary cooking guidance displays segmented English `TranslatedInstructions`; the Full Recipe Instructions drawer retains the verbatim `English / Original Source (Hindi)` toggle (with Devanagari danda `।` segmentation available cleanly if needed).
6. **Immutability:** `recipe.source.TranslatedInstructions` and `recipe.source.Instructions` remain 100% untouched byte-for-byte.

---

## 7. Recommended Task-Creation Strategy

Adopt the **Hybrid Approach A + Curated Approach C**:

1. **Universal baseline (all `2,594` recipes):**
   - Every recipe has at least `1` named task (e.g., `task-1`: `"Cook <Recipe Name>"` or `"Prepare & Cook"`) containing its deterministically segmented ordered `instructions[]` (`instruction-1 .. instruction-N`).
   - This immediately fixes Instant Coffee (`cb-in-04100` → `8` crisp one-at-a-time instructions) and all `2,594` recipes with zero risk of false parallelism.
2. **Selective human-curated multi-task overlay (`recipe-data/tasks/curated_tasks.json`):**
   - Use an offline read-only Python discovery script (Approach B as a **candidate finder only**) to list the highest-confidence multi-component and concurrency candidates (`14` multi-component recipes + top `meanwhile` + `another pan` recipes).
   - Human-curate an initial verified pilot set (e.g., `15–25` flagship Indian recipes such as `cb-in-00052`, `cb-in-00725`, `cb-in-00034`, `cb-in-00078`, `cb-in-00821`) into `recipe-data/tasks/curated_tasks.json`, where each curated task declares:
     - `taskId`, `title` (concise human-readable activity name, e.g., `"Boil Tomatoes"`, `"Temper & Grind Spice Powder"`, `"Combine & Finish Pachadi"`), `order`, `dependsOn[]`, and exact `instructionIndices` (strictly covering `0..N-1` verbatim without gaps, overlaps, or text rewriting — enforced by automated Python & Zod validation tests!).
   - Any recipe NOT present in `curated_tasks.json` deterministically receives the single sequential task containing all segmented instructions.

---

## 8. Explicit Rules for When Parallelism Is Permitted

A curated recipe entry may declare two tasks `A` and `B` as parallel (`B` does not depend on `A`, and `A` does not depend on `B`) **if and only if ALL five rules hold**:

1. **Output independence:** Neither task requires the cooked, cooled, ground, or kneaded output of the other to begin.
2. **Equipment non-exclusivity:** The source instructions do **not** require the same single vessel simultaneously (explicitly rejecting cases like `cb-in-00517`'s `"In the same kadai"`).
3. **Explicit source support:** The recipe explicitly describes overlapping work (`"Meanwhile"`, `"While the dough rests"`, `"take another pan"`) or clearly independent sub-components assembled later (`"For the chutney"` + `"For the dhokla"`).
4. **Verified join dependency:** Any downstream assembly/finishing task `C` that combines outputs of `A` and `B` must declare `dependsOn: [A, B]`.
5. **Human verification & automated DAG validation:** Every curated multi-task entry passes automated cycle/coverage validation AND explicit human review before entering `curated_tasks.json`. When in doubt, preserve strict sequential dependencies.

---

## 9. Proposed Cooking Studio UX & Interaction Model

### Conceptual Hierarchy

`Recipe → Tasks → Ordered Instructions → Automatic Task Stopwatch (+ Optional Countdown Timer)`

### Explicit Task State Machine (`Waiting` | `Ready` | `Active` | `Completed` | `Skipped`)

| State | Meaning | Stopwatch Running? | Allowed Transitions |
|---|---|---|---|
| **`Waiting`** | `>= 1` prerequisite task is neither `Completed` nor `Skipped`. | No | Unlocks to `Ready` automatically when all prerequisites become `Completed`/`Skipped`. Tapping explains unmet prerequisites. |
| **`Ready`** | All prerequisites satisfied; **not yet intentionally started by the user**. | **No** (never auto-starts merely upon becoming eligible!) | User clicks **Start Task** → `Active`; or user clicks **Skip Task** (with exact §8.2 confirmation) → `Skipped`. |
| **`Active`** | User explicitly started this task. Retains its own `currentInstructionIndex` and running automatic stopwatch. | **Yes** (while session is `Active`; pauses when session is `Paused`) | Navigate Previous/Next instruction; switch focus to another task (keeps stopwatch running!); **Complete Task** → `Completed`; **Skip Task** (after §8.2 warning) → `Skipped`. |
| **`Completed`** | User marked task complete. Stops task stopwatch and any linked countdown timers (§8.2). | No (final elapsed time preserved) | **Undo** → `Ready` (or `Active`) only if no direct/transitive dependent has started/finished. |
| **`Skipped`** | User confirmed exact Blueprint §8.2 skip warning. Stops task stopwatch/timers. Distinct from `Completed`. | No | **Undo** → `Ready` only if no direct/transitive dependent has started/finished. |

- **Intentional task start & single-task ergonomics:**
  - When multiple parallel tasks unlock into `Ready`, **none** start automatically — the cook deliberately taps **Start Task** on each branch they actually begin (preventing ghost stopwatches on untouched branches).
  - For the initial launch of a **single-task recipe** (or the single root task immediately after exiting/skipping the 10-second preparation screen), auto-activating that sole root task on entry eliminates an unnecessary second click while preserving intentional starts for every subsequent/parallel task (flagged as Decision `UX-D3` below for product-owner confirmation).
- **Switching between Active tasks:**
  - Switching focus from Active Task A to Ready/Active Task B moves Task A into a **permanently visible Active Tasks Strip** showing Task A's title, instruction progress (e.g., `Step 3/5`), and live ticking stopwatch — never hiding active parallel work!
- **One instruction at a time inside the selected task:**
  - Large, high-contrast instruction card showing `Instruction X of Y` with large `>=44px` **Previous Instruction** and **Next Instruction** buttons.
  - On the final instruction (`X === Y`) of an Active task, the primary button transitions cleanly to **Complete Task** (while allowing early completion if the cook chooses).
  - Switching away from a task and returning restores that task's exact saved `currentInstructionIndex`.
  - **Full Recipe Instructions** drawer remains 1 tap away at all times without leaving Cooking Studio or pausing any stopwatch/timer.

---

## 10. Stopwatch & Countdown Behaviour

### Automatic Task-Linked Stopwatches (New)
- **Lifecycle:**
  - Starts automatically at `00:00` when a task enters `Active`.
  - Runs independently per Active task; switching focus between tasks **never** pauses other Active tasks' stopwatches.
  - **Pause Session:** Freezes all Active task stopwatches (and any running countdown timers) atomically and saves exact monotonic `stopwatchElapsedSeconds` to IndexedDB.
  - **Resume Session:** Resumes all Active task stopwatches monotonically from their persisted `stopwatchElapsedSeconds`.
  - **Complete / Skip Task:** Stops that task's stopwatch immediately (preserving final elapsed duration) AND stops any running countdown timer linked to that task (fixing the Blueprint §8.2 audit gap!).
- **Monotonic D13 Compliance:**
  - Active stopwatch computes `elapsedMs = anchorElapsedMs + Math.max(0, clock.monotonicNowMs() - anchorMonotonicMs)` using `performance.now()` — **zero `Date.now()` elapsed-time math**, immune to wall-clock jumps and interval throttling.
  - Periodic `~5s` checkpoints + event-driven saves + `visibilitychange`/`pagehide` best-effort pause & save.
  - **Hard-crash / reload recovery (D13 locked):** Restores every active task stopwatch in **`Paused`** state at its last persisted `stopwatchElapsedSeconds` (subject to the same documented `~5s` checkpoint precision ceiling, never compensated via `Date.now()` deltas). Resuming the session resumes all Active task stopwatches cleanly.

### Optional Countdown Timers (Preserved & Refined)
- Strictly optional and task-linked (`S7-D1`: user-entered duration when helpful, pre-filled only when a task/instruction has a single unambiguous extracted duration, never invented, zero standalone timers).
- Existing `TimerAlertStack`, Web Audio synthesis (`classic_bell`, `gentle_chime`, `kitchen_buzzer`), visual autoplay fallback, independent simultaneous alerts, isolated Dismiss/Snooze/View Task, and non-auto-completion of tasks remain **100% intact**.
- Add Blueprint §8.3 **compact global timers/stopwatches overview pill** in the top bar (tap to view all active stopwatches + countdown timers and jump directly to any task) and inline countdown duration adjust.

---

## 11. Preparation Screen & Resume Behaviour

- **When shown:** Strictly before starting a **brand-new** Cooking Studio session (`/recipes/:recipeId/cook?servings=N` with no active session, or after choosing **Pause Existing Session and Start New**).
- **When bypassed completely:**
  - Opening `/recipes/:recipeId/cook?sessionId=...` (resuming an existing `Active` or `Paused` session).
  - Choosing **Resume Existing Session** on the Active Session Conflict screen.
  - Opening a session controlled by another tab (Read-Only / Take Over).
- **Behaviour:**
  - Clean, calm warm-editorial screen displaying recipe name, serving count, total tasks/instructions overview, quick link to preview ingredients, a **10-second preparation countdown** (purely a transition countdown — NOT persisted as a cooking timer, does NOT increment `activeDurationSeconds`), a prominent **Skip & Start Cooking** button, and a **Cancel / Back to Recipe Details** button.
  - **Zero orphan sessions:** Preloads recipe & builds the validated immutable D14 snapshot during the 10-second countdown, and executes `sessionsRepo.startSession` + D12 ownership claim **only when the countdown finishes or the user clicks Skip**. Cancelling during prep leaves zero orphan records in IndexedDB.
  - Respects `prefers-reduced-motion` (clean static numeric countdown without excessive animation).

---

## 12. Automatic Completion Behaviour

- **Trigger:** When the user completes or skips the final remaining non-terminal task (`progress.allDone === true`, zero `Waiting`/`Ready`/`Active` tasks left), **no separate Finish Cooking button is required**.
- **Blueprint §8.4 Tension & Recommended Design (Explicit Product-Owner Decision `UX-D1`):**
  - Blueprint §8.4 currently states: *"Confirm user finished before history creation. Optional rating/notes."*
  - **Recommended Option A (Immediate Auto-Completion + Post-Completion Rating/Notes Enrichment):**
    - Completing/skipping the final task automatically runs the existing single-flight atomic `completeSession` transaction (`[databaseMetadata, cookingSessions, cookingHistory, sessionNotes]`) — creating **exactly one** `cookingHistory` entry (`unique_history_per_session`), linking existing active `sessionNotes` to `historyId`, and releasing D12 ownership automatically.
    - Immediately transitions to the Recipe-Specific Completion Summary screen displaying completed vs. skipped task breakdown, total active cooking time, and optional inline controls to add a `1–5` rating (`cookingHistory.personalRating` via `cookingHistoryRepository`) and/or a post-cook note (`sessionNotes` linked to `historyId`) — still strictly respecting `S7-D4` (never touching recipe-wide `personalRatings` or `personalNotes`).
    - *Trade-off to note honestly:* Because `completeSession` commits immediately, the final task cannot be undone after clicking Complete/Skip on that last task.
  - **Alternative Option B (Auto-Open Completion Sheet on Final Task):**
    - No Finish Cooking button in the workspace, but completing/skipping the last task automatically opens the Completion confirmation sheet (1 tap to confirm + optionally rate/note, or Cancel to undo the final task before `cookingHistory` is written).
  - **Exit Cooking & Early Abandonment:** Keep **Exit Cooking** with Blueprint §8.4's explicit choice (**Continue Cooking** vs. **Exit & Save**; separate **Discard Session** with confirmation), removing the unnecessary workspace **Finish Cooking** button.

---

## 13. Persistence, Concurrency, Recovery, and Undo Implications

- **Zero Dexie Schema Migration (`DATABASE_SCHEMA_VERSION = 1` unchanged):**
  - All new per-task fields (`currentInstructionIndex?: number`, `stopwatchElapsedSeconds?: number`, `stopwatchRunning?: boolean`) live inside the existing unindexed JSON map `cookingSessions.taskStates`.
  - Extending `CookingTaskStatus` to include `'Active'` (`'Ready' | 'Waiting' | 'Active' | 'Completed' | 'Skipped'`) updates only the Zod union in `src/database/schemas.ts` — **zero IndexedDB schema version bump** and 100% backward compatibility with existing persisted sessions.
  - Optional `SnapshotTask.title?: string` and `SnapshotTask.instructions?: SnapshotInstruction[]` live inside the existing unindexed JSON `recipeSnapshot` (`snapshotVersion: 1` backward-compatible optional fields, with deterministic fallback to `steps` for pre-existing snapshots).
- **D12 Cross-Tab Ownership & Fencing Unchanged:**
  - Web Locks primary + `localStorage` advisory fallback + `indexeddb_only` fallback + `BroadcastChannel` + monotonic `fencingToken` in `databaseMetadata` checked inside every `rw` transaction alongside D05 `expectedRevision`.
  - On cooperative Take Over, the previous owner freezes all Active stopwatches + running countdown timers, flushes final autosave, and releases control; the new owner reloads latest `currentInstructionIndex`, `stopwatchElapsedSeconds`, `taskStates`, and `timerStates` before becoming editable.
- **Undo & Dependency Audit Findings (Two Concrete Fixes Needed in Revision Pass):**
  1. **Prior-Undo `startedAt` Lockout Bug (`src/services/cooking/taskDagEngine.ts`):** Currently, if a user completes `T1`, completes `T2`, clicks Undo on `T2` (reverting `T2` cleanly to `Ready`), and then tries to undo `T1`, `canUndoTask('T1')` falsely blocks Undo because `T2.startedAt` was left non-null even though `T2` was undone and has no timers or active stopwatch! **Fix:** Distinguish `hasActiveOrHistoricalDependentWork`: clear `startedAt` ONLY when an explicitly undone task has `0` elapsed stopwatch seconds AND zero linked/used timers — while STILL preserving `startedAt` whenever a dependent task had a timer created/started/paused/expired/reset/cancelled OR accumulated stopwatch time (`stopwatchElapsedSeconds > 0`)!
  2. **Blueprint §8.2 Task Completion Timer Stop (`src/hooks/useCookingSession.ts:696`):** `completeTaskById` and `skipTaskById` must immediately stop/pause any running countdown timer (and stop the automatic stopwatch) linked to the completed/skipped `taskId` inside the same state transition & autosave.
  3. **Passive Task Inspection vs. Starting:** Focusing a `Ready` task to read its first instruction before clicking **Start Task** must NOT set `startedAt` or block Undo of prerequisites.

---

## 14. Responsive Layout Recommendations

- **Mobile (`390×844`, `<640px`, `<MobileBottomNav />` suppressed):**
  - Compact top bar: Recipe title + progress bar (`X/Y tasks`) + **Pause/Resume** + **Global Timers/Stopwatches pill** (showing active count & tapping open a compact sheet) + **Exit**.
  - If `>= 1` other task is `Active`: single-row horizontally scrollable **Active Tasks Strip** right below the header showing each other Active task's title + live ticking stopwatch (`02:14`) for 1-tap switching.
  - Main focus area: **Current Task Card** displaying Task title & live stopwatch, **one large readable Instruction** (`Instruction 3 of 8`), and sticky bottom `>=44px` controls (**Previous** | **Next** / **Complete Task**), plus compact secondary row for **Ingredients**, **All Instructions**, **Tasks**, **Optional Timer**, and **Skip**.
- **Tablet (`768×1024`, `640px–1023px`):**
  - Spacious single-column focus card with inline top Active Tasks Strip, visible optional timer panel, and slide-over `SidePanel` drawers for Ingredients, All Instructions, and Session Notes.
- **Desktop (`1440×900`, `>=1024px`):**
  - Two-column layout (`2fr / 1fr`): Left = Focused Task with single large instruction, Previous/Next instruction controls, task stopwatch, and optional countdown timer; Right = Persistent **Tasks & Active Stopwatches Rail** (grouped cleanly into Active, Ready, Waiting with prerequisite cues, Completed/Skipped) plus 1-click drawers for Ingredients & Full Recipe Instructions.

---

## 15. Test Coverage & Acceptance Criteria

- **Segmentation & Curated Task Tests (Python + Vitest):**
  - Golden tests on real curated recipes including Instant Coffee (`cb-in-04100`), `cb-in-00001` (short `"Keep aside."` merge), `cb-in-00375` (`min.` abbreviation), `cb-in-00052` (parallel boil + temper/grind), `cb-in-00517` (sequential same-kadai guard), `cb-in-00048` (`"at the same time"` non-parallel guard), and `cb-in-00148` (Hindi `।` preservation).
  - Automated validation asserting every curated multi-task entry covers `100%` of segmented instruction indices without gaps, duplicates, cycles, or modified source wording.
- **State Machine, Stopwatch, Undo & Auto-Completion Tests (Vitest + Integration):**
  - `Waiting` → `Ready` → `Active` → `Completed` / `Skipped` transitions; Ready tasks never auto-start on unlock; per-task `currentInstructionIndex` preserved across switches.
  - Monotonic `performance.now()` stopwatches across ±2h `Date.now()` shifts, task switching (other stopwatches keep running), Pause/Resume Session, and D13 hard-crash recovery (`Paused` at persisted `stopwatchElapsedSeconds`).
  - Completing/skipping a task stops its stopwatch AND linked countdown timers (§8.2).
  - Undo edge cases: blocked by active/started/timer-used/completed dependents, allowed when a dependent was merely viewed (`Ready`, never started) or undone with zero execution work.
  - Automatic completion atomically creates exactly `1` `cookingHistory` row, links `sessionNotes`, releases ownership, and preserves single-flight safety + post-completion rating/notes handoff (`S7-D4`).
- **Playwright Chromium E2E (`390×844`, `768×1024`, `1440×900`):**
  - New session shows 10s preparation screen + Skip; `?sessionId=` resume bypasses it.
  - Instant Coffee (`cb-in-04100`) displays one instruction at a time with Previous/Next and running stopwatch, auto-completing cleanly on final task completion.
  - Multi-task parallel recipe runs two independent stopwatches concurrently across task switches with visible Active Tasks Strip.
  - Full preservation of D12 two-tab Take Over, D13 crash recovery, offline active session, and zero horizontal overflow / WCAG 2.2 AA keyboard accessibility.

---

## 16. Scope Impact & Catalogue / Schema Changes

- **Raw CSV (`data/raw/IndianFoodDatasetCSV.csv`):** **Zero changes** (remains byte-identical).
- **Dexie Database Version (`DATABASE_SCHEMA_VERSION = 1`):** **Zero schema migration required.** All additions are backward-compatible optional fields inside existing unindexed JSON columns (`recipeSnapshot`, `taskStates`) plus `'Active'` in `cookingTaskStatusSchema`.
- **Processed Catalogue (`recipe-data/`):**
  - **If Hybrid A + Curated C is approved:** Bump `catalogueVersion` to `"1.1.0"` (keeping `schemaVersion: "1.0.0"` backward-compatible or `"1.1.0"` additive), emit segmented `instructions[]` on recipe chunks (or derive deterministically in `structure_recipes.py`), and register optional sidecar `recipe-data/tasks/curated_tasks.json` in `recipe-data/manifest.json`. All `2,594` `recipeId`s remain identical, preserving 100% of user favourites, collections, notes, ratings, meal plans, history, and existing snapshots.
- **Dependencies:** **Zero new npm or Python dependencies.**

---

## 17. Risks, Limitations, and Unresolved Product Decisions

1. **Risk of over-segmenting `332` edge-case recipes:** Mitigated by conservative abbreviation/decimal protection, `<4`-word fragment merging, and never deleting characters; any unsplit camelCase heading remains readable verbatim inside its instruction.
2. **Manual curation effort for multi-task recipes:** Curating all `2,594` recipes manually is impractical for V1.0. Mitigated by Hybrid A + Curated C: `100%` of recipes gain readable step-by-step guidance immediately, while a focused pilot (`15–25` flagship multi-component Indian recipes) delivers authentic, verified parallel cooking in V1.0 and can expand safely in V1.5+.
3. **Automatic completion vs. final-task Undo trade-off:** Immediate auto-completion removes an extra click but finalizes the session immediately (addressed explicitly in `UX-D1` below).
4. **D12 & D13 platform ceilings remain unchanged:** Documented in `STAGE_7_DECISION_LOG.md §4` (no background JS execution when closed/suspended; `~5s` hard-crash checkpoint precision ceiling; fallback frozen-tab UI window with fenced persistence).

---

## 18. Staged Implementation Plan (Post-Approval, Not Yet Authorized)

| Revision Phase | Scope | Key Dependencies | Est. Effort |
|---|---|---|---|
| **Phase R1 — Segmentation & Curated Task Layer** | Add deterministic lossless segmenter + optional `recipe-data/tasks/curated_tasks.json` pilot (`15–25` verified multi-component recipes) + Python/Zod tests + `snapshotBuilder` support for `Task -> instructions[]`. | Product owner approves `UX-D2` & `UX-D4`. | 1–1.5 days |
| **Phase R2 — Task State (`Active`), Stopwatches & Undo Fixes** | Add `'Active'` status, per-task `currentInstructionIndex` + monotonic `stopwatchElapsedSeconds` (`D13`), stop linked timers on task Complete/Skip (§8.2), refine Undo `startedAt` edge case, wire automatic completion (`UX-D1`). | Phase R1 + `UX-D1`, `UX-D3`. | 1 day |
| **Phase R3 — Preparation Screen & Guided Studio UI** | Implement 10s Preparation Screen (with Skip, bypassed on resume), one-instruction-at-a-time `ActiveTaskWorkspace`, persistent `ActiveTasksStrip`, global top-bar active timers/stopwatches pill, inline timer adjust, Exit & Save modal (§8.4), and post-completion summary with optional rating/note enrichment. | Phase R2. | 1.5 days |
| **Phase R4 — Comprehensive Verification & Regression** | Update/expand unit, integration, Python catalogue, and Playwright E2E suites (`390×844`, `768×1024`, `1440×900`), verify zero regressions across Stages 1–6, and update `docs/DEVELOPMENT_LOG.md`. | Phase R3. | 0.5–1 day |

---

## Decision Discipline & Decisions Needed Before Implementation

### What Can Be Implemented Without Changing the Approved Blueprint
- Deterministic lossless instruction segmentation (one instruction at a time, Previous/Next instruction navigation, per-task instruction cursor, Full Instructions drawer).
- 10-second preparation countdown before new sessions (with Skip, bypassed on resume, zero orphan sessions on cancel).
- Distinguishing `Ready` vs. `Active` tasks with intentional user start and persistent visible **Active Tasks Strip**.
- Fixing the audited Blueprint §8.2 gap (stopping linked countdown timers on task completion/skip), §8.3 global active-timers overview + timer adjust, §8.4 Exit & Save confirmation, and the prior-Undo `startedAt` edge case.
- Automatic monotonic per-task stopwatches (`performance.now()`, D13 crash recovery to `Paused`, keeping optional countdown timers separate).

### What Requires a New Product-Owner Decision
- **`UX-D1` — Automatic Completion vs. Blueprint §8.4 Confirmation & Final-Task Undo:**
  - *Option A (Recommended):* Auto-complete immediately when the final task is marked Completed/Skipped (zero Finish button; atomic `completeSession` creates `1` `cookingHistory` entry immediately) and allow optional `1–5` rating + note enrichment on the Completion Summary screen (requires explicit Product Owner amendment to Blueprint §8.4 *"Confirm user finished before history creation"* for the all-tasks-done path).
  - *Option B:* No Finish button in workspace, but completing/skipping the last task automatically opens the Completion confirmation sheet (1 tap to confirm + optional rating/note, preserving final-task Undo if mis-tapped).
- **`UX-D3` — Auto-Start Sole Root Task After Preparation Screen:**
  - *Option A (Recommended):* When a recipe has a single initial root task (including all 1-task recipes like Instant Coffee), automatically start that sole root task (`Active` + stopwatch running) as soon as the 10-second preparation screen completes or is skipped; every subsequent or parallel `Ready` task still requires explicit user **Start Task**.
  - *Option B:* All initial tasks begin in `Ready` (stopwatch `00:00`, paused) until the user explicitly clicks **Start Task**.

### What Requires a Catalogue-Processing or Schema Decision
- **`UX-D2` — Task-Extraction Strategy (Approach A vs. Hybrid A + Curated C):**
  - *Option A (Recommended — Hybrid A + Curated C):* Apply deterministic instruction segmentation across all `2,594` curated recipes (1 sequential task baseline) **plus** a versioned, human-verified sidecar (`recipe-data/tasks/curated_tasks.json`) starting with `15–25` flagship multi-component Indian recipes for genuine verified parallel cooking (bump `catalogueVersion` to `"1.1.0"`, zero Dexie migration, immutable raw CSV preserved).
  - *Option B (Approach A only):* Deterministic instruction segmentation across all `2,594` recipes with 1 sequential task each for V1.0 (deferring real-catalogue multi-task curation to V1.5).
- **`UX-D4` — Per-Instruction Extracted Countdown Durations (Optional Pre-Fill):**
  - Segmentation unlocks `1,553` single unambiguous sentence-level durations across `994` recipes (where previously `0 / 2,594` could be extracted from unsplit blocks).
  - *Option A (Recommended):* Expose extracted per-instruction duration strictly as an **optional one-tap countdown suggestion** (never auto-starting a countdown, never inventing durations where absent, keeping the automatic task stopwatch independent).
  - *Option B:* Keep all countdown durations strictly user-entered (`durationSeconds: null` across catalogue `1.0.0`).

### Recommended Approach & Smallest Decision Set Needed Before Implementation

**Recommendation:** Approve **`UX-D1` Option A**, **`UX-D2` Option A (Hybrid A + Curated C)**, **`UX-D3` Option A**, and **`UX-D4` Option A**. Together, those **four concise decisions** resolve every remaining product and catalogue-processing question cleanly, transform Instant Coffee and all `2,594` recipes into a calm, readable, guided cooking experience with automatic monotonic stopwatches, deliver authentic human-verified parallel cooking on flagship Indian recipes without ever fabricating steps or dependencies, and preserve 100% of V1.0's data-integrity, D12, D13, D14, and Dexie v1 guarantees.
