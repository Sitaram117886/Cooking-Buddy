# Cooking Buddy --- V1.0 Implementation Readiness Plan

**Document ID:** CB-IRP-001\
**Version:** 1.0\
**Status:** Approved — Phase 2 Planning Baseline\
**Created:** 11 December 2026\
**Approved:** 11 December 2026\
**Authority:** Master Blueprint v1.0 + approved Phase 2 Decision Log

------------------------------------------------------------------------

## 1. Purpose

Translate the approved Cooking Buddy V1.0 requirements into an
executable, dependency-aware implementation plan. This plan does not
authorize coding by itself. Product-owner authorization is required
before implementation begins.

## 2. Source-of-truth rules

-   Master Blueprint v1.0 remains the baseline for all Phase 0
    requirements.
-   The Phase 2 Decision Log governs only the explicit clarifications it
    records.
-   The Phase 1 Understanding Report is an analysis artifact, not a
    requirements authority.
-   This plan organizes work; it cannot add or change product behaviour.
-   If requirements conflict or a necessary decision is missing, stop
    the affected work and ask the product owner.

## 3. Current project state

### Completed

-   Phase 0 product and technical blueprint approved.
-   Phase 1 understanding report prepared and reviewed.
-   Phase 2 original open details resolved or verified through
    product-owner decisions and source inspection.
-   Local project folder established.
-   `README.md`, `AGENTS.md`, blueprint DOCX/TXT, and understanding
    report present.
-   `.gitignore` created.
-   Local Git initialized on `main`.
-   Initial commit `09128d1` pushed to private GitHub repository
    `Sitaram117886/Cooking-Buddy`.
-   Actual recipe CSV structurally inspected in ChatGPT; source file
    still needs to be placed in the local project as the immutable
    input.
-   Phase 2 planning baseline documents reviewed and formally approved by
    the product owner (11 December 2026).

### Not yet done

-   React/Vite application scaffold.
-   Package installation.
-   Application source code.
-   Local application run.
-   `develop` branch and feature branches.
-   Netlify configuration or deployment.

## 4. Non-negotiable V1.0 guardrails

1.  Deterministic, local-first app; no runtime AI/LLM/ML, chatbot, or
    external AI API.
2.  No mandatory account, authentication, backend database, cloud sync,
    or cross-device sync.
3.  No Pantry Management or functional Shopping List; Shopping List is a
    Coming Soon page only.
4.  No public ratings/reviews/social features; personal ratings remain
    private.
5.  No custom recipe editor, equipment/utensil tracking, nutrition
    section in Recipe Details, or dark mode.
6.  Do not invent recipe facts, quantities, timings, substitutions,
    ratings, popularity, dietary claims, or allergen assurances.
7.  Personal data must survive catalogue changes/removal; stable recipe
    IDs and session snapshots are critical.
8.  Allergy data remains local and separate from dislikes; never
    guarantee allergy safety.
9.  Do not silently expand V1.0 or implement deferred V1.5/V2 features.
10. No secrets, credentials, or personal data in Git.

## 5. Stage-by-stage implementation plan

### Stage 1 --- Project Foundation

**Goal:** Establish a reproducible, strict TypeScript React/Vite
application and base engineering conventions.

**Planned work** - Confirm Node/npm versions and supported development
environment. - Create React + TypeScript + Vite scaffold. - Configure
Tailwind, React Router, TypeScript strict mode, linting/formatting, and
test tooling. - Establish source folder architecture and import
conventions. - Add base design tokens and foundational components only
after translating the approved visual direction into reviewed tokens. -
Configure Vitest and React Testing Library. - Add Playwright setup for
later E2E coverage. - Establish Git branch workflow and development
log. - Verify app starts locally and production build succeeds.

**Dependencies:** None beyond approved stack and local development
environment.

**Acceptance criteria** - App starts locally from documented commands. -
Strict TypeScript checks pass. - Lint/format checks pass. - Test runner
executes a baseline test. - Production build succeeds. - No deferred
feature or runtime AI dependency is present. - Git branch and commit
policy is documented.

**Open decisions before affected work** - Exact font families, HEX
values, gradients, spacing/radius tokens and component tokens (D08). -
First-launch/onboarding behaviour if a screen is required; do not invent
it.

### Stage 2 --- Catalogue & Database

**Goal:** Produce a quality-qualified, versioned recipe catalogue and
reliable local personal-data database.

**Planned work** - Copy the actual CSV into an immutable source location
in the project; preserve original bytes and provenance. - Build
Python/Pandas validation and processing scripts. - Inspect all source
Cuisine values and map to the approved top-level groups while preserving
original labels. - Review all Diet and Course values; keep them separate
and preserve raw values. - Build record-level qualification: Approved,
Needs Review, Rejected. - Curate up to 3,000 quality-approved recipes;
never lower standards just to reach the count. - Preserve source and
translated fields; mark unavailable quantities/durations explicitly. -
Generate stable recipe IDs and versioned catalogue output. - Define
ingredient dictionary/reference data, aliases, categories, allergens,
mappings and approved substitution structures. - Implement
Dexie/IndexedDB schema, migrations, repositories, indexes and
transaction boundaries. - Apply D01--D05 and D10--D16 where relevant. -
Add database integrity and migration tests.

**Dependencies:** Stage 1; source CSV copied locally.

**Acceptance criteria** - Source CSV checksum/provenance recorded;
original source is not mutated. - Validation report is reproducible. -
Every included recipe passes qualification requirements. - No fabricated
missing quantities, durations, or classifications. - Stable IDs are
deterministic and tested across regeneration. - All required database
tables, indexes and uniqueness constraints are tested. - Soft-delete,
restore, revision and dependency rules pass transaction tests. -
Catalogue manifest and schema versions are generated. - Dietary filters
remain disabled until the data qualification is approved.

**Critical technical design gates** - Exact revision
tables/fields/indexes (D05). - `cookingSessions.deleted_at` and index
(D01). - Disliked ingredient identity and representation (D02). -
Session snapshot schema/versioning (D14). - Recently Deleted dependency
model (D15). - Notification schema if database work includes it (D10).

### Stage 3 --- Shared UI & Shell

**Goal:** Build the responsive application shell and reusable UI states.

**Planned work** - Desktop top navigation and mobile fixed bottom
navigation. - Five primary destinations: Explore, What Can I Cook?, Meal
Planner, My Cookbook, Shopping List. - Profile icon and Settings
entry. - Responsive page/container framework. - Standard/compact recipe
cards, buttons, search variants, ingredient chips, dialogs, side panels,
bottom sheets and forms. - Skeleton, empty, error, retry, Not Found,
offline, unsaved-change and toast patterns. -
Keyboard/focus/accessibility baseline.

**Dependencies:** Stage 1 and stable shared data contracts from Stage 2.

**Acceptance criteria** - Correct five-destination navigation and no
separate Home tab. - Settings opens from profile icon. - Layout works at
approved viewport classes. - Shared components have
interaction/accessibility tests. - Shopping List displays Coming Soon
only.

### Stage 4 --- Explore & Search

**Goal:** Deliver catalogue discovery and search.

**Planned work** - Explore hero/search, cuisine browsing, featured
collections and quick recipes. - Search names, ingredients and
cuisine. - Grouped live suggestions, Enter-to-results, aliases and fuzzy
spelling. - Multi-select filters with OR within category and AND across
categories. - Approved sort options only. - Preference-driven cuisine
prioritization without hiding other recipes. - Dietary filters only
after D07 validation and explicit qualification.

**Dependencies:** Stages 2 and 3.

**Acceptance criteria** - All Explore sections follow approved order. -
All 82 source Cuisine values have been reviewed and mapped with
originals preserved. - Search is local and meets the under-300-ms target
on representative catalogue/device tests. - No Popular, Newest, or
Highest Rated sort. - No invented popularity or dietary claims. - Filter
logic and empty/no-result states tested.

### Stage 5 --- Ingredient Intelligence

**Goal:** Deliver ingredient-based recipe discovery.

**Planned work** - Ingredient dictionary with stable IDs, canonical
names, aliases, language and category. - English/Hindi/regional aliases
and fuzzy spelling. - Preserve distinct ingredient identities. - Unknown
manual ingredients remain selected. - Quick Mode presence-only
matching. - Detailed Mode quantity/unit comparison only where
reliable. - Essential/Optional/Substitutable relationship semantics. -
Approved recipe-specific substitutions. - Ready / Almost Ready / Explore
More classification and priority. - Disliked ingredient handling
consistent with D02; do not treat dislikes as allergies.

**Dependencies:** Stages 2 and 3.

**Acceptance criteria** - Quick Mode is initial default. - Mode
switching preserves selected ingredients and quantities. - No staple
assumptions. - No distinct ingredients merged. - Only approved
substitutes count as covered. - Each recipe appears in at most one
result group. - Unverifiable unit conversions show the approved
message. - Matching, alias, quantity and substitution edge cases have
unit tests.

### Stage 6 --- Recipe Details

**Goal:** Deliver complete recipe information and safe ingredient
analysis.

**Planned work** - Single scrolling page with sticky section
navigation. - Overview, Ingredients, Allergy Information,
Instructions. - Ingredient analysis and selected-serving scaling. -
Preserve source and translated instructions. - Show only available
structured steps, tips, warnings and durations. - Allergy
conflict/incomplete/no-listed-conflict states. - Personal notes access
and Start Cooking entry point.

**Dependencies:** Stages 2, 3 and 5.

**Acceptance criteria** - No nutrition or equipment section. - No
invented recipe content or durations. -
Exact/approximate/range/non-scalable quantity semantics preserved. -
Original recipe quantities remain intact. - Allergy information never
guarantees safety. - Desktop/mobile layouts and key journeys tested.

### Stage 7 --- Cooking Studio

**Goal:** Deliver reliable task-based cooking with timers, persistence
and recovery.

**Planned work** - Recipe Step vs Cooking Task distinction. - Task DAG
and Ready/Waiting/Completed/Skipped states. - Complete, skip, undo and
dependency recalculation. - Multiple independent task-linked timers and
separate alerts. - Session pause/resume/exit/discard behaviour. -
Frequent autosave and transaction-safe recovery. - Active-session
offline behaviour. - Recipe snapshot at session start. - Cross-tab
session locking and stale-write prevention. - Clock-safe timer
implementation. - Exactly-one cooking history record on completion.

**Dependencies:** Stages 2, 3 and 6.

**Acceptance criteria** - Skipped is never treated as Completed. - Exact
skip warning is used. - Timer expiry never auto-completes a task. -
Simultaneous timers have independent alerts. - Session recovery restores
paused and never auto-resumes. - Last successful autosave is recovery
point. - One tab controls a given session. - Stale writes are
rejected. - Catalogue changes do not alter active session snapshots. -
Completion transaction creates exactly one history record. -
Controlled-clock, crash, sleep/wake, tab closure, offline and browser
tests pass.

**Critical technical design gates** - Web Locks and fallback
ownership/recovery (D12). - Monotonic clock and persisted timer recovery
algorithm (D13). - Snapshot exact fields/migrations (D14).

### Stage 8 --- My Cookbook

**Goal:** Deliver private personal recipe organization and history.

**Planned work** - Favourites. - Collections and collection
membership. - Personal notes. - Private overall ratings. - Cooking
history. - Recipe-unavailable handling and personal-data preservation.

**Dependencies:** Stages 2, 3 and stable recipe IDs.

**Acceptance criteria** - Cookbook features remain mutually
independent. - Collection rules and soft deletion are atomic. - Personal
ratings are private and never become catalogue ratings. - Multiple notes
and session notes remain distinct. - History records each completed
attempt separately. - Catalogue removal preserves personal records.

### Stage 9 --- Meal Planner & Settings

**Goal:** Deliver weekly planning, preferences, allergies, timer
settings and data management.

**Planned work** - Fixed Monday--Sunday planner with four slots. -
Multiple recipe entries and custom meals. - Default servings and
independent entry servings. - D09 custom meal duplicate rules. - Cooking
preferences with D04 behaviours. - Allergy and disliked ingredient
settings with D02. - Timer-only notification settings with D03 and
D10. - JSON backup/restore with safe staging and commit. - Recently
Deleted and 30-day cleanup. - About App and Privacy Policy.

**Dependencies:** Stages 2, 3, 6, 8; Cooking Studio notification
contract from Stage 7.

**Acceptance criteria** - No dates or automatic week reset. - No
shopping-list integration. - Meal reminders remain deferred. - Custom
meal duplicate rules pass. - Preferences affect only approved
surfaces. - Backup failure preserves existing data. - Replace warns and
requires appropriate confirmation. - Parent/dependent
delete/restore/expiry tests pass. - Reset requires two confirmations.

### Stage 10 --- Integration and Release Preparation

**Goal:** Verify complete V1.0 product readiness.

**Planned work** - End-to-end integration and regression. -
Unit/component/E2E coverage. - Cross-browser and responsive checks. -
Accessibility audit against WCAG 2.2 AA. - Performance measurement
against Blueprint targets. - Security/dependency audit. - Backup/restore
and recovery testing. - Production build verification. - Netlify setup,
SPA redirects, HTTPS, production branch, deploy preview and rollback. -
Product-owner release review.

**Dependencies:** Stages 1--9.

**Acceptance criteria** - All nine formal milestones complete. - All 14
Blueprint release criteria satisfied. - No unresolved
critical/high-severity defects. - All five primary navigation
destinations behave correctly. - Catalogue and major user journeys
pass. - Cooking Studio reliability and database recovery pass. - Browser
matrix includes Chrome, Safari, Brave, Edge and Firefox. - Accessibility
and performance results documented. - Production build and Netlify
deployment verified. - Product owner explicitly approves release.

## 6. Formal milestone gates

  -----------------------------------------------------------------------
  Milestone               Included stages         Exit gate
  ----------------------- ----------------------- -----------------------
  M1 --- Foundation       1--2                    Running project,
                                                  validated catalogue and
                                                  database

  M2 --- Application      3                       Responsive layout and
  Shell                                           reusable component
                                                  system

  M3 --- Discovery        4                       Functional Explore and
                                                  Search

  M4 --- Ingredient       5                       Working
  Intelligence                                    ingredient-based
                                                  discovery

  M5 --- Recipe           6                       Complete Recipe Details
  Experience

  M6 --- Cooking          7                       Reliable Cooking Studio
  Experience                                      timers and recovery

  M7 --- Personal         8                       Favourites,
  Cookbook                                        collections, notes,
                                                  ratings and history

  M8 --- Meal Planning    9                       Functional planner and
                                                  Settings

  M9 --- V1.0 Readiness   10                      Integrated, tested,
                                                  production-ready
                                                  application
  -----------------------------------------------------------------------

Do not advance past a milestone with known milestone-blocking defects.

## 7. Git workflow

-   `main`: stable production/release branch.
-   `develop`: integration branch.
-   `feature/*`: individual feature branches.
-   Merge tested features into `develop`.
-   Only release-ready code goes to `main`.
-   No automatic pushes to `main`.
-   Meaningful commits and milestone/release tags.
-   No destructive Git operations without explicit product-owner
    approval.
-   Maintain a development log with completed work, pending work, and
    known issues.
-   Never commit secrets, credentials, local machine paths, or personal
    data.

## 8. FRIDAY working protocol

FRIDAY is the project IDE/agent name used by the product owner for
Google Antigravity.

Before implementation: 1. Read `AGENTS.md`. 2. Read the Master
Blueprint. 3. Read the Phase 2 Decision Log. 4. Read this plan. 5.
Inspect the actual repository and current Git state. 6. State the
current stage, objective, dependencies, files likely to change, and
tests. 7. Ask before acting if requirements conflict or are unclear.

During implementation: - Work on one bounded task at a time. - Explain
intended changes before broad or risky edits. - Preserve existing
approved behaviour. - Run relevant tests and report exact results. - Do
not claim tests passed unless actually run. - Do not modify the
Blueprint or Decision Log without product-owner authorization. - Do not
push to `main` automatically. - Ask before destructive commands,
dependency upgrades with broad impact, or data migrations. - Do not
introduce runtime AI or deferred features.

After each task: - Summarize files changed and why. - List
commands/tests run and outcomes. - Report known limitations and
follow-up tasks. - Report Git branch and working-tree status. - Wait for
the next task or approval where needed.

## 9. Decisions and technical gates to resolve during implementation planning

These are not permission to guess. Resolve each before the affected
implementation: - Exact database revision tables and indexes. - Disliked
ingredient identity/matching. - Notification schema
keys/types/defaults. - IndexedDB backup staging and crash-safe commit. -
Cross-tab lock fallback and abandoned-lock recovery. - Clock-safe timer
algorithm and browser verification. - Recipe snapshot schema and
migration. - Recently Deleted dependency graph and expiry. - Dietary
label qualification. - Exact visual tokens and fonts. -
First-launch/onboarding behaviour. - Netlify build and publish
configuration at release preparation.

## 10. Authorization boundary

This plan is a planning artifact, not an instruction to begin coding.
The Phase 2 Decision Log and this Implementation Readiness Plan were
reviewed and approved by the product owner on 11 December 2026.
Implementation begins only after the product owner explicitly authorizes
the start of implementation.

No calendar deadlines are assumed. Estimates should be produced after
technical discovery and task breakdown.
