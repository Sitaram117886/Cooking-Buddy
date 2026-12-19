# 11 — Draft Master Blueprint Scope Amendment Proposal

> **STATUS: DRAFT PROPOSAL ONLY — NOT APPROVED.**
> This document does **not** amend `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` and does **not** authorize application code changes, catalogue regeneration, or V1.0 scope expansion. The authoritative Master Blueprint remains completely unmodified until the Product Owner formally reviews and approves an amendment.

---

## 1. Existing Authoritative Blueprint Position

Direct inspection of `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` establishes the following currently locked V1.0 requirements:

1. **§4.1 Visual Direction:** Calls for *"Realistic food photography with natural lighting and familiar serving style; occasional illustrations"* alongside warm cream/ivory/beige gradients and terracotta/deep-brown/natural-green accents.
2. **§6.2 Qualification and Curation:** States *"Missing image may use Cooking Buddy placeholder; description is optional."*
3. **§6.4 Data Layers and Structure (Locked V1.0 Image Restriction):** Explicitly specifies:
   > *"Use original source image only if usable; otherwise Cooking Buddy placeholder. No stock, third-party or AI-generated recipe images in V1.0."*
4. **§6.1 Source Data & Licensing:** Records that `IndianFoodDatasetCSV.csv` is reported as **CC0 1.0 Public Domain**, and notes the CSV contains **no direct image URLs**—only webpage URLs pointing to external third-party pages (predominantly Archana's Kitchen).
5. **§5.5 / §11 Collection Covers:** Automatic 2×2 collage from the first four recipe images in a personal collection.
6. **§15.5 Performance & Accessibility Targets:** Lighthouse Performance `90+`, Accessibility `95+`, Best Practices `95+`, SEO `90+`, Initial load `< 3 seconds` on typical broadband, smooth interactions (`60 FPS`), zero scroll lag.

---

## 2. Proposed Amendment

Amend Blueprint §4.1 and §6.4 for V1.0 (or designate as V1.0.1 / V1.1 post-launch visual upgrade—Product Owner decision required) to:

1. **Authorize a curated, locally bundled library of 100 original hand-drawn food illustrations (`food-001` through `food-100`)** replacing the 3-variant generic SVG pot placeholder (`placeholder-indian`, `placeholder-continental`, `placeholder-other`) across all `2,594` curated recipes.
2. **Adopt the approved visual direction:** Warm editorial hand-drawn pen-and-ink and watercolor/gouache food foreground set inside an individually generated, natural, heavily blurred daytime home-kitchen background (`4:3` landscape, `1:1` center-crop safe).
3. **Retain the existing SVG `RecipePlaceholderImage` strictly as an offline/error fallback**, ensuring zero regression in resilience.
4. **Preserve the strict prohibition on scraping third-party recipe photography, stock photos, external image CDNs, and runtime image generation.** All 100 assets are pre-generated offline during development, human-reviewed via formal QC, and bundled as static local files.

---

## 3. Rationale for the Proposed Change

- **Why source images are unusable:** The source CSV contains zero direct image URLs. Automated extraction from Archana's Kitchen webpages introduces copyright/licensing risk (CC0 covers CSV text, not third-party photographs), hotlinking fragility, offline-first incompatibility, and inconsistent lighting/aspect ratios.
- **Why 3 generic SVG placeholders fall short visually:** Showing the exact same pot-and-steam SVG icon on all 2,594 recipe cards—and across 2×2 collection collages in My Cookbook—reduces scanability in Explore, Search, What Can I Cook?, and Meal Planner.
- **Why 100 hand-drawn illustrations solve the problem cleanly:** Controlled experimentation confirmed that 100 distinct dish-accurate hand-drawn illustrations cover **97.69% (2,534/2,594)** of recipes at High visual confidence and **2.12% (55/2,594)** at Medium confidence (with only 5 documented Low outliers), giving Cooking Buddy a cohesive, warm cookbook identity while staying 100% local-first and offline-capable.

---

## 4. New Assets & Mapping Requirements

| Deliverable | Scope | Storage Location (Post-Approval) |
|---|---|---|
| 100 QC-approved master illustrations | `food-001` – `food-100` (`4:3`, natural blurred kitchen background) | Archival masters in `docs/illustration-production/approved/` (not shipped in `dist/`) |
| Optimized web delivery set | Responsive WebP derivatives (`384w` and `768w`, format locked after empirical encoding test) | `public/assets/illustrations/` (shipped locally in `dist/`) |
| 2,594-recipe mapping table | Deterministic 1:1 `recipeId → assetId` mapping + provenance metadata | Integrated via `recipe-data/` manifest/index (keeping `recipe.source` 100% immutable) |

---

## 5. Storage & Performance Implications

- **Initial page load impact:** Minimal. Only the ~6–12 visible cards above the fold fetch their `384w` or `768w` image (`~15–55 KB` each, `< 400 KB` total initial image transfer), keeping initial load well under the Blueprint §15.5 `< 3 second` target.
- **Total static build footprint:** Encoding 100 illustrations into `384w` + `768w` WebP is projected to add approximately **`5–9 MB`** total to `dist/assets/illustrations/` (to be verified empirically before locking format/quality).
- **Browser cache efficiency:** Because all `2,594` recipes map to just `100` immutable static files, scrolling through Search, Explore, and My Cookbook rapidly hits browser memory/disk cache with negligible network or IndexedDB impact.
- **IndexedDB & backup impact:** **Zero.** Personal data tables (favourites, collections, notes, ratings, history, meal planner) and JSON export/import backups remain completely untouched and byte-light.

---

## 6. Copyright, Licensing & Provenance Considerations

1. **Zero third-party photo infringement:** No Archana's Kitchen images or external recipe photos are scraped, stored, or used as generation inputs.
2. **Generation provenance:** Assets are generated offline via Google Antigravity's built-in `image-generator` (Nano Banana) using only Cooking Buddy's original written prompts and self-generated pilot style references.
3. **SynthID watermarking:** Nano Banana embeds Google's imperceptible SynthID watermark in generated pixels; Cooking Buddy will retain this unaltered.
4. **Provider Terms review required prior to commercial launch:**
   - Current pilot generation ran under the Product Owner's consumer **Google AI Pro** subscription. While Google's general terms permit commercial use of outputs subject to the Prohibited Use Policy, consumer-plan data/training terms differ from Paid Gemini Developer API / Vertex AI terms.
   - **Decision Gate for Product Owner:** Before distributing Cooking Buddy commercially, confirm whether Google AI Pro terms are sufficient for your distribution goals, or whether final production generation of the 100 assets (estimated ~\$4–\$14 total via Paid Gemini API) should be executed under Paid API / Vertex AI terms for explicit commercial non-training guarantees.

---

## 7. Potential Impact on V1.0 Release Criteria

| Release Criterion (Blueprint §15–§16) | Impact Assessment |
|---|---|
| **Functional scope (Stages 1–10)** | No change to core cooking, search, matching, cookbook, planner, or settings functionality. |
| **Offline-first & no-backend invariant** | Fully preserved (100% local static assets; zero runtime external calls). |
| **Catalogue integrity & immutability** | `IndianFoodDatasetCSV.csv` stays byte-for-byte untouched; immutable 15-field `recipe.source` stays untouched. If `illustrationAssetId` is added to chunks/search-index, `manifest.json` bumps to `catalogueVersion: "1.2.0"` with updated verified SHA-256s. |
| **Test & accessibility gates** | Existing unit/integration/E2E suites remain valid; add image-resolution/fallback unit tests and Playwright zero-broken-image + WCAG/Axe checks. |
| **Release timing options** | **Option A:** Amend V1.0 Blueprint before tagging V1.0.0 and ship with the 100 illustrations.<br>**Option B:** Keep V1.0.0 release baseline frozen on verified `develop` (`8267c0c`) and ship the 100-illustration library as **V1.0.1 / V1.1** after generation and QC complete. |

---

## 8. Product Owner Sign-Off Required

To proceed past preparation, explicit Product Owner decisions are required on:
1. Whether to adopt this amendment for **V1.0** or defer integration to **V1.0.1 / V1.1**.
2. Whether **Google AI Pro** terms are acceptable for generating the 100 assets, or whether Paid Gemini API billing should be used for final production renders.
3. Explicit authorization to execute the **2-image background test (`food-001` & `food-002`)** before approving bulk batch generation.
