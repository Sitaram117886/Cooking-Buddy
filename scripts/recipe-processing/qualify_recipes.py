#!/usr/bin/env python3
"""Stage 2 Part 1 — Deterministic Recipe Qualification Engine.

Applies the approved Stage 2 qualification rules to all 6,871 immutable source
records without modifying the raw CSV, inventing content, translating text, or
generating the processed runtime catalogue (recipe-data/).

Outputs:
- data/intermediate/qualification_decisions.json (deterministic record traceability)
- docs/reports/STAGE_2_QUALIFICATION_SUMMARY.md (reproducible human-readable summary)
"""

from __future__ import annotations

import argparse
import json
import sys
from collections import Counter
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

# Allow direct CLI execution without requiring PYTHONPATH customization.
SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

from clean_data import (  # noqa: E402
    DEFAULT_PROVENANCE_PATH,
    DEFAULT_RAW_CSV_PATH,
    REPO_ROOT,
    DuplicateGroup,
    NormalizedRecipeRecord,
    compute_sha256,
    detect_duplicate_groups,
    load_and_normalize_records,
)

DEFAULT_DECISIONS_JSON_PATH = REPO_ROOT / "data" / "intermediate" / "qualification_decisions.json"
DEFAULT_SUMMARY_MD_PATH = REPO_ROOT / "docs" / "reports" / "STAGE_2_QUALIFICATION_SUMMARY.md"

QUALIFICATION_ENGINE_VERSION = "1.0.0"
EXTREME_SERVINGS_REVIEW_THRESHOLD = 20
LONG_PREP_AUDIT_THRESHOLD_MINS = 240
LONG_COOK_AUDIT_THRESHOLD_MINS = 240

QualificationStatus = Literal["Approved", "Needs Review", "Rejected"]


@dataclass(frozen=True)
class QualificationDecision:
    recipe_id: str
    source_srno: int
    source_url: str
    display_name: str
    status: QualificationStatus
    reasons: tuple[str, ...]
    audit_flags: tuple[str, ...]
    cuisine_raw: str
    cuisine_display: str
    cuisine_group: str
    course_raw: str
    diet_raw: str
    dietary_filtering_enabled: bool
    difficulty: str | None
    quick_easy_bucket: str
    source_origin: str
    is_english_ready: bool
    duplicate_group_id: str | None
    duplicate_category: str | None
    canonical_srno: int | None
    canonical_recipe_id: str | None

    def to_dict(self) -> dict[str, Any]:
        return {
            "recipeId": self.recipe_id,
            "sourceSrno": self.source_srno,
            "sourceUrl": self.source_url,
            "displayName": self.display_name,
            "status": self.status,
            "reasons": list(self.reasons),
            "auditFlags": list(self.audit_flags),
            "cuisineRaw": self.cuisine_raw,
            "cuisineDisplay": self.cuisine_display,
            "cuisineGroup": self.cuisine_group,
            "courseRaw": self.course_raw,
            "dietRaw": self.diet_raw,
            "dietaryFilteringEnabled": self.dietary_filtering_enabled,
            "difficulty": self.difficulty,
            "quickEasyBucket": self.quick_easy_bucket,
            "sourceOrigin": self.source_origin,
            "isEnglishReady": self.is_english_ready,
            "duplicateGroupId": self.duplicate_group_id,
            "duplicateCategory": self.duplicate_category,
            "canonicalSrno": self.canonical_srno,
            "canonicalRecipeId": self.canonical_recipe_id,
        }


def qualify_record(
    rec: NormalizedRecipeRecord,
    dup_group: DuplicateGroup | None,
    canonical_record: NormalizedRecipeRecord | None,
) -> QualificationDecision:
    """Evaluate a single normalized record against all approved Stage 2 rules."""
    d = rec.derived
    s = rec.source

    structural_rejection_reasons: list[str] = []
    duplicate_rejection_reasons: list[str] = []
    review_reasons: list[str] = []
    audit_flags: list[str] = []

    # 1. Mandatory structural eligibility checks (Blueprint §6.2)
    if not d.has_required_ingredients:
        structural_rejection_reasons.append("missing_required_ingredients")
    if not d.has_required_instructions:
        structural_rejection_reasons.append("missing_required_instructions")
    if not d.time_consistent:
        structural_rejection_reasons.append("invalid_time_consistency")
    if d.servings is None or d.servings <= 0:
        structural_rejection_reasons.append("invalid_servings")

    # 2. Approved duplicate-handling policy
    if dup_group is not None:
        if dup_group.category == "high_confidence_url_slug_pair":
            if d.srno != dup_group.canonical_srno:
                # Only exclude non-canonical counterpart when canonical partner is English-ready.
                if (
                    canonical_record is not None
                    and canonical_record.derived.is_english_ready
                    and canonical_record.derived.source_origin == "english_original"
                ):
                    duplicate_rejection_reasons.append("duplicate_non_canonical_url_slug")
                else:
                    review_reasons.append("duplicate_pair_canonical_not_english_ready")
            else:
                audit_flags.append("duplicate_canonical_selected")
        elif dup_group.category == "multi_member_manual_review":
            review_reasons.append("duplicate_multi_member_manual_review")
        elif dup_group.category == "distinct_url_manual_review":
            review_reasons.append("duplicate_distinct_url_manual_review")
        elif dup_group.category == "hindi_pair_manual_review":
            review_reasons.append("duplicate_hindi_pair_manual_review")

    # 3. Approved English-readiness policy (hold all Devanagari rows, including minor cases)
    if d.total_devanagari_translated_chars > 0:
        review_reasons.append("remaining_devanagari_in_translated_fields")
    if d.other_indic_translated_chars > 0:
        review_reasons.append("remaining_other_indic_in_translated_fields")

    # 4. Approved cuisine-mapping policy (course-like provisionally mapped to Other + flagged)
    if d.cuisine_mapping.review_flag == "course_like_manual_review":
        review_reasons.append("course_like_cuisine_manual_review")
    elif d.cuisine_mapping.review_flag == "encoding_bom":
        audit_flags.append("cuisine_bom_stripped_in_display")
    elif d.cuisine_mapping.review_flag == "ambiguous_approved":
        audit_flags.append("cuisine_ambiguous_approved")

    # 5. Timing & servings anomaly flags (D16: never auto-reject on arbitrary thresholds)
    if d.total_time_mins == 0:
        review_reasons.append("zero_total_time_manual_review")
    has_extreme_servings = (
        d.servings is not None and d.servings > EXTREME_SERVINGS_REVIEW_THRESHOLD
    )
    if has_extreme_servings:
        review_reasons.append("extreme_servings_manual_review")

    # 6. Non-blocking audit flags for curation prioritization & traceability
    if d.course_is_diet_like:
        audit_flags.append("diet_like_course_label")
    if d.source_origin == "hindi_translated":
        audit_flags.append("source_origin_hindi_translated")
    if d.prep_time_mins is not None and d.prep_time_mins > LONG_PREP_AUDIT_THRESHOLD_MINS:
        audit_flags.append("long_prep_time_over_240m")
    if d.cook_time_mins is not None and d.cook_time_mins > LONG_COOK_AUDIT_THRESHOLD_MINS:
        audit_flags.append("long_cook_time_over_240m")

    # Final deterministic 3-class precedence:
    # 1. Missing required ingredients / structural invalidity -> Rejected
    # 2. Servings > 20 -> ALWAYS Needs Review (even when also a non-canonical duplicate),
    #    preserving all applicable reason codes and canonical duplicate traceability.
    # 3. Non-canonical URL-slug duplicate -> Rejected
    # 4. Any other Needs Review condition -> Needs Review
    # 5. Otherwise -> Approved
    if structural_rejection_reasons:
        status: QualificationStatus = "Rejected"
        all_reasons = tuple(
            structural_rejection_reasons + duplicate_rejection_reasons + review_reasons
        )
    elif has_extreme_servings:
        status = "Needs Review"
        all_reasons = tuple(review_reasons + duplicate_rejection_reasons)
    elif duplicate_rejection_reasons:
        status = "Rejected"
        all_reasons = tuple(duplicate_rejection_reasons + review_reasons)
    elif review_reasons:
        status = "Needs Review"
        all_reasons = tuple(review_reasons)
    else:
        status = "Approved"
        all_reasons = ()

    return QualificationDecision(
        recipe_id=d.recipe_id,
        source_srno=d.srno,
        source_url=s.url,
        display_name=d.display_name,
        status=status,
        reasons=all_reasons,
        audit_flags=tuple(audit_flags),
        cuisine_raw=s.cuisine,
        cuisine_display=d.cuisine_mapping.normalized_display,
        cuisine_group=d.cuisine_mapping.top_level_group,
        course_raw=s.course,
        diet_raw=d.diet_raw,
        dietary_filtering_enabled=d.dietary_filtering_enabled,
        difficulty=d.difficulty,
        quick_easy_bucket=d.quick_easy_bucket,
        source_origin=d.source_origin,
        is_english_ready=d.is_english_ready,
        duplicate_group_id=dup_group.group_id if dup_group else None,
        duplicate_category=dup_group.category if dup_group else None,
        canonical_srno=dup_group.canonical_srno if dup_group else None,
        canonical_recipe_id=dup_group.canonical_recipe_id if dup_group else None,
    )


def qualify_dataset(
    records: list[NormalizedRecipeRecord],
) -> tuple[list[QualificationDecision], list[DuplicateGroup], dict[str, Any]]:
    """Run deterministic duplicate grouping and record-level qualification across all records."""
    groups, srno_to_group = detect_duplicate_groups(records)
    records_by_srno = {rec.derived.srno: rec for rec in records}

    decisions: list[QualificationDecision] = []
    for rec in records:
        dup_group = srno_to_group.get(rec.derived.srno)
        canonical_rec = (
            records_by_srno.get(dup_group.canonical_srno) if dup_group is not None else None
        )
        decisions.append(qualify_record(rec, dup_group, canonical_rec))

    status_counts = Counter(dec.status for dec in decisions)
    rejection_reason_counts: Counter[str] = Counter()
    review_reason_counts: Counter[str] = Counter()
    audit_flag_counts: Counter[str] = Counter()
    approved_cuisine_counts: Counter[str] = Counter()
    approved_difficulty_counts: Counter[str] = Counter()
    approved_origin_counts: Counter[str] = Counter()
    dup_category_counts = Counter(g.category for g in groups)

    for dec in decisions:
        for flag in dec.audit_flags:
            audit_flag_counts[flag] += 1
        if dec.status == "Rejected":
            for reason in dec.reasons:
                rejection_reason_counts[reason] += 1
        elif dec.status == "Needs Review":
            for reason in dec.reasons:
                review_reason_counts[reason] += 1
        else:
            approved_cuisine_counts[dec.cuisine_group] += 1
            approved_difficulty_counts[dec.difficulty or "Unspecified"] += 1
            approved_origin_counts[dec.source_origin] += 1

    summary = {
        "engineVersion": QUALIFICATION_ENGINE_VERSION,
        "totalSourceRecords": len(records),
        "dietaryFilteringEnabled": False,
        "statusCounts": {
            "Approved": status_counts["Approved"],
            "Needs Review": status_counts["Needs Review"],
            "Rejected": status_counts["Rejected"],
        },
        "duplicateGroupCounts": {
            "totalGroups": len(groups),
            "high_confidence_url_slug_pair": dup_category_counts["high_confidence_url_slug_pair"],
            "multi_member_manual_review": dup_category_counts["multi_member_manual_review"],
            "distinct_url_manual_review": dup_category_counts["distinct_url_manual_review"],
            "hindi_pair_manual_review": dup_category_counts["hindi_pair_manual_review"],
        },
        "rejectionReasonCounts": dict(sorted(rejection_reason_counts.items())),
        "reviewReasonCounts": dict(sorted(review_reason_counts.items())),
        "auditFlagCounts": dict(sorted(audit_flag_counts.items())),
        "approvedPoolBreakdown": {
            "byCuisineGroup": {
                "Indian": approved_cuisine_counts["Indian"],
                "Continental": approved_cuisine_counts["Continental"],
                "Other": approved_cuisine_counts["Other"],
            },
            "byDifficulty": {
                "Easy": approved_difficulty_counts["Easy"],
                "Medium": approved_difficulty_counts["Medium"],
                "Hard": approved_difficulty_counts["Hard"],
            },
            "bySourceOrigin": {
                "english_original": approved_origin_counts["english_original"],
                "hindi_translated": approved_origin_counts["hindi_translated"],
            },
        },
    }

    return decisions, groups, summary


def render_summary_markdown(
    provenance: dict[str, Any],
    summary: dict[str, Any],
    decisions: list[QualificationDecision],
) -> str:
    sc = summary["statusCounts"]
    total = summary["totalSourceRecords"]
    dg = summary["duplicateGroupCounts"]
    ap = summary["approvedPoolBreakdown"]

    missing_ing_rows = [d for d in decisions if "missing_required_ingredients" in d.reasons]
    zero_time_rows = [d for d in decisions if "zero_total_time_manual_review" in d.reasons]
    course_like_rows = [d for d in decisions if "course_like_cuisine_manual_review" in d.reasons]

    high_conf_rejected = summary["rejectionReasonCounts"].get("duplicate_non_canonical_url_slug", 0)
    high_conf_needs_review_override = summary["reviewReasonCounts"].get(
        "duplicate_non_canonical_url_slug", 0
    )

    lines: list[str] = [
        "# Cooking Buddy — Stage 2 Part 1 Qualification Summary",
        "",
        "- **Stage:** Stage 2 — Part 1 (Processing Pipeline & Recipe Qualification Engine)",
        f"- **Engine Version:** `{summary['engineVersion']}`",
        f"- **Source CSV:** `{provenance['relativePath']}` (`{total:,}` immutable records)",
        f"- **Verified Source SHA-256:** `{provenance['sha256']}`",
        "- **Dietary Filtering (D07):** `Disabled` (`dietaryFilteringEnabled = false`)",
        "- **Catalogue Generation Status:** Not started (Part 2 pending Product Owner review).",
        "",
        "---",
        "",
        "## 1. Overall Qualification Distribution",
        "",
        "| Qualification Status | Record Count | Share | Meaning |",
        "| :--- | ---: | ---: | :--- |",
        f"| **Approved** | {sc['Approved']:,} | {sc['Approved'] / total * 100:.2f}% | Qualified candidate pool ready for Part 2 structuring and up-to-3,000 curation. |",
        f"| **Needs Review** | {sc['Needs Review']:,} | {sc['Needs Review'] / total * 100:.2f}% | Preserved with explicit review reasons; never auto-rejected. |",
        f"| **Rejected** | {sc['Rejected']:,} | {sc['Rejected'] / total * 100:.2f}% | Excluded from V1.0 runtime catalogue (missing ingredients or approved non-canonical URL-slug duplicate); raw source & traceability preserved. |",
        f"| **Total** | **{total:,}** | **100.00%** | Every immutable source record accounted for. |",
        "",
        "---",
        "",
        "## 2. Duplicate Handling Breakdown",
        "",
        "| Duplicate Category | Groups | Records | Policy Applied |",
        "| :--- | ---: | ---: | :--- |",
        f"| `high_confidence_url_slug_pair` | {dg['high_confidence_url_slug_pair']:,} | {dg['high_confidence_url_slug_pair'] * 2:,} | Canonical English record retained (`{dg['high_confidence_url_slug_pair']:,}`); non-canonical counterparts classified `Rejected` (`{high_conf_rejected:,}`) or held in `Needs Review` by `Servings > 20` precedence (`{high_conf_needs_review_override:,}`), all with canonical traceability. |",
        f"| `multi_member_manual_review` | {dg['multi_member_manual_review']:,} | {summary['reviewReasonCounts'].get('duplicate_multi_member_manual_review', 0):,} | All members held in `Needs Review` for manual confirmation. |",
        f"| `distinct_url_manual_review` | {dg['distinct_url_manual_review']:,} | {summary['reviewReasonCounts'].get('duplicate_distinct_url_manual_review', 0):,} | All members held in `Needs Review` to preserve distinct culinary variants. |",
        f"| `hindi_pair_manual_review` | {dg['hindi_pair_manual_review']:,} | {summary['reviewReasonCounts'].get('duplicate_hindi_pair_manual_review', 0):,} | All members held in `Needs Review`. |",
        f"| **Total Candidate Groups** | **{dg['totalGroups']:,}** | **{dg['high_confidence_url_slug_pair'] * 2 + summary['reviewReasonCounts'].get('duplicate_multi_member_manual_review', 0) + summary['reviewReasonCounts'].get('duplicate_distinct_url_manual_review', 0) + summary['reviewReasonCounts'].get('duplicate_hindi_pair_manual_review', 0):,}** | Zero source records deleted or mutated. |",
        "",
        "### Reconciliation with `STAGE_2_DUPLICATE_RECIPE_REVIEW.md` (`697` Groups / `1,411` Records)",
        "",
        "The earlier duplicate review summarized candidate groups along two overlapping dimensions: match shape (`651` 2-member URL-slug pairs, `15` multi-member groups, `31` distinct-URL title pairs) and language type (`690` English/Hindi, `6` Hindi/Hindi, `1` English/English). Applying the approved policy that **all `6` Hindi/Hindi pairs (`12` records) remain in `Needs Review`** produces four mutually exclusive policy buckets:",
        "",
        "| Earlier Review Bucket | Policy Bucket Assignment | Groups | Records |",
        "| :--- | :--- | ---: | ---: |",
        f"| `651` 2-member URL-slug pairs (`1,302` records) | `650` English/Hindi `high_confidence_url_slug_pair` (`650` canonical retained + `{high_conf_rejected:,}` non-canonical `Rejected` + `{high_conf_needs_review_override:,}` non-canonical held in `Needs Review` under `Servings > 20` precedence) + `1` Hindi/Hindi URL-slug pair (`DUP-206`, `Srno 1191` & `12424` → `Needs Review`) | 650 + 1 | 1,300 + 2 |",
        "| `31` distinct-URL title pairs (`62` records) | `26` non-Hindi/Hindi `distinct_url_manual_review` (`52` records → `Needs Review`) + `5` Hindi/Hindi distinct-URL pairs (`DUP-219`, `DUP-224`, `DUP-225`, `DUP-460`, `DUP-663`, `10` records → `Needs Review`) | 26 + 5 | 52 + 10 |",
        "| `15` multi-member groups (`47` records) | `15` `multi_member_manual_review` (`47` records → `Needs Review`) | 15 | 47 |",
        "| **Total** | **`650` high-confidence + `6` Hindi/Hindi + `26` distinct-URL + `15` multi-member** | **697** | **1,411** |",
        "",
        "---",
        "",
        "## 3. Reason & Audit Flag Counts",
        "",
        "### Rejected Record Reasons (A single record may carry multiple reasons)",
        "",
        "*Note on `Servings > 20` (`49` total rows): Every record with `Servings > 20` is classified `Needs Review` (zero approved, zero rejected), including `cb-in-06372` (`Srno 6372`, `Servings = 700`), which preserves its `duplicate_non_canonical_url_slug` reason and canonical traceability to `cb-in-07167` (`Srno 7167`, `DUP-615`).*",
        "",
        "| Reason Code | Records |",
        "| :--- | ---: |",
    ]
    for reason, count in summary["rejectionReasonCounts"].items():
        lines.append(f"| `{reason}` | {count:,} |")

    lines.extend(
        [
            "",
            "### Needs Review Record Reasons (A single record may carry multiple reasons)",
            "",
            "| Reason Code | Records |",
            "| :--- | ---: |",
        ]
    )
    for reason, count in summary["reviewReasonCounts"].items():
        lines.append(f"| `{reason}` | {count:,} |")

    lines.extend(
        [
            "",
            "### Non-Blocking Audit Flags (Across All Records)",
            "",
            "| Audit Flag | Records |",
            "| :--- | ---: |",
        ]
    )
    for flag, count in summary["auditFlagCounts"].items():
        lines.append(f"| `{flag}` | {count:,} |")

    lines.extend(
        [
            "",
            "---",
            "",
            "## 4. Qualified `Approved` Candidate Pool Breakdown",
            "",
            f"- **By Approved Cuisine Group:** Indian `{ap['byCuisineGroup']['Indian']:,}`, Continental `{ap['byCuisineGroup']['Continental']:,}`, Other `{ap['byCuisineGroup']['Other']:,}`.",
            f"- **By Blueprint §6.3 Difficulty:** Easy (`<20m`) `{ap['byDifficulty']['Easy']:,}`, Medium (`20–45m`) `{ap['byDifficulty']['Medium']:,}`, Hard (`>45m`) `{ap['byDifficulty']['Hard']:,}`.",
            f"- **By Source Origin (for Part 2 curation preference):** `english_original` `{ap['bySourceOrigin']['english_original']:,}`, `hindi_translated` (English-ready, no English duplicate) `{ap['bySourceOrigin']['hindi_translated']:,}`.",
            "",
            "---",
            "",
            "## 5. Specific Record Lists Highlighted for Review",
            "",
            f"- **Missing required ingredients (`{len(missing_ing_rows)}` `Rejected` records):** "
            + ", ".join(f"`{r.recipe_id}` (Srno {r.source_srno}: {r.display_name})" for r in missing_ing_rows),
            f"- **Zero total time (`{len(zero_time_rows)}` `Needs Review` records):** "
            + ", ".join(f"`{r.recipe_id}` (Srno {r.source_srno}: {r.display_name})" for r in zero_time_rows),
            f"- **Course-like raw `Cuisine` provisionally mapped to `Other` (`{len(course_like_rows)}` `Needs Review` records):** "
            + ", ".join(
                f"`{r.recipe_id}` (Srno {r.source_srno}, raw `{r.cuisine_raw}`: {r.display_name})"
                for r in course_like_rows
            ),
            "",
            "Complete record-level traceability for all `6,871` rows is deterministically regenerated to `data/intermediate/qualification_decisions.json` (gitignored) via `python3 scripts/recipe-processing/qualify_recipes.py`.",
            "",
        ]
    )

    return "\n".join(lines)


def run_pipeline(
    csv_path: Path = DEFAULT_RAW_CSV_PATH,
    provenance_path: Path = DEFAULT_PROVENANCE_PATH,
    decisions_json_path: Path = DEFAULT_DECISIONS_JSON_PATH,
    summary_md_path: Path = DEFAULT_SUMMARY_MD_PATH,
    write_outputs: bool = True,
) -> dict[str, Any]:
    """Execute deterministic normalization + qualification pipeline and optionally write outputs."""
    records, provenance = load_and_normalize_records(
        csv_path=csv_path, provenance_path=provenance_path
    )
    decisions, groups, summary = qualify_dataset(records)

    payload = {
        "schemaVersion": "1.0.0",
        "sourceProvenance": {
            "sourceFilename": provenance["sourceFilename"],
            "relativePath": provenance["relativePath"],
            "sha256": provenance["sha256"],
            "byteSize": provenance["byteSize"],
        },
        "summary": summary,
        "duplicateGroups": [
            {
                "groupId": g.group_id,
                "category": g.category,
                "groupType": g.group_type,
                "matchSignals": list(g.match_signals),
                "memberSrnos": list(g.member_srnos),
                "canonicalSrno": g.canonical_srno,
                "canonicalRecipeId": g.canonical_recipe_id,
                "canonicalRationale": g.canonical_rationale,
            }
            for g in groups
        ],
        "decisions": [d.to_dict() for d in decisions],
    }

    if write_outputs:
        decisions_json_path.parent.mkdir(parents=True, exist_ok=True)
        decisions_json_path.write_text(
            json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )
        summary_md_path.parent.mkdir(parents=True, exist_ok=True)
        summary_md_path.write_text(
            render_summary_markdown(provenance, summary, decisions), encoding="utf-8"
        )

    # Post-run immutability assertion on the raw CSV
    post_sha256 = compute_sha256(csv_path)
    if post_sha256 != provenance["sha256"]:
        raise RuntimeError("Immutable source CSV SHA-256 changed during pipeline run!")

    return payload


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Run Stage 2 Part 1 deterministic normalization and recipe qualification."
    )
    parser.add_argument("--dry-run", action="store_true", help="Run without writing output files.")
    args = parser.parse_args()

    payload = run_pipeline(write_outputs=not args.dry_run)
    print(json.dumps(payload["summary"], indent=2))


if __name__ == "__main__":
    main()
