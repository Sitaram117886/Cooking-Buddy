# Cooking Buddy — UX Refinement | Unit 1 Audit Report

**Status:** Unit 1 — Read-Only Audit & Planning (No application code, styles, assets, tests, or Blueprint modified)
**Repository Baseline:** Branch `develop` @ `85afc562e3efea2fd6c166e8f269547affe69f76` (`feat(illustrations): add recipe illustration batch 03`)
**Protected `main` Branch:** `f49ba0adbb99341b55e1919d59902d61c41603d8` (untouched)
**Working Tree Before Unit 1 Docs:** Clean (`0` staged, `0` modified, `0` untracked)
**Authoritative Source:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`

---

## 1. Repository & Design System Baseline

### 1.1 Responsive Breakpoints & Styling Conventions
Audited in `src/constants/app.ts`, `src/styles/tokens.css`, and `src/styles/globals.css`:
- **Breakpoints (Blueprint §4.1):**
  - Mobile: `< 640px` (`max-width: 639px`; Tailwind default classes)
  - Tablet: `640px – 1023px` (`sm:`, `md:`)
  - Laptop: `1024px – 1439px` (`lg:`)
  - Desktop: `>= 1440px` (`desktop:` / `xl:`)
  - Shared content max-width: `1280px` (`--content-max-width: 80rem`)
- **Approved V1.0 Colour Palette (Decision D08 — Locked):**
  - Canvas & Surfaces: `--cb-ivory-50` (`#fffdf9`), `--cb-cream-100` (`#fdf9f3`), `--cb-cream-200` (`#f6ede0`), `--cb-beige-100` (`#fcf7f0`), `--cb-beige-200` (`#f2e6d5`)
  - Accents: Terracotta (`--cb-terracotta-500: #b84a27`, `--cb-terracotta-600: #9a3b1d`, `--cb-terracotta-100: #faeae4`), Sage (`--cb-sage-600: #3b6b49`), Gold highlight (`--cb-gold-100: #fcf2d9`, `--cb-gold-200: #f4e1b2`, `--cb-gold-600: #8a5a10`)
  - Typography: Deep brown (`--cb-brown-900: #2d1e17`, `--cb-brown-700: #5b463b`, `--cb-brown-600: #725b4f`), `Playfair Display` headings + `Inter` body (`Noto Sans Devanagari` fallback)
  - Cooking Studio Timer Tokens: `--cb-timer-expired-blue: #0ea5e9`, `--cb-timer-expired-blue-bright: #38bdf8`, `--cb-timer-expired-bg: #f0f9ff`, `--cb-timer-expired-text: #0369a1`, `--cb-danger-600: #b42318`
- **Motion & Accessibility Conventions (`src/styles/globals.css`):**
  - `--motion-fast: 150ms`, `--motion-normal: 240ms`, `--motion-ease-organic: cubic-bezier(0.22, 1, 0.36, 1)`
  - Global `@media (prefers-reduced-motion: reduce)` rule clamps all animation/transition durations to `0.01ms` and resets `scroll-behavior: auto`.
  - All routes pass `axe-core` WCAG 2.2 AA (`tests/e2e/accessibility.spec.ts`), `320px` reflow (WCAG 1.4.10), and `200%` text scaling (WCAG 1.4.4).

---

## 2. Branding & Official Product Tagline Audit

**Officially Approved Tagline:** `"A Buddy to Help. A Chef to Discover."`

### Complete Codebase & Blueprint Tagline Inventory

| Location | Line(s) | Current Exact Text | Status / Conflict |
|---|---|---|---|
| `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` | Cover `[2]` & §1.1 `[61]` | `“Your friendly companion in the kitchen.”` | **CONFLICT** — Older tagline; requires controlled Blueprint amendment |
| `src/constants/app.ts` | L2 | `export const APP_TAGLINE = 'Your friendly companion in the kitchen.' as const;` | **CONFLICT** — Central constant used by app components |
| `index.html` | L8 | `content="Cooking Buddy — Your friendly companion in the kitchen. Discover recipes, use available ingredients, and cook with practical step-by-step guidance."` | **CONFLICT** — Outdated meta description |
| `README.md` | L3 | `**Your friendly companion in the kitchen.**` | **CONFLICT** — Outdated repository overview tagline |
| `src/app/layouts/RootLayout.tsx` | L48–50 | `<span className="hidden text-xs text-[var(--color-text-muted)] xl:inline">{APP_TAGLINE}</span>` | Consumes `APP_TAGLINE` — **Design note:** on `>=1280px` homepage, displaying the tagline in both the sticky header and directly under the hero `"Cooking Buddy"` heading duplicates it |
| `src/features/explore/ExplorePage.tsx` | L86, L92 | L86 eyebrow: `Indian-first kitchen companion`; L92 body: `{APP_TAGLINE} Search across 2,594 curated recipes...` | Consumes `APP_TAGLINE` inline inside a paragraph, plus informal `"Indian-first kitchen companion"` eyebrow |
| `src/features/settings/AboutAppPage.tsx` | L22 | `<SettingsSubpageLayout title={\`About ${APP_NAME}\`} description={APP_TAGLINE}>` | Consumes `APP_TAGLINE` cleanly as About App subtitle |

**Zero other tagline occurrences** exist in `src/`, `public/`, or `tests/`.

---

## 3. Requirement-by-Requirement Current Implementation Audit (A–I)

### Requirement A — Homepage Search Section Redesign
- **Route:** `/` (`ExplorePage`)
- **Source Files:**
  - `src/features/explore/ExplorePage.tsx` (L80–134)
  - `src/features/search/components/GlobalSearchBox.tsx` (L1–347)
  - `src/components/ui/SearchInput.tsx` (L1–138)
- **Existing Behaviour:**
  - Wrapped in `<Surface variant="hero" padding="lg" radius="xl" className="space-y-5">` (golden gradient hero box with border/shadow).
  - Left-aligned layout containing: eyebrow `"Indian-first kitchen companion"`, `<h1 id="explore-hero-heading">Cooking Buddy</h1>`, descriptive paragraph starting with `{APP_TAGLINE}`, `<div className="max-w-2xl"><GlobalSearchBox ... /></div>`, and left-aligned action buttons (`What Can I Cook?`, `Browse all recipes`).
  - `GlobalSearchBox` wraps `SearchInput` (`variant="global"`, pill shape) with live grouped suggestions (`Recipes`, `Ingredients`, `Cuisines`), keyboard navigation (`ArrowDown`, `ArrowUp`, `Enter`, first `Escape` closes popover without clearing text), and `onMouseDown={(e) => e.preventDefault()}` on suggestion buttons so clicking a suggestion does not prematurely blur the input.
  - `SearchInput` currently exposes `onFocus` but **does not expose `onBlur`**.
- **Existing Test Coverage:**
  - `src/features/explore/ExplorePage.test.tsx`: asserts heading order `['Cooking Buddy', "Today's Meal Plan", 'Browse by Cuisine', 'Featured Collections', 'Quick & Easy Recipes']`.
  - `src/components/navigation/Navigation.test.tsx`, `tests/e2e/smoke.spec.ts`, `tests/e2e/cookbook.spec.ts`, `tests/e2e/meal-planner.spec.ts`: assert `getByRole('heading', { name: 'Cooking Buddy' })`.
  - `tests/e2e/accessibility.spec.ts`: asserts `document.querySelectorAll('h1').length >= 1` on `/` across desktop and mobile.
  - **Critical A11y Finding:** Visually hiding `<h1>Cooking Buddy</h1>` on mobile MUST use `sr-only sm:not-sr-only` (rather than `hidden sm:block`) so screen readers and WCAG 2.2 AA `h1` landmark checks remain valid on mobile viewports.
- **Dependencies:** Directly intersects with **Official Tagline** and **Requirement I** (glassmorphism search bar).

---

### Requirement B — Remove Unnecessary Explanatory Text
Exact verbatim occurrences located across the entire repository:

1. **Today's Meal Plan (`src/features/explore/components/TodaysMealPlanSection.tsx:125`):**
   ```tsx
   description={`${todayLabel}, ${todayDisplayDate} · Read-only snapshot from your weekly Meal Planner`}
   ```
   - Rendered via `PageSection` (`src/components/common/PageSection.tsx`). Note: `${todayLabel}, ${todayDisplayDate}` (e.g., `Monday, Dec 21`) is part of the same template string.
2. **Featured Collections (`src/features/explore/ExplorePage.tsx:225`):**
   ```tsx
   description="Curated collections built directly from verified catalogue cuisines, courses, and cooking times."
   ```
   - Rendered via `PageSection`; `description` prop is optional, so removing it cleanly eliminates the subtitle with zero layout breakage.
3. **My Cookbook Collections (`src/features/cookbook/components/CollectionsSection.tsx:88–91`):**
   ```tsx
   <p className="text-sm text-[var(--color-text-secondary)]">
     Group recipes for weeknight meals, festivals, or meal prep. Covers automatically build a
     2×2 collage or display your own local cover image.
   </p>
   ```
   - **Global audit of My Cookbook (`src/features/cookbook/`):** Confirmed this is the **sole** occurrence of `"Covers automatically build a 2×2 collage..."` across My Cookbook.
   - **Unrelated text confirmed excluded from removal:** `src/features/settings/DataManagementPage.tsx` (L236–237, L313, L524) contains factual JSON backup exclusion warnings explaining that custom cover Blobs are excluded from backups; `src/features/cookbook/CollectionDetailPage.tsx:150` displays the status badge `"Auto 2×2 Collage"`. Neither is the targeted explanatory text.
- **Existing Test Coverage:** No unit or E2E test asserts any of the three removed explanatory strings.

---

### Requirement C — Ingredients Page: Mobile-Only Category Behaviour
- **Route:** `/what-can-i-cook` (`WhatCanICookPage`)
- **Source Files:**
  - `src/features/what-can-i-cook/WhatCanICookPage.tsx` (L157–165)
  - `src/features/what-can-i-cook/components/CategoryBrowser.tsx` (L1–169)
- **Existing Behaviour:**
  - `CategoryBrowser` manages `const [isExpanded, setIsExpanded] = useState(true);` (L24) unconditionally on all viewports.
  - Includes a toggle button `"Hide categories"` / `"Show categories"` with `aria-expanded={isExpanded}` (L72–84) and full WAI-ARIA `tablist`/`tabpanel` roving keyboard navigation (`ArrowLeft`, `ArrowRight`, `Home`, `End`).
  - Once expanded, clicking ingredient chips toggles selection without collapsing the panel (satisfying Blueprint §5.3: *"Browse categories stay open while selections are preserved"*).
- **Existing Test Coverage:**
  - `src/features/what-can-i-cook/WhatCanICookPage.test.tsx` (jsdom — `window.matchMedia` is undefined in `tests/setup.ts`): immediately queries `screen.getByRole('tab', { name: /Fruits/i })`.
  - `tests/e2e/what-can-i-cook.spec.ts`: desktop (`1440×900`) clicks `Fruits` tab directly; mobile (`390×844`) test does not require categories to be pre-expanded.
- **Technical Compatibility:** Initializing `isExpanded` via `!(typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(max-width: 639px)').matches)` collapses categories by default on `<640px` mobile while keeping `>=640px` desktop/tablet AND existing Vitest jsdom suites expanded by default.

---

### Requirement D — Meal Planner: Mobile-Only Selected-Day Positioning
- **Route:** `/meal-planner` (`MealPlannerPage`)
- **Source Files:**
  - `src/features/meal-planner/MealPlannerPage.tsx` (L29–37, L144–149)
  - `src/features/meal-planner/components/WeekdayTabs.tsx` (L1–109)
  - `src/services/meal-planner/weekdays.ts` (weekday order & device-local date calculation)
- **Existing Behaviour:**
  - `MealPlannerPage` initializes `selectedDay` to `getCurrentLocalWeekday(weekReferenceDate)`.
  - `WeekdayTabs` renders a horizontal scroll container on mobile:
    `className="flex gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-7 sm:overflow-visible sm:pb-0"` (L47).
  - Each tab has `min-w-[5.25rem]` (`84px`) × 7 tabs + 6 gaps (`8px`) = `~636px` total width. On a `390px` mobile viewport (`358px` container width), Monday–Thursday are visible initially while Friday–Sunday sit clipped off the right edge.
  - **`buttonRefs` already exist** (L22) for every weekday button, but there is **no `useEffect` scrolling the selected tab into view** on mount or day selection.
- **Existing Test Coverage:**
  - `src/features/meal-planner/MealPlannerPage.test.tsx`: verifies 7 tabs, `aria-selected`, Today badge, local dates, and tab switching.
  - `tests/e2e/meal-planner.spec.ts`: verifies 7 tabs on desktop and zero horizontal page overflow on tablet (`768×1024`) and mobile (`390×844`).
- **Blueprint Relationship:** Blueprint §5.6 explicitly locks *"Fixed Monday–Sunday"* and *"mobile day selector scrolls horizontally"*. Programmatic horizontal scrolling of the `tablist` container preserves fixed Mon–Sun order and keyboard `Home`/`End` semantics while bringing the selected day (e.g., Friday) immediately into view.

---

### Requirement E — Cooking Studio: Mobile Navigation Alternative
- **Route:** `/recipes/:recipeId/cook` (`CookingStudioPage`)
- **Source Files:**
  - `src/app/layouts/RootLayout.tsx` (L24–81)
  - `src/components/navigation/ProfileSettingsButton.tsx` (L1–33)
  - `src/components/navigation/ActiveCookingSessionBar.tsx` (L1–78)
  - `src/features/cooking-studio/CookingStudioPage.tsx`
- **Existing Behaviour:**
  - `RootLayout` checks `const isCookingStudio = Boolean(useMatch(ROUTES.COOKING_STUDIO));` (L25).
  - When `isCookingStudio` is true, `MobileBottomNav` and `ActiveCookingSessionBar` are intentionally omitted (`{!isCookingStudio && (...)}`, L71–78) to maximize cooking workspace area on mobile.
  - The sticky app `<header>` (L39–61) renders:
    - Left (`order-1`): `<Link to={ROUTES.EXPLORE}>Cooking Buddy</Link>`
    - Middle (`hidden sm:block`): `<DesktopTopNav />`
    - Right (`order-2 lg:order-3`): `<ProfileSettingsButton />`
  - On mobile Cooking Studio, users have no explicit Home button beside the Profile icon.
  - Navigating away from `/recipes/:recipeId/cook` via a standard `<Link to={ROUTES.EXPLORE}>` unmounts `CookingStudioPage` while leaving the active session persisted in IndexedDB, immediately activating `ActiveCookingSessionBar` ("COOKING IN PROGRESS — Resume") on `/` so users can return to their exact cooking state at any time.
- **Existing Test Coverage:**
  - `src/components/navigation/Navigation.test.tsx:35` asserts `expect(screen.queryByRole('link', { name: /^Home$/i })).not.toBeInTheDocument();` on `/` (outside Cooking Studio).
  - `tests/e2e/shell.spec.ts:28` asserts `desktopNav.getByRole('link', { name: /^Home$/i })` count is `0`.
  - Rendering the new Home icon button **strictly conditionally** (`isCookingStudio` AND `sm:hidden`) beside `ProfileSettingsButton` inside the header utility cluster keeps `/` and all desktop/tablet navigation 100% compliant with existing tests and Blueprint §3.

---

### Requirement F — Cooking Studio: Floating Mobile Timer Indicator
- **Route:** `/recipes/:recipeId/cook` (`CookingStudioPage`)
- **Source Files:**
  - `src/features/cooking-studio/CookingStudioPage.tsx` (L92–103, L345–400)
  - `src/features/cooking-studio/components/ActiveTimersPanel.tsx` (L1–245)
  - `src/features/cooking-studio/components/TimerAlertStack.tsx` (L1–160)
  - `src/services/cooking/timerEngine.ts` (L468–534: `getVisibleTimersSorted`, `formatTimerDuration`)
  - `src/hooks/useCookingSession.ts` (timer tick, pause, resume, snooze, dismiss, audio, persistence)
  - `src/styles/tokens.css` & `src/styles/globals.css`
- **Existing Behaviour:**
  - Workspace grid (`CookingStudioPage.tsx:351`): `grid-cols-1 lg:grid-cols-[56px_minmax(0,2fr)_minmax(260px,1fr)]`.
  - On `<1024px` (including mobile `<640px`), `ActiveTimersPanel` renders as the 3rd grid item **below** `InstructionLadder` and `InstructionWorkspace`, pushing timers far below the fold on mobile.
  - `CookingStudioPage` already computes `visibleTimers = getVisibleTimersSorted(studio.timerEngineState.timers)` (L92–95), which deterministically sorts:
    1. `Expired` timers first (by `lastSavedAt`, `timerId`)
    2. `Running` timers next (shortest `remainingSeconds` first)
    3. `Paused` / `Idle` timers last
    (`Dismissed` timers are automatically excluded).
  - Each `TimerStateRecord` already includes `timerId`, `taskId`, `label`, `totalDurationSeconds`, `remainingSeconds`, `status` (`Idle | Running | Paused | Expired | Dismissed`), `snoozeCount`.
  - Progress ratio for the circular SVG ring can be derived purely presentationally as `remainingSeconds / Math.max(1, totalDurationSeconds)` (clamped `0..1`) with zero mutation to `timerEngine.ts` or `useCookingSession.ts`.
- **Existing Test Coverage:**
  - `src/services/cooking/timerEngine.test.ts`, `src/features/cooking-studio/CookingStudioPage.test.tsx`, `tests/e2e/cooking-studio.spec.ts` (includes 5-viewport checks including `390×844` and `active-timers-panel` assertions).
- **Important Edge Cases Identified:**
  1. **Zero timers / all dismissed:** Floating indicator must not render (`visibleTimers.length === 0`).
  2. **Multiple concurrent timers:** Needs deterministic display selection (highest-priority timer from `getVisibleTimersSorted`) + subtle count badge (e.g., `+2`) when `visibleTimers.length > 1`.
  3. **Simultaneous running + completed timers:** Completed (`Expired`) timer takes priority so the red-and-white pulsing alert state is immediately visible; dismissing it automatically transitions the indicator to the next running/paused timer or hides it if none remain.
  4. **Paused timer / Paused session:** Timer remains visible in `ActiveTimersPanel`; indicator should display remaining time with static ring (non-pulsing) rather than disappearing.
  5. **Snoozed timer:** `snoozeTimer` transitions status back to `Running` with `remainingSeconds = snoozeDurationSeconds`; ring should smoothly revert to blue active state (note: `totalDurationSeconds` stays original duration while `remainingSeconds` may be `<= totalDurationSeconds`, so clamping ratio to `[0, 1]` guarantees valid ring geometry).
  6. **Cooking Studio non-ready phases:** Must render ONLY during `studio.phase === 'ready'` (never on Preparation screen, Completed view, or Error screens).
  7. **Header sticky offset when scrolling:** Tapping the floating indicator should scroll `[data-testid="active-timers-panel"]` into view with `scroll-margin-top` accounting for the sticky app header (`~72px`) so the panel heading isn't hidden under the header.
  8. **Reduced motion (`prefers-reduced-motion: reduce`):** Completed state must replace blinking animation with a clear static red-and-white border/ring glow.

---

### Requirement G — Mobile Bottom Navigation: Glassmorphism & Active-Item Expansion
- **Component:** `src/components/navigation/MobileBottomNav.tsx` (L1–50), hosted by `src/app/layouts/RootLayout.tsx` (L71–78)
- **Supporting Files:** `src/components/navigation/navMeta.ts`, `src/constants/routes.ts`, `src/components/navigation/ActiveCookingSessionBar.tsx`, `src/styles/tokens.css`
- **Existing Behaviour:**
  - Fixed `<640px` (`sm:hidden`) bottom bar with `border-t`, `bg-[var(--color-surface-elevated)]/95`, `backdrop-blur-sm`, `cb-safe-bottom`.
  - Equal 5-column CSS grid (`grid-cols-5`) showing icon + stacked `mobileLabel` (`Explore`, `Cook`, `Planner`, `Cookbook`, `List`) for ALL 5 destinations at all times.
  - Active destination gets terracotta soft tint (`bg-[var(--color-accent-primary-soft)] text-[var(--color-accent-primary-hover)]`) and `aria-current="page"`.
  - **Interaction with `ActiveCookingSessionBar`:** `RootLayout.tsx:72-77` stacks `ActiveCookingSessionBar` directly above `MobileBottomNav` inside a shared fixed bottom flex container (`z-[var(--z-nav)]`), and reserves bottom clearance on `<main>` via `--mobile-nav-height` (`4.5rem` / `72px`) and `--active-cooking-bar-height` (`4rem` / `64px`).
- **Existing Test Coverage:**
  - `src/components/navigation/Navigation.test.tsx`: asserts 5 links, `aria-current="page"`, `aria-label="Explore"`.
  - `tests/e2e/shell.spec.ts` (L64–122): asserts on `390×844` that all 5 mobile links exist, each has `boundingBox.width >= 44` AND `boundingBox.height >= 44`, and `mobileNav.getByRole('link', { name: 'Meal Planner' })` / `'Shopping List'` work cleanly.
  - `tests/e2e/accessibility.spec.ts`: runs `axe-core` WCAG 2.2 AA contrast & 320px reflow checks on mobile.
- **Technical Constraint:** With 5 items in `320px` (WCAG 1.4.10 reflow width), 4 inactive icon-only items (`~48px` each = `192px`) + 1 expanded active item (`~108–116px`) + padding/gaps fit comfortably inside `320px` while keeping every single link `>= 44×44px`!

---

### Requirement H — Recipe Search Results: Mobile-Only Compact Card Layout
- **Routes & Consumers:**
  1. Direct Recipe Search (`/search`): `src/features/search/SearchPage.tsx` (L331 loading skeletons, L381 results grid) → renders `RecipeCard` (`src/components/recipe/RecipeCard.tsx`).
  2. Ingredient-Based Discovery (`/what-can-i-cook`): `src/features/what-can-i-cook/WhatCanICookPage.tsx` (L113 skeletons) → `src/features/what-can-i-cook/components/MatchResultGroup.tsx` (L110 results grid) → `src/features/what-can-i-cook/components/MatchRecipeCard.tsx` (L43–170) → wraps `RecipeCard` + separate `Match details panel`.
- **Shared Component Consumers Audit (Side-Effect Check):**
  - `RecipeCard` is also rendered on:
    - `src/features/explore/ExplorePage.tsx:351` (Quick & Easy Recipes section — NOT search results; must NOT be altered unless approved)
    - `src/features/cookbook/components/FavouritesSection.tsx` & `CollectionDetailPage.tsx` (uses `variant="compact"` list rows — must remain untouched)
  - Therefore, the mobile compact grid layout MUST be opt-in (e.g., a dedicated responsive prop like `mobileLayout="compact-grid"` or a dedicated mobile card presentation inside `RecipeCard` / `MatchRecipeCard` enabled ONLY on `SearchPage` and `MatchResultGroup`), leaving `ExplorePage`, `My Cookbook`, and ALL desktop (`>=640px`) cards completely untouched!
- **Existing Behaviour & Heights:**
  - `SearchPage.tsx:381`: `grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3`. On `390×844`, each `RecipeCard` has a full-width 4:3 image (`~255px` tall) + text body (`~125px`) = `~380px` tall (~1.5–2 cards visible at once).
  - `MatchResultGroup.tsx:110`: `grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3`. Each `MatchRecipeCard` renders a full `RecipeCard` (`~380px`) PLUS the Match details panel below (`~100–130px`) = `~500px` tall (~1 card visible at once).
- **Available Verified Recipe Fields (No Invented Fields):**
  - `SearchPage` (`CatalogueRecipeSummary`): `recipeId`, `name`, `cuisineDisplay`, `totalTimeMins`, `difficulty` (`Easy | Medium | Hard`), `courseDisplay` (if `!isDietLikeCourse`), `placeholderKey`, `allergyIndicator` (`conflict | incomplete | none`), `allergyLabel`, `isFavourite`.
  - `WhatCanICookPage` (`RecipeMatchResult`): all of the above PLUS `availableEssentialCount`, `substitutedEssentialCount`, `partialEssentialCount`, `missingEssentialCount`, `totalEssentialCount`, `classificationReason`, `hasQuantityUncertainty`, `unverifiableEssentialCount`, `dislikes`, `essentialIngredients`, `optionalIngredients`.
- **Viewport Math for 2 Columns × 3 Rows (6 Cards Visible):**
  - Standard mobile `390×844` (minus `~64px` sticky header & `~72px` bottom nav = `~708px` content viewport; after compact top search/sort controls, `~460–520px` initial results area):
  - Container width at `390px` with `px-4` (`32px`) = `358px`. Two columns with `gap-2.5` (`10px`) = `174px` per card.
  - Card height target `~128–138px` × 3 rows + `20px` vertical gaps = `~404–434px` → **all 6 cards comfortably visible simultaneously**!
  - Four-part card layout inside `174px` width:
    - Top row: `56×56px` square thumbnail (top-left, `RecipeIllustration aspectRatio="square"`) + 2-line clamped recipe title (`13px` semibold, `line-clamp-2`, top-right)
    - Bottom row: Compact verified detail left (e.g., `25 min` on Search; `4/5 ready` on What Can I Cook) + Compact verified detail right (e.g., `Easy` difficulty badge on Search; `25 min` on What Can I Cook) + compact allergy/favourite affordance.
- **Existing Test Coverage Impacted:**
  - `tests/e2e/discovery.spec.ts:144–157` explicitly tests on `390×844` mobile Search:
    - `mobileCard.locator('button[aria-pressed]')` (Favourite toggle exists & stays isolated from card link!)
    - `mobileCard.locator('svg').first().boundingBox()` (tapping card image opens `/recipes/:recipeId`; note: if card renders a WebP `<img>` vs fallback `<svg>`, existing test selects first `<svg>` — wait: currently `FavouriteButton` has an `<svg>` heart and `Clock` has an `<svg>`, so tapping the image container must keep working cleanly!).
  - `tests/e2e/what-can-i-cook.spec.ts` (mobile `390×844`) & `tests/e2e/accessibility.spec.ts` (`320px` reflow + `axe-core` contrast on `360×800`).

---

### Requirement I — Global Search-Bar Glassmorphism
Complete repository audit of EVERY `<input>` and `SearchInput` instance in `src/`:

| # | Component / Page | File & Line | Implementation | Should Receive Glassmorphism? |
|---|---|---|---|---|
| 1 | Homepage Hero Search | `src/features/explore/ExplorePage.tsx:101` → `GlobalSearchBox.tsx:154` | Shared `<SearchInput variant="global" />` | **YES** (Explicitly listed) |
| 2 | Search Recipes Page Search | `src/features/search/SearchPage.tsx:192` → `GlobalSearchBox.tsx:154` | Shared `<SearchInput variant="global" />` | **YES** (Explicitly listed) |
| 3 | Add Ingredients Search (`What Can I Cook?`) | `src/features/what-can-i-cook/components/IngredientInputPanel.tsx:145` | Shared `<SearchInput variant="global" />` | **YES** (Explicitly listed) |
| 4 | Add Recipes to Collection Search (`My Cookbook`) | `src/features/cookbook/components/AddRecipesToCollectionPanel.tsx:123` | Shared `<SearchInput />` | **YES** (Automatic via shared `SearchInput`) |
| 5 | Recipe Picker Search (`My Cookbook`) | `src/features/cookbook/components/RecipePickerDialog.tsx:64` | Shared `<SearchInput />` | **YES** (Automatic via shared `SearchInput`) |
| 6 | Add Meal Recipe Search (`Meal Planner`) | `src/features/meal-planner/components/AddMealPanel.tsx:263` | Shared `<SearchInput />` | **YES** (Automatic via shared `SearchInput`) |
| 7 | Disliked Ingredient Search (`Settings > Allergies`) | `src/features/settings/AllergiesSettingsPage.tsx:362` | Shared `<SearchInput />` | **YES** (Automatic via shared `SearchInput`) |
| 8 | Preferred Cuisine Search (`Settings > Preferences`) | `src/features/settings/CookingPreferencesPage.tsx:216` | Shared `<SearchInput />` | **YES** (Automatic via shared `SearchInput`) |
| 9 | Specific Cuisine Filter Search (`Search > FilterControls`) | `src/features/search/components/FilterControls.tsx:191–198` | Raw `<input type="search">` | **YES** (Should share the same glass utility class/tokens for 100% consistency) |
| — | All other `<input>` elements (`FormField`, `PersonalRecipeForm`, `StepTimerCreator`, `CollectionFormDialog`, checkboxes, numbers) | Various | Standard form fields (`type="text"`, `"number"`, `"checkbox"`, `"file"`) | **NO** — Must remain completely unaffected |

**Key Architectural Finding:** Styling `src/components/ui/SearchInput.tsx` centrally (using shared glassmorphism CSS custom properties/utility in `src/styles/tokens.css` & `src/styles/globals.css`) automatically updates 8 of the 9 search bars cleanly with zero risk to regular form inputs; adding the shared glass utility class to `FilterControls.tsx:197` covers the 9th search bar cleanly.

---

## 4. Inter-Requirement Dependencies

| Dependency | Affected Requirements | Impact |
|---|---|---|
| Official Tagline constant (`APP_TAGLINE`) | Tagline ↔ Req A ↔ Blueprint | Changing `APP_TAGLINE` updates `ExplorePage`, `AboutAppPage`, and `RootLayout` (if retained there); requires coordinated Blueprint amendment |
| Homepage Search Box Expansion + Glassmorphism | Req A ↔ Req I | Both modify the homepage search container (`ExplorePage` / `GlobalSearchBox` / `SearchInput`); width transition must live on an outer wrapper so `SearchInput` glassmorphism and `GlobalSearchBox` suggestion popover width stay synchronized |
| Glassmorphism Token Architecture | Req G ↔ Req I | `MobileBottomNav` and `SearchInput` should share a unified warm-ivory glassmorphism token family (`--cb-glass-*`) derived strictly from the locked D08 palette |
| Mobile Bottom Clearance & Fixed Elements | Req E ↔ Req F ↔ Req G | `RootLayout` hides `MobileBottomNav` on Cooking Studio (Req E), while Cooking Studio adds a left-edge floating timer indicator on mobile (Req F); outside Cooking Studio, glassmorphic `MobileBottomNav` (Req G) must preserve `ActiveCookingSessionBar` stacking and `--mobile-nav-height` clearance |
| Compact Mobile Cards & Existing Tests | Req H ↔ `RecipeCard` / `MatchRecipeCard` | Must be scoped strictly to Search & What Can I Cook mobile (`<640px`) without altering `ExplorePage`, `My Cookbook`, or desktop cards |
