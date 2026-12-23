/**
 * Plain-language explanations of the regulatory words the app uses, for people new to FSSAI compliance.
 * Shown next to the words (Term component) and listed on the Start page.
 */
export interface GlossaryEntry {
  term: string;
  text: string;
}

export const GLOSSARY = {
  soi: {
    term: 'Statement of Ingredients (SOI)',
    text: 'A document listing every ingredient and additive in a product, how much of each is used, and which part of the FSSAI regulations allows it. FSSAI asks for it when you apply for a food licence or add a product to one.',
  },
  fssai: {
    term: 'FSSAI',
    text: 'The Food Safety and Standards Authority of India, which licenses food businesses and sets the rules on what food may contain.',
  },
  category: {
    term: 'Food category',
    text: 'The group your product belongs to in FSSAI\'s list of foods, written as a number (for example 13.6 for health supplements and nutraceuticals, 7.2.1 for biscuits). It decides which additives are allowed and in what amounts. Type a word like "biscuit" or "capsule" to find the number.',
  },
  nutra: {
    term: 'Nutraceutical / health supplement',
    text: 'Products such as vitamin, mineral, protein or herbal supplements, taken for a health benefit. They follow their own FSSAI rules (the 2022 Nutraceutical Regulations), which list the ingredients they may contain.',
  },
  standard: {
    term: 'Product standard',
    text: 'Some everyday foods (biscuits, ketchup, spices, juices and many more) have a legal recipe standard in Chapter 2 of FSSAI\'s food product rules: minimum or maximum moisture, ash, fat, and which additives are banned. Choose one if your product is such a food; skip it for supplements.',
  },
  schedule: {
    term: 'Schedule',
    text: 'A list in the Nutraceutical Regulations of the ingredients allowed, such as Schedule I (vitamins, minerals, amino acids) or Schedule IV (plants and herbs). Each ingredient in an SOI is cited by its schedule and serial number.',
  },
  citation: {
    term: 'Citation',
    text: 'Where in the regulations an ingredient or additive is allowed, for example "Schedule I, Part A, S. No. 7". FSSAI checks that the citation matches the ingredient.',
  },
  ins: {
    term: 'INS number',
    text: 'The international code number of a food additive, for example INS 330 for citric acid. Each additive in an SOI must have the right one.',
  },
  additive: {
    term: 'Additive',
    text: 'A substance added for a technical purpose rather than nutrition: colours, preservatives, sweeteners, thickeners, anti-caking agents and so on. Only listed additives are allowed, often with a maximum amount.',
  },
  rda: {
    term: '% RDA',
    text: 'How much of the daily need for a vitamin or mineral one day\'s servings provide, compared with the Recommended Dietary Allowance set by ICMR-NIN for Indians. Supplements must stay within the limits the regulations set.',
  },
  limit: {
    term: 'Limit',
    text: 'The most (or least) of an ingredient or additive the regulations allow, such as "max 300 mg/kg" or "up to 100% of RDA per day".',
  },
  gmp: {
    term: 'GMP',
    text: '"Good Manufacturing Practice": the additive may be used in the smallest amount needed to do its job, with no fixed number.',
  },
  serving: {
    term: 'Serving size',
    text: 'How much makes one serving, as on the label: "1 capsule", "2 tablets", "30 g", "1 sachet (10 g)". Amounts in the recipe are per serving, and daily limits are worked out from it.',
  },
  target: {
    term: 'Target group',
    text: 'Who the product is for, such as adults, men, women, pregnant women or children. Some limits depend on it.',
  },
  condition: {
    term: 'Physiological condition',
    text: 'The health need the product is meant for, such as "general health" or "bone health". Write "none" or "general health" if there is no specific one.',
  },
  format: {
    term: 'Product format',
    text: 'The physical form: capsule, tablet, powder, syrup, gummy, liquid and so on. Some additives are only allowed in some formats.',
  },
  review: {
    term: 'Needs checking',
    text: 'The rules alone cannot decide this line, for example because a limit depends on information the SOI does not give. A person should look at it before filing.',
  },
} satisfies Record<string, GlossaryEntry>;

export type GlossaryKey = keyof typeof GLOSSARY;
