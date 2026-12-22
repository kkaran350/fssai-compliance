# Validation against real SOIs (22.12.2026)

Seven Statements of Ingredients from three manufacturers were run through the engine and compared
line by line with what the manufacturer wrote. Company names and the documents themselves are not
kept in the repository. The test cases that came out of this are in `src/compliance/__tests__`
(`real SOI cases`).

| # | Product | Category / format | Rows |
|---|---------|-------------------|------|
| A | BCAA powder, 3 grades (two documents, 6 versions) | 13.6 and 99.7 / powder | 3–6 ingredients, 0–1 additive |
| B | Sweetener premix | 99.1 / powder | 3 additives |
| C | Fibre supplement | 13.6 / powder | 2 ingredients, 1 "additive" |
| D | Pre-workout powder | 13.6 / powder | 7 ingredients, 7 additives |
| E | Joint softgel (two versions, scanned and typed) | 13.6 / softgel | 5 ingredients, 12–13 additives |

## Engine bugs found and fixed

| Line | Before | After |
|------|--------|-------|
| Wheat dextrin fiber | **Passed as wheat bran** (Sch. III-B S.No. 184) | Resistant dextrin, Sch. IV S.No. 16 |
| Coffee arabica (Natural caffeine 99%) | Coffee seed, Sch. II S.No. 121, "below 3–5 g" | Caffeine, Sch. III-A S.No. 6, with its 200 mg single-dose and pregnancy conditions |
| Sodium hyaluronate | "State which form of sodium" | Hyaluronic acid and its salts, Sch. III-B S.No. 91 |
| Collagen peptide type 1 | Probable match (review) | Sch. III-B S.No. 53 (pass) |
| PHGG written as an additive | **Passed as guar gum, INS 412** | Review: Sch. IV S.No. 14 ingredient, move it to the ingredient table |
| Soybean oil (softgel) | Not found | Tablet list S.No. 73, Vegetable oils (GMP) |
| Beeswax (softgel) | INS not found | INS 901 from the HS list (still review: HS list, not the capsule list) |
| Natural flavours | "Needs prior approval" | Points to FPS&FA reg. 3.1.10 (type, prohibited list, labelling) |

The two bold rows were false passes, the worst kind of error for this tool. Both are now covered by tests.

## Errors in the manufacturers' SOIs that the engine catches

| SOI | Their row | Problem | Engine |
|-----|-----------|---------|--------|
| A | Serving size "25 kg", servings/day "10 g" | Pack size and serving swapped | Needs the serving to compute mg/kg limits |
| A | Glycine "Sch. I S.No. xviii" / "xlvi" | xviii is L-carnitine tartrate, xlvi is L-valine | Glycine (viii) |
| A | L-Taurine "Sch. I S.No. xviii" | xviii is L-carnitine tartrate | Taurine (lii) |
| A | Leucine 2,535 / isoleucine 1,300 / valine 1,690 mg/day | Not in the Nutra Regulations (Schedule I amino acids are "as per formulation") | No limit |
| A, B | Steviol glycosides: tablets/capsules/syrups list S.No. 37 | Wrong list for a powder; S.No. 37 there is light magnesium carbonate | HS list S.No. 37, 2,500 mg/kg |
| B | Maltitol: tablets list S.No. 43 | Wrong list for a powder | Review (category 99.1 is outside the Nutra lists) |
| C | Wheat dextrin: FPS&FA 2.4.1 | Not a cereal standard item | Sch. IV S.No. 16 |
| C | PHGG listed as an additive | It is a Sch. IV prebiotic ingredient | Review: move to ingredients |
| D | Beta-alanine 3.2 g, limit "4–6 g/day" | Below the range the SOI itself quotes | Review: below the permitted minimum |
| D | Caffeine 99%: Sch. III-B S.No. 83 | That entry is green coffee extract | Sch. III-A S.No. 6, caffeine |
| D | Coconut water powder, limit "10–20 g" | 10–20 g is for endosperm; water is 100–200 ml; powder has no range | Review |
| D | Citric acid: tablets list S.No. 13, 2% | Wrong list for a powder | GMP Table, GMP |
| D | Dextrose: tablets list, no S.No. | Wrong list for a powder; dextrose is a food ingredient | Review |
| D | Natural flavours: "3.3.1 of FPS&FA" | Flavouring agents are reg. 3.1.10 | Reg. 3.1.10 |
| E | Vitamin C "Standard 3.2.5", RDA 85 mg | 3.2.5 is not a Nutra citation; ICMR-NIN 2020 adult RDA is 80 mg men / 65 mg women | Asks for the form (ascorbic acid etc.) |
| E | Gelatin INS 441 | 441 is superglycerinated hydrogenated rapeseed oil; gelatin has no INS | No INS |
| E | Soybean oil INS 479 | 479 is thermally oxidised soya bean oil | No INS; tablet list S.No. 73 |
| E | Hydrogenated vegetable oil INS "470–477" | Not an INS number | Tablet list S.No. 30, 1% of unit weight |
| E | Methylparaben "0–10 mg/kg", BHT "0–0.3 mg/kg" | These are ADIs (mg/kg body weight), not product limits | 0.2% / 0.5% of unit weight |
| E | Old FPS&FA numbers (3.2.1(18), 3.2.12(1)…) | Older numbering, now replaced by Appendix A | Current list and serial number |

## Where they and the engine agree

All BCAA amino-acid citations except glycine and taurine; inulin (Sch. IV S.No. 7); L-citrulline,
L-taurine, L-tyrosine, L-theanine (with its 50–200 mg range); sucralose (HS S.No. 38),
acesulfame K (HS S.No. 1), calcium silicate and malic acid (GMP Table); L-arginine,
chondroitin; titanium dioxide, tartrazine, soy lecithin (322), glycerin (422).

## Still open

- **Categories 99.x** (premixes, substances added to food) are outside the Nutra lists the engine
  knows. This is part of the "all foods" expansion (Appendix A category tables).
- **The caffeine limit** is shown as text for a person to check; it is not computed.
- **BHA/BHT in capsules**: the typed version of SOI E cites the HS list (400 mg/kg); the engine uses
  the capsule list (0.5% of unit weight). Both lists exist, and which one governs a capsule
  product is a policy choice for the team (see README, list choice).
- **SOI check mode** (built after this validation) now flags every row in the second table automatically from the Word files. PDFs and scans go through AI transcription, which needs the Gemini key and has not been tested against these samples here.
