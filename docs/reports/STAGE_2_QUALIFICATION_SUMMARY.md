# Cooking Buddy — Stage 2 Part 1 Qualification Summary

- **Stage:** Stage 2 — Part 1 (Processing Pipeline & Recipe Qualification Engine)
- **Engine Version:** `1.0.0`
- **Source CSV:** `data/raw/IndianFoodDatasetCSV.csv` (`6,871` immutable records)
- **Verified Source SHA-256:** `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be`
- **Dietary Filtering (D07):** `Disabled` (`dietaryFilteringEnabled = false`)
- **Catalogue Generation Status:** Not started (Part 2 pending Product Owner review).

---

## 1. Overall Qualification Distribution

| Qualification Status | Record Count | Share | Meaning |
| :--- | ---: | ---: | :--- |
| **Approved** | 5,705 | 83.03% | Qualified candidate pool ready for Part 2 structuring and up-to-3,000 curation. |
| **Needs Review** | 511 | 7.44% | Preserved with explicit review reasons; never auto-rejected. |
| **Rejected** | 655 | 9.53% | Excluded from V1.0 runtime catalogue (missing ingredients or approved non-canonical URL-slug duplicate); raw source & traceability preserved. |
| **Total** | **6,871** | **100.00%** | Every immutable source record accounted for. |

---

## 2. Duplicate Handling Breakdown

| Duplicate Category | Groups | Records | Policy Applied |
| :--- | ---: | ---: | :--- |
| `high_confidence_url_slug_pair` | 650 | 1,300 | Canonical English record retained (`650`); non-canonical counterparts classified `Rejected` (`649`) or held in `Needs Review` by `Servings > 20` precedence (`1`), all with canonical traceability. |
| `multi_member_manual_review` | 15 | 47 | All members held in `Needs Review` for manual confirmation. |
| `distinct_url_manual_review` | 26 | 52 | All members held in `Needs Review` to preserve distinct culinary variants. |
| `hindi_pair_manual_review` | 6 | 12 | All members held in `Needs Review`. |
| **Total Candidate Groups** | **697** | **1,411** | Zero source records deleted or mutated. |

### Reconciliation with `STAGE_2_DUPLICATE_RECIPE_REVIEW.md` (`697` Groups / `1,411` Records)

The earlier duplicate review summarized candidate groups along two overlapping dimensions: match shape (`651` 2-member URL-slug pairs, `15` multi-member groups, `31` distinct-URL title pairs) and language type (`690` English/Hindi, `6` Hindi/Hindi, `1` English/English). Applying the approved policy that **all `6` Hindi/Hindi pairs (`12` records) remain in `Needs Review`** produces four mutually exclusive policy buckets:

| Earlier Review Bucket | Policy Bucket Assignment | Groups | Records |
| :--- | :--- | ---: | ---: |
| `651` 2-member URL-slug pairs (`1,302` records) | `650` English/Hindi `high_confidence_url_slug_pair` (`650` canonical retained + `649` non-canonical `Rejected` + `1` non-canonical held in `Needs Review` under `Servings > 20` precedence) + `1` Hindi/Hindi URL-slug pair (`DUP-206`, `Srno 1191` & `12424` → `Needs Review`) | 650 + 1 | 1,300 + 2 |
| `31` distinct-URL title pairs (`62` records) | `26` non-Hindi/Hindi `distinct_url_manual_review` (`52` records → `Needs Review`) + `5` Hindi/Hindi distinct-URL pairs (`DUP-219`, `DUP-224`, `DUP-225`, `DUP-460`, `DUP-663`, `10` records → `Needs Review`) | 26 + 5 | 52 + 10 |
| `15` multi-member groups (`47` records) | `15` `multi_member_manual_review` (`47` records → `Needs Review`) | 15 | 47 |
| **Total** | **`650` high-confidence + `6` Hindi/Hindi + `26` distinct-URL + `15` multi-member** | **697** | **1,411** |

---

## 3. Reason & Audit Flag Counts

### Rejected Record Reasons (A single record may carry multiple reasons)

*Note on `Servings > 20` (`49` total rows): Every record with `Servings > 20` is classified `Needs Review` (zero approved, zero rejected), including `cb-in-06372` (`Srno 6372`, `Servings = 700`), which preserves its `duplicate_non_canonical_url_slug` reason and canonical traceability to `cb-in-07167` (`Srno 7167`, `DUP-615`).*

| Reason Code | Records |
| :--- | ---: |
| `duplicate_non_canonical_url_slug` | 649 |
| `missing_required_ingredients` | 6 |
| `remaining_devanagari_in_translated_fields` | 453 |

### Needs Review Record Reasons (A single record may carry multiple reasons)

| Reason Code | Records |
| :--- | ---: |
| `course_like_cuisine_manual_review` | 9 |
| `duplicate_distinct_url_manual_review` | 52 |
| `duplicate_hindi_pair_manual_review` | 12 |
| `duplicate_multi_member_manual_review` | 47 |
| `duplicate_non_canonical_url_slug` | 1 |
| `extreme_servings_manual_review` | 49 |
| `remaining_devanagari_in_translated_fields` | 382 |
| `zero_total_time_manual_review` | 3 |

### Non-Blocking Audit Flags (Across All Records)

| Audit Flag | Records |
| :--- | ---: |
| `cuisine_ambiguous_approved` | 388 |
| `cuisine_bom_stripped_in_display` | 115 |
| `diet_like_course_label` | 62 |
| `duplicate_canonical_selected` | 650 |
| `long_cook_time_over_240m` | 32 |
| `long_prep_time_over_240m` | 146 |
| `source_origin_hindi_translated` | 1,211 |

---

## 4. Qualified `Approved` Candidate Pool Breakdown

- **By Approved Cuisine Group:** Indian `3,777`, Continental `1,331`, Other `597`.
- **By Blueprint §6.3 Difficulty:** Easy (`<20m`) `330`, Medium (`20–45m`) `3,045`, Hard (`>45m`) `2,330`.
- **By Source Origin (for Part 2 curation preference):** `english_original` `5,550`, `hindi_translated` (English-ready, no English duplicate) `155`.

---

## 5. Specific Record Lists Highlighted for Review

- **Missing required ingredients (`6` `Rejected` records):** `cb-in-00306` (Srno 306: Pear And Walnut Salad Recipe), `cb-in-01413` (Srno 1413: Spinach and Cottage Cheese Eggless Ravioli Recipe), `cb-in-02072` (Srno 2072: Thai Jasmine Sticky Rice Recipe), `cb-in-02098` (Srno 2098: Classic Pavakkai Stir Fry Recipe (Bitter Gourd Fry)), `cb-in-07894` (Srno 7894: Urulaikizhangu Puli Thokku Recipe (South Indian Style Potatoes with Tamarind)), `cb-in-08388` (Srno 8388: Mashed Peas Recipe)
- **Zero total time (`3` `Needs Review` records):** `cb-in-02810` (Srno 2810: Homemade Ghee Recipe), `cb-in-09337` (Srno 9337: Kakka Orotti Recipe - Steamed Mini Rice Balls in Chicken Gravy), `cb-in-11325` (Srno 11325: Besan vegetable recipe)
- **Course-like raw `Cuisine` provisionally mapped to `Other` (`9` `Needs Review` records):** `cb-in-00180` (Srno 180, raw `Side Dish`: Andaman Style Steamed Garlic Prawns Recipe), `cb-in-01780` (Srno 1780, raw `Appetizer`: Sweet Potato Balls Recipe Stuffed With Cheesy Garlic Mayo Recipe), `cb-in-02624` (Srno 2624, raw `Dessert`: Irish Cream Bundt Cake Recipe), `cb-in-02825` (Srno 2825, raw `Dinner`: Moroccan Baked Fish Recipe), `cb-in-03820` (Srno 3820, raw `Snack`: Sweet Potato & Rosemary Crisps/ Chips), `cb-in-05888` (Srno 5888, raw `Brunch`: Red Wine Sangria Cocktail Recipe), `cb-in-08924` (Srno 8924, raw `Lunch`: Vegetarian Thukpa Recipe), `cb-in-11164` (Srno 11164, raw `Appetizer`: Taiwanese Style Gua Bao Recipe - Steamed Bao Buns With Sweet And Spicy Mushroom & Tofu Recipe), `cb-in-11445` (Srno 11445, raw `Snack`: High Protein Spinach & Soy Bites Recipe)

Complete record-level traceability for all `6,871` rows is deterministically regenerated to `data/intermediate/qualification_decisions.json` (gitignored) via `python3 scripts/recipe-processing/qualify_recipes.py`.
