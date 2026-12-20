# Cooking Buddy — UX Refinement | Technical Implementation, Testing & Risk Plan

**Status:** Unit 1 — Planning Deliverable Only (Awaiting explicit user approval before Unit 2 implementation)
**Authoritative Source:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`

---

## PART 3 — Technical Implementation Plan

### 3.1 Shared Design Tokens & Glassmorphism Utility (Foundation for Req G & Req I)
- **Files:** `src/styles/tokens.css`, `src/styles/globals.css`
- **Approach:** Add warm-ivory glassmorphism tokens strictly derived from the existing locked D08 palette (`#fffdf9` / `#fdf9f3` / `#2d1e17` — zero new brand colours):
  - `--cb-glass-bg: rgba(255, 253, 249, 0.72);` (translucent `--cb-ivory-50` with guaranteed `>= 7:1` contrast for `--cb-brown-900` text even over warm cream/gold gradients)
  - `--cb-glass-bg-strong: rgba(255, 253, 249, 0.84);` (for higher-contrast focus/nav surfaces and `@supports not (backdrop-filter: blur(1px))` fallback)
  - `--cb-glass-border: rgba(255, 253, 249, 0.65);` (specular inner highlight edge) + subtle outer hairline `rgba(45, 30, 23, 0.16)`
  - `--cb-glass-shadow: 0 4px 16px rgba(45, 30, 23, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.7);`
  - Shared utility class `.cb-glass-surface` using `backdrop-filter: blur(14px) saturate(140%)` with `-webkit-backdrop-filter` prefix and solid fallback via `@supports not`.
- **Performance:** Keep blur radius modest (`12px–16px`), apply only to search inputs and the fixed mobile bottom nav (never inside scrolling lists of 24+ recipe cards), avoiding mobile GPU compositor thrashing.

### 3.2 Official Product Tagline Update
- **Files:**
  - `src/constants/app.ts` — Update `APP_TAGLINE` to `'A Buddy to Help. A Chef to Discover.'`
  - `index.html` — Update `<meta name="description">` to start with `"Cooking Buddy — A Buddy to Help. A Chef to Discover. ..."`
  - `README.md` — Update line 3 tagline to `**A Buddy to Help. A Chef to Discover.**`
  - `src/features/settings/AboutAppPage.tsx` — Automatically reflects `APP_TAGLINE` (no extra change needed; verify visually & in tests)
  - `src/app/layouts/RootLayout.tsx` — Subject to **UX-D1**: either keep `{APP_TAGLINE}` in `xl:inline` header or omit from top header to prevent repeating it directly above the desktop homepage hero.
- **Desktop/Mobile Separation:** Shown directly under `"Cooking Buddy"` on desktop homepage (`>=640px`), hidden inside homepage search section on mobile (`<640px`), retained cleanly on `/settings/about`.

### 3.3 Requirement A — Homepage Search Section Redesign
- **Files:** `src/features/explore/ExplorePage.tsx`, `src/features/search/components/GlobalSearchBox.tsx`, `src/components/ui/SearchInput.tsx`
- **Proposed Approach:**
  - Remove `<Surface variant="hero" ...>` wrapper card from Section 1 in `ExplorePage.tsx`; place content directly inside `<section aria-labelledby="explore-hero-heading">` → `<Container>` over the existing warm canvas gradient.
  - **Desktop (`>=640px`):**
    1. Centred `<h1 id="explore-hero-heading">` displaying `{APP_NAME}` (`sr-only sm:not-sr-only sm:text-5xl sm:font-semibold sm:text-center` — keeps `<h1>` accessible to screen readers & axe-core on mobile while hiding visually on `<640px`!).
    2. Directly underneath (desktop only: `hidden sm:block text-center`): `{APP_TAGLINE}` (`"A Buddy to Help. A Chef to Discover."`). Remove the old `"Indian-first kitchen companion"` eyebrow and `"Search across 2,594 curated recipes..."` paragraph.
    3. Centred horizontally underneath: expanding search container wrapping `<GlobalSearchBox />`.
       - Inactive state on desktop: compact centred width (`sm:max-w-md` / `~448px`, `mx-auto`).
       - Active/focused state (`sm:focus-within:max-w-3xl` or controlled `isFocused` state via wrapper `onFocus` / `onBlur` checking `!e.currentTarget.contains(e.relatedTarget)`): smoothly animates `max-width` (`transition-[max-width] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] motion-reduce:transition-none`) across the available content width (`~768px` or `100%` of container).
       - Because height does not change and elements remain vertically stacked & centred, expanding horizontally produces **zero vertical layout shift (CLS = 0)** and keeps the `GlobalSearchBox` suggestion popover (`inset-x-0`) perfectly aligned with the expanding bar!
    4. Directly underneath, centred horizontally (`flex flex-wrap items-center justify-center gap-3`): existing `"What Can I Cook?"` and `"Browse all recipes"` `<Link>` buttons (unchanged routes & semantics).
  - **Mobile (`<640px`):**
    - No surrounding box/card, no visible `"Cooking Buddy"` heading or tagline (`sr-only sm:not-sr-only` on `<h1>`, `hidden sm:block` on tagline).
    - Full-width glassmorphic `<GlobalSearchBox />` cleanly at the top (`pt-3`), with the two action buttons centred underneath (`justify-center`).
- **Side Effects:** `SearchInput` gains optional `onBlur?: () => void` if controlled focus state is used (backwards-compatible). All existing `GlobalSearchBox` keyboard/Escape/mousedown/submit behaviour remains 100% intact.

### 3.4 Requirement B — Remove Unnecessary Explanatory Text
- **Files:**
  - `src/features/explore/components/TodaysMealPlanSection.tsx` (L125): remove `· Read-only snapshot from your weekly Meal Planner` (subject to **UX-D3**: keep `${todayLabel}, ${todayDisplayDate}` or remove entire description).
  - `src/features/explore/ExplorePage.tsx` (L225): remove `description="Curated collections built directly from verified catalogue cuisines, courses, and cooking times."` from the `Featured Collections` `<PageSection>`.
  - `src/features/cookbook/components/CollectionsSection.tsx` (L88–91): remove `"Covers automatically build a 2×2 collage or display your own local cover image."` (subject to **UX-D3**: keep first sentence `"Group recipes for weeknight meals, festivals, or meal prep."` or remove entire `<p>`).
- **Side Effects:** None. Preserves all headings, counts, actions, and `DataManagementPage` backup disclaimers.

### 3.5 Requirement C — Ingredients Page Mobile-Only Category Collapse
- **Files:** `src/features/what-can-i-cook/components/CategoryBrowser.tsx`
- **Proposed Approach:**
  - Replace `useState(true)` on L24 with a lazy initializer checking the mobile breakpoint:
    ```ts
    const [isExpanded, setIsExpanded] = useState<boolean>(() => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
        return true;
      }
      return !window.matchMedia('(max-width: 639px)').matches;
    });
    ```
  - Optional refinement: track a `userToggledRef` so if the viewport is resized across `640px` before any user interaction, it updates cleanly, while never overriding a user's manual expand/collapse click.
- **Desktop/Mobile Separation:** `<640px` starts collapsed (`Show categories` button visible, `aria-expanded="false"`); `>=640px` starts expanded (`aria-expanded="true"`), preserving desktop behaviour and Blueprint §5.3 chip-selection continuity once expanded.

### 3.6 Requirement D — Meal Planner Mobile-Only Selected-Day Positioning
- **Files:** `src/features/meal-planner/components/WeekdayTabs.tsx`
- **Proposed Approach (Option A — Recommended; see UX-D4):**
  - Add a `tablistRef = useRef<HTMLDivElement | null>(null)` on the `role="tablist"` container.
  - Add a `useEffect` triggered on mount and whenever `selectedDay` changes:
    - Guard for mobile horizontal overflow (`container.scrollWidth > container.clientWidth` — automatically a no-op on `>=640px` desktop/tablet 7-column grid!).
    - Compute target horizontal offset to center (or align) `buttonRefs.current[selectedDay]` inside `tablistRef.current` using `container.scrollTo({ left: targetLeft, behavior })` rather than `element.scrollIntoView()` (using `container.scrollTo` guarantees **zero unintended vertical page scroll** on mobile!).
    - Respect `prefers-reduced-motion`: use `'auto'` on initial mount or when reduced motion is preferred, and `'smooth'` on subsequent user day taps.
- **Desktop/Mobile Separation:** Zero effect on `>=640px` (`sm:grid sm:grid-cols-7` has no horizontal overflow). Preserves fixed Monday–Sunday order, local date calculation, keyboard `ArrowLeft`/`ArrowRight`/`Home`/`End`, and all planner CRUD logic.

### 3.7 Requirement E — Cooking Studio Mobile Navigation Home Button
- **Files:** `src/app/layouts/RootLayout.tsx` (and optional small presentational helper or inline `<Link>` matching `ProfileSettingsButton` styling)
- **Proposed Approach:**
  - Inside `RootLayout.tsx` header utility container (`<div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">`):
  - Render when `isCookingStudio` is true:
    ```tsx
    {isCookingStudio && (
      <Link
        to={ROUTES.EXPLORE}
        aria-label="Go to Explore home"
        title="Home"
        className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--color-border-strong)] bg-[var(--color-surface-elevated)] text-[var(--color-text-secondary)] transition-colors duration-[var(--motion-fast)] hover:bg-[var(--cb-beige-200)] hover:text-[var(--color-text-primary)] sm:hidden"
      >
        <Home className="h-5 w-5" aria-hidden="true" />
      </Link>
    )}
    ```
  - Placed directly beside `<ProfileSettingsButton />` (`gap-2`), meeting `>= 44×44px` touch target, strictly `sm:hidden` and strictly `isCookingStudio` only.
  - Uses existing `lucide-react` `Home` icon (zero new dependencies).
  - Navigating to `/` preserves the active cooking session and surfaces `ActiveCookingSessionBar` cleanly on Home.

### 3.8 Requirement F — Cooking Studio Floating Mobile Timer Indicator
- **Files:**
  - New focused component: `src/features/cooking-studio/components/FloatingMobileTimerIndicator.tsx` (exported from `src/features/cooking-studio/components/index.ts`)
  - Integration: `src/features/cooking-studio/CookingStudioPage.tsx` (passes read-only `visibleTimers`, `steps`, and `onScrollToTimer` callback; adds `id="cooking-active-timers"` + `scroll-mt-20` on `ActiveTimersPanel` wrapper)
  - Animation CSS: `src/styles/globals.css` (red-and-white medium-speed pulse keyframes `.cb-floating-timer-expired` + static `prefers-reduced-motion` fallback)
- **Proposed Approach:**
  - **Strict Read-Only Consumer:** Reads `visibleTimers` (already computed via `getVisibleTimersSorted`) without modifying `timerEngine.ts`, `useCookingSession.ts`, `TimerAlertStack`, or `ActiveTimersPanel`.
  - **Visibility:** Rendered only when `studio.phase === 'ready'` AND `visibleTimers.length > 0`, with `sm:hidden` (strictly mobile `<640px`, zero desktop impact).
  - **Positioning:** Fixed on the left edge of the mobile viewport (`fixed left-3 bottom-6 z-[var(--z-nav)] sm:hidden`, with `pb-[env(safe-area-inset-bottom,0px)]` clearance) so it never collides with top header controls or right-hand thumb scrolling and stays unobtrusive.
  - **Display & Countdown Ring:**
    - Compact circular button (`min-h-[58px] min-w-[58px]` / `~60×60px` circle or compact circular pill) containing an inline SVG circular progress ring (`stroke-dasharray` / `stroke-dashoffset` driven by `remainingSeconds / Math.max(1, totalDurationSeconds)`):
      - **Active (`Running`) state:** Blue countdown ring (`#0284c7` / `var(--cb-timer-expired-blue)` stroke over subtle pale-blue track), centered tabular-nums remaining time (`formatTimerDuration(primaryTimer.remainingSeconds)`).
      - **Paused state:** Static muted-blue/neutral ring showing exact paused remaining time + tiny pause indicator.
      - **Completed (`Expired`) state:** Red-and-white glowing border & background with medium-speed pulsing animation (`~1.2s–1.4s ease-in-out infinite`, distinct from frantic rapid flashing and respecting `prefers-reduced-motion`), displaying `00:00` or alarm icon + `Done`.
      - **Multiple Timers Badge:** If `visibleTimers.length > 1`, display a small crisp corner badge (`+{visibleTimers.length - 1}`) and announce total active/expired timer count in `aria-label`.
  - **Tap Interaction:** Smoothly scrolls directly to `[data-testid="active-timer-card-${primaryTimer.timerId}"]` (falling back to `[data-testid="active-timers-panel"]`), respecting `prefers-reduced-motion`, and briefly focuses the panel heading for keyboard/screen-reader orientation. Never mutates or duplicates timer controls.

### 3.9 Requirement G — Mobile Bottom Navigation Glassmorphism & Active-Item Expansion
- **Files:** `src/components/navigation/MobileBottomNav.tsx`, `src/styles/tokens.css`, `src/styles/globals.css`, (and `src/app/layouts/RootLayout.tsx` if floating dock option is chosen in **UX-D8**)
- **Proposed Approach:**
  - Apply the shared warm-ivory glassmorphism surface (`.cb-glass-surface`) to `<nav aria-label="Mobile navigation">`, preserving Cooking Buddy's ivory/terracotta/deep-brown colour palette and `cb-safe-bottom`.
  - Replace fixed equal-width `grid-cols-5` with a flex row (`flex items-center justify-around gap-1 px-2 py-1.5`):
    - **Inactive items:** Compact `min-h-11 min-w-11` (`>= 44×44px`) icon-only pill (`aria-label={destination.label}` always present for screen readers & Playwright selectors!). Label wrapped in an animated span collapsed to `max-w-0 opacity-0 overflow-hidden` (visually hidden on inactive items while preserving full accessible name on `<NavLink aria-label={destination.label}>`).
    - **Active item (`isActive === true`):** Smoothly expands (`px-3.5 gap-1.5`, `bg-[var(--color-accent-primary-soft)]/90 text-[var(--color-accent-primary-hover)]` with subtle terracotta border) revealing the `mobileLabel` (`max-w-[6.5rem] opacity-100`) smoothly beside the icon (`transition-[max-width,opacity,padding,background-color] duration-[var(--motion-normal)] ease-[var(--motion-ease-organic)] motion-reduce:transition-none`).
  - Preserves exact 5 destinations, order, `NavLink` routing, `end={destination.path === ROUTES.EXPLORE}`, `aria-current="page"`, and `>= 44×44px` touch targets across `320px–639px`.

### 3.10 Requirement H — Mobile-Only Compact 2×3 Recipe Result Cards
- **Files:**
  - `src/components/recipe/RecipeCard.tsx` (add opt-in `mobileCompactGrid?: boolean` prop — defaults to `false` so `ExplorePage`, `My Cookbook`, and desktop are 100% untouched!)
  - `src/features/search/SearchPage.tsx` (L331 skeleton grid + L381 results grid: `grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3`, passing `mobileCompactGrid`)
  - `src/features/what-can-i-cook/components/MatchResultGroup.tsx` (L110 grid: `grid-cols-2 gap-2.5 sm:grid-cols-2 sm:gap-5 lg:grid-cols-3`)
  - `src/features/what-can-i-cook/components/MatchRecipeCard.tsx` (mobile-only compact 4-part layout paired with `sm:flex` desktop layout; subject to **UX-D6**)
  - `src/components/common/RecipeCardSkeleton.tsx` (matching compact mobile skeleton variant)
- **Proposed Mobile Card Architecture (`<640px` ONLY):**
  - Strictly scoped inside `sm:hidden` / responsive classes so `>=640px` renders the exact current desktop/tablet card with zero visual or DOM regression.
  - **Four-Part Arrangement inside each 2-column mobile card (`~174px` wide × `~128px` tall at `390px` viewport):**
    - **Top row (`grid-cols-[56px_minmax(0,1fr)] gap-2`):**
      - Top-left: `56×56px` rounded square `<RecipeIllustration aspectRatio="square" />` (handles both real WebPs and SVG fallback cleanly).
      - Top-right: 2-line clamped title (`text-[13px] leading-snug font-semibold line-clamp-2`) wrapped in stretched card `<Link>` so tapping anywhere on the card opens Recipe Details.
    - **Bottom row (`flex items-center justify-between gap-1.5 pt-2 border-t`):**
      - **Search Results:** Bottom-left = verified cooking time (`25 min` with compact `Clock` icon); Bottom-right = verified difficulty (`Easy`/`Medium`/`Hard` compact pill) + isolated compact Favourite button (subject to **UX-D6** placement, preserving `button[aria-pressed]` isolation).
      - **What Can I Cook?:** Bottom-left = verified essential match ratio (`4/5 ready` / `All ready`); Bottom-right = verified cooking time (`25 min`) + compact "Details" / ingredient breakdown trigger (subject to **UX-D6**).
      - **Safety Priority:** Whenever `allergyIndicator !== 'none'`, render a compact high-contrast allergy badge row so Blueprint §5.2/§14.3 allergy safety warnings are NEVER hidden on mobile.
  - **Responsive Fallback (`<360px` / `320px` WCAG 1.4.10 Reflow):** Keep `min-w-0` + compact padding (`p-2`, `48px` thumbnail on `<360px`) or allow `min-[360px]:grid-cols-2 grid-cols-1` fallback below `360px` to guarantee zero horizontal overflow and legible text on ultra-narrow screens.

### 3.11 Requirement I — Global Search-Bar Glassmorphism
- **Files:**
  - `src/components/ui/SearchInput.tsx` (apply `.cb-glass-surface` tokens/classes to the search wrapper `div` for both `global` and `compact` variants, preserving `focus-within` terracotta border/ring, clear button, Escape handler, and disabled state)
  - `src/features/search/components/FilterControls.tsx` (L197: apply matching `.cb-glass-surface` styling to the Specific Cuisine `<input type="search">` so all 9 search bars match visually)
  - `src/features/search/components/GlobalSearchBox.tsx` & `src/features/what-can-i-cook/components/IngredientInputPanel.tsx` (optional subtle matching glass surface on dropdown suggestion popovers with high-opacity ivory base `rgba(255,253,249,0.92)` for crisp text contrast).
- **Side Effects:** Zero impact on non-search `FormField` inputs, checkboxes, number inputs, or buttons.

---

## PART 4 — Testing and Verification Plan

### 4.1 Static Analysis & Build Gates
- `npm run typecheck` (`tsc -b --noEmit`)
- `npm run lint` (`eslint .`)
- `npm run format:check` (`prettier --check .`)
- `npm run build` (Vite production build, verifying zero bundle errors or missing assets)
- `git diff --check`

### 4.2 Unit & Integration Tests (Vitest — Update + New Coverage)
- **Existing tests to verify / extend:**
  - `src/features/explore/ExplorePage.test.tsx`: assert official tagline `"A Buddy to Help. A Chef to Discover."`, confirm removed `"Curated collections built directly..."` and `"Read-only snapshot..."` strings are absent, confirm 5-section heading order intact.
  - `src/components/ui/SearchAndChip.test.tsx`: verify glassmorphism class/focus/blur/Escape/Clear/Enter regression on `SearchInput`.
  - `src/features/what-can-i-cook/WhatCanICookPage.test.tsx`: add mobile `matchMedia('(max-width: 639px)')` test confirming `CategoryBrowser` starts collapsed (`aria-expanded="false"`), expands manually, and stays open when toggling chips; keep desktop default-expanded test passing.
  - `src/features/meal-planner/MealPlannerPage.test.tsx`: add test verifying `WeekdayTabs` calls horizontal `scrollTo` to bring selected day (e.g., Friday) into view on mobile overflow while preserving fixed Mon–Sun tabs and desktop behavior.
  - `src/components/navigation/Navigation.test.tsx`: verify mobile Home button renders ONLY on `/recipes/:recipeId/cook`, navigates to `/`, does NOT appear on `/`, and `MobileBottomNav` preserves 5 destinations with active-item expansion semantics.
  - `src/features/cooking-studio/CookingStudioPage.test.tsx`: add comprehensive tests for `FloatingMobileTimerIndicator`: hidden with 0 timers, shows active blue ring with live countdown, switches to red-and-white completed state on expiry, handles multiple concurrent timers (expired priority + `+N` badge), hides when all timers dismissed/cancelled, tap scrolls to `active-timers-panel` without altering timer state.
  - `src/components/recipe/RecipeCard.test.tsx` & `src/features/cookbook/CookbookPage.test.tsx`: verify `mobileCompactGrid` four-part rendering, Favourite isolation, allergy warning preservation, and confirm `"Covers automatically build a 2×2 collage..."` is absent from `CollectionsSection`.
  - `src/features/settings/SettingsPages.test.tsx`: verify `AboutAppPage` renders `"A Buddy to Help. A Chef to Discover."`.

### 4.3 End-to-End Browser Verification (Playwright Chromium — Desktop, Tablet, Mobile)
Run full `npm run test:e2e:chromium` (all 42 existing tests + new UX refinement assertions):
- **Desktop (`1440×900` & `1280×800`):**
  - Explore hero: centred `"Cooking Buddy"`, exact tagline `"A Buddy to Help. A Chef to Discover."`, no hero card wrapper, compact centred search bar expands smoothly on focus and returns on blur, live suggestions & Enter navigation work, centred buttons below.
  - Desktop Search, What Can I Cook, Meal Planner, Cooking Studio, and desktop top navigation remain visually and functionally unchanged.
  - Categories expanded by default on desktop `/what-can-i-cook`.
- **Tablet (`768×1024` & `640×800`):**
  - Desktop top nav intact, zero overflow, categories expanded by default, standard cards preserved.
- **Mobile (`390×844`, `360×800`, and `320×568` WCAG Reflow):**
  - Explore: heading & tagline hidden visually (`sr-only` `h1` preserved for axe-core), search bar at top, centred buttons below, no hero card.
  - Removed explanatory texts absent across Explore & My Cookbook.
  - `/what-can-i-cook`: categories collapsed by default (`aria-expanded="false"`), expandable manually; results render in 2-column compact cards with ~6 cards visible.
  - `/search`: results render in 2-column × 3-row compact cards (~6 visible at `390×844`), Favourite button stays isolated, tapping card opens Recipe Details, zero horizontal overflow.
  - `/meal-planner`: selecting Friday/Saturday/Sunday brings the selected tab visibly inside the mobile day bar viewport (`tabBox.left >= barBox.left && tabBox.right <= barBox.right`).
  - `/recipes/:recipeId/cook`: mobile Home button visible beside Profile icon, navigates to `/` where `ActiveCookingSessionBar` allows resuming; creating a timer shows left-edge floating timer indicator with blue ring & countdown; tapping scrolls to `ActiveTimersPanel`; timer expiry switches indicator to red-and-white pulsing state; dismissing hides/updates indicator.
  - Mobile bottom navigation: glassmorphism styling active, inactive items show icons only, active item smoothly expands to show its label, all 5 touch targets `>= 44×44px`.
  - **Accessibility (`tests/e2e/accessibility.spec.ts`):** Full `axe-core` WCAG 2.2 AA pass across all 15 desktop routes, mobile routes, open dialogs/drawers, `320px` reflow, `200%` text scaling, and `prefers-reduced-motion: reduce`.

---

## PART 5 — Risks, Edge Cases & Unresolved Decisions Requiring User Approval

No design decision below will be assumed or implemented without sir's explicit approval:

| Decision ID | Area | Ambiguity / Conflict | Options & Recommendation |
|---|---|---|---|
| **UX-D1** | Official Tagline (`RootLayout` & Explore Hero) | `RootLayout.tsx:48–50` shows `APP_TAGLINE` beside the top-left brand name on `>=1280px` (`xl:inline`). With the redesigned desktop homepage hero displaying `"Cooking Buddy"` + `"A Buddy to Help. A Chef to Discover."` immediately underneath, keeping it in the sticky header would show the tagline twice simultaneously on desktop Explore. Also `ExplorePage.tsx:86` has an informal `"Indian-first kitchen companion"` eyebrow. | **Option A (Recommended):** Update `APP_TAGLINE` to `"A Buddy to Help. A Chef to Discover."` globally (`app.ts`, `index.html`, `README.md`, `ExplorePage` desktop hero, `AboutAppPage`), remove the duplicate `xl:` header tagline in `RootLayout.tsx` (keeping the top header crisp across all pages), and remove the redundant `"Indian-first kitchen companion"` eyebrow from `ExplorePage`.<br>**Option B:** Keep the tagline in `RootLayout.tsx` on `xl:` as well (will appear twice on desktop `/`). |
| **UX-D2** | Homepage Desktop Search Bar Collapse on Blur (Req A) | Prompt states: *"When it loses focus, it should smoothly return to its compact width."* Edge case: user types a query, then clicks outside without submitting. | **Option A (Recommended):** Always smoothly return to compact width on blur outside the search container (preserving typed text inside the input).<br>**Option B:** Stay expanded on blur if the input contains non-empty text, collapsing only when empty. |
| **UX-D3** | Exact Scope of Explanatory Text Removals (Req B) | (1) `TodaysMealPlanSection.tsx:125` combines date + text: `${todayLabel}, ${todayDisplayDate} · Read-only snapshot from your weekly Meal Planner`. (2) `CollectionsSection.tsx:88–91` has two sentences: `"Group recipes for weeknight meals, festivals, or meal prep."` followed by `"Covers automatically build a 2×2 collage or display your own local cover image."` | **Option A (Recommended):** Keep `${todayLabel}, ${todayDisplayDate}` on Today's Meal Plan (removing only `· Read-only snapshot from your weekly Meal Planner`), and keep `"Group recipes for weeknight meals, festivals, or meal prep."` on Collections (removing only the `"Covers automatically build..."` sentence).<br>**Option B:** Remove the entire `description` line on Today's Meal Plan and/or the entire `<p>` on Collections. *(Note: `DataManagementPage` backup disclaimers remain untouched in both options.)* |
| **UX-D4** | Meal Planner Mobile Selected-Day Positioning (Req D) | Bringing Friday into view on mobile can either scroll the existing fixed Mon–Sun bar OR dynamically reorder/rotate the 7 tabs to start at Friday. Blueprint §5.6 explicitly locks `"Fixed Monday–Sunday"`. | **Option A (Recommended):** Keep fixed Mon–Sun order (Blueprint §5.6 compliant) and auto-scroll the horizontal mobile day bar on mount and day selection so the selected day is smoothly centered in view (`container.scrollTo`, zero vertical page jump).<br>**Option B:** Rotate/reorder the mobile day bar so the selected day is always first (requires amending Blueprint §5.6). |
| **UX-D5** | Cooking Studio Floating Mobile Timer Indicator — Multiple Timers & Viewport Boundary (Req F) | (1) When multiple concurrent timers exist, what should the single floating indicator display? (2) Should it appear only on mobile (`<640px`) or also on tablet (`640–1023px`) where `ActiveTimersPanel` still stacks below `InstructionWorkspace`? | **Option A (Recommended):** Strictly mobile-only (`<640px`, matching prompt *"mobile timer indicator"*), displaying the highest-priority timer from `getVisibleTimersSorted` (any `Expired` timer first in red-and-white pulsing state; else shortest-remaining `Running` timer in blue ring; else first `Paused` timer in muted-blue static ring), plus a crisp `+{N-1}` badge when multiple timers exist. Tapping scrolls directly to that timer card in `ActiveTimersPanel`.<br>**Option B:** Also enable on tablet (`<1024px`) where the workspace stacks vertically. |
| **UX-D6** | Mobile Compact 2×3 Cards — Exact Bottom Details, Favourite Button & What Can I Cook Breakdown (Req H) | (1) Which two verified fields go in Bottom-Left / Bottom-Right for Search vs What Can I Cook? (2) Existing `discovery.spec.ts` verifies Favourite button on mobile Search cards; Blueprint §5.2/§14.3 requires Allergy warnings to stay visible. (3) `MatchRecipeCard` currently has an expandable `"View ingredients"` breakdown, Detailed Mode uncertainty notice, and D02 disliked indicator below the card. | **Option A (Recommended):**<br>• **Search mobile cards:** Top-left `56×56` image; Top-right 2-line title (+ compact corner Favourite toggle); Bottom-left `totalTimeMins` (`25 min`); Bottom-right `difficulty` badge (`Easy`/`Medium`/`Hard`). Compact allergy badge shown inline only when `allergyIndicator !== 'none'`.<br>• **What Can I Cook mobile cards:** Top-left `56×56` image; Top-right 2-line title (+ Favourite toggle); Bottom-left essential match count (`4/5 ready` / `1 missing`); Bottom-right `totalTimeMins` (`25 min`) + compact `"Details"` button opening the ingredient/quantity/dislike breakdown in a clean mobile bottom sheet (`ResponsivePanel`) so the 2×3 card grid height stays uniform!<br>• **Ultra-narrow `<360px` fallback:** Tight 2-col down to `360px`; 1-column compact below `360px` (`320px` reflow).<br>**Option B:** Omit Favourite button on compact mobile Search cards (requires updating `tests/e2e/discovery.spec.ts`) and keep inline breakdown expansion on What Can I Cook cards (may break 2-column row alignment when expanded). |
| **UX-D7** | Global Search-Bar Glassmorphism Scope (Req I) | Audit identified 8 `SearchInput` instances plus 1 raw `<input type="search">` in `FilterControls.tsx:192` ("Filter cuisines…"). | **Option A (Recommended):** Apply warm-ivory glassmorphism centrally in `SearchInput.tsx` (all 8 instances) AND apply the matching `.cb-glass-surface` class to `FilterControls.tsx:192` (all 9 search inputs consistent; zero non-search form fields touched).<br>**Option B:** Style only the 3 explicitly named search bars (Explore, Search, What Can I Cook) via an opt-in prop. |
| **UX-D8** | Mobile Bottom Navigation Geometry & `ActiveCookingSessionBar` Stacking (Req G) | Glassmorphism bottom nav can be a full-width docked frosted bar or a floating rounded glass pill dock with outer margins. Must work cleanly with `ActiveCookingSessionBar` stacked directly above it when a cooking session is active. | **Option A (Recommended):** Full-width docked frosted-glass bar (`border-t`, crisp `backdrop-blur`, safe-area padding) — zero height increase, seamless edge-to-edge stacking beneath `ActiveCookingSessionBar`, guaranteed room at `320px` for 4 icons + 1 expanded active pill.<br>**Option B:** Floating rounded glass pill dock (`mx-3 mb-2 rounded-full`) with updated spacing above/below `ActiveCookingSessionBar`. |

### Explicit Scope Exclusions (Protected V1.0 Guardrails)
- No changes to recipe data, CSV, 11 recipe chunks, illustrations, or IndexedDB schemas.
- No changes to timer engine logic, countdown accuracy, audio alerts, snooze, pause/resume, or multi-tab lock ownership.
- No changes to desktop recipe cards, desktop navigation, desktop Meal Planner grid, or desktop Cooking Studio layout.
- No new npm dependencies, AI/ML features, accounts, backend APIs, or cloud services.
- No colour theme or palette replacement — glassmorphism and active states strictly preserve the approved D08 palette (with blue active ring & red-and-white completed glow strictly scoped to the new mobile floating timer indicator per Requirement F).

---

## PART 7 — Final Unit 1 Recommendation

- **Overall Feasibility:** **High.** Every requirement aligns cleanly with Cooking Buddy's modular React + Tailwind CSS v4 + CSS token architecture, requires zero new dependencies, and preserves all V1.0 data, routing, accessibility, and local-first invariants.
- **Complexity Assessment:** **Medium (Consolidated Multi-Surface Polish).** Most items (Tagline, B, C, D, E, I) are surgical and low-risk; **F** (floating mobile timer indicator with SVG ring + concurrent timer priority + scroll targeting), **G** (smooth active-pill glassmorphism nav fitting down to `320px`), and **H** (2×3 mobile compact cards across both Search & What Can I Cook while preserving allergy safety, Favourite isolation, and ingredient breakdowns) require careful responsive and accessibility craftsmanship.
- **Recommended Unit 2 Implementation Order:**
  1. **Foundation & Branding:** Controlled Blueprint amendment (if approved) + `APP_TAGLINE` update + `.cb-glass-surface` tokens in `tokens.css`/`globals.css` + global search-bar glassmorphism (**Req I**).
  2. **Homepage & Copy Cleanup:** Homepage search section redesign (**Req A**) + unnecessary explanatory text removals (**Req B**).
  3. **Navigation & Page-Level Mobile Polish:** Mobile bottom nav glassmorphism & active expansion (**Req G**) + Cooking Studio mobile Home button (**Req E**) + Ingredients mobile default-collapsed categories (**Req C**) + Meal Planner mobile selected-day auto-scroll (**Req D**).
  4. **High-Craft Mobile Components:** Cooking Studio floating mobile timer indicator (**Req F**) + Mobile compact 2×3 recipe cards for Search & What Can I Cook (**Req H**).
  5. **Comprehensive Verification:** Unit/integration tests, `npm run check`, full Playwright Chromium E2E across Desktop (`1440×900`), Tablet (`768×1024`), and Mobile (`390×844`, `360×800`, `320×568`), and `axe-core` WCAG 2.2 AA verification.
- **Expected Files Affected in Unit 2 (~16–18 files):**
  - Branding/Docs: `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` (if amendment approved), `index.html`, `README.md`, `src/constants/app.ts`
  - Styles: `src/styles/tokens.css`, `src/styles/globals.css`
  - Shell & Navigation: `src/app/layouts/RootLayout.tsx`, `src/components/navigation/MobileBottomNav.tsx`
  - Search & Explore: `src/components/ui/SearchInput.tsx`, `src/features/search/components/FilterControls.tsx`, `src/features/explore/ExplorePage.tsx`, `src/features/explore/components/TodaysMealPlanSection.tsx`, `src/features/search/SearchPage.tsx`
  - Cookbook, Ingredients & Planner: `src/features/cookbook/components/CollectionsSection.tsx`, `src/features/what-can-i-cook/components/CategoryBrowser.tsx`, `src/features/what-can-i-cook/components/MatchResultGroup.tsx`, `src/features/what-can-i-cook/components/MatchRecipeCard.tsx`, `src/features/meal-planner/components/WeekdayTabs.tsx`, `src/components/recipe/RecipeCard.tsx`, `src/components/common/RecipeCardSkeleton.tsx`
  - Cooking Studio: `src/features/cooking-studio/CookingStudioPage.tsx`, `src/features/cooking-studio/components/ActiveTimersPanel.tsx`, `src/features/cooking-studio/components/FloatingMobileTimerIndicator.tsx` (new), `src/features/cooking-studio/components/index.ts`
  - Tests: Updated unit & E2E specs listed in Part 4.
- **Blocking Gate Before Unit 2:** Sir's approval on decisions **UX-D1 through UX-D8** and the controlled Blueprint Amendment Proposal (`03-BLUEPRINT_AMENDMENT_PROPOSAL.md`).
