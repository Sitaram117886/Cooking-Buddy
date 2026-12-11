# Cooking Buddy — Stage 2 Top 50 Unresolved Ingredient Phrases Review

- **Stage:** Stage 2 — Part 2A (Reference Data Long-Tail Review)
- **Date:** 11 December 2026
- **Source Pool:** `5,705` Part 1 `Approved` candidate recipes (`69,492` total ingredient mentions)
- **Status:** **Option 1 Applied + 13 Allergen Mappings Approved & Applied** — `29` new canonical ingredients (`21` Indian staples marked `Indian Priority: Yes` + `8` allergen-critical ingredients covering `9` rows), `1` alias (`lemon grass` → `ing-lemongrass`), `2` ambiguous/compound terms (`red yellow or green bell pepper`, `mixed dry fruits`), and `13` explicitly approved allergen mappings (`7` `verified`, `6` `needs_review`) have been applied. `4` brand-specific/`"or"` phrases remain unresolved; `13` remaining general/medium-confidence items stay deferred.
- **Count Transparency Note:** The initial summary count stated `18` Indian staples while the ranked table marked `21` non-ambiguous rows as `Indian Priority: Yes` (including `#42 amla`, `#48 mangalorean cucumber`, and `#50 red matta rice`). All `21` Indian staples from the table were applied cleanly.
- **Policy:** Distinct culinary identities are never merged, aliases are not invented, allergen mappings require explicit verification/evidence sign-off, and brand-specific or compound phrases are preserved transparently.

---

## 1. Option 1 Applied Disposition Summary

| Disposition Under Approved Option 1 | Rows (of Top 50) | Combined Approved-Pool Mentions |
| :--- | ---: | ---: |
| **Applied — New Canonical Ingredient (Indian Staple)** | 21 | 347 |
| **Applied — New Canonical Ingredient (Allergen-Critical)** | 9 (`8` distinct IDs; `#25` & `#35` → `ing-egg-white`) | 150 |
| **Applied — Alias Added to Existing Ingredient** | 1 (`lemon grass` → `ing-lemongrass`) | 16 |
| **Applied — Moved to `ambiguousOrCompoundTerms`** | 2 (`red yellow or green bell pepper`, `mixed dry fruits`) | 33 |
| **Kept Unresolved (Brand-Specific or `"or"` Pattern)** | 4 (`rolled oats or instant oats`, `britannia cheese block`, `nutralite classic spread`, `nutralite garlic & oregano spread`) | 66 |
| **Deferred (Not Included in Option 1)** | 13 (`#7`, `#10`, `#11`, `#15`, `#18`, `#29`, `#30`, `#33`, `#34`, `#41`, `#43`, `#46`, `#47`) | 220 |
| **Total** | **50** | **832** |

---

## 2. Ranked Top 50 Unresolved Ingredient Phrases

| Rank | Exact Source Phrase | Occurrences | Indian Priority | Proposed Canonical Ingredient | Proposed Primary Category | Proposed Verified Aliases | Confidence & Reasoning | Remain Unresolved? |
| :-: | :--- | ---: | :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | `oats flour` | 21 | No | `ing-oats-flour` (Oats Flour) | `cat-grains` | `oat flour` (en) | **High** — Distinct ground flour form of oats; requires `alg-gluten` (`needs_review`) cross-contamination flag. | **No** |
| 2 | `rasam powder` | 20 | **Yes** | `ing-rasam-powder` (Rasam Powder) | `cat-spices` | `rasam podi` (regional) | **High** — Core South Indian spice blend; strictly distinct from `ing-sambar-powder`. | **No** |
| 3 | `rolled oats or instant oats` | 20 | No | *(None — alternative phrase)* | `cat-grains` | *(None)* | **High** — Explicit `"A or B"` alternative phrasing; both terms already map to `ing-oats`. Handle `"or"` alternatives in Part 2B recipe parser rather than adding compound `"or"` phrases to dictionary. | **Yes** |
| 4 | `sabudana` | 20 | **Yes** | `ing-sabudana` (Tapioca Pearls) | `cat-grains` | `sabudana` (hi), `sago` (en), `javvarisi` (regional), `saggubiyyam` (regional) | **High** — Everyday Indian fasting/breakfast staple (khichdi, vada, kheer). | **No** |
| 5 | `drumstick leaves` | 19 | **Yes** | `ing-drumstick-leaves` (Drumstick Leaves) | `cat-vegetables` | `moringa leaves` (en), `murungai keerai` (regional), `sahjan ke patte` (hi) | **High** — Common South Indian leafy vegetable; strictly distinct from `ing-drumstick` pods. | **No** |
| 6 | `egg yolks` | 19 | No | `ing-egg-yolk` (Egg Yolk) | `cat-meat-seafood` | `egg yolks` (en) | **High** — Distinct baking/custard component; distinct from `ing-egg` and `ing-egg-white`; maps to `alg-eggs` (`verified`). | **No** |
| 7 | `mustard sauce` | 19 | No | `ing-mustard-sauce` (Mustard Sauce) | `cat-condiments-sauces` | *(None)* | **Medium** — Distinct from `ing-mustard-seeds` and `ing-mustard-oil`; maps to `alg-mustard` (`verified`). Confirm whether to keep distinct from `ing-dijon-mustard`. | **No** |
| 8 | `red yellow or green bell pepper` | 19 | No | *(None — ambiguous/alternative)* | `cat-vegetables` | *(None)* | **High** — Alternative phrase spanning `ing-capsicum-red`, `ing-capsicum-yellow`, and `ing-capsicum-green`. Move to `ambiguousOrCompoundTerms`. | **Yes (Ambiguous)** |
| 9 | `tahini` | 19 | No | `ing-tahini` (Tahini) | `cat-condiments-sauces` | `sesame paste` (en) | **High** — Distinct ground sesame paste; allergen-critical (`alg-sesame` `verified`). | **No** |
| 10 | `balsamic vinegar` | 18 | No | `ing-balsamic-vinegar` (Balsamic Vinegar) | `cat-condiments-sauces` | *(None)* | **High** — Distinct culinary vinegar; distinct from `ing-vinegar` and `ing-rice-vinegar`; maps to `alg-sulfites` (`needs_review`). | **No** |
| 11 | `gelatin` | 18 | No | `ing-gelatin` (Gelatin) | `cat-baking` | `gelatine` (en), `unflavoured gelatin` (en) | **High** — Standard dessert/baking gelling agent; distinct from plant-based agar-agar. | **No** |
| 12 | `kashmiri dry red chillies` | 18 | **Yes** | `ing-kashmiri-dry-red-chilli` (Kashmiri Dry Red Chilli) | `cat-spices` | `kashmiri dry red chillies` (en), `kashmiri red chillies` (en) | **High** — Common mild-heat, bright-colour whole Indian chilli; distinct from `ing-kashmiri-chilli-powder` and generic `ing-red-chilli-dry`. | **No** |
| 13 | `mango pulp` | 18 | **Yes** | `ing-mango-pulp` (Mango Pulp) | `cat-fruits` | `mango puree` (en), `aam ras` (hi) | **High** — Widely used Indian dessert/beverage preparation; distinct from fresh `ing-mango`. | **No** |
| 14 | `phool makhana` | 18 | **Yes** | `ing-makhana` (Fox Nuts) | `cat-nuts-seeds` | `phool makhana` (hi), `makhana` (hi), `lotus seeds` (en), `puffed lotus seeds` (en) | **High** — Popular Indian snack/curry/kheer ingredient (botanical seed, not a tree nut or peanut). | **No** |
| 15 | `rice vinegar` | 18 | No | `ing-rice-vinegar` (Rice Vinegar) | `cat-condiments-sauces` | *(None)* | **High** — Distinct Asian/Indo-Chinese vinegar; distinct from `ing-vinegar` and `ing-balsamic-vinegar`. | **No** |
| 16 | `semiya` | 18 | **Yes** | `ing-vermicelli` (Vermicelli) | `cat-grains` | `semiya` (regional), `seviyan` (hi), `sevai` (regional), `roasted vermicelli` (en) | **High** — Common Indian upma/payasam/kheer staple; map `alg-gluten` (`needs_review`) since semiya may be wheat, rice, or millet. | **No** |
| 17 | `avarekalu / lilva beans` | 17 | **Yes** | `ing-hyacinth-beans` (Hyacinth Beans) | `cat-legumes-pulses` | `avarekalu` (regional), `lilva beans` (regional), `avarekalu / lilva beans` (regional), `val papdi` (regional), `field beans` (en) | **High** — Popular Karnataka/Gujarati seasonal legume; distinct from green beans and peas. | **No** |
| 18 | `blueberries` | 17 | No | `ing-blueberry` (Blueberries) | `cat-fruits` | `blueberry` (en) | **High** — Common baking/breakfast fruit. | **No** |
| 19 | `boondi` | 17 | **Yes** | `ing-boondi` (Boondi) | `cat-condiments-sauces` | `khara boondi` (hi), `salted boondi` (en) | **High** — Core Indian raita and chaat topping; distinct from `ing-sev` and `ing-gram-flour`. | **No** |
| 20 | `hakka noodles` | 17 | **Yes** | `ing-hakka-noodles` (Hakka Noodles) | `cat-grains` | `chowmein noodles` (en) | **High** — Staple of Indian Indo-Chinese cooking; distinct from spaghetti; maps to `alg-gluten` (`verified`) and `alg-eggs` (`needs_review`). | **No** |
| 21 | `barnyard millet` | 16 | **Yes** | `ing-barnyard-millet` (Barnyard Millet) | `cat-grains` | `sama` (hi), `samak` (hi), `sanwa` (hi), `kuthiraivali` (regional) | **High** — Common Indian millet and vrat grain; distinct from `ing-foxtail-millet`. | **No** |
| 22 | `britannia cheese block` | 16 | No | *(None — brand-specific)* | `cat-dairy` | *(None)* | **Medium** — Brand-specific Indian processed cheddar block; avoid silently mapping brands without deciding whether to add a generic `ing-processed-cheese` (`alg-dairy` `verified`). | **Yes** |
| 23 | `custard powder` | 16 | **Yes** | `ing-custard-powder` (Custard Powder) | `cat-baking` | `vanilla custard powder` (en) | **High** — Everyday Indian home dessert/pudding thickener. | **No** |
| 24 | `dried figs` | 16 | **Yes** | `ing-dried-figs` (Dried Figs) | `cat-fruits` | `anjeer` (hi) | **High** — Common Indian dry fruit used in barfis, halwa, and kheer; map `alg-sulfites` (`needs_review`). | **No** |
| 25 | `egg whites` | 16 | No | `ing-egg-white` (Egg White) | `cat-meat-seafood` | `egg whites` (en) | **High** — Distinct baking/meringue component (paired with #35 `egg white`); maps to `alg-eggs` (`verified`). | **No** |
| 26 | `jackfruit raw` | 16 | **Yes** | `ing-raw-jackfruit` (Raw Jackfruit) | `cat-vegetables` | `jackfruit raw` (en), `tender jackfruit` (en), `kathal` (hi), `palakkai` (regional) | **High** — Major Indian savoury curry/biryani vegetable; distinct from ripe sweet jackfruit. | **No** |
| 27 | `lemon grass` | 16 | No | `ing-lemongrass` *(existing)* | `cat-herbs-aromatics` | Add `lemon grass` (en) | **High** — Exact two-word spelling variant of already-existing `ing-lemongrass`. | **No (Alias)** |
| 28 | `ricotta cheese` | 16 | No | `ing-ricotta-cheese` (Ricotta Cheese) | `cat-dairy` | `ricotta` (en) | **High** — Distinct Italian cheese; allergen-critical (`alg-dairy` `verified`). | **No** |
| 29 | `sunflower seeds` | 16 | No | `ing-sunflower-seeds` (Sunflower Seeds) | `cat-nuts-seeds` | *(None)* | **High** — Distinct culinary seed; distinct from `ing-sunflower-oil`. | **No** |
| 30 | `tomato salsa` | 16 | No | `ing-tomato-salsa` (Tomato Salsa) | `cat-condiments-sauces` | `salsa` (en) | **High** — Prepared condiment; distinct from `ing-tomato` and `ing-tomato-puree`. | **No** |
| 31 | `buckwheat flour` | 15 | **Yes** | `ing-buckwheat-flour` (Buckwheat Flour) | `cat-grains` | `kuttu ka atta` (hi), `kuttu atta` (hi), `kuttu flour` (hi) | **High** — Core Indian fasting/Navratri flour; naturally gluten-free (distinct from wheat flour). | **No** |
| 32 | `burger buns` | 15 | No | `ing-burger-buns` (Burger Buns) | `cat-grains` | `burger bun` (en) | **High** — Distinct baked bread product; maps to `alg-gluten` (`verified`) and `alg-sesame` (`needs_review`). | **No** |
| 33 | `curry powder` | 15 | No | `ing-curry-powder` (Curry Powder) | `cat-spices` | *(None)* | **High** — Distinct commercial spice blend; distinct from `ing-garam-masala` and `ing-curry-leaves`. | **No** |
| 34 | `dried basil leaves` | 15 | No | `ing-basil-dried` (Dried Basil) | `cat-herbs-aromatics` | `dried basil leaves` (en) | **High** — Distinct dried herb form; distinct from fresh `ing-basil-leaves` (consistent with `ing-thyme-fresh` vs. `ing-thyme-dried`). | **No** |
| 35 | `egg white` | 15 | No | `ing-egg-white` (Egg White) | `cat-meat-seafood` | `egg whites` (en) | **High** — Singular form of #25 `egg whites`; maps to `alg-eggs` (`verified`). | **No** |
| 36 | `gawar phali` | 15 | **Yes** | `ing-cluster-beans` (Cluster Beans) | `cat-vegetables` | `gawar phali` (hi), `gavar` (regional), `guar beans` (en), `kothavarangai` (regional), `goruchikkudu` (regional) | **High** — Everyday Indian sabzi vegetable; distinct from French/green beans. | **No** |
| 37 | `green amaranth leaves` | 15 | **Yes** | `ing-amaranth-leaves` (Amaranth Leaves) | `cat-vegetables` | `green amaranth leaves` (en), `chaulai` (hi), `thotakura` (regional), `arai keerai` (regional) | **High** — Common Indian leafy green; distinct from spinach (`ing-spinach`). | **No** |
| 38 | `nutralite classic spread` | 15 | No | *(None — brand-specific)* | `cat-oils` | *(None)* | **Low (brand-specific)** — Branded commercial vegetable fat spread / margarine. Must not be merged into dairy `ing-butter`. | **Yes** |
| 39 | `nutralite garlic & oregano spread` | 15 | No | *(None — brand-specific compound)* | `cat-oils` | *(None)* | **Low (brand-specific)** — Branded flavoured spread combining margarine, garlic, and oregano. Keep unresolved. | **Yes** |
| 40 | `puffed rice` | 15 | **Yes** | `ing-puffed-rice` (Puffed Rice) | `cat-grains` | `murmura` (hi), `kurmura` (regional), `pori` (regional), `mamra` (regional) | **High** — Core Indian chaat/bhel/uggani staple; strictly distinct from `ing-poha` and `ing-rice`. | **No** |
| 41 | `sun dried tomatoes` | 15 | No | `ing-sun-dried-tomatoes` (Sun Dried Tomatoes) | `cat-vegetables` | `sun-dried tomatoes` (en) | **High** — Distinct dried culinary form; distinct from fresh `ing-tomato`. | **No** |
| 42 | `amla` | 14 | **Yes** | `ing-amla` (Indian Gooseberry) | `cat-fruits` | `amla` (hi), `nellikai` (regional), `usirikaya` (regional) | **High** — Classic Indian fruit used in chutneys, pickles, rice, and murabba. | **No** |
| 43 | `apricots` | 14 | No | `ing-apricot` (Apricots) | `cat-fruits` | `apricot` (en), `khubani` (hi) | **Medium** — Source phrase does not always distinguish fresh vs. dried apricots; confirm whether one canonical entry suffices or fresh/dried should be kept distinct. | **No (pending fresh/dried check)** |
| 44 | `chicken stock` | 14 | No | `ing-chicken-stock` (Chicken Stock) | `cat-condiments-sauces` | `chicken broth` (en) | **High** — Distinct non-vegetarian broth; distinct from `ing-vegetable-stock`; map `alg-celery` (`needs_review`). | **No** |
| 45 | `fish sauce` | 14 | No | `ing-fish-sauce` (Fish Sauce) | `cat-condiments-sauces` | *(None)* | **High** — Distinct Asian condiment; allergen-critical (`alg-fish` `verified`). | **No** |
| 46 | `flax seeds` | 14 | No | `ing-flax-seeds` (Flax Seeds) | `cat-nuts-seeds` | `flaxseeds` (en), `alsi` (hi) | **High** — Whole flax seeds; strictly distinct from `ing-flax-seed-powder`. | **No** |
| 47 | `leek` | 14 | No | `ing-leek` (Leek) | `cat-vegetables` | `leeks` (en) | **High** — Distinct allium vegetable; distinct from `ing-spring-onion` and `ing-onion`. | **No** |
| 48 | `mangalorean cucumber` | 14 | **Yes** | `ing-mangalorean-cucumber` (Mangalorean Cucumber) | `cat-vegetables` | `southekayi` (regional), `madras cucumber` (en), `dosakaya` (regional) | **High** — Distinct South Indian cooking cucumber (sambar/koddel/pappu); strictly distinct from salad `ing-cucumber`. | **No** |
| 49 | `mixed dry fruits` | 14 | **Yes** | *(None — ambiguous/compound)* | `cat-fruits` | *(None)* | **High** — Compound Indian dessert mix typically containing dried fruits and tree nuts (allergen & sulfite implications). Move to `ambiguousOrCompoundTerms`. | **Yes (Ambiguous)** |
| 50 | `red matta rice` | 14 | **Yes** | `ing-red-matta-rice` (Red Matta Rice) | `cat-grains` | `kerala matta rice` (regional), `palakkadan matta rice` (regional), `matta rice` (regional) | **High** — Classic Kerala parboiled red rice; strictly distinct from `ing-rice`, `ing-basmati-rice`, and `ing-brown-rice`. | **No** |

---

## 3. Empirical Investigation: Fresh vs. Dried Apricots (`#43 apricots`)

All `15` apricot mentions across the `5,705` Approved recipes (`14` stripped `apricots` + `1` inside `Mixed dry fruits - I used apricot`) were inspected directly in `data/raw/IndianFoodDatasetCSV.csv`:

- **Explicitly marked dried in prep note (`3` rows):** `Srno 775` (`1 cup Apricots - dried`), `Srno 3071` (`1/4 cup Apricots - dried`), `Srno 5206` (`1/2 cup Apricots - drieds`).
- **Bare `Apricots` without fresh/dried qualifier (`11` rows):** Used in clearly dried-apricot dishes (`Srno 10810` *Khubani Ka Meetha*, `Srno 5703` & `6285` *Traditional Christmas Cake*, `Srno 5401` *Fruit and Nut Cup Cake*, `Srno 2195` *Spiced Ghee Rice*, `Srno 6752` *Moroccan Roast Chicken*) as well as fresh/unspecified dishes (`Srno 3701` *Muesli and Oats Waffle with Apricots*, `Srno 6598` *Granola Parfait*, `Srno 234`, `3943`, `3973`).
- **Compound mention (`1` row):** `Srno 1206` (`1-1/2 cups Mixed dry fruits - I used apricot`).
- **Recommendation (kept deferred under Option 1):** Do **not** merge fresh and dried apricots into a single canonical ingredient, because fresh vs. dried apricots have different culinary usage, scaling behaviour, and sulfite advisory profiles. If added in a later iteration, create two distinct canonical IDs (`ing-apricot-fresh` and `ing-apricot-dried`) and keep bare `apricots` in `ambiguousOrCompoundTerms` (resolved by recipe-level prep-note context such as `- dried` without guessing).

---

## 4. Approved Allergen Mappings for Newly Added Option 1 Ingredients (Applied)

Following explicit Product Owner review and approval, the following `13` mappings (`7` `verified`, `6` `needs_review`) were added to `recipe-data/allergens/ingredient_allergen_mappings.json` alongside the `54` existing mappings (`67` total: `51` `verified`, `16` `needs_review`, `0` `unverified`):

| Ingredient ID | Allergen ID | Proposed Status | Proposed Basis | Evidence Note |
| :--- | :--- | :--- | :--- | :--- |
| `ing-egg-yolk` | `alg-eggs` | `verified` | `direct_ingredient` | Egg yolk is a direct egg allergen. |
| `ing-egg-white` | `alg-eggs` | `verified` | `direct_ingredient` | Egg white is a direct egg allergen. |
| `ing-tahini` | `alg-sesame` | `verified` | `direct_ingredient` | Tahini is ground sesame seed paste. |
| `ing-ricotta-cheese` | `alg-dairy` | `verified` | `direct_ingredient` | Dairy whey/milk ricotta cheese. |
| `ing-fish-sauce` | `alg-fish` | `verified` | `direct_ingredient` | Fermented finfish condiment. |
| `ing-burger-buns` | `alg-gluten` | `verified` | `direct_ingredient` | Standard wheat burger buns contain gluten. |
| `ing-burger-buns` | `alg-sesame` | `needs_review` | `common_compound_or_cross_contamination` | Commercial burger buns frequently carry sesame seed toppings or cross-contamination. |
| `ing-hakka-noodles` | `alg-gluten` | `verified` | `direct_ingredient` | Standard Hakka noodles are wheat-based. |
| `ing-hakka-noodles` | `alg-eggs` | `needs_review` | `common_compound_or_cross_contamination` | Some commercial Hakka noodles contain egg; verify package label. |
| `ing-oats-flour` | `alg-gluten` | `needs_review` | `common_compound_or_cross_contamination` | Oats flour carries frequent wheat/gluten cross-contamination unless certified gluten-free. |
| `ing-vermicelli` | `alg-gluten` | `needs_review` | `common_compound_or_cross_contamination` | Semiya/vermicelli is often wheat-based, though rice/ragi/millet varieties exist; verify label. |
| `ing-chicken-stock` | `alg-celery` | `needs_review` | `common_compound_or_cross_contamination` | Commercial and homemade chicken stocks frequently contain celery; verify ingredients. |
| `ing-dried-figs` | `alg-sulfites` | `needs_review` | `common_compound_or_cross_contamination` | Commercial dried figs (anjeer) may be sulfite-treated; verify label. |
