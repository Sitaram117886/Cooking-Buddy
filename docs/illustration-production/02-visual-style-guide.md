# 02 — Visual Style Guide & Unexecuted Background Test Prompts

## 1. Core Creative Direction

**Official Style:** *Warm, hand-drawn editorial cookbook illustration placed naturally inside a real-life, heavily blurred kitchen environment.*

Every Cooking Buddy recipe illustration blends two clearly defined visual planes:

1. **Foreground (The Hero Dish — Hand-Drawn Illustration):** Crisp, appetizing, editorial pen-and-ink and watercolor/gouache food illustration matching the proven brushwork of our approved pilot reference (`reference/food-001-yellow-tadka-dal.jpg`).
2. **Background (The Setting — Natural Real-Life Blurred Kitchen):** Each illustration has its **own freshly generated, natural, real-life kitchen environment** seen through strong shallow depth-of-field optical blur—bright, normal daylight, realistic kitchen materials, zero distracting objects, and completely secondary to the sharp illustrated dish.

> **Critical Aesthetic Balance:** The food MUST remain unmistakably hand-drawn (espresso-brown pen-and-ink outlines + organic gouache/watercolor washes). The kitchen behind it provides warm, believable home-kitchen depth through strong natural blur—**never** turning the dish itself photorealistic and **never** collapsing the background into a plain solid ivory card or abstract gradient.

---

## 2. Foreground Illustration Standards

| Visual Attribute | Approved Specification |
|---|---|
| **Linework** | Delicate espresso-brown (`#2D1E17`) pen-and-ink outlines with subtle organic thickness variation; crisp contours around bowls, plates, and key ingredients. |
| **Colouring Medium** | Soft gouache and watercolor washes with gentle layered translucency, natural matte pigment grain, and lightly imperfect hand-painted brush texture. |
| **Food Realism** | Natural, appetizing, culturally authentic food colours and believable real ingredients (seeds, herbs, grill blisters, curry leaves, steam pores). Never cartoonish, never kawaii, never 3D/CGI, never photorealistic. |
| **Tableware & Presentation** | Everyday authentic home vessels matching the dish: handmade matte stoneware bowls, ceramic plates, hammered copper kadai, banana-leaf-lined terracotta plates, stainless katoris, rustic wooden boards, simple ceramic mugs, and clear everyday glasses. No ornate props, napkins, cluttered cutlery sets, or branded packaging. |
| **Lighting & Shadows** | Gentle, consistent soft natural daylight entering from the **upper-left**, casting a soft, grounded contact shadow beneath and slightly to the lower-right of the serving vessel on the countertop surface. |
| **Composition & Scale** | Landscape **4:3** framing. Dish centered in the composition, filling approximately **65–72% of the canvas area**, leaving balanced breathing margins so both `4:3` standard cards and `1:1` center-cropped compact thumbnails (`~80 × 80 px`) stay unclipped and immediately recognizable. |
| **Camera Angle** | Natural **35–45 degree** three-quarter overhead tabletop angle (lowered slightly toward 35° for tall glasses, stacked sandwiches, and layered cakes; ~40–45° for bowls, flatbreads, and plates). |

---

## 3. Finalised Kitchen Background Direction (Updated from Pilot)

The 10 pilot images in `reference/` used a flat ivory paper backdrop to isolate foreground brushwork. **All production assets (`food-001` through `food-100`) move to the finalised individual kitchen-background direction:**

### Required Background Characteristics (DO)
- **Individual per-image generation:** Generate a fresh, natural kitchen background as part of each illustration. **Never** composite onto a shared/reusable background asset.
- **Natural real-life kitchen setting:** Looks like a bright, normal, lived-in home kitchen countertop and background space photographed with a wide-aperture lens focused tightly on the dish.
- **Natural realistic colours:** Warm natural wood grain, pale stone/quartz/neutral matte countertop surface in the immediate foreground plane, with softly blurred neutral light-wood or cream/off-white/sage-grey cabinets, gentle tiled backsplash hints, and soft natural daylight window glow in the distance.
- **Strong shallow depth-of-field blur:** Heavy, creamy optical bokeh/defocus behind the dish so only soft, vague environmental shapes and tones are visible—creating authentic kitchen atmosphere without drawing attention away from the dish.
- **Bright, soft natural daylight:** Airy, daytime ambient kitchen light consistent across all 100 images so the Cooking Buddy UI stays warm, light, and editorial (aligning with Cooking Buddy's light-mode cream/ivory design tokens).
- **Strong figure-ground separation:** Pale/white dishes (such as Idli, Curd Rice, Coconut Chutney, Appam) must sit on contrasting natural tableware (banana leaf, terracotta plate, muted slate ceramic, or warm oak board) so the dish silhouette pops decisively against the bright blurred kitchen.

### Strictly Prohibited Background Characteristics (DO NOT)
- **No plain ivory, white, or solid-colour backgrounds** (do not copy the flat ivory paper background from the pilot reference files!).
- **No abstract gradients, studio backdrops, or vignette halos** replacing a real kitchen.
- **No dark, dim, moody, or artificially espresso-toned kitchens.**
- **No cinematic, dramatic, spotlight, or heavy golden-hour amber/orange colour grading.**
- **No sharp or clearly identifiable background clutter** (no readable jars, recognizable appliances, hanging racks, knives, faucets, people, hands, or busy scenes).
- **No wild visual discontinuity** between assets (e.g., bright sunlit wood kitchen in one image and cold fluorescent blue steel kitchen in the next).
- **No text, letters, logos, labels, borders, frames, or visible watermarks.**

---

## 4. Using Pilot Reference Images Correctly

When invoking `image-generator` with a pilot file from `docs/illustration-production/reference/`:
- Explicitly instruct the generator to **inherit ONLY the hand-drawn foreground illustration technique** (espresso-brown ink outlines, gouache/watercolor texture, natural food colours, organic hand-painted feel) from the pilot reference.
- Explicitly instruct the generator to **REPLACE the pilot's plain ivory paper background** with the new natural, realistic, heavily blurred daylight home-kitchen background resting on a natural matte wood or neutral stone kitchen countertop.
- Once the two test images (`food-001` and `food-002`) are reviewed and approved by the Product Owner, the approved `food-001` master (with its verified kitchen background) becomes the **primary combined style anchor** for all remaining 98 assets (`food-003` through `food-100`).

---

## 5. Two Revised Test Prompts (UNEXECUTED — Awaiting Product Owner Approval)

> **STOP GATE:** These two prompts are prepared for inspection and approval ONLY. **Do NOT execute them or generate any images until the Product Owner gives explicit authorization.**

### Test Prompt 1 — `food-001`: Yellow Tadka Dal

```text
ASSET: food-001 — Yellow Tadka Dal (Background & Style Integration Test #1)

FOREGROUND STYLE REFERENCE (FOR HAND-DRAWN FOOD STYLE ONLY — DO NOT KEEP ITS PLAIN IVORY BACKGROUND):
Use `docs/illustration-production/reference/food-001-yellow-tadka-dal.jpg` as the foreground illustration reference for delicate espresso-brown (#2D1E17) pen-and-ink outlines, soft gouache and watercolor washes, slightly imperfect organic brush texture, and warm editorial cookbook character. DO NOT replicate its flat plain ivory paper background.

DISH & INGREDIENTS:
Authentic Indian Yellow Tadka Dal (creamy golden-turmeric cooked toor/moong lentils with visible soft lentil texture) topped with a glossy warm ghee tadka featuring tiny dark mustard seeds, cumin seeds, two curved whole dried red Kashmiri chillies, crisp green curry leaves, and scattered fresh chopped coriander leaves.

VESSEL & PRESENTATION:
Served in a simple handmade matte cream-terracotta stoneware bowl with a small antique brass spoon resting naturally along the right side of the bowl. No extra side bowls, napkins, or clutter.

COMPOSITION & CAMERA ANGLE:
Landscape 4:3 aspect ratio. Natural 40-degree three-quarter overhead tabletop angle. The bowl of dal is centered and fills approximately 65–72% of the frame, with clean breathing room around all edges so it remains sharp and recognizable even at 80×80 pixel thumbnail size.

KITCHEN BACKGROUND (CRITICAL NEW DIRECTION):
The illustrated bowl sits naturally on a light, matte warm-oak wooden kitchen countertop. Behind and around it is a freshly generated, real-life everyday home kitchen seen through very strong, natural shallow depth-of-field blur—soft out-of-focus neutral cream/wood kitchen cabinetry, a faint hint of pale backsplash tile, and soft daytime window light diffused in the distance. Only vague, softly blurred environmental shapes are visible—no identifiable appliances, jars, utensils, or clutter.

LIGHTING & COLOUR BALANCE:
Bright, soft, natural ambient daytime kitchen light coming gently from the upper-left, casting a soft grounded contact shadow beneath the bowl to the lower-right. True-to-life natural kitchen colours and warm appetizing golden-yellow dal tones. Balanced foreground/background separation so the hand-drawn dal illustration stays razor-sharp, vibrant, and visually dominant while the blurred kitchen remains calm and secondary.

NEGATIVE INSTRUCTIONS:
No plain ivory or solid-colour background. No abstract gradient backdrop. No dark, dim, moody, or artificially espresso-toned kitchen. No cinematic spotlighting or heavy orange/amber colour grading. Do NOT render the food photorealistically or in 3D CGI; keep the food unmistakably hand-drawn ink-and-watercolor. No cartoon/kawaii styling. No sharp background objects, people, hands, text, labels, logos, frames, or visible watermarks.
```

---

### Test Prompt 2 — `food-002`: Paneer in Rich Tomato-Orange Gravy

```text
ASSET: food-002 — Paneer in Rich Tomato-Orange Gravy (Background & Style Integration Test #2)

FOREGROUND STYLE REFERENCE (FOR HAND-DRAWN FOOD STYLE ONLY — DO NOT KEEP ITS PLAIN IVORY BACKGROUND):
Use `docs/illustration-production/reference/food-005-paneer-tomato-gravy.jpg` (and match the hand-drawn linework weight of `docs/illustration-production/reference/food-001-yellow-tadka-dal.jpg`) strictly as the foreground illustration reference for delicate espresso-brown (#2D1E17) pen-and-ink outlines, soft gouache and watercolor washes, slightly imperfect organic hand-painted texture, and editorial cookbook warmth. DO NOT replicate the pilot's flat plain ivory paper background.

DISH & INGREDIENTS:
Classic Indian Paneer in Rich Tomato-Orange Gravy (Paneer Makhani / Paneer Butter Masala): velvety, deeply spiced terracotta-orange tomato-butter gravy generously filled with lightly golden-seared ivory-white paneer cubes peeking above the sauce, finished with a delicate hand-painted swirl of pale cream, flecks of crushed dried kasuri methi, and two small sprigs of fresh green coriander on top.

VESSEL & PRESENTATION:
Served in a shallow hammered copper-and-steel Indian serving kadai with two curved brass side handles. Minimal, clean plating with no competing table props, napkins, or side bowls.

COMPOSITION & CAMERA ANGLE:
Landscape 4:3 aspect ratio. Natural 40-degree three-quarter overhead tabletop angle matching Test Prompt 1 (`food-001`). The copper kadai is centered and fills approximately 65–72% of the frame so the silhouette and ivory paneer cubes stay unmistakably clear even at 80×80 pixel thumbnail size.

KITCHEN BACKGROUND (CRITICAL NEW DIRECTION):
The illustrated copper kadai rests naturally on a neutral light-stone / warm matte quartz home-kitchen countertop. Behind it extends an independently generated, normal real-life kitchen environment softened by strong natural shallow depth-of-field optical blur—vague, softly defocused hints of warm natural wood shelving, light neutral kitchen cabinets, and gentle ambient daylight near an out-of-focus kitchen window. No identifiable background objects, utensils, jars, or busy clutter.

LIGHTING & COLOUR BALANCE:
Soft, even, natural ambient daytime kitchen light entering gently from the upper-left, producing a soft natural contact shadow beneath the kadai to the lower-right. Realistic, airy daylight kitchen colours that keep the rich terracotta gravy, bright cream swirl, and white paneer cubes vivid and dominant without muddying contrast. Must harmonize seamlessly side-by-side with Test Prompt 1 (`food-001`) while featuring its own naturally distinct kitchen backdrop.

NEGATIVE INSTRUCTIONS:
No plain ivory or solid-colour background. No reusable/identical background clone. No abstract gradient backdrop. No dark, dim, or cinematic kitchen lighting. No heavy amber/orange wash over the background. Do NOT turn the food or kadai into a photograph or 3D render; keep the dish and vessel clearly hand-drawn pen-and-ink and watercolor/gouache. No cartoon/kawaii styling. No sharp background clutter, people, hands, text, labels, logos, frames, or visible watermarks.
```

---

## 6. Test Evaluation Criteria (Before Bulk Generation)

Both unexecuted test prompts specifically test five critical hypotheses once authorized:
1. **Style Boundary Integrity:** Does Nano Banana keep the food clearly *hand-drawn* (pen-and-ink + gouache) when placed inside a *realistically blurred* kitchen, without accidentally turning the dish photorealistic?
2. **Blur & Clutter Restraint:** Is the kitchen background strongly defocused into calm environmental shapes rather than busy recognizable utensils?
3. **Daylight & Light-Mode Harmony:** Is the kitchen naturally bright and airy (no dark/moody/cinematic cast) so it sits cleanly inside Cooking Buddy's cream/ivory cards (`#fdf9f3` / `#fffdf9`)?
4. **Cross-Asset Consistency Without Cloning:** Do `food-001` and `food-002` clearly feel like pages from the same cookbook while each having its own natural kitchen setting?
5. **Thumbnail Survival (`80 × 80 px`):** When scaled down to compact-card size, does the blurred kitchen stay unobtrusive while the dal bowl and paneer kadai read instantaneously?
