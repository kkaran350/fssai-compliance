import { describe, expect, it } from 'vitest';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';
import { findStandard } from '../productStandards';
import { canonicalParam, chooseVariant, parseSpecification } from '../specCheck';
import { ProductContext } from '../types';

describe('numeric limits read from the standards', () => {
  it('reads two-column rows, including wrapped ones', () => {
    const powder = findStandard('2.9.2')!.limits.filter((l) => l.variant === 'Cardamom (Chhoti Elaichi) powder');
    expect(powder).toEqual([
      expect.objectContaining({ parameter: 'Moisture', max: 11, unit: '%', basis: '' }),
      expect.objectContaining({ parameter: 'Total ash on dry basis', max: 8, unit: '%', basis: 'dry' }),
      expect.objectContaining({ parameter: 'Ash insoluble in dilute HCl on dry basis', max: 3, basis: 'dry' }),
    ]);
  });

  it('reads a value on its own line with the comparator in the parameter column (atta)', () => {
    const atta = findStandard('2.4.1')!.limits.filter((l) => !l.variant);
    expect(atta.find((l) => /^Moisture/.test(l.parameter))).toMatchObject({ max: 14, unit: '%' });
    expect(atta.find((l) => /^Gluten/.test(l.parameter))).toMatchObject({ min: 6, basis: 'dry' });
    expect(atta.find((l) => /^Uric acid/.test(l.parameter))).toMatchObject({ max: 100, unit: 'mg/kg' });
  });

  it('reads "Max." / "minimum" rows and table columns', () => {
    expect(findStandard('2.4.8')!.limits.find((l) => /^Moisture/.test(l.parameter))).toMatchObject({ max: 7.5 });
    const colostrum = findStandard('2.1.23')!.limits;
    expect(colostrum.find((l) => l.variant === 'Colostrum' && /^Moisture/.test(l.parameter))).toMatchObject({ max: 80 });
    expect(colostrum.find((l) => l.variant === 'Colostrum powder' && /^Moisture/.test(l.parameter))).toMatchObject({ max: 4 });
    const sauce = findStandard('2.3.28')!.limits.filter((l) => l.variant === 'Chilli Sauce');
    expect(sauce.map((l) => [canonicalParam(l.parameter), l.min, l.basis])).toEqual([
      ['total soluble solids', 8, 'salt-free'],
      ['acidity', 1, ''],
    ]);
  });

  it('reads limits stated in a sentence (jams)', () => {
    const jam = findStandard('2.3.31')!.limits;
    expect(jam.find((l) => l.variant === 'jams')).toMatchObject({ min: 65 });
    expect(jam.some((l) => l.min === 25)).toBe(false); // the exception for strawberry, raspberry and ginger jams
  });

  it('drops rows of several product columns and omitted limits', () => {
    const all = findStandard('2.9.20')!.limits;
    expect(all.every((l) => !/\d+\.\d+/.test(l.parameter))).toBe(true);
    expect(findStandard('2.2.1')!.limits.every((l) => !/omitted/i.test(l.parameter))).toBe(true);
  });
});

describe('specification parsing and matching', () => {
  it('parses values, bounds, ranges, units and basis', () => {
    const [m, t, ph, ai, hmf, ash] = parseSpecification('Moisture: max 12.5 %\nTSS (salt free) 27%\npH 3.8-4.2\nAcid insoluble ash on dry basis NMT 1.5%\nHMF 40 ppm\n- Total ash 6.0 % w/w');
    expect(m).toMatchObject({ key: 'moisture', max: 12.5, unit: '%' });
    expect(t).toMatchObject({ key: 'total soluble solids', exact: 27, basis: 'salt-free' });
    expect(ph).toMatchObject({ key: 'ph', min: 3.8, max: 4.2 });
    expect(ai).toMatchObject({ key: 'acid insoluble ash', max: 1.5, basis: 'dry' });
    expect(hmf).toMatchObject({ key: 'hmf', exact: 40, unit: 'mg/kg' });
    expect(ash).toMatchObject({ key: 'total ash', exact: 6 });
  });

  it('gives the same name to the standard\'s wording and common spec wording', () => {
    expect(canonicalParam('Ash insoluble in dilute HCl on dry basis')).toBe(canonicalParam('AIA'.replace('AIA', 'Acid insoluble ash')));
    expect(canonicalParam('Total Soluble solids (m/m) Salt free basis')).toBe(canonicalParam('TSS'));
    expect(canonicalParam('Moisture, % by mass')).toBe('moisture');
    expect(canonicalParam('Prepared fruit content')).toBe(canonicalParam('Fruit content'));
    expect(canonicalParam('Water Soluble Ash')).not.toBe(canonicalParam('Total ash'));
  });

  it('picks the product variant from the name', () => {
    const cardamom = findStandard('2.9.2')!;
    expect(chooseVariant(cardamom.limits, 'Cardamom powder', cardamom.title).chosen).toBe('Cardamom (Chhoti Elaichi) powder');
    expect(chooseVariant(cardamom.limits, 'Badi elaichi whole', cardamom.title).chosen).toBe('Large Cardamom (Badi Elaichi) whole');
    expect(chooseVariant(cardamom.limits, 'Cardamom', cardamom.title).chosen).toBeNull();
    const atta = findStandard('2.4.1')!;
    expect(chooseVariant(atta.limits, 'Whole wheat atta', atta.title).chosen).toBe('');
    expect(chooseVariant(atta.limits, 'Protein rich atta', atta.title).chosen).toMatch(/^Protein rich/);
  });
});

describe('engine: specification against the standard', () => {
  const base: ProductContext = {
    productName: 'Chilli Sauce',
    categoryNo: '12.6.2',
    targetGroup: 'Adults',
    productFormat: 'Bottle (1 kg)',
    servingSize: '15 g',
    servingsPerDay: 1,
    productStandard: '2.3.28',
  };
  const run = (p: Partial<ProductContext>) =>
    evaluateFormulation(parseFormulation('Ingredients:\n- Chilli paste 600 g'), { ...base, ...p }).productChecks.filter((c) => c.rule === 'spec-limit');

  it('fails a value outside the limit, after converting to the salt-free basis', () => {
    const c = run({ specification: 'TSS 10%\nAcidity as acetic acid 0.8 %\nSalt 3%' });
    expect(c[0]).toMatchObject({ status: 'fail' });
    expect(c[0].message).toMatch(/= 7%; salt-free value = value − salt 3%: below the minimum 8/);
    expect(c[1]).toMatchObject({ status: 'fail' });
  });

  it('passes values within the limits', () => {
    const c = run({ specification: 'TSS (salt free basis) 12%\nAcidity 1.2%' });
    expect(c.map((x) => x.status)).toEqual(['pass', 'pass']);
  });

  it('reviews a salt-free limit when the salt is not given', () => {
    expect(run({ specification: 'TSS 12%\nAcidity 1.2%' })[0]).toMatchObject({ status: 'review' });
  });

  it('converts to a dry basis with the moisture, and reviews when the spec range may exceed', () => {
    const p = { productName: 'Cardamom powder', categoryNo: '12.2.1', productStandard: '2.9.2' };
    const ok = run({ ...p, specification: 'Moisture 10%\nTotal ash 7%\nAcid insoluble ash 2%' });
    expect(ok.map((x) => x.status)).toEqual(['pass', 'pass', 'pass', 'review']); // last: rows to check by hand
    expect(ok[1].message).toMatch(/= 7\.778%; converted to a dry basis with moisture 10%/);
    const wide = run({ ...p, specification: 'Moisture max 10%\nTotal ash 7.5%\nAcid insoluble ash 1%' });
    expect(wide[1]).toMatchObject({ status: 'review' });
    const bad = run({ ...p, specification: 'Moisture 12%\nTotal ash 7.5%\nAcid insoluble ash 1%' });
    expect(bad.slice(0, 2).map((x) => x.status)).toEqual(['fail', 'fail']);
  });

  it('a spec maximum does not prove a minimum', () => {
    const c = run({ productName: 'Mixed fruit jam', categoryNo: '4.1.2.5', productStandard: '2.3.31', specification: 'TSS max 70%\nFruit content 50%' });
    expect(c.find((x) => /soluble/i.test(x.message))).toMatchObject({ status: 'review' });
    expect(c.find((x) => /fruit content/i.test(x.message))).toMatchObject({ status: 'pass' });
  });

  it('lists missing parameters and asks for the variant', () => {
    const atta = run({ productName: 'Whole wheat atta', categoryNo: '6.2.1', productStandard: '2.4.1', specification: 'Moisture 13%' });
    expect(atta.find((x) => /^Not in the specification/.test(x.message))?.message).toMatch(/Gluten/);
    const c = run({ productName: 'Cardamom', categoryNo: '12.2.1', productStandard: '2.9.2', specification: 'Moisture 10%' });
    expect(c[0].message).toMatch(/sets limits for several products/);
  });

  it('lists the limits when no specification is given', () => {
    const c = run({ productName: 'Tomato ketchup', productStandard: '2.3.27' });
    expect(c[0]).toMatchObject({ status: 'review' });
    expect(c[0].message).toMatch(/Salt free basis min 25%.*Enter the product specification/);
  });
});
