import { describe, expect, it } from 'vitest';
import { applicableAdditiveLists, parseAdditiveLevel } from '../additives';
import { evaluateFormulation } from '../engine';
import { formatAdditiveLevel } from '../additives';
import {
  ADDITIVE_NOTES,
  FOOD_CATEGORIES,
  categoriesPermitting,
  categoryChain,
  categoryNumber,
  categoryProvisions,
  expandNotes,
  parentCategory,
} from '../foodCategories';
import { parseFormulation } from '../formulationParser';
import { ProductContext } from '../types';

// Expected values read from FSS (FPS&FA) Regulations, 2011, Appendix A, Version 3 (01.08.2025).
describe('Appendix A food category tables (data)', () => {
  const rows = (cat: string) => categoryProvisions(cat)!.list.rows.filter((r) => r.category === cat);
  const row = (cat: string, name: string) => rows(cat).find((r) => r.name === name);

  it('has the whole category system (Part I) and every table', () => {
    expect(FOOD_CATEGORIES.length).toBe(271);
    expect(new Set(FOOD_CATEGORIES.map((c) => c.no)).size).toBe(271);
    expect(FOOD_CATEGORIES.find((c) => c.no === "11.5")?.name).toBe("Honey"); // printed on one line with 11.4 in Part I
    for (const t of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 14, 15]) {
      expect(FOOD_CATEGORIES.some((c) => c.no === `${t}.0`)).toBe(true);
    }
    expect(categoryProvisions('5.2.1')!.name).toBe('Hard candy');
    expect(categoryProvisions('14.1.4.3')!.name).toBe('Concentrates (liquid or solid) for water-based flavoured drinks');
  });

  it('reads rows as printed (p. 71, 1.1.1.1 Milk (plain) and 1.1.2 Dairy-based drinks)', () => {
    expect(row('1.1.1.1', 'PHOSPHATES')).toMatchObject({ insNo: null, maxLevel: '1,500 mg/kg', page: 71 });
    expect(row('1.1.1.1', 'PHOSPHATES')!.note).toContain('Note 33: As phosphorus.');
    expect(row('1.1.1.1', 'PHOSPHATES')!.note).toContain('Note 227: For use in sterilized and UHT treated milks only.');
    expect(row('1.1.2', 'Acesulfame potassium')).toMatchObject({ insNo: '950', maxLevel: '350 mg/kg' });
    expect(row('1.1.2', 'Acesulfame potassium')!.note).toMatch(/^Note 188: If used in combination with aspartame-acesulfame salt/);
  });

  it('keeps rows apart that the PDF draws without a border between them', () => {
    // p. 123: TBHQ (2.4) and acesulfame potassium (2.4.1) share one bordered cell.
    expect(row('2.4', 'Tertiary butylhydroquinone')).toMatchObject({ insNo: '319', maxLevel: '200 mg/kg' });
    expect(row('2.4.1', 'Acesulfame potassium')).toMatchObject({ insNo: '950', maxLevel: '1,000 mg/kg' });
    // p. 244: BENZOATE has no cells of its own.
    expect(row('9.2.4.2', 'Allura red AC')).toMatchObject({ insNo: '129', maxLevel: '100 mg/kg' });
    expect(row('9.2.4.2', 'BENZOATES')).toMatchObject({ maxLevel: '2,000 mg/kg' }); // printed "BENZOATE"
    // p. 141: a level split over two rows.
    expect(row('4.1.2.7', 'SULFITES')!.maxLevel).toBe('100 mg/kg and 40 mg/kg (for murabba)');
    // p. 100-101: a level broken by the page.
    expect(rows('1.6.4.2').find((r) => r.insNo === '150c')!.maxLevel).toBe('50,000 mg/kg');
  });

  it('names group rows by their Annex-1 group, even when the table misspells or wraps them', () => {
    expect(row('14.1.4', 'BENZOATES')).toMatchObject({ maxLevel: '600 mg/kg' });
    expect(row('14.1.4', 'BENZOATES')!.note).toContain('Note 123:');
    expect(rows('1.6.1').some((r) => r.name === 'CHLOROPHYLLS AND CHLOROPHYLLINS, COPPER COMPLEXES')).toBe(true);
    expect(rows('5.1.2').some((r) => r.name === 'POLYSORBATES')).toBe(true);
  });

  it('records categories that permit no additives, and category 13 as a referral', () => {
    for (const c of ['1.1.1', '14.1.1', '14.1.1.1', '4.1.1', '12.1']) expect(categoryProvisions(c)!.noAdditivesPermitted).toBe(true);
    expect(categoryProvisions('13.6')!.referral).toMatch(/Nutraceuticals/);
  });

  it('reads the notes, including amended ones', () => {
    expect(ADDITIVE_NOTES['13']).toBe('As benzoic acid.');
    expect(ADDITIVE_NOTES['FS04b']).toBe('For use in pre-packed coconut water only.');
    expect(ADDITIVE_NOTES['408']).toMatch(/^Only for bakery shortening/);
    expect(expandNotes('Permitted in khoya only')).toBe('Permitted in khoya only');
  });

  it('parses every printed level', () => {
    const all = FOOD_CATEGORIES.flatMap((c) => categoryProvisions(c.no)!.list.rows.filter((r) => r.category === c.no));
    expect(all.length).toBeGreaterThan(3400);
    const unparsed = all.filter((r) => parseAdditiveLevel(r.maxLevel).kind === 'text');
    // Combined or per-volume levels ("2,000 mg/kg singly or 3,000 mg/kg in combination", "100 g/hl") go to review.
    expect(unparsed.length).toBeLessThan(20);
    expect(formatAdditiveLevel(parseAdditiveLevel('5 g/kg'))).toBe('5,000 mg/kg (max)');
  });
});

describe('category hierarchy', () => {
  it('walks up to the top-level category', () => {
    expect(categoryNumber('1.2.1.2 Fermented milks')).toBe('1.2.1.2');
    expect(categoryNumber('14')).toBe('14.0');
    expect(parentCategory('1.2.1.2')).toBe('1.2.1');
    expect(parentCategory('1.2')).toBe('1.0');
    expect(parentCategory('1.0')).toBeNull();
    expect(categoryChain('14.1.4.1')).toEqual(['14.1.4.1', '14.1.4', '14.1', '14.0']);
  });

  it('inherits the parent rows (Appendix A, I(a)) and stops at "No additives permitted"', () => {
    const cola = categoryProvisions('14.1.4.1')!;
    expect(cola.list.rows.some((r) => r.category === '14.1.4' && r.name === 'BENZOATES')).toBe(true);
    // 1.1.1.1 inherits nothing: its parent 1.1.1 permits no additives.
    expect(new Set(categoryProvisions('1.1.1.1')!.list.rows.map((r) => r.category))).toEqual(new Set(['1.1.1.1']));
  });

  it('finds the categories that permit an additive', () => {
    expect(categoriesPermitting('211')).toContain('14.1.4');
    expect(categoriesPermitting('955')).toContain('1.1.2');
  });
});

describe('additive checks for general food categories', () => {
  const drink: ProductContext = {
    productName: 'Test drink',
    categoryNo: '14.1.4.1',
    targetGroup: 'Adults',
    productFormat: 'Bottle (1 kg)',
    servingSize: '250 ml',
    servingsPerDay: 1,
  };
  const run = (additives: string, product: Partial<ProductContext> = {}) =>
    evaluateFormulation(parseFormulation(`Ingredients:\n- Water 900 g\nFood Additives:\n${additives}`), { ...drink, ...product });

  it('uses the category table and the GMP Table', () => {
    const lists = applicableAdditiveLists('14.1.4.1', 'Bottle');
    expect(lists.productClass).toBe('GENERAL');
    expect(lists.primary.map((l) => l.id)).toEqual(['FCAT', 'GMP-TABLE']);
    expect(applicableAdditiveLists('1.1.1.1', '').primary.map((l) => l.id)).toEqual(['FCAT']); // in the Annex to the GMP Table
  });

  it('passes a permitted additive within its level and cites the table and category', () => {
    const a = run('- Sodium benzoate (INS 211) 150 mg').additives[0];
    expect(a.status).toBe('pass');
    expect(a.listing!.citation).toBe('FSS (FPS&FA) Regs 2011, Appendix A (Ver. 3, 01.08.2025), Table 14, cat. 14.1.4: BENZOATES');
    expect(a.permittedLevel).toBe('600 mg/kg (max)');
    expect(a.actualLevel).toBe('150 mg/kg');
  });

  it('fails an additive above the category maximum', () => {
    const a = run('- Sucralose 400 mg').additives[0];
    expect(a.status).toBe('fail');
    expect(a.checks.find((c) => c.rule === 'additive-level')!.message).toMatch(/400 mg\/kg is above the maximum 300 mg\/kg/);
  });

  it('only reviews an excess when the maximum is expressed as an element or acid', () => {
    const a = run('- Disodium phosphate 2 g').additives[0];
    expect(a.status).toBe('review');
    expect(a.checks.find((c) => c.rule === 'additive-level')!.message).toMatch(/436\.4 mg\/kg as phosphorus/);
  });

  it('reads a volume as an estimate at 1 g/ml', () => {
    const a = run('- Sucralose 400 mg', { productFormat: 'PET bottle 1 L', servingSize: '' }).additives[0];
    expect(a.status).toBe('review');
    expect(a.checks.find((c) => c.rule === 'additive-level')!.message).toMatch(/estimate/);
  });

  it('fails every additive in a category that permits none', () => {
    const r = run('- Citric acid 1 g', { categoryNo: '14.1.1.1' });
    expect(r.additives[0].status).toBe('fail');
    expect(r.additives[0].checks[0].message).toMatch(/"No additives permitted" for food category 14\.1\.1\.1/);
  });

  it('reviews an additive the category does not list, and says where it is permitted', () => {
    const a = run('- Sucralose 100 mg', { categoryNo: '1.1.1.1' }).additives[0];
    expect(a.status).toBe('review');
    expect(a.checks[0].message).toMatch(/Not in Appendix A Table 1 for this category/);
    expect(a.checks[0].message).toMatch(/permits it in \d+ other categories, e\.g\. 1\.1\.2/);
  });

  it('notes that the Nutra schedules do not govern a general food', () => {
    const r = run('- Citric acid 1 g');
    expect(r.productChecks.some((c) => c.rule === 'nutra-scope')).toBe(true);
    expect(r.productChecks.some((c) => c.rule === 'ingredients' && c.status === 'fail')).toBe(false);
  });
});
