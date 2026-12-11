# Cooking Buddy — Source CSV Validation Report

**Stage:** Stage 2 — Catalogue & Database (Source Validation Only)  
**Validated Date:** 2026-12-11  
**Source File:** `data/raw/IndianFoodDatasetCSV.csv`  
**Provenance Manifest:** `data/raw/source-provenance.json`  
**Validator Script:** `scripts/recipe-processing/validate_data.py`  
**Mutation Policy:** Read-only validation; original CSV bytes were never modified and no records were discarded or auto-rejected.

---

## 1. File Integrity & Provenance Verification

| Check | Expected | Actual | Status |
| :--- | :--- | :--- | :---: |
| SHA-256 checksum | `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be` | `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be` | **PASS** |
| Exact byte size | `24,151,935` bytes (`23.03 MiB`) | `24,151,935` bytes | **PASS** |
| Record count | `6,871` | `6,871` | **PASS** |
| Column count & exact 15 headers | `15` exact headers | `15` headers | **PASS** |
| Ragged/malformed CSV rows | `0` | `0` | **PASS** |

- **License note:** CC0 1.0 Universal (Public Domain Dedication) — Reported as CC0 1.0 public domain; attribution retained as good practice per Master Blueprint Section 6.1.
- **Verified headers (15):** `Srno, RecipeName, TranslatedRecipeName, Ingredients, TranslatedIngredients, PrepTimeInMins, CookTimeInMins, TotalTimeInMins, Servings, Cuisine, Course, Diet, Instructions, TranslatedInstructions, URL`

---

## 2. Encoding & Multilingual Text Integrity

- **Strict UTF-8 decoding:** PASS (zero decode errors)
- **UTF-8 BOM (`EF BB BF`) present:** `Yes` (handled via `utf-8-sig` without altering the source file)
- **Unicode replacement characters (`U+FFFD`):** `0`
- **Unexpected control characters (excluding CR/LF/TAB):** `0` (none)
- **Line endings:** `6,872` CRLF, `9,652` LF-only, `0` stray CR
- **Source vs. translated column differences:** `RecipeName` differs in `1,668` rows; `Ingredients` differs in `652` rows; `Instructions` differs in `4,037` rows.

### Non-ASCII & Script Coverage by Column

| Column | Rows with Non-ASCII | Rows with Devanagari | Script Breakdown (Row Counts) |
| :--- | ---: | ---: | :--- |
| `RecipeName` | 1,230 | 1,210 | Devanagari: 1210, Extended Latin: 15, Unicode Punctuation/Whitespace: 6, Other Unicode: 1 |
| `TranslatedRecipeName` | 21 | 1 | Extended Latin: 13, Unicode Punctuation/Whitespace: 5, Other Unicode: 2, Devanagari: 1 |
| `Ingredients` | 1,329 | 1,206 | Devanagari: 1206, Unicode Punctuation/Whitespace: 216, Fractions/Symbols: 25, Extended Latin: 4, Other Unicode: 1 |
| `TranslatedIngredients` | 692 | 568 | Devanagari: 568, Unicode Punctuation/Whitespace: 147, Fractions/Symbols: 25, Extended Latin: 4, Other Unicode: 1 |
| `Cuisine` | 115 | 0 | Unicode Punctuation/Whitespace: 115 |
| `Course` | 0 | 0 | ASCII only |
| `Diet` | 0 | 0 | ASCII only |
| `Instructions` | 6,544 | 1,210 | Unicode Punctuation/Whitespace: 6501, Devanagari: 1210, Extended Latin: 582, Fractions/Symbols: 84, Other Unicode: 6 |
| `TranslatedInstructions` | 5,853 | 516 | Unicode Punctuation/Whitespace: 5809, Extended Latin: 583, Devanagari: 516, Fractions/Symbols: 86, Other Unicode: 6 |
| `URL` | 0 | 0 | ASCII only |

---

## 3. Duplicates & Missing Values

### Uniqueness Checks

| Column | Exact Duplicate Values | Case/Whitespace-Normalized Duplicate Groups |
| :--- | ---: | ---: |
| `Srno` | 0 | — |
| `RecipeName` | 0 | 1 |
| `TranslatedRecipeName` | 27 | 137 |
| `URL` | 0 | 0 |

**Normalized duplicate groups in `RecipeName` (1):**
- 329: Roasted Vegetable Pasta Primavera Recipe | 2924: Roasted Vegetable Pasta Primavera Recipe

**Normalized duplicate groups in `TranslatedRecipeName` (137):**
- 17: Hariyali Egg Curry Recipe In Coriander and Mint Gravy | 2959:  Hariyali Egg Curry Recipe In Coriander and Mint Gravy
- 80: Radish Soup Recipe | 4746:  Radish Soup Recipe
- 162: Mustard Vegetable Curry Recipe | 9634: Mustard Vegetable Curry Recipe
- 181: Fruit Pachadi Recipe | 7470: Fruit Pachadi Recipe
- 238: Himachali Dry Raw Mango Chutney Recipe | 12584:  Himachali Dry Raw Mango Chutney Recipe
- 239: Vegan Navratan Korma Recipe | 1698: Vegan Navratan Korma Recipe
- 251: Badam Halwa Recipe | 253: Badam Halwa Recipe
- 272: Chettinad Dry Pepper Chicken Recipe | 7796:  Chettinad Dry Pepper Chicken Recipe
- 284: Chinese Egg Fried Rice Recipe With Oats | 2768:  Chinese Egg Fried Rice Recipe With Oats
- 302: Orange Peppermint Green Tea Punch Recipe | 2901:  Orange Peppermint Green Tea Punch Recipe

### Missing Values Across All 15 Columns

| Column | Missing/Empty Rows | Leading/Trailing Whitespace Rows | Decodable HTML Entities | HTML Tag Patterns |
| :--- | ---: | ---: | ---: | ---: |
| `Srno` | 0 | 0 | 0 | 0 |
| `RecipeName` | 0 | 10 | 0 | 0 |
| `TranslatedRecipeName` | 0 | 644 | 0 | 0 |
| `Ingredients` | 6 | 3 | 0 | 0 |
| `TranslatedIngredients` | 6 | 1 | 0 | 0 |
| `PrepTimeInMins` | 0 | 0 | 0 | 0 |
| `CookTimeInMins` | 0 | 0 | 0 | 0 |
| `TotalTimeInMins` | 0 | 0 | 0 | 0 |
| `Servings` | 0 | 0 | 0 | 0 |
| `Cuisine` | 0 | 0 | 0 | 0 |
| `Course` | 0 | 0 | 0 | 0 |
| `Diet` | 0 | 0 | 0 | 0 |
| `Instructions` | 0 | 6,855 | 0 | 0 |
| `TranslatedInstructions` | 0 | 3,105 | 0 | 0 |
| `URL` | 0 | 0 | 0 | 0 |

- **Rows missing `Ingredients` (6):** `Srno 306` (Pear And Walnut Salad Recipe), `Srno 1413` (Spinach and Cottage Cheese Eggless Ravioli Recipe), `Srno 2072` (Thai Jasmine Sticky Rice Recipe), `Srno 2098` (Classic Pavakkai Stir Fry Recipe (Bitter Gourd Fry)), `Srno 7894` (Urulaikizhangu Puli Thokku Recipe (South Indian Style Potatoes with Tamarind)), `Srno 8388` (Mashed Peas Recipe)
- **Rows missing `TranslatedIngredients` (6):** `Srno 306` (Pear And Walnut Salad Recipe), `Srno 1413` (Spinach and Cottage Cheese Eggless Ravioli Recipe), `Srno 2072` (Thai Jasmine Sticky Rice Recipe), `Srno 2098` (Classic Pavakkai Stir Fry Recipe (Bitter Gourd Fry)), `Srno 7894` (Urulaikizhangu Puli Thokku Recipe (South Indian Style Potatoes with Tamarind)), `Srno 8388` (Mashed Peas Recipe)

---

## 4. Numeric & Time Consistency + Outlier Review Inventory

- **Time consistency (`PrepTimeInMins + CookTimeInMins == TotalTimeInMins`):** `PASS — 0 mismatches`

| Field | Min | Median | P95 | P99 | Max | Zero Values | Negative | Non-Integer |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `Srno` | 1 | 4304 | 11454 | 13242 | 14211 | 0 | 0 | 0 |
| `PrepTimeInMins` | 0 | 15 | 65 | 480 | 2880 | 127 | 0 | 0 |
| `CookTimeInMins` | 0 | 30 | 60 | 120 | 900 | 235 | 0 | 0 |
| `TotalTimeInMins` | 0 | 40 | 150 | 510 | 2925 | 3 | 0 | 0 |
| `Servings` | 1 | 4 | 8 | 20 | 1000 | 0 | 0 | 0 |

### Flagged Outliers (For Record-Level Review — Not Auto-Rejected)

Per Phase 2 Decision D16, unusual numeric values are flagged for record-level qualification review and are never rejected by arbitrary thresholds:

- **`TotalTimeInMins == 0`:** `3` rows — Top examples: `Srno 2810` (Homemade Ghee Recipe: 0), `Srno 9337` (Kakka Orotti Recipe - Steamed Mini Rice Balls in Chicken Gravy: 0), `Srno 11325` (Karela Besan Sabzi Recipe: 0)
- **`PrepTimeInMins > 240` (> 4 hours):** `146` rows — Top examples: `Srno 5703` (Traditional Christmas Cake Recipe: 2880), `Srno 1030` (कवाती रेसिपी - Nepali Beans Soup (Recipe In Hindi): 1440), `Srno 6107` (भगारा पीठा रेसिपी - Baghara Pitha (Recipe In Hindi): 1440), `Srno 11204` (Homemade Quick Puff Pastry Sheet Recipe | Perfect For Puffs, Tarts & Pies.: 1440), `Srno 1130` (Kollu Masala Dosa Recipe - High Protein Horse Gram Dosa: 930)
- **`CookTimeInMins > 240` (> 4 hours):** `32` rows — Top examples: `Srno 7816` (Homemade Mango Ice-Cream Recipe: 900), `Srno 1875` (Rich Chocolate Cheesecake Recipe: 780), `Srno 3509` (Badam Elaichi Kulfi Recipe: 610), `Srno 866` (Strawberry Banana Sorbet Recipe: 600), `Srno 6070` (Homemade Chocolate Mousse With Pineapple Recipe: 500)
- **`TotalTimeInMins > 360` (> 6 hours):** `136` rows — Top examples: `Srno 5703` (Traditional Christmas Cake Recipe: 2925), `Srno 1030` (कवाती रेसिपी - Nepali Beans Soup (Recipe In Hindi): 1470), `Srno 6107` (भगारा पीठा रेसिपी - Baghara Pitha (Recipe In Hindi): 1470), `Srno 11204` (Homemade Quick Puff Pastry Sheet Recipe | Perfect For Puffs, Tarts & Pies.: 1440), `Srno 3634` (Dairyfree Balsamic Strawberry Ice-cream Recipe: 980)
- **`Servings <= 0`:** `0` rows — Top examples: none
- **`Servings > 20`:** `49` rows — Top examples: `Srno 1418` (High Protein Soya Idli & Dosa Batter Recipe: 1000), `Srno 6372` (मूंग दाल इडली डोसा बैटर रेसिपी - Moong Dal Idli & Dosa Batter Recipe: 700), `Srno 7167` (Moong Dal Idli & Dosa Batter Recipe: 700), `Srno 10895` (Homemade Pizza Sauce Recipe: 600), `Srno 1038` (Thalipeeth Bhajani Recipe -Typical Maharashtrian Multigrain Flour Mix: 500)

---

## 5. Taxonomy Distributions & Data-Quality Observations

### Cuisine Distribution (`82` Distinct Values)

All distinct source `Cuisine` values (raw labels preserved; mapping to `Indian` / `Continental` / `Other` requires Stage 2 review):

| # | Source Cuisine | Count |
| :-: | :--- | ---: |
| 1 | Indian | 1,157 |
| 2 | Continental | 1,021 |
| 3 | North Indian Recipes | 938 |
| 4 | South Indian Recipes | 682 |
| 5 | Italian Recipes | 236 |
| 6 | Bengali Recipes | 175 |
| 7 | Maharashtrian Recipes | 173 |
| 8 | Kerala Recipes | 163 |
| 9 | Tamil Nadu | 156 |
| 10 | Karnataka | 149 |
| 11 | Fusion | 135 |
| 12 | Rajasthani | 123 |
| 13 | Mexican | 119 |
| 14 | Andhra | 118 |
| 15 | Gujarati Recipes﻿ | 115 |
| 16 | Goan Recipes | 99 |
| 17 | Punjabi | 84 |
| 18 | Chettinad | 74 |
| 19 | Asian | 72 |
| 20 | Thai | 66 |
| 21 | Chinese | 59 |
| 22 | Kashmiri | 59 |
| 23 | French | 54 |
| 24 | Middle Eastern | 53 |
| 25 | Mangalorean | 49 |
| 26 | Parsi Recipes | 48 |
| 27 | Indo Chinese | 48 |
| 28 | Awadhi | 45 |
| 29 | Oriya Recipes | 34 |
| 30 | Sindhi | 33 |
| 31 | Konkan | 32 |
| 32 | Mughlai | 31 |
| 33 | Bihari | 29 |
| 34 | Mediterranean | 29 |
| 35 | Hyderabadi | 28 |
| 36 | Assamese | 28 |
| 37 | European | 20 |
| 38 | North East India Recipes | 18 |
| 39 | Greek | 18 |
| 40 | African | 18 |
| 41 | Himachal | 17 |
| 42 | Udupi | 15 |
| 43 | Sri Lankan | 15 |
| 44 | Coorg | 14 |
| 45 | Coastal Karnataka | 14 |
| 46 | North Karnataka | 14 |
| 47 | Uttar Pradesh | 14 |
| 48 | Lucknowi | 13 |
| 49 | Malabar | 13 |
| 50 | Japanese | 13 |
| 51 | Vietnamese | 11 |
| 52 | Pakistani | 11 |
| 53 | South Karnataka | 11 |
| 54 | Malvani | 9 |
| 55 | Indonesian | 9 |
| 56 | Nepalese | 8 |
| 57 | Cantonese | 7 |
| 58 | American | 7 |
| 59 | Sichuan | 6 |
| 60 | World Breakfast | 6 |
| 61 | British | 5 |
| 62 | Malaysian | 5 |
| 63 | Nagaland | 5 |
| 64 | Arab | 4 |
| 65 | Caribbean | 4 |
| 66 | Uttarakhand-North Kumaon | 4 |
| 67 | Haryana | 3 |
| 68 | Korean | 3 |
| 69 | Kongunadu | 3 |
| 70 | Hunan | 3 |
| 71 | Afghan | 3 |
| 72 | Appetizer | 2 |
| 73 | Snack | 2 |
| 74 | Jharkhand | 2 |
| 75 | Side Dish | 1 |
| 76 | Shandong | 1 |
| 77 | Dessert | 1 |
| 78 | Dinner | 1 |
| 79 | Jewish | 1 |
| 80 | Burmese | 1 |
| 81 | Brunch | 1 |
| 82 | Lunch | 1 |

### Course Distribution (`20` Distinct Values)

- **Diet-like values present in `Course`:** `62` rows across `Vegetarian`, `High Protein Vegetarian`, `Vegan`, `Non Vegeterian`, `Eggetarian`, `No Onion No Garlic (Sattvic)`, and `Sugar Free Diet`. Per Blueprint §6.3, `Course` and `Diet` must remain strictly separate.

| Source Course | Count | Note |
| :--- | ---: | :--- |
| Lunch | 1,765 |  |
| Side Dish | 992 |  |
| Snack | 876 |  |
| Dinner | 782 |  |
| Dessert | 659 |  |
| Appetizer | 639 |  |
| Main Course | 315 |  |
| South Indian Breakfast | 260 |  |
| World Breakfast | 260 |  |
| North Indian Breakfast | 123 |  |
| Indian Breakfast | 101 |  |
| Vegetarian | 47 | Diet-like label in Course column |
| One Pot Dish | 33 |  |
| High Protein Vegetarian | 7 | Diet-like label in Course column |
| Brunch | 4 |  |
| Vegan | 3 | Diet-like label in Course column |
| Non Vegeterian | 2 | Diet-like label in Course column |
| Eggetarian | 1 | Diet-like label in Course column |
| No Onion No Garlic (Sattvic) | 1 | Diet-like label in Course column |
| Sugar Free Diet | 1 | Diet-like label in Course column |

### Diet Distribution (`10` Distinct Values — D07 Qualification Input)

| Source Diet Label (Raw) | Count |
| :--- | ---: |
| Vegetarian | 4,712 |
| High Protein Vegetarian | 705 |
| Non Vegeterian | 427 |
| Eggetarian | 344 |
| Diabetic Friendly | 260 |
| High Protein Non Vegetarian | 225 |
| No Onion No Garlic (Sattvic) | 73 |
| Vegan | 61 |
| Gluten Free | 50 |
| Sugar Free Diet | 14 |

### Derived Difficulty & Quick/Easy Time Buckets (Blueprint §5.1, §6.3)

- **Difficulty (from `TotalTimeInMins`):** Medium (20–45 min): `3,723`, Easy (< 20 min): `411`, Hard (> 45 min): `2,737`
- **Quick & Easy buckets (from `TotalTimeInMins`):** 30–45 min: `2,068`, 15–30 min: `1,919`, Over 45 min: `2,737`, Under 15 min: `147`

### Additional Data-Quality Observations for Stage 2 Curation & D07 Review

- **Source URL domains:** `www.archanaskitchen.com` (6,871); malformed URLs: `0`.
- **Very short `TranslatedInstructions` (`< 100` chars):** `0` rows (sample: none).
- **D07 semantic consistency signal — `Vegetarian` / `High Protein Vegetarian` / `Vegan` rows whose `TranslatedIngredients` contain meat/seafood terms:** `32` rows (sample: `Srno 74` (Singapore Style Chicken Layered Fried Rice Recipe — Vegetarian: chicken), `Srno 95` (ड्रंकन नूडल्स रेसिपी - Drunken Noodles Recipe — Vegetarian: fish), `Srno 177` (Crispy Chicken Pakoda Recipe — Vegetarian: chicken), `Srno 180` (Andaman Style Steamed Garlic Prawns Recipe — Vegetarian: prawns), `Srno 364` (Thai Som Tum Recipe (Thai Green Papaya Salad) — Vegetarian: fish)).
- **D07 semantic consistency signal — `Vegetarian` / `High Protein Vegetarian` / `Vegan` rows whose `TranslatedIngredients` contain `egg`/`eggs`:** `163` rows (sample: `Srno 12` (Veg Chili Cheese Burgers Recipe — Vegetarian: egg), `Srno 60` (Pan Fried Rice Balls Filled With Cheese Recipe — Vegetarian: eggs), `Srno 74` (Singapore Style Chicken Layered Fried Rice Recipe — Vegetarian: egg), `Srno 106` (Carrot Corn Mayo Pancake Recipe With Sandwich Spread — Vegetarian: eggs), `Srno 172` (Eggless Devil's Food Cake Recipe — Vegetarian: egg, eggs)).
- **D07 semantic consistency signal — `Vegan` rows whose `TranslatedIngredients` contain dairy/honey terms (`milk`, `ghee`, `butter`, `paneer`, `curd`, `yogurt`, `cheese`, `cream`, `dahi`, `honey`):** `23` rows (sample: `Srno 239` (Vegan Navratan Korma Recipe — milk, yogurt), `Srno 608` (Vegan Baingan Makhani Recipe (Eggplant In Rich Coconut Gravy) — cream), `Srno 862` (Dairy Free Chocolate Pudding Recipe — milk), `Srno 1169` (Creamy Coconut Poached Pears Recipe — milk), `Srno 1459` (Zucchini Zoodles with mushroom Meatball Recipe — honey)).

*Note: The keyword checks above are diagnostic signals only; per Phase 2 Decision D07, Cooking Buddy never infers dietary classifications from recipe names or ingredients, preserves raw source labels, and keeps dietary filters disabled until formal qualification is approved.*
