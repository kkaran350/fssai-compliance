import { describe, expect, it } from 'vitest';
import { evaluateFormulation, parseFormulation } from '../index';
import type { ProductContext } from '../types';

// Errors found by the second blind batch; each expectation was checked against the regulation text.
const run = (text: string, o: Partial<ProductContext> = {}) =>
  evaluateFormulation(parseFormulation(text), { productName: 'Test product', categoryNo: '13.6', targetGroup: 'Adults (18+ years)', productFormat: 'Powder', servingSize: '30 g', servingsPerDay: 1, ...o });
const ing = (line: string, o: Partial<ProductContext> = {}) => run(`Active Ingredients:\n- ${line}`, o).ingredients[0];
const add = (line: string, o: Partial<ProductContext> = {}) => run(`Food Additives:\n- ${line}`, o).additives[0];
const ins = (line: string, o: Partial<ProductContext> = {}) => add(line, o).checks.filter((c) => c.rule === 'ins').map((c) => c.status);
const softgel = { productFormat: 'Softgel', servingSize: '1 softgel (1 g)' };

describe('INS numbers that belong to another additive', () => {
  it.each(['Sunflower Oil (INS 1450): 300 mg', 'Rice Bran Oil (INS 1450): 300 mg', 'Medium Chain Triglycerides (INS 1450): 300 mg', 'Bovine Gelatin (INS 441): 280 mg'])('asks about %s', (line) => {
    const a = add(line, softgel);
    expect(ins(line, softgel)).toContain('review');
    expect(a.insNo).toBeNull();
    expect(a.checks.some((c) => /not [^(]*\(INS/.test(c.message))).toBe(false);
    expect(a.checks.some((c) => /Starch sodium octenyl succinate|rapeseed oil/i.test(c.message))).toBe(true);
  });
  it.each(['Pullulan (INS 1204): 78 mg', 'Glycerin (INS 422): 20 mg', 'Talc (INS 553(iii)): 5 mg', 'Magnesium Stearate (INS 470(iii)): 5 mg', 'Silicon Dioxide (INS 551): 5 mg', 'Hydroxypropyl Methylcellulose (INS 464): 96 mg', 'Beeswax (INS 901): 5 mg', 'Crospovidone (INS 1202): 5 mg', 'Polyethylene Glycol 6000 (INS 1521): 5 mg'])('accepts %s', (line) => {
    expect(ins(line, softgel)).not.toContain('review');
  });
});

describe('names', () => {
  it.each([['Galactooligosaccharides (GOS): 3 g', 'IV-Prebiotics:13'], ['Xylooligosaccharides (XOS): 1 g', 'IV-Prebiotics:6'], ['Isomaltooligosaccharides (IMO): 1 g', 'IV-Prebiotics:3'], ['Glucooligosaccharides: 1 g', 'IV-Prebiotics:5']])('knows %s', (line, id) => {
    const a = ing(line);
    expect(a.match?.entry.id).toBe(id);
    expect(a.status).toBe('pass');
  });
  it('reads Bhumi Amla as Phyllanthus amarus, not amla, and asks about the species', () => {
    const a = ing('Bhumi Amla Herb Extract (Phyllanthus niruri): 600 mg');
    expect(a.match?.entry.id).toBe('II:306');
    expect(a.status).toBe('review');
    expect(a.checks.some((c) => c.rule === 'species' && c.status === 'review' && /niruri/.test(c.message))).toBe(true);
    expect(ing('Bhumi Amla Extract (Phyllanthus amarus): 600 mg').checks.some((c) => c.rule === 'species')).toBe(false);
    expect(ing('Amla Fruit Extract (Emblica officinalis): 1 g').match?.entry.id).toBe('II:169');
  });
  it('knows dates paste is a food', () => {
    expect(add('Dates Paste: 22 g').checks.some((c) => /ordinary food/.test(c.message))).toBe(true);
  });
});

describe('effervescent tablets', () => {
  it('uses the tablet list when only the serving size says tablet', () => {
    const o = { productFormat: 'Effervescent', servingSize: '1 tablet (4.5 g)' };
    expect(add('Polyethylene Glycol 6000 (INS 1521): 100 mg', o).status).toBe('pass');
    expect(add('Citric Acid (INS 330): 1650 mg', o).status).toBe('review');
    expect(add('Magnesium Stearate: 200 mg', o).status).toBe('fail');
  });
});

describe('ingredients that cannot fit in the serving', () => {
  const weight = (text: string, o: Partial<ProductContext>) => run(text, o).productChecks.filter((c) => c.rule === 'weight');
  const cap = { productFormat: 'Capsule', servingSize: '1 capsule (850 mg)' };
  it('counts the full weight of a mineral salt', () => {
    const w = weight('Active Ingredients:\n- Magnesium (as Magnesium L-Threonate): 144 mg', cap);
    expect(w).toHaveLength(1);
    expect(w[0].status).toBe('review');
    expect(w[0].message).toMatch(/850 mg/);
  });
  it('is quiet when the amounts fit, or are over only by rounding', () => {
    expect(weight('Active Ingredients:\n- Zinc (as Zinc Gluconate): 10 mg\nFood Additives:\n- Microcrystalline Cellulose: 700 mg', cap)).toHaveLength(0);
    expect(weight('Active Ingredients:\n- Curcumin: 500 mg\nFood Additives:\n- Microcrystalline Cellulose: 355 mg', cap)).toHaveLength(0);
  });
  it('does not count a capsule shell, which a stated fill weight leaves out', () => {
    expect(weight('Active Ingredients:\n- Fish Oil: 1000 mg\nFood Additives:\n- Bovine Gelatin (Shell): 300 mg\n- Glycerin: 100 mg', softgel)).toHaveLength(0);
  });
  it('does not compare a serving of two with the weight of one', () => {
    expect(weight('Active Ingredients:\n- Curcumin: 900 mg', { productFormat: 'Capsule (500 mg)', servingSize: '2 capsules' })).toHaveLength(0);
  });
});
