import { describe, expect, it } from 'vitest';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';
import { matchItem } from '../matcher';
import { ProductContext } from '../types';

const adultMen: ProductContext = {
  productName: 'Test',
  categoryNo: '13.6',
  targetGroup: 'Adult Males (> 18 Years)',
  productFormat: 'Capsule',
  servingSize: '1 capsule daily',
  servingsPerDay: 1,
};

function run(text: string, product: Partial<ProductContext> = {}) {
  return evaluateFormulation(parseFormulation(text), { ...adultMen, ...product });
}

function one(text: string, product: Partial<ProductContext> = {}) {
  return run(`Active Ingredients:\n- ${text}`, product).ingredients[0];
}

describe('matching', () => {
  const item = (line: string) => parseFormulation(`- ${line}`)[0];

  it('never treats a different chemical form as the same (methylcobalamin is not cyanocobalamin)', () => {
    const r = matchItem(item('Vitamin B12 (Methylcobalamin) - 2.2 mcg'));
    expect(r.best?.entry.form ?? null).not.toBe('Cyanocobalamin');
    expect(r.nutrientOnly?.nutrient).toBe('Vitamin B12');
  });

  it('takes the form from "(as ...)"', () => {
    expect(matchItem(item('Elemental Zinc (as Zinc Gluconate) - 17 mg')).best?.entry.id).toBe('I:144');
    const iron = matchItem(item('Elemental Iron (as Ferrous Ascorbate) - 19 mg'));
    expect(iron.best?.entry.nutrient === 'Iron').toBe(false);
    expect(iron.nutrientOnly?.nutrient).toBe('Iron');
  });

  it('uses synonyms and normalisation', () => {
    expect(matchItem(item('Vitamin B3 (Niacinamide) - 14 mg')).best?.entry.id).toBe('I:40');
    expect(matchItem(item('Methylsulfonylmethane (MSM) - 1000 mg')).best?.entry.id).toBe('III-A:26');
    expect(matchItem(item('Glucosamine HCl - 1500 mg')).best?.entry.id).toBe('III-A:18');
  });

  it('prefers the main name over bracketed text', () => {
    expect(matchItem(item('Curcuminoids 95% (Curcuma longa extract) - 100 mg')).best?.entry.id).toBe('III-B:59');
  });

  it('respects probiotic subspecies', () => {
    expect(matchItem(item('Bifidobacterium animalis subsp. lactis - 1 Billion CFU')).best?.entry.id).toBe('IV-Probiotics:19');
  });

  it('ignores invisible characters pasted from other apps', () => {
    const [x] = parseFormulation('\u200BElemental Copper (as Cupric Oxide) - 1 mg');
    expect(x.name).toBe('Elemental Copper (as Cupric Oxide)');
  });

  it('reads synonyms listed inside nested brackets', () => {
    // "Copper oxide (copper (II) oxide, cupric oxide, black copper oxide)", Schedule I, Part B, S. No. 4 (vi)
    expect(matchItem(item('Elemental Copper (as Cupric Oxide) - 1 mg')).best?.entry.id).toBe('I:75');
    // "Omega-3 fatty acids (docosahexaenoic acid - eicosapentaenoic acid - alpha - linolenic acid)"
    expect(matchItem(item('Eicosapentaenoic Acid (EPA) - 360 mg')).best?.entry.id).toBe('III-B:129');
    expect(matchItem(item('Docosahexaenoic Acid (DHA) - 240 mg')).best?.entry.id).toBe('III-B:129');
  });

  it('tolerates spelling variants of botanical names', () => {
    expect(matchItem(item('Ashwaganda root extract - 600 mg')).best?.entry.id).toBe('II:432');
  });
});

describe('Schedule I forms not in the list', () => {
  it('points to Note 1 (written notification) instead of failing outright', () => {
    const boron = one('Elemental Boron (as Boron Glycinate) - 1.5 mg');
    const c = boron.checks.find((x) => x.rule === 'permitted-list')!;
    expect(c.status).toBe('review');
    expect(c.message).toMatch(/Note 1/);
    expect(c.message).toMatch(/Boron proteonate/);
  });
});

describe('probiotic names', () => {
  it('knows the pre-2020 Lactobacillus names of renamed species', () => {
    const item = (line: string) => parseFormulation(`- ${line}`)[0];
    expect(matchItem(item('Lactobacillus rhamnosus - 2 billion CFU')).best?.entry.id).toBe('IV-Probiotics:4');
    expect(matchItem(item('Lactobacillus plantarum - 1 billion CFU')).best?.entry.id).toBe('IV-Probiotics:2');
    expect(matchItem(item('Lactobacillus sporogenes - 1 billion CFU')).best?.entry.id).toBe('IV-Probiotics:10');
    expect(matchItem(item('Lactobacillus acidophilus - 5 billion CFU')).best?.entry.id).toBe('IV-Probiotics:1');
  });
});

describe('named but unlisted mineral forms', () => {
  it('treats "Zinc Carnosine" as a named form (Note 1), not a missing one', () => {
    const z = one('Zinc Carnosine - 75 mg');
    const c = z.checks.find((x) => x.rule === 'permitted-list')!;
    expect(c.status).toBe('review');
    expect(c.message).toMatch(/Note 1/);
    const plain = one('Zinc - 10 mg').checks.find((x) => x.rule === 'permitted-list')!;
    expect(plain.message).toMatch(/State which form/);
  });
});

describe('ambiguous matches', () => {
  it('asks a person when two entries match equally', () => {
    const a = one('Lutein - 10 mg');
    expect(a.checks.some((c) => c.rule === 'ambiguous-match' && c.status === 'review')).toBe(true);
    expect(a.status).not.toBe('pass');
  });
  it('takes vitamin D3 as the animal source, and says what to do for lichen', () => {
    const a = one('Vitamin D3 (Cholecalciferol) - 400 IU');
    expect(a.checks.some((c) => c.rule === 'ambiguous-match' && c.status === 'pass' && /lichen/.test(c.message))).toBe(true);
  });
});

describe('range checks', () => {
  it('flags an extract below the Schedule II minimum', () => {
    const a = one('Ashwagandha Extract (Withania somnifera 5% Withanolides) - 250 mg');
    expect(a.match?.entry.id).toBe('II:432');
    const range = a.checks.find((c) => c.rule === 'range')!;
    expect(range.status).toBe('review');
    expect(range.message).toMatch(/below the permitted minimum: 0\.5–1 g \(extract/);
  });

  it('fails above the maximum', () => {
    const a = one('Melatonin - 20 mg');
    expect(a.status).toBe('fail');
    expect(a.checks.find((c) => c.rule === 'range')!.message).toMatch(/above the permitted maximum: 2–10 mg/);
  });

  it('multiplies by servings per day', () => {
    const a = one('Glucosamine Hydrochloride - 750 mg', { servingsPerDay: 2 });
    const range = a.checks.find((c) => c.rule === 'range')!;
    expect(range.status).toBe('pass');
    expect(range.message).toMatch(/^1500 mg\/day is within 1500–3000 mg/);
    expect(a.declaredQuantity).toBe('750 mg per serving; 2 servings/day');
  });

  it('asks for the form when a botanical has several ranges', () => {
    const a = one('Ashwagandha (Withania somnifera) - 500 mg');
    expect(a.checks.find((c) => c.rule === 'range')!.message).toMatch(/State the form used/);
  });

  it('sends hand-written limits to a person', () => {
    const a = one('Caffeine - 100 mg');
    expect(a.checks.some((c) => c.rule === 'range' && c.status === 'review' && /checked manually/.test(c.message))).toBe(true);
  });
});

describe('%RDA', () => {
  it('converts compound weight to elemental zinc', () => {
    const a = one('Zinc Sulphate Monohydrate - 47 mg');
    expect(a.match?.entry.id).toBe('I:148');
    expect(a.dailyNutrient?.value).toBeCloseTo(17.12, 1);
    expect(a.declaredQuantity).toMatch(/^47 mg \(equivalent to 17\.12 mg Zinc\) \(101% RDA\)$/);
  });

  it('converts IU of vitamin D and computes %RDA', () => {
    const a = one('Vitamin D3 (Cholecalciferol) - 400 IU');
    expect(a.dailyNutrient?.value).toBeCloseTo(10);
    expect(Math.round(a.rdaPercent[0].percent)).toBe(67);
  });

  it('fails above 100% RDA', () => {
    const a = one('Vitamin C (L-Ascorbic Acid) - 200 mg');
    expect(a.status).toBe('fail');
  });

  it('passes within the RDA range, including adequate-intake nutrients', () => {
    const verified = one('Vitamin C (L-Ascorbic Acid) - 40 mg');
    expect(verified.checks.find((c) => c.rule === 'rda-range')!.status).toBe('pass');
    expect(verified.status).toBe('pass');
    const selenium = one('Elemental Selenium (as Sodium Selenite) - 20 mcg'); // Table A5: 40 mcg
    expect(selenium.checks.find((c) => c.rule === 'rda-range')!.status).toBe('pass');
    const biotin = one('Biotin - 20 mcg'); // Table 12.9.1: 25 mcg
    expect(Math.round(biotin.rdaPercent[0].percent)).toBe(80);
    expect(biotin.checks.find((c) => c.rule === 'rda-range')!.status).toBe('pass');
  });

  it('uses the ICMR-NIN group for pregnancy, children and the elderly', () => {
    const folate = one('Folic Acid - 400 mcg', { targetGroup: 'Pregnant women' });
    expect(folate.rdaPercent.map((r) => [r.group, Math.round(r.percent)])).toEqual([['Pregnant woman', 70]]);
    const iron = one('Elemental Iron (as Ferrous Fumarate) - 10 mg', { targetGroup: 'Children (4-9 years)' });
    expect(iron.rdaPercent.map((r) => Math.round(r.percent))).toEqual([91, 67]);
    const d = one('Vitamin D3 (Cholecalciferol) - 400 IU', { targetGroup: 'Elderly (60+ years)' });
    expect(d.rdaPercent.map((r) => Math.round(r.percent))).toEqual([50, 50]); // 800 IU for >=60
  });

  it('sends nutrients without a value for the group to review', () => {
    const se = one('Elemental Selenium (as Sodium Selenite) - 20 mcg', { targetGroup: 'Children (4-9 years)' });
    expect(se.checks.find((c) => c.rule === 'rda-group')?.message).toMatch(/no Selenium value for child 4–6 y, child 7–9 y/);
    expect(se.status).toBe('review');
    const kids = one('Vitamin C (L-Ascorbic Acid) - 20 mg', { targetGroup: 'Children' });
    expect(kids.rdaPercent).toEqual([]);
    expect(kids.checks.find((c) => c.rule === 'rda-group')?.message).toMatch(/state the age range/);
  });

  it('adds up the same nutrient from several sources', () => {
    const r = run(`Active Ingredients:
- Elemental Zinc (as Zinc Gluconate) - 10 mg
- Elemental Zinc (as Zinc Oxide) - 10 mg`);
    expect(r.productChecks.some((c) => c.rule === 'nutrient-total' && c.status === 'fail')).toBe(true);
    expect(r.ingredients.every((i) => i.status === 'fail')).toBe(true);
  });

  it('checks every adult group for mixed targets', () => {
    const a = one('Elemental Iron (as Ferrous Fumarate) - 25 mg', { targetGroup: 'Adults (Men & Women)' });
    expect(a.rdaPercent.map((r) => Math.round(r.percent))).toEqual([132, 86]);
    expect(a.status).toBe('fail');
  });
});

describe('conditions and target group', () => {
  it('fails a pregnancy restriction for a pregnancy product', () => {
    const a = one('Methyl sulfonyl methane - 1500 mg', { targetGroup: 'Pregnant & Lactating Women' });
    expect(a.checks.some((c) => c.rule === 'condition' && c.status === 'fail')).toBe(true);
  });
});

describe('report', () => {
  it('computes the score from check results only', () => {
    const r = run(`Active Ingredients:
- Glucosamine Hydrochloride - 1500 mg
- Melatonin - 20 mg`);
    expect(r.summary).toMatchObject({ pass: 1, fail: 1, review: 0, score: 50, overall: 'fail' });
  });

  it('checks additives against the FSSAI list for the product format', () => {
    const r = run(`Active Ingredients:
- Glucosamine Hydrochloride - 1500 mg
Excipients:
- Magnesium Stearate`);
    // Capsule (adultMen default) -> tablet/capsule/syrup list, S.No. 41, 2%; no quantity, so review.
    expect(r.additives[0].listing?.row.sNo).toBe(41);
    expect(r.additives[0].insNo).toBe('470(iii)');
    expect(r.additives[0].status).toBe('review');
  });
});

describe('real SOI cases', () => {
  const powder = { productFormat: 'Powder', servingSize: '10 g' };

  it('reads wheat dextrin as resistant dextrin, not wheat bran', () => {
    expect(one('Wheat Dextrin Fiber - 8.5 g', powder).match?.entry.id).toBe('IV-Prebiotics:16');
  });

  it('reads a 99% caffeine as caffeine, not the coffee plant', () => {
    const a = one('Coffee Arabica (Natural Caffeine 99%) - 150 mg', powder);
    expect(a.match?.entry.id).toBe('III-A:6');
    // A low-purity marker does not override the plant.
    expect(one('Green Coffee Bean Extract (Chlorogenic acids 45%) - 200 mg', powder).match?.entry.id).not.toBe('III-A:6');
  });

  it('does not read sodium hyaluronate as a sodium source', () => {
    const a = one('Sodium Hyaluronate - 30 mg');
    expect(a.match?.entry.id).toBe('III-B:91');
    expect(a.status).toBe('pass');
  });

  it('matches collagen peptide to the hydrolysed collagen entry', () => {
    expect(one('Collagen Peptide Type 1 - 40 mg').match?.entry.id).toBe('III-B:53');
  });

  it('flags beta-alanine below its 4-6 g range', () => {
    const a = one('Beta Alanine - 3.2 g', powder);
    expect(a.status).toBe('review');
    expect(a.checks.some((c) => /below the permitted minimum/.test(c.message))).toBe(true);
  });
});

