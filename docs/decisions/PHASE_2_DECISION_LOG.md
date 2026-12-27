# Cooking Buddy --- Phase 2 Decision Log

**Document ID:** CB-P2-DL-001\
**Version:** 1.0\
**Status:** Approved — Phase 2 Planning Baseline\
**Created:** 11 December 2026\
**Approved:** 11 December 2026\
**Applies to:** Cooking Buddy V1.0\
**Companion documents:** `Cooking_Buddy_Master_Blueprint_v1.0.docx`,
`ANTIGRAVITY_UNDERSTANDING_REPORT.md`

------------------------------------------------------------------------

## 1. Purpose

This log records product-owner clarifications and decisions made after
approval of the Phase 0 Master Product & Technical Blueprint. It is a
traceability document; it does not silently rewrite the original
blueprint.

The original blueprint remains the baseline for all requirements that
have not been explicitly clarified or revised here.

## 2. Document precedence and conflict handling

Use the following rules:

1.  **Master Blueprint v1.0** is the authoritative baseline for Phase
    0-approved product scope, requirements, architecture, and release
    criteria.
2.  **This Phase 2 Decision Log** is authoritative only for the specific
    decisions recorded here, and only where a decision explicitly
    clarifies or supersedes an earlier open or conflicting detail.
3.  **Understanding Report** is an analysis and gap-identification
    document. It is not a source of product requirements and cannot
    override either the Blueprint or this Decision Log.
4.  **README.md** is an orientation document only. It is not a
    requirements authority.
5.  **AGENTS.md** contains operational instructions for FRIDAY and other
    coding agents. It must direct agents to consult the Blueprint and
    this Decision Log; it cannot independently change product behaviour.
6.  **Implementation plans, technical designs, code comments, and agent
    suggestions** are subordinate to the Blueprint and this Decision
    Log.
7.  If two authoritative documents appear to conflict, stop work on the
    affected requirement. Identify the exact sections, explain the
    conflict, and ask the product owner. Do not silently choose, merge,
    or infer a resolution.
8.  A later product-owner-approved decision may revise an earlier
    decision. Record the revision, date, rationale, affected IDs, and
    status. Preserve the prior entry as superseded rather than deleting
    its history.

## 3. Status vocabulary

-   **APPROVED** --- Product owner explicitly approved the behaviour or
    direction.
-   **APPROVED IN PRINCIPLE** --- Direction approved; exact design or
    implementation remains open.
-   **VERIFIED** --- Source or dataset was inspected and the stated
    finding was confirmed.
-   **DEFERRED** --- Deliberately outside active V1.0 implementation or
    postponed to a later phase.
-   **IMPLEMENTATION DETAIL** --- Behaviour is approved, but technical
    design and tests remain.
-   **PENDING REVIEW** --- Draft entry requiring explicit product-owner
    confirmation.

## 4. Decision register

### D01 --- Cooking session soft deletion

**Status:** APPROVED\
**Affected blueprint sections:** §11 (cookingSessions schema), §12
(indexes), §13.2 (deletion/restoration)

Add nullable `deleted_at` to `cookingSessions` and an index supporting
soft-deleted session retrieval/cleanup.

-   `deleted_at = null`: active/not deleted.
-   Timestamp: soft-deleted.
-   Preserve the session and associated session-note recovery behaviour.
-   Apply the existing 30-day Recently Deleted retention policy.
-   This resolves a schema/behaviour gap; it does not change the
    intended user-facing deletion policy.

**Implementation detail:** Confirm exact index shape and transaction
membership in the schema design.

### D02 --- Disliked ingredients

**Status:** APPROVED\
**Affected blueprint sections:** §3, §11 (`preferences`,
`allergyPreferences`), §14.3

Add `disliked_ingredients[]` to the existing global `preferences`
record. Keep it separate from `allergyPreferences`.

-   Allergies remain allergen/safety data.
-   Dislikes remain personal preference data.
-   A disliked ingredient must never be represented as a medical
    allergy.
-   Example distinction: a peanut allergy versus a dislike of bitter
    gourd.

**Implementation detail:** Define stable ingredient identity, treatment
of unknown/manual entries, and matching behaviour without conflating
dislikes and allergies.

### D03 --- Meal reminders

**Status:** APPROVED / DEFERRED\
**Affected blueprint sections:** §8.3, §11 (`notificationSettings`),
§5.6, §9

Defer functional meal reminders from V1.0. V1.0 notifications cover
Cooking Studio timer alerts only.

Approved timer-alert behaviour: - Sound and visual alert. - Repeat until
acknowledged. - Classic Bell is the default sound. - Snooze duration
defaults to one minute. - Preserve the approved timer controls and
settings.

No meal reminder scheduling, meal reminder triggers, or background meal
reminder functionality is active V1.0 scope.

### D04 --- Cooking preference behaviour

**Status:** APPROVED\
**Affected blueprint sections:** §5, §11 (`preferences`)

  -----------------------------------------------------------------------
  Preference                          Approved V1.0 behaviour
  ----------------------------------- -----------------------------------
  Preferred cuisines                  Prioritize in Explore; do not hide
                                      other recipes.

  Spice level                         Store only. Do not filter recipes
                                      because the dataset has no reliable
                                      spice-level field.

  Default servings                    Prefill Meal Planner servings.

  Measurement system                  Control displayed units only where
                                      reliable conversions exist.

  Preferred difficulty                Search filter after difficulty
                                      classification is finalized.

  Cooking time preference             Search filter.
  -----------------------------------------------------------------------

Do not invent recipe attributes or silently exclude recipes.

### D05 --- Cross-tab data revision tracking

**Status:** APPROVED; IMPLEMENTATION DETAIL\
**Affected blueprint sections:** §11, §12, §13.4

Add revision tracking to mutable personal records and separate Cooking
Studio session locking.

-   New records start at revision 1.
-   Each successful update increments the revision.
-   Before saving, compare the stored revision with the revision
    originally read.
-   Reject stale writes and request refresh/conflict resolution; never
    silently overwrite newer data.
-   Exact tables, fields, indexes, and transaction strategy must be
    specified during technical design.

### D06 --- Highest Rated sorting

**Status:** APPROVED --- REMOVE FROM V1.0\
**Affected blueprint sections:** §5.2, §9

Remove Highest Rated from V1.0 sorting.

-   Personal ratings remain private in My Cookbook.
-   Do not use private personal ratings as catalogue-wide ratings.
-   Do not introduce public ratings or inferred ratings.
-   Other approved sort options remain subject to the Blueprint.

### D07 --- Dietary filtering

**Status:** APPROVED; DATA QUALIFICATION REQUIRED\
**Affected blueprint sections:** §5.2, §6.1--6.3, §19.1

Before implementing dietary filters:

-   Validate the actual source `Diet` column and its values.
-   Expose only classifications supported by reliable and sufficiently
    consistent source data.
-   Preserve raw source labels and provenance.
-   Never infer dietary classification from recipe names or ingredients.
-   Defer unsupported filters.
-   Do not present source labels as medical, nutritional, or allergy
    guarantees.

### D08 --- Visual design direction and tokens

**Status:** APPROVED IN PRINCIPLE\
**Affected blueprint sections:** §4.1, §19.1

Preserve the existing warm editorial food-brand direction: - Cream/ivory
backgrounds and gradients. - Golden-yellow hero/highlight accents;
yellow must not dominate. - Soft beige card gradients. - Terracotta
accents, deep-brown typography, and natural-green accents. - Soft
rounded components, subtle shadows/borders, and organic transitions. -
Serif headings with clean sans-serif body typography.

Exact font families, HEX values, gradient directions, and component
tokens remain open for the design-system stage. Playfair Display and
Inter were examples, not locked selections.

### D09 --- Custom meal duplicates

**Status:** APPROVED\
**Affected blueprint sections:** §5.6, §9, §12.1

-   Different custom meal definitions may share the same name.
-   Prevent the same custom meal definition from appearing more than
    once in the same day and same meal slot.
-   The same custom meal may appear on different days or in different
    slots.
-   Definitions remain reusable.
-   Removing a planner entry does not delete the custom meal definition.

This is an explicit clarification of the previously open duplicate
behaviour.

### D10 --- Notification settings schema

**Status:** APPROVED; IMPLEMENTATION DETAIL\
**Affected blueprint sections:** §8.3, §11 (`notificationSettings`),
§14.3

Persist the following user preferences: - Timer sound
enabled/disabled. - Visual alerts enabled/disabled. - Selected alert
sound; Classic Bell default. - Volume. - Repeat until acknowledged. -
Snooze duration; one minute default.

Store browser notification permission status separately from user
preferences. Do not add an active meal-reminder setting in V1.0.

Exact field names, types, defaults, and migration handling must be
finalized in the technical schema.

### D11 --- Large backup/import safety

**Status:** APPROVED; IMPLEMENTATION DETAIL\
**Affected blueprint sections:** §13.1, §13.5, §14.1--14.2

Use a safe import pipeline: 1. Validate backup structure, schema, record
counts, relationships, and references. 2. Stage data in temporary
storage in manageable batches. 3. Verify the complete staged dataset. 4.
Commit only after successful verification. 5. If validation or staging
fails, discard staging and preserve the existing live database. 6.
Design final commit/recovery so a crash cannot leave a partially
replaced live database.

Test IndexedDB transaction lifetimes. Do not assume one long-running
transaction will remain active across asynchronous work.

### D12 --- Cooking Studio cross-tab session locking

**Status:** APPROVED IN PRINCIPLE; IMPLEMENTATION DETAIL\
**Affected blueprint sections:** §13.4--13.5, §15.4

Approved technical direction: - Use Web Locks API where supported for
exclusive session ownership. - Use BroadcastChannel to communicate
session ownership and state changes. - Provide a tested fallback for
browsers without Web Locks. - Recover abandoned locks safely after tab
closure/crash without allowing concurrent control. - Verify lock
ownership before writes. - Test tab closure, crashes, and interrupted
sessions.

The fallback and crash-recovery mechanism must be technically specified
and tested across the approved browser matrix.

### D13 --- Clock-safe Cooking Studio timers

**Status:** APPROVED; VERIFY ACROSS BROWSERS\
**Affected blueprint sections:** §8.3--8.4, §13.5, §15.3--15.4

-   Use a monotonic clock while the page is active.
-   Persist remaining time and recovery timestamps during autosave.
-   After restart/crash, restore timers paused using the last
    successfully saved remaining time.
-   Never automatically resume a recovered timer or mark a task
    complete.
-   Manual device-clock changes must not unexpectedly complete timers or
    add time.
-   Test sleep/wake, browser suspension, and clock changes across target
    browsers.
-   The last successful save is the recovery point; later unsaved
    changes may be lost, consistent with the Blueprint.

### D14 --- Cooking session recipe snapshot

**Status:** APPROVED; IMPLEMENTATION DETAIL\
**Affected blueprint sections:** §13.3, §8.4

At session start, preserve a snapshot containing: - Recipe identity and
catalogue version. - Recipe name and relevant descriptive information. -
Ingredients and quantities for selected servings. - Instructions and
structured steps. - Cooking tasks and dependencies. - Relevant warnings
and tips.

Existing sessions retain their original snapshot despite catalogue
updates. New sessions use the latest approved catalogue.

Exact snapshot fields, versioning, and migration strategy remain
technical design work.

### D15 --- Recently Deleted dependency handling

**Status:** APPROVED; IMPLEMENTATION DETAIL\
**Affected blueprint sections:** §13.2

-   Parent and dependent records are deleted/restored together where
    applicable.
-   If a dependency cannot safely be restored, preserve the remaining
    data and explain the limitation.
-   Parent expiry triggers permanent deletion of eligible dependents
    even if their individual expiry differs.
-   Unrelated records must never be deleted as a side effect.
-   Existing 30-day retention remains unchanged.

### D16 --- Actual source CSV validation

**Status:** VERIFIED --- STRUCTURAL VALIDATION\
**Affected blueprint sections:** §6.1--6.4, §19.1

The actual `IndianFoodDatasetCSV.csv` was inspected.

Verified structural findings: - 6,871 rows and 15 columns. - Expected
source columns are present. - 82 distinct cuisine values. - No exact
duplicate recipe names, URLs, or source serial numbers. - Six missing
`Ingredients` values and six missing `TranslatedIngredients` values;
other columns had no missing values. - Numeric time and serving fields
were parseable; time consistency checks found no prep+cook versus
total-time mismatches.

Qualification: - Structural validation does not establish semantic
correctness of every recipe or dietary label. - Unusual values require
record-level review; arbitrary thresholds must not automatically reject
recipes. - The final catalogue remains a separate Stage 2 curation task:
up to 3,000 quality-approved records, and fewer if quality requires
it. - The uploaded CSV must be copied into the local project as the
immutable source input before FRIDAY runs the catalogue pipeline. It is
not assumed to be present in the Antigravity/FRIDAY workspace merely
because it was uploaded in ChatGPT.

### D17 --- Netlify deployment configuration

**Status:** APPROVED --- DEFERRED UNTIL RELEASE PREPARATION\
**Affected blueprint sections:** Document Control, §16--17, §18--19.1

Approved deployment direction: - Netlify is the production hosting
target. - GitHub is the source repository. - `main` is the production
branch. - Deploy previews remain separate from production. - Verify SPA
redirects, HTTPS, build settings, environment configuration, and
rollback during release preparation. - Do not configure or deploy
production before the application exists and runs locally. - Exact build
command and publish directory must be verified against the actual Vite
scaffold; do not guess now.

### D18 --- GitHub repository and initial setup

**Status:** COMPLETED --- OPERATIONAL SETUP\
**Affected blueprint sections:** §16.3; operational setup record

Created private GitHub repository:
`https://github.com/Sitaram117886/Cooking-Buddy`

Local project repository initialized on `main`. Initial commit:
`09128d1 chore: initialize Cooking Buddy project documentation`

Six files were committed and pushed: - `.gitignore` - `AGENTS.md` -
`README.md` -
`docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` -
`docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.txt` -
`docs/reports/ANTIGRAVITY_UNDERSTANDING_REPORT.md`

The local `main` branch tracks `origin/main`. Repository is private and
may be made public later only after a secrets/privacy review. Do not
commit credentials, API keys, personal data, or machine-specific files.

The approved branch strategy remains `main` (stable production),
`develop` (integration), and `feature/*` (individual work). `develop`
and feature branches have not yet been created.

## 5. Explicitly unresolved implementation work

The approvals above do not mean every implementation detail is settled.
Before the affected feature is implemented, the team must specify and
test:

1.  Exact revision fields/indexes and conflict UX.
2.  Disliked ingredient identity and matching rules.
3.  Notification settings field names/types and permission-state
    representation.
4.  IndexedDB staging and crash-safe backup commit.
5.  Web Locks fallback and abandoned-lock recovery.
6.  Monotonic timer and persisted recovery algorithm across browsers.
7.  Recipe snapshot schema and migration strategy.
8.  Recently Deleted dependency graph and expiry algorithm.
9.  Dietary label qualification and filter scope.
10. Exact design tokens and font selection.
11. First-launch/onboarding behaviour where needed by the E2E plan.
12. Netlify configuration during release preparation.

The Phase 1 Understanding Report also recorded other observations. They
remain analysis notes unless explicitly approved here; do not treat them
as independent requirements.

## 6. Change control

Any proposed change to a locked requirement must be presented to the
product owner with: - Current requirement and source section. - Proposed
change. - Reason and user impact. - Data migration and compatibility
impact, if applicable. - Tests and acceptance criteria. - Whether it
changes V1.0 scope.

Wait for explicit product-owner approval before implementing a scope or
behaviour change. Update this log with a new decision/revision entry.
Never erase historical decisions.

## 7. Review and sign-off

**Status:** Approved — Phase 2 Planning Baseline.\
The entries above have been reviewed and formally approved by the
product owner as the Phase 2 planning baseline record.

Product Owner approval: Approved\
Approval date: 11 December 2026\
Version approved: 1.0

------------------------------------------------------------------------

## 8. Stage 6 Decision Addendum (Approved --- Recipe Details)

**Status:** Approved --- Stage 6 Planning Baseline (Pending Implementation Authorization)\
**Approved:** 11 December 2026\
**Detailed record:** `docs/decisions/STAGE_6_DECISION_LOG.md` (`CB-S6-DL-001`)\
**Implementation plan:** `docs/planning/STAGE_6_IMPLEMENTATION_PLAN.md` (`CB-S6-IP-001`)

The following eleven Stage 6 (Recipe Details / Milestone M5) decisions were reviewed and explicitly approved by the Product Owner. They extend the approved Phase 2 baseline without modifying or erasing Phase 0 Blueprint requirements or Phase 2 decisions D01--D18.

-   **S6-D1 --- Layout and navigation (APPROVED):** Single scrolling Recipe Details page with four sticky-navigation sections (`Overview`, `Ingredients`, `Allergy Information`, `Instructions`); desktop breakpoint `1024px` (side-by-side image and overview at `>=1024px`, stacked image-first on tablet and mobile); horizontal scrolling sticky navigation on narrow screens; active-section highlighting, appropriate anchor offsets, and `prefers-reduced-motion` accessibility.
-   **S6-D2 --- Servings (APPROVED):** Initialize from valid `?servings=N`, otherwise `recipe.servings`; allow `1`--`100` servings; invalid URL values fall back to `recipe.servings`; never modify global `preferences.defaultServings`.
-   **S6-D3 --- Quantity scaling (APPROVED):** Scale exact numeric quantities, numeric approximate quantities (retaining approximate status), and both endpoints of numeric ranges; never scale non-numeric approximate, `to_taste`, `as_required`, `unspecified`, or `unknown` quantities; preserve original quantities; nonlinear ingredients retain their original quantities rather than being automatically scaled and display clearly labelled generic guidance (such as `Adjust to taste` or `Scale cautiously`) never presented as recipe-author guidance.
-   **S6-D4 --- Measurement systems (APPROVED):** Apply D04 `measurementSystem` strictly within existing Stage 5 same-dimension conversion constants (no volume-to-mass or unsupported conversions) with cooking-friendly rounding and original values preserved: `metric` converts supported imperial `oz`/`lb` to `g`/`kg` and retains suitable `tsp`/`tbsp`/`cup` units; `imperial` converts supported `g`/`kg` to `oz`/`lb` and `ml`/`L` to cups/spoons; `indian` preserves authored units.
-   **S6-D5 --- Allergy information (APPROVED):** Verified allergen conflicts receive clear warnings; `needs_review` mappings must never be treated as confirmed conflicts; incomplete mappings receive uncertainty warnings; always display the Allergy Information section and persistent cross-contamination disclaimer; explain when no allergies are configured and link to Settings; keep D02 disliked ingredients separate; never claim a recipe is allergy-safe.
-   **S6-D6 --- Instructions and provenance (APPROVED):** Display a single instruction block when no structured steps exist while keeping the implementation extensible for future structured instructions; provide Hindi-original / English-translation toggle for the `14` genuinely translated recipes; omit missing descriptions, tips, warnings, and durations; include a compact Source & Provenance disclosure identifying the dataset and CC0 1.0 licence and labelling the source `Diet` field as unverified.
-   **S6-D7 --- Unavailable recipes (APPROVED):** Invalid or malformed recipe IDs show Not Found; valid recipe IDs missing from the catalogue show Recipe Unavailable; preserve all associated personal records (favourites, collection assignments, personal notes, personal ratings, cooking history) as well as historical and soft-deleted records wherever the existing model supports them, with zero automatic orphan cleanup.
-   **S6-D8 --- Save to Cookbook (APPROVED):** Favourites and collection assignments remain independent; support assignment to multiple existing collections and inline collection creation using existing validation and limits; do not implement the full Stage 8 My Cookbook experience.
-   **S6-D9 --- Personal Notes and ratings (APPROVED):** Support multiple plain-text personal notes per recipe in local IndexedDB (create, edit, soft-delete, Undo, and D05 revision safety, separate from `sessionNotes`); existing private overall personal rating may be displayed read-only; rating creation/management remains in Stage 8 (and Cooking Studio completion in Stage 7); zero public reviews or ratings.
-   **S6-D10 --- Cooking Studio handoff (APPROVED):** New session handoff uses `?servings=N`; resume handoff uses `?sessionId=...`; restore existing session state when resuming and handle invalid or unavailable session IDs gracefully; test the handoff contract without modifying the Stage 7 Cooking Studio placeholder or prematurely implementing Stage 7 functionality.
-   **S6-D11 --- Ingredient row presentation (APPROVED):** Show adjusted quantity prominently with original authored quantity available as secondary information whenever scaling or conversion changes it; preserve original quantity and `originalText`; display ingredient name, available preparation note, optional badge, matching status, and allergy cues when supported; keep disliked and allergy indicators separate; never invent ingredient information.
