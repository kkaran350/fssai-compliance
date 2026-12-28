/**
 * Findings from public official documents read on 28.12.2026: product lists of FSSAI licences (ingredient
 * names as licensees write them) and FDA Maharashtra's order COMM/COMPORDER/NUTRA/1878/2026 of 20.11.2026.
 */
import { describe, expect, it } from 'vitest';
import { evaluateFormulation } from '../engine';
import { parseFormulation } from '../formulationParser';
import type { ProductContext } from '../types';

const base: ProductContext = { productName: 'Test', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Powder', servingSize: '5 g', servingsPerDay: 1 };
const run = (text: string, product: Partial<ProductContext> = {}) => evaluateFormulation(parseFormulation(text), { ...base, ...product });
const one = (text: string) => run(text).ingredients[0];
const id = (text: string) => one(text).match?.entry.id ?? null;
const find = (text: string, rule: string) => one(text).checks.find((c) => c.rule === rule);

describe('names used in granted licences', () => {
  it.each([
    ['Omega 3 fatty acid 500 mg', 'III-B:129'],
    ['Omega-3 500 mg', 'III-B:129'],
    ['Betacarotene 2 mg', id('Beta-carotene 2 mg')],
    ['CO- Enzyme Q10 100 mg', 'III-A:12'],
    ['Evening primrose oil 500 mg', 'III-B:68'],
    ['Silymarin 300 mg', 'III-A:35'],
    ['Piperine 5 mg', 'III-A:29'],
    ['Flax seed oil 500 mg', id('Flaxseed oil 500 mg')],
    ['Cocoa extract 100 mg', 'III-B:51'],
    ['Wolfberry extract 100 mg', 'III-B:110'],
    ['Glycyrrhiza extract 200 mg', 'III-B:81'],
    ['Beetroot extract 200 mg', 'III-B:24'],
    ['Coral calcium 500 mg', 'I:61'],
    ['Red algae calcium 200 mg', 'I:59'],
    ['Chromium polynicotinate 200 mcg', 'III-A:9'],
    ['Conjugated linoleic acid 500 mg', 'III-B:54'],
    ['Inositol 500 mg', 'I:197'],
    ['Calcium pantothenate 5 mg', 'I:42'],
  ])('%s', (text, expected) => {
    expect(expected).toBeTruthy();
    expect(id(text)).toBe(expected);
    expect(find(text, 'permitted-list')!.status).toBe('pass');
  });

  it('reads "Seleno methionine" as selenium, not as the amino acid', () => {
    expect(id('Seleno methionine 40 mcg')).toBe('I:130');
  });
  it('does not read a different substance as a listed one', () => {
    expect(id('Wheat grass extract 500 mg')).toBeNull();
    expect(id('D-Chiro-Inositol 50 mg')).toBeNull();
    expect(id('Omega 3-6-9 1000 mg')).toBeNull();
    expect(id('DL-Calcium pantothenate 5 mg')).toBeNull();
  });
  it('asks for the form when only the plain vitamin name is given', () => {
    expect(find('Thiamine 1 mg', 'permitted-list')!.message).toMatch(/^State which form/);
    expect(find('Vitamin B1 (Thiamine) 1 mg', 'permitted-list')!.message).toMatch(/^State which form/);
    expect(find('Zinc monomethionine 5 mg', 'permitted-list')!.message).toMatch(/^This form/);
  });
});

describe('plant part', () => {
  it.each(['Giloy stem and leaf extract 500 mg', 'Giloy extract (leaf) 500 mg', 'Moringa extract (root) 500 mg'])('flags an unlisted part beside a listed one, in brackets, or in Schedule III: %s', (text) => {
    expect(find(text, 'plant-part')?.status).toBe('review');
  });
  it('leaves listed parts alone', () => {
    expect(find('Giloy stem extract 500 mg', 'plant-part')).toBeUndefined();
    expect(find('Ashwagandha root powder 3 g', 'plant-part')).toBeUndefined();
  });
  it.each(['Ashwagandha leaf extract 600 mg', 'Ashwagandha (Withania somnifera) root and leaf extract 600 mg', 'Withania somnifera extract (leaves) 600 mg'])(
    'fails %s', (text) => {
      const c = find(text, 'prohibited')!;
      expect(c.status).toBe('fail');
      expect(c.message).toMatch(/16\.04\.2026/);
      expect(c.message).toMatch(/Karnataka/);
      expect(find(text, 'plant-part')).toBeUndefined();
    });
  it('passes ashwagandha root', () => {
    expect(one('Ashwagandha root extract 600 mg').status).toBe('pass');
    expect(find('Ashwagandha root extract (leaf-free) 600 mg', 'prohibited')).toBeUndefined();
  });
});

describe('product name', () => {
  const claims = (productName: string, p: Partial<ProductContext> = {}) => run('Vitamin C (Ascorbic acid) 40 mg', { productName, ...p }).productChecks.filter((c) => c.rule === 'name');
  it.each(['ORS Plus', 'Rebal ORS', 'ORSL Orange', 'Electro-ORS'])('fails "%s"', (n) => {
    expect(claims(n)[0]).toMatchObject({ status: 'fail' });
    expect(claims(n)[0].message).toMatch(/14\.10\.2025/);
  });
  it('applies to ordinary foods too', () => expect(claims('ORS Drink', { categoryNo: '14.1.4' })[0].status).toBe('fail'));
  it('asks about "100%"', () => expect(claims('100% Pure Whey')[0]).toMatchObject({ status: 'review' }));
  it.each(['Horse Gram Mix', 'Orsa Gold', 'Vitamin C 1000'])('leaves "%s" alone', (n) => expect(claims(n)).toEqual([]));
});

describe('tablet additives outside the tablet list', () => {
  const note = (productFormat: string) => run('Excipients:\n- Tara gum (INS 417): 5 mg', { productFormat }).additives[0];
  it('keeps them for review and mentions the Direction of 05.06.2024', () => {
    const a = note('Tablet');
    expect(a.status).toBe('review');
    expect(a.checks.map((c) => c.message).join(' ')).toMatch(/05\.06\.2024/);
  });
});
