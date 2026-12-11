# Cooking Buddy — Stage 2 Part 2A Reference Data Report

- **Stage:** Stage 2 — Part 2A (Reference Data Layer)
- **Schema Version:** `1.0.0`
- **Source CSV:** `data/raw/IndianFoodDatasetCSV.csv` (`6,871` immutable rows)
- **Verified Source SHA-256:** `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`
- **Dietary Filtering (D07):** `Disabled` (`dietaryFilteringEnabled = false`)
- **Final Processed Recipe Catalogue (Part 2B):** Not generated yet (`recipe-data/manifest.json` and `recipe-data/recipes/` deferred to Part 2B).

---

## 1. Reference-Data Inventory

| Output File | Contents | Record Count |
| :--- | :--- | ---: |
| `recipe-data/ingredients/dictionary.json` | Categories (`14`) + canonical ingredients | 266 ingredients |
| `recipe-data/ingredients/normalization_mappings.json` | Exact alias lookup (`1096` keys; `830` non-canonical aliases) + ambiguous/compound review list (`15`) | 1,096 lookup keys |
| `recipe-data/ingredients/substitutions.json` | Approved recipe-specific substitution schema (zero fabricated substitutes) | 0 approved entries |
| `recipe-data/allergens/allergens.json` | Central allergen catalogue (peanuts strictly separate from tree nuts) | 13 allergens |
| `recipe-data/allergens/ingredient_allergen_mappings.json` | Ingredient-to-allergen mappings (`51` verified, `16` needs_review) | 67 mappings |
| `recipe-data/metadata/cuisines.json` | Approved 82-value raw Cuisine mapping (`Indian`, `Continental`, `Other`) | 82 raw cuisines |
| `recipe-data/metadata/courses.json` | Raw Course reference metadata (separate from Diet; 7 diet-like labels flagged) | 20 raw courses |
| `recipe-data/metadata/diet_provenance.json` | Raw Diet provenance metadata (`dietaryFilteringEnabled: false` per D07) | 10 raw diet labels |

---

## 2. Empirical Coverage Against the `5,705` Approved Candidate Pool

Every ingredient mention across the `5,705` Part 1 `Approved` recipes was evaluated using strict exact-alias lookup (zero fuzzy guessing):

| Metric | Mentions | Share | Unique Stripped Phrases |
| :--- | ---: | ---: | ---: |
| Mapped to canonical `ingredientId` | 64,634 | 93.01% | 410 |
| Flagged as ambiguous / compound (not silently guessed) | 989 | 1.42% | 12 |
| Unresolved / unmapped (preserved as original text for iterative expansion) | 3,869 | 5.57% | 1,284 |
| **Total Approved-Pool Ingredient Mentions** | **69,492** | **100.00%** | **1,706** |

---

## 3. Ambiguous / Compound Terms & `needs_review` Allergen Mappings

### Ambiguous or Compound Source Terms (Preserved Without Silent Merging)

| Term | Approved-Pool Mentions | Candidate IDs | Handling Policy |
| :--- | ---: | :--- | :--- |
| `cheese` | 90 | `ing-mozzarella-cheese`, `ing-cheddar-cheese`, `ing-parmesan-cheese`, `ing-feta-cheese`, `ing-cream-cheese` | `preserve_generic_dairy_review` |
| `coriander` | 26 | `ing-coriander-leaves`, `ing-coriander-seeds`, `ing-coriander-powder` | `require_context_or_manual_review` |
| `dhania` | 0 | `ing-coriander-leaves`, `ing-coriander-seeds`, `ing-coriander-powder` | `require_context_or_manual_review` |
| `dhaniya` | 0 | `ing-coriander-leaves`, `ing-coriander-seeds`, `ing-coriander-powder` | `require_context_or_manual_review` |
| `ginger garlic paste` | 292 | `ing-ginger-fresh`, `ing-garlic` | `compound_ingredient_review` |
| `lal mirch` | 0 | `ing-red-chilli-fresh`, `ing-red-chilli-dry`, `ing-red-chilli-powder` | `require_context_or_manual_review` |
| `mixed dry fruits` | 14 | `ing-raisins`, `ing-dates`, `ing-dried-figs`, `ing-almond`, `ing-cashew`, `ing-pistachio`, `ing-walnut` | `compound_allergen_review` |
| `mixed herbs` | 71 | `ing-oregano-dried`, `ing-thyme-dried`, `ing-rosemary`, `ing-basil-leaves` | `compound_ingredient_review` |
| `mixed nuts` | 51 | `ing-almond`, `ing-cashew`, `ing-walnut`, `ing-pistachio`, `ing-peanut` | `compound_allergen_review` |
| `mixed vegetables` | 41 | `ing-carrot`, `ing-green-peas`, `ing-green-beans`, `ing-potato`, `ing-cauliflower` | `compound_ingredient_review` |
| `mustard` | 44 | `ing-mustard-seeds`, `ing-mustard-oil`, `ing-dijon-mustard` | `require_context_or_manual_review` |
| `oil` | 95 | `ing-sunflower-oil`, `ing-olive-oil`, `ing-mustard-oil`, `ing-sesame-oil`, `ing-coconut-oil` | `preserve_generic_no_allergen_assumption` |
| `red yellow and green bell peppers` | 24 | `ing-capsicum-red`, `ing-capsicum-yellow`, `ing-capsicum-green` | `compound_phrase_split_or_review` |
| `red yellow or green bell pepper` | 19 | `ing-capsicum-red`, `ing-capsicum-yellow`, `ing-capsicum-green` | `compound_phrase_split_or_review` |
| `salt and pepper` | 222 | `ing-salt`, `ing-black-pepper-powder` | `compound_phrase_split_or_review` |

### Allergen Mappings Flagged `needs_review` (Requires Policy Confirmation or Product-Label Warning)

| Ingredient ID | Allergen ID | Basis | Evidence Note |
| :--- | :--- | :--- | :--- |
| `ing-asafoetida` | `alg-gluten` | `common_compound_or_cross_contamination` | Commercial compounded hing in India is commonly blended with wheat flour (maida); verify gluten-free resin. |
| `ing-burger-buns` | `alg-sesame` | `common_compound_or_cross_contamination` | Commercial burger buns frequently carry sesame seed toppings or bakery cross-contamination; verify product label. |
| `ing-chicken-stock` | `alg-celery` | `common_compound_or_cross_contamination` | Commercial and homemade chicken stocks frequently contain celery; verify ingredients. |
| `ing-dark-chocolate` | `alg-dairy` | `common_compound_or_cross_contamination` | Commercial dark chocolate may contain milk solids or dairy cross-contamination; verify product label. |
| `ing-dried-figs` | `alg-sulfites` | `common_compound_or_cross_contamination` | Commercial dried figs (anjeer) are often sulfite-treated; verify package label. |
| `ing-hakka-noodles` | `alg-eggs` | `common_compound_or_cross_contamination` | Commercial Hakka noodles vary between egg-containing and eggless formulations; verify package label. |
| `ing-mayonnaise` | `alg-eggs` | `common_compound_or_cross_contamination` | Traditional mayonnaise contains eggs, though eggless mayonnaise is common in India; verify product label. |
| `ing-muesli` | `alg-gluten` | `common_compound_or_cross_contamination` | Commercial muesli commonly contains wheat/barley/oats and nuts; verify label. |
| `ing-oats` | `alg-gluten` | `common_compound_or_cross_contamination` | Oats frequently carry wheat/gluten cross-contamination unless certified gluten-free. |
| `ing-oats-flour` | `alg-gluten` | `common_compound_or_cross_contamination` | Oats flour carries frequent wheat/gluten cross-contamination unless certified gluten-free. |
| `ing-raisins` | `alg-sulfites` | `common_compound_or_cross_contamination` | Golden raisins and commercial dried fruits are often treated with sulfites; verify package label. |
| `ing-soy-sauce` | `alg-gluten` | `common_compound_or_cross_contamination` | Brewed soy sauce typically contains wheat unless explicitly gluten-free tamari. |
| `ing-tortilla` | `alg-gluten` | `common_compound_or_cross_contamination` | Tortillas may be wheat-based or corn-based; verify label. |
| `ing-vegetable-stock` | `alg-celery` | `common_compound_or_cross_contamination` | Commercial or homemade vegetable stock frequently contains celery; verify ingredients. |
| `ing-vermicelli` | `alg-gluten` | `common_compound_or_cross_contamination` | Standard semiya/vermicelli is commonly wheat/suji-based, though rice/millet varieties exist; verify variety and label. |
| `ing-vinegar` | `alg-sulfites` | `common_compound_or_cross_contamination` | Wine vinegars and vinaigrettes may contain sulfites; verify label. |

### Unresolved Allergen Policy Notes (Not Mapped as Allergens)

- **Coconut (`ing-coconut-fresh`, `ing-coconut-dry`, `ing-coconut-milk`, `ing-coconut-oil`):** Removed from `alg-tree-nuts` per Product Owner decision. Coconut is not classified as a tree nut, all four distinct coconut ingredient identities are preserved, and no unapproved allergen category was added.

### Top 25 Unresolved Ingredient Phrases in Approved Pool (Full Top-50 Proposals in `STAGE_2_TOP_50_UNRESOLVED_INGREDIENTS_REVIEW.md`)

| # | Stripped Source Phrase | Approved-Pool Mentions |
| :-: | :--- | ---: |
| 1 | `rolled oats or instant oats` | 20 |
| 2 | `mustard sauce` | 19 |
| 3 | `balsamic vinegar` | 18 |
| 4 | `gelatin` | 18 |
| 5 | `rice vinegar` | 18 |
| 6 | `blueberries` | 17 |
| 7 | `britannia cheese block` | 16 |
| 8 | `sunflower seeds` | 16 |
| 9 | `tomato salsa` | 16 |
| 10 | `curry powder` | 15 |
| 11 | `dried basil leaves` | 15 |
| 12 | `nutralite classic spread` | 15 |
| 13 | `nutralite garlic & oregano spread` | 15 |
| 14 | `sun dried tomatoes` | 15 |
| 15 | `apricots` | 14 |
| 16 | `flax seeds` | 14 |
| 17 | `leek` | 14 |
| 18 | `dried rose petals` | 13 |
| 19 | `melon seeds` | 13 |
| 20 | `nutella spread` | 13 |
| 21 | `pav buns` | 13 |
| 22 | `purple cabbage` | 13 |
| 23 | `rose petals` | 13 |
| 24 | `tandoori masala` | 13 |
| 25 | `yellow zucchini` | 13 |
