import { describe, expect, it } from 'vitest';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';
import { PRODUCT_STANDARDS, findStandard, suggestStandards } from '../productStandards';
import { ProductContext } from '../types';

describe('product standard data (FSS (FPS&FA) Regulations, Chapter 2)', () => {
  it('holds the standards of every chapter, in order and without duplicates', () => {
    expect(PRODUCT_STANDARDS.length).toBeGreaterThan(250);
    const chapters = new Set(PRODUCT_STANDARDS.map((s) => s.chapter));
    for (const c of ['2.1', '2.2', '2.3', '2.4', '2.5', '2.6', '2.7', '2.8', '2.9', '2.10', '2.11', '2.12', '2.13', '2.14', '2.16']) expect(chapters.has(c)).toBe(true);
    expect(new Set(PRODUCT_STANDARDS.map((s) => s.no)).size).toBe(PRODUCT_STANDARDS.length);
  });

  it('reads titles, including headings that run onto a second line', () => {
    expect(findStandard('2.3.27')?.title).toBe('Tomato Ketchup and Tomato Sauce');
    expect(findStandard('2.3.28')?.title).toBe('Culinary Pastes / Fruits and Vegetable Sauces Other Than Tomato Sauce and Soya Sauce');
    expect(findStandard('2.1.14')?.title).toMatch(/Milk Lolly and Dried Ice Cream Mix$/);
    expect(findStandard('2.4.25')?.title).toBe('Couscous');
    expect(findStandard('2.6.1(14)')?.title).toBe('Fish Pickles');
    expect(findStandard('2.1.19')).toBeNull(); // omitted
  });

  it('reads the compositional requirements', () => {
    expect(findStandard('2.3.27')?.requirements.join(' ')).toMatch(/Total Soluble solids \(m\/m\) Not less than 25\.0 percent/);
    expect(findStandard('2.3.28')?.requirements.join(' ')).toMatch(/Chilli Sauce Not less than 8\.0 percent/);
  });

  it('reads clauses that bar colours or preservatives, with their exceptions', () => {
    const sauce = findStandard('2.3.28')!;
    expect(sauce.restrictions.find((r) => r.kind === 'no-colour')).toMatchObject({ allows: ['caramel'] });
    expect(findStandard('2.9.20')!.restrictions.some((r) => r.kind === 'no-colour')).toBe(true);
    expect(findStandard('2.4.11')!.restrictions.map((r) => r.kind)).toEqual(expect.arrayContaining(['no-colour', 'no-preservative']));
    expect(findStandard('2.3.27')!.restrictions.map((r) => r.kind)).toEqual(['additives']);
  });

  it('takes chapter 2.11 from the 2016 consolidated text', () => {
    const s = findStandard('2.11.1')!;
    expect(s.title).toBe('BAKING POWDER');
    expect(s.source).toMatch(/fss-fpsfa-regulations-2011\.pdf$/);
  });

  it('suggests standards from the product name', () => {
    const first = (n: string) => suggestStandards(n)[0]?.no;
    expect(first('Tomato Ketchup 1 kg')).toBe('2.3.27');
    expect(first('Chilli Sauce')).toBe('2.3.28');
    expect(first('Mixed fruit jam')).toBe('2.3.31');
    expect(first('Masala Tea')).toBe('2.10.1');
    expect(first('Fish sauce')).toBe('2.6.1(20)');
    expect(suggestStandards('Chocolate Ice Cream').map((s) => s.no)).not.toContain('2.1.7'); // "cream" lies inside "ice cream"
    expect(suggestStandards('Zz')).toEqual([]);
  });
});

describe('engine checks against the product standard', () => {
  const sauce: ProductContext = {
    productName: 'Chilli Sauce',
    categoryNo: '12.6.2',
    targetGroup: 'Adults',
    productFormat: 'Bottle (1 kg)',
    servingSize: '15 g',
    servingsPerDay: 1,
    productStandard: '2.3.28',
  };
  const run = (additives: string, product: Partial<ProductContext> = {}) =>
    evaluateFormulation(parseFormulation(`Ingredients:\n- Chilli paste 600 g\nFood Additives:\n${additives}`), { ...sauce, ...product });

  it('fails a colour the standard bars and keeps its exception', () => {
    const r = run('- Caramel colour (INS 150d) 2 g\n- Sunset Yellow FCF (INS 110) 50 mg\n- Sodium benzoate (INS 211) 250 mg');
    const by = (n: RegExp) => r.additives.find((a) => n.test(a.displayName))!;
    expect(by(/caramel/i).checks.some((c) => c.rule === 'product-standard')).toBe(false);
    const yellow = by(/sunset/i);
    expect(yellow.status).toBe('fail');
    expect(yellow.checks.find((c) => c.rule === 'product-standard')?.message).toMatch(/2\.3\.28 .* bars added colour: "It may contain caramel but shall not contain any other added colour/);
    expect(by(/benzoate/i).checks.some((c) => c.rule === 'product-standard')).toBe(false);
    expect(r.productChecks.find((c) => c.rule === 'product-standard')).toMatchObject({ status: 'pass' });
    expect(r.productChecks.find((c) => c.rule === 'spec-limit')?.message).toMatch(/Chilli Sauce sets 2 limits: Total Soluble Solids \(Salt free basis\) \(m\/m\) min 8%/);
  });

  it('fails a colour in a spice blend', () => {
    const r = run('- Sunset Yellow FCF (INS 110) 50 mg', { productName: 'Garam masala', categoryNo: '12.2.2', productStandard: '2.9.20' });
    expect(r.additives[0].status).toBe('fail');
  });

  it('only flags for review when the standard covers several products', () => {
    const r = run('- Tartrazine (INS 102) 50 mg', { productName: 'Frozen peas', categoryNo: '4.2.2.1', productStandard: '2.3.38' });
    const c = r.additives[0].checks.find((x) => x.rule === 'product-standard');
    expect(c?.status).toBe('review');
  });

  it('suggests a standard when none is set, and flags an unknown number', () => {
    const none = run('- Sodium benzoate (INS 211) 250 mg', { productName: 'Tomato Ketchup', productStandard: '' });
    expect(none.productChecks.find((c) => c.rule === 'product-standard')?.message).toMatch(/may be 2\.3\.27 Tomato Ketchup/);
    const bad = run('- Sodium benzoate (INS 211) 250 mg', { productStandard: '9.9.9' });
    expect(bad.productChecks.find((c) => c.rule === 'product-standard')).toMatchObject({ status: 'review' });
  });

  it('does not apply to the Nutra categories', () => {
    const r = run('- Sunset Yellow FCF (INS 110) 1 mg', { categoryNo: '13.6', productFormat: 'Capsule', productStandard: '2.3.28' });
    expect(r.productChecks.some((c) => c.rule.startsWith('product-standard'))).toBe(false);
  });
});
