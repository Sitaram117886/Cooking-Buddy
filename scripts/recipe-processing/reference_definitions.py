"""Curated reference-data definitions for Cooking Buddy V1.0 (Stage 2 Part 2A).

Follows Master Blueprint §5.3, §6.3–6.4, §7.1–7.3, §11, §14.3 and Phase 2
Decisions D02, D07, and D16:
- Preserves distinct culinary identities (e.g., coriander leaves vs. seeds vs.
  powder; fresh ginger vs. ginger powder; green chilli vs. red chilli;
  peanuts vs. tree nuts).
- Supports English, Hindi, and regional aliases without silent merging.
- Carries explicit verification status on allergen mappings and never claims
  guaranteed allergy safety.
- Records ambiguous/compound source strings explicitly for review rather than
  guessing.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Literal

AliasLanguage = Literal["en", "hi", "regional"]
AllergenVerificationStatus = Literal["verified", "needs_review", "unverified"]
AllergenMappingBasis = Literal[
    "direct_ingredient",
    "common_compound_or_cross_contamination",
    "botanical_or_regulatory_ambiguity",
]


@dataclass(frozen=True)
class IngredientCategoryDef:
    category_id: str
    display_name: str
    description: str


@dataclass(frozen=True)
class AliasDef:
    alias: str
    language: AliasLanguage


@dataclass(frozen=True)
class IngredientDef:
    ingredient_id: str
    canonical_name: str
    category_id: str
    aliases: tuple[AliasDef, ...] = ()
    distinct_from: tuple[str, ...] = ()
    notes: str = ""


@dataclass(frozen=True)
class AmbiguousTermDef:
    term: str
    reason: str
    candidate_ingredient_ids: tuple[str, ...]
    handling_policy: str


@dataclass(frozen=True)
class AllergenDef:
    allergen_id: str
    display_name: str
    description: str
    common_indian_sources: tuple[str, ...]
    distinct_from: tuple[str, ...] = ()


@dataclass(frozen=True)
class IngredientAllergenMappingDef:
    ingredient_id: str
    allergen_id: str
    verification_status: AllergenVerificationStatus
    basis: AllergenMappingBasis
    evidence_note: str


ALLERGY_SAFETY_DISCLAIMER = (
    "Allergy information is based on listed ingredients only and cannot guarantee "
    "allergy safety. Cross-contamination during farming, processing, packaging, or "
    "kitchen preparation cannot be ruled out."
)

ALLERGEN_RUNTIME_INTERPRETATION_RULES: dict[str, str] = {
    "verified": (
        "Confirmed listed allergen source. Display prominent allergy conflict warning "
        "when matched against user allergyPreferences."
    ),
    "needs_review": (
        "Potential compound-ingredient or cross-contamination risk. Display an "
        "incomplete / verify-product-label warning; MUST NOT be interpreted as a "
        "verified safety guarantee or allergen-free assurance."
    ),
    "unverified": (
        "Allergen status not yet verified. Display incomplete allergy information "
        "state; MUST NOT be interpreted as safe."
    ),
    "absentMapping": (
        "Absence of a mapping never guarantees an ingredient or recipe is allergen-free; "
        "cross-contamination cannot be ruled out."
    ),
}

UNRESOLVED_ALLERGEN_POLICY_NOTES: tuple[dict[str, object], ...] = (
    {
        "topic": "coconut_allergen_classification",
        "affectedIngredientIds": [
            "ing-coconut-fresh",
            "ing-coconut-dry",
            "ing-coconut-milk",
            "ing-coconut-oil",
        ],
        "status": "unresolved_policy_note",
        "policy": (
            "Coconut is not classified as a tree nut (alg-tree-nuts) in Cooking Buddy V1.0, "
            "and no separate coconut allergen category has been added to the approved "
            "allergyPreferences catalogue. Distinct coconut ingredient identities are preserved "
            "in the ingredient dictionary; users who wish to avoid coconut can record it via "
            "disliked ingredients or await a future product-owner allergen-catalogue revision."
        ),
    },
)

# Blueprint §5.3 core categories plus standard non-overlapping Indian-kitchen groups.
INGREDIENT_CATEGORIES: tuple[IngredientCategoryDef, ...] = (
    IngredientCategoryDef("cat-vegetables", "Vegetables", "Fresh vegetables, roots, gourds, and leafy greens."),
    IngredientCategoryDef("cat-fruits", "Fruits", "Fresh and dried fruits and citrus."),
    IngredientCategoryDef("cat-dairy", "Dairy", "Milk, curd, paneer, ghee, butter, cream, and cheeses."),
    IngredientCategoryDef("cat-grains", "Grains & Flours", "Rice, wheat, millets, oats, flours, breads, and pasta."),
    IngredientCategoryDef("cat-legumes-pulses", "Legumes & Pulses", "Dals, lentils, chickpeas, beans, and soy pulses."),
    IngredientCategoryDef("cat-spices", "Spices & Masalas", "Whole spices, ground spices, salts, and spice blends."),
    IngredientCategoryDef("cat-herbs-aromatics", "Herbs & Aromatics", "Fresh herbs, dried culinary herbs, and aromatics."),
    IngredientCategoryDef("cat-oils", "Oils & Fats", "Cooking oils and plant-based fats."),
    IngredientCategoryDef("cat-nuts-seeds", "Nuts & Seeds", "Peanuts, tree nuts, and culinary seeds."),
    IngredientCategoryDef("cat-meat-seafood", "Meat, Poultry, Eggs & Seafood", "Eggs, poultry, meat, fish, and shellfish."),
    IngredientCategoryDef("cat-baking", "Baking Ingredients", "Leavening agents, cocoa, chocolate, extracts, and baking staples."),
    IngredientCategoryDef("cat-condiments-sauces", "Condiments & Sauces", "Vinegars, sauces, pastes, chutneys, and stocks."),
    IngredientCategoryDef("cat-sweeteners", "Sweeteners", "Sugars, jaggery, honey, and syrups."),
    IngredientCategoryDef("cat-liquids", "Water & Beverages", "Water, coconut milk, tea, coffee, and liquid bases."),
)


def _en(*names: str) -> tuple[AliasDef, ...]:
    return tuple(AliasDef(n, "en") for n in names)


def _hi(*names: str) -> tuple[AliasDef, ...]:
    return tuple(AliasDef(n, "hi") for n in names)


def _reg(*names: str) -> tuple[AliasDef, ...]:
    return tuple(AliasDef(n, "regional") for n in names)


# Empirically grounded in the top 300 real dataset ingredients plus all Blueprint §5.3/§7.1 examples.
CANONICAL_INGREDIENTS: tuple[IngredientDef, ...] = (
    # --- Vegetables ---
    IngredientDef(
        "ing-potato",
        "Potato",
        "cat-vegetables",
        _en("potatoes", "baby potatoes", "baby potato") + _hi("aloo", "alu") + _reg("urulaikizhangu", "batata"),
    ),
    IngredientDef(
        "ing-sweet-potato",
        "Sweet Potato",
        "cat-vegetables",
        _en("sweet potatoes") + _hi("shakarkandi", "shakarkand"),
        distinct_from=("ing-potato",),
    ),
    IngredientDef(
        "ing-onion",
        "Onion",
        "cat-vegetables",
        _en("onions", "red onion", "red onions", "yellow onion", "white onion") + _hi("pyaz", "pyaaz") + _reg("kanda", "vengayam"),
        distinct_from=("ing-shallot", "ing-spring-onion"),
    ),
    IngredientDef(
        "ing-shallot",
        "Shallot",
        "cat-vegetables",
        _en("shallots", "pearl onions", "pearl onion", "sambar onions", "sambar onion") + _reg("chinna vengayam", "madras onion"),
        distinct_from=("ing-onion", "ing-spring-onion"),
    ),
    IngredientDef(
        "ing-spring-onion",
        "Spring Onion",
        "cat-vegetables",
        _en("spring onions", "spring onion greens", "scallion", "scallions", "green onion", "green onions") + _hi("hara pyaz"),
        distinct_from=("ing-onion", "ing-shallot"),
    ),
    IngredientDef(
        "ing-tomato",
        "Tomato",
        "cat-vegetables",
        _en("tomatoes", "cherry tomatoes", "cherry tomato", "ripe tomatoes") + _hi("tamatar") + _reg("thakkali"),
        distinct_from=("ing-tomato-puree", "ing-tomato-ketchup"),
    ),
    IngredientDef(
        "ing-garlic",
        "Garlic",
        "cat-vegetables",
        _en("garlic cloves", "fresh garlic") + _hi("lehsun", "lahsun") + _reg("poondu"),
        distinct_from=("ing-garlic-powder",),
    ),
    IngredientDef(
        "ing-ginger-fresh",
        "Fresh Ginger",
        "cat-vegetables",
        _en("ginger", "ginger root") + _hi("adrak") + _reg("inji"),
        distinct_from=("ing-ginger-powder",),
    ),
    IngredientDef(
        "ing-green-chilli",
        "Green Chilli",
        "cat-vegetables",
        _en("green chillies", "green chili", "green chilies", "fresh green chilli") + _hi("hari mirch", "hari mirchi") + _reg("pachai milagai"),
        distinct_from=("ing-red-chilli-dry", "ing-red-chilli-fresh", "ing-red-chilli-powder", "ing-red-chilli-flakes"),
    ),
    IngredientDef(
        "ing-red-chilli-fresh",
        "Fresh Red Chilli",
        "cat-vegetables",
        _en("fresh red chillies", "red chilli", "red chillies", "red chili", "red chilies") + _hi("taza lal mirch"),
        distinct_from=("ing-green-chilli", "ing-red-chilli-dry", "ing-red-chilli-powder"),
    ),
    IngredientDef(
        "ing-capsicum-green",
        "Green Capsicum",
        "cat-vegetables",
        _en("capsicum", "green bell pepper", "green bell peppers", "bell pepper") + _hi("shimla mirch", "hara shimla mirch"),
        distinct_from=("ing-capsicum-red", "ing-capsicum-yellow", "ing-green-chilli"),
    ),
    IngredientDef(
        "ing-capsicum-red",
        "Red Capsicum",
        "cat-vegetables",
        _en("red bell pepper", "red bell peppers") + _hi("lal shimla mirch"),
        distinct_from=("ing-capsicum-green", "ing-capsicum-yellow"),
    ),
    IngredientDef(
        "ing-capsicum-yellow",
        "Yellow Capsicum",
        "cat-vegetables",
        _en("yellow bell pepper", "yellow bell peppers") + _hi("peela shimla mirch"),
        distinct_from=("ing-capsicum-green", "ing-capsicum-red"),
    ),
    IngredientDef(
        "ing-eggplant",
        "Eggplant",
        "cat-vegetables",
        _en("brinjal", "aubergine", "eggplants", "brinjals") + _hi("baingan", "baigan") + _reg("kathirikai", "vankaya"),
    ),
    IngredientDef(
        "ing-okra",
        "Okra",
        "cat-vegetables",
        _en("lady finger", "ladies finger", "lady's finger") + _hi("bhindi") + _reg("vendakkai", "vendaikai", "bendakaya"),
    ),
    IngredientDef(
        "ing-carrot",
        "Carrot",
        "cat-vegetables",
        _en("carrots") + _hi("gajar", "gajjar"),
    ),
    IngredientDef(
        "ing-green-peas",
        "Green Peas",
        "cat-vegetables",
        _en("peas", "frozen green peas", "fresh green peas") + _hi("matar", "hara matar") + _reg("pattani"),
    ),
    IngredientDef(
        "ing-green-beans",
        "Green Beans",
        "cat-vegetables",
        _en("french beans", "string beans", "beans") + _hi("faras bean"),
    ),
    IngredientDef(
        "ing-spinach",
        "Spinach",
        "cat-vegetables",
        _en("spinach leaves", "baby spinach") + _hi("palak") + _reg("keerai"),
    ),
    IngredientDef(
        "ing-cauliflower",
        "Cauliflower",
        "cat-vegetables",
        _en("cauliflower florets") + _hi("gobi", "gobhi", "phool gobi"),
        distinct_from=("ing-cabbage", "ing-broccoli"),
    ),
    IngredientDef(
        "ing-cabbage",
        "Cabbage",
        "cat-vegetables",
        _en("green cabbage", "shredded cabbage") + _hi("patta gobi", "bandh gobi") + _reg("muttaikose"),
        distinct_from=("ing-cauliflower",),
    ),
    IngredientDef(
        "ing-broccoli",
        "Broccoli",
        "cat-vegetables",
        _en("broccoli florets"),
        distinct_from=("ing-cauliflower",),
    ),
    IngredientDef(
        "ing-mushroom-button",
        "Button Mushroom",
        "cat-vegetables",
        _en("button mushrooms", "mushrooms", "mushroom", "white mushrooms") + _hi("khumbi"),
    ),
    IngredientDef(
        "ing-sweet-corn",
        "Sweet Corn",
        "cat-vegetables",
        _en("sweet corn kernels", "corn kernels", "corn") + _hi("bhutta", "makka"),
        distinct_from=("ing-baby-corn", "ing-corn-flour"),
    ),
    IngredientDef(
        "ing-baby-corn",
        "Baby Corn",
        "cat-vegetables",
        _en("baby corns"),
        distinct_from=("ing-sweet-corn",),
    ),
    IngredientDef(
        "ing-cucumber",
        "Cucumber",
        "cat-vegetables",
        _en("cucumbers", "english cucumber") + _hi("kheera", "kakdi"),
    ),
    IngredientDef(
        "ing-pumpkin",
        "Pumpkin",
        "cat-vegetables",
        _en("yellow pumpkin", "red pumpkin") + _hi("kaddu") + _reg("parangikai", "bhopla"),
    ),
    IngredientDef(
        "ing-beetroot",
        "Beetroot",
        "cat-vegetables",
        _en("beet", "beets", "beetroots") + _hi("chukandar"),
    ),
    IngredientDef(
        "ing-zucchini-green",
        "Green Zucchini",
        "cat-vegetables",
        _en("zucchini", "courgette"),
    ),
    IngredientDef(
        "ing-bottle-gourd",
        "Bottle Gourd",
        "cat-vegetables",
        _en("calabash") + _hi("lauki", "ghiya", "doodhi") + _reg("sorakkai", "sorakaya"),
        distinct_from=("ing-bitter-gourd", "ing-ridge-gourd"),
    ),
    IngredientDef(
        "ing-bitter-gourd",
        "Bitter Gourd",
        "cat-vegetables",
        _en("bitter melon") + _hi("karela") + _reg("pavakkai", "kakarakaya"),
        distinct_from=("ing-bottle-gourd", "ing-ridge-gourd"),
    ),
    IngredientDef(
        "ing-ridge-gourd",
        "Ridge Gourd",
        "cat-vegetables",
        _hi("turai", "tori", "dodka") + _reg("peerkangai", "beerakaya"),
        distinct_from=("ing-bottle-gourd", "ing-bitter-gourd"),
    ),
    IngredientDef(
        "ing-ivy-gourd",
        "Ivy Gourd",
        "cat-vegetables",
        _en("tindora", "tendli") + _hi("kundru") + _reg("kovakkai", "dondakaya"),
    ),
    IngredientDef(
        "ing-radish",
        "Radish",
        "cat-vegetables",
        _en("white radish", "daikon") + _hi("mooli") + _reg("mullangi", "mooli/ mullangi"),
    ),
    IngredientDef(
        "ing-drumstick",
        "Drumstick",
        "cat-vegetables",
        _en("drumsticks", "moringa pods") + _hi("sahjan") + _reg("murungakkai"),
    ),
    IngredientDef(
        "ing-raw-banana",
        "Raw Banana",
        "cat-vegetables",
        _en("green banana", "plantain", "raw plantain") + _hi("kachcha kela") + _reg("vazhakkai"),
        distinct_from=("ing-banana-ripe",),
    ),
    IngredientDef(
        "ing-raw-papaya",
        "Raw Papaya",
        "cat-vegetables",
        _en("green papaya") + _hi("kachcha papita"),
    ),
    IngredientDef(
        "ing-elephant-yam",
        "Elephant Yam",
        "cat-vegetables",
        _en("yam") + _hi("suran", "jimikand") + _reg("senai kizhangu"),
    ),
    IngredientDef(
        "ing-colocasia-root",
        "Colocasia Root",
        "cat-vegetables",
        _en("taro root", "taro") + _hi("arbi", "arvi") + _reg("seppankizhangu"),
    ),
    IngredientDef(
        "ing-celery",
        "Celery",
        "cat-vegetables",
        _en("celery stalks", "celery stalk"),
    ),
    IngredientDef(
        "ing-lettuce-iceberg",
        "Iceberg Lettuce",
        "cat-vegetables",
        _en("lettuce", "lettuce leaves"),
    ),
    IngredientDef(
        "ing-olives-black",
        "Black Olives",
        "cat-vegetables",
        _en("black olive", "pitted black olives"),
    ),
    IngredientDef(
        "ing-jalapeno-pickled",
        "Pickled Jalapenos",
        "cat-vegetables",
        _en("pickled jalapeno", "jalapenos", "jalapeno"),
    ),
    IngredientDef(
        "ing-drumstick-leaves",
        "Drumstick Leaves",
        "cat-vegetables",
        _en("moringa leaves") + _hi("sahjan ke patte") + _reg("murungai keerai"),
        distinct_from=("ing-drumstick",),
    ),
    IngredientDef(
        "ing-raw-jackfruit",
        "Raw Jackfruit",
        "cat-vegetables",
        _en("jackfruit raw", "tender jackfruit") + _hi("kathal") + _reg("palakkai"),
    ),
    IngredientDef(
        "ing-cluster-beans",
        "Cluster Beans",
        "cat-vegetables",
        _en("guar beans") + _hi("gawar phali") + _reg("gavar", "kothavarangai", "goruchikkudu"),
        distinct_from=("ing-green-beans",),
    ),
    IngredientDef(
        "ing-amaranth-leaves",
        "Amaranth Leaves",
        "cat-vegetables",
        _en("green amaranth leaves") + _hi("chaulai") + _reg("thotakura", "arai keerai"),
        distinct_from=("ing-spinach",),
    ),
    IngredientDef(
        "ing-mangalorean-cucumber",
        "Mangalorean Cucumber",
        "cat-vegetables",
        _en("madras cucumber") + _reg("southekayi", "dosakaya"),
        distinct_from=("ing-cucumber",),
    ),
    # --- Fruits ---
    IngredientDef(
        "ing-lemon",
        "Lemon",
        "cat-fruits",
        _en("lemons", "lime", "lemon wedges") + _hi("nimbu", "neembu"),
        distinct_from=("ing-lemon-juice", "ing-lemon-zest"),
    ),
    IngredientDef(
        "ing-lemon-juice",
        "Lemon Juice",
        "cat-fruits",
        _en("fresh lemon juice", "lime juice") + _hi("nimbu ka ras"),
        distinct_from=("ing-lemon", "ing-lemon-zest"),
    ),
    IngredientDef(
        "ing-lemon-zest",
        "Lemon Zest",
        "cat-fruits",
        _en("lime zest", "grated lemon zest"),
        distinct_from=("ing-lemon", "ing-lemon-juice"),
    ),
    IngredientDef(
        "ing-coconut-fresh",
        "Fresh Coconut",
        "cat-fruits",
        _en("grated fresh coconut", "coconut") + _hi("taza nariyal") + _reg("thengai"),
        distinct_from=("ing-coconut-dry", "ing-coconut-milk", "ing-coconut-oil"),
    ),
    IngredientDef(
        "ing-coconut-dry",
        "Dry Coconut",
        "cat-fruits",
        _en("desiccated coconut", "dessicated coconut", "dried coconut", "copra") + _hi("sukha nariyal", "khopra"),
        distinct_from=("ing-coconut-fresh", "ing-coconut-milk", "ing-coconut-oil"),
    ),
    IngredientDef(
        "ing-mango",
        "Mango",
        "cat-fruits",
        _en("ripe mango", "mangoes", "raw mango") + _hi("aam", "kachcha aam"),
        distinct_from=("ing-amchur",),
    ),
    IngredientDef(
        "ing-banana-ripe",
        "Ripe Banana",
        "cat-fruits",
        _en("ripe bananas", "banana", "bananas") + _hi("kela"),
        distinct_from=("ing-raw-banana",),
    ),
    IngredientDef(
        "ing-apple",
        "Apple",
        "cat-fruits",
        _en("apples") + _hi("seb"),
    ),
    IngredientDef(
        "ing-pineapple",
        "Pineapple",
        "cat-fruits",
        _en("fresh pineapple") + _hi("ananas"),
    ),
    IngredientDef(
        "ing-strawberry",
        "Strawberry",
        "cat-fruits",
        _en("strawberries", "fresh strawberries"),
    ),
    IngredientDef(
        "ing-orange",
        "Orange",
        "cat-fruits",
        _en("oranges") + _hi("santra"),
        distinct_from=("ing-orange-juice", "ing-orange-zest"),
    ),
    IngredientDef(
        "ing-orange-juice",
        "Orange Juice",
        "cat-fruits",
        _en("fresh orange juice"),
        distinct_from=("ing-orange", "ing-orange-zest"),
    ),
    IngredientDef(
        "ing-orange-zest",
        "Orange Zest",
        "cat-fruits",
        _en("grated orange zest"),
        distinct_from=("ing-orange", "ing-orange-juice"),
    ),
    IngredientDef(
        "ing-avocado",
        "Avocado",
        "cat-fruits",
        _en("avocados", "ripe avocado"),
    ),
    IngredientDef(
        "ing-pomegranate",
        "Pomegranate",
        "cat-fruits",
        _en("pomegranate seeds", "fresh pomegranate fruit kernels", "pomegranate arils") + _hi("anar", "anaar"),
        distinct_from=("ing-anardana-powder",),
    ),
    IngredientDef(
        "ing-watermelon",
        "Watermelon",
        "cat-fruits",
        _hi("tarbooz"),
    ),
    IngredientDef(
        "ing-kiwi",
        "Kiwi",
        "cat-fruits",
        _en("kiwifruit", "kiwis"),
    ),
    IngredientDef(
        "ing-raisins",
        "Raisins",
        "cat-fruits",
        _en("golden raisins", "sultanas") + _hi("kishmish"),
    ),
    IngredientDef(
        "ing-dates",
        "Dates",
        "cat-fruits",
        _en("pitted dates", "medjool dates") + _hi("khajoor", "khajur"),
    ),
    IngredientDef(
        "ing-cranberries",
        "Cranberries",
        "cat-fruits",
        _en("dried cranberries"),
    ),
    IngredientDef(
        "ing-tamarind",
        "Tamarind",
        "cat-fruits",
        _en("tamarind pulp") + _hi("imli") + _reg("puli"),
        distinct_from=("ing-tamarind-paste", "ing-tamarind-water"),
    ),
    IngredientDef(
        "ing-tamarind-paste",
        "Tamarind Paste",
        "cat-condiments-sauces",
        _en("tamarind concentrate") + _hi("imli paste"),
        distinct_from=("ing-tamarind", "ing-tamarind-water"),
    ),
    IngredientDef(
        "ing-tamarind-water",
        "Tamarind Water",
        "cat-condiments-sauces",
        _en("tamarind extract") + _hi("imli ka pani"),
        distinct_from=("ing-tamarind", "ing-tamarind-paste"),
    ),
    IngredientDef(
        "ing-kokum",
        "Kokum",
        "cat-fruits",
        _en("dried kokum", "kokum petals") + _reg("amsul"),
    ),
    IngredientDef(
        "ing-mango-pulp",
        "Mango Pulp",
        "cat-fruits",
        _en("mango puree") + _hi("aam ras"),
        distinct_from=("ing-mango",),
    ),
    IngredientDef(
        "ing-dried-figs",
        "Dried Figs",
        "cat-fruits",
        _hi("anjeer"),
    ),
    IngredientDef(
        "ing-amla",
        "Indian Gooseberry",
        "cat-fruits",
        _hi("amla") + _reg("nellikai", "usirikaya"),
    ),
    # --- Dairy ---
    IngredientDef(
        "ing-milk",
        "Milk",
        "cat-dairy",
        _en("whole milk", "full cream milk", "dairy milk") + _hi("doodh", "dudh"),
        distinct_from=("ing-curd", "ing-condensed-milk", "ing-milk-powder", "ing-buttermilk", "ing-coconut-milk"),
    ),
    IngredientDef(
        "ing-curd",
        "Curd",
        "cat-dairy",
        _en("yogurt", "yoghurt", "plain yogurt", "plain curd") + _hi("dahi") + _reg("thayir", "perugu"),
        distinct_from=("ing-hung-curd", "ing-milk", "ing-buttermilk"),
    ),
    IngredientDef(
        "ing-hung-curd",
        "Hung Curd",
        "cat-dairy",
        _en("greek yogurt", "greek yoghurt", "thick curd") + _hi("chakka dahi"),
        distinct_from=("ing-curd",),
    ),
    IngredientDef(
        "ing-ghee",
        "Ghee",
        "cat-dairy",
        _en("clarified butter", "desi ghee") + _hi("shuddh ghee"),
        distinct_from=("ing-butter",),
    ),
    IngredientDef(
        "ing-butter",
        "Butter",
        "cat-dairy",
        _en("unsalted butter", "salted butter") + _hi("makkhan", "makhan"),
        distinct_from=("ing-ghee", "ing-peanut-butter"),
    ),
    IngredientDef(
        "ing-paneer",
        "Paneer",
        "cat-dairy",
        _en("cottage cheese", "indian cottage cheese", "homemade cottage cheese"),
        distinct_from=("ing-tofu",),
    ),
    IngredientDef(
        "ing-fresh-cream",
        "Fresh Cream",
        "cat-dairy",
        _en("heavy cream", "heavy whipping cream", "whipping cream", "cream") + _hi("malai"),
        distinct_from=("ing-sour-cream", "ing-cream-cheese"),
    ),
    IngredientDef(
        "ing-sour-cream",
        "Sour Cream",
        "cat-dairy",
        distinct_from=("ing-fresh-cream", "ing-curd"),
    ),
    IngredientDef(
        "ing-condensed-milk",
        "Condensed Milk",
        "cat-dairy",
        _en("sweetened condensed milk", "milkmaid"),
        distinct_from=("ing-milk", "ing-milk-powder"),
    ),
    IngredientDef(
        "ing-milk-powder",
        "Milk Powder",
        "cat-dairy",
        _en("dry milk powder", "skimmed milk powder"),
        distinct_from=("ing-milk", "ing-condensed-milk"),
    ),
    IngredientDef(
        "ing-buttermilk",
        "Buttermilk",
        "cat-dairy",
        _hi("chaas", "chhaas", "mattha") + _reg("mor", "majjiga"),
        distinct_from=("ing-milk", "ing-curd"),
    ),
    IngredientDef(
        "ing-khoya",
        "Khoya",
        "cat-dairy",
        _en("milk solids") + _hi("mawa", "khoa"),
    ),
    IngredientDef(
        "ing-mozzarella-cheese",
        "Mozzarella Cheese",
        "cat-dairy",
        _en("mozzarella", "shredded mozzarella"),
        distinct_from=("ing-cheddar-cheese", "ing-parmesan-cheese", "ing-feta-cheese", "ing-cream-cheese"),
    ),
    IngredientDef(
        "ing-parmesan-cheese",
        "Parmesan Cheese",
        "cat-dairy",
        _en("parmesan", "grated parmesan"),
        distinct_from=("ing-mozzarella-cheese", "ing-cheddar-cheese"),
    ),
    IngredientDef(
        "ing-cheddar-cheese",
        "Cheddar Cheese",
        "cat-dairy",
        _en("cheddar", "grated cheddar"),
        distinct_from=("ing-mozzarella-cheese", "ing-parmesan-cheese"),
    ),
    IngredientDef(
        "ing-feta-cheese",
        "Feta Cheese",
        "cat-dairy",
        _en("feta", "crumbled feta"),
    ),
    IngredientDef(
        "ing-cream-cheese",
        "Cream Cheese",
        "cat-dairy",
        _en("britannia cream cheese", "britannia cheese spread", "cheese spread"),
        distinct_from=("ing-fresh-cream",),
    ),
    IngredientDef(
        "ing-ricotta-cheese",
        "Ricotta Cheese",
        "cat-dairy",
        _en("ricotta"),
        distinct_from=("ing-paneer", "ing-cream-cheese"),
    ),
    # --- Grains & Flours ---
    IngredientDef(
        "ing-all-purpose-flour",
        "All Purpose Flour",
        "cat-grains",
        _en("plain flour", "refined flour", "vivatta maida") + _hi("maida"),
        distinct_from=("ing-whole-wheat-flour", "ing-gram-flour", "ing-rice-flour", "ing-corn-flour"),
    ),
    IngredientDef(
        "ing-whole-wheat-flour",
        "Whole Wheat Flour",
        "cat-grains",
        _en("wheat flour", "chapati flour") + _hi("atta", "gehun ka atta"),
        distinct_from=("ing-all-purpose-flour", "ing-gram-flour", "ing-broken-wheat"),
    ),
    IngredientDef(
        "ing-gram-flour",
        "Gram Flour",
        "cat-grains",
        _en("chickpea flour", "bengal gram flour") + _hi("besan") + _reg("kadalai maavu"),
        distinct_from=("ing-all-purpose-flour", "ing-whole-wheat-flour"),
    ),
    IngredientDef(
        "ing-rice-flour",
        "Rice Flour",
        "cat-grains",
        _hi("chawal ka atta") + _reg("arisi maavu"),
        distinct_from=("ing-rice", "ing-all-purpose-flour"),
    ),
    IngredientDef(
        "ing-corn-flour",
        "Corn Flour",
        "cat-grains",
        _en("cornstarch", "corn starch"),
        distinct_from=("ing-maize-flour", "ing-sweet-corn"),
    ),
    IngredientDef(
        "ing-maize-flour",
        "Maize Flour",
        "cat-grains",
        _en("yellow cornmeal", "cornmeal") + _hi("makki ka atta", "makke ka atta"),
        distinct_from=("ing-corn-flour",),
    ),
    IngredientDef(
        "ing-semolina",
        "Semolina",
        "cat-grains",
        _en("bombay rava") + _hi("sooji", "suji", "rava", "rawa"),
    ),
    IngredientDef(
        "ing-ragi-flour",
        "Ragi Flour",
        "cat-grains",
        _en("finger millet flour") + _hi("nachni flour", "nachni ka atta"),
    ),
    IngredientDef(
        "ing-bajra-flour",
        "Bajra Flour",
        "cat-grains",
        _en("pearl millet flour") + _hi("bajre ka atta"),
    ),
    IngredientDef(
        "ing-jowar-flour",
        "Jowar Flour",
        "cat-grains",
        _en("sorghum flour") + _hi("jowar ka atta"),
    ),
    IngredientDef(
        "ing-rice",
        "Rice",
        "cat-grains",
        _en("white rice", "cooked rice", "raw rice") + _hi("chawal") + _reg("arisi"),
        distinct_from=("ing-basmati-rice", "ing-brown-rice", "ing-idli-rice", "ing-poha"),
    ),
    IngredientDef(
        "ing-basmati-rice",
        "Basmati Rice",
        "cat-grains",
        _en("long grain basmati rice"),
        distinct_from=("ing-rice", "ing-brown-rice", "ing-idli-rice"),
    ),
    IngredientDef(
        "ing-brown-rice",
        "Brown Rice",
        "cat-grains",
        distinct_from=("ing-rice", "ing-basmati-rice"),
    ),
    IngredientDef(
        "ing-idli-rice",
        "Idli Rice",
        "cat-grains",
        _en("parboiled idli rice"),
        distinct_from=("ing-rice", "ing-basmati-rice"),
    ),
    IngredientDef(
        "ing-poha",
        "Flattened Rice",
        "cat-grains",
        _en("poha", "beaten rice", "thick poha", "thin poha") + _reg("aval", "atukulu"),
    ),
    IngredientDef(
        "ing-oats",
        "Oats",
        "cat-grains",
        _en("instant oats", "rolled oats", "oatmeal", "quick cooking oats"),
    ),
    IngredientDef(
        "ing-quinoa",
        "Quinoa",
        "cat-grains",
        _en("white quinoa"),
    ),
    IngredientDef(
        "ing-foxtail-millet",
        "Foxtail Millet",
        "cat-grains",
        _hi("kangni") + _reg("thinai", "korralu"),
    ),
    IngredientDef(
        "ing-broken-wheat",
        "Broken Wheat",
        "cat-grains",
        _en("cracked wheat", "bulgur wheat") + _hi("dalia", "daliya", "lapsi"),
        distinct_from=("ing-whole-wheat-flour",),
    ),
    IngredientDef(
        "ing-bread-wheat",
        "Whole Wheat Bread",
        "cat-grains",
        _en("wheat brown bread", "brown bread", "whole wheat bread slices", "bread slices"),
        distinct_from=("ing-breadcrumbs",),
    ),
    IngredientDef(
        "ing-breadcrumbs",
        "Bread Crumbs",
        "cat-grains",
        _en("whole wheat bread crumbs", "breadcrumbs", "panko breadcrumbs"),
        distinct_from=("ing-bread-wheat",),
    ),
    IngredientDef(
        "ing-pasta-spaghetti",
        "Spaghetti Pasta",
        "cat-grains",
        _en("spaghetti"),
        distinct_from=("ing-pasta-penne",),
    ),
    IngredientDef(
        "ing-pasta-penne",
        "Penne Pasta",
        "cat-grains",
        _en("penne"),
        distinct_from=("ing-pasta-spaghetti",),
    ),
    IngredientDef(
        "ing-tortilla",
        "Tortillas",
        "cat-grains",
        _en("tortilla", "flour tortillas", "corn tortillas"),
    ),
    IngredientDef(
        "ing-muesli",
        "Muesli",
        "cat-grains",
    ),
    IngredientDef(
        "ing-idli-dosa-batter",
        "Idli Dosa Batter",
        "cat-grains",
        _en("idli batter", "dosa batter"),
    ),
    IngredientDef(
        "ing-oats-flour",
        "Oats Flour",
        "cat-grains",
        _en("oat flour"),
        distinct_from=("ing-oats",),
    ),
    IngredientDef(
        "ing-sabudana",
        "Tapioca Pearls",
        "cat-grains",
        _en("sago") + _hi("sabudana") + _reg("javvarisi", "saggubiyyam"),
    ),
    IngredientDef(
        "ing-vermicelli",
        "Vermicelli",
        "cat-grains",
        _en("roasted vermicelli") + _hi("seviyan") + _reg("semiya", "sevai"),
    ),
    IngredientDef(
        "ing-hakka-noodles",
        "Hakka Noodles",
        "cat-grains",
        _en("chowmein noodles"),
        distinct_from=("ing-pasta-spaghetti", "ing-pasta-penne"),
    ),
    IngredientDef(
        "ing-barnyard-millet",
        "Barnyard Millet",
        "cat-grains",
        _hi("sama", "samak", "sanwa") + _reg("kuthiraivali"),
        distinct_from=("ing-foxtail-millet",),
    ),
    IngredientDef(
        "ing-buckwheat-flour",
        "Buckwheat Flour",
        "cat-grains",
        _hi("kuttu ka atta", "kuttu atta", "kuttu flour"),
        distinct_from=("ing-whole-wheat-flour", "ing-all-purpose-flour"),
    ),
    IngredientDef(
        "ing-burger-buns",
        "Burger Buns",
        "cat-grains",
        _en("burger bun"),
        distinct_from=("ing-bread-wheat",),
    ),
    IngredientDef(
        "ing-puffed-rice",
        "Puffed Rice",
        "cat-grains",
        _hi("murmura") + _reg("kurmura", "pori", "mamra"),
        distinct_from=("ing-poha", "ing-rice"),
    ),
    IngredientDef(
        "ing-red-matta-rice",
        "Red Matta Rice",
        "cat-grains",
        _reg("kerala matta rice", "palakkadan matta rice", "matta rice"),
        distinct_from=("ing-rice", "ing-basmati-rice", "ing-brown-rice"),
    ),
    IngredientDef(
        "ing-sev",
        "Sev",
        "cat-condiments-sauces",
        _en("nylon sev", "besan sev"),
    ),
    # --- Legumes & Pulses ---
    IngredientDef(
        "ing-toor-dal",
        "Toor Dal",
        "cat-legumes-pulses",
        _en("split pigeon peas", "pigeon pea lentils") + _hi("arhar dal", "tuvar dal", "tur dal"),
        distinct_from=("ing-moong-dal-yellow", "ing-chana-dal", "ing-urad-dal-white", "ing-masoor-dal"),
    ),
    IngredientDef(
        "ing-urad-dal-white",
        "White Urad Dal",
        "cat-legumes-pulses",
        _en("split urad dal", "skinned black gram") + _hi("dhuli urad dal", "urad dal") + _reg("ulutham paruppu"),
        distinct_from=("ing-urad-dal-black", "ing-toor-dal", "ing-chana-dal"),
    ),
    IngredientDef(
        "ing-urad-dal-black",
        "Black Urad Dal",
        "cat-legumes-pulses",
        _en("whole black gram", "black gram lentils") + _hi("sabut urad dal", "kali urad dal"),
        distinct_from=("ing-urad-dal-white",),
    ),
    IngredientDef(
        "ing-chana-dal",
        "Chana Dal",
        "cat-legumes-pulses",
        _en("bengal gram dal", "split bengal gram", "split chickpeas") + _reg("kadalai paruppu"),
        distinct_from=("ing-roasted-gram-dal", "ing-kabuli-chana", "ing-kala-chana"),
    ),
    IngredientDef(
        "ing-roasted-gram-dal",
        "Roasted Gram Dal",
        "cat-legumes-pulses",
        _en("roasted chana dal", "dalia dal") + _hi("bhuna chana dal") + _reg("pottukadalai"),
        distinct_from=("ing-chana-dal",),
    ),
    IngredientDef(
        "ing-moong-dal-yellow",
        "Yellow Moong Dal",
        "cat-legumes-pulses",
        _en("split yellow mung dal", "split moong dal") + _hi("peeli moong dal", "moong dal"),
        distinct_from=("ing-moong-dal-green", "ing-moong-sprouts", "ing-toor-dal"),
    ),
    IngredientDef(
        "ing-moong-dal-green",
        "Green Moong Dal",
        "cat-legumes-pulses",
        _en("whole green gram", "whole green moong", "mung beans") + _hi("sabut moong", "hari moong dal"),
        distinct_from=("ing-moong-dal-yellow", "ing-moong-sprouts"),
    ),
    IngredientDef(
        "ing-moong-sprouts",
        "Green Moong Sprouts",
        "cat-legumes-pulses",
        _en("moong sprouts", "mung bean sprouts", "sprouted moong") + _hi("ankurit moong"),
        distinct_from=("ing-moong-dal-green",),
    ),
    IngredientDef(
        "ing-masoor-dal",
        "Masoor Dal",
        "cat-legumes-pulses",
        _en("red lentils", "pink lentils") + _hi("lal masoor dal"),
        distinct_from=("ing-toor-dal", "ing-moong-dal-yellow"),
    ),
    IngredientDef(
        "ing-kabuli-chana",
        "Chickpeas",
        "cat-legumes-pulses",
        _en("white chickpeas", "garbanzo beans") + _hi("kabuli chana", "chole"),
        distinct_from=("ing-kala-chana", "ing-chana-dal"),
    ),
    IngredientDef(
        "ing-kala-chana",
        "Black Chickpeas",
        "cat-legumes-pulses",
        _en("brown chickpeas", "bengal gram") + _hi("kala chana", "desi chana"),
        distinct_from=("ing-kabuli-chana", "ing-chana-dal"),
    ),
    IngredientDef(
        "ing-rajma",
        "Kidney Beans",
        "cat-legumes-pulses",
        _en("red kidney beans") + _hi("rajma"),
    ),
    IngredientDef(
        "ing-black-eyed-beans",
        "Black Eyed Beans",
        "cat-legumes-pulses",
        _en("black eyed peas", "cowpeas") + _hi("lobia") + _reg("karamani"),
    ),
    IngredientDef(
        "ing-horse-gram",
        "Horse Gram Dal",
        "cat-legumes-pulses",
        _en("horse gram") + _hi("kulthi dal") + _reg("kollu"),
    ),
    IngredientDef(
        "ing-tofu",
        "Tofu",
        "cat-legumes-pulses",
        _en("firm tofu", "soy paneer", "bean curd"),
        distinct_from=("ing-paneer", "ing-soy-chunks"),
    ),
    IngredientDef(
        "ing-soy-chunks",
        "Soy Chunks",
        "cat-legumes-pulses",
        _en("soya chunks", "textured vegetable protein", "meal maker") + _hi("soya badi"),
        distinct_from=("ing-tofu",),
    ),
    IngredientDef(
        "ing-hyacinth-beans",
        "Hyacinth Beans",
        "cat-legumes-pulses",
        _en("field beans") + _reg("avarekalu", "lilva beans", "avarekalu / lilva beans", "val papdi"),
        distinct_from=("ing-green-beans", "ing-green-peas"),
    ),
    # --- Spices & Masalas ---
    IngredientDef(
        "ing-salt",
        "Salt",
        "cat-spices",
        _en("table salt", "cooking salt") + _hi("namak"),
        distinct_from=("ing-black-salt", "ing-rock-salt", "ing-sea-salt"),
    ),
    IngredientDef(
        "ing-black-salt",
        "Black Salt",
        "cat-spices",
        _hi("kala namak"),
        distinct_from=("ing-salt", "ing-rock-salt"),
    ),
    IngredientDef(
        "ing-rock-salt",
        "Rock Salt",
        "cat-spices",
        _hi("sendha namak"),
        distinct_from=("ing-salt", "ing-black-salt"),
    ),
    IngredientDef(
        "ing-sea-salt",
        "Sea Salt",
        "cat-spices",
        distinct_from=("ing-salt",),
    ),
    IngredientDef(
        "ing-turmeric-powder",
        "Turmeric Powder",
        "cat-spices",
        _en("ground turmeric", "turmeric") + _hi("haldi", "haldi powder") + _reg("manjal thool"),
    ),
    IngredientDef(
        "ing-red-chilli-powder",
        "Red Chilli Powder",
        "cat-spices",
        _en("red chili powder", "chilli powder", "cayenne pepper") + _hi("lal mirch powder"),
        distinct_from=("ing-kashmiri-chilli-powder", "ing-red-chilli-dry", "ing-red-chilli-flakes", "ing-green-chilli"),
    ),
    IngredientDef(
        "ing-kashmiri-chilli-powder",
        "Kashmiri Red Chilli Powder",
        "cat-spices",
        _en("kashmiri chilli powder") + _hi("kashmiri lal mirch"),
        distinct_from=("ing-red-chilli-powder", "ing-red-chilli-dry"),
    ),
    IngredientDef(
        "ing-red-chilli-dry",
        "Dry Red Chilli",
        "cat-spices",
        _en("dry red chillies", "dried red chillies", "dried red chilli", "byadagi dried chillies", "whole dry red chillies") + _hi("sukhi lal mirch", "sabut lal mirch"),
        distinct_from=("ing-green-chilli", "ing-red-chilli-fresh", "ing-red-chilli-powder", "ing-red-chilli-flakes"),
    ),
    IngredientDef(
        "ing-red-chilli-flakes",
        "Red Chilli Flakes",
        "cat-spices",
        _en("chilli flakes", "crushed red pepper", "crushed red pepper flakes"),
        distinct_from=("ing-red-chilli-powder", "ing-red-chilli-dry"),
    ),
    IngredientDef(
        "ing-paprika-powder",
        "Paprika Powder",
        "cat-spices",
        _en("paprika", "smoked paprika"),
        distinct_from=("ing-red-chilli-powder",),
    ),
    IngredientDef(
        "ing-cumin-seeds",
        "Cumin Seeds",
        "cat-spices",
        _en("whole cumin") + _hi("jeera", "sabut jeera") + _reg("jeeragam"),
        distinct_from=("ing-cumin-powder",),
    ),
    IngredientDef(
        "ing-cumin-powder",
        "Cumin Powder",
        "cat-spices",
        _en("ground cumin", "roasted cumin powder") + _hi("jeera powder", "bhuna jeera powder"),
        distinct_from=("ing-cumin-seeds",),
    ),
    IngredientDef(
        "ing-coriander-seeds",
        "Coriander Seeds",
        "cat-spices",
        _en("whole coriander", "dhania seeds") + _hi("sabut dhaniya", "dhaniya seeds"),
        distinct_from=("ing-coriander-leaves", "ing-coriander-powder"),
    ),
    IngredientDef(
        "ing-coriander-powder",
        "Coriander Powder",
        "cat-spices",
        _en("ground coriander") + _hi("dhaniya powder", "dhania powder"),
        distinct_from=("ing-coriander-leaves", "ing-coriander-seeds"),
    ),
    IngredientDef(
        "ing-mustard-seeds",
        "Mustard Seeds",
        "cat-spices",
        _en("black mustard seeds", "yellow mustard seeds") + _hi("rai", "sarson ke daane") + _reg("kadugu", "aavalu"),
        distinct_from=("ing-mustard-oil", "ing-dijon-mustard"),
    ),
    IngredientDef(
        "ing-asafoetida",
        "Asafoetida",
        "cat-spices",
        _en("ssp asafoetida", "pinch asafoetida") + _hi("hing", "heeng") + _reg("perungayam"),
    ),
    IngredientDef(
        "ing-black-pepper-powder",
        "Black Pepper Powder",
        "cat-spices",
        _en("ground black pepper", "black pepper") + _hi("kali mirch powder"),
        distinct_from=("ing-black-peppercorns", "ing-white-pepper-powder"),
    ),
    IngredientDef(
        "ing-black-peppercorns",
        "Whole Black Peppercorns",
        "cat-spices",
        _en("black peppercorns", "black pepper corns", "whole black pepper corns") + _hi("kali mirch", "sabut kali mirch"),
        distinct_from=("ing-black-pepper-powder",),
    ),
    IngredientDef(
        "ing-white-pepper-powder",
        "White Pepper Powder",
        "cat-spices",
        _en("ground white pepper") + _hi("safed mirch powder"),
        distinct_from=("ing-black-pepper-powder",),
    ),
    IngredientDef(
        "ing-garam-masala",
        "Garam Masala Powder",
        "cat-spices",
        _en("garam masala"),
    ),
    IngredientDef(
        "ing-chaat-masala",
        "Chaat Masala Powder",
        "cat-spices",
        _en("chaat masala"),
    ),
    IngredientDef(
        "ing-sambar-powder",
        "Sambar Powder",
        "cat-spices",
        _en("sambhar powder"),
    ),
    IngredientDef(
        "ing-pav-bhaji-masala",
        "Pav Bhaji Masala",
        "cat-spices",
    ),
    IngredientDef(
        "ing-goda-masala",
        "Goda Masala",
        "cat-spices",
        _en("maharashtrian goda masala") + _reg("kala masala"),
    ),
    IngredientDef(
        "ing-panch-phoran",
        "Panch Phoran Masala",
        "cat-spices",
        _en("panch phoron", "five spice bengali blend"),
    ),
    IngredientDef(
        "ing-cinnamon-stick",
        "Cinnamon Stick",
        "cat-spices",
        _en("cinnamon sticks", "whole cinnamon") + _hi("dalchini") + _reg("pattai"),
        distinct_from=("ing-cinnamon-powder",),
    ),
    IngredientDef(
        "ing-cinnamon-powder",
        "Cinnamon Powder",
        "cat-spices",
        _en("ground cinnamon") + _hi("dalchini powder"),
        distinct_from=("ing-cinnamon-stick",),
    ),
    IngredientDef(
        "ing-cardamom-green",
        "Green Cardamom",
        "cat-spices",
        _en("cardamom pods/seeds", "cardamom pods", "green cardamom pods") + _hi("elaichi", "choti elaichi") + _reg("elakkai"),
        distinct_from=("ing-cardamom-black", "ing-cardamom-powder"),
    ),
    IngredientDef(
        "ing-cardamom-black",
        "Black Cardamom",
        "cat-spices",
        _en("black cardamom pods") + _hi("badi elaichi", "moti elaichi"),
        distinct_from=("ing-cardamom-green", "ing-cardamom-powder"),
    ),
    IngredientDef(
        "ing-cardamom-powder",
        "Cardamom Powder",
        "cat-spices",
        _en("ground cardamom") + _hi("elaichi powder"),
        distinct_from=("ing-cardamom-green", "ing-cardamom-black"),
    ),
    IngredientDef(
        "ing-cloves",
        "Cloves",
        "cat-spices",
        _en("whole cloves", "clove") + _hi("laung", "lavang") + _reg("krambu"),
    ),
    IngredientDef(
        "ing-bay-leaf",
        "Bay Leaf",
        "cat-spices",
        _en("bay leaves") + _hi("tej patta"),
    ),
    IngredientDef(
        "ing-fennel-seeds",
        "Fennel Seeds",
        "cat-spices",
        _hi("saunf") + _reg("sombu"),
        distinct_from=("ing-fennel-powder",),
    ),
    IngredientDef(
        "ing-fennel-powder",
        "Fennel Powder",
        "cat-spices",
        _en("ground fennel") + _hi("saunf powder"),
        distinct_from=("ing-fennel-seeds",),
    ),
    IngredientDef(
        "ing-fenugreek-seeds",
        "Fenugreek Seeds",
        "cat-spices",
        _hi("methi seeds", "methi dana") + _reg("vendhayam"),
        distinct_from=("ing-fenugreek-leaves-fresh", "ing-kasuri-methi"),
    ),
    IngredientDef(
        "ing-carom-seeds",
        "Carom Seeds",
        "cat-spices",
        _hi("ajwain", "ajvain") + _reg("omam"),
    ),
    IngredientDef(
        "ing-nigella-seeds",
        "Nigella Seeds",
        "cat-spices",
        _en("onion nigella seeds", "black cumin") + _hi("kalonji"),
    ),
    IngredientDef(
        "ing-star-anise",
        "Star Anise",
        "cat-spices",
        _hi("chakra phool"),
    ),
    IngredientDef(
        "ing-nutmeg",
        "Nutmeg",
        "cat-spices",
        _en("whole nutmeg") + _hi("jaiphal"),
        distinct_from=("ing-nutmeg-powder", "ing-mace"),
    ),
    IngredientDef(
        "ing-nutmeg-powder",
        "Nutmeg Powder",
        "cat-spices",
        _en("ground nutmeg") + _hi("jaiphal powder"),
        distinct_from=("ing-nutmeg",),
    ),
    IngredientDef(
        "ing-mace",
        "Mace",
        "cat-spices",
        _hi("javitri"),
        distinct_from=("ing-nutmeg",),
    ),
    IngredientDef(
        "ing-amchur",
        "Dry Mango Powder",
        "cat-spices",
        _en("amchur powder") + _hi("amchur", "aamchur"),
        distinct_from=("ing-mango",),
    ),
    IngredientDef(
        "ing-anardana-powder",
        "Anardana Powder",
        "cat-spices",
        _en("dried pomegranate powder") + _hi("anardana"),
        distinct_from=("ing-pomegranate",),
    ),
    IngredientDef(
        "ing-ginger-powder",
        "Dry Ginger Powder",
        "cat-spices",
        _en("ginger powder", "ground ginger") + _hi("sonth", "saunth", "adrak powder"),
        distinct_from=("ing-ginger-fresh",),
    ),
    IngredientDef(
        "ing-garlic-powder",
        "Garlic Powder",
        "cat-spices",
        _hi("lehsun powder"),
        distinct_from=("ing-garlic",),
    ),
    IngredientDef(
        "ing-saffron",
        "Saffron Strands",
        "cat-spices",
        _en("saffron") + _hi("kesar") + _reg("kungumapoo"),
    ),
    IngredientDef(
        "ing-rasam-powder",
        "Rasam Powder",
        "cat-spices",
        _reg("rasam podi"),
        distinct_from=("ing-sambar-powder",),
    ),
    IngredientDef(
        "ing-kashmiri-dry-red-chilli",
        "Kashmiri Dry Red Chilli",
        "cat-spices",
        _en("kashmiri dry red chillies", "kashmiri red chillies"),
        distinct_from=("ing-kashmiri-chilli-powder", "ing-red-chilli-dry"),
    ),
    # --- Herbs & Aromatics ---
    IngredientDef(
        "ing-coriander-leaves",
        "Coriander Leaves",
        "cat-herbs-aromatics",
        _en("fresh coriander", "green coriander", "cilantro", "cilantro leaves") + _hi("hara dhaniya", "dhaniya patta", "dhania patta") + _reg("kothamalli", "kothimbir"),
        distinct_from=("ing-coriander-seeds", "ing-coriander-powder"),
    ),
    IngredientDef(
        "ing-curry-leaves",
        "Curry Leaves",
        "cat-herbs-aromatics",
        _en("fresh curry leaves") + _hi("kadi patta", "curry patta") + _reg("karuveppilai"),
    ),
    IngredientDef(
        "ing-mint-leaves",
        "Mint Leaves",
        "cat-herbs-aromatics",
        _en("fresh mint", "mint") + _hi("pudina", "pudina patta"),
    ),
    IngredientDef(
        "ing-fenugreek-leaves-fresh",
        "Fresh Fenugreek Leaves",
        "cat-herbs-aromatics",
        _en("fenugreek leaves") + _hi("methi leaves", "hari methi"),
        distinct_from=("ing-fenugreek-seeds", "ing-kasuri-methi"),
    ),
    IngredientDef(
        "ing-kasuri-methi",
        "Kasuri Methi",
        "cat-herbs-aromatics",
        _en("dried fenugreek leaves", "dry fenugreek leaves") + _hi("kasoori methi"),
        distinct_from=("ing-fenugreek-seeds", "ing-fenugreek-leaves-fresh"),
    ),
    IngredientDef(
        "ing-basil-leaves",
        "Basil Leaves",
        "cat-herbs-aromatics",
        _en("fresh basil", "sweet basil"),
    ),
    IngredientDef(
        "ing-parsley-leaves",
        "Parsley Leaves",
        "cat-herbs-aromatics",
        _en("fresh parsley", "parsley"),
    ),
    IngredientDef(
        "ing-dill-leaves",
        "Dill Leaves",
        "cat-herbs-aromatics",
        _en("fresh dill", "dill") + _hi("suva bhaji", "soya saag"),
    ),
    IngredientDef(
        "ing-oregano-dried",
        "Dried Oregano",
        "cat-herbs-aromatics",
        _en("oregano"),
    ),
    IngredientDef(
        "ing-thyme-dried",
        "Dried Thyme",
        "cat-herbs-aromatics",
        _en("dried thyme leaves"),
        distinct_from=("ing-thyme-fresh",),
    ),
    IngredientDef(
        "ing-thyme-fresh",
        "Fresh Thyme",
        "cat-herbs-aromatics",
        _en("fresh thyme leaves", "thyme"),
        distinct_from=("ing-thyme-dried",),
    ),
    IngredientDef(
        "ing-rosemary",
        "Rosemary",
        "cat-herbs-aromatics",
        _en("fresh rosemary", "dried rosemary"),
    ),
    IngredientDef(
        "ing-italian-seasoning",
        "Italian Seasoning",
        "cat-herbs-aromatics",
    ),
    IngredientDef(
        "ing-lemongrass",
        "Lemongrass",
        "cat-herbs-aromatics",
        _en("lemongrass stalks", "lemon grass"),
    ),
    # --- Oils & Fats ---
    IngredientDef(
        "ing-sunflower-oil",
        "Sunflower Oil",
        "cat-oils",
        _en("refined sunflower oil"),
    ),
    IngredientDef(
        "ing-olive-oil",
        "Olive Oil",
        "cat-oils",
        _en("extra virgin olive oil", "figaro pure olive oil", "pure olive oil"),
    ),
    IngredientDef(
        "ing-mustard-oil",
        "Mustard Oil",
        "cat-oils",
        _hi("sarson ka tel"),
        distinct_from=("ing-mustard-seeds", "ing-dijon-mustard"),
    ),
    IngredientDef(
        "ing-coconut-oil",
        "Coconut Oil",
        "cat-oils",
        _en("virgin coconut oil") + _hi("nariyal ka tel"),
        distinct_from=("ing-coconut-fresh", "ing-coconut-dry", "ing-coconut-milk"),
    ),
    IngredientDef(
        "ing-sesame-oil",
        "Sesame Oil",
        "cat-oils",
        _en("gingelly oil", "toasted sesame oil") + _hi("til ka tel") + _reg("nallennai"),
        distinct_from=("ing-sesame-seeds",),
    ),
    # --- Nuts & Seeds ---
    IngredientDef(
        "ing-peanut",
        "Peanuts",
        "cat-nuts-seeds",
        _en("raw peanuts", "roasted peanuts", "groundnuts", "peanut") + _hi("moongphali", "mungfali") + _reg("verkadalai", "shengdana"),
        distinct_from=("ing-almond", "ing-cashew", "ing-walnut", "ing-pistachio", "ing-peanut-butter"),
    ),
    IngredientDef(
        "ing-peanut-butter",
        "Peanut Butter",
        "cat-nuts-seeds",
        distinct_from=("ing-peanut", "ing-butter"),
    ),
    IngredientDef(
        "ing-almond",
        "Almonds",
        "cat-nuts-seeds",
        _en("almond", "slivered almonds", "blanched almonds") + _hi("badam"),
        distinct_from=("ing-peanut", "ing-almond-meal"),
    ),
    IngredientDef(
        "ing-almond-meal",
        "Almond Meal",
        "cat-nuts-seeds",
        _en("almond flour", "ground almonds") + _hi("badam flour"),
        distinct_from=("ing-almond", "ing-peanut"),
    ),
    IngredientDef(
        "ing-cashew",
        "Cashew Nuts",
        "cat-nuts-seeds",
        _en("cashews", "cashew", "whole cashews") + _hi("kaju") + _reg("mundiri"),
        distinct_from=("ing-peanut",),
    ),
    IngredientDef(
        "ing-pistachio",
        "Pistachios",
        "cat-nuts-seeds",
        _en("pistachio") + _hi("pista"),
        distinct_from=("ing-peanut",),
    ),
    IngredientDef(
        "ing-walnut",
        "Walnuts",
        "cat-nuts-seeds",
        _en("walnut") + _hi("akhrot"),
        distinct_from=("ing-peanut",),
    ),
    IngredientDef(
        "ing-sesame-seeds",
        "Sesame Seeds",
        "cat-nuts-seeds",
        _en("white sesame seeds", "black sesame seeds") + _hi("til", "til seeds", "safed til") + _reg("ellu"),
        distinct_from=("ing-sesame-oil",),
    ),
    IngredientDef(
        "ing-poppy-seeds",
        "Poppy Seeds",
        "cat-nuts-seeds",
        _en("white poppy seeds") + _hi("khus khus", "khas khas") + _reg("posto", "kasakasa"),
    ),
    IngredientDef(
        "ing-chia-seeds",
        "Chia Seeds",
        "cat-nuts-seeds",
    ),
    IngredientDef(
        "ing-flax-seed-powder",
        "Flax Seed Powder",
        "cat-nuts-seeds",
        _en("ground flaxseed", "flaxseed meal") + _hi("alsi powder"),
    ),
    IngredientDef(
        "ing-makhana",
        "Fox Nuts",
        "cat-nuts-seeds",
        _en("lotus seeds", "puffed lotus seeds") + _hi("phool makhana", "makhana"),
        distinct_from=("ing-peanut", "ing-almond", "ing-cashew"),
        notes="Botanical lotus seed; not a peanut or tree nut.",
    ),
    # --- Meat, Poultry, Eggs & Seafood ---
    IngredientDef(
        "ing-egg",
        "Egg",
        "cat-meat-seafood",
        _en("eggs", "whole eggs", "chicken egg") + _hi("anda", "ande"),
    ),
    IngredientDef(
        "ing-chicken",
        "Chicken",
        "cat-meat-seafood",
        _en("chicken breasts", "chicken breast", "boneless chicken", "chicken thighs") + _hi("murgh"),
    ),
    IngredientDef(
        "ing-mutton",
        "Mutton",
        "cat-meat-seafood",
        _en("goat meat", "lamb"),
    ),
    IngredientDef(
        "ing-prawns",
        "Prawns",
        "cat-meat-seafood",
        _en("shrimp", "shrimps", "prawn") + _hi("jhinga"),
    ),
    IngredientDef(
        "ing-fish",
        "Fish",
        "cat-meat-seafood",
        _en("fish fillets", "fish steaks") + _hi("machli"),
    ),
    IngredientDef(
        "ing-egg-yolk",
        "Egg Yolk",
        "cat-meat-seafood",
        _en("egg yolks"),
        distinct_from=("ing-egg", "ing-egg-white"),
    ),
    IngredientDef(
        "ing-egg-white",
        "Egg White",
        "cat-meat-seafood",
        _en("egg whites"),
        distinct_from=("ing-egg", "ing-egg-yolk"),
    ),
    # --- Baking Ingredients ---
    IngredientDef(
        "ing-baking-powder",
        "Baking Powder",
        "cat-baking",
        distinct_from=("ing-baking-soda",),
    ),
    IngredientDef(
        "ing-baking-soda",
        "Baking Soda",
        "cat-baking",
        _en("cooking soda", "bicarbonate of soda", "sodium bicarbonate") + _hi("meetha soda"),
        distinct_from=("ing-baking-powder", "ing-fruit-salt"),
    ),
    IngredientDef(
        "ing-fruit-salt",
        "Fruit Salt",
        "cat-baking",
        _en("enos fruit salt", "eno fruit salt"),
        distinct_from=("ing-baking-soda", "ing-baking-powder"),
    ),
    IngredientDef(
        "ing-active-dry-yeast",
        "Active Dry Yeast",
        "cat-baking",
        _en("dry yeast", "instant yeast", "yeast"),
    ),
    IngredientDef(
        "ing-vanilla-extract",
        "Vanilla Extract",
        "cat-baking",
        _en("vanilla essence"),
    ),
    IngredientDef(
        "ing-cocoa-powder",
        "Cocoa Powder",
        "cat-baking",
        _en("unsweetened cocoa powder"),
    ),
    IngredientDef(
        "ing-dark-chocolate",
        "Dark Chocolate",
        "cat-baking",
        _en("chocolate chips", "dark chocolate chips"),
    ),
    IngredientDef(
        "ing-rose-water",
        "Rose Water",
        "cat-baking",
        _hi("gulab jal"),
    ),
    IngredientDef(
        "ing-custard-powder",
        "Custard Powder",
        "cat-baking",
        _en("vanilla custard powder"),
    ),
    # --- Condiments & Sauces ---
    IngredientDef(
        "ing-soy-sauce",
        "Soy Sauce",
        "cat-condiments-sauces",
        _en("dark soy sauce", "light soy sauce", "soya sauce"),
    ),
    IngredientDef(
        "ing-tomato-puree",
        "Tomato Puree",
        "cat-condiments-sauces",
        _en("homemade tomato puree", "canned tomato puree"),
        distinct_from=("ing-tomato", "ing-tomato-ketchup"),
    ),
    IngredientDef(
        "ing-tomato-ketchup",
        "Tomato Ketchup",
        "cat-condiments-sauces",
        _en("ketchup", "tomato sauce"),
        distinct_from=("ing-tomato", "ing-tomato-puree"),
    ),
    IngredientDef(
        "ing-red-chilli-sauce",
        "Red Chilli Sauce",
        "cat-condiments-sauces",
        _en("sweet and spicy red chilli sauce", "tabasco original", "sriracha sauce"),
        distinct_from=("ing-green-chilli-sauce",),
    ),
    IngredientDef(
        "ing-green-chilli-sauce",
        "Green Chilli Sauce",
        "cat-condiments-sauces",
        _en("green chilli paste"),
        distinct_from=("ing-red-chilli-sauce",),
    ),
    IngredientDef(
        "ing-vinegar",
        "Vinegar",
        "cat-condiments-sauces",
        _en("white vinegar", "chilli vinegar", "apple cider vinegar", "red wine vinaigrette"),
    ),
    IngredientDef(
        "ing-dijon-mustard",
        "Dijon Mustard",
        "cat-condiments-sauces",
        _en("mustard paste", "yellow mustard") + _reg("kasundi"),
        distinct_from=("ing-mustard-seeds", "ing-mustard-oil"),
    ),
    IngredientDef(
        "ing-mayonnaise",
        "Mayonnaise",
        "cat-condiments-sauces",
        _en("classic mayonnaise", "eggless mayonnaise"),
    ),
    IngredientDef(
        "ing-vegetable-stock",
        "Vegetable Stock",
        "cat-condiments-sauces",
        _en("vegetable broth"),
    ),
    IngredientDef(
        "ing-pizza-pasta-sauce",
        "Pizza and Pasta Sauce",
        "cat-condiments-sauces",
        _en("homemade pizza and pasta sauce", "roasted tomato pasta sauce", "marinara sauce"),
    ),
    IngredientDef(
        "ing-green-chutney",
        "Green Chutney",
        "cat-condiments-sauces",
        _en("coriander mint chutney") + _hi("hari chutney"),
    ),
    IngredientDef(
        "ing-sweet-chutney",
        "Sweet Tamarind Chutney",
        "cat-condiments-sauces",
        _en("sweet chutney", "date tamarind chutney") + _hi("meethi chutney"),
    ),
    IngredientDef(
        "ing-boondi",
        "Boondi",
        "cat-condiments-sauces",
        _en("salted boondi") + _hi("khara boondi"),
        distinct_from=("ing-sev", "ing-gram-flour"),
    ),
    IngredientDef(
        "ing-tahini",
        "Tahini",
        "cat-condiments-sauces",
        _en("sesame paste"),
        distinct_from=("ing-sesame-seeds", "ing-sesame-oil"),
    ),
    IngredientDef(
        "ing-chicken-stock",
        "Chicken Stock",
        "cat-condiments-sauces",
        _en("chicken broth"),
        distinct_from=("ing-vegetable-stock",),
    ),
    IngredientDef(
        "ing-fish-sauce",
        "Fish Sauce",
        "cat-condiments-sauces",
        distinct_from=("ing-fish",),
    ),
    # --- Sweeteners ---
    IngredientDef(
        "ing-sugar",
        "Sugar",
        "cat-sweeteners",
        _en("white sugar", "granulated sugar", "caster sugar", "icing sugar", "powdered sugar") + _hi("cheeni", "chini", "shakkar"),
        distinct_from=("ing-brown-sugar", "ing-jaggery", "ing-palm-sugar"),
    ),
    IngredientDef(
        "ing-brown-sugar",
        "Brown Sugar",
        "cat-sweeteners",
        _en("demerara sugar", "dark brown sugar"),
        distinct_from=("ing-sugar", "ing-jaggery"),
    ),
    IngredientDef(
        "ing-jaggery",
        "Jaggery",
        "cat-sweeteners",
        _hi("gur", "gud") + _reg("vellam", "bellam"),
        distinct_from=("ing-sugar", "ing-palm-sugar"),
    ),
    IngredientDef(
        "ing-palm-sugar",
        "Palm Sugar",
        "cat-sweeteners",
        _en("coconut palm sugar") + _reg("karupatti"),
        distinct_from=("ing-jaggery", "ing-sugar"),
    ),
    IngredientDef(
        "ing-honey",
        "Honey",
        "cat-sweeteners",
        _hi("shahad", "shehad"),
    ),
    IngredientDef(
        "ing-maple-syrup",
        "Maple Syrup",
        "cat-sweeteners",
    ),
    # --- Water & Liquids ---
    IngredientDef(
        "ing-water",
        "Water",
        "cat-liquids",
        _en("lukewarm water", "chilled water", "hot water", "warm water", "ice cubes") + _hi("pani", "paani"),
    ),
    IngredientDef(
        "ing-coconut-milk",
        "Coconut Milk",
        "cat-liquids",
        _en("thick coconut milk", "thin coconut milk") + _hi("nariyal ka doodh"),
        distinct_from=("ing-coconut-fresh", "ing-coconut-dry", "ing-coconut-oil", "ing-milk"),
    ),
    IngredientDef(
        "ing-coffee-instant",
        "Instant Coffee Powder",
        "cat-liquids",
        _en("coffee powder", "instant coffee"),
    ),
)

# Observed source strings that are genuinely ambiguous or compound and MUST NOT be silently guessed.
AMBIGUOUS_OR_COMPOUND_TERMS: tuple[AmbiguousTermDef, ...] = (
    AmbiguousTermDef(
        term="coriander",
        reason="Bare 'coriander' / 'dhaniya' is ambiguous between fresh coriander leaves, whole coriander seeds, and ground coriander powder (Blueprint §7.1).",
        candidate_ingredient_ids=("ing-coriander-leaves", "ing-coriander-seeds", "ing-coriander-powder"),
        handling_policy="require_context_or_manual_review",
    ),
    AmbiguousTermDef(
        term="dhaniya",
        reason="Bare Hindi 'dhaniya' is ambiguous between coriander leaves (hara dhaniya), seeds (sabut dhaniya), and powder (Blueprint §7.1).",
        candidate_ingredient_ids=("ing-coriander-leaves", "ing-coriander-seeds", "ing-coriander-powder"),
        handling_policy="require_context_or_manual_review",
    ),
    AmbiguousTermDef(
        term="dhania",
        reason="Bare transliterated 'dhania' is ambiguous between coriander leaves, seeds, and powder.",
        candidate_ingredient_ids=("ing-coriander-leaves", "ing-coriander-seeds", "ing-coriander-powder"),
        handling_policy="require_context_or_manual_review",
    ),
    AmbiguousTermDef(
        term="lal mirch",
        reason="Bare Hindi 'lal mirch' is ambiguous between fresh red chilli, dried red chilli, and red chilli powder (Blueprint §7.1, S5-D6).",
        candidate_ingredient_ids=("ing-red-chilli-fresh", "ing-red-chilli-dry", "ing-red-chilli-powder"),
        handling_policy="require_context_or_manual_review",
    ),
    AmbiguousTermDef(
        term="salt and pepper",
        reason="Compound phrase combining two distinct ingredients (salt and black pepper).",
        candidate_ingredient_ids=("ing-salt", "ing-black-pepper-powder"),
        handling_policy="compound_phrase_split_or_review",
    ),
    AmbiguousTermDef(
        term="ginger garlic paste",
        reason="Compound paste combining fresh ginger and garlic; kept explicit for recipe-level handling rather than collapsing to ginger or garlic alone.",
        candidate_ingredient_ids=("ing-ginger-fresh", "ing-garlic"),
        handling_policy="compound_ingredient_review",
    ),
    AmbiguousTermDef(
        term="oil",
        reason="Generic 'oil' does not identify oil type (relevant for mustard/sesame/peanut allergen safety).",
        candidate_ingredient_ids=("ing-sunflower-oil", "ing-olive-oil", "ing-mustard-oil", "ing-sesame-oil", "ing-coconut-oil"),
        handling_policy="preserve_generic_no_allergen_assumption",
    ),
    AmbiguousTermDef(
        term="mustard",
        reason="Bare 'mustard' is ambiguous between mustard seeds, mustard oil, and prepared mustard paste (all allergen-relevant).",
        candidate_ingredient_ids=("ing-mustard-seeds", "ing-mustard-oil", "ing-dijon-mustard"),
        handling_policy="require_context_or_manual_review",
    ),
    AmbiguousTermDef(
        term="cheese",
        reason="Generic 'cheese' does not specify cheese variety (still dairy-relevant at recipe review time).",
        candidate_ingredient_ids=("ing-mozzarella-cheese", "ing-cheddar-cheese", "ing-parmesan-cheese", "ing-feta-cheese", "ing-cream-cheese"),
        handling_policy="preserve_generic_dairy_review",
    ),
    AmbiguousTermDef(
        term="mixed nuts",
        reason="Compound nut mix may contain both peanuts and multiple tree nuts; cannot assume a single nut identity.",
        candidate_ingredient_ids=("ing-almond", "ing-cashew", "ing-walnut", "ing-pistachio", "ing-peanut"),
        handling_policy="compound_allergen_review",
    ),
    AmbiguousTermDef(
        term="mixed vegetables",
        reason="Compound vegetable assortment whose exact components vary by recipe.",
        candidate_ingredient_ids=("ing-carrot", "ing-green-peas", "ing-green-beans", "ing-potato", "ing-cauliflower"),
        handling_policy="compound_ingredient_review",
    ),
    AmbiguousTermDef(
        term="mixed herbs",
        reason="Compound dried herb blend without fixed composition.",
        candidate_ingredient_ids=("ing-oregano-dried", "ing-thyme-dried", "ing-rosemary", "ing-basil-leaves"),
        handling_policy="compound_ingredient_review",
    ),
    AmbiguousTermDef(
        term="red yellow and green bell peppers",
        reason="Compound phrase combining three bell pepper varieties.",
        candidate_ingredient_ids=("ing-capsicum-red", "ing-capsicum-yellow", "ing-capsicum-green"),
        handling_policy="compound_phrase_split_or_review",
    ),
    AmbiguousTermDef(
        term="red yellow or green bell pepper",
        reason="Alternative phrase spanning three bell pepper varieties.",
        candidate_ingredient_ids=("ing-capsicum-red", "ing-capsicum-yellow", "ing-capsicum-green"),
        handling_policy="compound_phrase_split_or_review",
    ),
    AmbiguousTermDef(
        term="mixed dry fruits",
        reason="Compound dry-fruit and nut assortment; exact components and tree-nut/sulfite allergens vary by recipe.",
        candidate_ingredient_ids=(
            "ing-raisins",
            "ing-dates",
            "ing-dried-figs",
            "ing-almond",
            "ing-cashew",
            "ing-pistachio",
            "ing-walnut",
        ),
        handling_policy="compound_allergen_review",
    ),
)

# Central Allergen Catalogue (referenced by IndexedDB Table 12 allergyPreferences.allergen_id).
# Blueprint §6.4 & §14.3: Peanuts and Tree Nuts MUST remain strictly distinct.
ALLERGENS: tuple[AllergenDef, ...] = (
    AllergenDef(
        "alg-peanuts",
        "Peanuts",
        "Peanuts (groundnuts) and peanut-derived products. Strictly separate from tree nuts.",
        ("Peanuts / Moongphali", "Peanut butter", "Peanut chutney", "Groundnut oil (unrefined)"),
        distinct_from=("alg-tree-nuts",),
    ),
    AllergenDef(
        "alg-tree-nuts",
        "Tree Nuts",
        "Almonds, cashews, walnuts, pistachios, hazelnuts, pecans, and pine nuts. Strictly separate from peanuts.",
        ("Almonds / Badam", "Cashews / Kaju", "Pistachios / Pista", "Walnuts / Akhrot", "Almond meal"),
        distinct_from=("alg-peanuts",),
    ),
    AllergenDef(
        "alg-dairy",
        "Milk & Dairy",
        "Cow/buffalo milk and dairy products including curd, paneer, ghee, butter, cream, khoya, and cheese.",
        ("Milk / Doodh", "Curd / Dahi", "Paneer", "Ghee", "Butter", "Cream / Malai", "Khoya / Mawa", "Cheese"),
    ),
    AllergenDef(
        "alg-eggs",
        "Eggs",
        "Whole eggs and egg-containing products such as traditional mayonnaise.",
        ("Eggs / Anda", "Egg-based mayonnaise", "Egg-based baked goods"),
    ),
    AllergenDef(
        "alg-gluten",
        "Wheat & Gluten",
        "Wheat, barley, rye, and gluten-containing flours, breads, pasta, and compounded spice blends.",
        ("Whole wheat flour / Atta", "Maida", "Sooji / Rava", "Dalia", "Bread & pasta", "Compounded Hing (verify)", "Soy sauce (verify)"),
    ),
    AllergenDef(
        "alg-soy",
        "Soy",
        "Soybeans, tofu, soya chunks, and soy sauce.",
        ("Tofu", "Soy chunks / Soya badi", "Soy sauce"),
    ),
    AllergenDef(
        "alg-sesame",
        "Sesame",
        "Sesame seeds (til), sesame/gingelly oil, and tahini.",
        ("Sesame seeds / Til", "Sesame / Gingelly oil"),
    ),
    AllergenDef(
        "alg-mustard",
        "Mustard",
        "Mustard seeds (rai/sarson), mustard oil, and prepared mustard condiments.",
        ("Mustard seeds / Rai", "Mustard oil / Sarson ka tel", "Dijon mustard / Kasundi"),
    ),
    AllergenDef(
        "alg-fish",
        "Fish",
        "Finfish and fish-derived sauces/stocks.",
        ("Fish fillets / Machli", "Fish sauce"),
        distinct_from=("alg-shellfish",),
    ),
    AllergenDef(
        "alg-shellfish",
        "Shellfish",
        "Crustaceans and molluscs such as prawns, shrimp, crab, and lobster.",
        ("Prawns / Shrimp / Jhinga", "Crab", "Lobster"),
        distinct_from=("alg-fish",),
    ),
    AllergenDef(
        "alg-celery",
        "Celery",
        "Celery stalks, leaves, and celery seeds.",
        ("Celery stalks", "Vegetable stocks containing celery (verify)"),
    ),
    AllergenDef(
        "alg-lupin",
        "Lupin",
        "Lupin beans and lupin flour (occasionally present in specialty baked goods).",
        ("Lupin flour (uncommon in Indian home cooking)"),
    ),
    AllergenDef(
        "alg-sulfites",
        "Sulfites",
        "Sulfur dioxide and sulfite preservatives sometimes used in dried fruits and vinegars.",
        ("Commercial dried fruits / raisins (verify)", "Wine vinegars (verify)"),
    ),
)

# Explicit ingredient -> allergen mappings with verification status (Blueprint §6.4 & §14.3).
INGREDIENT_ALLERGEN_MAPPINGS: tuple[IngredientAllergenMappingDef, ...] = (
    # Peanuts (strictly separate from tree nuts)
    IngredientAllergenMappingDef("ing-peanut", "alg-peanuts", "verified", "direct_ingredient", "Peanuts / groundnuts are a direct peanut allergen."),
    IngredientAllergenMappingDef("ing-peanut-butter", "alg-peanuts", "verified", "direct_ingredient", "Peanut butter is made directly from peanuts."),
    # Tree nuts (strictly separate from peanuts)
    IngredientAllergenMappingDef("ing-almond", "alg-tree-nuts", "verified", "direct_ingredient", "Almonds (badam) are a tree nut."),
    IngredientAllergenMappingDef("ing-almond-meal", "alg-tree-nuts", "verified", "direct_ingredient", "Almond meal / flour is ground almonds."),
    IngredientAllergenMappingDef("ing-cashew", "alg-tree-nuts", "verified", "direct_ingredient", "Cashew nuts (kaju) are a tree nut."),
    IngredientAllergenMappingDef("ing-pistachio", "alg-tree-nuts", "verified", "direct_ingredient", "Pistachios (pista) are a tree nut."),
    IngredientAllergenMappingDef("ing-walnut", "alg-tree-nuts", "verified", "direct_ingredient", "Walnuts (akhrot) are a tree nut."),
    # Dairy
    IngredientAllergenMappingDef("ing-milk", "alg-dairy", "verified", "direct_ingredient", "Dairy milk."),
    IngredientAllergenMappingDef("ing-curd", "alg-dairy", "verified", "direct_ingredient", "Fermented dairy milk (dahi / yogurt)."),
    IngredientAllergenMappingDef("ing-hung-curd", "alg-dairy", "verified", "direct_ingredient", "Strained dairy curd / Greek yogurt."),
    IngredientAllergenMappingDef("ing-ghee", "alg-dairy", "verified", "direct_ingredient", "Clarified dairy butter; may retain trace milk proteins."),
    IngredientAllergenMappingDef("ing-butter", "alg-dairy", "verified", "direct_ingredient", "Dairy butter."),
    IngredientAllergenMappingDef("ing-paneer", "alg-dairy", "verified", "direct_ingredient", "Curdled dairy milk cheese."),
    IngredientAllergenMappingDef("ing-fresh-cream", "alg-dairy", "verified", "direct_ingredient", "Dairy cream."),
    IngredientAllergenMappingDef("ing-sour-cream", "alg-dairy", "verified", "direct_ingredient", "Cultured dairy cream."),
    IngredientAllergenMappingDef("ing-condensed-milk", "alg-dairy", "verified", "direct_ingredient", "Concentrated dairy milk."),
    IngredientAllergenMappingDef("ing-milk-powder", "alg-dairy", "verified", "direct_ingredient", "Dehydrated dairy milk."),
    IngredientAllergenMappingDef("ing-buttermilk", "alg-dairy", "verified", "direct_ingredient", "Dairy buttermilk / chaas."),
    IngredientAllergenMappingDef("ing-khoya", "alg-dairy", "verified", "direct_ingredient", "Reduced dairy milk solids (mawa)."),
    IngredientAllergenMappingDef("ing-mozzarella-cheese", "alg-dairy", "verified", "direct_ingredient", "Dairy mozzarella cheese."),
    IngredientAllergenMappingDef("ing-parmesan-cheese", "alg-dairy", "verified", "direct_ingredient", "Dairy parmesan cheese."),
    IngredientAllergenMappingDef("ing-cheddar-cheese", "alg-dairy", "verified", "direct_ingredient", "Dairy cheddar cheese."),
    IngredientAllergenMappingDef("ing-feta-cheese", "alg-dairy", "verified", "direct_ingredient", "Dairy feta cheese."),
    IngredientAllergenMappingDef("ing-cream-cheese", "alg-dairy", "verified", "direct_ingredient", "Dairy cream cheese."),
    IngredientAllergenMappingDef("ing-dark-chocolate", "alg-dairy", "needs_review", "common_compound_or_cross_contamination", "Commercial dark chocolate may contain milk solids or dairy cross-contamination; verify product label."),
    # Eggs
    IngredientAllergenMappingDef("ing-egg", "alg-eggs", "verified", "direct_ingredient", "Whole egg."),
    IngredientAllergenMappingDef("ing-mayonnaise", "alg-eggs", "needs_review", "common_compound_or_cross_contamination", "Traditional mayonnaise contains eggs, though eggless mayonnaise is common in India; verify product label."),
    # Wheat & Gluten
    IngredientAllergenMappingDef("ing-all-purpose-flour", "alg-gluten", "verified", "direct_ingredient", "Refined wheat flour (maida) contains gluten."),
    IngredientAllergenMappingDef("ing-whole-wheat-flour", "alg-gluten", "verified", "direct_ingredient", "Whole wheat flour (atta) contains gluten."),
    IngredientAllergenMappingDef("ing-semolina", "alg-gluten", "verified", "direct_ingredient", "Wheat semolina (sooji / rava) contains gluten."),
    IngredientAllergenMappingDef("ing-broken-wheat", "alg-gluten", "verified", "direct_ingredient", "Broken wheat (dalia) contains gluten."),
    IngredientAllergenMappingDef("ing-bread-wheat", "alg-gluten", "verified", "direct_ingredient", "Wheat bread contains gluten."),
    IngredientAllergenMappingDef("ing-breadcrumbs", "alg-gluten", "verified", "direct_ingredient", "Wheat breadcrumbs contain gluten."),
    IngredientAllergenMappingDef("ing-pasta-spaghetti", "alg-gluten", "verified", "direct_ingredient", "Standard wheat spaghetti contains gluten."),
    IngredientAllergenMappingDef("ing-pasta-penne", "alg-gluten", "verified", "direct_ingredient", "Standard wheat penne contains gluten."),
    IngredientAllergenMappingDef("ing-muesli", "alg-gluten", "needs_review", "common_compound_or_cross_contamination", "Commercial muesli commonly contains wheat/barley/oats and nuts; verify label."),
    IngredientAllergenMappingDef("ing-tortilla", "alg-gluten", "needs_review", "common_compound_or_cross_contamination", "Tortillas may be wheat-based or corn-based; verify label."),
    IngredientAllergenMappingDef("ing-oats", "alg-gluten", "needs_review", "common_compound_or_cross_contamination", "Oats frequently carry wheat/gluten cross-contamination unless certified gluten-free."),
    IngredientAllergenMappingDef("ing-asafoetida", "alg-gluten", "needs_review", "common_compound_or_cross_contamination", "Commercial compounded hing in India is commonly blended with wheat flour (maida); verify gluten-free resin."),
    IngredientAllergenMappingDef("ing-soy-sauce", "alg-gluten", "needs_review", "common_compound_or_cross_contamination", "Brewed soy sauce typically contains wheat unless explicitly gluten-free tamari."),
    # Soy
    IngredientAllergenMappingDef("ing-tofu", "alg-soy", "verified", "direct_ingredient", "Tofu is made directly from soybeans."),
    IngredientAllergenMappingDef("ing-soy-chunks", "alg-soy", "verified", "direct_ingredient", "Soy chunks are defatted soy flour protein."),
    IngredientAllergenMappingDef("ing-soy-sauce", "alg-soy", "verified", "direct_ingredient", "Soy sauce is fermented from soybeans."),
    # Sesame
    IngredientAllergenMappingDef("ing-sesame-seeds", "alg-sesame", "verified", "direct_ingredient", "Sesame seeds (til) are a direct sesame allergen."),
    IngredientAllergenMappingDef("ing-sesame-oil", "alg-sesame", "verified", "direct_ingredient", "Sesame / gingelly oil is pressed from sesame seeds."),
    # Mustard
    IngredientAllergenMappingDef("ing-mustard-seeds", "alg-mustard", "verified", "direct_ingredient", "Mustard seeds (rai / sarson) are a direct mustard allergen."),
    IngredientAllergenMappingDef("ing-mustard-oil", "alg-mustard", "verified", "direct_ingredient", "Mustard oil is pressed from mustard seeds."),
    IngredientAllergenMappingDef("ing-dijon-mustard", "alg-mustard", "verified", "direct_ingredient", "Prepared mustard condiment made from mustard seeds."),
    # Fish & Shellfish
    IngredientAllergenMappingDef("ing-fish", "alg-fish", "verified", "direct_ingredient", "Finfish."),
    IngredientAllergenMappingDef("ing-prawns", "alg-shellfish", "verified", "direct_ingredient", "Prawns / shrimp are crustacean shellfish."),
    # Celery
    IngredientAllergenMappingDef("ing-celery", "alg-celery", "verified", "direct_ingredient", "Celery is a direct celery allergen."),
    IngredientAllergenMappingDef("ing-vegetable-stock", "alg-celery", "needs_review", "common_compound_or_cross_contamination", "Commercial or homemade vegetable stock frequently contains celery; verify ingredients."),
    # Sulfites (advisory review on dried fruits / vinegars)
    IngredientAllergenMappingDef("ing-raisins", "alg-sulfites", "needs_review", "common_compound_or_cross_contamination", "Golden raisins and commercial dried fruits are often treated with sulfites; verify package label."),
    IngredientAllergenMappingDef("ing-vinegar", "alg-sulfites", "needs_review", "common_compound_or_cross_contamination", "Wine vinegars and vinaigrettes may contain sulfites; verify label."),
    # Approved Option 1 ingredient allergen mappings (7 verified, 6 needs_review)
    IngredientAllergenMappingDef("ing-egg-yolk", "alg-eggs", "verified", "direct_ingredient", "Egg yolk is a direct anatomical component of whole egg."),
    IngredientAllergenMappingDef("ing-egg-white", "alg-eggs", "verified", "direct_ingredient", "Egg white (albumen) is a direct component of whole egg."),
    IngredientAllergenMappingDef("ing-tahini", "alg-sesame", "verified", "direct_ingredient", "Tahini is ground sesame seed paste."),
    IngredientAllergenMappingDef("ing-ricotta-cheese", "alg-dairy", "verified", "direct_ingredient", "Dairy ricotta cheese made from whey/milk proteins."),
    IngredientAllergenMappingDef("ing-fish-sauce", "alg-fish", "verified", "direct_ingredient", "Condiment fermented directly from finfish."),
    IngredientAllergenMappingDef("ing-burger-buns", "alg-gluten", "verified", "direct_ingredient", "Standard wheat burger buns contain gluten."),
    IngredientAllergenMappingDef("ing-hakka-noodles", "alg-gluten", "verified", "direct_ingredient", "Standard Hakka noodles are made from wheat flour (maida)."),
    IngredientAllergenMappingDef("ing-burger-buns", "alg-sesame", "needs_review", "common_compound_or_cross_contamination", "Commercial burger buns frequently carry sesame seed toppings or bakery cross-contamination; verify product label."),
    IngredientAllergenMappingDef("ing-hakka-noodles", "alg-eggs", "needs_review", "common_compound_or_cross_contamination", "Commercial Hakka noodles vary between egg-containing and eggless formulations; verify package label."),
    IngredientAllergenMappingDef("ing-oats-flour", "alg-gluten", "needs_review", "common_compound_or_cross_contamination", "Oats flour carries frequent wheat/gluten cross-contamination unless certified gluten-free."),
    IngredientAllergenMappingDef("ing-vermicelli", "alg-gluten", "needs_review", "common_compound_or_cross_contamination", "Standard semiya/vermicelli is commonly wheat/suji-based, though rice/millet varieties exist; verify variety and label."),
    IngredientAllergenMappingDef("ing-chicken-stock", "alg-celery", "needs_review", "common_compound_or_cross_contamination", "Commercial and homemade chicken stocks frequently contain celery; verify ingredients."),
    IngredientAllergenMappingDef("ing-dried-figs", "alg-sulfites", "needs_review", "common_compound_or_cross_contamination", "Commercial dried figs (anjeer) are often sulfite-treated; verify package label."),
)
