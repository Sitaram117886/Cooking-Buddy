# 09 — Quality-Control Process & Review Rubric

## 1. Core QC Principle

**No generated illustration is automatically approved.** Every generated file in `generated/` must pass a structured four-pillar inspection before being promoted to `approved/` and recorded as `Approved` in `08-generation-tracker.csv`.

---

## 2. Approval Statuses

| Status | Definition | Next Action |
|---|---|---|
| **Pending** | Not yet generated, or generated and awaiting inspection. | Hold in `generated/` until reviewed. |
| **Approved** | Passes all 4 QC pillars and matches the approved style anchor (`food-001`). | Copy unmodified master to `approved/`; update `08-generation-tracker.csv`. |
| **Needs revision** | Recognizable dish with minor correctable flaws (e.g., background too dark/sharp, dish fills <60% or >78%, slight colour cast, or style drift). | Log exact defect notes in `08-generation-tracker.csv`; schedule targeted retry only after batch review. |
| **Rejected** | Major failure (wrong dish, photorealistic food, plain ivory background, visible text/watermark, malformed vessel/utensil, hands/people, or severe artefact). | Do not promote; log defect and re-brief before retrying in an authorized revision pass. |

---

## 3. Four-Pillar Inspection Checklist (Mandatory Per Asset)

### Pillar 1 — Food Accuracy
- [ ] **Dish identity:** Does the image unmistakably represent the exact target subject (`asset_id` & `asset_name`) and its core representative recipes?
- [ ] **Ingredient truthfulness:** Are visible ingredients, spices, garnishes, and cooking textures authentic to the dish (no hallucinated Western garnishes on Indian dishes, no meat on vegetarian dishes, no boiled eggs in neutral pulao)?
- [ ] **Serving vessel authenticity:** Is the tableware natural for the dish (e.g., kadai for paneer gravy, banana leaf/terracotta for South Indian tiffin, stoneware bowl for dal/rice, wooden board for pizza)?
- [ ] **No visual cloning:** Does this asset look clearly distinct from adjacent categories (e.g., `food-001` Yellow Dal vs `food-003` Dal Palak vs `food-005` Kadhi; `food-074` Tomato Pasta vs `food-075` Creamy/Baked Pasta)?

### Pillar 2 — Foreground Illustration Consistency
- [ ] **Hand-drawn medium preserved:** Delicate espresso-brown (`#2D1E17`) pen-and-ink outlines and organic gouache/watercolor brush texture are unmistakably present—NOT photorealistic and NOT 3D CGI.
- [ ] **Non-cartoon restraint:** Warm, editorial cookbook aesthetic—no kawaii/cartoon simplification, thick comic borders, or flat vector clipping.
- [ ] **Cross-set cohesion:** When viewed side-by-side in a 4×3 contact sheet alongside the approved `food-001` anchor, ink line weight, saturation, and brushwork look drawn by the same illustrator.
- [ ] **Lighting alignment:** Gentle upper-left daylight and grounded lower-right contact shadow match the rest of the collection.

### Pillar 3 — Real-Life Blurred Kitchen Background
- [ ] **Natural kitchen presence:** Clearly communicates a lived-in, everyday home kitchen (natural wood/stone countertop, softly out-of-focus neutral cabinets/backsplash/daylight).
- [ ] **Strong depth-of-field blur:** Background shapes remain vague and strongly defocused; no sharp identifiable appliances, jars, hanging utensils, faucets, or cluttered distractions.
- [ ] **Bright, natural daytime palette:** Airy, realistic daytime colours—NOT dark, NOT dim, NOT moody/espresso-tinted, NOT dramatic/cinematic, and NOT heavy orange/amber graded.
- [ ] **Not plain/reused:** Neither a plain ivory/white card backdrop nor an identical cloned background from another asset.
- [ ] **Foreground dominance:** The background stays calm and secondary; pale/white foods (`food-043` Idli, `food-040` Appam, `food-060` Coconut Chutney) retain crisp silhouette contrast.

### Pillar 4 — Technical Quality & Thumbnail Survival
- [ ] **Aspect ratio & resolution:** Exact `4:3` landscape (`1152 × 864` or verified equivalent), unmodified raw master saved.
- [ ] **Framing & crop safety:** Main dish fills `~65–72%` of the frame, centered with clean breathing margin on all four edges; top-right corner clear enough for `FavouriteButton` overlay; dish silhouette remains unclipped inside an `864 × 864` (`1:1`) center crop.
- [ ] **80 × 80 px thumbnail test:** Downscale preview to `80 × 80 px` (compact `RecipeCard` and `CollectionCover` 2×2 collage cell size)—the dish must still be identifiable at a glance without squinting.
- [ ] **Zero defects:** Zero text, letters, logos, visible watermarks, frames, borders, people, hands, floating utensils, melted/warped plate rims, or impossible geometry.

---

## 4. Batch Review Workflow

1. **Per-Asset Inspection:** Inspect each generated image at full resolution (`100%`) AND simulated thumbnail scale (`80 × 80 px` and `~240 × 180 px` standard card width).
2. **Side-by-Side Cohesion Check:** After every batch of 8–10 images, inspect the entire batch together alongside `approved/food-001-*.jpg` to detect subtle drift in brightness, background warmth, camera tilt, or ink thickness.
3. **Log Everything Honestly:** Update `08-generation-tracker.csv` immediately after each batch with `generation_date`, `dimensions`, `format`, `file_size`, `quality_review_status`, `approval_status`, `retry_count`, and concise defect notes for any non-approved image.
4. **Controlled Retry Cap:** Maximum **2 retries** per asset without revisiting the prompt wording in `07-image-generation-prompts.md`. If an asset fails twice, revise the dish/background prompt explicitly before spending a third generation call.
5. **Product Owner Sign-Off:** Final promotion of batches—and especially the initial **2-image test (`food-001` & `food-002`)**—requires explicit Product Owner approval.
