# 01 — Project Overview & Production Plan

## 1. Objective

Prepare a complete, deterministic, production-ready illustration system for **Cooking Buddy** using **100 distinct hand-drawn food illustrations** (`food-001` through `food-100`) mapped across all **2,594 curated recipes** in the V1.0 recipe catalogue (`recipe-data/recipes/recipes-001.json` through `recipes-011.json`, catalogue version `1.1.0`).

This workspace prepares every required specification, mapping file, review register, prompt, tracker, quality-control rubric, technical integration plan, and draft blueprint amendment **without generating any new images or modifying production application code or data**.

---

## 2. Verified Baseline & Provenance

| Item | Verified Value |
|---|---|
| Active Git branch | `develop` |
| Current HEAD | `8267c0c282c3262f3f3966a344a3815f995afb15` (Stage 10 integration) |
| Protected `main` HEAD | `f49ba0adbb99341b55e1919d59902d61c41603d8` (untouched) |
| Curated recipe catalogue | `2,594` recipes across `11` chunks (`recipe-data/manifest.json` v`1.1.0`) |
| Immutable CSV source | `data/raw/IndianFoodDatasetCSV.csv` (`6,871` source rows, `15` columns, CC0 1.0) |
| Source CSV SHA-256 | `273f8d45f41aca9af0396dda07af137c68c7387a1506992904144b944c4346be` |
| Pilot reference images | `10` verified JPEGs (`1152 × 864`, 4:3) copied from `CookingBuddy_Image_Experiment_10/ (external local experiment folder)` into `reference/` |

### Copyright & Asset Provenance Policy

- The Kaggle `IndianFoodDatasetCSV.csv` file carries a **CC0 1.0 Universal** public-domain dedication for its tabular recipe text, which **does not** grant rights to scrape or redistribute photographs from external recipe websites (such as Archana's Kitchen).
- Cooking Buddy will **never** scrape, download, copy, or pass third-party food photographs as generation inputs.
- All 100 planned illustrations are original hand-drawn artwork generated exclusively via Google Antigravity's built-in `image-generator` (Nano Banana), using only our own verified pilot images in `reference/` as foreground style anchors.
- Before any commercial distribution of V1.0, applicable Google AI Pro / Gemini image-generation provider terms and SynthID watermarking disclosures must be reviewed by the Product Owner (see `11-blueprint-amendment-proposal.md`).

---

## 3. Why 100 Illustrations: Empirical Comparison Against the Previous 50-Asset Plan

Expanding from the Phase 1B 50-asset taxonomy to **100 data-driven subjects** was guided strictly by actual visual clusters inside the 2,594 curated recipes—not by arbitrarily doubling previous buckets.

| Metric | Phase 1B (50 Assets) | Production Plan (100 Assets) | Impact |
|---|---:|---:|---|
| Distinct illustration assets | `50` | `100` | +50 visually distinct dish subjects |
| Curated recipes mapped | `2,594` (`100%`) | `2,594` (`100%`) | Zero silent exclusions |
| **High** confidence assignments | `2,402` (`92.6%`) | **`2,534` (`97.69%`)** | **+132 recipes** promoted to clear visual match |
| **Medium** confidence assignments | `191` (`7.4%`) | **`55` (`2.12%`)** | **−136 forced compromises** eliminated |
| **Low** confidence assignments | `1` (`0.04%`) | **`5` (`0.19%`)** | Stricter, more honest outlier flagging (see below) |
| Largest single bucket size | `177` recipes (`food-010`) | `85` recipes (`food-048` Paratha) | Over-broad umbrella buckets cut by more than half |
| Median recipes per asset | `43` | `23` | Much stronger dish recognition on cards |
| Minimum recipes per asset | `12` | `4` | Every asset backed by real recipes (`4`–`85` range) |

### Major Visual Gaps Resolved by Moving from 50 → 100

1. **Dal & Lentils:** Split `Yellow Tadka Dal` (`78`), `Dal Palak & Greens Lentil Stew` (`28`), and `Dal Makhani & Creamy Dark Lentils` (`4`), eliminating dark-urad-dal color mismatches.
2. **Dry Indian Sabzis:** Broke the 177-recipe generic green sabzi and 104-recipe mixed sabzi buckets into **10 unmistakable dishes**: `Dry Jeera Aloo` (`63`), `Dum Aloo Gravy` (`14`), `Bhindi Masala` (`18`), `Green Beans/Cabbage Poriyal` (`67`), `Sautéed Leafy Greens` (`28`), `Aloo Gobi` (`34`), `Baingan Bharta` (`30`), `Pumpkin & Bottle Gourd` (`26`), `Crispy Karela & Ivy Gourd` (`36`), and `Bharwa Stuffed & Pan-Roasted Veg` (`60`).
3. **Poultry, Meat, Seafood & Eggs:** Separated `Boiled Egg Curry` (`14`) from `Omelette & Egg Bhurji` (`28`), `Chicken Curry` (`42`) from `Dry Pepper Chicken Roast` (`9`), `Mutton/Keema` (`12`), `Coastal Fish Curry` (`4`), and `Spiced Prawns` (`19`).
4. **Rice & Grains:** Separated `Vegetable Pulao` (`50`), `Layered Saffron Biryani` (`5`), `South Indian Lemon/Tamarind/Coconut Rice` (`29`), `Khichdi & Pongal` (`21`), `Warm Oatmeal & Millet Porridge` (`35`), and `Asian & World Fried Rice` (`18`)—eliminating 18 fried-rice Medium compromises.
5. **South Indian Tiffins:** Added dedicated slots for `Soft Kerala Appam & Neer Dosa` (`5`), `Kuzhi Paniyaram & Appe` (`12`), and `Idiyappam, Puttu & Steamed Rice Dumplings` (`16`), plus separated `Rava Upma` (`19`) from `Kanda Poha` (`18`).
6. **Flatbreads:** Added dedicated `Garlic Naan, Stuffed Kulcha & Oven Flatbread` (`15`), removing 12 naan/kulcha Medium flags.
7. **Chutneys, Pickles & World Dips:** Split 92 generic chutneys into `White Coconut/Peanut Chutney` (`9`), `Green Coriander-Mint Chutney` (`26`), `Red Tomato/Garlic Chutney` (`41`), and `Dry Spice Podi` (`11`); separated `Fruit Jam & Mango Launji` (`17`) from `Indian Achaar` (`18`); and split world dips into `Hummus` (`10`), `Salsa & Guacamole` (`8`), and `Pesto & Savory Sauces` (`20`).
8. **Continental & Asian Mains:** Split `Tomato Spaghetti` (`14`) vs `Creamy/Baked Pasta & Lasagna` (`20`); split `Asian Stir-Fry Noodles` (`8`), `Indo-Chinese Manchurian & Chilli Wok` (`18`), and `Steamed Momos & Dumplings` (`7`); split `Toasted Sandwiches` (`29`) vs `Wraps, Kathi Rolls & Quesadillas` (`14`).
9. **Bakery, Mithai & Frozen Treats:** Split `Pancakes/Waffles` (`29`) vs `Muffins/Cupcakes` (`28`), `Bread Loaves/Focaccia` (`17`) vs `Dinner Buns/Pav/Rolls` (`13`), `Chocolate Cake/Brownies` (`18`) vs `Spiced/Fruit/Tea Cakes` (`33`) vs `Sweet Fruit Pies/Tarts` (`21`); split `Indian Kheer/Payasam` (`37`) vs `Pudding/Mousse/Shrikhand` (`26`); split `Ladoo/Modak` (`47`) vs `Barfi/Peda/Chikki` (`28`) vs **`Syrup-Soaked & Festive Fried Mithai`** (`29`, resolving Gulab Jamun, Langcha, Malpua, Gujiya, Khaja); split `Scooped Ice Cream/Sorbet` (`19`) vs `Indian Stick Kulfi & Popsicles` (`7`); and split `Creamy Lassi & Smoothies` (`27`) vs `Fresh Citrus Coolers & Sharbats` (`25`).

### Honest Low-Confidence Outliers (5 Recipes — Intentionally Flagged)

Rather than inflating High-confidence counts, **5 genuinely unique visual outliers** are explicitly marked `Low` (`review_required = TRUE`) in `05-recipe-mapping.csv` and `06-mapping-review.csv`:
1. `cb-in-00715` — *Ragi Sankati Recipe - Andhra Style Ragi Mudda* (dark steamed finger-millet dough ball; mapped to `food-044`).
2. `cb-in-03215` — *Soft & Delicious Ragi Mudde Recipe - Karnataka Style Ragi Balls* (dark steamed finger-millet dough ball; mapped to `food-044`).
3. `cb-in-02907` — *Apple Puree Recipe (Baby Food - 4 months onwards)* (smooth infant applesauce; mapped to `food-091`).
4. `cb-in-08522` — *Aam Papad Recipe (Tasty Mango Bars)* (sun-dried chewy mango fruit leather squares; mapped to `food-094`).
5. `cb-in-01961` — *How to Make Tutty Fruity Recipe* (dry candied diced papaya bits; mapped to `food-066`).

---

## 4. Controlled Generation & Quota-Management Plan

### Observed Pilot Benchmark (Not a Guaranteed Linear Formula)
During our 10-image controlled trial (`CookingBuddy_Image_Experiment_10/`):
- **Success rate:** `10 / 10` on first attempt (`0` retries, `0` throttling warnings).
- **Active generation time:** `3 min 44 s` total (`18–26 s` per image, mean `22.4 s`).
- **Observed quota usage:** Approximately `~5%` of available image-generation quota as observed in the Antigravity UI by the Product Owner.

> **Important Quota Planning Safeguard:** Do **not** assume 100 images will consume exactly `50%` of quota. Rolling quota pools share capacity with normal coding turns, retry attempts increase consumption nonlinearly, and reference-guided complex backgrounds may carry slightly different compute weights.

### Recommended Staged Batch Schedule

| Phase | Assets | Count | Gate / Quota Safeguard |
|---|---|---:|---|
| **Stage A — Background Validation Test** | `food-001` (Dal), `food-002` (Paneer Gravy) | 2 | **Mandatory stop.** Inspect foreground/background blend, blur strength, daylight tone, and 80×80 legibility before any bulk generation. |
| **Batch 1 — Core Indian Bowls & Stews** | `food-003` – `food-012` | 10 | Check Antigravity UI quota meter after batch; QC before continuing. |
| **Batch 2 — Indian Gravies & Potato/Okra Sabzis** | `food-013` – `food-022` | 10 | Check quota meter; verify vessel/angle consistency against approved `food-001`. |
| **Batch 3 — Sabzis, Poultry, Meat & Seafood** | `food-023` – `food-032` | 10 | Check quota meter; pause if rolling quota drops below 40% to reserve room for coding. |
| **Batch 4 — Rice Bowls & South Indian Tiffin** | `food-033` – `food-042` | 10 | Check quota meter; verify white/pale dishes pop cleanly over blurred kitchen backdrop. |
| **Batch 5 — Idli, Tiffin & Flatbreads** | `food-043` – `food-052` | 10 | Check quota meter; verify Idli (`food-043`) & Naan (`food-050`) contrast. |
| **Batch 6 — Snacks, Fritters, Chaat & Namkeen** | `food-053` – `food-062` | 10 | Check quota meter; QC small-piece detail readability at 80×80 px. |
| **Batch 7 — Chutneys, Pickles, Dips & Salads** | `food-063` – `food-072` | 10 | Check quota meter; ensure small condiment bowls maintain 65–72% fill. |
| **Batch 8 — Soups, Pasta, Asian & Handhelds** | `food-073` – `food-082` | 10 | Check quota meter; ensure international dishes match Indian illustration ink/wash weight. |
| **Batch 9 — Bakery, Cakes, Cookies & Desserts** | `food-083` – `food-092` | 10 | Check quota meter; avoid overly dark chocolate tones losing ink contour detail. |
| **Batch 10 — Mithai, Frozen Treats & Beverages** | `food-093` – `food-100` | 8 | Check quota meter; verify tall drinks (`food-098`–`100`) stay safely inside 4:3 and 1:1 center-crop bounds. |
| **Revision Buffer (as needed)** | Only `Needs revision` / `Rejected` items | TBD | Run only explicitly approved retries in a separate session so rolling quotas stay healthy. |

### Quota-Preservation Discipline
- Always generate **sequentially** (1 image per subagent turn), never firing 10 parallel requests simultaneously.
- Never silently retry a weak image; record every single generation attempt in `08-generation-tracker.csv` (`retry_count`), review all batch outputs together, and batch only explicitly approved revisions.
- Maintain a **minimum 30–35% Antigravity quota reserve** for engineering tasks; pause generation across rolling reset windows if quota dips below that floor.
