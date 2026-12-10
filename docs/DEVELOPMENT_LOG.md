# Cooking Buddy — Development Log

## Git Branch & Commit Policy

- `main`: stable production/release branch (never push automatically; merge only release-ready code after explicit product-owner approval).
- `develop`: integration branch for reviewed, tested features.
- `feature/*`: bounded stage/feature branches created from `develop`.
- Commit convention: Conventional Commits (`chore:`, `feat:`, `fix:`, `test:`, `docs:`).
- Milestone tags (e.g., `M1`) are created only after all included stages satisfy their formal exit gate (`M1` covers Stages 1 and 2).
- Never commit secrets, `.env` files, personal data, or machine-specific artifacts.

---

## Stage 1 — Project Foundation

- **Date:** 11 December 2026
- **Branch:** `feature/stage-1-project-foundation` (branched from `develop` at `f49ba0a`)
- **Status:** Implemented locally — awaiting Product Owner review before merge into `develop`

### Completed Work

1. **Environment & Peer Compatibility Verification**
   - Verified local runtime: Node.js `v24.19.0`, npm `11.17.0`, Python `3.13.5`.
   - Verified npm registry peer dependencies before locking versions:
     - `react@19.3.1`, `react-dom@19.3.1`, `typescript@~5.9.3`, `vite@^8.4.2`, `@vitejs/plugin-react@^6.3.1`.
     - `tailwindcss@^4.3.5` with `@tailwindcss/vite@^4.3.5`.
     - `react-router@^7.18.7` (client-side data-router mode via `createBrowserRouter` + `RouterProvider`).
     - `lucide-react@^1.89.0`, `clsx@^2.1.1`, `tailwind-merge@^3.7.3`.
     - `vitest@^5.1.2`, `jsdom@^31.1.0`, `@testing-library/react@^16.3.3`, `@testing-library/user-event@^14.6.15`, `@testing-library/jest-dom@^8.0.0`.
     - `@playwright/test@^1.65.2` (configured for Chromium, WebKit, and Firefox; Chromium binary installed).
     - `eslint@^9.39.5`, `@eslint/js@^9.39.5`, `typescript-eslint@^8.75.0`, `eslint-plugin-react-hooks@^7.1.1`, `eslint-plugin-react-refresh@^0.5.8`, `eslint-plugin-jsx-a11y@^6.10.2`, `eslint-config-prettier@^10.2.0`, `prettier@^3.10.2`.
   - Updated `.gitignore` to ignore `coverage/`, `playwright-report/`, and `test-results/`.
2. **Modular Architecture & Client-Side Routing**
   - Established feature-based folder structure under `src/` (`app`, `components/{ui,common}`, `features/*`, `constants`, `hooks`, `styles`, `types`, `utils`) and `tests/{setup.ts,integration,e2e}`.
   - Implemented React Router v7 client-side data router with native lazy route loading (`src/app/router/router.tsx`), direct first launch to Explore (`/` — no onboarding screen), all five primary destinations (including Shopping List as Coming Soon only), Settings and its five subpages, route error fallback, and `*` Not Found page.
3. **Design Token Architecture & Foundational UI Primitives**
   - Added two-tier CSS custom property token architecture (`src/styles/tokens.css` + Tailwind v4 `@theme` bridge in `src/styles/globals.css`) following the warm editorial light-mode direction, Option A typography stack (`Playfair Display` + `Inter`), `1280px` content max-width, `1440px` `desktop` breakpoint, visible `:focus-visible` outlines, and `prefers-reduced-motion` support.
   - Built Stage 1 foundational primitives (`Button`, `Surface`, `Container`, `Badge`, `Input`, `FormField`) and resilience helpers (`ErrorBoundary`, `SkipLink`, `LoadingFallback`, `RoutePlaceholder`).
4. **Automated Verification**
   - Co-located unit and component tests: `src/utils/cn.test.ts`, `src/constants/routes.test.ts`, `src/components/ui/Button.test.tsx`, `src/components/ui/FormField.test.tsx`.
   - Integration test: `tests/integration/router.test.tsx`.
   - E2E smoke test: `tests/e2e/smoke.spec.ts` (verified on Playwright Chromium against `vite preview`).
   - Verified `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm run test`, `npm run build`, `npm run test:e2e:chromium`, and `npm audit` / `npm audit --omit=dev` (`0 vulnerabilities`).

### Pending Work (Upcoming Stages)

- **Stage 2 — Catalogue & Database:** Place immutable `IndianFoodDatasetCSV.csv` locally, build Python/Pandas validation & curation pipeline (`scripts/recipe-processing/`), generate versioned `recipe-data/`, install `dexie` + `fake-indexeddb` + `zod`, finalize technical schema gates (D01, D02, D05, D10, D14, D15), and implement IndexedDB/Dexie schema, migrations, and repositories.
- **Stage 3 — Shared UI & Shell:** Full desktop top navigation and mobile fixed bottom navigation, Profile/Settings entry, Standard/Compact Recipe Cards, Search inputs, Ingredient Chips, Modals/Side Panels/Bottom Sheets, Skeleton/Empty/Offline/Unsaved states, and `sonner` toast integration.
- **Stages 4–10:** Explore & Search, Ingredient Intelligence, Recipe Details, Cooking Studio, My Cookbook, Meal Planner & Settings, Integration & Release Preparation (including Netlify setup per D17).

### Known Issues, Limitations & Open Items

1. **Provisional D08 Design Tokens & Font Files:** Exact HEX values and gradient stops in `src/styles/tokens.css` are explicitly marked **PROVISIONAL** pending final Product Owner sign-off (D08). Option A font stacks (`Playfair Display` + `Inter`) are configured in CSS, while bundled self-hosted font files (e.g., `@fontsource/*` or local WOFF2 in `public/fonts/`) are not installed yet pending final font-delivery approval.
2. **ESLint 9 Deprecation Warning:** `eslint@9.39.5` emits an npm deprecation notice on install; it is intentionally pinned to v9 because `eslint-plugin-jsx-a11y@6.10.2` (latest) does not yet declare ESLint 10 peer support. Re-evaluate when `eslint-plugin-jsx-a11y` adds ESLint 10 support.
3. **Playwright WebKit & Firefox Binaries:** `playwright.config.ts` defines `chromium`, `webkit`, and `firefox` projects, with only Chromium installed in Stage 1 per Product Owner instruction. WebKit and Firefox binaries should be installed before cross-browser E2E testing in later stages (`npx playwright install webkit firefox`).
4. **Cooking Studio Route Shape:** `/recipes/:recipeId/cook` is a Stage 1 placeholder and remains refinable in Stage 6/7 to accommodate session resume identifiers.
