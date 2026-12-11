# Cooking Buddy — Stage 5 Decision Log (Ingredient Intelligence)

**Document ID:** CB-S5-DL-001  
**Version:** 1.0  
**Status:** Approved — Stage 5 Product Decisions  
**Date:** 11 December 2026  
**Applies to:** Cooking Buddy V1.0 — Stage 5 (Ingredient Intelligence / Milestone M4)  
**Authority Hierarchy:** Subordinate to `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` and `docs/decisions/PHASE_2_DECISION_LOG.md`. Does not modify Phase 0 or Phase 2 locked requirements.

---

## 1. Verified Baseline

- **Git baseline:** `develop` at `e32403c` (`merge: integrate Stage 4 Explore and Search into develop`), working tree clean, `main` untouched at `f49ba0a`.
- **Implementation branch:** `feature/stage-5-ingredient-intelligence` created from local `develop` (`e32403c`).
- **Source dataset:** `data/raw/IndianFoodDatasetCSV.csv` preserved byte-for-byte (SHA-256 `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`).
- **Curated recipe chunks:** All 11 chunks (`recipes-001.json`–`recipes-011.json`, `2,594` curated recipes) preserved byte-for-byte.

---

## 2. Formally Recorded Stage 5 Decisions

### S5-D1 — Deterministic Compact Matching Index

- **Status:** APPROVED
- **Blueprint refs:** §5.3, §6.4, §15.5
- **Decision:**
  - Generate a deterministic compact `recipe-data/matching-index.json` via `scripts/recipe-processing/generate_catalogue.py` and register its `path`, `recipeCount`, `ingredientRowCount`, `byteSize`, and `sha256` in `recipe-data/manifest.json`.
  - Include per recipe-ingredient row: `ingredientId`, `role` (`essential` | `optional`), `quantity`, `quantityMax`, original `unit`, `unitNormalized`, and `quantityType`.
  - Load `matching-index.json` and `ingredients/substitutions.json` lazily when What Can I Cook? is opened (`loadMatchingBundle`), with singleton in-memory caching, concurrent request deduplication, Zod validation, and failed-promise eviction for retry.
  - Never load any of the 11 full recipe chunks to perform ingredient matching.
- **Verified generated artifact:** `1,908,789` bytes (`1.82 MB`) raw, `125,027` bytes (`122.1 KB`) gzipped, `2,594` recipes, `28,924` ingredient rows (`28,606` essential, `318` optional, `677` recipes with duplicate canonical ingredient rows preserved), SHA-256 `41f63d005b87d0ad9dbcefa2e668c5f42ce024b50e69df9675f76d9d0ca1d2dd`.

### S5-D2 — Unit Conversion Policy

- **Status:** APPROVED
- **Blueprint refs:** §5.3, §7.2
- **Decision:**
  - Volume conversions (base `ml`): `1 tsp = 5 ml`, `1 tbsp = 15 ml`, `1 cup = 240 ml`, `1 l = 1,000 ml`.
  - Mass conversions (base `g`): `1 kg = 1,000 g`, `1 lb = 453.592 g`, `1 oz = 28.3495 g`.
  - Strictly same-dimension conversions only: zero volume-to-mass conversions and zero density tables in V1.0.
  - Discrete units (`clove`, `sprig`, `inch`, `stalk`, `small`, `large`, `packet`) support same-unit comparisons only.
  - Numeric `whole` / unitless count rows compare within the `count` dimension only when `quantity` is a valid positive number; non-numeric rows carrying `unit: "Whole"` (e.g., `"Whole Wheat Flour - for dusting"`) are never treated as counts.
  - Approximate units (`pinch`, `handful`, `drop`) never undergo numerical conversion.
  - Original source quantities and units are preserved verbatim.

### S5-D3 — Quantity Verification, Ranges & Uncertainty

- **Status:** APPROVED
- **Blueprint refs:** §5.3, §7.2, §7.3
- **Decision:**
  - Keep presence verification and quantity verification separate.
  - **Quick Mode** (initial default): presence-only matching; ignores quantities; never assumes staples (`assumesStaplesAvailable: false`).
  - **Detailed Mode**: compares quantities only when compatible and reliable; preserves entered quantities across mode switches without silently discarding input.
  - Below requirement → `Partial` (confirmed shortage). Meets requirement → `Available` only when no additional requirement for the same canonical ingredient remains unresolved.
  - `to_taste` and `as_required` rows are presence-only.
  - Missing quantities, incompatible units, approximate/unspecified requirements, and range upper-bound uncertainty display exact copy **`Unable to verify quantity`**.
  - Uncertainty never counts as a confirmed shortage and never silently passes as sufficiency (`Ready to Cook` requires zero missing/short AND zero unverifiable essential ingredients; uncertain recipes are never given a manufactured missing/shortage count or forced into `Explore More`).
  - **Approved Clarification (`AUD-03`):** When a recipe in Detailed Mode has zero confirmed missing essential ingredients, zero confirmed short (`Partial`) essential ingredients, and one or more unresolved essential quantity requirements (`unverifiableEssentialCount >= 1`), it is classified under **`Almost Ready`** (`classificationReason: 'quantity_unverified'`) with:
    - A neutral **`Quantity unverified`** badge on the recipe card.
    - `missingEssentialCount = 0` and `partialEssentialCount = 0` (never implying missing ingredients or confirmed shortages).
    - Exact `Unable to verify quantity` messaging preserved for the unresolved ingredients.
  - Duplicate canonical ingredient rows within a single recipe are aggregated by canonical `ingredientId` so an ingredient is never double-counted during classification.

### S5-D4 — Disliked Ingredients in What Can I Cook?

- **Status:** APPROVED
- **Blueprint refs:** §3, §11 (`preferences`), §14.3; Phase 2 Decision D02
- **Decision:**
  - Read existing `preferences.dislikedIngredients` via `DatabaseProvider` / `useDiscoveryContext`.
  - Display a strictly neutral, non-allergy indicator (`Contains disliked: ...`) when a matched recipe contains a disliked ingredient; never use allergy terminology or allergy badge styling.
  - Never automatically hide or demote recipes containing disliked ingredients.
  - Keep disliked-ingredient evaluation completely separate from `evaluateCardAllergy`.
  - Match canonical dislikes by exact canonical `ingredientId`; match manual dislikes by safe exact normalized matching without guessing ambiguous terms or merging `distinctFrom` identities.
  - Leave Explore and Search behavior unchanged in Stage 5; Settings editing UI remains deferred to Stage 9.

### S5-D5 — Quantity Scaling Deferred

- **Status:** APPROVED — DEFERRED TO STAGE 6
- **Blueprint refs:** §7.2, §16.1
- **Decision:**
  - Do not implement a recipe-serving scaling utility in Stage 5. Only quantity handling required for ingredient matching is included in Stage 5; serving scaling belongs to Stage 6 (Recipe Details) and Stage 7 (Cooking Studio).

### S5-D6 — Alias Additions & Recipe-Specific Substitutions

- **Status:** APPROVED
- **Blueprint refs:** §5.3, §6.4, §7.1, §7.3
- **Decision:**
  - Add `red chili` and `red chilies` as English aliases of `ing-red-chilli-fresh` in `scripts/recipe-processing/reference_definitions.py`.
  - Add `lal mirch` to `AMBIGUOUS_OR_COMPOUND_TERMS` with explicit candidates `['ing-red-chilli-fresh', 'ing-red-chilli-dry', 'ing-red-chilli-powder']` (never auto-selected).
  - Preserve all existing distinct identities (`coriander leaves/seeds/powder`, `fresh ginger/dry ginger powder`, `green chilli/red chilli/green capsicum`, `peanuts/tree nuts`, etc.).
  - Keep production `recipe-data/ingredients/substitutions.json` at `approvedSubstitutions: []`.
  - Implement and fixture-test full recipe-specific substitution evaluation (`approvalStatus === 'approved'`, exact `recipeId` + `originalIngredientId` matching, ratio scaling in Detailed Mode, rejecting `pending_review`/`rejected`/wrong-recipe entries).
