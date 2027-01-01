# Food Diary — v0.6

A mobile-first, local-first food diary. It is deliberately a small first
milestone, not a diet recommendation engine. No account is required by the
app itself. No default calorie targets, ads, analytics or paid AI.

## Use
- One search field for 13,588 offline USDA foods and branded foods.
  Local matches appear immediately. No close offline match triggers a debounced
  USDA lookup; Search all foods also checks Open Food Facts, including barcodes.
  USDA uses a limited public demo key or an optional free personal key.
  Online products are filtered for relevant terms or UPC and deduplicated by UPC;
  USDA records take precedence when the same UPC appears in both sources.
  Implausible energy values above 900 kcal/100 g are excluded.
- Typo-tolerant lookup uses bounded edit distance (including adjacent
  transpositions), missing spaces, plural matching and aliases. Exact
  local results precede similar spellings. Common brand spelling hints
  and high-confidence corrections from the offline library guide online
  queries; the UI discloses a changed query. Barcodes remain exact.
  The app never generates nutrition records or automatically logs a match.
- Log by weight or a measured USDA portion; edit, remove, mark favorites,
  add custom food by label, see daily history, copy the prior day's foods.
- Backup and restore JSON. Restoring retains a previous diary copy on the
  same device and leaves current records unchanged if storage fails. Use
  Settings → Download previous diary if needed. Check when a JSON download
  was last requested, and keep a downloaded backup outside app storage.
  A malformed unreadable prior copy may be retained locally for repair,
  but it is never included in a downloadable backup. Do not clear
  browser/app data without checking that your external backup is safe.
  [Optional encrypted device sync](cloud/README.md) uses a personal Cloudflare Worker.
  Logs, custom foods and favorites stay local until explicitly connected.
  Food sources receive search queries and USDA receives its API key.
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
retained. Live Open Food Facts products are attributed to Open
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

Red Vines regression fixture: USDA branded search (Dec 29, 2026) returned original red twists, black licorice, mini twists, grape twists and other records. FDA-style label data in USDA record 2047069 reports 350 kcal/100 g and a 40 g (4 twists) serving, or 140 kcal. Verify the actual package. Open Food Facts also returned results, including an implausible 1111 kcal/100 g record now excluded.

Fuzzy regression tests use real bundled foods and USDA Red Vines fixture, including peenut butter, cherrios, bannana, chikcen breast, peanutbutter, ice crem, doritto nacho, red vens, redvins, and coke zero. Unknown strings and one-digit barcode mismatches do not become arbitrary selections.

Dark theme: all screens, editable fields, overlays, date controls, and installed web app colors use a dark palette. Food search uses a fixed-height, keyboard-aware panel with a separately scrolling results list. Typing keeps the input focused and stationary; changed results are painted together, unchanged ones are retained, and asynchronous results preserve a visible scroll anchor.

Display units: Cal is the same food-calorie unit as kcal; existing saved values do not change. Search and My foods have a local preference for serving/portion, grams, weight ounces, or 100 g. New food logging defaults to that unit and supports all reported measured portions. No weight is inferred for a serving-only food without a reported gram weight. Custom foods optionally accept a serving weight from the nutrition label.

### Faster logging (v0.6)
Open **Add food** to repeat a recent or favorite food with **+ Add**. The button
shows the calories for the last recorded amount. Tap the name to adjust it.
My foods offers the same shortcut. The daily log shows newest entries first.
The legacy meal field remains in v1 backups for compatibility. With no
previous log, a favorite uses its displayed default portion (100 g if a
weight-based food has no measured portion). In search results, tap + to log the displayed amount immediately, or tap
the name to change the amount first. Source information is under Food details.
The bottom navigation keeps Add food available on all three tabs.

Changing units preserves weight for both new and edited entries. Use the
amount buttons to set a fresh quantity in that unit. Serving-only foods
stay serving-only. Search recognizes compact brand names with qualifiers
and ranks exact product names first after deduplication.

Flick left or drag a daily food card about 40% of the way across to delete it. Tap Undo within seven seconds
to restore the entry, or tap a card to edit it and access Remove entry.

Select **Cal per → 1 cup** for a food-specific measured cup. Fractional cup
weights scale proportionally. The editor keeps preparations such as mashed
and sliced separate. If no cup weight is available, search shows the actual
fallback unit and you can tap the food to choose a portion. For custom foods
enter measured grams per cup and, for per-serving labels, grams per serving.

In the Unit picker, cup options follow grams and ounces. For a weight-based
food without a cup measurement, choose **1 cup (enter weight)** and enter
measured grams for one cup. The conversion is saved with that entry.
Serving-only foods require a measured serving weight before cups can be used.

### Cup estimates
Food Diary uses the food's reported cup weight first. When absent, it can
scale a measured tablespoon, teaspoon, fluid ounce or mL portion using US
label units (16 tbsp, 48 tsp, 8 fl oz or 240 mL per cup). Otherwise selected
whole food names match comparable USDA records in core.mjs. These options
are marked estimated and their basis appears under Food details. Choose
**1 cup (enter weight)** to override an estimate. Unknown densities still
require a measurement. No calories or macros are filled in from other foods.

Pull down from the top of a main screen and release after the circular arrow
brightens to reload the entire app. Startup opens today's diary and checks
sync if connected. Offline reload uses the cached app when available.

### Barcode scanning and search history

Tap the barcode icon in Add food and hold a UPC or EAN across the line.
Camera access requires HTTPS or localhost. Frames are decoded locally. Online
search sends the decoded number to USDA and Open Food Facts. To skip the
camera, type the number in search. Previously logged barcodes work offline.
Search gives frequently logged foods a bounded boost using local diary history.

The bundled decoder is a minified subset of ZXing JS (Apache 2.0, see
ZXing-LICENSE.txt). To rebuild it from the repository root with Node installed:

```sh
deps=$(mktemp -d)
npm install --prefix "$deps" @zxing/library@0.21.3 esbuild@0.28.2
NODE_PATH="$deps/node_modules" "$deps/node_modules/.bin/esbuild" tools/decoder.mjs --bundle --format=esm --minify --outfile=decoder.mjs --banner:js='/*! ZXing JS 0.21.3 | Apache-2.0 | ZXing-LICENSE.txt | bundled subset */'
```

### Repeat logging
- **Copy foods** lists earlier dates with entries. Choose a date, adjust the
  selection and tap Copy. Each copy gets its own ID and retains the portion.
- **Undo** is available for seven seconds after swipe or editor deletion.
- Tap a food name in Serving mode to reuse the last available portion.
  A different explicit unit takes priority. The search + still logs exactly
  the displayed amount.
- Scan or type an unknown barcode and tap **Add this barcode**. Check the
  number and enter nutrition from the label. Saving the custom food makes
  the code available offline even if you leave before logging it.

### Search, editing and updates
Search uses exact names, brand matches and local logging frequency. Up to 24
successful query/source combinations with eight products each are cached on
this device for seven days. This cache is excluded from backups and sync.
An explicit Search also checks online sources when available.

In My foods, open a custom food and tap Edit custom food. Saved corrections
apply to future logs and favorites. Earlier entries keep their snapshots.
Foods with a measured serving weight store nutrition per 100 g. Check the
Nutrition basis field when editing.

With sync enabled, the Settings dot indicates pending changes or an error
(orange). Open Settings for details. The app checks for updates on launch,
on return after a minute and every 30 minutes while active. Updates wait for
open dialogs, sync, and temporary notices such as Undo before reloading.

### Weight log
At the top of History, record a dated weigh-in, edit or remove previous
records, switch between lb and kg, and see a chronological line graph.
One record per date; units are display-only, with kg stored internally.
No goals or weight-loss recommendations are added. Weigh-ins are included
in local exports and in encrypted device sync if enabled. Refresh all
devices before logging weight; version 2 diaries include weigh-ins and
reject old clients that cannot preserve the collection. Version 1 backups
are accepted and migrated without losing food records.

Adding a weigh-in always starts a new entry, even when today already has a reading. Backdated entries retain today’s reading. Existing dates ask before replacement; moving an edited record to another date requires confirmation.

The Weight chart uses a shape-preserving curved line through actual logged measurements, without extrapolation or invented peaks. Range controls directly underneath filter the graph to the past 3 months, 6 months, year or all time. The latest three weigh-ins appear below; Show all reveals the complete list independently of the graph range.

Refreshing the app (including pull-to-refresh and service-worker updates) preserves the selected Diary, History, Weight or My foods tab. The preference is stored on this device only.

Slice portions: choose Cal per → 1 slice or use the Unit picker. The app uses the food's own measured slices, including records whose documented pie/pizza/cake wedge is called a piece, and scales explicit multi-slice labels to one slice. For finished pie the standard slice is preferred over an entire pie; ingredient-only fillings and pie mixes rank lower unless requested. If no slice weight exists, enter measured grams per slice; no assumed generic slice weight is used. Custom foods can include a measured slice weight.

### Reliability checks
Formatted UPC/EAN input accepts spaces, hyphens and equivalent zero padding without changing the product's identity. Exact barcode lookup checks both USDA and Open Food Facts; automatic branded-name search uses Open Food Facts if USDA misses or is unavailable. Known brand searches avoid misleading lookalikes, and public product cache entries can resolve an already found barcode offline. A provider outage or missing database record is reported rather than inventing nutrition. The free USDA demo key is limited; an optional personal key improves availability, but neither catalog is complete.

The regression suite exercises actual bundled UPC/EAN decoder frames, both database matchers with fixtures and failure mocks, the Worker request handler with in-memory SQL, encrypted interrupted-write recovery and backup restore failures. Real iPhone camera and a personal deployed Worker still require on-device verification.
