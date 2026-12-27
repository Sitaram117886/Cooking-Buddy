# Generated Illustration Staging Directory

This directory served as the staging location for raw `1152×864` JPEG outputs produced during Cooking Buddy's 101-asset illustration batches (`food-001` through `food-101`).

Once all 101 illustrations passed quality control and were promoted verbatim into [`../approved/`](../approved/), the 101 byte-identical duplicate JPEG copies in this directory were removed during V1.0 pre-release repository cleanup (`73.12 MB` saved) to avoid storing duplicated binary masters in Git.

- **Canonical masters:** All 101 approved `1152×864` JPEG masters remain preserved in [`../approved/`](../approved/).
- **Runtime WebPs:** Dual-resolution `384×288` and `768×576` WebP derivatives live in `public/assets/illustrations/` and can be rebuilt at any time via `python3 scripts/recipe-processing/build_illustrations.py`.
- **Historical tracker:** [`../08-generation-tracker.csv`](../08-generation-tracker.csv) preserves the original `generated/...` audit paths verbatim as historical production records.
