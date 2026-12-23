import { describe, expect, it } from 'vitest';
import { evaluateFormulation, matchItem, parseFormulation } from '../index';
import { MANUAL, reportToStatementRows } from '../statement';
import type { ProductContext } from '../types';

const ctx = (o: Partial<ProductContext> = {}): ProductContext => ({
  productName: 'Test product', categoryNo: '13.6', targetGroup: 'Adults (18+ years)', productFormat: 'Powder', servingSize: '30 g', servingsPerDay: 1, ...o,
});
const run = (text: string, o: Partial<ProductContext> = {}) => evaluateFormulation(parseFormulation(text), ctx(o));
const ing = (line: string, o: Partial<ProductContext> = {}) => run(`Active Ingredients:\n- ${line}`, o).ingredients[0];
const add = (line: string, o: Partial<ProductContext> = {}) => run(`Food Additives:\n- ${line}`, o).additives[0];
const id = (line: string) => matchItem(parseFormulation(`- ${line}`)[0]).best?.entry.id;
const text = (a: { checks: { message: string }[] }) => a.checks.map((c) => c.message).join('\n');

// Found with 15 test recipes; each expectation was checked against the regulation text.
describe('the five planted mistakes', () => {
  it('fails caffeine for children ("only for adults")', () => {
    expect(ing('Caffeine (from Guarana Extract): 35 mg', { targetGroup: 'Children (5–8 years)', servingsPerDay: 2 }).status).toBe('fail');
    expect(ing('Caffeine: 100 mg').status).not.toBe('fail');
  });
  it('fails vitamin A at five times the RDA in pregnancy', () => {
    expect(ing('Vitamin A (as Retinyl Palmitate): 4500 mcg RE (15,000 IU)', { targetGroup: 'Pregnant Women' }).status).toBe('fail');
  });
  it('fails potassium bromate in any category', () => {
    for (const categoryNo of ['7.2.2', '7.1', '13.6']) expect(add('Potassium Bromate (INS 924a): 15 mg', { categoryNo }).status).toBe('fail');
  });
  it('fails benzoate far above the limit even when the weight comes from a volume', () => {
    const o = { categoryNo: '14.1.4', productFormat: 'RTS beverage', servingSize: '200 ml' };
    expect(add('Sodium Benzoate (INS 211): 300 mg', o).status).toBe('fail');
    // 130 mg in 200 ml is 650 mg/kg of the salt but 551 mg/kg as benzoic acid.
    expect(add('Sodium Benzoate (INS 211): 130 mg', o).status).toBe('review');
    expect(add('Sodium Benzoate (INS 211): 100 mg', o).status).toBe('pass');
  });
  it('fails tartrazine in a supplement powder but not in a tablet', () => {
    expect(add('Tartrazine (INS 102): 15 mg').status).toBe('fail');
    expect(add('Tartrazine (INS 102): 1 mg', { productFormat: 'Tablet', servingSize: '1 tablet (1 g)' }).status).toBe('pass');
    expect(add('Sunset Yellow FCF (INS 110): 1 mg').status).toBe('pass');
  });
});

describe('caffeine limits written as text', () => {
  it('checks the daily and single-dose maximum', () => {
    expect(text(ing('Caffeine: 250 mg'))).toMatch(/250 mg per serving is above/);
    expect(text(ing('Caffeine: 180 mg', { servingsPerDay: 2 }))).toMatch(/360 mg\/day is above/);
  });
});

describe('children', () => {
  it('uses half the Schedule II range from 5 to 16 years and a quarter below 5 (Notes 4 and 5)', () => {
    const line = 'Ashwagandha Root Extract (Withania somnifera): 600 mg';
    expect(ing(line).status).toBe('pass');
    expect(ing(line, { targetGroup: 'Children (7–9 years)' }).status).toBe('fail');
    expect(ing('Ashwagandha Root Extract (Withania somnifera): 300 mg', { targetGroup: 'Children (7–9 years)' }).status).toBe('pass');
    expect(ing('Ashwagandha Root Extract (Withania somnifera): 300 mg', { targetGroup: 'Children (4–6 years)' }).status).toBe('fail');
  });
  it('reads the age range for "children below 5 years"', () => {
    const line = 'Bitter Melon Extract (Momordica charantia): 300 mg';
    expect(text(ing(line, { targetGroup: 'Children (7–9 years)' }))).not.toMatch(/includes younger children/);
    expect(text(ing(line, { targetGroup: 'Children (4–6 years)' }))).toMatch(/includes younger children/);
  });
  it('asks for medical advice wording below 5 years', () => {
    const msg = (targetGroup: string) => run('Active Ingredients:\n- Vitamin C (L-Ascorbic Acid): 20 mg', { targetGroup }).productChecks.some((c) => c.rule === 'age');
    expect(msg('Children (4–6 years)')).toBe(true);
    expect(msg('Children (7–9 years)')).toBe(false);
  });
});

describe('names', () => {
  it('matches Safed Musli to musli, not cumin', () => {
    expect(id('Safed Musli Root Extract (सफेद मूसली - Chlorophytum borivilianum) - 100 mg')).toBe('II:96');
    expect(id('Jeera Powder - 1 g')).toBe('II:143');
  });
  it('matches proteins to the protein entries, not hydrolysed whey peptide', () => {
    expect(id('Whey Protein Concentrate (80%): 30000 mg')).toBe('III-B:64');
    expect(id('Milk Protein Concentrate: 14000 mg')).toBe('III-B:64');
    expect(id('Brown Rice Protein Isolate (80%): 7500 mg')).toBe('III-B:64');
    expect(id('Pea Protein Isolate (80%): 24000 mg')).toBe('III-B:173');
    expect(id('Hydrolysed whey peptide: 5 g')).toBe('III-B:92');
  });
  it.each([
    ['Elemental Calcium (as Dicalcium Phosphate): 400 mg', 'I:56'],
    ['Elemental Iron (as Ferric Pyrophosphate): 20 mg', 'I:88'],
    ['Adulsa Leaf Extract (Justicia adhatoda): 100 mg', 'II:12'],
    ['Bibhitaki Fruit Powder (Terminalia bellirica): 250 mg', 'II:398'],
    ['MCT Oil Powder (from Coconut): 500 mg', 'III-B:114'],
    ['Pistachio Powder: 500 mg', 'II:322'],
  ])('%s', (line, expected) => expect(id(line)).toBe(expected));
  it('keeps calcium citrate malate under review: it is a mixed salt', () => {
    expect(ing('Elemental Calcium (as Calcium Citrate): 500 mg').match?.entry.id).toBe('I:49');
    expect(ing('Elemental Calcium (as Calcium Citrate Malate): 500 mg').status).toBe('review');
  });
});

describe('form of the ingredient', () => {
  it('does not let a plain powder use the extract entry of Schedule III', () => {
    const amla = ing('Amalaki Fruit Powder (Emblica officinalis): 250 mg');
    expect(amla.match?.entry.id).toBe('II:169');
    expect(text(amla)).toMatch(/below the permitted minimum/);
  });
});

describe('ordinary foods', () => {
  it('passes water and tells the user to move sugar to the ingredient table', () => {
    expect(add('Purified Water: 80 mg').status).toBe('pass');
    expect(text(add('Sucrose: 1100 mg'))).toMatch(/ordinary food, not a food additive/);
  });
  it('does not send biscuit and juice ingredients to the Nutra Schedules', () => {
    const r = run('Active Ingredients:\n- Whole Wheat Flour (Atta): 15000 mg\n- Refined Palm Oil: 4500 mg\n- Ragi Flour: 1500 mg', { categoryNo: '7.2.2' });
    expect(r.ingredients.map((a) => a.status)).toEqual(['pass', 'pass', 'pass']);
    expect(r.ingredients.every((a) => a.match === null)).toBe(true);
  });
  it('prints passed foods on the SOI without a manual-verification placeholder', () => {
    const rows = reportToStatementRows(run('Active Ingredients:\n- Refined Palm Oil: 4500 mg\nFood Additives:\n- Purified Water: 80 mg', { categoryNo: '7.2.2' }));
    expect([rows.ingredients[0].schedule, rows.additives[0].schedule, rows.additives[0].permittedLevel]).not.toContain(MANUAL);
  });
  it('does not mistake plants and extracts for foods', () => {
    expect(id('Milk Thistle Seed Extract (Silybum marianum): 200 mg')).toBe('III-A:35');
    expect(ing('Black Tea Extract: 800 mg').match?.entry.id).toBe('III-A:40');
  });
});

describe('other checks', () => {
  it('splits an enzyme blend into its components', () => {
    const items = parseFormulation('- Digestive Enzyme Blend (Bromelain 50 mg, Papain 50 mg): 100 mg');
    expect(items.map((i) => [i.name, i.quantity?.value])).toEqual([['Bromelain', 50], ['Papain', 50]]);
  });
  it('reads "INS 331" as the sodium citrates of the GMP Table', () => {
    const a = add('Sodium Citrate (INS 331): 15 mg');
    expect(a.status).toBe('pass');
    expect(a.insNo).toBe('331(iii)');
  });
  it('converts phosphates to phosphorus before judging the limit', () => {
    const a = add('Tricalcium Phosphate (INS 341(iii)): 100 mg');
    expect(a.status).toBe('review');
    expect(a.displayName).toBe('Tricalcium Phosphate (PHOSPHATES)');
    expect(add('Tricalcium Phosphate (INS 341(iii)): 900 mg').status).toBe('fail');
  });
  it('flags a disease in the product name', () => {
    const has = (productName: string) => run('Active Ingredients:\n- Black Tea Extract: 800 mg', { productName }).productChecks.some((c) => c.rule === 'claim');
    expect(has('Elderly Blood Pressure Tea')).toBe(true);
    expect(has('Morning Tea Premix')).toBe(false);
  });
});
