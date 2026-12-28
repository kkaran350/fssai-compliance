import { describe, expect, it } from 'vitest';
import { evaluateFormulation, parseFormulation } from '../index';
import type { ProductContext } from '../types';

// Rules of the FSS (Nutra) Regulations, 2022 found by reading the text from start to finish.
// docs/regulation-coverage.md lists every rule and where it is checked.
const run = (lines: string | string[], o: Partial<ProductContext> = {}) =>
  evaluateFormulation(parseFormulation(`Active Ingredients:\n${[lines].flat().map((l) => `- ${l}`).join('\n')}`), {
    productName: 'Test product', categoryNo: '13.6', targetGroup: 'Adults (18+ years)', productFormat: 'Powder', servingSize: '10 g', servingsPerDay: 1, ...o,
  });
const ing = (line: string, o: Partial<ProductContext> = {}) => run(line, o).ingredients[0];
const rule = (a: { checks: { rule: string; status: string }[] }, r: string) => a.checks.find((c) => c.rule === r && c.status !== 'pass')?.status;
const prod = (lines: string | string[], r: string, o: Partial<ProductContext> = {}) => run(lines, o).productChecks.find((c) => c.rule === r)?.status;
const VIT_C = 'Vitamin C (L-Ascorbic Acid): 60 mg';

describe('reg. 2: scope', () => {
  it('fails products for children under 2 (Food for Infant Nutrition Regulations apply)', () => {
    expect(prod(VIT_C, 'infant', { targetGroup: 'Infants (0–12 months)' })).toBe('fail');
    expect(prod(VIT_C, 'infant', { targetGroup: 'Children (1–3 years)' })).toBe('fail');
    expect(prod(VIT_C, 'infant', { targetGroup: 'Children (2–5 years)' })).toBeUndefined();
    expect(prod(VIT_C, 'infant', { targetGroup: 'Lactating women (0–6 months)' })).toBeUndefined();
  });
  it('fails hormones and steroids, but not melatonin, which Schedule III lists', () => {
    expect(rule(ing('DHEA: 25 mg'), 'prohibited')).toBe('fail');
    expect(rule(ing('Testosterone: 10 mg'), 'prohibited')).toBe('fail');
    expect(rule(ing('Melatonin: 3 mg'), 'prohibited')).toBeUndefined();
    expect(rule(ing('Plant Sterols: 500 mg'), 'prohibited')).toBeUndefined();
  });
  it('names the concern for poisonous plants and narcotics, but not for a listed seed', () => {
    for (const x of ['Cannabis sativa Leaf Extract: 50 mg', 'Datura metel seed: 50 mg', 'Strychnos nux-vomica: 50 mg', 'Papaver somniferum capsule: 50 mg']) expect(rule(ing(x), 'prohibited')).toBe('review');
    expect(rule(ing('Khas-Khas (Papaver somniferum) seed powder: 3 g'), 'prohibited')).toBeUndefined();
  });
});

describe('reg. 5: general requirements', () => {
  it('5(1)(c): nano and modified-release ingredients need prior approval', () => {
    expect(rule(ing('Nano Astaxanthin: 4 mg'), 'delivery')).toBe('review');
    expect(rule(ing('Liposomal Vitamin C (L-Ascorbic Acid): 60 mg'), 'delivery')).toBe('review');
    expect(prod(VIT_C, 'delivery', { productFormat: 'Sustained release tablet' })).toBe('review');
    expect(rule(ing(VIT_C), 'delivery')).toBeUndefined();
  });
  it('5(2)(a): the extract must come from the plant part the Schedule lists', () => {
    expect(rule(ing('Ashwagandha Leaf Extract (Withania somnifera): 600 mg'), 'prohibited')).toBe('fail'); // advisory of 16.04.2026
    expect(rule(ing('Giloy Leaf Extract (Tinospora cordifolia): 600 mg'), 'plant-part')).toBe('review');
    expect(rule(ing('Ashwagandha Root Extract (Withania somnifera): 600 mg'), 'plant-part')).toBeUndefined();
    expect(rule(ing('Tulsi Leaf Powder (Ocimum sanctum): 2 g'), 'plant-part')).toBeUndefined();
  });
  it('5(6): a single purified chemical entity needs prior approval', () => {
    expect(prod('Astaxanthin: 4 mg', 'single-entity')).toBe('review');
    expect(prod(['Astaxanthin: 4 mg', VIT_C], 'single-entity')).toBeUndefined();
    expect(prod(VIT_C, 'single-entity')).toBeUndefined();
    expect(prod('Ginkgo biloba extract: 120 mg', 'single-entity')).toBeUndefined();
  });
  it('5(11), Table C: overages above the listed maximum need justification', () => {
    expect(rule(ing('Vitamin C (L-Ascorbic Acid): 60 mg (50% overage)'), 'overage')).toBe('review');
    expect(rule(ing('Vitamin C (L-Ascorbic Acid): 60 mg (20% overage)'), 'overage')).toBeUndefined();
    expect(rule(ing('Elemental Zinc (as Zinc Gluconate): 8 mg (15% overage)'), 'overage')).toBe('review');
  });
  // Every row of Table C, just above and at its maximum.
  it.each([
    ['Vitamin A (as Retinyl Palmitate): 600 mcg', 30], ['Vitamin C (L-Ascorbic Acid): 60 mg', 20], ['Vitamin D3 (Cholecalciferol): 400 IU', 30],
    ['Vitamin E (d-alpha-Tocopherol): 5 mg', 10], ['Vitamin B1 (Thiamine Hydrochloride): 1 mg', 25], ['Vitamin B2 (Riboflavin): 1 mg', 25],
    ['Vitamin B3 (Nicotinamide): 10 mg', 10], ['Vitamin B6 (Pyridoxine Hydrochloride): 1 mg', 25], ['Vitamin B12 (Cyanocobalamin): 1 mcg', 25],
    ['Folic Acid: 100 mcg', 25], ['Vitamin B5 (Calcium D-Pantothenate): 4 mg', 10], ['Vitamin K1 (Phylloquinone): 30 mcg', 30],
    ['Elemental Calcium (as Calcium Carbonate): 300 mg', 10], ['Iodine (as Potassium Iodide): 100 mcg', 20],
  ])('Table C: %s may carry up to %i%%', (line, max) => {
    expect(rule(ing(`${line} (${max}% overage)`), 'overage')).toBeUndefined();
    expect(rule(ing(`${line} (${max + 1}% overage)`), 'overage')).toBe('review');
  });
});

describe('Schedule notes', () => {
  it('Schedule I lists L-amino acids only', () => {
    expect(rule(ing('D-Leucine: 1 g'), 'isomer')).toBe('review');
    expect(rule(ing('DL-Methionine: 200 mg'), 'isomer')).toBe('review');
    expect(rule(ing('L-Leucine: 1 g'), 'isomer')).toBeUndefined();
    expect(rule(ing('Vitamin B5 (Calcium D-Pantothenate): 4 mg'), 'isomer')).toBeUndefined();
  });
  it('Schedule II Note 1: plain herb powders alone are not permitted', () => {
    const herbs = ['Ashwagandha Root Powder (Withania somnifera): 4 g', 'Amla Fruit Powder (Emblica officinalis): 4 g'];
    expect(prod(herbs, 'plain-herbs')).toBe('review');
    expect(prod([...herbs, VIT_C], 'plain-herbs')).toBeUndefined();
    expect(prod('Ashwagandha Root Extract (Withania somnifera): 600 mg', 'plain-herbs')).toBeUndefined();
  });
  it('Schedule III Note 2: synthetic ingredients need prior approval', () => {
    expect(rule(ing('Synthetic Astaxanthin: 4 mg'), 'source')).toBe('review');
    expect(rule(ing('Astaxanthin: 4 mg'), 'source')).toBeUndefined();
  });
  it('Schedule III Part A: checks a stated strength against the purity criteria', () => {
    expect(ing('American Ginseng Extract (10% ginsenosides): 200 mg').match?.entry.id).toBe('III-A:1');
    expect(ing('American Ginseng Extract (10% ginsenosides): 200 mg').status).toBe('pass');
    expect(rule(ing('American Ginseng Extract (5% ginsenosides): 200 mg'), 'purity')).toBe('review');
    expect(rule(ing('Panax Ginseng Extract (20% ginsenosides): 200 mg'), 'purity')).toBe('review');
    expect(rule(ing('Ginkgo biloba extract (24% flavone glycosides, 6% terpene lactones): 120 mg'), 'purity')).toBeUndefined();
    expect(rule(ing('Ginkgo biloba extract: 120 mg'), 'purity')).toBe('review'); // strength not stated
    expect(rule(ing('Ginkgo biloba extract (10% flavone glycosides): 120 mg'), 'purity')).toBe('review');
  });
});

describe('reg. 6: category rules', () => {
  it('6(1)(b): a health supplement may use Schedule III only for enzymes and proteins (order of 10.05.2022)', () => {
    expect(prod(['Astaxanthin: 4 mg', VIT_C], 'product-category', { productName: 'Eye Health Supplement' })).toBe('review');
    expect(prod(['Astaxanthin: 4 mg', VIT_C], 'product-category')).toBe('pass');
    expect(prod(['Whey Protein Concentrate: 8 g', VIT_C], 'product-category', { productName: 'Whey Health Supplement' })).toBeUndefined();
    expect(prod(['Papain: 50 mg', VIT_C], 'product-category', { productName: 'Digestive Health Supplement' })).toBeUndefined();
  });
  it('6(3)(a): foods for sportspersons and special conditions belong in 13.5', () => {
    expect(prod('Creatine monohydrate: 3 g', 'fsdu-scope', { targetGroup: 'Sportspersons (18+ years)' })).toBe('review');
    expect(prod(VIT_C, 'fsdu-scope', { targetGroup: 'Diabetic adults (18+ years)' })).toBe('review');
    expect(prod(VIT_C, 'fsdu-scope', { targetGroup: 'Pregnant Women' })).toBe('review');
    expect(prod(VIT_C, 'fsdu-scope')).toBeUndefined();
    expect(prod(VIT_C, 'fsdu-scope', { targetGroup: 'Pregnant Women', categoryNo: '13.5' })).toBeUndefined();
  });
  it('6(3.1.2)(c): foods for sportspersons need a WADA check', () => {
    expect(prod('Creatine monohydrate: 3 g', 'wada', { targetGroup: 'Sportspersons (18+ years)', categoryNo: '13.5' })).toBe('review');
    expect(prod(VIT_C, 'wada')).toBeUndefined();
  });
  it('6(3.1.1): a meal replacement has composition limits the recipe cannot show', () => {
    expect(prod('Whey protein isolate: 20 g', 'composition', { productName: 'Slim Meal Replacement', categoryNo: '13.5' })).toBe('review');
  });
  it('6(5)(c): prebiotics total at most 40 g a day for adults', () => {
    expect(prod('Inulin: 45 g', 'prebiotic-total')).toBe('fail');
    expect(prod(['Inulin: 25 g', 'Fructo-oligosaccharides: 25 g'], 'prebiotic-total')).toBe('fail');
    expect(prod('Inulin: 25 g', 'prebiotic-total', { servingsPerDay: 2 })).toBe('fail');
    expect(prod('Inulin: 40 g', 'prebiotic-total')).toBeUndefined();
  });
  it('6(5)(c): probiotics total at least 10^8 CFU a day', () => {
    expect(prod('Lactobacillus acidophilus: 10 million CFU', 'probiotic-total')).toBe('review');
    expect(prod(['Lactobacillus acidophilus: 60 million CFU', 'Bacillus coagulans: 60 million CFU'], 'probiotic-total')).toBeUndefined();
    expect(prod('Bacillus coagulans: 1 billion CFU', 'probiotic-total')).toBeUndefined();
  });
});
