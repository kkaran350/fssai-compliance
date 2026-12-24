import { describe, expect, it } from 'vitest';
import { checkSoi } from '../soiCheck';
import { EMPTY_PRODUCT, type DeclaredProduct, type DeclaredRow } from '../soiDocument';

// Errors found by running real SOIs through SOI check. The rows below are made up; no customer document is copied here.
const row = (name: string, quantity: string, citation: string, o: Partial<DeclaredRow> = {}): DeclaredRow => ({ name, quantity, citation, insNo: '', limit: '', rdaPercent: '', ...o });
const check = (ingredients: DeclaredRow[], additives: DeclaredRow[] = [], product: Partial<DeclaredProduct> = {}) =>
  checkSoi({ product: { ...EMPTY_PRODUCT, productName: 'Test', categoryNo: '13.6', targetGroup: 'Adults', productFormat: 'Softgel capsule', servingSize: '1 capsule (1 g)', servingsPerDay: '1', ...product }, ingredients, additives, notes: [] });
const tablet = (n: number) => `Annexure 3, List of food additives to be used in formats such as tablets, capsules and syrups, S.No. ${n}`;
const inulin = row('Inulin', '500 mg', 'Schedule IV, List of prebiotic compounds, S. No. 7');

describe('whole-product checks in SOI check', () => {
  const rules = (r: ReturnType<typeof check>) => r.productFindings.map((f) => f.rule);
  it('reports the medical advice needed for children under 5', () => {
    expect(rules(check([inulin], [], { targetGroup: '4+ years' }))).toContain('age');
  });
  it('reports a product for sportspersons in 13.6, and a disease claim in the name', () => {
    expect(rules(check([inulin], [], { targetGroup: 'Sportspersons' }))).toContain('fsdu-scope');
    expect(rules(check([inulin], [], { productName: 'Diabetes Cure' }))).toContain('claim');
  });
  it('reports ingredients that do not fit in the capsule', () => {
    expect(rules(check([row('Inulin', '3 g', 'Schedule IV, List of prebiotic compounds, S. No. 7')]))).toContain('weight');
  });
  it('does not repeat what SOI check already says', () => {
    expect(check([inulin], [], { servingsPerDay: '' }).productFindings.filter((f) => /servings/i.test(f.message))).toHaveLength(1);
    expect(check([inulin]).productFindings).toEqual([]);
  });
});

describe('row checks', () => {
  it.each(['--', '-', 'N/A', 'NA', 'Nil'])('reads INS "%s" as blank', (insNo) => {
    const r = check([], [row('Vegetable Oil', '100 mg', tablet(73), { insNo, limit: 'GMP' })]).rows[0];
    expect(r.findings.some((f) => /not recognised/.test(f.message))).toBe(false);
  });
  it('confirms the serial number of a vitamin whose form is not stated', () => {
    const cite = (n: number) => check([row('Vitamin C', '35 mg', `Schedule I, Part A, S. No. ${n}`)]).rows[0].findings.find((f) => f.field === 'citation')!;
    expect(cite(7).status).toBe('review');
    expect(cite(7).message).toMatch(/S\. ?No\. 7 is right for Vitamin C/);
    expect(cite(7).message).toMatch(/form/);
    expect(cite(9).message).not.toMatch(/is right/);
  });
  it('asks, and does not fail, when caffeine from coffee cites the coffee extract entry', () => {
    const f = (n: number) => check([row('Coffee Arabica (Natural Caffeine 99%)', '150 mg', `Schedule III, Part B, S. No. ${n}`)]).rows[0].findings.find((x) => x.field === 'citation')!;
    expect(f(83).status).toBe('review');
    expect(f(83).message).toMatch(/Part A, S\. No\. ?6/);
    expect(f(84).status).toBe('fail');
  });
  it('accepts that S.No. 63 is sorbitol, in its liquid form', () => {
    const c = check([], [row('Sorbitol', '20 mg', tablet(63), { insNo: '420', limit: 'GMP' })]).rows[0].findings.find((f) => f.field === 'citation')!;
    expect(c.status).toBe('review');
    expect(c.message).toMatch(/Sorbitol liquid/);
    expect(c.message).not.toMatch(/does not list it/);
  });
});
