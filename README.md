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
4. **Reports** pass / needs review / fail with the reason for every row. The score is the share of
   rows that pass every check.

"Needs review" means the rules cannot settle the question on their own (e.g. a limit written in
words, an equally good second match, unverified reference data).

## Data files

| File | What it is | Maintained by |
| --- | --- | --- |
| `data/NUtra Regulation Data base.xlsx` | Source workbook (Schedules I–IV) | Regulatory team |
| `src/compliance/data/regulations.json` | Generated from the workbook. Do not edit by hand | `npm run build:regulations` |
| `src/compliance/data/synonyms.json` | Extra names for entries (e.g. niacinamide → nicotinamide) | Regulatory team |
| `src/compliance/data/rda-reference.json` | RDA values for %RDA. 14 of 24 nutrients verified, see below | Regulatory team |
| `src/compliance/additives.ts` | Additive names and INS numbers. **Unverified**, see below | Regulatory team |

After changing the workbook, rebuild and commit the generated JSON:

```bash
npm run build:regulations
```

The build prints any limit text it could not read. The "Download parsed database" button exports
every entry with the original text next to the machine reading, for checking.

## Open items for the regulatory team

- **RDA table**: 14 nutrients (vitamins A, D, B1, B2, niacin, B6, folate, B12, C; calcium,
  magnesium, iron, zinc, iodine) are verified against the official ICMR-NIN 2020 brief note
  (nin.res.in/rdabook/brief_note.pdf, Tables 3 and 4), and a test pins them to those values. The
  other 10 (vitamins E and K, biotin, pantothenic acid, selenium, copper, manganese, chromium,
  phosphorus, potassium) are not in the brief note and stay `"verified": false` until checked
  against the full ICMR-NIN 2020 report; %RDA results using them are "Needs review". Children,
  pregnancy and lactation have no reference rows yet.
- **Additive schedules**: the workbook has no additive sheet. Additive rows stay "Needs review"
  until the FSSAI additive schedule for each food category is added (`ADDITIVE_SCHEDULE_BY_CATEGORY`)
  and the INS list is verified. Permitted levels are deliberately not filled in.
- **Policies to confirm** (`engine.ts`): an amount below the permitted minimum is "Needs review"
  (`BELOW_MIN_STATUS`); for mixed targets such as "Adults (Men & Women)" the %RDA must be within
  range for both men and women.
- **Purity criteria** are not in the workbook; the SOI shows a placeholder to fill in.

## Run locally

Prerequisites: Node.js.

```bash
npm install
npm run dev        # http://localhost:3000 ; GEMINI_API_KEY in .env.local is only needed for letterhead reading
npm test           # compliance engine tests
```
