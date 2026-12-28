# FSSAI Compliance Assistant

Generates the Statement of Ingredients (SOI) for an FSSAI licence application and checks every
line of a formulation against the FSSAI Nutraceutical regulation workbook
(`data/NUtra Regulation Data base.xlsx`).

![Compliance check on a sample formulation](docs/compliance-check-example.png)

## How the compliance check works

All regulatory decisions are made by rules in `src/compliance/`, not by an AI model. The same input
always gives the same result, and every row cites the workbook entry it was checked against.
(Gemini is still used for one thing: reading company details from a letterhead.)

For each formulation line the engine:

1. **Parses** the line: name, quantity per serving, "(as …)" form, elemental vs compound amount,
   powder vs extract (`formulationParser.ts`).
2. **Matches** it to a workbook entry: exact name, then synonym, then spelling-tolerant matching for
   botanical / common names only. Chemical forms in Schedule I must match exactly, so
   methylcobalamin is never treated as cyanocobalamin (`matcher.ts`).
3. **Checks** it (`engine.ts`):
   - is it on a permitted list, in a permitted form?
   - daily amount (per serving × servings per day) within the range for that form (e.g. extract
     0.5–1 g/day for ashwagandha)?
   - Schedule I: 15–100% of RDA for the target group, after converting salt weight to elemental
     weight from the chemical formula (`chemistry.ts`, `nutrients.ts`), and the total of a nutrient
     from several sources;
   - conditions in the regulation (pregnancy, children, duration).
4. **Checks additives** against the FSSAI additive lists (`additives.ts`, `additiveEngine.ts`):
   - picks the list from the food category and format, as the FSS (Nutra) Regulations, 2022 do:
     tablets, capsules, pills and syrups use the Annexure 3 tablet/capsule/syrup list; other formats
     use the category list (13.6 health supplements / nutraceuticals / pre- and probiotics,
     13.5 FSDU, 13.3–13.4 FSMP) plus the GMP Table of FSS (FPS&FA) Appendix A (its Annex of
     excluded categories has no category 13); the seven additives of the 10.05.2022 order are
     allowed at GMP in all. Category 13 has no table of its own in Appendix A: Table 13 refers
     additives for these products to the Nutra regulations, so Annexure 3 is the 13.x list;
   - finds the additive by name, common name, group (e.g. sodium benzoate is in BENZOATES, with
     members from Annexure-1 of Appendix A) or the INS number written in the formulation;
   - checks tablet/capsule/syrup colours against the colours named in Rule 127 of the Drugs and
     Cosmetics Rules, 1945 (and their aluminium/calcium lakes);
   - checks the amount against the listed maximum: % of unit weight, mg/kg, or mg per capsule. The
     unit weight comes from the product format or serving size ("Tablet (750 mg)"); without it, the
     sum of declared quantities is used as a lower bound, which can only pass or send to review;
   - takes the INS number from the list row or group, else from Appendix A, Ver. 3 (current Codex
     numbering such as 470(iii), 322(i)), else from the 2005 FSSAI INS list.
   - **Any other food category** (dairy, fats, confectionery, bakery, beverages, ...): the additives are
     checked against that category's table in Appendix A, Ver. 3 (Tables 1–15, 3,444 provisions) and the
     GMP Table, unless the category is in the Annex to the GMP Table (`foodCategories.ts`). The category
     system is hierarchical (Appendix A, I(a)), so 14.1.4.1 also gets the rows of 14.1.4, 14.1 and 14.0;
     a category's own row wins over its parent's. "No additives permitted" categories (e.g. 14.1.1.1
     natural mineral water) fail every additive and stop the inheritance. Group rows (PHOSPHATES,
     SORBATES, ...) expand through Annexure-1; note numbers are shown with their text, and a note
     saying "only" sends the row for review. Where a level is expressed "as phosphorus", "as benzoic
     acid" and so on, an excess is review, not fail (the compound's own weight overstates use). A unit
     weight in kg or a volume is read from the product format; a volume is taken at 1 g/ml as an
     estimate. An additive the category does not list is sent for review with the categories that do
     permit it, in case the category number is wrong. For these products the ingredient rows are still
     matched against the Nutra schedules, which only govern 13.3–13.6, so a product-level note says
     to check them against the product's standard instead.
   - **Product standard** (FSS (FPS&FA) Regulations, Chapter 2; `productStandards.ts`): for a general
     category, set the standard number (e.g. 2.3.27 tomato ketchup; meat and fish products are numbered
     inside their sub-regulation, e.g. 2.6.1(14) fish pickles). The report cites it, and:
     - an additive the standard bars fails: a colour where it says "shall not contain any added colour"
       or "shall be free from added colouring matter" (51 clauses, mostly spices), a preservative where
       it says "shall not contain any preservative" (5). The clause's exception is kept ("It may contain
       caramel but shall not contain any other added colour", 2.3.28). Colours are INS 100–199,
       preservatives and artificial sweeteners are fixed INS lists. In a standard that covers several
       products (frozen vegetables, nuts and raisins, food grains, malted foods), the clause may apply
       to only one of them, so the additive is sent for review instead;
     - the **product specification** (one parameter per line: "Moisture: max 12.5 %", "TSS (salt free
       basis) 26 %", "Acid insoluble ash NMT 0.5 %"; `specCheck.ts`) is checked against the standard's
       numeric limits (1,068 limits in 145 standards, read from the requirement rows and tables):
       - parameters are matched by canonical name (TSS = total soluble solids; acid insoluble ash = ash
         insoluble in dilute HCl; HMF = hydroxymethylfurfural);
       - a dry-basis limit is compared after converting with the spec's moisture (value × 100 / (100 −
         moisture)); a salt-free TSS is TSS − salt. Without the moisture or salt the row is "Needs review";
       - a spec value may be exact, a bound ("max", "NMT", "≤") or a range; a spec maximum does not prove
         a standard minimum (review), and a range that may cross the limit is review, not fail;
       - where a standard has limits for several products (cardamom whole / seeds / powder, colostrum /
         colostrum powder, atta / protein-rich atta), the product name picks the set, or the report asks;
       - limits the spec does not give are listed for review, and so are requirement rows that were not
         read as numbers (rows with one value per product column, descriptive limits);
     - with no standard set, up to three are suggested from the product name (titles, and products named
       inside a standard, such as "Biscuit" in 2.4.15 Bakery products). A product with no standard is a
       non-specified food.
5. **Reports** pass / needs review / fail with the reason for every row. The score is the share of
   rows that pass every check.

"Needs review" means the rules cannot settle the question on their own (e.g. a limit written in
words, an equally good second match, unverified reference data).

The full list of rules, and which ones still need a person, is in [docs/regulation-coverage.md](docs/regulation-coverage.md).
The 75 trial recipes are frozen in `src/compliance/__tests__/recipes/`: any change to an old verdict fails `npm test`.

## Data files

| File | What it is | Maintained by |
| --- | --- | --- |
| `data/NUtra Regulation Data base.xlsx` | Source workbook (Schedules I–IV) | Regulatory team |
| `src/compliance/data/regulations.json` | Generated from the workbook. Do not edit by hand | `npm run build:regulations` |
| `src/compliance/data/synonyms.json` | Extra names for entries (e.g. niacinamide → nicotinamide) | Regulatory team |
| `src/compliance/data/rda-reference.json` | RDA values for %RDA by ICMR-NIN group. all 24 nutrients verified, see below | Regulatory team |
| `data/fssai/*.pdf` | FSSAI source documents for additives (see below) | Downloaded from fssai.gov.in |
| `src/compliance/data/additive-schedules.json` | The four Annexure 3 additive lists and the 10.05.2022 order. Do not edit by hand | `npm run build:additives` |
| `src/compliance/data/ins-list.json` | FSSAI INS list (555 additives). Do not edit by hand | `npm run build:additives` |
| `src/compliance/data/appendix-a.json` | GMP Table (184 rows) and its Annex (90 excluded categories), Annexure-1 groups (23), Rule 127 colours (28). Do not edit by hand | `npm run build:additives` |
| `src/compliance/data/food-additive-tables.json` | Appendix A, Ver. 3: the food category system (271 categories), Tables 1–15 (3,444 provisions), "no additives" categories, remarks, and the Notes (330). Do not edit by hand | `npm run build:food-tables` |
| `data/fssai/fps-compendium/*.pdf` | FSS (FPS&FA) Regulations, Chapter 1 and Chapter 2 (food product standards), FSSAI compendium, versions of 2023–2025 (2.11 missing, see below) | Downloaded from fssai.gov.in |
| `src/compliance/data/product-standards.json` | Chapter 2: 270 standards with title, page, numeric limits (parameter, min/max, unit, basis, product variant), requirement rows not read as numbers, additive clauses and the opening text. Do not edit by hand | `npm run build:standards` |
| `src/compliance/data/standard-corrections.json` | The regulatory team's corrections to the product-standard data (checked, corrected, disputed, removed and added limits; clauses). Do not edit by hand | `npm run import:corrections` |
| `src/compliance/additives.ts` | List choice, matching, synonyms, group membership, INS for common excipients | Regulatory team |

After changing the workbook, rebuild and commit the generated JSON:

```bash
npm run build:regulations
```

The build prints any limit text it could not read.

The additive data comes from these FSSAI documents (copies in `data/fssai/`):

| Document | Used for |
| --- | --- |
| Direction dated 29.03.2022, operationalising the FSS (Nutra) Regulations, 2022 ([pdf](https://fssai.gov.in/docs/food-law/advisory/624ac1be799dbDirection_Nutra_30_03_2022.pdf)) | Annexure 3: FSMP (26), FSDU (24), HS/Nutra/Pre-Probiotics (40) and tablets/capsules/syrups (86) lists |
| Order dated 10.05.2022 ([pdf](https://fssai.gov.in/docs/food-law/advisory/627a160339d32Order_FSS_Nutra_10_05_2022.pdf)) | Seven additives allowed at GMP (scanned image; transcribed in the build script) |
| Direction dated 18.10.2022 ([pdf](https://fssai.gov.in/docs/food-law/advisory/63849e4f8ba75Direction_Nutra_28_11_2022.pdf)) | Re-operationalises both from 01.10.2022 (later Directions, the last dated 30.08.2024, keep it in force until final regulations; see `docs/regulation-coverage.md`) |
| FSS (FPS&FA) Regulations, 2011 ([pdf](https://fssai.gov.in/docs/food-law/regulations/Food_Additives_Regulations.pdf)) | INS list (Appendix A, Codex list of 23.11.2005) |
| FSS (FPS&FA) Regulations, Appendix A, Version 3, 01.08.2025 ([pdf](https://fssai.gov.in/docs/food-law/regulations/compendium/food-products-standards/Appendix%20A(4).pdf), from FSSAI's compendium page) | GMP Table and its Annex (`gmp-table.txt`), Annexure-1 additive groups (`annex1-groups.txt`) |
| Drugs and Cosmetics Rules, 1945, Rule 127 (Indian Kanoon printout, `dc-rules-1945-rule-127-indiankanoon.pdf`) | Colours for tablet-list S.No. 52; transcribed by hand in the build script. A secondary source: check against the Gazette text |

The food category tables are read straight from the Appendix A PDF by `scripts/extract-appendix-a-tables.py` (needs `pip install
pdfplumber` and `pdftotext`). It reads cells from the table borders, so wrapped text stays in its column, and repairs what the PDF
layout breaks: rows drawn without a border between them, levels and rows split by a page break, words split by wrapping
("POLYSORBA TES"), misspelt group names ("PHOPHATES"), amendment markers ("52[700 mg/kg]"; "[Omitted]" rows are dropped). It reports
rows and words it could not place (none in Ver. 3). Every provision's level, INS number and name was checked against the text of its
page; run it again when FSSAI publishes a new version, and review the diff (one provision per line).

The product standards are read from the compendium's chapter PDFs by `scripts/extract-product-standards.py` (needs `pdftotext`). It
splits each chapter at its sub-regulation headings (2.3.27, joining headings that wrap onto a second line and skipping "[Omitted]"
ones), and the meat and fish chapters at their numbered products. FSSAI's link for chapter 2.11 (Other food products and
ingredients: baking powder, catechu, gelatin, silver leaf, pan masala, cocoa and carob powders) returns 404, so 2.11 comes from the
older consolidated text (`fss-fpsfa-regulations-2011.pdf`, 2016) and the report says so; replace it when FSSAI fixes the link.
Limits are read from each requirement row by column position (the parameter on the left may wrap; the limit is "Not more than 13.0
percent by weight", or a number under a "Limit" heading with "Max."/"minimum" in the parameter), from tables whose columns are
parameters (2.3.28 chilli sauce: TSS and acidity), and from sentences ("The total soluble solid content, in the case of jams shall not
be less than 65 percent"). Rows with one value per product column, amended-out ("[Omitted]") values and fragments are left out and
listed for checking by hand. A sample of 40 limits read against the printed rows was correct in 36; the database browser shows every
limit with its printed row on hover.

`annexure3.txt`, `ins-list.txt`, `gmp-table.txt` and `annex1-groups.txt` are the `pdftotext -layout` text of the relevant pages. After
changing them, run `npm run build:additives`; it checks the row counts and numbering. The "Download parsed database" button exports
every entry with the original text next to the machine reading, for checking.

## Open items for the regulatory team

- **RDA table**: all 24 nutrients are verified against the full ICMR-NIN 2020 report
  (Nutrient Requirements for Indians; NIN posts it view-only on its RDA page), and a test pins
  them to it:
  - Table A2: vitamins A, D, B1, B2, niacin, B6, folate, B12, C; calcium, magnesium, iron, zinc and
    iodine, for 16 groups: adult men and women (moderate activity), pregnancy, lactation 0–6 and
    7–12 months, children 1–3, 4–6 and 7–9 years, and boys and girls 10–12, 13–15 and 16–18 years.
  - Table A3: the elderly (≥60 years; e.g. calcium 1200 mg, vitamin D 800 IU).
  - Table A5: phosphorus (600 mg, an adequate intake), potassium, copper, manganese, chromium,
    selenium, for adults and the elderly only. For other groups these are "Needs review".
  - The full report differs from the brief note on adult iodine (140 µg, not 150) and adult women's
    zinc (13.2 mg, not 13.0); the full report is used.
  - Section 13.3 (p. 298): vitamin K 55 µg and vitamin E 7.5–10 mg for adults (FAO/WHO values,
    accepted by the committee). The report gives vitamin E as a range; men 10 mg and women 7.5 mg
    are the FAO/WHO values at its ends.
  - Tables 12.9.1 and 12.8.1 (pp. 276, 275): biotin and pantothenic acid adequate intakes for all
    groups (biotin 25 µg for adults, not the 40 µg used before; pantothenic acid 5 mg). These tables
    have no elderly row, so the adult value is used.
  - The target group text picks the groups ("Children (4–12 years)" → child 4–6, 7–9, boy and girl
    10–12). "Children" with no ages, and infants, are "Needs review". Adults use the moderate-activity
    values for B1, B2, niacin and B6; confirm that choice.
  - Values were transcribed from screenshots (pages 36–37, 275, 276, 298); a second person should
    check them.
- **Decided:** for a tablet or capsule, an additive that is only in the category list or the GMP
  Table (e.g. sucralose in the HS list, silicon dioxide in the GMP Table) stays "Needs review",
  because the direction allows only "additives as specified by the Food Authority" in those formats.
- **Additive policies to confirm** (`additives.ts`, `additiveEngine.ts`): for FSMP, GMP Table additives are "Needs
  review"; where the tablet list gives a % limit but the 10.05.2022 order or the GMP Table allows GMP
  (croscarmellose sodium, sodium starch glycolate), exceeding the % is "Needs review"; a
  colour not named in Rule 127 is "Needs review".
- **Rule 127 source**: the colour list is from an Indian Kanoon printout of the rule; check it
  against the Gazette text of the Drugs and Cosmetics Rules as last amended.
- **Policies to confirm** (`engine.ts`): an amount below the permitted minimum is "Needs review"
  (`BELOW_MIN_STATUS`); for mixed targets such as "Adults (Men & Women)" the %RDA must be within
  range for both men and women.
- **Specification limits**: about one in ten limits may be read imperfectly (a sub-row such as "Bleached" under moisture
  taken as its own parameter). Check the limits of your own products before relying on a pass: "Download limits for checking
  (.xlsx)" in the database browser's Product standards view (or `npm run export:limits -- out.xlsx`) gives every limit as read
  next to the row as printed, with its page, the rows to check by hand and the additive clauses, and columns to mark each one.
- **Applying the team's corrections**: `npm run import:corrections -- marked.xlsx` (add `--dry-run` to only see what would change)
  reads the marked workbook and records the result in `src/compliance/data/standard-corrections.json`, which is applied on top of
  the extracted data each time it is loaded (re-running the extractor keeps it). Only marks and cell values are acted on, never
  free text: Y = checked (reports say "Limit checked by …"); N with changed cells = corrected; N with nothing changed = marked
  possibly wrong (comparisons with that limit become "Needs review", with the comment); Delete = removed; a new row without ID =
  a limit added by the team. Changed cells without a mark are applied with a warning, and rows with errors (a value that is not a
  number, an unknown unit, an ID from an older export) are listed and left out. For additive clauses, N sends barred additives
  for review instead of failing them. Every limit and clause has a stable ID made from what was read, so a file can be exported,
  marked, imported and exported again; a test fails if a recorded correction no longer matches the data (after an extractor
  change), so it is not lost silently. Review the printed summary, run `npm test`, then commit the corrections file.
- **Product standards**: the colour and preservative clauses were read by pattern from the text (all 56 are listed in the
  database browser under "Product standards" with their wording); check that none is missed for your products. Chapter 2.11 is
  from the 2016 text.
- **Purity criteria** are not in the workbook; the SOI shows a placeholder to fill in.

## Run locally

Prerequisites: Node.js.

```bash
npm install
npm run dev        # http://localhost:3000 ; GEMINI_API_KEY in .env.local is only needed for letterhead reading
npm test           # compliance engine tests
```

## Check an existing SOI

The "Check an existing SOI" tab reads a manufacturer's Statement of Ingredients and compares every row with the regulation:

- **Citation:** schedule, part and serial number. A wrong serial gets a note saying what that serial actually is, e.g. "S.No. xviii is L-Carnitine tartrate; Glycine is (viii)". Also caught: old FPS&FA numbers, a wrong additive list for the format, and rows in the wrong table.
- **INS:** missing, wrong (with what that INS number really is), incomplete (322 for 322(i)), or a range written as an INS.
- **Limit:** compared with the regulation's range, the additive list's level, or the ICMR-NIN 2020 RDA. A limit the regulation does not set is flagged.
- **% RDA:** recomputed for the declared target group.
- **Product details:** missing category, target group or format; a pack size written as the serving size.

Status per row: **Fix** (the declaration is wrong), **Check** (a person decides, e.g. which additive list governs a powder), **Correct**.

| Input | How it is read |
|-------|----------------|
| Word .docx | Directly from the document XML (`src/compliance/soiDocument.ts`); no AI |
| Pasted text | Tables copied from Word or Excel keep their tab-separated columns; no AI |
| PDF, scan, photo | Transcribed by Gemini (`/api/check-soi`, needs `GEMINI_API_KEY`); the model only copies text, and the check itself is rule-based |

Gemini calls (`src/utils/geminiRetry.ts`) retry Google's frequent temporary errors ("high demand" 503, 429, timeouts after
2 minutes, dropped connections) up to 3 times per model with 2 s / 4 s waits, then fall back from `gemini-3.6-flash` to
`gemini-3.5-flash` and `gemini-2.5-flash`. A rejected key fails at once. Tested on real SOIs: a two-page phone scan (all 18 rows
transcribed exactly, ~2 min including one retry) and two text PDFs (20–30 s).

In a Claude Code cloud session the key is saved as a network secret on the environment (host
`generativelanguage.googleapis.com`, header `x-goog-api-key`), so it never appears in the code or the session. Start the
server with a placeholder that the network proxy replaces:
`GEMINI_API_KEY=placeholder-replaced-by-proxy NODE_USE_ENV_PROXY=1 npm run dev`.
| Old .doc | Refused: save as .docx |

The product details can be corrected and re-checked. The result downloads as an .xlsx report, and **Generate a corrected SOI** loads the product and rows into the generator. Comparison logic: `src/compliance/soiCheck.ts`; tests: `src/compliance/__tests__/soiCheck.test.ts`.

## Validation against real SOIs

Seven real SOIs were checked line by line: see [docs/soi-validation.md](docs/soi-validation.md). It found 8 engine bugs, all fixed with tests, and about 20 errors in the manufacturers' own SOIs.

## Deploy to Google Cloud Run

The app is one stateless container: a Node.js server that serves the web page and the API, with
the regulation data built in. It needs no database or disk. `GEMINI_API_KEY` is optional; without
it, everything works except letterhead reading.

### 1. Test the container locally

```bash
docker build -t fssai-compliance .
```

The build runs the test suite and the type check first; if either fails, no image is made.

```bash
docker run --rm -p 8080:8080 fssai-compliance
```

Open http://localhost:8080, run each preset, generate an SOI and download the Excel file. The
container uses about 65 MB of memory when idle.

### 2. One-time Google Cloud setup

**Render (free, no card):** `render.yaml` sets up a free web service in Singapore from this repository (Render dashboard,
New > Blueprint). Render asks for `APP_PASSWORD` (the team password) and `GEMINI_API_KEY`; the server refuses to start
without a password. The browser asks for the password once (any user name); 10 wrong tries from one address lock it out
for 15 minutes. Each push to `main` redeploys. The free service sleeps after about 15 minutes without visits, and the
next visit takes about a minute to wake it. Tested locally as Render runs it (port 10000, the same image): the
password gate, the health check `/healthz`, and a scanned SOI read through Gemini (about 140 MB of memory used, within the
free plan's 512 MB).

**Google Cloud Run** needs a Google Cloud project with billing enabled. The quickest way is one script, in Google Cloud Shell
(https://shell.cloud.google.com, already signed in):

```bash
git clone https://github.com/kkaran350/fssai-compliance && cd fssai-compliance
bash scripts/deploy-cloud-run.sh YOUR_PROJECT_ID you@gmail.com,colleague@company.com
```

It turns on the services, stores the Gemini key in Secret Manager (asked once, hidden), builds with Cloud Build (the build
runs the tests), deploys to asia-south1 with at most 3 instances, and puts Google sign-in (IAP) in front: only the accounts
named can open the URL. Run it again to deploy a new version. The image was built and run locally before the first deploy:
147 tests pass inside the build, and pages, SOI checks and the non-root user work on port 8080.

The same steps by hand:

```bash
gcloud config set project YOUR_PROJECT_ID
```

```bash
gcloud services enable run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com
```

Store the Gemini key as a secret (only for letterhead reading):

```bash
printf '%s' 'YOUR_GEMINI_KEY' | gcloud secrets create gemini-api-key --data-file=-
```

Let Cloud Run's service account read it:

```bash
gcloud secrets add-iam-policy-binding gemini-api-key --member="serviceAccount:$(gcloud projects describe $(gcloud config get-value project) --format='value(projectNumber)')-compute@developer.gserviceaccount.com" --role=roles/secretmanager.secretAccessor
```

### 3. Deploy, private first

This builds the image on Google Cloud from the repository and deploys it in Mumbai. With
`--no-allow-unauthenticated`, only people you grant access can open it:

```bash
gcloud run deploy fssai-compliance --source . --region asia-south1 --memory 512Mi --set-secrets GEMINI_API_KEY=gemini-api-key:latest --no-allow-unauthenticated
```

Test the deployed service from your own machine before giving anyone access:

```bash
gcloud run services proxy fssai-compliance --region asia-south1 --port 8080
```

Then open http://localhost:8080 and repeat the checks from step 1.

### 4. Give people access

For colleagues with Google accounts, grant them the invoker role:

```bash
gcloud run services add-iam-policy-binding fssai-compliance --region asia-south1 --member="user:colleague@yourcompany.com" --role=roles/run.invoker
```

Browsers do not send Google credentials to Cloud Run directly. For sign-in in the browser, turn on
Identity-Aware Proxy (IAP) for the service in the Cloud console. Only make it public
(`--allow-unauthenticated`) if anyone with the link may use it.

### 5. Later updates

Run the same `gcloud run deploy` command. To try a new version before switching users to it:

```bash
gcloud run deploy fssai-compliance --source . --region asia-south1 --no-traffic --tag preview
```

Test the preview URL it prints, then move traffic to it:

```bash
gcloud run services update-traffic fssai-compliance --region asia-south1 --to-latest
```
