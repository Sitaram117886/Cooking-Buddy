# Stage 2 — Part 2B: Processed Recipe Catalogue Report

## 1. Provenance & Catalogue Identity

- **Catalogue version:** `1.1.0`
- **Schema version:** `1.0.0`
- **Source CSV:** `data/raw/IndianFoodDatasetCSV.csv`
- **Source SHA-256:** `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`
- **Source bytes:** `24,151,935`
- **Licence:** CC0 1.0 Universal (Public Domain Dedication)
- **Catalogue content SHA-256:** `0ea55963b8755377458b974ac8622fe180fb3ea0d2958fae9b31cd666f36f599`
- **Dietary filtering (D07):** Disabled (`dietaryFilteringEnabled: false`)
- **Allergy safety guarantee:** Disabled (`canGuaranteeAllergySafety: false`)
- **Immutable source layer:** Dedicated top-level `recipe.source` preserving all 15 original CSV columns verbatim as strings, separate from derived fields

## 2. Qualification & Curation Summary

| Stage / Bucket | Recipe Count | Policy Disposition |
|---|---:|---|
| Immutable source CSV records | 6,871 | Preserved byte-for-byte |
| Part 1 Rejected records | 655 | Hard-excluded from catalogue |
| Part 1 Needs Review records | 511 | Hard-excluded from catalogue |
| Part 1 Approved pool | 5,705 | Eligible input pool for Part 2B curation |
| Approved excluded — zero mapped ingredients | 5 | Excluded per locked curation rule |
| Approved excluded — partial or ambiguous ingredients | 3,106 | Excluded (below 100% mapped / zero-ambiguous bar) |
| **Selected V1.0 catalogue recipes** | **2,594** | **100% mapped ingredients, 0 ambiguous ingredients** |

Curation adheres strictly to Blueprint §6.2: the catalogue launches with all qualifying `2,594` recipes rather than lowering quality standards to reach 3,000. Hindi-translated source records and diet-like `Course` labels are preserved whenever they satisfy the exact same quality criteria, while keeping `Course` and `Diet` strictly separate.

### Excluded Zero-Mapped Approved Records (5)

| Recipe ID | Source Srno | Display Name |
|---|---:|---|
| `cb-in-00118` | 118 | Chicken Tikka Taco Recipe Topped With Cheesy Garlic Mayo |
| `cb-in-02741` | 2741 | Homemade Kit Kat Bars Recipe |
| `cb-in-04472` | 4472 | Chickoo - Sapota Puree Recipe For Babies And Toddlers |
| `cb-in-05368` | 5368 | Ragi Or Finger Millet Powder/ Malt Recipe for Babies 6 Months & Above |
| `cb-in-05658` | 5658 | Homemade Soft Idli (Recipe In Hindi) |

## 3. Selected Catalogue Composition

### Cuisine Top-Level Groups

| Cuisine Group | Count | Share |
|---|---:|---:|
| Indian | 2,017 | 77.8% |
| Continental | 413 | 15.9% |
| Other | 164 | 6.3% |

### Difficulty Distribution (Blueprint §6.3)

| Difficulty | Rule | Count | Share |
|---|---|---:|---:|
| Easy | Total time < 20 min | 163 | 6.3% |
| Medium | Total time 20–45 min inclusive | 1,492 | 57.5% |
| Hard | Total time > 45 min | 939 | 36.2% |

### Source Origin & Preserved Audit Flags

- `english_original`: **2,580**
- `hindi_translated`: **14**
- Preserved diet-like `Course` records (kept separate from `Diet`): **15**

| Audit Flag | Selected Recipes |
|---|---:|
| `cuisine_ambiguous_approved` | 109 |
| `cuisine_bom_stripped_in_display` | 60 |
| `diet_like_course_label` | 15 |
| `duplicate_canonical_selected` | 371 |
| `long_cook_time_over_240m` | 11 |
| `long_prep_time_over_240m` | 46 |
| `source_origin_hindi_translated` | 14 |

## 4. Ingredient Structuring, Roles & Allergen Summary

- **Total structured ingredient mentions:** `28,924` (100.0% mapped to Part 2A canonical IDs, `0` ambiguous, `0` unresolved)
- **Role `essential`:** `28,606`
- **Role `optional` (explicit optional / explicit garnish wording only):** `318`

| Quantity Type | Mentions | Share |
|---|---:|---:|
| `exact` | 24,618 | 85.11% |
| `approximate` | 623 | 2.15% |
| `range` | 111 | 0.38% |
| `to_taste` | 1,912 | 6.61% |
| `as_required` | 571 | 1.97% |
| `unspecified` | 1,089 | 3.77% |
| `unknown` | 0 | 0.00% |

### Recipe-Level Allergen Rollup (Part 2A 67-Mapping Baseline)

- Recipes with >= 1 `verified` allergen mapping: **2,093**
- Recipes with >= 1 `needs_review`-only allergen mapping: **680**
- Recipes with no listed allergen mappings (never guaranteed allergen-free): **407**
- Coconut-to-tree-nut mappings: **0** (preserved from Part 2A).

## 5. Instructions, Steps & Cooking Tasks

- Total Recipe Steps: **35,377**
- Total Cooking Tasks (separate from steps, sequential dependencies only): **2,658**
- Steps with single unambiguous extracted duration (`durationSource: "extracted"`): **0**
- Steps with unspecified/ambiguous/range durations (`durationSource: "unspecified"`): **35,377**

| Step Split Basis | Recipes |
|---|---:|
| `deterministic_sentence_segmentation` | 2,575 |
| `newline_boundaries` | 0 |
| `explicit_numbering` | 0 |
| `single_unsplit_block` | 19 |

Note: Catalogue `1.1.0` applies deterministic lossless sentence segmentation across all 2,594 recipes (preserving 100% of original wording and order while leaving `recipe.source` byte-identical to the immutable CSV). Per UX-D4, sentence-level duration hints remain deferred (`durationSource: "unspecified"`) on segmented prose. Per UX-D2, 19 human-validated multi-component Indian recipes carry curated multi-task DAG definitions in `recipe-data/tasks/curated_tasks.json`, and 50 no-cook action-only recipes carry `stopwatchEligible: false`.

## 6. Generated Catalogue Chunks & Manifest Inventory

- **Manifest:** `recipe-data/manifest.json`
- **Chunk size:** `250` recipes per chunk (`11` chunks total)

| Chunk ID | Path | Recipes | First Recipe ID | Last Recipe ID | Bytes | SHA-256 (prefix) |
|---|---|---:|---|---|---:|---|
| `recipes-001` | `recipe-data/recipes/recipes-001.json` | 250 | `cb-in-00001` | `cb-in-00681` | 3,891,010 | `47327f5847f308f8...` |
| `recipes-002` | `recipe-data/recipes/recipes-002.json` | 250 | `cb-in-00694` | `cb-in-01506` | 3,786,620 | `99f9a2b675cc157e...` |
| `recipes-003` | `recipe-data/recipes/recipes-003.json` | 250 | `cb-in-01508` | `cb-in-02243` | 3,852,996 | `f97210d6267c0441...` |
| `recipes-004` | `recipe-data/recipes/recipes-004.json` | 250 | `cb-in-02245` | `cb-in-03036` | 3,876,598 | `70874328c5e858f3...` |
| `recipes-005` | `recipe-data/recipes/recipes-005.json` | 250 | `cb-in-03040` | `cb-in-03975` | 3,860,773 | `7b0581aec8677763...` |
| `recipes-006` | `recipe-data/recipes/recipes-006.json` | 250 | `cb-in-03977` | `cb-in-05169` | 3,873,832 | `4ab76eec06847c01...` |
| `recipes-007` | `recipe-data/recipes/recipes-007.json` | 250 | `cb-in-05170` | `cb-in-06346` | 3,980,813 | `c757e7aade4cc85d...` |
| `recipes-008` | `recipe-data/recipes/recipes-008.json` | 250 | `cb-in-06355` | `cb-in-07748` | 3,725,181 | `5e2a4433d1e8c04c...` |
| `recipes-009` | `recipe-data/recipes/recipes-009.json` | 250 | `cb-in-07754` | `cb-in-09459` | 3,702,541 | `374b198e76cefb18...` |
| `recipes-010` | `recipe-data/recipes/recipes-010.json` | 250 | `cb-in-09467` | `cb-in-12021` | 3,914,250 | `65b9359f46eb9e8f...` |
| `recipes-011` | `recipe-data/recipes/recipes-011.json` | 94 | `cb-in-12036` | `cb-in-14165` | 1,382,410 | `03e7de4edd00e375...` |
