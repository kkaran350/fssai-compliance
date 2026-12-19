import { CompanyLetterhead, ProductDetails } from '../types';

export interface PresetFormulation {
  name: string;
  description: string;
  company: CompanyLetterhead;
  product: ProductDetails;
  rawIngredientsText: string;
}

export const PRESET_FORMULATIONS: Record<string, PresetFormulation> = {
  multivitamin: {
    name: 'Multivitamin & Mineral Health Supplement Capsule',
    description: 'Schedule I essential vitamins and minerals for daily wellness',
    company: {
      companyName: 'Apex Health Sciences Pvt. Ltd.',
      address: 'Plot No. 42, GIDC Industrial Estate, Phase-II, Gandhinagar - 382016, Gujarat, India',
      phone: '+91 79 2321 4567',
      email: 'regulatory@apexhealth.co.in',
      website: 'www.apexhealth.co.in',
      fssaiLicenseNo: '10021021000889',
      gstin: '24AAACA9876C1Z3',
      logoDescription: 'Apex Health Crest - ISO 22000 Certified Plant',
    },
    product: {
      productName: 'NutraVital Daily Gold Multivitamin & Minerals Capsule',
      categoryNo: '13.6',
      targetGroup: 'Adults (Men & Women > 18 Years)',
      targetPhysiologicalCondition: 'General Health, Vitality & Daily Micronutrient Balance',
      productFormat: 'HPMC Vegetable Capsule',
      servingSize: '1 Capsule daily after meal',
    },
    rawIngredientsText: `Active Ingredients:
- Vitamin A (Retinyl Palmitate) - 1000 mcg RE
- Vitamin C (L-Ascorbic Acid) - 80 mg
- Vitamin D3 (Cholecalciferol) - 600 IU (15 mcg)
- Vitamin E (dl-alpha-Tocopheryl Acetate) - 10 mg
- Vitamin B1 (Thiamine Mononitrate) - 1.8 mg
- Vitamin B2 (Riboflavin) - 2.5 mg
- Vitamin B3 (Niacinamide) - 18 mg
- Vitamin B5 (Calcium D-Pantothenate) - 5 mg
- Vitamin B6 (Pyridoxine HCl) - 2.4 mg
- Vitamin B7 (Biotin) - 40 mcg
- Vitamin B9 (Folic Acid) - 300 mcg
- Vitamin B12 (Methylcobalamin) - 2.2 mcg
- Elemental Calcium (as Calcium Carbonate) - 250 mg
- Elemental Magnesium (as Magnesium Oxide) - 100 mg
- Elemental Zinc (as Zinc Gluconate) - 17 mg
- Elemental Iron (as Ferrous Ascorbate) - 19 mg
- Elemental Selenium (as Sodium Selenite) - 40 mcg

Food Additives & Excipients:
- Microcrystalline Cellulose (MCC)
- Colloidal Silicon Dioxide
- Magnesium Stearate
- Hydroxypropyl Methylcellulose (HPMC Vegetable Capsule Shell)
- Titanium Dioxide`,
  },

  joint: {
    name: 'Joint Support Glucosamine & Boswellia Tablet',
    description: 'Nutraceutical and botanical formulation for bone & joint strength',
    company: {
      companyName: 'BioFlex Nutra Care Pvt. Ltd.',
      address: 'Building 7, Biotech Park, Electronics City Phase-1, Bengaluru - 560100, Karnataka',
      phone: '+91 80 4123 9900',
      email: 'qa@bioflexnutra.com',
      website: 'www.bioflexnutra.com',
      fssaiLicenseNo: '10019043000552',
      gstin: '29AABCB5544R1ZM',
      logoDescription: 'BioFlex Leaf Logo',
    },
    product: {
      productName: 'JointFlex Max Glucosamine & Boswellia Film-Coated Tablet',
      categoryNo: '13.6',
      targetGroup: 'Adults & Elderly (> 40 Years)',
      targetPhysiologicalCondition: 'Bone, Joint Mobility & Cartilage Strength Support',
      productFormat: 'Film-Coated Tablet',
      servingSize: '1 Tablet twice daily',
    },
    rawIngredientsText: `Active Ingredients:
- Glucosamine Hydrochloride - 750 mg
- Chondroitin Sulphate Sodium - 200 mg
- Boswellia Serrata Extract (Min 65% Boswellic Acid) - 200 mg
- Curcuminoids 95% (Curcuma longa extract) - 100 mg
- Methylsulfonylmethane (MSM) - 250 mg
- Vitamin C (L-Ascorbic Acid) - 40 mg

Food Additives & Excipients:
- Microcrystalline Cellulose (MCC)
- Polyvinylpyrrolidone (PVP K-30)
- Croscarmellose Sodium
- Magnesium Stearate
- Colloidal Silicon Dioxide
- Hydroxypropyl Methyl Cellulose (HPMC)
- Titanium Dioxide
- Iron Oxide Yellow`,
  },

  ashwagandha: {
    name: 'Immunity Ashwagandha & Zinc Effervescent Tablet',
    description: 'Botanical extract + micronutrient effervescent health drink',
    company: {
      companyName: 'Zenith Lifesciences LLP',
      address: 'Plot 105, Sector 8, IMT Manesar, Gurugram - 122050, Haryana',
      phone: '+91 124 4567 890',
      email: 'compliance@zenithlife.in',
      fssaiLicenseNo: '10022064000311',
      logoDescription: 'Zenith Shield Logo',
    },
    product: {
      productName: 'Zenith Immunity Charge Effervescent Tablet (Orange Flavor)',
      categoryNo: '13.6',
      targetGroup: 'Adults (Men & Women)',
      targetPhysiologicalCondition: 'Immunity & Anti-Stress Support',
      productFormat: 'Effervescent Tablet',
      servingSize: '1 Tablet dissolved in 200 ml water daily',
    },
    rawIngredientsText: `Active Ingredients:
- Ashwagandha Extract (Withania somnifera 5% Withanolides) - 250 mg
- Vitamin C (L-Ascorbic Acid) - 80 mg
- Elemental Zinc (as Zinc Sulphate Monohydrate) - 17 mg
- Vitamin D3 (Cholecalciferol) - 600 IU (15 mcg)

Food Additives & Excipients:
- Citric Acid Anhydrous
- Sodium Bicarbonate
- D-Mannitol
- Sucralose
- Steviol Glycosides (Stevia Extract)
- Sunset Yellow FCF
- Natural Orange Flavor`,
  },

  probiotic: {
    name: 'Probiotic & Prebiotic Gut Health Sachet',
    description: 'Schedule V probiotic strains and chicory inulin prebiotic powder',
    company: {
      companyName: 'Microflora Health Systems Pvt. Ltd.',
      address: 'Plot 88, Pharma Zone, MIDC Tarapur, Palghar - 401506, Maharashtra',
      phone: '+91 22 6789 1234',
      email: 'regulatory@microflora.co.in',
      fssaiLicenseNo: '10018022000441',
      logoDescription: 'Microflora Globe Crest',
    },
    product: {
      productName: 'FloraGut Daily Probiotic 5 Billion CFU Powder Sachet',
      categoryNo: '13.6',
      targetGroup: 'Adults & Children above 5 years',
      targetPhysiologicalCondition: 'Digestive & Gut Microbiome Balance',
      productFormat: 'Powder Sachet (1.5g)',
      servingSize: '1 Sachet daily directly or mixed with water',
    },
    rawIngredientsText: `Active Ingredients:
- Lactobacillus acidophilus (Strain LA-02) - 2.5 Billion CFU (2.5 x 10^9 CFU)
- Bifidobacterium animalis subsp. lactis (Strain BL-04) - 2.5 Billion CFU (2.5 x 10^9 CFU)
- Fructooligosaccharides (FOS / Chicory Inulin) - 500 mg

Food Additives & Excipients:
- Maltodextrin
- Colloidal Silicon Dioxide
- Natural Vanilla Flavor`,
  },
};
