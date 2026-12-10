# Cooking Buddy

**Your friendly companion in the kitchen.**

Cooking Buddy is an Indian-first, responsive web application that helps people discover recipes, use available ingredients, and cook with clear, practical guidance. It also supports international recipes.

## Project Status

- **Product version:** V1.0
- **Planning:** Phase 0 approved
- **Current activity:** Project context preparation and specification understanding
- **Implementation:** Not started under the approved blueprint

## Source of Truth

The authoritative V1.0 specification is:

`docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`

This document is the single source of truth for approved product scope, behaviour, architecture, data, quality requirements, roadmap, and constraints.

Read it before proposing or performing implementation work. Do not create a competing specification or silently change its decisions.

## Approved Technology Stack

React, TypeScript, Vite, Tailwind CSS, React Router, IndexedDB with Dexie, and Netlify as the hosting target.

Refer to the master blueprint for the complete technical direction and implementation guidance.

## Scope Discipline

V1.0 must follow the approved blueprint exactly.

- Do not add unapproved features or expand the product scope.
- Do not introduce runtime AI, LLM, or ML functionality.
- Do not implement deferred V1.5 or V2 functionality as V1.0.
- Do not invent answers to unresolved details. Identify them for verification or product-owner clarification.
- Preserve approved decisions unless the product owner explicitly authorizes a revision.

## Documentation

- `docs/blueprint/` — approved product and technical blueprint.
- `docs/decisions/` — approved Phase 2 decision log.
- `docs/planning/` — approved implementation readiness plan and FRIDAY execution instructions.
- `docs/reports/` — project understanding and review reports.
- `docs/DEVELOPMENT_LOG.md` — ongoing development log of completed work, pending stages, and known issues.

The blueprint remains authoritative; reports and other notes must not override it.

## Local Development, Build, and Testing

Requires Node.js `>=22.22.2` (verified on Node.js `v24.19.0` and npm `11.17.0`).

```bash
# Install dependencies
npm install

# Start local development server
npm run dev

# Type-check, lint, format check, unit/integration tests, and production build
npm run check

# Individual scripts
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run build
npm run preview

# Playwright E2E smoke test (Chromium)
npx playwright install chromium
npm run test:e2e:chromium
```
