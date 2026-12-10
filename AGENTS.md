# Cooking Buddy — Project Rules

## 1. Authority

- `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx` is the single source of truth for V1.0.
- Read and follow the blueprint before making project decisions.
- `README.md` is an orientation document, not a replacement specification.
- Never silently modify, reinterpret, or override approved requirements.

## 2. Scope Protection

- Implement only functionality explicitly approved for V1.0.
- Never add speculative features, enhancements, dependencies, or product behaviour.
- Respect all deferred V1.5 and V2 features and explicit V1.0 non-goals.
- No runtime AI, LLM, ML, chatbot, backend service, account system, or cloud sync unless the product owner formally approves a future scope revision.
- Preserve the approved technology stack and architecture.

## 3. Decision Discipline

The blueprint distinguishes LOCKED / APPROVED, IMPLEMENTATION GUIDANCE, DEFERRED, VERIFY, and OPEN DETAIL.

- Preserve locked decisions.
- Refine implementation guidance only without changing approved product behaviour.
- Keep deferred functionality out of V1.0.
- Verify items marked VERIFY.
- Never guess an OPEN DETAIL. Document it and ask the product owner when a decision is required.
- Clearly distinguish documented facts, technical recommendations, and assumptions.

## 4. Working Protocol

- Work incrementally, following the approved development stages and milestones.
- Explain the intended changes and their relation to the blueprint before implementation.
- Do not start implementation until the product owner explicitly authorizes it.
- Do not perform destructive operations, overwrite approved documents, or change locked requirements without explicit approval.
- Do not push to `main` or perform unapproved Git operations.
- Report completed work, tests, limitations, unresolved questions, and deviations honestly.

## 5. Current Phase

The current task is project-context preparation and specification understanding only.

Until the product owner explicitly authorizes the next phase:
- Do not write application code.
- Do not install packages or change project configuration.
- Do not initialize or modify Git.
- Do not modify the master blueprint or README.
- Only inspect project documentation and produce the specifically requested understanding report.

The product owner has final authority over all scope and product decisions.