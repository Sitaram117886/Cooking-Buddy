# 04 — Asset Specifications & Provenance Standards

## 1. Technical Master & Derivative Specifications

| Parameter | Raw Master (Generated) | Production Delivery Target (Planned — Evaluated in `10-technical-integration-plan.md`) |
|---|---|---|
| **Aspect Ratio** | `4:3` landscape (exact match for `RecipeCard` `aspectRatio="4/3"`) | `4:3` landscape (`1:1` center-crop safe for compact cards) |
| **Native Master Resolution** | `1152 × 864 px` (verified across 10/10 Nano Banana pilot outputs) | Candidate derivative sizes: `768 × 576` (2× card / detail hero) and `384 × 288` (compact / 1× thumbnail) |
| **Native Master Format** | Unmodified JPEG as returned by `image-generator` (`~635–720 KB` each) | Evaluate WebP (`q=80–84`) vs AVIF (`q=55–65`) with JPEG fallback during integration |
| **Colour Profile** | Standard sRGB (`8-bit/channel`) | Standard sRGB (strip unnecessary EXIF metadata; retain provenance record in workspace) |
| **Canvas Fill Ratio** | `65–72%` occupied by primary dish + serving vessel, centered | Center-safe square (`864 × 864` center crop) must contain the entire primary dish silhouette |
| **Small-Thumbnail Target** | Must remain recognizable at `80 × 80 px` (compact card / mobile meal-planner / collection collage cell) | Verified during QC via downscaled thumbnail check |

---

## 2. Deterministic Asset ID & File Naming Convention

- **Stable Asset IDs:** `food-001` through `food-100` (zero-padded 3-digit integer, immutable once locked).
- **Filename Format:** `<asset_id>-<kebab-slug>.<ext>` (ASCII lowercase, hyphens only, no spaces, max ~50 characters).
  - Example master in `generated/` or `approved/`: `food-001-yellow-tadka-dal.jpg`
  - Example planned runtime asset: `food-001.webp` (or `food-001-768.webp` / `food-001-384.webp` — final runtime naming locked in Stage 2 of integration).
- **Mapping Stability Rule:** Recipe-to-asset mapping references only the stable `asset_id` (`food-001`..`food-100`), never a mutable file path or descriptive slug, so future image optimizations or re-renders never break recipe links.

---

## 3. Composition & Crop-Safety Geometry

```text
+-------------------------------------------------------+  <- 1152 px (4:3 Standard Card)
|          Blurred natural kitchen background           |
|        +-------------------------------------+        |
|        |  864×864 Center-Safe Square (1:1)   |        |  <- Compact Card & 2×2 Collage Cell
|        |                                     |        |
|        |      [  Hand-Drawn Dish Hero  ]     |        |  <- 65–72% Canvas Fill
|        |      [  Centered + Vessel     ]     |        |
|        +-------------------------------------+        |
|          Soft matte countertop + contact shadow       |
+-------------------------------------------------------+  <- 864 px
```

### Safe-Zone Rules
- **Top margin (~12–16%):** Leaves headroom for the blurred daylight kitchen atmosphere and prevents clipping by `RecipeCard`'s top-right `FavouriteButton` overlay (`top-5 right-5`).
- **Side margins (~12–15% each):** Keeps handles (kadai handles, spoon handles, dosa ends) inside the 1:1 center crop so compact cards (`w-20` / `80 × 80 px`) never slice off critical dish cues.
- **Bottom margin (~10–14%):** Shows a thin slice of natural matte wood/stone countertop and soft grounded drop shadow beneath the dish.

---

## 4. Verified Pilot Reference Assets (`reference/`)

The 10 illustrations from the completed controlled experiment (`CookingBuddy_Image_Experiment_10/ (external local experiment folder)`) have been copied verbatim into `docs/illustration-production/reference/` and checksum-verified. The original experiment directory was **not** modified.

> **Usage Rule:** These 10 pilot files serve as **foreground hand-drawn style references ONLY**. Their flat ivory paper background is superseded by the approved natural heavily blurred kitchen background for all production generations (`food-001` through `food-100`).

| Pilot Reference File | Mapped Production Asset(s) | Dimensions | Size (Bytes) | Verified SHA-256 |
|---|---|---|---:|---|
| `reference/food-001-yellow-tadka-dal.jpg` | `food-001` (Primary Foreground Anchor) | 1152 × 864 | 650,518 | `c62d07c1b45419ea1d0db15bc0dd6e8fc243e4c191e541f0bd22eacadb08ce4e` |
| `reference/food-005-paneer-tomato-gravy.jpg` | `food-002` (Test Prompt #2 Anchor) | 1152 × 864 | 681,812 | `d6846c245e39defe66ab5cb4f92a88c4e3266c0dbdf4b72d64c5a7bcbc19f7c2` |
| `reference/food-010-green-dry-sabzi.jpg` | `food-018`, `food-019` | 1152 × 864 | 719,571 | `9b11f66b25c0f9c99629c0c406f9d2466233632f6e9e534e5a1bfa45148c075b` |
| `reference/food-015-spiced-rice.jpg` | `food-033` | 1152 × 864 | 680,356 | `3374ad88f6bceae60625021d18fe619a11cbed11032ac763f2c6b94c4918c20e` |
| `reference/food-017-dosa.jpg` | `food-039` | 1152 × 864 | 679,257 | `05fde48c8de0c58cce8d3e54168be610f349df79af98355ee174362cd9e46869` |
| `reference/food-019-idli.jpg` | `food-043` | 1152 × 864 | 670,698 | `7f286d72673522976f62b687cc2afdf73af6fa3825d6bb273824098942b5b356` |
| `reference/food-022-paratha.jpg` | `food-048` | 1152 × 864 | 678,928 | `d6a17cf8e23def4e0ccdc3dd406665be22303a6187e0b6502a305404d35cf722` |
| `reference/food-037-italian-pasta.jpg` | `food-074` | 1152 × 864 | 680,952 | `90c29143850c8e437f67c7a95951ba359aeb0dc3053f2c31ce16eaed23e88a70` |
| `reference/food-039-sandwich-wrap.jpg` | `food-079` | 1152 × 864 | 693,697 | `64e04228b2a5eaac36692ea48504af3efc0acd0274274f95e5a1a6762f83e5e1` |
| `reference/food-040-pizza-quiche.jpg` | `food-081` | 1152 × 864 | 720,395 | `975852651ff63190cd0e7c2e507164c0e8002c8c410bff9040d0961f357127a3` |

---

## 5. Provenance & Watermark Record

- **Generation Method:** Built-in Google Antigravity `image-generator` subagent (Nano Banana native multimodal image model) under the Product Owner's Google AI Pro plan.
- **Input Provenance:** 100% original text briefs plus self-generated internal pilot style references in `reference/`. Zero third-party recipe photographs, zero scraped images, zero stock photography.
- **Watermarking:** All Nano Banana outputs carry Google's imperceptible **SynthID** digital watermark (and C2PA metadata where emitted by the model). Never strip or attempt to remove SynthID signals.
- **Directory Hygiene:**
  - `reference/` — Read-only pilot references (10 files).
  - `generated/` — Empty during preparation; holds raw unmodified outputs during active generation.
  - `approved/` — Empty during preparation; holds only QC-passed masters approved by the Product Owner.
