# Stage 10 — Cross-Browser Compatibility & Real-IndexedDB Verification Report

- **Project:** Cooking Buddy V1.0
- **Stage / Milestone:** Stage 10 — Integration & Release Preparation (Milestone M9)
- **Date:** 18 December 2026
- **Branch:** `feature/stage-10-integration-release-prep`
- **Verification Environment:** macOS 27.2.1 (Build 26B131), Node.js `v24.19.0`, npm `11.17.0`, Playwright `1.65.2`, Vite production build (`npm run build` + `vite preview` on `http://127.0.0.1:4173`)

---

## 1. Automated Cross-Browser Verification Matrix

| Browser / Engine | Verification Method | Result | Notes & Findings |
| :--- | :--- | :--- | :--- |
| **Chromium (Desktop Chrome emulation)** | Automated Playwright (`--project=chromium`, 12 spec files) | **37 / 37 PASSED** | Full Stages 1–10 E2E journeys, real IndexedDB `Blob` persistence/decode, `S9-D4` JSON backup exclusion, Recently Deleted reload/restore, cross-tab cooking session takeover, WCAG 2.2 AA accessibility, responsive & performance checks, zero console/page/HTTP errors. |
| **WebKit (Desktop Safari engine emulation)** | Automated Playwright (`--project=webkit`, 12 spec files, WebKit 27.2 / `webkit-2388`) | **37 / 37 PASSED** | Full Stages 1–10 E2E journeys passed after fixing 3 real WebKit compatibility issues (Section 2). Real disk-backed IndexedDB `Blob` cover persistence, reload decoding, `S9-D4` exclusion, revert, WCAG 2.2 AA, and responsive/performance checks verified (`webkit.launchPersistentContext` for disk-backed IDB Blob). |
| **Firefox (Playwright `firefox-1572` / Mozilla Firefox 159.0)** | Automated Playwright (`--project=firefox`) | **BLOCKED (Environment / Binary Launch)** | Playwright's `firefox-1572` Nightly binary exits immediately with `Could not find profile folder.` on macOS 27.2.1 (Build 26B131) before launching any page (verified with both `firefox.launch` and `firefox.launchPersistentContext`). **Not claimed passed; included in Section 4 manual checklist.** |
| **Native macOS Safari** | Manual Verification Required (`D4`) | **Pending Manual Sign-Off** | WebKit engine automated suite passed `37/37`; native macOS Safari (including Web Audio autoplay, `Notification` permission, `navigator.storage.persist()`, and Private Browsing) requires manual execution (Section 4.1). |
| **Microsoft Edge (Latest)** | Manual Verification Required (`D4`) | **Pending Manual Sign-Off** | Shares Chromium engine (automated Chromium passed `37/37`); native Edge execution requires manual verification (Section 4.2). |
| **Brave Browser (Latest, Shields ON)** | Manual Verification Required (`D4`) | **Pending Manual Sign-Off** | Installed locally (`/Applications/Brave Browser.app`); shares Chromium engine, but Brave Shields storage/fingerprinting protections must be manually verified (Section 4.3). |

---

## 2. Real Cross-Browser Defects Discovered & Resolved in Stage 10

1. **WebKit / Safari `RecipeCard` Stretched-Link Hit-Testing (`src/components/recipe/RecipeCard.tsx`)**
   - **Symptom:** On WebKit, clicking the recipe placeholder illustration area of a `RecipeCard` failed to trigger navigation because `line-clamp-2` (`overflow: hidden`) on `<h3>` and `display: inline` on `<Link>` prevented WebKit from hit-testing the `<Link>` `after:absolute after:inset-0` overlay over the full card surface.
   - **Fix:** Moved `line-clamp-2` / `truncate` onto a child `<span>` inside `<Link>`/`<button>` and applied `block` layout to the interactive trigger (`<Link>` / `<button>`), preserving the Favourite button's `z-10` isolation.
   - **Verification:** Confirmed passing in both Chromium and WebKit (`tests/e2e/discovery.spec.ts`).

2. **WebKit / Safari IndexedDB `Blob` Handling & Private Browsing Safeguard (`CollectionFormDialog.tsx`, `collectionsRepository.ts`, `src/database/errors.ts`)**
   - **Symptom:**
     - WebKit can reject raw `<input type="file">` `File` handles when stored directly in IndexedDB.
     - In WebKit ephemeral sessions (equivalent to **Safari Private Browsing**), WebKit's in-memory IndexedDB backing store rejects `Blob` writes with `UnknownError: Error preparing Blob/File data to be stored in object store`.
   - **Fix:**
     - Materialized clean detached in-memory `Blob` instances (`new Blob([await file.arrayBuffer()], { type: file.type })`) before opening Dexie transactions in `CollectionFormDialog.tsx` and defensively in `collectionsRepository.ts` (`materializeBlobForIndexedDb`).
     - Added detection in `normalizeDatabaseError()` (`src/database/errors.ts`) and `formatErrorMessage()` (`useCookbookData.ts`) so Safari Private Browsing displays a clear, non-destructive user message recommending a regular browser window or `Revert to Auto Collage`.
   - **Verification:**
     - Standard disk-backed WebKit IndexedDB `Blob` persistence, reload pixel decoding (`naturalWidth > 0`), `S9-D4` JSON backup exclusion, `>5 MB` rejection, and `Revert to Auto Collage` verified end-to-end via `webkit.launchPersistentContext` in `tests/e2e/cross-browser-storage.spec.ts`.
     - Ephemeral WebKit Private Browsing fallback verified in `tests/e2e/cookbook.spec.ts` and unit-tested in `tests/integration/database.test.ts`.

3. **React 19 StrictMode / WebKit `CollectionCover` Object URL Lifecycle (`src/features/cookbook/components/CollectionCover.tsx`)**
   - **Symptom:** Creating a `Blob` URL inside `useMemo` and revoking it in `useEffect` cleanup could leave a revoked `blob:` URL active after React StrictMode double-invocation.
   - **Fix:** Replaced with a ref-counted `WeakMap<Blob, ManagedBlobUrlEntry>` store subscribed via `useSyncExternalStore` so object URLs are never created during render and stay valid across remounts until the final consumer unmounts.
   - **Verification:** Covered by React `<StrictMode>` unit test in `CookbookPage.test.tsx` and real-browser reload decode tests in `cross-browser-storage.spec.ts`.

4. **macOS WebKit Keyboard Navigation & Aborted Fetch Handling in E2E Tests**
   - Updated `tests/e2e/shell.spec.ts` to use `Alt+Tab` on macOS WebKit (matching macOS Safari's default "Press Option+Tab to highlight links" keyboard preference).
   - Updated `tests/e2e/cooking-studio.spec.ts` to wait for `networkidle` before rapid route teardown so WebKit does not log synthetic aborted fetch errors.

---

## 3. Real-Browser IndexedDB, Quota & Network Integrity Coverage

Verified in `tests/e2e/cross-browser-storage.spec.ts` across both **Chromium** and **WebKit**:

- **Custom Cover `Blob` Storage:** Valid PNG `Blob` uploaded -> rendered & decoded (`img.complete && img.naturalWidth > 0`) -> full `page.reload()` -> retrieved from real IndexedDB & decoded again -> `>5 MB` file rejected non-destructively -> `Revert to Auto Collage` persisted across reload.
- **`S9-D4` JSON Backup Integrity:** Exported backup JSON verified to exclude binary `Blob` (`coverType: 'auto'`, `customCover: null`, `customCoverExcluded: true`, `excludedCustomCoverCount: 1`).
- **Recently Deleted 30-Day Recovery:** Soft-deleted favourite persisted in IndexedDB across reload on `/settings/data`, restored cleanly, and confirmed present in `/cookbook?tab=favourites`.
- **Zero-Error Core Route Sweep:** `/`, `/search?q=paneer`, `/what-can-i-cook`, `/meal-planner`, `/cookbook`, `/shopping-list`, `/settings`, `/settings/preferences`, `/settings/allergies`, `/settings/notifications`, `/settings/about` loaded with `0` console errors, `0` uncaught page errors, `0` failed network requests, and `0` HTTP `>=400` responses.

---

## 4. Manual Browser Verification Checklists (`D4`)

> **Important:** The checklists below have **not** been executed automatically and must be performed manually by the Product Owner (or designated QA tester) against `npm run preview` before final V1.0 production sign-off.

### 4.1 Native macOS Safari (Latest)

| # | Verification Area | Steps to Perform | Expected Outcome | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Direct Launch & Fonts | Open `http://127.0.0.1:4173/` in regular Safari window. | Explore loads directly with Playfair Display headings, Inter body text, Devanagari fallback on Hindi recipes, and zero console errors. | [ ] Pending |
| 2 | Full-Card Click & Search | Click a `RecipeCard` image, click its Favourite heart, search `"paneer"` and `"palak"`. | Card image opens Recipe Details; heart toggles without navigating; search/filters respond cleanly. | [ ] Pending |
| 3 | Real IndexedDB `Blob` Cover | In My Cookbook, create a collection with a JPEG/PNG/WebP cover `<5 MB`, reload Safari (`Cmd+R`), verify image renders, then revert to Auto Collage. | Custom cover persists and decodes across reloads; revert persists. | [ ] Pending |
| 4 | Safari Private Browsing | Open a Private Window, try uploading a custom cover image, and test core Explore/Search/Cook flows. | Clear Private Browsing message appears without crashing or losing collection form state; Auto Collage saves cleanly. | [ ] Pending |
| 5 | Cooking Studio Timers & Web Audio | Start cooking a recipe, create a 1-minute timer, let it expire; test Sound Preview in `/settings/notifications`. | Web Audio plays cleanly after user interaction (or falls back to visible alert + neon-blue glow if muted). | [ ] Pending |
| 6 | Reload Recovery & Active Cooking Bar | Navigate away from an active session to Explore/Settings, reload Safari, click `Resume Cooking`. | Full-width Active Cooking Bar persists and returns directly to the active step with timers intact. | [ ] Pending |
| 7 | Backup Export/Import & Storage | In `/settings/data`, check persistent storage status, export JSON backup, import in Merge mode. | Download succeeds with valid JSON; Merge import validates and commits cleanly. | [ ] Pending |

### 4.2 Microsoft Edge (Latest)

| # | Verification Area | Steps to Perform | Expected Outcome | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Direct Launch & Navigation | Open `http://127.0.0.1:4173/` and visit all 5 top-nav destinations + Profile/Settings. | All routes load cleanly with zero console errors and zero broken assets. | [ ] Pending |
| 2 | Discovery, Matching & Scaling | Search recipes, run What Can I Cook? (Quick + Detailed Mode), open Recipe Details and adjust servings `1–100`. | Deterministic results, clear quantity uncertainty messages, accurate scaling. | [ ] Pending |
| 3 | Cookbook & Custom `Blob` Cover | Create collection with custom cover image, add recipes, add note & private rating, reload Edge. | All IndexedDB records and custom cover `Blob` persist across reload. | [ ] Pending |
| 4 | Cooking Studio & Cross-Tab Lock | Open same cooking session in 2 Edge tabs; verify Tab 2 opens Read-Only and `Take Over` transfers ownership cleanly. | BroadcastChannel + Web Locks fencing works without data corruption. | [ ] Pending |
| 5 | Meal Planner, Settings & Backup | Plan meals, verify Explore Today's Meal Plan sync, request Notifications permission via explicit click, export/import backup. | Zero unsolicited permission prompts; backup export/import succeeds. | [ ] Pending |

### 4.3 Brave Browser (Latest — Shields ON)

| # | Verification Area | Steps to Perform | Expected Outcome | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Brave Shields Default Protection | Open `http://127.0.0.1:4173/` with **Brave Shields UP** (Standard & Aggressive trackers/fingerprinting). | Zero blocked local assets, zero broken fonts, zero third-party requests triggered. | [ ] Pending |
| 2 | IndexedDB & `Blob` Persistence | Save favourites, create collection with custom cover `Blob`, plan meals, reload Brave (and close/reopen tab). | Local IndexedDB and `Blob` covers persist cleanly under Shields; `navigator.storage.persist()` degrades gracefully if denied. | [ ] Pending |
| 3 | Cross-Tab Sync (`BroadcastChannel` / Web Locks) | Open Explore and My Cookbook (or two Cooking Studio tabs) in two Brave tabs under Shields. | Cross-tab favourite/meal-plan sync and Cooking Studio Read-Only / Take Over work cleanly (or fall back safely to IndexedDB claim). | [ ] Pending |
| 4 | Web Audio & Timer Notifications | Preview timer sounds in `/settings/notifications` and expire a Cooking Studio timer with Shields UP. | Web Audio chimes play (despite Brave fingerprinting randomization) or fall back cleanly to visual alert. | [ ] Pending |
| 5 | JSON Backup Download & Restore | Export JSON backup in `/settings/data`, verify file downloads cleanly, and restore via Merge mode. | Download and staged import succeed with zero console errors. | [ ] Pending |

### 4.4 Mozilla Firefox (Desktop Latest — Manual Verification Required Due to Playwright Binary Blocker)

| # | Verification Area | Steps to Perform | Expected Outcome | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | Core Routes & Fonts | Open `http://127.0.0.1:4173/` in Firefox Desktop; visit all 15 routes. | Zero console errors, Playfair Display + Inter load, responsive layouts render cleanly. | [ ] Pending |
| 2 | IndexedDB `Blob` & Backup | Create collection with custom cover `Blob`, reload Firefox, export/import JSON backup, test Recently Deleted restore. | Native `Blob` persists and decodes across reload; JSON backup excludes `Blob` per `S9-D4`. | [ ] Pending |
| 3 | Cooking Studio, Timers & Cross-Tab | Start session, run manual timers, reload recovery, test 2-tab Read-Only / Take Over. | Countdown timers recover paused at exact persisted remaining seconds; cross-tab fencing works cleanly. | [ ] Pending |
| 4 | Keyboard & Accessibility | Navigate with `Tab`, `Shift+Tab`, `Arrow` keys on tabs, `Escape` on dialogs/search. | Focus indicators clearly visible; dialogs trap and restore focus cleanly. | [ ] Pending |
