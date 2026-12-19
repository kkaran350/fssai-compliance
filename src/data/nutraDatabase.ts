import { NutraDatabaseEntry } from '../types';

export const FSSAI_NUTRA_DATABASE: NutraDatabaseEntry[] = [
  // --- SCHEDULE I: VITAMINS & MINERALS ---
  {
    category: 'Ingredient',
    name: 'Vitamin A (Retinyl Palmitate / Retinyl Acetate)',
    synonyms: ['Retinol', 'Retinyl Palmitate', 'Retinyl Acetate', 'Beta-Carotene'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP / FSSAI limits',
    adultRdaICMR2020: '1000 mcg EAR / 1000 mcg RE',
    unit: 'mcg',
    fssaiMaxLimit: '1000 mcg RE per day',
    notes: 'Max 100% RDA allowed in health supplements per day'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin D3 (Cholecalciferol)',
    synonyms: ['Cholecalciferol', 'Vitamin D', 'Vitamin D2 (Ergocalciferol)'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '600 IU (15 mcg)',
    unit: 'IU / mcg',
    fssaiMaxLimit: '2000 IU (50 mcg) per day',
    notes: 'Up to 2000 IU/day per FSSAI special advisory / ICMR limits'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin C (L-Ascorbic Acid / Sodium Ascorbate)',
    synonyms: ['Ascorbic Acid', 'Sodium Ascorbate', 'Calcium Ascorbate'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '80 mg',
    unit: 'mg',
    fssaiMaxLimit: '80 mg per day',
    notes: 'Declare % RDA based on 80mg ICMR 2020 limit for adults'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin E (d-alpha-Tocopherol / dl-alpha-Tocopheryl Acetate)',
    synonyms: ['Tocopherol', 'd-alpha Tocopheryl Acetate', 'Vitamin E Acetate'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP / FCC',
    adultRdaICMR2020: '10 mg',
    unit: 'mg',
    fssaiMaxLimit: '10 mg / day',
    notes: 'Declared in mg TE or IU'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B1 (Thiamine Mononitrate / Thiamine Hydrochloride)',
    synonyms: ['Thiamine', 'Vitamin B1 Hydrochloride', 'Thiamine Nitrate'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '1.8 mg',
    unit: 'mg',
    fssaiMaxLimit: '1.8 mg per day',
    notes: 'Adult male ICMR RDA: 1.8 mg'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B2 (Riboflavin)',
    synonyms: ['Riboflavin', 'Riboflavin 5-Phosphate'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '2.5 mg',
    unit: 'mg',
    fssaiMaxLimit: '2.5 mg per day',
    notes: 'Adult male ICMR RDA: 2.5 mg'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B3 (Niacin / Niacinamide / Nicotinamide)',
    synonyms: ['Nicotinamide', 'Niacinamide', 'Niacin', 'Nicotinic Acid'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '18 mg',
    unit: 'mg',
    fssaiMaxLimit: '18 mg per day',
    notes: 'Adult male ICMR RDA: 18 mg'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B5 (Calcium D-Pantothenate / Pantothenic Acid)',
    synonyms: ['Pantothenic Acid', 'Calcium Pantothenate', 'D-Panthenol'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '5.0 mg',
    unit: 'mg',
    fssaiMaxLimit: '5.0 mg per day',
    notes: 'Adult ICMR RDA: 5 mg'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B6 (Pyridoxine Hydrochloride)',
    synonyms: ['Pyridoxine', 'Pyridoxine HCl', 'Pyridoxal 5-Phosphate'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '2.4 mg',
    unit: 'mg',
    fssaiMaxLimit: '2.4 mg per day',
    notes: 'Adult ICMR RDA: 2.4 mg'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B7 (Biotin / D-Biotin)',
    synonyms: ['Biotin', 'Vitamin H', 'D-Biotin'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '40 mcg',
    unit: 'mcg',
    fssaiMaxLimit: '40 mcg per day',
    notes: 'Adult ICMR RDA: 40 mcg'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B9 (Folic Acid / L-Methylfolate Calcium)',
    synonyms: ['Folic Acid', 'Folate', 'L-5-MTHF', 'Methylfolate'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '300 mcg',
    unit: 'mcg',
    fssaiMaxLimit: '300 mcg per day',
    notes: 'ICMR 2020 adult RDA: 300 mcg (500 mcg in pregnancy)'
  },
  {
    category: 'Ingredient',
    name: 'Vitamin B12 (Cyanocobalamin / Methylcobalamin)',
    synonyms: ['Methylcobalamin', 'Cyanocobalamin', 'Mecobalamin', 'Vitamin B12'],
    schedule: 'Schedule I (Essential Nutrients - Vitamins)',
    purityCriteria: 'As per IP / BP / USP / Minimum 98%',
    adultRdaICMR2020: '2.2 mcg',
    unit: 'mcg',
    fssaiMaxLimit: '2.2 mcg per day',
    notes: 'ICMR RDA: 2.2 mcg per day'
  },
  {
    category: 'Ingredient',
    name: 'Calcium (Calcium Carbonate / Calcium Citrate / Calcium Phosphate)',
    synonyms: ['Calcium Carbonate', 'Calcium Citrate Malate', 'Coral Calcium', 'Tricalcium Phosphate'],
    schedule: 'Schedule I (Essential Nutrients - Minerals)',
    purityCriteria: 'As per IP / BP / USP / Food Grade',
    adultRdaICMR2020: '1000 mg Elemental Calcium',
    unit: 'mg',
    fssaiMaxLimit: '1000 mg elemental per day',
    notes: 'Declare elemental Calcium quantity & % RDA'
  },
  {
    category: 'Ingredient',
    name: 'Magnesium (Magnesium Oxide / Magnesium Oxide / Magnesium Glycinate)',
    synonyms: ['Magnesium Oxide', 'Magnesium Bisglycinate', 'Magnesium Citrate', 'Magnesium Sulphate'],
    schedule: 'Schedule I (Essential Nutrients - Minerals)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '440 mg Elemental Magnesium',
    unit: 'mg',
    fssaiMaxLimit: '440 mg elemental per day',
    notes: 'ICMR 2020 RDA: 440 mg'
  },
  {
    category: 'Ingredient',
    name: 'Zinc (Zinc Sulphate / Zinc Gluconate / Zinc Oxide / Zinc Picolinate)',
    synonyms: ['Zinc Gluconate', 'Zinc Sulphate Monohydrate', 'Zinc Oxide', 'Zinc Bisglycinate'],
    schedule: 'Schedule I (Essential Nutrients - Minerals)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '17 mg Elemental Zinc',
    unit: 'mg',
    fssaiMaxLimit: '17 mg elemental per day',
    notes: 'ICMR RDA: 17 mg (Male)'
  },
  {
    category: 'Ingredient',
    name: 'Iron (Ferrous Fumarate / Ferrous Ascorbate / Ferric Ammonium Citrate)',
    synonyms: ['Ferrous Fumarate', 'Ferrous Ascorbate', 'Ferrous Sulphate', 'Sodium Feredetate'],
    schedule: 'Schedule I (Essential Nutrients - Minerals)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '19 mg (Male) / 29 mg (Female)',
    unit: 'mg',
    fssaiMaxLimit: '19 mg elemental per day',
    notes: 'Declare elemental Iron'
  },
  {
    category: 'Ingredient',
    name: 'Selenium (Sodium Selenite / L-Selenomethionine)',
    synonyms: ['Sodium Selenite', 'Selenomethionine', 'Selenium Yeast'],
    schedule: 'Schedule I (Essential Nutrients - Minerals)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '40 mcg',
    unit: 'mcg',
    fssaiMaxLimit: '40 mcg per day',
    notes: 'ICMR RDA: 40 mcg'
  },
  {
    category: 'Ingredient',
    name: 'Chromium (Chromium Picolinate / Chromium Chloride)',
    synonyms: ['Chromium Picolinate', 'Chromium Chloride', 'Chromium Polynicotinate'],
    schedule: 'Schedule I (Essential Nutrients - Minerals)',
    purityCriteria: 'As per IP / BP / USP',
    adultRdaICMR2020: '50 mcg',
    unit: 'mcg',
    fssaiMaxLimit: '50 mcg per day',
    notes: 'ICMR RDA: 50 mcg'
  },

  // --- SCHEDULE II: AMINO ACIDS & OTHER NUTRIENTS ---
  {
    category: 'Ingredient',
    name: 'L-Arginine',
    synonyms: ['Arginine', 'L-Arginine HCl'],
    schedule: 'Schedule II (Essential Amino Acids & Other Nutrients)',
    purityCriteria: 'Min 98.5% purity / Food Grade / USP',
    fssaiMaxLimit: 'Max 3000 mg per day',
    notes: 'Permitted amino acid in nutraceuticals'
  },
  {
    category: 'Ingredient',
    name: 'L-Carnitine (L-Carnitine L-Tartrate / Acetyl L-Carnitine)',
    synonyms: ['L-Carnitine Tartrate', 'Acetyl-L-Carnitine', 'L-Carnitine'],
    schedule: 'Schedule II (Essential Amino Acids & Other Nutrients)',
    purityCriteria: 'Min 98% purity / USP Grade',
    fssaiMaxLimit: 'Max 2000 mg per day',
    notes: 'Permitted nutraceutical nutrient'
  },
  {
    category: 'Ingredient',
    name: 'Coenzyme Q10 (Ubidecarenone / Ubiquinol)',
    synonyms: ['CoQ10', 'Ubidecarenone', 'Ubiquinol'],
    schedule: 'Schedule II (Nutrients & Amino Acids)',
    purityCriteria: 'Min 98% purity / USP Grade',
    fssaiMaxLimit: 'Max 100 mg per day',
    notes: 'FSSAI limit for Coenzyme Q10: 100 mg/day'
  },
  {
    category: 'Ingredient',
    name: 'Taurine',
    synonyms: ['2-Aminoethanesulfonic acid', 'Taurine'],
    schedule: 'Schedule II (Essential Amino Acids & Other Nutrients)',
    purityCriteria: 'Min 98.5% purity / USP',
    fssaiMaxLimit: 'Max 1000 mg per day',
    notes: 'Permitted in energy and health formulations'
  },
  {
    category: 'Ingredient',
    name: 'L-Glutamine',
    synonyms: ['Glutamine', 'L-Glutamic acid amide'],
    schedule: 'Schedule II (Essential Amino Acids)',
    purityCriteria: 'Min 98.5% purity / USP',
    fssaiMaxLimit: 'Max 5000 mg per day',
    notes: 'Amino acid permitted in health supplements'
  },
  {
    category: 'Ingredient',
    name: 'Glucosamine Sulphate / Glucosamine Hydrochloride',
    synonyms: ['Glucosamine HCl', 'Glucosamine Sulfate Potassium Chloride'],
    schedule: 'Schedule II (Other Nutrients / Health Ingredients)',
    purityCriteria: 'Min 98% purity / USP',
    fssaiMaxLimit: 'Max 1500 mg per day',
    notes: 'Commonly used for joint health'
  },

  // --- SCHEDULE III: BOTANICALS & PLANT EXTRACTS ---
  {
    category: 'Ingredient',
    name: 'Ashwagandha Extract (Withania somnifera)',
    synonyms: ['Withania somnifera', 'Ashwagandha root extract', 'KSM-66'],
    schedule: 'Schedule III (Plants & Botanical Ingredients)',
    purityCriteria: 'Min 2.5% to 5% Withanolides by HPLC / FSSAI limits',
    fssaiMaxLimit: 'Max 250 mg to 500 mg extract / day',
    notes: 'Must comply with botanical safety and heavy metal testing'
  },
  {
    category: 'Ingredient',
    name: 'Curcumin / Turmeric Extract (Curcuma longa)',
    synonyms: ['Turmeric extract', 'Curcuma longa', 'Curcuminoids 95%'],
    schedule: 'Schedule III (Plants & Botanical Ingredients)',
    purityCriteria: 'Min 95% Curcuminoids by HPLC / Food Grade',
    fssaiMaxLimit: 'Max 500 mg Curcuminoids per day',
    notes: 'Standardized turmeric extract permitted under Schedule III'
  },
  {
    category: 'Ingredient',
    name: 'Green Tea Extract (Camellia sinensis - epigallocatechin gallate EGCG)',
    synonyms: ['Camellia sinensis', 'Green tea extract 90%', 'EGCG'],
    schedule: 'Schedule III (Plants & Botanical Ingredients)',
    purityCriteria: 'Min 50% Polyphenols / Min 30% EGCG',
    fssaiMaxLimit: 'Max 300 mg EGCG per day',
    notes: 'Max caffeine content must be declared if present'
  },
  {
    category: 'Ingredient',
    name: 'Brahmi Extract (Bacopa monnieri)',
    synonyms: ['Bacopa monnieri', 'Brahmi extract', 'Bacosides 20%'],
    schedule: 'Schedule III (Plants & Botanical Ingredients)',
    purityCriteria: 'Standardized to min 20% Bacosides',
    fssaiMaxLimit: 'Max 300 mg extract per day',
    notes: 'Botanical permitted under Schedule III'
  },
  {
    category: 'Ingredient',
    name: 'Ginkgo Biloba Extract',
    synonyms: ['Ginkgo biloba leaf extract', 'Ginkgo flavone glycosides'],
    schedule: 'Schedule III (Plants & Botanical Ingredients)',
    purityCriteria: '24% Ginkgo flavone glycosides, 6% Terpene lactones',
    fssaiMaxLimit: 'Max 120 mg extract per day',
    notes: 'Standardized extract as per pharmacopoeia'
  },
  {
    category: 'Ingredient',
    name: 'Milk Thistle Extract (Silybum marianum / Silymarin)',
    synonyms: ['Silymarin', 'Silybum marianum extract'],
    schedule: 'Schedule III (Plants & Botanical Ingredients)',
    purityCriteria: 'Standardized to min 70-80% Silymarin',
    fssaiMaxLimit: 'Max 250 mg Silymarin per day',
    notes: 'Botanical for liver health formulations'
  },

  // --- SCHEDULE IV: NUTRACEUTICALS ---
  {
    category: 'Ingredient',
    name: 'Astaxanthin (Haematococcus pluvialis extract)',
    synonyms: ['Astaxanthin', 'Natural Astaxanthin oil'],
    schedule: 'Schedule IV (Nutraceuticals)',
    purityCriteria: 'Min 5% to 10% Astaxanthin / Food Grade',
    fssaiMaxLimit: 'Max 4 mg to 8 mg pure Astaxanthin per day',
    notes: 'FSSAI Schedule IV nutraceutical'
  },
  {
    category: 'Ingredient',
    name: 'Lycopene (Synthetic or Natural Tomato extract)',
    synonyms: ['Lycopene 10%', 'Tomato lycopene'],
    schedule: 'Schedule IV (Nutraceuticals)',
    purityCriteria: 'USP / FCC / Min 10% Lycopene powder',
    fssaiMaxLimit: 'Max 10 mg to 18 mg Lycopene per day',
    notes: 'Antioxidant nutraceutical'
  },
  {
    category: 'Ingredient',
    name: 'Lutein & Zeaxanthin (Marigold flower extract / Tagetes erecta)',
    synonyms: ['Lutein 10%', 'Zeaxanthin', 'Marigold extract'],
    schedule: 'Schedule IV (Nutraceuticals)',
    purityCriteria: 'Min 10% Lutein / USP Grade',
    fssaiMaxLimit: 'Max 10 mg Lutein + 2 mg Zeaxanthin per day',
    notes: 'Permitted eye health nutraceutical'
  },
  {
    category: 'Ingredient',
    name: 'Collagen Peptide / Hydrolyzed Collagen (Bovine / Marine / Avian)',
    synonyms: ['Hydrolyzed Collagen', 'Marine Collagen Peptides', 'Collagen hydrolysate'],
    schedule: 'Schedule IV (Nutraceuticals)',
    purityCriteria: 'Food Grade / Min 90% Protein content',
    fssaiMaxLimit: 'Max 5000 mg to 10000 mg per day',
    notes: 'Permitted nutraceutical protein hydrolysate'
  },
  {
    category: 'Ingredient',
    name: 'Alpha Lipoic Acid (ALA)',
    synonyms: ['Thioctic acid', 'Alpha-Lipoic Acid'],
    schedule: 'Schedule IV (Nutraceuticals)',
    purityCriteria: 'Min 99% purity / USP',
    fssaiMaxLimit: 'Max 100 mg to 200 mg per day',
    notes: 'Permitted Schedule IV ingredient'
  },

  // --- SCHEDULE V: PROBIOTICS & PREBIOTICS ---
  {
    category: 'Ingredient',
    name: 'Lactobacillus acidophilus',
    synonyms: ['L. acidophilus', 'Lactobacillus acidophilus strain'],
    schedule: 'Schedule V (Probiotics & Prebiotics)',
    purityCriteria: 'Min 1 x 10^9 CFU (1 Billion CFU) / day',
    fssaiMaxLimit: 'Minimum 10^8 to 10^9 CFU viable cells at end of shelf life',
    notes: 'Strain identity must be declared on product label'
  },
  {
    category: 'Ingredient',
    name: 'Bifidobacterium animalis subsp. lactis',
    synonyms: ['B. lactis', 'Bifidobacterium lactis'],
    schedule: 'Schedule V (Probiotics & Prebiotics)',
    purityCriteria: 'Min 1 x 10^9 CFU / day',
    fssaiMaxLimit: '10^8 - 10^10 CFU / day',
    notes: 'Permitted probiotic under Schedule V'
  },
  {
    category: 'Ingredient',
    name: 'Bacillus coagulans',
    synonyms: ['Lactobacillus sporogenes', 'B. coagulans'],
    schedule: 'Schedule V (Probiotics & Prebiotics)',
    purityCriteria: 'Min 1 x 10^9 CFU / day',
    fssaiMaxLimit: '10^8 - 10^10 CFU / day',
    notes: 'Spore-forming probiotic permitted under Schedule V'
  },
  {
    category: 'Ingredient',
    name: 'Fructooligosaccharides (FOS) / Inulin',
    synonyms: ['FOS', 'Chicory Inulin', 'Prebiotic Fiber'],
    schedule: 'Schedule V (Prebiotics)',
    purityCriteria: 'Food Grade / Min 90% Oligosaccharide content',
    fssaiMaxLimit: 'Max 5000 mg to 10000 mg / day',
    notes: 'Permitted prebiotic under Schedule V'
  },

  // --- SCHEDULE VI: ENZYMES ---
  {
    category: 'Ingredient',
    name: 'Digestive Enzymes Blend (Amylase, Protease, Lipase, Lactase)',
    synonyms: ['Amylase', 'Protease', 'Lipase', 'Lactase', 'Cellulase'],
    schedule: 'Schedule VI (Enzymes)',
    purityCriteria: 'FCC / Food Grade Enzyme Activity Unit (DU, HUT, FIP, ALU)',
    fssaiMaxLimit: 'Within therapeutic / digestion support limits',
    notes: 'Must declare enzyme activity units on specification'
  },
  {
    category: 'Ingredient',
    name: 'Bromelain (Ananas comosus fruit/stem enzyme)',
    synonyms: ['Pineapple enzyme', 'Bromelain 2400 GDU'],
    schedule: 'Schedule VI (Enzymes)',
    purityCriteria: 'Food Grade / Min 1200-2400 GDU/g',
    fssaiMaxLimit: 'Max 500 mg / day',
    notes: 'Permitted enzyme under Schedule VI'
  },

  // --- SCHEDULE VF: FOOD ADDITIVES (ADDITIVES LIST) ---
  {
    category: 'Additive',
    name: 'Microcrystalline Cellulose (MCC)',
    synonyms: ['MCC', 'Cellulose microcrystalline', 'Avicel'],
    schedule: 'Schedule VF (Food Additives for Health Supplements & Nutraceuticals)',
    insNo: 'INS 460(i)',
    permittedLevel: 'GMP (Good Manufacturing Practice)',
    notes: 'Bulking agent / Binder'
  },
  {
    category: 'Additive',
    name: 'Silicon Dioxide (Colloidal Anhydrous Silica)',
    synonyms: ['Colloidal Silicon Dioxide', 'Aerosil', 'Silica'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 551',
    permittedLevel: 'GMP / Max 10,000 mg/kg (1%)',
    notes: 'Anti-caking agent'
  },
  {
    category: 'Additive',
    name: 'Magnesium Stearate',
    synonyms: ['Magnesium salts of fatty acids', 'Mg Stearate'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 470(iii) / INS 470(i)',
    permittedLevel: 'GMP / Max 10,000 mg/kg',
    notes: 'Glidant / Lubricant'
  },
  {
    category: 'Additive',
    name: 'Hydroxypropyl Methyl Cellulose (HPMC / Hypromellose)',
    synonyms: ['HPMC', 'Hypromellose', 'Vegetarian Capsule Shell'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 464',
    permittedLevel: 'GMP',
    notes: 'Coating agent / Capsule shell matrix'
  },
  {
    category: 'Additive',
    name: 'Citric Acid',
    synonyms: ['Anhydrous Citric Acid', 'Monohydrate Citric Acid'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 330',
    permittedLevel: 'GMP',
    notes: 'Acidity regulator / Acidulant'
  },
  {
    category: 'Additive',
    name: 'Sodium Benzoate',
    synonyms: ['Benzoic acid sodium salt'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 211',
    permittedLevel: 'Max 1000 mg/kg in liquids / syrup',
    notes: 'Preservative'
  },
  {
    category: 'Additive',
    name: 'Potassium Sorbate',
    synonyms: ['Sorbic acid potassium salt'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 202',
    permittedLevel: 'Max 1000 mg/kg in syrups/liquids',
    notes: 'Preservative'
  },
  {
    category: 'Additive',
    name: 'Sucralose',
    synonyms: ['Trichlorogalactosucrose', 'Splenda'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 955',
    permittedLevel: 'Max 300 mg/kg (Solid) / 150 mg/kg (Liquid)',
    notes: 'Non-caloric Sweetener'
  },
  {
    category: 'Additive',
    name: 'Steviol Glycosides (Stevia Extract)',
    synonyms: ['Stevia', 'Rebaudioside A', 'Stevioside'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 960a / INS 960',
    permittedLevel: 'Max 200 mg/kg (Steviol equivalents)',
    notes: 'Natural Intense Sweetener'
  },
  {
    category: 'Additive',
    name: 'Povidone (PVP K-30 / Polyvinylpyrrolidone)',
    synonyms: ['PVP K30', 'Povidone'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 1201',
    permittedLevel: 'GMP / Max 30,000 mg/kg in tablets',
    notes: 'Binder / Disintegrant'
  },
  {
    category: 'Additive',
    name: 'Crosscarmellose Sodium',
    synonyms: ['Sodium CMC cross-linked', 'Ac-Di-Sol'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 468',
    permittedLevel: 'GMP / Max 30,000 mg/kg',
    notes: 'Superdisintegrant'
  },
  {
    category: 'Additive',
    name: 'Titanium Dioxide',
    synonyms: ['TiO2', 'Pigment White 6'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 171',
    permittedLevel: 'GMP (Subject to FSSAI color update)',
    notes: 'Opacifier / White colorant'
  },
  {
    category: 'Additive',
    name: 'Iron Oxides (Red / Yellow / Black)',
    synonyms: ['Synthetic Iron Oxide', 'Red Oxide of Iron'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 172(i) / INS 172(ii) / INS 172(iii)',
    permittedLevel: 'GMP / Max 100 mg/kg',
    notes: 'Colorant'
  },
  {
    category: 'Additive',
    name: 'Glycerol (Glycerin)',
    synonyms: ['Glycerine', 'Propanetriol'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 422',
    permittedLevel: 'GMP',
    notes: 'Humectant / Plasticizer in softgel / syrup'
  },
  {
    category: 'Additive',
    name: 'Lecithin (Soy Lecithin / Sunflower Lecithin)',
    synonyms: ['Soya Lecithin', 'Sunflower Lecithin'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 322(i)',
    permittedLevel: 'GMP',
    notes: 'Emulsifier'
  },
  {
    category: 'Additive',
    name: 'Xanthan Gum',
    synonyms: ['Corn sugar gum'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 415',
    permittedLevel: 'GMP',
    notes: 'Thickener / Stabilizer'
  },
  {
    category: 'Additive',
    name: 'Gum Arabic (Acacia Gum)',
    synonyms: ['Acacia', 'Gum Acacia'],
    schedule: 'Schedule VF (Food Additives)',
    insNo: 'INS 414',
    permittedLevel: 'GMP',
    notes: 'Stabilizer / Carrier'
  },
  {
    category: 'Additive',
    name: 'Purified Water',
    synonyms: ['DM Water', 'Water for Injections', 'Deionized Water'],
    schedule: 'Schedule VF (Vehicle / Solvent)',
    insNo: 'N/A (Vehicle)',
    permittedLevel: 'QS (Quantity Sufficient)',
    notes: 'Vehicle for liquid / syrup formats'
  }
];

export function findDatabaseEntry(nameOrSynonym: string): NutraDatabaseEntry | null {
  const cleanQuery = nameOrSynonym.toLowerCase().trim();
  if (!cleanQuery) return null;

  return FSSAI_NUTRA_DATABASE.find(entry => {
    if (entry.name.toLowerCase().includes(cleanQuery) || cleanQuery.includes(entry.name.toLowerCase())) {
      return true;
    }
    if (entry.synonyms && entry.synonyms.some(syn => syn.toLowerCase().includes(cleanQuery) || cleanQuery.includes(syn.toLowerCase()))) {
      return true;
    }
    return false;
  }) || null;
}
