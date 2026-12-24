# Cooking Buddy — Culinary Background Illustrations & Layered Content Experience
## Final Refined Audit, Visual Proofs (v2), Verified Contrast Math & Implementation Plan

**Status:** Visual Refinement & Technical Verification Complete — **Implementation NOT yet authorized**
**Repository:** `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy`
**Active Branch:** `develop`
**Verified Baseline Commit:** `2f69cc2076b14f563a6c9d607e95b5fa50aaff16` (`feat(ux): finalize mobile UX refinement unit 3`)
**Protected `main` Commit:** `f49ba0adbb99341b55e1919d59902d61c41603d8`
**Authoritative Visual Reference:** Attached culinary line-art pattern (`1024×576 px`, JPEG, `111 KB`)
**Authoritative Product Spec:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (§4.1 Visual Direction, §4.2 Shared States & Accessibility)

---

## 1. Executive Summary & Recorded Product Decisions

Cooking Buddy's visual identity is built on a warm editorial food-brand palette (Decision D08: cream/ivory gradients, soft beige cards, terracotta accents, deep-brown typography, and warm-ivory glassmorphism). This plan integrates the approved hand-drawn culinary illustration artwork as a **recognizable, warm, restaurant-menu / culinary-stationery wallpaper** behind elevated content surfaces — noticeable and genuinely enjoyable to appreciate, while always remaining secondary to content and 100% WCAG 2.2 AA compliant.

### 1.1 Recorded Product Decisions & Status

| Decision | Selected Direction | Status |
|---|---|---|
| **BG-D1 — Seamless tile preparation** | **T1 (Refined v2):** Deterministic alpha extraction + `1440×1440 px` toroidal anti-cluster packing with spring relaxation (`101.1 KB` lossless WebP) | **Approved in principle — refined v2 visual proofs ready for final review** (Section 5) |
| **BG-D2 — Visibility calibration** | **3 calibrated levels compared at real desktop/tablet/mobile scales** (Section 7): Level 1 (`0.10`/`0.08`/`0.06`), **Level 2 Recommended (`0.16`/`0.12`/`0.10`)**, Level 3 (`0.22`/`0.16`/`0.14`) | **Pending final level pick from Sir & Jarvis** |
| **BG-D3 — Cooking Studio background** | **Option A:** Extra subdued (`0.04` opacity) on `/recipes/:id/cook` | **Approved** |
| **BG-D4 — Explore Hero & PageHeader veils** | **Option A:** Soft, borderless cream radial/linear veils behind open typography | **Approved** |
| **BG-D5 — Blueprint §4.1** | **Option A:** Leave Master Blueprint unchanged | **Approved** |
| **BG-D6 — Accessible bare-canvas accent link tokens** | Dedicated semantic tokens `--color-link-text` (`#96381a`) and `--color-link-text-hover` (`#7a2c14`) — never reusing a hover token as a default text colour | **Proposed (Section 9.3)** |
| **BG-D7 — Tier 3 overlay shadows** | Apply `--shadow-overlay` **only** to un-backdropped floating search popovers (`GlobalSearchBox`, `IngredientInputPanel`); keep `Dialog`, `BottomSheet`, and `SidePanel` on refined `--shadow-elevated` over their existing dark scrim to avoid shadow stacking | **Proposed (Section 8.2)** |

*Implementation remains strictly paused until sir explicitly approves the final v2 artwork proofs and visibility level.*

---

## 2. Interpretation of the Attached Visual Reference

| Metric | Measured Value | Engineering Implication |
|---|---|---|
| Dimensions & format | `1024 × 576 px` (`16:9`), JPEG `111 KB`, 24-bit RGB | Not square; raw tiling cycles every `576 px` vertically. |
| Background uniformity (5 zones) | TL `#fdf5e1`, TR `#fdf3e2`, BL `#fdf3e2`, BR `#fef3e0`, Center `#fdf5e1` (median `#fdf4e1`) | Clean uniform cream allows lossless luminance-to-alpha extraction with zero background haze. |
| Ink colour | Median `#7a4a2d` (`rgb(122, 74, 45)`); darkest 1% `#57300f` | Warm dark orange-brown ink matching D08 palette. |
| Ink coverage | `8.94%` of pixels (`lum < 170`) | Airy, ~91% negative space. |
| Raw margins & clipping | Left `12 px`, Right **`0 px`** (`9` clipped edge pixels), Top **`46 px`**, Bottom **`54 px`** | Raw tiling cuts the right-edge dish and inserts a `100 px` blank horizontal band every `576 px`. |

**Preserved faithfully without alteration:** Exact original strokes, dark warm-brown ink (`#7a4a2d`), Indian + international food balance, minimal interior line shading, sparse small leaves, zero extended curly flourishes, zero redrawing, zero stretching, zero distortion, and zero invented subjects.

---

## 3. Design Principles & Three-Layer Visual Hierarchy

```text
Layer 3: Interactive Controls (Crisp, Focused, Zero Redundant Shadows)
         Buttons, glassmorphic SearchInputs (.cb-glass-surface), Chips, Checkboxes,
         Focus Rings, ActiveCookingSessionBar, MobileBottomNav (.cb-glass-nav),
         Un-backdropped Search Popovers (--shadow-overlay)
──────────────────────────────────────────────────────────────────────────────────
Layer 2: Elevated Content Surfaces (Gently Lifted, Opaque & Readable)
         RecipeCards (--shadow-subtle), Primary Feature Panels (--shadow-elevated),
         Dialogs / BottomSheets / SidePanels (over dark scrim), Open-Text Veils
──────────────────────────────────────────────────────────────────────────────────
Layer 1: Recognizable Artisanal Culinary Wallpaper (Warm, Seamless, Secondary)
         Approved D08 --bg-canvas-gradient + 1440×1440 Transparent Toroidal WebP
         (aria-hidden, pointer-events-none, natural scroll, contrast-verified)
```

---

## 4. Existing Application Audit & Transparent Explanation of All Three Prior Exit-Code-1 Results

### 4.1 Codebase Audit Summary
- **Tokens & Integrity (`src/styles/tokens.css`, `tests/integration/tokens.test.ts`):** `--bg-canvas-gradient` (`#fdf9f3 → #f6ede0`), `--cb-ivory-50` (`#fffdf9`), `--bg-card-gradient` (`#fcf7f0 → #f2e6d5`), `--shadow-subtle`, `--shadow-elevated`, and Unit 2 glassmorphism tokens (`.cb-glass-surface`, `.cb-glass-nav`). `tokens.test.ts` enforces zero undefined `var(--...)` references across `src/`.
- **Opaque Layer 2 Surfaces:** `RecipeCard`, `MatchRecipeCard`, Settings subpages, `RecipeDetailsPage` sections, `WhatCanICookPage` controls panel, `CookingStudioPage` panels, `EmptyState`, sticky `<header>` (`95%` ivory + blur), `Dialog`, `BottomSheet`, `SidePanel`.
- **Bare-Canvas Zones Checked for Readability:**
  - `ExplorePage` cardless Hero → protected by `.cb-hero-veil` (BG-D4).
  - `PageHeader` (`<h1>`, eyebrow, description, back link) → protected by `.cb-page-header-veil` (BG-D4).
  - Bare-canvas text links (e.g., `"Back to Settings"` in `SettingsSubpageLayout.tsx:34`) → protected via new dedicated semantic link tokens `--color-link-text` / `--color-link-text-hover` (Section 9.3).
  - Inline status bars (`SearchPage.tsx:339`, `WhatCanICookPage.tsx:192`) → verified already using `--color-text-secondary` (`#5b463b`), which passes WCAG 2.2 AA (`>= 5.48:1`) across **all three** visibility levels!

### 4.2 Full Audit Trail of All Three Prior Exit-Code-1 Commands

| # | Command Summary | Exit Code | Exact Root Cause | Impact & Verification |
|---|---|---|---|---|
| **1** | `Inspect Git baseline, reference artwork metrics, and assets` (initial audit) | `1` | Inline Python attempted `from PIL import Image`; system Python 3.13 has stdlib only (`ModuleNotFoundError: No module named 'PIL'`). Git commands succeeded first; `ls` short-circuited on `&&`. | **Zero impact on findings.** Immediately re-run with macOS `sips` + `ls` (exit `0`). |
| **2** | `Measure exact colours and margins of reference artwork` (initial audit) | `1` | Initial BMP header reader unpacked signed height without `abs(h)`, causing `range(h)` to iterate 0 times and raising `IndexError`. | **Zero impact on findings.** Immediately fixed (`h = abs(h_signed)`, `top_down = h_signed < 0`), re-run with exit `0`, and re-verified across all 5 image zones. |
| **3** | `Generate T1 seamless tile and tall scroll visual proofs` (v1 proof) | `1` | A 1-character typo in the temporary `scratch/` script (`for _ in range(H)` instead of `for y in range(H)` in `ink_mask`) read only row `y = 0` (blank top margin), resulting in `0` segmented motifs and `ZeroDivisionError: integer modulo by zero`. | **Zero impact on final proofs.** Typo fixed immediately; both the v1 set and **all six new v2 proofs below** were generated atomically in a single exit-code-0 pass from one authoritative tile buffer. |

---

## 5. Refined T1 Seamless Tile Architecture (v2) & Visual Proof Verification

### 5.1 What Changed in Refined v2 (`1440 × 1440 px` Toroidal Tile)
1. **Tighter `rad=3` Motif Segmentation:** Cleanly separated the `jam jar` (`50×53`) and `iced drink` (`55×82`) into independent motifs, separated the `cheesecake slice`, preserved steam lines / utensil pairs / chopsticks / tomato slice intact, and discarded **only** the 1 clipped right-edge fragment (`x = 958..1023`). Zero motifs were redrawn, scaled, stretched, or invented.
2. **Larger `1440 × 1440 px` Canvas (+56% area over v1 `1152×1152`):**
   - Placed **`124` intact motifs** (`107` dishes/kitchenware + `17` delicately scattered leaves).
   - Large signature dishes (roast chicken, pedestal cake, idli platter, dosa roll, biryani bowl, stockpot) appear **at most twice** across the entire `1440×1440` tile, strictly separated by **`>= 560 px`** toroidally AND penalized against horizontal/vertical column alignment (`|dx| >= 160` and `|dy| >= 160`).
   - Leaves enforce minimum `>= 240 px` leaf-to-leaf separation so they never cluster.
3. **40-Iteration Toroidal Force-Directed Spring Relaxation:** Smoothly equalized breathing room around every motif (`0` overlaps, minimum clearance `13.5 px`) while preserving natural, unaligned scatter — never grid-locked, never bunched, and zero artificial blank holes.
4. **Measured Single-Asset Lossless WebP Size:**
   - `1440×1440` lossless WebP (`cwebp -lossless -z 9`): **`101.1 KB`** (actually smaller than lossy `q72 alpha68` at `103.7 KB`, with **zero** alpha or stroke degradation!).
   - A single cached `1440×1440` lossless WebP serves desktop (`1320 px` logical), tablet (`960 px` logical), and mobile (`760 px` logical, crisp `~1.9×` retina density on `390 pt` phones) in **1 HTTP request**.

### 5.2 Pixel-Level Edge-Continuity Verification & Unavoidable Repetition Explanation
- **Boundary crossings:** `8` motifs wrap cleanly across the horizontal seam (`x = 0 ↔ 1439`) and `5` motifs wrap cleanly across the vertical seam (`y = 0 ↔ 1439`).
- **Programmatic pixel-delta audit across tile edges:**
  - X-seam (`x = 0` vs `x = 1439`): `134` active ink boundary pixels; mean $|\Delta\alpha| = 89.5$.
  - Y-seam (`y = 0` vs `y = 1439`): `163` active ink boundary pixels; mean $|\Delta\alpha| = 101.9$.
  - Interior control line (`x = 719` vs `x = 720`, middle of unbroken motifs): mean $|\Delta\alpha| = 82.3$.
  - *Conclusion:* Seam-edge alpha gradients match natural interior pen-stroke gradients with **zero clipping, zero pixel shifts, and zero discontinuity**.
- **Honest explanation of unavoidable repetition:** Any single repeating CSS `background-image` tile is mathematically periodic with period `(W, H)` (`1320 × 1320 px` on desktop). On a `1440 × 900` desktop monitor, a user sees roughly `1.09` horizontal periods and `0.68` vertical periods at once — so **no vertical repetition occurs inside a single viewport**, and horizontal repetition is largely masked by the centred `1280 px` content column (leaving only narrow side margins). When scrolling `2,400–3,000 px` down a long page, a motif naturally recurs `1,320 px` (~1.5 full viewports) later, which reads as a cohesive continuous wallpaper rather than stacked boxes.

### 5.3 All Six Atomic v2 Visual Proof Artifacts (Isolated in Artifact Directory)
All six PNGs were rendered in a single atomic run from the exact same `1440×1440` tile buffer (zero repo source/asset edits):
1. `t1_v2_1_single_tile.png` — Refined `1440×1440` single toroidal tile (`100%` opacity over `#fdf9f3`).
2. `t1_v2_2_clean_2x2.png` — Clean `2×2` seamless repeat (`1440×1440` view, **no guide lines**).
3. `t1_v2_3_seam_closeup.png` — `1:1` native-pixel close-up of the X-seam (left) and Y-seam (right) with outer-edge tick marks only.
4. `t1_v2_4_visibility_comparison.png` — 3-level side-by-side comparison at **actual desktop scale** (`0.10` | `0.16` | `0.22`).
5. `t1_v2_5_desktop_tall_scroll.png` — Tall desktop scrolling preview (`1440×2400` @ recommended Level 2 `0.16`).
6. `t1_v2_6_mobile_preview.png` — 3-level side-by-side mobile preview at **actual `390 px` mobile width** (`0.06` | `0.10` | `0.14`).

---

## 6. Scrolling & Responsive Visibility Calibration (Three Levels Compared)

### 6.1 Three Calibrated Visibility Levels (Evaluated at Real Desktop, Tablet & Mobile Scales)

| Visibility Level | Desktop (`>=1024px`, `1320px` tile) | Tablet (`640–1023px`, `960px` tile) | Mobile (`<640px`, `760px` tile) | Cooking Studio (`/cook`) | Character & Contrast Summary |
|---|---|---|---|---|---|
| **Level 1 — Subtle** | `0.10` | `0.08` | `0.06` | `0.04` | Whisper-soft; every text token (even un-veiled Muted `#725b4f`) passes WCAG 2.2 AA (`>= 4.72:1`) everywhere, but finer food drawings can feel faint. |
| **Level 2 — Moderately Stronger Editorial *(Recommended)*** | **`0.16`** | **`0.12`** | **`0.10`** | **`0.04`** | **Sweet spot:** Warm, unmistakably recognizable culinary-stationery wallpaper that invites appreciation without competing with cards or reading. Primary (`10.95:1`), Secondary (`6.01:1`), LinkText (`4.98:1`), LinkHover (`6.52:1`) all pass WCAG AA even un-veiled; Muted passes on top half (`4.73:1`), veils (`5.65–5.83:1`), and all opaque cards (`6.32:1`). |
| **Level 3 — Richer Editorial** | `0.22` | `0.16` | `0.14` | `0.04` | Boldest stationery presence; Primary (`9.98:1`), Secondary (`5.48:1`), LinkText (`4.54:1`) still pass un-veiled, and veils/cards remain high-contrast (`>= 5.56:1`), though bare un-veiled Muted (`3.93–4.29:1`) must be strictly avoided on open canvas. |

*Note: All opacities are controlled via a single CSS variable `--cb-bg-pattern-opacity`, making final tuning instantaneous without regenerating the asset.*

---

## 7. Layered Content & Final Elevation Recommendations

### 7.1 Restrained 3-Tier Warm Elevation System
- **Tier 1 (`--shadow-subtle` refined — Mandatory):**
  `0 1px 2px rgba(45, 30, 23, 0.06), 0 6px 16px -4px rgba(45, 30, 23, 0.09)` + subtle top inner highlight `inset 0 1px 0 rgba(255, 255, 255, 0.65)` on `Surface variant="card"` (`RecipeCard`, `MatchRecipeCard`, `ShoppingListCard`, `EmptyState`).
- **Tier 2 (`--shadow-elevated` refined — Mandatory):**
  `0 2px 6px rgba(45, 30, 23, 0.07), 0 14px 30px -6px rgba(45, 30, 23, 0.13)` + `inset 0 1px 0 rgba(255, 255, 255, 0.72)` on `Surface variant="elevated"` (Recipe Details, Cooking Studio, Settings, What Can I Cook? panel, Search sticky sidebar) and `RecipeCard:hover`.
- **Tier 3 Evaluation (`Dialog`, `BottomSheet`, `SidePanel`, & Search Popovers — Decision `BG-D7`):**
  - **Audit finding:** `Dialog.tsx`, `BottomSheet.tsx`, and `SidePanel.tsx` already render over a `48%` dark scrim (`--color-backdrop: rgba(45, 30, 23, 0.48)`) with `shadow-[var(--shadow-elevated)]`. Adding an even heavier Tier 3 shadow on top of the dark scrim would stack shadows unnecessarily.
  - **Recommendation:** Keep `Dialog`, `BottomSheet`, and `SidePanel` on refined `--shadow-elevated` (zero shadow stacking), and apply the dedicated `--shadow-overlay` token (`0 10px 26px -4px rgba(45, 30, 23, 0.15), 0 22px 48px -12px rgba(45, 30, 23, 0.16)`) **only** to un-backdropped floating search popovers (`GlobalSearchBox.tsx` and `IngredientInputPanel.tsx` `role="listbox"` panels) that float directly over Layer 2 cards without a dimmed scrim!
- **Layer 3 Small Controls (Untouched):** `Button`, `IngredientChip`, `Badge`, `FormField`, checkboxes, `.cb-glass-surface` inputs, `.cb-glass-nav` floating mobile nav, and Unit 3 mobile controls keep zero extra shadows.

---

## 8. Verified WCAG 2.2 AA Contrast Calculations & Semantic Link Tokens

### 8.1 Dedicated Semantic Link Tokens (No Hover-Token Reuse!)
To preserve strict separation between default, hover, and interactive button states while guaranteeing WCAG 2.2 AA contrast across all three visibility levels, introduce two properly named semantic tokens in `src/styles/tokens.css`:
- `--color-link-text: #96381a;` *(warm deep terracotta for bare-canvas text links — distinct from `--color-accent-primary: #b84a27` button fill and `--color-accent-primary-hover: #9a3b1d`)*
- `--color-link-text-hover: #7a2c14;` *(distinct darker hover state with `>= 5.95:1` contrast even at Level 3!)*

### 8.2 Verified Composited Contrast Table (`#7a4a2d` Uniform Tile Ink, WCAG 2.2 sRGB Math)

| Region / Background | Opacity | Composited Stroke Hex | Primary `#2d1e17` | Secondary `#5b463b` | Muted `#725b4f` | LinkText `#96381a` | LinkHover `#7a2c14` |
|---|---|---|---|---|---|---|---|
| **Top Canvas `--cb-cream-100` (`#fdf9f3`)** | `0.10` (L1 Desktop) | `#f0e8df` | **13.18:1** | **7.24:1** | **5.19:1** | **6.00:1** | **7.85:1** |
| **Top Canvas `--cb-cream-100` (`#fdf9f3`)** | `0.16` (L2 Desktop) | `#e8ddd3` | **12.00:1** | **6.59:1** | **4.73:1** | **5.46:1** | **7.15:1** |
| **Top Canvas `--cb-cream-100` (`#fdf9f3`)** | `0.22` (L3 Desktop) | `#e0d2c7` | **10.90:1** | **5.99:1** | 4.29:1 *(veil/card)* | **4.96:1** | **6.49:1** |
| **Bottom Canvas `--cb-cream-200` (`#f6ede0`)** | `0.04` (Cooking Studio) | `#f1e6d9` | **13.07:1** | **7.18:1** | **5.15:1** | **5.95:1** | **7.79:1** |
| **Bottom Canvas `--cb-cream-200` (`#f6ede0`)** | `0.06` (L1 Mobile) | `#efe3d5` | **12.70:1** | **6.98:1** | **5.00:1** | **5.78:1** | **7.57:1** |
| **Bottom Canvas `--cb-cream-200` (`#f6ede0`)** | `0.10` (L2 Mobile / L1 Desk) | `#eaddce` | **11.98:1** | **6.58:1** | **4.72:1** | **5.45:1** | **7.14:1** |
| **Bottom Canvas `--cb-cream-200` (`#f6ede0`)** | `0.12` (L2 Tablet) | `#e7d9cb` | **11.63:1** | **6.39:1** | **4.58:1** | **5.29:1** | **6.93:1** |
| **Bottom Canvas `--cb-cream-200` (`#f6ede0`)** | `0.14` (L3 Mobile) | `#e5d6c7` | **11.29:1** | **6.20:1** | 4.45:1 *(veil/card)* | **5.14:1** | **6.72:1** |
| **Bottom Canvas `--cb-cream-200` (`#f6ede0`)** | `0.16` (L2 Desktop / L3 Tab) | `#e2d3c3` | **10.95:1** | **6.01:1** | 4.31:1 *(veil/card)* | **4.98:1** | **6.52:1** |
| **Bottom Canvas `--cb-cream-200` (`#f6ede0`)** | `0.22` (L3 Desktop) | `#dbc9b9` | **9.98:1** | **5.48:1** | 3.93:1 *(veil/card)* | **4.54:1** | **5.95:1** |
| **PageHeader Veil (`0.80` `#fdf9f3`)** | over L2 (`0.16`) | `#f8f1e9` | **14.35:1** | **7.88:1** | **5.65:1** | **6.53:1** | **8.55:1** |
| **PageHeader Veil (`0.80` `#fdf9f3`)** | over L3 (`0.22`) | `#f6efe7` | **14.11:1** | **7.75:1** | **5.56:1** | **6.42:1** | **8.41:1** |
| **Explore Hero Veil (`0.90` `#fdf9f3`)** | over L2 (`0.16`) | `#faf5ee` | **14.81:1** | **8.14:1** | **5.83:1** | **6.74:1** | **8.83:1** |
| **Explore Hero Veil (`0.90` `#fdf9f3`)** | over L3 (`0.22`) | `#faf4ed` | **14.69:1** | **8.07:1** | **5.79:1** | **6.69:1** | **8.75:1** |
| **Opaque Layer 2 `Surface` (`#fffdf9`)** | any level | `#fffdf9` | **16.05:1** | **8.82:1** | **6.32:1** | **7.32:1** | **9.58:1** |

- **Key WCAG 2.2 AA Guarantee under Level 2 (`0.16` desktop / `0.12` tablet / `0.10` mobile):**
  - On **Mobile (`0.10`)** and **Tablet (`0.12`)**: **100% of text tokens** (Primary, Secondary, Muted `4.58–4.72:1`, LinkText `5.29–5.45:1`, LinkHover `6.93–7.14:1`) pass WCAG 2.2 AA everywhere even directly over a bare lower-canvas stroke!
  - On **Desktop (`0.16`)**: Primary (`10.95:1`), Secondary (`6.01:1`), LinkText (`4.98:1`), LinkHover (`6.52:1`) pass even un-veiled; Muted passes on upper canvas (`4.73:1`), veils (`5.65–5.83:1`), and all opaque cards (`6.32:1`). Any bare-canvas muted caption on lower page areas will use `--color-text-secondary` (`6.01:1`) so **zero** text anywhere drops below `4.50:1`!
- **`prefers-contrast: more` & `forced-colors: active`:** Automatically sets `--cb-bg-pattern-opacity: 0; display: none;` on `.cb-culinary-backdrop` and strengthens card borders.
- **`prefers-reduced-motion: reduce`:** Zero parallax, zero background animation, existing reduced-motion hover guards preserved.

---

## 9. Final Implementation Sequence, Exact Files & Rollback

### 9.1 Exact Files (Mandatory vs. Optional)

| File Path | Action | Scope | Purpose |
|---|---|---|---|
| `docs/design-assets/culinary-background-master.jpg` | Create | **Mandatory** | Archival copy of approved reference artwork (outside `public/`). |
| `scripts/recipe-processing/build_background_pattern.py` | Create | **Mandatory** | Deterministic zero-dependency stdlib + `sips` + `cwebp` builder for the refined `1440×1440` v2 toroidal tile. |
| `public/assets/backgrounds/culinary-pattern.webp` | Generate | **Mandatory** | Single cached `1440×1440` lossless WebP (`~101 KB`) serving all viewports cleanly. |
| `src/styles/tokens.css` | Modify | **Mandatory** | Add `--cb-bg-pattern-opacity`, `--cb-bg-pattern-size`, `--color-link-text`, `--color-link-text-hover`, `--shadow-overlay`; refine `--shadow-subtle` & `--shadow-elevated`. |
| `src/styles/globals.css` | Modify | **Mandatory** | Add `.cb-culinary-backdrop` (responsive scale & chosen Level opacity, Cooking Studio `0.04` subdued rule, `prefers-contrast: more` & `forced-colors: active` hide), `.cb-hero-veil`, `.cb-page-header-veil`. |
| `src/app/layouts/RootLayout.tsx` | Modify | **Mandatory** | Add `relative overflow-x-clip` (sticky-safe) to root shell; mount single `<div aria-hidden="true" role="presentation" data-backdrop-tone={isCookingStudio ? 'subdued' : 'default'} className="cb-culinary-backdrop" />`; `<main>` at `relative z-[1]`. |
| `src/components/ui/Surface.tsx` | Modify | **Mandatory** | Add subtle top inner highlight + refined Layer 2 elevation on `card` and `elevated`. |
| `src/features/explore/ExplorePage.tsx` | Modify | **Mandatory** | Apply `.cb-hero-veil` to cardless Explore Hero (preserving Unit 2 expanding search & cardless openness). |
| `src/components/common/PageHeader.tsx` | Modify | **Mandatory** | Apply `.cb-page-header-veil` soft fade behind page headings/descriptions. |
| `src/features/settings/components/SettingsSubpageLayout.tsx` | Modify | **Mandatory** | Use dedicated semantic `--color-link-text` / `--color-link-text-hover` on bare-canvas `"Back to Settings"` link. |
| `src/features/search/components/GlobalSearchBox.tsx`, `src/features/what-can-i-cook/components/IngredientInputPanel.tsx` | Modify | **Optional refinement (`BG-D7`)** | Apply `--shadow-overlay` to un-backdropped floating suggestion popovers (keeping `Dialog`/`BottomSheet`/`SidePanel` untouched on `--shadow-elevated`). |
| `tests/e2e/ux-refinement.spec.ts` *(or `tests/e2e/background-elevation.spec.ts`)* | Modify / Create | **Mandatory** | Automated verification: HTTP 200 WebP load, `aria-hidden`, subdued Cooking Studio attribute, `prefers-contrast: more` hiding, sticky preservation, `320px`–`1440px` zero overflow, and Units 1–3 regression protection. |

### 9.2 Stage-by-Stage Sequence & Acceptance Criteria
1. **Stage 1 — Asset Generation:** Archive master, create `build_background_pattern.py`, emit `public/assets/backgrounds/culinary-pattern.webp`. *Accept:* `~101 KB` lossless WebP, `0` overlaps, `0` clipped motifs, pixel-continuous seams, `public/assets/illustrations/` untouched.
2. **Stage 2 — Tokens, Backdrop CSS & RootLayout:** Update `tokens.css`, `globals.css`, `RootLayout.tsx`. *Accept:* `tokens.test.ts` PASS, backdrop `aria-hidden="true"` + `pointer-events: none`, all sticky headers/sidebars preserved (`overflow-x-clip`), zero horizontal overflow `320px`–`1440px`.
3. **Stage 3 — Elevation, Veils & Link Tokens:** Update `Surface.tsx`, `ExplorePage.tsx`, `PageHeader.tsx`, `SettingsSubpageLayout.tsx` (+ optional `BG-D7` popovers). *Accept:* Clear gentle lift, Explore hero stays cardless & sharp, WCAG 2.2 AA contrast verified, Units 1–3 unchanged.
4. **Stage 4 — Full Verification:** Run `npm run check`, `npm run test:e2e:chromium` (including `accessibility.spec.ts`, `performance.spec.ts`, `ux-refinement.spec.ts`), `git diff --check`, and visual audit across `320`/`360`/`390`/`430`/`768`/`1024`/`1280`/`1440` on all 8 routes.

### 9.3 Rollback Strategy
- **Instant non-destructive disable:** Set `--cb-bg-pattern-opacity: 0` in `tokens.css` (hides pattern immediately while keeping clean surfaces).
- **Full zero-risk rollback:** Clean Git revert to `2f69cc2` (zero schema, dependency, or functional logic changes).
