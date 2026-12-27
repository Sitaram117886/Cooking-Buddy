# Cooking Buddy — UX Refinement | Controlled Blueprint Amendment Record

**Target Document:** `docs/blueprint/Cooking_Buddy_Master_Blueprint_v1.0.docx`
**Status:** APPROVED & APPLIED in Unit 2 (BA-UX-01 through BA-UX-05 verified with full ZIP/XML integrity)
**Purpose:** Record every exact controlled amendment authorized by the Product Owner and applied to the authoritative Master Blueprint so the Blueprint remains the accurate single source of truth.

---

## Summary of Applied Amendments

| Amendment ID | Blueprint Section | Severity | Final Approved Content Applied |
|---|---|---|---|
| **BA-UX-01** | Cover `[2]` & §1.1 Identity and Vision `[61]` | **Mandatory (Direct Conflict)** | Replaced outdated product tagline with the officially approved tagline `"A Buddy to Help. A Chef to Discover."` |
| **BA-UX-02** | §3 Information Architecture `[104]` | **Clarification / Minor Amendment** | Clarified that while primary navigation still has 5 destinations with no separate Home tab, mobile Cooking Studio (where bottom nav is omitted) includes a compact header Home button beside the Profile icon navigating to `/` (Explore). |
| **BA-UX-03** | §4.1 Visual Direction `[109–112, 128, 132, 138]` & §5.1 Explore Homepage `[151]` | **Refinement Amendment** | Recorded (a) open, cardless centred homepage hero/search layout (desktop search expands on focus and stays expanded while text is present, collapsing only when empty and unfocused; mobile search-first without visible hero heading/tagline), (b) warm-ivory glassmorphism for all search bars and floating rounded glass-pill mobile bottom navigation with active-item label expansion (UX-D7, UX-D8 Option B), and (c) compact 2-column, 3-row mobile search/discovery cards with `<360px` fallback (UX-D6). |
| **BA-UX-04** | §5.3 What Can I Cook? `[175]` | **Clarification** | Clarified that on mobile (`<640px`), all ingredient browse categories default to collapsed and expand/collapse independently, staying open during chip selection once expanded; desktop (`>=640px`) remains expanded by default. |
| **BA-UX-05** | §8.3 Timers `[291]` | **Refinement Amendment** | Added mobile-only (`<640px`) left-edge floating timer indicators displaying up to four active/running timers sorted by least remaining time (with overflow retained in an auto-promoting background queue), showing remaining time inside a dynamic blue circular countdown ring and tapping to scroll directly to the corresponding timer card without removing it; no completed-timer floating indicators or completion animations (aligned to approved UX-D5). |

*(Conditional)* **BA-UX-06 — §5.6 Meal Planner `[199, 202]`:** **NOT required** if **UX-D4 Option A** (auto-scroll fixed Monday–Sunday bar to selected day) is approved. Required **only** if sir selects Option B (reordering mobile tabs to start at the selected day).

---

## Detailed Amendment Texts

### BA-UX-01 — Official Product Tagline (Mandatory Conflict Resolution)
- **Affected Sections:** Title Cover paragraph `[2]` and §1.1 Identity and Vision paragraph `[61]`.
- **Current Text:**
  - Cover `[2]`: `“Your friendly companion in the kitchen.”`
  - §1.1 `[61]`: `Name: Cooking Buddy. Tagline: “Your friendly companion in the kitchen.”`
- **Proposed Replacement:**
  - Cover `[2]`: `“A Buddy to Help. A Chef to Discover.”`
  - §1.1 `[61]`: `Name: Cooking Buddy. Tagline: “A Buddy to Help. A Chef to Discover.”`
- **Why Necessary:** Direct textual conflict with the officially approved product branding requirement (`"A Buddy to Help. A Chef to Discover."`).

### BA-UX-02 — Mobile Cooking Studio Header Home Action
- **Affected Section:** §3 Information Architecture `[104]`.
- **Current Text:** `Desktop uses horizontal top navigation; mobile uses fixed bottom navigation. Profile icon at top-right opens Settings. There is no separate Home tab.`
- **Proposed Addition:** Append: `Inside Cooking Studio on mobile (<640 px), where the fixed bottom navigation is omitted to maximize cooking space, a compact Home icon button is placed beside the top-right Profile icon to navigate directly back to Explore (/); primary navigation remains strictly five destinations with no Home tab.`
- **Why Necessary:** Prevents any perceived conflict between Requirement E and the locked `"no separate Home tab"` rule.

### BA-UX-03 — Visual Direction, Homepage Hero, Glassmorphism & Mobile Compact Cards
- **Affected Sections:** §4.1 Visual Direction `[109–112, 128, 132, 138]` and §5.1 Explore Homepage `[151]`.
- **Proposed Additions:**
  - **§5.1 Explore Homepage:** Note that Section 1 (Hero + Search) renders cleanly without a heavy enclosing card box: desktop centres `"Cooking Buddy"`, the official tagline, a compact search bar that smoothly expands on focus and returns on blur, and centred action buttons (`What Can I Cook?`, `Browse all recipes`); mobile omits the visible hero heading/tagline and leads directly with the search bar and centred action buttons.
  - **§4.1 Glassmorphism & Mobile Nav:** Record translucent warm-ivory glassmorphism (`backdrop-filter`) preserving the approved D08 palette across all search inputs and the fixed mobile bottom navigation bar, where inactive items show icons only and the active destination smoothly expands to reveal its label.
  - **§4.1 / §5.2 / §5.3 Mobile Search & Discovery Cards:** Record that on mobile (`<640px`), recipe result grids in Search and What Can I Cook? use a 2-column compact four-part card layout targeting ~6 visible cards without compromising readability, allergy visibility, or touch targets, while preserving existing desktop cards.
- **Why Necessary:** Keeps §4.1, §5.1, §5.2, and §5.3 aligned with the redesigned responsive visual presentation without expanding V1.0 functional scope.

### BA-UX-04 — What Can I Cook? Mobile Category Default State
- **Affected Section:** §5.3 What Can I Cook? `[175]`.
- **Current Text:** `Browse categories stay open while selections are preserved; selected chips and expandable list remain available.`
- **Proposed Addition:** Append: `On mobile (<640 px), the browse-by-category panel starts collapsed by default to keep search and results immediately reachable and expands/collapses on demand; once expanded, categories stay open while selecting ingredients. Desktop (>=640 px) remains expanded by default.`
- **Why Necessary:** Clarifies initial mobile collapse state so it is never mistaken for violating §5.3's stay-open-while-selecting rule.

### BA-UX-05 — Cooking Studio Mobile Floating Timer Indicator
- **Affected Section:** §8.3 Timers `[291]`.
- **Current Text:** `Compact global timer overview at top corner; tap to list active timers; select to navigate to task.`
- **Proposed Addition:** Append: `On mobile (<640 px) during an active session with one or more visible timers, an additional unobtrusive floating timer indicator anchored to the left viewport edge displays the highest-priority timer's remaining countdown inside a blue circular progress ring (switching to a medium-speed pulsing red-and-white glow upon completion). Tapping scrolls directly to the Active Timers section without replacing or duplicating timer controls.`
- **Why Necessary:** Documents the approved mobile quick-access timer indicator alongside the existing Active Timers panel and expired alert stack.
