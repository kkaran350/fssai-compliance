import { describe, expect, it } from 'vitest';
import { evaluateFormulation, parseFormulation } from '../index';
import { reportToStatementRows } from '../statement';
import type { ProductContext } from '../types';

// Errors found by scoring 20 recipes blind; each expectation was checked against the regulation text.
const run = (text: string, o: Partial<ProductContext> = {}) =>
  evaluateFormulation(parseFormulation(text), { productName: 'Test product', categoryNo: '13.6', targetGroup: 'Adults (18+ years)', productFormat: 'Powder', servingSize: '30 g', servingsPerDay: 1, ...o });
const ing = (line: string, o: Partial<ProductContext> = {}) => run(`Active Ingredients:\n- ${line}`, o).ingredients[0];
const add = (line: string, o: Partial<ProductContext> = {}) => run(`Food Additives:\n- ${line}`, o).additives[0];
const has = (a: { checks: { rule: string; status: string }[] }, rule: string, status: string) => a.checks.some((c) => c.rule === rule && c.status === status);

describe('nutrients in a form the Schedule does not list', () => {
  it('counts them in the total from several sources', () => {
    const r = run('Active Ingredients:\n- Zinc (as Zinc Sulfate Monohydrate): 10 mg\n- Zinc (as Zinc Picolinate): 15 mg');
    expect(r.productChecks.some((c) => c.rule === 'nutrient-total' && c.status === 'fail')).toBe(true);
    expect(r.ingredients.map((a) => a.status)).toEqual(['fail', 'fail']);
  });
  it('checks each against the RDA and still reports the form', () => {
    const over = ing('Vitamin B12 (Methylcobalamin): 1000 mcg');
    expect(has(over, 'rda-range', 'fail')).toBe(true);
    expect(has(over, 'permitted-list', 'review')).toBe(true);
    expect(ing('Vitamin B12 (Methylcobalamin): 1.1 mcg').status).toBe('review');
  });
  it('does not fail when the elemental amount is unknown', () => {
    expect(ing('Zinc Picolinate: 50 mg').status).toBe('review');
  });
});

describe('false alarms on ingredients', () => {
  it('thiamine HCl is the listed thiamine chloride hydrochloride', () => {
    expect(ing('Vitamin B1 (Thiamine HCl): 1 mg').match?.entry.id).toBe('I:5');
    expect(ing('Vitamin B1 (Thiamine HCl): 1 mg').status).toBe('pass');
  });
  it('chicory root fibre is inulin, a prebiotic; chicory itself is not', () => {
    expect(ing('Chicory Root Fibre (Inulin): 4 g').match?.entry.id).toBe('IV-Prebiotics:7');
    expect(ing('Chicory Root Powder (Cichorium intybus): 6 g').match?.entry.id).not.toBe('IV-Prebiotics:7');
  });
  it('uses the range of the plant part named on the line', () => {
    expect(ing('Jamun Seed Powder (Syzygium cumini): 3 g').status).toBe('pass');
    expect(has(ing('Jamun Seed Powder (Syzygium cumini): 9 g'), 'range', 'fail')).toBe(true);
  });
  it('takes vitamin D3 as the usual animal source unless the line says otherwise', () => {
    expect(ing('Vitamin D3 (Cholecalciferol): 400 IU').status).toBe('pass');
    expect(ing('Vegan Vitamin D3 (Cholecalciferol from Lichen): 400 IU').status).toBe('review');
  });
});

describe('everyday foods', () => {
  const bhujia = { categoryNo: '15.1', productFormat: 'Namkeen' };
  it('does not judge their ingredients by the Nutra Schedules', () => {
    const spice = ing('Spices & Condiments (Chilli, Amchur, Hing, Clove): 1500 mg', bhujia);
    expect(spice.status).toBe('pass');
    expect(spice.match).toBeNull();
    const herb = ing('Ashwagandha Root Extract (Withania somnifera): 9 g', bhujia);
    expect(herb.status).toBe('review');
    expect(herb.match).toBeNull();
  });
  it.each(['Potato Solids (Dehydrated Potato Flakes): 12 g', 'Refined Palmolein Oil: 8 g', 'Toned Milk: 180 g', 'Milk Fat: 10 g', 'Almond Paste (Badam): 2 g', 'Tomato Paste (28% TSS): 4 g'])('knows %s', (line) => {
    expect(ing(line, bhujia).status).toBe('pass');
  });
  it('calls wheat gluten a food, not an unapproved additive', () => {
    expect(add('Vital Wheat Gluten: 200 mg', { categoryNo: '7.1.1' }).checks.map((c) => c.message).join()).toMatch(/ordinary food/);
  });
});

describe('false alarms on additives and names', () => {
  it('passes a natural flavour but not one reg. 3.1.10(4) prohibits', () => {
    expect(add('Natural Orange Flavour: 30 mg').status).toBe('pass');
    expect(add('Mango Flavour: 30 mg').status).toBe('review');
    expect(add('Natural Coumarin Flavour: 30 mg').status).toBe('fail');
  });
  it('cites reg. 3.1.10 for a flavour on the SOI, not "ordinary food"', () => {
    const rows = reportToStatementRows(run('Food Additives:\n- Natural Orange Flavour: 30 mg'));
    expect(rows.additives[0].schedule).toMatch(/reg\. 3\.1\.10/);
  });
  it('reviews citric acid in an effervescent tablet: the 2% is for use as a disintegrant', () => {
    const o = { servingSize: '1 tablet (4 g)' };
    expect(add('Citric Acid (INS 330): 1350 mg', { ...o, productFormat: 'Effervescent Tablet' }).status).toBe('review');
    expect(add('Citric Acid (INS 330): 1350 mg', { ...o, productFormat: 'Tablet' }).status).toBe('fail');
  });
  it('lets a food for special dietary use name its group, but not a cure', () => {
    const claim = (productName: string, categoryNo: string) => run('Active Ingredients:\n- Inulin: 5 g', { productName, categoryNo }).productChecks.some((c) => c.rule === 'claim');
    expect(claim('Diabetic Nutrition Powder', '13.5')).toBe(false);
    expect(claim('Diabetes Cure Powder', '13.5')).toBe(true);
    expect(claim('Diabetic Nutrition Powder', '13.6')).toBe(true);
  });
});

describe('pasted recipes', () => {
  const pasted = '18. Zinc Tablet\n\n* Category: 13.6\n* Format: Tablet\n* Target Group: Adults (18+ years)\n* Serving Size: 1 tablet (1 g)\n* Servings per Day: 1 Active Ingredients (per serving):\n* Zinc (as Zinc Gluconate): 10 mg\n* Copper (as Copper Gluconate): 1 mg Food Additives & Excipients (per serving):\n* Magnesium Stearate (INS 470(iii)): 20 mg';
  it('finds headings stuck to the end of a line and skips the product details', () => {
    expect(parseFormulation(pasted).map((i) => `${i.role}: ${i.name}`)).toEqual(['ingredient: Zinc (as Zinc Gluconate)', 'ingredient: Copper (as Copper Gluconate)', 'additive: Magnesium Stearate (INS 470(iii))']);
  });
  it('leaves a normal heading whole', () => {
    expect(parseFormulation('Active Ingredients:\n- Zinc 5 mg\n2. Food Additives & Excipients:\n- Talc').map((i) => i.name)).toEqual(['Zinc', 'Talc']);
  });
  it('keeps ingredients written before the first heading when there are no product details', () => {
    expect(parseFormulation('Vitamin C 40 mg\nExcipients:\nTalc')).toHaveLength(2);
  });
});
