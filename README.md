# Food Diary — v0.1

A mobile-first, local-only food diary. It is deliberately a small first
milestone, not a diet recommendation engine. No account is required by the
app itself. No default calorie targets, ads, analytics or paid AI.

## Use
- Search 13,588 offline USDA foods, or explicitly search USDA branded foods
  online (limited public demo key; optional personal free key stored on device).
- An optional Open Food Facts search supports typed barcode or brand names.
  Open Food Facts was unavailable (HTTP 503) during our direct network check;
  the app reports failures and provides the offline/USDA alternatives.
- Log by weight or a measured USDA portion; edit, remove, mark favorites,
  add custom food by label, see daily history, copy the prior day's foods.
- Backup and restore JSON. Do not clear browser/app data without a backup.
  No device sync yet. The app sends only explicit food queries to food sources
  (and the USDA key to USDA). Logs, custom foods and favorites stay local.
- No promise of exact coverage for every product. Compare the record with
  the nutrition label. Unknown macros are not assumed zero.
- iPhone Safari: Share > Add to Home Screen > Open as Web App. The manifest
  and service worker are provided; actual iPhone installation requires device
  verification. Cache assets for offline browsing after first load.

## Data
Source: U.S. Department of Agriculture, Agricultural Research Service,
Beltsville Human Nutrition Research Center. FoodData Central. Internet.
Accessed December 29, 2026. https://fdc.nal.usda.gov/
Public domain (CC0); releases SR Legacy 2018-04, FNDDS 2021–2023 (2024-10-31),
and Foundation Foods (2026-10-29). The compact index includes records with
complete calories/protein/carbohydrate/fat and measured gram portions where
reported. Values are stored per 100 g. Source FDC IDs and detail links are
retained. The optional live Open Food Facts products are attributed to Open
Food Facts (ODbL) individually; the bundled offline data is USDA only.
No paid datasets were copied.

## Development
All application source is in the repository root (no dependencies or build step needed).
Host the root over HTTPS or localhost, not file://, for fetch/service worker.
GitHub Pages: Settings → Pages → Deploy from a branch → main / (root).
GitHub Pages project paths work with relative asset links. For updates, bump
the service worker cache version when changing static assets. The source
repository contains no user diary data or API keys.

To regenerate offline database from official public downloads:
```sh
curl -fLO https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_sr_legacy_food_csv_2018-04.zip
curl -fLO https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_survey_food_json_2024-10-31.zip
curl -fLO https://fdc.nal.usda.gov/fdc-datasets/FoodData_Central_foundation_food_json_2026-10-29.zip
python tools/build-food-data.py FoodData_Central_sr_legacy_food_csv_2018-04.zip FoodData_Central_survey_food_json_2024-10-31.zip FoodData_Central_foundation_food_json_2026-10-29.zip
node tools/test.mjs
```

## Verification
Node tests exercise nutrition scaling, real USDA data, serving conversion,
backup validation, date arithmetic, search and duplicate per-100-unit vs
serving records in a real USDA branded API sample. Browser QA on local
preview: searched Banana, selected 1 medium (118 g), logged 105 kcal,
reloaded and saw the entry persisted, edited to 2 portions (210 kcal),
removed test entry to restore empty diary. Live "cheerios" USDA branded
search returned 50 valid product results. Device-specific Safari and offline
installation are not yet verified.
