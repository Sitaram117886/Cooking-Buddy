# Cooking Buddy — UX Refinement Unit 3
## Phase 1: Context, Codebase Audit & Technical Implementation Plan (Updated with Requirement D)

**Status:** Phase 1 — Audit & Planning Only (Implementation NOT yet authorized)
**Branch:** `develop`
**Verified Baseline Commit:** `8b1962880aee10fa6b1fdfe6beee3fe03bf6a4ac` (`feat(ux): finalize mobile and desktop UX refinements`)
**Protected `main` Commit:** `f49ba0adbb99341b55e1919d59902d61c41603d8`
**Authoritative Specification:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`
**Prior Unit 1 & Unit 2 Docs:** `docs/planning/ux-refinement/01`–`04` (preserved untouched)
**Strict Scope Boundary:** **Mobile Only (`<640px`)** — Desktop (`1024px`, `1280px`, `1440px`) and Tablet (`>=640px`) must remain **100% visually and behaviourally unchanged**.

---

## 1. Current Git State & Finalized Decisions

### 1.1 Verified Repository Checkpoint

| Check | Verified Value |
|---|---|
| Repository | `/Users/sitaramraoannam/Documents/Codes/Cooking-Buddy` |
| Active branch | `develop` |
| `develop` HEAD | `8b1962880aee10fa6b1fdfe6beee3fe03bf6a4ac` |
| Latest commit message | `feat(ux): finalize mobile and desktop UX refinements` (37 files, +2004 / -185) |
| `main` HEAD | `f49ba0adbb99341b55e1919d59902d61c41603d8` (untouched) |
| Working tree status | Only this planning document (`docs/planning/ux-refinement/05-UNIT_3_AUDIT_AND_IMPLEMENTATION_PLAN.md`) untracked; zero tracked modifications |

### 1.2 Finalized Product Decisions (Approved)

| ID | Decision | Final Approved Specification |
|---|---|---|
| **U3-Q1** | **Option C-1 (Finalized)** | On mobile (`<640px`), the master **"Browse by Category"** accordion starts collapsed. Opening it reveals all 14 ingredient category headers, which must **also** start individually collapsed. Each category expands and collapses independently and stays open while selecting ingredients. |
| **U3-Q2** | **Option A (Finalized)** | Apply all Unit 3 mobile-specific behaviour strictly below `640px` (`<640px` / `max-sm`). Tablet (`>=640px`) and desktop (`>=1024px`) remain completely unchanged. |
| **U3-Q3** | **Option A (Finalized)** | Compact **all** Search toolbar controls on mobile (`<640px`): `Filters` button, `My preferences` button, `SortSelect`, active filter/cuisine pills, and `Clear All`. |

---

## 2. Detailed Audit Findings (Requirements A, B, C, and D)

### Requirement A — Cooking Studio Action Buttons (Mobile Only)

- **Route:** `/recipes/:recipeId/cook`
- **Inspected Files:**
  - `src/features/cooking-studio/components/InstructionWorkspace.tsx` (lines 175–248)
  - `src/components/ui/Button.tsx` (lines 31–35, 53–74)
  - `node_modules/tailwindcss/preflight.css` (lines 214–224)
- **Current Implementation:**
  - The step-status action container (`data-testid="step-status-controls"`, L176–179) uses `flex flex-wrap items-center gap-2.5 border-t border-[var(--color-border-subtle)] pt-4`.
  - All four action buttons (`Finish This Step` in pending and skipped states, `Skip This Step`, `Undo completion`, `Undo skip`) render `<Button size="lg" ...>`.
  - `Finish This Step` (pending, L189) sets `className="flex-1 sm:flex-none"`; `Skip This Step` (L194–204) sets no flex class.
  - Icons (`<Check>`, `<SkipForward>`, `<RotateCcw>`) are passed inside `children` rather than `Button`'s `leadingIcon` prop.
- **Observed Mobile Failure Mode:**
  - Buttons render excessively tall (`~72px–96px`) and wrap awkwardly on `360px` / `390px` / `430px` viewports, either stacking icon over text, wrapping `"Finish This Step"` across multiple lines, or pushing `"Skip This Step"` onto a second row.

---

### Requirement B — Search Toolbar & Active Filter/Cuisine Pills (Mobile Only)

- **Route:** `/search`
- **Inspected Files:**
  - `src/features/search/SearchPage.tsx` (lines 219–286)
  - `src/features/search/components/ActiveFilterChips.tsx` (lines 103–129) — **sole consumer:** `SearchPage.tsx`
  - `src/features/search/components/SortSelect.tsx` (lines 15–39) — **sole consumer:** `SearchPage.tsx`
  - `src/features/search/components/FilterControls.tsx` (lines 1–242)
- **Current Implementation:**
  - Mobile `Filters` button (`SearchPage.tsx:220–228`, `lg:hidden`) uses `size="md"` (`min-h-11 px-5 py-2.5 text-sm sm:text-base gap-2` → `44px` min-height, `40px` total horizontal padding).
  - Companion `My preferences` button (`SearchPage.tsx:230–240`, `lg:hidden`) also uses `size="md"`.
  - `SortSelect` (`SortSelect.tsx:22, 30`) uses `min-h-11 px-3 py-2 text-sm`.
  - `ActiveFilterChips` (`ActiveFilterChips.tsx:104–128`) uses `gap-2`, pills with `min-h-9 py-1 pr-1 pl-3 gap-1.5 text-xs` (`36px` tall), `min-h-7 min-w-7` (`28×28px`) remove buttons, and `Clear All` with `<Button variant="ghost" size="sm">` (`min-h-9 px-3.5 py-1.5 text-sm`).
- **Observed Mobile Failure Mode:**
  - On `<640px`, the toolbar controls carry oversized padding and height, and active filter/cuisine pills plus `Clear All` consume disproportionate vertical and horizontal space.

---

### Requirement C — What Can I Cook?: Nested Collapsed Ingredient Categories (Mobile Only, Finalized C-1)

- **Route:** `/what-can-i-cook`
- **Global Codebase Audit for Ingredient Categories:**
  - `src/features/what-can-i-cook/components/CategoryBrowser.tsx` (rendered exclusively by `src/features/what-can-i-cook/WhatCanICookPage.tsx:159`) is the **only** ingredient category browser in Cooking Buddy.
  - `SelectedIngredientsList.tsx` manages selected chips only (its optional expanded list already defaults to `useState(false)` at L40).
  - `useWhatCanICook.ts` stores only `mode` and `selectedIngredients` in `inMemorySessionState` — it does **not** persist category expansion state.
  - Reusable viewport hook `src/hooks/useMediaQuery.ts` **already exists** in the codebase (`useSyncExternalStore` + `window.matchMedia`, SSR/jsdom-safe with `defaultMatches` fallback).
- **Current Implementation (`CategoryBrowser.tsx`):**
  - Hardcodes `const [isExpanded, setIsExpanded] = useState(true);` (L25) on every viewport.
  - Simultaneously mounts both the mobile accordion (`sm:hidden`, L83–162) AND the expanded desktop tablist/tabpanel (`hidden sm:block`, L165–265) with `Vegetables` open in React state and DOM.
  - Mobile renders all **14 full-width `44px` bordered category cards** immediately visible (`~760px` vertical stack) with no master collapse toggle, pushing search results off-screen.

---

### Requirement D — Mobile Search Focus and Suggestions Visibility (Mobile Only)

#### Complete Source-Verified Audit of All Search & Autocomplete Controls

Every `<input>`, `SearchInput`, `type="search"`, `role="combobox"`, and `role="listbox"` across `src/` was inspected. Cooking Buddy has **exactly 9 search/suggestion/live-filter inputs** across **8 files**, split cleanly into **3 architectural patterns**, plus **0 missed search fields**:

| # | Location & Route | Component / File Path | Uses `SearchInput`? | Suggestion / Result Mechanism | Enclosing Scroll & Overlay Context |
|---|---|---|---|---|---|
| **1A** | Explore Homepage (`/`) | `src/features/explore/ExplorePage.tsx:115` → `src/features/search/components/GlobalSearchBox.tsx` | Yes (wrapped by `GlobalSearchBox`) | Floating `role="listbox"` popover (`max-h-96`, `z-[var(--z-nav)]`) with Recipes / Ingredients / Cuisines | Page document scroll; sticky `<header>` (`~60–65px`, `z-30`); fixed `MobileBottomNav` (`z-30`) |
| **1B** | Search Recipes (`/search`) | `src/features/search/SearchPage.tsx:192` → `src/features/search/components/GlobalSearchBox.tsx` | Yes (wrapped by `GlobalSearchBox`) | Floating `role="listbox"` popover (`max-h-96`, `z-[var(--z-nav)]`) | Page document scroll; starts below sticky `<header>` + `<PageHeader>` (`y ≈ 180–200px`) |
| **2** | What Can I Cook? (`/what-can-i-cook`) | `src/features/what-can-i-cook/WhatCanICookPage.tsx:137` → `src/features/what-can-i-cook/components/IngredientInputPanel.tsx` | Yes (wrapped by `IngredientInputPanel`) | Floating `role="listbox"` popover (`max-h-80`, `z-30`) with canonical, alias, fuzzy, ambiguous & manual entries | Page document scroll; starts far down below `<header>` + `<PageHeader>` + Mode switcher + info banner (`y ≈ 340–400px`) |
| **3** | Settings → Cooking Preferences (`/settings/preferences`) | `src/features/settings/CookingPreferencesPage.tsx:216` | Yes (direct `SearchInput`) | Inline live-filtered scrollable pill container (`max-h-60 overflow-y-auto`, L223) for 82 regional cuisines | Page document scroll inside collapsible `"Browse 82 Regional Cuisines"` section |
| **4** | Settings → Allergies & Dietary Safety (`/settings/allergies`) | `src/features/settings/AllergiesSettingsPage.tsx:362` | Yes (direct `SearchInput`) | Inline live `Matching dictionary ingredients` suggestion chips (L372–394) + manual add button (L396–408) | Page document scroll in Section 2 (far down below Allergies section) |
| **5** | Search → Mobile Filter Drawer (`/search`) | `src/features/search/components/FilterControls.tsx:191` (inside `SearchPage.tsx:440` `ResponsivePanel` → `BottomSheet`) | **NO — Raw `<input type="search">` exception!** | Inline live-filtered Specific Cuisine checkboxes directly below input (L199–220) | **Overlay:** `BottomSheet` (`fixed inset-0 items-end`, `max-h-[85dvh]`, body scroll locked); input sits near bottom of `FilterControls` |
| **6** | My Cookbook → Recipe Picker (`/cookbook` Notes & Ratings) | `src/features/cookbook/components/RecipePickerDialog.tsx:64` (inside `Dialog`) | Yes (direct `SearchInput`) | Inline live-filtered recipe list (`ul.max-h-72.overflow-y-auto`, L78) | **Overlay:** `Dialog` (`fixed inset-0 items-center justify-center`, `max-h-[90dvh]`, body scroll locked) |
| **7** | My Cookbook → Add Recipes to Collection (`/cookbook/collections/:id`) | `src/features/cookbook/components/AddRecipesToCollectionPanel.tsx:123` (inside `ResponsivePanel` → `BottomSheet`) | Yes (direct `SearchInput`) | Inline live-filtered multi-select recipe list directly below input (L157–201) | **Overlay:** `BottomSheet` (`fixed inset-0 items-end`, `max-h-[85dvh]`, body scroll locked) |
| **8** | Meal Planner → Add Meal (`/meal-planner`) | `src/features/meal-planner/components/AddMealPanel.tsx:263` (inside `ResponsivePanel` → `BottomSheet`) | Yes (direct `SearchInput`) | Inline live-filtered catalogue recipe list directly below input (L285–360) | **Overlay:** `BottomSheet` (`fixed inset-0 items-end`, `max-h-[85dvh]`, body scroll locked); sits below `Add a Recipe` / `Add Custom Meal` tabs |

#### Explicitly Excluded Non-Search Form Inputs (Must Remain Untouched)
Confirmed via full `<input` grep across `src/` that ordinary text, number, checkbox, radio, and file inputs are strictly excluded from Requirement D:
- `PersonalRecipeForm.tsx` (title, ingredient, step inputs), `CollectionFormDialog.tsx` (name, description, cover file), `FormField.tsx` (shopping list/custom meal fields), `ShoppingListItemRow.tsx`, `StepTimerCreator.tsx` (timer minutes/seconds/name), `SelectedIngredientsList.tsx` (Detailed Mode quantity input), `CustomMealsManagerPanel.tsx`, `AddMealPanel.tsx` custom-meal/servings inputs, `DataManagementPage.tsx`, `NotificationsSettingsPage.tsx`, and filter/preference checkboxes/radios.

---

## 3. Exact Files Proposed for Eventual Implementation

| Requirement | Production Files to Modify / Create | Test Files to Update / Add |
|---|---|---|
| **Req A** | `src/features/cooking-studio/components/InstructionWorkspace.tsx` | `src/features/cooking-studio/CookingStudioPage.test.tsx`, `tests/e2e/ux-refinement.spec.ts` |
| **Req B** | `src/features/search/SearchPage.tsx`, `src/features/search/components/ActiveFilterChips.tsx`, `src/features/search/components/SortSelect.tsx` | `src/features/search/components/FilterControls.test.tsx`, `src/features/search/SearchPage.test.tsx`, `tests/e2e/ux-refinement.spec.ts` |
| **Req C** | `src/features/what-can-i-cook/components/CategoryBrowser.tsx` *(reuses existing `src/hooks/useMediaQuery.ts`)* | `src/features/what-can-i-cook/WhatCanICookPage.test.tsx`, `tests/e2e/ux-refinement.spec.ts`, `tests/e2e/what-can-i-cook.spec.ts` |
| **Req D** | **New hooks:** `src/hooks/useVisualViewport.ts`, `src/hooks/useMobileSearchFocus.ts`<br>**Shared UI & overlays:** `src/components/ui/SearchInput.tsx`, `src/components/ui/BottomSheet.tsx`, `src/components/ui/Dialog.tsx`<br>**Autocomplete & search consumers:** `src/features/search/components/GlobalSearchBox.tsx`, `src/features/what-can-i-cook/components/IngredientInputPanel.tsx`, `src/features/search/components/FilterControls.tsx`, `src/features/settings/CookingPreferencesPage.tsx`, `src/features/settings/AllergiesSettingsPage.tsx`, `src/features/cookbook/components/RecipePickerDialog.tsx`, `src/features/cookbook/components/AddRecipesToCollectionPanel.tsx`, `src/features/meal-planner/components/AddMealPanel.tsx` | **New hook tests:** `src/hooks/useMobileSearchFocus.test.tsx`<br>**Updated suites:** `src/features/search/components/GlobalSearchBox.test.tsx`, `src/components/ui/Overlays.test.tsx`, `src/features/what-can-i-cook/WhatCanICookPage.test.tsx`, `tests/e2e/ux-refinement.spec.ts` |

**Explicitly untouched:** `src/components/ui/Button.tsx`, `src/components/ui/SidePanel.tsx`, `src/components/ui/IngredientChip.tsx`, `src/components/ui/Badge.tsx`, `src/components/recipe/RecipeCard.tsx`, `src/components/ui/FormField.tsx`, `src/styles/tokens.css`, `src/styles/globals.css`, `docs/planning/ux-refinement/01`–`04`, all database/service layers, and the Master Blueprint.

---

## 4. Root-Cause Analysis (Requirements A–D)

### Requirement A — Cooking Studio Action Buttons
1. **Tailwind v4 Preflight `svg { display: block }` + non-flex `<span>` in `Button.tsx`:** `preflight.css:215–222` sets `svg { display: block }`, and `Button.tsx:72` wraps `{children}` in a plain inline `<span>`. Because `InstructionWorkspace.tsx` passes `<Check>`, `<SkipForward>`, and `<RotateCcw>` inside `children` rather than `leadingIcon`, the block `<svg>` breaks onto a separate line above the label (`~72px+` tall before wrapping).
2. **Oversized `size="lg"` defaults on narrow screens:** `Button.tsx:34` applies `min-h-12 px-6 py-3 text-base gap-2.5` (`48px` horizontal padding per button = `96px` combined).
3. **Asymmetric flex sizing (`flex-1 sm:flex-none` only on `Finish This Step`):** Leaves insufficient width beside `Skip This Step` on `360px`–`390px` screens (`288px`–`318px` inner card width).
4. **Missing `whitespace-nowrap`** on mobile action labels.

### Requirement B — Search Toolbar & Active Filter Pills
1. **Unscoped `size="md"` on mobile `Filters` and `My preferences` buttons (`SearchPage.tsx:220–240`):** `min-h-11 px-5 py-2.5` creates excess height and horizontal padding on `<640px`.
2. **Unscoped `min-h-11` on `SortSelect` (`SortSelect.tsx:30`):** Creates a bulky mobile toolbar row.
3. **Desktop-proportioned spacing & sizing in `ActiveFilterChips.tsx:104–128`:** `gap-2`, `min-h-9 py-1 pr-1 pl-3`, `min-h-7 min-w-7` remove button, and `size="sm"` `Clear All` (`min-h-9 px-3.5 text-sm`) have no `<640px` compact rules.

### Requirement C — Ingredient Categories Collapsed by Default (C-1)
1. **CSS-only hiding of expanded desktop DOM (`CategoryBrowser.tsx:25, 165`):** `isExpanded` is hardcoded to `useState(true)`, keeping the desktop `tablist` and expanded `Vegetables` `tabpanel` mounted in React state/DOM on mobile and hiding them only with `hidden sm:block`.
2. **No master collapse toggle on mobile (`CategoryBrowser.tsx:83–162`):** Immediately renders all 14 `44px` bordered accordion rows (`~760px` tall) right below the search box, pushing recipe results off-screen.
3. **Uncoordinated dual state across viewport resize:** Mobile `expandedMobileIds` and desktop `isExpanded`/`activeCategoryId` diverge when resizing across `640px`.

### Requirement D — Mobile Search Focus & Suggestions Visibility
1. **No mobile focus-positioning behaviour on any search field:**
   - Page-level search inputs start mid-viewport on mobile (`~180–200px` on `/search`, `~340–400px` on `/what-can-i-cook`, and far below the fold on Settings pages). When tapped, mobile browsers either leave the input low in the viewport or only scroll enough to keep the input cursor barely above the keyboard — leaving little or zero vertical room below the input for suggestions.
2. **Hardcoded dropdown `max-height` values ignoring `visualViewport`:**
   - `GlobalSearchBox.tsx:189` hardcodes `max-h-96` (`384px`) and `IngredientInputPanel.tsx:176` hardcodes `max-h-80` (`320px`). When the mobile virtual keyboard reduces visible viewport height (`visualViewport.height`) to `~300–450px`, fixed heights push lower suggestions behind the keyboard and break internal scroll reachability.
3. **Stacking-context (`z-index`) collision with `RootLayout` bottom chrome (`MobileBottomNav` & `ActiveCookingSessionBar`):**
   - `GlobalSearchBox.tsx:189` (`z-[var(--z-nav)]` = `30`) and `IngredientInputPanel.tsx:176` (`z-30`) share the **exact same `z-index` (`30`)** as `RootLayout.tsx:81` (`fixed inset-x-0 bottom-0 z-[var(--z-nav)]`), which renders **later** in the DOM tree than `<main>`. On browsers where fixed bottom chrome shifts upward with the keyboard (or remains visible below the input), `MobileBottomNav` paints **over** the suggestion dropdown!
4. **Overlay (`BottomSheet` & `Dialog`) keyboard obstruction & scroll-lock conflict:**
   - `BottomSheet.tsx:48, 65` (`fixed inset-0 flex items-end`, `max-h-[85dvh]`) and `Dialog.tsx:61, 78` (`fixed inset-0 flex items-center justify-center`, `max-h-[90dvh]`) sit inside `fixed inset-0` while `useOverlayBehavior.ts:24` locks `document.body.style.overflow = 'hidden'`.
   - On iOS Safari and modern Android Chrome (`resizes-visual`), opening the virtual keyboard shrinks `window.visualViewport.height` (and shifts `offsetTop` on iOS) **without** shrinking `100dvh` or `fixed inset-0`. Consequently, `BottomSheet` remains anchored behind the keyboard, centered `Dialog` extends behind the keyboard, and `window.scrollTo` has no effect because scrolling occurs inside the overlay's own `overflow-y-auto` body.
5. **Raw `<input type="search">` exception in `FilterControls.tsx:191`:**
   - Does not use `SearchInput`, sits near the bottom of the mobile filter `BottomSheet` body, and has no scroll-into-view handling on focus.
6. **Outside-dismissal listener uses `mousedown` instead of `pointerdown`** in `GlobalSearchBox.tsx:93` and `IngredientInputPanel.tsx:84`, and suggestion scroll containers lack `overscroll-contain` (allowing touch-scroll bounce to drag the page behind the dropdown).

---

## 5. Proposed Implementation Approach (Requirements A–D)

### Requirement A — `InstructionWorkspace.tsx` (`max-sm:` Mobile-Only)
- Keep `size="lg"` and every existing desktop class untouched on `>=640px`.
- Apply strictly `<640px` (`max-sm:`) classes on `step-status-controls` (`L178`) and its 4 action buttons:
  - Container: `flex flex-wrap items-center gap-2.5 max-sm:gap-2 border-t border-[var(--color-border-subtle)] pt-4 max-sm:pt-3.5`
  - Pending pair (`Finish This Step` + `Skip This Step`) & Skipped pair (`Finish This Step` + `Undo skip`):
    - `max-sm:min-h-10 max-sm:flex-1 max-sm:rounded-[var(--radius-md)] max-sm:px-2.5 max-sm:py-2 max-sm:text-[13px] max-sm:leading-tight max-sm:whitespace-nowrap max-sm:[&>span]:inline-flex max-sm:[&>span]:items-center max-sm:[&>span]:justify-center max-sm:[&>span]:gap-1.5`
    - Icons: `className="h-4 w-4 max-sm:h-3.5 max-sm:w-3.5 max-sm:shrink-0"`
  - Completed button (`Undo completion`): same compact mobile height/padding/typography/inline-icon alignment with `max-sm:flex-none`.
- **Width verification:** On `360px` (`288px` inner width), `Finish This Step` (~`141px`) + `Skip This Step` (~`126px`) + `8px` gap = `275px <= 288px` (clean single-row side-by-side at `40px` height across `360px`, `390px`, `430px`; clean `flex-wrap` with zero overflow at `320px`).

### Requirement B — `SearchPage.tsx`, `ActiveFilterChips.tsx`, `SortSelect.tsx` (`max-sm:` Mobile-Only, Finalized U3-Q3 A)
- **`Filters` & `My preferences` buttons (`SearchPage.tsx:220–240`):**
  - `className="lg:hidden max-sm:min-h-9 max-sm:w-auto max-sm:shrink-0 max-sm:gap-1.5 max-sm:px-3 max-sm:py-1.5 max-sm:text-xs"` with icon `h-4 w-4 max-sm:h-3.5 max-sm:w-3.5`.
  - Toolbar row (`L219`): `max-sm:gap-2`.
- **`SortSelect` (`SortSelect.tsx:22, 30`):**
  - Label: `max-sm:text-xs`; `<select>`: `max-sm:min-h-9 max-sm:px-2.5 max-sm:py-1.5 max-sm:text-xs` (all mobile toolbar controls align at `36px`).
- **`ActiveFilterChips` (`ActiveFilterChips.tsx:104–128`):**
  - Wrapper: `max-sm:gap-1.5`.
  - Pill: `max-sm:min-h-7 max-sm:max-w-full max-sm:gap-1 max-sm:py-0.5 max-sm:pr-0.5 max-sm:pl-2.5 max-sm:text-[11px] max-sm:leading-tight` (label `max-sm:truncate`).
  - Remove `×` button: `max-sm:min-h-6 max-sm:min-w-6` (`24×24px` WCAG 2.2 AA 2.5.8 target) with `<X className="h-3.5 w-3.5 max-sm:h-3 max-sm:w-3" />`.
  - `Clear All`: `className="max-sm:min-h-7 max-sm:px-2 max-sm:py-1 max-sm:text-xs"`.

### Requirement C — `CategoryBrowser.tsx` (Finalized Nested C-1, Strictly `<640px`)
- Reuse existing `useMediaQuery('(max-width: 639px)', false)` so **only** the active viewport branch renders (no CSS-only `hidden sm:block` dual DOM).
- **Desktop (`isMobile === false`, `>=640px` and default jsdom):** Renders the exact existing desktop `tablist`/`tabpanel` branch unchanged (`isExpanded` defaults `true`, full roving keyboard navigation intact).
- **Mobile (`isMobile === true`, `<640px`):**
  - State: `isMobileSectionOpen` initialized to `false`, and `expandedMobileIds` initialized to `new Set<string>()`.
  - Default collapsed render (`~44px` compact disclosure button): `Browse by Category` + count badge (`14 categories`, plus total selected count badge if `> 0`) + chevron, with `aria-expanded={isMobileSectionOpen}` and `aria-controls={mobileSectionId}`.
  - Expanding master `Browse by Category` conditionally renders the 14 category headers, **all 14 of which start individually collapsed (`aria-expanded="false"`)**.
  - Tapping any category toggles only its ID in `expandedMobileIds` (independent multi-open support; toggling ingredient chips inside an open category keeps it open per Blueprint §5.3).
  - **Navigation/remount:** Unmounting/remounting resets both `isMobileSectionOpen` (`false`) and `expandedMobileIds` (empty), while `useWhatCanICook`'s in-memory session preserves selected ingredients.
  - **Viewport resize across `640px`:** Resizing desktop → mobile mounts the collapsed mobile view cleanly; resizing mobile → desktop mounts the desktop `tablist`/`tabpanel` cleanly.

### Requirement D — Mobile Search Focus & Suggestions Visibility (Strictly `<640px`)

#### D1. Shared Viewport Hook — `src/hooks/useVisualViewport.ts`
- Guards activation behind `isMobile && enabled` (`useMediaQuery('(max-width: 639px)', false)`). On desktop (`>=640px`), attaches **zero** event listeners and returns `null`.
- Tracks `{ height, offsetTop, isKeyboardOpen, keyboardInset }` dynamically from `window.visualViewport` (`resize` & `scroll` listeners coalesced via `requestAnimationFrame`):
  - Computes baseline viewport height while keyboard is closed (updated on orientation change / large width change).
  - Detects keyboard open purely from real viewport reduction (`window.innerHeight - (vv.height + vv.offsetTop) > 100`) — **never assumes a fixed keyboard pixel height**.
  - **Graceful fallback** when `window.visualViewport` is unsupported: returns `{ height: window.innerHeight, offsetTop: 0, isKeyboardOpen: false, keyboardInset: 0 }`.

#### D2. Shared Mobile Search Focus Hook — `src/hooks/useMobileSearchFocus.ts`
- Opt-in hook applied **only** to the 9 audited search/autocomplete/live-filter controls (never ordinary text inputs).
- Returns `{ isFocused, onFocus, onBlur, suggestionMaxHeight, isMobileFocused }`.
- **Single-shot focus positioning (zero per-keystroke jumping):**
  - Tracks an internal `hasPositionedForFocusRef` boolean reset only on `blur`.
  - On `focus` (when `isMobile === true`):
    1. Detects enclosing scroll context:
       - **Overlay mode** (element sits inside `[role="dialog"]` with an ancestor having `overflow-y: auto|scroll`): scrolls that ancestor container so the search input wrapper sits `12px` from the top of the overlay scroll area (`scrollContainer.scrollTo({ top: targetTop, behavior })`).
       - **Page mode** (Explore, Search, What Can I Cook?, Settings): measures the actual sticky `<header>` bottom (`document.querySelector('header')?.getBoundingClientRect().bottom ?? 0`) + `12px` clearance, computes `targetScrollY = window.scrollY + wrapperRect.top - topClearance`, and scrolls `window` cleanly into place (clamped to `>= 0`).
    2. **One-time keyboard-open settle:** When `visualViewport` fires its keyboard-open `resize` within the active focus session (e.g. ~100–450ms after tap on iOS Safari / Android Chrome), checks if the focused wrapper drifted outside the target top band (`top < topClearance - 8 || top > topClearance + 48`). If so, performs **one** corrective alignment and marks settled. **Typing (`onChange`) NEVER triggers scrolling.**
    3. **Motion preference:** Uses `behavior: prefersReducedMotion ? 'auto' : 'smooth'` on initial focus and `'auto'` on keyboard-settle to avoid fighting iOS Safari's native keyboard scroll animation.
- **Dynamic suggestion list `max-height` above the keyboard:**
  - While `isMobile && isFocused` (recomputed on `visualViewport` resize/scroll and when dropdown opens — never forcing a page scroll):
    - `visibleBottom = vv.offsetTop + vv.height`
    - `inputBottom = wrapperRef.current.getBoundingClientRect().bottom`
    - `availableSpace = Math.floor(visibleBottom - inputBottom - 16)` (16px breathing room above keyboard)
    - Returns `suggestionMaxHeight = Math.max(120, Math.min(availableSpace, 420))` (applied as inline `style={{ maxHeight: `${suggestionMaxHeight}px` }}` ONLY on mobile while active).
  - On desktop (`>=640px`) or after blur/keyboard dismissal, `suggestionMaxHeight` is `undefined`, restoring default CSS heights (`max-h-96`, `max-h-80`, `max-h-60`, `max-h-72`) with **zero unwanted scroll jumps**.

#### D3. Component-by-Component Integration Strategy
1. **`GlobalSearchBox.tsx` (Explore & SearchPage — #1A, #1B):**
   - Connects `useMobileSearchFocus` to `wrapperRef`.
   - Applies `style={suggestionMaxHeight ? { maxHeight: `${suggestionMaxHeight}px` } : undefined}` to the `role="listbox"` popover (`L189`), adds `max-sm:z-40 overscroll-contain` (prevents `MobileBottomNav` `z-30` overlap & page scroll bleed), and switches outside-click listener to `pointerdown` for reliable touch dismissal.
   - Preserves `onMouseDown={(e) => e.preventDefault()}` on options, full keyboard navigation (`ArrowDown`/`ArrowUp`/`Enter`/`Escape`), and Explore's desktop focus expansion (`sm:max-w-md` ↔ `sm:max-w-3xl`).
2. **`IngredientInputPanel.tsx` (What Can I Cook? — #2):**
   - Connects `useMobileSearchFocus` to the search wrapper `div` (`L144`).
   - Applies dynamic `suggestionMaxHeight`, `max-sm:z-40 overscroll-contain`, and `pointerdown` outside-dismissal on the `role="listbox"` popover (`L176`).
   - Preserves ambiguous disambiguation, manual entry, alias display, and keyboard controls.
3. **`SearchInput.tsx` (Shared Search Primitive):**
   - Adds optional prop `mobileFocusScroll?: boolean` (default `false` so nothing changes implicitly) and forwards `onFocus` / `onBlur` cleanly without breaking any existing consumer or `Overlays.test.tsx`.
4. **Inline Page Filter Searches (`CookingPreferencesPage.tsx:216` [#3] & `AllergiesSettingsPage.tsx:362` [#4]):**
   - Attach `useMobileSearchFocus` on their search-block wrapper refs (`CookingPreferencesPage` also applies dynamic mobile `maxHeight` to the regional-cuisines scrollable pill box at `L223`, and `AllergiesSettingsPage` ensures matching dictionary chips stay scrollable & visible above the keyboard without clipping).
5. **Overlay Keyboard Adaptation (`BottomSheet.tsx` & `Dialog.tsx` — strictly `<640px` mobile-only):**
   - Both components read `useVisualViewport(isOpen)` when `isMobile === true`.
   - When `isKeyboardOpen` is true on mobile:
     - The portal fixed wrapper (`BottomSheet.tsx:48`, `Dialog.tsx:61`) pins its visible box to `top: vv.offsetTop`, `height: vv.height`, `bottom: auto` (so the entire sheet/dialog sits **above** the iOS/Android virtual keyboard rather than behind it!).
     - The inner sheet/dialog adjusts its max height cleanly (`max-h-[calc(100%-0.75rem)]`), and `Dialog` aligns toward the top (`items-start pt-3`) while the keyboard is open so the header, search input, and recipe list stay maximally visible above the keyboard.
     - When the keyboard closes, inline viewport positioning clears cleanly and normal `BottomSheet`/`Dialog` geometry restores without jumps.
   - Inside these overlays, the 4 overlay search fields — `FilterControls.tsx:191` (**raw `<input type="search">`**, #5), `RecipePickerDialog.tsx:64` (#6), `AddRecipesToCollectionPanel.tsx:123` (#7), and `AddMealPanel.tsx:263` (#8) — attach `useMobileSearchFocus` (overlay mode) so focusing scrolls the search input to the top of the overlay's internal scroll body and keeps filtered options visible directly beneath it.

---

## 6. Mobile-Only Isolation & Browser Compatibility Strategy

### 6.1 Strict Mobile-Only Isolation (`<640px`)
- **Requirements A & B:** Exclusively Tailwind v4 `max-sm:` (`@media (width < 40rem)`). Zero CSS rules match at `>=640px`.
- **Requirements C & D:** Gated by existing `useMediaQuery('(max-width: 639px)', false)`. When `isMobile === false` (`>=640px`, desktop, tablet, and default jsdom), Requirement C renders the unchanged desktop branch and Requirement D attaches **zero** `visualViewport` listeners, performs **zero** scrolling, and applies **zero** inline `maxHeight` or overlay positioning styles.

### 6.2 Cross-Browser Compatibility (iOS Safari, Android Chrome, & Fallbacks)
- **iOS Safari (iOS 15–18+):** Supports `window.visualViewport` (`height`, `offsetTop`, `resize`, `scroll`). Because iOS Safari does NOT shrink `fixed inset-0` or `dvh` when the virtual keyboard opens and may pan the visual viewport (`offsetTop > 0`), pinning mobile overlays to `top: vv.offsetTop` + `height: vv.height` and computing dropdown `maxHeight` from `vv.offsetTop + vv.height - inputRect.bottom` directly solves iOS Safari keyboard obstruction.
- **Android Chrome (Chrome 108+ default `resizes-visual` and legacy `resizes-content`):** Works seamlessly under both modes because `availableSpace` is always derived from live `visualViewport.height + offsetTop` minus live `getBoundingClientRect().bottom` (zero fixed keyboard-height assumptions).
- **Fallback (browsers without `window.visualViewport`):** Falls back gracefully to `window.innerHeight`, still scrolls the focused search input near the top of the viewport/overlay container, and bounds suggestion lists to a safe viewport-proportional scrollable height (`max-h-[45vh]`) so suggestions remain usable.

### 6.3 Accessibility & Focus Preservation
- Preserves native input focus, text caret/selection position, screen-reader combobox semantics (`role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, `aria-autocomplete="list"`), `ArrowUp`/`ArrowDown`/`Enter`/`Escape` keyboard navigation, and `useOverlayBehavior` focus trap / Escape clear-before-close (`Overlays.test.tsx`).
- Respects `prefers-reduced-motion: reduce` (instant scroll instead of smooth scroll).
- Uses `overscroll-contain` on scrollable suggestion lists so touch scrolling inside suggestions does not hijack page scrolling.

---

## 7. Desktop Regression Protection Strategy

1. **Zero shared desktop-style mutations:** `Button.tsx`, `SidePanel.tsx`, `tokens.css`, `globals.css`, and all `>=640px` classes stay untouched.
2. **Automated desktop checks across `1024×768`, `1280×800`, and `1440×900`:**
   - **Cooking Studio:** `finish-step-button` & `skip-step-button` preserve exact desktop `size="lg"` font size (`16px`), padding, and layout.
   - **Search:** Desktop sticky sidebar unchanged, mobile `Filters` button hidden (`lg:hidden`), `ActiveFilterChips` keeps `min-h-9` (`36px`) and `12px` font, `SortSelect` keeps `min-h-11` (`44px`), `GlobalSearchBox` keeps `max-h-96` and zero scroll-on-focus jumps.
   - **What Can I Cook?:** Desktop `Browse by Category` starts expanded with `role="tablist"`, 14 tabs, `Vegetables` `role="tabpanel"` visible, roving keyboard navigation passing, and `IngredientInputPanel` keeps `max-h-80` with zero scroll-on-focus jumps.
   - **Explore & Overlays:** Desktop Explore expanding hero search (`sm:max-w-md` ↔ `sm:max-w-3xl`), `Dialog`, and `SidePanel` remain 100% unchanged.

---

## 8. Potential Regressions & Mitigations

| Risk / Potential Regression | Mitigation |
|---|---|
| **Repeated page jumps while typing** | Guard focus positioning with `hasPositionedForFocusRef` per focus session; `onChange` never invokes scrolling. |
| **iOS Safari smooth-scroll race against native keyboard scroll** | Use single settle adjustment on `visualViewport` `resize` with instant `'auto'` scroll and a tolerance band (`-8px` to `+48px`), avoiding jittery oscillation. |
| **Explore hero focus interaction** | On desktop (`>=640px`), `useMobileSearchFocus` is completely inactive so Explore's `sm:max-w-md` → `sm:max-w-3xl` animation is untouched; on mobile (`<640px`), hero search is already `w-full`. |
| **Narrow `320px` overflow on Cooking Studio buttons (Req A)** | Retain `flex-wrap` on `step-status-controls` so `360`/`390`/`430px` stay single-row side-by-side while `320px` wraps cleanly with zero horizontal overflow. |
| **Mobile `BottomSheet`/`Dialog` Escape-clear & focus trap (`Overlays.test.tsx`)** | Do not alter `useOverlayBehavior` focus trapping or `SearchInput`'s `Escape` stop-propagation when non-empty. |
| **Desktop Cooking Studio icon note (Req A)** | `InstructionWorkspace.tsx` passes icons inside `children` (not `leadingIcon`), so Tailwind v4 `svg { display: block }` stacks icons above labels on desktop too. Scoping inline-flex alignment strictly to `max-sm:` keeps desktop 100% visually unchanged. |

---

## 9. Updated Comprehensive Testing & Device-Verification Plan

### 9.1 Viewport Matrix
- **Mobile widths:** `320×568` (WCAG 1.4.10 Reflow), `360×800`, `390×844`, `430×932`
- **Desktop widths:** `1024×768`, `1280×800`, `1440×900`

### 9.2 Automated Tests (Vitest + Playwright Chromium + Accessibility + Build)

1. **Vitest Unit & Component Tests (`npm run check`):**
   - **`src/hooks/useMobileSearchFocus.test.tsx` (New):**
     - Verifies zero scroll / zero `visualViewport` listener attachment on desktop (`matchMedia -> false`).
     - Verifies page-mode scroll-into-view on mobile focus (`matchMedia -> true`) accounting for sticky `<header>` height.
     - Verifies overlay-mode scrolls nearest `overflow-y-auto` ancestor inside `[role="dialog"]` rather than `window`.
     - Verifies multi-character typing (`onChange`) triggers **zero** additional scroll calls.
     - Verifies dynamic `suggestionMaxHeight` calculation with mocked `window.visualViewport` (keyboard open & closed) and graceful fallback when `window.visualViewport` is undefined.
     - Verifies `prefers-reduced-motion: reduce` uses `'auto'` scroll behaviour.
   - **`CookingStudioPage.test.tsx` (Req A):** Verifies `max-sm:` compact classes, labels, icons, actions, disabled states, and preserved desktop `size="lg"`.
   - **`FilterControls.test.tsx` & `SearchPage.test.tsx` (Req B & D):** Verifies compact mobile classes on `Filters`, `My preferences`, `SortSelect`, `ActiveFilterChips`, `Clear All`, plus preserved filter/remove/clear callbacks and Specific Cuisine raw `<input type="search">` focus handling.
   - **`WhatCanICookPage.test.tsx` (Req C & D):**
     - With mocked mobile `matchMedia('(max-width: 639px)') -> true`: verifies master `Browse by Category` button starts `aria-expanded="false"`, zero desktop `role="tabpanel"` exists in DOM, opening master reveals 14 category buttons all with `aria-expanded="false"`, expanding two categories independently keeps both open, selecting an ingredient chip keeps its category open, and remount restores collapsed default state.
     - With desktop `matchMedia -> false` (and default jsdom): verifies desktop `tablist`/`tabpanel` stays expanded by default with full roving keyboard navigation.
   - **`GlobalSearchBox.test.tsx` & `Overlays.test.tsx` (Req D):** Verifies suggestion selection, `ArrowDown`/`ArrowUp`/`Enter`/`Escape`, non-empty Escape clearing inside overlays, and focus preservation.

2. **Playwright Chromium Automated E2E (`tests/e2e/ux-refinement.spec.ts` + full E2E suite):**
   - **Req A (`320`, `360`, `390`, `430` + desktop `1024`, `1280`, `1440`):** Asserts `finish-step-button` and `skip-step-button` are side by side on one line (`|y1 - y2| <= 4px`) with compact height (`36–46px`) on `360`/`390`/`430`, zero overflow at `320`, and unchanged desktop dimensions.
   - **Req B (`320`, `360`, `390`, `430` + desktop `1024`, `1280`, `1440`):** Asserts compact content-sized `Filters` button, aligned `My preferences` & `SortSelect`, compact naturally-wrapping active cuisine/filter pills (`height <= 32px`, `×` button `>= 24×24px`), working single-chip removal & `Clear All`, and unchanged desktop toolbar/pills.
   - **Req C (`320`, `360`, `390`, `430` + resize `390 <-> 1280`):** Asserts master `Browse by Category` starts collapsed (`aria-expanded="false"`), zero `role="tabpanel"` in DOM on mobile, expanding master reveals 14 collapsed categories (`aria-expanded="false"`), independent multi-category expand/collapse, chip selection keeps category open, Back navigation resets categories to collapsed while keeping selected ingredients, and resizing to `1280px` renders desktop expanded tablist cleanly.
   - **Req D (Automated browser simulation across `320`, `360`, `390`, `430` + desktop `1024`, `1280`, `1440`):**
     - **Page search fields (`/`, `/search`, `/what-can-i-cook`, `/settings/preferences`, `/settings/allergies`):** Focus search field on mobile → assert field scrolls near top below sticky `<header>` → type multiple characters (`"pa"`, `"pan"`, `"paneer"` / `"al"`, `"aloo"`) and assert `window.scrollY` stays stable (no repeated jumps per keystroke) → test short and long suggestion lists → assert dropdown `role="listbox"` sits directly below input, is internally scrollable (`scrollHeight > clientHeight` when long), renders above `MobileBottomNav` (`z-index`), and selecting an item works while preserving focus/cursor.
     - **Simulated virtual-keyboard viewport shrink:** Simulate keyboard open via `visualViewport` override / reduced viewport height (`390×420` open ↔ `390×844` closed) and verify dropdown `maxHeight` adapts dynamically so suggestions stay within visible height and restore cleanly on keyboard dismissal without unwanted jumps.
     - **Overlay search fields:** Open Search mobile `Filter Recipes` sheet (`FilterControls` Specific Cuisine), Cookbook `RecipePickerDialog`, Cookbook `AddRecipesToCollectionPanel`, and Meal Planner `AddMealPanel` on `390×844` → focus search field → verify input scrolls to top of overlay scroll body, filtered results remain visible and scrollable beneath it, and typing works smoothly.
     - **Desktop (`1024`, `1280`, `1440`):** Focus all search fields and assert **zero** scroll-on-focus jumps, unchanged dropdown heights, and unchanged Explore expanding hero search.
   - **Accessibility & Full Project Gates:**
     - `tests/e2e/accessibility.spec.ts` (`@axe-core/playwright` WCAG 2.2 AA zero violations on mobile & desktop, plus WCAG 1.4.10 `320px` zero horizontal overflow).
     - `npm run check` (TypeScript, ESLint, Prettier, Vitest, Vite production build), `npm run test:e2e:chromium`, and `git diff --check`.

### 9.3 Scenarios Requiring Real-Device Verification (Manual Checklist)
Desktop Chromium Playwright cannot instantiate genuine OS virtual keyboards or iOS WebKit rubber-band viewport physics. The following scenarios must be verified on physical devices (or Xcode iOS Simulator / Android Emulator) after automated tests pass:

| # | Real-Device Verification Scenario | Target Devices / Browsers | Pass Criterion |
|---|---|---|---|
| **RD-1** | Tap search on `/search` and `/what-can-i-cook` with real software keyboard opening | iOS Safari (iPhone) & Android Chrome | Input smoothly settles just below sticky header; suggestions appear immediately beneath input with maximum visible items above keyboard. |
| **RD-2** | Scroll long suggestion list (`"a"`, `"pa"`, `"masala"`) with finger while keyboard stays open | iOS Safari & Android Chrome | Suggestion list scrolls smoothly inside itself without dismissing keyboard or dragging background page (`overscroll-contain`). |
| **RD-3** | Type 6–10 characters continuously + backspace + tap mid-word to move cursor | iOS Safari & Android Chrome | Zero page jumping, zero focus loss, cursor position preserved. |
| **RD-4** | Open mobile `Filters` bottom sheet → scroll down → tap `Filter cuisines…` (`FilterControls.tsx:191`) | iOS Safari & Android Chrome | BottomSheet lifts cleanly above OS keyboard; cuisine search scrolls to top of sheet body; matching checkboxes remain visible & tappable. |
| **RD-5** | Open `RecipePickerDialog`, `AddRecipesToCollectionPanel`, `AddMealPanel`, and Settings searches | iOS Safari & Android Chrome | Dialog/sheet stays above keyboard; search input and live matches stay visible and scrollable. |
| **RD-6** | Dismiss software keyboard via Done / Back / outside tap, and rotate portrait ↔ landscape | iOS Safari & Android Chrome | Normal page/overlay layout and scrolling restore cleanly with zero stuck offset or blank gaps. |

---

## 10. Clear Implementation Sequence (Upon Authorization)

1. **Step 1 — Shared Mobile Viewport & Search Focus Hooks:** Implement `src/hooks/useVisualViewport.ts` and `src/hooks/useMobileSearchFocus.ts` + unit tests (`src/hooks/useMobileSearchFocus.test.tsx`).
2. **Step 2 — Requirement A (`InstructionWorkspace.tsx`):** Apply `max-sm:` compact button styling, horizontal icon/label alignment, `whitespace-nowrap`, and balanced side-by-side layout.
3. **Step 3 — Requirement B (`SearchPage.tsx`, `ActiveFilterChips.tsx`, `SortSelect.tsx`):** Apply finalized `U3-Q3 Option A` compact `max-sm:` styling across `Filters`, `My preferences`, `SortSelect`, active pills, and `Clear All`.
4. **Step 4 — Requirement C (`CategoryBrowser.tsx`):** Implement finalized `U3-Q1 Option C-1` nested accordion on `<640px` using existing `useMediaQuery('(max-width: 639px)', false)` with zero CSS-hidden desktop DOM.
5. **Step 5 — Requirement D (Overlays & All 9 Search Fields):**
   - Update `BottomSheet.tsx` and `Dialog.tsx` for `<640px` `visualViewport` keyboard adaptation.
   - Update `SearchInput.tsx`, `GlobalSearchBox.tsx`, and `IngredientInputPanel.tsx` (focus positioning, dynamic `suggestionMaxHeight`, `max-sm:z-40`, `overscroll-contain`, `pointerdown`).
   - Connect `useMobileSearchFocus` to `FilterControls.tsx:191`, `CookingPreferencesPage.tsx:216`, `AllergiesSettingsPage.tsx:362`, `RecipePickerDialog.tsx:64`, `AddRecipesToCollectionPanel.tsx:123`, and `AddMealPanel.tsx:263`.
6. **Step 6 — Full Automated Verification & Real-Device Checklist:** Update Vitest & Playwright suites across all mobile (`320`, `360`, `390`, `430`) and desktop (`1024`, `1280`, `1440`) viewports, run `npm run check`, `npm run test:e2e:chromium`, `accessibility.spec.ts`, and `git diff --check`.

---

## 11. Blueprint Amendment Assessment & Open Technical Questions

### 11.1 Blueprint Amendments
- **None required** across Requirements A, B, C, or D:
  - **Req A (§8.2):** Preserves approved labels, colours, and actions; mobile dimensions are pure responsive ergonomics.
  - **Req B (§5.2):** Preserves OR/AND multi-select filtering, active chips, and `Clear All`; mobile compactness is pure responsive presentation.
  - **Req C (§5.3 `[183]`):** Already covered under `BA-UX-04` (`<640px` collapsed-default independent categories so search and results remain immediately reachable; desktop `>=640px` expanded).
  - **Req D (§4.1 / §5.2 / §5.3):** Mobile focus scroll-into-view and dynamic viewport-aware suggestion sizing above the virtual keyboard are pure responsive usability enhancements preserving all approved search behaviour.

### 11.2 Remaining Technical Notes / Optional Clarifications
- **No blocking open questions remain** — all three Unit 3 decisions (`U3-Q1: C-1`, `U3-Q2: A`, `U3-Q3: A`) are finalized and Requirement D's complete behaviour is fully specified.
- **Technical note on `ActiveCookingSessionBar` + `MobileBottomNav` during search focus:** Raising active mobile suggestion popovers (`GlobalSearchBox`, `IngredientInputPanel`) to `max-sm:z-40` guarantees they always render above `MobileBottomNav` (`z-30`) even on Android browsers where fixed bottom chrome shifts up with the keyboard, while staying below overlays (`z-50`) and toasts (`z-60`).
- **Technical note on physical-device validation:** Automated Playwright tests will validate scroll positioning, keystroke stability, simulated keyboard viewport contraction, overlay scrolling, stacking order, and desktop non-regression; final iOS Safari / Android Chrome OS-keyboard feel should be spot-checked on a real device using the Section 9.3 checklist.
