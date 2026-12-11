"""Approved 82-value raw Cuisine mapping table for Stage 2 processing.

Preserves original raw source labels untouched while normalizing derived
display labels (stripping invisible U+FEFF BOM only in derived fields) and
mapping into the approved top-level groups: Indian, Continental, or Other.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

TopLevelCuisine = Literal["Indian", "Continental", "Other"]
CuisineReviewFlag = Literal[
    "standard",
    "encoding_bom",
    "ambiguous_approved",
    "course_like_manual_review",
]


@dataclass(frozen=True)
class CuisineMappingEntry:
    raw_label: str
    normalized_display: str
    top_level_group: TopLevelCuisine
    review_flag: CuisineReviewFlag
    rationale: str


def normalize_cuisine_display(raw_label: str) -> str:
    """Return a clean display label without altering the immutable raw source value."""
    return raw_label.replace("\ufeff", "").strip()


_RAW_CUISINE_DEFINITIONS: dict[str, tuple[TopLevelCuisine, CuisineReviewFlag, str]] = {
    # Indian (42 raw labels)
    "Indian": ("Indian", "standard", "Direct pan-Indian label."),
    "North Indian Recipes": ("Indian", "standard", "Core regional Indian cuisine."),
    "South Indian Recipes": ("Indian", "standard", "Core regional Indian cuisine."),
    "Bengali Recipes": ("Indian", "standard", "Regional Indian cuisine (West Bengal)."),
    "Maharashtrian Recipes": ("Indian", "standard", "Regional Indian cuisine (Maharashtra)."),
    "Kerala Recipes": ("Indian", "standard", "Regional Indian cuisine (Kerala)."),
    "Tamil Nadu": ("Indian", "standard", "Regional Indian cuisine (Tamil Nadu)."),
    "Karnataka": ("Indian", "standard", "Regional Indian cuisine (Karnataka)."),
    "Rajasthani": ("Indian", "standard", "Regional Indian cuisine (Rajasthan)."),
    "Andhra": ("Indian", "standard", "Regional Indian cuisine (Andhra Pradesh/Telangana)."),
    "Gujarati Recipes\ufeff": (
        "Indian",
        "encoding_bom",
        "Regional Indian cuisine (Gujarat); strip invisible trailing U+FEFF in derived display only.",
    ),
    "Goan Recipes": ("Indian", "standard", "Regional Indian cuisine (Goa)."),
    "Punjabi": ("Indian", "standard", "Regional Indian cuisine (Punjab)."),
    "Chettinad": ("Indian", "standard", "Regional Tamil/South Indian culinary tradition."),
    "Kashmiri": ("Indian", "standard", "Regional Indian cuisine (Kashmir)."),
    "Mangalorean": ("Indian", "standard", "Regional coastal Karnataka Indian cuisine."),
    "Parsi Recipes": ("Indian", "standard", "Established Indian Parsi culinary tradition."),
    "Indo Chinese": (
        "Indian",
        "ambiguous_approved",
        "Indian-adapted Chinese cuisine; approved under Indian.",
    ),
    "Awadhi": ("Indian", "standard", "Regional North Indian culinary tradition (Awadh)."),
    "Oriya Recipes": ("Indian", "standard", "Regional Indian cuisine (Odisha)."),
    "Sindhi": ("Indian", "standard", "Widely cooked Indian Sindhi culinary tradition."),
    "Konkan": ("Indian", "standard", "Regional western-coastal Indian cuisine."),
    "Mughlai": ("Indian", "standard", "Classic North Indian/Mughlai culinary tradition."),
    "Bihari": ("Indian", "standard", "Regional Indian cuisine (Bihar)."),
    "Hyderabadi": ("Indian", "standard", "Regional Indian cuisine (Hyderabad)."),
    "Assamese": ("Indian", "standard", "Regional Northeast Indian cuisine (Assam)."),
    "North East India Recipes": ("Indian", "standard", "Regional Northeast Indian cuisine."),
    "Himachal": ("Indian", "standard", "Regional Indian cuisine (Himachal Pradesh)."),
    "Udupi": ("Indian", "standard", "Regional South Indian culinary tradition (Udupi)."),
    "Coorg": ("Indian", "standard", "Regional Kodava Indian cuisine (Coorg)."),
    "Coastal Karnataka": ("Indian", "standard", "Regional Indian cuisine (coastal Karnataka)."),
    "North Karnataka": ("Indian", "standard", "Regional Indian cuisine (north Karnataka)."),
    "Uttar Pradesh": ("Indian", "standard", "Regional Indian cuisine (Uttar Pradesh)."),
    "Lucknowi": ("Indian", "standard", "Regional North Indian cuisine (Lucknow)."),
    "Malabar": ("Indian", "standard", "Regional South Indian cuisine (Malabar, Kerala)."),
    "South Karnataka": ("Indian", "standard", "Regional Indian cuisine (south Karnataka)."),
    "Malvani": ("Indian", "standard", "Regional coastal Maharashtrian/Konkan cuisine."),
    "Nagaland": ("Indian", "standard", "Regional Northeast Indian cuisine (Nagaland)."),
    "Uttarakhand-North Kumaon": ("Indian", "standard", "Regional Indian cuisine (Kumaon)."),
    "Haryana": ("Indian", "standard", "Regional North Indian cuisine (Haryana)."),
    "Kongunadu": ("Indian", "standard", "Regional South Indian cuisine (Kongunadu, Tamil Nadu)."),
    "Jharkhand": ("Indian", "standard", "Regional Indian cuisine (Jharkhand)."),
    # Continental (8 raw labels)
    "Continental": ("Continental", "standard", "Direct Continental cuisine label."),
    "Italian Recipes": ("Continental", "standard", "European/Continental cuisine."),
    "French": ("Continental", "standard", "European/Continental cuisine."),
    "Mediterranean": (
        "Continental",
        "ambiguous_approved",
        "Southern European/Mediterranean cuisine; approved under Continental.",
    ),
    "European": ("Continental", "standard", "Direct European/Continental label."),
    "Greek": ("Continental", "standard", "European/Mediterranean cuisine aligned with Continental."),
    "American": (
        "Continental",
        "ambiguous_approved",
        "Western cuisine; approved under Continental.",
    ),
    "British": (
        "Continental",
        "ambiguous_approved",
        "European/Western cuisine; approved under Continental.",
    ),
    # Other (32 raw labels, including 7 course-like labels provisionally mapped & flagged)
    "Fusion": (
        "Other",
        "ambiguous_approved",
        "Cross-cuisine blends; approved under Other.",
    ),
    "Mexican": (
        "Other",
        "ambiguous_approved",
        "Latin American cuisine; approved under Other.",
    ),
    "Asian": ("Other", "standard", "Broad East/Southeast Asian cuisine."),
    "Thai": ("Other", "standard", "Southeast Asian cuisine."),
    "Chinese": ("Other", "standard", "East Asian cuisine."),
    "Middle Eastern": ("Other", "standard", "West Asian/Middle Eastern cuisine."),
    "African": ("Other", "standard", "African regional cuisine."),
    "Sri Lankan": (
        "Other",
        "ambiguous_approved",
        "Distinct South Asian national cuisine; approved under Other.",
    ),
    "Japanese": ("Other", "standard", "East Asian cuisine."),
    "Vietnamese": ("Other", "standard", "Southeast Asian cuisine."),
    "Pakistani": (
        "Other",
        "ambiguous_approved",
        "Distinct South Asian national cuisine; approved under Other.",
    ),
    "Indonesian": ("Other", "standard", "Southeast Asian cuisine."),
    "Nepalese": (
        "Other",
        "ambiguous_approved",
        "Distinct South Asian national cuisine; approved under Other.",
    ),
    "Cantonese": ("Other", "standard", "Regional Chinese (East Asian) cuisine."),
    "Sichuan": ("Other", "standard", "Regional Chinese (East Asian) cuisine."),
    "World Breakfast": (
        "Other",
        "ambiguous_approved",
        "Mixed international breakfast category; approved under Other.",
    ),
    "Malaysian": ("Other", "standard", "Southeast Asian cuisine."),
    "Arab": ("Other", "standard", "Middle Eastern/Arab cuisine."),
    "Caribbean": ("Other", "standard", "Caribbean cuisine."),
    "Korean": ("Other", "standard", "East Asian cuisine."),
    "Hunan": ("Other", "standard", "Regional Chinese (East Asian) cuisine."),
    "Afghan": (
        "Other",
        "ambiguous_approved",
        "Central/South Asian cuisine; approved under Other.",
    ),
    "Shandong": ("Other", "standard", "Regional Chinese (East Asian) cuisine."),
    "Jewish": (
        "Other",
        "ambiguous_approved",
        "Cross-regional cultural cuisine; approved under Other.",
    ),
    "Burmese": (
        "Other",
        "ambiguous_approved",
        "Southeast Asian neighbour cuisine; approved under Other.",
    ),
    # 7 course-like raw labels (9 records) — provisionally mapped to Other and flagged
    "Appetizer": (
        "Other",
        "course_like_manual_review",
        "Course label in Cuisine column; provisionally mapped to Other and flagged.",
    ),
    "Snack": (
        "Other",
        "course_like_manual_review",
        "Course label in Cuisine column; provisionally mapped to Other and flagged.",
    ),
    "Side Dish": (
        "Other",
        "course_like_manual_review",
        "Course label in Cuisine column; provisionally mapped to Other and flagged.",
    ),
    "Dessert": (
        "Other",
        "course_like_manual_review",
        "Course label in Cuisine column; provisionally mapped to Other and flagged.",
    ),
    "Dinner": (
        "Other",
        "course_like_manual_review",
        "Course label in Cuisine column; provisionally mapped to Other and flagged.",
    ),
    "Brunch": (
        "Other",
        "course_like_manual_review",
        "Course label in Cuisine column; provisionally mapped to Other and flagged.",
    ),
    "Lunch": (
        "Other",
        "course_like_manual_review",
        "Course label in Cuisine column; provisionally mapped to Other and flagged.",
    ),
}

APPROVED_CUISINE_MAPPING: dict[str, CuisineMappingEntry] = {
    raw_label: CuisineMappingEntry(
        raw_label=raw_label,
        normalized_display=normalize_cuisine_display(raw_label),
        top_level_group=group,
        review_flag=flag,
        rationale=rationale,
    )
    for raw_label, (group, flag, rationale) in _RAW_CUISINE_DEFINITIONS.items()
}

COURSE_LIKE_CUISINES: frozenset[str] = frozenset(
    raw_label
    for raw_label, entry in APPROVED_CUISINE_MAPPING.items()
    if entry.review_flag == "course_like_manual_review"
)

AMBIGUOUS_CUISINES: frozenset[str] = frozenset(
    raw_label
    for raw_label, entry in APPROVED_CUISINE_MAPPING.items()
    if entry.review_flag == "ambiguous_approved"
)


def map_cuisine(raw_label: str) -> CuisineMappingEntry:
    """Resolve an approved raw Cuisine label without guessing unknown labels."""
    if raw_label not in APPROVED_CUISINE_MAPPING:
        raise KeyError(f"Unmapped raw Cuisine label encountered: {raw_label!r}")
    return APPROVED_CUISINE_MAPPING[raw_label]
