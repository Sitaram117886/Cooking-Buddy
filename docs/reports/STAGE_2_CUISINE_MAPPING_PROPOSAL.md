# Cooking Buddy — Stage 2 Cuisine Mapping Proposal

**Stage:** Stage 2 — Catalogue & Database (Data-Quality Review Only)  
**Date:** 11 December 2026  
**Source Dataset:** `data/raw/IndianFoodDatasetCSV.csv` (`6,871` rows, `82` distinct raw `Cuisine` values)  
**Governing References:** Master Blueprint §5.1, §6.3; Implementation Readiness Plan Stage 2 & Stage 4.  
**Policy:** All original raw `Cuisine` labels are preserved untouched in the source layer. No records are modified, discarded, or reclassified without Product Owner approval.

---

## 1. Proposed Aggregate Distribution

| Approved Top-Level Group | Distinct Source Labels | Total Source Rows | Share of Dataset |
| :--- | ---: | ---: | ---: |
| **Indian** | 42 | 4,839 | 70.43% |
| **Continental** | 8 | 1,390 | 20.23% |
| **Other** | 32 | 642 | 9.34% |
| **Total** | **82** | **6,871** | **100.00%** |

### Review Flag Summary

| Review Status | Distinct Source Labels | Source Rows |
| :--- | ---: | ---: |
| Standard | 61 | 6,359 |
| Encoding note (U+FEFF) | 1 | 115 |
| Ambiguous — Approval Required | 13 | 388 |
| Course-like — Approval Required | 7 | 9 |

---

## 2. Complete 82-Value Raw Cuisine Mapping Table

All `82` distinct raw `Cuisine` values (ordered by frequency) with exact raw label preservation, proposed top-level group (`Indian`, `Continental`, or `Other`), approval flag, and rationale:

| # | Raw Source Label | Rows | Proposed Group | Review Flag | Rationale |
| :-: | :--- | ---: | :--- | :--- | :--- |
| 1 | `Indian` | 1,157 | **Indian** | Standard | Direct pan-Indian cuisine label. |
| 2 | `Continental` | 1,021 | **Continental** | Standard | Direct Continental cuisine label. |
| 3 | `North Indian Recipes` | 938 | **Indian** | Standard | Core regional Indian cuisine. |
| 4 | `South Indian Recipes` | 682 | **Indian** | Standard | Core regional Indian cuisine. |
| 5 | `Italian Recipes` | 236 | **Continental** | Standard | European/Continental cuisine. |
| 6 | `Bengali Recipes` | 175 | **Indian** | Standard | Regional Indian cuisine (West Bengal). |
| 7 | `Maharashtrian Recipes` | 173 | **Indian** | Standard | Regional Indian cuisine (Maharashtra). |
| 8 | `Kerala Recipes` | 163 | **Indian** | Standard | Regional Indian cuisine (Kerala). |
| 9 | `Tamil Nadu` | 156 | **Indian** | Standard | Regional Indian cuisine (Tamil Nadu). |
| 10 | `Karnataka` | 149 | **Indian** | Standard | Regional Indian cuisine (Karnataka). |
| 11 | `Fusion` | 135 | **Other** | Ambiguous — Approval Required | Cross-cuisine blends (often Indian-Western); does not belong exclusively to Indian or Continental. |
| 12 | `Rajasthani` | 123 | **Indian** | Standard | Regional Indian cuisine (Rajasthan). |
| 13 | `Mexican` | 119 | **Other** | Ambiguous — Approval Required | Latin American cuisine; distinct from European Continental, though sometimes grouped with Western/Continental in casual Indian menus. |
| 14 | `Andhra` | 118 | **Indian** | Standard | Regional Indian cuisine (Andhra Pradesh/Telangana). |
| 15 | `Gujarati Recipes[U+FEFF]` | 115 | **Indian** | Encoding note (U+FEFF) | Regional Indian cuisine (Gujarat); raw label contains trailing invisible U+FEFF BOM that must be stripped in normalized display while preserving raw value. |
| 16 | `Goan Recipes` | 99 | **Indian** | Standard | Regional Indian cuisine (Goa). |
| 17 | `Punjabi` | 84 | **Indian** | Standard | Regional Indian cuisine (Punjab). |
| 18 | `Chettinad` | 74 | **Indian** | Standard | Regional Tamil/South Indian culinary tradition. |
| 19 | `Asian` | 72 | **Other** | Standard | Broad East/Southeast Asian cuisine outside Indian and Continental. |
| 20 | `Thai` | 66 | **Other** | Standard | Southeast Asian cuisine. |
| 21 | `Chinese` | 59 | **Other** | Standard | East Asian cuisine. |
| 22 | `Kashmiri` | 59 | **Indian** | Standard | Regional Indian cuisine (Kashmir). |
| 23 | `French` | 54 | **Continental** | Standard | European/Continental cuisine. |
| 24 | `Middle Eastern` | 53 | **Other** | Standard | West Asian/Middle Eastern cuisine. |
| 25 | `Mangalorean` | 49 | **Indian** | Standard | Regional coastal Karnataka Indian cuisine. |
| 26 | `Parsi Recipes` | 48 | **Indian** | Standard | Established Indian Parsi culinary tradition. |
| 27 | `Indo Chinese` | 48 | **Indian** | Ambiguous — Approval Required | Indian-adapted Chinese cuisine (e.g., Gobi Manchurian, Chilli Paneer); strongly associated with Indian home/restaurant cooking, though could alternatively map to Other. |
| 28 | `Awadhi` | 45 | **Indian** | Standard | Regional North Indian culinary tradition (Awadh/Lucknow). |
| 29 | `Oriya Recipes` | 34 | **Indian** | Standard | Regional Indian cuisine (Odisha). |
| 30 | `Sindhi` | 33 | **Indian** | Standard | Traditional Indian/South Asian Sindhi cuisine widely cooked across India. |
| 31 | `Konkan` | 32 | **Indian** | Standard | Regional western-coastal Indian cuisine. |
| 32 | `Mughlai` | 31 | **Indian** | Standard | Classic North Indian/Mughlai culinary tradition. |
| 33 | `Bihari` | 29 | **Indian** | Standard | Regional Indian cuisine (Bihar). |
| 34 | `Mediterranean` | 29 | **Continental** | Ambiguous — Approval Required | Spans Southern Europe and the Levant; in Indian culinary classification typically grouped with Continental, or could map to Other. |
| 35 | `Hyderabadi` | 28 | **Indian** | Standard | Regional Indian cuisine (Hyderabad). |
| 36 | `Assamese` | 28 | **Indian** | Standard | Regional Northeast Indian cuisine (Assam). |
| 37 | `European` | 20 | **Continental** | Standard | Direct European/Continental cuisine label. |
| 38 | `North East India Recipes` | 18 | **Indian** | Standard | Regional Indian cuisine (Northeast India). |
| 39 | `Greek` | 18 | **Continental** | Standard | European/Mediterranean cuisine aligned with Continental. |
| 40 | `African` | 18 | **Other** | Standard | African regional cuisine. |
| 41 | `Himachal` | 17 | **Indian** | Standard | Regional Indian cuisine (Himachal Pradesh). |
| 42 | `Udupi` | 15 | **Indian** | Standard | Regional South Indian culinary tradition (Udupi, Karnataka). |
| 43 | `Sri Lankan` | 15 | **Other** | Ambiguous — Approval Required | South Asian neighbour cuisine; culturally close to South Indian but distinct national cuisine (mapped to Other to keep Indian accurate). |
| 44 | `Coorg` | 14 | **Indian** | Standard | Regional Kodava Indian cuisine (Coorg, Karnataka). |
| 45 | `Coastal Karnataka` | 14 | **Indian** | Standard | Regional Indian cuisine (coastal Karnataka). |
| 46 | `North Karnataka` | 14 | **Indian** | Standard | Regional Indian cuisine (northern Karnataka). |
| 47 | `Uttar Pradesh` | 14 | **Indian** | Standard | Regional Indian cuisine (Uttar Pradesh). |
| 48 | `Lucknowi` | 13 | **Indian** | Standard | Regional North Indian cuisine (Lucknow). |
| 49 | `Malabar` | 13 | **Indian** | Standard | Regional South Indian cuisine (Malabar, Kerala). |
| 50 | `Japanese` | 13 | **Other** | Standard | East Asian cuisine. |
| 51 | `Vietnamese` | 11 | **Other** | Standard | Southeast Asian cuisine. |
| 52 | `Pakistani` | 11 | **Other** | Ambiguous — Approval Required | South Asian neighbour cuisine; shares heritage with North Indian but distinct national label (mapped to Other to avoid relabelling). |
| 53 | `South Karnataka` | 11 | **Indian** | Standard | Regional Indian cuisine (southern Karnataka). |
| 54 | `Malvani` | 9 | **Indian** | Standard | Regional coastal Maharashtrian/Konkan Indian cuisine. |
| 55 | `Indonesian` | 9 | **Other** | Standard | Southeast Asian cuisine. |
| 56 | `Nepalese` | 8 | **Other** | Ambiguous — Approval Required | South Asian neighbour cuisine (Nepal); distinct national label mapped to Other. |
| 57 | `Cantonese` | 7 | **Other** | Standard | Regional Chinese (East Asian) cuisine. |
| 58 | `American` | 7 | **Continental** | Ambiguous — Approval Required | Western cuisine often grouped under Continental in Indian menus; could alternatively map to Other. |
| 59 | `Sichuan` | 6 | **Other** | Standard | Regional Chinese (East Asian) cuisine. |
| 60 | `World Breakfast` | 6 | **Other** | Ambiguous — Approval Required | Mixed international breakfast category (not a geographic cuisine); safest under Other unless reviewed record-by-record. |
| 61 | `British` | 5 | **Continental** | Ambiguous — Approval Required | European/Western cuisine; aligns with Continental or could map to Other if Continental is strictly mainland Europe. |
| 62 | `Malaysian` | 5 | **Other** | Standard | Southeast Asian cuisine. |
| 63 | `Nagaland` | 5 | **Indian** | Standard | Regional Northeast Indian cuisine (Nagaland). |
| 64 | `Arab` | 4 | **Other** | Standard | Middle Eastern/Arab cuisine. |
| 65 | `Caribbean` | 4 | **Other** | Standard | Caribbean cuisine. |
| 66 | `Uttarakhand-North Kumaon` | 4 | **Indian** | Standard | Regional Indian cuisine (Kumaon, Uttarakhand). |
| 67 | `Haryana` | 3 | **Indian** | Standard | Regional North Indian cuisine (Haryana). |
| 68 | `Korean` | 3 | **Other** | Standard | East Asian cuisine. |
| 69 | `Kongunadu` | 3 | **Indian** | Standard | Regional South Indian cuisine (Kongunadu, Tamil Nadu). |
| 70 | `Hunan` | 3 | **Other** | Standard | Regional Chinese (East Asian) cuisine. |
| 71 | `Afghan` | 3 | **Other** | Ambiguous — Approval Required | Central/South Asian cuisine (Afghanistan); distinct from Indian and Continental. |
| 72 | `Appetizer` | 2 | **Other** | Course-like — Approval Required | Course label erroneously placed in Cuisine column (2 rows); map to Other or review record-by-record without guessing. |
| 73 | `Snack` | 2 | **Other** | Course-like — Approval Required | Course label erroneously placed in Cuisine column (2 rows); map to Other or review record-by-record. |
| 74 | `Jharkhand` | 2 | **Indian** | Standard | Regional Indian cuisine (Jharkhand). |
| 75 | `Side Dish` | 1 | **Other** | Course-like — Approval Required | Course label erroneously placed in Cuisine column (1 row: Andaman Style Steamed Garlic Prawns); map to Other or flag for manual review. |
| 76 | `Shandong` | 1 | **Other** | Standard | Regional Chinese (East Asian) cuisine. |
| 77 | `Dessert` | 1 | **Other** | Course-like — Approval Required | Course label erroneously placed in Cuisine column (1 row: Irish Cream Bundt Cake); map to Other or flag for manual review. |
| 78 | `Dinner` | 1 | **Other** | Course-like — Approval Required | Course label erroneously placed in Cuisine column (1 row: Moroccan Baked Fish); map to Other or flag for manual review. |
| 79 | `Jewish` | 1 | **Other** | Ambiguous — Approval Required | Cultural/traditional cuisine spanning Europe and Middle East; single record (`Srno` verified) safest under Other. |
| 80 | `Burmese` | 1 | **Other** | Ambiguous — Approval Required | Southeast Asian neighbour cuisine (Myanmar); distinct from Indian and Continental. |
| 81 | `Brunch` | 1 | **Other** | Course-like — Approval Required | Course label erroneously placed in Cuisine column (1 row: Red Wine Sangria Cocktail); map to Other or flag for manual review. |
| 82 | `Lunch` | 1 | **Other** | Course-like — Approval Required | Course label erroneously placed in Cuisine column (1 row: Vegetarian Thukpa); map to Other or flag for manual review. |

---

## 3. Flagged Values Requiring Manual Product Owner Approval

### A. Encoding Anomaly (`1` Label, `115` Rows)
- **`Gujarati Recipes[U+FEFF]`** (`115` rows): Contains a trailing invisible UTF-8 BOM character (`U+FEFF`). Proposal: preserve exact raw string in source provenance, and strip invisible `U+FEFF` when normalizing the display label to `Gujarati Recipes` under **`Indian`**.

### B. Ambiguous / Borderline Cuisine Values (`13` Labels, `388` Rows)

These labels have reasonable alternative placements depending on editorial preference:

| Raw Source Label | Rows | Proposed Group | Alternative | Decision Note |
| :--- | ---: | :--- | :--- | :--- |
| `Fusion` | 135 | **Other** | Record-level / Indian or Continental | Cross-cuisine blends (often Indian-Western); does not belong exclusively to Indian or Continental. |
| `Mexican` | 119 | **Other** | Continental (if Western-broad) | Latin American cuisine; distinct from European Continental, though sometimes grouped with Western/Continental in casual Indian menus. |
| `Indo Chinese` | 48 | **Indian** | Other | Indian-adapted Chinese cuisine (e.g., Gobi Manchurian, Chilli Paneer); strongly associated with Indian home/restaurant cooking, though could alternatively map to Other. |
| `Mediterranean` | 29 | **Continental** | Other | Spans Southern Europe and the Levant; in Indian culinary classification typically grouped with Continental, or could map to Other. |
| `Sri Lankan` | 15 | **Other** | Indian (if South Asian-broad) | South Asian neighbour cuisine; culturally close to South Indian but distinct national cuisine (mapped to Other to keep Indian accurate). |
| `Pakistani` | 11 | **Other** | Indian (if South Asian-broad) | South Asian neighbour cuisine; shares heritage with North Indian but distinct national label (mapped to Other to avoid relabelling). |
| `Nepalese` | 8 | **Other** | Indian (if South Asian-broad) | South Asian neighbour cuisine (Nepal); distinct national label mapped to Other. |
| `American` | 7 | **Continental** | Other | Western cuisine often grouped under Continental in Indian menus; could alternatively map to Other. |
| `World Breakfast` | 6 | **Other** | Record-level review | Mixed international breakfast category (not a geographic cuisine); safest under Other unless reviewed record-by-record. |
| `British` | 5 | **Continental** | Other | European/Western cuisine; aligns with Continental or could map to Other if Continental is strictly mainland Europe. |
| `Afghan` | 3 | **Other** | Indian (if South Asian-broad) | Central/South Asian cuisine (Afghanistan); distinct from Indian and Continental. |
| `Burmese` | 1 | **Other** | Indian (if South Asian-broad) | Southeast Asian neighbour cuisine (Myanmar); distinct from Indian and Continental. |
| `Jewish` | 1 | **Other** | Continental | Cultural/traditional cuisine spanning Europe and Middle East; single record (`Srno` verified) safest under Other. |

### C. Course-Like Values in `Cuisine` Column (`7` Labels, `9` Rows)

The raw CSV places course/meal-type words into the `Cuisine` column on `9` rows. All `9` records are listed below so you can decide whether to map these labels cleanly to **`Other`** (default proposal, avoiding any source-fact invention) or hold them in `Needs Review` during curation:

| `Srno` | Raw `Cuisine` | Raw `Course` | `TranslatedRecipeName` | Proposed Handling |
| ---: | :--- | :--- | :--- | :--- |
| `180` | `Side Dish` | `Non Vegeterian` | Andaman Style Steamed Garlic Prawns Recipe | Map raw label to **Other** (or hold in `Needs Review`) |
| `1780` | `Appetizer` | `South Indian Breakfast` | Sweet Potato Balls Recipe Stuffed With Cheesy Garlic Mayo Recipe | Map raw label to **Other** (or hold in `Needs Review`) |
| `2624` | `Dessert` | `Vegetarian` | Irish Cream Bundt Cake Recipe | Map raw label to **Other** (or hold in `Needs Review`) |
| `2825` | `Dinner` | `Non Vegeterian` | Moroccan Baked Fish Recipe | Map raw label to **Other** (or hold in `Needs Review`) |
| `3820` | `Snack` | `Vegetarian` | Sweet Potato & Rosemary Crisps/ Chips | Map raw label to **Other** (or hold in `Needs Review`) |
| `5888` | `Brunch` | `Dinner` | Red Wine Sangria Cocktail Recipe | Map raw label to **Other** (or hold in `Needs Review`) |
| `8924` | `Lunch` | `Vegetarian` | Vegetarian Thukpa Recipe | Map raw label to **Other** (or hold in `Needs Review`) |
| `11164` | `Appetizer` | `Snack` | Taiwanese Style Gua Bao Recipe - Steamed Bao Buns With Sweet And Spicy Mushroom & Tofu Recipe | Map raw label to **Other** (or hold in `Needs Review`) |
| `11445` | `Snack` | `High Protein Vegetarian` | High Protein Spinach & Soy Bites Recipe | Map raw label to **Other** (or hold in `Needs Review`) |

---

## 4. Decisions Required From Product Owner

1. **Approve the baseline 82-value mapping table** into `Indian` (`42` labels, `4,839` rows), `Continental` (`8` labels, `1,390` rows), and `Other` (`32` labels, `642` rows), or specify any reassignments among the `13` flagged ambiguous labels (notably `Indo Chinese`, `Fusion`, `Mexican`, `Mediterranean`, `American`, `British`, and South Asian neighbours).
2. **Approve stripping invisible `U+FEFF`** from `Gujarati Recipes[U+FEFF]` in normalized display metadata while retaining the exact raw string in source provenance.
3. **Approve handling of the `9` course-like `Cuisine` rows:** Map to **`Other`** (preserving raw label without guessing culinary origin) vs. flagging all `9` as `Needs Review` during curation.
