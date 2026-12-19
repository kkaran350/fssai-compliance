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
     13.5 FSDU, 13.3–13.4 FSMP); the seven additives of the 10.05.2022 order are allowed at GMP in all;
   - finds the additive by name, common name, group (e.g. sodium benzoate is in BENZOATES) or the
     INS number written in the formulation;
   - checks the amount against the listed maximum: % of unit weight, mg/kg, or mg per capsule. The
     unit weight comes from the product format or serving size ("Tablet (750 mg)"); without it, the
     sum of declared quantities is used as a lower bound, which can only pass or send to review;
   - takes the INS number from the list row, else from the FSSAI INS list.
5. **Reports** pass / needs review / fail with the reason for every row. The score is the share of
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
| `data/fssai/*.pdf` | FSSAI source documents for additives (see below) | Downloaded from fssai.gov.in |
| `src/compliance/data/additive-schedules.json` | The four Annexure 3 additive lists and the 10.05.2022 order. Do not edit by hand | `npm run build:additives` |
| `src/compliance/data/ins-list.json` | FSSAI INS list (555 additives). Do not edit by hand | `npm run build:additives` |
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
| Direction dated 18.10.2022 ([pdf](https://fssai.gov.in/docs/food-law/advisory/63849e4f8ba75Direction_Nutra_28_11_2022.pdf)) | Re-operationalises both from 01.10.2022 (latest Nutra direction on FSSAI's advisories page as of Dec 2026) |
| FSS (FPS&FA) Regulations, 2011 ([pdf](https://fssai.gov.in/docs/food-law/regulations/Food_Additives_Regulations.pdf)) | INS list (Appendix A, Codex list of 23.11.2005) |

`annexure3.txt` and `ins-list.txt` are the `pdftotext -layout` text of the relevant pages. After
changing them, run `npm run build:additives`; it checks the row counts and numbering. The "Download parsed database" button exports
every entry with the original text next to the machine reading, for checking.

## Open items for the regulatory team

- **RDA table**: 14 nutrients (vitamins A, D, B1, B2, niacin, B6, folate, B12, C; calcium,
  magnesium, iron, zinc, iodine) are verified against the official ICMR-NIN 2020 brief note
  (nin.res.in/rdabook/brief_note.pdf, Tables 3 and 4), and a test pins them to those values. The
  other 10 (vitamins E and K, biotin, pantothenic acid, selenium, copper, manganese, chromium,
  phosphorus, potassium) are not in the brief note and stay `"verified": false` until checked
  against the full ICMR-NIN 2020 report; %RDA results using them are "Needs review". Children,
  pregnancy and lactation have no reference rows yet.
- **Additives: GMP Table not loaded.** For formats other than tablets/capsules/syrups the direction
  also permits the GMP Table (Appendix A) of FSS (FPS&FA). It is not in this repo (fssai.gov.in
  serves the 2017 consolidation, which predates it), so an additive permitted only through it, such
  as silicon dioxide (INS 551) or MCC in a powder, shows "Needs review", never "Fail".
- **Additive policies to confirm** (`additives.ts`, `additiveEngine.ts`): for a tablet or capsule,
  an additive that is only in the category list (e.g. sucralose in the HS list) is "Needs review";
  where the tablet list gives a % limit but the 10.05.2022 order allows GMP (croscarmellose sodium,
  sodium starch glycolate), exceeding the % is "Needs review"; colours in tablets are matched to
  "colours permitted under Rule 127 of the D&C Rules" and need confirming.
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
