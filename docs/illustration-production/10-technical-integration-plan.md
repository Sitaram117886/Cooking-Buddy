# 10 — Technical Integration Plan & Implemented Local-First Architecture

> **Status: Implemented Locally on `develop` (Uncommitted) — Zero Immutable Recipe Data Modified.**
> The standalone mapping, 100-asset registry, WebP encoding pipeline, and central `RecipeIllustration` component are implemented and verified across the website. The authoritative Master Blueprint remains untouched pending formal Product Owner review of `11-blueprint-amendment-proposal.md`.

## Implemented Integration Summary

| Layer | File(s) | Purpose |
|---|---|---|
| **Offline WebP & Registry Builder** | `scripts/recipe-processing/build_illustrations.py` | Encodes every approved JPEG in `docs/illustration-production/approved/` to `public/assets/illustrations/{384,768}/<assetId>.webp` (`cwebp -q 82 -m 6`) and emits the 100-asset registry + 2,594-recipe mapping JSONs. |
| **100-Asset Registry** | `src/data/illustrationAssets.json` | Registers all `100` stable IDs (`food-001`..`food-100`) with `available` flags (`9` live, `91` pending) and exact byte sizes. |
| **Standalone 2,594-Recipe Mapping** | `src/data/recipeIllustrationMap.json` | 1:1 `recipeId → assetId` lookup generated strictly from `05-recipe-mapping.csv`; keeps `IndianFoodDatasetCSV.csv` and all 11 recipe chunks untouched. |
| **Central Resolver** | `src/services/illustrations/recipeIllustrations.ts` | Single source of truth for `resolveRecipeIllustration(recipeId)` and `resolveIllustrationByAssetId(assetId)` returning strictly local WebP paths (`src384`, `src768`, `srcSet`). |
| **Central UI Component** | `src/components/recipe/RecipeIllustration.tsx` | Renders responsive `<img srcSet>` with explicit `width`/`height` (zero CLS), `loading="lazy"`/`decoding="async"` (or `eager`+`fetchPriority="high"` for heroes), and seamless `RecipePlaceholderImage` fallback when pending or on decode error. |
| **UI Surfaces Wired** | `RecipeCard.tsx`, `RecipeOverviewSection.tsx`, `CollectionCover.tsx`, `ExplorePage.tsx`, `featuredCollections.ts` | Covers Explore, Search, Recipe Details, What Can I Cook?, Favourites, and My Cookbook (including 2×2 auto-collage covers). Cooking Studio and Meal Planner retain their existing clean text/control designs without unrequested layout changes. |
| **Empirical WebP Benchmark** | 5 approved masters (`cwebp -q 82 -m 6`) | Raw JPEG avg `761.6 KB` → `768×576` WebP avg `46.2 KB` (`−94%`, est. `4.51 MB` for 100) + `384×288` WebP avg `16.5 KB` (`−97.8%`, est. `1.61 MB` for 100); current 9 live assets total `552.9 KB` combined (`146.5 KB` 384w + `406.4 KB` 768w). `avifenc` is not installed locally; WebP delivers universal browser compatibility and crisp espresso-brown ink preservation. |

---

## 1. Current Codebase Image Architecture (Verified)

Inspection of the live `develop` (`8267c0c`) repository confirms that Cooking Buddy already has a clean, centralized placeholder seam:

- **Recipe chunk records (`recipe-data/recipes/recipes-001.json`–`011.json`):**
  ```json
  "image": {
    "type": "placeholder",
    "sourceImageAvailable": false,
    "placeholderKey": "placeholder-indian"
  }
  ```
- **Search discovery index (`recipe-data/search-index.json`):** Each compact index record carries `placeholderKey` (`placeholder-indian | placeholder-continental | placeholder-other`).
- **Central visual component (`src/components/recipe/RecipePlaceholderImage.tsx`):** Renders warm editorial SVG placeholder cards in `4/3`, `square` (`1:1`), and `16/9` aspect ratios.
- **UI touchpoints consuming `placeholderKey` / `RecipePlaceholderImage`:**
  1. `src/components/recipe/RecipeCard.tsx` — Standard (`4/3` with top-right `FavouriteButton`) and Compact (`square`, `w-20` / `80 px` to `sm:w-24` / `96 px`).
  2. `src/features/recipe-details/components/RecipeOverviewSection.tsx` — Recipe Details hero image.
  3. `src/features/cookbook/components/CollectionCover.tsx` — Automatic 2×2 collection collage from the first four recipe images.
  4. `src/features/explore/ExplorePage.tsx`, `src/features/search/SearchPage.tsx`, `src/features/what-can-i-cook/components/MatchRecipeCard.tsx`, `src/features/cookbook/CollectionDetailPage.tsx`, and `src/features/cookbook/components/FavouritesSection.tsx`.
- **Static data delivery (`vite.config.ts`):** `recipeDataPlugin()` serves `recipe-data/*` in dev/preview and copies `recipe-data/` into `dist/recipe-data/` on build—no backend, no external CDN, 100% local-first.

---

## 2. Proposed Data & Mapping Integration (2,594 Recipes → 100 Assets)

### Principles
- **Zero mutation of the immutable 15-field CSV source layer (`recipe.source`):** All illustration references live strictly in Cooking Buddy's derived extension layer (Blueprint §6.4).
- **Stable Asset ID indirection:** Recipes store only the stable `assetId` (`"food-001"` .. `"food-100"`), decoupled from file formats, sizes, or paths.
- **Backward-compatible fallback:** Preserve existing `placeholderKey` (`placeholder-indian | placeholder-continental | placeholder-other`) on every recipe so any missing/corrupted/unloaded image degrades cleanly to the existing warm SVG `RecipePlaceholderImage` with zero broken-image icons.

### Planned Data Artifacts (When Authorized)
1. **Committed reference lookup (`recipe-data/illustrations/manifest.json` or `recipe-data/metadata/illustrations.json`):**
   - Contains metadata for all 100 assets (`assetId`, `assetName`, `altText`, `aspectRatio: "4/3"`, SHA-256 checksums, and derivative filenames).
2. **Deterministic catalogue generator integration (`scripts/recipe-processing/generate_catalogue.py`):**
   - Reads the approved `05-recipe-mapping.csv` (or a versioned JSON export under `recipe-data/metadata/recipe_illustration_map.json`).
   - Populates `recipe.image.illustrationAssetId` (e.g., `"food-001"`) in `recipes-001.json`–`011.json` and `illustrationAssetId` in `search-index.json` (and `matching-index.json` if surfaced on match cards), bumping `catalogueVersion` cleanly without touching user personal IndexedDB tables (favourites, collections, notes, ratings, history, meal planner).
3. **Alternative low-churn option (Zero chunk rewrite):**
   - Keep `recipe-data/recipes/recipes-*.json` untouched initially and load a tiny single lookup map (`recipe-data/metadata/recipe-illustrations.json`, ~`2,594 × 24 B ≈ 62 KB` raw / `~14 KB` gzipped) keyed by `recipeId → assetId`.
   - **Recommendation:** Evaluate both options before coding. Adding `illustrationAssetId` via the deterministic pipeline keeps `search-index.json` and recipe chunks self-contained and auditable via `manifest.json` SHA-256s; however, the standalone `~14 KB` gzipped lookup map is even simpler if sir prefers keeping the 11 chunk SHA-256s frozen until a formal catalogue `1.2.0` release.

---

## 3. Local Asset Organisation & Serving Strategy

- **No external image hosting, no third-party CDN, no runtime image generation.** All 100 approved illustrations ship locally with the static application bundle.
- **Recommended location:** `public/assets/illustrations/` (or served via the existing Vite static asset pipeline into `dist/assets/illustrations/`), keeping source masters archived in `docs/illustration-production/approved/` (excluded from production `dist/`).
- **Runtime file naming (clean, deterministic):**
  ```text
  public/assets/illustrations/
  ├── 384/
  │   ├── food-001.webp
  │   └── ... (food-100.webp)
  └── 768/
      ├── food-001.webp
      └── ... (food-100.webp)
  ```
  *(Optional JPEG fallback directory only if browser-matrix testing requires it; Chrome, Edge, Brave, Firefox, and Safari 14+ all natively support WebP.)*

---

## 4. Format, Dimension & Bundle-Size Evaluation Plan

Do **not** lock a single compression setting blindly—run an empirical visual + size benchmark on the first 10 approved kitchen-background masters before choosing final production encoding:

| Candidate Format & Resolution | Estimated Size per Image | Estimated 100-Image Total | Pros / Trade-Offs |
|---|---:|---:|---|
| **Raw Master JPEG (`1152 × 864`)** | `~670 KB` (verified in pilot) | `~67 MB` | Unsuitable for direct web delivery; keep as archival master only. |
| **WebP `768 × 576` (`q=80–82`)** | `~35–65 KB` *(estimate — verify empirically)* | `~3.5–6.5 MB` | Crisp for 2× Retina `RecipeCard` and `RecipeDetails` hero; universal modern browser support (Chrome, Safari, Firefox, Edge, Brave). |
| **WebP `384 × 288` (`q=78–80`)** | `~14–26 KB` *(estimate — verify empirically)* | `~1.4–2.6 MB` | Ultra-fast for grid cards, compact 80×80 cards, and 2×2 collection collages; minimal decode cost on mobile. |
| **AVIF `768 × 576` (`q=55–62`)** | `~22–42 KB` *(estimate — verify empirically)* | `~2.2–4.2 MB` | Smallest byte footprint, **but** must be visually tested against delicate espresso-brown ink linework and soft watercolor grain (AVIF can occasionally smear fine ink strokes or subtle bokeh). |

### Empirical Evaluation Gate Before Encoding All 100
1. Encode 5 diverse approved masters (`food-001` Dal, `food-018` Bhindi, `food-043` Idli, `food-074` Pasta, `food-086` Chocolate Cake) across WebP (`q=78/82`) and AVIF (`q=55/62`) at `384×288` and `768×576`.
2. Inspect fine ink lines, blurred kitchen bokeh smoothness (no banding!), and exact byte budgets.
3. Verify total static asset footprint remains friendly for local-first hosting and initial page load (< 3 s Lighthouse target in Blueprint §15.5—only visible viewport cards download on first paint!).

---

## 5. Responsive Rendering, Lazy Loading & Fallback Design

### Unified `RecipeIllustration` Component (Wraps `RecipePlaceholderImage`)
- **Responsive `srcSet` + `sizes`:**
  - Standard `RecipeCard` (`4/3`): `sizes="(max-width: 639px) 92vw, (max-width: 1023px) 46vw, 320px"`, serving `384w` and `768w` variants.
  - Compact `RecipeCard` (`80 × 80 px` / `96 × 96 px`) and `CollectionCover` 2×2 cells: `object-cover object-center` using the `384w` variant (center-safe crop guaranteed by `04-asset-specifications.md`).
  - `RecipeOverviewSection` hero: `768w` variant with `fetchPriority="high"` and `loading="eager"` (above-the-fold LCP element).
- **Lazy Loading & Decoding:**
  - Below-the-fold cards in Explore, Search, What Can I Cook?, and My Cookbook use `loading="lazy"` and `decoding="async"` with explicit `width` and `height` attributes (`768` / `576` or `384` / `288`) to prevent Cumulative Layout Shift (`CLS = 0`).
  - Because `2,594` recipes reuse just `100` immutable asset URLs, browser HTTP caching (`Cache-Control: public, max-age=31536000, immutable` on versioned filenames) yields near-instant rendering after the first few recipe cards load!
- **Resilient Fallback Behaviour:**
  - On `onError` (or if `illustrationAssetId` is absent/unknown), cleanly fall back to `<RecipePlaceholderImage placeholderKey={placeholderKey} />` without layout jump or broken image icon.
  - Provide meaningful, concise `alt` text (e.g., decorative `alt=""` inside cards where the recipe title is immediately adjacent, and descriptive `alt` on standalone detail views, preserving WCAG 2.2 AA / Lighthouse Accessibility 95+ compliance).

---

## 6. Maintainability & Verification Plan (Future Implementation Stage)

- **Zero new runtime npm dependencies required** (pure native `<picture>` / `<img>` + React fallback state; image encoding can run as an offline build-time or prep script using local Pillow/Sharp/cwebp without adding runtime bundle weight).
- **Automated tests to add when authorized:**
  - Data integrity test verifying every recipe in `search-index.json` and `recipes-001..011.json` resolves to a valid `food-001`..`food-100` asset present on disk.
  - Component tests verifying `RecipeIllustration` renders the mapped asset, preserves `4/3` and `square` crops, and falls back to `RecipePlaceholderImage` on load error.
  - Playwright E2E + Axe accessibility verification across Explore, Search, Recipe Details, What Can I Cook?, My Cookbook (including 2×2 `CollectionCover` collages), and Meal Planner, confirming zero broken images (`naturalWidth > 0`) and Lighthouse Performance ≥ 90 / Accessibility ≥ 95.
