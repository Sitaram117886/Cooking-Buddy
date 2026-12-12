"""Stage 7 UX Correction (UX-D2) — Human-Validated Curated Multi-Task Indian Pilot.

Contains 19 multi-component Indian recipes manually audited against their verbatim
segmented instructions in data/raw/IndianFoodDatasetCSV.csv. Every curated entry:
- Covers 100% of the recipe's segmented instruction indices (0..N-1) without gaps or overlaps.
- Never modifies, drops, or rewrites original source wording.
- Declares parallel branches ONLY where output independence, vessel independence,
  and explicit source phrasing support concurrency (explicitly keeping shared-vessel
  steps like "In the same kadai" sequential).
- Explicitly declares `stopwatchEligible` per task (False for action-only tasks such as
  prep, whisking, grinding, layering, and serving; True for thermal/resting tasks).
"""

from __future__ import annotations

from typing import Any

CURATED_TASKS_SCHEMA_VERSION = "1.0.0"

CURATED_MULTI_TASK_RECIPES: list[dict[str, Any]] = [
    {
        "recipeId": "cb-in-00052",
        "recipeName": "Andhra Steel Tomato Knock Recipe (Tomato Chutney)",
        "expectedInstructionCount": 17,
        "curationNotes": (
            "Explicit separate-pan concurrency: '[4] Meanwhile when the tomatoes are boiling, "
            "take another pan, heat 2-3 teaspoons of oil' to roast and grind mustard, fenugreek, "
            "and red chillies before combining at [9]."
        ),
        "tasks": [
            {
                "taskId": "task-boil-tomatoes",
                "title": "Boil Tomatoes & Tamarind",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3],
                "sourceEvidence": "Deep-bottomed pan boiling chopped tomatoes, salt, turmeric, and tamarind until mushy ([0]-[3]).",
            },
            {
                "taskId": "task-spice-powder",
                "title": "Roast & Grind Spice Powder",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [4, 5, 6, 7, 8],
                "sourceEvidence": "Explicit parallel cue: '[4] Meanwhile when the tomatoes are boiling, take another pan' ([4]-[8]).",
            },
            {
                "taskId": "task-temper-combine",
                "title": "Combine Masala & Prepare Tempering",
                "order": 3,
                "dependsOn": ["task-boil-tomatoes", "task-spice-powder"],
                "stopwatchEligible": True,
                "instructionIndices": [9, 10, 11, 12, 13, 14, 15],
                "sourceEvidence": "Join point at [9] adding ground masala to cooked tomatoes, followed by cooled garlic-mustard tempering ([9]-[15]).",
            },
            {
                "taskId": "task-serve",
                "title": "Serve Chutney",
                "order": 4,
                "dependsOn": ["task-temper-combine"],
                "stopwatchEligible": False,
                "instructionIndices": [16],
                "sourceEvidence": "Action-only serving instruction ([16]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-00078",
        "recipeName": "Dubuk Vade Recipe - Khandeshi Gram Flour Dumpling Curry",
        "expectedInstructionCount": 17,
        "curationNotes": (
            "Two independent vessels and ingredient groups: onion-coconut masala paste in kadai/mixer "
            "([0]-[4]) and gram-flour vade in kuzhi paniyaram pan ([5]-[8]), joined in curry ([9]-[14])."
        ),
        "tasks": [
            {
                "taskId": "task-onion-coconut-paste",
                "title": "Roast & Grind Onion-Coconut Paste",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Saute onions, garlic, coconut, and coriander in kadai, cool, and blend to paste ([0]-[4]).",
            },
            {
                "taskId": "task-make-vade",
                "title": "Mix & Cook Besan Vade",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [5, 6, 7, 8],
                "sourceEvidence": "Independent sub-component using separate kuzhi paniyaram pan and besan batter ([5]-[8]).",
            },
            {
                "taskId": "task-simmer-curry",
                "title": "Simmer Dubuk Vade Curry",
                "order": 3,
                "dependsOn": ["task-onion-coconut-paste", "task-make-vade"],
                "stopwatchEligible": True,
                "instructionIndices": [9, 10, 11, 12, 13, 14],
                "sourceEvidence": "Combines ground coconut paste ([10]) and fried vade ([13]) into simmering curry ([9]-[14]).",
            },
            {
                "taskId": "task-serve",
                "title": "Transfer & Serve",
                "order": 4,
                "dependsOn": ["task-simmer-curry"],
                "stopwatchEligible": False,
                "instructionIndices": [15, 16],
                "sourceEvidence": "Action-only transfer and serving instructions ([15]-[16]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-00116",
        "recipeName": "Dahi Wale Paneer Recipe - Paneer In A Curd Gravy",
        "expectedInstructionCount": 19,
        "curationNotes": (
            "After marinating paneer and preparing capsicum mix ([0]-[4]), gravy simmers in a heavy pan "
            "([5]-[12]) while paneer is shallow-fried/grilled in a separate non-stick pan ('[13] Meanwhile')."
        ),
        "tasks": [
            {
                "taskId": "task-prep-marinate",
                "title": "Prep Spice Paste & Marinate Paneer",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Grind paste, mix capsicum spices, divide, and marinate paneer ~1 hour ([0]-[4]).",
            },
            {
                "taskId": "task-simmer-gravy",
                "title": "Simmer Curd Gravy",
                "order": 2,
                "dependsOn": ["task-prep-marinate"],
                "stopwatchEligible": True,
                "instructionIndices": [5, 6, 7, 8, 9, 10, 11, 12],
                "sourceEvidence": "Cook onion, paste, capsicum, tomato puree, nut paste, and curd in heavy pan ([5]-[12]).",
            },
            {
                "taskId": "task-grill-paneer",
                "title": "Shallow-Fry or Grill Paneer",
                "order": 3,
                "dependsOn": ["task-prep-marinate"],
                "stopwatchEligible": True,
                "instructionIndices": [13, 14],
                "sourceEvidence": "Explicit parallel cue: '[13] Meanwhile, shallow fry or grill the paneer pieces on a non stick pan' ([13]-[14]).",
            },
            {
                "taskId": "task-combine-finish",
                "title": "Combine Paneer, Cream & Serve",
                "order": 4,
                "dependsOn": ["task-simmer-gravy", "task-grill-paneer"],
                "stopwatchEligible": True,
                "instructionIndices": [15, 16, 17, 18],
                "sourceEvidence": "Combine cream and grilled paneer into gravy, simmer 2 minutes, garnish, and serve ([15]-[18]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-00361",
        "recipeName": "Paneer In Coconut Gravy Recipe",
        "expectedInstructionCount": 25,
        "curationNotes": (
            "Dry-roasting spices ([0]-[3]) and butter-sauteing ginger/garlic/coconut/onion in another pan "
            "([4]-[7]) are explicitly independent ('[4] In another pan'), joining before grinding and marinating."
        ),
        "tasks": [
            {
                "taskId": "task-roast-spices",
                "title": "Dry-Roast Whole Spices",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3],
                "sourceEvidence": "Roast coriander, cumin, and red chillies in heavy pan and cool ([0]-[3]).",
            },
            {
                "taskId": "task-saute-aromatics",
                "title": "Saute Coconut & Aromatics",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [4, 5, 6, 7],
                "sourceEvidence": "Explicit separate vessel: '[4] In another pan, add one tablespoon of butter' ([4]-[7]).",
            },
            {
                "taskId": "task-marinate-paneer",
                "title": "Grind Masala & Marinate Paneer",
                "order": 3,
                "dependsOn": ["task-roast-spices", "task-saute-aromatics"],
                "stopwatchEligible": True,
                "instructionIndices": [8, 9, 10, 11],
                "sourceEvidence": "Grind both cooled components into paste and marinate paneer 30 minutes ([8]-[11]).",
            },
            {
                "taskId": "task-tomato-base",
                "title": "Cook Onion-Tomato Gravy Base",
                "order": 4,
                "dependsOn": ["task-marinate-paneer"],
                "stopwatchEligible": True,
                "instructionIndices": [12, 13, 14, 15, 16],
                "sourceEvidence": "Cook onion, tomato, and garam masala base while paneer marinates ([12]-[16]).",
            },
            {
                "taskId": "task-simmer-finish",
                "title": "Simmer Paneer Gravy & Serve",
                "order": 5,
                "dependsOn": ["task-tomato-base"],
                "stopwatchEligible": True,
                "instructionIndices": [17, 18, 19, 20, 21, 22, 23, 24],
                "sourceEvidence": "Combine marinated paneer into tomato base, simmer 5-7 mins, finish with kasuri methi ([17]-[24]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-00517",
        "recipeName": "Chole Biryani Recipe - Spicy Chana Biryani Recipe",
        "expectedInstructionCount": 34,
        "curationNotes": (
            "Explicit multi-component biryani: fried onions ([1]-[4]) and roasted potatoes ([5]-[8]) stay "
            "STRICTLY SEQUENTIAL because [5] specifies 'In the same kadai', while spiced rice ([9]-[13]) "
            "and chole masala ([16]-[25]) run in separate pans/pressure cooker before layering ([26]-[33])."
        ),
        "tasks": [
            {
                "taskId": "task-prep-overview",
                "title": "Gather Biryani Elements",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [0],
                "sourceEvidence": "Action-only preparation overview ([0]).",
            },
            {
                "taskId": "task-fried-onions",
                "title": "Caramelize Fried Onions",
                "order": 2,
                "dependsOn": ["task-prep-overview"],
                "stopwatchEligible": True,
                "instructionIndices": [1, 2, 3, 4],
                "sourceEvidence": "Caramelize sliced onions in kadai for ~10 minutes ([1]-[4]).",
            },
            {
                "taskId": "task-roasted-potatoes",
                "title": "Pan-Roast Spiced Potatoes",
                "order": 3,
                "dependsOn": ["task-fried-onions"],
                "stopwatchEligible": True,
                "instructionIndices": [5, 6, 7, 8],
                "sourceEvidence": "Explicitly sequential after fried onions: '[5] For the roasted potatoes In the same kadai' ([5]-[8]).",
            },
            {
                "taskId": "task-cook-rice",
                "title": "Cook Spiced Biryani Rice",
                "order": 4,
                "dependsOn": ["task-prep-overview"],
                "stopwatchEligible": True,
                "instructionIndices": [9, 10, 11, 12, 13],
                "sourceEvidence": "Independent pan for cooking and cooling spiced rice ([9]-[13]).",
            },
            {
                "taskId": "task-chole-masala",
                "title": "Cook Chole Masala",
                "order": 5,
                "dependsOn": ["task-prep-overview"],
                "stopwatchEligible": True,
                "instructionIndices": [16, 17, 18, 19, 20, 21, 22, 23, 24, 25],
                "sourceEvidence": "Independent pressure cooker and pan for Kabuli chana masala ([16]-[25]).",
            },
            {
                "taskId": "task-mix-rice-toppings",
                "title": "Toss Cooled Rice With Toppings",
                "order": 6,
                "dependsOn": ["task-roasted-potatoes", "task-cook-rice"],
                "stopwatchEligible": False,
                "instructionIndices": [14, 15],
                "sourceEvidence": "Action-only mixing of cooled rice with herbs, fried onions, and roasted potatoes ([14]-[15]).",
            },
            {
                "taskId": "task-assemble-serve",
                "title": "Layer Biryani Dome & Serve",
                "order": 7,
                "dependsOn": ["task-mix-rice-toppings", "task-chole-masala"],
                "stopwatchEligible": False,
                "instructionIndices": [26, 27, 28, 29, 30, 31, 32, 33],
                "sourceEvidence": "Action-only layering, inverting dome, and serving ([26]-[33]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-00603",
        "recipeName": "Broccoli & Bell Pepper Zunka Recipe",
        "expectedInstructionCount": 11,
        "curationNotes": (
            "After chopping veggies ([0]-[1]), sauteing vegetables in the kadai (~7 mins, [2]-[5]) "
            "runs concurrently with mixing besan slurry in a separate bowl ('[6] Meanwhile, in a separate bowl')."
        ),
        "tasks": [
            {
                "taskId": "task-prep",
                "title": "Chop & Prep Vegetables",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [0, 1],
                "sourceEvidence": "Action-only vegetable chopping and prep ([0]-[1]).",
            },
            {
                "taskId": "task-saute-veggies",
                "title": "Saute Broccoli, Peppers & Cabbage",
                "order": 2,
                "dependsOn": ["task-prep"],
                "stopwatchEligible": True,
                "instructionIndices": [2, 3, 4, 5],
                "sourceEvidence": "Heat oil, temper cumin/hing, and saute chopped vegetables ~7 minutes ([2]-[5]).",
            },
            {
                "taskId": "task-besan-slurry",
                "title": "Mix Besan Slurry",
                "order": 3,
                "dependsOn": ["task-prep"],
                "stopwatchEligible": False,
                "instructionIndices": [6],
                "sourceEvidence": "Explicit parallel action-only task: '[6] Meanwhile, in a separate bowl add... besan flour and water, mix well'.",
            },
            {
                "taskId": "task-combine-cook",
                "title": "Combine Besan, Cook & Serve",
                "order": 4,
                "dependsOn": ["task-saute-veggies", "task-besan-slurry"],
                "stopwatchEligible": True,
                "instructionIndices": [7, 8, 9, 10],
                "sourceEvidence": "Pour besan mix into pan, cook through, adjust seasoning, and serve ([7]-[10]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-00725",
        "recipeName": "Vrat Ki Kachori Recipe (Savory Buckwheat Paneer Pastry)",
        "expectedInstructionCount": 20,
        "curationNotes": (
            "Buckwheat-potato dough kneading & 5-min rest ([0]-[4]) overlaps explicitly with preparing "
            "the paneer filling ('[5] Meanwhile, we will prepare the paneer filling') before stuffing & frying ([8]-[18])."
        ),
        "tasks": [
            {
                "taskId": "task-knead-rest-dough",
                "title": "Knead & Rest Buckwheat Dough",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Mix flour/potatoes/spices, knead soft dough, and cover for 5 minutes ([0]-[4]).",
            },
            {
                "taskId": "task-paneer-filling",
                "title": "Mix Paneer Filling",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [5, 6, 7],
                "sourceEvidence": "Explicit parallel action-only task: '[5] Meanwhile, we will prepare the paneer filling' ([5]-[7]).",
            },
            {
                "taskId": "task-shape-fry",
                "title": "Stuff, Shape & Shallow-Fry Kachoris",
                "order": 3,
                "dependsOn": ["task-knead-rest-dough", "task-paneer-filling"],
                "stopwatchEligible": True,
                "instructionIndices": [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18],
                "sourceEvidence": "Fill dough balls with paneer stuffing and shallow fry until crisp ([8]-[18]).",
            },
            {
                "taskId": "task-serve",
                "title": "Serve Hot With Chutney",
                "order": 4,
                "dependsOn": ["task-shape-fry"],
                "stopwatchEligible": False,
                "instructionIndices": [19],
                "sourceEvidence": "Action-only serving instruction ([19]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-00890",
        "recipeName": "Pineapple Rasam Recipe",
        "expectedInstructionCount": 18,
        "curationNotes": (
            "Pressure-cooking tuvar dal ([0]-[5]) and blending fresh tomato puree in a mixer jar ([6]-[7]) "
            "use separate appliances and ingredients, joining in pineapple rasam ([8]-[14]) before tadka ([15]-[17])."
        ),
        "tasks": [
            {
                "taskId": "task-cook-dal",
                "title": "Pressure-Cook & Mash Tuvar Dal",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4, 5],
                "sourceEvidence": "Cook tuvar dal for 3-4 whistles, release pressure, mash, and set aside ([0]-[5]).",
            },
            {
                "taskId": "task-tomato-puree",
                "title": "Blend Fresh Tomato Puree",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [6, 7],
                "sourceEvidence": "Action-only mixer-jar task independent of dal cooking ([6]-[7]).",
            },
            {
                "taskId": "task-cook-rasam",
                "title": "Cook & Simmer Pineapple Rasam",
                "order": 3,
                "dependsOn": ["task-cook-dal", "task-tomato-puree"],
                "stopwatchEligible": True,
                "instructionIndices": [8, 9, 10, 11, 12, 13, 14],
                "sourceEvidence": "Pressure cook pineapple with tomato puree, blend, and boil with cooked dal ([8]-[14]).",
            },
            {
                "taskId": "task-tadka-finish",
                "title": "Prepare Tadka & Serve",
                "order": 4,
                "dependsOn": ["task-cook-rasam"],
                "stopwatchEligible": True,
                "instructionIndices": [15, 16, 17],
                "sourceEvidence": "Heat ghee in tadka pan, splutter mustard/cumin/hing/curry leaves, pour into rasam ([15]-[17]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-01334",
        "recipeName": "Shakarkandi Ke Gulab Jamun Recipe (Sweet Potato Gulab Jamun)",
        "expectedInstructionCount": 14,
        "curationNotes": (
            "Preparing sweet-potato jamun dough balls ([0]-[4]) and boiling rose-saffron sugar syrup "
            "('[5] Meanwhile make the sugar syrup', [5]-[9]) are independent prior to frying & soaking ([10]-[13])."
        ),
        "tasks": [
            {
                "taskId": "task-shape-jamuns",
                "title": "Boil Sweet Potatoes & Shape Jamuns",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Boil/mash sweet potatoes, knead dough, and roll 12-15 stuffed balls ([0]-[4]).",
            },
            {
                "taskId": "task-sugar-syrup",
                "title": "Boil Rose & Saffron Sugar Syrup",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [5, 6, 7, 8, 9],
                "sourceEvidence": "Explicit parallel cue: '[5] Meanwhile make the sugar syrup' ([5]-[9]).",
            },
            {
                "taskId": "task-fry-soak-serve",
                "title": "Fry Jamuns, Soak in Syrup & Serve",
                "order": 3,
                "dependsOn": ["task-shape-jamuns", "task-sugar-syrup"],
                "stopwatchEligible": True,
                "instructionIndices": [10, 11, 12, 13],
                "sourceEvidence": "Deep-fry jamuns until golden, drop into prepared sugar syrup to soak, and serve ([10]-[13]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-01892",
        "recipeName": "Avarekalu Payasa Recipe - Broad Beans Payasa",
        "expectedInstructionCount": 17,
        "curationNotes": (
            "Pressure-cooking field beans ([0]-[4]), grinding coconut-poppy paste ([5]), and frying "
            "cashews/raisins in a separate pan ('[12] Meanwhile, in a separate pan') use separate vessels."
        ),
        "tasks": [
            {
                "taskId": "task-cook-beans",
                "title": "Pressure-Cook Field Beans",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Pressure cook field beans 1 whistle, drain, and optionally de-skin ([0]-[4]).",
            },
            {
                "taskId": "task-coconut-paste",
                "title": "Grind Coconut-Cardamom Paste",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [5],
                "sourceEvidence": "Independent action-only mixer-jar grinding step ([5]).",
            },
            {
                "taskId": "task-boil-payasa",
                "title": "Dissolve Jaggery & Simmer Payasa",
                "order": 3,
                "dependsOn": ["task-cook-beans", "task-coconut-paste"],
                "stopwatchEligible": True,
                "instructionIndices": [6, 7, 8, 9, 10, 11],
                "sourceEvidence": "Filter jaggery syrup and simmer with ground coconut paste and cooked beans 10-12 mins ([6]-[11]).",
            },
            {
                "taskId": "task-fry-nuts",
                "title": "Fry Cashews & Raisins in Ghee",
                "order": 4,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [12, 13],
                "sourceEvidence": "Explicit parallel cue: '[12] Meanwhile, in a separate pan, add a tablespoon of ghee and fry the cashew nuts and raisins' ([12]-[13]).",
            },
            {
                "taskId": "task-combine-serve",
                "title": "Mix Garnish & Serve Payasa",
                "order": 5,
                "dependsOn": ["task-boil-payasa", "task-fry-nuts"],
                "stopwatchEligible": False,
                "instructionIndices": [14, 15, 16],
                "sourceEvidence": "Action-only final mix and serve ([14]-[16]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-02298",
        "recipeName": "Maharashtrian Masale Baath Recipe - Spicy Vegetable Rice with Goda Masala",
        "expectedInstructionCount": 16,
        "curationNotes": (
            "After soaking rice ([0]), sauteing spiced vegetables in saucepan ([1]-[5]) runs concurrently "
            "with boiling 2.5 cups water in another pan ('[6] In the meanwhile heat 2.5 cups of water... in an another pan')."
        ),
        "tasks": [
            {
                "taskId": "task-soak-rice",
                "title": "Wash & Soak Rice",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0],
                "sourceEvidence": "Clean, wash, and soak rice for ~30 minutes ([0]).",
            },
            {
                "taskId": "task-saute-veggies",
                "title": "Saute Onions, Vegetables & Yogurt",
                "order": 2,
                "dependsOn": ["task-soak-rice"],
                "stopwatchEligible": True,
                "instructionIndices": [1, 2, 3, 4, 5],
                "sourceEvidence": "Temper mustard/bay leaf and saute onions, vegetables, and yogurt ([1]-[5]).",
            },
            {
                "taskId": "task-boil-water",
                "title": "Boil Water in Another Pan",
                "order": 3,
                "dependsOn": ["task-soak-rice"],
                "stopwatchEligible": True,
                "instructionIndices": [6],
                "sourceEvidence": "Explicit parallel cue: '[6] In the meanwhile heat 2.5 cups of water and bring it to a boil in an another pan'.",
            },
            {
                "taskId": "task-cook-rice",
                "title": "Simmer or Pressure-Cook Masale Baath",
                "order": 4,
                "dependsOn": ["task-saute-veggies", "task-boil-water"],
                "stopwatchEligible": True,
                "instructionIndices": [7, 8, 9, 10, 11, 12],
                "sourceEvidence": "Combine rice, spices, and hot water and cook until tender ([7]-[12]).",
            },
            {
                "taskId": "task-cashew-garnish-serve",
                "title": "Roast Cashews & Serve",
                "order": 5,
                "dependsOn": ["task-cook-rice"],
                "stopwatchEligible": True,
                "instructionIndices": [13, 14, 15],
                "sourceEvidence": "Roast cashews in ghee in a small pan and serve ([13]-[15]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-02579",
        "recipeName": "Watermelon Rasam Recipe",
        "expectedInstructionCount": 20,
        "curationNotes": (
            "Two verified parallel stages: extracting watermelon/tamarind juice ([0]-[3]) alongside "
            "pressure-cooking dal ([4]-[6]), then boiling rasam ([7]-[11]) alongside ghee tempering "
            "('[12] Meanwhile, heat ghee in another pan')."
        ),
        "tasks": [
            {
                "taskId": "task-prep-juices",
                "title": "Extract Watermelon & Tamarind Juices",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3],
                "sourceEvidence": "Puree/strain watermelon and soak/extract tamarind juice ([0]-[3]).",
            },
            {
                "taskId": "task-cook-dal",
                "title": "Pressure-Cook & Mash Dal",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [4, 5, 6],
                "sourceEvidence": "Independent pressure cooker for dal (3 whistles, release, mash) ([4]-[6]).",
            },
            {
                "taskId": "task-boil-rasam",
                "title": "Mix Spices & Boil Rasam",
                "order": 3,
                "dependsOn": ["task-prep-juices", "task-cook-dal"],
                "stopwatchEligible": True,
                "instructionIndices": [7, 8, 9, 10, 11],
                "sourceEvidence": "Combine juices, spices, and cooked dal and boil on medium flame ([7]-[11]).",
            },
            {
                "taskId": "task-tempering",
                "title": "Prepare Ghee Tempering",
                "order": 4,
                "dependsOn": ["task-prep-juices", "task-cook-dal"],
                "stopwatchEligible": True,
                "instructionIndices": [12, 13, 14],
                "sourceEvidence": "Explicit parallel cue: '[12] Meanwhile, heat ghee in another pan' ([12]-[14]).",
            },
            {
                "taskId": "task-finish-serve",
                "title": "Add Tempering, Garnish & Serve",
                "order": 5,
                "dependsOn": ["task-boil-rasam", "task-tempering"],
                "stopwatchEligible": False,
                "instructionIndices": [15, 16, 17, 18, 19],
                "sourceEvidence": "Action-only finish with tempering, lemon juice, and coriander ([15]-[19]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-02603",
        "recipeName": "Punjabi Mixed Vegetable Kadai Recipe",
        "expectedInstructionCount": 26,
        "curationNotes": (
            "Two verified parallel stages: preparing onion-tomato paste ([5]-[8]) alongside dry-roasting "
            "Kadai Masala ([9]-[11]), and cooking gravy base ([12]-[16]) alongside roasting capsicum-onion "
            "in another pan ('[17] Meanwhile, as the tomato onion paste is getting cooked take another pan')."
        ),
        "tasks": [
            {
                "taskId": "task-prep-blanch",
                "title": "Chop & Blanch Vegetables",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Chop veggies and steep in hot water 8-10 minutes ([0]-[4]).",
            },
            {
                "taskId": "task-onion-tomato-paste",
                "title": "Cook & Grind Onion-Tomato Paste",
                "order": 2,
                "dependsOn": ["task-prep-blanch"],
                "stopwatchEligible": True,
                "instructionIndices": [5, 6, 7, 8],
                "sourceEvidence": "Saute onions, tomatoes, ginger, chillies, and garlic, cool, and grind ([5]-[8]).",
            },
            {
                "taskId": "task-kadai-masala",
                "title": "Dry-Roast & Grind Kadai Masala",
                "order": 3,
                "dependsOn": ["task-prep-blanch"],
                "stopwatchEligible": True,
                "instructionIndices": [9, 10, 11],
                "sourceEvidence": "Independent dry-roasted coarse spice blend ([9]-[11]).",
            },
            {
                "taskId": "task-cook-gravy-base",
                "title": "Saute Gravy Base in Kadai",
                "order": 4,
                "dependsOn": ["task-onion-tomato-paste", "task-kadai-masala"],
                "stopwatchEligible": True,
                "instructionIndices": [12, 13, 14, 15, 16],
                "sourceEvidence": "Heat butter in kadai, splutter cumin/bay leaf, and saute tomato paste 4-5 mins ([12]-[16]).",
            },
            {
                "taskId": "task-roast-capsicum",
                "title": "Roast Capsicum & Onion in Another Pan",
                "order": 5,
                "dependsOn": ["task-onion-tomato-paste", "task-kadai-masala"],
                "stopwatchEligible": True,
                "instructionIndices": [17],
                "sourceEvidence": "Explicit parallel cue: '[17] Meanwhile, as the tomato onion paste is getting cooked take another pan add a little oil, roast capsicum, and onion for 2 minutes'.",
            },
            {
                "taskId": "task-combine-finish",
                "title": "Combine Gravy, Veggies, Cream & Serve",
                "order": 6,
                "dependsOn": ["task-cook-gravy-base", "task-roast-capsicum"],
                "stopwatchEligible": True,
                "instructionIndices": [18, 19, 20, 21, 22, 23, 24, 25],
                "sourceEvidence": "Add kadai masala, roasted capsicum/onion, blanched veggies, and cream; simmer and serve ([18]-[25]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-02828",
        "recipeName": "Pumpkin Raita Recipe",
        "expectedInstructionCount": 10,
        "curationNotes": (
            "Cooking and cooling grated pumpkin ([0]-[4]) overlaps explicitly with whisking spiced yogurt "
            "in another bowl ('[5] In the meanwhile, whisk the yogurt in another bowl')."
        ),
        "tasks": [
            {
                "taskId": "task-cook-pumpkin",
                "title": "Cook & Cool Grated Pumpkin",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Stir-fry and steam-cook grated pumpkin 3-4 mins, transfer, and cool ([0]-[4]).",
            },
            {
                "taskId": "task-whisk-yogurt",
                "title": "Whisk Spiced Yogurt",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [5],
                "sourceEvidence": "Explicit parallel action-only task: '[5] In the meanwhile, whisk the yogurt in another bowl'.",
            },
            {
                "taskId": "task-combine-serve",
                "title": "Fold Pumpkin into Yogurt & Serve",
                "order": 3,
                "dependsOn": ["task-cook-pumpkin", "task-whisk-yogurt"],
                "stopwatchEligible": False,
                "instructionIndices": [6, 7, 8, 9],
                "sourceEvidence": "Action-only fold, season, and serve ([6]-[9]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-05990",
        "recipeName": "Cauliflower And Soya Chunks Sabzi Recipe",
        "expectedInstructionCount": 24,
        "curationNotes": (
            "Three genuinely independent parallel prep tasks using separate vessels/mixer: simmering "
            "cauliflower ([0]-[3]), boiling/soaking soya chunks ('[4] Meanwhile, in an another pan'), "
            "and grinding coconut-chilli paste ('[9] Meanwhile, add grated coconut... to a mixer')."
        ),
        "tasks": [
            {
                "taskId": "task-blanch-cauliflower",
                "title": "Simmer & Drain Cauliflower",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3],
                "sourceEvidence": "Simmer cauliflower florets in turmeric water 5-6 minutes and drain ([0]-[3]).",
            },
            {
                "taskId": "task-soak-soya",
                "title": "Boil, Soak & Rinse Soya Chunks",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [4, 5, 6, 7, 8],
                "sourceEvidence": "Explicit parallel cue: '[4] Meanwhile, in an another pan add water... soak for 10 minutes' ([4]-[8]).",
            },
            {
                "taskId": "task-coconut-paste",
                "title": "Grind Coconut-Chilli Paste",
                "order": 3,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [9],
                "sourceEvidence": "Explicit parallel action-only task: '[9] Meanwhile, add grated coconut, green chillies to a mixer'.",
            },
            {
                "taskId": "task-cook-curry",
                "title": "Cook & Simmer Sabzi",
                "order": 4,
                "dependsOn": ["task-blanch-cauliflower", "task-soak-soya", "task-coconut-paste"],
                "stopwatchEligible": True,
                "instructionIndices": [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23],
                "sourceEvidence": "Temper spices, saute onions, combine paste, cauliflower, and soya chunks, and cook 10 mins ([10]-[23]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-08507",
        "recipeName": "Parsi Lagan Nu Custard Recipe",
        "expectedInstructionCount": 15,
        "curationNotes": (
            "Simmering and cooling sweetened milk ([0]-[2]) overlaps explicitly with whisking spiced eggs "
            "in another bowl ('[3] In the meanwhile add eggs... to another bowl and whisk lightly')."
        ),
        "tasks": [
            {
                "taskId": "task-simmer-milk",
                "title": "Simmer & Cool Sweetened Milk",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2],
                "sourceEvidence": "Simmer milk with sugar and condensed milk 15 mins and cool to room temp ([0]-[2]).",
            },
            {
                "taskId": "task-whisk-eggs",
                "title": "Whisk Eggs & Spices",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [3],
                "sourceEvidence": "Explicit parallel action-only task: '[3] In the meanwhile add eggs, nutmeg and cardamon powder and Vanilla essence to another bowl and whisk lightly'.",
            },
            {
                "taskId": "task-bake-chill-serve",
                "title": "Combine, Bake, Chill & Serve",
                "order": 3,
                "dependsOn": ["task-simmer-milk", "task-whisk-eggs"],
                "stopwatchEligible": True,
                "instructionIndices": [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
                "sourceEvidence": "Combine cooled milk and egg mixture, bake 40 minutes, top with almonds, chill 6-8 hrs ([4]-[14]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-08759",
        "recipeName": "Chenakayi Erissery Recipe - Yam Erissery",
        "expectedInstructionCount": 15,
        "curationNotes": (
            "Two verified parallel stages: cooking yam ([1]-[2]) alongside grinding coconut masala "
            "('[3] Meanwhile, prepare the masala'), then simmering erissery ([5]-[7]) alongside "
            "toasting coconut & tempering in another pan ('[8] Meanwhile, heat another pan')."
        ),
        "tasks": [
            {
                "taskId": "task-prep",
                "title": "Prep Ingredients",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": False,
                "instructionIndices": [0],
                "sourceEvidence": "Action-only preparation step ([0]).",
            },
            {
                "taskId": "task-cook-yam",
                "title": "Cook Yam Until Soft",
                "order": 2,
                "dependsOn": ["task-prep"],
                "stopwatchEligible": True,
                "instructionIndices": [1, 2],
                "sourceEvidence": "Cook yam covered with water, turmeric, and salt until soft ([1]-[2]).",
            },
            {
                "taskId": "task-grind-masala",
                "title": "Grind Coconut Masala Paste",
                "order": 3,
                "dependsOn": ["task-prep"],
                "stopwatchEligible": False,
                "instructionIndices": [3, 4],
                "sourceEvidence": "Explicit parallel action-only task: '[3] Meanwhile, prepare the masala' ([3]-[4]).",
            },
            {
                "taskId": "task-simmer-erissery",
                "title": "Mash Yam & Infuse Masala",
                "order": 4,
                "dependsOn": ["task-cook-yam", "task-grind-masala"],
                "stopwatchEligible": True,
                "instructionIndices": [5, 6, 7],
                "sourceEvidence": "Mash cooked yam, stir in ground masala, and simmer covered 4-5 mins ([5]-[7]).",
            },
            {
                "taskId": "task-toast-coconut-temper",
                "title": "Toast Coconut & Prepare Tempering",
                "order": 5,
                "dependsOn": ["task-cook-yam", "task-grind-masala"],
                "stopwatchEligible": True,
                "instructionIndices": [8, 9, 10, 11],
                "sourceEvidence": "Explicit parallel cue: '[8] Meanwhile, heat another pan and toast the coconut' plus tempering ([8]-[11]).",
            },
            {
                "taskId": "task-combine-serve",
                "title": "Fold Roasted Coconut, Garnish & Serve",
                "order": 6,
                "dependsOn": ["task-simmer-erissery", "task-toast-coconut-temper"],
                "stopwatchEligible": False,
                "instructionIndices": [12, 13, 14],
                "sourceEvidence": "Action-only final fold, garnish, and serving instructions ([12]-[14]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-08864",
        "recipeName": "Shakarkandi Malpua Recipe - Mishti Aloo Malpua Recipe",
        "expectedInstructionCount": 18,
        "curationNotes": (
            "Preparing & resting sweet-potato malpua batter 20 minutes ([0]-[4]) overlaps explicitly with "
            "boiling sugar syrup in a separate saucepan ('[5] Meanwhile make the sugar syrup')."
        ),
        "tasks": [
            {
                "taskId": "task-batter-rest",
                "title": "Make & Rest Sweet-Potato Batter",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1, 2, 3, 4],
                "sourceEvidence": "Boil/mash sweet potato, mix malpua batter, and rest 20 minutes ([0]-[4]).",
            },
            {
                "taskId": "task-sugar-syrup",
                "title": "Boil Rose Sugar Syrup",
                "order": 2,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [5, 6, 7, 8],
                "sourceEvidence": "Explicit parallel cue: '[5] Meanwhile make the sugar syrup' ([5]-[8]).",
            },
            {
                "taskId": "task-fry-soak-serve",
                "title": "Fry Malpuas, Dip in Syrup & Serve",
                "order": 3,
                "dependsOn": ["task-batter-rest", "task-sugar-syrup"],
                "stopwatchEligible": True,
                "instructionIndices": [9, 10, 11, 12, 13, 14, 15, 16, 17],
                "sourceEvidence": "Fry malpuas, dip in sugar syrup 5 minutes, top with pistachios, and serve ([9]-[17]).",
            },
        ],
    },
    {
        "recipeId": "cb-in-09690",
        "recipeName": "Milagu Kozhambu Recipe",
        "expectedInstructionCount": 13,
        "curationNotes": (
            "After dry-roasting & grinding milagu powder ([0]-[1]), simmering tamarind kozhambu ([2]-[7]) "
            "overlaps explicitly with tempering in another pan ('[8] Meanwhile heat 1 teaspoon oil in another pan')."
        ),
        "tasks": [
            {
                "taskId": "task-milagu-powder",
                "title": "Roast & Grind Milagu Masala Powder",
                "order": 1,
                "dependsOn": [],
                "stopwatchEligible": True,
                "instructionIndices": [0, 1],
                "sourceEvidence": "Dry roast spices, cool, and grind to powder ([0]-[1]).",
            },
            {
                "taskId": "task-simmer-kozhambu",
                "title": "Simmer Tamarind & Pepper Kozhambu",
                "order": 2,
                "dependsOn": ["task-milagu-powder"],
                "stopwatchEligible": True,
                "instructionIndices": [2, 3, 4, 5, 6, 7],
                "sourceEvidence": "Saute garlic/shallots, boil tamarind extract, add milagu powder, cook 5 mins ([2]-[7]).",
            },
            {
                "taskId": "task-tempering",
                "title": "Prepare Mustard & Curry-Leaf Tempering",
                "order": 3,
                "dependsOn": ["task-milagu-powder"],
                "stopwatchEligible": True,
                "instructionIndices": [8, 9, 10],
                "sourceEvidence": "Explicit parallel cue: '[8] Meanwhile heat 1 teaspoon oil in another pan' ([8]-[10]).",
            },
            {
                "taskId": "task-finish-serve",
                "title": "Combine Tempering & Serve",
                "order": 4,
                "dependsOn": ["task-simmer-kozhambu", "task-tempering"],
                "stopwatchEligible": False,
                "instructionIndices": [11, 12],
                "sourceEvidence": "Action-only combine and serve hot ([11]-[12]).",
            },
        ],
    },
]

EXCLUDED_CANDIDATES_AUDIT: list[dict[str, str]] = [
    {
        "recipeId": "cb-in-00048",
        "recipeName": "Whole Wheat Crepe Recipe With Herbed Vegetables",
        "reason": "'at the same time' is an idiom describing batter viscosity, not parallel cooking.",
    },
    {
        "recipeId": "cb-in-00821",
        "recipeName": "Green Chutney Rava Dhokla Recipe - Sooji Dhokla",
        "reason": "Delegates green chutney to an external recipe link; remaining dhokla and post-demould tadka are strictly sequential.",
    },
    {
        "recipeId": "cb-in-01316",
        "recipeName": "Paneer Makhana Gulgule Chaat Recipe - No Onion No Garlic",
        "reason": "Delegates both chutneys to external links and contains unpunctuated merged headings in a single sentence.",
    },
    {
        "recipeId": "cb-in-05430",
        "recipeName": "Shahi Tukda Gajar Halwa Shots With Rabri Recipe",
        "reason": "35-step composite dessert with asterisk-glued subheadings and a 3-4 hour refrigeration gap; kept sequential.",
    },
    {
        "recipeId": "cb-in-06123",
        "recipeName": "Gujarati Khichu Recipe - Steamed Rice Flour Savory Donuts",
        "reason": "Single steamer-preheat cue followed by strictly sequential boiling/shaping/steaming; splitting adds artificial friction.",
    },
    {
        "recipeId": "cb-in-06161",
        "recipeName": "Godhumai Idli Recipe (Instant Whole Wheat Flour Idli)",
        "reason": "Only a single greasing/preheating sentence during batter resting; kept cleanly sequential.",
    },
    {
        "recipeId": "cb-in-08305",
        "recipeName": "Traditional Whole Gobi Musallam Recipe",
        "reason": "Contains an unspaced oven-preheat merge after 'deg C.' abbreviation; kept conservatively sequential.",
    },
]


def validate_curated_entry(entry: dict[str, Any], actual_step_count: int) -> None:
    """Validate curated task DAG integrity and 100% lossless instruction coverage."""
    recipe_id = entry["recipeId"]
    tasks = entry["tasks"]
    if not tasks:
        raise ValueError(f"Curated entry {recipe_id} must define at least one task.")

    task_ids = [t["taskId"] for t in tasks]
    if len(set(task_ids)) != len(task_ids):
        raise ValueError(f"Curated entry {recipe_id} contains duplicate taskIds.")

    task_id_set = set(task_ids)
    in_degree: dict[str, int] = {tid: 0 for tid in task_ids}
    dependents: dict[str, list[str]] = {tid: [] for tid in task_ids}
    covered_indices: list[int] = []

    for task in tasks:
        tid = task["taskId"]
        if not task.get("title", "").strip():
            raise ValueError(f"Curated task {recipe_id}/{tid} must have a non-empty title.")
        if not isinstance(task.get("stopwatchEligible"), bool):
            raise ValueError(f"Curated task {recipe_id}/{tid} must declare boolean stopwatchEligible.")
        indices = task.get("instructionIndices", [])
        if not indices:
            raise ValueError(f"Curated task {recipe_id}/{tid} must reference >=1 instruction index.")
        covered_indices.extend(indices)

        for dep in task.get("dependsOn", []):
            if dep == tid:
                raise ValueError(f"Self-dependency on {recipe_id}/{tid}.")
            if dep not in task_id_set:
                raise ValueError(f"Dangling dependency {dep} on {recipe_id}/{tid}.")
            in_degree[tid] += 1
            dependents[dep].append(tid)

    # Kahn topological sort cycle check
    queue = [tid for tid, deg in in_degree.items() if deg == 0]
    visited = 0
    while queue:
        curr = queue.pop(0)
        visited += 1
        for nxt in dependents[curr]:
            in_degree[nxt] -= 1
            if in_degree[nxt] == 0:
                queue.append(nxt)
    if visited != len(tasks):
        raise ValueError(f"Cycle detected in curated task DAG for {recipe_id}.")

    # Exact lossless instruction coverage check
    expected = list(range(actual_step_count))
    if sorted(covered_indices) != expected:
        raise ValueError(
            f"Curated entry {recipe_id} instructionIndices {sorted(covered_indices)} "
            f"do not match exact segmented range 0..{actual_step_count - 1}."
        )


def get_curated_tasks_by_recipe_id() -> dict[str, dict[str, Any]]:
    return {entry["recipeId"]: entry for entry in CURATED_MULTI_TASK_RECIPES}
